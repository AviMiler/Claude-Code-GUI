@echo off
rem VERSION 2 - ClaudeGUI.exe: runs like `node server.js` and opens the GUI as a Chrome app window (Edge if there is no Chrome).
rem Needs Node.js 18+ on THIS machine and internet (npx postject) while building. The result needs no Node on the target machine.
rem Output: release\ClaudeGUI\  (ClaudeGUI.exe, app\, config.json, README.txt) - copy the whole folder.
setlocal
where node >nul 2>nul || (echo Node.js is not installed: https://nodejs.org & exit /b 1)
cd /d "%~dp0" || exit /b 1
call node build\build-exe.js || exit /b 1
endlocal
