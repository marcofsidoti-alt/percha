@echo off
cd /d "%~dp0"
start "" http://localhost:8080
node servidor-local.js
pause
