-- PARTE 4 (OPCIONAL) - USO DAS TABELAS (somente leitura). Cole TUDO no SQL Editor do Supabase e clique em Run.
-- Devolve UMA celula (coluna export_json) com um JSON. Nenhum e-mail, nome, hash ou conteudo de linha e lido:
-- so contadores do proprio Postgres, contagens e datas minima/maxima de colunas de data.
--
-- Para que serve: responder "alguem ALEM deste front le ou escreve nas tabelas que o front nao usa?"
--   * contadores  : leituras (seq_tup_read + idx_tup_fetch) e escritas (n_tup_ins/upd/del) acumuladas desde
--                   'stats_reset'. Tabela com leituras altas e que o front nao consulta = existe outro leitor
--                   (outro app, Edge Function, relatorio, job). Escritas em tabela sem trigger = outro escritor.
--   * atividade   : primeira e ultima data de cada coluna de data. Se a ultima data e recente e nenhum trigger
--                   alimenta a tabela, algo a escreve hoje.
--   * crescimento : linhas por mes das 3 tabelas grandes (dimensiona o armazenamento do banco novo).
-- Salve a saida em backend/supabase-export/out/ (pasta fora do git) e me diga o nome do arquivo.
select jsonb_build_object(
  'part', 'uso_tabelas',
  'generated_at', now(),

  -- desde quando os contadores acumulam (se for recente, os numeros subestimam o uso)
  'stats_reset', (select stats_reset from pg_stat_database where datname = current_database()),

  'contadores', (select coalesce(jsonb_agg(to_jsonb(t) order by t."table"), '[]'::jsonb) from (
      select s.relname as "table",
             s.n_live_tup,
             s.n_tup_ins, s.n_tup_upd, s.n_tup_del,
             coalesce(s.seq_scan, 0) as seq_scan,
             coalesce(s.idx_scan, 0) as idx_scan,
             coalesce(s.seq_tup_read, 0) + coalesce(s.idx_tup_fetch, 0) as linhas_lidas
      from pg_stat_user_tables s
      where s.schemaname = 'public'
  ) t),

  -- primeira e ultima data de cada coluna timestamp/date de public (uma linha por tabela e coluna)
  'atividade', (
    select coalesce(jsonb_agg(jsonb_build_object(
        'table', (xpath('/row/t/text()', x))[1]::text,
        'column', (xpath('/row/c/text()', x))[1]::text,
        'preenchidas', ((xpath('/row/n/text()', x))[1]::text)::bigint,
        'primeira', (xpath('/row/mn/text()', x))[1]::text,
        'ultima', (xpath('/row/mx/text()', x))[1]::text
      ) order by (xpath('/row/t/text()', x))[1]::text, (xpath('/row/c/text()', x))[1]::text), '[]'::jsonb)
    from unnest(xpath('/table/row', query_to_xml((
      select string_agg(format('select %L as t, %L as c, count(%I) as n, min(%I)::text as mn, max(%I)::text as mx from public.%I',
                               k.table_name, k.column_name, k.column_name, k.column_name, k.column_name, k.table_name),
                        E'\nunion all\n' order by k.table_name, k.column_name)
      from information_schema.columns k
      join information_schema.tables tb on tb.table_schema = k.table_schema and tb.table_name = k.table_name and tb.table_type = 'BASE TABLE'
      where k.table_schema = 'public' and (k.data_type like 'timestamp%' or k.data_type = 'date')
    ), false, false, ''))) as x
  ),

  -- linhas criadas por mes nas tres tabelas grandes
  'crescimento_mensal', (select coalesce(jsonb_agg(to_jsonb(g) order by g."table", g.mes), '[]'::jsonb) from (
      select 'notifications' as "table", to_char(date_trunc('month', created_at), 'YYYY-MM') as mes, count(*) as linhas from public.notifications group by 2
      union all
      select 'task_activity_log', to_char(date_trunc('month', created_at), 'YYYY-MM'), count(*) from public.task_activity_log group by 2
      union all
      select 'task_status_history', to_char(date_trunc('month', created_at), 'YYYY-MM'), count(*) from public.task_status_history group by 2
  ) g),

  -- notificacoes: alguem marca como lida? (o trigger de limpeza so apaga as LIDAS com mais de 30 dias)
  'notifications_lidas', (select jsonb_build_object(
      'total', count(*),
      'lidas', count(*) filter (where is_read),
      'nao_lidas', count(*) filter (where not is_read),
      'destinatarios_distintos', count(distinct recipient_id),
      'tipos', (select coalesce(jsonb_object_agg(event_type, n), '{}'::jsonb) from (select event_type, count(*) n from public.notifications group by 1) e)
    ) from public.notifications)
)::text as export_json;
