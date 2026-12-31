unit AdminTaxControllerU;

// Notas fiscais de servico no painel: o que esta por criar, o que esta criado no Bling e ainda nao foi a prefeitura, o que
// falhou. Enviar a prefeitura pelo painel nasce DESLIGADO (integracao Nota fiscal, campo manual_send): e emissao de verdade.

interface

uses
  System.JSON,
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/tax-invoices')]
  [MVCSwagAuthentication]
  TAdminTaxController = class(TAdminBaseController)
  private
    procedure RenderNote(const AId: Int64);
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Notas fiscais', 'As notas de servi'#$00E7'o e quantas h'#$00E1' em cada situa'#$00E7''#$00E3'o (stage): to_create, to_send (criada no Bling, falta a prefeitura), sent, failed, review, canceled.', 'listTaxInvoices')]
    [MVCSwagParam(plQuery, 'stage', 'S'#$00F3' uma situa'#$00E7''#$00E3'o', ptString, False)]
    [MVCSwagParam(plQuery, 'q', 'Nome do escrit'#$00F3'rio', ptString, False)]
    [MVCSwagResponses(200, 'data: counts, real, can_send, items')]
    procedure ListNotes;

    [MVCPath('/($id)/retry')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Notas fiscais', 'P'#$00F5'e de novo na fila a nota que falhou (ou adianta a que espera). O agendador cria em at'#$00E9' um minuto; a mesma nota nunca '#$00E9' criada duas vezes.', 'retryTaxInvoice')]
    [MVCSwagParam(plPath, 'id', 'A nota', ptInteger, True)]
    [MVCSwagResponses(200, 'A nota')]
    [MVCSwagResponses(409, 'Nada a tentar (TAX-STATE)', TAdminErrorResponse)]
    procedure Retry;

    [MVCPath('/($id)/external')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Notas fiscais', 'Registra que a nota que aguardava foi emitida direto no Bling: body { number }.', 'externalTaxInvoice')]
    [MVCSwagParam(plPath, 'id', 'A nota', ptInteger, True)]
    [MVCSwagResponses(200, 'A nota')]
    [MVCSwagResponses(409, 'N'#$00E3'o est'#$00E1' aguardando (TAX-STATE)', TAdminErrorResponse)]
    procedure RegisterExternal;

    [MVCPath('/($id)/refresh')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Notas fiscais', 'Pergunta ao Bling como a nota est'#$00E1' (enviada, cancelada, n'#$00FA'mero, links).', 'refreshTaxInvoice')]
    [MVCSwagParam(plPath, 'id', 'A nota', ptInteger, True)]
    [MVCSwagResponses(200, 'A nota')]
    [MVCSwagResponses(502, 'O Bling n'#$00E3'o respondeu (BLING-ERROR)', TAdminErrorResponse)]
    procedure Refresh;

    [MVCPath('/($id)/send')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Notas fiscais', 'Emiss'#$00E3'o de verdade: envia '#$00E0' prefeitura a nota criada no Bling. S'#$00F3' com o envio pelo painel ligado na integra'#$00E7''#$00E3'o Nota fiscal.', 'sendTaxInvoice')]
    [MVCSwagParam(plPath, 'id', 'A nota', ptInteger, True)]
    [MVCSwagResponses(200, 'A nota')]
    [MVCSwagResponses(409, 'Desligado ou nada a enviar (TAX-SEND-OFF, TAX-STATE)', TAdminErrorResponse)]
    [MVCSwagResponses(502, 'O Bling n'#$00E3'o respondeu ou recusou (BLING-ERROR)', TAdminErrorResponse)]
    procedure Send;
  end;

implementation

uses
  System.SysUtils,
  Fwk.Database,
  AdminAuthU,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminProviderU,
  AdminTaxU,
  AdminUtilU;

const
  STAGE_SQL = '(CASE WHEN t.status = ''pending'' AND t.awaiting_command THEN ''waiting'' WHEN t.status = ''pending'' THEN ''to_create'' WHEN t.status = ''issued'' AND NOT t.sent_to_city THEN ''to_send'' ' +
    'WHEN t.status = ''issued'' THEN ''sent'' ELSE t.status END)';

function NoteSql: string;
begin
  Result := 'SELECT CAST(jsonb_build_object(''id'', t.id, ''stage'', ' + STAGE_SQL + ', ''status'', t.status, ''sent_to_city'', t.sent_to_city, ' +
    '''office_name'', c.name, ''document'', c.document, ''amount_cents'', t.amount_cents, ''competence'', t.competence, ''number'', t.number, ' +
    '''external_id'', t.external_id, ''pdf_url'', t.pdf_url, ''attempts'', t.attempts, ''last_error'', t.last_error, ' +
    '''subscription_id'', i.subscription_id, ''paid_at'', ' + SqlIso('i.paid_at') + ', ''next_attempt_at'', ' + SqlIso('t.next_attempt_at') +
    ', ''issued_at'', ' + SqlIso('t.issued_at') + ', ''city_sent_at'', ' + SqlIso('t.city_sent_at') + ', ''checked_at'', ' + SqlIso('t.checked_at') +
    ', ''created_at'', ' + SqlIso('t.created_at') + ') AS text) AS j FROM tax_invoices t JOIN customers c ON c.id = t.customer_id ' +
    'JOIN invoices i ON i.id = t.invoice_id ';
end;

procedure RequireBilling;
begin
  if not BillingAvailable then
    raise EAdminHttp.Create(503, 'BILLING-OFF', Pt('A cobran\u00E7a n\u00E3o est\u00E1 ligada neste ambiente.'));
end;

{ O Bling de mentira nao emite nada: ali o botao vale sempre, para treinar. }
function CanSend: Boolean;
begin
  Result := (not IntegrationIsReal('nfse')) or (IntegrationValue('nfse', 'manual_send') = 'sim');
end;

function StatusOf(const AId: Int64): string;
begin
  Result := QueryScalar('SELECT ' + STAGE_SQL + ' AS v FROM tax_invoices t WHERE t.id = CAST(:i AS bigint)', [PNum('i', AId)]);
  if Result = '' then
    raise EAdminHttp.Create(404, 'NOT-FOUND', Pt('Nota n\u00E3o encontrada.'));
end;

procedure TAdminTaxController.RenderNote(const AId: Int64);
begin
  RenderDataText(200, QueryJsonText(NoteSql + 'WHERE t.id = CAST(:i AS bigint)', [PNum('i', AId)]));
end;

procedure TAdminTaxController.ListNotes;
var
  LStage, LQuery, LCounts, LItems: string;
begin
  try
    Authenticate;
    RequireBilling;
    LStage := CleanText(Context.Request.QueryStringParam('stage'), 20);
    LQuery := CleanText(Context.Request.QueryStringParam('q'), 60);
    LCounts := QueryJsonText('SELECT CAST(COALESCE(jsonb_object_agg(x.stage, x.n), jsonb_build_object()) AS text) AS j FROM (SELECT ' + STAGE_SQL +
      ' AS stage, count(*) AS n FROM tax_invoices t GROUP BY 1) x', []);
    LItems := QueryJsonRows(NoteSql + 'WHERE (:s = '''' OR ' + STAGE_SQL + ' = :s2) AND (:q = '''' OR strpos(lower(c.name), lower(:q2)) > 0) ' +
      'ORDER BY t.id DESC LIMIT 200', [PTxt('s', LStage), PTxt('s2', LStage), PTxt('q', LQuery), PTxt('q2', LQuery)]);
    RenderDataText(200, '{"counts":' + LCounts + ',"real":' + LowerCase(BoolToStr(IntegrationIsReal('nfse'), True)) + ',"can_send":' +
      LowerCase(BoolToStr(CanSend, True)) + ',"items":' + LItems + '}');
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminTaxController.Retry;
var
  LUser: TAdminUser;
  LId: Int64;
  LIp, LKind: string;
begin
  try
    LUser := Authenticate;
    RequireBilling;
    LId := PathId('id');
    LIp := ClientIp;
    if StatusOf(LId) = 'waiting' then
      LKind := 'tax.issue'
    else
      LKind := 'tax.retry';
    RunTx(
      procedure(const ATx: IFwkTransaction)
      begin
        if GDb.Execute('UPDATE tax_invoices SET status = ''pending'', awaiting_command = false, attempts = 0, last_error = '''', ' +
          'next_attempt_at = CAST(:n AS timestamptz) ' +
          'WHERE id = CAST(:i AS bigint) AND status IN (''failed'', ''pending'')', [PTxt('n', IsoUtcMs(BillingNowUtc)), PNum('i', LId)], ATx) = 0 then
          raise EAdminHttp.Create(409, 'TAX-STATE', Pt('Esta nota n\u00E3o est\u00E1 na fila nem falhou: n\u00E3o h\u00E1 o que tentar de novo.'));
        { a pendencia se fecha; a chave muda para outra falha poder abrir uma nova }
        GDb.Execute('UPDATE billing_exceptions SET status = ''resolved'', resolved_at = CAST(:n AS timestamptz), resolved_by = :u, ' +
          'resolution = :r, dedupe_key = dedupe_key || ''#'' || id WHERE status = ''open'' AND dedupe_key IN (:a, :b)',
          [PTxt('n', IsoUtcMs(BillingNowUtc)), PTxt('u', LUser.Username), PTxt('r', 'Nota posta de novo na fila'),
           PTxt('a', 'taxfail:' + IntToStr(LId)), PTxt('b', 'taxblock:' + IntToStr(LId))], ATx);
        { a pendencia ja resolvida a mao tambem solta a chave }
        GDb.Execute('UPDATE billing_exceptions SET dedupe_key = dedupe_key || ''#'' || id WHERE status = ''resolved'' AND dedupe_key IN (:a, :b)',
          [PTxt('a', 'taxfail:' + IntToStr(LId)), PTxt('b', 'taxblock:' + IntToStr(LId))], ATx);
        AuditAdd(ATx, LUser.Username, LKind, 'tax_invoice', IntToStr(LId), LIp, '');
      end);
    RenderNote(LId);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ A nota foi emitida por uma pessoa direto no Bling: aqui so se registra o numero. }
procedure TAdminTaxController.RegisterExternal;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LId: Int64;
  LNumber: string;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      RequireBilling;
      LId := PathId('id');
      LBody := ReadBodyOptional;
      LNumber := CleanText(JStr(LBody, 'number'), 40);
      if LNumber = '' then
        raise EAdminHttp.Create(422, 'VAL-NUMBER', Pt('Informe o n\u00FAmero da nota emitida no Bling.'));
      StatusOf(LId);
      { so a que aguarda o comando ou falhou antes de existir no Bling }
      if GDb.Execute('UPDATE tax_invoices SET status = ''issued'', awaiting_command = false, external_id = ''BLING-MANUAL'', number = :m, ' +
        'sent_to_city = true, issued_at = CAST(:n AS timestamptz), city_sent_at = CAST(:n2 AS timestamptz), last_error = '''' ' +
        'WHERE id = CAST(:i AS bigint) AND external_id = '''' AND ((status = ''pending'' AND awaiting_command) OR status = ''failed'')',
        [PTxt('m', LNumber), PTxt('n', IsoUtcMs(BillingNowUtc)), PTxt('n2', IsoUtcMs(BillingNowUtc)), PNum('i', LId)]) = 0 then
        raise EAdminHttp.Create(409, 'TAX-STATE', Pt('Esta nota n\u00E3o est\u00E1 aguardando emiss\u00E3o.'));
      AuditAdd(nil, LUser.Username, 'tax.external', 'tax_invoice', IntToStr(LId), ClientIp, '{}');
      RenderNote(LId);
    finally
      LBody.Free;
    end;
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminTaxController.Refresh;
var
  LId: Int64;
begin
  try
    Authenticate;
    RequireBilling;
    LId := PathId('id');
    StatusOf(LId);
    if (QueryScalar('SELECT external_id AS v FROM tax_invoices WHERE id = CAST(:i AS bigint)', [PNum('i', LId)]) = '') or
      (QueryScalar('SELECT external_id AS v FROM tax_invoices WHERE id = CAST(:i AS bigint)', [PNum('i', LId)]) = 'BLING-MANUAL') then
      raise EAdminHttp.Create(409, 'TAX-STATE', Pt('Esta nota ainda n\u00E3o foi criada no Bling.'));
    try
      RefreshTaxNote(LId, BillingNowUtc);
    except
      on E: EProviderError do
        raise EAdminHttp.Create(502, 'BLING-ERROR', E.Message);
    end;
    RenderNote(LId);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminTaxController.Send;
var
  LUser: TAdminUser;
  LId: Int64;
  LNow: string;
  LRow: TFwkRow;
  LExternal: string;
  LAmount: Int64;
begin
  try
    LUser := Authenticate;
    RequireBilling;
    LId := PathId('id');
    if not CanSend then
      raise EAdminHttp.Create(409, 'TAX-SEND-OFF', Pt('O envio \u00E0 prefeitura pelo painel est\u00E1 desligado. Ligue em Integra\u00E7\u00F5es, Nota fiscal, depois da resposta do contador.'));
    if StatusOf(LId) <> 'to_send' then
      raise EAdminHttp.Create(409, 'TAX-STATE', Pt('Esta nota n\u00E3o est\u00E1 esperando envio \u00E0 prefeitura.'));
    if IntegrationIsReal('nfse') and QueryScalar('SELECT external_id AS v FROM tax_invoices WHERE id = CAST(:i AS bigint)', [PNum('i', LId)]).StartsWith('SIM-') then
      raise EAdminHttp.Create(409, 'TAX-STATE', Pt('Esta nota \u00E9 de simula\u00E7\u00E3o: ela n\u00E3o existe no Bling.'));
    { reserva o envio: dois cliques, ou duas pessoas, nao enviam duas vezes }
    if not GDb.QueryOne('UPDATE tax_invoices SET sending_at = now() WHERE id = CAST(:i AS bigint) AND status = ''issued'' AND NOT sent_to_city ' +
      'AND external_id <> '''' AND (sending_at IS NULL OR sending_at < now() - interval ''10 minutes'') RETURNING external_id, amount_cents', [PNum('i', LId)], LRow) then
      raise EAdminHttp.Create(409, 'TAX-STATE', Pt('Esta nota j\u00E1 est\u00E1 sendo enviada. Use Conferir no Bling daqui a pouco.'));
    try
      LExternal := VarText(LRow['external_id']);
      LAmount := Int64(LRow['amount_cents']);
    finally
      LRow.Free;
    end;
    { antes do envio, para ficar o registro mesmo se a resposta se perder }
    AuditAdd(nil, LUser.Username, 'tax.send', 'tax_invoice', IntToStr(LId), ClientIp, '{"amount_cents":' + IntToStr(LAmount) + '}');
    try
      TaxGateway.SendNote(LExternal, LAmount);
    except
      on E: ETaxBlocked do
      begin
        GDb.Execute('UPDATE tax_invoices SET sending_at = NULL WHERE id = CAST(:i AS bigint)', [PNum('i', LId)]);
        raise EAdminHttp.Create(409, 'TAX-SEND-OFF', E.Message);
      end;
      { a reserva fica por 10 minutos: a prefeitura pode ter recebido e so a resposta ter se perdido }
      on E: EProviderError do
      begin
        GDb.Execute('UPDATE tax_invoices SET last_error = :e WHERE id = CAST(:i AS bigint)', [PTxt('e', Copy(E.Message, 1, 300)), PNum('i', LId)]);
        raise EAdminHttp.Create(502, 'BLING-ERROR', E.Message + Pt(' Use Conferir no Bling antes de enviar de novo (libera em 10 minutos).'));
      end;
    end;
    LNow := IsoUtcMs(BillingNowUtc);
    GDb.Execute('UPDATE tax_invoices SET sent_to_city = true, city_sent_at = CAST(:n AS timestamptz), sending_at = NULL, last_error = '''' WHERE id = CAST(:i AS bigint)',
      [PTxt('n', LNow), PNum('i', LId)]);
    { numero e PDF: se a prefeitura ainda nao respondeu, a conferencia diaria pega }
    try
      RefreshTaxNote(LId, BillingNowUtc);
    except
      on E: EProviderError do
        ;
    end;
    RenderNote(LId);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
