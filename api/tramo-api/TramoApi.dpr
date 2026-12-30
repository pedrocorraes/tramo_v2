program TramoApi;

{$APPTYPE CONSOLE}

{
  API do Tramo (Fase 2 do plano de migracao Supabase -> Postgres + API Delphi).

  Rotas: ver os controllers (Tramo*ControllerU.pas). Cada requisicao de usuario roda numa transacao com
  SET LOCAL ROLE authenticated e a identidade do token (TramoDbU.RunAsUser): as policies e as guardas do banco valem.
  Modo container: informe -daemon (ou TRAMO_DAEMON=1) para aguardar SIGTERM/SIGINT em vez de ler ENTER.
}

uses
  System.SysUtils,
  Web.WebReq,
  Web.WebBroker,
  IdHTTPWebBrokerBridge,
  MVCFramework.Commons,
  Fwk.Logger,
  TramoRequestCtxU in 'TramoRequestCtxU.pas',
  ConcurrencyGateU in 'ConcurrencyGateU.pas',
  TerminationU in 'TerminationU.pas',
  SafeRedisCacheU in 'SafeRedisCacheU.pas',
  WebModuleU in 'WebModuleU.pas' {WebModule1: TWebModule},
  TramoUtilU in 'TramoUtilU.pas',
  TramoGlobalsU in 'TramoGlobalsU.pas',
  TramoDbU in 'TramoDbU.pas',
  TramoPermissionsU in 'TramoPermissionsU.pas',
  TramoQueryU in 'TramoQueryU.pas',
  TramoMailU in 'TramoMailU.pas',
  TramoTokensU in 'TramoTokensU.pas',
  TramoAccountU in 'TramoAccountU.pas',
  TramoAuthFlowsU in 'TramoAuthFlowsU.pas',
  TramoMiddlewareU in 'TramoMiddlewareU.pas',
  TramoControllerU in 'TramoControllerU.pas',
  TramoSystemControllerU in 'TramoSystemControllerU.pas',
  TramoHelpControllerU in 'TramoHelpControllerU.pas',
  TramoAuthControllerU in 'TramoAuthControllerU.pas',
  TramoMeControllerU in 'TramoMeControllerU.pas',
  TramoTeamControllerU in 'TramoTeamControllerU.pas',
  TramoOfficeControllerU in 'TramoOfficeControllerU.pas',
  TramoNotificationControllerU in 'TramoNotificationControllerU.pas',
  TramoClientControllerU in 'TramoClientControllerU.pas',
  TramoPeopleV1ControllerU in 'TramoPeopleV1ControllerU.pas',
  TramoV1WorkControllerU in 'TramoV1WorkControllerU.pas',
  TramoHoursControllerU in 'TramoHoursControllerU.pas',
  TramoQuoteControllerU in 'TramoQuoteControllerU.pas',
  TramoProjectCoreU in 'TramoProjectCoreU.pas',
  TramoProjectControllerU in 'TramoProjectControllerU.pas',
  TramoTaskControllerU in 'TramoTaskControllerU.pas',
  TramoTimeControllerU in 'TramoTimeControllerU.pas',
  TramoActivityControllerU in 'TramoActivityControllerU.pas',
  TramoTaskSqlU in 'TramoTaskSqlU.pas',
  TramoCalendarControllerU in 'TramoCalendarControllerU.pas',
  TramoRecurrenceControllerU in 'TramoRecurrenceControllerU.pas',
  TramoTemplateControllerU in 'TramoTemplateControllerU.pas',
  TramoBriefingControllerU in 'TramoBriefingControllerU.pas',
  TramoFinanceCoreU in 'TramoFinanceCoreU.pas',
  TramoFinanceControllerU in 'TramoFinanceControllerU.pas',
  TramoLancamentoControllerU in 'TramoLancamentoControllerU.pas',
  TramoBudgetControllerU in 'TramoBudgetControllerU.pas',
  TramoFinanceDashboardControllerU in 'TramoFinanceDashboardControllerU.pas',
  TramoStorageU in 'TramoStorageU.pas',
  TramoS3U in 'TramoS3U.pas',
  TramoStorageSyncU in 'TramoStorageSyncU.pas',
  TramoFilesControllerU in 'TramoFilesControllerU.pas',
  TramoGuestControllerU in 'TramoGuestControllerU.pas',
  TramoConstructionControllerU in 'TramoConstructionControllerU.pas',
  TramoBillingU in 'TramoBillingU.pas',
  TramoBillingControllerU in 'TramoBillingControllerU.pas',
  TramoUsageU in 'TramoUsageU.pas',
  TramoUsageControllerU in 'TramoUsageControllerU.pas';

