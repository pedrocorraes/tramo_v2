-- Triggers de usuario em public, auth e storage. O trigger em auth.users (handle_new_user) e o que
-- hoje cria escritorio e perfil no cadastro: nao esta no repositorio e a API precisa reimplementar.
-- function_def so e preenchido para funcoes fora de public (as de public estao em a03).
select n.nspname as schema,
       c.relname as "table",
       t.tgname as trigger,
       case t.tgenabled when 'O' then 'enabled' when 'D' then 'disabled' else t.tgenabled::text end as state,
       pn.nspname || '.' || p.proname as function,
       pg_get_triggerdef(t.oid) as trigger_def,
       case when pn.nspname <> 'public' then pg_get_functiondef(p.oid) end as function_def
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
join pg_proc p on p.oid = t.tgfoid
join pg_namespace pn on pn.oid = p.pronamespace
where not t.tgisinternal
  and n.nspname in ('public', 'auth', 'storage')
order by 1, 2, 3;
