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

-- ---- policies que saem ou mudam (2)
DROP POLICY "profiles_delete_so_pendente" ON public.profiles;
DROP POLICY "work_shifts_delete" ON public.work_shifts;

-- ---- tabelas novas (3)
CREATE TABLE public.ajuda_respostas (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  user_id uuid,
  papel text NOT NULL,
  socio boolean DEFAULT false NOT NULL,
  artigo text NOT NULL,
  versao_artigo text,
  util boolean NOT NULL,
  observacao text,
  criado_em timestamp with time zone DEFAULT now() NOT NULL,
  atualizado_em timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.transaction_category_dre_periods (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  category_id uuid NOT NULL,
  vale_a_partir_de date NOT NULL,
  dre_group text,
  motivo text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  created_by uuid
);
CREATE TABLE public.work_shift_changes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  shift_id uuid NOT NULL,
  shift_user_id uuid NOT NULL,
  changed_by uuid,
  changed_at timestamp with time zone DEFAULT now() NOT NULL,
  action text NOT NULL,
  started_before timestamp with time zone,
  ended_before timestamp with time zone,
  reason_before text,
  started_after timestamp with time zone,
  ended_after timestamp with time zone,
  reason_after text
);

-- ---- colunas novas ou alteradas (4)
ALTER TABLE public.briefings ADD COLUMN continued_from uuid;
ALTER TABLE public.briefings ADD COLUMN continued_from_project_name text;
ALTER TABLE public.profiles ADD COLUMN pode_corrigir_ponto boolean DEFAULT false NOT NULL;
ALTER TABLE public.transaction_categories ADD COLUMN socio_profile_id uuid;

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

