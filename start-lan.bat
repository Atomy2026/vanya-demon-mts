@echo off
chcp 65001 >nul
title ATOMYCRAFT LAN Server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required. Install it from https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules\ws\package.json" (
  echo Installing server dependencies...
  call npm install
  if errorlevel 1 (pause & exit /b 1)
)
echo.
echo Find the IPv4 address below and share http://YOUR-IP:3000/atomycraft/ with up to 3 colleagues.
echo Keep this window open while playing.
echo.
ipconfig | findstr /i "IPv4"
echo.
call npm start
pause
