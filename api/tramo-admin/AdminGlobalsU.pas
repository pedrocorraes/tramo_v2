unit AdminGlobalsU;

// Estado global do tramo-admin: configuracao, log (so console) e o banco Postgres proprio (tramo_admin).
// Criados uma vez, antes de abrir a porta HTTP. Este servico nao conhece o banco do Tramo (de proposito).

interface

uses
  System.SysUtils,
  Fwk.Config,
  Fwk.Logger,
  Fwk.Database;

var
  GCfg: IFwkConfig;
  GLog: IFwkLogger;
  GDb: IFwkDatabase;

  { Lidos do config uma vez. }
  GSessionIdleMin: Integer = 120;
  GSessionMaxHours: Integer = 12;
  GSwaggerEnabled: Boolean = False;

procedure EnsureAdminGlobals;
procedure ShutdownAdminGlobals;

implementation

uses
  System.Variants,
  LoggerPro,
  LoggerPro.Builder,
  MVCFramework.Logger,
  Fwk.Module;

{ O log proprio do DMVC (LoggerPro) gravaria arquivos em /app/logs, que no container e somente leitura. So aviso e erro
  dele seguem, para o log JSON do Framework (console). }
procedure RouteDmvcLogToFwk;
begin
  UseConsoleLogger := False;
  SetDefaultLogger(LoggerProBuilder
    .WithMinimumLevel(TLogType.Warning)
    .WriteToCallback
      .WithCallback(
        procedure(const aLogItem: TLogItem; const aFormattedMessage: string)
        begin
          if GLog = nil then
            Exit;
          if aLogItem.LogType >= TLogType.Error then
            GLog.Error('dmvc: ' + Copy(aLogItem.LogMessage, 1, 1000))
          else
            GLog.Warn('dmvc: ' + Copy(aLogItem.LogMessage, 1, 1000));
        end)
      .Done
    .Build);
end;

procedure EnsureAdminGlobals;
var
  LMigration: TFwkMigrationStatus;
begin
  if Assigned(GDb) then
    Exit;
  GCfg := TFwkConfigFactory.CreateInstance('./config/default.ini');
  GLog := TFwkLoggerFactory.CreateInstance(GCfg);
  RouteDmvcLogToFwk;
  GLog.Info('tramo-admin iniciando');

  GSessionIdleMin := Round(GCfg.GetNumber('admin.session_idle_minutes', 120));
  GSessionMaxHours := Round(GCfg.GetNumber('admin.session_max_hours', 12));
  GSwaggerEnabled := GCfg.GetBoolean('admin.swagger_enabled', False);
  if GSessionIdleMin < 5 then
    GSessionIdleMin := 5;
  if GSessionMaxHours < 1 then
    GSessionMaxHours := 1;

  GDb := TFwkDatabaseFactory.CreateInstance(GCfg);
  LMigration := GDb.Migrate;
  if not LMigration.Success then
    raise Exception.Create('Falha ao aplicar migrations do tramo-admin: ' + LMigration.ErrorMessage);
  GLog.Info(Format('Banco do tramo-admin: migrations aplicadas agora: %d', [Length(LMigration.AppliedNow)]));
end;

procedure ShutdownAdminGlobals;
begin
  if Assigned(GLog) then
    GLog.Info('tramo-admin encerrando');
  if Assigned(GDb) then
    (GDb as IFwkModule).Shutdown;
  if Assigned(GLog) then
    (GLog as IFwkModule).Shutdown;
end;

end.
