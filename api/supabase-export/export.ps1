<#
.SYNOPSIS
  Exporta do Supabase, em modo SOMENTE LEITURA, o schema, a auditoria de seguranca (RLS, policies,
  funcoes, triggers) e o censo de dados necessarios para planejar a migracao para Postgres + API Delphi.

.DESCRIPTION
  Nao instala nada no Windows: usa o Docker para rodar psql e pg_dump (imagem postgres alpine).
  Nenhuma escrita e feita no banco: as consultas rodam com default_transaction_read_only=on e
  pg_dump apenas le. A senha nunca vai para a linha de comando nem para disco.

  Saidas em .\out\ (ignorada pelo git):
    c*.csv  censo (contagens por tabela/escritorio, usuarios, storage)
    a*.csv  auditoria (RLS, policies, funcoes, triggers, constraints, colunas, indices)
    d*.csv  integridade (orfaos, filhos em escritorio diferente do pai, status de tarefas)
    schema_public.sql, schema_auth.sql, schema_storage.sql   (somente estrutura)
    _run_info.txt                                            (resumo da execucao)

.PARAMETER DbHost
  Host do Postgres do Supabase. Use o "Session pooler" (IPv4) do painel:
  Project Settings > Database > Connection string > Session pooler.
  Ex.: aws-0-sa-east-1.pooler.supabase.com

.PARAMETER User
  Usuario. No pooler tem o formato postgres.<project-ref>. Ex.: postgres.abcdefghijklmnop

.PARAMETER Port
  5432 (session pooler ou conexao direta). NAO use 6543 (transaction pooler): pg_dump nao funciona nele.

.PARAMETER IncludeData
  Tambem gera o dump de DADOS em .\out-data\ (contem dados de clientes e hashes de senha).
  Nao e necessario para esta etapa.

.PARAMETER NoSsl
  Desliga SSL. Somente para o teste local (test\run-local-test.ps1). O Supabase exige SSL.

.EXAMPLE
  .\export.ps1 -DbHost aws-0-sa-east-1.pooler.supabase.com -User postgres.abcdefghijklmnop
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$DbHost,
  [Parameter(Mandatory = $true)][string]$User,
  [int]$Port = 5432,
  [string]$Database = 'postgres',
  [string]$PgImage = 'postgres:17-alpine',
  [string]$OutDir = '',
  [string]$OutDataDir = '',
  [string]$Network = '',
  [switch]$IncludeData,
  [switch]$NoSsl
)

$ErrorActionPreference = 'Stop'

# Aqui, e nao no padrao do parametro: no PowerShell 5.1, chamado com -File, $PSScriptRoot ainda esta vazio no bloco param
if (-not $OutDir) { $OutDir = Join-Path $PSScriptRoot 'out' }
if (-not $OutDataDir) { $OutDataDir = Join-Path $PSScriptRoot 'out-data' }
$sqlDir = Join-Path $PSScriptRoot 'sql'
$scriptsDir = Join-Path $PSScriptRoot 'scripts'

# 1) Docker precisa estar rodando
$ErrorActionPreference = 'Continue'   # stderr de comando nativo nao pode ser terminante aqui
$null = & docker version --format '{{.Server.Version}}' *>$null
$dockerExit = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($dockerExit -ne 0) {
  throw 'O Docker nao esta rodando. Abra o Docker Desktop, espere ficar verde e rode de novo.'
}

