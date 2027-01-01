# Monta o pacote de uma versao do Tramo para a VPS: compila a API, o painel de auditoria e a API administrativa (Linux64),
# faz o build do front, monta as seis imagens (tramo-api, tramo-sendmail, tramo-web, tramo-audit, tramo-admin,
# tramo-medidor) e grava tudo em <Saida>\<Versao>\:
#   tramo-<Versao>.tar.gz   as imagens (docker save, comprimido; o "docker load" da VPS le direto)
#   servidor\               compose.yml, scripts, nginx, init e seed, com fim de linha LF
#   MANIFESTO.txt           versao, data e sha256 do pacote
# Quem chama e o app de deploy (deploy\TramoDeploy); da para rodar a mao:
#   powershell -ExecutionPolicy Bypass -File deploy\local\montar-pacote.ps1 -Versao 20261128-1500
# Cada passo comeca com "### PASSO n/7": o app usa essas linhas para mostrar o andamento.
param(
  [Parameter(Mandatory = $true)][string]$Versao,
  [string]$Raiz = '',
  [string]$Saida = ''
)
$ErrorActionPreference = 'Continue'
# No PowerShell 5.1 o $PSScriptRoot ainda esta vazio nos valores padrao do param(): calcula aqui.
if (-not $Raiz) { $Raiz = (Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..\..')).Path }
if (-not $Saida) { $Saida = Join-Path $env:LOCALAPPDATA 'TramoDeploy\pacotes' }
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Fail([string]$msg) { Write-Output "ERRO: $msg"; exit 1 }
function Passo([string]$texto) { Write-Output "### PASSO $texto" }
function Run([string]$exe, [string[]]$argumentos) {
  & $exe @argumentos
  if ($LASTEXITCODE -ne 0) { Fail "$exe saiu com codigo $LASTEXITCODE" }
}

if ($Versao -notmatch '^[0-9A-Za-z._-]+$') { Fail "versao invalida: $Versao" }
$api = Join-Path $Raiz 'api'
$app = Join-Path $Raiz 'app'
$dep = Join-Path $Raiz 'deploy'
$out = Join-Path $Saida $Versao
if (Test-Path $out) { Fail "o pacote $Versao ja existe em $out (escolha outra versao)" }
$tmp = Join-Path $env:TEMP ("tramo-pacote-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null

try {
  Passo '1/7 conferencias (lint das migrations)'
  Run 'node' @((Join-Path $api 'db\tools\lint-migrations.cjs'), (Join-Path $api 'db\migrations'))
  Run 'node' @((Join-Path $api 'db\tools\lint-migrations.cjs'), (Join-Path $api 'tramo-api\migrations'))
  Run 'node' @((Join-Path $api 'db\tools\lint-migrations.cjs'), (Join-Path $api 'tramo-admin\migrations'))

  Passo '2/7 compilando a API, o painel de auditoria e a API administrativa (Linux64 Release)'
  Run 'cmd.exe' @('/c', (Join-Path $api 'tramo-api\build.cmd'), 'Linux64', 'Release')
  Run 'cmd.exe' @('/c', (Join-Path $api 'tramo-audit\build.cmd'), 'Linux64', 'Release')
  Run 'cmd.exe' @('/c', (Join-Path $api 'tramo-admin\build.cmd'), 'Linux64', 'Release')

  Passo '3/7 build do front e do painel administrativo (modo vps)'
  Push-Location $app
  try { Run 'npm.cmd' @('run', 'build', '--', '--mode', 'vps') } finally { Pop-Location }
  $dist = Join-Path $app 'dist'
  $presos = Get-ChildItem (Join-Path $dist 'assets') -Filter *.js | Select-String -SimpleMatch '127.0.0.1:9100' -List
  if ($presos) { Fail 'o build ainda aponta para 127.0.0.1:9100 (o .env.vps nao valeu)' }
  # o painel administrativo, servido em /painel/ pelo mesmo nginx (base /painel/ no modo vps)
  $painel = Join-Path $Raiz 'painel'
  Push-Location $painel
  try {
    if (-not (Test-Path (Join-Path $painel 'node_modules'))) { Run 'npm.cmd' @('ci') }
    Run 'npm.cmd' @('run', 'build', '--', '--mode', 'vps')
  } finally { Pop-Location }
  $distPainel = Join-Path $painel 'dist'
  $htmlPainel = [IO.File]::ReadAllText((Join-Path $distPainel 'index.html'))
  if ($htmlPainel -match '<script>') { Fail 'o index.html do painel tem script inline: a CSP do /painel/ (nginx.conf) bloquearia' }
  if ($htmlPainel -notmatch '/painel/assets/') { Fail 'o build do painel nao usou a base /painel/' }

  Passo '4/7 CSP do index.html'
  $linhas = & node (Join-Path $api 'baterias\csp-hash.cjs') $dist
  if ($LASTEXITCODE -ne 0) { Fail 'csp-hash.cjs falhou' }
  $hashes = @($linhas | Where-Object { $_ -match '^inline: (sha256-\S+)$' } | ForEach-Object { $Matches[1] })
  if ($hashes.Count -ne 1) { Fail "esperava 1 script inline no index.html, achei $($hashes.Count): ajuste deploy\imagens\web\nginx.conf" }
  Write-Output "hash: $($hashes[0])"
  $web = Join-Path $tmp 'web'
  New-Item -ItemType Directory -Force $web | Out-Null
  Copy-Item -Recurse $dist (Join-Path $web 'dist')
  Copy-Item -Recurse $distPainel (Join-Path $web 'painel')
  Copy-Item (Join-Path $dep 'imagens\web\Dockerfile') $web
  $conf = [IO.File]::ReadAllText((Join-Path $dep 'imagens\web\nginx.conf')).Replace('__CSP_HASH__', $hashes[0]).Replace("`r`n", "`n")
  [IO.File]::WriteAllText((Join-Path $web 'nginx.conf'), $conf, (New-Object Text.UTF8Encoding($false)))

  Passo '5/7 imagens Docker'
  Run 'docker' @('build', '--load', '--progress=plain', '-f', (Join-Path $api 'tramo-api\docker\Dockerfile'), '-t', "tramo-api:$Versao", $api)
  Run 'docker' @('build', '--load', '--progress=plain', '-t', "tramo-sendmail:$Versao", (Join-Path $api 'sendmail'))
  Run 'docker' @('build', '--load', '--progress=plain', '-t', "tramo-web:$Versao", $web)
  Run 'docker' @('build', '--load', '--progress=plain', '-f', (Join-Path $api 'tramo-audit\docker\Dockerfile'), '-t', "tramo-audit:$Versao", $api)
  Run 'docker' @('build', '--load', '--progress=plain', '-f', (Join-Path $api 'tramo-admin\docker\Dockerfile'), '-t', "tramo-admin:$Versao", $api)
  Run 'docker' @('build', '--load', '--progress=plain', '-t', "tramo-medidor:$Versao", (Join-Path $api 'medidor'))

  Passo '6/7 pacote das imagens'
  New-Item -ItemType Directory -Force $out | Out-Null
  $tar = Join-Path $tmp 'imagens.tar'
  Run 'docker' @('save', '-o', $tar, "tramo-api:$Versao", "tramo-sendmail:$Versao", "tramo-web:$Versao", "tramo-audit:$Versao", "tramo-admin:$Versao", "tramo-medidor:$Versao")
  $gz = Join-Path $out "tramo-$Versao.tar.gz"
  $in = [IO.File]::OpenRead($tar)
  $fs = [IO.File]::Create($gz)
  $z = New-Object IO.Compression.GZipStream($fs, [IO.Compression.CompressionLevel]::Optimal)
  try { $in.CopyTo($z) } finally { $z.Dispose(); $fs.Dispose(); $in.Dispose() }
  Write-Output ("pacote: {0} ({1:N0} MB)" -f $gz, ((Get-Item $gz).Length / 1MB))

  Passo '7/7 arquivos do servidor'
  $srv = Join-Path $out 'servidor'
  foreach ($d in @($srv, (Join-Path $srv 'init'), (Join-Path $srv 'seed'))) { New-Item -ItemType Directory -Force $d | Out-Null }
  $copias = @{}
  foreach ($f in @('compose.yml', 'aplicar.sh', 'backup.sh', 'backup-cifrar.sh', 'backup-enviar.sh', 'backup-testar.sh', 'vigia.sh', 'monitor.sh', 'medidor.sh', 'pedidos.sh', 'configurar-nginx.sh', 'preparar-vps.sh', 'nginx-host.conf.modelo', 'nginx-limites.conf', 'env.modelo', 'admin-banco.sql')) {
    $copias[(Join-Path $dep "servidor\$f")] = (Join-Path $srv $f)
  }
  $copias[(Join-Path $api 'db\init\00_bootstrap.sql')] = (Join-Path $srv 'init\00_bootstrap.sql')
  $copias[(Join-Path $api 'tramo-api\seed\plan-catalog.sql')] = (Join-Path $srv 'seed\plan-catalog.sql')
  $copias[(Join-Path $api 'tramo-api\seed\v1-system-content.sql')] = (Join-Path $srv 'seed\v1-system-content.sql')
  foreach ($k in $copias.Keys) {
    if (-not (Test-Path $k)) { Fail "falta $k" }
    $texto = [IO.File]::ReadAllText($k).Replace("`r`n", "`n")
    [IO.File]::WriteAllText($copias[$k], $texto, (New-Object Text.UTF8Encoding($false)))
  }
  $sha = (Get-FileHash -Algorithm SHA256 $gz).Hash.ToLower()
  $manifesto = "versao=$Versao`ndata=$((Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss')) UTC`npacote=tramo-$Versao.tar.gz`nsha256=$sha`ncsp=$($hashes[0])`n"
  [IO.File]::WriteAllText((Join-Path $out 'MANIFESTO.txt'), $manifesto, (New-Object Text.UTF8Encoding($false)))
  Write-Output "sha256: $sha"
  Write-Output "PACOTE PRONTO: $out"
  exit 0
}
finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
