unit AdminControllerU;

// Base de todos os controllers do tramo-admin: resposta no envelope {success,data} / {success:false,error,code,request_id},
// leitura do corpo JSON, autenticacao do Bearer e traducao de excecoes em status HTTP.
// Detalhe tecnico de erro vai para o log, nunca para quem chamou (so o request_id).

interface

uses
  System.SysUtils,
  System.JSON,
  MVCFramework,
  AdminAuthU;

type
  TAdminBaseController = class(TMVCController)
  private
    FToken: string;
  protected
    { Envia o JSON como TEXTO com o status dado e libera AJson. }
    procedure SendJson(const AStatus: Integer; const AJson: TJSONObject);
    { 200/201 com success=true e data. Assumem a posse de AData. }
    procedure RenderOk(const AData: TJSONValue);
    procedure RenderCreated(const AData: TJSONValue);
    { O "data" ja montado como texto JSON (listas e objetos vindos do Postgres). }
    procedure RenderDataText(const AStatus: Integer; const ADataJson: string);
    procedure RenderFail(const AStatus: Integer; const ACode, AMessage: string);
    { Traduz a excecao em status, codigo e mensagem. }
    procedure RenderException(const E: Exception);
    procedure LogUnhandled(const E: Exception; const ASqlState: string);

    { Corpo JSON como objeto; o chamador libera. 400 se vazio ou invalido. }
    function ReadBody: TJSONObject;
    { Como ReadBody, mas corpo vazio vira um objeto vazio. }
    function ReadBodyOptional: TJSONObject;

    { Confere o Bearer e devolve o usuario. 401 se faltar ou nao servir. }
    function Authenticate: TAdminUser;
    function BearerToken: string;

    function ClientIp: string;
    function RequestId: string;
    { Codigo de plano da rota (/plans/($code)): minusculo e valido, senao 400. }
    function PathCode: string;
    function PathNumber(const AName: string): Integer;
    { Identificador grande (assinatura, excecao): inteiro de 1 em diante. }
    function PathId(const AName: string): Int64;
    function QueryInt(const AName: string; const ADefault, AMin, AMax: Integer): Integer;
  end;

implementation

uses
  System.Classes,
  MVCFramework.Commons,
  AdminGlobalsU,
  AdminDbU,
  AdminUtilU;

procedure TAdminBaseController.SendJson(const AStatus: Integer; const AJson: TJSONObject);
var
  LText: string;
begin
  try
    LText := AJson.ToJSON;
    Context.Response.ContentType := 'application/json; charset=utf-8';
    Render(AStatus, LText);
  finally
    AJson.Free;
  end;
end;

procedure TAdminBaseController.RenderOk(const AData: TJSONValue);
var
  LResp: TJSONObject;
begin
  LResp := TJSONObject.Create;
  LResp.AddPair('success', TJSONBool.Create(True));
  if AData = nil then
    LResp.AddPair('data', TJSONNull.Create)
  else
    LResp.AddPair('data', AData);
  SendJson(200, LResp);
end;

procedure TAdminBaseController.RenderCreated(const AData: TJSONValue);
var
  LResp: TJSONObject;
begin
  LResp := TJSONObject.Create;
  LResp.AddPair('success', TJSONBool.Create(True));
  if AData = nil then
    LResp.AddPair('data', TJSONNull.Create)
  else
    LResp.AddPair('data', AData);
  SendJson(201, LResp);
end;

procedure TAdminBaseController.RenderDataText(const AStatus: Integer; const ADataJson: string);
var
  LData: string;
begin
  LData := ADataJson;
  if LData = '' then
    LData := 'null';
  Context.Response.ContentType := 'application/json; charset=utf-8';
  Render(AStatus, '{"success":true,"data":' + LData + '}');
end;

procedure TAdminBaseController.RenderFail(const AStatus: Integer; const ACode, AMessage: string);
var
  LResp: TJSONObject;
begin
  LResp := TJSONObject.Create;
  LResp.AddPair('success', TJSONBool.Create(False));
  LResp.AddPair('error', AMessage);
  LResp.AddPair('code', ACode);
  if RequestId <> '' then
    LResp.AddPair('request_id', RequestId);
  { codigo e mensagem tambem vao para a linha de acesso }
  Context.Data['err_code'] := ACode;
  SendJson(AStatus, LResp);
end;

