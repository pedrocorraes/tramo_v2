unit TramoGlobalsU;

// Estado global da API: configuracao, log, banco, cache (Redis), limitador e autenticacao do Framework.
// Criados uma vez, antes de abrir a porta HTTP, para que um banco ou Redis inacessivel apareca no boot.

interface

uses
  System.SysUtils,
  Fwk.Config,
  Fwk.Logger,
  Fwk.Database,
  Fwk.Cache,
  Fwk.RateLimiter,
  Fwk.Auth;

var
  { 'redis' ou 'memory' (cache.driver). Com 'redis' as sessoes e o rate limit sobrevivem a reinicios da API. }
  GCacheDriverName: string = 'memory';

  GCfg: IFwkConfig;
  GLog: IFwkLogger;
  GDb: IFwkDatabase;
  GCache: IFwkCache;
  GRateLimiter: IFwkRateLimiter;
  GAuth: IFwkAuth;

{ Cria Config, Logger, Database (aplicando as migrations), Cache, RateLimiter e Auth. Idempotente. }
procedure EnsureGlobalsInitialized;

procedure ShutdownGlobals;

implementation

uses
  System.Variants,
  System.JSON,
  LoggerPro,
  LoggerPro.Builder,
  MVCFramework.Logger,
  Fwk.Module,
  Fwk.Cache.Interfaces,
  Fwk.Cache.Redis,
  SafeRedisCacheU,
  TramoRequestCtxU;

{ O DMVC tem o proprio log (LoggerPro): por padrao texto colorido no console e arquivos em /app/logs, sem data nem
  usuario. Aqui ele passa a repassar so aviso e erro (ex.: excecao que escapou de um controller) para o log JSON do
  Framework, o mesmo que o painel de auditoria le. A linha de acesso de cada requisicao sai do portao
  (ConcurrencyGateU), entao o "router log" do DMVC fica desligado (WebModuleU). O callback roda na thread do LoggerPro:
  ali nao ha request_id. }
procedure RouteDmvcLogToFwk;
begin
  UseConsoleLogger := False;
  SetDefaultLogger(LoggerProBuilder
    .WithMinimumLevel(TLogType.Warning)
    .WriteToCallback
      .WithCallback(
        procedure(const aLogItem: TLogItem; const aFormattedMessage: string)
        var
          LJson: TJSONObject;
        begin
          if GLog = nil then
            Exit;
          LJson := TJSONObject.Create;
          try
            LJson.AddPair('kind', 'dmvc');
            LJson.AddPair('tag', aLogItem.LogTag);
            if aLogItem.LogType >= TLogType.Error then
              GLog.Error('dmvc: ' + Copy(aLogItem.LogMessage, 1, 1000), nil, LJson)
            else
              GLog.Warn('dmvc: ' + Copy(aLogItem.LogMessage, 1, 1000), LJson);
          finally
            LJson.Free;
          end;
        end)
      .Done
    .Build);
end;

{ Com cache.driver=redis o Redis e o primario (atras do decorador thread-safe com reconexao) e a memoria so e
  fallback do circuit breaker. Se o Redis for exigido e nao responder, a API NAO sobe: melhor falhar no boot do que
  operar degradada, perdendo sessoes sem avisar. }
function CreateCache(const AConfig: IFwkConfig): IFwkCache;
var
  LPrimary: IFwkCacheDriver;
  LFallback: IFwkCacheDriver;
begin
  if not SameText(AConfig.Get('cache.driver', 'memory'), 'redis') then
  begin
    GCacheDriverName := 'memory';
    Exit(TFwkCacheFactory.CreateInstance(AConfig));
  end;

  LPrimary := TSerializedCacheDriver.Create(
    function: IFwkCacheDriver
    begin
      Result := TFwkRedisCacheDriverFactory.CreateInstance(AConfig);
    end,
    AConfig.GetBoolean('cache.redis.serialize', True));
  if not LPrimary.Ping then
    raise Exception.Create(Format('cache.driver=redis, mas o Redis em %s:%d nao respondeu ao PING',
      [AConfig.Get('cache.redis.host', '127.0.0.1'), Round(AConfig.GetNumber('cache.redis.port', 6379))]));

  LFallback := TFwkCacheFactory.CreateMemoryDriver(Round(AConfig.GetNumber('cache.memory.max_items', 10000)));
  GCacheDriverName := 'redis';
  Result := TFwkCacheFactory.CreateInstance(LPrimary, LFallback, AConfig.Get('cache.prefix', ''),
    Round(AConfig.GetNumber('cache.default_ttl_seconds', 3600)),
    Round(AConfig.GetNumber('cache.fallback.circuit_breaker.failures_to_open', 5)),
    Round(AConfig.GetNumber('cache.fallback.circuit_breaker.recovery_time_ms', 60000)));
