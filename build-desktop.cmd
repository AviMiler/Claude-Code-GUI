@echo off
rem Builds the Windows desktop program (Electron). Needs Node.js 18+ and internet on the first run.
rem Output: desktop\dist\Claude Code GUI Setup 1.0.0.exe (installer: ClaudeCodeGUI-Setup.exe) and desktop\dist\win-unpacked\ (runs without installing).
setlocal
where node >nul 2>nul || (echo Node.js is not installed: https://nodejs.org & exit /b 1)
cd /d "%~dp0desktop" || exit /b 1
if not exist node_modules (call npm install --no-audit --no-fund || exit /b 1)
call npm run dist:win || exit /b 1
echo.
echo Done:
echo   Installer:  %~dp0desktop\dist\ClaudeCodeGUI-Setup.exe
echo   No install: %~dp0desktop\dist\win-unpacked\Claude Code GUI.exe
endlocal
