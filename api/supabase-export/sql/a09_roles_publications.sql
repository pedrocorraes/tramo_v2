-- Roles de banco (flags e configuracoes por role, ex.: limites do PostgREST) e publicacoes
-- (realtime). O codigo nao usa realtime; aqui se confirma que nada o consome.
select 'role' as kind,
       rolname as name,
       concat_ws(',',
         case when rolsuper then 'superuser' end,
         case when rolbypassrls then 'bypassrls' end,
         case when rolcanlogin then 'login' end) as detail,
       array_to_string(rolconfig, ';') as config
from pg_roles
where rolname !~ '^pg_'
union all
select 'publication', pubname, case when puballtables then 'all_tables' end, null
from pg_publication
union all
select 'publication_table', pubname, schemaname || '.' || tablename, null
from pg_publication_tables
order by 1, 2, 3;
