unit TramoMeControllerU;

// Quem sou eu: perfil, escritorio e plano de quem esta logado. Primeira rota que roda DENTRO de RunAsUser, ou seja,
// com SET LOCAL ROLE authenticated e o claim do usuario: o perfil e o escritorio vem pela RLS, e o plano pela funcao
// get_office_plan do banco (a mesma que o front usa hoje).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1')]
  TMeController = class(TTramoController)
  public
    // GET -> user (id, email, full_name, role, office_id, avatar_url, is_active) e office (id, name, logo_url, ...).
    // user.role e null para quem nao tem perfil (convidado do portal).
    [MVCPath('/me')]
    [MVCHTTPMethod([httpGET])]
    procedure Me;

    // GET -> plano efetivo do escritorio (get_office_plan): plano, situacao, datas, funcoes e limites.
    // ?office_id= : o plano de OUTRO escritorio, para o convidado do portal (a funcao do banco responde so ao escritorio da pessoa ou a
    // escritorio de um projeto em que ela e convidada ativa; senao null)
    [MVCPath('/me/plan')]
    [MVCHTTPMethod([httpGET])]
    procedure Plan;

    // GET -> como o BANCO enxerga esta requisicao (db_user, db_uid, db_role, office_id). So devolve a identidade de
    // quem pergunta. Serve de prova de que SET LOCAL ROLE e o claim chegaram, e de ajuda para depurar permissoes.
    [MVCPath('/me/session')]
    [MVCHTTPMethod([httpGET])]
    procedure Session;

    // PUT com current_password e new_password -> 200 + sessao nova. Confere a senha atual, derruba as outras sessoes.
    [MVCPath('/me/password')]
    [MVCHTTPMethod([httpPUT])]
    procedure ChangePassword;

    // GET -> o bloco de preferencias da pessoa (secao calendar, daily, appearance...). Sem registro = {}.
    // O usuario e o escritorio vem do token: nao existe "preferencias de outra pessoa".
    [MVCPath('/me/preferences/($section)')]
    [MVCHTTPMethod([httpGET])]
    procedure Preferences;

    // PATCH com um objeto -> mescla na secao (chaves novas entram, as enviadas substituem) numa instrucao so, sem a
    // corrida de "ler, mesclar e gravar" do front de hoje. Devolve a secao resultante.
    [MVCPath('/me/preferences/($section)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdatePreferences;

    // GET -> ordem das tarefas na Central de Tarefas ({} se nunca salvou)
    [MVCPath('/me/task-center-order')]
    [MVCHTTPMethod([httpGET])]
    procedure TaskCenterOrder;

    // PUT com um objeto -> salva a ordem
    [MVCPath('/me/task-center-order')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetTaskCenterOrder;

    // GET -> ids dos projetos em que a pessoa esta na equipe autorizada ("Add Equipe"); lista de uuid
    [MVCPath('/me/team-projects')]
    [MVCHTTPMethod([httpGET])]
    procedure TeamProjects;

    // GET -> { enabled, interval_min } do aviso ao sair (padrao: ligado, 30 min)
    [MVCPath('/me/exit-warning')]
    [MVCHTTPMethod([httpGET])]
    procedure ExitWarning;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Auth,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoAuthFlowsU,
  TramoPermissionsU,
  TramoQueryU,
  TramoUtilU;

const
  MAX_PREF_PATCH = 16384;     // bytes de uma gravacao de preferencias
  MAX_PREF_DOC = 65536;       // bytes do documento inteiro da pessoa
  MAX_TASK_ORDER = 262144;    // bytes da ordem da Central de Tarefas

{ Nome de secao: letra e ate 32 letras, numeros ou _ (aceita secoes novas do front, como a de horas a conferir). }
function IsSectionName(const AText: string): Boolean;
var
  I: Integer;
begin
  Result := (AText <> '') and (Length(AText) <= 32) and CharInSet(AText[1], ['A'..'Z', 'a'..'z']);
  if Result then
    for I := 2 to Length(AText) do
      if not CharInSet(AText[I], ['A'..'Z', 'a'..'z', '0'..'9', '_']) then
        Exit(False);
end;

{ NULL do banco vira null no JSON; o resto vira texto. }
function JsonOf(const AValue: Variant): TJSONValue;
var
  LText: string;
begin
  LText := VarText(AValue);
  if LText = '' then
    Result := TJSONNull.Create
  else
    Result := TJSONString.Create(LText);
end;

procedure TMeController.Me;
var
  LCaller: TTramoCaller;
  LUser, LOffice, LData: TJSONObject;
begin
  LUser := nil;
  LOffice := nil;
  LData := nil;
  try
    LCaller := Authenticate;
    LUser := TJSONObject.Create;
    LUser.AddPair('id', LCaller.UserId);
    LUser.AddPair('email', LCaller.Email);

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        { A RLS de profiles/offices decide o que esta pessoa enxerga; aqui so se pergunta "a minha linha". }
        if GDb.QueryOne(
          'SELECT p.full_name AS full_name, p.role AS role, CAST(p.office_id AS text) AS office_id, ' +
          'p.avatar_url AS avatar_url, CAST(p.is_active AS text) AS is_active ' +
          'FROM public.profiles p WHERE p.id = auth.uid()', nil, LRow, ATx) then
          try
            LUser.AddPair('full_name', JsonOf(LRow['full_name']));
            LUser.AddPair('role', JsonOf(LRow['role']));
            LUser.AddPair('office_id', JsonOf(LRow['office_id']));
            LUser.AddPair('avatar_url', JsonOf(LRow['avatar_url']));
            LUser.AddPair('is_active', TJSONBool.Create(SameText(VarText(LRow['is_active']), 'true')));
          finally
            LRow.Free;
          end
        else
        begin
          LUser.AddPair('full_name', TJSONNull.Create);
          LUser.AddPair('role', TJSONNull.Create);
          LUser.AddPair('office_id', TJSONNull.Create);
          LUser.AddPair('avatar_url', TJSONNull.Create);
          LUser.AddPair('is_active', TJSONBool.Create(True));
        end;

        if GDb.QueryOne(
          'SELECT CAST(o.id AS text) AS id, o.name AS name, o.logo_url AS logo_url, o.primary_color AS primary_color ' +
          'FROM public.offices o WHERE o.id = public.get_my_office_id()', nil, LRow, ATx) then
          try
            LOffice := TJSONObject.Create;
            LOffice.AddPair('id', JsonOf(LRow['id']));
            LOffice.AddPair('name', JsonOf(LRow['name']));
            LOffice.AddPair('logo_url', JsonOf(LRow['logo_url']));
            LOffice.AddPair('primary_color', JsonOf(LRow['primary_color']));
          finally
            LRow.Free;
          end;
      end);

    LData := TJSONObject.Create;
    LData.AddPair('user', LUser);
    LUser := nil;
    if LOffice <> nil then
    begin
      LData.AddPair('office', LOffice);
      LOffice := nil;
    end
    else
      LData.AddPair('office', TJSONNull.Create);
    RenderOk(LData);
    LData := nil;
  except
    on E: Exception do
    begin
      LUser.Free;
      LOffice.Free;
      LData.Free;
      RenderException(E);
    end;
  end;
end;

procedure TMeController.Session;
var
  LCaller: TTramoCaller;
  LData: TJSONObject;
begin
  LData := TJSONObject.Create;
  try
    LCaller := Authenticate;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if GDb.QueryOne(
          'SELECT current_user AS db_user, CAST(auth.uid() AS text) AS db_uid, auth.role() AS db_role, ' +
          'CAST(public.get_my_office_id() AS text) AS office_id', nil, LRow, ATx) then
          try
            LData.AddPair('db_user', JsonOf(LRow['db_user']));
            LData.AddPair('db_uid', JsonOf(LRow['db_uid']));
            LData.AddPair('db_role', JsonOf(LRow['db_role']));
            LData.AddPair('office_id', JsonOf(LRow['office_id']));
          finally
            LRow.Free;
          end;
      end);
    RenderOk(LData);
    LData := nil;
  except
    on E: Exception do
    begin
      LData.Free;
      RenderException(E);
    end;
  end;
end;

procedure TMeController.ChangePassword;
var
  LCaller: TTramoCaller;
  LBody, LUser, LData: TJSONObject;
  LPair: TFwkTokenPair;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LPair := TramoAuthFlowsU.ChangePassword(LCaller.UserId, JsonStr(LBody, 'current_password'),
      JsonStr(LBody, 'new_password'), Context.Request.ClientIp);
    LUser := TJSONObject.Create;
    LUser.AddPair('id', LCaller.UserId);
    LUser.AddPair('email', LCaller.Email);
    LData := TJSONObject.Create;
    LData.AddPair('access_token', LPair.AccessToken);
    LData.AddPair('refresh_token', LPair.RefreshToken);
    LData.AddPair('expires_in', TJSONNumber.Create(LPair.ExpiresIn));
    LData.AddPair('token_type', LPair.TokenType);
    LData.AddPair('user', LUser);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TMeController.Plan;
var
  LCaller: TTramoCaller;
  LPlanText, LOffice, LSql: string;
  LParams: TArray<TFwkParam>;
  LPlan: TJSONValue;
begin
  LPlan := nil;
  try
    LCaller := Authenticate;
    LPlanText := '';
    LOffice := LowerCase(Trim(Context.Request.QueryStringParam('office_id')));
    if LOffice = '' then
    begin
      LSql := 'SELECT CAST(public.get_office_plan(public.get_my_office_id()) AS text) AS plan';
      LParams := nil;
    end
    else
    begin
      if not IsUuid(LOffice) then
        raise ETramoHttp.Create(400, 'VAL-ID', Pt('office_id inv\u00e1lido'));
      LSql := 'SELECT CAST(public.get_office_plan(CAST(:o AS uuid)) AS text) AS plan';
      LParams := [TFwkParam.Create('o', LOffice)];
    end;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if GDb.QueryOne(LSql, LParams, LRow, ATx) then
          try
            LPlanText := VarText(LRow['plan']);
          finally
            LRow.Free;
          end;
      end);
    if LPlanText <> '' then
      LPlan := TJSONObject.ParseJSONValue(LPlanText);
    RenderOk(LPlan);
    LPlan := nil;
  except
    on E: Exception do
    begin
      LPlan.Free;
      RenderException(E);
    end;
  end;
