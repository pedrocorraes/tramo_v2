unit TramoGuestControllerU;

// Convidados do portal (cliente e construtor): o convite, o aceite, a gestao pelo escritorio e as leituras do portal.
// Cobre projectGuestService do front (get_invite_details, claim_invite, project_guest_authors fica em TramoConstructionControllerU).
//
// ACEITE DO CONVITE (decisao D5, aprovada pelo usuario: "retornar uma mensagem clara caso a regra nao for atendida"). Quem recusa o aceite devolve
// sempre um CODIGO estavel e uma mensagem escrita para a pessoa:
//   INVITE-NOT-FOUND 404     o link nao existe
//   INVITE-REVOKED   403     o escritorio cancelou o convite
//   INVITE-USED      409     outra conta ja aceitou
//   INVITE-EXPIRED   410     passou do prazo (14 dias); a mensagem traz a data
//   INVITE-EMAIL-UNVERIFIED 403   a conta ainda nao confirmou o e-mail
//   INVITE-EMAIL-MISMATCH   403   a conta logada tem outro e-mail que o do convite; a mensagem diz os dois
//   INVITE-INTERNAL  403     a conta ja e da equipe de um escritorio (uma pessoa so tem um perfil)
// e, vindos do banco na hora de convidar ou reativar: GUEST-LIMIT (limite de convidados por projeto), OFFICE-READ-ONLY (escritorio so leitura),
// PLAN-FEATURE (o plano nao inclui o portal), GUEST-DUPLICATE (o e-mail ja tem convite neste projeto).
// O que ja era do banco continua do banco: claim_invite confere e-mail e prazo e ativa numa instrucao so; o gatilho fn_guard_project_guest_plan
// trava (advisory lock) a contagem de convidados do projeto, entao dois convites ao mesmo tempo nao passam do limite.
//
// QUEM GERENCIA: a UI so mostra "Convidados" para owner/admin/manager (canManageGuests); o banco deixa QUALQUER pessoa do escritorio ler e
// gravar project_guests (policy "Team members can manage project guests"), inclusive ler o invite_token de quem ainda nao aceitou. A API fecha
// (rlGuestsManage): so manager+ lista, convida, revoga e reativa; o escritorio do convite vem do servidor e o projeto TEM de ser do escritorio
// (o banco nao confere: sem isso um gerente poderia convidar para um projeto de outro escritorio).

interface

