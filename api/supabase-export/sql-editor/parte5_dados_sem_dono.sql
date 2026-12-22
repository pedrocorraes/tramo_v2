-- parte5_dados_sem_dono.sql  (GERADO por backend/db/tools/generate-unused-tables-doc.cjs; nao edite)
--
-- Traz os DADOS das 15 tabelas que tem linhas e nenhuma funcao do banco grava (ver backend/db/docs/tabelas-fora-do-front.md).
-- Somente SELECT; nada e escrito. Cola no SQL Editor do Supabase, Run, e salva a unica celula (export_json) em
-- backend\supabase-export\out\parte5_dados_sem_dono.json (pasta ignorada pelo git). Depois:
--   node backend/db/tools/split-dados-sem-dono.cjs   (gera um CSV por tabela em out\sem-dono\)
--
-- ATENCAO: contem dados reais. Hoje so `suppliers` tem dado de contato (CNPJ, telefone e e-mail de fornecedores);
-- `office_licenses` tem o plano e o status de cada escritorio. Nenhuma tabela daqui guarda senha ou token.
-- Limite de seguranca: 5000 linhas por tabela (o maior volume conhecido e 55); `total` mostra a contagem real.
select jsonb_build_object(
  'part', 'dados_sem_dono',
  'generated_at', now(),
  'tables', jsonb_build_object(
    '_seed_traco_vivo', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = '_seed_traco_vivo'),
      'total', (select count(*) from public."_seed_traco_vivo"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."_seed_traco_vivo" order by 1 limit 5000) r)),
    'backup_templates_json', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'backup_templates_json'),
      'total', (select count(*) from public."backup_templates_json"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."backup_templates_json" order by 1 limit 5000) r)),
    'categorias_projetos', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'categorias_projetos'),
      'total', (select count(*) from public."categorias_projetos"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."categorias_projetos" order by 1 limit 5000) r)),
    'extracao_matriz', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'extracao_matriz'),
      'total', (select count(*) from public."extracao_matriz"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."extracao_matriz" order by 1 limit 5000) r)),
    'office_business_hours', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'office_business_hours'),
      'total', (select count(*) from public."office_business_hours"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."office_business_hours" order by 1 limit 5000) r)),
    'office_crm_funnel', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'office_crm_funnel'),
      'total', (select count(*) from public."office_crm_funnel"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."office_crm_funnel" order by 1 limit 5000) r)),
    'office_hidden_templates', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'office_hidden_templates'),
      'total', (select count(*) from public."office_hidden_templates"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."office_hidden_templates" order by 1 limit 5000) r)),
    'office_licenses', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'office_licenses'),
      'total', (select count(*) from public."office_licenses"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."office_licenses" order by 1 limit 5000) r)),
    'office_member_colors', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'office_member_colors'),
      'total', (select count(*) from public."office_member_colors"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."office_member_colors" order by 1 limit 5000) r)),
    'office_sectors', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'office_sectors'),
      'total', (select count(*) from public."office_sectors"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."office_sectors" order by 1 limit 5000) r)),
    'plan_features', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'plan_features'),
      'total', (select count(*) from public."plan_features"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."plan_features" order by 1 limit 5000) r)),
    'plan_limits', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'plan_limits'),
      'total', (select count(*) from public."plan_limits"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."plan_limits" order by 1 limit 5000) r)),
    'plan_settings', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'plan_settings'),
      'total', (select count(*) from public."plan_settings"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."plan_settings" order by 1 limit 5000) r)),
    'suppliers', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'suppliers'),
      'total', (select count(*) from public."suppliers"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."suppliers" order by 1 limit 5000) r)),
    'user_preferences', jsonb_build_object(
      'columns', (select coalesce(jsonb_agg(c.column_name order by c.ordinal_position), '[]'::jsonb) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'user_preferences'),
      'total', (select count(*) from public."user_preferences"),
      'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (select * from public."user_preferences" order by 1 limit 5000) r))
  )
)::text as export_json;
