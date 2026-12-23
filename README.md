# YOLA Web Flasher

Browser-based firmware updater for **YOLA** and **YOLA Voice**. No installation required — use desktop Chrome or Edge over HTTPS.

## Use online

Open **https://gmxe.github.io/YOLA-Web-Flasher/** in desktop Chrome or Edge. To self-host, publish `dist/index.html` (a single self-contained file) to any HTTPS static host.

1. Pick a device at the top: **YOLA** or **YOLA Voice**.
2. **YOLA** — choose a `.uf2` firmware file. For a running device click **Start update** (already-flashed boards usually finish in one click after browser permissions are remembered). For a new board or one already in BOOTSEL (black screen / update disk), click the grey **Factory / new board** button next to it; it opens the USB boot device picker directly. Another board may need to be authorised again once.
3. **YOLA Voice** — enter update mode as shown on the page, click **Connect device**, choose a `.bin` firmware (or a bundled Bootloader in Bootloader mode), then click **Flash now**.
4. Update **one device at a time** and keep the USB cable connected until it finishes.

The interface can be switched between English and Chinese with the `中 / EN` button.

> Use firmware from a trusted source. If the browser blocks access, make sure the page is opened over HTTPS or localhost. On Windows, a DFU or boot device may need the WinUSB driver (Zadig) once.

## Run locally

```sh
python3 tools/serve.py
# open http://127.0.0.1:8765/web/index.html
```

On macOS you can double-click `tools/启动烧录器.command`; on Windows run `tools/启动烧录器.bat`. Opening `index.html` directly from disk (`file://`) does not allow WebUSB / Web Serial.

## Development

```sh
node tests/run.js                       # offline regression + controller UI flow tests (no hardware)
node --check core/*.js web/app.js tests/*.js
python3 tools/build_single.py           # rebuild dist/index.html (single-file build)
```

`dist/index.html` is a self-contained build (styles, scripts and bundled bootloaders inlined) used for online hosting. `index.html` redirects to `web/index.html`.

```
web/                 main page (HTML / CSS / JS)
core/                protocol and device logic
  dfu.js, dfuse.js   vendored webdfu (ISC)
  flasher-core.js    YOLA Voice DfuSe flow
  uf2.js, picoboot.js  YOLA UF2 validation and WebUSB PICOBOOT flashing
  targets.js         device constants and bundled firmware list
firmware/bootloader/ bundled Bootloader binaries
tests/               Node regression tests
tools/               local server, launchers, single-file build
docs/                design notes and early prototype
dist/                single-file build for HTTPS hosting
```

## Credits & license

- Project code: **MIT** — see `LICENSE`.
- `core/dfu.js` and `core/dfuse.js` are from [devanlai/webdfu](https://github.com/devanlai/webdfu) (ISC — see `core/LICENSE-webdfu.txt`).
- Bundled bootloader binaries: `GXD_2s_boot_v1.0.bin`, `GXD_test_boot_v1.0.bin`.
- Firmware is handled entirely in the browser and is never uploaded anywhere.
