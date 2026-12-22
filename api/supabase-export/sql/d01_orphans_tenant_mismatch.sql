-- Integridade antes da migracao. Para cada relacao pai/filho que o app assume:
--   orphans         = filhos que apontam para um pai inexistente (sem FK no banco, nada impede)
--   office_mismatch = filho e pai em escritorios diferentes (vazamento entre tenants)
--   skipped         = relacao nao verificavel (tabela ou coluna nao existe no banco real); n = -1
-- O resultado e gerado dinamicamente e executado por \gexec. Nao coloque ';' antes dele.
with rel(child_table, child_col, parent_table, parent_col) as (
  values
    ('project_tasks', 'project_id', 'projects', 'id'),
    ('project_tasks', 'column_id', 'project_columns', 'id'),
    ('project_columns', 'project_id', 'projects', 'id'),
    ('task_checklists', 'task_id', 'project_tasks', 'id'),
    ('task_comments', 'task_id', 'project_tasks', 'id'),
    ('task_followers', 'task_id', 'project_tasks', 'id'),
    ('task_collaborators', 'task_id', 'project_tasks', 'id'),
    ('task_time_logs', 'task_id', 'project_tasks', 'id'),
    ('task_time_blocks', 'task_id', 'project_tasks', 'id'),
    ('project_files', 'project_id', 'projects', 'id'),
    ('project_files', 'folder_id', 'project_folders', 'id'),
    ('project_folders', 'project_id', 'projects', 'id'),
    ('project_items', 'project_id', 'projects', 'id'),
    ('project_references', 'project_id', 'projects', 'id'),
    ('project_meetings', 'project_id', 'projects', 'id'),
    ('project_proposals', 'project_id', 'projects', 'id'),
    ('project_guests', 'project_id', 'projects', 'id'),
    ('project_construction_stages', 'project_id', 'projects', 'id'),
    ('project_construction_notes', 'project_id', 'projects', 'id'),
    ('briefings', 'project_id', 'projects', 'id'),
    ('lancamentos', 'projeto_id', 'projects', 'id'),
    ('lancamentos', 'cliente_id', 'clients', 'id'),
    ('lancamentos', 'categoria_id', 'transaction_categories', 'id'),
    ('lancamentos', 'orcamento_origem_id', 'orcamentos', 'id'),
    ('lancamento_anexos', 'lancamento_id', 'lancamentos', 'id'),
    ('orcamentos', 'projeto_id', 'projects', 'id'),
    ('orcamentos', 'cliente_id', 'clients', 'id'),
    ('orcamentos', 'categoria_id', 'transaction_categories', 'id'),
    ('projects', 'client_id', 'clients', 'id'),
    ('projects', 'category_id', 'transaction_categories', 'id')
),
ok as (
  select r.*
  from rel r
  where exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = r.child_table and c.column_name = r.child_col)
    and exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = r.parent_table and c.column_name = r.parent_col)
),
stm as (
  select child_table, child_col, 1 as k,
         format('select %L::text as relation, ''orphans''::text as check_name, count(*)::bigint as n from public.%I c where c.%I is not null and not exists (select 1 from public.%I p where p.%I::text = c.%I::text)',
                child_table || '.' || child_col || ' -> ' || parent_table || '.' || parent_col,
                child_table, child_col, parent_table, parent_col, child_col) as q
  from ok
  union all
  select child_table, child_col, 2,
         format('select %L::text as relation, ''office_mismatch''::text as check_name, count(*)::bigint as n from public.%I c join public.%I p on p.%I::text = c.%I::text where c.office_id is not null and p.office_id is not null and c.office_id::text <> p.office_id::text',
                child_table || '.' || child_col || ' -> ' || parent_table || '.' || parent_col,
                child_table, parent_table, parent_col, child_col)
  from ok
  where exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = ok.child_table and c.column_name = 'office_id')
    and exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = ok.parent_table and c.column_name = 'office_id')
  union all
  select r.child_table, r.child_col, 3,
         format('select %L::text as relation, ''skipped (tabela ou coluna ausente)''::text as check_name, -1::bigint as n',
                r.child_table || '.' || r.child_col || ' -> ' || r.parent_table || '.' || r.parent_col)
  from rel r
  where not exists (select 1 from ok o
                    where o.child_table = r.child_table and o.child_col = r.child_col
                      and o.parent_table = r.parent_table and o.parent_col = r.parent_col)
)
select coalesce(string_agg(q, E'\nunion all\n' order by child_table, child_col, k),
                'select ''(nada)''::text, null::text, 0::bigint')
       || E'\norder by 1, 2'
from stm
\gexec
