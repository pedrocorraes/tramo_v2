unit TramoRequestCtxU;

// Contexto de diagnostico de cada requisicao: o request_id, quem chamou, a rota, o status e onde o tempo foi gasto
// (fila do portao, pool e banco, Redis). Alimenta:
//   - a linha de acesso JSON (uma por requisicao, gravada pelo portao em ConcurrencyGateU);
//   - o contexto do log de erro (RenderException);
//   - o vigia de requisicoes em andamento, que avisa no log quando um pedido passa de server.inflight_warn_ms
//     (um pedido pendurado nunca chega a gravar a linha de acesso: sem o vigia ele nao apareceria).
// O painel de auditoria (api/tramo-audit) le essas linhas do arquivo JSONL.
//
// Thread-safe: o contexto e criado, usado e liberado pela thread do Indy que atende a requisicao (threadvar; a ponte
// do WebBroker roda o modulo na mesma thread do DoCommandGet). Os campos que o vigia le de outra thread (rota,
// usuario) so mudam sob GInflightLock; Stage e um inteiro gravado com TInterlocked.
// Nada aqui muda o comportamento da API: so mede e registra.

interface

uses
  System.SysUtils,
  System.JSON;

type
  TTramoStage = (tsGate, tsRouting, tsAuth, tsDbAcquire, tsDb, tsDbCommit, tsRedisLock, tsRedisCmd, tsRender);

  TTramoRequestCtx = class
  private
    FStage: Integer;
    FRoute: string;
    FUserId: string;
    FLastInflightLogMs: Int64;
  public
    RequestId: string;
    Method: string;
    Path: string;
    QueryKeys: string;
    Ip: string;
    UserAgent: string;
    BytesIn: Int64;
    StartTicks: Int64;
    Status: Integer;
    ErrorCode: string;
    ErrorMessage: string;
    GateWaitMs: Int64;
    DbAcquireMs: Int64;
    DbMs: Int64;
    TxCount: Integer;
    RedisMs: Int64;
    RedisLockWaitMs: Int64;
    RedisOps: Integer;
    function ElapsedMs: Int64;
    function Route: string;
    function UserId: string;
  end;

{ Id aceito do cliente (cabecalho X-Request-Id) se tiver so letras, digitos e '-', de 8 a 64 caracteres; senao um novo. }
function AcceptRequestId(const AIncoming: string): string;

// Caminho para o log: trechos longos que nao sao uuid (ex.: o token de /invites/<token>) viram '{token}'.
function SafeLogPath(const APath: string): string;

{ Cria o contexto da requisicao, liga a thread atual a ele e o registra como "em andamento". }
function BeginRequest(const AIncomingId, AMethod, APath, AQuery, AIp, AUserAgent: string;
  const ABytesIn: Int64): TTramoRequestCtx;
{ Tira do registro, libera e desliga a thread. }
procedure EndRequest(var ACtx: TTramoRequestCtx);

{ O contexto da thread atual (nil fora de uma requisicao). }
function CurrentCtx: TTramoRequestCtx;
function CurrentRequestId: string;

procedure CtxSetStage(const AStage: TTramoStage);
procedure CtxSetRoute(const ARoute: string);
procedure CtxSetUser(const AUserId: string);
procedure CtxSetStatus(const AStatus: Integer);
procedure CtxSetError(const ACode, AMessage: string);
procedure CtxAddDb(const AAcquireMs, ATotalMs: Int64);
procedure CtxAddRedis(const ALockWaitMs, ACmdMs: Int64);

{ Acrescenta request_id, user_id, method, path e route ao objeto (contexto do log). }
procedure AddRequestFields(const AObj: TJSONObject);

{ A linha de acesso da requisicao (nivel conforme status e tempo). AStatus = o que foi devolvido ao cliente. }
procedure LogAccess(const ACtx: TTramoRequestCtx; const AStatus: Integer);

