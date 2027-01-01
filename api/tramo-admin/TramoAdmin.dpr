program TramoAdmin;

{$APPTYPE CONSOLE}

{
  API administrativa do Tramo (tramo-admin): catalogo de recursos, planos versionados, precos, parcelamento,
  configuracoes de cobranca, dados da empresa e simulacoes das contas. Banco proprio (tramo_admin), rotas em
  /admin-api/v1, Swagger em /admin-api/swagger/ (so onde estiver ligado).

  Modos:
    TramoAdmin                              servidor (porta server.port, padrao 9300); -daemon ou TRAMO_DAEMON=1 em container
    TramoAdmin --create-user nome [--display "Nome Completo"]
                                            cria um usuario do painel; a senha e lida da ENTRADA PADRAO (uma linha)
    TramoAdmin --reset-password nome        troca a senha de um usuario (lida da entrada padrao) e derruba as sessoes dele
    TramoAdmin --reset-two-factor nome      desliga a confirmacao em duas etapas de quem perdeu o celular e derruba as sessoes
    TramoAdmin --backup-config              (so para o backup.sh, no servidor) destino dos backups, COM o segredo
    TramoAdmin --backup-report              (so para o backup.sh) registra o resultado lido da entrada padrao
    TramoAdmin --backup-request             (so para o pedidos.sh) o proximo pedido do painel ao servidor, COM o segredo
    TramoAdmin --backup-request-done        (so para o pedidos.sh) registra o resultado do pedido, lido da entrada padrao
    TramoAdmin --monitor-report             (so para o monitor.sh) registra a leitura do servidor, lida da entrada padrao, e
                                            devolve a conta de e-mail dos alertas, COM o segredo
  A senha nunca vai por argumento, variavel de ambiente nem arquivo.
}

uses
  System.SysUtils,
  Web.WebReq,
  Web.WebBroker,
  IdHTTPWebBrokerBridge,
  MVCFramework.Commons,
  TerminationU in '..\tramo-api\TerminationU.pas',
  AdminUtilU in 'AdminUtilU.pas',
  AdminGlobalsU in 'AdminGlobalsU.pas',
  AdminDbU in 'AdminDbU.pas',
  AdminCalcU in 'AdminCalcU.pas',
  AdminSettingsU in 'AdminSettingsU.pas',
  AdminAuthU in 'AdminAuthU.pas',
  AdminTwoFactorU in 'AdminTwoFactorU.pas',
  AdminCatalogU in 'AdminCatalogU.pas',
  AdminClockU in 'AdminClockU.pas',
  AdminProviderU in 'AdminProviderU.pas',
  AdminBlingU in 'AdminBlingU.pas',
  AdminMercadoPagoU in 'AdminMercadoPagoU.pas',
  AdminBlingControllerU in 'AdminBlingControllerU.pas',
  AdminIntegrationsU in 'AdminIntegrationsU.pas',
  AdminIntegrationsControllerU in 'AdminIntegrationsControllerU.pas',
  AdminEmailU in 'AdminEmailU.pas',
  AdminEmailControllerU in 'AdminEmailControllerU.pas',
  AdminCouponU in 'AdminCouponU.pas',
  AdminCouponControllerU in 'AdminCouponControllerU.pas',
  AdminTaxU in 'AdminTaxU.pas',
  AdminTransferControllerU in 'AdminTransferControllerU.pas',
  AdminTaxControllerU in 'AdminTaxControllerU.pas',
  AdminUsersControllerU in 'AdminUsersControllerU.pas',
  AdminBackupRequestU in 'AdminBackupRequestU.pas',
  AdminBackupU in 'AdminBackupU.pas',
  AdminBackupControllerU in 'AdminBackupControllerU.pas',
  AdminLoginBlockU in 'AdminLoginBlockU.pas',
  AdminMonitorU in 'AdminMonitorU.pas',
  AdminMonitorControllerU in 'AdminMonitorControllerU.pas',
  AdminUsageU in 'AdminUsageU.pas',
  AdminUsageControllerU in 'AdminUsageControllerU.pas',
  AdminCommsU in 'AdminCommsU.pas',
  AdminDashboardU in 'AdminDashboardU.pas',
  AdminDashboardControllerU in 'AdminDashboardControllerU.pas',
  AdminStorageU in 'AdminStorageU.pas',
  AdminStorageControllerU in 'AdminStorageControllerU.pas',
  AdminNotifyU in 'AdminNotifyU.pas',
  AdminLicenseU in 'AdminLicenseU.pas',
  AdminBillingU in 'AdminBillingU.pas',
  AdminPlanChangeU in 'AdminPlanChangeU.pas',
  AdminPaymentU in 'AdminPaymentU.pas',
  AdminSchedulerU in 'AdminSchedulerU.pas',
  AdminSwaggerU in 'AdminSwaggerU.pas',
  AdminMiddlewareU in 'AdminMiddlewareU.pas',
  AdminControllerU in 'AdminControllerU.pas',
  AdminAuthControllerU in 'AdminAuthControllerU.pas',
  AdminCatalogControllerU in 'AdminCatalogControllerU.pas',
  AdminConfigControllerU in 'AdminConfigControllerU.pas',
  AdminSimControllerU in 'AdminSimControllerU.pas',
  AdminIntegrationControllerU in 'AdminIntegrationControllerU.pas',
  AdminManageControllerU in 'AdminManageControllerU.pas',
  AdminSubsControllerU in 'AdminSubsControllerU.pas',
  AdminWebhookControllerU in 'AdminWebhookControllerU.pas',
  WebModuleU in 'WebModuleU.pas' {WebModule1: TWebModule};