-- ---- funcoes novas ou alteradas (30)
CREATE OR REPLACE FUNCTION public.ajuda_minha_resposta(p_artigo text)
 RETURNS TABLE(util boolean, observacao text, versao_artigo text, atualizado_em timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT r.util, r.observacao, r.versao_artigo, r.atualizado_em
      FROM public.ajuda_respostas r
     WHERE r.user_id = auth.uid() AND r.artigo = p_artigo
  $function$;
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.ajuda_responder(p_artigo text, p_util boolean, p_observacao text D
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.ajuda_responder(p_artigo text, p_util boolean, p_observacao text DEFAULT NULL::text, p_versao text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_eu     record;
    v_obs    text;
    v_versao text;
  BEGIN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Entre na sua conta para responder.' USING ERRCODE = '42501', HINT = 'ajuda_sem_login';
    END IF;
    SELECT p.id, p.office_id, p.role, p.is_active, p.archived_at INTO v_eu FROM public.profiles p WHERE p.id = auth.uid();
    IF NOT FOUND OR v_eu.office_id IS NULL OR v_eu.role IS NULL OR v_eu.is_active IS FALSE OR v_eu.archived_at IS NOT NULL THEN
      RAISE EXCEPTION 'Só quem é da equipe de um escritório responde.' USING ERRCODE = '42501', HINT = 'ajuda_sem_escritorio';
    END IF;
    IF p_artigo IS NULL OR char_length(p_artigo) > 80 OR p_artigo @@EX@@~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
      RAISE EXCEPTION 'O endereço do artigo não é válido.' USING ERRCODE = '22023', HINT = 'ajuda_artigo';
    END IF;
    IF p_util IS NULL THEN
      RAISE EXCEPTION 'Responda Sim ou Não.' USING ERRCODE = '22023', HINT = 'ajuda_util';
    END IF;
    v_obs := nullif(btrim(p_observacao), '');
    IF char_length(v_obs) > 1000 THEN
      RAISE EXCEPTION 'A observação passa de 1.000 caracteres.' USING ERRCODE = '22001', HINT = 'ajuda_observacao_longa';
    END IF;
    v_versao := nullif(left(btrim(p_versao), 40), '');
    INSERT INTO public.ajuda_respostas AS r (office_id, user_id, papel, socio, artigo, versao_artigo, util, observacao)
    VALUES (v_eu.office_id, v_eu.id, v_eu.role, public.profile_is_socio(v_eu.id), p_artigo, v_versao, p_util, v_obs)
    ON CONFLICT (user_id, artigo) DO UPDATE
      SET office_id = EXCLUDED.office_id, papel = EXCLUDED.papel, socio = EXCLUDED.socio,
          versao_artigo = coalesce(EXCLUDED.versao_artigo, r.versao_artigo), util = EXCLUDED.util,
          observacao = CASE WHEN p_observacao IS NULL THEN r.observacao ELSE EXCLUDED.observacao END,
          atualizado_em = now();
  END
  $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;
CREATE OR REPLACE FUNCTION public.caller_pode_corrigir_ponto()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT auth.uid() IS NOT NULL AND (
         public.caller_role() = 'owner'
      OR public.profile_is_socio(auth.uid())
      OR EXISTS (SELECT 1 FROM public.profiles p
                  WHERE p.id = auth.uid() AND p.is_active IS NOT FALSE AND p.archived_at IS NULL AND p.pode_corrigir_ponto))
  $function$;
CREATE OR REPLACE FUNCTION public.dre_linha_trocar(p_categoria uuid, p_nova text, p_com_historico boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid;
    v_atual  text;
    v_dia    date;
    v_antes  text;
  BEGIN
    SELECT c.office_id, c.dre_group INTO v_office, v_atual FROM public.transaction_categories c WHERE c.id = p_categoria;
    IF NOT FOUND OR p_nova IS NOT DISTINCT FROM v_atual THEN
      RETURN;
    END IF;
    IF p_com_historico OR EXISTS (SELECT 1 FROM public.transaction_category_dre_periods d WHERE d.category_id = p_categoria) THEN
      v_dia := public.dia_em_brasilia(now());
      IF NOT EXISTS (SELECT 1 FROM public.transaction_category_dre_periods d WHERE d.category_id = p_categoria) THEN
        INSERT INTO public.transaction_category_dre_periods (office_id, category_id, vale_a_partir_de, dre_group, motivo, created_by)
        VALUES (v_office, p_categoria, '-infinity', v_atual, 'linha_inicial', auth.uid());
      END IF;
      INSERT INTO public.transaction_category_dre_periods (office_id, category_id, vale_a_partir_de, dre_group, motivo, created_by)
      VALUES (v_office, p_categoria, v_dia, p_nova, 'troca', auth.uid())
      ON CONFLICT (category_id, vale_a_partir_de) DO UPDATE
        SET dre_group = EXCLUDED.dre_group, motivo = 'troca', created_at = now(), created_by = EXCLUDED.created_by;
      SELECT d.dre_group INTO v_antes FROM public.transaction_category_dre_periods d
       WHERE d.category_id = p_categoria AND d.vale_a_partir_de < v_dia ORDER BY d.vale_a_partir_de DESC LIMIT 1;
      IF p_nova IS NOT DISTINCT FROM v_antes THEN
        DELETE FROM public.transaction_category_dre_periods d WHERE d.category_id = p_categoria AND d.vale_a_partir_de = v_dia;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.transaction_category_dre_periods d WHERE d.category_id = p_categoria AND d.vale_a_partir_de <> '-infinity') THEN
        DELETE FROM public.transaction_category_dre_periods d WHERE d.category_id = p_categoria;
      END IF;
    END IF;
    PERFORM set_config('app.socio_dre', 'on', true);
    UPDATE public.transaction_categories SET dre_group = p_nova WHERE id = p_categoria;
    PERFORM set_config('app.socio_dre', 'off', true);
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_aporte_sem_projeto()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.categoria_id IS NULL OR (NEW.projeto_id IS NULL AND nullif(btrim(coalesce(NEW.projeto_avulso, '')), '') IS NULL) THEN
      RETURN NEW;
    END IF;
    IF EXISTS (SELECT 1 FROM public.transaction_categories c
                 LEFT JOIN public.transaction_categories p ON p.id = c.parent_id
                 LEFT JOIN public.transaction_categories gp ON gp.id = p.parent_id
                WHERE c.id = NEW.categoria_id
                  AND 'aportes_socios' IN (coalesce(c.system_key, '-'), coalesce(p.system_key, '-'), coalesce(gp.system_key, '-'))) THEN
      RAISE EXCEPTION 'O aporte do sócio não é receita de projeto: tire o projeto.' USING ERRCODE = '23514', HINT = 'aporte_sem_projeto';
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.continue_briefing(p_source_briefing uuid, p_target_project uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_role    text;
    v_office  uuid;
    v_src     record;
    v_src_prj record;
    v_tgt     record;
    v_id      uuid;
  BEGIN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Entre na sua conta para copiar o briefing.' USING ERRCODE = '42501';
    END IF;
    v_role := public.caller_role();
    v_office := public.get_my_office_id();
    IF v_office IS NULL OR v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'manager', 'team') THEN
      RAISE EXCEPTION 'Você não pode criar briefing.' USING ERRCODE = '42501', HINT = 'briefing_papel';
    END IF;

    SELECT b.id, b.project_id, b.office_id, b.template_id, b.template_name, b.visibility, b.data, b.title INTO v_src
      FROM public.briefings b WHERE b.id = p_source_briefing;
    IF NOT FOUND OR v_src.office_id IS DISTINCT FROM v_office OR v_src.project_id IS NULL THEN
      RAISE EXCEPTION 'O briefing de origem não foi encontrado.' USING ERRCODE = '22023', HINT = 'briefing_origem';
    END IF;
    SELECT p.id, coalesce(p.client_id, p.cliente_id) AS cliente, coalesce(nullif(btrim(p.nome_project), ''), nullif(btrim(p.title), ''), 'Projeto sem nome') AS nome, p.status
      INTO v_src_prj FROM public.projects p WHERE p.id = v_src.project_id AND p.office_id = v_office;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'O briefing de origem não foi encontrado.' USING ERRCODE = '22023', HINT = 'briefing_origem';
    END IF;
    SELECT p.id, coalesce(p.client_id, p.cliente_id) AS cliente, p.status INTO v_tgt
      FROM public.projects p WHERE p.id = p_target_project AND p.office_id = v_office;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'O projeto não foi encontrado.' USING ERRCODE = '22023', HINT = 'briefing_projeto';
    END IF;
    IF v_tgt.id = v_src_prj.id THEN
      RAISE EXCEPTION 'Escolha o briefing de outro projeto.' USING ERRCODE = '22023', HINT = 'briefing_mesmo_projeto';
    END IF;
    IF v_src_prj.cliente IS NULL OR v_tgt.cliente IS DISTINCT FROM v_src_prj.cliente THEN
      RAISE EXCEPTION 'Só dá para copiar o briefing de outro projeto do mesmo cliente.' USING ERRCODE = '22023', HINT = 'briefing_outro_cliente';
    END IF;
    IF v_role = 'team' AND (v_tgt.status = 'Proposta' OR v_src_prj.status = 'Proposta') THEN
      RAISE EXCEPTION 'O briefing de uma proposta é só da gestão.' USING ERRCODE = '42501', HINT = 'briefing_proposta';
    END IF;
    IF EXISTS (SELECT 1 FROM public.briefings b WHERE b.project_id = v_tgt.id) THEN
      RAISE EXCEPTION 'Este projeto já tem um briefing.' USING ERRCODE = '23505', HINT = 'briefing_existente';
    END IF;

    INSERT INTO public.briefings (project_id, office_id, template_id, template_name, visibility, data, status, title, user_id,
                                  continued_from, continued_from_project_name)
    VALUES (v_tgt.id, v_office, v_src.template_id, v_src.template_name, v_src.visibility,
            CASE WHEN jsonb_typeof(v_src.data) = 'object' THEN v_src.data - 'itensProjeto' ELSE v_src.data END,
            'em_andamento', v_src.title, auth.uid(), v_src.id, v_src_prj.nome)
    RETURNING id INTO v_id;
    RETURN v_id;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.dia_em_brasilia(p_instante timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    SELECT (p_instante AT TIME ZONE 'America/Sao_Paulo')::date
  $function$;
CREATE OR REPLACE FUNCTION public.dre_group_na_data(p_categoria uuid, p_data date)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_id    uuid := p_categoria;
    v_c     record;
    v_linha text;
    v_volta integer := 0;
  BEGIN
    WHILE v_id IS NOT NULL AND v_volta < 10 LOOP
      SELECT c.id, c.parent_id, c.dre_group INTO v_c FROM public.transaction_categories c WHERE c.id = v_id;
      IF NOT FOUND THEN
        RETURN NULL;
      END IF;
      v_linha := v_c.dre_group;
      IF p_data IS NOT NULL AND EXISTS (SELECT 1 FROM public.transaction_category_dre_periods d WHERE d.category_id = v_c.id) THEN
        v_linha := (SELECT d.dre_group FROM public.transaction_category_dre_periods d
                     WHERE d.category_id = v_c.id AND d.vale_a_partir_de <= p_data ORDER BY d.vale_a_partir_de DESC LIMIT 1);
      END IF;
      IF v_linha IS NOT NULL THEN
        RETURN v_linha;
      END IF;
      v_id := v_c.parent_id;
      v_volta := v_volta + 1;
    END LOOP;
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_office_admin_keys_socio_dre()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF pg_trigger_depth() > 1 THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.ligada IS NOT DISTINCT FROM OLD.ligada THEN
      RETURN NULL;
    END IF;
    PERFORM public.socio_dre_acertar(NEW.admin_id);
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.ensure_socio_aporte(p_root uuid, p_profile uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_root  record;
    v_id    uuid;
    v_nome  text;
    v_ids   uuid[];
  BEGIN
    SELECT c.id, c.office_id, c.icone, c.cor INTO v_root FROM public.transaction_categories c
     WHERE c.id = p_root AND c.system_key = 'aportes_socios' AND c.parent_id IS NULL;
    IF NOT FOUND OR v_root.office_id IS DISTINCT FROM public.get_my_office_id() THEN
      RAISE EXCEPTION 'A categoria "Aportes dos sócios" não foi encontrada.' USING ERRCODE = '22023', HINT = 'aporte_raiz';
    END IF;
    SELECT c.id INTO v_id FROM public.transaction_categories c WHERE c.parent_id = p_root AND c.socio_profile_id = p_profile;
    IF v_id IS NOT NULL THEN
      RETURN v_id;
    END IF;
    SELECT p.full_name INTO v_nome FROM public.profiles p WHERE p.id = p_profile AND p.office_id = v_root.office_id;
    IF v_nome IS NULL THEN
      RAISE EXCEPTION 'Esta pessoa não é deste escritório.' USING ERRCODE = '22023', HINT = 'aporte_socio';
    END IF;
    SELECT array_agg(c.id) INTO v_ids FROM public.transaction_categories c
     WHERE c.parent_id = p_root AND c.socio_profile_id IS NULL AND lower(btrim(c.name)) = lower(btrim(v_nome));
    IF coalesce(array_length(v_ids, 1), 0) = 1 THEN
      UPDATE public.transaction_categories SET socio_profile_id = p_profile WHERE id = v_ids[1];
      RETURN v_ids[1];
    END IF;
    BEGIN
      INSERT INTO public.transaction_categories (name, tipo, icone, cor, parent_id, office_id, socio_profile_id, user_id)
      VALUES (v_nome, 'receita', v_root.icone, v_root.cor, p_root, v_root.office_id, p_profile, auth.uid())
      RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
      SELECT c.id INTO v_id FROM public.transaction_categories c WHERE c.parent_id = p_root AND c.socio_profile_id = p_profile;
      IF v_id IS NULL THEN RAISE; END IF;
    END;
    RETURN v_id;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.excluir_convite(p_convite uuid, p_novo_responsavel uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_c       record;
    v_nome    text;
    v_horas   integer;
    v_agenda  integer;
    v_tarefas integer := 0;
    v_itens   integer := 0;
  BEGIN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Entre na sua conta para excluir o convite.' USING ERRCODE = '42501';
    END IF;
    SELECT p.id, p.office_id, p.role, p.full_name, p.email, p.is_pending, p.is_active, p.archived_at INTO v_c
      FROM public.profiles p WHERE p.id = p_convite FOR UPDATE;
    IF NOT FOUND OR v_c.office_id IS DISTINCT FROM public.get_my_office_id() THEN
      RAISE EXCEPTION 'Este convite não existe mais.' USING ERRCODE = 'P0002', HINT = 'convite_nao_encontrado';
    END IF;
    v_nome := coalesce(nullif(btrim(v_c.full_name), ''), v_c.email);
    IF v_c.is_pending IS NOT TRUE OR v_c.is_active IS FALSE OR v_c.archived_at IS NOT NULL THEN
      RAISE EXCEPTION '% não é um convite pendente: quem já entrou, ou foi arquivado, não se exclui.', v_nome
        USING ERRCODE = '42501', HINT = 'convite_nao_pendente';
    END IF;
    IF NOT public.caller_can_manage_role(v_c.role) THEN
      RAISE EXCEPTION 'Você não pode excluir este convite.' USING ERRCODE = '42501', HINT = 'convite_sem_permissao';
    END IF;
    SELECT count(*) INTO v_horas FROM public.task_time_logs l WHERE l.user_id = p_convite;
    IF v_horas > 0 THEN
      RAISE EXCEPTION '%', format('O convite de %s não pode ser excluído: %s em nome desta pessoa. Apague esses registros na tarefa e exclua de novo.',
        v_nome, CASE WHEN v_horas = 1 THEN 'há 1 registro de horas' ELSE 'há ' || v_horas || ' registros de horas' END)
        USING ERRCODE = '23503', HINT = 'convite_com_horas';
    END IF;
    IF p_novo_responsavel IS NOT NULL THEN
      IF p_novo_responsavel = p_convite OR NOT EXISTS (SELECT 1 FROM public.profiles d
                                                        WHERE d.id = p_novo_responsavel AND d.office_id = v_c.office_id
                                                          AND d.is_active IS NOT FALSE AND d.archived_at IS NULL) THEN
        RAISE EXCEPTION 'Escolha uma pessoa ativa da equipe para receber as tarefas.' USING ERRCODE = '22023', HINT = 'convite_destino';
      END IF;
    ELSE
      SELECT count(*) INTO v_agenda FROM public.project_tasks t
       WHERE t.assignee_id = p_convite
         AND (t.start_date IS NOT NULL OR t.due_date IS NOT NULL
              OR EXISTS (SELECT 1 FROM public.task_time_blocks b WHERE b.task_id = t.id
                          AND (b.revision_number IS NULL OR b.revision_number = coalesce(t.revision_count, 0))));
      IF v_agenda > 0 THEN
        RAISE EXCEPTION '%', format('O convite de %s não pode ser excluído deixando as tarefas sem responsável: %s, e tarefa agendada precisa de responsável. Passe tudo para outra pessoa.',
          v_nome, CASE WHEN v_agenda = 1 THEN 'há 1 tarefa agendada' ELSE 'há ' || v_agenda || ' tarefas agendadas' END)
          USING ERRCODE = 'P0001', HINT = 'agenda_sem_responsavel';
      END IF;
    END IF;
    UPDATE public.project_tasks SET assignee_id = p_novo_responsavel WHERE assignee_id = p_convite;
    GET DIAGNOSTICS v_tarefas = ROW_COUNT;
    UPDATE public.task_checklists SET assignee_id = p_novo_responsavel WHERE assignee_id = p_convite;
    GET DIAGNOSTICS v_itens = ROW_COUNT;
    BEGIN
      DELETE FROM public.profiles WHERE id = p_convite;
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE EXCEPTION 'Não foi possível excluir o convite: ainda há dados do sistema ligados a esta pessoa.'
        USING ERRCODE = '23503', HINT = 'convite_ligado';
    END;
    RETURN jsonb_build_object('tarefas', v_tarefas, 'itens', v_itens, 'para', p_novo_responsavel);
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_auto_create_team_finance_category()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
        v_equipe_cat_id UUID;
        v_member_cat_id UUID;
        v_normalized_name text := LOWER(TRIM(NEW.full_name));
    BEGIN
        IF NEW.full_name IS NULL OR NEW.office_id IS NULL THEN
            RETURN NEW;
        END IF;

        SELECT id INTO v_equipe_cat_id
        FROM transaction_categories
        WHERE office_id = NEW.office_id AND system_key = 'equipe'
        LIMIT 1;

        IF v_equipe_cat_id IS NULL THEN
            SELECT id INTO v_equipe_cat_id
            FROM transaction_categories
            WHERE office_id = NEW.office_id AND parent_id IS NULL AND tipo = 'despesa'
              AND LOWER(TRIM(name)) = 'equipe'
            ORDER BY created_at ASC
            LIMIT 1;
            IF v_equipe_cat_id IS NOT NULL THEN
                UPDATE transaction_categories SET system_key = 'equipe' WHERE id = v_equipe_cat_id;
            END IF;
        END IF;

        IF v_equipe_cat_id IS NULL THEN
            -- Item 305, Bloco 17 (V1-44): a raiz Equipe nasce em "Custos diretos" na DRE (a que já existe não muda)
            INSERT INTO transaction_categories (name, tipo, office_id, system_key, dre_group, created_at)
            VALUES ('Equipe', 'despesa', NEW.office_id, 'equipe', 'custo_direto', NOW())
            RETURNING id INTO v_equipe_cat_id;
        END IF;

        SELECT id INTO v_member_cat_id
        FROM transaction_categories
        WHERE office_id = NEW.office_id AND parent_id = v_equipe_cat_id AND profile_id = NEW.id;

        IF v_member_cat_id IS NOT NULL THEN
            UPDATE transaction_categories
            SET name = NEW.full_name
            WHERE id = v_member_cat_id AND name IS DISTINCT FROM NEW.full_name;
        ELSE
            SELECT id INTO v_member_cat_id
            FROM transaction_categories
            WHERE office_id = NEW.office_id AND parent_id = v_equipe_cat_id
              AND profile_id IS NULL AND LOWER(TRIM(name)) = v_normalized_name
            LIMIT 1;

            IF v_member_cat_id IS NOT NULL THEN
                UPDATE transaction_categories
                SET profile_id = NEW.id, name = NEW.full_name
                WHERE id = v_member_cat_id;
                -- Bloco 59 (decisão do Pedro, 12/12/2026): a categoria solta reaproveitada pelo nome passa pela regra do Sócio
                -- (a socio_dre_acertar; sem histórico se a pessoa é convite pendente, como no Bloco 58)
                PERFORM public.socio_dre_acertar(NEW.id);
            ELSE
                -- Item 305, Bloco 17 (V1-44): o Sócio Titular nasce em "Remuneração dos sócios"; as outras pessoas herdam a raiz
                INSERT INTO transaction_categories (name, tipo, office_id, parent_id, profile_id, dre_group, created_at)
                VALUES (NEW.full_name, 'despesa', NEW.office_id, v_equipe_cat_id, NEW.id,
                        CASE WHEN NEW.role = 'owner' THEN 'remuneracao_socios' END, NOW())
                RETURNING id INTO v_member_cat_id;
            END IF;
        END IF;

        PERFORM id FROM transaction_categories
        WHERE office_id = NEW.office_id AND parent_id = v_member_cat_id AND LOWER(TRIM(name)) = 'salário';

        IF NOT FOUND THEN
            INSERT INTO transaction_categories (name, tipo, office_id, parent_id, created_at)
            VALUES ('Salário', 'despesa', NEW.office_id, v_member_cat_id, NOW());
        END IF;

        RETURN NEW;
    END;
    $function$;
CREATE OR REPLACE FUNCTION public.fn_guard_aportes_socios()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_pai_key text;
    v_avo_key text;
    v_pessoa  record;
  BEGIN
    IF NEW.system_key = 'aportes_socios' AND (NEW.parent_id IS NOT NULL OR NEW.tipo IS DISTINCT FROM 'receita') THEN
      RAISE EXCEPTION '"Aportes dos sócios" é uma categoria principal de receita.' USING ERRCODE = '23514', HINT = 'aporte_raiz';
    END IF;
    SELECT p.system_key, gp.system_key INTO v_pai_key, v_avo_key
      FROM public.transaction_categories p LEFT JOIN public.transaction_categories gp ON gp.id = p.parent_id
     WHERE p.id = NEW.parent_id;
    IF v_avo_key = 'aportes_socios' THEN
      RAISE EXCEPTION 'Aportes dos sócios › sócio não tem itens.' USING ERRCODE = '23514', HINT = 'aporte_sem_itens';
    END IF;
    IF NEW.socio_profile_id IS NULL THEN
      IF v_pai_key = 'aportes_socios' THEN
        RAISE EXCEPTION 'Embaixo de "Aportes dos sócios" fica só o sócio: escolha o sócio.' USING ERRCODE = '23514', HINT = 'aporte_sem_socio';
      END IF;
      RETURN NEW;
    END IF;
    IF v_pai_key IS DISTINCT FROM 'aportes_socios' THEN
      RAISE EXCEPTION 'O sócio fica logo abaixo de "Aportes dos sócios".' USING ERRCODE = '23514', HINT = 'aporte_lugar';
    END IF;
    SELECT p.full_name, p.office_id INTO v_pessoa FROM public.profiles p WHERE p.id = NEW.socio_profile_id;
    IF NOT FOUND OR v_pessoa.office_id IS DISTINCT FROM NEW.office_id THEN
      RAISE EXCEPTION 'Esta pessoa não é deste escritório.' USING ERRCODE = '23514', HINT = 'aporte_socio';
    END IF;
    IF (TG_OP = 'INSERT' OR NEW.socio_profile_id IS DISTINCT FROM OLD.socio_profile_id)
       AND NOT public.profile_is_socio(NEW.socio_profile_id) THEN
      RAISE EXCEPTION 'Só um sócio do escritório tem aporte.' USING ERRCODE = '23514', HINT = 'aporte_socio';
    END IF;
    IF TG_OP = 'UPDATE' AND pg_trigger_depth() = 1 AND NEW.socio_profile_id IS NOT DISTINCT FROM OLD.socio_profile_id
       AND NEW.name IS DISTINCT FROM OLD.name THEN
      RAISE EXCEPTION 'O nome segue o cadastro do sócio: altere o nome da pessoa em Equipe.' USING ERRCODE = '23514', HINT = 'aporte_nome';
    END IF;
    NEW.name := v_pessoa.full_name;
    NEW.tipo := 'receita';
    NEW.dre_group := NULL;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_offices_seed_default_categories()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    BEGIN
      IF NEW.default_categories_seeded_at IS NOT NULL THEN RETURN NEW; END IF;
      INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, dre_group)
      SELECT v.name, 'receita', v.icone, v.cor, v.ordem, NEW.id, v.dre
        FROM (VALUES ('Projeto de Arquitetura', 'Building', '#10B981', 0, 'receita_bruta'),
                     ('Projeto de Interiores', 'Home', '#34D399', 1, 'receita_bruta'),
                     ('Consultorias', 'Users', '#6EE7B7', 2, 'receita_bruta'),
                     ('Administração de Obras', 'HardHat', '#059669', 3, 'receita_bruta'),
                     ('Outros', 'Circle', '#047857', 4, 'receita_bruta')) AS v(name, icone, cor, ordem, dre)
       WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c
                          WHERE c.office_id = NEW.id AND c.tipo = 'receita' AND c.parent_id IS NULL AND lower(btrim(c.name)) = lower(v.name));
      -- Item 1, Bloco 56: a raiz dos aportes, com a marca
      INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, system_key, dre_group, exclude_from_project_health)
      SELECT 'Aportes dos sócios', 'receita', 'PiggyBank', '#A7F3D0', 5, NEW.id, 'aportes_socios', 'fora_dre', true
       WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c WHERE c.office_id = NEW.id AND c.system_key = 'aportes_socios');
      INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, system_key, dre_group)
      SELECT 'Equipe', 'despesa', 'Users', '#EF4444', 0, NEW.id, 'equipe', 'custo_direto'
       WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c WHERE c.office_id = NEW.id AND c.system_key = 'equipe');
      INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, dre_group)
      SELECT v.name, 'despesa', v.icone, v.cor, v.ordem, NEW.id, v.dre
        FROM (VALUES ('Operacionais e Administrativos', 'FileText', '#F87171', 1, 'despesa_operacional'),
                     ('Software e Tecnologia', 'Laptop', '#DC2626', 2, 'despesa_operacional'),
                     ('Marketing e Comercial', 'TrendingUp', '#B91C1C', 3, 'despesa_operacional'),
                     ('Impostos e Serviços Fiscais', 'DollarSign', '#991B1B', 4, 'deducao')) AS v(name, icone, cor, ordem, dre)
       WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c
                          WHERE c.office_id = NEW.id AND c.tipo = 'despesa' AND c.parent_id IS NULL AND lower(btrim(c.name)) = lower(v.name));
      UPDATE public.offices SET default_categories_seeded_at = now() WHERE id = NEW.id;
      RETURN NEW;
    END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profiles_aporte_nome()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.full_name IS DISTINCT FROM OLD.full_name THEN
      UPDATE public.transaction_categories SET name = NEW.full_name
       WHERE socio_profile_id = NEW.id AND name IS DISTINCT FROM NEW.full_name;
    END IF;
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profiles_convite_apagado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_cat   uuid;
    v_linha text;
    v_ids   uuid[];
  BEGIN
    SELECT c.id, c.dre_group INTO v_cat, v_linha FROM public.transaction_categories c WHERE c.office_id = OLD.office_id AND c.profile_id = OLD.id;
    IF v_cat IS NULL THEN
      RETURN OLD;
    END IF;
    WITH RECURSIVE arvore AS (
      SELECT c.id FROM public.transaction_categories c WHERE c.id = v_cat
      UNION ALL
      SELECT c.id FROM public.transaction_categories c JOIN arvore a ON c.parent_id = a.id)
    SELECT array_agg(arvore.id) INTO v_ids FROM arvore;
    -- solta da pessoa primeiro (a categoria ligada a alguém não se apaga nem troca de linha)
    UPDATE public.transaction_categories SET profile_id = NULL WHERE id = v_cat;
    IF NOT EXISTS (SELECT 1 FROM public.lancamentos l WHERE l.categoria_id = ANY (v_ids))
       AND NOT EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.categoria_id = ANY (v_ids))
       AND NOT EXISTS (SELECT 1 FROM public.metas_categorias m WHERE m.categoria_id = ANY (v_ids))
       AND NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.category_id = ANY (v_ids)) THEN
      DELETE FROM public.transaction_categories WHERE id = ANY (v_ids);
    ELSIF v_linha = 'remuneracao_socios' THEN
      PERFORM public.dre_linha_trocar(v_cat, NULL, true);
    END IF;
    RETURN OLD;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profiles_ponto_off()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.pode_corrigir_ponto AND (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS FALSE OR NEW.archived_at IS NOT NULL) THEN
      NEW.pode_corrigir_ponto := false;
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profiles_socio_dre()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      PERFORM public.socio_dre_acertar(NEW.id);
    END IF;
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profiles_socio_dre_reativado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF (OLD.is_active IS FALSE OR OLD.archived_at IS NOT NULL)
       AND NEW.is_active IS NOT FALSE AND NEW.archived_at IS NULL THEN
      PERFORM public.socio_dre_acertar(NEW.id);
    END IF;
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_transaction_categories_dre_historico()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF pg_trigger_depth() = 1 AND OLD.profile_id IS NULL
       AND coalesce(current_setting('app.socio_dre', true), '') <> 'on'
       AND EXISTS (SELECT 1 FROM public.transaction_category_dre_periods d WHERE d.category_id = OLD.id) THEN
      RAISE EXCEPTION 'A linha desta categoria na DRE tem histórico e não muda por aqui: cada pagamento fica na linha do seu período.'
        USING ERRCODE = '42501', HINT = 'dre_com_historico';
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_protect_team_categories()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  BEGIN
      IF TG_OP = 'DELETE' THEN
          IF OLD.system_key IS NOT NULL THEN
              RAISE EXCEPTION 'Não é possível excluir "%": é uma categoria protegida do sistema.', OLD.name;
          END IF;
          IF OLD.profile_id IS NOT NULL THEN
              RAISE EXCEPTION 'Não é possível excluir "%": está vinculada a um membro da equipe.', OLD.name;
          END IF;
          -- Item 1, Bloco 56: o Aportes › [sócio]
          IF OLD.socio_profile_id IS NOT NULL THEN
              RAISE EXCEPTION 'Não é possível excluir "%": está vinculada a um sócio.', OLD.name;
          END IF;
          RETURN OLD;
      END IF;

      -- pg_trigger_depth() = 1: alteração feita diretamente (tela, API).
      -- > 1: alteração feita por outro gatilho (processo automático da Equipe,
      -- ou o banco desfazendo o vínculo quando um perfil é apagado) — permitida.
      IF pg_trigger_depth() = 1 THEN
          IF OLD.profile_id IS NOT NULL AND NEW.name IS DISTINCT FROM OLD.name THEN
              RAISE EXCEPTION 'O nome desta categoria segue o cadastro do membro — altere o nome da pessoa em Equipe.';
          END IF;
          IF (OLD.system_key IS NOT NULL OR OLD.profile_id IS NOT NULL OR OLD.socio_profile_id IS NOT NULL) AND (
                 NEW.system_key IS DISTINCT FROM OLD.system_key
              OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
              OR NEW.socio_profile_id IS DISTINCT FROM OLD.socio_profile_id
              OR NEW.parent_id  IS DISTINCT FROM OLD.parent_id
              OR NEW.office_id  IS DISTINCT FROM OLD.office_id
          ) THEN
              RAISE EXCEPTION 'Esta categoria é protegida: não pode ser movida nem desvinculada.';
          END IF;
          -- Item 4, Bloco 54: a linha da DRE da pessoa segue o Sócio da Equipe
          IF OLD.profile_id IS NOT NULL AND NEW.dre_group IS DISTINCT FROM OLD.dre_group
             AND coalesce(current_setting('app.socio_dre', true), '') <> 'on' THEN
              RAISE EXCEPTION 'A linha da DRE desta pessoa é definida na Equipe (Sócio ou não).'
                USING ERRCODE = '42501', HINT = 'dre_da_pessoa';
          END IF;
          -- Item 1, Bloco 56: "Aportes dos sócios" é sempre Fora da DRE, fora da saúde do projeto e de receita
          IF OLD.system_key = 'aportes_socios' AND (NEW.dre_group IS DISTINCT FROM 'fora_dre'
              OR NEW.exclude_from_project_health IS NOT TRUE OR NEW.tipo IS DISTINCT FROM 'receita') THEN
              RAISE EXCEPTION '"Aportes dos sócios" fica sempre Fora da DRE e fora da saúde do projeto.'
                USING ERRCODE = '42501', HINT = 'aporte_raiz';
          END IF;
      END IF;
      RETURN NEW;
  END;
  $function$;
