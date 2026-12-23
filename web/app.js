/*
 * YOLA 整合烧录工具 - 页面逻辑。
 *
 * 协议核心在 core/：
 *   - YOLA Voice：GMXE.Flasher（WebUSB DFU/DfuSe）
 *   - YOLA：GMXE.UF2 + GMXE.PicoBoot（Web Serial 复位 + WebUSB PICOBOOT）
 * 本文件只负责界面状态、浏览器权限流程与文案，不拼接协议报文。
 */
(function () {
    'use strict';

    // ------------------------------------------------------------------
    // 双语文案
    // ------------------------------------------------------------------

    var I18N = {
        zh: {
            docTitle: 'GMXE · YOLA 系统更新',
            brandSub: 'YOLA 系统更新',
            schemeMonoTitle: '配色：墨黑',
            schemeSignalTitle: '配色：信号绿',
            schemeCobaltTitle: '配色：钴蓝',
            tabCtrlName: 'YOLA',
            tabVoiceName: 'YOLA Voice',
            tabLocked: '更新进行中，完成后再切换设备。',

            statusIdle: '未连接',
            statusBoot: '等待继续',
            statusFlashing: '更新中',
            statusDone: '已完成',
            statusError: '失败',
            statusConnected: '已连接',

            /* ---------- YOLA（控制器） ---------- */
            ctrlTitle: '更新 YOLA 固件',
            ctrlSubtitle: '选好固件，点击「开始更新」。',
            ctrlTip1: '只连接一台 YOLA 设备，关掉串口监视器和调试页面。',
            ctrlTip2: '第一次更新会弹出两次设备选择；同一台设备以后再更新会自动完成，换一块板子需要重新选择一次。',
            ctrlTip3: '设备屏幕变黑是正常现象。',
            ctrlTip4: '更新过程中不要拔掉 USB 线。',
            ctrlChooseBtn: '选择固件…',
            ctrlFileNone: '尚未选择固件',
            ctrlFileInvalid: '固件无效',
            ctrlTroubleSummary: '遇到问题？点这里看办法',
            ctrlTroubleBlackText: '新板或设备已黑屏 / 出现更新磁盘？点「开始更新」旁边的「出厂 / 新板烧入」，直接选择 USB 设备烧入。',
            ctrlHelpBlack: '出厂 / 新板烧入',
            ctrlHelpReset: '重新开始',
            ctrlTroubleStartAgain: '如果列表里还是没有设备：先拔掉 USB，按住设备上的 BOOTSEL 小按钮不放，再插上 USB，等屏幕变黑后松手，然后重新点「开始更新」。',
            ctrlTroubleDisk: '一直找不到 USB 设备？电脑桌面可能出现一个 YOLA 更新磁盘。可以改用这个磁盘写入：',
            ctrlHelpDisk: '改用拖文件方式',
            ctrlTroubleSave: '也可以点「保存固件文件」，再把它拖进那个磁盘。',
            ctrlHelpSave: '保存固件文件',
            ctrlTroubleNote: 'Windows 首次使用如无法识别设备，请安装 WinUSB 驱动（Zadig）。如果浏览器拦截页面，请用 HTTPS 或 localhost 打开。',

            ctrlNeedFile: '请先选择 YOLA 固件。',
            ctrlReady: '连接设备后，点击「开始更新」。新板或设备已黑屏 / 出现磁盘时，请点旁边的「出厂 / 新板烧入」。',
            ctrlNoSerial: '当前浏览器不支持串口授权，请用 Chrome / Edge 打开；新板或设备已黑屏 / 出现磁盘时请点「出厂 / 新板烧入」。',
            ctrlSerialPick: '请在弹窗里选择你的 YOLA 设备，然后点「连接」。',
            ctrlSerialConnecting: '正在连接设备…',
            ctrlSerialCancelled: '已取消选择。如果是新板或设备已黑屏 / 出现磁盘，请点「出厂 / 新板烧入」；否则再点一次「开始更新」。',
            ctrlSerialFail: '连接设备失败。请检查 USB 线并关闭其他串口工具。如果是新板或设备已黑屏 / 出现磁盘，请点「出厂 / 新板烧入」。',
            ctrlNeedPick: '设备正在重启，屏幕变黑是正常的。请点击「继续烧入…」，在弹窗里选择 YOLA 启动设备。',
            ctrlAutoWaiting: '设备正在重启，屏幕变黑是正常过程。正在等它重新出现并自动继续更新，请勿拔线…',
            ctrlAutoMultiple: '发现不止一台等待更新的设备。请点击「继续烧入…」，选中正确的 YOLA 设备。',
            ctrlBootDirect: '请点击「继续烧入…」，在弹窗里选中 YOLA 启动设备。',
            ctrlBootPick: '请在弹窗里选中 YOLA 启动设备。',
            ctrlWriting: '正在写入并核对，请勿拔线…',
            ctrlSuccessUsb: '更新完成！YOLA 会自动重启。请等屏幕亮起，确认版本并试一下演奏功能。',
            ctrlUsbCancel: '没有选择设备。请点击「继续烧入…」重试。',
            ctrlUsbNotComplete: '更新没有完成：{detail}。请保持 USB 连接并点击「继续烧入…」重试；如果还是不行，请按住 BOOTSEL 按钮重新插上 USB。',
            ctrlDiskPick: '请点击「继续烧入…」，选中 YOLA 磁盘，并点「允许」让页面写入。',
            ctrlFolderWriting: '正在写入磁盘，请勿拔线…',
            ctrlFolderSuccess: '固件已复制。请等设备重启，然后在屏幕上确认版本并试一下演奏功能。',
            ctrlFolderCancel: '已取消选择磁盘。请点击「继续烧入…」重试。',
            ctrlFolderUncertain: '复制结果未确认，设备可能已重启或没有写完整。请先看设备屏幕；如果屏幕还是黑的，请按住 BOOTSEL 重新插上 USB 后再试。',
            ctrlFolderBeforeWrite: '还没有写入：{detail}。请选中 YOLA 更新磁盘根目录，或者保存固件文件后把它拖进那个磁盘。',
            ctrlRetryReset: '请关闭其他串口工具，再点一次「开始更新」。',
            ctrlSaved: '已保存固件文件，可手动拖入 YOLA 更新磁盘。',
            ctrlUnsupportedSecure: '请用 HTTPS 或 localhost 打开这个页面。',
            ctrlUnsupportedBrowser: '请使用电脑上的 Chrome 或 Edge。也可以展开下面的说明，用拖文件方式烧入。',

            btnStartUpdate: '开始更新',
            btnContinueUpdate: '继续烧入…',
            btnBusy: '正在处理…',

            fileOk: '检查通过',
            phaseReady: '准备中…',
            phaseErase: '擦除中…',
            phaseWrite: '写入中…',
            phaseCopy: '复制固件…',
            phaseVerify: '回读校验…',
            phaseManifest: '完成中…',
            phaseDone: '完成',

            'err.uf2.badSize': '固件文件大小不对，请重新获取 YOLA 固件。',
            'err.uf2.badBlock': '固件文件损坏，请重新获取。',
            'err.uf2.badSpecialBlock': '固件里有无法识别的数据块，请重新获取。',
            'err.uf2.badFamily': '只能选择 YOLA 的 ARM 固件。',
            'err.uf2.badRange': '固件写入范围超出程序区，可能覆盖设置和校准，已阻止烧入。',
            'err.uf2.badBlocks': '固件数据块重复或型号混在一起，请重新获取。',
            'err.uf2.incomplete': '固件文件不完整，请重新获取。',
            'err.uf2.overlap': '固件写入地址重叠，已阻止烧入。',
            'err.uf2.badStart': '请选择从程序开头构建的完整固件。',
            'err.uf2.badChip': '固件型号无法识别，已阻止烧入。',
            'err.uf2.eraseRange': '擦除范围超出程序区，已阻止烧入。',
            'err.disk.bad': '没认出这个磁盘。请选择 YOLA 更新磁盘的根目录。',
            'err.disk.badInfo': '磁盘信息异常，请换正确磁盘重试。',
            'err.disk.chipMismatch': '选错固件了：这台设备与所选固件不匹配。没有写入任何内容，请换正确固件再试。',
            'err.boot.unsupportedDevice': '选中的不是可写入的设备。请重新选择 YOLA 启动设备。',
            'err.boot.chipMismatch': '选错固件了：这台设备与所选固件不匹配。没有写入任何内容，请换正确固件再试。',
            'err.boot.noInterface': '选中的设备还没准备好。请确认设备屏幕是黑的，再试一次。',
            'err.usb.timeout': '设备没有及时回应，可能已经断开。请重新插线后再试。',
            'err.usb.control': 'USB 通信失败（{status}）。请重新插线后再试。',
            'err.usb.write': 'USB 写入失败（{status}）。请重新插线后再试。',
            'err.usb.writeLength': 'USB 写入长度不对。请重新插线后再试。',
            'err.usb.read': 'USB 读取失败（{status}）。请重新插线后再试。',
            'err.usb.readLength': 'USB 读取长度不对。请重新插线后再试。',
            'err.usb.deviceStatus': '设备拒绝了这次写入（{statusText}）。请点击「继续烧入…」重试；如果还不行，请按住 BOOTSEL 按钮重新插上 USB。',
            'err.usb.command': 'USB 通信出错。请重新插线后再试。',
            'err.verify.failed': '写入后核对不一致，设备可能没有写成功。请重新烧入。',
            'err.reboot.unconfirmed': '固件已经写入并核对完成，但设备没有自动重启。请拔掉 USB 再插上，然后看屏幕是否亮起并确认版本。',
            'pbstatus.1': '不支持的命令',
            'pbstatus.2': '命令长度不对',
            'pbstatus.3': '传输长度不对',
            'pbstatus.4': '写入位置被拒绝',
            'pbstatus.5': '对齐被拒绝',
            'pbstatus.6': '写入顺序冲突',
            'pbstatus.7': '设备正在重启',
            'pbstatus.8': '未知错误',
            'pbstatus.9': '设备状态不对',
            'pbstatus.10': '没有权限',
            'pbstatus.11': '参数不对',
            'pbstatus.12': '缓冲区太小',
            'pbstatus.13': '前置条件不满足',
            'pbstatus.14': '数据已变化',
            'pbstatus.15': '数据无效',
            'pbstatus.16': '没有找到',
            'pbstatus.17': '不支持这次修改',

            /* ---------- YOLA Voice ---------- */
            noticeTitle: '注意事项',
            voiceStep1: '连接设备',
            voiceStep2: '选择固件',
            voiceStep3: '烧录',
            voiceBundledLabel: '内置 Bootloader 版本',
            voiceDropzoneHtml: '点击选择，或将 <span class="mono">.bin</span> 固件文件拖到此处',
            voiceLogSummary: '查看日志',
            btnConnect: '连接设备',
            btnDisconnect: '断开连接',
            btnFlashVoice: '开始烧录',
            voiceConnIdle: '尚未连接。先让设备进入升级模式，再点击「连接设备」。',
            voiceConnRequesting: '正在请求设备…',
            voiceConnFail: '连接失败：{detail}',
            voiceCancelled: '已取消选择设备。准备好后再点一次「连接设备」。',
            voiceDisconnected: '已断开。',
            voiceUnplugged: '设备已断开。',
            voiceUnsupported: '当前环境不支持 WebUSB 更新。请使用桌面 Chrome / Edge，并通过 HTTPS 或 localhost 打开本页面。',
            voiceAddrMatch: '设备已连接，烧录地址匹配（{addr}）。',
            voiceAddrMismatch: '注意：设备地址 {actual} 与当前模式「{mode}」预期的 {expected} 不一致，请确认模式是否正确。',
            voiceNoMemory: '已连接，但无法识别烧录地址，不能烧录。请确认设备已进入升级模式。',
            voicePrompt: '连接设备并选择固件后，点击「开始烧录」。',
            voiceStatusFlashing: '烧录中，请勿拔出设备…',
            voiceDoneAuto: '烧录成功！设备将自动复位并运行新固件。',
            voiceDoneManual: '烧录成功！请复位设备以运行新固件。',
            voiceFlashFail: '烧录失败：{detail}',
            voiceLoadBundledFail: '加载内置 Bootloader 失败：{detail}',
            errVoiceEmpty: '固件文件是空的。',
            errVoiceTooLarge: '文件过大（{size}），超过上限 {max}。',
            errVoiceRead: '无法读取固件文件，请重新选择。',
            voiceLogConnected: '已连接：{name}（{vendor}:{product}）',
            voiceLogAddr: '识别到烧录地址 {addr}（传输块 {block} B）',
            voiceLogFile: '已选择固件：{name}（{size}）',
            voiceLogStart: '开始烧录：{name}（{size}） → {addr}',
            voiceLogDone: '烧录成功。',
            voiceLogFail: '烧录失败：{detail}',
            infoProduct: '产品：',
            infoVendor: '厂商：',
            infoSerial: '序列号：',
            infoMemMap: '内存映射：',
            infoAddr: '烧录地址：',
            unknown: '(未知)',
            none: '(无)',
            unrecognized: '(未识别)',

            footBrowser: '仅支持桌面 Chrome / Edge；页面需要 HTTPS 或 localhost。',
            footDriver: 'Windows 首次使用如无法识别设备，可能需要安装 WinUSB 驱动（Zadig）。',
            footNote: '请使用可信来源的固件；写入期间不要拔线。'
        },
        en: {
            docTitle: 'GMXE · YOLA System Updater',
            brandSub: 'YOLA System Updater',
            schemeMonoTitle: 'Scheme: Ink',
            schemeSignalTitle: 'Scheme: Signal green',
            schemeCobaltTitle: 'Scheme: Cobalt',
            tabCtrlName: 'YOLA',
            tabVoiceName: 'YOLA Voice',
            tabLocked: 'Update in progress — finish before switching devices.',

            statusIdle: 'Not connected',
            statusBoot: 'Waiting',
            statusFlashing: 'Updating',
            statusDone: 'Done',
            statusError: 'Failed',
            statusConnected: 'Connected',

            ctrlTitle: 'Update YOLA Firmware',
            ctrlSubtitle: 'Choose firmware, then click “Start update”.',
            ctrlTip1: 'Connect only one YOLA device and close serial monitors or debug pages.',
            ctrlTip2: 'The first update asks you to pick a device twice. Later updates of the same device run automatically; another board asks once again.',
            ctrlTip3: 'A black device screen is normal.',
            ctrlTip4: 'Do not unplug the USB cable during the update.',
            ctrlChooseBtn: 'Choose firmware…',
            ctrlFileNone: 'No firmware chosen',
            ctrlFileInvalid: 'Invalid firmware',
            ctrlTroubleSummary: 'Trouble connecting or updating?',
            ctrlTroubleBlackText: 'New board, or device stuck with a black screen / update disk? Click “Factory / new board” next to Start update to pick the USB update device directly.',
            ctrlHelpBlack: 'Factory / new board',
            ctrlHelpReset: 'Start over',
            ctrlTroubleStartAgain: 'If a device still does not appear: unplug USB, hold the small BOOTSEL button, plug USB back in, release it after the screen turns black, then click “Start update” again.',
            ctrlTroubleDisk: 'Still cannot find a USB device? The computer may show a YOLA update disk. You can write the firmware through that disk instead:',
            ctrlHelpDisk: 'Use disk method',
            ctrlTroubleSave: 'You can also save the checked firmware file and drag it into that disk yourself.',
            ctrlHelpSave: 'Save firmware file',
            ctrlTroubleNote: 'On Windows, if the device is not recognized, install the WinUSB driver (Zadig). If the browser blocks the page, open it over HTTPS or localhost.',

            ctrlNeedFile: 'Choose YOLA firmware first.',
            ctrlReady: 'Connect the device, then click “Start update”. For a new board or a device with a black screen / update disk, click “Factory / new board” next to it.',
            ctrlNoSerial: 'This browser does not support serial permission. Use Chrome or Edge, or click “Factory / new board” for a new board or a device with a black screen / update disk.',
            ctrlSerialPick: 'Pick your YOLA device in the pop-up, then click “Connect”.',
            ctrlSerialConnecting: 'Connecting to the device…',
            ctrlSerialCancelled: 'Selection cancelled. For a new board or a device with a black screen / update disk, click “Factory / new board”; otherwise click “Start update” again.',
            ctrlSerialFail: 'Could not connect to the device. Check the USB cable and close other serial tools. For a new board or a device with a black screen / update disk, click “Factory / new board”.',
            ctrlNeedPick: 'The device is restarting — a black screen is normal. Click “Continue update…” and pick the YOLA boot device in the pop-up.',
            ctrlAutoWaiting: 'The device is restarting. A black screen is normal. Waiting for it to come back and continuing automatically. Do not unplug the cable…',
            ctrlAutoMultiple: 'Found more than one device waiting to be updated. Click “Continue update…” and pick the right YOLA device.',
            ctrlBootDirect: 'Click “Continue update…” and pick the YOLA boot device in the pop-up.',
            ctrlBootPick: 'Pick the YOLA boot device in the pop-up.',
            ctrlWriting: 'Writing and checking the firmware. Do not unplug the cable…',
            ctrlSuccessUsb: 'Update complete! YOLA will restart. Wait for the screen to turn on, check the version, and try playing.',
            ctrlUsbCancel: 'No device selected. Click “Continue update…” to try again.',
            ctrlUsbNotComplete: 'The update did not finish: {detail}. Keep the USB cable connected and click “Continue update…” to try again. If it still fails, hold BOOTSEL while plugging USB back in.',
            ctrlDiskPick: 'Click “Continue update…”, select the YOLA disk, and click “Allow” to let the page write to it.',
            ctrlFolderWriting: 'Copying firmware to the disk. Do not unplug the cable…',
            ctrlFolderSuccess: 'Firmware copied. Wait for the device to restart, then check the version on the screen and try playing.',
            ctrlFolderCancel: 'Disk selection cancelled. Click “Continue update…” to try again.',
            ctrlFolderUncertain: 'Copy result unconfirmed. The device may have restarted or the copy may be incomplete. Check the device; if the screen is still black, re-plug USB while holding BOOTSEL and try again.',
            ctrlFolderBeforeWrite: 'Nothing was written: {detail}. Pick the YOLA update disk root folder, or save the firmware file and drag it into that disk.',
            ctrlRetryReset: 'Close other serial tools, then click “Start update” again.',
            ctrlSaved: 'Firmware file saved. Drag it into the YOLA update disk manually.',
            ctrlUnsupportedSecure: 'Open this page over HTTPS or localhost.',
            ctrlUnsupportedBrowser: 'Use desktop Chrome or Edge. You can also open the section below to use the disk method or drag the firmware file into the disk.',

            btnStartUpdate: 'Start update',
            btnContinueUpdate: 'Continue update…',
            btnBusy: 'Working…',

            fileOk: 'Checks passed',
            phaseReady: 'Preparing…',
            phaseErase: 'Erasing…',
            phaseWrite: 'Writing…',
            phaseCopy: 'Copying…',
            phaseVerify: 'Verifying…',
            phaseManifest: 'Finishing…',
            phaseDone: 'Done',

            'err.uf2.badSize': 'Invalid firmware file size. Get the YOLA firmware again.',
            'err.uf2.badBlock': 'The firmware file is damaged. Get it again.',
            'err.uf2.badSpecialBlock': 'The firmware contains an unsupported special block. Get it again.',
            'err.uf2.badFamily': 'Choose YOLA ARM firmware.',
            'err.uf2.badRange': 'The firmware write range goes past the program area and could overwrite settings or calibration. Update stopped.',
            'err.uf2.badBlocks': 'The firmware has duplicate blocks or mixed chips. Get it again.',
            'err.uf2.incomplete': 'The firmware file is incomplete. Get it again.',
            'err.uf2.overlap': 'The firmware write ranges overlap. Update stopped.',
            'err.uf2.badStart': 'Choose a complete firmware built from the program start.',
            'err.uf2.badChip': 'Firmware chip could not be identified. Update stopped.',
            'err.uf2.eraseRange': 'The erase range goes past the program area. Update stopped.',
            'err.disk.bad': 'This disk is not recognized. Pick the YOLA update disk root folder.',
            'err.disk.badInfo': 'The disk information looks wrong. Try again with the correct disk.',
            'err.disk.chipMismatch': 'Wrong firmware: this device and the selected firmware do not match. Nothing was written. Choose the correct firmware and try again.',
            'err.boot.unsupportedDevice': 'That is not the right device. Pick the YOLA boot device.',
            'err.boot.chipMismatch': 'Wrong firmware: this device and the selected firmware do not match. Nothing was written. Choose the correct firmware and try again.',
            'err.boot.noInterface': 'The selected device is not ready. Make sure its screen is black, then try again.',
            'err.usb.timeout': 'The device did not respond in time. It may be disconnected. Reconnect the USB cable and try again.',
            'err.usb.control': 'USB communication failed ({status}). Reconnect the USB cable and try again.',
            'err.usb.write': 'USB write failed ({status}). Reconnect the USB cable and try again.',
            'err.usb.writeLength': 'USB write length was wrong. Reconnect the USB cable and try again.',
            'err.usb.read': 'USB read failed ({status}). Reconnect the USB cable and try again.',
            'err.usb.readLength': 'USB read length was wrong. Reconnect the USB cable and try again.',
            'err.usb.deviceStatus': 'The device rejected this write ({statusText}). Click “Continue update…” to retry; if it still fails, hold BOOTSEL while plugging USB back in.',
            'err.usb.command': 'USB communication failed. Reconnect the USB cable and try again.',
            'err.verify.failed': 'The written firmware did not match when checked back. It may not be complete. Please update again.',
            'err.reboot.unconfirmed': 'Firmware was written and checked, but the device did not restart automatically. Unplug USB, plug it back in, then check that the screen turns on and shows the new version.',
            'pbstatus.1': 'unknown command',
            'pbstatus.2': 'bad command length',
            'pbstatus.3': 'bad transfer length',
            'pbstatus.4': 'address rejected',
            'pbstatus.5': 'alignment rejected',
            'pbstatus.6': 'interleaved write',
            'pbstatus.7': 'device is restarting',
            'pbstatus.8': 'unknown error',
            'pbstatus.9': 'device state error',
            'pbstatus.10': 'not allowed',
            'pbstatus.11': 'invalid argument',
            'pbstatus.12': 'buffer too small',
            'pbstatus.13': 'precondition not met',
            'pbstatus.14': 'data changed',
            'pbstatus.15': 'invalid data',
            'pbstatus.16': 'not found',
            'pbstatus.17': 'unsupported change',

            noticeTitle: 'Before you flash',
            voiceStep1: 'Connect device',
            voiceStep2: 'Choose firmware',
            voiceStep3: 'Flash',
            voiceBundledLabel: 'Bundled bootloader version',
            voiceDropzoneHtml: 'Click to choose, or drop a <span class="mono">.bin</span> firmware file here',
            voiceLogSummary: 'View log',
            btnConnect: 'Connect device',
            btnDisconnect: 'Disconnect',
            btnFlashVoice: 'Flash now',
            voiceConnIdle: 'Not connected. Put the device into update mode, then click “Connect device”.',
            voiceConnRequesting: 'Requesting device…',
            voiceConnFail: 'Connection failed: {detail}',
            voiceCancelled: 'Device selection cancelled. Click “Connect device” again when ready.',
            voiceDisconnected: 'Disconnected.',
            voiceUnplugged: 'Device unplugged.',
            voiceUnsupported: 'WebUSB updating is not available here. Use desktop Chrome / Edge and open this page over HTTPS or localhost.',
            voiceAddrMatch: 'Device connected, flash address matches ({addr}).',
            voiceAddrMismatch: 'Note: device address {actual} does not match the expected {expected} for the current mode ({mode}). Please double-check the mode.',
            voiceNoMemory: 'Connected, but no flash address was detected, so flashing is unavailable. Make sure the device is in update mode.',
            voicePrompt: 'Connect the device and choose firmware, then click “Flash now”.',
            voiceStatusFlashing: 'Flashing — do not unplug the device…',
            voiceDoneAuto: 'Flash successful! The device will reset and run the new firmware.',
            voiceDoneManual: 'Flash successful! Reset the device to run the new firmware.',
            voiceFlashFail: 'Flash failed: {detail}',
            voiceLoadBundledFail: 'Failed to load the bundled bootloader: {detail}',
            errVoiceEmpty: 'The firmware file is empty.',
            errVoiceTooLarge: 'File too large ({size}); the limit is {max}.',
            errVoiceRead: 'Could not read the firmware file. Choose it again.',
            voiceLogConnected: 'Connected: {name} ({vendor}:{product})',
            voiceLogAddr: 'Flash address {addr} (transfer block {block} B)',
            voiceLogFile: 'Firmware selected: {name} ({size})',
            voiceLogStart: 'Flashing {name} ({size}) → {addr}',
            voiceLogDone: 'Flash succeeded.',
            voiceLogFail: 'Flash failed: {detail}',
            infoProduct: 'Product: ',
            infoVendor: 'Vendor: ',
            infoSerial: 'Serial: ',
            infoMemMap: 'Memory map: ',
            infoAddr: 'Flash address: ',
            unknown: '(unknown)',
            none: '(none)',
            unrecognized: '(undetected)',

            footBrowser: 'Desktop Chrome / Edge only. The page needs HTTPS or localhost.',
            footDriver: 'On Windows, if a device is not recognized, you may need the WinUSB driver (Zadig).',
            footNote: 'Use firmware from a trusted source; do not unplug the cable during writing.'
        }
    };

    // ------------------------------------------------------------------
    // 状态 / 工具函数
    // ------------------------------------------------------------------

    var lang = 'zh';
    var scheme = 'mono';
    try {
        if (localStorage.getItem('gmxe-lang') === 'en') lang = 'en';
        if (localStorage.getItem('mpe.updater.lang') === 'zh') lang = 'zh';
    } catch (e) { /* 隐私模式等场景保持默认 */ }
    var q = location.search.match(/[?&]lang=(zh|en)\b/);
    if (q) lang = q[1];
    var sm = location.search.match(/[?&]scheme=(mono|signal|cobalt)\b/);
    if (sm) scheme = sm[1];
    try {
        var savedScheme = localStorage.getItem('gmxe-scheme');
        if (!sm && (savedScheme === 'mono' || savedScheme === 'signal' || savedScheme === 'cobalt')) {
            scheme = savedScheme;
        }
    } catch (e2) { /* 忽略 */ }

    var currentView = 'controller';
    var busyOwner = null; // 'controller' | 'voice' | null

    function t(key, vars) {
        var table = I18N[lang] || I18N.zh;
        var s = table[key];
        if (s === undefined) s = I18N.zh[key];
        if (s === undefined) return key;
        if (!vars) return String(s);
        return String(s).replace(/\{(\w+)\}/g, function (m, k) {
            return vars[k] === undefined ? '' : String(vars[k]);
        });
    }

    function resolveTarget(key) {
        var tgt = GMXE_TARGETS[key];
        var o = lang === 'en' ? GMXE_TARGETS.EN && GMXE_TARGETS.EN[key] : null;
        if (!o) return tgt;
        var merged = {};
        Object.keys(tgt).forEach(function (k) { merged[k] = tgt[k]; });
        ['label', 'badge', 'fileHint', 'guideTitle', 'notice', 'enterSteps'].forEach(function (k) {
            if (o[k]) merged[k] = o[k];
        });
        if (o.bundled && tgt.bundled) {
            merged.bundled = tgt.bundled.map(function (b, i) {
                return o.bundled[i] ? Object.assign({}, b, { label: o.bundled[i].label }) : b;
            });
        }
        return merged;
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function niceSize(n) {
        if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(2) + ' MiB';
        if (n >= 1024) return (n / 1024).toFixed(1) + ' KiB';
        return n + ' B';
    }

    function hex8(n) {
        return '0x' + ('00000000' + (n >>> 0).toString(16)).slice(-8);
    }

    function hex4(n) {
        var s = (n >>> 0).toString(16);
        while (s.length < 4) s = '0' + s;
        return '0x' + s.toUpperCase();
    }

    function errText(e) {
        if (!e) return 'Unknown error';
        if (typeof e === 'string') return e;
        return String(e.message || e);
    }

    function crc32(bytes) {
        var table = crc32.table;
        if (!table) {
            table = new Uint32Array(256);
            for (var n = 0; n < 256; n++) {
                var c = n;
                for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
                table[n] = c >>> 0;
            }
            crc32.table = table;
        }
        var crc = 0xffffffff;
        for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xff];
        return ('00000000' + ((crc ^ 0xffffffff) >>> 0).toString(16)).slice(-8).toUpperCase();
    }

    function $(id) { return document.getElementById(id); }

    var el = {
        html: document.documentElement,
        tabController: $('tabController'),
        tabVoice: $('tabVoice'),
        tabCtrlStatus: $('tabCtrlStatus'),
        tabVoiceStatus: $('tabVoiceStatus'),
        viewController: $('viewController'),
        viewVoice: $('viewVoice'),
        appVersion: $('appVersion'),

        ctrlChooseBtn: $('ctrlChooseBtn'),
        ctrlFileInput: $('ctrlFileInput'),
        ctrlFileInfo: $('ctrlFileInfo'),
        ctrlFileMeta: $('ctrlFileMeta'),
        ctrlMainBtn: $('ctrlMainBtn'),
        ctrlProgressWrap: $('ctrlProgressWrap'),
        ctrlPhase: $('ctrlPhase'),
        ctrlPct: $('ctrlPct'),
        ctrlBar: $('ctrlBar'),
        ctrlStatus: $('ctrlStatus'),
        ctrlBlackBtn: $('ctrlBlackBtn'),
        ctrlResetBtn: $('ctrlResetBtn'),
        ctrlDiskBtn: $('ctrlDiskBtn'),
        ctrlSaveBtn: $('ctrlSaveBtn'),
        ctrlHelpFeedback: $('ctrlHelpFeedback'),

        voiceModes: $('voiceModes'),
        voiceNotice: $('voiceNotice'),
        voiceNoticeText: $('voiceNoticeText'),
        voiceGuideTitle: $('voiceGuideTitle'),
        voiceGuideList: $('voiceGuideList'),
        voiceStage1: $('voiceStage1'),
        voiceStage2: $('voiceStage2'),
        voiceStage3: $('voiceStage3'),
        voiceConnectBtn: $('voiceConnectBtn'),
        voiceConnStatus: $('voiceConnStatus'),
        voiceDeviceInfo: $('voiceDeviceInfo'),
        voiceBundledPanel: $('voiceBundledPanel'),
        voiceBundled: $('voiceBundled'),
        voiceDropzone: $('voiceDropzone'),
        voiceFileInput: $('voiceFileInput'),
        voiceFileHint: $('voiceFileHint'),
        voiceFileMeta: $('voiceFileMeta'),
        voiceFlashBtn: $('voiceFlashBtn'),
        voiceStatus: $('voiceStatus'),
        voiceProgressWrap: $('voiceProgressWrap'),
        voicePhase: $('voicePhase'),
        voicePct: $('voicePct'),
        voiceBar: $('voiceBar'),
        voiceLog: $('voiceLog')
    };

    function secureContext() {
        return window.isSecureContext !== false;
    }

    function voiceUsbReady() {
        return typeof navigator !== 'undefined' && !!navigator.usb && secureContext();
    }

    // 错码 → 当前语言文案（控制器核心错误码）
    function errorMessage(error) {
        var code = error && error.code;
        if (!code) return errText(error).replace(/[。.]+$/, '');
        var params = {};
        if (error.params) {
            for (var key in error.params) params[key] = error.params[key];
        }
        if (code === 'usb.deviceStatus') params.statusText = t('pbstatus.' + error.params.status);
        var k = 'err.' + code;
        var table = I18N[lang] || I18N.zh;
        var translated = table[k] || I18N.zh[k];
        if (!translated) return String(error.message || code).replace(/[。.]+$/, '');
        return t(k, params).replace(/[。.]+$/, '');
    }

    // ------------------------------------------------------------------
    // 顶部设备切换
    // ------------------------------------------------------------------

    function setTabState(panel) {
        var cInfo = ControllerUI.tabInfo();
        var vInfo = VoiceUI.tabInfo();
        el.tabController.dataset.state = cInfo.state;
        el.tabVoice.dataset.state = vInfo.state;
        el.tabCtrlStatus.textContent = t(cInfo.textKey);
        el.tabVoiceStatus.textContent = t(vInfo.textKey);
        var ctrlActive = currentView === 'controller';
        el.tabController.classList.toggle('active', ctrlActive);
        el.tabVoice.classList.toggle('active', !ctrlActive);
        el.tabController.setAttribute('aria-selected', ctrlActive ? 'true' : 'false');
        el.tabVoice.setAttribute('aria-selected', ctrlActive ? 'true' : 'false');
        var lockTitle = busyOwner ? t('tabLocked') : '';
        el.tabController.disabled = !!busyOwner;
        el.tabVoice.disabled = !!busyOwner;
        el.tabController.title = lockTitle;
        el.tabVoice.title = lockTitle;
    }

    function setView(view) {
        if (view !== 'controller' && view !== 'voice') return;
        if (busyOwner) return;
        currentView = view;
        el.viewController.hidden = view !== 'controller';
        el.viewVoice.hidden = view !== 'voice';
        setTabState();
    }

    function renderAll() {
        setTabState();
        ControllerUI.render();
        VoiceUI.render();
    }

    // ------------------------------------------------------------------
    // YOLA（控制器）界面
    // ------------------------------------------------------------------

    var ControllerUI = (function () {
        var cfg = GMXE_TARGETS.controller;
        var state = {
            phase: 'ready', // ready | boot | disk
            busy: false,
            firmware: null,
            fileName: '',
            fileError: null,
            generation: 0,
            progress: 0,
            pctText: '0%',
            phaseKey: 'phaseReady',
            showProgress: false,
            progressKind: 'info',
            status: null,
            helpFeedback: null
        };
        var fileGen = 0;

        function secureOk() { return secureContext(); }
        function usbReady() { return typeof navigator !== 'undefined' && !!navigator.usb && secureOk(); }
        function serialReady() { return typeof navigator !== 'undefined' && !!navigator.serial && secureOk(); }
        function writableReady() { return typeof window !== 'undefined' && !!window.showDirectoryPicker && secureOk(); }

        function setStatusKey(kind, key, vars) {
            state.status = { kind: kind, key: key, vars: vars || null };
        }

        function hasBootGrantFlag() {
            try {
                return localStorage.getItem('gmxe.controller.bootGranted') === '1' ||
                    localStorage.getItem('mpe.updater.bootGranted') === '1';
            } catch (e) { return false; }
        }

        function rememberBootGrant() {
            try { localStorage.setItem('gmxe.controller.bootGranted', '1'); } catch (e) { /* 忽略 */ }
        }

        function setHelpFeedback(key, kind) {
            state.helpFeedback = key ? { key: key, kind: kind || '' } : null;
        }

        function ctrlStatusText() {
            var s = state.status;
            if (!s) return '';
            if (s.error) return errorMessage(s.error);
            var vars = s.vars ? Object.assign({}, s.vars) : {};
            if (s.detailError) vars.detail = errorMessage(s.detailError);
            return t(s.key, vars);
        }

        function isBootromDevice(device) {
            return cfg.bootFilters.some(function (f) {
                return device.vendorId === f.vendorId && device.productId === f.productId;
            });
        }

        function compatibleBootDevices(devices, chip) {
            return devices.filter(function (d) {
                return GMXE.UF2.bootChipFromPid(d.vendorId, d.productId) === chip;
            });
        }

        async function grantedSerialPorts() {
            if (!navigator.serial || !navigator.serial.getPorts) return [];
            try {
                var ports = await navigator.serial.getPorts();
                return ports.filter(function (port) {
                    try {
                        var info = port.getInfo();
                        return info.usbVendorId === cfg.serialFilter.usbVendorId &&
                            info.usbProductId === cfg.serialFilter.usbProductId;
                    } catch (e) { return false; }
                });
            } catch (e) { return []; }
        }

        async function grantedBootDevices() {
            if (!navigator.usb || !navigator.usb.getDevices) return [];
            try {
                return (await navigator.usb.getDevices()).filter(isBootromDevice);
            } catch (e) { return []; }
        }

        async function waitForGrantedBoot(chip, run) {
            var deadline = Date.now() + cfg.autoWaitMs;
            for (;;) {
                if (run !== state.generation) return { status: 'cancelled' };
                var boots = compatibleBootDevices(await grantedBootDevices(), chip);
                if (boots.length === 1) return { status: 'one', device: boots[0] };
                if (boots.length > 1) return { status: 'multiple' };
                if (Date.now() >= deadline) return { status: 'none' };
                await new Promise(function (resolve) {
                    setTimeout(resolve, Math.min(cfg.autoPollMs, Math.max(1, deadline - Date.now())));
                });
            }
        }

        async function openSerialReset(port) {
            var opened = false;
            try {
                await port.open({ baudRate: 1200 });
                opened = true;
            } finally {
                if (opened) {
                    try { await port.close(); } catch (e) { /* 忽略 */ }
                }
            }
        }

        async function resetDevice(rememberedPort) {
            if (rememberedPort) {
                setStatusKey('info', 'ctrlSerialConnecting');
                render();
                try {
                    await openSerialReset(rememberedPort);
                    state.phase = 'boot';
                    return true;
                } catch (e) {
                    /* 旧授权可能属于已拔掉或另一块板子，回退到重新选择 */
                }
            }
            var port;
            try {
                setStatusKey('info', 'ctrlSerialPick');
                render();
                port = await navigator.serial.requestPort({ filters: [cfg.serialFilter] });
            } catch (e) {
                state.phase = 'ready';
                if (e && e.name === 'NotFoundError') {
                    setStatusKey('warn', 'ctrlSerialCancelled');
                } else {
                    setStatusKey('err', 'ctrlSerialFail');
                }
                render();
                return false;
            }
            try {
                await openSerialReset(port);
                state.phase = 'boot';
                return true;
            } catch (e) {
                state.phase = 'ready';
                setStatusKey('err', 'ctrlSerialFail');
                render();
                return false;
            }
        }

        async function flashWithDevice(device, run) {
            if (run !== state.generation) return;
            setStatusKey('info', 'ctrlWriting');
            state.showProgress = true;
            state.progressKind = 'info';
            state.progress = 0;
            state.pctText = '0%';
            state.phaseKey = 'phaseErase';
            render();

            var firmware = state.firmware;
            try {
                await GMXE.PicoBoot.flashPicoboot(device, {
                    buffer: firmware.buffer,
                    chip: firmware.chip
                }, function (p) {
                    if (run !== state.generation) return;
                    state.progress = p;
                    state.pctText = Math.round(p * 100) + '%';
                    state.phaseKey = p < 0.15 ? 'phaseErase' : p < 0.8 ? 'phaseWrite' : 'phaseVerify';
                    renderProgressOnly();
                });
                state.phase = 'ready';
                state.progress = 1;
                state.pctText = '100%';
                state.phaseKey = 'phaseDone';
                state.progressKind = 'info';
                setStatusKey('ok', 'ctrlSuccessUsb');
                render();
            } catch (e) {
                state.progressKind = 'err';
                if (e && e.verified) {
                    state.status = { kind: 'err', error: e };
                } else {
                    state.status = { kind: 'err', key: 'ctrlUsbNotComplete', detailError: e };
                }
                state.phase = 'boot';
                render();
            }
        }

        async function continueBootFlow() {
            var run = state.generation;
            var device;
            try {
                setStatusKey('info', 'ctrlBootPick');
                render();
                device = await navigator.usb.requestDevice({ filters: cfg.bootFilters });
            } catch (e) {
                if (e && e.name === 'NotFoundError') {
                    setStatusKey('warn', 'ctrlUsbCancel');
                } else {
                    state.status = { kind: 'err', key: 'ctrlUsbNotComplete', detailError: e };
                }
                render();
                return;
            }
            rememberBootGrant();
            if (run !== state.generation) return;
            await flashWithDevice(device, run);
        }

        async function startFlow() {
            var fw = state.firmware;
            var run = state.generation;
            var grantedSerials = await grantedSerialPorts();
            var boots = compatibleBootDevices(await grantedBootDevices(), fw.chip);

            if (!grantedSerials.length && boots.length === 1) {
                state.phase = 'boot';
                await flashWithDevice(boots[0], run);
                return;
            }
            if (!grantedSerials.length && boots.length > 1) {
                state.phase = 'boot';
                setStatusKey('warn', 'ctrlAutoMultiple');
                render();
                return;
            }

            var resetOk = await resetDevice(grantedSerials.length === 1 ? grantedSerials[0] : null);
            if (!resetOk || run !== state.generation) return;

            state.phase = 'boot';
            if (hasBootGrantFlag() && boots.length === 0) {
                setStatusKey('info', 'ctrlAutoWaiting');
                render();
                var result = await waitForGrantedBoot(fw.chip, run);
                if (run !== state.generation) return;
                if (result.status === 'one') {
                    await flashWithDevice(result.device, run);
                    return;
                }
                setStatusKey('warn', result.status === 'multiple' ? 'ctrlAutoMultiple' : 'ctrlNeedPick');
                render();
            } else {
                setStatusKey('info', 'ctrlNeedPick');
                render();
            }
        }

        async function writeDisk() {
            var fw = state.firmware;
            var writer = null;
            var started = false;
            var directory;
            try {
                directory = await window.showDirectoryPicker({ mode: 'readwrite' });
            } catch (e) {
                if (e && e.name === 'AbortError') {
                    setStatusKey('warn', 'ctrlFolderCancel');
                } else {
                    state.status = { kind: 'err', key: 'ctrlFolderBeforeWrite', detailError: e };
                }
                render();
                return;
            }
            try {
                var info;
                try {
                    var infoHandle = await directory.getFileHandle(cfg.diskInfoFile);
                    info = await infoHandle.getFile();
                } catch (e) {
                    throw GMXE.UF2.codedError('disk.bad', 'Not a firmware disk.');
                }
                if (info.size > 16384) {
                    throw GMXE.UF2.codedError('disk.badInfo', 'Invalid disk information.');
                }
                var chip = GMXE.UF2.bootChip(await info.text());
                if (chip !== fw.chip) {
                    throw GMXE.UF2.codedError('disk.chipMismatch', 'Wrong firmware.', {
                        device: chip,
                        firmware: fw.chip
                    });
                }
                var handle = await directory.getFileHandle(cfg.diskTargetName, { create: true });
                writer = await handle.createWritable();
                started = true;
                setStatusKey('info', 'ctrlFolderWriting');
                state.showProgress = true;
                state.progressKind = 'info';
                state.phaseKey = 'phaseCopy';
                state.progress = 0;
                state.pctText = '0%';
                render();

                var data = new Uint8Array(fw.buffer);
                var chunk = 16384;
                for (var o = 0; o < data.length; o += chunk) {
                    await writer.write(data.subarray(o, Math.min(o + chunk, data.length)));
                    state.progress = Math.min(o + chunk, data.length) / data.length;
                    state.pctText = Math.round(state.progress * 100) + '%';
                    renderProgressOnly();
                }
                await writer.close();
                writer = null;
                state.phase = 'ready';
                state.progress = 1;
                state.pctText = '100%';
                state.phaseKey = 'phaseDone';
                setStatusKey('ok', 'ctrlFolderSuccess');
                render();
            } catch (e) {
                if (writer) {
                    try { await writer.abort(); } catch (ignore) { /* 忽略 */ }
                }
                if (e && e.name === 'AbortError' && !started) {
                    setStatusKey('warn', 'ctrlFolderCancel');
                } else if (started) {
                    setStatusKey('warn', 'ctrlFolderUncertain');
                } else {
                    state.status = { kind: 'err', key: 'ctrlFolderBeforeWrite', detailError: e };
                }
                render();
            }
        }

        async function mainClick() {
            if (state.busy || busyOwner) return;
            if (!state.firmware) {
                setStatusKey('warn', 'ctrlNeedFile');
                render();
                return;
            }
            if (state.phase === 'disk' && !writableReady()) return;
            if (state.phase === 'boot' && !usbReady()) return;
            if (state.phase === 'ready' && !serialReady()) return;

            state.busy = true;
            busyOwner = 'controller';
            renderAll();
            try {
                if (state.phase === 'disk') await writeDisk();
                else if (state.phase === 'boot') await continueBootFlow();
                else await startFlow();
            } finally {
                state.busy = false;
                if (busyOwner === 'controller') busyOwner = null;
                renderAll();
            }
        }

        async function handleFile(file) {
            if (state.busy || busyOwner) return;
            var current = ++fileGen;
            state.generation++;
            state.firmware = null;
            state.fileError = null;
            state.fileName = file ? file.name : '';
            state.phase = 'ready';
            state.showProgress = false;
            state.progress = 0;
            state.pctText = '0%';
            state.phaseKey = 'phaseReady';
            state.helpFeedback = null;

            if (!file) {
                setStatusKey('muted', 'ctrlNeedFile');
                renderAll();
                return;
            }
            try {
                if (!file.size || file.size > cfg.maxFileSize) {
                    throw GMXE.UF2.codedError('uf2.badSize', 'Invalid UF2 file size.');
                }
                var buffer = await file.arrayBuffer();
                if (current !== fileGen) return;
                var meta = GMXE.UF2.validateUF2(buffer);
                state.firmware = { buffer: buffer, name: file.name, chip: meta.chip, blocks: meta.blocks };
                state.fileError = null;
                setStatusKey(serialReady() ? 'muted' : 'warn', serialReady() ? 'ctrlReady' : 'ctrlNoSerial');
            } catch (e) {
                if (current !== fileGen) return;
                state.firmware = null;
                state.fileError = e;
                state.status = { kind: 'err', error: e };
            }
            renderAll();
        }

        function downloadFirmware() {
            if (!state.firmware) {
                setStatusKey('warn', 'ctrlNeedFile');
                render();
                return;
            }
            var blob = new Blob([state.firmware.buffer], { type: 'application/octet-stream' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = state.firmware.name;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
            setHelpFeedback('ctrlSaved', 'ok');
            render();
        }

        function renderProgressOnly() {
            el.ctrlProgressWrap.hidden = !state.showProgress;
            el.ctrlProgressWrap.dataset.kind = state.progressKind;
            el.ctrlPhase.textContent = t(state.phaseKey || 'phaseReady');
            el.ctrlPct.textContent = state.pctText;
            el.ctrlBar.style.width = Math.min(100, Math.max(0, Math.round(state.progress * 100))) + '%';
        }

        function render() {
            var locked = !!busyOwner;

            el.ctrlFileInfo.textContent = state.fileName ? state.fileName : t('ctrlFileNone');
            el.ctrlFileInfo.classList.toggle('has-file', !!state.fileName);

            if (state.fileError) {
                el.ctrlFileMeta.className = 'ctrl-meta err';
                el.ctrlFileMeta.textContent = errorMessage(state.fileError);
            } else if (state.firmware) {
                el.ctrlFileMeta.className = 'ctrl-meta ok';
                el.ctrlFileMeta.textContent = niceSize(state.firmware.buffer.byteLength) + ' · ' + t('fileOk');
            } else {
                el.ctrlFileMeta.className = 'ctrl-meta';
                el.ctrlFileMeta.textContent = '';
            }

            el.ctrlMainBtn.textContent = t(state.busy ? 'btnBusy'
                : (state.phase === 'boot' || state.phase === 'disk') ? 'btnContinueUpdate' : 'btnStartUpdate');
            var mainDisabled = state.busy || locked || !state.firmware ||
                (state.phase === 'disk' ? !writableReady()
                    : state.phase === 'boot' ? !usbReady() : !serialReady());
            el.ctrlMainBtn.disabled = mainDisabled;

            el.ctrlChooseBtn.disabled = state.busy || locked;
            el.ctrlFileInput.disabled = state.busy || locked;
            el.ctrlBlackBtn.disabled = state.busy || locked || !state.firmware || !usbReady();
            el.ctrlResetBtn.disabled = state.busy || locked || !state.firmware;
            el.ctrlDiskBtn.disabled = state.busy || locked || !state.firmware || !writableReady();
            el.ctrlSaveBtn.disabled = state.busy || locked || !state.firmware;

            renderProgressOnly();

            var st = state.status || { kind: 'muted', key: 'ctrlNeedFile' };
            el.ctrlStatus.className = 'status-line ' + (st.kind || 'muted');
            el.ctrlStatus.textContent = ctrlStatusText();

            if (state.helpFeedback) {
                el.ctrlHelpFeedback.hidden = false;
                el.ctrlHelpFeedback.className = 'help-feedback ' + state.helpFeedback.kind;
                el.ctrlHelpFeedback.textContent = t(state.helpFeedback.key);
            } else {
                el.ctrlHelpFeedback.hidden = true;
                el.ctrlHelpFeedback.textContent = '';
            }
        }

        function tabInfo() {
            if (state.busy) return { state: 'flashing', textKey: 'statusFlashing' };
            if (state.phase === 'boot' || state.phase === 'disk') {
                return { state: 'restarting', textKey: 'statusBoot' };
            }
            if (state.status && state.status.kind === 'ok') return { state: 'done', textKey: 'statusDone' };
            if (state.status && state.status.kind === 'err') return { state: 'error', textKey: 'statusError' };
            return { state: 'idle', textKey: 'statusIdle' };
        }

        function init() {
            if (!secureOk()) {
                setStatusKey('err', 'ctrlUnsupportedSecure');
            } else if (!navigator.serial && !navigator.usb && !window.showDirectoryPicker) {
                setStatusKey('err', 'ctrlUnsupportedBrowser');
            } else {
                setStatusKey('muted', 'ctrlNeedFile');
            }

            el.ctrlChooseBtn.addEventListener('click', function () {
                if (state.busy || busyOwner) return;
                el.ctrlFileInput.click();
            });
            el.ctrlFileInput.addEventListener('change', function () {
                var file = el.ctrlFileInput.files[0];
                el.ctrlFileInput.value = '';
                handleFile(file || null);
            });
            el.ctrlMainBtn.addEventListener('click', mainClick);
            el.ctrlBlackBtn.addEventListener('click', async function () {
                if (state.busy || busyOwner || !state.firmware || !usbReady()) return;
                state.busy = true;
                busyOwner = 'controller';
                state.generation++;
                state.phase = 'boot';
                state.showProgress = false;
                state.progress = 0;
                renderAll();
                try {
                    await continueBootFlow();
                } finally {
                    state.busy = false;
                    if (busyOwner === 'controller') busyOwner = null;
                    renderAll();
                }
            });
            el.ctrlDiskBtn.addEventListener('click', function () {
                if (state.busy || busyOwner || !state.firmware || !writableReady()) return;
                state.generation++;
                state.phase = 'disk';
                state.showProgress = false;
                state.progress = 0;
                setStatusKey('info', 'ctrlDiskPick');
                renderAll();
            });
            el.ctrlResetBtn.addEventListener('click', function () {
                if (state.busy || busyOwner || !state.firmware) return;
                state.generation++;
                state.phase = 'ready';
                state.showProgress = false;
                state.progress = 0;
                state.pctText = '0%';
                state.phaseKey = 'phaseReady';
                setStatusKey('muted', 'ctrlRetryReset');
                renderAll();
            });
            el.ctrlSaveBtn.addEventListener('click', downloadFirmware);
        }

        return {
            init: init,
            render: render,
            renderProgress: renderProgressOnly,
            tabInfo: tabInfo
        };
    })();

    // ------------------------------------------------------------------
    // YOLA Voice 界面
    // ------------------------------------------------------------------

    var VoiceUI = (function () {
        var state = {
            mode: 'firmware',
            flasher: null,
            connected: false,
            info: null,
            file: null,
            progress: 0,
            pctText: '0%',
            phaseKey: 'phaseReady',
            flashStatus: null,
            connMsg: null,
            busy: false,
            bundledId: null,
            loadToken: 0
        };
        var lastModesSig = '';
        var lastGuideSig = '';
        var lastBundledSig = '';

        function modeKeys() { return ['firmware', 'bootloader']; }

        function target() { return resolveTarget(state.mode); }

        function addLog(level, msg) {
            var p = document.createElement('p');
            if (level) p.className = level;
            p.textContent = msg;
            el.voiceLog.appendChild(p);
            el.voiceLog.scrollTop = el.voiceLog.scrollHeight;
        }

        function clearLog() {
            el.voiceLog.innerHTML = '';
        }

        function connDisplay() {
            if (state.connected && state.info) {
                var tgt = target();
                var info = state.info;
                if (info.address == null) {
                    return { kind: 'warn', key: 'voiceNoMemory' };
                }
                if (info.address !== tgt.expectedAddress) {
                    return {
                        kind: 'warn',
                        key: 'voiceAddrMismatch',
                        vars: {
                            actual: hex8(info.address),
                            expected: hex8(tgt.expectedAddress),
                            mode: tgt.label
                        }
                    };
                }
                return { kind: 'ok', key: 'voiceAddrMatch', vars: { addr: hex8(info.address) } };
            }
            if (state.connMsg) return state.connMsg;
            return { kind: 'muted', key: 'voiceConnIdle' };
        }

        function flashDisplay() {
            return state.flashStatus || { kind: 'muted', key: 'voicePrompt' };
        }

        function fileStatus() {
            var f = state.file;
            if (!f) return { ok: false };
            if (f.errorKey) return { ok: false, key: f.errorKey, vars: f.errorVars || null };
            return { ok: true, key: 'fileOk' };
        }

        function addressOk() {
            if (!state.connected || !state.info) return false;
            var tgt = target();
            return state.info.address != null && state.info.address === tgt.expectedAddress;
        }

        function renderModes() {
            var sig = lang;
            if (sig !== lastModesSig) {
                lastModesSig = sig;
                el.voiceModes.innerHTML = '';
                modeKeys().forEach(function (id) {
                    var tgt = resolveTarget(id);
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'mode';
                    btn.dataset.mode = id;
                    var label = document.createElement('span');
                    label.textContent = tgt.label;
                    var badge = document.createElement('span');
                    badge.className = 'badge';
                    badge.textContent = tgt.badge;
                    btn.appendChild(label);
                    btn.appendChild(badge);
                    btn.addEventListener('click', function () { setMode(id); });
                    el.voiceModes.appendChild(btn);
                });
            }
            Array.prototype.forEach.call(el.voiceModes.querySelectorAll('.mode'), function (btn) {
                var active = btn.dataset.mode === state.mode;
                btn.classList.toggle('active', active);
                btn.setAttribute('aria-pressed', active ? 'true' : 'false');
                btn.disabled = state.busy || !!busyOwner;
            });
        }

        function renderSide() {
            var tgt = target();
            el.voiceNotice.hidden = !tgt.notice;
            el.voiceNoticeText.textContent = tgt.notice || '';
            el.voiceGuideTitle.textContent = tgt.guideTitle;
            var sig = state.mode + '|' + lang;
            if (sig !== lastGuideSig) {
                lastGuideSig = sig;
                el.voiceGuideList.innerHTML = '';
                (tgt.enterSteps || []).forEach(function (step) {
                    var li = document.createElement('li');
                    li.textContent = step;
                    el.voiceGuideList.appendChild(li);
                });
            }
        }

        function renderBundled() {
            var tgt = target();
            el.voiceBundledPanel.hidden = !tgt.bundled;
            if (!tgt.bundled) {
                lastBundledSig = '';
                el.voiceBundled.innerHTML = '';
                return;
            }
            var sig = state.mode + '|' + lang;
            if (sig !== lastBundledSig) {
                lastBundledSig = sig;
                el.voiceBundled.innerHTML = '';
                tgt.bundled.forEach(function (entry) {
                    var opt = document.createElement('option');
                    opt.value = entry.id;
                    opt.textContent = entry.label;
                    el.voiceBundled.appendChild(opt);
                });
            }
            var rec = tgt.bundled.filter(function (e) { return e.id === state.bundledId; })[0] ||
                tgt.bundled.filter(function (e) { return e.recommended; })[0] || tgt.bundled[0];
            if (rec) el.voiceBundled.value = rec.id;
            el.voiceBundled.disabled = state.busy || !!busyOwner;
        }

        function renderFileMeta() {
            var f = state.file;
            if (!f) {
                el.voiceFileMeta.hidden = true;
                el.voiceFileMeta.innerHTML = '';
                return;
            }
            el.voiceFileMeta.hidden = false;
            var st = fileStatus();
            el.voiceFileMeta.className = 'file-meta ' + (st.ok ? 'ok' : 'err');
            var badge = st.ok ? t('fileOk') : t(st.key, st.vars);
            var crc = st.ok && f.crc
                ? '<span class="file-crc">CRC32 <span class="mono">' + escapeHtml(f.crc) + '</span></span>'
                : '';
            el.voiceFileMeta.innerHTML =
                '<span class="file-name">' + escapeHtml(f.name) + '</span>' +
                '<span class="file-size">' + escapeHtml(niceSize(f.size)) + '</span>' +
                crc +
                '<span class="file-badge">' + escapeHtml(badge) + '</span>';
        }

        function renderProgressOnly() {
            var fl = flashDisplay();
            el.voiceProgressWrap.dataset.kind = fl.kind === 'err' ? 'err' : 'info';
            el.voicePhase.textContent = t(state.phaseKey || 'phaseReady');
            el.voicePct.textContent = state.pctText;
            el.voiceBar.style.width = Math.min(100, Math.max(0, Math.round(state.progress * 100))) + '%';
        }

        function render() {
            var locked = !!busyOwner;
            var tgt = target();
            renderModes();
            renderSide();
            renderBundled();

            var fStat = fileStatus();
            el.voiceStage1.classList.toggle('is-done', state.connected);
            el.voiceStage2.classList.toggle('is-done', fStat.ok);
            el.voiceStage3.classList.toggle('is-done', !!(state.flashStatus && state.flashStatus.kind === 'ok'));

            el.voiceConnectBtn.textContent = t(state.connected ? 'btnDisconnect' : 'btnConnect');
            el.voiceConnectBtn.disabled = state.busy || locked || (!state.connected && !voiceUsbReady());

            var ci = connDisplay();
            el.voiceConnStatus.className = 'status-line ' + ci.kind;
            el.voiceConnStatus.textContent = t(ci.key, ci.vars);

            var showInfo = state.connected && !!state.info;
            el.voiceDeviceInfo.hidden = !showInfo;
            if (showInfo) {
                var info = state.info;
                el.voiceDeviceInfo.textContent = [
                    t('infoProduct') + (info.productName || t('unknown')),
                    t('infoVendor') + (info.manufacturerName || t('unknown')),
                    t('infoSerial') + (info.serialNumber || t('none')),
                    t('infoMemMap') + (info.memoryName || t('none')),
                    t('infoAddr') + (info.address != null ? hex8(info.address) : t('unrecognized'))
                ].join('\n');
            }

            el.voiceFlashBtn.textContent = t(state.busy ? 'btnBusy' : 'btnFlashVoice');
            el.voiceFlashBtn.disabled = state.busy || locked || !state.connected || !state.info ||
                !fStat.ok || !addressOk() || !state.flasher;

            el.voiceDropzone.disabled = state.busy || locked;
            el.voiceFileInput.disabled = state.busy || locked;
            el.voiceFileHint.textContent = tgt.fileHint || '';
            renderFileMeta();

            var fi = flashDisplay();
            el.voiceStatus.className = 'status-line ' + fi.kind;
            el.voiceStatus.textContent = t(fi.key, fi.vars);

            renderProgressOnly();
        }

        function tabInfo() {
            if (state.busy) return { state: 'flashing', textKey: 'statusFlashing' };
            if (state.flashStatus && state.flashStatus.kind === 'err') {
                return { state: 'error', textKey: 'statusError' };
            }
            if (state.connected) return { state: 'connected', textKey: 'statusConnected' };
            if (state.flashStatus && state.flashStatus.kind === 'ok') {
                return { state: 'done', textKey: 'statusDone' };
            }
            return { state: 'idle', textKey: 'statusIdle' };
        }

        function clearFile() {
            state.loadToken++;
            state.file = null;
            el.voiceFileInput.value = '';
            state.progress = 0;
            state.pctText = '0%';
            state.phaseKey = 'phaseReady';
            state.flashStatus = { kind: 'muted', key: 'voicePrompt' };
        }

        function applyBuffer(buffer, name, sample) {
            var tgt = target();
            if (!buffer || buffer.byteLength === 0) {
                state.file = { name: name, size: 0, buffer: null, errorKey: 'errVoiceEmpty' };
            } else if (buffer.byteLength > tgt.maxSize) {
                state.file = {
                    name: name,
                    size: buffer.byteLength,
                    buffer: buffer,
                    errorKey: 'errVoiceTooLarge',
                    errorVars: { size: niceSize(buffer.byteLength), max: niceSize(tgt.maxSize) }
                };
            } else {
                state.file = {
                    name: name,
                    size: buffer.byteLength,
                    buffer: buffer,
                    crc: crc32(new Uint8Array(buffer)),
                    errorKey: null,
                    errorVars: null
                };
            }
            state.progress = 0;
            state.pctText = '0%';
            state.phaseKey = 'phaseReady';
            state.flashStatus = { kind: 'muted', key: 'voicePrompt' };
            if (sample) addLog('info', t('voiceLogFile', { name: name, size: niceSize(buffer.byteLength) }));
            renderAll();
        }

        function loadBundledFile(tgt, entry) {
            var token = ++state.loadToken;
            var url = tgt.firmwareDir + entry.file;
            fetch(url)
                .then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    return r.arrayBuffer();
                })
                .then(function (buf) {
                    if (token !== state.loadToken) return;
                    applyBuffer(buf, entry.label || entry.file, true);
                })
                .catch(function (e) {
                    if (token !== state.loadToken) return;
                    var msg = t('voiceLoadBundledFail', { detail: errText(e) });
                    state.flashStatus = { kind: 'err', key: 'voiceLoadBundledFail', vars: { detail: errText(e) } };
                    addLog('error', msg);
                    renderAll();
                });
        }

        function loadRecommendedBundled() {
            var tgt = target();
            if (!tgt.bundled) return;
            var rec = tgt.bundled.filter(function (e) { return e.recommended; })[0] || tgt.bundled[0];
            if (!rec) return;
            state.bundledId = rec.id;
            loadBundledFile(tgt, rec);
        }

        function setMode(mode) {
            if (mode === state.mode || state.busy || busyOwner) return;
            state.mode = mode;
            clearFile();
            state.connMsg = null;
            if (mode === 'bootloader') loadRecommendedBundled();
            renderAll();
        }

        function onCoreLog(level, msg) {
            addLog(level, msg);
        }

        function onPhase(name) {
            var map = { erase: 'phaseErase', write: 'phaseWrite', manifest: 'phaseManifest' };
            if (map[name]) {
                state.phaseKey = map[name];
                renderProgressOnly();
            }
        }

        function onProgress(done, total) {
            if (!total) {
                state.progress = 1;
                state.pctText = niceSize(done);
            } else {
                state.progress = done / total;
                var pct = Math.min(100, Math.round(done / total * 100));
                state.pctText = pct + '% (' + niceSize(done) + ' / ' + niceSize(total) + ')';
            }
            renderProgressOnly();
        }

        async function connectClick() {
            if (state.busy || busyOwner) return;
            if (state.connected) {
                await disconnectVoice();
                return;
            }
            if (!voiceUsbReady()) {
                state.connMsg = { kind: 'err', key: 'voiceUnsupported' };
                renderAll();
                return;
            }
            state.connMsg = { kind: 'info', key: 'voiceConnRequesting' };
            renderAll();
            try {
                var usb = await GMXE.Flasher.requestDevice();
                var flasher = new GMXE.Flasher({
                    log: onCoreLog,
                    progress: onProgress,
                    phase: onPhase
                });
                var info = await flasher.open(usb);
                state.flasher = flasher;
                state.connected = true;
                state.info = info;
                state.connMsg = null;
                state.flashStatus = { kind: 'muted', key: 'voicePrompt' };
                state.progress = 0;
                state.pctText = '0%';
                state.phaseKey = 'phaseReady';
                addLog('info', t('voiceLogConnected', {
                    name: info.productName || t('unknown'),
                    vendor: hex4(info.vendorId),
                    product: hex4(info.productId)
                }));
                if (info.address != null) {
                    addLog('info', t('voiceLogAddr', { addr: hex8(info.address), block: info.transferSize }));
                }
                renderAll();
            } catch (e) {
                state.flasher = null;
                state.connected = false;
                state.info = null;
                if (e && e.name === 'NotFoundError') {
                    state.connMsg = { kind: 'warn', key: 'voiceCancelled' };
                } else {
                    state.connMsg = { kind: 'err', key: 'voiceConnFail', vars: { detail: errText(e) } };
                }
                addLog('error', String(e));
                renderAll();
            }
        }

        async function disconnectVoice() {
            if (state.busy) return;
            if (state.flasher) {
                try { await state.flasher.close(); } catch (e) { /* 忽略 */ }
            }
            state.flasher = null;
            state.connected = false;
            state.info = null;
            state.connMsg = { kind: 'muted', key: 'voiceDisconnected' };
            state.flashStatus = { kind: 'muted', key: 'voicePrompt' };
            state.progress = 0;
            state.pctText = '0%';
            state.phaseKey = 'phaseReady';
            addLog('info', t('voiceDisconnected'));
            renderAll();
        }

        async function flashClick() {
            if (state.busy || busyOwner || !state.connected || !state.info || !state.file || !state.flasher) return;
            if (state.file.errorKey) return;
            if (!addressOk()) return;

            var tgt = target();
            if (state.file.size > tgt.maxSize) return;

            state.busy = true;
            busyOwner = 'voice';
            state.flashStatus = { kind: 'info', key: 'voiceStatusFlashing' };
            state.progress = 0;
            state.pctText = '0%';
            state.phaseKey = 'phaseReady';
            clearLog();
            addLog('info', t('voiceLogStart', {
                name: state.file.name,
                size: niceSize(state.file.size),
                addr: hex8(state.info.address)
            }));
            renderAll();

            try {
                await state.flasher.flash(state.file.buffer);
                state.progress = 1;
                state.pctText = '100%';
                state.phaseKey = 'phaseDone';
                var tolerant = state.info && state.info.manifestationTolerant;
                state.flashStatus = { kind: 'ok', key: tolerant ? 'voiceDoneManual' : 'voiceDoneAuto' };
                addLog('info', t('voiceLogDone'));
            } catch (e) {
                state.flashStatus = { kind: 'err', key: 'voiceFlashFail', vars: { detail: errText(e) } };
                addLog('error', t('voiceLogFail', { detail: errText(e) }));
            } finally {
                state.busy = false;
                if (busyOwner === 'voice') busyOwner = null;
                if (!state.flasher || !state.flasher.opened) {
                    state.flasher = null;
                    state.connected = false;
                    state.info = null;
                    state.connMsg = {
                        kind: state.flashStatus.kind === 'ok' ? 'muted' : 'warn',
                        key: 'voiceDisconnected'
                    };
                }
                renderAll();
            }
        }

        function handleVoiceFile(file) {
            if (!file || state.busy || busyOwner) return;
            var tgt = target();
            var token = ++state.loadToken;
            state.flashStatus = { kind: 'muted', key: 'voicePrompt' };
            state.progress = 0;
            state.pctText = '0%';
            state.phaseKey = 'phaseReady';

            if (!file.size) {
                state.file = { name: file.name, size: 0, buffer: null, errorKey: 'errVoiceEmpty' };
                renderAll();
                return;
            }
            if (file.size > tgt.maxSize) {
                state.file = {
                    name: file.name,
                    size: file.size,
                    buffer: null,
                    errorKey: 'errVoiceTooLarge',
                    errorVars: { size: niceSize(file.size), max: niceSize(tgt.maxSize) }
                };
                renderAll();
                return;
            }
            file.arrayBuffer().then(function (buf) {
                if (token !== state.loadToken) return;
                applyBuffer(buf, file.name, false);
            }).catch(function () {
                if (token !== state.loadToken) return;
                state.file = { name: file.name, size: file.size, errorKey: 'errVoiceRead' };
                renderAll();
            });
        }

        function init() {
            state.flashStatus = { kind: 'muted', key: 'voicePrompt' };
            if (!voiceUsbReady()) {
                state.connMsg = { kind: 'err', key: 'voiceUnsupported' };
            }

            el.voiceConnectBtn.addEventListener('click', connectClick);
            el.voiceFlashBtn.addEventListener('click', flashClick);

            el.voiceBundled.addEventListener('change', function () {
                if (state.mode !== 'bootloader' || state.busy || busyOwner) {
                    render();
                    return;
                }
                var tgt = target();
                var entry = (tgt.bundled || []).filter(function (e) {
                    return e.id === el.voiceBundled.value;
                })[0];
                if (!entry) return;
                state.bundledId = entry.id;
                loadBundledFile(tgt, entry);
            });

            el.voiceDropzone.addEventListener('click', function () {
                if (state.busy || busyOwner) return;
                el.voiceFileInput.click();
            });
            ['dragenter', 'dragover'].forEach(function (ev) {
                el.voiceDropzone.addEventListener(ev, function (e) {
                    e.preventDefault();
                    if (!el.voiceDropzone.disabled) el.voiceDropzone.classList.add('drag');
                });
            });
            ['dragleave', 'drop'].forEach(function (ev) {
                el.voiceDropzone.addEventListener(ev, function (e) {
                    e.preventDefault();
                    el.voiceDropzone.classList.remove('drag');
                });
            });
            el.voiceDropzone.addEventListener('drop', function (e) {
                var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
                if (file) handleVoiceFile(file);
            });
            el.voiceFileInput.addEventListener('change', function () {
                var file = el.voiceFileInput.files[0];
                el.voiceFileInput.value = '';
                if (file) handleVoiceFile(file);
            });

            if (navigator.usb && navigator.usb.addEventListener) {
                navigator.usb.addEventListener('disconnect', function (event) {
                    if (state.flasher && state.flasher.usbDevice === event.device && !state.busy) {
                        state.flasher = null;
                        state.connected = false;
                        state.info = null;
                        state.connMsg = { kind: 'warn', key: 'voiceUnplugged' };
                        state.flashStatus = { kind: 'muted', key: 'voicePrompt' };
                        addLog('warn', t('voiceUnplugged'));
                        renderAll();
                    }
                });
            }
        }

        return {
            init: init,
            render: render,
            tabInfo: tabInfo,
            onProgress: onProgress,
            onPhase: onPhase
        };
    })();

    // ------------------------------------------------------------------
    // 语言 / 配色 / 启动
    // ------------------------------------------------------------------

    function applyLanguage() {
        el.html.lang = lang === 'zh' ? 'zh-CN' : 'en';
        document.title = t('docTitle');
        Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (node) {
            node.textContent = t(node.getAttribute('data-i18n'));
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-html]'), function (node) {
            node.innerHTML = t(node.getAttribute('data-i18n-html'));
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-title]'), function (node) {
            node.title = t(node.getAttribute('data-i18n-title'));
        });
        Array.prototype.forEach.call(document.querySelectorAll('.lang-btn'), function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
        });
        renderAll();
    }

    Array.prototype.forEach.call(document.querySelectorAll('.lang-btn'), function (btn) {
        btn.addEventListener('click', function () {
            var next = btn.getAttribute('data-lang');
            if (next === lang) return;
            lang = next;
            try { localStorage.setItem('gmxe-lang', lang); } catch (e) { /* 忽略 */ }
            applyLanguage();
        });
    });

    function setScheme(name) {
        scheme = name;
        el.html.dataset.scheme = name;
        Array.prototype.forEach.call(document.querySelectorAll('.scheme-btn'), function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-scheme') === name);
        });
    }

    Array.prototype.forEach.call(document.querySelectorAll('.scheme-btn'), function (btn) {
        btn.addEventListener('click', function () {
            setScheme(btn.getAttribute('data-scheme'));
            try { localStorage.setItem('gmxe-scheme', scheme); } catch (e) { /* 忽略 */ }
        });
    });

    el.tabController.addEventListener('click', function () {
        if (busyOwner) return;
        setView('controller');
    });
    el.tabVoice.addEventListener('click', function () {
        if (busyOwner) return;
        setView('voice');
    });

    window.addEventListener('beforeunload', function (e) {
        if (busyOwner) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    if (el.appVersion && GMXE_TARGETS.VERSION) {
        el.appVersion.textContent = 'v' + GMXE_TARGETS.VERSION;
    }

    ControllerUI.init();
    VoiceUI.init();
    setScheme(scheme);
    setView('controller');
    applyLanguage();
})();
