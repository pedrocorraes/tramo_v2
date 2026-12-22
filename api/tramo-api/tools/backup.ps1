# Backup do Tramo: dump do Postgres + volume de arquivos (tramo_api_files), JUNTOS e com o mesmo carimbo.
# O banco guarda so o caminho dos arquivos (avatars, logos, project-files, lancamento-anexos, construction_media): um sem o
# outro nao restaura o sistema.
#
# Uso (da pasta tramo-api, com a pilha no ar):
#   powershell -File tools\backup.ps1                         # grava em .\backups\
#   powershell -File tools\backup.ps1 -Destino D:\backups -ManterDias 14
#
# Restaurar (banco novo e vazio, API parada):
#   docker exec -i tramo-api-postgres pg_restore -U tramo -d tramo --clean --if-exists < tramo-db-<carimbo>.dump
#   docker run --rm -v tramo-api_tramo_api_files:/data/files -v <pasta>:/b alpine:3.20 sh -c "cd /data/files && tar xzf /b/tramo-files-<carimbo>.tgz"
param(
  [string]$Destino = (Join-Path $PSScriptRoot '..\backups'),
  [string]$PgContainer = 'tramo-api-postgres',
  [string]$ApiContainer = 'tramo-api',
  [string]$PgUser = 'tramo',
  [string]$PgDb = 'tramo',
  [int]$ManterDias = 30
)
$ErrorActionPreference = 'Stop'

New-Item -ItemType Directory -Force $Destino | Out-Null
$Destino = (Resolve-Path $Destino).Path
$carimbo = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')
$dump = Join-Path $Destino "tramo-db-$carimbo.dump"
$files = Join-Path $Destino "tramo-files-$carimbo.tgz"

# 1) Banco: formato custom (comprimido, restaura com pg_restore). Gravado dentro do container e copiado, para nao passar
#    binario pelo pipe do PowerShell (que reescreveria os bytes).
docker exec $PgContainer pg_dump -U $PgUser -d $PgDb -Fc -f /tmp/tramo-backup.dump
if ($LASTEXITCODE -ne 0) { throw 'pg_dump falhou' }
docker cp "${PgContainer}:/tmp/tramo-backup.dump" $dump
docker exec $PgContainer rm -f /tmp/tramo-backup.dump

# 2) Arquivos: o mesmo volume que a API monta em /data/files, lido por um container descartavel.
docker run --rm --volumes-from $ApiContainer -v "${Destino}:/backup" alpine:3.20 sh -c "tar czf /backup/tramo-files-$carimbo.tgz -C /data/files ."
if ($LASTEXITCODE -ne 0) { throw 'copia dos arquivos falhou' }

# 3) Conferencia minima: os dois existem e nao estao vazios; o dump abre no pg_restore.
foreach ($f in @($dump, $files)) {
  if (-not (Test-Path $f) -or (Get-Item $f).Length -eq 0) { throw "backup vazio: $f" }
}
docker cp $dump "${PgContainer}:/tmp/tramo-check.dump"
docker exec $PgContainer pg_restore -l /tmp/tramo-check.dump | Out-Null
$ok = $LASTEXITCODE
docker exec $PgContainer rm -f /tmp/tramo-check.dump
if ($ok -ne 0) { throw 'o dump nao abre no pg_restore' }

# 4) Retencao
Get-ChildItem $Destino -File | Where-Object { $_.Name -like 'tramo-*' -and $_.LastWriteTime -lt (Get-Date).AddDays(-$ManterDias) } | Remove-Item -Force

Write-Output "backup ok: $dump"
Write-Output "           $files"
