unit AdminUsageU;

// Uso do sistema, consumo por escritorio e contatos (migrations 029 e 040, docs/METRICAS.md).
//
// De hora em hora (usage.sync_minutes) busca na API do app o retrato de cada escritorio (POST .../integration/metrics,
// assinado com o mesmo par da licenca) e grava em office_usage. A vista office_overview diz a fase, onde parou, o
// interesse e a saude. Fio proprio: nao depende da cobranca estar ligada.
//
// O contato e sempre pedido por uma pessoa (nada sai sozinho); quem pediu para nao ser procurado nao recebe.

interface

uses
  System.SysUtils,
  System.JSON;

procedure StartUsageSyncThread;
procedure StopUsageSyncThread;

{ Busca agora. Levanta EAdminHttp (503 USAGE-OFF sem endereco; 502 USAGE-UNREACHABLE) e guarda o erro para a tela. }
procedure SyncUsage;

{ Tudo da pagina: settings, overview, offices, today (retornos marcados), contacts (do periodo), screens. APeriod em dias. }
function UsagePageJson(const APeriod: Integer): string;
{ Um escritorio: dados, dias, telas, contatos e os textos de contato. 404 USAGE-OFFICE-NOT-FOUND. }
function UsageOfficeJson(const AOfficeId: string): string;

{ Prazos, margem, espaco do teste, peso dos dias sem expediente e a lista de feriados e recessos cadastrados. }
function UsageSettingsJson: string;
procedure SaveUsageSettings(const ABody: TJSONObject; const AUser, AIp: string);
procedure AddContact(const AOfficeId: string; const ABody: TJSONObject; const AUser, AIp: string);
{ O que se soube depois de um contato, corpo (reply, on, note, next_at). Regravar corrige. 404 USAGE-CONTACT-NOT-FOUND;
  422 VAL-CONTACT. }
procedure SetContactReply(const AOfficeId, AContactId: string; const ABody: TJSONObject; const AUser, AIp: string);
procedure SetContactBlock(const AOfficeId: string; const ABlocked: Boolean; const AUser, AIp: string);
{ Tira da lista de novidades (ou devolve), sem mexer nos e-mails sobre a conta. }
procedure SetNewsStop(const AOfficeId: string; const AStopped: Boolean; const AUser, AIp: string);
{ A pagina do app entra ou nao nas listas de mais abertas. Os acessos, as requisicoes e as regras de interesse nao mudam.
  422 VAL-USAGE se a pagina nunca foi aberta. }
procedure SetScreenIgnored(const AScreen: string; const AIgnored: Boolean; const AUser, AIp: string);
{ Aviso da tela da assinatura, corpo (seconds, chose, open): quanto tempo o Titular ficou nela e se escolheu algo. O
  escritorio vem da sessao da tela, nunca do corpo. }
procedure RecordCheckoutVisit(const AOfficeId: string; const ABody: TJSONObject);
{ Previa ou envio de um texto de contato: corpo (kind, message, send). Devolve (subject, html, to, sent). }
function ContactEmailJson(const AOfficeId: string; const ABody: TJSONObject; const AUser, AIp: string): string;

implementation

uses
  System.Classes,
  System.SyncObjs,
  System.DateUtils,
  System.Net.HttpClient,
  System.Net.URLClient,
  Fwk.Database,
  AdminClockU,
  AdminCouponU,
  AdminDbU,
  AdminEmailU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminProviderU,
  AdminUtilU;

const
  HISTORY_DAYS = 400;

type
  TUsageThread = class(TThread)
  private
    FWake: TEvent;
  protected
    procedure Execute; override;
  public
    constructor Create;
    destructor Destroy; override;
    procedure Stop;
  end;

var
  GThread: TUsageThread;
  GSyncLock: TCriticalSection;

{ ---- busca na API do app ---- }

// license_webhook.url com /metrics no lugar de /license, ou usage.metrics_url.
function MetricsUrl: string;
var
  LLicense: string;
begin
  Result := Trim(GCfg.Get('usage.metrics_url', ''));
  if Result <> '' then
    Exit;
  LLicense := Trim(GCfg.Get('license_webhook.url', ''));
  if LLicense.EndsWith('/license') then
    Result := Copy(LLicense, 1, Length(LLicense) - Length('/license')) + '/metrics';
end;

procedure SaveSyncError(const AMessage: string);
begin
  GDb.Execute('UPDATE usage_settings SET sync_error = :e WHERE id = 1', [PTxt('e', Copy(AMessage, 1, 300))]);
end;

function FetchSnapshot(const AUrl, ABody: string): string;
var
  LClient: THTTPClient;
  LStream: TStringStream;
  LResp: IHTTPResponse;
  LStamp: string;
begin
  LClient := THTTPClient.Create;
  LStream := TStringStream.Create(ABody, TEncoding.UTF8, False);
  try
    LClient.ConnectionTimeout := 10000;
    LClient.ResponseTimeout := 60000;
    LStamp := IntToStr(DateTimeToUnix(RealNowUtc, True));
    LResp := LClient.Post(AUrl, LStream, nil, [
      TNameValuePair.Create('Content-Type', 'application/json; charset=utf-8'),
      TNameValuePair.Create('X-App-Key', Trim(GCfg.Get('license_webhook.app_key', ''))),
      TNameValuePair.Create('X-Timestamp', LStamp),
      TNameValuePair.Create('X-Signature', HmacSha256Hex(GCfg.Get('license_webhook.secret', ''), LStamp + '.' + ABody))]);
    if LResp.StatusCode <> 200 then
      raise Exception.Create('a API do app respondeu HTTP ' + IntToStr(LResp.StatusCode));
    Result := LResp.ContentAsString(TEncoding.UTF8);
  finally
    LStream.Free;
    LClient.Free;
  end;
end;

