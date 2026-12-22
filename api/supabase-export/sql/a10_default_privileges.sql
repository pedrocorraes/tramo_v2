-- Privilegios padrao (ALTER DEFAULT PRIVILEGES): no Supabase, tabelas e funcoes novas nascem
-- acessiveis a anon/authenticated, entao uma tabela criada sem RLS ja nasce exposta.
select pg_get_userbyid(d.defaclrole) as for_role,
       coalesce(n.nspname, '(global)') as in_schema,
       case d.defaclobjtype when 'r' then 'tables' when 'S' then 'sequences' when 'f' then 'functions'
                            when 'T' then 'types' when 'n' then 'schemas' end as object_type,
       d.defaclacl::text as acl
from pg_default_acl d
left join pg_namespace n on n.oid = d.defaclnamespace
order by 1, 2, 3;
