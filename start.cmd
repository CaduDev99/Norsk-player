@echo off
cd /d "%~dp0"
if not exist node_modules (
  call npm ci
  if errorlevel 1 goto error
)
node server.mjs
pause
exit /b
:error
echo Falha ao instalar as dependencias. Confira se o Node.js esta instalado.
pause
