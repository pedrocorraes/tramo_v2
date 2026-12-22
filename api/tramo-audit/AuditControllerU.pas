unit AuditControllerU;

// Rotas do painel de auditoria (todas em /auditoria/api). Somente leitura dos dados coletados do log da API.
// A sessao e o cabecalho X-Audit sao exigidos pelo TAuditMiddleware (menos login e health).
// Respostas: { success: true, data } ou { success: false, error, code }. Horarios em ms UTC; a tela converte para o
// horario de Brasilia.
// As listas sao montadas pelo proprio SQLite (json_object / json_group_array) e saem como texto, sem reparse.

interface

uses
  System.SysUtils,
  System.JSON,
  MVCFramework,
  MVCFramework.Commons;

type
  [MVCPath('/auditoria/api')]
  TAuditController = class(TMVCController)
  private
    procedure SendData(const AStatus: Integer; const ADataJson: string);
    procedure SendFail(const AStatus: Integer; const ACode, AMessage: string);
    function ClientIp: string;
    function QInt64(const AName: string; const ADefault: Int64): Int64;
    procedure Window(out AFrom, ATo: Int64);
    function CurrentUser: string;
  public
    [MVCPath('/health')]
    [MVCHTTPMethod([httpGET])]
    procedure Health;

    [MVCPath('/login')]
    [MVCHTTPMethod([httpPOST])]
    procedure Login;

    [MVCPath('/logout')]
    [MVCHTTPMethod([httpPOST])]
    procedure Logout;

    [MVCPath('/me')]
    [MVCHTTPMethod([httpGET])]
    procedure Me;

    // { current_password, new_password }: troca a propria senha (senha forte; encerra as outras sessoes).
    [MVCPath('/password')]
    [MVCHTTPMethod([httpPOST])]
    procedure ChangePassword;

    // Estado da coleta: atraso, ultima linha lida, lacunas, tamanho do banco.
    [MVCPath('/status')]
    [MVCHTTPMethod([httpGET])]
    procedure Status;

    // ?from&to&status=5xx|4xx|slow|NNN&route&user&min_ms&q&before_ts&before_id&limit
    [MVCPath('/requests')]
    [MVCHTTPMethod([httpGET])]
    procedure Requests;

    // Uma requisicao (request_id inteiro ou os 8+ primeiros caracteres): a linha de acesso e TODOS os eventos dela.
    [MVCPath('/requests/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure RequestDetail;

    // Grupos de erro com ocorrencias no periodo.
    [MVCPath('/errors')]
    [MVCHTTPMethod([httpGET])]
    procedure Errors;

    [MVCPath('/errors/($fp)')]
    [MVCHTTPMethod([httpGET])]
    procedure ErrorDetail;

    // Por intervalo: total, 5xx, 503, lentas, tempo medio e maximo; mais pedidos presos, Redis lento e portao cheio.
    [MVCPath('/latency')]
    [MVCHTTPMethod([httpGET])]
    procedure Latency;

    // ?from&to&kind&level&limit
    [MVCPath('/events')]
    [MVCHTTPMethod([httpGET])]
    procedure Events;
  end;

implementation

uses
  System.Classes,
  System.IOUtils,
  System.Generics.Collections,
  Fwk.Database,
  AuditGlobalsU,
  AuditUsersU,
  AuditIngestU,
  AuditUtilU;

const
  COOKIE_NAME = 'tramo_audit';
  DAY_MS = Int64(24) * 60 * 60 * 1000;
  { Linha de requisicao para a tela. }
  REQ_JSON = 'json_object(''id'', id, ''request_id'', request_id, ''ts_end'', ts_end, ''ts_start'', ts_start, ' +
    '''level'', level, ''method'', method, ''path'', path, ''route'', route, ''status'', status, ''code'', code, ' +
    '''error_message'', error_message, ''duration_ms'', duration_ms, ''gate_wait_ms'', gate_wait_ms, ''db_ms'', db_ms, ' +
    '''db_acquire_ms'', db_acquire_ms, ''redis_ms'', redis_ms, ''redis_lock_wait_ms'', redis_lock_wait_ms, ' +
    '''user_id'', user_id, ''ip'', ip, ''ua'', ua)';
  { Evento com a linha JSON original (quando valida) em "raw". }
  EVT_JSON = 'json_object(''id'', id, ''ts'', ts, ''level'', level, ''kind'', kind, ''message'', message, ' +
    '''request_id'', request_id, ''user_id'', user_id, ''route'', route, ''fingerprint'', fingerprint, ' +
    '''raw'', CASE WHEN json_valid(raw) THEN json(raw) ELSE raw END)';

