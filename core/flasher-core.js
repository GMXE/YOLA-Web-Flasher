/*
 * GMXE Flasher - 业务核心：设备连接 / 识别 / 烧录。
 *
 * 依赖 core/dfu.js 与 core/dfuse.js（webdfu，ISC 许可）。
 * 协议细节全部下沉到 vendored 的 dfu/dfuse，这里只做：
 *   - 设备筛选与打开
 *   - 读取 DFU 功能描述符（传输大小 / manifest 特性）
 *   - 从内存映射推导目标地址（QSPI + 0x40000 / 内部 Flash 0x08000000）
 *   - 调用 DfuSe 完成擦除、写入、manifest
 *
 * 保持本文件不含 UI 相关代码，便于将来复用到 CLI / Electron。
 */
var GMXE = window.GMXE || {};
window.GMXE = GMXE;

GMXE.Flasher = (function () {
    'use strict';

    var QSPI_BASE = 0x90000000;
    var QSPI_APP_OFFSET = 0x40000; // 应用固件起始 = QSPI + 256KB

    function Flasher(hooks) {
        this.hooks = Object.assign(
            { log: function () {}, progress: function () {}, phase: function () {} },
            hooks || {}
        );
        this.usbDevice = null;
        this.device = null; // dfu.Device / dfuse.Device 实例
        this.info = null;
        this.opened = false;
    }

    Flasher.supported = function () {
        return typeof navigator !== 'undefined' && !!navigator.usb;
    };

    /** 弹出浏览器设备选择框（需用户手势触发） */
    Flasher.requestDevice = function () {
        return navigator.usb.requestDevice({ filters: [GMXE_TARGETS.USB_FILTER] });
    };

    Flasher.prototype._log = function (level, msg) {
        this.hooks.log(level, msg);
    };

    /** 打开并识别设备，返回信息对象 */
    Flasher.prototype.open = async function (usbDevice) {
        var interfaces = dfu.findDeviceDfuInterfaces(usbDevice);
        if (!interfaces.length) {
            throw new Error('所选设备不包含 DFU 接口，请确认设备已进入升级模式。');
        }

        // 优先选择 DFU 接口（protocol 0x02），而非 Runtime（0x01）
        var settings =
            interfaces.filter(function (i) {
                return i.alternate.interfaceProtocol === 0x02;
            })[0] || interfaces[0];

        var device = new dfu.Device(usbDevice, settings);
        await device.open();

        try {
            var func = await this._readFunctionalDescriptor(device);
            var isDfuse =
                !!(func && func.dfuVersion === 0x011a && settings.alternate.interfaceProtocol === 0x02);

            // DfuSe 的内存布局藏在接口字符串里，需在创建 dfuse 包装前解析出来
            if (isDfuse && !settings.name) {
                await this._loadInterfaceName(device, settings);
            }

            if (isDfuse) {
                // 复用已打开的 device_，仅换成 DfuSe 子类
                device = new dfuse.Device(usbDevice, settings);
            }
            this._bindLogging(device);

            var info = {
                vendorId: usbDevice.vendorId,
                productId: usbDevice.productId,
                productName: usbDevice.productName || '',
                manufacturerName: usbDevice.manufacturerName || '',
                serialNumber: usbDevice.serialNumber || '',
                transferSize: (func && func.transferSize) || 1024,
                manifestationTolerant: func ? func.manifestationTolerant : true,
                dfuVersion: func ? func.dfuVersion : null,
                isDfuse: isDfuse,
                address: null,
                memoryName: null,
                segments: []
            };

            if (isDfuse && device.memoryInfo && device.memoryInfo.segments.length) {
                info.memoryName = device.memoryInfo.name;
                info.segments = device.memoryInfo.segments;
                var seg = device.getFirstWritableSegment();
                if (seg) {
                    var start = seg.start;
                    // Daisy 内存映射首段从 QSPI 基址开始，应用实际在 +256KB
                    if (start === QSPI_BASE) {
                        start += QSPI_APP_OFFSET;
                    }
                    device.startAddress = start;
                    info.address = start;
                }
            } else if (isDfuse) {
                this._log('warn', '未能解析 DfuSe 内存布局字符串，无法确定烧录地址。');
            }

            this.usbDevice = usbDevice;
            this.device = device;
            this.info = info;
            this.opened = true;
            return info;
        } catch (err) {
            // 打开后若中途失败，释放设备，避免接口被占用
            try {
                await device.close();
            } catch (e) {
                /* 忽略 */
            }
            throw err;
        }
    };

    /** 执行烧录：擦除 -> 写入 -> manifest，结束后设备通常自动复位 */
    Flasher.prototype.flash = async function (data) {
        if (!this.opened || !this.device) {
            throw new Error('设备未连接。');
        }
        if (!this.info.isDfuse) {
            throw new Error('该设备的 DFU 实现不是 DfuSe，暂不支持烧录。');
        }
        var dev = this.device;
        if (typeof dev.startAddress !== 'number' || isNaN(dev.startAddress)) {
            throw new Error('无法从设备内存映射确定烧录地址。');
        }

        // 若设备停在错误态，先清空
        try {
            var st = await dev.getStatus();
            if (st.state === dfu.dfuERROR) {
                await dev.clearStatus();
            }
        } catch (e) {
            /* 忽略 */
        }

        await dev.do_download(this.info.transferSize, data, this.info.manifestationTolerant);

        // DfuSe 设备通常在 manifest 后自动复位（非 manifest tolerant）
        if (!this.info.manifestationTolerant) {
            this.opened = false;
            this.device = null;
        }
    };

    Flasher.prototype.close = async function () {
        if (this.device) {
            try {
                await this.device.close();
            } catch (e) {
                /* 忽略 */
            }
        }
        this.opened = false;
        this.device = null;
        this.usbDevice = null;
        this.info = null;
    };

    // ---- 内部工具 ----------------------------------------------------------

    Flasher.prototype._bindLogging = function (device) {
        var self = this;
        device.logDebug = function () {};
        device.logInfo = function (msg) {
            self._phaseFromLog(msg);
            self._log('info', msg);
        };
        device.logWarning = function (msg) {
            self._log('warn', msg);
        };
        device.logError = function (msg) {
            self._log('error', msg);
        };
        device.logProgress = function (done, total) {
            self.hooks.progress(done, typeof total === 'undefined' ? null : total);
        };
    };

    Flasher.prototype._phaseFromLog = function (msg) {
        if (/erasing/i.test(msg)) {
            this.hooks.phase('erase');
        } else if (/copying data/i.test(msg)) {
            this.hooks.phase('write');
        } else if (/manifesting/i.test(msg)) {
            this.hooks.phase('manifest');
        }
    };

    /**
     * 接口名字符串（DfuSe 的内存布局）有时不会被浏览器自动读出，
     * 此时用已打开的设备手动读取一次。
     */
    Flasher.prototype._loadInterfaceName = async function (device, settings) {
        try {
            var mapping = await device.readInterfaceNames();
            var c = settings.configuration.configurationValue;
            var n = settings['interface'].interfaceNumber;
            var a = settings.alternate.alternateSetting;
            var byConfig = mapping && mapping[c];
            var byIntf = byConfig && byConfig[n];
            if (byIntf && byIntf[a] != null) {
                settings.name = byIntf[a];
            }
        } catch (e) {
            this._log('warn', '读取 DFU 内存布局字符串失败：' + e);
        }
    };

    Flasher.prototype._readFunctionalDescriptor = function (device) {
        return device.readConfigurationDescriptor(0).then(
            function (data) {
                var configDesc = dfu.parseConfigurationDescriptor(data);
                var funcDesc = null;
                var configValue = device.settings.configuration.configurationValue;
                if (configDesc.bConfigurationValue === configValue) {
                    for (var i = 0; i < configDesc.descriptors.length; i++) {
                        var d = configDesc.descriptors[i];
                        if (d.bDescriptorType === 0x21 && d.hasOwnProperty('bcdDFUVersion')) {
                            funcDesc = d;
                            break;
                        }
                    }
                }
                if (!funcDesc) {
                    return {};
                }
                return {
                    willDetach: (funcDesc.bmAttributes & 0x08) !== 0,
                    manifestationTolerant: (funcDesc.bmAttributes & 0x04) !== 0,
                    canUpload: (funcDesc.bmAttributes & 0x02) !== 0,
                    canDnload: (funcDesc.bmAttributes & 0x01) !== 0,
                    transferSize: funcDesc.wTransferSize,
                    detachTimeOut: funcDesc.wDetachTimeOut,
                    dfuVersion: funcDesc.bcdDFUVersion
                };
            },
            function () {
                return {};
            }
        );
    };

    return Flasher;
})();
