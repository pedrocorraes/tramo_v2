unit TramoControllerU;

// Base de todos os controllers: resposta no padrao do front (success+data ou success=false+error+code),
// leitura do corpo JSON, autenticacao do Bearer e traducao de excecoes em status HTTP.

interface

uses
  System.SysUtils,
  System.JSON,
  MVCFramework;

type
  TTramoCaller = record
    UserId: string;
    Email: string;
    Token: string;
  end;

  TTramoController = class(TMVCController)
  protected
    // Ponto unico de saida: envia o JSON como TEXTO com o status dado e libera AJson. Respostas de sucesso e de erro
    // passam por aqui, entao status, tipo e codificacao (UTF-8) ficam iguais em todas.
    procedure SendJson(const AStatus: Integer; const AJson: TJSONObject);
    // 200 com success=true e data. Assume a posse de AData.
    procedure RenderOk(const AData: TJSONValue);
    // 201 com success=true e data. Assume a posse de AData.
    procedure RenderCreated(const AData: TJSONValue);
    // success=false, error=<mensagem> e code=<codigo>. "error" e texto, como os services do front esperam.
    procedure RenderFail(const AStatus: Integer; const ACode, AMessage: string);
    // Como RenderFail, com um campo `data` extra (ex.: o fornecedor arquivado que ja tem aquele nome). Assume a posse de AData.
    procedure RenderFailData(const AStatus: Integer; const ACode, AMessage: string; const AData: TJSONValue);
    // Traduz a excecao em status/codigo/mensagem. Detalhes tecnicos vao para o log, nunca para o cliente.
    procedure RenderException(const E: Exception);
    // O log completo de um erro que vira 500 INTERNAL (contexto da requisicao, diagnostico do banco, forma do corpo).
    procedure LogUnhandled(const E: Exception; const ASqlState: string);
    // Como RenderException, mas para funcoes do banco que escrevem a mensagem para a pessoa (recolher_projeto, ...): 42501 -> 403,
    // P0002 -> 404 e P0001 -> 422, todos com o TEXTO do banco em vez do generico.
    procedure RenderRuleException(const E: Exception);
    // Corpo JSON como objeto; o chamador libera. 400 se vazio ou invalido.
    function ReadBody: TJSONObject;
    // Valida o Bearer, confere que a conta existe, nao esta bloqueada nem arquivada. 401 se falhar.
    function Authenticate: TTramoCaller;
    // Parametro de caminho (ex.: /($id)) que tem que ser um uuid. 400 se nao for.
    function PathUuid(const AName: string): string;
    // Parametro de query (?project_id=...) que tem que ser um uuid. 400 se faltar ou nao for.
    function QueryUuid(const AName: string): string;
    // Parametro de query inteiro, preso entre AMin e AMax; ADefault se ausente ou invalido.
    function QueryInt(const AName: string; const ADefault, AMin, AMax: Integer): Integer;
  end;

{ Claim de um JWT lido do payload SEM conferir a assinatura ('' se nao der). So para o que ja foi validado (typ depois
  do ValidateToken) ou para o LOG (o "sub" de um refresh recusado). Nunca para decidir acesso. }
function JwtClaimUnverified(const AToken, AClaim: string): string;

implementation

uses
  System.NetEncoding,
  MVCFramework.Commons,
  Fwk.Auth,
  Fwk.Auth.Errors,
  TramoGlobalsU,
  TramoAccountU,
  TramoDbU,
  TramoRequestCtxU,
  TramoUtilU;

procedure TTramoController.SendJson(const AStatus: Integer; const AJson: TJSONObject);
var
  LText: string;
begin
  try
    LText := AJson.ToJSON;
    Render(AStatus, LText);
  finally
    AJson.Free;
  end;
end;

procedure TTramoController.RenderOk(const AData: TJSONValue);
var
  LResp: TJSONObject;
begin
  LResp := TJSONObject.Create;
  LResp.AddPair('success', TJSONBool.Create(True));
  if AData = nil then
    LResp.AddPair('data', TJSONNull.Create)
  else
    LResp.AddPair('data', AData);
  SendJson(HTTP_STATUS.OK, LResp);
end;

procedure TTramoController.RenderCreated(const AData: TJSONValue);
var
  LResp: TJSONObject;
begin
  LResp := TJSONObject.Create;
  LResp.AddPair('success', TJSONBool.Create(True));
  if AData = nil then
    LResp.AddPair('data', TJSONNull.Create)
  else
    LResp.AddPair('data', AData);
  SendJson(HTTP_STATUS.Created, LResp);
end;

{ Todo erro leva o request_id: e o "codigo do erro" que a pessoa informa e que o painel de auditoria procura. O codigo e
  a mensagem tambem vao para a linha de acesso da requisicao. }