{ So letras, digitos, '-', '_', '.' e '/' (filtros de rota e id): o resto sai. Os valores vao sempre por parametro;
  isto so evita curinga do LIKE vindo de fora. }
function CleanFilter(const AText: string; const AMax: Integer): string;
var
  C: Char;
begin
  Result := '';
  for C in Copy(AText, 1, AMax) do
    if CharInSet(C, ['A'..'Z', 'a'..'z', '0'..'9', '-', '_', '.', '/']) then
      Result := Result + C;
end;

procedure TAuditController.SendData(const AStatus: Integer; const ADataJson: string);
var
  LData: string;
begin
  LData := ADataJson;
  if LData = '' then
    LData := 'null';
  Context.Response.ContentType := 'application/json; charset=utf-8';
  Render(AStatus, '{"success":true,"data":' + LData + '}');
end;

procedure TAuditController.SendFail(const AStatus: Integer; const ACode, AMessage: string);
var
  LJson: TJSONObject;
  LText: string;
begin
  LJson := TJSONObject.Create;
  try
    LJson.AddPair('success', TJSONBool.Create(False));
    LJson.AddPair('error', AMessage);
    LJson.AddPair('code', ACode);
    LText := LJson.ToJSON;
    Context.Response.ContentType := 'application/json; charset=utf-8';
    Render(AStatus, LText);
  finally
    LJson.Free;
  end;
end;

function TAuditController.ClientIp: string;
var
  LFwd: string;
  LComma: Integer;
begin
  LFwd := Trim(Context.Request.Headers['X-Forwarded-For']);
  LComma := Pos(',', LFwd);
  if LComma > 0 then
    LFwd := Trim(Copy(LFwd, 1, LComma - 1));
  if LFwd <> '' then
    Result := Copy(LFwd, 1, 64)
  else
    Result := Context.Request.ClientIp;
end;

function TAuditController.QInt64(const AName: string; const ADefault: Int64): Int64;
begin
  Result := StrToInt64Def(Trim(Context.Request.QueryStringParam(AName)), ADefault);
end;

procedure TAuditController.Window(out AFrom, ATo: Int64);
begin
  ATo := QInt64('to', 0);
  if ATo <= 0 then
    ATo := NowUtcMs;
  AFrom := QInt64('from', 0);
  if (AFrom <= 0) or (AFrom >= ATo) then
    AFrom := ATo - DAY_MS;
  { no maximo 31 dias por consulta }
  if ATo - AFrom > 31 * DAY_MS then
    AFrom := ATo - 31 * DAY_MS;
end;

function TAuditController.CurrentUser: string;
var
  LUser: string;
begin
  if Context.Data.TryGetValue('audit_user', LUser) then
    Result := LUser
  else
    Result := '';
end;

procedure TAuditController.Health;
var
  LStatus: TJSONObject;
  LOk: Boolean;
begin
  { Publico (healthcheck do Docker): so "ok" e o atraso, nada dos dados. }
  LStatus := IngestStatusJson;
  try
    LOk := LStatus.GetValue<Boolean>('ingest_ok', False);
    SendData(200, '{"ok":' + LowerCase(BoolToStr(LOk, True)) + ',"lag_s":' +
      IntToStr(LStatus.GetValue<Int64>('lag_s', -1)) + '}');
  finally
    LStatus.Free;
  end;
end;

procedure TAuditController.Login;
var
  LBody: TJSONValue;
  LUser, LPass, LToken, LCookie: string;
  LRetry: Integer;
