#!/bin/sh
# OPCIONAL (-IncludeData). Dump dos DADOS de public, auth e storage em formato custom (-Fc).
# ATENCAO: contem dados reais de clientes e os hashes de senha de auth.users.
# Nao e necessario para os itens 1 e 2; serve de ensaio para a fase de migracao de dados.
set -u
mkdir -p /out-data
if pg_dump --data-only -Fc -n public -n auth -n storage -f /out-data/data.dump 2>/out-data/data.err; then
  rm -f /out-data/data.err
  echo "OK     data.dump"
else
  echo "FALHA  data : $(head -c 300 /out-data/data.err | tr '\n' ' ')"
  exit 1
fi