procedure AddFailFields(const AResp: TJSONObject; const ACode, AMessage: string);
begin
  if CurrentRequestId <> '' then
    AResp.AddPair('request_id', CurrentRequestId);
  CtxSetError(ACode, AMessage);
end;

procedure TTramoController.RenderFail(const AStatus: Integer; const ACode, AMessage: string);
var
  LResp: TJSONObject;
begin
  LResp := TJSONObject.Create;
  LResp.AddPair('success', TJSONBool.Create(False));
  LResp.AddPair('error', AMessage);
  LResp.AddPair('code', ACode);
  AddFailFields(LResp, ACode, AMessage);
  SendJson(AStatus, LResp);
end;

procedure TTramoController.RenderFailData(const AStatus: Integer; const ACode, AMessage: string; const AData: TJSONValue);
var
  LResp: TJSONObject;
begin
  LResp := TJSONObject.Create;
  LResp.AddPair('success', TJSONBool.Create(False));
  LResp.AddPair('error', AMessage);
  LResp.AddPair('code', ACode);
  AddFailFields(LResp, ACode, AMessage);
  if AData = nil then
    LResp.AddPair('data', TJSONNull.Create)
  else
    LResp.AddPair('data', AData);
  SendJson(AStatus, LResp);
end;

// Codigo de regra no HINT: so letras minusculas, digitos e sublinhado (o texto livre de outros HINTs nao vira codigo).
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

// Mensagem escrita por uma funcao do banco (RAISE EXCEPTION ... USING ERRCODE), e nao a do proprio Postgres (que sai em
// ingles: "violates ...", "duplicate key value", "permission denied"...). As guardas do v1 (migration 011) levantam
// 42501, 23503, 23505, 23514, 22023 e P0002 com o texto pronto para a pessoa, nem sempre com o codigo no HINT.
function IsDbRaisedMessage(const AMessage: string): Boolean;
var
  L: string;
begin
  L := LowerCase(AMessage);
  Result := (L <> '') and (Pos('violates', L) = 0) and (Pos('duplicate key', L) = 0) and (Pos('null value in column', L) = 0) and
    (Pos('permission denied', L) = 0) and (Pos('row-level security', L) = 0) and (Pos('out of range', L) = 0) and
    (Pos('invalid input', L) = 0) and (Pos('does not exist', L) = 0) and (Pos('syntax', L) = 0);
end;

procedure TTramoController.RenderException(const E: Exception);
var
  LState: string;
  LHint: string;
