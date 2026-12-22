unit AuditMiddlewareU;

// Porta de entrada do painel:
//   - cabecalhos de seguranca em toda resposta (CSP so 'self', sem script inline; nosniff; sem cache; sem iframe);
//   - a tela: so os tres arquivos de www/ (index.html, app.js, app.css), lidos no boot. Nada de servir pasta;
//   - /auditoria/api/*: exige o cabecalho X-Audit: 1 (um formulario de outro site nao consegue manda-lo) e, menos no
//     login e no health, uma sessao valida (cookie tramo_audit). O usuario fica em Context.Data['audit_user'].

interface

uses
  MVCFramework;

type
  TAuditMiddleware = class(TInterfacedObject, IMVCMiddleware)
  public
    procedure OnBeforeRouting(AContext: TWebContext; var AHandled: Boolean);
    procedure OnBeforeControllerAction(AContext: TWebContext; const AControllerQualifiedClassName: string;
      const AActionName: string; var AHandled: Boolean);
    procedure OnAfterControllerAction(AContext: TWebContext; const AControllerQualifiedClassName: string;
      const AActionName: string; const AHandled: Boolean);
    procedure OnAfterRouting(AContext: TWebContext; const AHandled: Boolean);
  end;

{ Le www/index.html, app.js e app.css para a memoria. Chamar uma vez no boot. }
procedure LoadAuditPages(const AWwwDir: string);

implementation

uses
  System.SysUtils,
  System.IOUtils,
  System.Generics.Collections,
  MVCFramework.Commons,
  AuditUtilU,
  AuditUsersU;

const
  CSP = 'default-src ''self''; script-src ''self''; style-src ''self''; img-src ''self'' data:; ' +
    'connect-src ''self''; font-src ''self''; frame-ancestors ''none''; base-uri ''self''; form-action ''self''; ' +
    'object-src ''none''';
  API_PREFIX = '/auditoria/api/';

var
  GPages: TDictionary<string, string>;
  GTypes: TDictionary<string, string>;

procedure LoadAuditPages(const AWwwDir: string);

  procedure Add(const APath, AFile, AType: string);
  begin
    GPages.AddOrSetValue(APath, TFile.ReadAllText(TPath.Combine(AWwwDir, AFile), TEncoding.UTF8));
    GTypes.AddOrSetValue(APath, AType);
  end;

begin
  Add('/auditoria/', 'index.html', 'text/html; charset=utf-8');
  Add('/auditoria/index.html', 'index.html', 'text/html; charset=utf-8');
  Add('/auditoria/app.js', 'app.js', 'text/javascript; charset=utf-8');
  Add('/auditoria/app.css', 'app.css', 'text/css; charset=utf-8');
  { Ajuda: as abas, a analise com IA e os erros mais provaveis. Sem dados do log (pode abrir sem login). }
  Add('/auditoria/ajuda.html', 'ajuda.html', 'text/html; charset=utf-8');
end;

procedure SendJsonFail(AContext: TWebContext; const AStatus: Integer; const ACode, AMessage: string);
begin
  AContext.Response.StatusCode := AStatus;
  AContext.Response.ContentType := 'application/json; charset=utf-8';
  AContext.Response.Content := '{"success":false,"error":"' + AMessage + '","code":"' + ACode + '"}';
end;

procedure TAuditMiddleware.OnBeforeRouting(AContext: TWebContext; var AHandled: Boolean);
var
  LPath, LUser: string;
begin
  AContext.Response.CustomHeaders.Values['Content-Security-Policy'] := CSP;
  AContext.Response.CustomHeaders.Values['X-Content-Type-Options'] := 'nosniff';
  AContext.Response.CustomHeaders.Values['X-Frame-Options'] := 'DENY';
  AContext.Response.CustomHeaders.Values['Referrer-Policy'] := 'no-referrer';
  AContext.Response.CustomHeaders.Values['Cache-Control'] := 'no-store';

  LPath := AContext.Request.PathInfo;

  { A tela }
  if (LPath = '/') or (LPath = '/auditoria') then
  begin
    AContext.Response.StatusCode := 301;
    AContext.Response.CustomHeaders.Values['Location'] := '/auditoria/';
    AHandled := True;
    Exit;
  end;
  if GPages.ContainsKey(LPath) then
  begin
    if not SameText(AContext.Request.HTTPMethodAsString, 'GET') then
    begin
      AContext.Response.StatusCode := 405;
      AHandled := True;
      Exit;
    end;
    AContext.Response.StatusCode := 200;
    AContext.Response.ContentType := GTypes[LPath];
    AContext.Response.Content := GPages[LPath];
    AHandled := True;
    Exit;
  end;

  if not LPath.StartsWith(API_PREFIX) then
  begin
    AContext.Response.StatusCode := 404;
    AHandled := True;
    Exit;
  end;

  { A API do painel }
  if LPath = API_PREFIX + 'health' then
    Exit;
  if AContext.Request.Headers['X-Audit'] <> '1' then
  begin
    SendJsonFail(AContext, 403, 'CSRF', 'Pedido recusado');
    AHandled := True;
    Exit;
  end;
  if LPath = API_PREFIX + 'login' then
    Exit;
  LUser := AuditSessionUser(CookieFromHeader(AContext.Request.Headers['Cookie'], 'tramo_audit'));
  if LUser = '' then
  begin
    SendJsonFail(AContext, 401, 'SESSION', 'Entre de novo');
    AHandled := True;
    Exit;
  end;
  AContext.Data['audit_user'] := LUser;
end;

procedure TAuditMiddleware.OnBeforeControllerAction(AContext: TWebContext;
  const AControllerQualifiedClassName: string; const AActionName: string; var AHandled: Boolean);
begin
end;

procedure TAuditMiddleware.OnAfterControllerAction(AContext: TWebContext;
  const AControllerQualifiedClassName: string; const AActionName: string; const AHandled: Boolean);
begin
end;

procedure TAuditMiddleware.OnAfterRouting(AContext: TWebContext; const AHandled: Boolean);
begin
end;

initialization
  GPages := TDictionary<string, string>.Create;
  GTypes := TDictionary<string, string>.Create;

finalization
  GTypes.Free;
  GPages.Free;

end.