procedure ApplySnapshot(const AData: string);
begin
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      { quem nao veio saiu do app (as anotacoes de contato ficam) }
      GDb.Execute('DELETE FROM office_usage WHERE office_id NOT IN (SELECT CAST(o ->> ''office_id'' AS uuid) ' +
        'FROM jsonb_array_elements(CAST(:j AS jsonb) -> ''offices'') o)', [PTxt('j', AData)], ATx);
      GDb.Execute('INSERT INTO office_usage (office_id, name, owner_name, owner_email, owner_phone, created_at, email_confirmed, ' +
        'contact_consent, contact_consent_at, news_consent, last_seen_at, license_source, effective_status, managed_by, plan_code, plan_name, trial_ends_at, users_total, users_max, ' +
        'users_used_7d, team_size, use_days, projects, clients, tasks, transactions, files, storage_bytes, storage_limit_bytes, ' +
        'storage, record_counts, synced_at) ' +
        'SELECT CAST(o ->> ''office_id'' AS uuid), coalesce(o ->> ''name'', ''''), coalesce(o ->> ''owner_name'', ''''), ' +
        'coalesce(o ->> ''owner_email'', ''''), coalesce(o ->> ''owner_phone'', ''''), CAST(o ->> ''created_at'' AS timestamptz), ' +
        'CAST(o ->> ''email_confirmed'' AS boolean), CAST(o ->> ''owner_consent'' AS boolean), ' +
        'CAST(o ->> ''owner_consent_at'' AS timestamptz), CAST(o ->> ''owner_news'' AS boolean), CAST(o ->> ''last_seen_at'' AS timestamptz), ' +
        'coalesce(o -> ''plan'' ->> ''source'', ''''), coalesce(o -> ''plan'' ->> ''effective_status'', ''''), ' +
        'coalesce(o -> ''plan'' ->> ''managed_by'', ''''), coalesce(o -> ''plan'' ->> ''plan'', ''''), ' +
        'coalesce(o -> ''plan'' ->> ''plan_name'', ''''), CAST(o -> ''plan'' ->> ''trial_ends_at'' AS timestamptz), ' +
        'CAST(o ->> ''users_total'' AS integer), CAST(o -> ''plan'' -> ''limits'' ->> ''max_users'' AS integer), ' +
        'CAST(o ->> ''users_used_7d'' AS integer), CAST(o ->> ''team_size'' AS integer), CAST(o ->> ''use_days'' AS integer), ' +
        'CAST(o ->> ''projects'' AS integer), CAST(o ->> ''clients'' AS integer), CAST(o ->> ''tasks'' AS integer), ' +
        'CAST(o ->> ''transactions'' AS integer), CAST(o ->> ''files'' AS integer), ' +
        '(SELECT coalesce(sum(CAST(t.value AS bigint)), 0) FROM jsonb_each_text(o -> ''storage'') t), ' +
        { a API do app ja resolve o limite (o do plano ou, no teste, o definido aqui) }
        'CAST(CAST(o ->> ''storage_limit_gb'' AS numeric) * 1073741824 AS bigint), ' +
        'o -> ''storage'', coalesce(NULLIF(o -> ''records'', CAST(''null'' AS jsonb)), jsonb_build_object()), now() ' +
        'FROM jsonb_array_elements(CAST(:j AS jsonb) -> ''offices'') o ' +
        'ON CONFLICT (office_id) DO UPDATE SET name = excluded.name, owner_name = excluded.owner_name, ' +
        'owner_email = excluded.owner_email, owner_phone = excluded.owner_phone, created_at = excluded.created_at, ' +
        'email_confirmed = excluded.email_confirmed, last_seen_at = excluded.last_seen_at, ' +
        'contact_consent = excluded.contact_consent, contact_consent_at = excluded.contact_consent_at, ' +
        'news_consent = excluded.news_consent, ' +
        'license_source = excluded.license_source, effective_status = excluded.effective_status, ' +
        'managed_by = excluded.managed_by, plan_code = excluded.plan_code, plan_name = excluded.plan_name, ' +
        'trial_ends_at = excluded.trial_ends_at, users_total = excluded.users_total, users_max = excluded.users_max, ' +
        'users_used_7d = excluded.users_used_7d, team_size = excluded.team_size, use_days = excluded.use_days, ' +
        'projects = excluded.projects, clients = excluded.clients, tasks = excluded.tasks, ' +
        'transactions = excluded.transactions, files = excluded.files, storage_bytes = excluded.storage_bytes, ' +
        'storage_limit_bytes = excluded.storage_limit_bytes, storage = excluded.storage, ' +
        'record_counts = excluded.record_counts, synced_at = excluded.synced_at',
        [PTxt('j', AData)], ATx);
      { quem mudou o nome do escritorio no app aparece com o nome novo tambem na cobranca }
      GDb.Execute('UPDATE customers c SET name = left(u.name, 160), updated_at = now() FROM office_usage u ' +
        'WHERE u.office_id = c.office_id AND u.name <> '''' AND c.name <> left(u.name, 160)', nil, ATx);
      GDb.Execute('INSERT INTO office_usage_days (office_id, day, requests, errors, visits, actions) ' +
        'SELECT CAST(o ->> ''office_id'' AS uuid), CAST(d ->> ''day'' AS date), CAST(d ->> ''requests'' AS integer), ' +
        'CAST(d ->> ''errors'' AS integer), CAST(d ->> ''visits'' AS integer), CAST(d ->> ''actions'' AS integer) ' +
        'FROM jsonb_array_elements(CAST(:j AS jsonb) -> ''offices'') o, jsonb_array_elements(o -> ''days'') d ' +
        'ON CONFLICT (office_id, day) DO UPDATE SET requests = excluded.requests, errors = excluded.errors, ' +
        'visits = excluded.visits, actions = excluded.actions', [PTxt('j', AData)], ATx);
      GDb.Execute('INSERT INTO office_usage_screens (office_id, day, screen, views) ' +
        'SELECT CAST(o ->> ''office_id'' AS uuid), CAST(s ->> ''day'' AS date), s ->> ''screen'', CAST(s ->> ''views'' AS integer) ' +
        'FROM jsonb_array_elements(CAST(:j AS jsonb) -> ''offices'') o, jsonb_array_elements(o -> ''screens'') s ' +
        'ON CONFLICT (office_id, day, screen) DO UPDATE SET views = excluded.views', [PTxt('j', AData)], ATx);
      GDb.Execute('INSERT INTO office_usage_routes (office_id, day, route, requests, errors) ' +
        'SELECT CAST(o ->> ''office_id'' AS uuid), CAST(t ->> ''day'' AS date), t ->> ''route'', CAST(t ->> ''requests'' AS integer), ' +
        'CAST(t ->> ''errors'' AS integer) ' +
        'FROM jsonb_array_elements(CAST(:j AS jsonb) -> ''offices'') o, jsonb_array_elements(o -> ''routes'') t ' +
        'ON CONFLICT (office_id, day, route) DO UPDATE SET requests = excluded.requests, errors = excluded.errors', [PTxt('j', AData)], ATx);
      GDb.Execute('DELETE FROM office_usage_routes WHERE day < current_date - 90', nil, ATx);
      GDb.Execute('INSERT INTO signup_view_days (day, views) SELECT CAST(v ->> ''day'' AS date), CAST(v ->> ''views'' AS integer) ' +
        'FROM jsonb_array_elements(CAST(:j AS jsonb) -> ''signup_views'') v ' +
        'ON CONFLICT (day) DO UPDATE SET views = excluded.views', [PTxt('j', AData)], ATx);
      GDb.Execute('UPDATE usage_settings SET synced_at = now(), sync_error = '''' WHERE id = 1', nil, ATx);
    end);
end;

procedure SyncUsage;
var
  LUrl, LBody, LText, LSince, LMargin, LTrialGb: string;
  LJson: TJSONValue;
  LData: TJSONValue;
  LRequest: TJSONObject;
begin
  LUrl := MetricsUrl;
  if (LUrl = '') or (Trim(GCfg.Get('license_webhook.app_key', '')) = '') or (GCfg.Get('license_webhook.secret', '') = '') then
  begin
    SaveSyncError('A liga' + #$00E7#$00E3 + 'o com a API do app n' + #$00E3 + 'o est' + #$00E1 + ' configurada neste servidor.');
    raise EAdminHttp.Create(503, 'USAGE-OFF',
      Pt('A liga\u00E7\u00E3o com a API do app n\u00E3o est\u00E1 configurada neste servidor.'));
  end;
  GSyncLock.Enter;
  try
    { dos ultimos dias ja guardados em diante (o dia de hoje ainda muda); na primeira vez, o historico }
    LSince := QueryScalar('SELECT to_char(coalesce(max(day) - 3, current_date - ' + IntToStr(HISTORY_DAYS) + '), ''YYYY-MM-DD'') ' +
      'FROM office_usage_days', nil);
    LMargin := QueryScalar('SELECT CAST(storage_margin_percent AS text) FROM usage_settings WHERE id = 1', nil);
    LTrialGb := QueryScalar('SELECT CAST(trial_storage_gb AS text) FROM usage_settings WHERE id = 1', nil);
    LRequest := TJSONObject.Create;
    try
      LRequest.AddPair('since', LSince);
      LRequest.AddPair('storage_margin_percent', TJSONNumber.Create(StrToIntDef(LMargin, 5)));
      LRequest.AddPair('trial_storage_gb', TJSONNumber.Create(StrToIntDef(LTrialGb, 1)));
      LBody := LRequest.ToJSON;
    finally
      LRequest.Free;
    end;
    try
      LText := FetchSnapshot(LUrl, LBody);
      LJson := TJSONObject.ParseJSONValue(LText);
      try
        LData := nil;
        if LJson is TJSONObject then
          LData := TJSONObject(LJson).GetValue('data');
        if not ((LData is TJSONObject) and (TJSONObject(LData).GetValue('offices') is TJSONArray)) then
          raise Exception.Create('resposta fora do formato');
        ApplySnapshot(LData.ToJSON);
      finally
        LJson.Free;
      end;
    except
      on E: Exception do
      begin
        SaveSyncError(E.Message);
        if GLog <> nil then
          GLog.Warn('uso: a busca na API do app falhou: ' + Copy(E.Message, 1, 300));
        raise EAdminHttp.Create(502, 'USAGE-UNREACHABLE',
          Pt('N\u00E3o foi poss\u00EDvel buscar os dados na API do app. Tente de novo em instantes.'));
      end;
    end;
  finally
    GSyncLock.Leave;
  end;
end;

{ ---- o fio ---- }

constructor TUsageThread.Create;
begin
  FWake := TEvent.Create(nil, True, False, '');
  inherited Create(False);
end;

destructor TUsageThread.Destroy;
begin
  FWake.Free;
  inherited;
end;

procedure TUsageThread.Stop;
begin
  Terminate;
  FWake.SetEvent;
  WaitFor;
end;

procedure TUsageThread.Execute;
var
  LWaitMs, LEveryMs: Integer;
begin
  LWaitMs := Round(GCfg.GetNumber('usage.first_sync_s', 30)) * 1000;
  LEveryMs := Round(GCfg.GetNumber('usage.sync_minutes', 60)) * 60000;
  if LEveryMs < 60000 then
    LEveryMs := 60000;
  while not Terminated do
  begin
    FWake.WaitFor(LWaitMs);
    if Terminated then
      Break;
    LWaitMs := LEveryMs;
    try
      SyncUsage;
    except
      { ja registrado; a tela mostra o erro e a hora da ultima busca }
    end;
  end;
end;

procedure StartUsageSyncThread;
begin
  if (GThread <> nil) or not GCfg.GetBoolean('usage.enabled', True) then
    Exit;
  if MetricsUrl = '' then
    Exit;
  GThread := TUsageThread.Create;
end;

procedure StopUsageSyncThread;
begin
  if GThread = nil then
    Exit;
  GThread.Stop;
  FreeAndNil(GThread);
end;

{ ---- consultas ---- }

// Uma linha da lista (de office_overview, apelido v).
function RowJson: string;
begin
  Result := 'jsonb_build_object(''office_id'', v.office_id, ''name'', v.name, ''owner_name'', v.owner_name, ' +
    '''owner_email'', v.owner_email, ''owner_phone'', v.owner_phone, ''created_at'', v.created_at, ' +
    '''email_confirmed'', v.email_confirmed, ''contact_consent'', v.contact_consent, ' +
    '''contact_consent_at'', v.contact_consent_at, ''news_consent'', v.news_consent, ''news_stopped'', v.news_stopped, ''phase'', v.phase, ''activity'', v.activity, ''last_seen_at'', v.last_seen_at, ' +
    '''trial_end'', v.trial_end, ''days_left'', v.days_left, ''days_since_end'', v.days_since_end, ''use_days'', v.use_days, ' +
    '''steps'', v.steps, ''projects'', v.projects, ''interest'', v.interest, ''stopped_at'', v.stopped_at, ''health'', v.health, ' +
    '''reasons'', to_jsonb(v.risk_reasons || v.attention_reasons), ''plan'', coalesce(v.subscription_plan, ' +
    'NULLIF(v.plan_name, ''''), v.plan_code), ''subscription_status'', v.subscription_status, ''monthly_cents'', v.monthly_cents, ' +
    '''visits_30'', v.visits_30, ''usage_change'', v.usage_change, ''users_total'', v.users_total, ' +
    '''users_max'', v.users_max, ''users_used_7d'', v.users_used_7d, ''requests_per_day'', v.requests_per_day, ' +
    '''records'', v.records, ''record_counts'', (SELECT r.record_counts FROM office_usage r WHERE r.office_id = v.office_id), ''storage_bytes'', v.storage_bytes, ''storage_limit_bytes'', v.storage_limit_bytes, ' +
    '''last_contact_at'', v.last_contact_at, ''no_contact'', v.no_contact) || ' +
    'usage_checkout(v.office_id, v.had_checkout, v.saw_plans, v.phase)';
