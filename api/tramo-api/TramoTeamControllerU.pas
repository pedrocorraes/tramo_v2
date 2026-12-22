unit TramoTeamControllerU;

// Equipe do escritorio: listar, convidar, trocar papel, arquivar/reativar, transferir a propriedade, presenca e
// aniversarios. Tudo roda como a pessoa logada (RunAsUser): as policies de profiles e as guardas por papel do banco
// (guard_profiles_update, guard_last_owner, guard_single_owner, limite de usuarios do plano) continuam valendo. A tabela
// TramoPermissionsU acrescenta so o que a UI restringe e o banco nao. Convidar, arquivar, reativar e excluir convite
// seguem a hierarquia do proprio banco (caller_can_manage_role), que e a mesma da tela (canManageRole).
//
// Convite: o front de hoje so grava um perfil pendente. Aqui a API grava o mesmo perfil e manda o e-mail de convite com
// um link de uso unico (auth.invite_tokens). Pelo link, a pessoa cria a senha e ja entra (TramoAuthFlowsU,
// AcceptTeamInvitation); o banco adota o perfil pendente (handle_new_user). Quem preferir /register com o MESMO e-mail
// tambem e adotado, mas so entra depois de confirmar o e-mail (ver TramoAccountU).
// E-mail ativo num escritorio so: arquivado aqui volta pelo convite (mesmo perfil); arquivado noutro escritorio ganha
// perfil novo aqui (ver Invite).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/team')]
  TTeamController = class(TTramoController)
  public
    // GET -> perfis ativos do escritorio (a mesma lista que alimenta os seletores de responsavel)
    [MVCPath('/members')]
    [MVCHTTPMethod([httpGET])]
    procedure Members;

    // GET -> { count }: usuarios que contam no limite do plano (ativos e pendentes, sem client)
    [MVCPath('/count')]
    [MVCHTTPMethod([httpGET])]
    procedure UserCount;

    // GET -> perfis arquivados (owner/admin). ?basic=1 -> so nome, avatar e papel, para TODO o escritorio: e o que a RLS de
    // profiles sempre mostrou a qualquer pessoa do escritorio (tarefas, horas e avatares de quem saiu continuam com nome).
    [MVCPath('/archived')]
    [MVCHTTPMethod([httpGET])]
    procedure Archived;

    // GET -> "Equipe agora": dia, cronometro e tarefas em andamento de cada pessoa (owner/admin/manager)
    [MVCPath('/presence')]
    [MVCHTTPMethod([httpGET])]
    procedure Presence;

    // GET -> { team, clients, projects } com data de nascimento. clients e projects so para owner/admin/manager.
    [MVCPath('/birthdays')]
    [MVCHTTPMethod([httpGET])]
    procedure Birthdays;

    // POST { email, role, full_name? } -> 201 + perfil pendente; manda o e-mail de convite (owner/admin)
    // POST { ids?: [uuid] } -> [{ id, valor_hora, phone, data_nascimento, exit_warning_enabled, exit_warning_interval_min }]:
    //   os campos privados que quem esta logado pode ver (funcao profile_private, Bloco 20: a propria pessoa e a gestao)
    [MVCPath('/private')]
    [MVCHTTPMethod([httpPOST])]
    procedure PrivateFields;

    // GET -> [{ id, full_name, birth_day, birth_month }]: os aniversarios da equipe para todos (funcao office_birthdays)
    [MVCPath('/office-birthdays')]
    [MVCHTTPMethod([httpGET])]
    procedure OfficeBirthdays;

    [MVCPath('/invitations')]
    [MVCHTTPMethod([httpPOST])]
    procedure Invite;

    // GET -> [{ profile_id }]: os socios do escritorio de quem chama (Bloco 54: o Titular e os Administradores com a chave,
    // ativos e nao pendentes), para qualquer pessoa ativa do escritorio (funcao office_socios do banco)
    [MVCPath('/socios')]
    [MVCHTTPMethod([httpGET])]
    procedure Socios;

    // POST { new_owner_id, my_new_role } -> transfere a propriedade (funcao transfer_ownership do banco). Bloco 54:
    // my_new_role = 'socio' deixa o Titular antigo Administrador com a chave ligada (o banco grava a chave)
    [MVCPath('/transfer-ownership')]
    [MVCHTTPMethod([httpPOST])]
    procedure TransferOwnership;

    [MVCPath('/members/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure Member;

    // PATCH com campos de perfil/gestao. Quem pode alterar cada campo e decidido pelo banco (guard_profiles_update).
    [MVCPath('/members/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateMember;

    // DELETE ?novo_responsavel=<uuid> so de convite pendente (sem conta, nao arquivado). Quem ja tem conta e arquivado,
    // nunca apagado. Bloco 60: pela funcao excluir_convite, que passa as tarefas e os itens de checklist do convite para
    // novo_responsavel (ausente = sem responsavel, so sem tarefa agendada) e apaga o convite numa transacao so.
    [MVCPath('/members/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemovePending;

    // GET -> { tarefas: [...], itens: [...], horas }: o que e do convite pendente (as tarefas e os itens de checklist de que
    // ele e responsavel, e quantos registros de horas ha em nome dele), para a janela da exclusao (Bloco 60)
    [MVCPath('/members/($id)/invite-links')]
    [MVCHTTPMethod([httpGET])]
    procedure InviteLinks;

    // PUT { role }
    [MVCPath('/members/($id)/role')]
    [MVCHTTPMethod([httpPUT])]
    procedure ChangeRole;

    [MVCPath('/members/($id)/archive')]
    [MVCHTTPMethod([httpPOST])]
    procedure Archive;

    [MVCPath('/members/($id)/reactivate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Reactivate;

    // GET ?limit=5 -> ultimas trocas de papel da pessoa
    [MVCPath('/members/($id)/role-changes')]
    [MVCHTTPMethod([httpGET])]
    procedure RoleChanges;
  private
    procedure SetActive(const AActive: Boolean);
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Auth,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoMailU,
  TramoPermissionsU,
  TramoQueryU,
  TramoTokensU,
  TramoUtilU;

const
  // Colunas de perfil que o front usa (ProfileRecord). Fica num lugar so: quando o Pedro restringir colunas por papel
  // (PRF-COL), e aqui que se muda.
  PROFILE_FIELDS: array[0..18] of string = (
    'id', 'email', 'full_name', 'avatar_url', 'role', 'office_id', 'created_at', 'updated_at', 'is_active',
    'archived_at', 'is_pending', 'work_capacity', 'valor_hora', 'dias_trabalho', 'exit_warning_enabled',
    'exit_warning_interval_min', 'phone', 'data_nascimento',
    'pode_corrigir_ponto'); // Bloco 55: "Pode corrigir o proprio ponto" (dado de gestao; o banco decide quem grava)

  // Arquivados para quem nao e manager+: so o que identifica a pessoa na tela (sem telefone, valor da hora, nascimento).
  PROFILE_BASIC_FIELDS: array[0..7] of string = (
    'id', 'email', 'full_name', 'avatar_url', 'role', 'office_id', 'is_active', 'archived_at');

  SAME_OFFICE = 'p.office_id = public.get_my_office_id()';
  IS_ACTIVE = '(p.is_active IS NULL OR p.is_active = true)';

  INVITE_ROLES = ',admin,manager,team,member,client,';
  ALL_ROLES = ',owner,admin,manager,team,member,client,';
  TRANSFER_ROLES = ',socio,admin,manager,team,member,'; // Bloco 54: 'socio' = Administrador com a chave

  SQL_PRESENCE =
    'WITH me AS (SELECT public.get_my_office_id() AS oid), ' +
    'since AS (SELECT date_trunc(''day'', now() AT TIME ZONE CAST(:tz AS text)) AT TIME ZONE CAST(:tz AS text) AS t), ' +
    'prof AS (SELECT p.id, p.full_name, p.avatar_url, p.role FROM public.profiles p, me WHERE p.office_id = me.oid ' +
    'AND ' + IS_ACTIVE + ' AND p.role <> ''client''), ' +
    'open_shift AS (SELECT DISTINCT ON (s.user_id) s.user_id, s.started_at FROM public.work_shifts s, me ' +
    'WHERE s.office_id = me.oid AND s.ended_at IS NULL ORDER BY s.user_id, s.started_at DESC), ' +
    'last_closed AS (SELECT DISTINCT ON (s.user_id) s.user_id, s.ended_at, s.ended_reason FROM public.work_shifts s, me, since ' +
    'WHERE s.office_id = me.oid AND s.ended_at IS NOT NULL AND s.started_at >= since.t ORDER BY s.user_id, s.ended_at DESC), ' +
    'open_log AS (SELECT DISTINCT ON (l.user_id) l.user_id, l.task_id, l.start_time FROM public.task_time_logs l, me ' +
    'WHERE l.office_id = me.oid AND l.end_time IS NULL ORDER BY l.user_id, l.start_time DESC) ' +
    'SELECT CAST(coalesce(jsonb_agg(to_jsonb(x) ORDER BY (x.timer IS NULL), ' +
    'CASE x.day WHEN ''working'' THEN 0 WHEN ''paused'' THEN 1 WHEN ''ended'' THEN 2 ELSE 3 END, x.name), ' +
    'CAST(''[]'' AS jsonb)) AS text) AS j FROM (' +
    'SELECT p.id AS user_id, coalesce(p.full_name, ''Sem nome'') AS name, p.avatar_url, p.role, ' +
    'CASE WHEN os.user_id IS NOT NULL THEN ''working'' WHEN lc.user_id IS NOT NULL THEN ' +
    'CASE WHEN lc.ended_reason = ''pause'' THEN ''paused'' ELSE ''ended'' END ELSE ''not-started'' END AS day, ' +
    'CASE WHEN os.user_id IS NOT NULL THEN os.started_at ELSE lc.ended_at END AS day_since, ' +
    '(SELECT jsonb_build_object(''id'', t.id, ''title'', coalesce(t.content, ''tarefa''), ''project_name'', pr.nome_project, ' +
    '''start_time'', ol.start_time) FROM public.project_tasks t LEFT JOIN public.projects pr ON pr.id = t.project_id ' +
    'WHERE t.id = ol.task_id) AS timer, ' +
    'coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', t.id, ''title'', coalesce(t.content, ''tarefa''), ' +
    '''project_name'', pr.nome_project) ORDER BY t.content) FROM public.project_tasks t ' +
    'LEFT JOIN public.projects pr ON pr.id = t.project_id WHERE t.office_id = (SELECT oid FROM me) ' +
    'AND t.assignee_id = p.id AND coalesce(t.completed, false) = false ' +
    'AND (t.status IN (''in_progress'', ''doing'') OR t.task_status IN (''in_progress'', ''doing''))), ' +
    'CAST(''[]'' AS jsonb)) AS in_progress ' +
    'FROM prof p LEFT JOIN open_shift os ON os.user_id = p.id LEFT JOIN last_closed lc ON lc.user_id = p.id ' +
    'LEFT JOIN open_log ol ON ol.user_id = p.id) x';

  SQL_BIRTHDAYS =
    'SELECT CAST(jsonb_build_object(' +
    '''team'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', p.id, ''full_name'', p.full_name, ' +
    '''birth_day'', CAST(extract(day FROM p.data_nascimento) AS integer), ''birth_month'', CAST(extract(month FROM p.data_nascimento) AS integer), ' +
    '''data_nascimento'', CASE WHEN :full = ''true'' OR p.id = auth.uid() THEN p.data_nascimento END)) FROM public.profiles p WHERE ' + SAME_OFFICE + ' ' +
    'AND p.data_nascimento IS NOT NULL AND ' + IS_ACTIVE + ' AND p.archived_at IS NULL), CAST(''[]'' AS jsonb)), ' +
    '''clients'', CASE WHEN :full = ''true'' THEN coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', c.id, ' +
    '''name'', c.name, ''nome'', c.nome, ''data_nascimento'', c.data_nascimento)) FROM public.clients c ' +
    'WHERE c.office_id = public.get_my_office_id() AND c.data_nascimento IS NOT NULL ' +
    'AND coalesce(c.archived, false) = false), CAST(''[]'' AS jsonb)) ELSE CAST(''[]'' AS jsonb) END, ' +
    '''projects'', CASE WHEN :full = ''true'' THEN coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', pr.id, ' +
    '''nome_project'', pr.nome_project, ''team_members'', pr.team_members)) FROM public.projects pr ' +
    'WHERE pr.office_id = public.get_my_office_id() AND coalesce(pr.archived, false) = false ' +
    'AND pr.team_members IS NOT NULL), CAST(''[]'' AS jsonb)) ELSE CAST(''[]'' AS jsonb) END' +
    ') AS text) AS j';

// Bloco 36 do v1 (V1-05 parte 2), na API (decisao do Ralph, 15/11/2026): valor_hora, phone e data_nascimento so saem para
// a propria pessoa e para a gestao (a mesma regra da funcao profile_private); para os outros, nulos. O banco nao fecha as
// colunas (sem REVOKE por coluna): quem as protege e esta lista.
const
  PRIVATE_PROFILE_FIELDS = ',valor_hora,phone,data_nascimento,';
  CAN_SEE_PRIVATE = '(p.id = auth.uid() OR public.has_role(ARRAY[''owner'', ''admin'', ''manager'']) IS TRUE)';

function ProfileCols: string;
var
  I: Integer;
begin
  Result := '';
  for I := Low(PROFILE_FIELDS) to High(PROFILE_FIELDS) do
  begin
    if Result <> '' then
      Result := Result + ', ';
    if Pos(',' + PROFILE_FIELDS[I] + ',', PRIVATE_PROFILE_FIELDS) > 0 then
      Result := Result + 'CASE WHEN ' + CAN_SEE_PRIVATE + ' THEN p.' + PROFILE_FIELDS[I] + ' END AS ' + PROFILE_FIELDS[I]
    else
      Result := Result + 'p.' + PROFILE_FIELDS[I];
  end;
end;

function RoleIn(const ARole, AList: string): Boolean;
begin
  Result := (ARole <> '') and (Pos(',' + ARole + ',', AList) > 0);
end;

function WithId(const AParams: TArray<TFwkParam>; const AId: string): TArray<TFwkParam>;
begin
  Result := AParams;
  SetLength(Result, Length(Result) + 1);
  Result[High(Result)] := TFwkParam.Create('id', AId);
end;

{ UPDATE de uma pessoa que devolve o perfil. ASet ja vem montado; a RLS e as guardas decidem o resto. }
function UpdateSql(const ASet: string): string;
begin
  Result := 'UPDATE public.profiles AS p SET ' + ASet + ', updated_at = now() ' +
    'WHERE p.id = CAST(:id AS uuid) RETURNING ' + ReturningJson('p', PROFILE_FIELDS);
end;

procedure TTeamController.Members;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + ProfileCols + ' FROM public.profiles p WHERE ' + SAME_OFFICE + ' AND ' + IS_ACTIVE,
      'x.created_at DESC'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.UserCount;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''count'', count(*)) AS text) AS j FROM public.profiles p WHERE ' +
      SAME_OFFICE + ' AND ' + IS_ACTIVE + ' AND p.role <> ''client''', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.Archived;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    if Context.Request.QueryStringParam('basic') = '1' then
    begin
      RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
        'SELECT ' + ColumnList('p', PROFILE_BASIC_FIELDS) + ' FROM public.profiles p WHERE ' + SAME_OFFICE +
        ' AND p.is_active = false', 'x.archived_at DESC NULLS LAST'), nil));
      Exit;
    end;
    RenderOk(JsonAsUser(LCaller.UserId, rlTeamArchived, SqlList(
      'SELECT ' + ProfileCols + ' FROM public.profiles p WHERE ' + SAME_OFFICE + ' AND p.is_active = false',
      'x.archived_at DESC NULLS LAST'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.Presence;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { "Hoje" e o dia no fuso do escritorio (o front de hoje usa a meia-noite do navegador). }
    RenderOk(JsonAsUser(LCaller.UserId, rlTeamPresence, SQL_PRESENCE,
      [TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.Birthdays;
var
  LCaller: TTramoCaller;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LFull: string;
      begin
        if HasRule(ATx, rlPeopleDetails) then
          LFull := 'true'
        else
          LFull := 'false';
        LResult := QueryJson(ATx, SQL_BIRTHDAYS, [TFwkParam.Create('full', LFull)]);
      end);
    RenderOk(LResult);
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

procedure TTeamController.PrivateFields;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LIds: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LIds := BodyIdList(LBody, 'ids', 200);
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT f.id, f.valor_hora, f.phone, f.data_nascimento, f.exit_warning_enabled, f.exit_warning_interval_min ' +
      'FROM public.profile_private(CASE WHEN :ids = '''' THEN NULL ELSE CAST(string_to_array(:ids, '','') AS uuid[]) END) f', 'x.id'),
      [TFwkParam.Create('ids', LIds)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TTeamController.OfficeBirthdays;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT b.id, b.full_name, b.birth_day, b.birth_month FROM public.office_birthdays() b', 'x.full_name'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.Invite;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LEmail, LRole, LName, LOffice, LOfficeId, LInviter, LLabel, LId, LToken, LReactivate: string;
  LCreated: TJSONValue;
  LTaken: Boolean;
begin
  LBody := nil;
  LCreated := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LEmail := LowerCase(Trim(JsonStr(LBody, 'email')));
    LRole := Trim(JsonStr(LBody, 'role'));
    LName := Trim(JsonStr(LBody, 'full_name'));
    if not IsEmail(LEmail) then
      raise ETramoHttp.Create(400, 'VAL-EMAIL', Pt('E-mail inv\u00e1lido'));
    if not RoleIn(LRole, INVITE_ROLES) then
      raise ETramoHttp.Create(400, 'VAL-ROLE', Pt('Papel inv\u00e1lido para convite'));
    if Length(LName) > 200 then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Nome grande demais'));

    LOffice := '';
    LInviter := '';
    LLabel := '';
    { 1. Quem convida: a regra do servidor e os dados do e-mail (escritorio, nome de quem convida, nome do papel). }
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if not GDb.QueryOne(
          'SELECT CAST(o.id AS text) AS office_id, o.name AS office_name, coalesce(p.full_name, '''') AS inviter, ' +
          'coalesce(NULLIF(btrim(o.role_labels -> CAST(:role AS text) ->> ''singular''), ''''), '''') AS label, ' +
          'CAST(public.caller_can_manage_role(CAST(:role AS text)) AS text) AS allowed ' +
          'FROM public.profiles p JOIN public.offices o ON o.id = p.office_id WHERE p.id = auth.uid()',
          [TFwkParam.Create('role', LRole)], LRow, ATx) then
          raise ETramoHttp.Create(409, 'NO-OFFICE', Pt('Voc\u00ea n\u00e3o est\u00e1 vinculado a um escrit\u00f3rio'));
        try
          { A hierarquia do BANCO (a mesma da tela: owner convida qualquer papel, admin manager/team/member, manager
            team/member). Tem que vir ANTES da consulta de e-mail existente, senao quem nao pode convidar sondaria e-mails. }
          if not SameText(VarText(LRow['allowed']), 'true') then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para convidar este papel'));
          LOfficeId := VarText(LRow['office_id']);
          LOffice := VarText(LRow['office_name']);
          LInviter := VarText(LRow['inviter']);
          LLabel := VarText(LRow['label']);
        finally
          LRow.Free;
        end;
      end);

    { 2. Onde o e-mail ja esta (a leitura de auth.users exige o papel de servico):
      - convite pendente em qualquer escritorio, ou conta em uso (perfil ativo, ou conta sem perfil, como o convidado do
        portal): 409, ninguem mais convida;
      - arquivado NESTE escritorio, com a conta ainda valendo: o convite reativa o mesmo perfil (passo 2b);
      - arquivado em OUTRO escritorio: segue para um perfil novo aqui (id novo). No aceite a conta antiga e desativada e
        nasce outra; o perfil arquivado de la continua com o historico dele, e um escritorio nunca ve o outro. }
    LTaken := False;
    LReactivate := '';
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        { A consulta mora em app.team_invite_email_status (013): olha todos os escritorios, o que a RLS nao deixa. }
        if GDb.QueryOne(
          'SELECT s.reactivate, s.taken FROM app.team_invite_email_status(:e, CAST(:office AS uuid)) s',
          [TFwkParam.Create('e', LEmail), TFwkParam.Create('office', LOfficeId)], LRow, ATx) then
          try
            LReactivate := VarText(LRow['reactivate']);
            LTaken := SameText(VarText(LRow['taken']), 'true');
          finally
            LRow.Free;
          end;
      end);
    if LTaken then
      raise ETramoHttp.Create(409, 'TEAM-EMAIL-EXISTS', Pt('Este e-mail j\u00e1 est\u00e1 cadastrado'));

    if LLabel = '' then
      LLabel := DefaultRoleLabel(LRole);

    { 2b. Quem este escritorio arquivou volta com o mesmo perfil (mesmo id, mesmo historico) e o papel do convite. A
      policy de UPDATE, a hierarquia e o limite de usuarios do plano continuam valendo. A pessoa entra com a senha de
      sempre; o e-mail avisa. }
    if LReactivate <> '' then
    begin
      LCreated := JsonAsUserFound(LCaller.UserId, rlNone,
        UpdateSql('is_active = true, archived_at = NULL, role = :role'),
        [TFwkParam.Create('role', LRole), TFwkParam.Create('id', LReactivate)]);
      SendReactivatedMailAsync(LEmail, LOffice, LInviter, LLabel);
      RenderOk(LCreated);
      LCreated := nil;
      LBody.Free;
      Exit;
    end;

    { 3. Grava o perfil pendente como a pessoa logada: policy de INSERT, papel permitido e limite de usuarios do plano. }
    LId := NewUuid;
    LCreated := JsonAsUser(LCaller.UserId, rlNone,
      'INSERT INTO public.profiles AS p (id, email, role, full_name, office_id) ' +
      'VALUES (CAST(:id AS uuid), :email, :role, NULLIF(:name, ''''), public.get_my_office_id()) ' +
      'RETURNING ' + ReturningJson('p', PROFILE_FIELDS),
      [TFwkParam.Create('id', LId), TFwkParam.Create('email', LEmail), TFwkParam.Create('role', LRole),
       TFwkParam.Create('name', LName)]);

    { 4. O link do e-mail ("Aceitar convite"). O schema auth so e acessivel com o papel de servico. }
    LToken := '';
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      begin
        IssueInviteToken(ATx, LId, Round(GCfg.GetNumber('tramo.invite_token_ttl_s', 7 * 86400)), LToken);
      end);

    SendInviteMailAsync(LEmail, LOffice, LInviter, LLabel, LToken);
    RenderCreated(LCreated);
    LCreated := nil;
  except
    on E: Exception do
    begin
      LCreated.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure NotifyOwnershipTransfer(const AOldOwnerId, ANewOwnerId, AOldNewRole: string); forward;

procedure TTeamController.TransferOwnership;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LNewOwner, LRole, LMsg: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LNewOwner := LowerCase(Trim(JsonStr(LBody, 'new_owner_id')));
    LRole := Trim(JsonStr(LBody, 'my_new_role'));
    if not IsUuid(LNewOwner) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido'));
    if not RoleIn(LRole, TRANSFER_ROLES) then
      raise ETramoHttp.Create(400, 'VAL-ROLE', Pt('Papel inv\u00e1lido'));
    { Tudo e conferido pela funcao do banco (so o owner ativo; a outra pessoa do escritorio, ativa, com conta). }
    LResult := JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(public.transfer_ownership(CAST(:n AS uuid), :r) AS text) AS j',
      [TFwkParam.Create('n', LNewOwner), TFwkParam.Create('r', LRole)]);
    RenderOk(LResult);
    LResult := nil;
    NotifyOwnershipTransfer(LCaller.UserId, LNewOwner, LRole);
  except
    on E: Exception do
    begin
      LResult.Free;
      if (PgSqlState(E) = 'P0001') or (PgSqlState(E) = '42501') then
      begin
        { A funcao escreve a mensagem para a pessoa; sai o prefixo tecnico. }
        LMsg := PgMessage(E).Replace('transfer_ownership: ', '');
        if PgSqlState(E) = '42501' then
          RenderFail(403, 'FORBIDDEN', LMsg)
        else
          RenderFail(422, 'RULE', LMsg);
      end
      else
        RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TTeamController.Member;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { A RLS de profiles entrega a propria linha ou as do mesmo escritorio. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      SqlOne('SELECT ' + ProfileCols + ' FROM public.profiles p WHERE p.id = CAST(:id AS uuid)'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.UpdateMember;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    { Lista branca: papel, escritorio, e-mail e arquivamento tem rota propria ou nao mudam. Quem pode mudar cada campo
      de OUTRA pessoa (gestao, contato) e decidido pelo banco. }
    LSet := BuildPatch(LBody, [
      PF('full_name', pkText), PF('avatar_url', pkText), PF('phone', pkText), PF('data_nascimento', pkDate),
      PF('work_capacity', pkNumber), PF('valor_hora', pkNumber), PF('dias_trabalho', pkIntArray),
      PF('exit_warning_enabled', pkBool), PF('exit_warning_interval_min', pkNumber),
      PF('pode_corrigir_ponto', pkBool)], LParams); // Bloco 55: guard_profiles_update decide (ninguem liga o proprio)
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, UpdateSql(LSet), WithId(LParams, PathUuid('id'))));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TTeamController.RemovePending;
var
  LCaller: TTramoCaller;
  LId, LNovo: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LNovo := LowerCase(Trim(Context.Request.QueryStringParam('novo_responsavel')));
    if (LNovo <> '') and not IsUuid(LNovo) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido'));
    { Bloco 60: a funcao do banco confere quem pode (caller_can_manage_role), passa as tarefas e os itens de checklist e
      apaga o convite numa transacao so; o gatilho do Bloco 59 leva a categoria da pessoa. As recusas vem em portugues,
      com o codigo no HINT (convite_*, agenda_sem_responsavel). }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(public.excluir_convite(CAST(:id AS uuid), CAST(NULLIF(:n, '''') AS uuid)) AS text) AS j',
      [TFwkParam.Create('id', LId), TFwkParam.Create('n', LNovo)]));
  except
    on E: Exception do
      RenderRuleException(E);
  end;
end;

const
  { O nome do projeto de uma tarefa (t) com o projeto (pr) ao lado, como a janela do v1 mostra. }
  SQL_PROJETO_DA_TAREFA = 'CASE WHEN t.project_id IS NULL THEN ''Sem projeto'' ' +
    'ELSE coalesce(pr.nome_project, pr.title, ''Projeto'') END';

  { Bloco 60: o que e do convite pendente deste escritorio (sem linha = nao e convite pendente daqui: 404). A RLS vale:
    quem chama e a gestao, que le as tarefas e os itens do escritorio. }
  SQL_INVITE_LINKS =
    'SELECT CAST(jsonb_build_object(' +
    '''tarefas'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', t.id, ''nome'', t.content, ' +
    '''projeto'', ' + SQL_PROJETO_DA_TAREFA + ', ''start_date'', t.start_date, ''due_date'', t.due_date, ' +
    // a regra do Bloco 25: tarefa com datas, ou com agendamento na revisao de hoje, precisa de responsavel
    '''agendada'', (t.start_date IS NOT NULL OR t.due_date IS NOT NULL OR EXISTS (SELECT 1 FROM public.task_time_blocks b ' +
    'WHERE b.task_id = t.id AND (b.revision_number IS NULL OR b.revision_number = coalesce(t.revision_count, 0)))), ' +
    '''concluida'', coalesce(t.status = ''done'' OR t.task_status = ''done'', false)) ORDER BY t.id) ' +
    'FROM public.project_tasks t LEFT JOIN public.projects pr ON pr.id = t.project_id ' +
    'WHERE t.assignee_id = p.id AND t.office_id = p.office_id), CAST(''[]'' AS jsonb)), ' +
    '''itens'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', c.id, ''nome'', c.content, ' +
    '''tarefa'', coalesce(t.content, ''Tarefa''), ''projeto'', ' + SQL_PROJETO_DA_TAREFA + ') ORDER BY c.id) ' +
    'FROM public.task_checklists c LEFT JOIN public.project_tasks t ON t.id = c.task_id ' +
    'LEFT JOIN public.projects pr ON pr.id = t.project_id ' +
    'WHERE c.assignee_id = p.id AND c.office_id = p.office_id), CAST(''[]'' AS jsonb)), ' +
    '''horas'', (SELECT count(*) FROM public.task_time_logs l WHERE l.user_id = p.id AND l.office_id = p.office_id)' +
    ') AS text) AS j FROM public.profiles p WHERE p.id = CAST(:id AS uuid) AND ' + SAME_OFFICE + ' AND p.is_pending = true';

procedure TTeamController.InviteLinks;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, SQL_INVITE_LINKS, [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.Socios;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { Na ordem da funcao (o Titular primeiro). So os ids: nada alem do que a Equipe ja mostra. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(jsonb_build_object(''profile_id'', s.profile_id)), CAST(''[]'' AS jsonb)) AS text) AS j ' +
      'FROM public.office_socios() s', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.ChangeRole;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LRole: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LRole := Trim(JsonStr(LBody, 'role'));
    if not RoleIn(LRole, ALL_ROLES) then
      raise ETramoHttp.Create(400, 'VAL-ROLE', Pt('Papel inv\u00e1lido'));
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, UpdateSql('role = :role'),
      [TFwkParam.Create('role', LRole), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

{ "03/11/2026 as 14:20, horario de Brasilia", no fuso do escritorio (tramo.timezone). }
function WhenText(const ADay, AHour: string): string;
begin
  Result := ADay + Pt(' \u00e0s ') + AHour + ', ' + GCfg.Get('tramo.timezone_label', Pt('hor\u00e1rio de Bras\u00edlia'));
end;

function LabelOr(const ALabel, ARole: string): string;
begin
  Result := ALabel;
  if Result = '' then
    Result := DefaultRoleLabel(ARole);
end;

const
  SQL_NOW_PARTS = 'to_char(timezone(CAST(:tz AS text), now()), ''DD/MM/YYYY'') AS dia, ' +
    'to_char(timezone(CAST(:tz AS text), now()), ''HH24:MI'') AS hora';

{ Depois da transferencia: avisa quem recebeu e quem transferiu. Falha de e-mail nao desfaz nada (vai para o log). }
procedure NotifyOwnershipTransfer(const AOldOwnerId, ANewOwnerId, AOldNewRole: string);
begin
  try
    { Como quem transferiu (013: sem BYPASSRLS): a RLS deixa ler os perfis e o nome do proprio escritorio. }
    RunAsUser(GDb, AOldOwnerId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LSubject, LHtml, LOffice, LOwnerLabel, LWhen: string;
      begin
        if not GDb.QueryOne(
          'SELECT o.name AS office, ' +
          'coalesce(NULLIF(btrim(o.role_labels -> ''owner'' ->> ''singular''), ''''), '''') AS owner_label, ' +
          'coalesce(NULLIF(btrim(o.role_labels -> CAST(:r AS text) ->> ''singular''), ''''), '''') AS role_label, ' +
          'coalesce(a.full_name, '''') AS old_name, a.email AS old_email, ' +
          'coalesce(b.full_name, '''') AS new_name, b.email AS new_email, ' + SQL_NOW_PARTS + ' ' +
          'FROM public.profiles a JOIN public.offices o ON o.id = a.office_id ' +
          'JOIN public.profiles b ON b.id = CAST(:b AS uuid) WHERE a.id = CAST(:a AS uuid)',
          [TFwkParam.Create('r', AOldNewRole), TFwkParam.Create('a', AOldOwnerId), TFwkParam.Create('b', ANewOwnerId),
           TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo'))], LRow, ATx) then
          Exit;
        try
          LOffice := VarText(LRow['office']);
          LOwnerLabel := LabelOr(VarText(LRow['owner_label']), 'owner');
          LWhen := WhenText(VarText(LRow['dia']), VarText(LRow['hora']));
          LHtml := BuildOwnershipReceivedMail(LOffice, VarText(LRow['old_name']), LOwnerLabel, LWhen, LSubject);
          SendHtmlMailAsync(VarText(LRow['new_email']), LSubject, LHtml, 'ownership-received');
          LHtml := BuildOwnershipGivenMail(LOffice, VarText(LRow['new_name']), LOwnerLabel,
            LabelOr(VarText(LRow['role_label']), AOldNewRole), LWhen, LSubject);
          SendHtmlMailAsync(VarText(LRow['old_email']), LSubject, LHtml, 'ownership-given');
        finally
          LRow.Free;
        end;
      end);
  except
    on E: Exception do
      GLog.Error('Falha ao avisar a transferencia de propriedade: ' + E.ClassName + ': ' + E.Message);
  end;
end;

{ Depois de arquivar: avisa o dono do escritorio (quem arquivou, quem foi arquivado, quando). }
procedure NotifyMemberArchived(const AActorId, AMemberId: string);
begin
  try
    { Como quem arquivou (013: sem BYPASSRLS): a RLS deixa ler os perfis e o nome do proprio escritorio. }
    RunAsUser(GDb, AActorId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LSubject, LHtml, LOwner: string;
      begin
        if not GDb.QueryOne(
          'SELECT o.name AS office, coalesce(m.full_name, '''') AS m_name, m.email AS m_email, ' +
          'coalesce((SELECT a.full_name FROM public.profiles a WHERE a.id = CAST(:actor AS uuid)), '''') AS actor, ' +
          'coalesce((SELECT string_agg(w.email, '','') FROM public.profiles w WHERE w.office_id = m.office_id ' +
          'AND w.role = ''owner'' AND coalesce(w.is_active, true)), '''') AS owners, ' + SQL_NOW_PARTS + ' ' +
          'FROM public.profiles m JOIN public.offices o ON o.id = m.office_id WHERE m.id = CAST(:id AS uuid)',
          [TFwkParam.Create('actor', AActorId), TFwkParam.Create('id', AMemberId),
           TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo'))], LRow, ATx) then
          Exit;
        try
          LHtml := BuildMemberArchivedMail(VarText(LRow['office']), VarText(LRow['m_name']), VarText(LRow['m_email']),
            VarText(LRow['actor']), WhenText(VarText(LRow['dia']), VarText(LRow['hora'])), LSubject);
          for LOwner in VarText(LRow['owners']).Split([',']) do
            if Trim(LOwner) <> '' then
              SendHtmlMailAsync(Trim(LOwner), LSubject, LHtml, 'member-archived');
        finally
          LRow.Free;
        end;
      end);
  except
    on E: Exception do
      GLog.Error('Falha ao avisar o arquivamento: ' + E.ClassName + ': ' + E.Message);
  end;
