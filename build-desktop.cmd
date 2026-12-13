@echo off
rem VERSION 1 - one portable EXE (Electron window, runs everything, no install, no Node needed on the target machine).
rem Needs Node.js 18+ on THIS machine, and internet on the first run (Electron is downloaded once and cached).
rem Output: release\ClaudeCodeGUI.exe
setlocal
where node >nul 2>nul || (echo Node.js is not installed: https://nodejs.org & exit /b 1)
cd /d "%~dp0desktop" || exit /b 1
if not exist node_modules\.bin\electron-builder.cmd (
  if exist node_modules rmdir /s /q node_modules
  call npm install --no-audit --no-fund || exit /b 1
)
call npm run dist:win || exit /b 1
if not exist "%~dp0release" mkdir "%~dp0release"
copy /y dist\ClaudeCodeGUI.exe "%~dp0release\ClaudeCodeGUI.exe" >nul || exit /b 1
rmdir /s /q dist
echo.
echo Done: %~dp0release\ClaudeCodeGUI.exe
endlocal
