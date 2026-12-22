unit SafeRedisCacheU;

{ Decorador de IFwkCacheDriver para uso do driver Redis do Framework dentro de uma API multithread.

  Por que existe (ver Fwk.Cache.Redis.pas e ADR-0002):
    1. TFwkRedisCacheDriver guarda UMA conexao (FClient) e se declara "Thread-safe: Nao". A API atende cada
       requisicao numa thread do Indy; duas threads escrevendo/lendo na mesma conexao embaralham o protocolo RESP.
       Aqui todo acesso ao driver interno passa por uma secao critica.
    2. O driver conecta uma unica vez no construtor e nao reconecta. Se o Redis reiniciar ou a conexao cair por
       inatividade, todas as chamadas seguintes falham. Aqui o driver interno e recriado e a operacao e repetida UMA vez.
       (Increment repetido apos uma queda no meio da resposta pode contar 2x; irrelevante para rate limit.)

  Se a segunda tentativa tambem falhar, a excecao sobe e o circuit breaker do TFwkCache passa a usar o fallback
  em memoria. Isso e fail-closed para autenticacao: sem as sessoes, os tokens nao validam e o usuario refaz o login. }

interface

uses
  System.SysUtils,
  System.Rtti,
  System.SyncObjs,
  Fwk.Cache.Interfaces;

type
  TCacheDriverFactory = reference to function: IFwkCacheDriver;

  TSerializedCacheDriver = class(TInterfacedObject, IFwkCacheDriver)
  private
    FFactory: TCacheDriverFactory;
    FInner: IFwkCacheDriver;
    FLock: TCriticalSection;
    FSerialize: Boolean;
    procedure Run(const AOp, AKey: string; const AProc: TProc);
  public
    constructor Create(const AFactory: TCacheDriverFactory; const ASerialize: Boolean = True);
    destructor Destroy; override;

    function  TryGet(const AKey: string; out AValue: TValue): Boolean;
    procedure Store(const AKey: string; const AValue: TValue; const ATtlSeconds: Integer);
    procedure Delete(const AKey: string);
    procedure Clear;
    function  Exists(const AKey: string): Boolean;
    procedure AssignTags(const AKey: string; const ATags: TArray<string>);
    function  InvalidateTag(const ATag: string): Integer;
    function  Increment(const AKey: string; const AValue: Int64): Int64;
    procedure EnsureTtl(const AKey: string; const ATtlSeconds: Integer);
    function  Count: Integer;
    function  Ping: Boolean;
  end;

var
  { Contadores de falha e reconexao (vao no log "redis falhou", lido pelo painel de auditoria). }
  GRedisReconnects: Integer = 0;
  GRedisFailures: Integer = 0;
  { cache.redis.slow_ms: espera pela trava ou comando acima disso vira aviso no log. -1 = ainda nao lido. }
  GRedisSlowMs: Int64 = -1;

implementation

uses
  System.JSON,
  TramoGlobalsU,
  TramoRequestCtxU;

constructor TSerializedCacheDriver.Create(const AFactory: TCacheDriverFactory; const ASerialize: Boolean);
begin
  inherited Create;
  FFactory := AFactory;
  FSerialize := ASerialize;
  FLock := TCriticalSection.Create;
end;

destructor TSerializedCacheDriver.Destroy;
begin
  FInner := nil;
  FLock.Free;
  inherited;
end;

{ Familia da chave para o log: trechos com cara de id, jti ou e-mail viram '*' (ex.: tramo:auth:session:*). }
function KeyFamily(const AKey: string): string;
var
  LParts: TArray<string>;
  I: Integer;
begin
  LParts := Copy(AKey, 1, 200).Split([':']);
  for I := 0 to High(LParts) do
    if (Length(LParts[I]) >= 16) or (Pos('@', LParts[I]) > 0) or (Pos('.', LParts[I]) > 0) then
      LParts[I] := '*';
  Result := string.Join(':', LParts);
end;

function RedisSlowMs: Int64;
begin
  if GRedisSlowMs < 0 then
  begin
    if GCfg <> nil then
      GRedisSlowMs := Round(GCfg.GetNumber('cache.redis.slow_ms', 200))
    else
      GRedisSlowMs := 200;
  end;
  Result := GRedisSlowMs;
end;

{ Diagnostico (so log, o comportamento nao muda): espera pela trava, tempo do comando e falhas. Com uma conexao so,
  um comando preso no Redis segura a trava e TODO pedido autenticado espera atras dele (docs/PENDENCIAS.md, R4). }
procedure ReportRedis(const AOp, AKey: string; const ALockMs, ACmdMs: Int64; const AFailure: string;
  const ARetryFailed: Boolean);
var
  LJson: TJSONObject;
  LSlow: Boolean;
