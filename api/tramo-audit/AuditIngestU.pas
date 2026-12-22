unit AuditIngestU;

// Leitura continua do log JSON da API para o banco do painel.
//
// O arquivo: /var/log/tramo/api.jsonl (volume tramo_api_logs, montado SO PARA LEITURA). O logger do Framework gira o
// arquivo por tamanho: renomeia para api.jsonl.yyyymmdd_hhnnsszzz (a ordem do nome e a ordem do tempo), abre um novo e
// apaga os mais antigos acima de logger.file.max_files (Fwk.Logger.Impl, RotateFileIfNeeded/PruneOldFiles).
//
// Como a leitura acompanha a rotacao sem perder nem repetir linha:
//   - ingest_state guarda a IDENTIDADE do arquivo que estava sendo lido (sha1 dos primeiros head_len bytes, ate 512) e
//     a POSICAO em bytes ja consumida;
//   - a cada ciclo (1 s) procura, entre o arquivo atual e os girados, o que tem aquela identidade e continua dali;
//     terminado um arquivo girado, passa ao seguinte (do mais antigo ao atual) a partir do zero;
//   - so consome linhas completas (terminadas em \n): a linha pela metade espera o proximo ciclo;
//   - grava as linhas e a nova posicao NA MESMA TRANSACAO: se o processo cair no meio, nada entra duas vezes;
//   - se o arquivo de onde parou ja foi apagado (painel parado por muito tempo), grava um evento "gap" e segue do mais
//     antigo que ainda existe.
// O arquivo e aberto com fmShareDenyNone: nenhuma trava que atrapalhe a API de gravar.
//
// Limpeza (de hora em hora): requisicoes normais e eventos info depois de audit.retention_ok_days; erros, lentas e
// avisos depois de audit.retention_days; grupos de erro sem ocorrencia ha 90 dias; sessoes vencidas.

interface

uses
  System.SysUtils,
  System.JSON;

procedure StartIngest;
procedure StopIngest;

{ Estado da coleta para a tela "Status": ultimo ciclo, ultima linha lida, lacunas, erro, arquivos vistos. }
function IngestStatusJson: TJSONObject;

implementation

uses
  System.Classes,
  System.Variants,
  System.SyncObjs,
  System.IOUtils,
  System.Generics.Collections,
  System.Generics.Defaults,
  Fwk.Database,
  AuditGlobalsU,
  AuditParseU,
  AuditUtilU;

const
  SOURCE = 'api';
  HEAD_MAX = 512;
  CHUNK_MAX = 4 * 1024 * 1024;
  PURGE_EVERY_MS = 60 * 60 * 1000;
  PURGE_BATCH = 5000;
  GROUP_KEEP_DAYS = 90;
  DAY_MS = Int64(24) * 60 * 60 * 1000;

type
  TIngestState = record
    Exists: Boolean;
    HeadHash: string;
    HeadLen: Integer;
    Offset: Int64;
  end;

  TIngestThread = class(TThread)
  private
    FWake: TEvent;
    FLastPurge: Int64;
    procedure Cycle;
    procedure Purge;
  protected
    procedure Execute; override;
  public
    constructor Create;
    destructor Destroy; override;
    procedure Stop;
  end;

var
  GThread: TIngestThread;
  GStatusLock: TCriticalSection;
  GLastCycleMs: Int64;
  GLastLineTs: Int64;
  GLinesTotal: Int64;
  GGaps: Integer;
  GLastError: string;
  GFilesSeen: Integer;
  GCurrentFile: string;

{ ---------- arquivo ---------- }

function ListLogFiles: TArray<string>;
var
  LLive: string;
  LRotated: TArray<string>;
  LList: TList<string>;
begin
  LLive := TPath.Combine(GLogDir, GLogFile);
  LList := TList<string>.Create;
  try
    if TDirectory.Exists(GLogDir) then
    begin
      LRotated := TDirectory.GetFiles(GLogDir, GLogFile + '.*');
      TArray.Sort<string>(LRotated);
      LList.AddRange(LRotated);
    end;
    if TFile.Exists(LLive) then
      LList.Add(LLive);
    Result := LList.ToArray;
  finally
    LList.Free;
  end;
end;

function FileSizeOf(const APath: string): Int64;
var
  LStream: TFileStream;
begin
  try
    LStream := TFileStream.Create(APath, fmOpenRead or fmShareDenyNone);
    try
      Result := LStream.Size;
    finally
      LStream.Free;
    end;
  except
    Result := -1;
  end;
end;