# 2) Senha: variavel de ambiente PGPASSWORD ou prompt (nao exibida). So existe neste processo.
$setPassword = $false
if (-not $env:PGPASSWORD) {
  $secure = Read-Host 'Senha do banco (nao sera exibida)' -AsSecureString
  $env:PGPASSWORD = [System.Net.NetworkCredential]::new('', $secure).Password
  $setPassword = $true
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Get-ChildItem -Path $OutDir -File -ErrorAction SilentlyContinue | Remove-Item -Force
if ($IncludeData) { New-Item -ItemType Directory -Force -Path $OutDataDir | Out-Null }

$sslMode = 'require'
if ($NoSsl) { $sslMode = 'disable' }

function Invoke-InContainer {
  param([string]$Script, [switch]$WithData)
  $dockerArgs = @(
    'run', '--rm',
    '-e', 'PGPASSWORD',
    '-e', "PGHOST=$DbHost",
    '-e', "PGPORT=$Port",
    '-e', "PGUSER=$User",
    '-e', "PGDATABASE=$Database",
    '-e', "PGSSLMODE=$sslMode",
    '-e', 'PGCONNECT_TIMEOUT=20',
    '-e', 'PGAPPNAME=tramo-export',
    '-v', "${sqlDir}:/sql:ro",
    '-v', "${scriptsDir}:/scripts:ro",
    '-v', "${OutDir}:/out"
  )
  if ($WithData) { $dockerArgs += @('-v', "${OutDataDir}:/out-data") }
  if ($Network) { $dockerArgs += @('--network', $Network) }
  $dockerArgs += @($PgImage, 'sh', "/scripts/$Script")
  # O docker escreve progresso de download da imagem no stderr; no PowerShell 5.1 isso nao pode
  # virar erro terminante. O resultado real vem do codigo de saida.
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try { & docker @dockerArgs | Out-Host } finally { $ErrorActionPreference = $prev }
  # Out-Host evita que a saida do docker vire parte do valor de retorno; so o codigo de saida volta.
  return [int]$LASTEXITCODE
}

# Uma unica tentativa antes de tudo: com a senha errada, as dezenas de conexoes seguintes fazem o Supabase bloquear o acesso
$prev = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$netArgs = @(); if ($Network) { $netArgs = @('--network', $Network) }
$teste = & docker run --rm -e PGPASSWORD -e "PGHOST=$DbHost" -e "PGPORT=$Port" -e "PGUSER=$User" -e "PGDATABASE=$Database" -e "PGSSLMODE=$sslMode" -e PGCONNECT_TIMEOUT=20 @netArgs $PgImage psql -X -q -At -c 'select 1' 2>&1 | ForEach-Object { "$_" }
$testeCodigo = $LASTEXITCODE
$ErrorActionPreference = $prev
if ($testeCodigo -ne 0) {
  if ($setPassword) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
  $erro = ($teste | Where-Object { $_ -match 'FATAL|error' } | Select-Object -Last 1)
  Write-Host ""
  Write-Host "Nao foi possivel entrar no banco. Nada foi exportado." -ForegroundColor Red
  if ("$erro" -match 'ECIRCUITBREAKER') { Write-Host 'O Supabase bloqueou as conexoes por excesso de senhas erradas. Espere alguns minutos antes de tentar de novo.' }
  elseif ("$erro" -match 'password authentication failed') { Write-Host 'A senha do banco nao confere. Nao insista: varias senhas erradas bloqueiam o acesso por um tempo.' }
  elseif ("$erro" -match 'Tenant or user not found|ENOTFOUND') { Write-Host 'O endereco ou o usuario nao conferem com o projeto (veja Connect > Session pooler).' }
  Write-Host "$erro"
  exit 1
}

$started = Get-Date
$failed = 0
try {
  Write-Host ''
  Write-Host "== Consultas de censo, auditoria e integridade (somente leitura) ==" -ForegroundColor Cyan
  if ((Invoke-InContainer -Script 'run_queries.sh') -ne 0) { $failed++ }

  Write-Host ''
  Write-Host "== Dump de schema (sem dados) ==" -ForegroundColor Cyan
  if ((Invoke-InContainer -Script 'dump_schema.sh') -ne 0) { $failed++ }

  if ($IncludeData) {
    Write-Host ''
    Write-Host "== Dump de DADOS (opcional) ==" -ForegroundColor Yellow
    if ((Invoke-InContainer -Script 'dump_data.sh' -WithData) -ne 0) { $failed++ }
  }
}
finally {
  if ($setPassword) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
}

$info = @(
  "Exportacao tramo/supabase - $($started.ToString('yyyy-MM-dd HH:mm:ss'))",
  "host=$DbHost port=$Port user=$User database=$Database ssl=$sslMode image=$PgImage",
  "incluiu_dados=$($IncludeData.IsPresent)  etapas_com_falha=$failed",
  '',
  'Arquivos gerados:'
) + (Get-ChildItem -Path $OutDir -File | Where-Object { $_.Name -ne '_run_info.txt' } |
      Sort-Object Name | ForEach-Object { '{0,-40} {1,12:N0} bytes' -f $_.Name, $_.Length })
Set-Content -Path (Join-Path $OutDir '_run_info.txt') -Value $info -Encoding UTF8

Write-Host ''
if ($failed -eq 0) {
  Write-Host "Concluido sem falhas. Arquivos em: $OutDir" -ForegroundColor Green
} else {
  Write-Host "Concluido com $failed etapa(s) com falha. Veja os arquivos *.err em: $OutDir" -ForegroundColor Yellow
  Write-Host 'Falhas pontuais (ex.: permissao no schema auth) nao impedem o restante de ser usado.'
}
Write-Host 'Esta pasta NAO e versionada (.gitignore). Nao envie nem commite o conteudo.'
exit $failed
