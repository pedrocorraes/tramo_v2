-- 014_v1_versao_2026_12_13.down.sql: desfaz a 014 (volta o banco ao v2 com 001..013).
--
-- GERADO pela mesma comparacao de catalogo da 014, no sentido contrario (e passado pelo filter_014.mjs). As tabelas
-- novas da 014 (ajuda_respostas, transaction_category_dre_periods, work_shift_changes) e o que foi gravado nelas se
-- perdem; as colunas novas tambem (pode_corrigir_ponto, socio_profile_id, continued_from, continued_from_project_name).
-- Os dados preenchidos pela 014 ficam: a raiz "Aportes dos socios" marcada, a linha da DRE dos socios e a
-- "Distribuicao de lucros", e os nomes dos papeis sem o "Socio-administrador".

SET LOCAL check_function_bodies = off;

-- ---- policies que saem ou mudam (4)
DROP POLICY "profiles_delete_so_pendente" ON public.profiles;
DROP POLICY "project_proposals_gestao" ON public.project_proposals;
DROP POLICY "projects_proposta_gestao" ON public.projects;
DROP POLICY "work_shifts_delete" ON public.work_shifts;

-- ---- gatilhos que saem ou mudam (12)
DROP TRIGGER trg_lancamentos_aporte_sem_projeto ON public.lancamentos;
DROP TRIGGER trg_office_admin_keys_socio_dre ON public.office_admin_keys;
DROP TRIGGER trg_orcamentos_aporte_sem_projeto ON public.orcamentos;
DROP TRIGGER trg_profiles_aporte_nome ON public.profiles;
DROP TRIGGER trg_profiles_convite_apagado ON public.profiles;
DROP TRIGGER trg_profiles_ponto_off ON public.profiles;
DROP TRIGGER trg_profiles_socio_dre ON public.profiles;
DROP TRIGGER trg_profiles_socio_dre_reativado ON public.profiles;
DROP TRIGGER a_guard_task_time_logs_convite ON public.task_time_logs;
DROP TRIGGER a_guard_transaction_categories_dre_historico ON public.transaction_categories;
DROP TRIGGER trg_aportes_socios ON public.transaction_categories;
DROP TRIGGER trg_work_shifts_log_delete ON public.work_shifts;

-- ---- chaves estrangeiras que saem ou mudam (2)
ALTER TABLE public.briefings DROP CONSTRAINT briefings_continued_from_fkey;
ALTER TABLE public.transaction_categories DROP CONSTRAINT transaction_categories_socio_profile_id_fkey;

-- ---- indices que saem ou mudam (2)
DROP INDEX public.idx_briefings_continued_from;
DROP INDEX public.uq_transaction_categories_socio;

-- ---- tabelas que saem (1)
DROP TABLE public.ajuda_respostas, public.transaction_category_dre_periods, public.work_shift_changes;

-- ---- colunas que saem (4)
ALTER TABLE public.briefings DROP COLUMN continued_from;
ALTER TABLE public.briefings DROP COLUMN continued_from_project_name;
ALTER TABLE public.transaction_categories DROP COLUMN socio_profile_id;
ALTER TABLE public.profiles DROP COLUMN pode_corrigir_ponto;

-- ---- funcoes que saem (23)
DROP FUNCTION public.ajuda_minha_resposta(p_artigo text);
DROP FUNCTION public.ajuda_responder(p_artigo text, p_util boolean, p_observacao text, p_versao text);
DROP FUNCTION public.caller_pode_corrigir_ponto();
DROP FUNCTION public.dre_linha_trocar(p_categoria uuid, p_nova text, p_com_historico boolean);
DROP FUNCTION public.fn_aporte_sem_projeto();
DROP FUNCTION public.continue_briefing(p_source_briefing uuid, p_target_project uuid);
DROP FUNCTION public.dia_em_brasilia(p_instante timestamp with time zone);
DROP FUNCTION public.dre_group_na_data(p_categoria uuid, p_data date);
DROP FUNCTION public.fn_office_admin_keys_socio_dre();
DROP FUNCTION public.ensure_socio_aporte(p_root uuid, p_profile uuid);
DROP FUNCTION public.excluir_convite(p_convite uuid, p_novo_responsavel uuid);
DROP FUNCTION public.fn_guard_aportes_socios();
DROP FUNCTION public.fn_profiles_aporte_nome();
DROP FUNCTION public.fn_profiles_convite_apagado();
DROP FUNCTION public.fn_profiles_ponto_off();
DROP FUNCTION public.fn_profiles_socio_dre();
DROP FUNCTION public.fn_profiles_socio_dre_reativado();
DROP FUNCTION public.fn_transaction_categories_dre_historico();
DROP FUNCTION public.fn_work_shifts_log_delete();
DROP FUNCTION public.fn_task_time_logs_convite();
DROP FUNCTION public.office_socios();
DROP FUNCTION public.profile_is_socio(p_profile uuid);
DROP FUNCTION public.socio_dre_acertar(p_profile uuid);