{ Ticks do relogio monotonico e conversao para ms (TStopwatch). }
function NowTicks: Int64;
function TicksToMs(const ATicks: Int64): Int64;

{ Le os limites do config (server.slow_request_ms etc.) e sobe o vigia. Chamar depois de criar GCfg e GLog. }
procedure StartRequestDiagnostics;
procedure StopRequestDiagnostics;

var
  { Quantos pedidos estao dentro da API (inclui os que esperam no portao) e quantos esperam no portao. }
  GInflightCount: Integer = 0;
  GQueuedCount: Integer = 0;

implementation

uses
  System.Classes,
  System.SyncObjs,
  System.Diagnostics,
  System.Generics.Collections,
  TramoGlobalsU;

const
  STAGE_NAMES: array[TTramoStage] of string = ('gate', 'routing', 'auth', 'db-acquire', 'db', 'db-commit',
    'redis-lock', 'redis-cmd', 'render');

type
  TInflightWatchdog = class(TThread)
  private
    FWake: TEvent;
  protected
    procedure Execute; override;
  public
    constructor Create;
    destructor Destroy; override;
    procedure Stop;
  end;

threadvar
  GReqCtx: TTramoRequestCtx;

var
  GInflightLock: TCriticalSection;
  GInflight: TDictionary<TTramoRequestCtx, Boolean>;
  GWatchdog: TInflightWatchdog;
  GSlowRequestMs: Int64 = 2000;
  GInflightWarnMs: Int64 = 30000;
  GLogHealth: Boolean = False;

function NowTicks: Int64;
begin
  Result := TStopwatch.GetTimeStamp;
end;

function TicksToMs(const ATicks: Int64): Int64;
begin
  Result := (ATicks * 1000) div TStopwatch.Frequency;
end;

function StageName(const AStage: Integer): string;
begin
  if (AStage >= Ord(Low(TTramoStage))) and (AStage <= Ord(High(TTramoStage))) then
    Result := STAGE_NAMES[TTramoStage(AStage)]
  else
    Result := '?';
end;

{ TTramoRequestCtx }

function TTramoRequestCtx.ElapsedMs: Int64;
begin
  Result := TicksToMs(NowTicks - StartTicks);
end;

function TTramoRequestCtx.Route: string;
begin
  GInflightLock.Enter;
  try
    Result := FRoute;
  finally
    GInflightLock.Leave;
  end;
end;

function TTramoRequestCtx.UserId: string;
begin
  GInflightLock.Enter;
  try
    Result := FUserId;
  finally
    GInflightLock.Leave;
  end;
end;

function AcceptRequestId(const AIncoming: string): string;
var
  C: Char;
  LOk: Boolean;
begin
  Result := Trim(AIncoming);
  LOk := (Length(Result) >= 8) and (Length(Result) <= 64);
  if LOk then
    for C in Result do
      if not CharInSet(C, ['A'..'Z', 'a'..'z', '0'..'9', '-']) then
      begin
        LOk := False;
        Break;
      end;
  if not LOk then
  begin
    Result := LowerCase(GUIDToString(TGUID.NewGuid));
    Result := Copy(Result, 2, Length(Result) - 2);
  end;
end;

function LooksLikeUuid(const AText: string): Boolean;
var
  I: Integer;
begin
  Result := Length(AText) = 36;
  if Result then
    for I := 1 to 36 do
      if I in [9, 14, 19, 24] then
      begin
        if AText[I] <> '-' then
          Exit(False);
      end
      else if not CharInSet(AText[I], ['0'..'9', 'a'..'f', 'A'..'F']) then
        Exit(False);
end;

function SafeLogPath(const APath: string): string;
var
  LParts: TArray<string>;
  I: Integer;
begin
  LParts := Copy(APath, 1, 400).Split(['/']);
  for I := 0 to High(LParts) do
    if (Length(LParts[I]) >= 24) and not LooksLikeUuid(LParts[I]) then
      LParts[I] := '{token}';
  Result := string.Join('/', LParts);
