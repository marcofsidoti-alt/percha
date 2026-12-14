@echo off
cd /d "%~dp0"
echo Recolectando prendas de todas las tiendas (tarda unos minutos)...
node scraper\scrape.js
pause