CREATE OR REPLACE FUNCTION public.fn_work_shifts_log_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF auth.uid() IS NULL OR pg_trigger_depth() > 1 OR OLD.office_id IS NULL THEN
      RETURN NULL;
    END IF;
    INSERT INTO public.work_shift_changes (office_id, shift_id, shift_user_id, changed_by, action, started_before, ended_before, reason_before)
    VALUES (OLD.office_id, OLD.id, OLD.user_id, auth.uid(), 'apagar', OLD.started_at, OLD.ended_at, OLD.ended_reason);
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_task_time_logs_convite()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.user_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id) THEN
      RETURN NEW;
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles p
                WHERE p.id = NEW.user_id AND p.is_pending AND p.is_active IS NOT FALSE AND p.archived_at IS NULL) THEN
      RAISE EXCEPTION 'Esta pessoa ainda não aceitou o convite; as horas só podem ser lançadas depois do aceite.'
        USING ERRCODE = '42501', HINT = 'horas_convite_pendente';
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.guard_office_admin_keys()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_alvo record;
      v_api  boolean := auth.uid() IS NOT NULL AND current_user IN ('authenticated', 'anon');
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF v_api AND NOT public.has_role(ARRAY['owner']) THEN
          RAISE EXCEPTION 'Você não pode ligar ou desligar esta chave.' USING ERRCODE = '42501', HINT = 'so_titular';
        END IF;
        RETURN OLD;
      END IF;
      -- Item 4, Bloco 54: no aceite do convite o id do perfil muda e a chave vem junto (ON UPDATE CASCADE, por outro gatilho)
      IF TG_OP = 'UPDATE' AND NEW.admin_id IS DISTINCT FROM OLD.admin_id THEN
        IF pg_trigger_depth() > 1 AND NEW.ligada IS NOT DISTINCT FROM OLD.ligada AND NEW.office_id IS NOT DISTINCT FROM OLD.office_id THEN
          RETURN NEW;
        END IF;
        RAISE EXCEPTION 'A pessoa desta chave não pode ser trocada.' USING ERRCODE = 'P0001', HINT = 'chave_pessoa';
      END IF;
      SELECT p.office_id, p.role, p.is_active INTO v_alvo FROM public.profiles p WHERE p.id = NEW.admin_id;
      IF NOT FOUND OR v_alvo.office_id IS NULL THEN
        RAISE EXCEPTION 'A chave só pode ser ligada para uma pessoa ativa deste escritório, no papel certo.' USING ERRCODE = 'P0001', HINT = 'chave_sem_destino';
      END IF;
      NEW.office_id := v_alvo.office_id;
      IF v_api THEN
        IF NOT public.has_role(ARRAY['owner']) OR v_alvo.office_id IS DISTINCT FROM public.get_my_office_id() THEN
          RAISE EXCEPTION 'Você não pode ligar ou desligar esta chave.' USING ERRCODE = '42501', HINT = 'so_titular';
        END IF;
        IF NEW.ligada AND (v_alvo.role IS DISTINCT FROM 'admin' OR v_alvo.is_active IS FALSE) THEN
          RAISE EXCEPTION 'A chave só pode ser ligada para uma pessoa ativa deste escritório, no papel certo.' USING ERRCODE = 'P0001', HINT = 'chave_sem_destino';
        END IF;
        NEW.updated_by := auth.uid();
      END IF;
      IF TG_OP = 'INSERT' THEN NEW.created_at := now(); END IF;
      NEW.updated_at := now();
      RETURN NEW;
    END
  $function$;
