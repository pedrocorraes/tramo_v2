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
  AuditGlobalsU,
  AuditMiddlewareU,
  AuditControllerU;

procedure TWebModule1.WebModuleCreate(Sender: TObject);
begin
  EnsureAuditGlobals;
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
  { Erro inesperado: detalhe so no log; a tela recebe a mensagem generica (o padrao do DMVC devolveria o texto da
    excecao, ex.: a mensagem do FireDAC). }
  FMVC.SetExceptionHandler(
    procedure(E: Exception; SelectedController: TMVCController; WebContext: TWebContext; var ExceptionHandled: Boolean)
    begin
      if GLog <> nil then
        GLog.Error('Erro no painel: ' + WebContext.Request.PathInfo, E);
      WebContext.Response.StatusCode := 500;
      WebContext.Response.ContentType := 'application/json; charset=utf-8';
      WebContext.Response.Content := '{"success":false,"error":"Erro interno do painel","code":"INTERNAL"}';
      ExceptionHandled := True;
    end);
  FMVC.AddMiddleware(TAuditMiddleware.Create);
  FMVC.AddController(TAuditController);
  { O painel nao precisa do log de cada pedido dele mesmo. Vazio (e nao nil): o DMVC chama sem conferir. }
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
