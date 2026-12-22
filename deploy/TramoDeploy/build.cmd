@echo off
rem Compila o app de deploy (VCL, Win64 Release) com o dcc64 do Delphi 12 (RAD Studio 23.0).
rem Saida: bin\TramoDeploy.exe. Variavel opcional: BDS_ROOT (pasta do RAD Studio).
setlocal
if "%BDS_ROOT%"=="" set "BDS_ROOT=C:\Program Files (x86)\Embarcadero\Studio\23.0"
if not exist "%BDS_ROOT%\bin\rsvars.bat" (
  echo ERRO: rsvars.bat nao encontrado em "%BDS_ROOT%\bin". Defina BDS_ROOT.
  exit /b 1
)
call "%BDS_ROOT%\bin\rsvars.bat"
cd /d "%~dp0"
rem Fonte Delphi tem que ser ASCII (acento vai como escape barra-u e passa por Tx()); ver TramoDeployUtilU.pas
node "%~dp0..\..\api\tramo-api\tools\check-ascii.cjs" "%~dp0."
if errorlevel 1 exit /b 1
if not exist bin mkdir bin
if not exist dcu mkdir dcu
brcc32 -fo TramoDeploy.res TramoDeploy.rc
if errorlevel 1 exit /b 1
rem BCrypt (do Framework): o hash das senhas do painel de auditoria e calculado aqui, a senha nunca vai ao servidor
if "%FRAMEWORK%"=="" set "FRAMEWORK=%~dp0..\..\..\Framework"
dcc64 -B -Q -NSSystem;Winapi;Vcl;System.Win -U"%FRAMEWORK%\components\BCrypt\src" -E.\bin -NU.\dcu -$D- -$O+ TramoDeploy.dpr
exit /b %ERRORLEVEL%
