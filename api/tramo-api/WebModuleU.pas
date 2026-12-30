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
  TramoGlobalsU,
  TramoMiddlewareU,
  TramoSystemControllerU,
  TramoHelpControllerU,
  TramoAuthControllerU,
  TramoMeControllerU,
  TramoTeamControllerU,
  TramoOfficeControllerU,
  TramoNotificationControllerU,
  TramoClientControllerU,
  TramoPeopleV1ControllerU,
  TramoV1WorkControllerU,
  TramoHoursControllerU,
  TramoQuoteControllerU,
  TramoProjectControllerU,
  TramoTaskControllerU,
  TramoTimeControllerU,
  TramoActivityControllerU,
  TramoCalendarControllerU,
  TramoRecurrenceControllerU,
  TramoTemplateControllerU,
  TramoBriefingControllerU,
  TramoFinanceControllerU,
  TramoLancamentoControllerU,
  TramoBudgetControllerU,
  TramoFinanceDashboardControllerU,
  TramoFilesControllerU,
  TramoGuestControllerU,
  TramoConstructionControllerU,
  TramoBillingControllerU,
  TramoUsageControllerU;

procedure TWebModule1.WebModuleCreate(Sender: TObject);
begin
  EnsureGlobalsInitialized;

  FMVC := TMVCEngine.Create(Self,
    procedure(AConfig: TMVCConfig)
    begin
      AConfig[TMVCConfigKey.DefaultContentType] := 'application/json';
      AConfig[TMVCConfigKey.DefaultContentCharset] := 'UTF-8';
      { Arquivo do projeto vai ate 25 MB no corpo. O limite de 5 MiB das demais rotas e aplicado no TTramoSecurityHeaders. }
      AConfig[TMVCConfigKey.MaxRequestSize] := IntToStr(30 * 1024 * 1024);
      { Sem Server/X-Powered-By: a versao do DMVC (uma rc) so ajudaria quem procura falha conhecida (SEGURANCA.md S9). }
      AConfig[TMVCConfigKey.ExposeServerSignature] := 'false';
      AConfig[TMVCConfigKey.ExposeXPoweredBy] := 'false';
    end);
  { Cabecalhos de seguranca em toda resposta, e CORS so para as origens de tramo.cors_origins (vazio = nenhuma). }
  FMVC.AddMiddleware(TTramoSecurityHeaders.Create);
  { O front manda X-Request-Id em cada pedido (o mesmo id volta na resposta e no log): o CORS precisa aceita-lo. }
  FMVC.AddMiddleware(TMVCCORSMiddleware.Create(Trim(GCfg.Get('tramo.cors_origins', '')), False,
    'Retry-After,X-Request-Id', 'Authorization,Content-Type,X-Request-Id', 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 600));
  { A linha de acesso de cada requisicao sai do portao (ConcurrencyGateU), em JSON e com usuario e tempos. O "router
    log" do DMVC repetiria a mesma linha. Vazio (e nao nil): o DMVC chama sem conferir. }
  FMVC.OnRouterLog :=
    procedure(const ARouterLogState: TMVCRouterLogState; const AContext: TWebContext)
    begin
    end;
  FMVC.AddController(TSystemController);
  FMVC.AddController(TAuthController);
  FMVC.AddController(TMeController);
  FMVC.AddController(TTeamController);
  FMVC.AddController(THourlyRatesController);
  FMVC.AddController(TAdminKeysController);
  FMVC.AddController(TSectorMeetingsController);
  FMVC.AddController(TPersonalBoardController);
  FMVC.AddController(TProjectDeletionController);
  FMVC.AddController(TProposalTasksController);
  FMVC.AddController(TFinanceReportsController);
  FMVC.AddController(THoursController);
  FMVC.AddController(TQuoteSectorsController);
  FMVC.AddController(TQuotesController);
  FMVC.AddController(TOfficeController);
  FMVC.AddController(TNotificationsController);
  FMVC.AddController(TClientsController);
  FMVC.AddController(TProjectsController);
  FMVC.AddController(TProjectMeetingsController);
  FMVC.AddController(TProjectColumnsController);
  FMVC.AddController(TProjectLookupsController);
  FMVC.AddController(TProjectTemplatesController);
  FMVC.AddController(TProposalsController);
  FMVC.AddController(TTasksController);
  FMVC.AddController(TTaskOverviewController);
  FMVC.AddController(TTaskChecklistProgressController);
  FMVC.AddController(TChecklistItemsController);
  FMVC.AddController(TTaskCommentsController);
  FMVC.AddController(TTimeBlocksController);
  FMVC.AddController(TTimeLogsController);
  FMVC.AddController(TWorkDayController);
  FMVC.AddController(TWorkShiftsController);
  FMVC.AddController(TTaskActivityController);
  FMVC.AddController(TTaskEstimatesController);
  FMVC.AddController(TCalendarController);
  FMVC.AddController(TTaskRecurrencesController);
  FMVC.AddController(TProjectTemplateColumnsController);
  FMVC.AddController(TProjectTemplateTasksController);
  FMVC.AddController(TConstructionTemplatesController);
  FMVC.AddController(TTemplateOrderController);
  FMVC.AddController(TBriefingTemplatesController);
  FMVC.AddController(TBriefingsController);
  FMVC.AddController(TLearnedQuestionsController);
  FMVC.AddController(TCategoriesController);
  FMVC.AddController(TSuppliersController);
  FMVC.AddController(TFinanceConfigController);
  FMVC.AddController(TFinanceMarginsController);
  FMVC.AddController(TFinanceGoalsController);
  FMVC.AddController(TTransactionsController);
  FMVC.AddController(TBudgetsController);
  FMVC.AddController(TProjectFinanceController);
  FMVC.AddController(TFinanceDashboardController);
  FMVC.AddController(TFilesController);
  FMVC.AddController(TProjectFilesController);
  FMVC.AddController(TProjectItemsController);
  FMVC.AddController(TProjectReferencesController);
  FMVC.AddController(TFinanceAttachmentsController);
  FMVC.AddController(TInvitesController);
  FMVC.AddController(TProjectGuestsController);
  FMVC.AddController(TGuestPortalController);
  FMVC.AddController(THelpFeedbackController);
  FMVC.AddController(TConstructionController);
  FMVC.AddController(TConstructionImagesController);
  FMVC.AddController(TBillingController);
  FMVC.AddController(TUsageController);
end;

procedure TWebModule1.WebModuleDestroy(Sender: TObject);
begin
  { Os globais (banco, cache, log) NAO sao encerrados aqui: o WebBroker pode destruir modulos antes do fim do
    processo. Quem encerra e o programa principal, uma vez, depois de parar o servidor. }
  FMVC.Free;
end;

end.