end;

function BeginRequest(const AIncomingId, AMethod, APath, AQuery, AIp, AUserAgent: string;
  const ABytesIn: Int64): TTramoRequestCtx;
var
  LKeys: TStringBuilder;
  LPair, LName: string;
  LEq: Integer;
begin
  Result := TTramoRequestCtx.Create;
  Result.StartTicks := NowTicks;
  Result.RequestId := AcceptRequestId(AIncomingId);
  Result.Method := AMethod;
  Result.Path := SafeLogPath(APath);
  Result.Ip := AIp;
  Result.UserAgent := Copy(AUserAgent, 1, 120);
  if ABytesIn > 0 then
    Result.BytesIn := ABytesIn;
  Result.FStage := Ord(tsGate);
  { Da query so os NOMES dos parametros (os valores podem ser token, e-mail, busca...). }
  if AQuery <> '' then
  begin
    LKeys := TStringBuilder.Create;
    try
      for LPair in AQuery.Split(['&']) do
      begin
        LEq := Pos('=', LPair);
        if LEq > 0 then
          LName := Copy(LPair, 1, LEq - 1)
        else
          LName := LPair;
        if LName = '' then
          Continue;
        if LKeys.Length > 0 then
          LKeys.Append(',');
        LKeys.Append(Copy(LName, 1, 40));
        if LKeys.Length > 300 then
          Break;
      end;
      Result.QueryKeys := LKeys.ToString;
    finally
      LKeys.Free;
    end;
  end;
  GReqCtx := Result;
  GInflightLock.Enter;
  try
    GInflight.AddOrSetValue(Result, True);
  finally
    GInflightLock.Leave;
  end;
  TInterlocked.Increment(GInflightCount);
end;

procedure EndRequest(var ACtx: TTramoRequestCtx);
begin
  if ACtx = nil then
    Exit;
  GInflightLock.Enter;
  try
    GInflight.Remove(ACtx);
  finally
    GInflightLock.Leave;
  end;
  TInterlocked.Decrement(GInflightCount);
  if GReqCtx = ACtx then
    GReqCtx := nil;
  FreeAndNil(ACtx);
end;

function CurrentCtx: TTramoRequestCtx;
begin
  Result := GReqCtx;
end;

function CurrentRequestId: string;
begin
  if GReqCtx <> nil then
    Result := GReqCtx.RequestId
  else
    Result := '';
end;

procedure CtxSetStage(const AStage: TTramoStage);
var
  LCtx: TTramoRequestCtx;
begin
  LCtx := GReqCtx;
  if LCtx <> nil then
    TInterlocked.Exchange(LCtx.FStage, Ord(AStage));
end;

procedure CtxSetRoute(const ARoute: string);
var
  LCtx: TTramoRequestCtx;
begin
  LCtx := GReqCtx;
  if LCtx = nil then
    Exit;
  GInflightLock.Enter;
  try
    LCtx.FRoute := ARoute;
  finally
    GInflightLock.Leave;
  end;
end;

procedure CtxSetUser(const AUserId: string);
var
  LCtx: TTramoRequestCtx;
begin
  LCtx := GReqCtx;
  if LCtx = nil then
    Exit;
  GInflightLock.Enter;
  try
    LCtx.FUserId := AUserId;
  finally
    GInflightLock.Leave;
  end;
end;

procedure CtxSetStatus(const AStatus: Integer);
begin
  if GReqCtx <> nil then
    GReqCtx.Status := AStatus;
end;

procedure CtxSetError(const ACode, AMessage: string);
begin
  if GReqCtx = nil then
    Exit;
  GReqCtx.ErrorCode := ACode;
  GReqCtx.ErrorMessage := Copy(AMessage, 1, 300);
end;

procedure CtxAddDb(const AAcquireMs, ATotalMs: Int64);
var
  LCtx: TTramoRequestCtx;
