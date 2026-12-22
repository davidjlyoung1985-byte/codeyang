@echo off
echo ========================================
echo   CodeYang WPS 加载项 - 快速启动
echo ========================================
echo.

REM 检查 Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)

echo [1/4] 检查 Node.js... 通过
echo.

REM 进入目录
cd /d "%~dp0"
echo [2/4] 当前目录: %CD%
echo.

REM 安装依赖（如果需要）
if not exist "node_modules" (
    echo [3/4] 安装依赖中...
    call npm install
) else (
    echo [3/4] 依赖已安装
)
echo.

REM 启动服务器
echo [4/4] 启动服务器...
echo.
echo ========================================
echo   服务器地址: http://localhost:3000
echo ========================================
echo.
echo 现在可以在 WPS 中加载加载项了！
echo.
echo 步骤:
echo 1. 打开 WPS 文字
echo 2. 点击 [开发工具] - [加载项]
echo 3. 选择此目录下的 manifest.xml
echo 4. 配置 API Key 后开始使用
echo.
echo 按 Ctrl+C 停止服务器
echo ========================================
echo.

REM 启动服务器
npm start