begin
  LBody := TJSONObject.ParseJSONValue(Context.Request.Body);
  try
    if not (LBody is TJSONObject) then
    begin
      SendFail(400, 'VAL-BODY', 'Informe usuario e senha');
      Exit;
    end;
    LUser := JStr(TJSONObject(LBody), 'username');
    LPass := JStr(TJSONObject(LBody), 'password');
  finally
    LBody.Free;
  end;
  if (LUser = '') or (LPass = '') or (Length(LPass) > 200) then
  begin
    SendFail(400, 'VAL-BODY', 'Informe usuario e senha');
    Exit;
  end;
  case AuditLogin(LUser, LPass, ClientIp, LToken, LRetry) of
    lrOk:
      begin
        LCookie := COOKIE_NAME + '=' + LToken + '; Path=/auditoria/; HttpOnly; SameSite=Strict; Max-Age=' +
          IntToStr(GSessionMaxMs div 1000);
        if GCookieSecure then
          LCookie := LCookie + '; Secure';
        Context.Response.CustomHeaders.Values['Set-Cookie'] := LCookie;
        SendData(200, '{"username":"' + LowerCase(CleanFilter(LUser, 60)) + '"}');
      end;
    lrThrottled:
      begin
        Context.Response.CustomHeaders.Values['Retry-After'] := IntToStr(LRetry);
        SendFail(429, 'RATE-LIMIT', Format('Muitas tentativas. Tente de novo em %d segundos.', [LRetry]));
      end;
    lrDisabled:
      SendFail(403, 'LOGIN-OFF', 'Nenhum usuario configurado para o painel (AUDIT_USERS).');
  else
    SendFail(401, 'LOGIN-INVALID', 'Usuario ou senha invalidos');
  end;
end;

procedure TAuditController.Logout;
begin
  AuditLogout(CookieFromHeader(Context.Request.Headers['Cookie'], COOKIE_NAME));
  AuditRecord(CurrentUser, 'logout', ClientIp, '');
  Context.Response.CustomHeaders.Values['Set-Cookie'] := COOKIE_NAME +
    '=; Path=/auditoria/; HttpOnly; SameSite=Strict; Max-Age=0';
  SendData(200, '{"ok":true}');
end;

procedure TAuditController.Me;
begin
  SendData(200, '{"username":"' + CleanFilter(CurrentUser, 60) + '"}');
end;

procedure TAuditController.ChangePassword;
var
  LBody: TJSONValue;
  LCurrent, LNew, LReason: string;
  LRetry: Integer;
begin
  LBody := TJSONObject.ParseJSONValue(Context.Request.Body);
  try
    if not (LBody is TJSONObject) then
    begin
      SendFail(400, 'VAL-BODY', Pt('Informe a senha atual e a nova'));
      Exit;
    end;
    LCurrent := JStr(TJSONObject(LBody), 'current_password');
    LNew := JStr(TJSONObject(LBody), 'new_password');
  finally
    LBody.Free;
  end;
  if (LCurrent = '') or (LNew = '') or (Length(LCurrent) > 200) then
  begin
    SendFail(400, 'VAL-BODY', Pt('Informe a senha atual e a nova'));
    Exit;
  end;
  case AuditChangePassword(CurrentUser, LCurrent, LNew, ClientIp,
    CookieFromHeader(Context.Request.Headers['Cookie'], COOKIE_NAME), LReason, LRetry) of
    crOk:
      SendData(200, '{"changed":true}');
    crWeak:
      SendFail(422, 'WEAK-PASSWORD', LReason);
    crWrongCurrent:
      SendFail(403, 'WRONG-PASSWORD', Pt('A senha atual n\u00e3o confere.'));
    crThrottled:
      begin
        Context.Response.CustomHeaders.Values['Retry-After'] := IntToStr(LRetry);
        SendFail(429, 'RATE-LIMIT', Format(Pt('Muitas tentativas. Tente de novo em %d segundos.'), [LRetry]));
      end;
  else
    SendFail(403, 'UNKNOWN-USER', Pt('Usu\u00e1rio n\u00e3o est\u00e1 mais na lista do painel.'));
  end;
end;

procedure TAuditController.Status;
var
  LStatus: TJSONObject;
  LCounts: string;
  LDbFile: string;
  LSize: Int64;
begin
  LStatus := IngestStatusJson;
  try
    LCounts := QueryJsonText('SELECT CAST(json_object(''requests'', (SELECT count(*) FROM requests), ' +
      '''events'', (SELECT count(*) FROM events), ''error_groups'', (SELECT count(*) FROM error_groups), ' +
      '''oldest_request'', (SELECT min(ts_end) FROM requests)) AS TEXT) AS j', nil);
    if LCounts <> '' then
      LStatus.AddPair('counts', TJSONObject.ParseJSONValue(LCounts));
    LDbFile := GCfg.Get('database.database', '');
    LSize := 0;
    if TFile.Exists(LDbFile) then
      LSize := TFile.GetSize(LDbFile);
    if TFile.Exists(LDbFile + '-wal') then
      Inc(LSize, TFile.GetSize(LDbFile + '-wal'));
    LStatus.AddPair('db_bytes', TJSONNumber.Create(LSize));
    LStatus.AddPair('retention_days', TJSONNumber.Create(GRetentionDays));
    LStatus.AddPair('retention_ok_days', TJSONNumber.Create(GRetentionOkDays));
    LStatus.AddPair('slow_ms', TJSONNumber.Create(GSlowMs));
    LStatus.AddPair('environment', GCfg.GetEnvironment);
    SendData(200, LStatus.ToJSON);
  finally
    LStatus.Free;
  end;