begin
  LSlow := (ALockMs >= RedisSlowMs) or (ACmdMs >= RedisSlowMs);
  if (GLog = nil) or ((not LSlow) and (AFailure = '')) then
    Exit;
  LJson := TJSONObject.Create;
  try
    LJson.AddPair('kind', 'redis');
    if CurrentRequestId <> '' then
      LJson.AddPair('request_id', CurrentRequestId);
    LJson.AddPair('op', AOp);
    LJson.AddPair('key_family', KeyFamily(AKey));
    LJson.AddPair('lock_wait_ms', TJSONNumber.Create(ALockMs));
    LJson.AddPair('cmd_ms', TJSONNumber.Create(ACmdMs));
    LJson.AddPair('failures_total', TJSONNumber.Create(GRedisFailures));
    if AFailure <> '' then
      LJson.AddPair('failure', Copy(AFailure, 1, 300));
    if ARetryFailed then
      GLog.Error('redis falhou de novo (o cache passa a usar a memoria)', nil, LJson)
    else if AFailure <> '' then
      GLog.Warn('redis falhou; reconectado', LJson)
    else
      GLog.Warn('redis lento', LJson);
  finally
    LJson.Free;
  end;
end;

procedure TSerializedCacheDriver.Run(const AOp, AKey: string; const AProc: TProc);
var
  LStart, LLocked: Int64;
  LFailure: string;
  LRetryFailed: Boolean;
begin
  LFailure := '';
  LRetryFailed := False;
  LStart := NowTicks;
  CtxSetStage(tsRedisLock);
  { ASerialize=False existe so para o experimento que demonstra a corrida (nunca usar em producao). }
  if FSerialize then
    FLock.Enter;
  LLocked := NowTicks;
  CtxSetStage(tsRedisCmd);
  try
    try
      if FInner = nil then
        FInner := FFactory();
      AProc;
    except
      on E: Exception do
      begin
        LFailure := E.ClassName + ': ' + E.Message;
        TInterlocked.Increment(GRedisFailures);
        FInner := nil;
        TInterlocked.Increment(GRedisReconnects);
        try
          FInner := FFactory();
          AProc;
        except
          on E2: Exception do
          begin
            LRetryFailed := True;
            LFailure := LFailure + ' | de novo: ' + E2.ClassName + ': ' + E2.Message;
            raise;
          end;
        end;
      end;
    end;
  finally
    if FSerialize then
      FLock.Leave;
    CtxAddRedis(TicksToMs(LLocked - LStart), TicksToMs(NowTicks - LLocked));
    CtxSetStage(tsRender);
    try
      ReportRedis(AOp, AKey, TicksToMs(LLocked - LStart), TicksToMs(NowTicks - LLocked), LFailure, LRetryFailed);
    except
      { o log nunca muda o resultado do cache }
    end;
  end;
end;

function TSerializedCacheDriver.TryGet(const AKey: string; out AValue: TValue): Boolean;
var
  LValue: TValue;
  LResult: Boolean;
begin
  Run('get', AKey, procedure begin LResult := FInner.TryGet(AKey, LValue); end);
  AValue := LValue;
  Result := LResult;
end;

procedure TSerializedCacheDriver.Store(const AKey: string; const AValue: TValue; const ATtlSeconds: Integer);
begin
  Run('store', AKey, procedure begin FInner.Store(AKey, AValue, ATtlSeconds); end);
end;

procedure TSerializedCacheDriver.Delete(const AKey: string);
begin
  Run('delete', AKey, procedure begin FInner.Delete(AKey); end);
end;

procedure TSerializedCacheDriver.Clear;
begin
  Run('clear', '', procedure begin FInner.Clear; end);
end;

function TSerializedCacheDriver.Exists(const AKey: string): Boolean;
var
  LResult: Boolean;
begin
  Run('exists', AKey, procedure begin LResult := FInner.Exists(AKey); end);
  Result := LResult;
end;

procedure TSerializedCacheDriver.AssignTags(const AKey: string; const ATags: TArray<string>);
begin
  Run('assign_tags', AKey, procedure begin FInner.AssignTags(AKey, ATags); end);
end;

function TSerializedCacheDriver.InvalidateTag(const ATag: string): Integer;
var
  LResult: Integer;
begin
  Run('invalidate_tag', ATag, procedure begin LResult := FInner.InvalidateTag(ATag); end);
  Result := LResult;
end;

function TSerializedCacheDriver.Increment(const AKey: string; const AValue: Int64): Int64;
var
  LResult: Int64;
begin
  Run('increment', AKey, procedure begin LResult := FInner.Increment(AKey, AValue); end);
  Result := LResult;
end;

procedure TSerializedCacheDriver.EnsureTtl(const AKey: string; const ATtlSeconds: Integer);
begin
  Run('ensure_ttl', AKey, procedure begin FInner.EnsureTtl(AKey, ATtlSeconds); end);
end;

function TSerializedCacheDriver.Count: Integer;
var
  LResult: Integer;
begin
  Run('count', '', procedure begin LResult := FInner.Count; end);
  Result := LResult;
end;

function TSerializedCacheDriver.Ping: Boolean;
var
  LResult: Boolean;
begin
  { Ping nunca pode propagar excecao (o TFwkCache o chama sem try/except). }
  LResult := False;
  try
    Run('ping', '', procedure begin LResult := FInner.Ping; end);
  except
    LResult := False;
  end;
  Result := LResult;
end;

end.
