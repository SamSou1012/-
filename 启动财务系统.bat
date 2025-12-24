@echo off
chcp 65001 >nul
title 财务系统启动器

echo [1/3] 正在清理旧程序...
taskkill /F /IM node.exe /T >nul 2>&1

echo [2/3] 正在定位项目位置...
cd /d "%~dp0"

:: --- 这里的修改是关键 ---
echo [3/3] 正在准备启动浏览器...
:: 增加 3 秒延迟，确保程序先跑起来，再叫浏览器起床
timeout /t 3 /nobreak >nul
start "" "http://localhost:3004"
:: -----------------------

echo 系统已在后台运行，请不要关闭此窗口。
pnpm dev

pause