end;

function ContactTemplatesJson: string;
begin
  Result := QueryJsonRows('SELECT CAST(jsonb_build_object(''kind'', kind, ''label'', replace(label, ''Contato: '', ''''), ' +
    '''coupon'', variables @> CAST(''[{"name":"cupom"}]'' AS jsonb)) AS text) AS j ' +
    'FROM email_templates WHERE kind LIKE ''contact_%'' ORDER BY label', nil);
end;

function UsageSettingsJson: string;
var
  LHolidays, LRow: string;
begin
  LRow := QueryJsonText('SELECT CAST(jsonb_build_object(''inactive_days'', inactive_days, ''risk_days'', risk_days, ' +
    '''storage_margin_percent'', storage_margin_percent, ''trial_storage_gb'', trial_storage_gb, ' +
    '''offday_weight_percent'', offday_weight_percent, ''glance_seconds'', glance_seconds, ''synced_at'', synced_at, ''sync_error'', sync_error) AS text) AS j ' +
    'FROM usage_settings WHERE id = 1', nil);
  LHolidays := QueryJsonRows('SELECT CAST(jsonb_build_object(''first_day'', first_day, ''last_day'', last_day, ''name'', name) ' +
    'AS text) AS j FROM usage_holidays ORDER BY first_day, id', nil);
  // o objeto acima sempre termina em fecha-chaves: a lista entra antes dele
  Result := Copy(LRow, 1, Length(LRow) - 1) + ',"holidays":' + LHolidays + '}';
