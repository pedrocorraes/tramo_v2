-- Funcoes de public com definicao completa. Responde direto:
--   * create_project_complete e SECURITY DEFINER sem search_path e executavel por anon?
--   * get_my_role / has_role / handle_new_user existem e o que fazem?
-- Funcoes criadas por extensoes (ex.: pgcrypto) sao ignoradas.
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
order by 1, 2, 3;
