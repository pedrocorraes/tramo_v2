unit AdminSchedulerU;

// O agendador da cobranca. Uma rodada faz, em ordem, cada uma isolada das outras (uma etapa que falha vai para o log e
// para o resultado, e as demais seguem):
//   1 e-mails na fila            7 atraso: vencida -> past_due, suspensa (aviso de rescisao), encerrada
//   2 contratacoes sem pagar     8 cancelamentos que chegaram ao fim do periodo pago
//   3 cobrancas de renovacao     9 notas fiscais a emitir
//   4 links das cobrancas       10 conciliacao diaria com o provedor
//   5 lembretes de mudanca      11 entrega da fila de licencas ao Tramo
//   6 lembrete de vencimento    12 e-mails novos
// Roda sozinho a cada scheduler.interval_seconds (fio proprio) e, fora de producao, tambem sob demanda em qualquer data
// (POST /scheduler/run, junto do relogio simulado). Um trava no banco (advisory lock) impede duas rodadas ao mesmo tempo.

interface

uses
  System.SysUtils,
  System.JSON;

{ Uma rodada pelo relogio da cobranca (BillingNowUtc). ATrigger: timer | manual. Devolve false se outra rodada esta em curso.
  AResult e o resumo (quem chama libera). }
function RunScheduler(const ATrigger: string; out AResult: TJSONObject): Boolean;

{ O fio que roda a cada intervalo (so com a cobranca ligada e scheduler.enabled). }
procedure StartSchedulerThread;
procedure StopSchedulerThread;

implementation

uses
  System.Classes,
  System.DateUtils,
  System.StrUtils,
  Fwk.Database,
  AdminBillingU,
  AdminCalcU,
  AdminBlingU,
  AdminClockU,
  AdminCouponU,
  AdminDbU,
  AdminGlobalsU,
  AdminLicenseU,
  AdminNotifyU,
  AdminPaymentU,
  AdminPlanChangeU,
  AdminProviderU,
  AdminSettingsU,
  AdminTaxU,
  AdminUtilU;

const
  ADVISORY_KEY = 7340101;
  TAX_MAX_ATTEMPTS = 8;

type
  TStepFunc = reference to function: Integer;

{ ---- 2: contratacoes que ficaram sem pagar ---- }

function StepExpirePending(const ANow: TDateTime): Integer;
var
  LDays: Integer;
  LCount: Integer;
begin
  LDays := Integer(SettingInt('checkout_expire_days'));
  LCount := 0;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LRows: TFwkRowSet;
      LRow: TFwkRow;
    begin
      LRows := GDb.Query('UPDATE invoices SET status = ''canceled'' WHERE kind = ''first'' AND status = ''pending'' ' +
        'AND created_at + (CAST(:d AS integer) * interval ''1 day'') <= CAST(:n AS timestamptz) RETURNING subscription_id',
        [PNum('d', LDays), PTxt('n', IsoUtcMs(ANow))], ATx);
      try
        for LRow in LRows do
        begin
          GDb.Execute('UPDATE subscriptions SET status = ''canceled'', canceled_at = CAST(:n AS timestamptz), cancel_reason = ''checkout_expired'' ' +
            'WHERE id = CAST(:s AS bigint) AND status = ''pending''', [PTxt('n', IsoUtcMs(ANow)), PNum('s', Int64(LRow['subscription_id']))], ATx);
          AddSubscriptionEvent(ATx, Int64(LRow['subscription_id']), 'checkout_expired', '{}', ANow);
          { contratacao que nunca foi paga: o uso do cupom volta a valer }
          ReleaseCouponOf(ATx, Int64(LRow['subscription_id']), ANow);
          Inc(LCount);
        end;
      finally
        LRows.Free;
      end;
    end);
  Result := LCount;
end;

{ ---- 3: cobrancas de renovacao ---- }

{ O campo checkout.url dos e-mails de cobranca: a pagina de pagamento, que vale enquanto a cobranca estiver em aberto. }
function PayLinkField(const APublicId: string): string;
begin
  Result := ',"checkout":{"url":' + JsonQuote(RenewalPayUrl(APublicId)) + '}';
end;

{ Gera a cobranca da proxima renovacao de UMA assinatura (idempotente: o indice unico impede duas por periodo). }
function RenewalInvoiceFor(const ASubId: Int64; const ANow: TDateTime): Boolean;
var
  LCreated: Boolean;