end;

function UsagePageJson(const APeriod: Integer): string;
var
  LDays, LToday, LSettings, LOverview, LFunnel, LRetention, LCancels, LOffices, LFollow, LContacts, LScreens: string;
begin
  LDays := IntToStr(APeriod);
  LToday := 'CAST(now() AT TIME ZONE ''America/Sao_Paulo'' AS date)';
  LSettings := UsageSettingsJson;
  LFunnel := QueryJsonText('SELECT CAST(jsonb_build_object(' +
    '''signup_opened'', (SELECT coalesce(sum(views), 0) FROM signup_view_days WHERE day > ' + LToday + ' - ' + LDays + '), ' +
    '''created'', count(*), ''confirmed'', count(*) FILTER (WHERE email_confirmed), ' +
    '''used'', count(*) FILTER (WHERE last_seen_at IS NOT NULL), ''first_project'', count(*) FILTER (WHERE projects > 0), ' +
    '''invited'', count(*) FILTER (WHERE team_size > 1), ''saw_plans'', count(*) FILTER (WHERE saw_plans), ' +
    '''subscribed'', count(*) FILTER (WHERE has_paid)) AS text) AS j ' +
    'FROM office_overview WHERE phase <> ''courtesy'' AND created_at > now() - make_interval(days => ' + LDays + ')', nil);
  LOverview := QueryJsonText('SELECT CAST(jsonb_build_object(' +
    '''trial'', count(*) FILTER (WHERE phase = ''trial''), ' +
    '''trial_ending'', count(*) FILTER (WHERE phase = ''trial'' AND days_left <= 7), ' +
    '''not_converted'', count(*) FILTER (WHERE phase = ''not_converted''), ' +
    '''subscribers'', count(*) FILTER (WHERE phase = ''subscriber''), ' +
    '''subscribers_active'', count(*) FILTER (WHERE phase = ''subscriber'' AND activity = ''active''), ' +
    '''canceled'', count(*) FILTER (WHERE phase = ''canceled''), ' +
    '''courtesy'', count(*) FILTER (WHERE phase = ''courtesy''), ' +
    '''inactive'', count(*) FILTER (WHERE phase IN (''trial'', ''subscriber'') AND activity <> ''active''), ' +
    '''risk'', count(*) FILTER (WHERE health = ''risk''), ' +
    '''revenue_at_risk_cents'', coalesce(sum(monthly_cents) FILTER (WHERE health = ''risk''), 0), ' +
    '''trials_ended'', count(*) FILTER (WHERE phase <> ''courtesy'' AND trial_end <= now() AND trial_end > now() - make_interval(days => ' + LDays + ')), ' +
    '''trials_converted'', count(*) FILTER (WHERE phase <> ''courtesy'' AND has_paid AND trial_end <= now() AND trial_end > now() - make_interval(days => ' + LDays + ')), ' +
    '''accesses'', (SELECT coalesce(sum(visits), 0) FROM office_usage_days WHERE day > ' + LToday + ' - ' + LDays + '), ' +
    '''contacted'', (SELECT count(DISTINCT office_id) FROM office_contacts WHERE at > now() - make_interval(days => ' + LDays + ')), ' +
    '''contacted_returned'', (SELECT count(DISTINCT c.office_id) FROM office_contacts c WHERE c.at > now() - make_interval(days => ' + LDays + ') ' +
    'AND EXISTS (SELECT 1 FROM office_usage_days u WHERE u.office_id = c.office_id AND u.visits > 0 ' +
    'AND u.day > CAST(c.at AT TIME ZONE ''America/Sao_Paulo'' AS date) AND u.day <= CAST(c.at AT TIME ZONE ''America/Sao_Paulo'' AS date) + 7))' +
    ') AS text) AS j FROM office_overview', nil);
  { dos que pagaram a primeira vez ha pelo menos N meses, quantos continuavam N meses depois }
  LRetention := QueryJsonRows('WITH first_paid AS (SELECT customer_id, min(paid_at) AS first_at FROM invoices ' +
    'WHERE paid_at IS NOT NULL GROUP BY customer_id) ' +
    'SELECT CAST(jsonb_build_object(''months'', m.n, ''base'', count(f.customer_id), ''kept'', count(f.customer_id) FILTER (WHERE EXISTS ' +
    '(SELECT 1 FROM subscriptions s WHERE s.customer_id = f.customer_id AND (s.status IN (''active'', ''past_due'', ''suspended'') ' +
    'OR s.canceled_at > f.first_at + make_interval(months => m.n))))) AS text) AS j ' +
    'FROM (VALUES (1), (3), (6), (12)) AS m(n) LEFT JOIN first_paid f ON f.first_at <= now() - make_interval(months => m.n) ' +
    'GROUP BY m.n ORDER BY m.n', nil);
  LCancels := QueryJsonRows('SELECT CAST(jsonb_build_object(''office_id'', c.office_id, ''name'', c.name, ' +
    '''canceled_at'', coalesce(s.canceled_at, s.cancel_requested_at), ''cause'', s.cancel_reason, ''reason'', s.customer_reason, ' +
    '''note'', s.customer_reason_note) AS text) AS j FROM subscriptions s JOIN customers c ON c.id = s.customer_id ' +
    'WHERE coalesce(s.cancel_requested_at, s.canceled_at) > now() - make_interval(days => ' + LDays + ') ' +
    'AND (s.cancel_at_period_end OR s.status = ''canceled'') AND s.cancel_reason NOT IN (''checkout_expired'', ''replaced'') ' +
    'ORDER BY coalesce(s.cancel_requested_at, s.canceled_at) DESC LIMIT 100', nil);
  LOffices := QueryJsonRows('SELECT CAST(' + RowJson + ' AS text) AS j FROM office_overview v ORDER BY v.created_at DESC', nil);
  LFollow := QueryJsonRows('SELECT CAST(jsonb_build_object(''office_id'', c.office_id, ''name'', v.name, ''next_at'', c.next_at, ' +
    '''result'', c.result, ''note'', c.note, ''by_user'', c.by_user) AS text) AS j FROM office_contacts c ' +
    'JOIN office_overview v ON v.office_id = c.office_id WHERE c.next_at <= ' + LToday + ' AND NOT c.next_done ' +
    'AND NOT v.no_contact ORDER BY c.next_at, c.id', nil);
  LContacts := QueryJsonRows('SELECT CAST(contact_json(c) || jsonb_build_object(''name'', v.name, ''phase'', v.phase) AS text) AS j ' +
    'FROM office_contacts c JOIN office_overview v ON v.office_id = c.office_id ' +
    'WHERE c.at > now() - make_interval(days => ' + LDays + ') ORDER BY c.id DESC LIMIT 300', nil);
  LScreens := QueryJsonRows('SELECT CAST(jsonb_build_object(''screen'', s.screen, ''views'', sum(s.views), ' +
    '''offices'', count(DISTINCT s.office_id), ' +
    '''trial'', coalesce(sum(s.views) FILTER (WHERE v.phase = ''trial''), 0), ' +
    '''not_converted'', coalesce(sum(s.views) FILTER (WHERE v.phase = ''not_converted''), 0), ' +
    '''subscriber'', coalesce(sum(s.views) FILTER (WHERE v.phase = ''subscriber''), 0), ' +
    '''ignored'', EXISTS (SELECT 1 FROM usage_ignored_screens g WHERE g.screen = s.screen)) AS text) AS j ' +
    'FROM office_usage_screens s JOIN office_overview v ON v.office_id = s.office_id ' +
    'WHERE s.day > ' + LToday + ' - ' + LDays + ' AND v.phase <> ''courtesy'' GROUP BY s.screen ORDER BY sum(s.views) DESC, s.screen LIMIT 300', nil);
  Result := '{"period":' + LDays + ',"settings":' + LSettings + ',"funnel":' + LFunnel + ',"overview":' + LOverview +
    ',"retention":' + LRetention + ',"cancellations":' + LCancels + ',"offices":' + LOffices + ',"today":' + LFollow +
    ',"contacts":' + LContacts + ',"screens":' + LScreens + ',"email_real":' + LowerCase(BoolToStr(EmailReady, True)) + '}';