{ Codigo de regra no HINT: so letras minusculas, digitos e sublinhado. }
function IsRuleHint(const AHint: string): Boolean;
var
  C: Char;
begin
  Result := (AHint <> '') and (Length(AHint) <= 60);
  if not Result then
    Exit;
  for C in AHint do
    if not CharInSet(C, ['a'..'z', '0'..'9', '_']) then
      Exit(False);
end;

{ Texto (com acento) das guardas do banco, que levantam mensagem em ASCII com o codigo no HINT. }
function RuleMessage(const AHint, ADbMessage: string; out AStatus: Integer): string;
begin
  AStatus := 422;
  if AHint = 'versao_imutavel' then
  begin
    AStatus := 409;
    Result := Pt('Uma vers'#$00E3'o publicada n'#$00E3'o muda. Crie um rascunho a partir dela e publique outra vers'#$00E3'o.');
  end
  else if AHint = 'versao_transicao' then
  begin
    AStatus := 409;
    Result := Pt('Essa mudan'#$00E7'a de situa'#$00E7''#$00E3'o da vers'#$00E3'o n'#$00E3'o '#$00E9' permitida.');
  end
  else if AHint = 'plano_codigo_fixo' then
    Result := Pt('O c'#$00F3'digo e o tipo de um plano n'#$00E3'o mudam depois de criados.')
  else if AHint = 'destino_so_pacote' then
    Result := Pt('S'#$00F3' um pacote tem planos de destino.')
  else if AHint = 'destino_so_plano' then
    Result := Pt('O destino de um pacote tem que ser um plano (n'#$00E3'o outro pacote).')
  else if AHint = 'recurso_invalido' then
    Result := Pt('Esse valor n'#$00E3'o serve para esse tipo de recurso (fun'#$00E7''#$00E3'o liga ou desliga; limite '#$00E9' um n'#$00FA'mero).')
  else if AHint = 'auditoria_imutavel' then
  begin
    AStatus := 409;
    Result := Pt('A auditoria s'#$00F3' recebe registros novos.');
  end
  else if AHint = 'aceite_imutavel' then
  begin
    AStatus := 409;
    Result := Pt('O aceite dos Termos s'#$00F3' recebe registros novos.');
  end
  else if AHint = 'fatura_paga_imutavel' then
  begin
    AStatus := 409;
    Result := Pt('Uma cobran'#$00E7'a paga n'#$00E3'o muda; s'#$00F3' pode ser estornada.');
  end
  else if AHint = 'assinatura_identidade' then
  begin
    AStatus := 409;
    Result := Pt('O cliente, o plano e o ciclo de uma assinatura n'#$00E3'o mudam.');
  end
  else if AHint = 'assinatura_encerrada' then
  begin
    AStatus := 409;
    Result := Pt('Uma assinatura encerrada n'#$00E3'o volta; contrate de novo.');
  end
  else
    Result := ADbMessage;
end;

procedure TAdminBaseController.RenderException(const E: Exception);
var
  LState, LHint, LConstraint, LMsg: string;
  LStatus: Integer;
begin
  if E is EAdminHttp then
  begin
    RenderFail(EAdminHttp(E).Status, EAdminHttp(E).Code, E.Message);
    Exit;
  end;
  LState := PgSqlState(E);
  LHint := PgHint(E);
  LConstraint := PgConstraint(E);

  { Guarda do banco com codigo da regra no HINT }
  if IsRuleHint(LHint) then
  begin
    LMsg := RuleMessage(LHint, PgMessage(E), LStatus);
    RenderFail(LStatus, LHint, LMsg);
    Exit;
  end;

  if LState = '23505' then
  begin
    if LConstraint = 'plans_code_key' then
      RenderFail(409, 'DUP-PLAN', Pt('J'#$00E1' existe um plano com este c'#$00F3'digo.'))
    else if LConstraint = 'plan_bling_skus_sku_key' then
      RenderFail(409, 'DUP-SKU', Pt('Outro plano ou pacote j'#$00E1' usa este SKU do Bling.'))
    else if LConstraint = 'plans_one_trial_idx' then
      RenderFail(409, 'TRIAL-EXISTS', Pt('J'#$00E1' existe um plano do teste gr'#$00E1'tis.'))
    else if LConstraint = 'plan_versions_one_draft_idx' then
      RenderFail(409, 'DRAFT-EXISTS', Pt('Este plano j'#$00E1' tem um rascunho. Edite ou apague o que existe.'))
    else if (LConstraint = 'plan_versions_one_published_idx') or (LConstraint = 'plan_versions_number_key') then
      RenderFail(409, 'CONFLICT', Pt('Outra pessoa mexeu neste plano ao mesmo tempo. Abra de novo e repita.'))
    else if LConstraint = 'subscriptions_one_live_idx' then
      RenderFail(409, 'ALREADY-SUBSCRIBED', Pt('Este escrit'#$00F3'rio j'#$00E1' tem uma assinatura.'))
    else if LConstraint = 'customers_office_key' then
      RenderFail(409, 'CONFLICT', Pt('Outra chamada cadastrou este escrit'#$00F3'rio ao mesmo tempo. Repita.'))
    else if LConstraint = 'admin_users_username_key' then
      RenderFail(409, 'DUP-USER', Pt('Esse usu'#$00E1'rio j'#$00E1' existe.'))
    else if LConstraint = 'coupons_code_key' then
      RenderFail(409, 'DUP-COUPON', Pt('J'#$00E1' existe um cupom com este c'#$00F3'digo.'))
    else if LConstraint = 'coupon_redemptions_one_per_office_idx' then
      RenderFail(422, 'COUPON-ALREADY-USED', Pt('Este escrit'#$00F3'rio j'#$00E1' usou este cupom.'))
    else
      RenderFail(409, 'CONFLICT', Pt('J'#$00E1' existe um registro com estes dados.'));
  end
  else if LState = '23503' then
    RenderFail(409, 'REFERENCE', Pt('O registro est'#$00E1' ligado a outros dados.'))
  else if (LState = '23514') or (LState = '23502') or (LState = '22003') then
    RenderFail(422, 'INVALID-DATA', Pt('Dados inv'#$00E1'lidos.'))
  else if (LState = '22P02') or (LState = '22007') or (LState = '22008') or (LState = '22001') or (LState = '22023') then
    RenderFail(400, 'BAD-VALUE', Pt('Valor inv'#$00E1'lido.'))
  else if LState = 'P0001' then
    RenderFail(422, 'RULE', PgMessage(E))
  else if (LState = '40P01') or (LState = '40001') then
    RenderFail(503, 'RETRY', Pt('Tente novamente em instantes.'))
  else
  begin
    LogUnhandled(E, LState);
    RenderFail(500, 'INTERNAL', Pt('Erro interno.'));
  end;
end;

procedure TAdminBaseController.LogUnhandled(const E: Exception; const ASqlState: string);
var
  LCtx, LDiag: TJSONObject;
  LPair: TJSONPair;
begin
  if not Assigned(GLog) then
    Exit;
  LCtx := TJSONObject.Create;
  try
    LCtx.AddPair('kind', 'error');
    LCtx.AddPair('request_id', RequestId);
    LCtx.AddPair('method', Context.Request.HTTPMethodAsString);
    LCtx.AddPair('path', Copy(Context.Request.PathInfo, 1, 200));
    if ASqlState <> '' then
      LCtx.AddPair('sqlstate', ASqlState);
    LDiag := DbDiagnostics(E);
    if LDiag <> nil then
      try
        for LPair in LDiag do
          LCtx.AddPair(LPair.JsonString.Value, LPair.JsonValue.Clone as TJSONValue);
      finally
        LDiag.Free;
      end;
    { A excecao NAO vai crua para o logger: a mensagem do FireDAC pode trazer o DETAIL do Postgres (com valores). }
    LCtx.AddPair('error_class', E.ClassName);
    LCtx.AddPair('error_message', Copy(PgMessage(E), 1, 500));
    GLog.Error('Erro nao tratado', nil, LCtx);
  finally
    LCtx.Free;
  end;
end;

function TAdminBaseController.ReadBody: TJSONObject;
var
  LValue: TJSONValue;
begin
  if Trim(Context.Request.Body) = '' then
    raise EAdminHttp.Create(400, 'VAL-BODY', Pt('Corpo da requisi'#$00E7''#$00E3'o ausente.'));
  LValue := TJSONObject.ParseJSONValue(Context.Request.Body);
  if not (LValue is TJSONObject) then
  begin
    LValue.Free;
    raise EAdminHttp.Create(400, 'VAL-BODY', Pt('O corpo da requisi'#$00E7''#$00E3'o precisa ser um objeto JSON.'));
  end;
  Result := TJSONObject(LValue);
end;

function TAdminBaseController.ReadBodyOptional: TJSONObject;
begin
  if Trim(Context.Request.Body) = '' then
    Result := TJSONObject.Create
  else
    Result := ReadBody;
end;

function TAdminBaseController.BearerToken: string;
begin
  Result := FToken;
end;

function TAdminBaseController.Authenticate: TAdminUser;
var
  LHeader, LPath: string;
begin
  LHeader := Context.Request.Headers['Authorization'];
  if not LHeader.StartsWith('Bearer ', True) then
    raise EAdminHttp.Create(401, 'SESSION', Pt('Entre novamente.'));
  FToken := Trim(Copy(LHeader, 8, MaxInt));
  if not AdminSessionUser(FToken, Result) then
    raise EAdminHttp.Create(401, 'SESSION', Pt('Entre novamente.'));
  { o nome (nunca a senha nem o token) vai para a linha de acesso }
  Context.Data['admin_user'] := Result.Username;
  { senha temporaria (dada pelo painel): ate trocar, so quem sou eu, trocar a senha e sair }
  LPath := LowerCase(Context.Request.PathInfo);
  if Result.MustChangePassword and not (LPath.EndsWith('/v1/auth/me') or LPath.EndsWith('/v1/auth/password') or
    LPath.EndsWith('/v1/auth/logout')) then
    raise EAdminHttp.Create(403, 'PASSWORD-CHANGE-REQUIRED', Pt('Troque a senha tempor'#$00E1'ria antes de continuar.'));
  { o painel exige a confirmacao em duas etapas de todos: ate ligar, so as rotas de ligar }
  if Result.MustSetupTwoFactor and not (LPath.EndsWith('/v1/auth/me') or LPath.EndsWith('/v1/auth/password') or
    LPath.EndsWith('/v1/auth/logout') or LPath.Contains('/v1/auth/two-factor')) then
    raise EAdminHttp.Create(403, 'TWO-FACTOR-SETUP-REQUIRED', Pt('Ligue a confirma'#$00E7#$00E3'o em duas etapas antes de continuar.'));
end;

function TAdminBaseController.ClientIp: string;
var
  LFwd: string;
  LComma: Integer;
begin
  { O nginx da frente troca o X-Forwarded-For pelo IP de quem chegou (nao acrescenta), entao o primeiro valor e confiavel. }
  LFwd := Trim(Context.Request.Headers['X-Forwarded-For']);
  LComma := Pos(',', LFwd);
  if LComma > 0 then
    LFwd := Trim(Copy(LFwd, 1, LComma - 1));
  if LFwd <> '' then
    Result := Copy(LFwd, 1, 64)
  else
    Result := Context.Request.ClientIp;
end;

function TAdminBaseController.RequestId: string;
begin
  if not Context.Data.TryGetValue('request_id', Result) then
    Result := '';
end;

function TAdminBaseController.PathCode: string;
begin
  Result := LowerCase(Trim(Context.Request.Params['code']));
  if not IsValidPlanCode(Result) then
    raise EAdminHttp.Create(400, 'VAL-CODE', Pt('C'#$00F3'digo de plano inv'#$00E1'lido.'));
end;

function TAdminBaseController.PathNumber(const AName: string): Integer;
begin
  Result := StrToIntDef(Trim(Context.Request.Params[AName]), 0);
  if (Result < 1) or (Result > 100000) then
    raise EAdminHttp.Create(400, 'VAL-ID', Pt('N'#$00FA'mero inv'#$00E1'lido.'));
end;

function TAdminBaseController.PathId(const AName: string): Int64;
begin
  Result := StrToInt64Def(Trim(Context.Request.Params[AName]), 0);
  if (Result < 1) or (Result > 9007199254740991) then
    raise EAdminHttp.Create(400, 'VAL-ID', Pt('N'#$00FA'mero inv'#$00E1'lido.'));
end;

function TAdminBaseController.QueryInt(const AName: string; const ADefault, AMin, AMax: Integer): Integer;
begin
  Result := StrToIntDef(Trim(Context.Request.QueryStringParam(AName)), ADefault);
  if Result < AMin then
    Result := AMin;
  if Result > AMax then
    Result := AMax;
end;

end.
