unit AuditParseU;

// Uma linha do log JSON da API (logger do Framework) -> registro do painel.
//
// Formato da linha (Fwk.Logger.Impl.BuildEntry): timestamp, level, message, service, environment, version, os campos
// reservados no topo (request_id, user_id, ip, duration_ms) e o resto em "context". A API marca o tipo em context.kind:
//   access   = linha de acesso (uma por requisicao)        error    = 500 nao tratado, com o diagnostico do banco
//   redis    = Redis lento ou com falha                     gate     = portao cheio (503)
//   inflight = pedido ainda em andamento ha muito tempo     auth     = refresh recusado
//   dmvc     = aviso/erro do proprio DMVC
// Linha sem kind = "app" (ex.: boot). Linha que nao e JSON (Writeln do boot) = "raw".

interface

uses
  System.SysUtils,
  System.JSON;

type
  TAuditLine = record
    Ts: Int64;
    Level: string;
    Message: string;
    Kind: string;
    RequestId: string;
    UserId: string;
    Ip: string;
    DurationMs: Int64;
    Method: string;
    Path: string;
    Route: string;
    Status: Integer;
    Code: string;
    ErrorMessage: string;
    GateWaitMs: Int64;
    DbMs: Int64;
    DbAcquireMs: Int64;
    RedisMs: Int64;
    RedisLockWaitMs: Int64;
    Ua: string;
    SqlState: string;
    ErrorClass: string;
    { Agrupamento: so para erros (ver ShouldGroup). }
    Fingerprint: string;
    MessageNorm: string;
    Raw: string;
  end;

{ Interpreta a linha. Nunca falha: o que nao for JSON vira kind "raw" com o texto em Raw. }
function ParseLine(const ALine: string; const ADefaultTs: Int64): TAuditLine;

{ A linha entra num grupo de erro? Erro/fatal, menos a linha de acesso de um 500 INTERNAL (o grupo vem do evento
  "Erro nao tratado" da mesma requisicao, que tem o sqlstate). }
function ShouldGroup(const ALine: TAuditLine): Boolean;

{ Troca uuids, numeros e textos entre aspas por marcadores, para que o mesmo erro com valores diferentes caia no mesmo
  grupo. }
function NormalizeMessage(const AText: string): string;

implementation

uses
  System.RegularExpressions,
  AuditUtilU;

const
  RAW_MAX = 16384;

function NormalizeMessage(const AText: string): string;
begin
  Result := Copy(AText, 1, 600);
  Result := TRegEx.Replace(Result, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', '<uuid>');
  Result := TRegEx.Replace(Result, '"[^"]*"', '"<s>"');
  Result := TRegEx.Replace(Result, '''[^'']*''', '''<s>''');
  Result := TRegEx.Replace(Result, '\b\d+\b', '<n>');
  Result := Copy(Result, 1, 300);
end;

function ShouldGroup(const ALine: TAuditLine): Boolean;
begin
  Result := (SameText(ALine.Level, 'error') or SameText(ALine.Level, 'fatal'))
    and not (SameText(ALine.Kind, 'access') and SameText(ALine.Code, 'INTERNAL'));
end;

function ParseLine(const ALine: string; const ADefaultTs: Int64): TAuditLine;
var
  LValue: TJSONValue;
  LRoot, LCtx, LPg, LErr: TJSONObject;
  LStatusText: string;
begin
  Result := Default(TAuditLine);
  Result.Ts := ADefaultTs;
  Result.Raw := Copy(ALine, 1, RAW_MAX);
  try
    LValue := TJSONObject.ParseJSONValue(ALine);
  except
    LValue := nil;
  end;
  if not (LValue is TJSONObject) then
  begin
    LValue.Free;
    Result.Kind := 'raw';
    Result.Level := 'info';
    Result.Message := Copy(ALine, 1, 500);
    if (Pos('ERRO', ALine) > 0) or (Pos('Erro fatal', ALine) > 0) then
      Result.Level := 'error';
    Exit;
  end;
  try
    LRoot := TJSONObject(LValue);
    Result.Ts := IsoUtcToMs(JStr(LRoot, 'timestamp'));
    if Result.Ts = 0 then
      Result.Ts := ADefaultTs;
    Result.Level := LowerCase(JStr(LRoot, 'level', 'info'));
    Result.Message := Copy(JStr(LRoot, 'message'), 1, 1000);
    Result.RequestId := Copy(JStr(LRoot, 'request_id'), 1, 64);
    Result.UserId := Copy(JStr(LRoot, 'user_id'), 1, 64);
    Result.Ip := Copy(JStr(LRoot, 'ip'), 1, 64);
    Result.DurationMs := JInt(LRoot, 'duration_ms', 0);
    LCtx := JObj(LRoot, 'context');
    Result.Kind := LowerCase(JStr(LCtx, 'kind', 'app'));
    Result.Method := Copy(JStr(LCtx, 'method'), 1, 10);
    Result.Path := Copy(JStr(LCtx, 'path'), 1, 400);
    Result.Route := Copy(JStr(LCtx, 'route'), 1, 200);
    LStatusText := JStr(LCtx, 'status');
    Result.Status := StrToIntDef(LStatusText, 0);
    { O evento "Erro nao tratado" vira 500 INTERNAL na resposta. }
    if (Result.Kind = 'error') and (Result.Status = 0) then
      Result.Status := 500;
    Result.Code := Copy(JStr(LCtx, 'code'), 1, 60);
    Result.ErrorMessage := Copy(JStr(LCtx, 'error_message'), 1, 500);
    Result.GateWaitMs := JInt(LCtx, 'gate_wait_ms', 0);
    Result.DbMs := JInt(LCtx, 'db_ms', 0);
    Result.DbAcquireMs := JInt(LCtx, 'db_acquire_ms', 0);
    Result.RedisMs := JInt(LCtx, 'redis_ms', 0);
    Result.RedisLockWaitMs := JInt(LCtx, 'redis_lock_wait_ms', 0);
    Result.Ua := Copy(JStr(LCtx, 'ua'), 1, 120);
    Result.SqlState := JStr(LCtx, 'sqlstate');
    LPg := JObj(LCtx, 'pg');
    if (Result.SqlState = '') and (LPg <> nil) then
      Result.SqlState := JStr(LPg, 'sqlstate');
    Result.ErrorClass := JStr(LCtx, 'error_class');
    LErr := JObj(LRoot, 'error');
    if (Result.ErrorClass = '') and (LErr <> nil) then
      Result.ErrorClass := JStr(LErr, 'class');
    if ShouldGroup(Result) then
    begin
      if Result.Kind = 'access' then
        Result.MessageNorm := NormalizeMessage(Result.Code + ' ' + Result.ErrorMessage)
      else if JStr(LCtx, 'error_message') <> '' then
        Result.MessageNorm := NormalizeMessage(JStr(LCtx, 'error_message'))
      else if JStr(LCtx, 'failure') <> '' then
        Result.MessageNorm := NormalizeMessage(Result.Message + ': ' + JStr(LCtx, 'failure'))
      else
        Result.MessageNorm := NormalizeMessage(Result.Message);
      Result.Fingerprint := Sha1Hex(Result.Kind + '|' + Result.Route + '|' + IntToStr(Result.Status) + '|' +
        Result.SqlState + '|' + Result.ErrorClass + '|' + Result.MessageNorm);
    end;
  finally
    LValue.Free;
  end;
end;

end.