end;

procedure RequireOffice(const AOfficeId: string);
begin
  if QueryScalar('SELECT CAST(1 AS text) FROM office_usage WHERE office_id = CAST(:o AS uuid)', [PTxt('o', AOfficeId)]) = '' then
    raise EAdminHttp.Create(404, 'USAGE-OFFICE-NOT-FOUND', Pt('Escrit\u00F3rio n\u00E3o encontrado.'));
end;

function UsageOfficeJson(const AOfficeId: string): string;
var
  LRow, LDays, LScreens, LRoutes, LContacts, LOffDays, LSettings: string;
begin
  RequireOffice(AOfficeId);
  LRow := QueryJsonText('SELECT CAST(' + RowJson + ' || jsonb_build_object(''storage'', o.storage, ''files'', o.files, ' +
    '''clients'', o.clients, ''tasks'', o.tasks, ''transactions'', o.transactions, ''team_size'', o.team_size, ' +
    '''errors_30'', v.errors_30, ''requests_30'', v.requests_30) AS text) AS j ' +
    'FROM office_overview v JOIN office_usage o ON o.office_id = v.office_id WHERE v.office_id = CAST(:o AS uuid)',
    [PTxt('o', AOfficeId)]);
  LDays := QueryJsonRows('SELECT CAST(jsonb_build_object(''day'', day, ''requests'', requests, ''errors'', errors, ' +
    '''visits'', visits, ''actions'', actions) AS text) AS j FROM office_usage_days WHERE office_id = CAST(:o AS uuid) ' +
    'AND day > CAST(now() AT TIME ZONE ''America/Sao_Paulo'' AS date) - 60 ORDER BY day', [PTxt('o', AOfficeId)]);
  LScreens := QueryJsonRows('SELECT CAST(jsonb_build_object(''screen'', screen, ''views'', sum(views)) AS text) AS j ' +
    'FROM office_usage_screens WHERE office_id = CAST(:o AS uuid) ' +
    'AND day > CAST(now() AT TIME ZONE ''America/Sao_Paulo'' AS date) - 30 ' +
    'AND NOT EXISTS (SELECT 1 FROM usage_ignored_screens g WHERE g.screen = office_usage_screens.screen) ' +
    'GROUP BY screen ORDER BY sum(views) DESC, screen LIMIT 15',
    [PTxt('o', AOfficeId)]);
  LRoutes := QueryJsonRows('SELECT CAST(jsonb_build_object(''route'', route, ''requests'', sum(requests), ''errors'', sum(errors)) AS text) AS j ' +
    'FROM office_usage_routes WHERE office_id = CAST(:o AS uuid) ' +
    'AND day > CAST(now() AT TIME ZONE ''America/Sao_Paulo'' AS date) - 30 GROUP BY route ORDER BY sum(requests) DESC, route LIMIT 300',
    [PTxt('o', AOfficeId)]);
  LContacts := QueryJsonRows('SELECT CAST(contact_json(c) AS text) AS j FROM office_contacts c ' +
    'WHERE c.office_id = CAST(:o AS uuid) ORDER BY c.id DESC LIMIT 100', [PTxt('o', AOfficeId)]);
  { fins de semana e feriados do periodo dos graficos, para uma queda nesses dias ser lida como esperada }
  LOffDays := QueryJsonRows('SELECT CAST(jsonb_build_object(''day'', x.day, ''holiday'', usage_holiday_name(x.day)) AS text) AS j ' +
    'FROM (SELECT CAST(now() AT TIME ZONE ''America/Sao_Paulo'' AS date) - n AS day FROM generate_series(0, 59) AS n) x ' +
    'WHERE EXTRACT(ISODOW FROM x.day) IN (6, 7) OR usage_holiday_name(x.day) IS NOT NULL ORDER BY x.day', nil);
  LSettings := QueryJsonText('SELECT CAST(jsonb_build_object(''synced_at'', synced_at, ''sync_error'', sync_error) AS text) AS j ' +
    'FROM usage_settings WHERE id = 1', nil);
  Result := '{"office":' + LRow + ',"settings":' + LSettings + ',"days":' + LDays + ',"off_days":' + LOffDays + ',"screens":' + LScreens +
    ',"routes":' + LRoutes + ',"contacts":' + LContacts + ',"templates":' + ContactTemplatesJson + ',"email_real":' + LowerCase(BoolToStr(EmailReady, True)) + '}';
end;

procedure SaveUsageSettings(const ABody: TJSONObject; const AUser, AIp: string);

  function Number(const AName: string; const AMin, AMax: Integer; const ALabel: string): Integer;
  var
    LValue: Int64;
  begin
    if not JIntOf(ABody.GetValue(AName), LValue) or (LValue < AMin) or (LValue > AMax) then
      raise EAdminHttp.Create(422, 'VAL-USAGE', Format(Pt('%s: informe um n\u00FAmero de %d a %d.'), [ALabel, AMin, AMax]));
    Result := LValue;
  end;

  // (first_day, last_day, name): datas aaaa-mm-dd, ate 61 dias seguidos
  procedure CheckHoliday(const AItem: TJSONValue);
  var
    LFirst, LLast: TDateTime;
    LName: string;
  begin
    if not ((AItem is TJSONObject) and (Length(JStr(TJSONObject(AItem), 'first_day')) = 10) and
      (Length(JStr(TJSONObject(AItem), 'last_day')) = 10) and
      TryISO8601ToDate(JStr(TJSONObject(AItem), 'first_day'), LFirst) and
      TryISO8601ToDate(JStr(TJSONObject(AItem), 'last_day'), LLast)) then
      raise EAdminHttp.Create(422, 'VAL-USAGE', Pt('Feriado ou recesso: informe o primeiro e o \u00FAltimo dia.'));
    LName := Trim(JStr(TJSONObject(AItem), 'name'));
    if (LName = '') or (Length(LName) > 60) then
      raise EAdminHttp.Create(422, 'VAL-USAGE', Pt('Feriado ou recesso: informe um nome de at\u00E9 60 letras.'));
    if (LLast < LFirst) or (DaysBetween(LLast, LFirst) > 60) then
      raise EAdminHttp.Create(422, 'VAL-USAGE',
        Pt('Feriado ou recesso: o \u00FAltimo dia vai do primeiro at\u00E9 60 dias depois dele.'));
  end;

var
  LInactive, LRisk, LMargin, LTrialGb, LWeight, LGlance, I: Integer;
  LHolidays: TJSONArray;
begin
  LInactive := Number('inactive_days', 1, 90, Pt('Dias para inativo'));
  LRisk := Number('risk_days', 1, 180, Pt('Dias para risco'));
  LMargin := Number('storage_margin_percent', 0, 100, Pt('Margem do armazenamento'));
  LTrialGb := Number('trial_storage_gb', 0, 1000, Pt('Espa\u00E7o do teste gr\u00E1tis (GB)'));
  LWeight := Number('offday_weight_percent', 0, 100, Pt('Peso de fim de semana e feriado'));
  LGlance := Number('glance_seconds', 1, 120, Pt('Segundos para "s\u00F3 olhou"'));
  { sem a lista no corpo, os feriados ficam como estao }
  LHolidays := nil;
  if ABody.GetValue('holidays') is TJSONArray then
  begin
    LHolidays := TJSONArray(ABody.GetValue('holidays'));
    if LHolidays.Count > 100 then
      raise EAdminHttp.Create(422, 'VAL-USAGE', Pt('Cadastre no m\u00E1ximo 100 feriados e recessos.'));
    for I := 0 to LHolidays.Count - 1 do
      CheckHoliday(LHolidays.Items[I]);
  end;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      J: Integer;
      LItem: TJSONObject;
    begin
      GDb.Execute('UPDATE usage_settings SET inactive_days = CAST(:i AS integer), risk_days = CAST(:r AS integer), ' +
        'storage_margin_percent = CAST(:m AS integer), trial_storage_gb = CAST(:t AS integer), ' +
        'offday_weight_percent = CAST(:w AS integer), glance_seconds = CAST(:g AS integer), updated_at = now(), updated_by = :u ' +
        'WHERE id = 1',
        [PNum('i', LInactive), PNum('r', LRisk), PNum('m', LMargin), PNum('t', LTrialGb), PNum('w', LWeight),
        PNum('g', LGlance), PTxt('u', AUser)], ATx);
      if LHolidays = nil then
        Exit;
      GDb.Execute('DELETE FROM usage_holidays', nil, ATx);
      for J := 0 to LHolidays.Count - 1 do
      begin
        LItem := TJSONObject(LHolidays.Items[J]);
        GDb.Execute('INSERT INTO usage_holidays (first_day, last_day, name) VALUES (CAST(:a AS date), CAST(:b AS date), :n)',
          [PTxt('a', JStr(LItem, 'first_day')), PTxt('b', JStr(LItem, 'last_day')), PTxt('n', Trim(JStr(LItem, 'name')))], ATx);
      end;
    end);
  AuditAdd(nil, AUser, 'usage.settings', 'usage', '1', AIp,
    Format('{"inactive_days":%d,"risk_days":%d,"storage_margin_percent":%d,"trial_storage_gb":%d,' +
    '"offday_weight_percent":%d,"glance_seconds":%d}', [LInactive, LRisk, LMargin, LTrialGb, LWeight, LGlance]));
end;

function OneOf(const AValue: string; const AList: array of string): Boolean;
var
  LItem: string;
begin
  Result := False;
  for LItem in AList do
    if LItem = AValue then
      Exit(True);
end;

procedure InsertContact(const ATx: IFwkTransaction; const AOfficeId, AUser, AChannel, ASubject, AResult, ANext, ANote,
  AMessage: string);
begin
  GDb.Execute('UPDATE office_contacts SET next_done = true WHERE office_id = CAST(:o AS uuid) AND NOT next_done',
    [PTxt('o', AOfficeId)], ATx);
  GDb.Execute('INSERT INTO office_contacts (office_id, by_user, channel, subject, result, next_at, note, message) ' +
    'VALUES (CAST(:o AS uuid), :u, :c, :s, :r, CAST(NULLIF(:n, '''') AS date), :t, :m)',
    [PTxt('o', AOfficeId), PTxt('u', AUser), PTxt('c', AChannel), PTxt('s', Copy(ASubject, 1, 120)), PTxt('r', AResult),
     PTxt('n', ANext), PTxt('t', ANote), PTxt('m', AMessage)], ATx);
