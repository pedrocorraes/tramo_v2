@echo off
rem Sobe a tramo-admin local e prepara o Postman (ver iniciar-local.ps1). Clique duas vezes ou rode no terminal.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0iniciar-local.ps1" %*
echo.
pause
