#!/bin/sh
# Executa cada /sql/*.sql em sessao SOMENTE LEITURA e grava /out/<nome>.csv.
# Roda dentro do container postgres:*-alpine. Conexao via variaveis PG* (PGHOST, PGPORT,
# PGUSER, PGDATABASE, PGPASSWORD, PGSSLMODE) - nenhuma senha aparece em linha de comando.
# Um arquivo que falha nao interrompe os demais: o erro fica em /out/<nome>.err.
set -u
mkdir -p /out
ok=0
fail=0
for f in /sql/*.sql; do
  b=$(basename "$f" .sql)
  if psql -X -q -v ON_ERROR_STOP=1 --csv \
       -c "set statement_timeout = '120s'" \
       -c "set default_transaction_read_only = on" \
       -f "$f" -o "/out/$b.csv" 2>"/out/$b.err"; then
    ok=$((ok + 1))
    rm -f "/out/$b.err"
    echo "OK     $b"
  else
    fail=$((fail + 1))
    echo "FALHA  $b : $(head -c 300 "/out/$b.err" | tr '\n' ' ')"
  fi
done
echo "RESUMO consultas ok=$ok falha=$fail"
[ "$fail" -eq 0 ]