-- ---- funcoes novas ou alteradas (7)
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
        IF v_self AND NOT public.caller_can_manage_role(v_role) THEN   -- Item 305, Bloco 33 (V1-31): o Titular e o Sócio-administrador com a chave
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
        IF v_self AND NOT public.caller_can_manage_role(v_role) THEN   -- Item 305, Bloco 33 (V1-31): o Titular e o Sócio-administrador com a chave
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
    END IF;

    RETURN NEW;
  END $function$;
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
        RETURN OLD;
    END IF;

    -- pg_trigger_depth() = 1: alteração feita diretamente (tela, API).
    -- > 1: alteração feita por outro gatilho (processo automático da Equipe,
    -- ou o banco desfazendo o vínculo quando um perfil é apagado) — permitida.
    IF pg_trigger_depth() = 1 THEN
        IF OLD.profile_id IS NOT NULL AND NEW.name IS DISTINCT FROM OLD.name THEN
            RAISE EXCEPTION 'O nome desta categoria segue o cadastro do membro — altere o nome da pessoa em Equipe.';
        END IF;
        IF (OLD.system_key IS NOT NULL OR OLD.profile_id IS NOT NULL) AND (
               NEW.system_key IS DISTINCT FROM OLD.system_key
            OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
            OR NEW.parent_id  IS DISTINCT FROM OLD.parent_id
            OR NEW.office_id  IS DISTINCT FROM OLD.office_id
        ) THEN
            RAISE EXCEPTION 'Esta categoria é protegida: não pode ser movida nem desvinculada.';
        END IF;
    END IF;
    RETURN NEW;
END;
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
CREATE OR REPLACE FUNCTION public.guard_profiles_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_role       text;
    v_self       boolean;
    v_mgmt_cols  text[] := ARRAY['valor_hora', 'work_capacity', 'dias_trabalho', 'exit_warning_enabled', 'exit_warning_interval_min'];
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
CREATE OR REPLACE FUNCTION public.transfer_ownership(p_new_owner uuid, p_old_owner_new_role text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_me  public.profiles%ROWTYPE;
    v_new public.profiles%ROWTYPE;
  BEGIN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Entre na sua conta para transferir a titularidade.' USING ERRCODE = '42501';
    END IF;
    IF p_old_owner_new_role IS NULL OR p_old_owner_new_role NOT IN ('admin', 'manager', 'team', 'member') THEN
      RAISE EXCEPTION 'Escolha um papel válido para você depois da transferência.' USING ERRCODE = '22023';
    END IF;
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

    UPDATE public.profiles SET role = p_old_owner_new_role, updated_at = now() WHERE id = auth.uid();
    UPDATE public.profiles SET role = 'owner',               updated_at = now() WHERE id = p_new_owner;

    PERFORM set_config('app.transfer_ownership', 'off', true);

    RETURN jsonb_build_object(
      'office_id', v_me.office_id,
      'old_owner', auth.uid(), 'old_owner_new_role', p_old_owner_new_role,
      'new_owner', p_new_owner
    );
  END $function$;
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
                   ('Outros', 'Circle', '#047857', 4, 'receita_bruta'),
                   ('Aportes dos sócios', 'PiggyBank', '#A7F3D0', 5, 'fora_dre')) AS v(name, icone, cor, ordem, dre)
     WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c
                        WHERE c.office_id = NEW.id AND c.tipo = 'receita' AND c.parent_id IS NULL AND lower(btrim(c.name)) = lower(v.name));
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
    IF TG_OP = 'UPDATE' AND NEW.admin_id IS DISTINCT FROM OLD.admin_id THEN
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

-- ---- policies (2)
CREATE POLICY "profiles_delete_so_pendente" ON public.profiles
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (is_pending);
CREATE POLICY "work_shifts_delete" ON public.work_shifts
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (((office_id = get_my_office_id()) AND caller_can_manage_user(user_id)));

-- ---- permissoes (0)
