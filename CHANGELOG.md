# CHANGELOG

## v0.1.1

- YOLA 控制器页把“出厂 / 新板烧入”（英文 `Factory / new board`）改为“开始更新”右侧的灰色次级按钮；点击直接打开 USB boot 选择器并烧入，不再只切换阶段。
- 同步换板与权限回退修复：记住的串口打开失败时回退重新选择；多个已授权串口不擅自取第一个；手动“继续烧入”始终打开 USB 选择器，不自动使用旧授权 boot 设备；自动等待授权 boot 设备缩短为 3 秒；状态与顶部提示同步更新。
- 新增 `tests/ui.js` 假 DOM + 假 Web Serial/WebUSB 回归，覆盖新板直接烧入、旧授权回退、多串口、手动继续不误选旧设备、自动等待超时与同设备一键自动路径；重新构建 `dist/index.html`。

## v0.1.0

- 新增整合 Web 烧录工具：顶部切换 **YOLA** 与 **YOLA Voice**，一个页面完成两台设备更新。
- YOLA Voice：沿用 GMXE Flasher 的 WebUSB DfuSe 流程，支持固件升级 / Bootloader 烧录与内置 Bootloader。
- YOLA：沿用 MPE Web 更新器的串口复位 + WebUSB PICOBOOT 流程，支持 UF2 校验、逐字节回读校验、磁盘兜底与保存固件。
- 双语（中 / EN）、配色切换、单文件构建与离线逻辑测试。