end;

{ A conta de login deste perfil foi desativada (deleted_at): a pessoa passou para outro escritorio com conta nova. }
function AccountRetired(const AProfileId: string): Boolean;
var
  LRetired: Boolean;
begin
  LRetired := False;
  RunAsAdmin(GDb,
    procedure(const ATx: IFwkTransaction)
    var
      LRow: TFwkRow;
    begin
      if GDb.QueryOne('SELECT 1 AS x FROM auth.users WHERE id = CAST(:id AS uuid) AND deleted_at IS NOT NULL',
        [TFwkParam.Create('id', AProfileId)], LRow, ATx) then
      begin
        LRow.Free;
        LRetired := True;
      end;
    end);
  Result := LRetired;
end;

procedure TTeamController.SetActive(const AActive: Boolean);
var
  LCaller: TTramoCaller;
  LId, LSet: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    { A conta antiga de quem aceitou convite de outro escritorio foi desativada no aceite: o perfil arquivado daqui fica
      so como historico e nao volta (nao teria como entrar). }
    if AActive and AccountRetired(LId) then
      raise ETramoHttp.Create(409, 'TEAM-ACCOUNT-RETIRED',
        Pt('Esta pessoa n\u00e3o pode ser reativada: o e-mail dela passou a ser usado por outra conta do Tramo. ' +
        'O hist\u00f3rico dela continua aqui.'));
    if AActive then
      LSet := 'is_active = true, archived_at = NULL'
    else
      LSet := 'is_active = false, archived_at = now()';
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, UpdateSql(LSet), [TFwkParam.Create('id', LId)]));
    if not AActive then
    begin
      NotifyMemberArchived(LCaller.UserId, LId);
      { Arquivado perde as sessoes na hora; a conta ja e recusada a cada requisicao, isto fecha os refresh tokens. }
      try
        GAuth.LogoutAll(LId);
      except
        on E: Exception do
          GLog.Error('Falha ao encerrar sessoes de conta arquivada: ' + E.Message);
      end;
    end;
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTeamController.Archive;
begin
  SetActive(False);
end;

procedure TTeamController.Reactivate;
begin
  SetActive(True);
end;

procedure TTeamController.RoleChanges;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { A policy de profile_role_changes: owner/admin/manager do escritorio, ou a propria pessoa. changed_by pode apontar
      para uma conta que nao esta mais no escritorio: o nome sai "Usuario removido". }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT c.id, c.old_role, c.new_role, c.created_at, CASE WHEN c.changed_by IS NULL THEN NULL ' +
      'WHEN pr.id IS NULL THEN CAST(:removed AS text) ELSE coalesce(pr.full_name, ''Sem nome'') END AS changed_by_name ' +
      'FROM public.profile_role_changes c LEFT JOIN public.profiles pr ON pr.id = c.changed_by ' +
      'WHERE c.target_user_id = CAST(:id AS uuid) ORDER BY c.created_at DESC LIMIT CAST(:lim AS integer)',
      'x.created_at DESC'),
      [TFwkParam.Create('removed', Pt('Usu\u00e1rio removido')), TFwkParam.Create('id', PathUuid('id')),
       TFwkParam.Create('lim', QueryInt('limit', 5, 1, 50))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
