unit AuditGlobalsU;

// Estado global do painel de auditoria: configuracao, log (so console), banco SQLite proprio e os usuarios.
// Criados uma vez, antes de abrir a porta HTTP. O painel nao conhece o Postgres nem o Redis da API (de proposito: tem
// que funcionar quando eles caem, que e quando mais se precisa dele).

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
  GLogDir: string;
  GLogFile: string;
  GRetentionDays: Integer = 30;
  GRetentionOkDays: Integer = 7;
  GSlowMs: Integer = 2000;
  GCookieSecure: Boolean = True;
  GSessionIdleMs: Int64 = 2 * 60 * 60 * 1000;
  GSessionMaxMs: Int64 = 12 * 60 * 60 * 1000;

procedure EnsureAuditGlobals;
procedure ShutdownAuditGlobals;

{ Uma consulta que devolve UMA coluna "j" com texto JSON (montado pelo proprio SQLite). '' se nao vier linha.
  So para resultado pequeno: o FireDAC limita a coluna calculada a 32767 caracteres. }
function QueryJsonText(const ASql: string; const AParams: TArray<TFwkParam>): string;

{ Uma linha por registro, cada uma com a coluna "j" (um objeto JSON montado pelo SQLite); devolve o array "[...]".
  Listas vao por aqui: cada linha fica pequena e o array e montado no Delphi. }
function QueryJsonRows(const ASql: string; const AParams: TArray<TFwkParam>): string;

implementation

uses
  System.Variants,
  System.IOUtils,
  System.JSON,
  LoggerPro,
  LoggerPro.Builder,
  MVCFramework.Logger,
  Fwk.Module,
  AuditUsersU;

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

procedure EnsureAuditGlobals;
var
  LMigration: TFwkMigrationStatus;
  LDbFile: string;
begin
  if Assigned(GDb) then
    Exit;
  GCfg := TFwkConfigFactory.CreateInstance('./config/default.ini');
  GLog := TFwkLoggerFactory.CreateInstance(GCfg);
  RouteDmvcLogToFwk;
  GLog.Info('tramo-audit iniciando');

  GLogDir := GCfg.Get('audit.log_dir', '/var/log/tramo');
  GLogFile := GCfg.Get('audit.log_file', 'api.jsonl');
  GRetentionDays := Round(GCfg.GetNumber('audit.retention_days', 30));
  GRetentionOkDays := Round(GCfg.GetNumber('audit.retention_ok_days', 7));
  GSlowMs := Round(GCfg.GetNumber('audit.slow_ms', 2000));
  GCookieSecure := GCfg.GetBoolean('audit.cookie_secure', True);
  GSessionIdleMs := Round(GCfg.GetNumber('audit.session_idle_minutes', 120)) * Int64(60000);
  GSessionMaxMs := Round(GCfg.GetNumber('audit.session_max_hours', 12)) * Int64(3600000);
  if GRetentionDays < 1 then
    GRetentionDays := 1;
  if GRetentionOkDays < 1 then
    GRetentionOkDays := 1;

  LDbFile := GCfg.Get('database.database', '/data/audit.db');
  if ExtractFilePath(LDbFile) <> '' then
    TDirectory.CreateDirectory(ExtractFilePath(LDbFile));
  GDb := TFwkDatabaseFactory.CreateInstance(GCfg);
  LMigration := GDb.Migrate;
  if not LMigration.Success then
    raise Exception.Create('Falha ao aplicar migrations do painel: ' + LMigration.ErrorMessage);
  GLog.Info(Format('Banco do painel: %s (migrations aplicadas agora: %d)', [LDbFile, Length(LMigration.AppliedNow)]));

  LoadAuditUsers(GCfg.Get('audit.users', ''));
end;

procedure ShutdownAuditGlobals;
begin
  if Assigned(GLog) then
    GLog.Info('tramo-audit encerrando');
  if Assigned(GDb) then
    (GDb as IFwkModule).Shutdown;
  if Assigned(GLog) then
    (GLog as IFwkModule).Shutdown;
end;

function QueryJsonRows(const ASql: string; const AParams: TArray<TFwkParam>): string;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LBuilder: TStringBuilder;
begin
  LBuilder := TStringBuilder.Create;
  try
    LBuilder.Append('[');
    LRows := GDb.Query(ASql, AParams);
    try
      for LRow in LRows do
      begin
        if VarIsNull(LRow['j']) or VarIsEmpty(LRow['j']) then
          Continue;
        if LBuilder.Length > 1 then
          LBuilder.Append(',');
        LBuilder.Append(VarToStr(LRow['j']));
      end;
    finally
      LRows.Free;
    end;
    LBuilder.Append(']');
    Result := LBuilder.ToString;
  finally
    LBuilder.Free;
  end;
end;

function QueryJsonText(const ASql: string; const AParams: TArray<TFwkParam>): string;
var
  LRow: TFwkRow;
begin
  Result := '';
  if GDb.QueryOne(ASql, AParams, LRow) then
    try
      if not (VarIsNull(LRow['j']) or VarIsEmpty(LRow['j'])) then
        Result := VarToStr(LRow['j']);
    finally
      LRow.Free;
    end;
end;

end.
