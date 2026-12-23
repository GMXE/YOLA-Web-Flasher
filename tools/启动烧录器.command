#!/bin/bash
# GMXE Flasher 启动脚本（macOS）
cd "$(dirname "$0")" || exit 1
exec python3 serve.py
