#!/bin/sh
# pg_dump SOMENTE DO SCHEMA (sem dados) de public, auth e storage -> /out/schema_<nome>.sql
# Mantem os GRANTs (importam para a auditoria); remove apenas o dono (--no-owner).
# pg_dump e inerentemente somente leitura. Conexao via variaveis PG*.
set -u
mkdir -p /out
ok=0
fail=0
for s in public auth storage; do
  if pg_dump --schema-only --no-owner -n "$s" -f "/out/schema_$s.sql" 2>"/out/schema_$s.err"; then
    ok=$((ok + 1))
    rm -f "/out/schema_$s.err"
    echo "OK     schema_$s.sql"
  else
    fail=$((fail + 1))
    echo "FALHA  schema_$s : $(head -c 300 "/out/schema_$s.err" | tr '\n' ' ')"
  fi
done
echo "RESUMO dumps de schema ok=$ok falha=$fail"
[ "$fail" -eq 0 ]
