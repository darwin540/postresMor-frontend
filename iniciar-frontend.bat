@echo off
cd /d "%~dp0"
echo Iniciando Postres Mor (modo local)...
call npm start -- --port 8100
