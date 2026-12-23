#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""构建单文件 GMXE 烧录页面（用于 HTTPS 托管）。

把 web/index.html 引用的 CSS / JS 内联，并将内置 bootloader 二进制以 base64
注入一个 fetch 垫片，产出一个可直接上传到 HTTPS 静态站点的 index.html。

用法：
    python3 tools/build_single.py [-o dist/index.html]

注意：WebUSB 需要 HTTPS 或 localhost。输出文件用于托管，不是双击即用。
"""

import argparse
import base64
import datetime
import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
CORE = ROOT / "core"
FIRMWARE = ROOT / "firmware" / "bootloader"
SOURCE_URL = "GMXE Flasher"


def read_text(path):
    text = path.read_text(encoding="utf-8")
    if path == CORE / "targets.js":
        text = re.sub(r"// BEGIN DESKTOP.*?// END DESKTOP", "", text, flags=re.S)
    return text


def inline_stylesheet(html):
    pattern = re.compile(r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>')

    def repl(match):
        path = (WEB / match.group(1)).resolve()
        return "<style>\n" + read_text(path) + "\n</style>"

    return pattern.sub(repl, html)


def build_firmware_shim():
    targets = read_text(CORE / "targets.js")
    names = []
    for name in re.findall(r"file:\s*'([^']+\.bin)'", targets):
        if name not in names:
            names.append(name)

    if not names:
        raise ValueError("请检查 Web 内置固件清单")

    embedded = {}
    for name in names:
        data = (FIRMWARE / name).read_bytes()
        embedded[name] = base64.b64encode(data).decode("ascii")
        digest = hashlib.sha256(data).hexdigest()
        print("  embed %-40s %7d B  sha256:%s" % (name, len(data), digest[:16]))

    payload = json.dumps(embedded, ensure_ascii=True, indent=4)
    return """/*
 * [GMXE 单文件构建] 内置 bootloader 二进制。
 * 页面通过 fetch 读取内置文件；这里按文件名拦截，避免相对路径在单文件下失效。
 */
(function () {
    'use strict';

    var EMBEDDED = %s;
    var nativeFetch = window.fetch;

    function decode(base64) {
        var binary = atob(base64);
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes.buffer;
    }

    window.fetch = function (input, init) {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        var name = url.split('?')[0].split('#')[0].split('/').pop();
        if (Object.prototype.hasOwnProperty.call(EMBEDDED, name)) {
            return Promise.resolve(
                new Response(decode(EMBEDDED[name]), {
                    status: 200,
                    headers: { 'Content-Type': 'application/octet-stream' }
                })
            );
        }
        return nativeFetch.apply(this, arguments);
    };
})();""" % payload


def inline_scripts(html, shim):
    pattern = re.compile(r'<script\s+src="([^"]+)"\s*></script>')
    first = True

    def repl(match):
        nonlocal first
        path = (WEB / match.group(1)).resolve()
        js = read_text(path).replace("</script", "<\\/script")
        pieces = []
        if first:
            pieces.append("<script>\n" + shim + "\n</script>")
            first = False
        pieces.append("<script>\n" + js + "\n</script>")
        return "\n".join(pieces)

    return pattern.sub(repl, html)


def add_footer_note(html):
    note = '<p>请通过 HTTPS 或 localhost 访问；下载为本地文件后 WebUSB / 串口不可用。</p>'
    return html.replace("    </footer>", "        " + note + "\n    </footer>", 1)


def build(output):
    html = read_text(WEB / "index.html")
    shim = build_firmware_shim()

    html = inline_stylesheet(html)
    html = inline_scripts(html, shim)
    html = add_footer_note(html)

    stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    banner = "<!-- GMXE YOLA Flasher 单文件构建 | %s | %s -->" % (stamp, SOURCE_URL)
    html = html.replace("<!DOCTYPE html>", "<!DOCTYPE html>\n" + banner, 1)

    if '<script src=' in html or 'href="style.css"' in html:
        raise RuntimeError("内联后仍存在外部资源引用，构建中止。")

    output.parent.mkdir(parents=True, exist_ok=True)
    html = re.sub(r"^[ \t]+$", "", html, flags=re.M)
    output.write_text(html, encoding="utf-8")

    size = output.stat().st_size
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    print("\n输出：%s" % output)
    print("大小：%.1f KB" % (size / 1024.0))
    print("sha256：%s" % digest)
    print("提示：请通过 HTTPS 或 localhost 打开；不要直接双击 file://。")


def main():
    parser = argparse.ArgumentParser(description="构建单文件 GMXE 烧录页面")
    parser.add_argument(
        "-o",
        "--output",
        default=str(ROOT / "dist" / "index.html"),
        help="输出路径（默认 dist/index.html）",
    )
    args = parser.parse_args()
    build(pathlib.Path(args.output).resolve())


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("构建失败：%s" % exc, file=sys.stderr)
        sys.exit(1)