{ Sha1 dos primeiros ALen bytes (ou de todos, se o arquivo for menor). False se nao abrir. }
function HeadOf(const APath: string; const ALen: Integer; out AHash: string; out AActualLen: Integer): Boolean;
var
  LStream: TFileStream;
  LBytes: TBytes;
begin
  AHash := '';
  AActualLen := 0;
  try
    LStream := TFileStream.Create(APath, fmOpenRead or fmShareDenyNone);
    try
      if LStream.Size < ALen then
        AActualLen := LStream.Size
      else
        AActualLen := ALen;
      SetLength(LBytes, AActualLen);
      if AActualLen > 0 then
        LStream.ReadBuffer(LBytes[0], AActualLen);
      AHash := Sha1Hex(LBytes, AActualLen);
      Result := True;
    finally
      LStream.Free;
    end;
  except
    Result := False;
  end;
end;

function Matches(const APath: string; const AState: TIngestState): Boolean;
var
  LHash: string;
  LLen: Integer;
begin
  Result := HeadOf(APath, AState.HeadLen, LHash, LLen) and (LLen = AState.HeadLen) and (LHash = AState.HeadHash);
end;

{ Le de AOffset ate a ultima quebra de linha (no maximo CHUNK_MAX). ANewOffset = posicao depois da ultima linha
  completa. }
function ReadLines(const APath: string; const AOffset: Int64; out ANewOffset: Int64): TArray<string>;
var
  LStream: TFileStream;
  LBytes: TBytes;
  LCount, LLast, I: Integer;
  LText: string;
  LLines: TList<string>;
  LLine: string;
