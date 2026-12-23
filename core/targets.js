/*
 * GMXE Flasher - 烧录模式/目标配置。
 *
 * 所有与产品相关的常量集中在此，方便维护与移植。
 * 实际烧录地址由设备 DFU 内存映射自动推导（见 flasher-core.js），
 * 这里的 expectedAddress 仅用于「模式与设备匹配性」的校验提示。
 */
var GMXE_TARGETS = {
    firmware: {
        id: 'firmware',
        label: '固件升级',
        badge: '常规',
        // Daisy bootloader：应用固件存放于 QSPI + 256KB 偏移
        expectedAddress: 0x90040000,
        maxSize: 7.5 * 1024 * 1024, // DfuSe 布局实际可寻址约 7.5MB
        fileHint: '选择正式固件 .bin（需以 APP_TYPE=BOOT_QSPI 编译）',
        guideTitle: '进入升级模式',
        enterSteps: [
            '用 USB-C 数据线将 YOLA VOICE 侧面的 USB-C 接口连接到电脑。',
            '同时按住 YOLA VOICE 上的 CONFIG + 和 − 键。等 YOLA 屏幕显示「Update Voice」后，选择「Yes」进入升级模式。',
            '点击「连接设备」，在弹窗中选择「YOLA Voice ex」，再点击「连接」。',
            '在「选择固件」中打开 YOLA VOICE 固件文件（.bin）。',
            '点击「开始烧录」，保持连接。烧录完成后，YOLA 会自动重新连接 YOLA VOICE。屏幕显示「Ready」就可以使用了。'
        ]
    },

    bootloader: {
        id: 'bootloader',
        label: 'Bootloader 烧录',
        badge: '首次 / 恢复',
        // STM32 系统 bootloader：Daisy bootloader 本体写在内部 Flash
        expectedAddress: 0x08000000,
        maxSize: 128 * 1024, // STM32H750 内部 Flash 128KB
        fileHint: '选择 bootloader .bin，或从上方内置版本中选择',
        guideTitle: 'Bootloader 烧录步骤',
        notice: '常规升级 YOLA VOICE 固件请用「固件升级」。只有修复或升级 Bootloader 时才需要此模式。请使用 GXD DSP 板上的原生 USB-C 测试接口，接口位置见 GXD DSP 板文档。',
        enterSteps: [
            '用 USB-C 数据线将测试接口连接到电脑。',
            '按住 BOOT 键，按一下 RESET 键并松开，最后松开 BOOT 键，进入 STM32 系统 DFU 模式。',
            '点击「连接设备」，在弹窗中选择 DFU 设备，再点击「连接」。',
            '在「内置 Bootloader 版本」中选择要烧录的版本。',
            '点击「开始烧录」。烧录完成前请勿拔线。'
        ],
        firmwareDir: '../firmware/bootloader/',
        bundled: [
            {
                id: 'gxd-2s',
                label: 'GXD_2s_boot_v1.0.bin',
                file: 'GXD_2s_boot_v1.0.bin',
                recommended: true
            },
            {
                id: 'gxd-test',
                label: 'GXD_test_boot_v1.0.bin',
                file: 'GXD_test_boot_v1.0.bin'
            }
        ]
    }
};

// USB 过滤：Daisy bootloader 与 STM32 系统 bootloader 均为 0x0483:0xDF11
GMXE_TARGETS.USB_FILTER = { vendorId: 0x0483, productId: 0xDF11 };
GMXE_TARGETS.DEFAULT = 'firmware';

/*
 * 英文文案覆盖：结构与上方各模式一一对应，只覆盖用户可见字段；
 * 中文为基准文案，直接写在上面各模式里。
 * 页面按当前语言读取：zh 用基准字段，en 用这里覆盖后的字段。
 */
GMXE_TARGETS.EN = {
    firmware: {
        label: 'Firmware Update',
        badge: 'Standard',
        fileHint: 'Choose a production firmware .bin (built with APP_TYPE=BOOT_QSPI)',
        guideTitle: 'Enter update mode',
        enterSteps: [
            'Use a USB-C data cable to connect the USB-C port on the side of YOLA VOICE to your computer.',
            'Hold down the CONFIG + and − buttons on YOLA VOICE together. When “Update Voice” appears on the YOLA screen, select “Yes” to enter update mode.',
            'Click “Connect device”, select “YOLA Voice ex” in the pop-up, then click “Connect”.',
            'Under “Choose firmware”, open the YOLA VOICE firmware file (.bin).',
            'Click “Flash now” and keep the cable connected. Once flashing finishes, YOLA reconnects to YOLA VOICE automatically. When the screen shows “Ready”, you can use it again.'
        ]
    },

    bootloader: {
        label: 'Bootloader Flash',
        badge: 'First time / Recovery',
        fileHint: 'Choose a bootloader .bin, or pick a bundled version above',
        guideTitle: 'How to flash the bootloader',
        notice: 'For regular YOLA VOICE updates, use “Firmware Update”. Use this mode only to repair or update the bootloader. You’ll need the built-in USB-C test port on the GXD DSP board. See the board documentation for its location.',
        enterSteps: [
            'Connect the test port to your computer with a USB-C data cable.',
            'Hold down BOOT, press and release RESET, then release BOOT to enter STM32 system DFU mode.',
            'Click “Connect device”, select the DFU device in the pop-up, then click “Connect”.',
            'Choose a version under “Bundled bootloader version”.',
            'Click “Flash now”. Keep the cable connected until flashing finishes.'
        ]
    }
};

/*
 * YOLA（RP2350）烧录配置。
 *
 * YOLA 运行态通过 USB 串口复位进入 BOOTSEL，随后通过 WebUSB PICOBOOT 写入；
 * 串口与 bootrom 的 VID/PID 只用于内部过滤，不在界面展示。
 */
GMXE_TARGETS.controller = {
    serialFilter: { usbVendorId: 0xcafe, usbProductId: 0x4009 },
    bootFilters: [
        { vendorId: 0x2e8a, productId: 0x0003 }, // RP2040
        { vendorId: 0x2e8a, productId: 0x000f }  // RP2350
    ],
    maxFileSize: 16 * 1024 * 1024,
    diskInfoFile: 'INFO_UF2.TXT',
    diskTargetName: 'YOLA_UPDATE.UF2',
    autoWaitMs: 12000,
    autoPollMs: 250
};

GMXE_TARGETS.VERSION = '0.1.0';

// 仅桌面预加载脚本提供此标记，单文件网页构建也排除此区段。
// BEGIN DESKTOP
if (typeof GMXE_DESKTOP !== 'undefined' && GMXE_DESKTOP) {
    GMXE_TARGETS.bootloader.bundled.push(
        { id: 'yola-ext', label: 'yola_ext.bin (short time)', file: 'yola_ext.bin' },
        { id: 'yola-int', label: 'yola_int.bin (short time)', file: 'yola_int.bin' }
    );
}
// END DESKTOP