uses
  System.SysUtils,
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  TGuestController = class(TTramoController)
  protected
    // Como RenderException, mas as guardas de convite do banco (limite, plano, somente leitura, expirou, outro e-mail) ganham codigo estavel
    procedure RenderGuestException(const E: Exception);
  end;

  [MVCPath('/api/v1/invites')]
  TInvitesController = class(TGuestController)
  private
    function InviteToken: string;
  public
    // GET (publico, o token e a credencial) -> o que a pagina do convite mostra. Convite pendente: guest_name, guest_email, project_name,
    // office_name, access_level, status, expires_at, is_expired. Ja aceito: so status 'active' e os nomes. Cancelado: 410. Nao existe: 404.
    // Nao devolve id do escritorio nem do projeto (o get_invite_details devolvia a anonimos).
    [MVCPath('/($token)')]
    [MVCHTTPMethod([httpGET])]
    procedure Details;

    // POST (logado) -> { claimed, already_claimed, access_level, project, office }. As regras do D5 acima.
    [MVCPath('/($token)/claim')]
    [MVCHTTPMethod([httpPOST])]
    procedure Claim;
  end;

  [MVCPath('/api/v1/project-guests')]
  TProjectGuestsController = class(TGuestController)
  public
    // GET ?project_id= -> convidados do projeto (todos os status), com invite_token e is_expired (owner/admin/manager)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListGuests;

    // POST { project_id, email, name, access_level: client | builder } -> 201 + convidado (com invite_token). O link e /invite/<token>.
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure Invite;

    // POST -> convidado com status 'revoked' (o acesso acaba na hora)
    [MVCPath('/($id)/revoke')]
    [MVCHTTPMethod([httpPOST])]
    procedure Revoke;

    // POST -> volta a 'active' (quem ja aceitou) ou a 'pending' com mais 14 dias; respeita o limite do projeto
    [MVCPath('/($id)/reactivate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Reactivate;
  end;

  // O que o portal do convidado le sobre ele mesmo: a pessoa vem do token, nunca da URL
  [MVCPath('/api/v1/guest')]
  TGuestPortalController = class(TGuestController)
  public
    // GET -> o acesso ativo mais recente da pessoa (project_guests, sem o link) ou null
    [MVCPath('/me')]
    [MVCHTTPMethod([httpGET])]
    procedure MyAccess;

    // GET -> projetos em que a pessoa e convidada ativa: { id, project_id, office_id, access_level, project_name, office_name, office_logo_url, primary_color }
    [MVCPath('/projects')]
    [MVCHTTPMethod([httpGET])]
    procedure Projects;

    // GET -> o mesmo para um projeto, ou null se a pessoa nao tem acesso ativo a ele
    [MVCPath('/projects/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure Project;

    // GET -> { meetings, briefings } da aba Documentos (a RLS entrega so ao convidado cliente; ao construtor, listas vazias). O briefing
    // copiado traz continued_from_project_name (Bloco 57: "Continuacao do briefing de [nome]", so o nome, sem link)
    [MVCPath('/projects/($id)/documents')]
    [MVCHTTPMethod([httpGET])]
    procedure Documents;

    // GET -> { id, template_name, created_at, updated_at, status, data, visibility }: um briefing do projeto para a leitura
    //   do cliente no portal (Item 300 do v1; a RLS entrega so ao convidado cliente ativo). 404 se nao le.
    [MVCPath('/projects/($id)/briefings/($briefingId)')]
    [MVCHTTPMethod([httpGET])]
    procedure Briefing;
  end;

implementation

uses
  System.JSON,
  Fwk.Database,
  TramoAccountU,
  TramoDbU,
  TramoFinanceCoreU,
  TramoGlobalsU,
  TramoPermissionsU,
  TramoQueryU,
  TramoUtilU;

const
  MSG_NOT_FOUND = 'Convite n\u00e3o encontrado. Confira o link ou pe\u00e7a um novo convite ao escrit\u00f3rio.';
  MSG_REVOKED = 'Este convite foi cancelado pelo escrit\u00f3rio. Pe\u00e7a um novo convite.';
  MSG_USED = 'Este convite j\u00e1 foi aceito por outra conta.';
  MSG_EXPIRED = 'Este convite expirou em %s. Pe\u00e7a um novo convite ao escrit\u00f3rio.';
  MSG_UNVERIFIED = 'Confirme o seu e-mail antes de aceitar o convite: abra o link que enviamos para %s.';
  MSG_MISMATCH = 'Este convite foi enviado para %s, mas voc\u00ea est\u00e1 conectado como %s. Entre com a conta do e-mail convidado.';
  MSG_INTERNAL = 'Esta conta j\u00e1 pertence \u00e0 equipe de um escrit\u00f3rio e n\u00e3o pode ser convidada para o portal. Pe\u00e7a ao escrit\u00f3rio um convite para outro e-mail.';
  MSG_DUPLICATE = 'Este e-mail j\u00e1 tem um convite neste projeto (pendente, ativo ou revogado). Se foi revogado, use "Reativar" na lista.';
  MSG_DUPLICATE_REVOKED = 'Este e-mail j\u00e1 foi convidado para este projeto e o convite est\u00e1 revogado. Use "Reativar" na lista.';
  MSG_IS_TEAM = 'Este e-mail pertence a uma pessoa da equipe do escrit\u00f3rio. Convide outro e-mail para o portal.';
  MSG_NO_PERMISSION = 'Somente owner, admin e manager gerenciam os convidados do portal.';
  MSG_GUEST_NOT_FOUND = 'Convite n\u00e3o encontrado.';
  MSG_NOT_REVOKED = 'Este convite n\u00e3o est\u00e1 revogado.';
  MSG_PROJECT_NOT_FOUND = 'Projeto n\u00e3o encontrado.';

  GUEST_COLUMNS =
    'g.id, g.office_id, g.project_id, g.email, g.name, g.access_level, g.status, g.invite_token, g.user_id, g.invited_by, ' +
    'g.created_at, g.updated_at, g.expires_at';

  // a linha como JSON, com is_expired (pendente que passou do prazo)
  GUEST_RETURNING =
    'RETURNING CAST(to_jsonb(g) || jsonb_build_object(''is_expired'', (g.status = ''pending'' AND g.expires_at IS NOT NULL ' +
    'AND g.expires_at < now())) AS text) AS j';

  // O convite pelo token, lido SEM a RLS: o convite pendente e invisivel a quem ainda nao e dono dele (as policies so mostram o convite a
  // quem e do escritorio ou ja o aceitou), e e justamente essa pessoa que vai aceitar. O banco resolve isso com funcoes DEFINER; aqui e uma
  // leitura de UMA linha pelo token (122 bits), so para explicar a recusa com clareza. Quem decide o aceite continua sendo o claim_invite.
  // A consulta mora em app.portal_invite (013): sem BYPASSRLS, o tramo_app sem identidade nao le project_guests.
  SQL_INVITE =
    'SELECT i.id, i.project_id, i.office_id, i.email, i.name, i.level, i.status, i.user_id, i.project_name, ' +
    'i.office_name, i.expires_at, i.expired, i.expires_br FROM app.portal_invite(CAST(:t AS uuid), CAST(:tz AS text)) i';

type
  TInviteInfo = record
    Id, ProjectId, OfficeId, Email, Name, Level, Status, UserId, ProjectName, OfficeName, ExpiresAt, ExpiresBr: string;
    Expired: Boolean;
  end;

function FindInvite(const AToken: string; out AInfo: TInviteInfo): Boolean;
var
  LRow: TFwkRow;
begin
  AInfo := Default(TInviteInfo);
  Result := GDb.QueryOne(SQL_INVITE, [TFwkParam.Create('t', AToken), TzParam], LRow);
  if not Result then
    Exit;
  try
    AInfo.Id := VarText(LRow['id']);
    AInfo.ProjectId := VarText(LRow['project_id']);
    AInfo.OfficeId := VarText(LRow['office_id']);
    AInfo.Email := VarText(LRow['email']);
    AInfo.Name := VarText(LRow['name']);
    AInfo.Level := VarText(LRow['level']);
    AInfo.Status := VarText(LRow['status']);
    AInfo.UserId := VarText(LRow['user_id']);
    AInfo.ProjectName := VarText(LRow['project_name']);
    AInfo.OfficeName := VarText(LRow['office_name']);
    AInfo.ExpiresAt := VarText(LRow['expires_at']);
    AInfo.ExpiresBr := VarText(LRow['expires_br']);
    AInfo.Expired := SameText(VarText(LRow['expired']), 'true');
  finally
    LRow.Free;
  end;
end;

{ A conta ja e da equipe de algum escritorio? (perfil com escritorio, a mesma regra com que o front separa equipe de convidado) }
function HasTeamProfile(const AUserId: string): Boolean;
var
  LFound: Boolean;
begin
  { Como a propria pessoa (013: sem BYPASSRLS): a profiles_select deixa cada um ler o proprio perfil. }
  LFound := False;
  RunAsUser(GDb, AUserId,
    procedure(const ATx: IFwkTransaction)
    var
      LRow: TFwkRow;
    begin
      LFound := GDb.QueryOne('SELECT 1 AS x FROM public.profiles p WHERE p.id = CAST(:id AS uuid) AND p.office_id IS NOT NULL',
        [TFwkParam.Create('id', AUserId)], LRow, ATx);
      if LFound then
        LRow.Free;
    end);
  Result := LFound;
end;

{ Levanta a recusa certa (codigo e mensagem) se o convite nao puder ser aceito por esta conta. True = a propria conta ja o aceitou antes. }
function ExplainInvite(const AInfo: TInviteInfo; const ACallerId: string): Boolean;
begin
  Result := False;
  if AInfo.Status = 'revoked' then
    raise ETramoHttp.Create(403, 'INVITE-REVOKED', Pt(MSG_REVOKED));
  if AInfo.Status = 'active' then
  begin
    if SameText(AInfo.UserId, ACallerId) then
      Exit(True);
    raise ETramoHttp.Create(409, 'INVITE-USED', Pt(MSG_USED));
  end;
  if AInfo.Expired then
    raise ETramoHttp.Create(410, 'INVITE-EXPIRED', Format(Pt(MSG_EXPIRED), [AInfo.ExpiresBr]));
end;

function InvitePublicJson(const AInfo: TInviteInfo): TJSONObject;
begin
  Result := TJSONObject.Create;
  Result.AddPair('project_name', AInfo.ProjectName);
  Result.AddPair('office_name', AInfo.OfficeName);
  Result.AddPair('access_level', AInfo.Level);
  Result.AddPair('status', AInfo.Status);
  if AInfo.Status = 'pending' then
  begin
    Result.AddPair('guest_name', AInfo.Name);
    Result.AddPair('guest_email', AInfo.Email);
    if AInfo.ExpiresAt = '' then
      Result.AddPair('expires_at', TJSONNull.Create)
    else
      Result.AddPair('expires_at', AInfo.ExpiresAt);
    Result.AddPair('is_expired', TJSONBool.Create(AInfo.Expired));
  end;
end;

function ClaimedJson(const AInfo: TInviteInfo; const AAlready: Boolean): TJSONObject;
begin
  Result := TJSONObject.Create;
  Result.AddPair('claimed', TJSONBool.Create(True));
  Result.AddPair('already_claimed', TJSONBool.Create(AAlready));
  Result.AddPair('access_level', AInfo.Level);
  Result.AddPair('project', TJSONObject.Create.AddPair('id', AInfo.ProjectId).AddPair('name', AInfo.ProjectName));
  Result.AddPair('office', TJSONObject.Create.AddPair('name', AInfo.OfficeName));
end;

procedure RequireGuestsManage(const ATx: IFwkTransaction);
begin
  if not HasRule(ATx, rlGuestsManage) then
    raise ETramoHttp.Create(403, 'GUESTS-NO-PERMISSION', Pt(MSG_NO_PERMISSION));
end;

{ ---------- base ---------- }

procedure TGuestController.RenderGuestException(const E: Exception);
var
  LState, LMsg: string;
begin
  LState := PgSqlState(E);
  if LState = 'P0001' then
  begin
    { RAISE EXCEPTION das guardas do banco: a mensagem ja e escrita para a pessoa; aqui so ganha um codigo estavel. }
    LMsg := PgMessage(E);
    if Pos(Pt('atingiu o limite'), LMsg) > 0 then
      RenderFail(409, 'GUEST-LIMIT', LMsg)
    else if Pos('somente leitura', LMsg) > 0 then
      RenderFail(403, 'OFFICE-READ-ONLY', LMsg)
    else if Pos(Pt('n\u00e3o inclui'), LMsg) > 0 then
      RenderFail(403, 'PLAN-FEATURE', LMsg)
    else if Pos('expirou', LMsg) > 0 then
      RenderFail(410, 'INVITE-EXPIRED', LMsg)
    else if Pos('foi enviado para', LMsg) > 0 then
      RenderFail(403, 'INVITE-EMAIL-MISMATCH', LMsg)
    else
      RenderFail(422, 'RULE', LMsg);
  end
  else if LState = '23505' then
    RenderFail(409, 'GUEST-DUPLICATE', Pt(MSG_DUPLICATE))
  else
    RenderException(E);
end;

{ ---------- convite (publico e aceite) ---------- }

function TInvitesController.InviteToken: string;
begin
  Result := LowerCase(Trim(Context.Request.Params['token']));
  if not IsUuid(Result) then
    raise ETramoHttp.Create(404, 'INVITE-NOT-FOUND', Pt(MSG_NOT_FOUND));
end;

procedure TInvitesController.Details;
var
  LInfo: TInviteInfo;
begin
  try
    if not FindInvite(InviteToken, LInfo) then
      raise ETramoHttp.Create(404, 'INVITE-NOT-FOUND', Pt(MSG_NOT_FOUND));
    if LInfo.Status = 'revoked' then
      raise ETramoHttp.Create(410, 'INVITE-REVOKED', Pt(MSG_REVOKED));
    RenderOk(InvitePublicJson(LInfo));
  except
    on E: Exception do
      RenderGuestException(E);
  end;
end;

procedure TInvitesController.Claim;
var
  LCaller: TTramoCaller;
  LToken: string;
  LInfo: TInviteInfo;
  LAccount: TTramoAccount;
  LAlready, LClaimed: Boolean;
begin
  try
    LCaller := Authenticate;
    LToken := InviteToken;
    if not FindInvite(LToken, LInfo) then
      raise ETramoHttp.Create(404, 'INVITE-NOT-FOUND', Pt(MSG_NOT_FOUND));
    LAlready := ExplainInvite(LInfo, LCaller.UserId);
    if not LAlready then
    begin
      if not FindAccountById(LCaller.UserId, LAccount) then
        raise ETramoHttp.Create(401, 'AUTH-001', Pt('Sess\u00e3o inv\u00e1lida'));
      { e-mail verificado: sem isso, quem so digitou o e-mail do convidado no cadastro tomaria o convite }
      if not LAccount.Confirmed then
        raise ETramoHttp.Create(403, 'INVITE-EMAIL-UNVERIFIED', Format(Pt(MSG_UNVERIFIED), [LAccount.Email]));
      if not SameText(Trim(LAccount.Email), Trim(LInfo.Email)) then
        raise ETramoHttp.Create(403, 'INVITE-EMAIL-MISMATCH', Format(Pt(MSG_MISMATCH), [LInfo.Email, LAccount.Email]));
      if HasTeamProfile(LCaller.UserId) then
        raise ETramoHttp.Create(403, 'INVITE-INTERNAL', Pt(MSG_INTERNAL));
      { quem decide e o banco: claim_invite ativa o convite so se ele ainda esta pendente, sem dono, no prazo e com o mesmo e-mail }
      LClaimed := False;
      RunAsUser(GDb, LCaller.UserId,
        procedure(const ATx: IFwkTransaction)
        var
          LRow: TFwkRow;
        begin
          if GDb.QueryOne('SELECT CAST(public.claim_invite(CAST(:t AS uuid)) AS text) AS ok', [TFwkParam.Create('t', LToken)], LRow, ATx) then
            try
              LClaimed := SameText(VarText(LRow['ok']), 'true');
            finally
              LRow.Free;
            end;
        end);
      if not LClaimed then
      begin
        { alguem foi mais rapido (ou o escritorio revogou) entre a conferencia e o aceite: explica o que aconteceu agora }
        if not FindInvite(LToken, LInfo) then
          raise ETramoHttp.Create(404, 'INVITE-NOT-FOUND', Pt(MSG_NOT_FOUND));
        LAlready := ExplainInvite(LInfo, LCaller.UserId);
        if not LAlready then
          raise ETramoHttp.Create(409, 'INVITE-USED', Pt(MSG_USED));
      end;
    end;
    RenderOk(ClaimedJson(LInfo, LAlready));
  except
    on E: Exception do
      RenderGuestException(E);
  end;
end;

{ ---------- gestao pelo escritorio ---------- }

procedure TProjectGuestsController.ListGuests;
var
  LCaller: TTramoCaller;
  LProject: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LProject := QueryUuid('project_id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireGuestsManage(ATx);
        LResult := QueryJson(ATx, SqlList('SELECT ' + GUEST_COLUMNS + ', (g.status = ''pending'' AND g.expires_at IS NOT NULL ' +
          'AND g.expires_at < now()) AS is_expired FROM public.project_guests g WHERE g.project_id = CAST(:p AS uuid) ' +
          'AND g.office_id = ' + MY_OFFICE, 'x.created_at DESC, x.id'), [TFwkParam.Create('p', LProject)]);
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderGuestException(E);
    end;
  end;
end;

procedure TProjectGuestsController.Invite;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject, LEmail, LName, LLevel: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['project_id', 'email', 'name', 'access_level']);
    LProject := BodyUuid(LBody, 'project_id');
    if LProject = '' then
      raise ETramoHttp.Create(400, 'VAL-PROJECT', Pt('Informe o projeto do convite (project_id)'));
    LEmail := LowerCase(Trim(JsonStr(LBody, 'email')));
    if not IsEmail(LEmail) then
      raise ETramoHttp.Create(400, 'VAL-EMAIL', Pt('Informe um e-mail v\u00e1lido para o convidado'));
    LName := Trim(JsonStr(LBody, 'name'));
    if (LName = '') or (Length(LName) > 200) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Informe o nome do convidado (at\u00e9 200 caracteres)'));
    LLevel := Trim(JsonStr(LBody, 'access_level'));
    if (LLevel <> 'client') and (LLevel <> 'builder') then
      raise ETramoHttp.Create(400, 'VAL-LEVEL', Pt('O tipo do convidado deve ser client (Cliente) ou builder (Construtor)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LStatus: string;
      begin
        RequireGuestsManage(ATx);
        { o banco so confere o escritorio do convite, nao o do projeto: aqui o projeto TEM de ser do escritorio }
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.projects p WHERE p.id = CAST(:p AS uuid) AND p.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('p', LProject)]) then
          raise ETramoHttp.Create(404, 'PROJECT-NOT-FOUND', Pt(MSG_PROJECT_NOT_FOUND));
        if RowExists(ATx, 'SELECT 1 AS x FROM public.profiles pr WHERE lower(pr.email) = :e AND pr.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('e', LEmail)]) then
          raise ETramoHttp.Create(409, 'GUEST-IS-TEAM', Pt(MSG_IS_TEAM));
        if GDb.QueryOne('SELECT g.status AS s FROM public.project_guests g WHERE g.project_id = CAST(:p AS uuid) AND lower(g.email) = :e',
          [TFwkParam.Create('p', LProject), TFwkParam.Create('e', LEmail)], LRow, ATx) then
        begin
          try
            LStatus := VarText(LRow['s']);
          finally
            LRow.Free;
          end;
          if LStatus = 'revoked' then
            raise ETramoHttp.Create(409, 'GUEST-DUPLICATE', Pt(MSG_DUPLICATE_REVOKED));
          raise ETramoHttp.Create(409, 'GUEST-DUPLICATE', Pt(MSG_DUPLICATE));
        end;
        LResult := QueryJson(ATx, 'INSERT INTO public.project_guests AS g (project_id, office_id, email, name, access_level, invited_by) ' +
          'VALUES (CAST(:p AS uuid), ' + MY_OFFICE + ', :e, :n, :l, auth.uid()) ' + GUEST_RETURNING,
          [TFwkParam.Create('p', LProject), TFwkParam.Create('e', LEmail), TFwkParam.Create('n', LName), TFwkParam.Create('l', LLevel)]);
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderGuestException(E);
    end;
  end;
  LBody.Free;
end;

procedure TProjectGuestsController.Revoke;
var
  LCaller: TTramoCaller;
  LId: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireGuestsManage(ATx);
        LResult := QueryJson(ATx, 'UPDATE public.project_guests AS g SET status = ''revoked'', updated_at = now() WHERE g.id = CAST(:id AS uuid) ' +
          'AND g.office_id = ' + MY_OFFICE + ' ' + GUEST_RETURNING, [TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(404, 'GUEST-NOT-FOUND', Pt(MSG_GUEST_NOT_FOUND));
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderGuestException(E);
    end;
  end;
end;

procedure TProjectGuestsController.Reactivate;
var
  LCaller: TTramoCaller;
  LId: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LStatus: string;
      begin
        RequireGuestsManage(ATx);
        if not GDb.QueryOne('SELECT g.status AS s FROM public.project_guests g WHERE g.id = CAST(:id AS uuid) AND g.office_id = ' + MY_OFFICE +
          ' FOR UPDATE', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'GUEST-NOT-FOUND', Pt(MSG_GUEST_NOT_FOUND));
        try
          LStatus := VarText(LRow['s']);
        finally
          LRow.Free;
        end;
        if LStatus <> 'revoked' then
          raise ETramoHttp.Create(409, 'GUEST-NOT-REVOKED', Pt(MSG_NOT_REVOKED));
        { quem ja aceitou volta a ativo; quem nao aceitou volta a pendente com mais 14 dias (o link antigo volta a valer).
          O gatilho do banco confere o limite do tipo de convidado de novo (a linha sai de 'revoked'). }
        LResult := QueryJson(ATx, 'UPDATE public.project_guests AS g SET status = CASE WHEN g.user_id IS NULL THEN ''pending'' ELSE ''active'' END, ' +
          'expires_at = CASE WHEN g.user_id IS NULL THEN now() + interval ''14 days'' ELSE g.expires_at END, updated_at = now() ' +
          'WHERE g.id = CAST(:id AS uuid) ' + GUEST_RETURNING, [TFwkParam.Create('id', LId)]);
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderGuestException(E);
    end;
  end;
end;

{ ---------- portal do convidado ---------- }

const
  // O convite ativo com o projeto e o escritorio. O projeto tem de ser do escritorio do convite (o banco nao garante: sem FK entre os dois).
  PORTAL_COLUMNS =
    'g.id, p.id AS project_id, g.office_id, g.access_level, ' +
    'coalesce(NULLIF(p.title, ''''), NULLIF(p.nome_project, ''''), CAST(:fb AS text)) AS project_name, ' +
    'coalesce(NULLIF(o.name, ''''), CAST(:fo AS text)) AS office_name, o.logo_url AS office_logo_url, o.primary_color AS primary_color';
  PORTAL_FROM =
    'FROM public.project_guests g JOIN public.projects p ON p.id = g.project_id AND p.office_id = g.office_id ' +
    'JOIN public.offices o ON o.id = g.office_id WHERE g.user_id = auth.uid() AND g.status = ''active''';

function PortalParams: TArray<TFwkParam>;
begin
  SetLength(Result, 2);
  Result[0] := TFwkParam.Create('fb', Pt('Projeto sem nome'));
  Result[1] := TFwkParam.Create('fo', Pt('Escrit\u00f3rio'));
end;

procedure TGuestPortalController.MyAccess;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlOne('SELECT g.id, g.office_id, g.project_id, g.email, g.name, g.access_level, g.status, ' +
      'g.user_id, g.invited_by, g.created_at, g.updated_at, g.expires_at FROM public.project_guests g WHERE g.user_id = auth.uid() ' +
      'AND g.status = ''active'' ORDER BY g.created_at DESC, g.id LIMIT 1'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TGuestPortalController.Projects;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      SqlList('SELECT ' + PORTAL_COLUMNS + ', g.created_at ' + PORTAL_FROM, 'x.created_at DESC, x.id'), PortalParams));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TGuestPortalController.Project;
var
  LCaller: TTramoCaller;
  LParams: TArray<TFwkParam>;
begin
  try
    LCaller := Authenticate;
    LParams := PortalParams;
    SetLength(LParams, 3);
    LParams[2] := TFwkParam.Create('id', PathUuid('id'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlOne('SELECT ' + PORTAL_COLUMNS + ' ' + PORTAL_FROM +
      ' AND g.project_id = CAST(:id AS uuid) ORDER BY g.created_at DESC, g.id LIMIT 1'), LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TGuestPortalController.Briefing;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, SqlOne(
      'SELECT b.id, b.template_name, b.created_at, b.updated_at, b.status, b.data, b.visibility FROM public.briefings b ' +
      'WHERE b.id = CAST(:b AS uuid) AND b.project_id = CAST(:id AS uuid)'),
      [TFwkParam.Create('b', PathUuid('briefingId')), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TGuestPortalController.Documents;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(' +
      '''meetings'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', m.id, ''title'', m.title, ''date'', m.date, ''content'', m.content) ' +
      'ORDER BY m.date DESC, m.id) FROM public.project_meetings m WHERE m.project_id = CAST(:id AS uuid)), CAST(''[]'' AS jsonb)), ' +
      '''briefings'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', b.id, ''template_name'', b.template_name, ''created_at'', b.created_at, ''continued_from_project_name'', b.continued_from_project_name) ' +
      'ORDER BY b.created_at DESC, b.id) FROM public.briefings b WHERE b.project_id = CAST(:id AS uuid)), CAST(''[]'' AS jsonb))) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
