-- PARTE 1 de 3 - CENSO (somente leitura). Cole TUDO no SQL Editor do Supabase e clique em Run.
-- Devolve UMA celula (coluna export_json) com um JSON. Nenhum e-mail, nome ou hash e lido: so contagens e estrutura.
select jsonb_build_object(
  'part', 'censo',
  'generated_at', now(),

  -- versao do Postgres, extensoes, tamanho: define a versao do Postgres do Docker
  'server_info', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select 'version' as item, version() as value
      union all select 'server_version_num', current_setting('server_version_num')
      union all select 'database_size', pg_size_pretty(pg_database_size(current_database()))
      union all select 'server_encoding', current_setting('server_encoding')
      union all select 'timezone', current_setting('TimeZone')
      union all select 'lc_collate', (select datcollate from pg_database where datname = current_database())
      union all select 'max_connections', current_setting('max_connections')
      union all select 'current_user', current_user
      union all select 'extension:' || extname, extversion from pg_extension
  ) t),

  -- linhas e tamanho de cada tabela de public, auth e storage
  'row_counts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select n.nspname as schema,
             c.relname as "table",
             (xpath('/row/n/text()',
                    query_to_xml(format('select count(*) as n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint as row_count,
             pg_size_pretty(pg_total_relation_size(c.oid)) as total_size
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where c.relkind in ('r', 'p')
        and n.nspname in ('public', 'auth', 'storage')
        and has_table_privilege(c.oid, 'SELECT')
  ) t),

  -- linhas por (tabela, office_id); office_id nulo = linha sem tenant (legado)
  'office_id_by_table', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select s.tbl as "table",
             (xpath('/row/office_id/text()', r))[1]::text as office_id,
             (xpath('/row/n/text()', r))[1]::text::bigint as n
      from (
        select c.table_name as tbl,
               query_to_xml(format('select office_id::text as office_id, count(*) as n from %I.%I group by 1',
                                   c.table_schema, c.table_name), false, false, '') as doc
        from information_schema.columns c
        join information_schema.tables tb
          on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
        where c.table_schema = 'public' and c.column_name = 'office_id'
      ) s
      cross join lateral unnest(xpath('/table/row', s.doc)) as r
  ) t),

  -- perfis por escritorio/role/situacao; has_auth_user=false indica convite pendente
  'profiles_roles', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select to_jsonb(p) ->> 'office_id' as office_id,
             to_jsonb(p) ->> 'role' as role,
             coalesce(to_jsonb(p) ->> 'is_active', '(sem coluna)') as is_active,
             exists (select 1 from auth.users u where u.id = p.id) as has_auth_user,
             count(*)::bigint as n
      from public.profiles p
      group by 1, 2, 3, 4
  ) t),

  -- usuarios do Auth (so agregados) e FORMATO do hash de senha ($2a$ cost=10)
  'auth_users', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select 'auth_users_total' as metric, count(*)::text as value from auth.users
      union all select 'email_confirmed', count(*)::text from auth.users where email_confirmed_at is not null
      union all select 'never_signed_in', count(*)::text from auth.users where last_sign_in_at is null
      union all select 'signed_in_last_30d', count(*)::text from auth.users where last_sign_in_at > now() - interval '30 days'
      union all select 'soft_deleted_or_banned', count(*)::text from auth.users u
                 where to_jsonb(u) ->> 'deleted_at' is not null or to_jsonb(u) ->> 'banned_until' is not null
      union all select 'without_password_hash', count(*)::text from auth.users where coalesce(encrypted_password, '') = ''
      union all select 'users_without_profile', count(*)::text from auth.users u
                 where not exists (select 1 from public.profiles p where p.id = u.id)
      union all select 'profiles_without_auth_user', count(*)::text from public.profiles p
                 where not exists (select 1 from auth.users u where u.id = p.id)
      union all select 'hash_format:' || left(encrypted_password, 4) || ' cost=' || substring(encrypted_password from 5 for 2), count(*)::text
                 from auth.users where coalesce(encrypted_password, '') <> ''
                 group by left(encrypted_password, 4), substring(encrypted_password from 5 for 2)
      union all select 'provider:' || coalesce(raw_app_meta_data ->> 'provider', '(null)'), count(*)::text
                 from auth.users group by raw_app_meta_data ->> 'provider'
      union all select 'identity:' || provider, count(*)::text from auth.identities group by provider
  ) t),

  -- buckets de storage e volume (so metadados)
  'storage_buckets', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select b.id as bucket,
             b.public as is_public,
             to_jsonb(b) ->> 'file_size_limit' as file_size_limit,
             to_jsonb(b) ->> 'allowed_mime_types' as allowed_mime_types,
             count(o.id)::bigint as objects,
             coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint as total_bytes
      from storage.buckets b
      left join storage.objects o on o.bucket_id = b.id
      group by b.id, b.public, to_jsonb(b) ->> 'file_size_limit', to_jsonb(b) ->> 'allowed_mime_types'
  ) t),

  -- colunas que guardam URL/caminho de arquivo e quantas apontam para o storage do Supabase
  'storage_url_columns', (select coalesce(jsonb_agg(jsonb_build_object(
          'column', (xpath('/row/col/text()', r))[1]::text,
          'not_null', ((xpath('/row/not_null/text()', r))[1]::text)::bigint,
          'supabase_storage_urls', ((xpath('/row/supabase_storage_urls/text()', r))[1]::text)::bigint)), '[]'::jsonb)
      from unnest(xpath('/table/row', query_to_xml((
        select string_agg(
                 format('select %L::text as col, count(*) filter (where %I is not null)::bigint as not_null, count(*) filter (where %I::text like %L)::bigint as supabase_storage_urls from %I.%I',
                        c.table_name || '.' || c.column_name, c.column_name, c.column_name, '%/storage/v1/%', c.table_schema, c.table_name),
                 E'\nunion all\n' order by c.table_name, c.column_name)
        from information_schema.columns c
        join information_schema.tables tb
          on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
        where c.table_schema = 'public'
          and c.column_name ~* '(url|path|logo|avatar|image|file)'
          and c.data_type in ('text', 'character varying', 'ARRAY')
      ), false, false, ''))) as r),

  -- valores reais de status/task_status das tarefas
  'task_status_values', case when to_regclass('public.project_tasks') is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
          'status', (xpath('/row/status/text()', r))[1]::text,
          'task_status', (xpath('/row/task_status/text()', r))[1]::text,
          'completed', (xpath('/row/completed/text()', r))[1]::text,
          'n', ((xpath('/row/n/text()', r))[1]::text)::bigint)), '[]'::jsonb)
      from unnest(xpath('/table/row', query_to_xml(
        'select to_jsonb(t) ->> ''status'' as status, to_jsonb(t) ->> ''task_status'' as task_status, to_jsonb(t) ->> ''completed'' as completed, count(*) as n from public.project_tasks t group by 1, 2, 3',
        false, false, ''))) as r) end,

  -- integridade: filhos orfaos (sem pai) e filhos em escritorio diferente do pai; n=-1 = relacao nao verificavel
  'orphans_tenant_mismatch', (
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
                    child_table || '.' || child_col || ' para ' || parent_table || '.' || parent_col,
                    child_table, child_col, parent_table, parent_col, child_col) as q
      from ok
      union all
      select child_table, child_col, 2,
             format('select %L::text as relation, ''office_mismatch''::text as check_name, count(*)::bigint as n from public.%I c join public.%I p on p.%I::text = c.%I::text where c.office_id is not null and p.office_id is not null and c.office_id::text <> p.office_id::text',
                    child_table || '.' || child_col || ' para ' || parent_table || '.' || parent_col,
                    child_table, parent_table, parent_col, child_col)
      from ok
      where exists (select 1 from information_schema.columns c
                    where c.table_schema = 'public' and c.table_name = ok.child_table and c.column_name = 'office_id')
        and exists (select 1 from information_schema.columns c
                    where c.table_schema = 'public' and c.table_name = ok.parent_table and c.column_name = 'office_id')
      union all
      select r.child_table, r.child_col, 3,
             format('select %L::text as relation, ''skipped (tabela ou coluna ausente)''::text as check_name, -1::bigint as n',
                    r.child_table || '.' || r.child_col || ' para ' || r.parent_table || '.' || r.parent_col)
      from rel r
      where not exists (select 1 from ok o
                        where o.child_table = r.child_table and o.child_col = r.child_col
                          and o.parent_table = r.parent_table and o.parent_col = r.parent_col)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
        'relation', (xpath('/row/relation/text()', x))[1]::text,
        'check', (xpath('/row/check_name/text()', x))[1]::text,
        'n', ((xpath('/row/n/text()', x))[1]::text)::bigint)), '[]'::jsonb)
    from unnest(xpath('/table/row', query_to_xml((
      select string_agg(q, E'\nunion all\n' order by child_table, child_col, k) from stm
    ), false, false, ''))) as x
  )
)::text as export_json;