end;

function IsDay(const AText: string): Boolean;
var
  LDate: TDateTime;
begin
  Result := (Length(AText) = 10) and (AText[5] = '-') and (AText[8] = '-') and
    TryEncodeDate(StrToIntDef(Copy(AText, 1, 4), 0), StrToIntDef(Copy(AText, 6, 2), 0), StrToIntDef(Copy(AText, 9, 2), 0), LDate);
end;

procedure AddContact(const AOfficeId: string; const ABody: TJSONObject; const AUser, AIp: string);
var
  LChannel, LResult, LNext, LNote, LSubject: string;
begin
  RequireOffice(AOfficeId);
  LChannel := JStr(ABody, 'channel');
  LResult := JStr(ABody, 'result');
  LNext := Trim(JStr(ABody, 'next_at'));
  LNote := Trim(JStr(ABody, 'note'));
  LSubject := Trim(JStr(ABody, 'subject'));
  if not OneOf(LChannel, ['email', 'phone', 'other']) then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Escolha como foi o contato.'));
  if not OneOf(LResult, ['sent', 'no_answer', 'answered', 'interested', 'not_interested', 'other']) then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Escolha o resultado do contato.'));
  if (LNext <> '') and not IsDay(LNext) then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('A data para falar de novo n\u00E3o \u00E9 v\u00E1lida.'));
  if Length(LNote) > 1000 then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('A observa\u00E7\u00E3o tem no m\u00E1ximo 1000 caracteres.'));
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      InsertContact(ATx, AOfficeId, AUser, LChannel, LSubject, LResult, LNext, LNote, '');
      AuditAdd(ATx, AUser, 'usage.contact', 'office', AOfficeId, AIp, '');
    end);
