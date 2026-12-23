#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""GMXE Flasher 本地启动器。

WebUSB 需要安全上下文（https 或 localhost），因此不能直接以 file:// 打开页面。
本脚本在 127.0.0.1 上起一个静态服务并自动打开浏览器。

无需第三方依赖，使用 Python 3 标准库。
"""

import functools
import http.server
import os
import socketserver
import sys
import threading
import webbrowser


def find_server(root, start_port):
    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=root
    )
    socketserver.TCPServer.allow_reuse_address = True
    for port in range(start_port, start_port + 20):
        try:
            return socketserver.TCPServer(("127.0.0.1", port), handler), port
        except OSError:
            continue
    return None, None


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    start_port = int(os.environ.get("GMXE_PORT", "8765"))

    httpd, port = find_server(root, start_port)
    if httpd is None:
        print("未找到可用端口（%d 起）。" % start_port)
        sys.exit(1)

    url = "http://127.0.0.1:%d/web/index.html" % port
    print("YOLA 烧录器已启动：%s" % url)
    print("请使用 Chrome / Edge 打开。按 Ctrl+C 退出。")

    threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已退出。")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