begin
  LCtx := GReqCtx;
  if LCtx = nil then
    Exit;
  Inc(LCtx.DbAcquireMs, AAcquireMs);
  Inc(LCtx.DbMs, ATotalMs);
  Inc(LCtx.TxCount);
end;

procedure CtxAddRedis(const ALockWaitMs, ACmdMs: Int64);
var
  LCtx: TTramoRequestCtx;
begin
  LCtx := GReqCtx;
  if LCtx = nil then
    Exit;
  Inc(LCtx.RedisLockWaitMs, ALockWaitMs);
  Inc(LCtx.RedisMs, ACmdMs);
  Inc(LCtx.RedisOps);
end;

procedure AddRequestFields(const AObj: TJSONObject);
var
  LCtx: TTramoRequestCtx;
begin
  LCtx := GReqCtx;
  if (LCtx = nil) or (AObj = nil) then
    Exit;
  AObj.AddPair('request_id', LCtx.RequestId);
  if LCtx.UserId <> '' then
    AObj.AddPair('user_id', LCtx.UserId);
  AObj.AddPair('method', LCtx.Method);
  AObj.AddPair('path', LCtx.Path);
  if LCtx.Route <> '' then
    AObj.AddPair('route', LCtx.Route);
end;

procedure LogAccess(const ACtx: TTramoRequestCtx; const AStatus: Integer);
var
  LJson: TJSONObject;
  LDur: Int64;
begin
  if (ACtx = nil) or (GLog = nil) then
    Exit;
  LDur := ACtx.ElapsedMs;
  if (AStatus = 200) and (not GLogHealth) and (ACtx.Path = '/api/health') then
    Exit;
  LJson := TJSONObject.Create;
  try
    LJson.AddPair('kind', 'access');
    LJson.AddPair('request_id', ACtx.RequestId);
    if ACtx.UserId <> '' then
      LJson.AddPair('user_id', ACtx.UserId);
    LJson.AddPair('ip', ACtx.Ip);
    LJson.AddPair('duration_ms', TJSONNumber.Create(LDur));
    LJson.AddPair('method', ACtx.Method);
    LJson.AddPair('path', ACtx.Path);
    if ACtx.QueryKeys <> '' then
      LJson.AddPair('query_keys', ACtx.QueryKeys);
    if ACtx.Route <> '' then
      LJson.AddPair('route', ACtx.Route);
    LJson.AddPair('status', TJSONNumber.Create(AStatus));
    if ACtx.ErrorCode <> '' then
      LJson.AddPair('code', ACtx.ErrorCode);
    if (AStatus >= 400) and (ACtx.ErrorMessage <> '') then
      LJson.AddPair('error_message', ACtx.ErrorMessage);
    LJson.AddPair('gate_wait_ms', TJSONNumber.Create(ACtx.GateWaitMs));
    LJson.AddPair('db_acquire_ms', TJSONNumber.Create(ACtx.DbAcquireMs));
    LJson.AddPair('db_ms', TJSONNumber.Create(ACtx.DbMs));
    LJson.AddPair('tx_count', TJSONNumber.Create(ACtx.TxCount));
    LJson.AddPair('redis_ms', TJSONNumber.Create(ACtx.RedisMs));
    LJson.AddPair('redis_lock_wait_ms', TJSONNumber.Create(ACtx.RedisLockWaitMs));
    LJson.AddPair('redis_ops', TJSONNumber.Create(ACtx.RedisOps));
    LJson.AddPair('bytes_in', TJSONNumber.Create(ACtx.BytesIn));
    if ACtx.UserAgent <> '' then
      LJson.AddPair('ua', ACtx.UserAgent);
    if AStatus >= 500 then
      GLog.Error('http', nil, LJson)
    else if LDur >= GSlowRequestMs then
    begin
      LJson.AddPair('slow', TJSONBool.Create(True));
      GLog.Warn('http', LJson);
    end
    else
      GLog.Info('http', LJson);
  finally
    LJson.Free;
  end;
