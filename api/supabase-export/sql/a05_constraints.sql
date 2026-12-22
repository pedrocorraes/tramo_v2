-- PKs, FKs, UNIQUEs e CHECKs de public. Os nomes das FKs importam: o front usa embeds como
-- categoria:transaction_categories!fk_lancamentos_categoria(...). references_auth_users marca as
-- FKs que apontam para auth.users e precisam ser reapontadas para a tabela users nova.
select conrelid::regclass::text as "table",
       conname as name,
       case contype when 'p' then 'PK' when 'f' then 'FK' when 'u' then 'UNIQUE' when 'c' then 'CHECK' when 'x' then 'EXCLUDE' end as type,
       pg_get_constraintdef(oid) as definition,
       (pg_get_constraintdef(oid) like '%auth.users%') as references_auth_users
from pg_constraint
where connamespace = 'public'::regnamespace
  and conrelid <> 0
order by 1, 3, 2;
