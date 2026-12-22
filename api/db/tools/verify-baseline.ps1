<#
.SYNOPSIS
  Prova que o baseline reproduz o Supabase: sobe um Postgres 17 DESCARTAVEL, aplica init + migrations,
  mede o catalogo com as mesmas consultas usadas na origem e compara com o export. Tambem roda o teste
  funcional (smoke-test.sql). Nada toca em banco real; o container e removido no final.

.PARAMETER ExportFile
  Export do Supabase (3 blocos export_json). Padrao: backend\supabase-export\out\supabase_export.txt

.PARAMETER KeepContainer
  Mantem o container (tramo-db-verify) para inspecao manual.

.PARAMETER ViaDelphi
  Alem da prova por psql, aplica as migrations pelo Migrate do Framework (TFDScript do FireDAC), usando a
  imagem da API, num banco novo do mesmo container, e compara o catalogo com o export. Detecta o que o FireDAC
  altera ou descarta em silencio (ver lint-migrations.cjs). Exige a imagem da API construida (cd api\tramo-api; docker compose build api).

.PARAMETER ApiImage
  Imagem da API Delphi usada por -ViaDelphi (padrao: tramo-api-api, a imagem que o compose da tramo-api constroi).

.PARAMETER RawSql
  Usa um baseline CRU (texto original do catalogo, SEM a protecao contra o FireDAC), gerado em
  out\migrations-raw; as migrations oficiais nao sao tocadas. Com -ViaDelphi, mede o que o Migrate da imagem
  faz com o SQL puro: e o teste da correcao do RunScriptFile no Framework (imagem antiga: diferencas;
  imagem corrigida: IDENTICO). O lint so informa, nao reprova.
#>
[CmdletBinding()]
param(
  [string]$PgImage = 'postgres:17',
  [string]$ExportFile = '',
  [switch]$KeepContainer,
  [switch]$ViaDelphi,
  [switch]$RawSql,
  [string]$ApiImage = 'tramo-api-api'
)
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot -Parent                       # backend\db
$sqled = (Resolve-Path (Join-Path $root '..\supabase-export\sql-editor')).Path
if (-not $ExportFile) { $ExportFile = (Resolve-Path (Join-Path $root '..\supabase-export\out\supabase_export.txt')).Path }
$outDir = Join-Path $root 'out'
$name = 'tramo-db-verify'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
# Diretorio das migrations usado em TODOS os passos (oficial, ou o baseline cru do -RawSql).
$migDir = if ($RawSql) { Join-Path $outDir 'migrations-raw' } else { Join-Path $root 'migrations' }

# Os argumentos do docker sao passados SEMPRE como array de strings entre aspas: assim o PowerShell nao
# confunde '-e', '-d', '-v' com parametros comuns (-ErrorAction etc.).
function Invoke-Docker {
  param([string[]]$DockerArgs)
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { & docker $DockerArgs | Out-Host } finally { $ErrorActionPreference = $prev }
  return [int]$LASTEXITCODE
}
function Invoke-DockerQuiet {
  param([string[]]$DockerArgs)
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { & docker $DockerArgs *>$null } finally { $ErrorActionPreference = $prev }
  return [int]$LASTEXITCODE
}
function Get-DockerLogs([string]$Container) {
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { return (& docker logs $Container 2>&1 | Out-String) } finally { $ErrorActionPreference = $prev }
}
function Step([string]$text) { Write-Host ''; Write-Host "== $text" -ForegroundColor Cyan }
$script:failed = $false
function Fail([string]$text) { Write-Host "FALHA: $text" -ForegroundColor Red; $script:failed = $true }

