@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 24 LTS and reopen this file. & pause & exit /b 1)
if not exist node_modules\.bin\vite.cmd call npm ci
if errorlevel 1 goto fail
set OPEN_BROWSER=1
call npm start
:fail
pause
