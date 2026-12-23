'use strict';

/*
 * YOLA 控制器页面权限/烧入流程离线回归：
 * 用最小假 DOM + 假 Web Serial / WebUSB 加载 web/app.js，不访问真实 USB 或 Flash。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, loadCore } = require('./harness');

const OLD_BOOT = { vendorId: 0x2e8a, productId: 0x0003, name: 'oldBoot' };
const NEW_BOOT = { vendorId: 0x2e8a, productId: 0x0003, name: 'newBoot' };

function block(family) {
    const b = new ArrayBuffer(512);
    const v = new DataView(b);
    [0x0a324655, 0x9e5d5157, 0x2000, 0x10000000, 256, 0, 1, family].forEach((n, i) => v.setUint32(i * 4, n, true));
    v.setUint32(508, 0x0ab16f30, true);
    return b;
}

function makeElement(id) {
    const listeners = {};
    return {
        id,
        textContent: '',
        innerHTML: '',
        className: '',
        hidden: false,
        disabled: false,
        value: '',
        files: [],
        children: [],
        style: {},
        dataset: {},
        _listeners: listeners,
        classList: {
            add() {},
            remove() {},
            toggle() {},
            contains() { return false; }
        },
        addEventListener(type, fn) { listeners[type] = fn; },
        async click() {
            if (this.disabled) return;
            const fn = listeners.click;
            if (fn) return fn.call(this, { preventDefault() {}, stopPropagation() {} });
        },
        appendChild(child) { this.children.push(child); return child; },
        querySelectorAll() { return []; },
        querySelector() { return null; },
        remove() {},
        setAttribute(k, v) { this[k] = v; },
        getAttribute(k) { return this[k] === undefined ? '' : this[k]; }
    };
}

function makeSerialPort(name, failOpen, calls) {
    return {
        name,
        getInfo() { return { usbVendorId: 0xcafe, usbProductId: 0x4009 }; },
        async open(options) {
            calls.push(name + ':open:' + options.baudRate);
            if (failOpen) throw new Error('port unavailable');
            return undefined;
        },
        async close() { calls.push(name + ':close'); }
    };
}

function makeStorage(initial) {
    const data = new Map(Object.entries(initial || {}));
    return {
        getItem(k) { return data.has(k) ? data.get(k) : null; },
        setItem(k, v) { data.set(k, String(v)); },
        removeItem(k) { data.delete(k); }
    };
}

async function makePage(opts) {
    const o = opts || {};
    const calls = [];
    const ctx = loadCore();
    const html = fs.readFileSync(path.join(ROOT, 'web/index.html'), 'utf8');
    const elements = new Map();
    for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
        elements.set(m[1], makeElement(m[1]));
    }
    const getEl = (id) => {
        if (!elements.has(id)) elements.set(id, makeElement(id));
        return elements.get(id);
    };
    const document = {
        title: '',
        documentElement: { lang: 'zh-CN', dataset: {} },
        body: makeElement('body'),
        getElementById: getEl,
        querySelectorAll() { return []; },
        createElement(tag) { return makeElement(tag); }
    };

    let serialResetDone = false;
    const rememberedPorts = typeof o.serialGrants === 'function' ? o.serialGrants(calls) : (o.serialGrants || []);
    const pickedPort = makeSerialPort('pickedPort', o.pickedOpenError, calls);
    if (!o.pickedOpenError) {
        pickedPort.open = async function (options) {
            calls.push('pickedPort:open:' + options.baudRate);
            serialResetDone = true;
        };
    }
    const serial = {
        async getPorts() { calls.push('serial:getPorts'); return rememberedPorts; },
        async requestPort() {
            calls.push('serial:requestPort');
            if (o.cancelSerial) {
                const err = new Error('cancelled');
                err.name = 'NotFoundError';
                throw err;
            }
            return o.pickPort || pickedPort;
        }
    };

    const oldBoot = OLD_BOOT;
    const newBoot = NEW_BOOT;
    const usb = {
        async getDevices() {
            calls.push('usb:getDevices');
            if (o.usbGrantedAfterReset && (serialResetDone || calls.some((c) => /^(grantedPort|pickedPort):open:1200$/.test(c)))) return o.usbGrantedAfterReset;
            return o.usbGranted || [];
        },
        async requestDevice() {
            calls.push('usb:requestDevice');
            if (o.cancelUsb) {
                const err = new Error('cancelled');
                err.name = 'NotFoundError';
                throw err;
            }
            return o.requestDeviceDevice || newBoot;
        }
    };
    ctx.GMXE.PicoBoot.flashPicoboot = async function (device) {
        calls.push('flash:' + device.name);
        if (o.flashError) throw o.flashError;
        return undefined;
    };

    ctx.navigator = { serial, usb };
    ctx.document = document;
    ctx.localStorage = makeStorage(o.storage);
    ctx.window = ctx;
    ctx.isSecureContext = true;
    ctx.location = { search: '' };
    ctx.window.addEventListener = function () {};
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'web/app.js'), 'utf8'), ctx, { filename: 'web/app.js' });

    // 模拟用户选择固件。
    const fileInput = getEl('ctrlFileInput');
    fileInput.files = [{ name: 'yola.uf2', size: 512, async arrayBuffer() { return block(0xe48bff56); } }];
    await fileInput._listeners.change();
    await new Promise((resolve) => setTimeout(resolve, 0));

    return { ctx, calls, el: getEl, getStatus: () => getEl('ctrlStatus').textContent };
}

async function run(check) {
    const oldTimeout = setTimeout;
    try {
        // 1. 出厂 / 新板烧入：直接打开 USB 选择器并烧录，不经过串口。
        let p = await makePage({});
        await p.el('ctrlBlackBtn').click();
        check('新板按钮直接请求 USB 设备', p.calls.includes('usb:requestDevice') && !p.calls.includes('serial:requestPort'));
        check('新板按钮直接烧录所选设备', p.calls.includes('flash:newBoot'));
        check('新板烧录成功状态', p.getStatus().includes('更新完成'));

        // 2. 旧串口授权打不开时回退重新选择串口。
        p = await makePage({ serialGrants: (calls) => [makeSerialPort('stalePort', true, calls)] });
        await p.el('ctrlMainBtn').click();
        check('旧串口失败后回退串口选择', p.calls.includes('stalePort:open:1200') &&
            p.calls.includes('serial:requestPort') && p.calls.includes('pickedPort:open:1200'));
        check('串口复位后进入继续烧入阶段', p.el('ctrlMainBtn').textContent === '继续烧入…' && !p.calls.includes('usb:requestDevice'));
        await p.el('ctrlMainBtn').click();
        check('继续烧入手动打开 USB 选择器', p.calls.includes('usb:requestDevice') && p.calls.includes('flash:newBoot'));

        // 3. 多个已授权串口时不擅自取第一个。
        p = await makePage({ serialGrants: (calls) => [makeSerialPort('grantA', false, calls), makeSerialPort('grantB', false, calls)] });
        await p.el('ctrlMainBtn').click();
        check('多个串口授权时让用户重新选择', p.calls.includes('serial:requestPort') &&
            !p.calls.includes('grantA:open:1200') && !p.calls.includes('grantB:open:1200'));

        // 4. 手动继续烧入始终打开 USB 选择器，即使已有旧 boot 授权设备。
        p = await makePage({ usbGranted: [OLD_BOOT], requestDeviceDevice: NEW_BOOT });
        await p.el('ctrlBlackBtn').click();
        check('手动继续不自动烧旧 boot 设备', p.calls.includes('usb:requestDevice') &&
            p.calls.includes('flash:newBoot') && !p.calls.includes('flash:oldBoot'));

        // 5. 自动等待已授权 boot 设备超时后提示手动选择。
        const waitPage = await makePage({ serialGrants: (calls) => [makeSerialPort('grantedPort', false, calls)], storage: { 'gmxe.controller.bootGranted': '1' } });
        waitPage.ctx.GMXE_TARGETS.controller.autoWaitMs = 20;
        waitPage.ctx.GMXE_TARGETS.controller.autoPollMs = 5;
        await waitPage.el('ctrlMainBtn').click();
        check('自动等待超时后回退继续烧入', !waitPage.calls.includes('usb:requestDevice') &&
            waitPage.el('ctrlMainBtn').textContent === '继续烧入…');

        // 6. 同一块已授权设备复位后仍可一键自动完成。
        p = await makePage({
            serialGrants: (calls) => [makeSerialPort('grantedPort', false, calls)],
            storage: { 'gmxe.controller.bootGranted': '1' },
            usbGrantedAfterReset: [OLD_BOOT]
        });
        p.ctx.GMXE_TARGETS.controller.autoWaitMs = 100;
        p.ctx.GMXE_TARGETS.controller.autoPollMs = 5;
        await p.el('ctrlMainBtn').click();
        check('已授权同设备一键自动烧录', p.calls.includes('flash:oldBoot') && !p.calls.includes('usb:requestDevice'));
    } finally {
        // 页面内 setTimeout 无需清理；这里仅保留原引用避免误报未使用。
        void oldTimeout;
    }
}

module.exports = { run };
