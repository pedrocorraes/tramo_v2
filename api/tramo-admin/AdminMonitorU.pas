unit AdminMonitorU;

// Monitor com alertas (migration 027). Duas origens de leitura:
//   servidor  o deploy/servidor/monitor.sh, a cada 3 minutos, por --monitor-report: programas, disco, memoria, certificado,
//             firewall, portas, erros e tentativas de login na API do Tramo. Ele so manda os numeros; a regra fica aqui.
//   painel    o fio desta unit, a cada minuto: tentativas de login no painel, avisos falsos do Mercado Pago, e-mails e
//             licencas que nao sairam, agendador, backup e as acoes sensiveis da auditoria.
// Cada leitura vira uma linha em monitor_checks; a que sai do normal abre UM alerta por item, que fecha sozinho quando o
// item volta. O e-mail sai so do fio (nunca do --monitor-report), num trava do banco: dois processos nao avisam em dobro.
// Nao depende da cobranca: em producao, com ela desligada, o monitor continua valendo.

interface

uses
  System.SysUtils,
  System.JSON;

{ Situacao, alertas abertos, historico e configuracao, para a pagina do painel. }
function MonitorPageJson: string;

{ Quantos alertas abertos e quantos criticos: o numero que aparece no menu. }
function MonitorSummaryJson: string;

{ Passe assinado para o painel consultar o medidor de desempenho (api/medidor) sem passar por esta API. }
function MeterPassJson: string;

{ Grava a configuracao. 422 VAL-MONITOR. }
procedure SaveMonitorSettings(const ABody: TJSONObject; const AUser, AIp: string);

{ "Estou ciente": para de lembrar por e-mail. 404 MONITOR-ALERT-NOT-FOUND se nao existe ou ja fechou. }
procedure AckMonitorAlert(const AId: Int64; const AUser, AIp: string);

{ Um e-mail de teste para o endereco gravado. 422 VAL-MONITOR sem endereco; 502 MONITOR-EMAIL se nao saiu. }
procedure SendMonitorTest(const AUser, AIp: string);

{ Le o que o monitor.sh informou (linhas chave=valor). Devolve as linhas "MAIL chave=valor" com a conta de e-mail, que ele
  guarda para avisar quando esta API estiver fora do ar. Contem segredo: so pela linha de comando. }
function RegisterServerReport(const ALines: TArray<string>): TArray<string>;

{ Uma rodada: confere o lado do painel e envia o que ha para avisar. False se outra rodada esta em curso. }
function RunMonitor: Boolean;

procedure StartMonitorThread;
procedure StopMonitorThread;

implementation

uses
  System.Classes,
  System.DateUtils,
  System.StrUtils,
  Fwk.Database,
  AdminClockU,
  AdminDbU,
  AdminEmailU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminLoginBlockU,
  AdminProviderU,
  AdminUtilU;

const
  ADVISORY_KEY = 7340102;
  ST_OK = 'ok';
  ST_WARN = 'warning';
  ST_CRIT = 'critical';
  ST_UNKNOWN = 'unknown';
  AREA_SERVICES = 'services';
  AREA_SERVER = 'server';
  AREA_ACCESS = 'access';
  AREA_BILLING = 'billing';
  { quebra de linha das listas do e-mail: vira <br> depois que o modelo ja escapou os valores }
  LINE_MARK = #$2028;
  REPORT_LATE_MIN = 15;
  METER_PASS_HOURS = 12;

type
  TMonitorConfig = record
    Enabled, NotifyActions: Boolean;
    AlertEmail, MinSeverity: string;
    RepeatHours, DiskPercent, CertDays, LoginFailures: Integer;
  end;

  TMonitorThread = class(TThread)
  private
    FIntervalSec: Integer;
  protected
    procedure Execute; override;
  public
    constructor Create(const AIntervalSec: Integer);
  end;

var
  GThread: TMonitorThread;
  GStartedAt: TDateTime = 0;

procedure Fail(const AMessage: string);
begin
  raise EAdminHttp.Create(422, 'VAL-MONITOR', AMessage);
end;

function LoadConfig: TMonitorConfig;
var
  LRow: TFwkRow;
begin
  Result := Default(TMonitorConfig);
  if not GDb.QueryOne('SELECT CASE WHEN enabled THEN ''1'' ELSE ''0'' END AS enabled, alert_email, min_severity, repeat_hours, ' +
    'CASE WHEN notify_actions THEN ''1'' ELSE ''0'' END AS notify_actions, disk_percent, cert_days, login_failures ' +
    'FROM monitor_settings WHERE id = 1', nil, LRow) then
    Exit;
  try
    Result.Enabled := VarText(LRow['enabled']) = '1';
    Result.NotifyActions := VarText(LRow['notify_actions']) = '1';
    Result.AlertEmail := VarText(LRow['alert_email']);
    Result.MinSeverity := VarText(LRow['min_severity']);
    Result.RepeatHours := StrToIntDef(VarText(LRow['repeat_hours']), 6);
    Result.DiskPercent := StrToIntDef(VarText(LRow['disk_percent']), 80);
    Result.CertDays := StrToIntDef(VarText(LRow['cert_days']), 14);
    Result.LoginFailures := StrToIntDef(VarText(LRow['login_failures']), 10);
  finally
    LRow.Free;
  end;
end;

{ ---- leituras e alertas ---- }

{ Grava uma leitura e abre, atualiza ou fecha o alerta do item. ANeeded: quantas leituras ruins seguidas para alertar. }
procedure RecordCheck(const ASource, AArea, AKey, ATitle, AStatus, AValue, AMessage: string; const ANeeded: Integer = 1);
begin
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LBad: Integer;
    begin
      LBad := StrToIntDef(QueryScalar('INSERT INTO monitor_checks (key, source, area, title, status, value, message, bad_count) ' +
        'VALUES (:k, :so, :a, :t, :st, :v, :m, CASE WHEN :st2 IN (''warning'', ''critical'') THEN 1 ELSE 0 END) ' +
        'ON CONFLICT (key) DO UPDATE SET source = EXCLUDED.source, area = EXCLUDED.area, title = EXCLUDED.title, ' +
        'status = EXCLUDED.status, value = EXCLUDED.value, message = EXCLUDED.message, checked_at = now(), ' +
        'since = CASE WHEN monitor_checks.status = EXCLUDED.status THEN monitor_checks.since ELSE now() END, ' +
        'bad_count = CASE WHEN EXCLUDED.status IN (''warning'', ''critical'') THEN LEAST(monitor_checks.bad_count, 100000) + 1 ' +
        'WHEN EXCLUDED.status = ''unknown'' THEN monitor_checks.bad_count ELSE 0 END ' +
        'RETURNING CAST(bad_count AS text)',
        [PTxt('k', AKey), PTxt('so', ASource), PTxt('a', AArea), PTxt('t', ATitle), PTxt('st', AStatus),
         PTxt('v', Copy(AValue, 1, 200)), PTxt('m', Copy(AMessage, 1, 500)), PTxt('st2', AStatus)], ATx), 0);
      if AStatus = ST_OK then
        GDb.Execute('UPDATE monitor_alerts SET closed_at = now() WHERE key = :k AND closed_at IS NULL', [PTxt('k', AKey)], ATx)
      else if (AStatus <> ST_UNKNOWN) and (LBad >= ANeeded) then
        { piorou de atencao para critico: o "estou ciente" de antes nao vale mais }
        GDb.Execute('INSERT INTO monitor_alerts (key, severity, title, detail) VALUES (:k, :s, :t, :d) ' +
          'ON CONFLICT (key) WHERE closed_at IS NULL DO UPDATE SET ' +
          'ack_at = CASE WHEN EXCLUDED.severity = ''critical'' AND monitor_alerts.severity = ''warning'' THEN NULL ELSE monitor_alerts.ack_at END, ' +
          'ack_by = CASE WHEN EXCLUDED.severity = ''critical'' AND monitor_alerts.severity = ''warning'' THEN NULL ELSE monitor_alerts.ack_by END, ' +
          'severity = EXCLUDED.severity, title = EXCLUDED.title, detail = EXCLUDED.detail, last_seen_at = now()',
          [PTxt('k', AKey), PTxt('s', AStatus), PTxt('t', ATitle), PTxt('d', Copy(AMessage, 1, 500))], ATx);
    end);
