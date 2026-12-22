# Sobe a tramo-admin no SEU computador (so desenvolvimento) e prepara tudo para o Postman.
#
# O que faz, em ordem:
#   1. confere que o Postgres do Docker esta no ar e que o TramoAdmin.exe existe;
#   2. cria o usuario "postman" do painel (ou, se ele ja existe, troca a senha), com uma senha nova e aleatoria;
#   3. sobe a API em http://127.0.0.1:9300 (agendador desligado: a colecao aciona quando precisa);
#   4. grava um ambiente do Postman JA PREENCHIDO na pasta temporaria e mostra o caminho.
#
# Como rodar (a partir da raiz do projeto):
#   powershell -ExecutionPolicy Bypass -File api\tramo-admin\postman\iniciar-local.ps1
# ou clique duas vezes em iniciar-local.cmd (na mesma pasta).
#
# Para parar a API:   Get-Process TramoAdmin | Stop-Process
#
# Os valores (senha, chave e segredos) sao novos a cada execucao e valem so para esta API local.
# Nada disso vai para o repositorio. A API local usa o banco "tramo_admin" do Postgres do Docker, com o usuario
# administrador do Postgres de desenvolvimento (o mesmo do .env da tramo-api).
param(
  [string]$Banco = 'tramo_admin',
  [string]$Usuario = 'postman'
)

$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$api = (Resolve-Path (Join-Path $aqui '..')).Path
$exe = Join-Path $api 'bin\Win64\Debug\TramoAdmin.exe'
$envApi = Join-Path $api '..\tramo-api\.env'

function Falhar([string]$msg) { Write-Host ''; Write-Host "ERRO: $msg" -ForegroundColor Red; exit 1 }
function Novo-Texto([int]$n) { -join ((48..57 + 65..90 + 97..122) | Get-Random -Count $n | ForEach-Object { [char]$_ }) }
function Ler-Env([string]$chave) {
  $l = Select-String -Path $envApi -Pattern ('^' + $chave + '=') | Select-Object -First 1
  if ($l) { return $l.Line.Substring($chave.Length + 1).Trim() }
  return ''
}

if (-not (Test-Path $exe)) { Falhar "Nao achei $exe`nCompile antes:  cd api\tramo-admin ; cmd /c .\build.cmd Win64 Debug" }
if (-not (Test-Path $envApi)) { Falhar "Nao achei $envApi (o .env da tramo-api)." }
$pgSenha = Ler-Env 'POSTGRES_PASSWORD'
$pgUser = Ler-Env 'POSTGRES_USER'
if ($pgUser -eq '') { $pgUser = 'tramo' }
if ($pgSenha -eq '') { Falhar 'POSTGRES_PASSWORD nao esta no .env da tramo-api.' }

# o Postgres do Docker (porta 5436)
$tcp = New-Object System.Net.Sockets.TcpClient
try { $tcp.Connect('127.0.0.1', 5436) } catch { Falhar 'O Postgres nao responde em 127.0.0.1:5436. Suba o Docker da tramo-api (docker compose up -d) e tente de novo.' } finally { $tcp.Close() }
$existe = docker exec tramo-api-postgres psql -U $pgUser -d postgres -Atc "select 1 from pg_database where datname = '$Banco'"
if ("$existe".Trim() -ne '1') { Falhar "O banco '$Banco' nao existe no Postgres do Docker. Crie-o (comando no comentario do servico admin, em api\tramo-api\docker-compose.yml)." }