end;

procedure TAuditController.Requests;
var
  LFrom, LTo, LBeforeTs, LBeforeId, LLimit: Int64;
  LWhere, LStatus, LRoute, LUser, LQ: string;
  LParams: TList<TFwkParam>;
begin
  Window(LFrom, LTo);
  LLimit := QInt64('limit', 100);
  if (LLimit < 1) or (LLimit > 500) then
    LLimit := 100;
  LParams := TList<TFwkParam>.Create;
  try
    LParams.Add(TFwkParam.Create('f', LFrom));
    LParams.Add(TFwkParam.Create('t', LTo));
    LWhere := 'ts_end >= :f AND ts_end <= :t';
    LStatus := LowerCase(Trim(Context.Request.QueryStringParam('status')));
    if LStatus = '5xx' then
      LWhere := LWhere + ' AND status >= 500'
    else if LStatus = '4xx' then
      LWhere := LWhere + ' AND status >= 400 AND status < 500'
    else if LStatus = 'err' then
      LWhere := LWhere + ' AND status >= 400'
    else if LStatus = 'slow' then
    begin
      LWhere := LWhere + ' AND duration_ms >= :slow';
      LParams.Add(TFwkParam.Create('slow', GSlowMs));
    end
    else if StrToIntDef(LStatus, 0) > 0 then
    begin
      LWhere := LWhere + ' AND status = :st';
      LParams.Add(TFwkParam.Create('st', StrToInt(LStatus)));
    end;
    LRoute := CleanFilter(Context.Request.QueryStringParam('route'), 120);
    if LRoute <> '' then
    begin
      LWhere := LWhere + ' AND (route LIKE :route OR path LIKE :route2)';
      LParams.Add(TFwkParam.Create('route', '%' + LRoute + '%'));
      LParams.Add(TFwkParam.Create('route2', '%' + LRoute + '%'));
    end;
    LUser := LowerCase(CleanFilter(Context.Request.QueryStringParam('user'), 36));
    if LUser <> '' then
    begin
      LWhere := LWhere + ' AND user_id = :u';
      LParams.Add(TFwkParam.Create('u', LUser));
    end;
    if QInt64('min_ms', 0) > 0 then
    begin
      LWhere := LWhere + ' AND duration_ms >= :minms';
      LParams.Add(TFwkParam.Create('minms', QInt64('min_ms', 0)));
    end;
    LQ := LowerCase(CleanFilter(Context.Request.QueryStringParam('q'), 64));
    if Length(LQ) >= 4 then
    begin
      LWhere := LWhere + ' AND request_id LIKE :q';
      LParams.Add(TFwkParam.Create('q', LQ + '%'));
    end;
    LBeforeTs := QInt64('before_ts', 0);
    LBeforeId := QInt64('before_id', 0);
    if LBeforeTs > 0 then
    begin
      LWhere := LWhere + ' AND (ts_end < :bts OR (ts_end = :bts2 AND id < :bid))';
      LParams.Add(TFwkParam.Create('bts', LBeforeTs));
      LParams.Add(TFwkParam.Create('bts2', LBeforeTs));
      LParams.Add(TFwkParam.Create('bid', LBeforeId));
    end;
    SendData(200, QueryJsonRows('SELECT CAST(' + REQ_JSON + ' AS TEXT) AS j FROM requests WHERE ' + LWhere +
      ' ORDER BY ts_end DESC, id DESC LIMIT ' + IntToStr(LLimit), LParams.ToArray));
  finally
    LParams.Free;
  end;
end;

procedure TAuditController.RequestDetail;
var
  LId: string;
  LParams: TArray<TFwkParam>;
