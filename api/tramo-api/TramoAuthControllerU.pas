unit TramoAuthControllerU;

// Cadastro, confirmacao de e-mail, login, renovacao, saida e recuperacao de senha. Sessao = JWT HS256 do Framework
// (15 min) + refresh rotativo (7 dias), ambos guardados no Redis. Respostas no padrao do front (success mais data).

interface

uses
  System.SysUtils,
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/auth')]
  TAuthController = class(TTramoController)
  private
    procedure LogRefreshRefused(const AToken: string; const E: Exception);
  public
    // POST com email, password e name (opcional) -> 201 com user, session e email_confirmation_required.
    // Cria auth.users; o gatilho cria escritorio e perfil owner (ou adota o convite de equipe). Com confirmacao de
    // e-mail exigida (padrao), session e null: a pessoa confirma pelo link e depois faz login.
    [MVCPath('/register')]
    [MVCHTTPMethod([httpPOST])]
    procedure Register;

    // POST com token (do link enviado por e-mail) e password -> 200 com verified e email. Depois disso o login funciona.
    [MVCPath('/verify-email')]
    [MVCHTTPMethod([httpPOST])]
    procedure VerifyEmail;

    // POST com email -> 200 SEMPRE igual (nao revela se a conta existe). Reenvia o link se a conta nao foi confirmada.
    [MVCPath('/resend-confirmation')]
    [MVCHTTPMethod([httpPOST])]
    procedure ResendConfirmation;

    // POST com email e password -> 200 + sessao. 403 AUTH-EMAIL-NOT-CONFIRMED se a senha esta certa e o e-mail nao.
    [MVCPath('/login')]
    [MVCHTTPMethod([httpPOST])]
    procedure Login;

    // POST com refresh_token -> 200 + sessao nova (o refresh usado deixa de valer)
    [MVCPath('/refresh')]
    [MVCHTTPMethod([httpPOST])]
    procedure Refresh;

    // POST (Bearer opcional) -> 200. Idempotente: sair com token ja invalido tambem devolve 200.
    [MVCPath('/logout')]
    [MVCHTTPMethod([httpPOST])]
    procedure Logout;

    // POST com email -> 200 SEMPRE igual (nao revela se a conta existe). Manda o link de redefinicao se a conta existe.
    [MVCPath('/forgot-password')]
    [MVCHTTPMethod([httpPOST])]
    procedure ForgotPassword;

    // POST com token e password -> 200. Define a senha nova, confirma o e-mail e derruba todas as sessoes.
    [MVCPath('/reset-password')]
    [MVCHTTPMethod([httpPOST])]
    procedure ResetPassword;

    // GET ?token= (do link do convite de equipe) -> 200 com email, full_name, office_name e role_label. Nao gasta o link.
    [MVCPath('/team-invitation')]
    [MVCHTTPMethod([httpGET])]
    procedure TeamInvitation;

    // POST com token, password e full_name (opcional) -> 200 + sessao. Cria a conta ja confirmada e adota o convite.
    [MVCPath('/team-invitation/accept')]
    [MVCHTTPMethod([httpPOST])]
    procedure AcceptTeamInvite;
  end;

implementation

uses
  System.JSON,
  Fwk.Auth,
  Fwk.Auth.Errors,
  TramoGlobalsU,
  TramoAccountU,
  TramoAuthFlowsU,
  TramoRequestCtxU,
  TramoUtilU;

function SessionJson(const APair: TFwkTokenPair; const AUserId, AEmail: string): TJSONObject;
var
  LUser: TJSONObject;
begin
  LUser := TJSONObject.Create;
  LUser.AddPair('id', AUserId);
  LUser.AddPair('email', AEmail);
  Result := TJSONObject.Create;
  Result.AddPair('access_token', APair.AccessToken);
  Result.AddPair('refresh_token', APair.RefreshToken);
  Result.AddPair('expires_in', TJSONNumber.Create(APair.ExpiresIn));
  Result.AddPair('token_type', APair.TokenType);
  Result.AddPair('user', LUser);
end;

function AckJson(const AName: string): TJSONObject;
begin
  Result := TJSONObject.Create;
  Result.AddPair(AName, TJSONBool.Create(True));
end;