end;

procedure TMeController.Preferences;
var
  LCaller: TTramoCaller;
  LSection: string;
begin
  try
    LCaller := Authenticate;
    LSection := Context.Request.Params['section'];
    if not IsSectionName(LSection) then
      raise ETramoHttp.Create(400, 'VAL-SECTION', Pt('Se\u00e7\u00e3o de prefer\u00eancias inv\u00e1lida'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce((SELECT up.preferences -> CAST(:section AS text) FROM public.user_preferences up ' +
      'WHERE up.user_id = auth.uid() AND up.office_id = public.get_my_office_id()), jsonb_build_object()) AS text) AS j',
      [TFwkParam.Create('section', LSection)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TMeController.UpdatePreferences;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LSection, LPatch: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LSection := Context.Request.Params['section'];
    if not IsSectionName(LSection) then
      raise ETramoHttp.Create(400, 'VAL-SECTION', Pt('Se\u00e7\u00e3o de prefer\u00eancias inv\u00e1lida'));
    LBody := ReadBody;
    LPatch := LBody.ToJSON;
    if Length(LPatch) > MAX_PREF_PATCH then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Prefer\u00eancias grandes demais'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        { O usuario e o escritorio vem da sessao do banco; a mescla e uma instrucao so (jsonb || jsonb), o que tambem
          resolve duas abas gravando ao mesmo tempo. }
        LResult := QueryJson(ATx,
          'INSERT INTO public.user_preferences (user_id, office_id, preferences, updated_at) ' +
          'VALUES (auth.uid(), public.get_my_office_id(), jsonb_build_object(CAST(:section AS text), CAST(:patch AS jsonb)), ' +
          'now()) ON CONFLICT (user_id, office_id) DO UPDATE SET preferences = jsonb_set(' +
          'coalesce(public.user_preferences.preferences, jsonb_build_object()), ARRAY[CAST(:section AS text)], ' +
          'coalesce(public.user_preferences.preferences -> CAST(:section AS text), jsonb_build_object()) || ' +
          'CAST(:patch AS jsonb), true), updated_at = now() ' +
          'RETURNING CAST(preferences -> CAST(:section AS text) AS text) AS j',
          [TFwkParam.Create('section', LSection), TFwkParam.Create('patch', LPatch)]);
        { Teto do documento inteiro: estoura = desfaz (a transacao reverte). }
        if GDb.QueryOne('SELECT octet_length(CAST(up.preferences AS text)) AS n FROM public.user_preferences up ' +
          'WHERE up.user_id = auth.uid() AND up.office_id = public.get_my_office_id()', nil, LRow, ATx) then
          try
            if StrToIntDef(VarText(LRow['n']), 0) > MAX_PREF_DOC then
              raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Prefer\u00eancias grandes demais'));
          finally
            LRow.Free;
          end;
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TMeController.TaskCenterOrder;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(p.task_center_order, jsonb_build_object()) AS text) AS j FROM (SELECT 1) d ' +
      'LEFT JOIN public.profiles p ON p.id = auth.uid()', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TMeController.SetTaskCenterOrder;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LText: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LText := LBody.ToJSON;
    if Length(LText) > MAX_TASK_ORDER then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Ordem grande demais'));
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.profiles SET task_center_order = CAST(:o AS jsonb) WHERE id = auth.uid() ' +
      'RETURNING CAST(jsonb_build_object(''saved'', true) AS text) AS j', [TFwkParam.Create('o', LText)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TMeController.TeamProjects;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(m.project_id), CAST(''[]'' AS jsonb)) AS text) AS j ' +
      'FROM public.project_team_members m WHERE m.user_id = auth.uid() AND m.office_id = public.get_my_office_id()', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TMeController.ExitWarning;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''enabled'', coalesce(p.exit_warning_enabled, true), ' +
      '''interval_min'', coalesce(p.exit_warning_interval_min, 30)) AS text) AS j FROM (SELECT 1) d ' +
      'LEFT JOIN public.profiles p ON p.id = auth.uid()', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