begin
  LCreated := False;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LSub: TSubRow;
      LStart, LEnd: TDateTime;
      LVersion, LToVersion, LPrice, LInvoiceId, LDiscount, LCouponId, LCharge: Int64;
      LPublicId: string;
      LRows: TFwkRowSet;
    begin
      if not LoadSub(ATx, ASubId, True, LSub) then
        Exit;
      if (LSub.Status <> 'active') or LSub.CancelAtEnd or (not LSub.HasPeriod) then
        Exit;
      LStart := LSub.PeriodEnd;
      LEnd := NextPeriodEnd(LSub.AnchorDate, StepMonths(LSub.Cycle), LStart);
      LVersion := LSub.PlanVersionId;
      { o aviso da mudanca de plano ja saiu? entao a cobranca vem na versao nova, com o preco novo }
      if ChangeForRenewal(ATx, LSub.Id, LStart, ANow, LToVersion) then
        LVersion := LToVersion;
      LPrice := StrToInt64Def(QueryScalar('SELECT CAST(amount_cents AS text) FROM plan_version_prices WHERE version_id = CAST(:v AS bigint) ' +
        'AND cycle = :c', [PNum('v', LVersion), PTxt('c', LSub.Cycle)], ATx), 0);
      if LPrice <= 0 then
      begin
        RaiseBillingException('renewal_no_price', 'noprice:' + IntToStr(LSub.Id) + ':' + FormatIsoDate(LStart), LSub.CustomerId,
          LSub.Id, 0, '', '{"version_id":' + IntToStr(LVersion) + '}', ANow, ATx);
        Exit;
      end;
      { cupom: as cobrancas que ainda tem desconto (once, repeating N, forever) }
      LDiscount := NextCouponDiscount(ATx, LSub.Id, LPrice, LCouponId);
      LCharge := LPrice - LDiscount;
      LRows := GDb.Query('INSERT INTO invoices (subscription_id, customer_id, kind, plan_version_id, period_start, period_end, ' +
        'due_date, principal_cents, charge_mode, payment_method, installments, created_at, discount_cents, coupon_id) VALUES (' +
        'CAST(:s AS bigint), CAST(:c AS bigint), ''renewal'', CAST(:v AS bigint), CAST(:ps AS date), CAST(:pe AS date), ' +
        'CAST(:ps2 AS date), CAST(:pr AS bigint), :cm, :m, CAST(:i AS integer), CAST(:n AS timestamptz), CAST(:dc AS bigint), ' +
        'CAST(NULLIF(:cp, '''') AS bigint)) ' +
        'ON CONFLICT (subscription_id, period_start) WHERE kind = ''renewal'' AND status <> ''canceled'' DO NOTHING RETURNING id, CAST(public_id AS text) AS pid',
        [PNum('s', LSub.Id), PNum('c', LSub.CustomerId), PNum('v', LVersion), PTxt('ps', FormatIsoDate(LStart)),
         PTxt('pe', FormatIsoDate(LEnd)), PTxt('ps2', FormatIsoDate(LStart)), PNum('pr', LCharge), PTxt('cm', 'link'),
         PTxt('m', LSub.Method), PNum('i', LSub.Installments), PTxt('n', IsoUtcMs(ANow)), PNum('dc', LDiscount),
         PTxt('cp', IfThen(LCouponId <> 0, IntToStr(LCouponId), ''))], ATx);
      try
        if LRows.Count = 0 then
          Exit;
        LInvoiceId := Int64(LRows[0]['id']);
        LPublicId := VarText(LRows[0]['pid']);
      finally
        LRows.Free;
      end;
      if LCouponId <> 0 then
        ConsumeCouponCharge(ATx, LSub.Id);
      AddSubscriptionEvent(ATx, LSub.Id, 'renewal_invoice_created', '{"invoice_id":' + IntToStr(LInvoiceId) + ',"due_date":' +
        JsonQuote(FormatIsoDate(LStart)) + ',"amount_cents":' + IntToStr(LCharge) + ',"discount_cents":' + IntToStr(LDiscount) + '}', ANow);
      if LCharge = 0 then
        { o cupom cobriu a renovacao inteira: quitada agora, sem link, sem cartao e sem nota }
        SettleFreeInvoice(ATx, LInvoiceId, ANow)
      else
        { o link do e-mail abre a pagina em que o cliente escolhe a forma; o do Mercado Pago so nasce depois da escolha }
        QueueEmail(ATx, 'renewal_invoice', LSub.CustomerId, CustomerOwnerEmail(ATx, LSub.CustomerId),
          '{"invoice_id":' + JsonQuote(LPublicId) + ',"due_date":' + JsonQuote(FormatIsoDate(LStart)) + ',"amount_cents":' +
          IntToStr(LCharge) + PayLinkField(LPublicId) + CouponEmailFields(ATx, LInvoiceId) + '}',
          'renewal:' + IntToStr(LInvoiceId), ANow);
      LCreated := True;
    end);
  Result := LCreated;
end;

function StepRenewalInvoices(const ANow: TDateTime): Integer;
var
  LToday, LLimit: TDateTime;
  LIds: TFwkRowSet;
  LRow: TFwkRow;
begin
  Result := 0;
  LToday := UtcToBrtDate(ANow);
  LLimit := LToday + SettingInt('renewal_charge_days_before');
  LIds := GDb.Query('SELECT s.id FROM subscriptions s WHERE s.status = ''active'' AND NOT s.cancel_at_period_end ' +
    'AND s.period_end <= CAST(:l AS date) AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.subscription_id = s.id ' +
    'AND i.kind = ''renewal'' AND i.period_start = s.period_end AND i.status <> ''canceled'') ORDER BY s.id LIMIT 200',
    [PTxt('l', FormatIsoDate(LLimit))]);
  try
    for LRow in LIds do
      if RenewalInvoiceFor(Int64(LRow['id']), ANow) then
        Inc(Result);
  finally
    LIds.Free;
  end;
end;

{ ---- 6: lembrete no dia do vencimento ---- }

function StepDueReminders(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LCount: Integer;
  LId, LCustomerId: Int64;
begin
  LCount := 0;
  LRows := GDb.Query('SELECT i.id, i.customer_id, CAST(i.public_id AS text) AS public_id, CAST(i.due_date AS text) AS due FROM invoices i ' +
    'WHERE i.kind = ''renewal'' AND i.status IN (''pending'', ''overdue'') AND i.due_date <= CAST(:t AS date) ' +
    'AND NOT EXISTS (SELECT 1 FROM email_outbox e WHERE e.dedupe_key = ''due:'' || CAST(i.id AS text)) ORDER BY i.id LIMIT 200',
    [PTxt('t', FormatIsoDate(UtcToBrtDate(ANow)))]);
  try
    for LRow in LRows do
    begin
      LId := Int64(LRow['id']);
      LCustomerId := Int64(LRow['customer_id']);
      QueueEmail(nil, 'due_reminder', LCustomerId, CustomerOwnerEmail(nil, LCustomerId),
        '{"invoice_id":' + JsonQuote(VarText(LRow['public_id'])) + ',"due_date":' + JsonQuote(VarText(LRow['due'])) + PayLinkField(VarText(LRow['public_id'])) + '}',
        'due:' + IntToStr(LId), ANow);
      Inc(LCount);
    end;
  finally
    LRows.Free;
  end;
  Result := LCount;
end;

{ O link da primeira cobranca por e-mail: so o mais novo de cada uma, ainda valido e sem pagamento. O limite de um dia evita
  mandar link velho se o agendador ficou parado. A renovacao tem o e-mail dela. }
function StepPaymentLinks(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
begin
  Result := 0;
  LRows := GDb.Query('SELECT k.id, i.customer_id, CAST(jsonb_build_object(''invoice_id'', i.public_id, ''amount_cents'', k.amount_cents, ' +
    '''plan'', p.name, ''expires_on'', CAST(k.expires_at AT TIME ZONE ''America/Sao_Paulo'' AS date), ' +
    '''checkout'', jsonb_build_object(''url'', k.checkout_url)) AS text) AS data ' +
    'FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id JOIN subscriptions s ON s.id = i.subscription_id ' +
    'JOIN plans p ON p.id = s.plan_id WHERE i.kind = ''first'' AND i.status = ''pending'' AND k.checkout_url <> '''' ' +
    'AND k.expires_at > CAST(:n AS timestamptz) AND k.created_at > CAST(:n2 AS timestamptz) - interval ''1 day'' ' +
    'AND NOT EXISTS (SELECT 1 FROM invoice_checkouts k2 WHERE k2.invoice_id = k.invoice_id AND k2.id > k.id) ' +
    'AND NOT EXISTS (SELECT 1 FROM email_outbox e WHERE e.dedupe_key = ''paylink:'' || CAST(k.id AS text)) ORDER BY k.id LIMIT 200',
    [PTxt('n', IsoUtcMs(ANow)), PTxt('n2', IsoUtcMs(ANow))]);
  try
    for LRow in LRows do
    begin
      QueueEmail(nil, 'payment_link', Int64(LRow['customer_id']), CustomerOwnerEmail(nil, Int64(LRow['customer_id'])),
        VarText(LRow['data']), 'paylink:' + IntToStr(Int64(LRow['id'])), ANow);
      Inc(Result);
    end;
  finally
    LRows.Free;
  end;
