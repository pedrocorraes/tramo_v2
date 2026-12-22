@echo off
rem Compila a API administrativa do Tramo (tramo-admin) via MSBuild do Delphi 12 (RAD Studio 23.0).
rem Uso:  build.cmd [Plataforma] [Configuracao]
rem   build.cmd                 -> Linux64 Release  (binario para o container)
rem   build.cmd Win64 Debug     -> Win64 Debug      (rodar localmente no Windows)
rem Variaveis opcionais: BDS_ROOT (pasta do RAD Studio) e FRAMEWORK (raiz do Framework).
setlocal
set "ADMIN_PLAT=%~1"
if "%ADMIN_PLAT%"=="" set "ADMIN_PLAT=Linux64"
set "ADMIN_CFG=%~2"
if "%ADMIN_CFG%"=="" set "ADMIN_CFG=Release"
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
rem Framework sem a correcao do Migrate aplica SQL alterado em silencio (docs\ACHADOS-DELPHI.md, achado 10)
node "%~dp0..\tramo-api\tools\check-framework.cjs" %FRAMEWORK%
if errorlevel 1 exit /b 1
echo == msbuild TramoAdmin.dproj  Platform=%ADMIN_PLAT%  Config=%ADMIN_CFG%
msbuild TramoAdmin.dproj /t:Build /p:Config=%ADMIN_CFG% /p:Platform=%ADMIN_PLAT% /v:minimal /nologo
exit /b %ERRORLEVEL%
