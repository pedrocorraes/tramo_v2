-- Desfaz a 016: tira a tabela plan_catalog, as tres funcoes e o registro dos eventos de catalogo.
-- ATENCAO: o que os eventos ja gravaram em plan_features e plan_limits (funcoes e limites dos planos) NAO volta: e catalogo, nao
-- historico. Se precisar do catalogo de antes, recarregue seed/plan-catalog.sql ou reenvie o catalogo pela tramo-admin.
DROP FUNCTION IF EXISTS app.list_plan_catalog();
DROP FUNCTION IF EXISTS app.apply_catalog_event(jsonb);
DROP FUNCTION IF EXISTS app.license_big(jsonb, text, bigint);
DROP INDEX IF EXISTS public.license_events_catalog_idx;
DELETE FROM public.license_events WHERE event_type = 'catalog.published';
DROP TABLE IF EXISTS public.plan_catalog;
