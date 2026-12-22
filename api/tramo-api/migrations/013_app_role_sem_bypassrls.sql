-- 013_app_role_sem_bypassrls: o tramo_app perde o BYPASSRLS (SEGURANCA.md S1, pendencia J.1 do checklist 05).
--
-- Antes: a API conectava como tramo_app com BYPASSRLS. Nas requisicoes de usuario o RunAsUser troca para authenticated e a
-- RLS vale; fora dele (cadastro, convites, a leitura da conta em toda requisicao) o papel enxergava TODOS os escritorios, e
-- uma injecao de SQL com RESET ROLE leria qualquer escritorio.
-- Agora: sem BYPASSRLS, o tramo_app sem papel nao le nem grava nenhuma tabela do public (todas tem RLS). As poucas leituras
-- sem identidade passam por estas funcoes, cada uma com a MESMA consulta que a API fazia, devolvendo so o necessario:
--
--   app.profile_active          is_active da conta (a leitura da conta em toda requisicao, login, refresh)
--   app.pending_invite_for_email existe convite de equipe pendente com o e-mail? (cadastro sem adocao)
--   app.pending_team_invite     o convite de equipe pendente (GET /auth/team-invitation e o aceite)
--   app.retire_archived_accounts desativa a conta antiga, arquivada noutro escritorio (aceite)
--   app.finish_team_invite      confere a adocao e grava o nome (aceite; so o perfil cujo link foi gasto NESTA transacao)
--   app.team_invite_email_status o e-mail ja esta em uso? reativa arquivado deste escritorio? (POST /team/invitations)
--   app.portal_invite           o convite do portal pelo token (GET /invites/{token}, sem login, e o claim)
--
-- O schema app e fechado: so o tramo_app tem USAGE e EXECUTE. anon e authenticated nao o enxergam, entao, dentro da
-- requisicao (depois do SET LOCAL ROLE authenticated), nem o proprio usuario chama estas funcoes.
-- Os e-mails de transferencia e de arquivamento e o HasTeamProfile do portal nao precisam de funcao: a API passou a le-los
-- com a identidade de quem esta logado (RunAsUser).
-- Desfazer: 013_app_role_sem_bypassrls.down.sql (volta o BYPASSRLS e apaga o schema app; exige o codigo anterior da API).

CREATE SCHEMA IF NOT EXISTS app;
REVOKE ALL ON SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO tramo_app;

CREATE OR REPLACE FUNCTION app.profile_active(p_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p.is_active FROM public.profiles p WHERE p.id = p_id
$function$;

CREATE OR REPLACE FUNCTION app.pending_invite_for_email(p_email text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.email) = lower(p_email) AND p.office_id IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id))
$function$;

