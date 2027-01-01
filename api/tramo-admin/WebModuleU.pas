unit WebModuleU;

interface

uses
  System.SysUtils,
  System.Classes,
  Web.HTTPApp,
  MVCFramework;

type
  TWebModule1 = class(TWebModule)
    procedure WebModuleCreate(Sender: TObject);
    procedure WebModuleDestroy(Sender: TObject);
  private
    FMVC: TMVCEngine;
  end;

var
  WebModuleClass: TComponentClass = TWebModule1;

implementation

{$R *.dfm}

uses
  MVCFramework.Commons,
  MVCFramework.Middleware.CORS,
  MVCFramework.Middleware.Swagger,
  MVCFramework.Middleware.StaticFiles,
  MVCFramework.Swagger.Commons,
  AdminUtilU,
  AdminGlobalsU,
  AdminMiddlewareU,
  AdminBlingControllerU,
  AdminEmailControllerU,
  AdminCouponControllerU,
  AdminTransferControllerU,
  AdminTaxControllerU,
  AdminUsersControllerU,
  AdminBackupControllerU,
  AdminMonitorControllerU,
  AdminUsageControllerU,
  AdminDashboardControllerU,
  AdminStorageControllerU,
  AdminIntegrationsControllerU,
  AdminAuthControllerU,
  AdminCatalogControllerU,
  AdminConfigControllerU,
  AdminSimControllerU,
  AdminIntegrationControllerU,
  AdminManageControllerU,
  AdminSubsControllerU,
  AdminWebhookControllerU;

procedure TWebModule1.WebModuleCreate(Sender: TObject);
var
  LSwagInfo: TMVCSwaggerInfo;
  LSchemes: TMVCTransferProtocolSchemes;