end;

{ A nota emitida por e-mail, uma vez. Vale para os quatro caminhos (agendador, envio pelo painel, conferencia no Bling e
  registro a mao). Espera o numero, que a prefeitura pode demorar a dar; o endereco simulado nao vai ao cliente. }
function StepTaxEmails(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
begin
  Result := 0;
  LRows := GDb.Query('SELECT t.id, t.customer_id, CAST(jsonb_build_object(''invoice_id'', t.reference, ''number'', t.number, ' +
    '''amount_cents'', t.amount_cents, ''issued_on'', CAST(t.city_sent_at AT TIME ZONE ''America/Sao_Paulo'' AS date), ' +
    '''pdf_url'', CASE WHEN t.pdf_url LIKE ''https://%'' AND t.external_id NOT LIKE ''SIM-%'' THEN t.pdf_url ELSE '''' END) AS text) AS data ' +
    'FROM tax_invoices t WHERE t.status = ''issued'' AND t.sent_to_city AND t.number <> '''' ' +
    'AND t.city_sent_at > CAST(:n AS timestamptz) - interval ''7 days'' ' +
    'AND NOT EXISTS (SELECT 1 FROM email_outbox e WHERE e.dedupe_key = ''nfse:'' || CAST(t.id AS text)) ORDER BY t.id LIMIT 200',
    [PTxt('n', IsoUtcMs(ANow))]);
  try
    for LRow in LRows do
    begin
      QueueEmail(nil, 'tax_issued', Int64(LRow['customer_id']), CustomerOwnerEmail(nil, Int64(LRow['customer_id'])),
        VarText(LRow['data']), 'nfse:' + IntToStr(Int64(LRow['id'])), ANow);
      Inc(Result);
    end;
  finally
    LRows.Free;
  end;
end;

{ ---- 7: atraso ---- }

{ Atraso de UMA fatura: vencida -> past_due; 30 dias -> suspensa com aviso formal; passado o prazo de exportar -> encerrada. }
function OverdueFor(const ASubId, AInvoiceId: Int64; const ANow: TDateTime; const ARescission, AExport: Integer): Integer;
var
  LChanged: Integer;
begin
  LChanged := 0;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LSub: TSubRow;
      LInv: TInvRow;
      LLate: Integer;
      LOwner: string;
      LToday: TDateTime;
    begin
      LToday := UtcToBrtDate(ANow);
      if not LoadSub(ATx, ASubId, True, LSub) then
        Exit;
      if not LoadInvoice(ATx, AInvoiceId, True, LInv) then
        Exit;
      if ((LInv.Status <> 'pending') and (LInv.Status <> 'overdue')) or (LSub.Status = 'canceled') then
        Exit;
      LLate := Trunc(LToday) - Trunc(LInv.DueDate);
      LOwner := CustomerOwnerEmail(ATx, LSub.CustomerId);
      if LInv.Status = 'pending' then
      begin
        GDb.Execute('UPDATE invoices SET status = ''overdue'', overdue_notified_at = CAST(:n AS timestamptz) WHERE id = CAST(:i AS bigint)',
          [PTxt('n', IsoUtcMs(ANow)), PNum('i', LInv.Id)], ATx);
        QueueEmail(ATx, 'overdue_notice', LSub.CustomerId, LOwner, '{"invoice_id":' + JsonQuote(LInv.PublicId) + ',"due_date":' +
          JsonQuote(FormatIsoDate(LInv.DueDate)) + PayLinkField(LInv.PublicId) + '}', 'overdue:' + IntToStr(LInv.Id), ANow);
      end;
      if LSub.Status = 'active' then
      begin
        GDb.Execute('UPDATE subscriptions SET status = ''past_due'', past_due_since = CAST(:d AS date) WHERE id = CAST(:s AS bigint)',
          [PTxt('d', FormatIsoDate(LInv.DueDate)), PNum('s', LSub.Id)], ATx);
        AddSubscriptionEvent(ATx, LSub.Id, 'past_due', '{"invoice_id":' + IntToStr(LInv.Id) + '}', ANow);
        QueueLicenseEvent(ATx, LSub.Id, 'license.past_due', ANow);
        LSub.Status := 'past_due';
        Inc(LChanged);
      end;
      { 30 dias de atraso: aviso formal de rescisao e suspensao; comeca o prazo para exportar }
      if (LLate >= ARescission) and (LSub.Status = 'past_due') then
      begin
        GDb.Execute('UPDATE subscriptions SET status = ''suspended'', suspended_at = CAST(:n AS timestamptz), ' +
          'rescission_notice_at = CAST(:n2 AS timestamptz) WHERE id = CAST(:s AS bigint)',
          [PTxt('n', IsoUtcMs(ANow)), PTxt('n2', IsoUtcMs(ANow)), PNum('s', LSub.Id)], ATx);
        AddSubscriptionEvent(ATx, LSub.Id, 'suspended', '{"days_late":' + IntToStr(LLate) + '}', ANow);
        QueueLicenseEvent(ATx, LSub.Id, 'license.suspended', ANow);
        QueueEmail(ATx, 'rescission_notice', LSub.CustomerId, LOwner,
          '{"invoice_id":' + JsonQuote(LInv.PublicId) + ',"export_days":' + IntToStr(AExport) + PayLinkField(LInv.PublicId) + '}',
          'rescission:' + IntToStr(LSub.Id) + ':' + IntToStr(LInv.Id), ANow);
        LSub.Status := 'suspended';
        Inc(LChanged);
      end;
      { terminado o prazo de exportar: encerra (o dado so e apagado depois, com confirmacao de uma pessoa) }
      if (LSub.Status = 'suspended') and (LLate >= ARescission + AExport) then
      begin
        GDb.Execute('UPDATE subscriptions SET status = ''canceled'', canceled_at = CAST(:n AS timestamptz), cancel_reason = ''non_payment'' ' +
          'WHERE id = CAST(:s AS bigint)', [PTxt('n', IsoUtcMs(ANow)), PNum('s', LSub.Id)], ATx);
        AddSubscriptionEvent(ATx, LSub.Id, 'canceled', '{"kind":"non_payment","days_late":' + IntToStr(LLate) + '}', ANow);
        QueueLicenseEvent(ATx, LSub.Id, 'license.canceled', ANow);
        Inc(LChanged);
      end;
    end);
  Result := LChanged;
end;

function StepOverdue(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LRescission, LExport: Integer;
begin
  Result := 0;
  LRescission := Integer(SettingInt('rescission_days_late'));
  LExport := Integer(SettingInt('export_days'));
  LRows := GDb.Query('SELECT i.id, i.subscription_id FROM invoices i JOIN subscriptions s ON s.id = i.subscription_id ' +
    'WHERE i.kind <> ''first'' AND i.status IN (''pending'', ''overdue'') AND i.due_date < CAST(:t AS date) ' +
    'AND s.status IN (''active'', ''past_due'', ''suspended'') ORDER BY i.id LIMIT 500', [PTxt('t', FormatIsoDate(UtcToBrtDate(ANow)))]);
  try
    for LRow in LRows do
      Inc(Result, OverdueFor(Int64(LRow['subscription_id']), Int64(LRow['id']), ANow, LRescission, LExport));
  finally
    LRows.Free;
  end;
end;

{ ---- 8: cancelamentos que chegaram ao fim ---- }

function FinishCancellationFor(const ASubId: Int64; const ANow: TDateTime): Boolean;
var
  LDone: Boolean;
begin
  LDone := False;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LSub: TSubRow;
    begin
      if not LoadSub(ATx, ASubId, True, LSub) then
        Exit;
      if (not LSub.CancelAtEnd) or (LSub.Status = 'canceled') then
        Exit;
      GDb.Execute('UPDATE subscriptions SET status = ''canceled'', canceled_at = CAST(:n AS timestamptz), ' +
        'cancel_reason = CASE WHEN cancel_reason = '''' THEN ''customer'' ELSE cancel_reason END WHERE id = CAST(:s AS bigint)',
        [PTxt('n', IsoUtcMs(ANow)), PNum('s', LSub.Id)], ATx);
      AddSubscriptionEvent(ATx, LSub.Id, 'canceled', '{"kind":"period_end"}', ANow);
      { o fim do periodo pago: so agora o Tramo recebe o cancelamento }
      QueueLicenseEvent(ATx, LSub.Id, 'license.canceled', ANow);
      LDone := True;
    end);
  Result := LDone;