end;

{ Um acontecimento: nasce fechado, vai para o historico e e avisado uma vez. }
procedure RecordEvent(const AKey, ASeverity, ATitle, ADetail: string);
begin
  GDb.Execute('INSERT INTO monitor_alerts (key, is_event, severity, title, detail, closed_at) VALUES (:k, true, :s, :t, :d, now())',
    [PTxt('k', AKey), PTxt('s', ASeverity), PTxt('t', ATitle), PTxt('d', Copy(ADetail, 1, 500))]);
end;

function Pick(const ACondition: Boolean; const AYes, ANo: string): string;
begin
  if ACondition then
    Result := AYes
  else
    Result := ANo;
end;

{ ---- passe do medidor ---- }

function MeterPassJson: string;
var
  LSecret: string;
  LUntil: TDateTime;
  LStamp: string;
begin
  LSecret := Trim(GCfg.Get('medidor.secret', ''));
  if Length(LSecret) < 32 then
    raise EAdminHttp.Create(503, 'METER-OFF', 'O medidor de desempenho n'#$00E3'o est'#$00E1' instalado neste ambiente. Ele entra na pr'#$00F3'xima publica'#$00E7#$00E3'o.');
  LUntil := IncHour(RealNowUtc, METER_PASS_HOURS);
  LStamp := IntToStr(DateTimeToUnix(LUntil, True));
  Result := '{"pass":' + JsonQuote(LStamp + '.' + HmacSha256Hex(LSecret, 'medidor.' + LStamp)) + ',"expires_at":' + JsonQuote(IsoUtc(LUntil)) + '}';
end;

{ ---- o que o servidor informa ---- }

function ServiceName(const AService: string): string;
begin
  if AService = 'postgres' then
    Result := 'Banco de dados'
  else if AService = 'redis' then
    Result := 'Redis (sess'#$00F5'es e filas)'
  else if AService = 'api' then
    Result := 'API do Tramo'
  else if AService = 'admin' then
    Result := 'API do painel'
  else if AService = 'web' then
    Result := 'FrontEnd VPS'
  else if AService = 'sendmail' then
    Result := 'Servidor SMTP'
  else if AService = 'audit' then
    Result := 'Registros para Auditoria'
  else if AService = 'medidor' then
    Result := 'Medidor de Desempenho'
  else if AService = 'mailpit' then
    Result := 'MailPit'
  else
    Result := AService;
end;

procedure ServiceCheck(const AService, AState: string);
var
  LStatus, LMessage: string;
begin
  LStatus := ST_CRIT;
  if (AState = 'healthy') or (AState = 'running') then
  begin
    LStatus := ST_OK;
    LMessage := 'No ar e respondendo.';
  end
  else if AState = 'starting' then
  begin
    LStatus := ST_WARN;
    LMessage := 'Est'#$00E1' iniciando h'#$00E1' mais tempo que o normal.';
  end
  else if AState = 'unhealthy' then
    LMessage := 'No ar, mas n'#$00E3'o responde.'
  else if AState = 'restarting' then
    LMessage := 'Est'#$00E1' reiniciando sem parar.'
  else
    LMessage := 'Est'#$00E1' parado.';
  RecordCheck('server', AREA_SERVICES, 'server.service.' + AService, ServiceName(AService), LStatus, AState, LMessage, 2);
end;

procedure YesNoCheck(const AArea, AKey, ATitle, AValue, AGood, ABad: string);
begin
  if AValue = 'yes' then
    RecordCheck('server', AArea, AKey, ATitle, ST_OK, AValue, AGood)
  else if AValue = 'no' then
    RecordCheck('server', AArea, AKey, ATitle, ST_WARN, AValue, ABad, 2)
  else
    RecordCheck('server', AArea, AKey, ATitle, ST_UNKNOWN, '', 'O servidor n'#$00E3'o permitiu conferir.');
end;

function RegisterServerReport(const ALines: TArray<string>): TArray<string>;
var
  LConfig: TMonitorConfig;
  LValues: TStringList;
  LLine, LStart, LText, LPort, LTop: string;
  I, P, LNum, LLimit: Integer;

  function Num(const AName: string; out AValue: Integer): Boolean;
  begin
    Result := TryStrToInt(LValues.Values[AName], AValue);
  end;

begin
  Result := nil;
  LConfig := LoadConfig;
  LValues := TStringList.Create;
  try
    for LLine in ALines do
    begin
      P := Pos('=', LLine);
      if P > 1 then
        LValues.Values[Trim(Copy(LLine, 1, P - 1))] := Copy(Trim(Copy(LLine, P + 1, MaxInt)), 1, 200);
    end;
    if LValues.IndexOfName('disk') < 0 then
      raise Exception.Create('relatorio do monitor sem conteudo');
    LStart := QueryScalar('SELECT CAST(clock_timestamp() AS text)', nil);

    for I := 0 to LValues.Count - 1 do
      if StartsText('service.', LValues.Names[I]) then
        ServiceCheck(CleanText(Copy(LValues.Names[I], 9, 40), 40), LValues.ValueFromIndex[I]);

    LText := LValues.Values['gave_up'];
    if LText <> '' then
      RecordCheck('server', AREA_SERVICES, 'server.watchdog', 'Rein'#$00ED'cio autom'#$00E1'tico', ST_CRIT, LText,
        'Tr'#$00EA's rein'#$00ED'cios em uma hora n'#$00E3'o resolveram: ' + LText + '. '#$00C9' preciso que uma pessoa verifique.')
    else if Num('restarts', LNum) and (LNum > 0) then
      RecordCheck('server', AREA_SERVICES, 'server.watchdog', 'Rein'#$00ED'cio autom'#$00E1'tico', ST_WARN, IntToStr(LNum),
        Format('Programas reiniciados sozinhos na '#$00FA'ltima hora: %d. O sistema voltou, mas conv'#$00E9'm ver a causa no vigia.log.', [LNum]))
    else
      RecordCheck('server', AREA_SERVICES, 'server.watchdog', 'Rein'#$00ED'cio autom'#$00E1'tico', ST_OK, '0', 'Nenhum programa travou na '#$00FA'ltima hora.');

    LText := LValues.Values['site'];
    if LText = '' then
      RecordCheck('server', AREA_SERVICES, 'server.site', 'Endere'#$00E7'o p'#$00FA'blico', ST_UNKNOWN, '', 'O servidor n'#$00E3'o permitiu conferir.')
    else
      RecordCheck('server', AREA_SERVICES, 'server.site', 'Endere'#$00E7'o p'#$00FA'blico', Pick(LText = '200', ST_OK, ST_CRIT), LText,
        Pick(LText = '200', 'O endere'#$00E7'o do ambiente responde.',
          'O endere'#$00E7'o do ambiente n'#$00E3'o responde pelo caminho que os clientes usam (nginx do servidor ou certificado).'), 2);

    if Num('disk', LNum) then
    begin
      LLimit := LConfig.DiskPercent + 10;
      if LLimit > 95 then
        LLimit := 95;
      LText := ST_OK;
      if LNum >= LLimit then
        LText := ST_CRIT
      else if LNum >= LConfig.DiskPercent then
        LText := ST_WARN;
      RecordCheck('server', AREA_SERVER, 'server.disk', 'Disco do servidor', LText, IntToStr(LNum) + '%',
        Format('%d%% em uso.', [LNum]) + Pick(LText = ST_OK, '', ' Sem espa'#$00E7'o, o banco de dados para. Libere espa'#$00E7'o ou aumente o disco.'));
    end;

    if Num('memory', LNum) then
    begin
      LText := ST_OK;
      if LNum >= 96 then
        LText := ST_CRIT
      else if LNum >= 90 then
        LText := ST_WARN;
      RecordCheck('server', AREA_SERVER, 'server.memory', 'Mem'#$00F3'ria do servidor', LText, IntToStr(LNum) + '%',
        Format('%d%% em uso.', [LNum]), 2);
    end;

    if Num('cert_days', LNum) then
    begin
      LText := ST_OK;
      if LNum <= 3 then
        LText := ST_CRIT
      else if LNum <= LConfig.CertDays then
        LText := ST_WARN;
      if LNum < 0 then
        RecordCheck('server', AREA_SERVER, 'server.certificate', 'Certificado do endere'#$00E7'o', ST_CRIT, IntToStr(LNum),
          'O certificado venceu: os navegadores bloqueiam o acesso.')
      else
        RecordCheck('server', AREA_SERVER, 'server.certificate', 'Certificado do endere'#$00E7'o', LText, IntToStr(LNum),
          Format('Vence em %d dias.', [LNum]) + Pick(LText = ST_OK, '', ' A renova'#$00E7#$00E3'o autom'#$00E1'tica j'#$00E1' deveria ter ocorrido.'));
    end
    else
      RecordCheck('server', AREA_SERVER, 'server.certificate', 'Certificado do endere'#$00E7'o', ST_UNKNOWN, '',
        'O servidor n'#$00E3'o permitiu conferir.');

    YesNoCheck(AREA_ACCESS, 'server.firewall', 'Firewall', LValues.Values['firewall'], 'Ligado.',
      'Desligado. Ligue-o em TramoServices, Seguran'#$00E7'a.');
    YesNoCheck(AREA_ACCESS, 'server.fail2ban', 'Bloqueio de ataques ao SSH', LValues.Values['fail2ban'], 'Ligado.',
      'O fail2ban est'#$00E1' parado: quem erra a senha do servidor v'#$00E1'rias vezes n'#$00E3'o '#$00E9' bloqueado.');
    YesNoCheck(AREA_ACCESS, 'server.updates', 'Atualiza'#$00E7#$00F5'es de seguran'#$00E7'a', LValues.Values['updates'], 'Instaladas automaticamente.',
      'As atualiza'#$00E7#$00F5'es autom'#$00E1'ticas do sistema est'#$00E3'o desligadas.');
    YesNoCheck(AREA_ACCESS, 'server.ssh_password', 'Entrada no servidor s'#$00F3' por chave', LValues.Values['ssh_key_only'],
      'O servidor n'#$00E3'o aceita senha.', 'O servidor aceita entrada por senha. Desligue em TramoServices, Seguran'#$00E7'a.');

    if Num('reboot_days', LNum) then
      RecordCheck('server', AREA_SERVER, 'server.reboot', 'Rein'#$00ED'cio do servidor', Pick(LNum >= 7, ST_WARN, ST_OK), IntToStr(LNum),
        Pick(LNum < 0, 'Nenhum rein'#$00ED'cio pendente.', Format('Uma atualiza'#$00E7#$00E3'o aguarda o rein'#$00ED'cio do servidor h'#$00E1' %d dias.', [LNum])));

    { uma leitura por porta: uma porta nova alerta mesmo com outra ja conhecida }
    LTop := LValues.Values['ports'];
    if LTop = '' then
      RecordCheck('server', AREA_ACCESS, 'server.ports', 'Portas abertas', ST_OK, '', 'S'#$00F3' as esperadas (SSH, 80 e 443).')
    else if LTop = 'unknown' then
      RecordCheck('server', AREA_ACCESS, 'server.ports', 'Portas abertas', ST_UNKNOWN, '', 'O servidor n'#$00E3'o permitiu conferir.')
    else
      for LPort in LTop.Split([',']) do
        if StrToIntDef(LPort, 0) > 0 then
          RecordCheck('server', AREA_ACCESS, 'server.port.' + LPort, 'Porta ' + LPort + ' aberta', ST_WARN, LPort,
            'Uma porta al'#$00E9'm das esperadas (SSH, 80 e 443) aceita conex'#$00F5'es de fora. Confira em TramoServices, Seguran'#$00E7'a.', 2);

    if Num('api_errors', LNum) then
    begin
      LText := ST_OK;
      if LNum >= 30 then
        LText := ST_CRIT
      else if LNum >= 5 then
        LText := ST_WARN;
      RecordCheck('server', AREA_SERVICES, 'server.api_errors', 'Erros na API do Tramo', LText, IntToStr(LNum),
        Format('Erros internos nos '#$00FA'ltimos 15 minutos: %d.', [LNum]) + Pick(LText = ST_OK, '', ' Veja quais no painel de auditoria.'));
    end;

    if Num('api_login_failures', LNum) then
    begin
      LText := ST_OK;
      if LNum >= LConfig.LoginFailures * 10 then
        LText := ST_CRIT
      else if LNum >= LConfig.LoginFailures * 3 then
        LText := ST_WARN;
      LTop := LValues.Values['api_login_top'];
      RecordCheck('server', AREA_ACCESS, 'server.api_logins', 'Senhas erradas no Tramo', LText, IntToStr(LNum),
        Format('Entradas recusadas nos '#$00FA'ltimos 15 minutos: %d.', [LNum]) +
        Pick((LText <> ST_OK) and (LTop <> ''), ' A maior parte vem de ' + LTop + '.', ''));
    end;

    if Num('api_limited', LNum) then
      RecordCheck('server', AREA_ACCESS, 'server.api_limited', 'Pedidos barrados no Tramo', Pick(LNum >= 100, ST_WARN, ST_OK), IntToStr(LNum),
        Format('Pedidos barrados pelo limite de acessos nos '#$00FA'ltimos 15 minutos: %d.', [LNum]));

    { o que o servidor deixou de informar (porta fechada, programa que nao existe mais) sai da lista e fecha o alerta }
    GDb.Execute('UPDATE monitor_alerts SET closed_at = now() WHERE closed_at IS NULL AND key IN ' +
      '(SELECT key FROM monitor_checks WHERE source = ''server'' AND checked_at < CAST(:s AS timestamptz))', [PTxt('s', LStart)]);
    GDb.Execute('DELETE FROM monitor_checks WHERE source = ''server'' AND checked_at < CAST(:s AS timestamptz)', [PTxt('s', LStart)]);
    GDb.Execute('UPDATE monitor_settings SET last_report_at = now() WHERE id = 1', nil);
  finally
    LValues.Free;
  end;

  if LConfig.Enabled and (LConfig.AlertEmail <> '') and EmailReady then
    Result := ['MAIL to=' + LConfig.AlertEmail, 'MAIL smtp=' + IntegrationValue('email', 'smtp_url'),
      'MAIL from=' + IntegrationValue('email', 'from_address'), 'MAIL environment=' + ServerEnvironment];
end;

{ ---- o que o painel confere ---- }

function CountOf(const ASql: string; const AParams: TArray<TFwkParam>): Integer;
begin
  Result := StrToIntDef(QueryScalar(ASql, AParams), 0);
end;

{ O processo acabou de subir: ainda nao da para dizer que algo parou. }
function JustStarted: Boolean;
begin
  Result := (GStartedAt = 0) or (MinutesBetween(RealNowUtc, GStartedAt) < Round(GCfg.GetNumber('monitor.grace_minutes', REPORT_LATE_MIN)));
end;

procedure CheckPanelLogins(const AConfig: TMonitorConfig);
var
  LCount: Integer;
  LStatus, LTop: string;
begin
  LCount := CountOf('SELECT CAST(count(*) AS text) FROM admin_audit WHERE at > now() - interval ''15 minutes'' ' +
    'AND action IN (''login_failed'', ''login_throttled'', ''password_wrong_current'', ''password_throttled'')', nil);
  LStatus := ST_OK;
  LTop := '';
  if LCount >= AConfig.LoginFailures * 3 then
    LStatus := ST_CRIT
  else if LCount >= AConfig.LoginFailures then
    LStatus := ST_WARN;
  if LStatus <> ST_OK then
    LTop := QueryScalar('SELECT ip FROM admin_audit WHERE at > now() - interval ''15 minutes'' AND ip <> '''' ' +
      'AND action IN (''login_failed'', ''login_throttled'') GROUP BY ip ORDER BY count(*) DESC LIMIT 1', nil);
  RecordCheck('panel', AREA_ACCESS, 'panel.logins', 'Senhas erradas no painel', LStatus, IntToStr(LCount),
    Format('Tentativas recusadas nos '#$00FA'ltimos 15 minutos: %d.', [LCount]) + Pick(LTop <> '', ' A maior parte vem de ' + LTop + '.', ''));
end;

procedure CheckWebhooks;
var
  LCount: Integer;
begin
  LCount := CountOf('SELECT CAST(count(*) AS text) FROM provider_events WHERE NOT signature_ok ' +
    'AND received_at BETWEEN now() - interval ''1 hour'' AND now() + interval ''1 minute''', nil);
  RecordCheck('panel', AREA_BILLING, 'panel.webhooks', 'Avisos falsos do Mercado Pago', Pick(LCount >= 5, ST_WARN, ST_OK), IntToStr(LCount),
    Format('Avisos com assinatura inv'#$00E1'lida na '#$00FA'ltima hora: %d.', [LCount]) +
    Pick(LCount >= 5, ' Todos foram recusados. Se a assinatura secreta foi trocada no Mercado Pago, atualize-a em Integra'#$00E7#$00F5'es.', ''));
end;

procedure CheckEmails;
var
  LCount: Integer;
begin
  LCount := CountOf('SELECT CAST(count(*) AS text) FROM email_outbox WHERE status = ''failed'' AND kind <> ''monitor_alert'' ' +
    'AND created_at BETWEEN now() - interval ''24 hours'' AND now() + interval ''1 minute''', nil);
  RecordCheck('panel', AREA_BILLING, 'panel.emails', 'E-mails aos clientes', Pick(LCount > 0, ST_WARN, ST_OK), IntToStr(LCount),
    Pick(LCount > 0, Format('E-mails que n'#$00E3'o sa'#$00ED'ram nas '#$00FA'ltimas 24 horas: %d.', [LCount]), 'Todos os e-mails das '#$00FA'ltimas 24 horas sa'#$00ED'ram.'));
end;

function SchedulerOn: Boolean;
begin
  Result := BillingAvailable and GCfg.GetBoolean('scheduler.enabled', True);
end;

procedure CheckLicenses;
var
  LCount: Integer;
begin
  { com o agendador desligado nada e entregue sozinho: so conta o que foi recusado de vez }
  LCount := CountOf('SELECT CAST(count(*) AS text) FROM license_outbox WHERE ' +
    '(status = ''failed'' AND created_at BETWEEN now() - interval ''24 hours'' AND now() + interval ''1 minute'') ' +
    'OR (status = ''pending'' AND CAST(:on AS boolean) AND created_at < now() - interval ''1 hour'')',
    [PTxt('on', LowerCase(BoolToStr(SchedulerOn, True)))]);
  RecordCheck('panel', AREA_BILLING, 'panel.licenses', 'Planos entregues ao Tramo', Pick(LCount > 0, ST_CRIT, ST_OK), IntToStr(LCount),
    Pick(LCount > 0, Format('Mudan'#$00E7'as de plano que n'#$00E3'o chegaram ao aplicativo: %d. O cliente pode ter pago e continuar no plano anterior.', [LCount]),
    'Todas as mudan'#$00E7'as de plano chegaram ao aplicativo.'));
end;

procedure CheckScheduler;
var
  LRow: TFwkRow;
  LMinutes: Integer;
  LErrors: string;
begin
  if not SchedulerOn then
  begin
    RecordCheck('panel', AREA_BILLING, 'panel.scheduler', 'Rotina da cobran'#$00E7'a', ST_UNKNOWN, '', 'A cobran'#$00E7'a est'#$00E1' desligada neste ambiente.');
    Exit;
  end;
  LMinutes := -1;
  LErrors := '';
  if GDb.QueryOne('SELECT CAST(CAST(floor(extract(epoch FROM now() - started_at) / 60) AS bigint) AS text) AS minutes, ' +
    'COALESCE(jsonb_extract_path_text(summary, ''errors'', ''0''), '''') AS first_error ' +
    'FROM scheduler_runs WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1', nil, LRow) then
    try
      LMinutes := StrToIntDef(VarText(LRow['minutes']), 0);
      LErrors := VarText(LRow['first_error']);
    finally
      LRow.Free;
    end;
  if (LMinutes < 0) or (LMinutes >= REPORT_LATE_MIN) then
  begin
    if JustStarted then
      RecordCheck('panel', AREA_BILLING, 'panel.scheduler', 'Rotina da cobran'#$00E7'a', ST_UNKNOWN, '', 'O programa acabou de iniciar; aguardando a primeira rodada.')
    else
      RecordCheck('panel', AREA_BILLING, 'panel.scheduler', 'Rotina da cobran'#$00E7'a', ST_CRIT, IntToStr(LMinutes),
        'A rotina que renova, cobra e entrega os planos est'#$00E1' parada. Reinicie a API do painel.');
  end
  else if LErrors <> '' then
    RecordCheck('panel', AREA_BILLING, 'panel.scheduler', 'Rotina da cobran'#$00E7'a', ST_WARN, 'erro', 'Uma etapa falhou: ' + LErrors, 2)
  else
    RecordCheck('panel', AREA_BILLING, 'panel.scheduler', 'Rotina da cobran'#$00E7'a', ST_OK, '', 'Rodando normalmente.');
end;

procedure CheckBackup;
var
  LFailed, LLate: string;
begin
  LFailed := QueryScalar('SELECT string_agg(i.item, '', '' ORDER BY i.item) FROM backup_items i WHERE i.enabled AND ' +
    '(SELECT r.status FROM backup_runs r WHERE r.item = i.item ORDER BY r.started_at DESC, r.id DESC LIMIT 1) = ''failed''', nil);
  LLate := '';
  { a copia diaria so e agendada em producao; na homologacao ela sai a cada publicacao }
  if IsProductionEnv then
    LLate := QueryScalar('SELECT string_agg(i.item, '', '' ORDER BY i.item) FROM backup_items i WHERE i.enabled AND NOT EXISTS ' +
      '(SELECT 1 FROM backup_runs r WHERE r.item = i.item AND r.status <> ''failed'' AND r.started_at > now() - ' +
      'CASE i.frequency WHEN ''weekly'' THEN interval ''8 days'' WHEN ''monthly'' THEN interval ''32 days'' ELSE interval ''36 hours'' END)', nil);
  LFailed := LFailed.Replace('database', 'banco de dados').Replace('files', 'arquivos dos clientes').Replace('redis', 'Redis');
  LLate := LLate.Replace('database', 'banco de dados').Replace('files', 'arquivos dos clientes').Replace('redis', 'Redis');
  if LFailed <> '' then
    RecordCheck('panel', AREA_SERVER, 'panel.backup', 'Backup', ST_CRIT, 'falhou', 'O '#$00FA'ltimo backup falhou: ' + LFailed + '.')
  else if LLate <> '' then
    RecordCheck('panel', AREA_SERVER, 'panel.backup', 'Backup', ST_CRIT, 'atrasado', 'Sem c'#$00F3'pia recente: ' + LLate + '.')
  else
    RecordCheck('panel', AREA_SERVER, 'panel.backup', 'Backup', ST_OK, '', 'Nenhuma falha no '#$00FA'ltimo backup de cada tipo.');
end;

procedure CheckServerReport;
var
  LMinutes: Integer;
begin
  LMinutes := StrToIntDef(QueryScalar('SELECT CAST(CAST(floor(extract(epoch FROM now() - last_report_at) / 60) AS bigint) AS text) ' +
    'FROM monitor_settings WHERE id = 1', nil), -1);
  if (LMinutes < 0) and (ServerEnvironment = 'dev') then
    RecordCheck('panel', AREA_SERVER, 'panel.report', 'Leitura do servidor', ST_UNKNOWN, '', 'S'#$00F3' existe na homologa'#$00E7#$00E3'o e na produ'#$00E7#$00E3'o.')
  else if (LMinutes >= 0) and (LMinutes < REPORT_LATE_MIN) then
    RecordCheck('panel', AREA_SERVER, 'panel.report', 'Leitura do servidor', ST_OK, IntToStr(LMinutes), 'Chegando a cada 3 minutos.')
  else if JustStarted then
    RecordCheck('panel', AREA_SERVER, 'panel.report', 'Leitura do servidor', ST_UNKNOWN, '', 'O programa acabou de iniciar; aguardando a primeira leitura.')
  else
    RecordCheck('panel', AREA_SERVER, 'panel.report', 'Leitura do servidor', ST_CRIT, IntToStr(LMinutes),
      'O servidor parou de enviar a leitura: disco, certificado e programas n'#$00E3'o est'#$00E3'o sendo conferidos. Publique a vers'#$00E3'o atual novamente ou confira o monitor.log.');
end;

function EventTitle(const AAction: string): string;
begin
  if (AAction = 'user.create') or (AAction = 'user_created') then
    Result := 'Usu'#$00E1'rio criado no painel'
  else if AAction = 'user.reset_password' then
    Result := 'Senha de usu'#$00E1'rio redefinida no painel'
  else if AAction = 'user.reset_two_factor' then
    Result := 'Confirma'#$00E7#$00E3'o em duas etapas de um usu'#$00E1'rio desligada por outra pessoa'
  else if AAction = 'two_factor.disable' then
    Result := 'Confirma'#$00E7#$00E3'o em duas etapas desligada'
  else if AAction = 'two_factor.policy' then
    Result := 'Regra da confirma'#$00E7#$00E3'o em duas etapas alterada'
  else if AAction = 'two_factor.recovery_used' then
    Result := 'C'#$00F3'digo de reserva usado no painel'
  else if AAction = 'user.reactivate' then
    Result := 'Usu'#$00E1'rio reativado no painel'
  else if AAction = 'integration.values' then
    Result := 'Credenciais de integra'#$00E7#$00E3'o alteradas'
  else if AAction = 'integration.reveal' then
    Result := 'Credencial de integra'#$00E7#$00E3'o exibida'
  else if AAction = 'integration.environment' then
    Result := 'Ambiente de integra'#$00E7#$00E3'o trocado'
  else if AAction = 'backup.destination' then
    Result := 'Destino de backup alterado'
  else if AAction = 'storage.config' then
    Result := 'Armazenamento dos arquivos alterado'
  else
    Result := AAction;
end;

{ Le a auditoria do ponto em que parou: entrada depois de muitas senhas erradas e as acoes sensiveis. }
procedure CheckAudit(const AConfig: TMonitorConfig);
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LLast, LUntil, LAction, LUser, LIp, LTarget: string;
  LFailures: Integer;
begin
  LLast := QueryScalar('SELECT CAST(last_audit_id AS text) FROM monitor_settings WHERE id = 1', nil);
  { os ultimos segundos ficam para a proxima: um registro de transacao ainda aberta teria id menor que o ja lido }
  LUntil := QueryScalar('SELECT CAST(max(id) AS text) FROM admin_audit WHERE id > CAST(:l AS bigint) AND at < now() - interval ''3 seconds''',
    [PTxt('l', LLast)]);
  if LUntil = '' then
    Exit;
  LRows := GDb.Query('SELECT a.id, a.username, a.action, a.entity_id, a.ip, ' +
    'jsonb_extract_path_text(a.detail, ''until'') AS until, COALESCE(jsonb_extract_path_text(a.detail, ''username''), jsonb_extract_path_text(a.detail, ''name''), a.entity_id) AS target, ' +
    'CASE WHEN a.action = ''login'' THEN (SELECT count(*) FROM admin_audit f WHERE f.action IN (''login_failed'', ''two_factor_failed'') AND f.username = a.username ' +
    'AND f.at BETWEEN a.at - interval ''15 minutes'' AND a.at) ELSE 0 END AS failures ' +
    'FROM admin_audit a WHERE a.id > CAST(:l AS bigint) AND a.id <= CAST(:u AS bigint) AND a.action IN (''login'', ''user.create'', ' +
    '''user_created'', ''user.reset_password'', ''user.reactivate'', ''integration.values'', ''integration.reveal'', ' +
    '''integration.environment'', ''backup.destination'', ''storage.config'', ''user.reset_two_factor'', ''two_factor.disable'', ' +
    '''two_factor.policy'', ''two_factor.recovery_used'', ''two_factor_throttled'', ''login_blocked'') ORDER BY a.id', [PTxt('l', LLast), PTxt('u', LUntil)]);
  try
    for LRow in LRows do
    begin
      LAction := VarText(LRow['action']);
      LUser := VarText(LRow['username']);
      LIp := VarText(LRow['ip']);
      LTarget := VarText(LRow['target']);
      LFailures := StrToIntDef(VarText(LRow['failures']), 0);
      if LAction = 'login' then
      begin
        if LFailures >= 5 then
          RecordEvent('event.login', ST_CRIT, 'Entrada no painel depois de v'#$00E1'rias tentativas erradas',
            Format('%s entrou depois de %d tentativas erradas, do endere'#$00E7'o %s. Confirme com a pessoa; se n'#$00E3'o foi ela, redefina a senha em Usu'#$00E1'rios.',
            [LUser, LFailures, LIp]));
      end
      else if LAction = 'login_blocked' then
        RecordEvent('event.login_blocked', ST_WARN, 'Endere'#$00E7'o bloqueado por senhas erradas',
          Format('O endere'#$00E7'o %s insistiu em entrar no painel e foi bloqueado sozinho at'#$00E9' %s. Se for algu'#$00E9'm da equipe, libere em Monitor e alertas.',
          [LIp, StringReplace(VarText(LRow['until']), 'as', #$00E0's', [])]))
      else if LAction = 'two_factor_throttled' then
      begin
        { a tentativa continua gerando registros: um aviso por hora basta }
        if QueryScalar('SELECT ''1'' FROM monitor_alerts WHERE key = ''event.two_factor'' AND opened_at > now() - interval ''1 hour'' LIMIT 1', nil) = '' then
          RecordEvent('event.two_factor', ST_CRIT, 'Algu'#$00E9'm acertou a senha e errou o c'#$00F3'digo do celular',
            Format('A senha de %s foi aceita e o c'#$00F3'digo foi errado v'#$00E1'rias vezes, do endere'#$00E7'o %s. Se n'#$00E3'o foi a pessoa, a senha vazou: troque-a agora.',
            [LUser, LIp]));
      end
      else if AConfig.NotifyActions then
        RecordEvent('event.' + LAction, ST_WARN, EventTitle(LAction),
          Pick(LTarget <> '', LTarget + '. ', '') + 'Por ' + Pick(LUser = '-', 'linha de comando no servidor', LUser) +
          Pick((LIp <> '') and (LIp <> 'cli'), ', do endere'#$00E7'o ' + LIp, '') + '.');
    end;
  finally
    LRows.Free;
  end;
  GDb.Execute('UPDATE monitor_settings SET last_audit_id = CAST(:u AS bigint) WHERE id = 1', [PTxt('u', LUntil)]);
end;

{ ---- o aviso por e-mail ---- }

function EnvironmentName: string;
var
  LEnv: string;
begin
  LEnv := ServerEnvironment;
  if LEnv = 'prd' then
    Result := 'Produ'#$00E7#$00E3'o'
  else if LEnv = 'hml' then
    Result := 'Homologa'#$00E7#$00E3'o'
  else
    Result := 'Desenvolvimento';
end;

{ Monta e envia. '' = saiu; senao, o motivo. O que sai fica registrado com os demais e-mails. }
function SendMonitorEmail(const ATo, ASummary, AProblems, AResolved: string): string;
var
  LData: TJSONObject;
  LSubject, LHtml: string;
begin
  Result := '';
  LData := TJSONObject.Create;
  try
    LData.AddPair('environment', EnvironmentName);
    LData.AddPair('summary', ASummary);
    LData.AddPair('problems', AProblems);
    LData.AddPair('resolved', AResolved);
    if not RenderEmail('monitor_alert', LData, 0, False, '', '', LSubject, LHtml) then
      Exit('Falta o modelo do e-mail de alerta.');
    LHtml := StringReplace(LHtml, LINE_MARK, '<br><br>', [rfReplaceAll]);
    try
      Mailer.Send('monitor_alert', ATo, LSubject, LHtml);
    except
      on E: Exception do
        Exit(Copy(E.Message, 1, 300));
    end;
    GDb.Execute('INSERT INTO email_outbox (kind, to_email, data, status, attempts, created_at, sent_at, subject, html) ' +
      'VALUES (''monitor_alert'', :t, CAST(:d AS jsonb), ''sent'', 1, now(), now(), :s, :h)',
      [PTxt('t', ATo), PTxt('d', LData.ToJSON), PTxt('s', LSubject), PTxt('h', LHtml)]);
  finally
    LData.Free;
  end;
end;

procedure NotifyAlerts(const AConfig: TMonitorConfig);
const
  MAX_LINES = 30;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LProblems, LResolved, LSummary, LError: string;
  LNew, LClosed: TArray<string>;
  LId: string;
begin
  if (not AConfig.Enabled) or (AConfig.AlertEmail = '') then
    Exit;
  { o ultimo envio falhou: espera 10 minutos antes de insistir }
  if QueryScalar('SELECT ''1'' FROM monitor_settings WHERE id = 1 AND last_error <> '''' AND last_try_at > now() - interval ''10 minutes''', nil) = '1' then
    Exit;
  LNew := nil;
  LClosed := nil;
  LProblems := '';
  LResolved := '';
  LSummary := '';
  LRows := GDb.Query('SELECT id, severity, title, detail FROM monitor_alerts WHERE ' +
    '((is_event AND notified_at IS NULL AND opened_at > now() - interval ''1 day'') OR (NOT is_event AND closed_at IS NULL ' +
    'AND ack_at IS NULL AND (notified_at IS NULL OR (severity = ''critical'' AND (notified_severity <> ''critical'' ' +
    'OR notified_at <= now() - CAST(:h AS integer) * interval ''1 hour''))))) ' +
    'AND (severity = ''critical'' OR :m = ''warning'') ORDER BY CASE severity WHEN ''critical'' THEN 1 ELSE 2 END, id',
    [PNum('h', AConfig.RepeatHours), PTxt('m', AConfig.MinSeverity)]);
  try
    for LRow in LRows do
    begin
      LNew := LNew + [VarText(LRow['id'])];
      if LSummary = '' then
        LSummary := VarText(LRow['title']);
      if Length(LNew) <= MAX_LINES then
        LProblems := LProblems + Pick(LProblems <> '', LINE_MARK, '') +
          Pick(VarText(LRow['severity']) = ST_CRIT, '[Cr'#$00ED'tico] ', '[Aten'#$00E7#$00E3'o] ') + VarText(LRow['title']) + ': ' + VarText(LRow['detail']);
    end;
  finally
    LRows.Free;
  end;
  if Length(LNew) > MAX_LINES then
    LProblems := LProblems + LINE_MARK + Format('E mais %d no painel.', [Length(LNew) - MAX_LINES]);
  LRows := GDb.Query('SELECT id, title FROM monitor_alerts WHERE NOT is_event AND closed_at IS NOT NULL AND notified_at IS NOT NULL ' +
    'AND resolved_notified_at IS NULL ORDER BY id', nil);
  try
    for LRow in LRows do
    begin
      LClosed := LClosed + [VarText(LRow['id'])];
      if Length(LClosed) <= MAX_LINES then
        LResolved := LResolved + Pick(LResolved <> '', LINE_MARK, '') + VarText(LRow['title']);
    end;
    if (LSummary = '') and (Length(LClosed) = 1) then
      LSummary := LResolved + ' voltou ao normal'
    else if (LSummary = '') and (Length(LClosed) > 1) then
      LSummary := Format('%d itens voltaram ao normal', [Length(LClosed)])
    else if Length(LNew) > 1 then
      LSummary := Format('%s e mais %d', [LSummary, Length(LNew) - 1]);
  finally
    LRows.Free;
  end;
  if (Length(LNew) = 0) and (Length(LClosed) = 0) then
    Exit;

  LError := SendMonitorEmail(AConfig.AlertEmail, LSummary, LProblems, LResolved);
  GDb.Execute('UPDATE monitor_settings SET last_try_at = now(), last_error = :e, ' +
    'last_sent_at = CASE WHEN :e2 = '''' THEN now() ELSE last_sent_at END WHERE id = 1', [PTxt('e', LError), PTxt('e2', LError)]);
  if LError <> '' then
  begin
    if GLog <> nil then
      GLog.Warn('Monitor: o e-mail de alerta nao saiu');
    Exit;
  end;
  for LId in LNew do
    GDb.Execute('UPDATE monitor_alerts SET notified_at = now(), notified_severity = severity WHERE id = CAST(:i AS bigint)', [PTxt('i', LId)]);
  for LId in LClosed do
    GDb.Execute('UPDATE monitor_alerts SET resolved_notified_at = now() WHERE id = CAST(:i AS bigint)', [PTxt('i', LId)]);
end;

{ ---- a rodada ---- }

function RunMonitor: Boolean;
var
  LGotLock: Boolean;
begin
  LGotLock := False;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LConfig: TMonitorConfig;

      { um item que falha nao impede os outros }
      procedure Step(const AName: string; const AProc: TProc);
      begin
        try
          AProc();
        except
          on E: Exception do
            if GLog <> nil then
              GLog.Error('Falha no monitor: ' + AName, E);
        end;
      end;

    begin
      LGotLock := QueryScalar('SELECT CAST(pg_try_advisory_xact_lock(CAST(:k AS bigint)) AS text)', [PNum('k', ADVISORY_KEY)], ATx) = 'true';
      if not LGotLock then
        Exit;
      LConfig := LoadConfig;
      Step('logins', procedure begin CheckPanelLogins(LConfig); end);
      Step('webhooks', procedure begin CheckWebhooks; end);
      Step('emails', procedure begin CheckEmails; end);
      Step('licencas', procedure begin CheckLicenses; end);
      Step('agendador', procedure begin CheckScheduler; end);
      Step('backup', procedure begin CheckBackup; end);
      Step('servidor', procedure begin CheckServerReport; end);
      Step('auditoria', procedure begin CheckAudit(LConfig); end);
      Step('aviso', procedure begin NotifyAlerts(LConfig); end);
      Step('limpeza', procedure
        begin
          GDb.Execute('DELETE FROM monitor_alerts WHERE closed_at < now() - interval ''180 days''', nil);
          GDb.Execute('UPDATE monitor_settings SET last_run_at = now() WHERE id = 1', nil);
        end);
    end);
  Result := LGotLock;
end;

{ ---- o painel ---- }

function MonitorSummaryJson: string;
begin
  Result := QueryJsonText('SELECT CAST(json_build_object(''open'', count(*), ''critical'', count(*) FILTER (WHERE severity = ''critical'')) AS text) AS j ' +
    'FROM monitor_alerts WHERE closed_at IS NULL', nil);
end;

function MonitorPageJson: string;
const
  ALERT = 'CAST(json_build_object(''id'', id, ''key'', key, ''event'', is_event, ''severity'', severity, ''title'', title, ''detail'', detail, ';
var
  LSettings, LChecks, LOpen, LHistory, LTimes: string;
begin
  LTimes := '''opened_at'', ' + SqlIso('opened_at') + ', ''closed_at'', ' + SqlIso('closed_at') + ', ''notified_at'', ' + SqlIso('notified_at') +
    ', ''ack_at'', ' + SqlIso('ack_at') + ', ''ack_by'', ack_by) AS text) AS j ';
  LSettings := QueryJsonText('SELECT CAST(json_build_object(''enabled'', enabled, ''alert_email'', alert_email, ''min_severity'', min_severity, ' +
    '''repeat_hours'', repeat_hours, ''notify_actions'', notify_actions, ''disk_percent'', disk_percent, ''cert_days'', cert_days, ' +
    '''login_failures'', login_failures, ''login_block'', login_block, ''login_block_after'', login_block_after, ' +
    '''login_block_hours'', login_block_hours, ''last_report_at'', ' + SqlIso('last_report_at') + ', ''last_run_at'', ' + SqlIso('last_run_at') +
    ', ''last_sent_at'', ' + SqlIso('last_sent_at') + ', ''last_error'', last_error) AS text) AS j FROM monitor_settings WHERE id = 1', nil);
  LChecks := QueryJsonRows('SELECT CAST(json_build_object(''key'', key, ''area'', area, ''title'', title, ''status'', status, ''value'', value, ' +
    '''message'', message, ''since'', ' + SqlIso('since') + ', ''checked_at'', ' + SqlIso('checked_at') + ') AS text) AS j ' +
    'FROM monitor_checks ORDER BY CASE status WHEN ''critical'' THEN 1 WHEN ''warning'' THEN 2 WHEN ''ok'' THEN 3 ELSE 4 END, title', nil);
  LOpen := QueryJsonRows('SELECT ' + ALERT + LTimes + 'FROM monitor_alerts WHERE closed_at IS NULL ' +
    'ORDER BY CASE severity WHEN ''critical'' THEN 1 ELSE 2 END, opened_at DESC, id DESC', nil);
  LHistory := QueryJsonRows('SELECT ' + ALERT + LTimes + 'FROM monitor_alerts WHERE closed_at IS NOT NULL ' +
    'ORDER BY opened_at DESC, id DESC LIMIT 100', nil);
  Result := '{"settings":' + LSettings + ',"checks":' + LChecks + ',"open":' + LOpen + ',"history":' + LHistory + ',"blocks":' + LoginBlocksJson +
    ',"email_real":' + LowerCase(BoolToStr(EmailReady, True)) + ',"environment":' + JsonQuote(ServerEnvironment) + '}';
end;

procedure SaveMonitorSettings(const ABody: TJSONObject; const AUser, AIp: string);
var
  LEmail, LMin: string;
  LRepeat, LDisk, LDiskMin, LCert, LLogin: Int64;

  function Flag(const AName, ALabel: string): string;
  begin
    if not (JVal(ABody, AName) is TJSONBool) then
      Fail(ALabel + ': informe se est'#$00E1' ligado.');
    Result := LowerCase(BoolToStr(TJSONBool(JVal(ABody, AName)).AsBoolean, True));
  end;

  function Int(const AName, ALabel: string; const AMin, AMax: Int64): Int64;
  begin
    if not JIntOf(JVal(ABody, AName), Result) or (Result < AMin) or (Result > AMax) then
      Fail(Format('%s: informe um n'#$00FA'mero de %d a %d.', [ALabel, AMin, AMax]));
  end;

var
  LEnabled, LActions, LBlock: string;
  LBlockAfter, LBlockHours: Int64;
begin
  LEmail := Trim(JStr(ABody, 'alert_email'));
  if (LEmail <> '') and not IsValidEmail(LEmail) then
    Fail('O e-mail de aviso n'#$00E3'o parece um e-mail.');
  LMin := JStr(ABody, 'min_severity');
  if (LMin <> ST_WARN) and (LMin <> ST_CRIT) then
    Fail('Escolha quais alertas v'#$00E3'o por e-mail: todos ou s'#$00F3' os cr'#$00ED'ticos.');
  LEnabled := Flag('enabled', 'Avisos por e-mail');
  LActions := Flag('notify_actions', 'A'#$00E7#$00F5'es sens'#$00ED'veis');
  LRepeat := Int('repeat_hours', 'Lembrar a cada', 1, 168);
  { fora da producao o limite pode ser baixo, para provocar o alerta num teste }
  LDiskMin := 1;
  if IsProductionEnv then
    LDiskMin := 50;
  LDisk := Int('disk_percent', 'Disco em uso', LDiskMin, 95);
  LCert := Int('cert_days', 'Dias do certificado', 3, 60);
  LLogin := Int('login_failures', 'Senhas erradas', 5, 500);
  LBlock := Flag('login_block', 'Bloqueio autom'#$00E1'tico');
  LBlockAfter := Int('login_block_after', 'Bloquear depois de', 5, 500);
  LBlockHours := Int('login_block_hours', 'Bloquear por', 1, 720);
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      { endereco ou envio mudou: a proxima rodada ja tenta, sem esperar os 10 minutos }
      GDb.Execute('UPDATE monitor_settings SET enabled = CAST(:e AS boolean), alert_email = :m, min_severity = :s, ' +
        'repeat_hours = CAST(:r AS integer), notify_actions = CAST(:a AS boolean), disk_percent = CAST(:d AS integer), ' +
        'cert_days = CAST(:c AS integer), login_failures = CAST(:l AS integer), login_block = CAST(:b AS boolean), ' +
        'login_block_after = CAST(:ba AS integer), login_block_hours = CAST(:bh AS integer), updated_at = now(), updated_by = :u, last_error = '''' WHERE id = 1',
        [PTxt('e', LEnabled), PTxt('m', LEmail), PTxt('s', LMin), PNum('r', LRepeat), PTxt('a', LActions), PNum('d', LDisk),
         PNum('c', LCert), PNum('l', LLogin), PTxt('b', LBlock), PNum('ba', LBlockAfter), PNum('bh', LBlockHours), PTxt('u', AUser)], ATx);
      AuditAdd(ATx, AUser, 'monitor.settings', 'monitor_settings', '', AIp, '{"enabled":' + LEnabled + ',"alert_email":' + JsonQuote(LEmail) +
        ',"min_severity":' + JsonQuote(LMin) + ',"repeat_hours":' + IntToStr(LRepeat) + ',"notify_actions":' + LActions +
        ',"disk_percent":' + IntToStr(LDisk) + ',"cert_days":' + IntToStr(LCert) + ',"login_failures":' + IntToStr(LLogin) +
        ',"login_block":' + LBlock + ',"login_block_after":' + IntToStr(LBlockAfter) + ',"login_block_hours":' + IntToStr(LBlockHours) + '}');
    end);
end;

procedure AckMonitorAlert(const AId: Int64; const AUser, AIp: string);
begin
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LKey: string;
    begin
      LKey := QueryScalar('UPDATE monitor_alerts SET ack_at = COALESCE(ack_at, now()), ack_by = COALESCE(ack_by, :u) ' +
        'WHERE id = CAST(:i AS bigint) AND closed_at IS NULL RETURNING key', [PTxt('u', AUser), PNum('i', AId)], ATx);
      if LKey = '' then
        raise EAdminHttp.Create(404, 'MONITOR-ALERT-NOT-FOUND', 'Esse alerta n'#$00E3'o est'#$00E1' mais aberto.');
      AuditAdd(ATx, AUser, 'monitor.ack', 'monitor_alerts', IntToStr(AId), AIp, '{"key":' + JsonQuote(LKey) + '}');
    end);
end;

procedure SendMonitorTest(const AUser, AIp: string);
var
  LEmail, LError: string;
begin
  LEmail := LoadConfig.AlertEmail;
  if LEmail = '' then
    Fail('Grave antes o e-mail de aviso.');
  LError := SendMonitorEmail(LEmail, 'teste do monitor', 'Este '#$00E9' um teste. Nenhum problema foi encontrado: se voc'#$00EA' recebeu esta mensagem, os alertas chegam.', '');
  AuditAdd(nil, AUser, 'monitor.test', 'monitor_settings', '', AIp, '{"sent":' + LowerCase(BoolToStr(LError = '', True)) + '}');
  if LError <> '' then
    raise EAdminHttp.Create(502, 'MONITOR-EMAIL', LError);
end;

{ ---- o fio ---- }

constructor TMonitorThread.Create(const AIntervalSec: Integer);
begin
  inherited Create(False);
  FIntervalSec := AIntervalSec;
  FreeOnTerminate := False;
end;

procedure TMonitorThread.Execute;
var
  LWaited: Integer;
begin
  while not Terminated do
  begin
    LWaited := 0;
    while (not Terminated) and (LWaited < FIntervalSec * 10) do
    begin
      Sleep(100);
      Inc(LWaited);
    end;
    if Terminated then
      Break;
    try
      RunMonitor;
    except
      on E: Exception do
        if GLog <> nil then
          GLog.Error('Falha no monitor', E);
    end;
  end;
end;

procedure StartMonitorThread;
var
  LInterval: Integer;
begin
  GStartedAt := RealNowUtc;
  if (GThread <> nil) or not GCfg.GetBoolean('monitor.enabled', True) then
    Exit;
  LInterval := Round(GCfg.GetNumber('monitor.interval_seconds', 60));
  if LInterval < 5 then
    LInterval := 5;
  GThread := TMonitorThread.Create(LInterval);
end;

procedure StopMonitorThread;
begin
  if GThread = nil then
    Exit;
  GThread.Terminate;
  GThread.WaitFor;
  FreeAndNil(GThread);
end;

end.