begin
  if E is ETramoHttp then
  begin
    if ETramoHttp(E).Data <> nil then
      RenderFailData(ETramoHttp(E).Status, ETramoHttp(E).Code, E.Message, ETramoHttp(E).TakeData)
    else
      RenderFail(ETramoHttp(E).Status, ETramoHttp(E).Code, E.Message);
    Exit;
  end;

  if E is EFwkAuthModuleError then
  begin
    { AUTH-004 conta bloqueada por tentativas e AUTH-008 limite de tentativas: 429. O resto e 401. }
    if SameText(EFwkAuthModuleError(E).Code, cErrAUTH004) or SameText(EFwkAuthModuleError(E).Code, cErrAUTH008) then
      RenderFail(429, EFwkAuthModuleError(E).Code, E.Message)
    else
      RenderFail(HTTP_STATUS.Unauthorized, EFwkAuthModuleError(E).Code, E.Message);
    Exit;
  end;

  LState := PgSqlState(E);
  { Guarda do banco com codigo da regra no HINT (migration 011: cliente_com_projeto, programacao_com_pago, tem_horas,
    somente_leitura, fora_do_plano...): a mensagem do banco ja e escrita para a pessoa e o codigo vai em `code`. }
  LHint := PgHint(E);
  if IsRuleHint(LHint) then
  begin
    if LState = '42501' then
      RenderFail(HTTP_STATUS.Forbidden, LHint, PgMessage(E))
    else if (LState = '23505') or (LState = '23503') then
      RenderFail(HTTP_STATUS.Conflict, LHint, PgMessage(E))
    else if LState = 'P0002' then
      RenderFail(HTTP_STATUS.NotFound, LHint, PgMessage(E))
    else
      RenderFail(422, LHint, PgMessage(E));
    Exit;
  end;

  { Guarda do banco sem codigo no HINT, mas com a mensagem escrita para a pessoa: o texto dela, com o codigo generico do estado. }
  if ((LState = '42501') or (LState = '23503') or (LState = '23505') or (LState = '23514') or (LState = '22023') or
    (LState = 'P0002')) and IsDbRaisedMessage(PgMessage(E)) then
  begin
    if LState = '42501' then
      RenderFail(HTTP_STATUS.Forbidden, 'FORBIDDEN', PgMessage(E))
    else if LState = '23503' then
      RenderFail(HTTP_STATUS.Conflict, 'REFERENCE', PgMessage(E))
    else if LState = '23505' then
      RenderFail(HTTP_STATUS.Conflict, 'CONFLICT', PgMessage(E))
    else if LState = 'P0002' then
      RenderFail(HTTP_STATUS.NotFound, 'NOT-FOUND', PgMessage(E))
    else
      RenderFail(422, 'INVALID-DATA', PgMessage(E));
    Exit;
  end;

  if LState = '42501' then
    { RLS/permissao: o banco recusou. E a regra de negocio (ex.: team/member fora da equipe do projeto). }
    RenderFail(HTTP_STATUS.Forbidden, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'))
  else if LState = '23505' then
  begin
    { O nome do indice unico diz qual campo repetiu (clients_office_id_cpf_key): a tela mostra a mensagem certa. }
    if Pos('_cpf_', LowerCase(E.Message)) > 0 then
      RenderFail(HTTP_STATUS.Conflict, 'DUP-CPF', Pt('J\u00e1 existe um cliente com este CPF'))
    else if Pos('team_members', LowerCase(E.Message)) > 0 then
      RenderFail(HTTP_STATUS.Conflict, 'DUP-TEAM', Pt('Essa pessoa j\u00e1 est\u00e1 na equipe do projeto'))
    else if Pos('_cnpj_', LowerCase(E.Message)) > 0 then
      RenderFail(HTTP_STATUS.Conflict, 'DUP-CNPJ', Pt('J\u00e1 existe um cliente com este CNPJ'))
    else
      RenderFail(HTTP_STATUS.Conflict, 'CONFLICT', Pt('J\u00e1 existe um registro com estes dados'));
  end
  else if LState = '23503' then
    RenderFail(HTTP_STATUS.Conflict, 'REFERENCE', Pt('O registro est\u00e1 ligado a outros dados'))
  else if (LState = '23514') or (LState = '23502') or (LState = '22003') then
    RenderFail(422, 'INVALID-DATA', Pt('Dados inv\u00e1lidos'))
  else if (LState = '22P02') or (LState = '22007') or (LState = '22008') or (LState = '22001') or (LState = '22023') then
    RenderFail(HTTP_STATUS.BadRequest, 'BAD-VALUE', Pt('Valor inv\u00e1lido'))
  else if LState = 'P0001' then
    { RAISE EXCEPTION das guardas do banco: a mensagem ja e escrita para a pessoa (ex.: limite de usuarios do plano). }
    RenderFail(422, 'RULE', PgMessage(E))
  else if (LState = '40P01') or (LState = '40001') then
    RenderFail(HTTP_STATUS.ServiceUnavailable, 'RETRY', Pt('Tente novamente em instantes'))
  else
  begin
    LogUnhandled(E, LState);
    RenderFail(HTTP_STATUS.InternalServerError, 'INTERNAL', Pt('Erro interno'));
  end;
end;

procedure TTramoController.LogUnhandled(const E: Exception; const ASqlState: string);
var
  LCtx: TJSONObject;
  LDiag: TJSONObject;
  LPair: TJSONPair;
  LBody: TJSONValue;
begin
  if not Assigned(GLog) then
    Exit;
  { Tudo o que ajuda a achar a causa de um 500, no log JSON que o painel de auditoria le: quem, onde, o erro do
    Postgres inteiro (tabela, constraint, a funcao/linha do gatilho em "where"), o SQL e a forma do corpo (so os uuids
    ficam com valor). O cliente continua recebendo so "Erro interno" + request_id (DECISOES regra 5). }
  LCtx := TJSONObject.Create;
  try
    LCtx.AddPair('kind', 'error');
    AddRequestFields(LCtx);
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
    try
      LBody := BodyShape(Context.Request.Body);
    except
      LBody := nil;
    end;
    if LBody <> nil then
      LCtx.AddPair('body', LBody);
    if (CurrentCtx <> nil) and (CurrentCtx.Route <> '') then
      LCtx.AddPair('fingerprint_hint', CurrentCtx.Route + '|' + ASqlState + '|' + E.ClassName);
    { A excecao NAO vai crua para o logger: a mensagem do FireDAC pode trazer o DETAIL do Postgres (com valores) nas
      linhas seguintes. Vai a classe e a primeira linha (PgMessage faz o corte). }
    LCtx.AddPair('error_class', E.ClassName);
    LCtx.AddPair('error_message', Copy(PgMessage(E), 1, 500));
    GLog.Error('Erro nao tratado', nil, LCtx);
  finally
    LCtx.Free;
  end;
end;

procedure TTramoController.RenderRuleException(const E: Exception);
var
  LState: string;
begin
  LState := PgSqlState(E);
  if IsRuleHint(PgHint(E)) then
    RenderException(E)
  else if LState = '42501' then
    RenderFail(HTTP_STATUS.Forbidden, 'FORBIDDEN', PgMessage(E))
  else if LState = 'P0002' then
    RenderFail(HTTP_STATUS.NotFound, 'NOT-FOUND', PgMessage(E))
  else if LState = 'P0001' then
    RenderFail(422, 'RULE', PgMessage(E))
  else
    RenderException(E);
end;

function TTramoController.ReadBody: TJSONObject;
var
  LValue: TJSONValue;
begin
  if Trim(Context.Request.Body) = '' then
    raise ETramoHttp.Create(400, 'VAL-BODY', Pt('Corpo da requisi\u00e7\u00e3o ausente'));
  LValue := TJSONObject.ParseJSONValue(Context.Request.Body);
  if not (LValue is TJSONObject) then
  begin
    LValue.Free;
    raise ETramoHttp.Create(400, 'VAL-BODY', Pt('Corpo da requisi\u00e7\u00e3o n\u00e3o \u00e9 um objeto JSON'));
  end;
  Result := TJSONObject(LValue);
end;

function TokenTyp(const AToken: string): string;
begin
  Result := JwtClaimUnverified(AToken, 'typ');
end;

{ Claim de um JWT lido do segmento do meio, SEM conferir a assinatura. '' se nao der para ler. }
function JwtClaimUnverified(const AToken, AClaim: string): string;
var
  LParts: TArray<string>;
  LSeg: string;
  LJson: TJSONValue;
begin
  Result := '';
  LParts := AToken.Split(['.']);
  if Length(LParts) <> 3 then
    Exit;
  LSeg := LParts[1].Replace('-', '+').Replace('_', '/');
  while (Length(LSeg) mod 4) <> 0 do
    LSeg := LSeg + '=';
  try
    LJson := TJSONObject.ParseJSONValue(TEncoding.UTF8.GetString(TNetEncoding.Base64.DecodeStringToBytes(LSeg)));
  except
    Exit;
  end;
  try
    if LJson is TJSONObject then
      Result := JsonStr(TJSONObject(LJson), AClaim);
  finally
    LJson.Free;
  end;
end;

function TTramoController.Authenticate: TTramoCaller;
var
  LHeader: string;
  LPayload: TFwkTokenPayload;
  LAccount: TTramoAccount;
begin
  CtxSetStage(tsAuth);
  LHeader := Context.Request.Headers['Authorization'];
  if not LHeader.StartsWith('Bearer ', True) then
    raise ETramoHttp.Create(401, cErrAUTH001, Pt('Cabe\u00e7alho Authorization ausente ou inv\u00e1lido'));
  Result.Token := Trim(Copy(LHeader, 8, MaxInt));
  LPayload := GAuth.ValidateToken(Result.Token);
  { So o access token autentica: o refresh (7 dias) serve apenas em /auth/refresh. }
  if TokenTyp(Result.Token) <> 'access' then
    raise ETramoHttp.Create(401, cErrAUTH001, Pt('Sess\u00e3o inv\u00e1lida'));
  { O token so carrega o id. A conta e conferida a cada requisicao: arquivar ou bloquear vale na hora. }
  if (not FindAccountById(LPayload.UserId, LAccount)) or LAccount.Banned or (not LAccount.Active)
    or (RequireEmailConfirmation and (not LAccount.Confirmed)) then
    raise ETramoHttp.Create(401, cErrAUTH001, Pt('Sess\u00e3o inv\u00e1lida'));
  Result.UserId := LAccount.Id;
  Result.Email := LAccount.Email;
  { Diagnostico: o id (nunca o e-mail) vai para a linha de acesso e para o log de erro. }
  CtxSetUser(LAccount.Id);
  CtxSetStage(tsRender);
end;

function TTramoController.PathUuid(const AName: string): string;
begin
  Result := LowerCase(Trim(Context.Request.Params[AName]));
  if not IsUuid(Result) then
    raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido'));
end;

function TTramoController.QueryUuid(const AName: string): string;
begin
  Result := LowerCase(Trim(Context.Request.QueryStringParam(AName)));
  if not IsUuid(Result) then
    raise ETramoHttp.Create(400, 'VAL-ID', Format(Pt('Informe %s (identificador)'), [AName]));
end;

function TTramoController.QueryInt(const AName: string; const ADefault, AMin, AMax: Integer): Integer;
begin
  Result := StrToIntDef(Context.Request.QueryStringParam(AName), ADefault);
  if Result < AMin then
    Result := AMin;
  if Result > AMax then
    Result := AMax;
end;

end.