CREATE OR REPLACE FUNCTION public.guard_profiles_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_role       text;
      v_self       boolean;
      v_mgmt_cols  text[] := ARRAY['valor_hora', 'work_capacity', 'dias_trabalho', 'exit_warning_enabled', 'exit_warning_interval_min', 'pode_corrigir_ponto'];   -- Item 6, Bloco 55: + pode_corrigir_ponto
      v_admin_cols text[] := ARRAY['role', 'is_active', 'archived_at', 'is_pending'];
      v_contact_cols text[] := ARRAY['phone', 'data_nascimento'];   -- Bloco PE-1
    BEGIN
      IF current_setting('app.transfer_ownership', true) = 'on' THEN RETURN NEW; END IF;
      -- Item 305, Bloco 34 (valor/hora por período): a sincronia do histórico grava só o valor de hoje em profiles.valor_hora
      IF current_setting('app.valor_hora_sync', true) = 'on'
         AND (to_jsonb(NEW) - 'valor_hora' - 'updated_at') = (to_jsonb(OLD) - 'valor_hora' - 'updated_at') THEN RETURN NEW; END IF;

      IF auth.uid() IS NULL THEN RETURN NEW; END IF;
      v_role := public.caller_role();
      v_self := (OLD.id = auth.uid());

      IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'O id do perfil não pode ser alterado'; END IF;
      IF NEW.office_id IS DISTINCT FROM OLD.office_id THEN RAISE EXCEPTION 'O escritório do perfil não pode ser alterado'; END IF;
      IF NEW.email IS DISTINCT FROM OLD.email THEN RAISE EXCEPTION 'O e-mail do perfil não pode ser alterado'; END IF;

      -- Item 6, Bloco 55: ninguém liga (nem desliga) "Pode corrigir o próprio ponto" para si
      IF v_self AND NEW.pode_corrigir_ponto IS DISTINCT FROM OLD.pode_corrigir_ponto THEN
        RAISE EXCEPTION 'Você não pode mudar "Pode corrigir o próprio ponto" para você.' USING ERRCODE = '42501', HINT = 'ponto_proprio';
      END IF;

      IF NOT v_self THEN
        IF NOT public.caller_can_manage_role(OLD.role) THEN
          RAISE EXCEPTION 'Sem permissão sobre este perfil';
        END IF;
        IF (to_jsonb(NEW) - (v_mgmt_cols || v_admin_cols || v_contact_cols || ARRAY['updated_at']))
           IS DISTINCT FROM (to_jsonb(OLD) - (v_mgmt_cols || v_admin_cols || v_contact_cols || ARRAY['updated_at'])) THEN   -- Bloco PE-1: + v_contact_cols
          RAISE EXCEPTION 'Você só pode alterar os dados de gestão de outra pessoa';
        END IF;
        -- Bloco PE-1: telefone e data de nascimento de outra pessoa — só owner e admin (manager não)
        IF (NEW.phone IS DISTINCT FROM OLD.phone OR NEW.data_nascimento IS DISTINCT FROM OLD.data_nascimento)
           AND COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN
          RAISE EXCEPTION 'Você não pode alterar o telefone nem a data de nascimento de outra pessoa.';
        END IF;
      END IF;

      IF NEW.role IS DISTINCT FROM OLD.role THEN
        IF v_self THEN RAISE EXCEPTION 'Você não pode alterar o seu próprio papel'; END IF;
        IF COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN RAISE EXCEPTION 'Você não pode alterar papéis.'; END IF;
        IF NOT (public.caller_can_manage_role(OLD.role) AND public.caller_can_manage_role(NEW.role)) THEN
          RAISE EXCEPTION 'Sem permissão para atribuir este papel';
        END IF;
      END IF;

      IF NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
        IF v_self THEN RAISE EXCEPTION 'Você não pode arquivar ou reativar a própria conta'; END IF;
      END IF;

      IF to_jsonb(NEW) -> 'is_pending' IS DISTINCT FROM to_jsonb(OLD) -> 'is_pending'
         AND COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Você não pode alterar o convite.';
      END IF;

      -- Item 305, Bloco 33 (V1-31): os próprios dados de gestão — o Sócio Titular e o Sócio-administrador com a chave
      IF v_self AND NOT public.caller_can_manage_role(OLD.role)
         AND (NEW.valor_hora IS DISTINCT FROM OLD.valor_hora
              OR NEW.work_capacity IS DISTINCT FROM OLD.work_capacity
              OR NEW.dias_trabalho IS DISTINCT FROM OLD.dias_trabalho
              OR NEW.exit_warning_enabled IS DISTINCT FROM OLD.exit_warning_enabled
              OR NEW.exit_warning_interval_min IS DISTINCT FROM OLD.exit_warning_interval_min) THEN
        RAISE EXCEPTION 'Você não pode alterar os próprios dados de gestão.';
      END IF;

      RETURN NEW;
    END $function$;
