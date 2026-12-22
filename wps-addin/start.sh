#!/bin/bash

echo "========================================"
echo "  CodeYang WPS 加载项 - 快速启动"
echo "========================================"
echo ""

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "[错误] 未检测到 Node.js，请先安装 Node.js"
    echo "下载地址: https://nodejs.org/"
    exit 1
fi

echo "[1/4] 检查 Node.js... 通过"
echo ""

# 进入脚本所在目录
cd "$(dirname "$0")"
echo "[2/4] 当前目录: $(pwd)"
echo ""

# 安装依赖（如果需要）
if [ ! -d "node_modules" ]; then
    echo "[3/4] 安装依赖中..."
    npm install
else
    echo "[3/4] 依赖已安装"
fi
echo ""

# 启动服务器
echo "[4/4] 启动服务器..."
echo ""
echo "========================================"
echo "  服务器地址: http://localhost:3000"
echo "========================================"
echo ""
echo "现在可以在 WPS 中加载加载项了！"
echo ""
echo "步骤:"
echo "1. 打开 WPS 文字"
echo "2. 点击 [开发工具] → [加载项]"
echo "3. 选择此目录下的 manifest.xml"
echo "4. 配置 API Key 后开始使用"
echo ""
echo "按 Ctrl+C 停止服务器"
echo "========================================"
echo ""

# 启动服务器
npm start
