@echo off
setlocal
title Kormochitro - Start

cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed.
  echo.
  echo Please install the LTS version from https://nodejs.org/
  echo After installing Node.js, double-click this file again.
  echo.
  start "" "https://nodejs.org/"
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Please reinstall Node.js from https://nodejs.org/
  pause
  exit /b 1
)

for /f "tokens=1 delims=v." %%v in ('node --version') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 18 (
  echo This project requires Node.js 18 or newer.
  echo Please install the current LTS version from https://nodejs.org/
  start "" "https://nodejs.org/"
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo First-time setup: installing project packages...
  echo This step needs an internet connection.
  call npm install
  if errorlevel 1 (
    echo.
    echo Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo Starting Kormochitro...
echo Keep this window open while using the app.
start "" /min cmd /c "timeout /t 5 /nobreak >nul & start http://localhost:5173/"
call npm run dev

echo.
echo Kormochitro has stopped.
pause
