-- Views e views materializadas de public.
select 'view' as kind, viewname as name, definition from pg_views where schemaname = 'public'
union all
select 'matview', matviewname, definition from pg_matviews where schemaname = 'public'
order by 1, 2;
