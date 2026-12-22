unit AdminMiddlewareU;

// Porta de entrada do tramo-admin:
//   - cabecalhos de seguranca em toda resposta (nada de cache; so JSON; sem iframe). A tela do Swagger (so quando
//     ligada) recebe uma politica propria, que deixa rodar os arquivos dela, e so;
//   - X-Request-Id: o do pedido (se for valido) ou um novo; volta na resposta, no erro e no log;
//   - uma linha de acesso em JSON por pedido de API (metodo, rota, status, tempo, usuario), sem corpo, sem token e sem
//     senha. A checagem de login fica nos controllers (Authenticate), que e o que o Swagger mostra.

interface

uses
  MVCFramework;

type
  TAdminMiddleware = class(TInterfacedObject, IMVCMiddleware)
  public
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
  System.Diagnostics,
  MVCFramework.Commons,
  AdminGlobalsU,
  AdminUtilU;

const
  API_PREFIX = '/admin-api';
  CSP_API = 'default-src ''none''; frame-ancestors ''none''; base-uri ''none''';
  { O Swagger UI usa estilo em atributo (React): precisa de 'unsafe-inline' em style-src, so nessa tela. }
  CSP_SWAGGER = 'default-src ''self''; script-src ''self''; style-src ''self'' ''unsafe-inline''; img-src ''self'' data:; ' +
    'connect-src ''self''; font-src ''self'' data:; frame-ancestors ''none''; base-uri ''self''; object-src ''none''';

function ValidRequestId(const AValue: string): Boolean;
var
  C: Char;
begin
  Result := (Length(AValue) >= 8) and (Length(AValue) <= 64);
  if not Result then
    Exit;
  for C in AValue do
    if not CharInSet(C, ['A'..'Z', 'a'..'z', '0'..'9', '-', '_']) then
      Exit(False);
end;

function ClientIpOf(AContext: TWebContext): string;
var
  LFwd: string;
  LComma: Integer;
begin
  LFwd := Trim(AContext.Request.Headers['X-Forwarded-For']);
  LComma := Pos(',', LFwd);
  if LComma > 0 then
    LFwd := Trim(Copy(LFwd, 1, LComma - 1));
  if LFwd <> '' then
    Result := Copy(LFwd, 1, 64)
  else
    Result := AContext.Request.ClientIp;
end;

procedure TAdminMiddleware.OnBeforeRouting(AContext: TWebContext; var AHandled: Boolean);
var
  LPath, LId: string;
begin
  LPath := AContext.Request.PathInfo;

  LId := Trim(AContext.Request.Headers['X-Request-Id']);
  if not ValidRequestId(LId) then
    LId := SecureRandomHex(8);
  AContext.Data['request_id'] := LId;
  AContext.Data['t0'] := IntToStr(TStopwatch.GetTimeStamp);
  AContext.Response.CustomHeaders.Values['X-Request-Id'] := LId;

  AContext.Response.CustomHeaders.Values['X-Content-Type-Options'] := 'nosniff';
  AContext.Response.CustomHeaders.Values['X-Frame-Options'] := 'DENY';
  AContext.Response.CustomHeaders.Values['Referrer-Policy'] := 'no-referrer';
  AContext.Response.CustomHeaders.Values['Cache-Control'] := 'no-store';
  if LPath.StartsWith(API_PREFIX + '/swagger/') or (LPath = API_PREFIX + '/swagger') then
    AContext.Response.CustomHeaders.Values['Content-Security-Policy'] := CSP_SWAGGER
  else
    AContext.Response.CustomHeaders.Values['Content-Security-Policy'] := CSP_API;

  { Swagger ligado: /admin-api/swagger vira /admin-api/swagger/ (a tela usa caminhos relativos). }
  if GSwaggerEnabled and (LPath = API_PREFIX + '/swagger') then
  begin
    AContext.Response.StatusCode := 301;
    AContext.Response.CustomHeaders.Values['Location'] := API_PREFIX + '/swagger/';
    AHandled := True;
    Exit;
  end;

  if not LPath.StartsWith(API_PREFIX) then
  begin
    AContext.Response.StatusCode := 404;
    AContext.Response.ContentType := 'application/json; charset=utf-8';
    AContext.Response.Content := '{"success":false,"error":"N'#$00E3'o encontrado","code":"NOT-FOUND","request_id":"' + LId + '"}';
    AHandled := True;
  end;
end;

procedure TAdminMiddleware.OnBeforeControllerAction(AContext: TWebContext;
  const AControllerQualifiedClassName: string; const AActionName: string; var AHandled: Boolean);
begin
end;

procedure TAdminMiddleware.OnAfterControllerAction(AContext: TWebContext;
  const AControllerQualifiedClassName: string; const AActionName: string; const AHandled: Boolean);
var
  LCtx: TJSONObject;
  LPath, LUser, LCode, LT0: string;
  LStatus: Integer;
  LMs: Int64;
begin
  if GLog = nil then
    Exit;
  LPath := Copy(AContext.Request.PathInfo, 1, 200);
  LStatus := AContext.Response.StatusCode;
  { O healthcheck do Docker bate a cada 30 s: so entra no log quando falha. }
  if (LPath = API_PREFIX + '/health') and (LStatus < 400) then
    Exit;
  LMs := 0;
  if AContext.Data.TryGetValue('t0', LT0) then
    LMs := ((TStopwatch.GetTimeStamp - StrToInt64Def(LT0, 0)) * 1000) div TStopwatch.Frequency;
  LCtx := TJSONObject.Create;
  try
    LCtx.AddPair('kind', 'access');
    LCtx.AddPair('request_id', AContext.Data['request_id']);
    LCtx.AddPair('method', AContext.Request.HTTPMethodAsString);
    LCtx.AddPair('path', LPath);
    LCtx.AddPair('status', TJSONNumber.Create(LStatus));
    LCtx.AddPair('duration_ms', TJSONNumber.Create(LMs));
    LCtx.AddPair('ip', ClientIpOf(AContext));
    if AContext.Data.TryGetValue('admin_user', LUser) then
      LCtx.AddPair('user', LUser);
    if AContext.Data.TryGetValue('err_code', LCode) then
      LCtx.AddPair('code', LCode);
    if LStatus >= 500 then
      GLog.Warn('Pedido terminou com erro', LCtx)
    else
      GLog.Info('Pedido', LCtx);
  finally
    LCtx.Free;
  end;
end;

procedure TAdminMiddleware.OnAfterRouting(AContext: TWebContext; const AHandled: Boolean);
begin
end;

end.