end;

procedure SetContactReply(const AOfficeId, AContactId: string; const ABody: TJSONObject; const AUser, AIp: string);
var
  LReply, LOn, LNote, LNext, LDay, LToday: string;
  LId: Int64;
begin
  RequireOffice(AOfficeId);
  LId := StrToInt64Def(AContactId, 0);
  { o dia do contato, no fuso do escritorio: a resposta nao pode ser anterior a ele }
  LDay := QueryScalar('SELECT CAST(CAST(at AT TIME ZONE ''America/Sao_Paulo'' AS date) AS text) FROM office_contacts ' +
    'WHERE id = CAST(:i AS bigint) AND office_id = CAST(:o AS uuid)', [PTxt('i', IntToStr(LId)), PTxt('o', AOfficeId)]);
  if LDay = '' then
    raise EAdminHttp.Create(404, 'USAGE-CONTACT-NOT-FOUND', Pt('Contato n\u00E3o encontrado.'));
  LToday := QueryScalar('SELECT CAST(CAST(now() AT TIME ZONE ''America/Sao_Paulo'' AS date) AS text)', nil);
  LReply := JStr(ABody, 'reply');
  LOn := Trim(JStr(ABody, 'on'));
  LNote := Trim(JStr(ABody, 'note'));
  LNext := Trim(JStr(ABody, 'next_at'));
  if not OneOf(LReply, ['answered', 'interested', 'not_interested', 'no_answer']) then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Escolha qual foi a resposta.'));
  if not IsDay(LOn) or (LOn < LDay) or (LOn > LToday) then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('A data da resposta vai do dia do contato at\u00E9 hoje.'));
  if Length(LNote) > 1000 then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('A observa\u00E7\u00E3o tem no m\u00E1ximo 1000 caracteres.'));
  if (LNext <> '') and not IsDay(LNext) then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('A data para falar de novo n\u00E3o \u00E9 v\u00E1lida.'));
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      { uma data nova para falar de novo substitui as que estavam marcadas; sem ela, o que estava marcado fica }
      if LNext <> '' then
        GDb.Execute('UPDATE office_contacts SET next_done = true WHERE office_id = CAST(:o AS uuid) AND NOT next_done',
          [PTxt('o', AOfficeId)], ATx);
      GDb.Execute('UPDATE office_contacts SET reply = :r, reply_on = CAST(:d AS date), reply_note = :t, reply_by = :u, ' +
        'reply_at = now(), next_at = COALESCE(CAST(NULLIF(:n, '''') AS date), next_at), ' +
        'next_done = CASE WHEN :n2 = '''' THEN next_done ELSE false END WHERE id = CAST(:i AS bigint)',
        [PTxt('r', LReply), PTxt('d', LOn), PTxt('t', LNote), PTxt('u', AUser), PTxt('n', LNext), PTxt('n2', LNext),
         PTxt('i', IntToStr(LId))], ATx);
      AuditAdd(ATx, AUser, 'usage.contact_reply', 'office', AOfficeId, AIp,
        Format('{"contact":%d,"reply":"%s"}', [LId, LReply]));
    end);
end;

procedure SetContactBlock(const AOfficeId: string; const ABlocked: Boolean; const AUser, AIp: string);
begin
  RequireOffice(AOfficeId);
  if ABlocked then
    GDb.Execute('INSERT INTO office_contact_blocks (office_id, by_user) VALUES (CAST(:o AS uuid), :u) ON CONFLICT (office_id) DO NOTHING',
      [PTxt('o', AOfficeId), PTxt('u', AUser)])
  else
    GDb.Execute('DELETE FROM office_contact_blocks WHERE office_id = CAST(:o AS uuid)', [PTxt('o', AOfficeId)]);
  if ABlocked then
    AuditAdd(nil, AUser, 'usage.contact_block', 'office', AOfficeId, AIp, '{"blocked":true}')
  else
    AuditAdd(nil, AUser, 'usage.contact_block', 'office', AOfficeId, AIp, '{"blocked":false}');
end;

procedure RecordCheckoutVisit(const AOfficeId: string; const ABody: TJSONObject);

  function Flag(const AName: string): Integer;
  begin
    Result := 0;
    if (ABody.GetValue(AName) is TJSONBool) and TJSONBool(ABody.GetValue(AName)).AsBoolean then
      Result := 1;
  end;

var
  LSeconds: Integer;
begin
  if not ((ABody.GetValue('seconds') is TJSONNumber) and TryStrToInt(ABody.GetValue('seconds').Value, LSeconds) and
    (LSeconds >= 0) and (LSeconds <= 86400)) then
    raise EAdminHttp.Create(422, 'VAL-VISIT', Pt('Informe os segundos na tela.'));
  GDb.Execute('INSERT INTO office_checkout_views (office_id, max_seconds, chose_at) VALUES (CAST(:o AS uuid), ' +
    'CAST(:s AS integer), CASE WHEN CAST(:c AS integer) = 1 THEN now() END) ON CONFLICT (office_id) DO UPDATE SET ' +
    'last_at = now(), visits = office_checkout_views.visits + CAST(:n AS integer), ' +
    'max_seconds = GREATEST(office_checkout_views.max_seconds, excluded.max_seconds), ' +
    'chose_at = COALESCE(office_checkout_views.chose_at, excluded.chose_at)',
    [PTxt('o', AOfficeId), PNum('s', LSeconds), PNum('c', Flag('chose')), PNum('n', Flag('open'))]);
end;

procedure SetNewsStop(const AOfficeId: string; const AStopped: Boolean; const AUser, AIp: string);
begin
  RequireOffice(AOfficeId);
  if AStopped then
  begin
    GDb.Execute('INSERT INTO office_news_optouts (office_id, by_user) VALUES (CAST(:o AS uuid), :u) ON CONFLICT (office_id) DO NOTHING',
      [PTxt('o', AOfficeId), PTxt('u', AUser)]);
    AuditAdd(nil, AUser, 'usage.news_stop', 'office', AOfficeId, AIp, '{"stopped":true}');
  end
  else
  begin
    GDb.Execute('DELETE FROM office_news_optouts WHERE office_id = CAST(:o AS uuid)', [PTxt('o', AOfficeId)]);
    AuditAdd(nil, AUser, 'usage.news_stop', 'office', AOfficeId, AIp, '{"stopped":false}');
  end;
