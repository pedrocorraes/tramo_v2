-- Catalogo REAL de planos do Tramo (plan_settings, plan_limits, plan_features), exportado do Supabase em 2026-10-27.
-- Gerado a partir dos CSVs da parte5; so parametros de plano, sem dado pessoal.
-- NECESSARIO EM BANCO NOVO: nem o baseline nem o bootstrap inserem estes dados, e sem plan_settings o cadastro falha (o gatilho de
-- plano os le). E a base da carga da Fase 4. Idempotente: pode rodar de novo. Uso (volume novo):
--   docker exec -i tramo-api-postgres psql -U tramo -d tramo -v ON_ERROR_STOP=1 < seed/plan-catalog.sql
INSERT INTO public.plan_settings (key, value, value_text, description) VALUES
  ('grace_days', 7, NULL, 'Dias de carência de quem já paga, depois do aviso de falha de pagamento ou do vencimento sem renovação (Q-LIC.2). Depois: somente leitura. Nada é apagado.'),
  ('trial_days', 30, NULL, 'Dias de teste grátis de um escritório novo sem licença, contados da criação do escritório (plano trial_plan, usuários do catálogo). Depois: somente leitura até assinar. Nada é apagado.'),
  ('trial_plan', NULL, 'premium', 'Plano do teste grátis de um escritório novo sem licença (basic, pro ou premium).')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, value_text = EXCLUDED.value_text, description = EXCLUDED.description;

INSERT INTO public.plan_limits (plan, limit_key, value) VALUES
  ('basic', 'max_guests_builder', 0),
  ('basic', 'max_guests_client', 0),
  ('basic', 'max_users', 2),
  ('premium', 'max_guests_builder', 1),
  ('premium', 'max_guests_client', 2),
  ('premium', 'max_users', 10),
  ('pro', 'max_guests_builder', 0),
  ('pro', 'max_guests_client', 2),
  ('pro', 'max_users', 5)
ON CONFLICT (plan, limit_key) DO UPDATE SET value = EXCLUDED.value;

INSERT INTO public.plan_features (plan, feature) VALUES
  ('basic', 'briefing_standard'),
  ('basic', 'construction'),
  ('basic', 'finance_basic'),
  ('basic', 'project_files'),
  ('basic', 'project_gantt'),
  ('basic', 'time_tracking'),
  ('premium', 'briefing_custom_templates'),
  ('premium', 'briefing_standard'),
  ('premium', 'builder_portal'),
  ('premium', 'client_portal'),
  ('premium', 'construction'),
  ('premium', 'construction_diary'),
  ('premium', 'construction_templates'),
  ('premium', 'crm_funnel'),
  ('premium', 'finance_basic'),
  ('premium', 'finance_budget'),
  ('premium', 'finance_dre'),
  ('premium', 'finance_reports_advanced'),
  ('premium', 'metrics'),
  ('premium', 'office_sectors'),
  ('premium', 'portal_construction'),
  ('premium', 'portal_files'),
  ('premium', 'portal_finance'),
  ('premium', 'portfolio_gantt'),
  ('premium', 'pre_sizing'),
  ('premium', 'project_files'),
  ('premium', 'project_gantt'),
  ('premium', 'suppliers'),
  ('premium', 'time_cost_analysis'),
  ('premium', 'time_tracking'),
  ('premium', 'white_label'),
  ('pro', 'briefing_custom_templates'),
  ('pro', 'briefing_standard'),
  ('pro', 'client_portal'),
  ('pro', 'construction'),
  ('pro', 'construction_diary'),
  ('pro', 'construction_templates'),
  ('pro', 'finance_basic'),
  ('pro', 'finance_budget'),
  ('pro', 'finance_dre'),
  ('pro', 'finance_reports_advanced'),
  ('pro', 'office_sectors'),
  ('pro', 'portal_files'),
  ('pro', 'portal_finance'),
  ('pro', 'portfolio_gantt'),
  ('pro', 'project_files'),
  ('pro', 'project_gantt'),
  ('pro', 'suppliers'),
  ('pro', 'time_cost_analysis'),
  ('pro', 'time_tracking')
ON CONFLICT (plan, feature) DO NOTHING;
