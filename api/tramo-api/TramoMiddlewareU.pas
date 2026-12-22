unit TramoMiddlewareU;

// Cabecalhos de seguranca em TODA resposta da API e limite de pedidos por IP nas rotas publicas de autenticacao.
// O CORS (quais sites do navegador podem chamar a API) usa o TMVCCORSMiddleware do DMVC, configurado em WebModuleU com
// tramo.cors_origins.

interface

uses
  MVCFramework,
  Fwk.RateLimiter;

type
  TTramoSecurityHeaders = class(TInterfacedObject, IMVCMiddleware)
  private
    FAuthLimiter: IFwkLimiter;
  public
    constructor Create;
    procedure OnBeforeRouting(AContext: TWebContext; var AHandled: Boolean);
    procedure OnBeforeControllerAction(AContext: TWebContext; const AControllerQualifiedClassName: string;
      const AActionName: string; var AHandled: Boolean);
    procedure OnAfterControllerAction(AContext: TWebContext; const AControllerQualifiedClassName: string;
      const AActionName: string; const AHandled: Boolean);
    procedure OnAfterRouting(AContext: TWebContext; const AHandled: Boolean);
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  System.Math,
  MVCFramework.Commons,
  Fwk.RateLimiter.Types,
  TramoGlobalsU,
  TramoAccountU,
  TramoRequestCtxU,
  TramoUtilU;

const
  JSON_BODY_LIMIT = 5 * 1024 * 1024;

// So as rotas de envio de arquivo aceitam corpo grande (o motor aceita ate 30 MiB, para os 25 MB do arquivo do projeto): o resto
// continua com o limite de 5 MiB que sempre teve. Na VPS o nginx repete a regra (client_max_body_size por location).
function IsUploadPath(const APath: string): Boolean;
begin
  Result := APath.StartsWith('/api/v1/files/') or APath.EndsWith('/upload') or APath.EndsWith('/image');
end;

{ Rotas publicas que custam bcrypt, mandam e-mail ou testam um link: login, cadastro, esqueci a senha, reenviar,
  confirmar e o convite de equipe. O limite por conta (e-mail) ja existe no login; este e por IP, contra quem varre
  muitas contas, chuta links ou dispara e-mails para terceiros. }
function IsAuthLimitedPath(const APath: string): Boolean;
begin
  Result := (APath = '/api/v1/auth/login') or (APath = '/api/v1/auth/register') or
    (APath = '/api/v1/auth/forgot-password') or (APath = '/api/v1/auth/resend-confirmation') or
    (APath = '/api/v1/auth/verify-email') or (APath = '/api/v1/auth/reset-password') or
    (APath = '/api/v1/auth/team-invitation') or (APath = '/api/v1/auth/team-invitation/accept');
end;

{ O campo email do corpo JSON do login (vazio se o corpo nao serve). }
function LoginEmailOf(const ABody: string): string;
var
  LValue: TJSONValue;
begin
  Result := '';
  LValue := TJSONObject.ParseJSONValue(ABody);
  try
    if LValue is TJSONObject then
      Result := TJSONObject(LValue).GetValue<string>('email', '');
  finally
    LValue.Free;
  end;
end;

constructor TTramoSecurityHeaders.Create;
begin
  inherited Create;
  { Janela deslizante; 0 desliga. Atras do nginx, o IP vem do X-Forwarded-For que ELE escreve (proxy_set_header). }
  if Round(GCfg.GetNumber('tramo.auth_ip_limit', 30)) > 0 then
    FAuthLimiter := GRateLimiter.CreateLimiter(TFwkRateLimitConfig.Create(rlaSlidingWindow,
      Round(GCfg.GetNumber('tramo.auth_ip_limit', 30)), Round(GCfg.GetNumber('tramo.auth_ip_window_s', 60))));
end;