begin
  EnsureAdminGlobals;
  FMVC := TMVCEngine.Create(Self,
    procedure(AConfig: TMVCConfig)
    begin
      AConfig[TMVCConfigKey.DefaultContentType] := 'application/json';
      AConfig[TMVCConfigKey.DefaultContentCharset] := 'UTF-8';
      AConfig[TMVCConfigKey.MaxRequestSize] := IntToStr(64 * 1024);
      AConfig[TMVCConfigKey.ExposeServerSignature] := 'false';
      AConfig[TMVCConfigKey.ExposeXPoweredBy] := 'false';
      AConfig[TMVCConfigKey.LoadSystemControllers] := 'false';
    end);
  { Erro fora de um controller. O do proprio DMVC que e "culpa de quem chamou" (rota que nao existe, metodo errado, corpo
    grande demais) volta com o status dele; o resto e erro inesperado: detalhe so no log, quem chamou recebe a generica. }
  FMVC.SetExceptionHandler(
    procedure(E: Exception; SelectedController: TMVCController; WebContext: TWebContext; var ExceptionHandled: Boolean)
    var
      LId, LCode, LMsg: string;
      LStatus: Integer;
    begin
      if not WebContext.Data.TryGetValue('request_id', LId) then
        LId := '';
      LStatus := 500;
      LCode := 'INTERNAL';
      LMsg := 'Erro interno';
      { Rota que nao existe: o DMVC chama este tratador com E = nil. }
      if E = nil then
      begin
        LStatus := 404;
        LCode := 'NOT-FOUND';
        LMsg := 'N'#$00E3'o encontrado';
      end
      else if (E is EMVCException) and (EMVCException(E).HTTPStatusCode >= 400) and (EMVCException(E).HTTPStatusCode < 500) then
      begin
        LStatus := EMVCException(E).HTTPStatusCode;
        case LStatus of
          404:
            begin
              LCode := 'NOT-FOUND';
              LMsg := 'N'#$00E3'o encontrado';
            end;
          405:
            begin
              LCode := 'METHOD-NOT-ALLOWED';
              LMsg := 'M'#$00E9'todo n'#$00E3'o permitido nesta rota';
            end;
          413:
            begin
              LCode := 'TOO-LARGE';
              LMsg := 'Pedido grande demais';
            end;
        else
          LCode := 'BAD-REQUEST';
          LMsg := 'Pedido inv'#$00E1'lido';
        end;
      end
      else if GLog <> nil then
        GLog.Error('Erro no tramo-admin: ' + WebContext.Request.PathInfo, E);
      WebContext.Response.StatusCode := LStatus;
      WebContext.Response.ContentType := 'application/json; charset=utf-8';
      WebContext.Response.Content := '{"success":false,"error":"' + LMsg + '","code":"' + LCode + '","request_id":"' + LId + '"}';
      ExceptionHandled := True;
    end);

  { Cabecalhos de seguranca, X-Request-Id e linha de acesso. }
  FMVC.AddMiddleware(TAdminMiddleware.Create);
  { CORS so para as origens de admin.cors_origins (vazio = nenhuma). O Authorization vai por cabecalho (Bearer), nao por
    cookie: nao precisa de credenciais no CORS. }
  FMVC.AddMiddleware(TMVCCORSMiddleware.Create(Trim(GCfg.Get('admin.cors_origins', '')), False,
    'Retry-After,X-Request-Id', 'Authorization,Content-Type,X-Request-Id', 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 600));

  FMVC.AddController(TAdminAuthController);
  FMVC.AddController(TAdminCatalogController);
  FMVC.AddController(TAdminConfigController);
  FMVC.AddController(TAdminSimController);
  FMVC.AddController(TAdminIntegrationController);
  FMVC.AddController(TAdminManageController);
  FMVC.AddController(TAdminPayPageController);
  FMVC.AddController(TAdminSubsController);
  FMVC.AddController(TAdminWebhookController);
  FMVC.AddController(TAdminBlingController);
  FMVC.AddController(TAdminEmailController);
  FMVC.AddController(TAdminCouponController);
  FMVC.AddController(TAdminTransferController);
  FMVC.AddController(TAdminTaxController);
  FMVC.AddController(TAdminUsersController);
  FMVC.AddController(TAdminBackupController);
  FMVC.AddController(TAdminMonitorController);
  FMVC.AddController(TAdminUsageController);
  FMVC.AddController(TAdminDashboardController);
  FMVC.AddController(TAdminStorageController);
  FMVC.AddController(TAdminIntegrationsController);

  { Swagger: so onde estiver ligado (homologacao). Em producao as duas rotas nem existem (404). }
  if GSwaggerEnabled then
  begin
    LSwagInfo.Title := 'Tramo Admin API';
    LSwagInfo.Version := ADMIN_VERSION;
    LSwagInfo.Description := 'API administrativa do Tramo: recursos, planos versionados, pre' + #$00E7 + 'os, parcelamento, ' +
      'configura' + #$00E7 + #$00F5 + 'es de cobran' + #$00E7 + 'a, dados da empresa e simula' + #$00E7 + #$00F5 + 'es das contas. ' +
      'Para testar: POST /admin-api/v1/auth/login, copie o token, clique em Authorize e digite Bearer, um espa' + #$00E7 +
      'o e o token.';
    LSwagInfo.ContactName := '';
    LSwagInfo.ContactEmail := '';
    LSwagInfo.ContactUrl := '';
    LSwagInfo.TermsOfService := '';
    LSwagInfo.LicenseName := '';
    LSwagInfo.LicenseUrl := '';
    if GCfg.GetBoolean('admin.swagger_https', True) then
      LSchemes := [psHTTPS]
    else
      LSchemes := [psHTTP];
    { O host vem do config: atras do nginx o do pedido incluiria a porta 9300 e o "Try it out" erraria o endereco. }
    FMVC.AddMiddleware(TMVCSwaggerMiddleware.Create(FMVC, LSwagInfo, '/admin-api/swagger.json', '', False,
      Trim(GCfg.Get('admin.swagger_host', '')), '', '', LSchemes, True));
    FMVC.AddMiddleware(TMVCStaticFilesMiddleware.Create('/admin-api/swagger', '.' + PathDelim + 'www', 'index.html'));
  end;

  { O log de cada pedido sai do TAdminMiddleware. Vazio (e nao nil): o DMVC chama sem conferir. }
  FMVC.OnRouterLog :=
    procedure(const ARouterLogState: TMVCRouterLogState; const AContext: TWebContext)
    begin
    end;
end;

procedure TWebModule1.WebModuleDestroy(Sender: TObject);
begin
  FMVC.Free;
end;

end.