end;

{ Migrations exigem o superusuario; servir requisicoes nao. Com database.app_password preenchida, a API define a senha
  do papel tramo_app (criado pela migration 007), fecha o pool do superusuario e reabre como tramo_app: uma injecao de
  SQL, se um dia existir, nao ganha os poderes de superusuario (COPY PROGRAM, ler arquivo, DDL). Vazia = segue como
  superusuario e avisa no log (so para desenvolvimento antigo). }
procedure SwitchToAppRole;
const
  APP_ROLE = 'tramo_app';
var
  LPassword, LSql: string;
  LRow: TFwkRow;
begin
  LPassword := GCfg.Get('database.app_password', '');
  if LPassword = '' then
  begin
    GLog.Warn('database.app_password vazia: a API segue conectada como superusuario (ver SEGURANCA.md S1)');
    Exit;
  end;
  if Length(LPassword) < 16 then
    raise Exception.Create('database.app_password precisa ter pelo menos 16 caracteres');
  { format(%I, %L) faz a citacao do nome e da senha no proprio Postgres: nada de concatenar texto aqui. }
  if not GDb.QueryOne('SELECT format(''ALTER ROLE %I LOGIN PASSWORD %L'', CAST(:r AS text), CAST(:p AS text)) AS s',
    [TFwkParam.Create('r', APP_ROLE), TFwkParam.Create('p', LPassword)], LRow) then
    raise Exception.Create('Nao foi possivel preparar o papel ' + APP_ROLE);
  try
    LSql := VarToStr(LRow['s']);
  finally
    LRow.Free;
  end;
  GDb.Execute(LSql, nil);
  (GDb as IFwkModule).Shutdown;
  GDb := nil;
  GCfg.SetValue('database.username', APP_ROLE);
  GCfg.SetValue('database.password', LPassword);
  GDb := TFwkDatabaseFactory.CreateInstance(GCfg);
  if not GDb.QueryOne('SELECT CAST(current_user AS text) AS u', nil, LRow) then
    raise Exception.Create('Nao foi possivel conectar como ' + APP_ROLE);
  try
    GLog.Info('Banco: conectado como ' + VarToStr(LRow['u']));
  finally
    LRow.Free;
  end;
end;

procedure EnsureGlobalsInitialized;
var
  LMigration: TFwkMigrationStatus;
begin
  if Assigned(GDb) then
    Exit;

  GCfg := TFwkConfigFactory.CreateInstance('./config/default.ini');
  GLog := TFwkLoggerFactory.CreateInstance(GCfg);
  { Com logger.buffer.flush_interval_ms > 0 uma thread so grava o arquivo JSONL (o modo sincrono abre o arquivo a cada
    linha, de varias threads ao mesmo tempo, e pode perder linhas: docs/ACHADOS-DELPHI.md). Sem o Start, nada e gravado. }
  (GLog as IFwkModule).Start;
  RouteDmvcLogToFwk;
  GLog.Info('tramo-api iniciando');
  { Fora de desenvolvimento a URL dos arquivos nao pode vir do cabecalho Host do pedido (SEGURANCA.md S10). }
  if SameText(GCfg.GetEnvironment, 'production') and (Trim(GCfg.Get('tramo.public_url', '')) = '') then
    raise Exception.Create('tramo.public_url (PUBLIC_URL) e obrigatoria em producao');

  GDb := TFwkDatabaseFactory.CreateInstance(GCfg);
  LMigration := GDb.Migrate;
  if not LMigration.Success then
  begin
    GLog.Error('Falha ao aplicar migrations: ' + LMigration.ErrorMessage);
    GDb := nil;
    raise Exception.Create('Falha ao aplicar migrations: ' + LMigration.ErrorMessage);
  end;
  GLog.Info(Format('Migrations aplicadas agora: %d', [Length(LMigration.AppliedNow)]));
  SwitchToAppRole;

  GCache := CreateCache(GCfg);
  GLog.Info('Cache: ' + GCacheDriverName);
  GRateLimiter := TFwkRateLimiterFactory.CreateInstance(GCache);
  GAuth := TFwkAuthFactory.CreateInstance(GCache, GRateLimiter, GCfg);
  StartRequestDiagnostics;
end;

procedure ShutdownGlobals;
begin
  StopRequestDiagnostics;
  if Assigned(GLog) then
    GLog.Info('tramo-api encerrando');
  if Assigned(GCache) then
    (GCache as IFwkModule).Shutdown;
  if Assigned(GDb) then
    (GDb as IFwkModule).Shutdown;
  if Assigned(GLog) then
    (GLog as IFwkModule).Shutdown;
end;

end.
