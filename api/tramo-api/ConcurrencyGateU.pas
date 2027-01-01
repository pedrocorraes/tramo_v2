unit ConcurrencyGateU;

{ Portao de concorrencia do servidor HTTP.

  Por que existe: o pool do FireDAC (limite database.pool.max) e o WebBroker (MaxConnections) REJEITAM as
  requisicoes excedentes na hora (FireDAC -708 / "too many active connections"), em vez de enfileira-las.
  Com mais clientes simultaneos do que conexoes no pool, a API devolveria HTTP 500 em rajada.

  Este servidor envolve cada requisicao com um semaforo do tamanho do pool: as excedentes esperam sua vez
  (ate AWaitMs) e, se ainda assim nao houver vaga, recebem 503 com Retry-After. Regra: 1 conexao de banco
  por requisicao; um fluxo que precise de 2 conexoes simultaneas exige o semaforo e o pool dobrados.

  Diagnostico (TramoRequestCtxU): cada requisicao ganha aqui o seu contexto (request_id aceito do cabecalho
  X-Request-Id ou gerado) e, no fim, UMA linha de acesso JSON com status, tempos e usuario. Fica aqui, e nao num
  middleware do DMVC, para cobrir tambem o 503 do portao, o 413 e os erros que o DMVC trata sozinho. }

interface

uses
  System.SysUtils,
  System.SyncObjs,
  IdContext,
  IdCustomHTTPServer,
  IdHTTPWebBrokerBridge;

type
  TGatedHTTPServer = class(TIdHTTPWebBrokerBridge)
  private
    FGate: TSemaphore;
    FWaitMs: Cardinal;
  protected
    procedure DoCommandGet(AContext: TIdContext; ARequestInfo: TIdHTTPRequestInfo;
      AResponseInfo: TIdHTTPResponseInfo); override;
  public
    constructor CreateGated(const AMaxConcurrent: Integer; const AWaitMs: Cardinal);
    destructor Destroy; override;
  end;

implementation

uses
  System.JSON,
  TramoGlobalsU,
  TramoRequestCtxU,
  TramoUsageU;

{ IP de quem chamou: o primeiro do X-Forwarded-For (o nginx do host o escreve) ou o da conexao. So para diagnostico. }
function ClientIpOf(const ARequestInfo: TIdHTTPRequestInfo): string;
var
  LFwd: string;
  LComma: Integer;
begin
  LFwd := Trim(ARequestInfo.RawHeaders.Values['X-Forwarded-For']);
  LComma := Pos(',', LFwd);
  if LComma > 0 then
    LFwd := Trim(Copy(LFwd, 1, LComma - 1));
  if LFwd <> '' then
    Result := Copy(LFwd, 1, 64)
  else
    Result := ARequestInfo.RemoteIP;
end;

{ Corpo do 503 no envelope do Tramo ("error" e texto, como o front espera), com o request_id. }
function BusyBody(const ARequestId: string): string;
var
  LJson: TJSONObject;
begin
  LJson := TJSONObject.Create;
  try
    LJson.AddPair('success', TJSONBool.Create(False));
    LJson.AddPair('error', 'Servidor ocupado, tente novamente');
    LJson.AddPair('code', 'SRV-503');
    LJson.AddPair('request_id', ARequestId);
    Result := LJson.ToJSON;
  finally
    LJson.Free;
  end;
end;

procedure LogGateFull(const ACtx: TTramoRequestCtx);
var
  LJson: TJSONObject;
begin
  if GLog = nil then
    Exit;
  LJson := TJSONObject.Create;
  try
    LJson.AddPair('kind', 'gate');
    LJson.AddPair('request_id', ACtx.RequestId);
    LJson.AddPair('ip', ACtx.Ip);
    LJson.AddPair('method', ACtx.Method);
    LJson.AddPair('path', ACtx.Path);
    LJson.AddPair('gate_wait_ms', TJSONNumber.Create(ACtx.GateWaitMs));
    LJson.AddPair('inflight', TJSONNumber.Create(GInflightCount));
    LJson.AddPair('queued', TJSONNumber.Create(GQueuedCount));
    GLog.Warn('portao cheio', LJson);
  finally
    LJson.Free;
  end;
end;

constructor TGatedHTTPServer.CreateGated(const AMaxConcurrent: Integer; const AWaitMs: Cardinal);
begin
  inherited Create(nil);
  FGate := TSemaphore.Create(nil, AMaxConcurrent, AMaxConcurrent, '');
  FWaitMs := AWaitMs;
end;

destructor TGatedHTTPServer.Destroy;
begin
  inherited;
  FGate.Free;
end;

procedure TGatedHTTPServer.DoCommandGet(AContext: TIdContext; ARequestInfo: TIdHTTPRequestInfo;
  AResponseInfo: TIdHTTPResponseInfo);
var
  LCtx: TTramoRequestCtx;
  LWaitStart: Int64;
  LSignaled: Boolean;
  LStatus: Integer;
begin
  LCtx := BeginRequest(ARequestInfo.RawHeaders.Values['X-Request-Id'], ARequestInfo.Command,
    ARequestInfo.Document, ARequestInfo.QueryParams, ClientIpOf(ARequestInfo), ARequestInfo.UserAgent,
    ARequestInfo.ContentLength);
  try
    LWaitStart := NowTicks;
    TInterlocked.Increment(GQueuedCount);
    try
      LSignaled := FGate.WaitFor(FWaitMs) = wrSignaled;
    finally
      TInterlocked.Decrement(GQueuedCount);
    end;
    LCtx.GateWaitMs := TicksToMs(NowTicks - LWaitStart);
    if not LSignaled then
    begin
      AResponseInfo.ResponseNo := 503;
      AResponseInfo.CustomHeaders.Values['Retry-After'] := '2';
      AResponseInfo.CustomHeaders.Values['X-Request-Id'] := LCtx.RequestId;
      AResponseInfo.ContentType := 'application/json';
      AResponseInfo.ContentText := BusyBody(LCtx.RequestId);
      LCtx.Status := 503;
      LCtx.ErrorCode := 'SRV-503';
      LCtx.ErrorMessage := 'Servidor ocupado (portao cheio)';
      LogGateFull(LCtx);
      Exit;
    end;
    try
      CtxSetStage(tsRouting);
      inherited DoCommandGet(AContext, ARequestInfo, AResponseInfo);
    finally
      FGate.Release;
    end;
  finally
    { Status: o que o DMVC gravou (OnAfterRouting / RenderFail); se faltar, o da resposta do Indy. }
    LStatus := LCtx.Status;
    if LStatus <= 0 then
      LStatus := AResponseInfo.ResponseNo;
    try
      LogAccess(LCtx, LStatus);
      NoteRequest(LCtx.UserId, LCtx.Method, LCtx.Path, LStatus, LCtx.Route <> '');
    except
      { o log e a contagem nunca derrubam a resposta }
    end;
    EndRequest(LCtx);
  end;
end;

end.