end;

{ TInflightWatchdog }

constructor TInflightWatchdog.Create;
begin
  FWake := TEvent.Create(nil, True, False, '');
  inherited Create(False);
end;

destructor TInflightWatchdog.Destroy;
begin
  FWake.Free;
  inherited;
end;

procedure TInflightWatchdog.Stop;
begin
  Terminate;
  FWake.SetEvent;
  WaitFor;
end;

procedure TInflightWatchdog.Execute;
var
  LCtx: TTramoRequestCtx;
  LElapsed: Int64;
  LReports: TObjectList<TJSONObject>;
  LJson: TJSONObject;
begin
  while not Terminated do
  begin
    FWake.WaitFor(5000);
    if Terminated or (GLog = nil) then
      Break;
    LReports := TObjectList<TJSONObject>.Create(True);
    try
      GInflightLock.Enter;
      try
        for LCtx in GInflight.Keys do
        begin
          LElapsed := LCtx.ElapsedMs;
          if LElapsed < GInflightWarnMs then
            Continue;
          { Avisa ao cruzar o limite e depois a cada 60 s enquanto o pedido continuar preso. }
          if (LCtx.FLastInflightLogMs > 0) and (LElapsed - LCtx.FLastInflightLogMs < 60000) then
            Continue;
          LCtx.FLastInflightLogMs := LElapsed;
          LJson := TJSONObject.Create;
          LJson.AddPair('kind', 'inflight');
          LJson.AddPair('request_id', LCtx.RequestId);
          if LCtx.FUserId <> '' then
            LJson.AddPair('user_id', LCtx.FUserId);
          LJson.AddPair('ip', LCtx.Ip);
          LJson.AddPair('method', LCtx.Method);
          LJson.AddPair('path', LCtx.Path);
          if LCtx.FRoute <> '' then
            LJson.AddPair('route', LCtx.FRoute);
          LJson.AddPair('stage', StageName(TInterlocked.CompareExchange(LCtx.FStage, 0, 0)));
          LJson.AddPair('elapsed_ms', TJSONNumber.Create(LElapsed));
          LJson.AddPair('db_ms', TJSONNumber.Create(LCtx.DbMs));
          LJson.AddPair('redis_lock_wait_ms', TJSONNumber.Create(LCtx.RedisLockWaitMs));
          LJson.AddPair('inflight', TJSONNumber.Create(GInflightCount));
          LJson.AddPair('queued', TJSONNumber.Create(GQueuedCount));
          LReports.Add(LJson);
        end;
      finally
        GInflightLock.Leave;
      end;
      { Grava fora da trava: o log nunca segura o registro. }
      for LJson in LReports do
        GLog.Warn('requisicao em andamento', LJson);
    finally
      LReports.Free;
    end;
  end;
end;

procedure StartRequestDiagnostics;
begin
  if GCfg <> nil then
  begin
    GSlowRequestMs := Round(GCfg.GetNumber('server.slow_request_ms', 2000));
    GInflightWarnMs := Round(GCfg.GetNumber('server.inflight_warn_ms', 30000));
    GLogHealth := GCfg.GetBoolean('server.log_health', False);
  end;
  if (GWatchdog = nil) and (GInflightWarnMs > 0) then
    GWatchdog := TInflightWatchdog.Create;
end;

procedure StopRequestDiagnostics;
begin
  if GWatchdog <> nil then
  begin
    GWatchdog.Stop;
    FreeAndNil(GWatchdog);
  end;
end;

initialization
  GInflightLock := TCriticalSection.Create;
  GInflight := TDictionary<TTramoRequestCtx, Boolean>.Create;

finalization
  StopRequestDiagnostics;
  FreeAndNil(GInflight);
  FreeAndNil(GInflightLock);

end.