{ --create-user ou -create-user (FindCmdLineSwitch so tira UM traco). }
function ArgIndex(const AName: string): Integer;
var
  I: Integer;
begin
  for I := 1 to ParamCount do
    if SameText(ParamStr(I), '--' + AName) or SameText(ParamStr(I), '-' + AName) then
      Exit(I);
  Result := 0;
end;

function ArgValue(const AIndex: Integer): string;
begin
  if (AIndex > 0) and (AIndex + 1 <= ParamCount) then
    Result := ParamStr(AIndex + 1)
  else
    Result := '';
end;

function IsDaemonMode: Boolean;
begin
  Result := FindCmdLineSwitch('daemon', True) or (GetEnvironmentVariable('TRAMO_DAEMON') = '1');
end;

{ Uma linha da entrada padrao, sem o fim de linha (CR/LF). A senha nunca e cortada nas pontas alem disso. }
function ReadPasswordLine: string;
begin
  Readln(Result);
  Result := Result.TrimRight([#13, #10]);
end;

procedure CreateUserMode(const AUsername, ADisplay: string);
var
  LPassword, LProblem: string;
begin
  if AUsername = '' then
  begin
    Writeln(ErrOutput, 'Uso: TramoAdmin --create-user nome [--display "Nome Completo"]  (senha na entrada padrao)');
    ExitCode := 2;
    Exit;
  end;
  LPassword := ReadPasswordLine;
  if not CreateAdminUser(AUsername, ADisplay, LPassword, LProblem) then
  begin
    Writeln(ErrOutput, 'Usuario nao criado: ', LProblem);
    ExitCode := 1;
    Exit;
  end;
  Writeln('Usuario criado: ', LowerCase(Trim(AUsername)));
end;

procedure ResetPasswordMode(const AUsername: string);
var
  LPassword, LProblem: string;
begin
  if AUsername = '' then
  begin
    Writeln(ErrOutput, 'Uso: TramoAdmin --reset-password nome  (senha na entrada padrao)');
    ExitCode := 2;
    Exit;
  end;
  LPassword := ReadPasswordLine;
  if not ResetAdminPassword(AUsername, LPassword, LProblem) then
  begin
    Writeln(ErrOutput, 'Senha nao trocada: ', LProblem);
    ExitCode := 1;
    Exit;
  end;
  Writeln('Senha trocada: ', LowerCase(Trim(AUsername)));
end;

procedure ResetTwoFactorMode(const AUsername: string);
var
  LProblem: string;
begin
  if AUsername = '' then
  begin
    Writeln(ErrOutput, 'Uso: TramoAdmin --reset-two-factor nome');
    ExitCode := 2;
    Exit;
  end;
  if not ResetTwoFactorCli(AUsername, LProblem) then
  begin
    Writeln(ErrOutput, 'Nada mudou: ', LProblem);
    ExitCode := 1;
    Exit;
  end;
  Writeln('Confirmacao em duas etapas desligada: ', LowerCase(Trim(AUsername)));
end;

procedure BackupConfigMode;
var
  LLine: string;
begin
  SetTextCodePage(Output, CP_UTF8);
  for LLine in BackupConfigLines do
    Writeln(LLine);
end;

procedure BackupRequestMode;
var
  LLine: string;
begin
  SetTextCodePage(Output, CP_UTF8);
  for LLine in NextBackupRequestLines do
    Writeln(LLine);
end;

function ReadInputLines: TArray<string>;
var
  LLine: string;
begin
  Result := nil;
  SetTextCodePage(Input, CP_UTF8);
  while not Eof(Input) do
  begin
    Readln(LLine);
    Result := Result + [LLine];
  end;
end;

procedure MonitorReportMode;
var
  LLine: string;
begin
  SetTextCodePage(Output, CP_UTF8);
  for LLine in RegisterServerReport(ReadInputLines) do
    Writeln(LLine);
end;

procedure RunServer(const APort: Integer; const ADaemon: Boolean);
var
  LServer: TIdHTTPWebBrokerBridge;
begin
  LServer := TIdHTTPWebBrokerBridge.Create(nil);
  try
    LServer.DefaultPort := APort;
    LServer.KeepAlive := True;
    LServer.OnParseAuthentication := TMVCParseAuthentication.OnParseAuthentication;
    LServer.Active := True;
    Writeln(Format('tramo-admin no ar na porta %d (/admin-api/)', [APort]));
    StartSchedulerThread;
    StartMonitorThread;
    StartUsageSyncThread;
    if ADaemon then
      WaitForShutdown
    else
    begin
      Writeln('Pressione ENTER para sair.');
      Readln;
    end;
    Writeln('Encerrando...');
  finally
    StopUsageSyncThread;
    StopMonitorThread;
    StopSchedulerThread;
    LServer.Free;
  end;
end;

var
  LDaemon: Boolean;
  LIdx: Integer;
begin
  IsMultiThread := True;
  ExitCode := 0;
  LDaemon := IsDaemonMode;
  try
    try
      EnsureAdminGlobals;
    except
      on E: Exception do
      begin
        Writeln('ERRO FATAL na inicializacao do tramo-admin: ', E.ClassName, ': ', E.Message);
        ExitCode := 1;
        Exit;
      end;
    end;
    try
      LIdx := ArgIndex('create-user');
      if LIdx > 0 then
      begin
        CreateUserMode(ArgValue(LIdx), ArgValue(ArgIndex('display')));
        Exit;
      end;
      LIdx := ArgIndex('reset-password');
      if LIdx > 0 then
      begin
        ResetPasswordMode(ArgValue(LIdx));
        Exit;
      end;
      LIdx := ArgIndex('reset-two-factor');
      if LIdx > 0 then
      begin
        ResetTwoFactorMode(ArgValue(LIdx));
        Exit;
      end;
      if ArgIndex('backup-config') > 0 then
      begin
        BackupConfigMode;
        Exit;
      end;
      if ArgIndex('backup-report') > 0 then
      begin
        RegisterBackupRun(ReadInputLines);
        Exit;
      end;
      if ArgIndex('backup-request') > 0 then
      begin
        BackupRequestMode;
        Exit;
      end;
      if ArgIndex('backup-request-done') > 0 then
      begin
        FinishBackupRequest(ReadInputLines);
        Exit;
      end;
      if ArgIndex('monitor-report') > 0 then
      begin
        MonitorReportMode;
        Exit;
      end;
      if AdminUserCount = 0 then
        GLog.Warn('Nenhum usuario no painel: crie um com  TramoAdmin --create-user nome  (senha na entrada padrao).');
      if WebRequestHandler <> nil then
        WebRequestHandler.WebModuleClass := WebModuleClass;
      { Uma requisicao por conexao do pool: o FireDAC nao enfileira (acima do maximo a conexao falha na hora). }
      WebRequestHandlerProc.MaxConnections := Round(GCfg.GetNumber('database.pool.max', 10));
      RunServer(Round(GCfg.GetNumber('server.port', 9300)), LDaemon);
    finally
      ShutdownAdminGlobals;
    end;
  except
    on E: Exception do
    begin
      Writeln('Erro fatal: ', E.ClassName, ': ', E.Message);
      ExitCode := 1;
    end;
  end;
end.
