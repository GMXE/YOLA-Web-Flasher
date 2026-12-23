'use strict';

/*
 * GMXE Flasher 逻辑回归测试。
 *
 *   node tests/run.js
 *
 * 无需硬件：用一个有状态的假 DFU 设备模拟 Daisy bootloader 与 STM32 系统
 * bootloader，验证内存布局解析、地址推导、擦除/写入/manifest 全链路。
 */

const fs = require('fs');
const path = require('path');
const { ROOT, loadCore, makeDevice, bytesEqual } = require('./harness');

const ctx = loadCore();
const { dfu, dfuse, GMXE, GMXE_TARGETS } = ctx;

const DAISY_MEM =
    '@Flash /0x90000000/64*4Kg/0x90040000/60*64Kg/0x90400000/60*64Kg';
const STM_MEM = '@Internal Flash  /0x08000000/01*128Kg';

let total = 0;
let failed = 0;

function check(name, cond, extra) {
    total++;
    if (!cond) failed++;
    console.log((cond ? 'PASS' : 'FAIL') + ' - ' + name + (extra ? '  [' + extra + ']' : ''));
}

function toArrayBuffer(buf) {
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

async function main() {
    // 防呆：任何 poll 循环异常都不至于挂死 CI
    setTimeout(() => {
        console.error('测试超时');
        process.exit(3);
    }, 15000).unref();

    // 1. DfuSe 内存布局解析
    const mem = dfuse.parseMemoryDescriptor(DAISY_MEM);
    check('解析 Daisy 布局：名称', mem.name === 'Flash', mem.name);
    check('解析 Daisy 布局：段数=3', mem.segments.length === 3, mem.segments.length);
    check('解析 Daisy 布局：首段 0x90000000', mem.segments[0].start === 0x90000000);
    check('解析 Daisy 布局：首段可写', mem.segments[0].writable === true);

    const mem2 = dfuse.parseMemoryDescriptor(STM_MEM);
    check('解析 STM 布局：首段 0x08000000', mem2.segments[0].start === 0x08000000);

    // 2. 接口识别
    const daisy = makeDevice(ctx, { memStr: DAISY_MEM, productName: 'Daisy Bootloader' });
    check('识别 Daisy DFU 接口', dfu.findDeviceDfuInterfaces(daisy).length === 1);
    const nonDfu = makeDevice(ctx, { memStr: STM_MEM, productName: 'X', protocol: 0x00 });
    check('非 DFU 设备返回 0 个接口', dfu.findDeviceDfuInterfaces(nonDfu).length === 0);

    // 3. open（Daisy）
    const fl = new GMXE.Flasher({});
    const info = await fl.open(daisy);
    check('Daisy isDfuse', info.isDfuse === true);
    check('Daisy 传输块 1024', info.transferSize === 1024, info.transferSize);
    check('Daisy 非 manifest-tolerant', info.manifestationTolerant === false);
    check('Daisy 地址 0x90040000', info.address === 0x90040000, '0x' + info.address.toString(16));
    check('Daisy open 成功', fl.opened === true);

    // 4. open（STM）
    const stm = makeDevice(ctx, { memStr: STM_MEM, productName: 'STM32  BOOTLOADER' });
    const flStm = new GMXE.Flasher({});
    const infoStm = await flStm.open(stm);
    check('STM 地址 0x08000000', infoStm.address === 0x08000000, '0x' + infoStm.address.toString(16));

    // 5. 非 DFU 设备 open 应报错
    let threw = false;
    try {
        await new GMXE.Flasher({}).open(nonDfu);
    } catch (e) {
        threw = true;
    }
    check('非 DFU 设备 open 抛错', threw);

    // 6. targets 配置
    check('target 固件地址', GMXE_TARGETS.firmware.expectedAddress === 0x90040000);
    check('target bootloader 地址', GMXE_TARGETS.bootloader.expectedAddress === 0x08000000);
    check(
        'USB 过滤 0x0483:0xDF11',
        GMXE_TARGETS.USB_FILTER.vendorId === 0x0483 && GMXE_TARGETS.USB_FILTER.productId === 0xdf11
    );

    // 7. 固件烧录（Daisy @ 0x90040000）
    const fw = new Uint8Array(3000);
    for (let i = 0; i < fw.length; i++) fw[i] = i & 0xff;
    await fl.flash(fw.buffer);
    check('Daisy 擦除 1 个 64K 扇区 @0x90040000',
        daisy.log.erases.length === 1 && daisy.log.erases[0] === 0x90040000,
        JSON.stringify(daisy.log.erases.map((a) => '0x' + a.toString(16))));
    check('Daisy 写入 3 块', daisy.log.writes.length === 3, daisy.log.writes.length);
    check('Daisy SET_ADDRESS 序列',
        JSON.stringify(daisy.log.setAddrs) === JSON.stringify([0x90040000, 0x90040400, 0x90040800]));
    const written = new Uint8Array(daisy.log.writes.reduce((a, c) => a.concat(c), []));
    check('Daisy 写入字节一致', bytesEqual(written, fw), written.length + '/' + fw.length);
    check('Daisy manifest 发出', daisy.log.manifest === true);
    check('Daisy manifest 后关闭', fl.opened === false);

    // 8. 真实内置 bootloader 烧录（STM @ 0x08000000）
    const bundled = GMXE_TARGETS.bootloader.bundled;
    check('Web 仅内置两个 GXD', bundled.map(b => b.file).join(',') === 'GXD_2s_boot_v1.0.bin,GXD_test_boot_v1.0.bin');
    check('默认选择 GXD 2s', bundled[0].recommended && !bundled[1].recommended);
    const bin = fs.readFileSync(path.join(ROOT, 'firmware/bootloader', bundled[0].file));
    const binAb = toArrayBuffer(bin);
    await flStm.flash(binAb);
    check('extdfu 擦除 @0x08000000',
        stm.log.erases.length === 1 && stm.log.erases[0] === 0x08000000,
        JSON.stringify(stm.log.erases.map((a) => '0x' + a.toString(16))));
    check('extdfu 分块数 = ceil(size/1024)',
        stm.log.writes.length === Math.ceil(binAb.byteLength / 1024), stm.log.writes.length);
    check('extdfu 首块地址 0x08000000', stm.log.setAddrs[0] === 0x08000000);
    const stmWritten = new Uint8Array(stm.log.writes.reduce((a, c) => a.concat(c), []));
    check('extdfu 字节一致 (' + binAb.byteLength + 'B)', bytesEqual(stmWritten, new Uint8Array(binAb)));
    check('extdfu manifest 发出', stm.log.manifest === true);

    // 9. YOLA 控制器：配置与 UF2 校验
    const UF2 = GMXE.UF2;
    const Pico = GMXE.PicoBoot;
    const ctrlCfg = GMXE_TARGETS.controller;
    check('控制器串口过滤 cafe:4009',
        ctrlCfg.serialFilter.usbVendorId === 0xcafe && ctrlCfg.serialFilter.usbProductId === 0x4009);
    check('控制器 boot 过滤 2e8a:0003 / 000f',
        ctrlCfg.bootFilters.length === 2 &&
        ctrlCfg.bootFilters[0].productId === 0x0003 &&
        ctrlCfg.bootFilters[1].productId === 0x000f);

    function block(opts) {
        const o = opts || {};
        const family = o.family === undefined ? 0xe48bff56 : o.family;
        const address = o.address === undefined ? 0x10000000 : o.address;
        const number = o.number || 0;
        const count = o.count || 1;
        const b = new ArrayBuffer(512);
        const v = new DataView(b);
        [0x0a324655, 0x9e5d5157, 0x2000, address, 256, number, count, family].forEach((n, i) => {
            v.setUint32(i * 4, n, true);
        });
        v.setUint32(508, 0x0ab16f30, true);
        return b;
    }
    function join() {
        const blocks = Array.prototype.slice.call(arguments);
        const out = new Uint8Array(blocks.reduce((s, v) => s + v.byteLength, 0));
        let o = 0;
        blocks.forEach((v) => { out.set(new Uint8Array(v), o); o += v.byteLength; });
        return out.buffer;
    }
    function expects(name, fn) {
        let threw = false;
        try { fn(); } catch (e) { threw = true; }
        check('UF2 拒绝：' + name, threw);
    }

    check('UF2 RP2040 识别', UF2.validateUF2(block()).chip === 'RP2040');
    check('UF2 RP2350 识别', UF2.validateUF2(block({ family: 0xe48bff59 })).chip === 'RP2350');
    expects('空文件', () => UF2.validateUF2(new ArrayBuffer(0)));
    expects('截断文件', () => UF2.validateUF2(block().slice(0, 511)));
    const badMagic = block();
    new Uint8Array(badMagic)[0] = 0;
    expects('magic 错误', () => UF2.validateUF2(badMagic));
    expects('缺块', () => UF2.validateUF2(block({ count: 2 })));
    expects('重复块', () => UF2.validateUF2(join(block({ count: 2 }), block({ count: 2 }))));
    expects('超出程序区', () => UF2.validateUF2(block({ address: 0x10180000 })));
    expects('重叠地址', () => UF2.validateUF2(join(block({ count: 2 }), block({ number: 1, count: 2 }))));
    expects('混合芯片', () => UF2.validateUF2(join(
        block({ count: 2 }),
        block({ family: 0xe48bff59, address: 0x10000100, number: 1, count: 2 })
    )));
    expects('未知家族', () => UF2.validateUF2(block({ family: 0xe48bff5a })));
    check('磁盘 Board-ID RP2040', UF2.bootChip('UF2 Bootloader v3\nBoard-ID: RPI-RP2\n') === 'RP2040');
    check('磁盘 Board-ID RP2350', UF2.bootChip('UF2 Bootloader v3\nBoard-ID: RP2350\n') === 'RP2350');
    expects('错误磁盘', () => UF2.bootChip('Board-ID: OTHER'));
    check('boot PID RP2040', UF2.bootChipFromPid(0x2e8a, 0x0003) === 'RP2040');
    check('boot PID RP2350', UF2.bootChipFromPid(0x2e8a, 0x000f) === 'RP2350');
    check('boot PID 非 RP', UF2.bootChipFromPid(0x1234, 0x0003) === null);

    const img = UF2.buildFlashImage(block(), 'RP2040');
    check('Flash 镜像 4KB 对齐', img.base === 0x10000000 && img.end === 0x10001000 && img.data.length === 0x1000);
    const b1 = block({ number: 0, count: 2 });
    new Uint8Array(b1)[32] = 0x11;
    const b2 = block({ address: 0x10000400, number: 1, count: 2 });
    new Uint8Array(b2)[32] = 0x22;
    const img2 = UF2.buildFlashImage(join(b1, b2), 'RP2040');
    check('Flash 镜像零填充', img2.data[0] === 0x11 && img2.data[0x200] === 0 && img2.data[0x400] === 0x22);

    // 10. 控制器 PICOBOOT 命令编码与假设备烧录
    const cmd = Pico.picobootCommand(0x5, 7, Pico.picobootU32(0x10000000, 256), 256);
    const cmdView = new DataView(cmd.buffer, cmd.byteOffset, cmd.byteLength);
    check('PICOBOOT 命令头', cmdView.getUint32(0, true) === 0x431fd10b &&
        cmdView.getUint32(4, true) === 7 && cmd[8] === 5 && cmd[9] === 8 &&
        cmdView.getUint32(12, true) === 256 && cmdView.getUint32(16, true) === 0x10000000);
    const statusBytes = new Uint8Array(16);
    const statusView = new DataView(statusBytes.buffer);
    statusView.setUint32(0, 9, true);
    statusView.setUint32(4, 4, true);
    statusBytes[8] = 5;
    const ps = Pico.picobootStatus(statusBytes);
    check('PICOBOOT 状态解析', ps.token === 9 && ps.status === 4 && ps.cmdId === 5);

    function makeFakePicoboot(opts) {
        const o = opts || {};
        const pid = o.pid === undefined ? 0x0003 : o.pid;
        const calls = [];
        let lastStatus = { token: 0, status: 0, cmdId: 0 };
        let pendingWrite = null;
        let pendingRead = null;
        let waitingOutAck = false;
        const flash = new Map();
        const config = {
            interfaces: [
                {
                    interfaceNumber: 0,
                    alternates: [{
                        alternateSetting: 0,
                        interfaceClass: 0x08,
                        interfaceSubclass: 6,
                        interfaceProtocol: 0x50,
                        endpoints: [
                            { type: 'bulk', direction: 'in', endpointNumber: 0x81 },
                            { type: 'bulk', direction: 'out', endpointNumber: 0x02 }
                        ]
                    }]
                },
                {
                    interfaceNumber: 1,
                    alternates: [{
                        alternateSetting: 0,
                        interfaceClass: 0xff,
                        interfaceSubclass: 0,
                        interfaceProtocol: 0,
                        endpoints: [
                            { type: 'bulk', direction: 'out', endpointNumber: 0x03 },
                            { type: 'bulk', direction: 'in', endpointNumber: 0x04 }
                        ]
                    }]
                }
            ]
        };
        const device = {
            vendorId: 0x2e8a,
            productId: pid,
            opened: false,
            configuration: null,
            async open() { this.opened = true; calls.push('open'); },
            async selectConfiguration() { calls.push('config'); this.configuration = config; },
            async selectAlternateInterface(i, a) { calls.push('alt:' + i + ':' + a); },
            async claimInterface(i) { calls.push('claim:' + i); },
            async releaseInterface(i) { calls.push('release:' + i); },
            async close() { this.opened = false; calls.push('close'); },
            async controlTransferOut(setup) {
                calls.push('ctrlOut:' + setup.request.toString(16));
                return { status: 'ok', bytesWritten: 0 };
            },
            async controlTransferIn() {
                calls.push('ctrlIn');
                const b = new Uint8Array(16);
                const v = new DataView(b.buffer);
                v.setUint32(0, lastStatus.token, true);
                v.setUint32(4, lastStatus.status, true);
                b[8] = lastStatus.cmdId;
                return { status: 'ok', data: new DataView(b.buffer) };
            },
            async transferOut(ep, data) {
                if (ep !== 0x03) throw Error('wrong out endpoint ' + ep);
                const bytes = ArrayBuffer.isView(data)
                    ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
                    : new Uint8Array(data);
                const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
                if (pendingWrite) {
                    calls.push('data:' + bytes.length);
                    for (let i = 0; i < bytes.length; i++) flash.set(pendingWrite.addr + i, bytes[i]);
                    pendingWrite = null;
                    return { status: 'ok', bytesWritten: bytes.length };
                }
                if (waitingOutAck) {
                    calls.push('ackOut');
                    waitingOutAck = false;
                    return { status: 'ok', bytesWritten: bytes.length };
                }
                if (view.getUint32(0, true) !== 0x431fd10b) throw Error('bad command magic');
                const token = view.getUint32(4, true);
                const id = bytes[8];
                const transferLength = view.getUint32(12, true);
                lastStatus = { token, status: 0, cmdId: id };
                calls.push('cmd:' + id.toString(16) + ':' + transferLength);
                if (o.writeError && id === 0x5) {
                    lastStatus.status = 4;
                    throw Error('stall');
                }
                if (o.rebootError && (id === 0x2 || id === 0xa)) lastStatus.status = 7;
                if (id === 0x3) {
                    const addr = view.getUint32(16, true);
                    const len = view.getUint32(20, true);
                    calls.push('erase:' + addr.toString(16) + ':' + len.toString(16));
                    for (let i = 0; i < len; i++) flash.set(addr + i, 0xff);
                } else if (id === 0x5) {
                    const addr = view.getUint32(16, true);
                    const len = view.getUint32(20, true);
                    calls.push('write:' + addr.toString(16) + ':' + len.toString(16));
                    pendingWrite = { addr, len };
                } else if (id === 0x84) {
                    const addr = view.getUint32(16, true);
                    const len = view.getUint32(20, true);
                    calls.push('read:' + addr.toString(16) + ':' + len.toString(16));
                    const out = new Uint8Array(len);
                    for (let i = 0; i < len; i++) out[i] = flash.has(addr + i) ? flash.get(addr + i) : 0xff;
                    if (o.readMismatch && addr === 0x10000000) out[0] ^= 0xff;
                    pendingRead = out;
                    waitingOutAck = true;
                } else if (id === 0x2) {
                    calls.push('reboot');
                } else if (id === 0xa) {
                    calls.push('reboot2');
                }
                return { status: 'ok', bytesWritten: bytes.length };
            },
            async transferIn(ep, len) {
                if (ep !== 0x04) throw Error('wrong in endpoint ' + ep);
                if (pendingRead) {
                    calls.push('readdata:' + len);
                    const out = pendingRead;
                    pendingRead = null;
                    return { status: 'ok', data: new DataView(out.buffer, out.byteOffset, out.byteLength) };
                }
                if (lastStatus.status) throw Error('stall');
                return { status: 'ok', data: new DataView(new ArrayBuffer(0)) };
            }
        };
        return { device, calls, flash };
    }

    let pico = makeFakePicoboot({ pid: 0x0003 });
    let progress = [];
    await Pico.flashPicoboot(pico.device, { buffer: block(), chip: 'RP2040' }, (p) => progress.push(p));
    check('RP2040 烧录流程', pico.calls.includes('ctrlOut:41') &&
        pico.calls.includes('cmd:1:0') && pico.calls.includes('cmd:6:0') &&
        pico.calls.includes('erase:10000000:1000') && pico.calls.includes('write:10000000:1000') &&
        pico.calls.includes('data:4096') && pico.calls.includes('read:10000000:1000') &&
        pico.calls.includes('reboot') && pico.calls.includes('release:1') && pico.calls.includes('close'));
    check('RP2040 进度到 100%', progress[progress.length - 1] === 1);

    pico = makeFakePicoboot({ pid: 0x000f });
    await Pico.flashPicoboot(pico.device, { buffer: block({ family: 0xe48bff59 }), chip: 'RP2350' });
    check('RP2350 使用 REBOOT2', pico.calls.includes('reboot2'));

    pico = makeFakePicoboot({ pid: 0x0003 });
    let chipMismatch = false;
    try {
        await Pico.flashPicoboot(pico.device, { buffer: block({ family: 0xe48bff59 }), chip: 'RP2350' });
    } catch (e) {
        chipMismatch = e.code === 'boot.chipMismatch';
    }
    check('固件芯片不匹配时不写入', chipMismatch && pico.calls.length === 0);

    pico = makeFakePicoboot({ pid: 0x0003, writeError: true });
    let writeErr = null;
    try {
        await Pico.flashPicoboot(pico.device, { buffer: block(), chip: 'RP2040' });
    } catch (e) { writeErr = e; }
    check('写入错误返回状态且不重启',
        writeErr && writeErr.code === 'usb.deviceStatus' && writeErr.params.status === 4 &&
        !pico.calls.some((c) => c.indexOf('reboot') === 0) && pico.calls.includes('release:1'));

    pico = makeFakePicoboot({ pid: 0x0003, readMismatch: true });
    let verifyErr = null;
    try {
        await Pico.flashPicoboot(pico.device, { buffer: block(), chip: 'RP2040' });
    } catch (e) { verifyErr = e; }
    check('回读不一致时报错且不重启',
        verifyErr && verifyErr.code === 'verify.failed' &&
        !pico.calls.some((c) => c.indexOf('reboot') === 0));

    pico = makeFakePicoboot({ pid: 0x0003, rebootError: true });
    let rebootErr = null;
    try {
        await Pico.flashPicoboot(pico.device, { buffer: block(), chip: 'RP2040' });
    } catch (e) { rebootErr = e; }
    check('重启未确认时标记已校验',
        rebootErr && rebootErr.verified === true && rebootErr.code === 'reboot.unconfirmed');

    const { run: runUiTests } = require('./ui');
    await runUiTests(check);

    console.log('\n' + (failed === 0 ? '全部通过 (' + total + ')' : failed + '/' + total + ' 失败'));
    process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
    console.error('测试异常：', e);
    process.exit(2);
});
