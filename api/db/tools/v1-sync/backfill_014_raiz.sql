-- ---- dados do Bloco 56 (antes das guardas novas): a raiz "Aportes dos socios" de cada escritorio, marcada onde ja existe
-- (a mais antiga com o nome) e criada onde nao existe, sempre Fora da DRE e fora da saude do projeto
UPDATE public.transaction_categories c SET system_key = 'aportes_socios', dre_group = 'fora_dre', exclude_from_project_health = true
 WHERE c.id IN (SELECT DISTINCT ON (r.office_id) r.id FROM public.transaction_categories r
                 WHERE r.parent_id IS NULL AND r.tipo = 'receita' AND r.system_key IS NULL AND lower(btrim(r.name)) = 'aportes dos sócios'
                   AND r.office_id IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM public.transaction_categories m WHERE m.office_id = r.office_id AND m.system_key = 'aportes_socios')
                 ORDER BY r.office_id, r.created_at, r.id);
INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, system_key, dre_group, exclude_from_project_health)
SELECT 'Aportes dos sócios', 'receita', 'PiggyBank', '#A7F3D0',
       coalesce((SELECT max(r.ordem) + 1 FROM public.transaction_categories r WHERE r.office_id = o.id AND r.tipo = 'receita' AND r.parent_id IS NULL), 0),
       o.id, 'aportes_socios', 'fora_dre', true
  FROM public.offices o
 WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories m WHERE m.office_id = o.id AND m.system_key = 'aportes_socios');
