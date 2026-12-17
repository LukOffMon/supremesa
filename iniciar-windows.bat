@echo off
title Supremesa POS
cd /d "%~dp0"
where node >nul 2>nul || (echo Instala Node.js desde https://nodejs.org y vuelve a abrir este archivo. & pause & exit /b)
start "" http://localhost:3000
node server.js
pause