$total = if ($ViaDelphi) { 7 } else { 6 }
try {
  if ($RawSql) {
    Step "1/$total Gerando o baseline CRU (sem protecao contra o FireDAC) em out\migrations-raw"
    & node (Join-Path $PSScriptRoot 'generate-baseline.cjs') --raw $ExportFile $migDir
    if ($LASTEXITCODE -ne 0) { throw 'gerador falhou' }
    & node (Join-Path $PSScriptRoot 'lint-migrations.cjs') $migDir
    Write-Host '  (o lint reprovar aqui e esperado: este baseline e de teste, nao de producao)' -ForegroundColor Yellow
  } else {
    Step "1/$total Gerando as migrations a partir do export e conferindo o lint do FireDAC"
    & node (Join-Path $PSScriptRoot 'generate-baseline.cjs') $ExportFile
    if ($LASTEXITCODE -ne 0) { throw 'gerador falhou' }
    & node (Join-Path $PSScriptRoot 'lint-migrations.cjs') (Join-Path $root 'migrations')
    if ($LASTEXITCODE -ne 0) { throw 'lint das migrations falhou (o Migrate do FireDAC alteraria ou descartaria statements em silencio)' }
  }

  Step "2/$total Subindo $PgImage descartavel (init/00_bootstrap.sql roda na criacao)"
  $null = Invoke-DockerQuiet @('rm', '-f', $name)
  $runArgs = @('run', '-d', '--name', $name,
    '-e', 'POSTGRES_PASSWORD=teste', '-e', 'POSTGRES_DB=tramo',
    '-v', ((Join-Path $root 'init') + ':/docker-entrypoint-initdb.d:ro'),
    '-v', ($migDir + ':/migrations:ro'),
    '-v', ($sqled + ':/sqleditor:ro'),
    '-v', ((Join-Path $root 'tools') + ':/tools:ro'),
    $PgImage)
  if ((Invoke-DockerQuiet $runArgs) -ne 0) { throw 'nao consegui subir o container (a imagem foi baixada? o Docker esta rodando?)' }
  $ready = $false
  for ($i = 0; $i -lt 120; $i++) {
    $logs = Get-DockerLogs $name
    if ($logs -match 'ERROR:') { Write-Host $logs; throw 'erro no bootstrap (init/00_bootstrap.sql)' }
    if ($logs -match 'PostgreSQL init process complete' -and (Invoke-DockerQuiet @('exec', $name, 'pg_isready', '-U', 'postgres', '-d', 'tramo')) -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw 'Postgres nao ficou pronto' }
  Write-Host 'Postgres pronto; bootstrap aplicado.'

  Step "3/$total Aplicando as migrations por psql (001 schema + 002 RLS/policies)"
  foreach ($m in '001_baseline.sql', '002_rls_policies.sql') {
    if ((Invoke-Docker @('exec', $name, 'psql', '-X', '-q', '-U', 'postgres', '-d', 'tramo', '-v', 'ON_ERROR_STOP=1', '-f', "/migrations/$m")) -ne 0) { throw "falha ao aplicar $m" }
    Write-Host "  aplicada: $m"
  }

  Step "4/$total Medindo o catalogo do banco novo (mesmas consultas da origem)"
  foreach ($p in @(@('parte2_auditoria', 'p2.json'), @('parte3_schema', 'p3.json'))) {
    $cmd = "psql -X -q -At -U postgres -d tramo -v ON_ERROR_STOP=1 -f /sqleditor/$($p[0]).sql -o /tmp/$($p[1])"
    if ((Invoke-Docker @('exec', $name, 'sh', '-c', $cmd)) -ne 0) { throw "falha ao medir $($p[0])" }
    if ((Invoke-DockerQuiet @('cp', "${name}:/tmp/$($p[1])", (Join-Path $outDir $p[1]))) -ne 0) { throw "falha ao copiar $($p[1])" }
  }

  Step "5/$total Comparando com o Supabase de origem"
  & node (Join-Path $PSScriptRoot 'compare-with-export.cjs') $ExportFile (Join-Path $outDir 'p2.json') (Join-Path $outDir 'p3.json')
  if ($LASTEXITCODE -ne 0) { Fail 'o catalogo novo difere do original' }

  Step "6/$total Teste funcional (cadastro, create_project_complete, guardas, RLS, isolamento)"
  # "2>&1" dentro do container: os NOTICE do psql saem no stdout e nao viram erro vermelho no PowerShell.
  if ((Invoke-Docker @('exec', $name, 'sh', '-c', 'psql -X -q -U postgres -d tramo -v ON_ERROR_STOP=1 -f /tools/smoke-test.sql 2>&1')) -ne 0) { Fail 'teste funcional falhou' }

  if ($ViaDelphi) {
    Step "7/7 Aplicando pelo Migrate do Delphi (FireDAC) e comparando o catalogo"
    # Banco novo no mesmo container; a API roda no namespace de rede do container do Postgres (host = 127.0.0.1).
    $null = Invoke-DockerQuiet @('exec', $name, 'psql', '-X', '-q', '-U', 'postgres', '-d', 'postgres', '-c', 'CREATE DATABASE viadelphi')
    if ((Invoke-Docker @('exec', $name, 'psql', '-X', '-q', '-U', 'postgres', '-d', 'viadelphi', '-v', 'ON_ERROR_STOP=1', '-f', '/docker-entrypoint-initdb.d/00_bootstrap.sql')) -ne 0) { throw 'bootstrap do banco viadelphi falhou' }
    $api = 'tramo-db-verify-api'
    $null = Invoke-DockerQuiet @('rm', '-f', $api)
    $apiArgs = @('run', '-d', '--name', $api, '--network', "container:$name",
      '-e', 'APP_DATABASE__HOST=127.0.0.1', '-e', 'APP_DATABASE__PORT=5432', '-e', 'APP_DATABASE__DATABASE=viadelphi',
      '-e', 'APP_DATABASE__USERNAME=postgres', '-e', 'APP_DATABASE__PASSWORD=teste',
      '-e', 'APP_AUTH__JWT__SECRET=verificacao-verificacao-verificacao-0123', '-e', 'APP_CACHE__DRIVER=memory',
      '-e', 'APP_DATABASE__MIGRATIONS__DIRECTORY=/migrations',
      '-v', ($migDir + ':/migrations:ro'), $ApiImage)
    try {
      if ((Invoke-DockerQuiet $apiArgs) -ne 0) { throw "nao consegui subir a imagem $ApiImage (construa com: cd api\tramo-api; docker compose build api)" }
      $apiLog = ''
      for ($i = 0; $i -lt 120; $i++) {
        $apiLog = Get-DockerLogs $api
        if ($apiLog -match 'Migrations aplicadas agora: (\d+)' -or $apiLog -match 'Falha ao aplicar') { break }
        Start-Sleep -Milliseconds 750
      }
      if ($apiLog -notmatch 'Migrations aplicadas agora: 2') {
        Write-Host (($apiLog -split "`n" | Select-Object -Last 8) -join "`n")
        throw 'o Migrate do Delphi nao aplicou as 2 migrations'
      }
      Write-Host '  Migrate do Delphi: aplicadas 2 migrations.'
    } finally { $null = Invoke-DockerQuiet @('rm', '-f', $api) }
    foreach ($p in @(@('parte2_auditoria', 'dp2.json'), @('parte3_schema', 'dp3.json'))) {
      $cmd = "psql -X -q -At -U postgres -d viadelphi -v ON_ERROR_STOP=1 -f /sqleditor/$($p[0]).sql -o /tmp/$($p[1])"
      if ((Invoke-Docker @('exec', $name, 'sh', '-c', $cmd)) -ne 0) { throw "falha ao medir $($p[0]) (viadelphi)" }
      if ((Invoke-DockerQuiet @('cp', "${name}:/tmp/$($p[1])", (Join-Path $outDir $p[1]))) -ne 0) { throw "falha ao copiar $($p[1])" }
    }
    & node (Join-Path $PSScriptRoot 'compare-with-export.cjs') $ExportFile (Join-Path $outDir 'dp2.json') (Join-Path $outDir 'dp3.json') '--ignore-table=_schema_migrations'
    if ($LASTEXITCODE -ne 0) { Fail 'aplicado pelo Migrate do Delphi, o catalogo difere do original (o FireDAC alterou ou descartou algo)' }
  }
}
catch { Fail $_.Exception.Message }
finally {
  if (-not $KeepContainer) { $null = Invoke-DockerQuiet @('rm', '-f', $name) } else { Write-Host "Container mantido: $name (senha: teste, banco: tramo)" }
}

Write-Host ''
if ($script:failed) { Write-Host 'VERIFICACAO REPROVADA' -ForegroundColor Red; exit 1 }
Write-Host 'VERIFICACAO APROVADA' -ForegroundColor Green
exit 0
