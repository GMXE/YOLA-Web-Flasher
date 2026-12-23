/*
 * YOLA Controller（RP2040 / RP2350）- UF2 校验与 Flash 镜像规划。
 *
 * 验收规则与 MPE 原生/HTML 更新器保持一致：
 *   - UF2 magic、512 字节块、256 字节有效载荷
 *   - 块号完整、无重复、无混合芯片、无地址重叠
 *   - 写入范围不得越过程序区（保护设置与触摸校准区）
 *   - RP2350 只接受当前 SDK 生成的 absolute ignore 兼容块
 *
 * 不依赖 DOM / WebUSB，可在 Node 中直接测试。
 */
var GMXE = window.GMXE || {};
window.GMXE = GMXE;

GMXE.UF2 = (function () {
    'use strict';

    var FLASH_BASE = 0x10000000;
    var SECTOR_SIZE = 4096;
    var MAX_FILE_SIZE = 16 * 1024 * 1024;
    var FAMILY_RP2040 = 0xe48bff56;
    var FAMILY_RP2350 = 0xe48bff59;
    var FAMILY_RP2350_IGNORE = 0xe48bff57;

    function codedError(code, fallback, params) {
        var error = Error(fallback || code);
        error.code = code;
        if (params) error.params = params;
        return error;
    }

    function validateUF2(buffer) {
        if (!buffer.byteLength || buffer.byteLength > MAX_FILE_SIZE || buffer.byteLength % 512) {
            throw codedError('uf2.badSize', 'Invalid UF2 file size.');
        }
        var view = new DataView(buffer);
        var bytes = new Uint8Array(buffer);
        var u = function (o) { return view.getUint32(o, true); };
        var chip = null;
        var expected = null;
        var ignored = 0;
        var numbers = new Set();
        var ranges = [];

        for (var o = 0; o < buffer.byteLength; o += 512) {
            if (u(o) !== 0x0a324655 || u(o + 4) !== 0x9e5d5157 || u(o + 508) !== 0x0ab16f30) {
                throw codedError('uf2.badBlock', 'Corrupt UF2 block.');
            }
            var flags = u(o + 8);
            var address = u(o + 12);
            var size = u(o + 16);
            var number = u(o + 20);
            var count = u(o + 24);
            var family = u(o + 28);

            if (family === FAMILY_RP2350_IGNORE) {
                var special =
                    flags === 0xa000 &&
                    address === 0x10ffff00 &&
                    size === 256 &&
                    number === 0 &&
                    count === 2 &&
                    u(o + 288) === 0x9957e304 &&
                    !ignored &&
                    bytes.subarray(o + 32, o + 288).every(function (v) { return v === 0xef; }) &&
                    bytes.subarray(o + 292, o + 508).every(function (v) { return v === 0; });
                if (!special) {
                    throw codedError('uf2.badSpecialBlock', 'Unsupported RP2350 special UF2 block.');
                }
                ignored++;
                continue;
            }

            var current = family === FAMILY_RP2040 ? 'RP2040'
                : family === FAMILY_RP2350 ? 'RP2350' : null;
            if (!current) {
                throw codedError('uf2.badFamily', 'Only YOLA ARM firmware is supported.');
            }
            var end = current === 'RP2040' ? 0x10180000 : 0x10380000;
            if (flags !== 0x2000 || size !== 256 || address % 256 ||
                address < FLASH_BASE || address > end - size) {
                throw codedError('uf2.badRange', 'Firmware write range is outside the program area.');
            }
            if ((chip && chip !== current) ||
                (expected !== null && expected !== count) ||
                !count || number >= count || numbers.has(number)) {
                throw codedError('uf2.badBlocks', 'UF2 blocks are duplicated, incomplete, or mixed chips.');
            }
            chip = current;
            expected = count;
            numbers.add(number);
            ranges.push([address, address + size]);
        }

        if (!chip || numbers.size !== expected || (ignored && chip !== 'RP2350')) {
            throw codedError('uf2.incomplete', 'UF2 file is incomplete.');
        }
        ranges.sort(function (a, b) { return a[0] - b[0]; });
        for (var i = 1; i < ranges.length; i++) {
            if (ranges[i][0] < ranges[i - 1][1]) {
                throw codedError('uf2.overlap', 'UF2 write ranges overlap.');
            }
        }
        if (ranges[0][0] !== FLASH_BASE) {
            throw codedError('uf2.badStart', 'Choose a complete firmware built from the program start.');
        }
        return { chip: chip, blocks: numbers.size };
    }

    /** 从 BOOTSEL 磁盘的 INFO_UF2.TXT 里识别芯片 */
    function bootChip(info) {
        var match = String(info).match(/^Board-ID:\s*(\S+)/mi);
        var board = match ? match[1] : '';
        if (/^RPI-RP2(?:$|[-_])/.test(board)) return 'RP2040';
        if (/^RP2350(?:$|[-_])/.test(board)) return 'RP2350';
        throw codedError('disk.bad', 'Not a firmware disk.');
    }

    /** 根据 bootrom 的 USB VID/PID 识别芯片 */
    function bootChipFromPid(vendorId, productId) {
        if (vendorId !== 0x2e8a) return null;
        if (productId === 0x0003) return 'RP2040';
        if (productId === 0x000f) return 'RP2350';
        return null;
    }

    /**
     * 从已校验的 UF2 重建 Flash 镜像（与 picotool 相同的零填充、4KB 对齐），
     * 避免写入时重新读取可能被替换的源文件。
     */
    function buildFlashImage(buffer, chip) {
        var view = new DataView(buffer);
        var bytes = new Uint8Array(buffer);
        var limit = chip === 'RP2040' ? 0x10180000 : chip === 'RP2350' ? 0x10380000 : 0;
        if (!limit) throw codedError('uf2.badChip', 'Unknown chip.');
        var blocks = [];
        var end = FLASH_BASE;
        for (var o = 0; o < buffer.byteLength; o += 512) {
            var family = view.getUint32(o + 28, true);
            if (family === FAMILY_RP2350_IGNORE) continue;
            var address = view.getUint32(o + 12, true);
            var size = view.getUint32(o + 16, true);
            if (address < FLASH_BASE || address + size > limit || address % 256) {
                throw codedError('uf2.badRange', 'Firmware write range is outside the program area.');
            }
            blocks.push({ address: address, size: size, offset: o + 32 });
            end = Math.max(end, address + size);
        }
        blocks.sort(function (a, b) { return a.address - b.address; });
        if (!blocks.length || blocks[0].address !== FLASH_BASE) {
            throw codedError('uf2.badStart', 'Choose a complete firmware built from the program start.');
        }
        var alignedEnd = Math.ceil(end / SECTOR_SIZE) * SECTOR_SIZE;
        if (alignedEnd > limit) {
            throw codedError('uf2.eraseRange', 'Erase range would cross the program area.');
        }
        var data = new Uint8Array(alignedEnd - FLASH_BASE);
        for (var i = 0; i < blocks.length; i++) {
            var block = blocks[i];
            data.set(bytes.subarray(block.offset, block.offset + block.size), block.address - FLASH_BASE);
        }
        return { base: FLASH_BASE, end: alignedEnd, data: data };
    }

    return {
        FLASH_BASE: FLASH_BASE,
        SECTOR_SIZE: SECTOR_SIZE,
        MAX_FILE_SIZE: MAX_FILE_SIZE,
        codedError: codedError,
        validateUF2: validateUF2,
        bootChip: bootChip,
        bootChipFromPid: bootChipFromPid,
        buildFlashImage: buildFlashImage
    };
})();
