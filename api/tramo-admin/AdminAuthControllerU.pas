unit AdminAuthControllerU;

// Saude do servico e acesso: entrar, sair, quem sou eu, trocar a propria senha.
// Todas as rotas ficam em /admin-api (health) e /admin-api/v1 (o resto).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api')]
  TAdminAuthController = class(TAdminBaseController)
  public
    [MVCPath('/health')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Sistema', 'Sa'#$00FA'de do servi'#$00E7'o (sem login). Usada pelo Docker e pelo monitoramento.', 'health')]
    [MVCSwagResponses(200, 'No ar')]
    [MVCSwagResponses(503, 'Sem acesso ao banco')]
    procedure Health;

    [MVCPath('/v1/auth/login')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Acesso', 'Entra no painel e devolve o token. No bot'#$00E3'o Authorize, digite Bearer, um espa'#$00E7'o e o token (o mesmo vale no cabe'#$00E7'alho Authorization).', 'login')]
    [MVCSwagParam(plBody, 'body', 'Usu'#$00E1'rio e senha', TLoginBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Entrou. data: token, token_type, expires_at, idle_timeout_minutes, user. Para quem usa a confirma'#$00E7#$00E3'o em duas etapas, data: two_factor_required (true) e ticket; mande os dois em POST /auth/login/code')]
    [MVCSwagResponses(401, 'Usu'#$00E1'rio ou senha inv'#$00E1'lidos (code LOGIN-INVALID)', TAdminErrorResponse)]
    [MVCSwagResponses(429, 'Tentativas demais (code THROTTLED); veja o cabe'#$00E7'alho Retry-After', TAdminErrorResponse)]
    procedure Login;

    [MVCPath('/v1/auth/login/code')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Acesso', 'Segundo passo da entrada: o bilhete do login e o c'#$00F3'digo do celular (ou um de reserva).', 'loginCode')]
    [MVCSwagParam(plBody, 'body', 'Bilhete e c'#$00F3'digo', TLoginCodeBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Entrou. A mesma resposta do login')]
    [MVCSwagResponses(401, 'C'#$00F3'digo errado (CODE-INVALID) ou bilhete vencido (TICKET-EXPIRED: volte '#$00E0' senha)', TAdminErrorResponse)]
    [MVCSwagResponses(429, 'Tentativas demais (THROTTLED)', TAdminErrorResponse)]
    procedure LoginCode;

    [MVCPath('/v1/auth/two-factor')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'A sua confirma'#$00E7#$00E3'o em duas etapas: enabled, enabled_at, recovery_left e required (exigida de todos).', 'twoFactor')]
    [MVCSwagResponses(200, 'Situa'#$00E7#$00E3'o')]
    procedure TwoFactor;

    [MVCPath('/v1/auth/two-factor/setup')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'Come'#$00E7'a a ligar: confere a senha e devolve secret e uri (o conte'#$00FA'do do QR). S'#$00F3' passa a valer em /confirm, em at'#$00E9' 15 minutos.', 'twoFactorSetup')]
    [MVCSwagParam(plBody, 'body', 'A senha', TTwoFactorBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: secret, uri')]
    [MVCSwagResponses(409, 'J'#$00E1' est'#$00E1' ligada (TWO-FACTOR-ON)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Senha errada (WRONG-PASSWORD)', TAdminErrorResponse)]
    procedure TwoFactorSetup;

    [MVCPath('/v1/auth/two-factor/confirm')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'Liga com o primeiro c'#$00F3'digo. Devolve recovery_codes (8, de uso '#$00FA'nico, s'#$00F3' nesta resposta) e encerra as suas outras sess'#$00F5'es.', 'twoFactorConfirm')]
    [MVCSwagParam(plBody, 'body', 'O c'#$00F3'digo', TTwoFactorBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: recovery_codes')]
    [MVCSwagResponses(422, 'C'#$00F3'digo errado (WRONG-CODE) ou QR vencido (TWO-FACTOR-SETUP-EXPIRED)', TAdminErrorResponse)]
    procedure TwoFactorConfirm;

    [MVCPath('/v1/auth/two-factor/recovery-codes')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'Gera 8 c'#$00F3'digos de reserva novos; os antigos deixam de valer.', 'twoFactorRecovery')]
    [MVCSwagParam(plBody, 'body', 'O c'#$00F3'digo', TTwoFactorBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: recovery_codes')]
    [MVCSwagResponses(422, 'C'#$00F3'digo errado (WRONG-CODE)', TAdminErrorResponse)]
    procedure TwoFactorRecovery;

    [MVCPath('/v1/auth/two-factor/disable')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'Desliga a sua: senha e c'#$00F3'digo. Recusado quando o painel exige de todos (422 TWO-FACTOR-POLICY).', 'twoFactorDisable')]
    [MVCSwagParam(plBody, 'body', 'Senha e c'#$00F3'digo', TTwoFactorBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Desligada')]
    [MVCSwagResponses(422, 'WRONG-PASSWORD, WRONG-CODE ou TWO-FACTOR-POLICY', TAdminErrorResponse)]
    procedure TwoFactorDisable;

    [MVCPath('/v1/auth/logout')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'Sai: o token deixa de valer.', 'logout')]
    [MVCSwagResponses(200, 'Saiu')]
    [MVCSwagResponses(401, 'Sem sess'#$00E3'o (code SESSION)', TAdminErrorResponse)]
    procedure Logout;

    [MVCPath('/v1/auth/me')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'Quem est'#$00E1' entrado.', 'me')]
    [MVCSwagResponses(200, 'data: id, username, display_name, must_change_password (true = senha tempor'#$00E1'ria: troque em POST /auth/password antes de usar o resto; as outras rotas respondem 403 PASSWORD-CHANGE-REQUIRED), must_setup_two_factor (true = o painel exige a confirma'#$00E7#$00E3'o em duas etapas: 403 TWO-FACTOR-SETUP-REQUIRED)')]
    [MVCSwagResponses(401, 'Sem sess'#$00E3'o (code SESSION)', TAdminErrorResponse)]
    procedure Me;

    [MVCPath('/v1/auth/password')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Acesso', 'Troca a pr'#$00F3'pria senha. As outras sess'#$00F5'es do usu'#$00E1'rio s'#$00E3'o encerradas; esta continua.', 'changePassword')]
    [MVCSwagParam(plBody, 'body', 'Senha atual e senha nova', TChangePasswordBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Senha trocada')]
    [MVCSwagResponses(422, 'Senha atual errada (WRONG-PASSWORD) ou senha nova fraca (WEAK-PASSWORD)', TAdminErrorResponse)]
    [MVCSwagResponses(429, 'Tentativas demais (THROTTLED)', TAdminErrorResponse)]
    procedure ChangePassword;
  end;

implementation

uses
  System.SysUtils,
  System.DateUtils,
  System.JSON,
  AdminAuthU,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminTwoFactorU,
  AdminUtilU;

{ A sessao aberta, como o painel a recebe (login e login/code). }
function SessionJson(const AToken: string; const AUser: TAdminUser): TJSONObject;
var
  LUserJson: TJSONObject;
begin
  Result := TJSONObject.Create;
  Result.AddPair('token', AToken);
  Result.AddPair('token_type', 'Bearer');
  Result.AddPair('expires_at', FormatDateTime('yyyy-mm-dd"T"hh:nn:ss"Z"', TTimeZone.Local.ToUniversalTime(Now) + GSessionMaxHours / 24));
  Result.AddPair('idle_timeout_minutes', TJSONNumber.Create(GSessionIdleMin));
  LUserJson := TJSONObject.Create;
  LUserJson.AddPair('id', TJSONNumber.Create(AUser.Id));
  LUserJson.AddPair('username', AUser.Username);
  LUserJson.AddPair('display_name', AUser.DisplayName);
  LUserJson.AddPair('must_change_password', TJSONBool.Create(AUser.MustChangePassword));
  LUserJson.AddPair('must_setup_two_factor', TJSONBool.Create(AUser.MustSetupTwoFactor));
  Result.AddPair('user', LUserJson);
end;

function CodesJson(const ACodes: TArray<string>): TJSONObject;
var
  LList: TJSONArray;
  LCode: string;
begin
  LList := TJSONArray.Create;
  for LCode in ACodes do
    LList.Add(LCode);
  Result := TJSONObject.Create;
  Result.AddPair('recovery_codes', LList);
end;

procedure TAdminAuthController.Health;
var
  LOk: Boolean;
  LData: TJSONObject;
begin
  try
    LOk := GDb.Ping;
  except
    LOk := False;
  end;
  LData := TJSONObject.Create;
  LData.AddPair('service', 'tramo-admin');
  LData.AddPair('version', ADMIN_VERSION);
  // a publicacao no ar: o painel mostra ao lado da data das telas, porque as duas sao publicadas em separado
  LData.AddPair('release', Trim(GCfg.Get('app.release', '')));
  LData.AddPair('environment', ServerEnvironment);
  if LOk then
  begin
    LData.AddPair('status', 'ok');
    RenderOk(LData);
  end
  else
  begin
    LData.Free;
    RenderFail(503, 'DB-DOWN', Pt('Sem acesso ao banco.'));
  end;
end;

procedure TAdminAuthController.Login;
var
  LBody, LData: TJSONObject;
  LToken: string;
  LUser: TAdminUser;
  LRetry: Integer;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    if (Trim(JStr(LBody, 'username')) = '') or (JStr(LBody, 'password') = '') then
      raise EAdminHttp.Create(400, 'VAL-LOGIN', Pt('Informe usu'#$00E1'rio e senha.'));
    if (Length(JStr(LBody, 'username')) > 80) or (Length(JStr(LBody, 'password')) > 200) then
      raise EAdminHttp.Create(400, 'VAL-LOGIN', Pt('Usu'#$00E1'rio ou senha longos demais.'));
    case AdminLogin(JStr(LBody, 'username'), JStr(LBody, 'password'), ClientIp, LToken, LUser, LRetry) of
      lrOk:
        RenderOk(SessionJson(LToken, LUser));
      lrCode:
        begin
          LData := TJSONObject.Create;
          LData.AddPair('two_factor_required', TJSONBool.Create(True));
          LData.AddPair('ticket', LToken);
          RenderOk(LData);
        end;
      lrThrottled:
        begin
          Context.Response.CustomHeaders.Values['Retry-After'] := IntToStr(LRetry);
          RenderFail(429, 'THROTTLED', Format(Pt('Tentativas demais. Tente de novo em %d segundos.'), [LRetry]));
        end;
    else
      RenderFail(401, 'LOGIN-INVALID', Pt('Usu'#$00E1'rio ou senha inv'#$00E1'lidos.'));
    end;
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAdminAuthController.LoginCode;
var
  LBody: TJSONObject;
  LToken: string;
  LUser: TAdminUser;
  LRetry: Integer;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    if (JStr(LBody, 'ticket') = '') or (Trim(JStr(LBody, 'code')) = '') then
      raise EAdminHttp.Create(400, 'VAL-LOGIN', Pt('Informe o c'#$00F3'digo.'));
    if Length(JStr(LBody, 'code')) > 40 then
      raise EAdminHttp.Create(400, 'VAL-LOGIN', Pt('C'#$00F3'digo longo demais.'));
    case LoginWithCode(JStr(LBody, 'ticket'), JStr(LBody, 'code'), ClientIp, LToken, LUser, LRetry) of
      clOk:
        RenderOk(SessionJson(LToken, LUser));
      clThrottled:
        begin
          Context.Response.CustomHeaders.Values['Retry-After'] := IntToStr(LRetry);
          RenderFail(429, 'THROTTLED', Format(Pt('Tentativas demais. Tente de novo em %d segundos.'), [LRetry]));
        end;
      clExpired:
        RenderFail(401, 'TICKET-EXPIRED', Pt('O tempo para digitar o c'#$00F3'digo acabou. Entre com a senha de novo.'));
    else
      RenderFail(401, 'CODE-INVALID', Pt('O c'#$00F3'digo n'#$00E3'o confere. Cada c'#$00F3'digo vale uma vez; espere o pr'#$00F3'ximo aparecer no aplicativo.'));
    end;
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAdminAuthController.TwoFactor;
begin
  try
    RenderDataText(200, TwoFactorStatusJson(Authenticate));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminAuthController.TwoFactorSetup;
var
  LUser: TAdminUser;
  LBody, LData: TJSONObject;
  LSecret, LUri: string;
begin
  LBody := nil;
  try
    LUser := Authenticate;
    LBody := ReadBody;
    BeginTwoFactor(LUser, Copy(JStr(LBody, 'password'), 1, 200), ClientIp, LSecret, LUri);
    LData := TJSONObject.Create;
    LData.AddPair('secret', LSecret);
    LData.AddPair('uri', LUri);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAdminAuthController.TwoFactorConfirm;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LUser := Authenticate;
    LBody := ReadBody;
    RenderOk(CodesJson(ConfirmTwoFactor(LUser, Copy(JStr(LBody, 'code'), 1, 40), ClientIp, BearerToken)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAdminAuthController.TwoFactorRecovery;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LUser := Authenticate;
    LBody := ReadBody;
    RenderOk(CodesJson(NewRecoveryCodes(LUser, Copy(JStr(LBody, 'code'), 1, 40), ClientIp)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAdminAuthController.TwoFactorDisable;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LUser := Authenticate;
    LBody := ReadBody;
    DisableTwoFactor(LUser, Copy(JStr(LBody, 'password'), 1, 200), Copy(JStr(LBody, 'code'), 1, 40), ClientIp);
    RenderDataText(200, TwoFactorStatusJson(LUser));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAdminAuthController.Logout;
var
  LUser: TAdminUser;
  LData: TJSONObject;
begin
  try
    LUser := Authenticate;
    AdminLogout(BearerToken);
    AuditAdd(nil, LUser.Username, 'logout', 'session', '', ClientIp, '{}');
    LData := TJSONObject.Create;
    LData.AddPair('logged_out', TJSONBool.Create(True));
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminAuthController.Me;
var
  LUser: TAdminUser;
  LData: TJSONObject;
begin
  try
    LUser := Authenticate;
    LData := TJSONObject.Create;
    LData.AddPair('id', TJSONNumber.Create(LUser.Id));
    LData.AddPair('username', LUser.Username);
    LData.AddPair('display_name', LUser.DisplayName);
    LData.AddPair('must_change_password', TJSONBool.Create(LUser.MustChangePassword));
    LData.AddPair('must_setup_two_factor', TJSONBool.Create(LUser.MustSetupTwoFactor));
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminAuthController.ChangePassword;
var
  LUser: TAdminUser;
  LBody, LData: TJSONObject;
  LReason: string;
  LRetry: Integer;
begin
  LBody := nil;
  try
    LUser := Authenticate;
    LBody := ReadBody;
    if (JStr(LBody, 'current_password') = '') or (JStr(LBody, 'new_password') = '') then
      raise EAdminHttp.Create(400, 'VAL-PASSWORD', Pt('Informe a senha atual e a senha nova.'));
    if (Length(JStr(LBody, 'current_password')) > 200) or (Length(JStr(LBody, 'new_password')) > 200) then
      raise EAdminHttp.Create(400, 'VAL-PASSWORD', Pt('Senha longa demais.'));
    case AdminChangePassword(LUser, JStr(LBody, 'current_password'), JStr(LBody, 'new_password'), ClientIp,
      BearerToken, LReason, LRetry) of
      crOk:
        begin
          LData := TJSONObject.Create;
          LData.AddPair('changed', TJSONBool.Create(True));
          RenderOk(LData);
        end;
      crThrottled:
        begin
          Context.Response.CustomHeaders.Values['Retry-After'] := IntToStr(LRetry);
          RenderFail(429, 'THROTTLED', Format(Pt('Tentativas demais. Tente de novo em %d segundos.'), [LRetry]));
        end;
      crWrongCurrent:
        RenderFail(422, 'WRONG-PASSWORD', Pt('A senha atual n'#$00E3'o confere.'));
    else
      RenderFail(422, 'WEAK-PASSWORD', LReason);
    end;
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

end.