-- O convite ainda pendente: perfil ativo de um escritorio, sem conta confirmada com o mesmo e-mail. has_user = a pessoa ja
-- se cadastrou por /register (o gatilho adotou o perfil) e ainda nao confirmou. Outra conta com o mesmo e-mail so nao
-- impede se o perfil dela esta arquivado (noutro escritorio).
CREATE OR REPLACE FUNCTION app.pending_team_invite(p_id uuid)
 RETURNS TABLE(email text, full_name text, role text, office_name text, label text, has_user text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p.email, coalesce(p.full_name, ''), p.role, coalesce(o.name, ''),
         coalesce(NULLIF(btrim(o.role_labels -> p.role ->> 'singular'), ''), ''),
         CAST(u.id IS NOT NULL AS text)
    FROM public.profiles p JOIN public.offices o ON o.id = p.office_id
    LEFT JOIN auth.users u ON u.id = p.id AND u.deleted_at IS NULL
   WHERE p.id = p_id AND coalesce(p.is_active, true) AND p.archived_at IS NULL
     AND (u.id IS NULL OR u.email_confirmed_at IS NULL)
     AND NOT EXISTS (SELECT 1 FROM auth.users c LEFT JOIN public.profiles cp ON cp.id = c.id
                      WHERE lower(c.email) = lower(p.email) AND c.id <> p.id AND c.deleted_at IS NULL
                        AND coalesce(cp.is_active, true))
$function$;

-- O e-mail estava arquivado noutro escritorio: aquela conta e desativada (deleted_at; o e-mail fica livre para a conta nova).
CREATE OR REPLACE FUNCTION app.retire_archived_accounts(p_email text)
 RETURNS SETOF text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  UPDATE auth.users c SET deleted_at = now(), updated_at = now()
    FROM public.profiles cp
   WHERE cp.id = c.id AND cp.is_active = false AND lower(c.email) = lower(p_email) AND c.deleted_at IS NULL
  RETURNING CAST(c.id AS text)
$function$;

-- Fim do aceite: o perfil adotado tem escritorio? Grava o nome escolhido. So vale para o perfil cujo link de convite foi
-- gasto NESTA transacao (used_at = now(), o instante da transacao), entao a funcao nao renomeia perfil qualquer.
CREATE OR REPLACE FUNCTION app.finish_team_invite(p_id uuid, p_name text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.invite_tokens t WHERE t.profile_id = p_id AND t.used_at = now()) THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_id AND p.office_id IS NOT NULL) THEN
    RETURN false;
  END IF;
  IF coalesce(p_name, '') <> '' THEN
    UPDATE public.profiles SET full_name = p_name, updated_at = now() WHERE id = p_id;
  END IF;
  RETURN true;
END
$function$;

-- Onde o e-mail ja esta, para o convite de equipe:
--  reactivate: perfil arquivado NESTE escritorio, com a conta ainda valendo (o convite reativa o mesmo perfil);
--  taken: convite pendente em qualquer escritorio, ou conta em uso (perfil ativo, ou conta sem perfil).
CREATE OR REPLACE FUNCTION app.team_invite_email_status(p_email text, p_office uuid)
 RETURNS TABLE(reactivate text, taken text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT coalesce((SELECT CAST(p.id AS text) FROM public.profiles p
                     JOIN auth.users u ON u.id = p.id AND u.deleted_at IS NULL
                    WHERE lower(p.email) = lower(p_email) AND p.office_id = p_office AND p.is_active = false LIMIT 1), ''),
         CAST(EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.email) = lower(p_email)
                         AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id)
                      UNION ALL
                      SELECT 1 FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
                       WHERE lower(u.email) = lower(p_email) AND u.deleted_at IS NULL AND coalesce(p.is_active, true)) AS text)
$function$;

-- O convite do portal pelo token (uma linha, 122 bits), com o nome do projeto e do escritorio, so para a API explicar a
-- recusa com clareza. Quem decide o aceite continua sendo o claim_invite.
CREATE OR REPLACE FUNCTION app.portal_invite(p_token uuid, p_tz text)
 RETURNS TABLE(id text, project_id text, office_id text, email text, name text, level text, status text, user_id text,
               project_name text, office_name text, expires_at text, expired text, expires_br text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CAST(g.id AS text), CAST(g.project_id AS text), CAST(g.office_id AS text), g.email, g.name, g.access_level,
         g.status, CAST(g.user_id AS text),
         coalesce(NULLIF(pr.title, ''), NULLIF(pr.nome_project, ''), ''), coalesce(o.name, ''),
         btrim(CAST(to_jsonb(g.expires_at) AS text), '"'),
         CAST((g.expires_at IS NOT NULL AND g.expires_at < now()) AS text),
         coalesce(to_char(timezone(p_tz, g.expires_at), 'DD/MM/YYYY'), '')
    FROM public.project_guests g JOIN public.projects pr ON pr.id = g.project_id
    LEFT JOIN public.offices o ON o.id = g.office_id
   WHERE g.invite_token = p_token
$function$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO tramo_app;

ALTER ROLE tramo_app NOBYPASSRLS;
