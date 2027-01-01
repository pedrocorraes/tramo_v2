unit AdminDashboardU;

// Dashboard: os numeros de trafego, financeiro, comunicacoes e monitor numa chamada so. Cada parte e lida sozinha: a que
// falhar volta como null e as outras aparecem. O backup e as configuracoes pendentes a tela le nas paginas deles, com as
// mesmas regras que elas usam.

interface

{ traffic, finance, communications e monitor; null na parte que nao deu para ler. }
function DashboardJson: string;

implementation

uses
  System.SysUtils,
  AdminDbU,
  AdminGlobalsU;

const
  TODAY_SQL = 'CAST(now() AT TIME ZONE ''America/Sao_Paulo'' AS date)';
  { o que entrou menos o que foi devolvido; contestado nao conta (o dinheiro esta retido), como em Cobrancas }
  RECEIVED_SQL = 'COALESCE(sum(i.paid_cents - i.refunded_cents) FILTER (WHERE i.status <> ''chargeback''), 0)';
  PAID_MONTH_SQL = 'to_char(i.paid_at AT TIME ZONE ''America/Sao_Paulo'', ''YYYY-MM'')';

function Part(const AName, ASql: string): string;
begin
  try
    Result := QueryJsonText('SELECT CAST(' + ASql + ' AS text) AS j', nil);
    if Result = '' then
      Result := 'null';
  except
    on E: Exception do
    begin
      if GLog <> nil then
        GLog.Warn('dashboard: ' + AName + ' nao foi lido: ' + Copy(E.Message, 1, 300));
      Result := 'null';
    end;
  end;
end;