begin
  Result := nil;
  ANewOffset := AOffset;
  LStream := TFileStream.Create(APath, fmOpenRead or fmShareDenyNone);
  try
    if LStream.Size <= AOffset then
      Exit;
    LCount := LStream.Size - AOffset;
    if LCount > CHUNK_MAX then
      LCount := CHUNK_MAX;
    SetLength(LBytes, LCount);
    LStream.Position := AOffset;
    LStream.ReadBuffer(LBytes[0], LCount);
  finally
    LStream.Free;
  end;
  LLast := -1;
  for I := LCount - 1 downto 0 do
    if LBytes[I] = 10 then
    begin
      LLast := I;
      Break;
    end;
  if LLast < 0 then
    Exit;
  ANewOffset := AOffset + LLast + 1;
  LText := TEncoding.UTF8.GetString(LBytes, 0, LLast + 1);
  LLines := TList<string>.Create;
  try
    for LLine in LText.Split([#10]) do
      if Trim(LLine) <> '' then
        LLines.Add(LLine.TrimRight([#13]));
    Result := LLines.ToArray;
  finally
    LLines.Free;
  end;
end;

{ ---------- banco ---------- }

function LoadState: TIngestState;
var
  LRow: TFwkRow;
begin
  Result := Default(TIngestState);
  if GDb.QueryOne('SELECT head_hash, head_len, file_offset FROM ingest_state WHERE source = :s',
    [TFwkParam.Create('s', SOURCE)], LRow) then
    try
      Result.Exists := True;
      Result.HeadHash := string(LRow['head_hash']);
      Result.HeadLen := Integer(LRow['head_len']);
      Result.Offset := Int64(LRow['file_offset']);
    finally
      LRow.Free;
    end;
end;

function LastTsParam(const ATs: Int64): Variant;
begin
  if ATs > 0 then
    Result := ATs
  else
    Result := Null;
end;

procedure SaveState(const ATx: IFwkTransaction; const AState: TIngestState; const ALastLineTs: Int64);
begin
  GDb.Execute('INSERT INTO ingest_state (source, head_hash, head_len, file_offset, updated_at, last_line_ts) ' +
    'VALUES (:s, :h, :l, :o, :u, :t) ON CONFLICT(source) DO UPDATE SET head_hash = excluded.head_hash, ' +
    'head_len = excluded.head_len, file_offset = excluded.file_offset, updated_at = excluded.updated_at, ' +
    'last_line_ts = coalesce(excluded.last_line_ts, ingest_state.last_line_ts)',
    [TFwkParam.Create('s', SOURCE), TFwkParam.Create('h', AState.HeadHash), TFwkParam.Create('l', AState.HeadLen),
     TFwkParam.Create('o', AState.Offset), TFwkParam.Create('u', NowUtcMs),
     TFwkParam.CreateInt('t', LastTsParam(ALastLineTs))], ATx);
end;

procedure InsertLine(const ATx: IFwkTransaction; const L: TAuditLine);
begin
  if L.Kind = 'access' then
    GDb.Execute('INSERT INTO requests (request_id, ts_end, ts_start, level, method, path, route, status, code, ' +
      'error_message, duration_ms, gate_wait_ms, db_ms, db_acquire_ms, redis_ms, redis_lock_wait_ms, user_id, ip, ua) ' +
      'VALUES (:rid, :te, :ts, :lv, :m, :p, :r, :st, :c, :em, :d, :g, :db, :dba, :rd, :rl, :u, :ip, :ua)',
      [TFwkParam.Create('rid', L.RequestId), TFwkParam.Create('te', L.Ts), TFwkParam.Create('ts', L.Ts - L.DurationMs),
       TFwkParam.Create('lv', L.Level), TFwkParam.Create('m', L.Method), TFwkParam.Create('p', L.Path),
       TFwkParam.Create('r', L.Route), TFwkParam.Create('st', L.Status), TFwkParam.Create('c', L.Code),
       TFwkParam.Create('em', L.ErrorMessage), TFwkParam.Create('d', L.DurationMs),
       TFwkParam.Create('g', L.GateWaitMs), TFwkParam.Create('db', L.DbMs), TFwkParam.Create('dba', L.DbAcquireMs),
       TFwkParam.Create('rd', L.RedisMs), TFwkParam.Create('rl', L.RedisLockWaitMs), TFwkParam.Create('u', L.UserId),
       TFwkParam.Create('ip', L.Ip), TFwkParam.Create('ua', L.Ua)], ATx);
  { Os demais tipos vao para events. A linha de acesso que entra num grupo de erro (ex.: 503 do portao) tambem, para a
    contagem do grupo por periodo (a tela "Erros" conta em events). }
  if (L.Kind <> 'access') or (L.Fingerprint <> '') then
    GDb.Execute('INSERT INTO events (ts, level, kind, message, request_id, user_id, route, fingerprint, raw) ' +
      'VALUES (:ts, :lv, :k, :m, :rid, :u, :r, :fp, :raw)',
      [TFwkParam.Create('ts', L.Ts), TFwkParam.Create('lv', L.Level), TFwkParam.Create('k', L.Kind),
       TFwkParam.Create('m', L.Message), TFwkParam.Create('rid', L.RequestId), TFwkParam.Create('u', L.UserId),
       TFwkParam.Create('r', L.Route), TFwkParam.Create('fp', L.Fingerprint), TFwkParam.Create('raw', L.Raw)], ATx);
  if L.Fingerprint <> '' then
    GDb.Execute('INSERT INTO error_groups (fingerprint, route, status, sqlstate, error_class, message_norm, first_seen, ' +
      'last_seen, count, last_request_id) VALUES (:fp, :r, :st, :sq, :ec, :mn, :ts, :ts2, 1, :rid) ' +
      'ON CONFLICT(fingerprint) DO UPDATE SET count = error_groups.count + 1, ' +
      'last_seen = max(error_groups.last_seen, excluded.last_seen), ' +
      'last_request_id = CASE WHEN excluded.last_seen >= error_groups.last_seen THEN excluded.last_request_id ' +
      'ELSE error_groups.last_request_id END',
      [TFwkParam.Create('fp', L.Fingerprint), TFwkParam.Create('r', L.Route), TFwkParam.Create('st', L.Status),
       TFwkParam.Create('sq', L.SqlState), TFwkParam.Create('ec', L.ErrorClass), TFwkParam.Create('mn', L.MessageNorm),
       TFwkParam.Create('ts', L.Ts), TFwkParam.Create('ts2', L.Ts), TFwkParam.Create('rid', L.RequestId)], ATx);
end;

procedure InsertGap(const AMessage: string);
begin
  GDb.Execute('INSERT INTO events (ts, level, kind, message) VALUES (:ts, ''warn'', ''gap'', :m)',
    [TFwkParam.Create('ts', NowUtcMs), TFwkParam.Create('m', AMessage)]);
  GStatusLock.Enter;
  try
    Inc(GGaps);
  finally
    GStatusLock.Leave;
  end;
end;

{ Grava as linhas do pedaco lido (ate CHUNK_MAX bytes) e a nova posicao NA MESMA transacao: uma queda no meio desfaz
  as duas coisas, entao o pedaco e relido inteiro no proximo ciclo (nunca entra duas vezes nem se perde). }
procedure StoreLines(const ALines: TArray<string>; const AState: TIngestState);
var
  I: Integer;
  LTx: IFwkTransaction;
  LLine: TAuditLine;
  LLastTs: Int64;
  LDefaultTs: Int64;
begin
  LDefaultTs := NowUtcMs;
  LLastTs := 0;
  LTx := GDb.BeginTransaction;
  try
    for I := 0 to High(ALines) do
    begin
      LLine := ParseLine(ALines[I], LDefaultTs);
      InsertLine(LTx, LLine);
      if LLine.Ts > LLastTs then
        LLastTs := LLine.Ts;
    end;
    SaveState(LTx, AState, LLastTs);
    GDb.Commit(LTx);
  except
    GDb.Rollback(LTx);
    raise;
  end;
  GStatusLock.Enter;
  try
    Inc(GLinesTotal, Length(ALines));
    if LLastTs > GLastLineTs then
      GLastLineTs := LLastTs;
  finally
    GStatusLock.Leave;
  end;
end;

{ ---------- thread ---------- }

constructor TIngestThread.Create;
begin
  FWake := TEvent.Create(nil, True, False, '');
  FLastPurge := 0;
  inherited Create(False);
end;

destructor TIngestThread.Destroy;
begin
  FWake.Free;
  inherited;
end;

procedure TIngestThread.Stop;
begin
  Terminate;
  FWake.SetEvent;
  WaitFor;
end;

procedure TIngestThread.Cycle;
var
  LFiles: TArray<string>;
  LState, LNew: TIngestState;
  LIdx, I, LGuard: Integer;
  LLines: TArray<string>;
  LNewOffset, LSize: Int64;
  LHash: string;
  LLen: Integer;
begin
  for LGuard := 1 to 50 do
  begin
    if Terminated then
      Exit;
    LFiles := ListLogFiles;
    GStatusLock.Enter;
    try
      GFilesSeen := Length(LFiles);
    finally
      GStatusLock.Leave;
    end;
    if Length(LFiles) = 0 then
      Exit;
    LState := LoadState;
    LIdx := -1;
    if not LState.Exists then
    begin
      { Primeira vez: do girado mais antigo ao atual. }
      LIdx := 0;
      LState.Offset := 0;
    end
    else if LState.HeadLen = 0 then
      { Estava num arquivo vazio: so pode ser o atual. }
      LIdx := High(LFiles)
    else
    begin
      for I := High(LFiles) downto 0 do
        if Matches(LFiles[I], LState) then
        begin
          LIdx := I;
          Break;
        end;
      if LIdx < 0 then
      begin
        InsertGap('O arquivo de log de onde a leitura parou ja foi apagado pela rotacao (painel parado por muito ' +
          'tempo?). A leitura segue do arquivo mais antigo que ainda existe; o intervalo entre eles ficou sem dados.');
        LIdx := 0;
        LState.Offset := 0;
      end;
    end;

    LSize := FileSizeOf(LFiles[LIdx]);
    if (LSize >= 0) and (LSize < LState.Offset) then
      LState.Offset := 0; { o arquivo diminuiu: foi recriado }

    GStatusLock.Enter;
    try
      GCurrentFile := ExtractFileName(LFiles[LIdx]);
    finally
      GStatusLock.Leave;
    end;

    LLines := ReadLines(LFiles[LIdx], LState.Offset, LNewOffset);
    if not HeadOf(LFiles[LIdx], HEAD_MAX, LHash, LLen) then
      Exit;
    LNew.Exists := True;
    LNew.HeadHash := LHash;
    LNew.HeadLen := LLen;
    LNew.Offset := LNewOffset;
    if Length(LLines) > 0 then
    begin
      StoreLines(LLines, LNew);
      Continue; { pode haver mais no mesmo arquivo }
    end;
    { Nada novo neste arquivo. Se for um girado e ja foi lido ate o fim, passa ao proximo a partir do zero. }
    if (LIdx < High(LFiles)) and (LNewOffset >= FileSizeOf(LFiles[LIdx])) then
    begin
      if not HeadOf(LFiles[LIdx + 1], HEAD_MAX, LHash, LLen) then
        Exit;
      LNew.HeadHash := LHash;
      LNew.HeadLen := LLen;
      LNew.Offset := 0;
      StoreLines(nil, LNew);
      Continue;
    end;
    { Atual e em dia: atualiza a identidade (o arquivo pode ter crescido ate os 512 bytes) se mudou. }
    if (not LState.Exists) or (LNew.HeadHash <> LState.HeadHash) or (LNew.Offset <> LState.Offset) then
      StoreLines(nil, LNew);
    Exit;
  end;
end;

procedure PurgeLoop(const ASql: string; const AParams: TArray<TFwkParam>);
var
  LDeleted, LGuard: Integer;
begin
  for LGuard := 1 to 1000 do
  begin
    LDeleted := GDb.Execute(ASql, AParams);
    if LDeleted < PURGE_BATCH then
      Break;
  end;
end;

procedure TIngestThread.Purge;
var
  LNow, LCut, LCutOk: Int64;
begin
  LNow := NowUtcMs;
  LCut := LNow - GRetentionDays * DAY_MS;
  LCutOk := LNow - GRetentionOkDays * DAY_MS;
  PurgeLoop('DELETE FROM requests WHERE id IN (SELECT id FROM requests WHERE ts_end < :c LIMIT ' +
    IntToStr(PURGE_BATCH) + ')', [TFwkParam.Create('c', LCut)]);
  PurgeLoop('DELETE FROM requests WHERE id IN (SELECT id FROM requests WHERE ts_end < :c AND status < 500 ' +
    'AND duration_ms < :slow LIMIT ' + IntToStr(PURGE_BATCH) + ')',
    [TFwkParam.Create('c', LCutOk), TFwkParam.Create('slow', GSlowMs)]);
  PurgeLoop('DELETE FROM events WHERE id IN (SELECT id FROM events WHERE ts < :c LIMIT ' + IntToStr(PURGE_BATCH) + ')',
    [TFwkParam.Create('c', LCut)]);
  PurgeLoop('DELETE FROM events WHERE id IN (SELECT id FROM events WHERE ts < :c AND level IN (''info'', ''debug'') ' +
    'LIMIT ' + IntToStr(PURGE_BATCH) + ')', [TFwkParam.Create('c', LCutOk)]);
  GDb.Execute('DELETE FROM error_groups WHERE last_seen < :c', [TFwkParam.Create('c', LNow - GROUP_KEEP_DAYS * DAY_MS)]);
  GDb.Execute('DELETE FROM sessions WHERE expires_at < :n OR last_seen < :i',
    [TFwkParam.Create('n', LNow), TFwkParam.Create('i', LNow - GSessionIdleMs)]);
  GDb.Execute('DELETE FROM access_audit WHERE ts < :c', [TFwkParam.Create('c', LNow - GROUP_KEEP_DAYS * DAY_MS)]);
end;

procedure TIngestThread.Execute;
begin
  while not Terminated do
  begin
    try
      Cycle;
      GStatusLock.Enter;
      try
        GLastCycleMs := NowUtcMs;
        GLastError := '';
      finally
        GStatusLock.Leave;
      end;
      if NowUtcMs - FLastPurge >= PURGE_EVERY_MS then
      begin
        FLastPurge := NowUtcMs;
        Purge;
      end;
    except
      on E: Exception do
      begin
        GStatusLock.Enter;
        try
          GLastError := E.ClassName + ': ' + E.Message;
        finally
          GStatusLock.Leave;
        end;
        if GLog <> nil then
          GLog.Error('Falha na leitura do log da API', E);
        { espera mais antes de tentar de novo (disco, arquivo travado...) }
        FWake.WaitFor(5000);
      end;
    end;
    FWake.WaitFor(1000);
  end;
end;

procedure StartIngest;
begin
  if GThread = nil then
    GThread := TIngestThread.Create;
end;

procedure StopIngest;
begin
  if GThread <> nil then
  begin
    GThread.Stop;
    FreeAndNil(GThread);
  end;
end;

function IngestStatusJson: TJSONObject;
var
  LNow: Int64;
begin
  LNow := NowUtcMs;
  Result := TJSONObject.Create;
  GStatusLock.Enter;
  try
    Result.AddPair('now', TJSONNumber.Create(LNow));
    Result.AddPair('last_cycle', TJSONNumber.Create(GLastCycleMs));
    Result.AddPair('last_line_ts', TJSONNumber.Create(GLastLineTs));
    if GLastLineTs > 0 then
      Result.AddPair('lag_s', TJSONNumber.Create((LNow - GLastLineTs) div 1000));
    Result.AddPair('lines_total', TJSONNumber.Create(GLinesTotal));
    Result.AddPair('gaps', TJSONNumber.Create(GGaps));
    Result.AddPair('files_seen', TJSONNumber.Create(GFilesSeen));
    Result.AddPair('current_file', GCurrentFile);
    Result.AddPair('ingest_ok', TJSONBool.Create((GLastError = '') and (LNow - GLastCycleMs < 30000)));
    if GLastError <> '' then
      Result.AddPair('last_error', GLastError);
  finally
    GStatusLock.Leave;
  end;
end;

initialization
  GStatusLock := TCriticalSection.Create;

finalization
  StopIngest;
  GStatusLock.Free;

end.
