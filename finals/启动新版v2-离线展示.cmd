@echo off
chcp 65001 >nul
cd /d "%~dp0v2-pwa"
echo ================================================================
echo   离岸48小时 Offshore 48 Hours v2 · 决赛离线展示启动器
echo   地址: http://127.0.0.1:4848/?offline=1
echo   投屏模式: http://127.0.0.1:4848/?offline=1^&present=1
echo   按 Ctrl+C 可停止本地服务
echo ================================================================
start "" "http://127.0.0.1:4848/?offline=1"
python -m http.server 4848 --bind 127.0.0.1