end;

procedure SetScreenIgnored(const AScreen: string; const AIgnored: Boolean; const AUser, AIp: string);
var
  LDetail: TJSONObject;
  LText: string;
begin
  if (AScreen = '') or (Length(AScreen) > 200) or (QueryScalar('SELECT CAST(1 AS text) WHERE EXISTS (SELECT 1 FROM office_usage_screens ' +
    'WHERE screen = :s) OR EXISTS (SELECT 1 FROM usage_ignored_screens WHERE screen = :s2)', [PTxt('s', AScreen), PTxt('s2', AScreen)]) = '') then
    raise EAdminHttp.Create(422, 'VAL-USAGE', Pt('Esta p\u00E1gina n\u00E3o est\u00E1 na lista.'));
  LDetail := TJSONObject.Create;
  try
    LDetail.AddPair('screen', AScreen);
    LDetail.AddPair('ignored', TJSONBool.Create(AIgnored));
    LText := LDetail.ToJSON;
  finally
    LDetail.Free;
  end;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      if AIgnored then
        GDb.Execute('INSERT INTO usage_ignored_screens (screen, by_user) VALUES (:s, :u) ON CONFLICT (screen) DO NOTHING',
          [PTxt('s', AScreen), PTxt('u', AUser)], ATx)
      else
        GDb.Execute('DELETE FROM usage_ignored_screens WHERE screen = :s', [PTxt('s', AScreen)], ATx);
      AuditAdd(ATx, AUser, 'usage.screen', 'usage', '1', AIp, LText);
    end);
end;

function ContactEmailJson(const AOfficeId: string; const ABody: TJSONObject; const AUser, AIp: string): string;
var
  LKind, LMessage, LNote, LLabel, LName, LOwner, LTo, LSubject, LHtml, LData: string;
  LSend, LBlocked, LSent, LOffer: Boolean;
  LRow: TFwkRow;
  LDataObj, LOut: TJSONObject;
  LFlag: TJSONValue;
begin
  RequireOffice(AOfficeId);
  LKind := JStr(ABody, 'kind');
  LMessage := Trim(JStr(ABody, 'message'));
  LNote := Trim(JStr(ABody, 'note'));
  LFlag := ABody.GetValue('send');
  LSend := (LFlag is TJSONBool) and TJSONBool(LFlag).AsBoolean;
  if Length(LMessage) > 1000 then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('O recado tem no m\u00E1ximo 1000 caracteres.'));
  if Length(LNote) > 1000 then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('A observa\u00E7\u00E3o tem no m\u00E1ximo 1000 caracteres.'));
  LLabel := '';
  if LKind.StartsWith('contact_') then
    LLabel := QueryScalar('SELECT replace(label, ''Contato: '', '''') FROM email_templates WHERE kind = :k', [PTxt('k', LKind)]);
  if LLabel = '' then
    raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Escolha o modelo do e-mail.'));
  LOffer := QueryScalar('SELECT CAST(count(*) AS text) FROM email_templates WHERE kind = :k AND variables @> CAST(''[{"name":"cupom"}]'' AS jsonb)',
    [PTxt('k', LKind)]) <> '0';
  LName := '';
  LOwner := '';
  LTo := '';
  LBlocked := False;
  if GDb.QueryOne('SELECT o.name, o.owner_name, o.owner_email, (b.office_id IS NOT NULL) AS blocked FROM office_usage o ' +
    'LEFT JOIN office_contact_blocks b ON b.office_id = o.office_id WHERE o.office_id = CAST(:o AS uuid)',
    [PTxt('o', AOfficeId)], LRow) then
    try
      LName := VarText(LRow['name']);
      LOwner := Trim(VarText(LRow['owner_name']));
      LTo := Trim(VarText(LRow['owner_email']));
      LBlocked := Boolean(LRow['blocked']);
    finally
      LRow.Free;
    end;
  if Pos(' ', LOwner) > 0 then
    LOwner := Copy(LOwner, 1, Pos(' ', LOwner) - 1);
  LDataObj := TJSONObject.Create;
  try
    LDataObj.AddPair('escritorio', LName);
    LDataObj.AddPair('responsavel', LOwner);
    LDataObj.AddPair('recado', LMessage);
    if LOffer then
    begin
      AddCouponOffer(JStr(ABody, 'coupon'), AOfficeId, LDataObj);
      LLabel := LLabel + ' ' + JStr(LDataObj, 'cupom');
    end;
    LData := LDataObj.ToJSON;
    if not RenderEmail(LKind, LDataObj, 0, False, '', '', LSubject, LHtml) then
      raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Escolha o modelo do e-mail.'));
  finally
    LDataObj.Free;
  end;
  LSent := False;
  if LSend then
  begin
    if LBlocked then
      raise EAdminHttp.Create(409, 'CONTACT-BLOCKED', Pt('Este escrit\u00F3rio pediu para n\u00E3o ser procurado.'));
    if LTo = '' then
      raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Este escrit\u00F3rio n\u00E3o tem e-mail.'));
    try
      Mailer.Send(LKind, LTo, LSubject, LHtml);
    except
      on E: EProviderError do
        raise EAdminHttp.Create(502, 'CONTACT-EMAIL', Pt('O e-mail n\u00E3o saiu: ') + Copy(E.Message, 1, 200));
    end;
    LSent := True;
    RunTx(
      procedure(const ATx: IFwkTransaction)
      begin
        GDb.Execute('INSERT INTO email_outbox (kind, office_id, to_email, data, status, attempts, created_at, sent_at, subject, html) ' +
          'VALUES (:k, CAST(:o AS uuid), :t, CAST(:d AS jsonb), ''sent'', 1, now(), now(), :s, :h)',
          [PTxt('k', LKind), PTxt('o', AOfficeId), PTxt('t', LTo), PTxt('d', LData), PTxt('s', LSubject), PTxt('h', LHtml)], ATx);
        InsertContact(ATx, AOfficeId, AUser, 'email', LLabel, 'sent', '', LNote, LMessage);
        AuditAdd(ATx, AUser, 'usage.contact_email', 'office', AOfficeId, AIp, '{"kind":"' + LKind + '"}');
      end);
  end;
  LOut := TJSONObject.Create;
  try
    LOut.AddPair('subject', LSubject);
    LOut.AddPair('html', LHtml);
    LOut.AddPair('to', LTo);
    LOut.AddPair('sent', TJSONBool.Create(LSent));
    Result := LOut.ToJSON;
  finally
    LOut.Free;
  end;
end;

initialization
  GSyncLock := TCriticalSection.Create;

finalization
  StopUsageSyncThread;
  GSyncLock.Free;

end.
