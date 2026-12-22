-- PARTE 2 de 3 - AUDITORIA DE SEGURANCA (somente leitura). Cole TUDO no SQL Editor do Supabase e clique em Run.
-- Devolve UMA celula (coluna export_json) com um JSON: RLS, policies, funcoes (com definicao), triggers, roles.
select jsonb_build_object(
  'part', 'auditoria',
  'generated_at', now(),

  -- RLS por tabela/view e o que anon/authenticated conseguem fazer
  'rls_status', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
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
  ) t),

  -- todas as policies de public e storage, com sinalizadores das anomalias conhecidas
  'policies', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select schemaname as schema,
             tablename as "table",
             policyname as policy,
             permissive,
             array_to_string(roles, ',') as roles,
             cmd,
             qual as using_expr,
             with_check as with_check_expr,
             concat_ws('; ',
               case when lower(regexp_replace(coalesce(qual, ''), '[()\s]', '', 'g')) = 'true' then 'USING(true)' end,
               case when lower(regexp_replace(coalesce(with_check, ''), '[()\s]', '', 'g')) = 'true' then 'WITH CHECK(true)' end,
               case when cmd = 'INSERT' and with_check is null then 'INSERT sem WITH CHECK' end,
               case when roles = '{public}' then 'aplica a PUBLIC (inclui anon)' end,
               case when regexp_replace(lower(coalesce(qual, '')), '[()\s]', '', 'g') = 'auth.uid()isnotnull'
                    then 'USING so exige estar logado (sem filtro de tenant)' end,
               case when coalesce(qual, '') ~ 'auth\.uid\(\)'
                         and coalesce(qual, '') !~ 'office_id'
                         and coalesce(with_check, '') !~ 'office_id' then 'isola por usuario, nao por escritorio' end
             ) as flags
      from pg_policies
      where schemaname in ('public', 'storage')
  ) t),

  -- funcoes de public com DEFINICAO COMPLETA: SECURITY DEFINER, search_path, quem pode executar
  'functions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select n.nspname as schema,
             p.proname as name,
             pg_get_function_identity_arguments(p.oid) as args,
             pg_get_function_result(p.oid) as returns,
             l.lanname as language,
             p.prosecdef as security_definer,
             array_to_string(p.proconfig, ';') as config,
             pg_get_userbyid(p.proowner) as owner,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_exec,
             concat_ws('; ',
               case when p.prosecdef
                         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg where cfg like 'search_path=%')
                    then 'SECURITY DEFINER sem search_path' end,
               case when p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE')
                    then 'SECURITY DEFINER executavel por anon' end
             ) as flags,
             pg_get_functiondef(p.oid) as definition
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      join pg_language l on l.oid = p.prolang
      where n.nspname = 'public'
        and p.prokind in ('f', 'p')
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  ) t),

  -- triggers em public, auth e storage (o de auth.users cria escritorio/perfil no cadastro)
  'triggers', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select n.nspname as schema,
             c.relname as "table",
             tg.tgname as trigger,
             case tg.tgenabled when 'O' then 'enabled' when 'D' then 'disabled' else tg.tgenabled::text end as state,
             pn.nspname || '.' || p.proname as function,
             pg_get_triggerdef(tg.oid) as trigger_def,
             case when pn.nspname <> 'public' then pg_get_functiondef(p.oid) end as function_def
      from pg_trigger tg
      join pg_class c on c.oid = tg.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      join pg_proc p on p.oid = tg.tgfoid
      join pg_namespace pn on pn.oid = p.pronamespace
      where not tg.tgisinternal
        and n.nspname in ('public', 'auth', 'storage')
  ) t),

  -- roles do banco, publicacoes (realtime)
  'roles_publications', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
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
      select 'publication', pubname, case when puballtables then 'all_tables' end, null from pg_publication
      union all
      select 'publication_table', pubname, schemaname || '.' || tablename, null from pg_publication_tables
  ) t),

  -- privilegios padrao: tabelas novas nascem acessiveis a anon/authenticated?
  'default_privileges', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select pg_get_userbyid(d.defaclrole) as for_role,
             coalesce(n.nspname, '(global)') as in_schema,
             case d.defaclobjtype when 'r' then 'tables' when 'S' then 'sequences' when 'f' then 'functions'
                                  when 'T' then 'types' when 'n' then 'schemas' end as object_type,
             d.defaclacl::text as acl
      from pg_default_acl d
      left join pg_namespace n on n.oid = d.defaclnamespace
  ) t)
)::text as export_json;