Get-Process TramoAdmin -ErrorAction SilentlyContinue | Stop-Process -Force
for ($i = 0; $i -lt 20 -and (Get-Process TramoAdmin -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }

$senha ='Pm' + (Novo-Texto 14) + '#9x'
$chave = 'tramo-api'
$segredo = Novo-Texto 40
$mpSegredo = Novo-Texto 32

$env:APP_DATABASE__HOST = '127.0.0.1'
$env:APP_DATABASE__PORT = '5436'
$env:APP_DATABASE__DATABASE = $Banco
$env:APP_DATABASE__USERNAME = $pgUser
$env:APP_DATABASE__PASSWORD = $pgSenha
$env:APP_ADMIN__SWAGGER_ENABLED = 'true'
$env:APP_ADMIN__CORS_ORIGINS = 'http://localhost:5173'
$env:APP_SCHEDULER__ENABLED = 'false'
$env:APP_INTEGRATION__APP_KEY = $chave
$env:APP_INTEGRATION__SECRET = $segredo
$env:APP_MERCADOPAGO__WEBHOOK_SECRET = $mpSegredo
$env:APP_MANAGEMENT__FRONT_URL = 'http://localhost:5173/gestao'

# o TramoAdmin.exe procura a pasta config\ a partir da pasta atual: sem isso a senha sai diferente da que a API confere
Set-Location $api
[System.Environment]::CurrentDirectory = $api
Write-Host "Preparando o usuario '$Usuario' do painel..."

$null = $senha | & $exe --create-user $Usuario --display 'Postman (teste)'
if ($LASTEXITCODE -ne 0) {
  $null = $senha | & $exe --reset-password $Usuario
  if ($LASTEXITCODE -ne 0) { Falhar "Nao consegui criar nem trocar a senha do usuario '$Usuario'." }
}

$carimbo = Get-Date -Format 'yyyyMMdd-HHmmss'
$log = Join-Path $env:TEMP "tramo-admin-local-$carimbo.log"
$logErr = Join-Path $env:TEMP "tramo-admin-local-$carimbo.err.log"
Write-Host 'Subindo a API...'
Start-Process -FilePath $exe -ArgumentList '-daemon' -WorkingDirectory $api -RedirectStandardOutput $log -RedirectStandardError $logErr -WindowStyle Hidden

$no = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  try { if ((Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:9300/admin-api/health').StatusCode -eq 200) { $no = $true; break } } catch { }
}
if (-not $no) { Falhar "A API nao respondeu em 30 s. Veja o log: $log" }

# confere de verdade: entra no painel com o usuario e a senha que serao colocados no ambiente do Postman
$corpoLogin = @{ username = $Usuario; password = $senha } | ConvertTo-Json
$loginOk = $false
try { $loginOk = ((Invoke-WebRequest -UseBasicParsing -Method Post -Uri 'http://127.0.0.1:9300/admin-api/v1/auth/login' -ContentType 'application/json' -Body $corpoLogin).StatusCode -eq 200) } catch { }
if (-not $loginOk) { Falhar "A API subiu, mas o login de teste com o usuario '$Usuario' falhou. Rode o script de novo (ele troca a senha); se repetir, veja o log: $log" }

# ambiente do Postman ja preenchido (so no seu computador: pasta temporaria)
$modelo = Get-Content (Join-Path $aqui 'Tramo-Admin-local.postman_environment.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$valores = @{ username = $Usuario; password = $senha; integration_key = $chave; integration_secret = $segredo; mp_webhook_secret = $mpSegredo }
foreach ($v in $modelo.values) { if ($valores.ContainsKey($v.key)) { $v.value = $valores[$v.key] } }
$modelo.id = [guid]::NewGuid().ToString()
$modelo.name = 'Tramo Admin (local, preenchido)'
$arq = Join-Path $env:TEMP 'Tramo-Admin-local-PREENCHIDO.postman_environment.json'
[System.IO.File]::WriteAllText($arq, ($modelo | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))

Write-Host ''
Write-Host 'PRONTO. A tramo-admin esta no ar.' -ForegroundColor Green
Write-Host '  API:      http://127.0.0.1:9300/admin-api/'
Write-Host '  Swagger:  http://127.0.0.1:9300/admin-api/swagger/'
Write-Host ''
Write-Host 'No Postman, importe estes DOIS arquivos (File > Import):'
Write-Host "  1) $(Join-Path $aqui 'Tramo-Admin.postman_collection.json')"
Write-Host "  2) $arq   (ambiente ja preenchido)"
Write-Host 'Depois escolha o ambiente "Tramo Admin (local, preenchido)" no canto superior direito.'
Write-Host ''
Write-Host "Usuario do painel: $Usuario   (a senha esta no ambiente importado; vale so ate rodar este script de novo)"
Write-Host 'Para parar a API:  Get-Process TramoAdmin | Stop-Process'