CREATE OR REPLACE FUNCTION public.guard_work_shifts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_uid  uuid := auth.uid();
      v_role text;
      v_self boolean;
      v_flow boolean := false;
    BEGIN
      IF v_uid IS NULL THEN RETURN NEW; END IF;
      v_role := public.caller_role();

      IF TG_OP = 'INSERT' THEN
        v_self := (NEW.user_id = v_uid);
        NEW.created_by := v_uid;
        NEW.updated_by := NULL;

        IF v_self AND NEW.ended_at IS NULL THEN
          IF NEW.ended_reason IS NOT NULL THEN
            RAISE EXCEPTION 'Um período aberto não pode ter motivo de encerramento';
          END IF;
          NEW.started_at := now();
          NEW.is_manual := false;
          v_flow := true;
        ELSE
          IF NEW.ended_at IS NULL THEN
            RAISE EXCEPTION 'O ponto manual precisa de início e fim';
          END IF;
          IF v_self AND NOT public.caller_pode_corrigir_ponto() THEN   -- Item 6, Bloco 55: o Titular, o Sócio ou quem tem o interruptor
            RAISE EXCEPTION 'Você não pode ajustar o próprio ponto.';
          END IF;
          NEW.is_manual := true;
          NEW.ended_reason := COALESCE(NEW.ended_reason, 'end');
        END IF;

      ELSE
        v_self := (OLD.user_id = v_uid);
        IF NEW.user_id    IS DISTINCT FROM OLD.user_id
        OR NEW.office_id  IS DISTINCT FROM OLD.office_id
        OR NEW.created_by IS DISTINCT FROM OLD.created_by
        OR NEW.is_manual  IS DISTINCT FROM OLD.is_manual THEN
          RAISE EXCEPTION 'Pessoa, escritório, autoria e tipo do ponto não podem ser alterados';
        END IF;
        NEW.updated_by := OLD.updated_by;

        IF v_self AND NEW.started_at = OLD.started_at THEN
          IF OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL
             AND NEW.ended_at > OLD.started_at AND NEW.ended_at <= now() + interval '5 minutes' THEN
            v_flow := true;
          ELSIF OLD.ended_at IS NOT NULL AND NEW.ended_at IS NULL AND NEW.ended_reason IS NULL
                AND OLD.ended_at >= now() - interval '5 minutes' THEN
            v_flow := true;
          ELSIF OLD.ended_at IS NOT NULL AND NEW.ended_at = OLD.ended_at
                AND OLD.ended_reason IN ('pause', 'end') AND NEW.ended_reason IN ('pause', 'end') THEN
            v_flow := true;
          END IF;
        END IF;

        IF NOT v_flow THEN
          IF v_self AND NOT public.caller_pode_corrigir_ponto() THEN   -- Item 6, Bloco 55: o Titular, o Sócio ou quem tem o interruptor
            RAISE EXCEPTION 'Você não pode ajustar o próprio ponto.';
          END IF;
          NEW.updated_by := v_uid;
        END IF;
      END IF;

      IF NOT v_flow THEN
        IF NEW.started_at > now() + interval '5 minutes' THEN
          RAISE EXCEPTION 'O início não pode estar no futuro';
        END IF;
        IF NEW.ended_at IS NOT NULL THEN
          IF NEW.ended_at <= NEW.started_at THEN RAISE EXCEPTION 'O fim precisa ser depois do início'; END IF;
          IF NEW.ended_at > now() + interval '5 minutes' THEN RAISE EXCEPTION 'O fim não pode estar no futuro'; END IF;
          IF NEW.ended_at - NEW.started_at > interval '24 hours' THEN
            RAISE EXCEPTION 'Um período de ponto não pode passar de 24 horas';
          END IF;
        END IF;
        IF EXISTS (
          SELECT 1 FROM public.work_shifts s
          WHERE s.user_id = NEW.user_id AND s.id <> NEW.id
            AND s.started_at < COALESCE(NEW.ended_at, 'infinity'::timestamptz)
            AND COALESCE(s.ended_at, 'infinity'::timestamptz) > NEW.started_at
        ) THEN
          RAISE EXCEPTION 'Este período se sobrepõe a outro registro de ponto da mesma pessoa';
        END IF;
        -- Item 6, Bloco 55: o registro da correção (a alteração que não muda nada não entra)
        IF TG_OP = 'INSERT' THEN
          INSERT INTO public.work_shift_changes (office_id, shift_id, shift_user_id, changed_by, action, started_after, ended_after, reason_after)
          VALUES (NEW.office_id, NEW.id, NEW.user_id, v_uid, 'incluir', NEW.started_at, NEW.ended_at, NEW.ended_reason);
        ELSIF NEW.started_at IS DISTINCT FROM OLD.started_at OR NEW.ended_at IS DISTINCT FROM OLD.ended_at
              OR NEW.ended_reason IS DISTINCT FROM OLD.ended_reason THEN
          INSERT INTO public.work_shift_changes (office_id, shift_id, shift_user_id, changed_by, action,
                                                 started_before, ended_before, reason_before, started_after, ended_after, reason_after)
          VALUES (NEW.office_id, NEW.id, NEW.user_id, v_uid, 'alterar',
                  OLD.started_at, OLD.ended_at, OLD.ended_reason, NEW.started_at, NEW.ended_at, NEW.ended_reason);
        END IF;
      END IF;

      RETURN NEW;
    END $function$;