procedure TTramoSecurityHeaders.OnBeforeRouting(AContext: TWebContext; var AHandled: Boolean);
begin
  { O id da requisicao volta em toda resposta (antes do 413 abaixo): e o "codigo do erro" que a pessoa informa e que o
    painel de auditoria procura. }
  if CurrentCtx <> nil then
  begin
    AContext.Response.CustomHeaders.Values['X-Request-Id'] := CurrentRequestId;
    AContext.Data['request_id'] := CurrentRequestId;
  end;
  if (AContext.Request.ContentLength > JSON_BODY_LIMIT) and not IsUploadPath(AContext.Request.PathInfo) then
    raise EMVCException.CreateFmt(http_status.RequestEntityTooLarge, 'Request size exceeded the max allowed size [%d KiB]', [JSON_BODY_LIMIT div 1024]);
  { nosniff: o navegador nao reinterpreta JSON como HTML. no-store: resposta com token ou dado pessoal nao fica em
    cache. Vary: Origin: o CORS devolve cabecalhos diferentes por origem. }
  AContext.Response.CustomHeaders.Values['X-Content-Type-Options'] := 'nosniff';
  AContext.Response.CustomHeaders.Values['Cache-Control'] := 'no-store';
  AContext.Response.CustomHeaders.Values['Referrer-Policy'] := 'no-referrer';
  AContext.Response.CustomHeaders.Values['Vary'] := 'Origin';
end;

procedure TTramoSecurityHeaders.OnBeforeControllerAction(AContext: TWebContext;
  const AControllerQualifiedClassName: string; const AActionName: string; var AHandled: Boolean);
var
  LLimit: TFwkRateLimitResult;
  LBucket, LWait, LText: string;
  LLockErr: ETramoHttp;
  LJson: TJSONObject;
begin
  CtxSetRoute(AControllerQualifiedClassName + '.' + AActionName);
  { Aqui (e nao no OnBeforeRouting) para que o 429 ja saia com os cabecalhos de CORS: sem eles o navegador esconde a
    resposta e o front mostraria erro de rede. }
  if (FAuthLimiter <> nil) and SameText(AContext.Request.HTTPMethodAsString, 'POST')
    and IsAuthLimitedPath(AContext.Request.PathInfo) then
  begin
    { Dois contadores: o login e o resto (cadastro, esqueci a senha, reenviar, confirmar, redefinir). Assim quem
      gastou o limite errando o login ainda consegue pedir a recuperacao, que e a saida do bloqueio da conta. }
    if AContext.Request.PathInfo = '/api/v1/auth/login' then
      LBucket := 'authip:login:'
    else
      LBucket := 'authip:conta:';
    LLimit := GRateLimiter.Consume(FAuthLimiter, LBucket + AContext.Request.ClientIp);
    if not LLimit.Allowed then
    begin
      if LLimit.RetryAfter <= 90 then
        LWait := IntToStr(Max(1, LLimit.RetryAfter)) + ' segundos'
      else
        LWait := IntToStr((LLimit.RetryAfter + 59) div 60) + ' minutos';
      { Login com a conta ja bloqueada: o erro do bloqueio (quando sera liberada) vale mais que o do limite da rede.
        Continua 429 e a senha nao e conferida. }
      LLockErr := nil;
      if LBucket = 'authip:login:' then
        LLockErr := LoginLockError(LoginEmailOf(AContext.Request.Body));
      LJson := TJSONObject.Create;
      try
        LJson.AddPair('success', TJSONBool.Create(False));
        if LLockErr <> nil then
        begin
          LJson.AddPair('error', LLockErr.Message);
          LJson.AddPair('code', LLockErr.Code);
          if LLockErr.Data <> nil then
            LJson.AddPair('data', LLockErr.TakeData);
        end
        else
        begin
          LJson.AddPair('error', Pt('Muitas tentativas a partir desta rede. Tente de novo em ') + LWait + '.');
          LJson.AddPair('code', 'RATE-LIMIT');
        end;
        if CurrentCtx <> nil then
          LJson.AddPair('request_id', CurrentRequestId);
        CtxSetError(LJson.GetValue<string>('code', 'RATE-LIMIT'), LJson.GetValue<string>('error', ''));
        LText := LJson.ToJSON;
      finally
        LJson.Free;
        LLockErr.Free;
      end;
      AContext.Response.StatusCode := 429;
      AContext.Response.CustomHeaders.Values['Retry-After'] := IntToStr(LLimit.RetryAfter);
      AContext.Response.ContentType := 'application/json; charset=utf-8';
      AContext.Response.Content := LText;
      AHandled := True;
      Exit;
    end;
  end;
end;

procedure TTramoSecurityHeaders.OnAfterControllerAction(AContext: TWebContext;
  const AControllerQualifiedClassName: string; const AActionName: string; const AHandled: Boolean);
begin
end;

procedure TTramoSecurityHeaders.OnAfterRouting(AContext: TWebContext; const AHandled: Boolean);
begin
  { Roda tambem depois do tratador global de excecao do DMVC: o status aqui e o que vai para o cliente. }
  CtxSetStatus(AContext.Response.StatusCode);
  CtxSetStage(tsRender);
end;

end.
