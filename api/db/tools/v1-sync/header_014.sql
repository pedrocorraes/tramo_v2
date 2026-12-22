-- 014_v1_versao_2026_12_13: o banco do v1 na versao final de 13/12/2026 (os Blocos 37 e 54 a 62 do Pedro).
--
-- O que e: tudo o que o Pedro aplicou no Supabase depois da 011 (docs/ralph_banco_aplicado_2026-12.md do tramo_v1):
--   * 37: as propostas so da gestao (policies project_proposals_gestao e projects_proposta_gestao);
--   * 54: o Socio separado do papel de acesso (office_socios, profile_is_socio, socio_dre_acertar, a linha da DRE pelo
--         Socio, a transferencia com destino 'socio', a chave acompanha o convite aceito);
--   * 55: "Pode corrigir o proprio ponto" (profiles.pode_corrigir_ponto) e o registro work_shift_changes;
--   * 56: o aporte ligado ao socio (transaction_categories.socio_profile_id, a raiz system_key = 'aportes_socios',
--         ensure_socio_aporte, o aporte sem projeto);
--   * 57: a continuacao do briefing (briefings.continued_from e continued_from_project_name, continue_briefing);
--   * 58: a linha da DRE da pessoa com vigencia (transaction_category_dre_periods, dre_group_na_data, dre_linha_trocar);
--   * 59: o convite apagado leva a categoria da pessoa (trg_profiles_convite_apagado);
--   * 60: o convite pendente sem horas, excluir_convite, a linha com historico travada, o arquivado sem conta;
--   * 61: "Este artigo foi util?" (ajuda_respostas, ajuda_responder, ajuda_minha_resposta);
--   * 62: o Socio arquivado e reativado (trg_profiles_socio_dre_reativado).
--
-- Como foi feito: GERADO pela comparacao do catalogo (api/db/tools/v1-sync, BASE_MAX=13): o v2 com 001..013 contra o
-- v1 montado pelo tramo_migracao_script_273.sql de 13/12/2026 (Blocos 1 a 62). Depois o filter_014.mjs tira o que
-- fica de fora (abaixo). A prova: aplicar esta migration no v2 e comparar de novo da so o que foi tirado.
--
-- O que fica de fora, de proposito:
--   * o Bloco 36 (os REVOKE SELECT de profiles e clients, as colunas privadas): decisao do Ralph de 15/11/2026, fica
--     na API (como na 011);
--   * as tabelas _seed_traco_vivo, backup_templates_json e extracao_matriz: a 012 as apagou;
--   * o Passo 0 do Bloco 58: acerto de dado so do Supabase; os dados reais chegam acertados pela carga.
--
-- Os dados: a raiz "Aportes dos socios" marcada (ou criada) em cada escritorio (Bloco 56) e a linha da DRE do Titular
-- e dos Administradores ativos pela regra do Socio, com "Distribuicao de lucros" (Bloco 54); sai o nome antigo
-- "Socio-administrador" dos nomes dos papeis. No banco real os mesmos dados ja vem na carga; aqui servem ao banco de
-- desenvolvimento, a simulacao e a quem ja existe quando a migration roda.
--
-- Para a API (docs/ralph_banco_aplicado_2026-12.md, secao 2): as funcoes novas dependem de auth.uid() (RunAsUser);
-- nenhuma rota pode deixar definir app.socio_dre (nem as outras liberacoes por configuracao de sessao).
--
-- Desfaz: 014_v1_versao_2026_12_13.down.sql (as tabelas e colunas novas e o que foi gravado nelas se perdem).

SET LOCAL check_function_bodies = off;

-- ---- conferencias: dado que impediria as regras novas. Nada e corrigido aqui; a migration para com a lista.
DO $pre$
DECLARE
  v text;
BEGIN
  -- Bloco 56: a raiz "Aportes dos socios" que ja existe nao pode ter subcategoria nem aporte com projeto
  SELECT string_agg(DISTINCT r.office_id::text, ', ') INTO v
    FROM public.transaction_categories r
   WHERE r.parent_id IS NULL AND r.tipo = 'receita' AND lower(btrim(r.name)) = 'aportes dos sócios'
     AND (EXISTS (SELECT 1 FROM public.transaction_categories s WHERE s.parent_id = r.id)
       OR EXISTS (SELECT 1 FROM public.lancamentos l WHERE l.categoria_id = r.id
                   AND (l.projeto_id IS NOT NULL OR nullif(btrim(coalesce(l.projeto_avulso, '')), '') IS NOT NULL))
       OR EXISTS (SELECT 1 FROM public.orcamentos b WHERE b.categoria_id = r.id
                   AND (b.projeto_id IS NOT NULL OR nullif(btrim(coalesce(b.projeto_avulso, '')), '') IS NOT NULL)));
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '014: escritorios com a raiz "Aportes dos socios" com subcategoria ou aporte com projeto (Bloco 56): %', v;
  END IF;
END
$pre$;