function IsDaemonMode: Boolean;
begin
  Result := FindCmdLineSwitch('daemon', True) or (GetEnvironmentVariable('TRAMO_DAEMON') = '1');
end;

procedure RunServer(const APort: Integer; const ADaemon: Boolean);
var
  LServer: TGatedHTTPServer;
  LMaxConcurrent: Integer;
begin
  { Contrapressao: o pool do FireDAC NAO enfileira (acima do maximo a conexao falha na hora, FireDAC -708) e o
    WebBroker tambem rejeita. O portao limita as requisicoes simultaneas ao tamanho do pool e enfileira o resto. }
  LMaxConcurrent := Round(GCfg.GetNumber('server.max_concurrent_requests', GCfg.GetNumber('database.pool.max', 10)));
  LServer := TGatedHTTPServer.CreateGated(LMaxConcurrent,
    Round(GCfg.GetNumber('server.queue_wait_ms', 10000)));
  Writeln(Format('Requisicoes simultaneas maximas: %d (as demais esperam ate %d ms)',
    [LMaxConcurrent, Round(GCfg.GetNumber('server.queue_wait_ms', 10000))]));
  try
    LServer.DefaultPort := APort;
    LServer.KeepAlive := True;
    { Sem isso o Indy tenta interpretar o header Authorization como Basic/Digest antes do DMVC. }
    LServer.OnParseAuthentication := TMVCParseAuthentication.OnParseAuthentication;
    LServer.Active := True;
    Writeln(Format('Servidor no ar na porta %d (GET /api/health)', [APort]));
    if ADaemon then
      WaitForShutdown
    else
    begin
      Writeln('Pressione ENTER para sair.');
      Readln;
    end;
    Writeln('Encerrando...');
  finally
    LServer.Free;
  end;
end;

var
  LDaemon: Boolean;
begin
  LDaemon := IsDaemonMode;
  IsMultiThread := True;
  ExitCode := 0;
  try
    Writeln('tramo-api - conectando ao banco e aplicando migrations...');
    try
      { Explicito aqui: o WebBroker so cria o WebModule na primeira requisicao; se o banco estiver
        inacessivel o erro tem que aparecer antes de abrir a porta. }
      EnsureGlobalsInitialized;
    except
      on E: Exception do
      begin
        Writeln('ERRO FATAL na inicializacao (banco/migrations): ', E.ClassName, ': ', E.Message);
        ExitCode := 1;
        if not LDaemon then
        begin
          Writeln('Pressione ENTER para sair...');
          Readln;
        end;
        Exit;
      end;
    end;
    Writeln('Banco conectado e migrations em dia.');

    if WebRequestHandler <> nil then
      WebRequestHandler.WebModuleClass := WebModuleClass;
    { Limite proprio do WebBroker bem acima do portao: quem controla a concorrencia e o TGatedHTTPServer. }
    WebRequestHandlerProc.MaxConnections := 1024;
    try
      { onde os arquivos ficam (disco ou externo), conforme o painel }
      StartStorageSync;
      { contagem de uso e medida do espaco por escritorio }
      StartUsage;
      try
        RunServer(Round(GCfg.GetNumber('server.port', 9100)), LDaemon);
      finally
        StopUsage;
        StopStorageSync;
      end;
    finally
      { Uma vez, depois de parar o servidor: banco, cache e log. }
      ShutdownGlobals;
    end;
  except
    on E: Exception do
    begin
      Writeln('Erro fatal: ', E.ClassName, ': ', E.Message);
      ExitCode := 1;
    end;
  end;
end.
