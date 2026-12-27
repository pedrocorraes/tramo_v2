<#
  Baixa do Supabase, somente leitura, os arquivos dos clientes (fotos, logos, anexos) para .\out\files.

  Uso:  .\baixar-arquivos.ps1

  Pede, sem mostrar na tela, a senha do banco e a chave service_role. As duas existem so neste processo: nao vao para a
  linha de comando nem para disco. Roda os comandos "extract" (lista atualizada dos arquivos) e "files-fetch" do migrate.cjs.
  A pasta .\out e ignorada pelo git e CONTEM DADOS REAIS E HASHES DE SENHA: nao envie nem commite.

  Os parametros ja vem preenchidos com o projeto do Tramo. -NoSsl e -Network servem so para o ensaio local.
#>
[CmdletBinding()]
param(
  [string]$DbHost = 'aws-0-sa-east-1.pooler.supabase.com',
  [string]$DbUser = 'postgres.powdxplcceaeroeyclck',
  [string]$SupabaseUrl = 'https://powdxplcceaeroeyclck.supabase.co',
  [string]$OutDir = '',
  [string]$Network = '',
  [switch]$NoSsl
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
if (-not $OutDir) { $OutDir = Join-Path $PSScriptRoot 'out' }
$SupabaseUrl = $SupabaseUrl.TrimEnd('/')

function Stop-ComAviso([string]$Texto) {
  Write-Host ''
  Write-Host $Texto -ForegroundColor Red
  exit 1
}

function Read-Segredo([string]$Pergunta) {
  $s = Read-Host $Pergunta -AsSecureString
  return ([System.Net.NetworkCredential]::new('', $s).Password).Trim()
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Stop-ComAviso 'O Node.js nao foi encontrado neste computador.' }
$ErrorActionPreference = 'Continue'
$null = & docker version --format '{{.Server.Version}}' *>$null
$dockerExit = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($dockerExit -ne 0) { Stop-ComAviso 'O Docker nao esta rodando. Abra o Docker Desktop, espere ficar verde e rode de novo.' }

$pediuChave = -not $env:SUPABASE_SERVICE_KEY
$pediuSenha = -not $env:SOURCE_PGPASSWORD
try {
  # 1) Chave primeiro, e conferida com um unico pedido: com a chave errada nada mais e feito
  Write-Host ''
  Write-Host 'Chave service_role: Supabase > Project Settings > API Keys. Copie e cole com o botao direito do mouse.'
  if ($pediuChave) { $env:SUPABASE_SERVICE_KEY = Read-Segredo 'Chave service_role (nao sera exibida)' }
  $chave = "$env:SUPABASE_SERVICE_KEY"
  if ($chave.Length -lt 30) { Stop-ComAviso 'A chave veio vazia ou incompleta. Copie de novo e cole com o botao direito do mouse.' }
  if ($chave.StartsWith('sb_publishable_')) { Stop-ComAviso 'Essa e a chave publica (publishable). E preciso a service_role (ou secret).' }
  $partes = $chave.Split('.')
  if ($partes.Count -eq 3) {
    $meio = $partes[1].Replace('-', '+').Replace('_', '/')
    while ($meio.Length % 4) { $meio += '=' }
    $papel = ''
    try { $papel = ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($meio)) | ConvertFrom-Json).role } catch {}
    if ($papel -and $papel -ne 'service_role') { Stop-ComAviso "Essa e a chave '$papel'. E preciso a service_role." }
  }
  try {
    $null = Invoke-WebRequest -UseBasicParsing -Uri "$SupabaseUrl/storage/v1/bucket" -Headers @{ apikey = $chave; Authorization = "Bearer $chave" } -TimeoutSec 30
  } catch {
    Stop-ComAviso "O Supabase recusou a chave ou nao respondeu. Nada foi baixado.`n$($_.Exception.Message)"
  }
  Write-Host 'Chave aceita.' -ForegroundColor Green

  # 2) Lista dos arquivos, direto do banco
  Write-Host ''
  if ($pediuSenha) { $env:SOURCE_PGPASSWORD = Read-Segredo 'Senha do banco (nao sera exibida)' }
  if (-not $env:SOURCE_PGPASSWORD) { Stop-ComAviso 'A senha do banco veio vazia.' }
  $migrate = Join-Path $PSScriptRoot 'migrate.cjs'
  $extrair = @($migrate, 'extract', '--host', $DbHost, '--user', $DbUser, '--out', $OutDir)
  if ($Network) { $extrair += @('--network', $Network) }
  if ($NoSsl) { $extrair += '--no-ssl' }
  & node @extrair
  if ($LASTEXITCODE -ne 0) {
    Stop-ComAviso ('A leitura do banco falhou. Se a mensagem acima falar em senha (password authentication failed), ' +
      'nao insista: varias senhas erradas bloqueiam o acesso por um tempo.')
  }

  # 3) Os arquivos
  Write-Host ''
  Write-Host '== Baixando os arquivos'
  & node $migrate files-fetch --supabase-url $SupabaseUrl --out $OutDir
  if ($LASTEXITCODE -ne 0) { Stop-ComAviso 'Nem todos os arquivos foram baixados (veja acima). Rodar de novo baixa so o que falta.' }
  Write-Host ''
  Write-Host "Concluido. Arquivos em: $(Join-Path $OutDir 'files')" -ForegroundColor Green
}
finally {
  if ($pediuChave) { Remove-Item Env:\SUPABASE_SERVICE_KEY -ErrorAction SilentlyContinue }
  if ($pediuSenha) { Remove-Item Env:\SOURCE_PGPASSWORD -ErrorAction SilentlyContinue }
}