procedure TAuthController.Register;
var
  LBody, LData, LUser: TJSONObject;
  LEmail, LPassword, LName: string;
  LPair: TFwkTokenPair;
  LReg: TTramoRegistration;

  // caixinha do cadastro: so um verdadeiro ou falso de verdade conta como resposta
  function Answer(const AField: string): string;
  begin
    Result := '';
    if LBody.GetValue(AField) is TJSONBool then
      Result := LowerCase(BoolToStr(TJSONBool(LBody.GetValue(AField)).AsBoolean, True));
  end;

begin
  LBody := nil;
  try
    LBody := ReadBody;
    LEmail := LowerCase(Trim(JsonStr(LBody, 'email')));
    LPassword := JsonStr(LBody, 'password');
    LName := JsonStr(LBody, 'name', JsonStr(LBody, 'full_name'));
    LReg := RegisterAccount(LEmail, LPassword, LName, Answer('contact_consent'), Answer('news_consent'),
      JsonStr(LBody, 'office_name'));

    LData := TJSONObject.Create;
    LUser := TJSONObject.Create;
    LUser.AddPair('id', LReg.UserId);
    LUser.AddPair('email', LEmail);
    LData.AddPair('user', LUser);
    LData.AddPair('email_confirmation_required', TJSONBool.Create(LReg.ConfirmationRequired));
    if LReg.ConfirmationRequired then
      LData.AddPair('session', TJSONNull.Create)
    else
    begin
      LPair := LoginWithPassword(LEmail, LPassword, Context.Request.ClientIp);
      LData.AddPair('session', SessionJson(LPair, LReg.UserId, LEmail));
    end;
    RenderCreated(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAuthController.VerifyEmail;
var
  LBody, LData: TJSONObject;
  LToken, LEmail: string;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    LToken := Trim(JsonStr(LBody, 'token'));
    if LToken = '' then
      raise ETramoHttp.Create(400, 'VAL-TOKEN', Pt('token \u00e9 obrigat\u00f3rio'));
    LEmail := VerifyEmailToken(LToken, JsonStr(LBody, 'password'));
    LData := AckJson('verified');
    LData.AddPair('email', LEmail);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAuthController.ResendConfirmation;
var
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    RequestConfirmationResend(JsonStr(LBody, 'email'));
    RenderOk(AckJson('sent'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAuthController.Login;
var
  LBody: TJSONObject;
  LEmail, LPassword: string;
  LPair: TFwkTokenPair;
  LPayload: TFwkTokenPayload;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    LEmail := LowerCase(Trim(JsonStr(LBody, 'email')));
    LPassword := JsonStr(LBody, 'password');
    if (LEmail = '') or (LPassword = '') then
      raise ETramoHttp.Create(400, 'VAL-LOGIN', Pt('E-mail e senha s\u00e3o obrigat\u00f3rios'));
    LPair := LoginWithPassword(LEmail, LPassword, Context.Request.ClientIp);
    LPayload := GAuth.ValidateToken(LPair.AccessToken);
    RenderOk(SessionJson(LPair, LPayload.UserId, LEmail));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAuthController.Refresh;
var
  LBody: TJSONObject;
  LToken: string;
  LPair: TFwkTokenPair;
  LPayload: TFwkTokenPayload;
  LAccount: TTramoAccount;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    LToken := JsonStr(LBody, 'refresh_token');
    if LToken = '' then
      raise ETramoHttp.Create(400, 'VAL-REFRESH', Pt('refresh_token \u00e9 obrigat\u00f3rio'));
    LPair := GAuth.RefreshToken(LToken);
    LPayload := GAuth.ValidateToken(LPair.AccessToken);
    { Renovar nao pode reviver conta arquivada ou bloqueada depois do login. }
    if (not FindAccountById(LPayload.UserId, LAccount)) or LAccount.Banned or (not LAccount.Active) then
    begin
      GAuth.Logout(LPair.AccessToken);
      GAuth.Logout(LPair.RefreshToken);
      raise ETramoHttp.Create(401, cErrAUTH001, Pt('Sess\u00e3o inv\u00e1lida'));
    end;
    CtxSetUser(LAccount.Id);
    RenderOk(SessionJson(LPair, LAccount.Id, LAccount.Email));
  except
    on E: Exception do
    begin
      LogRefreshRefused(LToken, E);
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

{ Diagnostico do refresh recusado (ex.: "ja utilizado", que faz o Framework encerrar TODAS as sessoes da conta): o
  "sub" do token, lido SEM conferir a assinatura, vai so para o log (user_id_unverified). Assim o painel liga dois
  refresh simultaneos da mesma pessoa ao logout geral. Nao muda a resposta. }
procedure TAuthController.LogRefreshRefused(const AToken: string; const E: Exception);
var
  LJson: TJSONObject;
  LSub: string;
begin
  if (GLog = nil) or (AToken = '') then
    Exit;
  LSub := JwtClaimUnverified(AToken, 'sub');
  LJson := TJSONObject.Create;
  try
    LJson.AddPair('kind', 'auth');
    AddRequestFields(LJson);
    if IsUuid(LSub) then
      LJson.AddPair('user_id_unverified', LowerCase(LSub));
    LJson.AddPair('error_class', E.ClassName);
    LJson.AddPair('error_message', Copy(E.Message, 1, 300));
    GLog.Warn('refresh recusado', LJson);
  finally
    LJson.Free;
  end;
end;

procedure TAuthController.Logout;
var
  LHeader, LRefresh: string;
  LBody: TJSONValue;
begin
  try
    LHeader := Context.Request.Headers['Authorization'];
    if LHeader.StartsWith('Bearer ', True) then
      try
        GAuth.Logout(Trim(Copy(LHeader, 8, MaxInt)));
      except
        on EFwkAuthModuleError do
          ; { token ja invalido ou expirado: sair continua sendo sucesso }
      end;
    { O refresh token (7 dias) tambem morre aqui; sem isso ele seguiria renovando a sessao depois do logout. }
    LRefresh := '';
    LBody := nil;
    if Trim(Context.Request.Body) <> '' then
      LBody := TJSONObject.ParseJSONValue(Context.Request.Body);
    try
      if LBody is TJSONObject then
        LRefresh := JsonStr(TJSONObject(LBody), 'refresh_token');
    finally
      LBody.Free;
    end;
    if LRefresh <> '' then
      try
        GAuth.Logout(LRefresh);
      except
        on EFwkAuthModuleError do
          ;
      end;
    RenderOk(TJSONObject.Create);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAuthController.ForgotPassword;
var
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    RequestPasswordReset(JsonStr(LBody, 'email'));
    RenderOk(AckJson('sent'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAuthController.ResetPassword;
var
  LBody: TJSONObject;
  LToken: string;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    LToken := Trim(JsonStr(LBody, 'token'));
    if LToken = '' then
      raise ETramoHttp.Create(400, 'VAL-TOKEN', Pt('token \u00e9 obrigat\u00f3rio'));
    ResetPasswordWithToken(LToken, JsonStr(LBody, 'password'));
    RenderOk(AckJson('reset'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TAuthController.TeamInvitation;
var
  LInvite: TTramoInvitation;
  LData: TJSONObject;
begin
  try
    LInvite := ReadTeamInvitation(Trim(Context.Request.QueryStringParam('token')));
    LData := TJSONObject.Create;
    LData.AddPair('email', LInvite.Email);
    LData.AddPair('full_name', LInvite.FullName);
    LData.AddPair('office_name', LInvite.OfficeName);
    LData.AddPair('role_label', LInvite.RoleLabel);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAuthController.AcceptTeamInvite;
var
  LBody: TJSONObject;
  LToken, LPassword: string;
  LPair: TFwkTokenPair;
  LPayload: TFwkTokenPayload;
  LAccount: TTramoAccount;
begin
  LBody := nil;
  try
    LBody := ReadBody;
    LToken := Trim(JsonStr(LBody, 'token'));
    LPassword := JsonStr(LBody, 'password');
    if LToken = '' then
      raise ETramoHttp.Create(400, 'VAL-TOKEN', Pt('token \u00e9 obrigat\u00f3rio'));
    LPair := AcceptTeamInvitation(LToken, JsonStr(LBody, 'full_name'), LPassword, Context.Request.ClientIp);
    LPayload := GAuth.ValidateToken(LPair.AccessToken);
    if not FindAccountById(LPayload.UserId, LAccount) then
      raise ETramoHttp.Create(401, cErrAUTH001, Pt('Sess\u00e3o inv\u00e1lida'));
    RenderOk(SessionJson(LPair, LAccount.Id, LAccount.Email));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

end.