begin
  LId := LowerCase(CleanFilter(Context.Request.Params['id'], 64));
  if Length(LId) < 8 then
  begin
    SendFail(400, 'VAL-ID', 'Informe o codigo (pelo menos 8 caracteres)');
    Exit;
  end;
  AuditRecord(CurrentUser, 'open_request', ClientIp, LId);
  LParams := [TFwkParam.Create('id', LId + '%')];
  SendData(200, '{"requests":' +
    QueryJsonRows('SELECT CAST(' + REQ_JSON + ' AS TEXT) AS j FROM requests WHERE request_id LIKE :id ' +
      'ORDER BY ts_end DESC LIMIT 20', LParams) +
    ',"events":' +
    QueryJsonRows('SELECT CAST(' + EVT_JSON + ' AS TEXT) AS j FROM events WHERE request_id LIKE :id ' +
      'ORDER BY ts, id LIMIT 300', LParams) + '}');
end;

procedure TAuditController.Errors;
var
  LFrom, LTo: Int64;
begin
  Window(LFrom, LTo);
  SendData(200, QueryJsonRows(
    'SELECT CAST(json_object(''fingerprint'', g.fingerprint, ''route'', g.route, ''status'', g.status, ' +
    '''sqlstate'', g.sqlstate, ''error_class'', g.error_class, ''message_norm'', g.message_norm, ' +
    '''first_seen'', g.first_seen, ''last_seen'', g.last_seen, ''count_total'', g.count, ' +
    '''last_request_id'', g.last_request_id, ''count_window'', w.n, ''last_in_window'', w.last, ''users'', w.users) ' +
    'AS TEXT) AS j FROM error_groups g JOIN (SELECT fingerprint, count(*) AS n, max(ts) AS last, ' +
    'count(DISTINCT nullif(user_id, '''')) AS users ' +
    'FROM events WHERE fingerprint <> '''' AND ts >= :f AND ts <= :t GROUP BY fingerprint) w ' +
    'ON w.fingerprint = g.fingerprint ORDER BY w.last DESC LIMIT 200',
    [TFwkParam.Create('f', LFrom), TFwkParam.Create('t', LTo)]));
end;

procedure TAuditController.ErrorDetail;
var
  LFp, LGroup: string;
begin
  LFp := LowerCase(CleanFilter(Context.Request.Params['fp'], 40));
  if Length(LFp) <> 40 then
  begin
    SendFail(400, 'VAL-ID', 'Grupo invalido');
    Exit;
  end;
  LGroup := QueryJsonText('SELECT CAST(json_object(''fingerprint'', fingerprint, ''route'', route, ''status'', status, ' +
    '''sqlstate'', sqlstate, ''error_class'', error_class, ''message_norm'', message_norm, ''first_seen'', first_seen, ' +
    '''last_seen'', last_seen, ''count_total'', count, ''last_request_id'', last_request_id) AS TEXT) AS j ' +
    'FROM error_groups WHERE fingerprint = :fp', [TFwkParam.Create('fp', LFp)]);
  if LGroup = '' then
    LGroup := 'null';
  SendData(200, '{"group":' + LGroup + ',"events":' +
    QueryJsonRows('SELECT CAST(' + EVT_JSON + ' AS TEXT) AS j FROM events WHERE fingerprint = :fp ' +
      'ORDER BY ts DESC LIMIT 50', [TFwkParam.Create('fp', LFp)]) + '}');
end;

procedure TAuditController.Latency;
var
  LFrom, LTo, LBucket: Int64;
  LRoute, LRouteWhere: string;
  LParams: TList<TFwkParam>;
begin
  Window(LFrom, LTo);
  { intervalo de cada barra conforme o tamanho do periodo }
  if LTo - LFrom <= 6 * 60 * 60 * 1000 then
    LBucket := 60 * 1000
  else if LTo - LFrom <= 2 * DAY_MS then
    LBucket := 10 * 60 * 1000
  else
    LBucket := 60 * 60 * 1000;
  { O mesmo nome de parametro em varios pontos da consulta recebe o mesmo valor (FireDAC). }
  LParams := TList<TFwkParam>.Create;
  try
    LParams.Add(TFwkParam.Create('f', LFrom));
    LParams.Add(TFwkParam.Create('t', LTo));
    LParams.Add(TFwkParam.Create('slow', GSlowMs));
    LRouteWhere := '';
    LRoute := CleanFilter(Context.Request.QueryStringParam('route'), 120);
    if LRoute <> '' then
    begin
      LRouteWhere := ' AND (route LIKE :route OR path LIKE :route)';
      LParams.Add(TFwkParam.Create('route', '%' + LRoute + '%'));
    end;
    SendData(200, '{"bucket_ms":' + IntToStr(LBucket) + ',"slow_ms":' + IntToStr(GSlowMs) +
      ',"series":' + QueryJsonRows('SELECT CAST(json_object(''t'', b, ' +
        '''total'', total, ''e5xx'', e5, ''e503'', e503, ''slow'', slow, ''avg_ms'', avgd, ''max_ms'', maxd) AS TEXT) AS j FROM (' +
        'SELECT (ts_end / ' + IntToStr(LBucket) + ') * ' + IntToStr(LBucket) + ' AS b, count(*) AS total, ' +
        'sum(status >= 500) AS e5, sum(status = 503) AS e503, sum(duration_ms >= :slow) AS slow, ' +
        'CAST(avg(duration_ms) AS INTEGER) AS avgd, max(duration_ms) AS maxd FROM requests ' +
        'WHERE ts_end >= :f AND ts_end <= :t' + LRouteWhere + ' GROUP BY b ORDER BY b) q', LParams.ToArray) +
      ',"signals":' + QueryJsonRows('SELECT CAST(json_object(''t'', b, ' +
        '''inflight'', infl, ''redis'', red, ''gate'', gat, ''errors'', err) AS TEXT) AS j FROM (' +
        'SELECT (ts / ' + IntToStr(LBucket) + ') * ' + IntToStr(LBucket) + ' AS b, sum(kind = ''inflight'') AS infl, ' +
        'sum(kind = ''redis'') AS red, sum(kind = ''gate'') AS gat, sum(kind = ''error'') AS err FROM events ' +
        'WHERE ts >= :f AND ts <= :t AND kind IN (''inflight'', ''redis'', ''gate'', ''error'') GROUP BY b ORDER BY b) q',
        [TFwkParam.Create('f', LFrom), TFwkParam.Create('t', LTo)]) +
      ',"routes":' + QueryJsonRows('SELECT CAST(json_object(''route'', route, ' +
        '''count'', n, ''avg_ms'', avgd, ''max_ms'', maxd, ''slow'', slow, ''e5xx'', e5) AS TEXT) AS j FROM (' +
        'SELECT coalesce(nullif(route, ''''), path) AS route, count(*) AS n, CAST(avg(duration_ms) AS INTEGER) AS avgd, ' +
        'max(duration_ms) AS maxd, sum(duration_ms >= :slow) AS slow, sum(status >= 500) AS e5 FROM requests ' +
        'WHERE ts_end >= :f AND ts_end <= :t' + LRouteWhere + ' GROUP BY 1 ORDER BY avgd DESC LIMIT 20) q',
        LParams.ToArray) + '}');
  finally
    LParams.Free;
  end;
end;

procedure TAuditController.Events;
var
  LFrom, LTo, LLimit: Int64;
  LWhere, LKind, LLevel: string;
  LParams: TList<TFwkParam>;
begin
  Window(LFrom, LTo);
  LLimit := QInt64('limit', 200);
  if (LLimit < 1) or (LLimit > 500) then
    LLimit := 200;
  LParams := TList<TFwkParam>.Create;
  try
    LParams.Add(TFwkParam.Create('f', LFrom));
    LParams.Add(TFwkParam.Create('t', LTo));
    LWhere := 'ts >= :f AND ts <= :t';
    LKind := LowerCase(CleanFilter(Context.Request.QueryStringParam('kind'), 20));
    if LKind <> '' then
    begin
      LWhere := LWhere + ' AND kind = :k';
      LParams.Add(TFwkParam.Create('k', LKind));
    end;
    LLevel := LowerCase(CleanFilter(Context.Request.QueryStringParam('level'), 10));
    if LLevel = 'warn' then
      LWhere := LWhere + ' AND level IN (''warn'', ''error'', ''fatal'')'
    else if LLevel = 'error' then
      LWhere := LWhere + ' AND level IN (''error'', ''fatal'')';
    SendData(200, QueryJsonRows('SELECT CAST(' + EVT_JSON + ' AS TEXT) AS j FROM events WHERE ' + LWhere +
      ' ORDER BY ts DESC, id DESC LIMIT ' + IntToStr(LLimit), LParams.ToArray));
  finally
    LParams.Free;
  end;
end;

end.