end;

function StepFinishCancellations(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
begin
  Result := 0;
  LRows := GDb.Query('SELECT id FROM subscriptions WHERE cancel_at_period_end AND status IN (''active'', ''past_due'', ''suspended'') ' +
    'AND period_end <= CAST(:t AS date) ORDER BY id LIMIT 200', [PTxt('t', FormatIsoDate(UtcToBrtDate(ANow)))]);
  try
    for LRow in LRows do
      if FinishCancellationFor(Int64(LRow['id']), ANow) then
        Inc(Result);
  finally
    LRows.Free;
  end;
end;

{ ---- 9: notas fiscais ---- }

function RetryMinutes(const AAttempts: Integer): Integer;
begin
  case AAttempts of
    1: Result := 5;
    2: Result := 30;
    3: Result := 120;
    4: Result := 360;
  else
    Result := 1440;
  end;
end;

function StepTaxInvoices(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LCount: Integer;
  LReq: TTaxRequest;
  LNote: TTaxNote;
  LFound: Boolean;
  LTaxId, LAttempts, LInvoiceId, LCustomerId: Int64;
  LError: string;
  LComp: TDateTime;
  LBlocked: Boolean;
begin
  LCount := 0;
  LRows := GDb.Query('SELECT t.id, t.invoice_id, t.customer_id, t.reference, t.amount_cents, t.attempts, ' +
    'CAST(t.competence AS text) AS competence, c.name, c.document, c.owner_email, c.phone, ' +
    'COALESCE(c.address ->> ''street'', '''') AS street, COALESCE(c.address ->> ''number'', '''') AS num, ' +
    'COALESCE(c.address ->> ''complement'', '''') AS compl, COALESCE(c.address ->> ''district'', '''') AS district, ' +
    'COALESCE(c.address ->> ''city'', '''') AS city, COALESCE(c.address ->> ''state'', '''') AS uf, ' +
    'COALESCE(c.address ->> ''zip'', '''') AS zip FROM tax_invoices t ' +
    'JOIN customers c ON c.id = t.customer_id WHERE t.status = ''pending'' AND NOT t.awaiting_command AND (t.next_attempt_at IS NULL OR ' +
    't.next_attempt_at <= CAST(:n AS timestamptz)) ORDER BY t.id LIMIT 100', [PTxt('n', IsoUtcMs(ANow))]);
  try
    for LRow in LRows do
    begin
      LTaxId := Int64(LRow['id']);
      LInvoiceId := Int64(LRow['invoice_id']);
      LCustomerId := Int64(LRow['customer_id']);
      LAttempts := Int64(LRow['attempts']) + 1;
      LReq.Reference := VarText(LRow['reference']);
      LReq.CustomerName := VarText(LRow['name']);
      LReq.Document := VarText(LRow['document']);
      LReq.Email := VarText(LRow['owner_email']);
      LReq.AmountCents := Int64(LRow['amount_cents']);
      if not ParseIsoDate(VarText(LRow['competence']), LComp) then
        LComp := UtcToBrtDate(ANow);
      LReq.Competence := LComp;
      LReq.Description := 'Assinatura Tramo';
      LReq.Street := VarText(LRow['street']);
      LReq.Number := VarText(LRow['num']);
      LReq.Complement := VarText(LRow['compl']);
      LReq.District := VarText(LRow['district']);
      LReq.City := VarText(LRow['city']);
      LReq.State := VarText(LRow['uf']);
      LReq.Zip := VarText(LRow['zip']);
      LReq.Phone := VarText(LRow['phone']);
      LBlocked := False;
      LError := '';
      try
        { a emissao pode ter dado certo e a resposta se perdido: antes de emitir, procura pela referencia }
        LFound := TaxGateway.FindByReference(LReq.Reference, LNote);
        if not LFound then
          LNote := TaxGateway.Emit(LReq);
      except
        on E: ETaxBlocked do
        begin
          LError := Copy(E.Message, 1, 300);
          LBlocked := True;
        end;
        on E: EProviderError do
          LError := Copy(E.Message, 1, 300);
      end;
      if LBlocked then
      begin
        { travada neste ambiente (valor acima do maximo, por exemplo): nao tenta de novo; vira pendencia }
        GDb.Execute('UPDATE tax_invoices SET status = ''failed'', attempts = CAST(:a AS integer), last_error = :e WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PTxt('e', LError), PNum('i', LTaxId)]);
        RaiseBillingException('tax_blocked', 'taxblock:' + IntToStr(LTaxId), LCustomerId, 0, LInvoiceId, '',
          '{"tax_invoice_id":' + IntToStr(LTaxId) + ',"error":' + JsonQuote(LError) + '}', ANow);
        Continue;
      end;
      if LError = '' then
      begin
        GDb.Execute('UPDATE tax_invoices SET status = ''issued'', external_id = :e, number = :n, series = :s, issued_at = CAST(:at AS timestamptz), ' +
          'pdf_url = :p, xml_url = :x, sent_to_city = CAST(:h AS boolean), city_sent_at = CASE WHEN CAST(:h2 AS boolean) THEN CAST(:cs AS timestamptz) END, attempts = CAST(:a AS integer), last_error = '''' WHERE id = CAST(:i AS bigint) AND status = ''pending''',
          [PTxt('e', LNote.Id), PTxt('n', LNote.Number), PTxt('s', LNote.Series), PTxt('at', IsoUtcMs(LNote.IssuedAt)),
           PTxt('p', LNote.PdfUrl), PTxt('x', LNote.XmlUrl),
           PTxt('h', LowerCase(BoolToStr(not LNote.Held, True))), PTxt('h2', LowerCase(BoolToStr(not LNote.Held, True))), PTxt('cs', IsoUtcMs(ANow)), PNum('a', LAttempts), PNum('i', LTaxId)]);
        Inc(LCount);
      end
      else if LAttempts >= TAX_MAX_ATTEMPTS then
      begin
        GDb.Execute('UPDATE tax_invoices SET status = ''failed'', attempts = CAST(:a AS integer), last_error = :e WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PTxt('e', LError), PNum('i', LTaxId)]);
        RaiseBillingException('tax_failed', 'taxfail:' + IntToStr(LTaxId), LCustomerId, 0, LInvoiceId, '',
          '{"tax_invoice_id":' + IntToStr(LTaxId) + ',"error":' + JsonQuote(LError) + '}', ANow);
      end
      else
        GDb.Execute('UPDATE tax_invoices SET attempts = CAST(:a AS integer), last_error = :e, next_attempt_at = CAST(:nx AS timestamptz) ' +
          'WHERE id = CAST(:i AS bigint)', [PNum('a', LAttempts), PTxt('e', LError),
          PTxt('nx', IsoUtcMs(ANow + RetryMinutes(Integer(LAttempts)) / 1440)), PNum('i', LTaxId)]);
    end;
  finally
    LRows.Free;
  end;
  Result := LCount;
end;

{ ---- 10: conciliacao, de tantas em tantas horas (configuracao reconcile_hours) ---- }

function StepReconcile(const ANow: TDateTime): Integer;
var
  LKey: string;
  LLast: TDateTime;
  LFailed: Integer;
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LPays: TArray<TGatewayPayment>;
  LPay: TGatewayPayment;
  LRes: TJSONObject;
  LCount: Integer;
begin
  Result := 0;
  LKey := 'reconcile_last_at';
  { LLast > ANow = o relogio de teste voltou: confere }
  if TryParseIsoInstant(QueryScalar('SELECT value FROM scheduler_state WHERE key = :k', [PTxt('k', LKey)]), LLast) and (LLast <= ANow) and
    ((ANow - LLast) * 1440 < SettingInt('reconcile_hours') * 60 - 0.5) then
    Exit;
  LFailed := 0;
  LCount := 0;
  LRows := GDb.Query('SELECT CAST(public_id AS text) AS public_id FROM invoices WHERE status IN (''pending'', ''overdue'') ' +
    'AND created_at > CAST(:n AS timestamptz) - interval ''60 days'' ORDER BY id LIMIT 500', [PTxt('n', IsoUtcMs(ANow))]);
  try
    for LRow in LRows do
    begin
      try
        LPays := PaymentGateway.FindByReference(VarText(LRow['public_id']));
        LFailed := 0;
      except
        on E: EProviderError do
        begin
          { tres falhas seguidas = o Mercado Pago esta fora do ar: para, em vez de prender o agendador; a proxima rodada confere }
          Inc(LFailed);
          if LFailed >= 3 then
            Break;
          Continue;
        end;
      end;
      for LPay in LPays do
        if LPay.Status = 'approved' then
        begin
          LRes := ProcessPayment(LPay, ANow);
          try
            if JStr(LRes, 'result') = 'applied' then
              Inc(LCount);
          finally
            LRes.Free;
          end;
        end;
    end;
  finally
    LRows.Free;
  end;
  GDb.Execute('INSERT INTO scheduler_state (key, value, updated_at) VALUES (:k, :v, now()) ' +
    'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()', [PTxt('k', LKey), PTxt('v', IsoUtcMs(ANow))]);
  Result := LCount;
end;

{ ---- a rodada ---- }

{ Todas as etapas, uma depois da outra. Uma que falha nao derruba as demais: entra em AErrors e a rodada segue. }
procedure RunSteps(const ANow: TDateTime; const ASummary: TJSONObject; const AErrors: TJSONArray);
var
  LDelivered: TOutboxStats;

  procedure Step(const AName: string; const AFunc: TStepFunc);
  var
    LCount: Integer;
  begin
    try
      LCount := AFunc();
      ASummary.AddPair(AName, TJSONNumber.Create(LCount));
    except
      on E: Exception do
      begin
        ASummary.AddPair(AName, TJSONNumber.Create(-1));
        AErrors.Add(AName + ': ' + Copy(E.ClassName + ': ' + PgMessage(E), 1, 300));
        if GLog <> nil then
          GLog.Error('Falha na etapa do agendador: ' + AName, E);
      end;
    end;
  end;

begin
  Step('emails', function: Integer begin Result := SendPendingEmails(ANow); end);
  Step('pending_expired', function: Integer begin Result := StepExpirePending(ANow); end);
  Step('payment_links', function: Integer begin Result := StepPaymentLinks(ANow); end);
  Step('renewal_invoices', function: Integer begin Result := StepRenewalInvoices(ANow); end);
  Step('change_reminders', function: Integer begin Result := QueueChangeReminders(ANow); end);
  Step('due_reminders', function: Integer begin Result := StepDueReminders(ANow); end);
  Step('overdue', function: Integer begin Result := StepOverdue(ANow); end);
  Step('cancellations_finished', function: Integer begin Result := StepFinishCancellations(ANow); end);
  Step('tax_invoices', function: Integer begin Result := StepTaxInvoices(ANow); end);
  Step('tax_checked', function: Integer begin Result := StepCheckNotes(ANow); end);
  Step('tax_emails', function: Integer begin Result := StepTaxEmails(ANow); end);
  Step('bling_orders', function: Integer begin Result := BlingSendPaymentOrders(ANow); end);
  Step('reconciled', function: Integer begin Result := StepReconcile(ANow); end);
  Step('license_events_delivered', function: Integer
    begin
      LDelivered := DeliverLicenseOutbox(ANow);
      ASummary.AddPair('license_events_retry', TJSONNumber.Create(LDelivered.Retry));
      ASummary.AddPair('license_events_failed', TJSONNumber.Create(LDelivered.Failed));
      ASummary.AddPair('license_events_waiting_url', TJSONNumber.Create(LDelivered.Skipped));
      Result := LDelivered.Delivered;
    end);
  Step('emails_after', function: Integer begin Result := SendPendingEmails(ANow); end);
end;

function RunScheduler(const ATrigger: string; out AResult: TJSONObject): Boolean;
var
  LNow: TDateTime;
  LSummary: TJSONObject;
  LErrors: TJSONArray;
  LRunId: string;
  LGotLock: Boolean;

begin
  AResult := nil;
  LGotLock := False;
  LNow := BillingNowUtc;
  LSummary := TJSONObject.Create;
  LErrors := TJSONArray.Create;
  try
    RunTx(
      procedure(const ATx: IFwkTransaction)
      begin
        LGotLock := QueryScalar('SELECT CAST(pg_try_advisory_xact_lock(CAST(:k AS bigint)) AS text)', [PNum('k', ADVISORY_KEY)], ATx) = 'true';
        if not LGotLock then
          Exit;
        LRunId := QueryScalar('INSERT INTO scheduler_runs (trigger, clock_at) VALUES (:t, CAST(:c AS timestamptz)) RETURNING CAST(id AS text)',
          [PTxt('t', ATrigger), PTxt('c', IsoUtcMs(LNow))]);
        RunSteps(LNow, LSummary, LErrors);
      end);
    if not LGotLock then
      Exit(False);
    LSummary.AddPair('clock_at', IsoUtcMs(LNow));
    LSummary.AddPair('errors', LErrors);
    LErrors := nil;
    GDb.Execute('UPDATE scheduler_runs SET finished_at = now(), summary = CAST(:s AS jsonb), error = :e WHERE id = CAST(:i AS bigint)',
      [PTxt('s', LSummary.ToJSON), PTxt('e', ''), PTxt('i', LRunId)]);
    AResult := LSummary;
    LSummary := nil;
    Result := True;
  finally
    LErrors.Free;
    LSummary.Free;
  end;
end;

{ ---- o fio ---- }

type
  TSchedulerThread = class(TThread)
  private
    FIntervalSec: Integer;
  protected
    procedure Execute; override;
  public
    constructor Create(const AIntervalSec: Integer);
  end;

var
  GThread: TSchedulerThread;

constructor TSchedulerThread.Create(const AIntervalSec: Integer);
begin
  inherited Create(False);
  FIntervalSec := AIntervalSec;
  FreeOnTerminate := False;
end;

procedure TSchedulerThread.Execute;
var
  LWaited: Integer;
  LResult: TJSONObject;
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
      if RunScheduler('timer', LResult) then
        LResult.Free;
    except
      on E: Exception do
        if GLog <> nil then
          GLog.Error('Falha no agendador', E);
    end;
  end;
end;

procedure StartSchedulerThread;
var
  LInterval: Integer;
begin
  if (GThread <> nil) or (not BillingAvailable) then
    Exit;
  if not GCfg.GetBoolean('scheduler.enabled', True) then
  begin
    if GLog <> nil then
      GLog.Info('Agendador de cobranca desligado (scheduler.enabled=false)');
    Exit;
  end;
  LInterval := Round(GCfg.GetNumber('scheduler.interval_seconds', 60));
  if LInterval < 5 then
    LInterval := 5;
  GThread := TSchedulerThread.Create(LInterval);
  if GLog <> nil then
    GLog.Info('Agendador de cobranca ligado a cada ' + IntToStr(LInterval) + ' s');
end;

procedure StopSchedulerThread;
begin
  if GThread = nil then
    Exit;
  GThread.Terminate;
  GThread.WaitFor;
  FreeAndNil(GThread);
end;

end.
