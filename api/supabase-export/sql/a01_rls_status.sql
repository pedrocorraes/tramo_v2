-- RLS por tabela/view e o que anon/authenticated conseguem fazer. Sem RLS, a anon key que vai
-- no bundle do front le/escreve a tabela inteira (todos os escritorios).
select n.nspname as schema,
       c.relname as "table",
       case c.relkind when 'r' then 'table' when 'p' then 'partitioned' when 'v' then 'view' when 'm' then 'matview' end as kind,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced,
       (select count(*) from pg_policy p where p.polrelid = c.oid)::int as policies,
       has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
       has_table_privilege('anon', c.oid, 'INSERT,UPDATE,DELETE') as anon_write,
       has_table_privilege('authenticated', c.oid, 'SELECT') as authenticated_select,
       has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE') as authenticated_write,
       array_to_string(c.reloptions, ',') as options,
       case
         when c.relkind in ('v', 'm') then 'view/matview: ignora a RLS das tabelas base, a menos que security_invoker=true'
         when not c.relrowsecurity and has_table_privilege('anon', c.oid, 'SELECT') then 'CRITICO: sem RLS e legivel por anon'
         when not c.relrowsecurity and has_table_privilege('authenticated', c.oid, 'SELECT') then 'ALTO: sem RLS e legivel por authenticated (todos os tenants)'
         when c.relrowsecurity and not exists (select 1 from pg_policy p where p.polrelid = c.oid) then 'RLS ligada sem policy (ninguem acessa pela API)'
       end as flag
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'storage')
  and c.relkind in ('r', 'p', 'v', 'm')
order by 1, 2;
