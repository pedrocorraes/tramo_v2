@echo off
rem Compila o API do Tramo via MSBuild do Delphi 12 (RAD Studio 23.0).
rem Uso:  build.cmd [Plataforma] [Configuracao]
rem   build.cmd                 -> Linux64 Release  (binario para o container)
rem   build.cmd Win64 Debug     -> Win64 Debug      (rodar localmente no Windows)
rem Variaveis opcionais: BDS_ROOT (pasta do RAD Studio) e FRAMEWORK (raiz do Framework).
rem Obs.: o rsvars.bat limpa a variavel PLATFORM, por isso o alvo vai em TRAMO_PLAT.
setlocal
set "TRAMO_PLAT=%~1"
if "%TRAMO_PLAT%"=="" set "TRAMO_PLAT=Linux64"
set "TRAMO_CFG=%~2"
if "%TRAMO_CFG%"=="" set "TRAMO_CFG=Release"
if "%BDS_ROOT%"=="" set "BDS_ROOT=C:\Program Files (x86)\Embarcadero\Studio\23.0"

if not exist "%BDS_ROOT%\bin\rsvars.bat" (
  echo ERRO: rsvars.bat nao encontrado em "%BDS_ROOT%\bin". Defina BDS_ROOT.
  exit /b 1
)
call "%BDS_ROOT%\bin\rsvars.bat"
cd /d "%~dp0"
rem Fonte Delphi tem que ser ASCII (acento literal vira mojibake); ver tools\check-ascii.cjs
node "%~dp0tools\check-ascii.cjs"
if errorlevel 1 exit /b 1
rem Framework sem a correcao do Migrate aplica SQL alterado em silencio (docs\ACHADOS-DELPHI.md, achado 10)
node "%~dp0tools\check-framework.cjs" %FRAMEWORK%
if errorlevel 1 exit /b 1
echo == msbuild TramoApi.dproj  Platform=%TRAMO_PLAT%  Config=%TRAMO_CFG%
msbuild TramoApi.dproj /t:Build /p:Config=%TRAMO_CFG% /p:Platform=%TRAMO_PLAT% /v:minimal /nologo
exit /b %ERRORLEVEL%
