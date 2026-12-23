'use strict';

/*
 * 测试基础设施：在 Node 中加载 core/*.js，并提供一个可编程的假 USB DFU 设备，
 * 用于在没有真实硬件的情况下回归 DfuSe 关键路径。
 *
 * 仅使用 Node 内置模块，无第三方依赖。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const CORE_FILES = ['core/dfu.js', 'core/dfuse.js', 'core/targets.js', 'core/flasher-core.js', 'core/uf2.js', 'core/picoboot.js'];

/** 在独立的 vm 上下文中加载 core/，返回包含 dfu/dfuse/GMXE/GMXE_TARGETS 的上下文 */
function loadCore() {
    const ctx = {
        console,
        navigator: { usb: {} },
        setTimeout,
        clearTimeout,
        DataView,
        Uint8Array,
        Uint16Array,
        Uint32Array,
        ArrayBuffer,
        Math,
        Object,
        Promise,
        String,
        Number,
        Error,
        RegExp,
        isNaN,
        Infinity,
    };
    ctx.window = ctx; // core 里用到 window.GMXE
    vm.createContext(ctx);
    for (const f of CORE_FILES) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
    }
    return ctx;
}

// --- USB 描述符构造 ---------------------------------------------------------

// 接口字符串索引 3 = DfuSe 内存布局字符串（见 shared/usbd_dfu.c 的 GetFriendlyName）
function strDescriptor(index, memStr) {
    if (index === 0) return [4, 3, 0x09, 0x04]; // en-US
    const s = index === 3 ? memStr : '';
    const b = [0, 3];
    for (const ch of s) b.push(ch.charCodeAt(0) & 0xff, (ch.charCodeAt(0) >> 8) & 0xff);
    b[0] = b.length;
    return b;
}

// config(9) + interface(9, DFU) + DFU functional(9, bmAttributes=0x0B, xfer=1024, bcdDFU=0x011A)
function configDescriptor() {
    return [
        9, 0x02, 27, 0, 1, 0x01, 0, 0x80, 0x32,
        9, 0x04, 0, 0, 0, 0xfe, 0x01, 0x02, 3,
        9, 0x21, 0x0b, 0xff, 0x00, 0x00, 0x04, 0x1a, 0x01,
    ];
}

/**
 * 构造一个有状态的假 DFU 设备。
 * @param ctx   loadCore() 的返回值
 * @param opts  { memStr, productName }
 */
function makeDevice(ctx, opts) {
    const { dfu, dfuse } = ctx;
    const { memStr, productName } = opts;
    const protocol = opts.protocol === undefined ? 0x02 : opts.protocol;
    const alt = {
        alternateSetting: 0,
        interfaceClass: opts.interfaceClass === undefined ? 0xfe : opts.interfaceClass,
        interfaceSubclass: 0x01,
        interfaceProtocol: protocol,
        interfaceName: null,
    };
    const intf = { interfaceNumber: 0, alternate: alt, alternates: [alt], claimed: false };
    const conf = { configurationValue: 1, interfaces: [intf] };
    const log = {
        erases: [],
        setAddrs: [],
        writes: [],
        manifest: false,
        setAddr: null,
        pendingBusy: false,
        state: dfu.dfuIDLE,
    };

    return {
        vendorId: 0x0483,
        productId: 0xdf11,
        productName,
        manufacturerName: 'Electrosmith',
        serialNumber: 'SN',
        configurations: [conf],
        configuration: null,
        log,

        async open() {},
        async close() {},
        async reset() {},
        async selectConfiguration() {
            this.configuration = this.configurations[0];
        },
        async claimInterface() {},
        async selectAlternateInterface() {},

        async controlTransferIn(setup, len) {
            if (setup.request === 0x06) {
                // GET_DESCRIPTOR
                const dtype = setup.value >> 8;
                const arr =
                    dtype === 0x02
                        ? configDescriptor()
                        : strDescriptor(setup.value & 0xff, memStr);
                return { status: 'ok', data: new DataView(Uint8Array.from(arr.slice(0, len)).buffer) };
            }
            if (setup.request === 0x03) {
                // GETSTATUS
                if (this.log.pendingBusy) {
                    this.log.pendingBusy = false;
                    this.log.state = dfu.dfuIDLE;
                    return { status: 'ok', data: new DataView(Uint8Array.from([0, 1, 0, 0, dfu.dfuDNBUSY, 0]).buffer) };
                }
                const st = this.log.manifest ? dfu.dfuMANIFEST : this.log.state;
                return { status: 'ok', data: new DataView(Uint8Array.from([0, 0, 0, 0, st, 0]).buffer) };
            }
            if (setup.request === 0x05) {
                // GETSTATE
                return { status: 'ok', data: new DataView(Uint8Array.from([this.log.state]).buffer) };
            }
            return { status: 'stall', data: new DataView(new ArrayBuffer(0)) };
        },

        async controlTransferOut(setup, data) {
            const bytes = new Uint8Array(data || new ArrayBuffer(0));
            if (setup.request === 0x01) {
                // DNLOAD
                const block = setup.value;
                if (block === 0 && bytes.length === 1) {
                    this.log.state = dfu.dfuIDLE;
                } else if (block === 0 && bytes.length === 5) {
                    const cmd = bytes[0];
                    const addr =
                        bytes[1] | (bytes[2] << 8) | (bytes[3] << 16) | (bytes[4] << 24);
                    if (cmd === dfuse.SET_ADDRESS) {
                        this.log.setAddr = addr >>> 0;
                        this.log.state = dfu.dfuIDLE;
                    } else if (cmd === dfuse.ERASE_SECTOR) {
                        this.log.erases.push(addr >>> 0);
                        this.log.pendingBusy = true;
                    }
                } else if (block === 0 && bytes.length === 0) {
                    this.log.manifest = true;
                    this.log.state = dfu.dfuMANIFEST;
                } else if (block >= 2) {
                    this.log.setAddrs.push(this.log.setAddr);
                    this.log.writes.push(Array.from(bytes));
                    this.log.state = dfu.dfuDNLOAD_IDLE;
                }
            }
            return { status: 'ok', bytesWritten: bytes.length };
        },
    };
}

function bytesEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

module.exports = { ROOT, loadCore, makeDevice, bytesEqual, configDescriptor, strDescriptor };
