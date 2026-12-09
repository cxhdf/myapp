@echo off
chcp 65001 >nul
title 小步闯关 - 本地预览
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   没有找到 Node.js。
  echo   请先安装 Node.js 20 或更高版本： https://nodejs.org/
  echo   安装完成后重新双击本文件。
  echo.
  pause
  exit /b 1
)

echo.
echo   正在启动本地服务器，请不要关闭这个窗口...
echo   手机和平板需要和电脑连同一个 Wi-Fi。
echo.
node tools\serve.mjs
pause