CREATE OR REPLACE FUNCTION public.office_socios()
 RETURNS TABLE(profile_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT p.id FROM public.profiles p
     WHERE p.office_id = public.get_my_office_id() AND public.profile_is_socio(p.id)
     ORDER BY (p.role = 'owner') DESC, p.full_name, p.id
  $function$;
CREATE OR REPLACE FUNCTION public.profile_is_socio(p_profile uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
      SELECT 1 FROM public.profiles p
       WHERE p.id = p_profile AND p.office_id IS NOT NULL AND p.is_active IS NOT FALSE AND p.archived_at IS NULL AND NOT p.is_pending
         AND (p.role = 'owner'
              OR (p.role = 'admin' AND EXISTS (SELECT 1 FROM public.office_admin_keys k
                                                WHERE k.admin_id = p.id AND k.office_id = p.office_id AND k.ligada))))
  $function$;
CREATE OR REPLACE FUNCTION public.socio_dre_acertar(p_profile uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_p     record;
    v_cat   uuid;
    v_atual text;
    v_socio boolean;
  BEGIN
    SELECT p.id, p.office_id, p.role, p.is_active, p.archived_at, p.is_pending INTO v_p FROM public.profiles p WHERE p.id = p_profile;
    IF NOT FOUND OR v_p.office_id IS NULL OR v_p.is_active IS FALSE OR v_p.archived_at IS NOT NULL THEN
      RETURN;
    END IF;
    SELECT c.id, c.dre_group INTO v_cat, v_atual FROM public.transaction_categories c WHERE c.office_id = v_p.office_id AND c.profile_id = v_p.id;
    IF v_cat IS NULL THEN
      RETURN;
    END IF;
    v_socio := v_p.role = 'owner'
               OR (v_p.role = 'admin' AND EXISTS (SELECT 1 FROM public.office_admin_keys k
                                                   WHERE k.admin_id = v_p.id AND k.office_id = v_p.office_id AND k.ligada));
    PERFORM public.dre_linha_trocar(v_cat,
      CASE WHEN v_socio THEN 'remuneracao_socios' WHEN v_atual = 'remuneracao_socios' THEN NULL ELSE v_atual END,
      v_p.is_pending IS NOT TRUE);
    IF v_socio THEN
      INSERT INTO public.transaction_categories (name, tipo, icone, cor, office_id, parent_id, dre_group)
      SELECT 'Distribuição de lucros', 'despesa', 'Circle', '#EF4444', v_p.office_id, v_cat, 'fora_dre'
       WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories d
                          WHERE d.parent_id = v_cat AND lower(btrim(d.name)) IN ('distribuição de lucros', 'distribuicao de lucros'));
    END IF;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.transfer_ownership(p_new_owner uuid, p_old_owner_new_role text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_me   public.profiles%ROWTYPE;
      v_new  public.profiles%ROWTYPE;
      v_role text;
    BEGIN
      IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Entre na sua conta para transferir a titularidade.' USING ERRCODE = '42501';
      END IF;
      -- Item 4, Bloco 54: 'socio' = Administrador com a chave do Titular ligada
      IF p_old_owner_new_role IS NULL OR p_old_owner_new_role NOT IN ('socio', 'admin', 'manager', 'team', 'member') THEN
        RAISE EXCEPTION 'Escolha um papel válido para você depois da transferência.' USING ERRCODE = '22023';
      END IF;
      v_role := CASE WHEN p_old_owner_new_role = 'socio' THEN 'admin' ELSE p_old_owner_new_role END;
      IF p_new_owner IS NULL OR p_new_owner = auth.uid() THEN
        RAISE EXCEPTION 'Escolha outra pessoa do escritório.' USING ERRCODE = '22023';
      END IF;

      SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
      IF NOT FOUND OR v_me.role IS DISTINCT FROM 'owner' OR v_me.is_active IS FALSE OR v_me.office_id IS NULL THEN
        RAISE EXCEPTION 'Só o titular pode transferir a titularidade.' USING ERRCODE = '42501';
      END IF;

      SELECT * INTO v_new FROM public.profiles WHERE id = p_new_owner FOR UPDATE;
      IF NOT FOUND OR v_new.office_id IS DISTINCT FROM v_me.office_id THEN
        RAISE EXCEPTION 'A pessoa precisa ser do mesmo escritório.' USING ERRCODE = '42501';
      END IF;
      IF v_new.is_active IS FALSE THEN
        RAISE EXCEPTION 'A pessoa precisa estar ativa.' USING ERRCODE = '22023';
      END IF;
      IF v_new.role = 'client' THEN
        RAISE EXCEPTION 'Um cliente não pode ser titular.' USING ERRCODE = '22023';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_new_owner) THEN
        RAISE EXCEPTION 'A pessoa precisa ter conta (convite aceito).' USING ERRCODE = '22023';
      END IF;

      PERFORM set_config('app.transfer_ownership', 'on', true);

      UPDATE public.profiles SET role = v_role,  updated_at = now() WHERE id = auth.uid();
      UPDATE public.profiles SET role = 'owner', updated_at = now() WHERE id = p_new_owner;

      PERFORM set_config('app.transfer_ownership', 'off', true);

      IF p_old_owner_new_role = 'socio' THEN
        INSERT INTO public.office_admin_keys (admin_id, office_id, ligada, updated_by)
        VALUES (auth.uid(), v_me.office_id, true, auth.uid())
        ON CONFLICT (admin_id) DO UPDATE SET ligada = true, updated_by = auth.uid();
      END IF;

      RETURN jsonb_build_object(
        'office_id', v_me.office_id,
        'old_owner', auth.uid(), 'old_owner_new_role', p_old_owner_new_role,
        'new_owner', p_new_owner
      );
    END
  $function$;

-- ---- chaves primarias, unicas e checks (11)
ALTER TABLE public.ajuda_respostas ADD CONSTRAINT ajuda_respostas_artigo_check CHECK (((char_length(artigo) <= 80) AND (artigo ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)));
ALTER TABLE public.ajuda_respostas ADD CONSTRAINT ajuda_respostas_observacao_check CHECK (((observacao IS NULL) OR ((char_length(observacao) >= 1) AND (char_length(observacao) <= 1000))));
ALTER TABLE public.ajuda_respostas ADD CONSTRAINT ajuda_respostas_pkey PRIMARY KEY (id);
ALTER TABLE public.ajuda_respostas ADD CONSTRAINT ajuda_respostas_uma_por_pessoa_key UNIQUE (user_id, artigo);
ALTER TABLE public.ajuda_respostas ADD CONSTRAINT ajuda_respostas_versao_check CHECK (((versao_artigo IS NULL) OR ((char_length(versao_artigo) >= 1) AND (char_length(versao_artigo) <= 40))));
ALTER TABLE public.transaction_category_dre_periods ADD CONSTRAINT transaction_category_dre_periods_dia_key UNIQUE (category_id, vale_a_partir_de);
ALTER TABLE public.transaction_category_dre_periods ADD CONSTRAINT transaction_category_dre_periods_linha_check CHECK (((dre_group IS NULL) OR (dre_group = 'remuneracao_socios'::text)));
ALTER TABLE public.transaction_category_dre_periods ADD CONSTRAINT transaction_category_dre_periods_motivo_check CHECK ((motivo = ANY (ARRAY['linha_inicial'::text, 'troca'::text])));
ALTER TABLE public.transaction_category_dre_periods ADD CONSTRAINT transaction_category_dre_periods_pkey PRIMARY KEY (id);
ALTER TABLE public.work_shift_changes ADD CONSTRAINT work_shift_changes_action_check CHECK ((action = ANY (ARRAY['incluir'::text, 'alterar'::text, 'apagar'::text])));
ALTER TABLE public.work_shift_changes ADD CONSTRAINT work_shift_changes_pkey PRIMARY KEY (id);

-- ---- indices (6)
CREATE INDEX idx_ajuda_respostas_artigo ON public.ajuda_respostas USING btree (artigo);
CREATE INDEX idx_ajuda_respostas_office ON public.ajuda_respostas USING btree (office_id);
CREATE INDEX idx_briefings_continued_from ON public.briefings USING btree (continued_from) WHERE (continued_from IS NOT NULL);
CREATE UNIQUE INDEX uq_transaction_categories_socio ON public.transaction_categories USING btree (parent_id, socio_profile_id) WHERE (socio_profile_id IS NOT NULL);
CREATE INDEX idx_transaction_category_dre_periods_office ON public.transaction_category_dre_periods USING btree (office_id);
CREATE INDEX idx_work_shift_changes_pessoa ON public.work_shift_changes USING btree (office_id, shift_user_id, changed_at);

-- ---- chaves estrangeiras (10)
ALTER TABLE public.ajuda_respostas ADD CONSTRAINT ajuda_respostas_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.ajuda_respostas ADD CONSTRAINT ajuda_respostas_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.briefings ADD CONSTRAINT briefings_continued_from_fkey FOREIGN KEY (continued_from) REFERENCES briefings(id) ON DELETE SET NULL;
ALTER TABLE public.transaction_categories ADD CONSTRAINT transaction_categories_socio_profile_id_fkey FOREIGN KEY (socio_profile_id) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE public.transaction_category_dre_periods ADD CONSTRAINT transaction_category_dre_periods_category_id_fkey FOREIGN KEY (category_id) REFERENCES transaction_categories(id) ON DELETE CASCADE;
ALTER TABLE public.transaction_category_dre_periods ADD CONSTRAINT transaction_category_dre_periods_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.transaction_category_dre_periods ADD CONSTRAINT transaction_category_dre_periods_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.work_shift_changes ADD CONSTRAINT work_shift_changes_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.work_shift_changes ADD CONSTRAINT work_shift_changes_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.work_shift_changes ADD CONSTRAINT work_shift_changes_shift_user_id_fkey FOREIGN KEY (shift_user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- ---- gatilhos (12)
CREATE TRIGGER trg_lancamentos_aporte_sem_projeto BEFORE INSERT OR UPDATE OF categoria_id, projeto_id, projeto_avulso ON public.lancamentos FOR EACH ROW EXECUTE FUNCTION fn_aporte_sem_projeto();
CREATE TRIGGER trg_office_admin_keys_socio_dre AFTER INSERT OR UPDATE OF ligada ON public.office_admin_keys FOR EACH ROW EXECUTE FUNCTION fn_office_admin_keys_socio_dre();
CREATE TRIGGER trg_orcamentos_aporte_sem_projeto BEFORE INSERT OR UPDATE OF categoria_id, projeto_id, projeto_avulso ON public.orcamentos FOR EACH ROW EXECUTE FUNCTION fn_aporte_sem_projeto();
CREATE TRIGGER trg_profiles_aporte_nome AFTER UPDATE OF full_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_profiles_aporte_nome();
CREATE TRIGGER trg_profiles_convite_apagado BEFORE DELETE ON public.profiles FOR EACH ROW WHEN (old.is_pending) EXECUTE FUNCTION fn_profiles_convite_apagado();
CREATE TRIGGER trg_profiles_ponto_off BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_profiles_ponto_off();
CREATE TRIGGER trg_profiles_socio_dre AFTER UPDATE OF role ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_profiles_socio_dre();
CREATE TRIGGER trg_profiles_socio_dre_reativado AFTER UPDATE OF is_active, archived_at ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_profiles_socio_dre_reativado();
CREATE TRIGGER a_guard_task_time_logs_convite BEFORE INSERT OR UPDATE OF user_id ON public.task_time_logs FOR EACH ROW EXECUTE FUNCTION fn_task_time_logs_convite();
CREATE TRIGGER a_guard_transaction_categories_dre_historico BEFORE UPDATE OF dre_group ON public.transaction_categories FOR EACH ROW WHEN ((new.dre_group IS DISTINCT FROM old.dre_group)) EXECUTE FUNCTION fn_transaction_categories_dre_historico();
CREATE TRIGGER trg_aportes_socios BEFORE INSERT OR UPDATE ON public.transaction_categories FOR EACH ROW EXECUTE FUNCTION fn_guard_aportes_socios();
CREATE TRIGGER trg_work_shifts_log_delete AFTER DELETE ON public.work_shifts FOR EACH ROW EXECUTE FUNCTION fn_work_shifts_log_delete();

-- ---- RLS (3)
ALTER TABLE public.ajuda_respostas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_category_dre_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_shift_changes ENABLE ROW LEVEL SECURITY;

-- ---- policies (6)
CREATE POLICY "profiles_delete_so_pendente" ON public.profiles
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING ((is_pending AND (is_active IS NOT FALSE) AND (archived_at IS NULL)));
CREATE POLICY "project_proposals_gestao" ON public.project_proposals
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING ((( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE))
  WITH CHECK ((( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE));
CREATE POLICY "projects_proposta_gestao" ON public.projects
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (status IS DISTINCT FROM 'Proposta'::text) OR (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)));
CREATE POLICY "transaction_category_dre_periods_select" ON public.transaction_category_dre_periods
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));
CREATE POLICY "work_shift_changes_select" ON public.work_shift_changes
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (((office_id = get_my_office_id()) AND ((shift_user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));
CREATE POLICY "work_shifts_delete" ON public.work_shifts
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (((office_id = get_my_office_id()) AND (caller_can_manage_user(user_id) OR ((user_id = auth.uid()) AND caller_pode_corrigir_ponto()))));

-- ---- permissoes (34)
REVOKE EXECUTE ON FUNCTION public.ajuda_minha_resposta(p_artigo text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ajuda_minha_resposta(p_artigo text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ajuda_responder(p_artigo text, p_util boolean, p_observacao text, p_versao text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ajuda_responder(p_artigo text, p_util boolean, p_observacao text, p_versao text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.caller_pode_corrigir_ponto() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.caller_pode_corrigir_ponto() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.dre_linha_trocar(p_categoria uuid, p_nova text, p_com_historico boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_aporte_sem_projeto() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.continue_briefing(p_source_briefing uuid, p_target_project uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.continue_briefing(p_source_briefing uuid, p_target_project uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.dia_em_brasilia(p_instante timestamp with time zone) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dia_em_brasilia(p_instante timestamp with time zone) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.dre_group_na_data(p_categoria uuid, p_data date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dre_group_na_data(p_categoria uuid, p_data date) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_office_admin_keys_socio_dre() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.ensure_socio_aporte(p_root uuid, p_profile uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_socio_aporte(p_root uuid, p_profile uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.excluir_convite(p_convite uuid, p_novo_responsavel uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.excluir_convite(p_convite uuid, p_novo_responsavel uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_guard_aportes_socios() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profiles_aporte_nome() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profiles_convite_apagado() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profiles_ponto_off() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profiles_socio_dre() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profiles_socio_dre_reativado() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_transaction_categories_dre_historico() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_work_shifts_log_delete() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_task_time_logs_convite() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.office_socios() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.office_socios() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.profile_is_socio(p_profile uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.socio_dre_acertar(p_profile uuid) FROM PUBLIC;
GRANT SELECT ON public.transaction_category_dre_periods TO authenticated;
GRANT SELECT ON public.work_shift_changes TO authenticated;

-- ---- comentarios (23)
COMMENT ON TABLE public.ajuda_respostas IS 'Bloco 61: "Este artigo foi útil?" da Central de Ajuda — uma resposta por pessoa por artigo, que ela pode mudar. Grava só pela ajuda_responder; a pessoa lê só a própria pela ajuda_minha_resposta; o escritório não lê pela API (sem permissão e sem regra). Quem lê: a equipe do Tramo (SQL Editor) e a API do servidor novo, pela conexão de serviço.';
COMMENT ON COLUMN public.briefings.continued_from IS 'Item 3, Bloco 57: o briefing de origem ("Continuação de…"); vazio se o de origem for apagado.';
COMMENT ON COLUMN public.briefings.continued_from_project_name IS 'Item 3, Bloco 57: o nome do projeto de origem no momento da cópia (o portal mostra sem ler o outro projeto).';
COMMENT ON COLUMN public.profiles.pode_corrigir_ponto IS 'Item 6, Bloco 55: a pessoa pode corrigir o próprio ponto (adicionar, editar e apagar os próprios períodos). Dado de gestão; zera ao arquivar e ao trocar de papel.';
COMMENT ON COLUMN public.transaction_categories.socio_profile_id IS 'Item 1, Bloco 56: Aportes dos sócios › [sócio] — a pessoa sócia (o nome vem do cadastro). Só no 2º nível, embaixo da raiz system_key = aportes_socios.';
COMMENT ON TABLE public.transaction_category_dre_periods IS 'Bloco 58: a linha da DRE da categoria da pessoa (Equipe › pessoa) com vigência — a partir de tal dia (Brasília; -infinity = desde sempre), vazia (segue a Equipe) ou Remuneração dos sócios. Gravada só pelas funções do banco (dre_linha_trocar); lida pela DRE (a linha na data de caixa de cada lançamento).';
COMMENT ON TABLE public.work_shift_changes IS 'Item 6, Bloco 55: o registro das correções do ponto (incluir, alterar, apagar), com o antes e o depois; o fluxo do dia não entra. Preenchido só pelo banco.';
COMMENT ON FUNCTION public.ajuda_minha_resposta(p_artigo text) IS 'Bloco 61: a resposta da pessoa logada a "Este artigo foi útil?" de um artigo (nenhuma linha = não respondeu). Só a própria.';
COMMENT ON FUNCTION public.ajuda_responder(p_artigo text, p_util boolean, p_observacao text, p_versao text) IS 'Bloco 61: grava ou troca a resposta da pessoa logada a "Este artigo foi útil?" (o escritório, o papel e se é Sócio vêm do banco). p_observacao NULL = não mexe na observação; vazia = apaga; até 1.000 caracteres.';
COMMENT ON FUNCTION public.caller_pode_corrigir_ponto() IS 'Item 6, Bloco 55: quem chama pode corrigir o próprio ponto — o Titular, o Sócio (Bloco 54) ou a pessoa ativa com "Pode corrigir o próprio ponto" ligado.';
COMMENT ON FUNCTION public.dre_linha_trocar(p_categoria uuid, p_nova text, p_com_historico boolean) IS 'Bloco 58: troca a linha da DRE de uma categoria de pessoa, anotando o período a partir de hoje (Brasília) quando há histórico (o convite pendente começa sem). Só para as funções do banco.';
COMMENT ON FUNCTION public.continue_briefing(p_source_briefing uuid, p_target_project uuid) IS 'Item 3, Bloco 57: copia o briefing de outro projeto do MESMO cliente (cópia exata, sem data.itensProjeto, em andamento) e grava a ligação. A gestão e o Coordenador (sem proposta); roda como quem chama.';
COMMENT ON FUNCTION public.dia_em_brasilia(p_instante timestamp with time zone) IS 'Bloco 58: o dia em Brasília (America/Sao_Paulo) de um instante — o "hoje" da troca de linha da DRE.';
COMMENT ON FUNCTION public.dre_group_na_data(p_categoria uuid, p_data date) IS 'Bloco 58: a linha da DRE de uma categoria numa data (a data de caixa do lançamento), com os períodos da linha da pessoa; sem data, a linha de hoje. Só lê, como quem chama.';
COMMENT ON FUNCTION public.ensure_socio_aporte(p_root uuid, p_profile uuid) IS 'Item 1, Bloco 56: Aportes dos sócios › [sócio] — acha a já ligada, adota a antiga de mesmo nome (se houver uma só) ou cria. Roda como quem chama (as regras do Financeiro valem).';
COMMENT ON FUNCTION public.excluir_convite(p_convite uuid, p_novo_responsavel uuid) IS 'Bloco 60: exclui um convite pendente (não arquivado) numa transação só: as tarefas e os itens de checklist dele passam para p_novo_responsavel ou ficam sem responsável (vazio: só sem tarefa agendada); com horas em nome do convite, recusa. Quem pode: quem gerencia o papel do convite (caller_can_manage_role).';
COMMENT ON FUNCTION public.fn_profiles_convite_apagado() IS 'Bloco 59: o convite pendente apagado leva junto a categoria Equipe › pessoa e os itens dela, se nada os usa; se algo usa, a categoria fica solta, na linha da Equipe a partir de hoje (o passado fica). Só o banco chama.';
COMMENT ON FUNCTION public.fn_profiles_socio_dre_reativado() IS 'Bloco 62: ao reativar uma pessoa (arquivada → ativa), a linha da DRE dela segue a regra do Sócio a partir do dia da reativação, com histórico (socio_dre_acertar). Arquivar não mexe na linha. Só o banco chama.';
COMMENT ON FUNCTION public.fn_transaction_categories_dre_historico() IS 'Bloco 60: a categoria com histórico de linha na DRE (transaction_category_dre_periods) não troca de linha fora das funções do banco. Só o banco chama.';
COMMENT ON FUNCTION public.fn_task_time_logs_convite() IS 'Bloco 60: o convite pendente não recebe horas (o registro novo ou o que passa a ser dele); as que já existem não mudam. Só o banco chama.';
COMMENT ON FUNCTION public.office_socios() IS 'Item 4, Bloco 54: os ids dos sócios do escritório de quem chama (o Titular e os Administradores com a chave ligada, ativos e não pendentes). Nada além dos ids.';
COMMENT ON FUNCTION public.profile_is_socio(p_profile uuid) IS 'Item 4, Bloco 54: a pessoa é sócia — o Titular, ou o Administrador com a chave do Titular ligada; ativa, não arquivada e não pendente. Só para as funções do banco.';
COMMENT ON FUNCTION public.socio_dre_acertar(p_profile uuid) IS 'Item 4, Bloco 54: acerta a linha da DRE da pessoa (Equipe › pessoa) pela regra do Sócio e cria "Distribuição de lucros" para o sócio. A pessoa arquivada não muda.';

-- ---- dados do Bloco 54 (depois das funcoes e dos gatilhos novos): a linha da DRE do Titular e dos Administradores ativos
-- pela regra do Socio, com "Distribuicao de lucros" para os socios (os arquivados e os outros papeis nao mudam); o nome
-- antigo "Socio-administrador" sai dos nomes dos papeis, para valer o padrao "Administrador"
SELECT count(public.socio_dre_acertar(p.id)) FROM public.profiles p
 WHERE p.role IN ('owner', 'admin') AND p.office_id IS NOT NULL AND p.is_active IS NOT FALSE AND p.archived_at IS NULL;
UPDATE public.offices o SET role_labels = o.role_labels - 'admin'
 WHERE jsonb_typeof(o.role_labels) = 'object' AND jsonb_typeof(o.role_labels -> 'admin') = 'object'
   AND (lower(btrim(coalesce(o.role_labels -> 'admin' ->> 'singular', ''))) = 'sócio-administrador'
        OR lower(btrim(coalesce(o.role_labels -> 'admin' ->> 'plural', ''))) = 'sócios-administradores');

-- No Supabase o Bloco 54 (o acerto acima) rodou ANTES do 58, sem historico: a linha mudou em todos os meses e a tabela dos
-- periodos nasceu vazia (a D5 do 58). Aqui as funcoes do 58 ja existem e o acerto anota "a partir de hoje"; para ficar igual
-- ao banco do Pedro, o que o acerto anotou sai. A tabela e nova nesta migration: tudo nela veio do acerto.
DELETE FROM public.transaction_category_dre_periods;

-- ---- conferencias depois: todo escritorio com uma raiz marcada; ninguem fora da regra do Socio (a A3 do Bloco 58)
DO $pos$
BEGIN
  IF EXISTS (SELECT 1 FROM public.offices o WHERE (SELECT count(*) FROM public.transaction_categories r
              WHERE r.office_id = o.id AND r.system_key = 'aportes_socios' AND r.parent_id IS NULL AND r.tipo = 'receita'
                AND r.dre_group = 'fora_dre' AND r.exclude_from_project_health) <> 1) THEN
    RAISE EXCEPTION '014: ficou escritorio sem uma (e so uma) raiz "Aportes dos socios" marcada (Bloco 56)';
  END IF;
  -- a A3 do Bloco 58, como o Pedro a escreveu: socio = Titular ou Administrador com a chave ligada
  IF EXISTS (SELECT 1 FROM public.profiles p JOIN public.transaction_categories c ON c.office_id = p.office_id AND c.profile_id = p.id
              WHERE p.is_active IS NOT FALSE AND p.archived_at IS NULL
                AND ((p.role = 'owner' OR (p.role = 'admin' AND EXISTS (SELECT 1 FROM public.office_admin_keys k
                       WHERE k.admin_id = p.id AND k.office_id = p.office_id AND k.ligada)))
                     IS DISTINCT FROM coalesce(c.dre_group = 'remuneracao_socios', false)))
     OR EXISTS (SELECT 1 FROM public.transaction_categories c
              WHERE c.profile_id IS NOT NULL AND c.dre_group IS NOT NULL AND c.dre_group <> 'remuneracao_socios') THEN
    RAISE EXCEPTION '014: ficou pessoa fora da regra da linha da DRE do Socio, ou com outra linha (a A3 do Bloco 58)';
  END IF;
END
$pos$;
