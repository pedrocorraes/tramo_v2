@echo off
rem Compila o painel de auditoria do Tramo via MSBuild do Delphi 12 (RAD Studio 23.0).
rem Uso:  build.cmd [Plataforma] [Configuracao]
rem   build.cmd                 -> Linux64 Release  (binario para o container)
rem   build.cmd Win64 Debug     -> Win64 Debug      (rodar localmente no Windows)
rem Variaveis opcionais: BDS_ROOT (pasta do RAD Studio) e FRAMEWORK (raiz do Framework).
setlocal
set "AUDIT_PLAT=%~1"
if "%AUDIT_PLAT%"=="" set "AUDIT_PLAT=Linux64"
set "AUDIT_CFG=%~2"
if "%AUDIT_CFG%"=="" set "AUDIT_CFG=Release"
if "%BDS_ROOT%"=="" set "BDS_ROOT=C:\Program Files (x86)\Embarcadero\Studio\23.0"

if not exist "%BDS_ROOT%\bin\rsvars.bat" (
  echo ERRO: rsvars.bat nao encontrado em "%BDS_ROOT%\bin". Defina BDS_ROOT.
  exit /b 1
)
call "%BDS_ROOT%\bin\rsvars.bat"
cd /d "%~dp0"
rem Fonte Delphi tem que ser ASCII (mesma regra da API)
node "%~dp0..\tramo-api\tools\check-ascii.cjs" "%~dp0."
if errorlevel 1 exit /b 1
echo == msbuild TramoAudit.dproj  Platform=%AUDIT_PLAT%  Config=%AUDIT_CFG%
msbuild TramoAudit.dproj /t:Build /p:Config=%AUDIT_CFG% /p:Platform=%AUDIT_PLAT% /v:minimal /nologo
exit /b %ERRORLEVEL%
