/*
 * YOLA Controller（RP2040 / RP2350）- WebUSB PICOBOOT 协议核心。
 *
 * 命令流程与上限与 picotool / MPE 更新器一致：
 * RESET → EXCLUSIVE_ACCESS → EXIT_XIP → 按 4KB 扇区擦除 → 4KB 分块写入
 * → 逐字节回读校验 → REBOOT（RP2040）/ REBOOT2（RP2350）。
 *
 * 不依赖 DOM；USBDevice 通过参数传入，可在 Node 中用假设备测试。
 */
var GMXE = window.GMXE || {};
window.GMXE = GMXE;

GMXE.PicoBoot = (function () {
    'use strict';

    var UF2 = GMXE.UF2;
    var codedError = UF2.codedError;

    var PICOBOOT_MAGIC = 0x431fd10b;
    var PICOBOOT_CMD = {
        EXCLUSIVE_ACCESS: 0x1,
        REBOOT: 0x2,
        FLASH_ERASE: 0x3,
        READ: 0x84,
        WRITE: 0x5,
        EXIT_XIP: 0x6,
        REBOOT2: 0xa
    };

    function picobootU32() {
        var values = arguments;
        var out = new Uint8Array(values.length * 4);
        var view = new DataView(out.buffer);
        for (var i = 0; i < values.length; i++) {
            view.setUint32(i * 4, values[i] >>> 0, true);
        }
        return out;
    }

    function picobootCommand(id, token, args, transferLength) {
        var out = new Uint8Array(32);
        var view = new DataView(out.buffer);
        view.setUint32(0, PICOBOOT_MAGIC, true);
        view.setUint32(4, token >>> 0, true);
        out[8] = id;
        out[9] = args ? args.length : 0;
        view.setUint32(12, (transferLength || 0) >>> 0, true);
        if (args) out.set(args, 16);
        return out;
    }

    function picobootBytes(data) {
        if (!data) return new Uint8Array(0);
        if (ArrayBuffer.isView(data)) {
            return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        }
        if (Object.prototype.toString.call(data) === '[object ArrayBuffer]') {
            return new Uint8Array(data);
        }
        return new Uint8Array(data);
    }

    function picobootStatus(data) {
        var bytes = picobootBytes(data);
        if (bytes.length < 16) return null;
        var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return {
            token: view.getUint32(0, true),
            status: view.getUint32(4, true),
            cmdId: bytes[8],
            inProgress: bytes[9]
        };
    }

    function findPicobootInterface(config) {
        var fallback = null;
        for (var i = 0; i < config.interfaces.length; i++) {
            var iface = config.interfaces[i];
            for (var j = 0; j < iface.alternates.length; j++) {
                var alt = iface.alternates[j];
                if (alt.interfaceClass !== 0xff) continue;
                var ins = alt.endpoints.filter(function (e) {
                    return e.type === 'bulk' && e.direction === 'in';
                });
                var outs = alt.endpoints.filter(function (e) {
                    return e.type === 'bulk' && e.direction === 'out';
                });
                if (!ins.length || !outs.length) continue;
                var hit = {
                    interfaceNumber: iface.interfaceNumber,
                    alternateSetting: alt.alternateSetting,
                    outEp: outs[0].endpointNumber,
                    inEp: ins[0].endpointNumber
                };
                if (alt.interfaceSubclass === 0) return hit;
                fallback = fallback || hit;
            }
        }
        return fallback;
    }

    function picobootTimeout(promise, ms, device) {
        var timer;
        var timeout = new Promise(function (_, reject) {
            timer = setTimeout(function () {
                try {
                    var closing = device.close();
                    if (closing && closing.catch) closing.catch(function () {});
                } catch (e) { /* 忽略 */ }
                reject(codedError('usb.timeout', 'USB operation timed out.'));
            }, ms);
        });
        return Promise.race([promise, timeout]).finally(function () {
            clearTimeout(timer);
        });
    }

    async function picobootControlOut(device, state, request, data) {
        var result = await picobootTimeout(
            device.controlTransferOut({
                requestType: 'vendor',
                recipient: 'interface',
                request: request,
                value: 0,
                index: state.interfaceNumber
            }, data),
            state.timeoutMs,
            device
        );
        if (result.status !== 'ok') {
            throw codedError('usb.control', 'USB control request failed.', { status: result.status });
        }
        return result;
    }

    async function picobootResetInterface(device, state) {
        await picobootControlOut(device, state, 0x41);
    }

    async function picobootBulkOut(device, state, data) {
        var result = await picobootTimeout(device.transferOut(state.outEp, data), state.timeoutMs, device);
        if (result.status !== 'ok') {
            throw codedError('usb.write', 'USB write failed.', { status: result.status });
        }
        if (result.bytesWritten !== undefined && result.bytesWritten !== data.byteLength) {
            throw codedError('usb.writeLength', 'USB write length mismatch.');
        }
    }

    async function picobootBulkIn(device, state, length) {
        var result = await picobootTimeout(device.transferIn(state.inEp, length), state.timeoutMs, device);
        if (result.status !== 'ok') {
            throw codedError('usb.read', 'USB read failed.', { status: result.status });
        }
        return picobootBytes(result.data);
    }

    async function picobootReadStatus(device, state) {
        var result = await picobootTimeout(
            device.controlTransferIn({
                requestType: 'vendor',
                recipient: 'interface',
                request: 0x42,
                value: 0,
                index: state.interfaceNumber
            }, 16),
            1000,
            device
        );
        if (result.status !== 'ok') return null;
        return picobootStatus(result.data);
    }

    async function picobootSend(device, state, id, args, transferLength, outData) {
        var command = picobootCommand(id, state.token++, args, transferLength);
        try {
            await picobootBulkOut(device, state, command);
            if (transferLength) {
                if (id & 0x80) {
                    var data = await picobootBulkIn(device, state, transferLength);
                    if (data.length !== transferLength) {
                        throw codedError('usb.readLength', 'USB read length mismatch.', {
                            got: data.length,
                            want: transferLength
                        });
                    }
                    await picobootBulkOut(device, state, new Uint8Array([0]));
                    return data;
                }
                await picobootBulkOut(device, state, outData);
            }
            if (id & 0x80) await picobootBulkOut(device, state, new Uint8Array([0]));
            else await picobootBulkIn(device, state, 1);
            return new Uint8Array(0);
        } catch (e) {
            var status = 0;
            try {
                var result = await picobootReadStatus(device, state);
                if (result && result.status) status = result.status;
            } catch (ignore) { /* 保留原始错误 */ }
            try {
                await picobootResetInterface(device, state);
            } catch (ignore2) { /* 忽略 */ }
            if (status) {
                throw codedError('usb.deviceStatus', 'Device rejected the command.', { status: status });
            }
            if (e && e.code) throw e;
            throw codedError('usb.command', 'USB communication error.');
        }
    }

    async function flashPicoboot(device, firmware, onProgress) {
        var progress = onProgress || function () {};
        var chip = UF2.bootChipFromPid(device.vendorId, device.productId);
        if (!chip) {
            throw codedError('boot.unsupportedDevice', 'Selected USB device is not a supported update device.');
        }
        if (chip !== firmware.chip) {
            throw codedError('boot.chipMismatch', 'Wrong firmware.', {
                device: chip,
                firmware: firmware.chip
            });
        }
        var plan = UF2.buildFlashImage(firmware.buffer, chip);
        var sector = UF2.SECTOR_SIZE;
        var claimed = false;
        var state = null;

        try {
            if (!device.opened) await device.open();
            await device.selectConfiguration(1);
            var picoboot = findPicobootInterface(device.configuration);
            if (!picoboot) {
                throw codedError('boot.noInterface', 'Selected device is not ready for update.');
            }
            if (picoboot.alternateSetting) {
                await device.selectAlternateInterface(picoboot.interfaceNumber, picoboot.alternateSetting);
            }
            await device.claimInterface(picoboot.interfaceNumber);
            claimed = true;

            state = {
                interfaceNumber: picoboot.interfaceNumber,
                inEp: picoboot.inEp,
                outEp: picoboot.outEp,
                token: 1,
                timeoutMs: 10000
            };

            await picobootResetInterface(device, state);
            await picobootSend(device, state, PICOBOOT_CMD.EXCLUSIVE_ACCESS, new Uint8Array([1]), 0);
            await picobootSend(device, state, PICOBOOT_CMD.EXIT_XIP, null, 0);

            var sectors = plan.data.length / sector;
            for (var i = 0; i < sectors; i++) {
                await picobootSend(
                    device, state, PICOBOOT_CMD.FLASH_ERASE,
                    picobootU32(plan.base + i * sector, sector), 0
                );
                progress(0.15 * (i + 1) / sectors);
            }

            var chunks = plan.data.length / sector;
            for (var c = 0; c < chunks; c++) {
                var chunk = plan.data.subarray(c * sector, (c + 1) * sector);
                await picobootSend(
                    device, state, PICOBOOT_CMD.WRITE,
                    picobootU32(plan.base + c * sector, chunk.length), chunk.length, chunk
                );
                progress(0.15 + 0.65 * (c + 1) / chunks);
            }

            for (var v = 0; v < chunks; v++) {
                var expected = plan.data.subarray(v * sector, (v + 1) * sector);
                var actual = await picobootSend(
                    device, state, PICOBOOT_CMD.READ,
                    picobootU32(plan.base + v * sector, expected.length), expected.length
                );
                for (var j = 0; j < expected.length; j++) {
                    if (expected[j] !== actual[j]) {
                        throw codedError('verify.failed', 'Firmware verification failed.', {
                            address: '0x' + (plan.base + v * sector + j).toString(16)
                        });
                    }
                }
                progress(0.8 + 0.2 * (v + 1) / chunks);
            }

            try {
                if (chip === 'RP2040') {
                    await picobootSend(device, state, PICOBOOT_CMD.REBOOT, picobootU32(0, 0, 500), 0);
                } else {
                    await picobootSend(device, state, PICOBOOT_CMD.REBOOT2, picobootU32(0, 500, 0, 0), 0);
                }
            } catch (e) {
                var error = codedError('reboot.unconfirmed',
                    'Firmware written and checked, but the device did not restart automatically.', { cause: e });
                error.verified = true;
                throw error;
            }
            progress(1);
        } finally {
            if (claimed) {
                try { await device.releaseInterface(state.interfaceNumber); } catch (ignore) { /* 忽略 */ }
            }
            if (device.opened) {
                try { await device.close(); } catch (ignore2) { /* 忽略 */ }
            }
        }
    }

    return {
        PICOBOOT_MAGIC: PICOBOOT_MAGIC,
        PICOBOOT_CMD: PICOBOOT_CMD,
        picobootU32: picobootU32,
        picobootCommand: picobootCommand,
        picobootBytes: picobootBytes,
        picobootStatus: picobootStatus,
        findPicobootInterface: findPicobootInterface,
        flashPicoboot: flashPicoboot
    };
})();