function TrafficSql: string;
begin
  Result := '(SELECT jsonb_build_object(' +
    '''days'', (SELECT jsonb_agg(jsonb_build_object(''day'', g.day, ''visits'', COALESCE(u.visits, 0), ''requests'', COALESCE(u.requests, 0), ' +
    '''errors'', COALESCE(u.errors, 0)) ORDER BY g.day) FROM (SELECT ' + TODAY_SQL + ' - n AS day FROM generate_series(0, 29) AS n) g ' +
    'LEFT JOIN (SELECT day, sum(visits) AS visits, sum(requests) AS requests, sum(errors) AS errors FROM office_usage_days GROUP BY day) u ' +
    'ON u.day = g.day), ' +
    '''off_days'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''day'', x.day, ''holiday'', usage_holiday_name(x.day)) ORDER BY x.day), ' +
    'CAST(''[]'' AS jsonb)) FROM (SELECT ' + TODAY_SQL + ' - n AS day FROM generate_series(0, 29) AS n) x ' +
    'WHERE EXTRACT(ISODOW FROM x.day) IN (6, 7) OR usage_holiday_name(x.day) IS NOT NULL), ' +
    '''visits_7'', (SELECT COALESCE(sum(visits), 0) FROM office_usage_days WHERE day > ' + TODAY_SQL + ' - 7), ' +
    '''visits_prev_7'', (SELECT COALESCE(sum(visits), 0) FROM office_usage_days WHERE day > ' + TODAY_SQL + ' - 14 AND day <= ' + TODAY_SQL + ' - 7), ' +
    '''active_7'', (SELECT count(DISTINCT office_id) FROM office_usage_days WHERE visits > 0 AND day > ' + TODAY_SQL + ' - 7), ' +
    '''offices'', count(*), ' +
    '''new_7'', count(*) FILTER (WHERE v.created_at > now() - interval ''7 days''), ' +
    '''trial'', count(*) FILTER (WHERE v.phase = ''trial''), ' +
    '''trial_ending'', count(*) FILTER (WHERE v.phase = ''trial'' AND v.days_left <= 7), ' +
    '''subscribers'', count(*) FILTER (WHERE v.phase = ''subscriber''), ' +
    '''risk'', count(*) FILTER (WHERE v.health = ''risk''), ' +
    '''revenue_at_risk_cents'', COALESCE(sum(v.monthly_cents) FILTER (WHERE v.health = ''risk''), 0), ' +
    '''storage_full'', count(*) FILTER (WHERE v.storage_limit_bytes > 0 AND v.storage_bytes > v.storage_limit_bytes), ' +
    '''follow_ups'', (SELECT count(*) FROM office_contacts c WHERE c.next_at <= ' + TODAY_SQL + ' AND NOT c.next_done ' +
    'AND EXISTS (SELECT 1 FROM office_usage o WHERE o.office_id = c.office_id) ' +
    'AND NOT EXISTS (SELECT 1 FROM office_contact_blocks b WHERE b.office_id = c.office_id)), ' +
    '''synced_at'', (SELECT synced_at FROM usage_settings WHERE id = 1), ' +
    '''sync_error'', (SELECT sync_error FROM usage_settings WHERE id = 1)) FROM office_overview v)';
end;

function FinanceSql: string;
begin
  Result := '(SELECT jsonb_build_object(' +
    '''months'', (SELECT jsonb_agg(jsonb_build_object(''month'', g.month, ''received_cents'', COALESCE(r.cents, 0)) ORDER BY g.month) ' +
    'FROM (SELECT to_char(date_trunc(''month'', ' + TODAY_SQL + ') - make_interval(months => n), ''YYYY-MM'') AS month FROM generate_series(0, 5) AS n) g ' +
    'LEFT JOIN (SELECT ' + PAID_MONTH_SQL + ' AS month, ' + RECEIVED_SQL + ' AS cents FROM invoices i WHERE i.paid_at IS NOT NULL GROUP BY 1) r ' +
    'ON r.month = g.month), ' +
    '''open_cents'', COALESCE(sum(i.principal_cents) FILTER (WHERE i.status = ''pending''), 0), ' +
    '''open_count'', count(*) FILTER (WHERE i.status = ''pending''), ' +
    '''overdue_cents'', COALESCE(sum(i.principal_cents) FILTER (WHERE i.status = ''overdue''), 0), ' +
    '''overdue_count'', count(*) FILTER (WHERE i.status = ''overdue''), ' +
    '''recurring_cents'', (SELECT COALESCE(sum(CASE WHEN s.cycle = ''annual'' THEN round(s.price_cents / 12.0) ELSE s.price_cents END), 0) ' +
    'FROM subscriptions s WHERE s.status IN (''active'', ''past_due'')), ' +
    '''subscriptions'', (SELECT count(*) FROM subscriptions s WHERE s.status IN (''active'', ''past_due'')), ' +
    '''exceptions'', (SELECT count(*) FROM billing_exceptions WHERE status = ''open''), ' +
    '''notes_waiting'', (SELECT count(*) FROM tax_invoices t WHERE t.status = ''pending'' AND t.awaiting_command), ' +
    '''notes_failed'', (SELECT count(*) FROM tax_invoices t WHERE t.status IN (''failed'', ''review''))) FROM invoices i)';
end;

function CommsSql: string;
begin
  Result := '(SELECT jsonb_build_object(''waiting'', count(*) FILTER (WHERE x.situation = ''waiting''), ' +
    '''replied'', count(*) FILTER (WHERE x.situation IN (''answered'', ''interested'', ''not_interested'')), ' +
    '''contacts'', count(*) FILTER (WHERE x.source = ''contact''), ' +
    '''failed'', count(*) FILTER (WHERE x.situation = ''failed'' AND x.at > now() - interval ''7 days'')) ' +
    'FROM communications x WHERE x.at > now() - interval ''30 days'')';
end;

function MonitorSql: string;
begin
  Result := '(SELECT jsonb_build_object(' +
    '''open'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''key'', a.key, ''severity'', a.severity, ''title'', a.title, ''detail'', a.detail, ' +
    '''opened_at'', a.opened_at, ''acknowledged'', a.ack_at IS NOT NULL) ' +
    'ORDER BY CASE a.severity WHEN ''critical'' THEN 1 ELSE 2 END, a.opened_at DESC), CAST(''[]'' AS jsonb)) ' +
    'FROM monitor_alerts a WHERE a.closed_at IS NULL), ' +
    '''ok'', count(*) FILTER (WHERE c.status = ''ok''), ''checks'', count(*), ' +
    '''disk'', max(c.value) FILTER (WHERE c.key = ''server.disk''), ''memory'', max(c.value) FILTER (WHERE c.key = ''server.memory''), ' +
    '''certificate_days'', max(c.value) FILTER (WHERE c.key = ''server.certificate''), ' +
    '''last_report_at'', (SELECT last_report_at FROM monitor_settings WHERE id = 1)) FROM monitor_checks c)';
end;

function DashboardJson: string;
begin
  Result := '{"traffic":' + Part('trafego', TrafficSql) + ',"finance":' + Part('financeiro', FinanceSql) +
    ',"communications":' + Part('comunicacoes', CommsSql) + ',"monitor":' + Part('monitor', MonitorSql) + '}';
end;

end.
