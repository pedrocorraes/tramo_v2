unit AdminPaymentU;

// O que acontece com o dinheiro: aplicar um pagamento confirmado, cancelar, estornar e tratar a nota fiscal do estorno.
//
// REGRAS DE SEGURANCA DA VENDA (PLANO-TECNICO secao 7):
//   - a licenca so muda com um pagamento CONSULTADO no provedor (o aviso so diz que ele existe);
//   - o aviso so vale com a assinatura verificada; aviso repetido ou fora de ordem e inofensivo (sempre vale o estado atual);
//   - valor e referencia sao conferidos: o valor pago tem que ser igual ao de um link gerado para aquela fatura;
//   - pagamento em dobro nao estende o periodo de novo: abre uma excecao para estorno;
//   - falha na nota fiscal nao desfaz a venda.
//
// Ordem das travas: assinatura primeiro, depois a fatura (todas as rotinas seguem a mesma ordem).

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  AdminProviderU;

{ Assinatura x-signature do Mercado Pago: "ts=...,v1=..." sobre "id:<data.id>;request-id:<x-request-id>;ts:<ts>;". }
function VerifyMpSignature(const ASecret, ASignatureHeader, ARequestId, ADataId: string): Boolean;

{ Aplica um pagamento como o provedor o enxerga agora. Idempotente. Devolve o resultado (result e detalhes). Quem chama libera. }
function ProcessPayment(const APay: TGatewayPayment; const ANow: TDateTime): TJSONObject;

{ Cobranca de valor zero (o cupom cobriu o preco inteiro), de qualquer tipo: fica quitada na hora, sem provedor e sem nota
  fiscal, e o periodo comeca (ou se estende) como num pagamento. A proxima cobranca e a do vencimento seguinte. Na mesma
  transacao que criou a cobranca. }
procedure SettleFreeInvoice(const ATx: IFwkTransaction; const AInvoiceId: Int64; const ANow: TDateTime);

{ Aviso do Mercado Pago: confere a assinatura, grava em provider_events, consulta o pagamento e aplica.
  Levanta EAdminHttp: 503 (sem segredo configurado), 401 (assinatura), 502 (provedor fora do ar: o MP repete o aviso). }
function HandleMercadoPagoNotice(const AQueryDataId, AQueryType, ARequestId, ASignature, ABody: string;
  const ANow: TDateTime): TJSONObject;

{ Cancelamento. Previa (sem gravar) e execucao. ACustomerId vem da sessao de gestao (nunca do corpo). }
function CancellationPreviewJson(const ACustomerId: Int64; const ANow: TDateTime): TJSONObject;
function CancelSubscription(const ACustomerId: Int64; const AActor: string; const ANow: TDateTime): TJSONObject;

{ Executa um estorno pedido (status requested): chama o provedor e fecha o registro. Devolve done ou failed. }
function ExecuteRefund(const ARefundId: Int64; const ANow: TDateTime): string;

{ Administracao: estorna o pagamento de uma excecao (duplicidade, valor diferente, fatura fechada) ou tenta de novo um
  estorno que falhou. Devolve o status do estorno. }
function RefundException(const AExceptionId: Int64; const AUser: string; const ANow: TDateTime): string;
procedure ResolveException(const AExceptionId: Int64; const AUser, ANote: string; const ANow: TDateTime);

implementation

uses
  System.DateUtils,
  System.Generics.Collections,
  AdminBillingU,
  AdminCalcU,
  AdminBlingU,
  AdminClockU,
  AdminCouponU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminLicenseU,
  AdminNotifyU,
  AdminSettingsU,
  AdminUtilU;

{ ---- assinatura do aviso ---- }

function VerifyMpSignature(const ASecret, ASignatureHeader, ARequestId, ADataId: string): Boolean;
var
  LParts: TArray<string>;
  LPart, LTs, LV1, LManifest, LId: string;
  LIds: TArray<string>;
  LEq: Integer;
begin
  Result := False;
  if (ASecret = '') or (ASignatureHeader = '') then
    Exit;
  LTs := '';
  LV1 := '';
  LParts := ASignatureHeader.Split([',']);
  for LPart in LParts do
  begin
    LEq := Pos('=', LPart);
    if LEq < 2 then
      Continue;
    if Trim(Copy(LPart, 1, LEq - 1)) = 'ts' then
      LTs := Trim(Copy(LPart, LEq + 1, MaxInt))
    else if Trim(Copy(LPart, 1, LEq - 1)) = 'v1' then
      LV1 := LowerCase(Trim(Copy(LPart, LEq + 1, MaxInt)));
  end;
  if (LTs = '') or (LV1 = '') then
    Exit;
  // o Mercado Pago pede o id em minusculas quando e alfanumerico (orders: ORD...); por garantia aceita-se tambem como chegou
  LIds := [LowerCase(ADataId), ADataId];
  for LId in LIds do
  begin
    LManifest := '';
    if LId <> '' then
      LManifest := LManifest + 'id:' + LId + ';';
    if ARequestId <> '' then
      LManifest := LManifest + 'request-id:' + ARequestId + ';';
    LManifest := LManifest + 'ts:' + LTs + ';';
    if SameSecret(HmacSha256Hex(ASecret, LManifest), LV1) then
      Exit(True);
  end;
end;

{ ---- aplicar pagamento ---- }

function DetailPay(const APay: TGatewayPayment; const AExtra: string = ''): string;
begin
  Result := '{"payment_id":' + JsonQuote(APay.Id) + ',"amount_cents":' + IntToStr(APay.AmountCents) + ',"status":' +
    JsonQuote(APay.Status) + AExtra + '}';
end;

procedure SyncKnownPayment(const ATx: IFwkTransaction; const ASub: TSubRow; const AInv: TInvRow; const APay: TGatewayPayment;
  const ANow: TDateTime; out AResult: string);
var
  LNewRefunded: Int64;
  LStatus: string;
begin
  AResult := 'already_applied';
  { devolucao feita direto no painel do provedor (nao por nos) }
  if (APay.RefundedCents > AInv.RefundedCents) and (AInv.PaidCents > 0) then
  begin
    LNewRefunded := APay.RefundedCents;
    if LNewRefunded > AInv.PaidCents then
      LNewRefunded := AInv.PaidCents;
    if LNewRefunded >= AInv.PaidCents then
      LStatus := 'refunded'
    else
      LStatus := 'partially_refunded';
    GDb.Execute('UPDATE invoices SET refunded_cents = CAST(:r AS bigint), status = :s WHERE id = CAST(:i AS bigint)',
      [PNum('r', LNewRefunded), PTxt('s', LStatus), PNum('i', AInv.Id)], ATx);
    RaiseBillingException('external_refund', 'extref:' + APay.Id + ':' + IntToStr(LNewRefunded), AInv.CustomerId,
      AInv.SubscriptionId, AInv.Id, APay.Id, DetailPay(APay, ',"refunded_cents":' + IntToStr(LNewRefunded)), ANow, ATx);
    AddSubscriptionEvent(ATx, ASub.Id, 'external_refund', DetailPay(APay), ANow);
    AResult := 'external_refund';
    Exit;
  end;
  if (APay.Status = 'charged_back') and (AInv.Status <> 'chargeback') then
  begin
    GDb.Execute('UPDATE invoices SET status = ''chargeback'' WHERE id = CAST(:i AS bigint)', [PNum('i', AInv.Id)], ATx);
    if (ASub.Status = 'active') or (ASub.Status = 'past_due') then
    begin
      GDb.Execute('UPDATE subscriptions SET status = ''suspended'', suspended_at = CAST(:n AS timestamptz) WHERE id = CAST(:s AS bigint)',
        [PTxt('n', IsoUtcMs(ANow)), PNum('s', ASub.Id)], ATx);
      QueueLicenseEvent(ATx, ASub.Id, 'license.suspended', ANow);
    end;
    RaiseBillingException('chargeback', 'chargeback:' + APay.Id, AInv.CustomerId, AInv.SubscriptionId, AInv.Id, APay.Id,
      DetailPay(APay), ANow, ATx);
    AddSubscriptionEvent(ATx, ASub.Id, 'chargeback', DetailPay(APay), ANow);
    AResult := 'chargeback';
  end;
end;

procedure ApplyApproved(const ATx: IFwkTransaction; const ASub: TSubRow; const AInv: TInvRow; const APay: TGatewayPayment;
  const ANow: TDateTime; out AResult: string);
var
  LToday, LStart, LEnd, LTrialDate: TDateTime;
  LRow: TFwkRow;
  LFee, LInterest: Int64;
  LAmountOk: Boolean;
  LEvent, LTrialText, LOwner, LMethod: string;
  LInstallments: Integer;
  LPrevPaid, LPaid: Int64;
  LNewVersion: Int64;
  LHasTrial, LRestart, LFree: Boolean;
begin
  LRestart := False;
  { sem pagamento do provedor: so a cobranca de valor zero chega aqui assim (SettleFreeInvoice) }
  LFree := (APay.Id = '') and (AInv.PrincipalCents = 0);
  LToday := UtcToBrtDate(ANow);
  { o mesmo pagamento em outra fatura: nunca }
  if StrToInt64Def(QueryScalar('SELECT CAST(count(*) AS text) FROM invoices WHERE mp_payment_id = :p AND id <> CAST(:i AS bigint)',
    [PTxt('p', APay.Id), PNum('i', AInv.Id)], ATx), 0) > 0 then
  begin
    RaiseBillingException('payment_reused', 'reused:' + APay.Id, AInv.CustomerId, AInv.SubscriptionId, AInv.Id, APay.Id,
      DetailPay(APay), ANow, ATx);
    AResult := 'payment_reused';
    Exit;
  end;
  { fatura ja paga por outro pagamento: dinheiro em dobro, a pessoa estorna }
  if (AInv.Status = 'paid') or (AInv.Status = 'refunded') or (AInv.Status = 'partially_refunded') or (AInv.Status = 'chargeback') then
  begin
    RaiseBillingException('duplicate_payment', 'dup:' + APay.Id, AInv.CustomerId, AInv.SubscriptionId, AInv.Id, APay.Id,
      DetailPay(APay, ',"paid_by":' + JsonQuote(AInv.MpPaymentId)), ANow, ATx);
    AResult := 'duplicate_payment';
    Exit;
  end;
  if AInv.Status = 'canceled' then
  begin
    RaiseBillingException('payment_closed_invoice', 'closed:' + APay.Id, AInv.CustomerId, AInv.SubscriptionId, AInv.Id, APay.Id,
      DetailPay(APay), ANow, ATx);
    AResult := 'payment_closed_invoice';
    Exit;
  end;

  { assinatura encerrada que ja tem outra no lugar: pagar a antiga nao a traz de volta (uma so viva por escritorio) }
  if (AInv.Kind <> 'first') and (ASub.Status = 'canceled') and
    (StrToInt64Def(QueryScalar('SELECT CAST(count(*) AS text) FROM subscriptions WHERE customer_id = CAST(:c AS bigint) ' +
      'AND status <> ''canceled'' AND id <> CAST(:s AS bigint)', [PNum('c', AInv.CustomerId), PNum('s', ASub.Id)], ATx), 0) > 0) then
  begin
    RaiseBillingException('reactivation_conflict', 'react:' + APay.Id, AInv.CustomerId, AInv.SubscriptionId, AInv.Id, APay.Id,
      DetailPay(APay), ANow, ATx);
    AResult := 'reactivation_conflict';
    Exit;
  end;

  { valor: tem que ser o de um link gerado para esta fatura }
  LFee := 0;
  LInterest := 0;
  LAmountOk := LFree;
  if (not LFree) and GDb.QueryOne('SELECT fee_cents, interest_cents FROM invoice_checkouts WHERE invoice_id = CAST(:i AS bigint) ' +
    'AND amount_cents = CAST(:a AS bigint) ORDER BY id DESC LIMIT 1', [PNum('i', AInv.Id), PNum('a', APay.AmountCents)], LRow, ATx) then
    try
      LAmountOk := True;
      LFee := Int64(LRow['fee_cents']);
      LInterest := Int64(LRow['interest_cents']);
    finally
      LRow.Free;
    end;
  if not LAmountOk then
  begin
    RaiseBillingException('amount_mismatch', 'amt:' + APay.Id, AInv.CustomerId, AInv.SubscriptionId, AInv.Id, APay.Id,
      DetailPay(APay, ',"expected_cents":' + IntToStr(AInv.PrincipalCents)), ANow, ATx);
    AddSubscriptionEvent(ATx, ASub.Id, 'amount_mismatch', DetailPay(APay), ANow);
    AResult := 'amount_mismatch';
    Exit;
  end;

  LInstallments := APay.Installments;
  if LInstallments < 1 then
    LInstallments := AInv.Installments;
  { a renovacao pode ter dois links (Pix e cartao): vale a forma com que foi paga }
  LMethod := AInv.Method;
  if (AInv.Kind <> 'first') and ((APay.Method = 'card') or (APay.Method = 'pix') or (APay.Method = 'boleto')) then
    LMethod := APay.Method;
  if (AInv.Kind <> 'first') and ((LMethod <> 'card') or (ASub.Cycle <> 'annual')) then
    LInstallments := 1;

  if AInv.Kind = 'first' then
  begin
    { quem assina antes do fim do teste nao perde os dias que faltam: o periodo pago comeca no fim do teste }
    LStart := LToday;
    LTrialText := QueryScalar('SELECT CAST(CAST(trial_ends_at AT TIME ZONE ''America/Sao_Paulo'' AS date) AS text) FROM customers ' +
      'WHERE id = CAST(:c AS bigint)', [PNum('c', AInv.CustomerId)], ATx);
    LHasTrial := ParseIsoDate(LTrialText, LTrialDate);
    if LHasTrial and (LTrialDate > LStart) then
      LStart := LTrialDate;
    LEnd := Trunc(IncMonth(LStart, StepMonths(ASub.Cycle)));
  end
  else if (ASub.Status = 'canceled') and (ASub.CancelReason = 'non_payment') then
  begin
    { quem volta depois de encerrado por falta de pagamento recomeca no dia do pagamento: os meses parados nao sao
      cobrados (as outras cobrancas em aberto sao canceladas) }
    LRestart := True;
    LStart := LToday;
    LEnd := Trunc(IncMonth(LStart, StepMonths(ASub.Cycle)));
    GDb.Execute('UPDATE invoices SET status = ''canceled'' WHERE subscription_id = CAST(:s AS bigint) ' +
      'AND id <> CAST(:i AS bigint) AND status IN (''pending'', ''overdue'')', [PNum('s', ASub.Id), PNum('i', AInv.Id)], ATx);
  end
  else
  begin
    LStart := AInv.PeriodStart;
    LEnd := AInv.PeriodEnd;
  end;

  { O valor PAGO e o pedido (principal, multa e juros de atraso) mais o que o comprador pagou pelo parcelamento. A nota sai
    por ele, nao pelo preco de tabela. }
  LPaid := APay.AmountCents + APay.FinancingCents;
  GDb.Execute('UPDATE invoices SET status = ''paid'', paid_cents = CAST(:a AS bigint), financing_cents = CAST(:fin AS bigint), ' +
    'paid_at = CAST(:n AS timestamptz), ' +
    'mp_payment_id = NULLIF(:p, ''''), fee_cents = CAST(:f AS bigint), interest_cents = CAST(:it AS bigint), installments = CAST(:ins AS integer), payment_method = :m, ' +
    'period_start = CAST(:ps AS date), period_end = CAST(:pe AS date) WHERE id = CAST(:i AS bigint)',
    [PNum('a', LPaid), PNum('fin', APay.FinancingCents), PTxt('n', IsoUtcMs(ANow)), PTxt('p', APay.Id), PNum('f', LFee),
     PNum('it', LInterest), PNum('ins', LInstallments), PTxt('m', LMethod), PTxt('ps', FormatIsoDate(LStart)), PTxt('pe', FormatIsoDate(LEnd)),
     PNum('i', AInv.Id)], ATx);

  if AInv.Kind = 'first' then
  begin
    LPrevPaid := StrToInt64Def(QueryScalar('SELECT CAST(count(*) AS text) FROM subscriptions WHERE customer_id = CAST(:c AS bigint) ' +
      'AND id <> CAST(:s AS bigint) AND started_at IS NOT NULL', [PNum('c', AInv.CustomerId), PNum('s', ASub.Id)], ATx), 0);
    if LPrevPaid > 0 then
      LEvent := 'license.reactivated'
    else
      LEvent := 'license.created';
    GDb.Execute('UPDATE subscriptions SET status = ''active'', anchor_date = CAST(:ps AS date), period_start = CAST(:ps2 AS date), ' +
      'period_end = CAST(:pe AS date), started_at = CAST(:n AS timestamptz), installments = CAST(:ins AS integer), ' +
      'price_cents = CAST(:pr AS bigint) WHERE id = CAST(:s AS bigint)',
      [PTxt('ps', FormatIsoDate(LStart)), PTxt('ps2', FormatIsoDate(LStart)), PTxt('pe', FormatIsoDate(LEnd)),
       PTxt('n', IsoUtcMs(ANow)), PNum('ins', LInstallments), PNum('pr', AInv.PrincipalCents + AInv.DiscountCents), PNum('s', ASub.Id)], ATx);
  end
  else
  begin
    { renovacao (ou, no futuro, cobranca avulsa): estende o periodo; se a versao cobrada e outra, a troca agendada vale agora }
    LNewVersion := AInv.VersionId;
    if (ASub.Status = 'suspended') or (ASub.Status = 'canceled') then
      LEvent := 'license.reactivated'
    else
      LEvent := 'license.renewed';
    if AInv.Kind <> 'renewal' then
      LEvent := 'license.updated';
    GDb.Execute('UPDATE subscriptions SET status = ''active'', period_start = CAST(:ps AS date), period_end = CAST(:pe AS date), ' +
      'price_cents = CAST(:pr AS bigint), plan_version_id = CAST(:v AS bigint), past_due_since = NULL, suspended_at = NULL, ' +
      'rescission_notice_at = NULL, canceled_at = NULL, ' +
      'cancel_reason = CASE WHEN status = ''canceled'' THEN ''reactivated'' ELSE cancel_reason END WHERE id = CAST(:s AS bigint)',
      [PTxt('ps', FormatIsoDate(LStart)), PTxt('pe', FormatIsoDate(LEnd)), PNum('pr', AInv.PrincipalCents + AInv.DiscountCents), PNum('v', LNewVersion),
       PNum('s', ASub.Id)], ATx);
    { a assinatura passa a mostrar a forma desta renovacao, que vem sugerida na proxima }
    if AInv.Kind = 'renewal' then
      GDb.Execute('UPDATE subscriptions SET payment_method = :m, installments = CAST(:ins AS integer), charge_mode = ''link'' ' +
        'WHERE id = CAST(:s AS bigint)', [PTxt('m', LMethod), PNum('ins', LInstallments), PNum('s', ASub.Id)], ATx);
    if LNewVersion <> ASub.PlanVersionId then
      GDb.Execute('UPDATE scheduled_changes SET status = ''applied'', applied_at = CAST(:n AS timestamptz), ' +
        'applied_invoice_id = CAST(:i AS bigint) WHERE subscription_id = CAST(:s AS bigint) AND status IN (''scheduled'', ''held'') ' +
        'AND to_version_id = CAST(:v AS bigint)', [PTxt('n', IsoUtcMs(ANow)), PNum('i', AInv.Id), PNum('s', ASub.Id),
        PNum('v', LNewVersion)], ATx);
    { o dia do pagamento passa a ser a data-base das proximas cobrancas }
    if LRestart then
      GDb.Execute('UPDATE subscriptions SET anchor_date = CAST(:d AS date) WHERE id = CAST(:s AS bigint)',
        [PTxt('d', FormatIsoDate(LStart)), PNum('s', ASub.Id)], ATx);
  end;

  LOwner := CustomerOwnerEmail(ATx, AInv.CustomerId);
  if LFree then
  begin
    { nada foi pago: sem nota fiscal e sem "pagamento confirmado" }
    QueueEmail(ATx, 'free_period', AInv.CustomerId, LOwner,
      '{"invoice_id":' + JsonQuote(AInv.PublicId) + ',"kind":' + JsonQuote(AInv.Kind) + ',"valid_until":' +
      JsonQuote(FormatIsoDate(LEnd)) + CouponEmailFields(ATx, AInv.Id) + '}', 'free:' + IntToStr(AInv.Id), ANow);
    AddSubscriptionEvent(ATx, ASub.Id, 'free_period', '{"invoice":' + JsonQuote(AInv.PublicId) + ',"discount_cents":' +
      IntToStr(AInv.DiscountCents) + ',"event":' + JsonQuote(LEvent) + '}', ANow);
    QueueLicenseEvent(ATx, ASub.Id, LEvent, ANow);
    AResult := 'applied';
    Exit;
  end;

  { nota fiscal: uma por pagamento confirmado, pelo valor PAGO; a falha ao emitir nao desfaz a venda }
  GDb.Execute('INSERT INTO tax_invoices (invoice_id, customer_id, reference, amount_cents, competence, next_attempt_at, created_at, ' +
    'awaiting_command) VALUES (CAST(:i AS bigint), CAST(:c AS bigint), :r, CAST(:a AS bigint), CAST(:d AS date), CAST(:n AS timestamptz), ' +
    'CAST(:n2 AS timestamptz), CAST(:w AS boolean)) ON CONFLICT (invoice_id) DO NOTHING',
    [PNum('i', AInv.Id), PNum('c', AInv.CustomerId), PTxt('r', AInv.PublicId), PNum('a', LPaid),
     PTxt('d', FormatIsoDate(LToday)), PTxt('n', IsoUtcMs(ANow)), PTxt('n2', IsoUtcMs(ANow)),
     PTxt('w', LowerCase(BoolToStr(not SettingBool('tax_auto_issue', ATx), True)))], ATx);

  { homologacao: o pagamento tambem vira um pedido de venda de teste no Bling (o agendador cria) }
  BlingQueuePaymentOrder(ATx, AInv.Id, ANow);

  QueueEmail(ATx, 'payment_confirmed', AInv.CustomerId, LOwner,
    '{"invoice_id":' + JsonQuote(AInv.PublicId) + ',"amount_cents":' + IntToStr(LPaid) + ',"kind":' +
    JsonQuote(AInv.Kind) + ',"valid_until":' + JsonQuote(FormatIsoDate(LEnd)) + '}', 'paid:' + IntToStr(AInv.Id), ANow);
  AddSubscriptionEvent(ATx, ASub.Id, 'payment_applied', DetailPay(APay, ',"invoice":' + JsonQuote(AInv.PublicId) +
    ',"event":' + JsonQuote(LEvent)), ANow);
  QueueLicenseEvent(ATx, ASub.Id, LEvent, ANow);
  AResult := 'applied';
end;

procedure SettleFreeInvoice(const ATx: IFwkTransaction; const AInvoiceId: Int64; const ANow: TDateTime);
var
  LInv: TInvRow;
  LSub: TSubRow;
  LPay: TGatewayPayment;
  LResult: string;
begin
  { assinatura primeiro, depois a fatura }
  if not LoadInvoice(ATx, AInvoiceId, False, LInv) or not LoadSub(ATx, LInv.SubscriptionId, True, LSub) or
    not LoadInvoice(ATx, AInvoiceId, True, LInv) then
    raise Exception.Create('Cobranca de valor zero nao encontrada');
  if (LInv.PrincipalCents <> 0) or (LInv.Status <> 'pending') then
    raise Exception.Create('A cobranca nao e de valor zero em aberto');
  LPay := Default(TGatewayPayment);
  LPay.Installments := 1;
  ApplyApproved(ATx, LSub, LInv, LPay, ANow, LResult);
  if LResult <> 'applied' then
    raise Exception.Create('Cobranca de valor zero nao aplicada: ' + LResult);
end;

function ProcessPayment(const APay: TGatewayPayment; const ANow: TDateTime): TJSONObject;
var
  LResult: string;
  LInvoice, LSubscription: Int64;
begin
  LResult := 'unknown_reference';
  LInvoice := 0;
  LSubscription := 0;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LPre, LInv: TInvRow;
      LSub: TSubRow;
    begin
      if not LoadInvoiceByPublicId(ATx, APay.Reference, False, LPre) then
        Exit;
      LInvoice := LPre.Id;
      LSubscription := LPre.SubscriptionId;
      { assinatura primeiro, depois a fatura }
      if not LoadSub(ATx, LPre.SubscriptionId, True, LSub) then
        Exit;
      if not LoadInvoice(ATx, LPre.Id, True, LInv) then
        Exit;
      if (LInv.MpPaymentId = APay.Id) and (LInv.MpPaymentId <> '') then
      begin
        SyncKnownPayment(ATx, LSub, LInv, APay, ANow, LResult);
        Exit;
      end;
      if APay.Status = 'approved' then
        ApplyApproved(ATx, LSub, LInv, APay, ANow, LResult)
      else if (APay.Status = 'rejected') or (APay.Status = 'cancelled') then
      begin
        if (LInv.Status = 'pending') or (LInv.Status = 'overdue') then
        begin
          GDb.Execute('UPDATE invoices SET attempts = attempts + 1, last_failure = :f WHERE id = CAST(:i AS bigint)',
            [PTxt('f', Copy(APay.StatusDetail + ' ' + APay.Status, 1, 200)), PNum('i', LInv.Id)], ATx);
          QueueEmail(ATx, 'payment_failed', LInv.CustomerId, CustomerOwnerEmail(ATx, LInv.CustomerId),
            '{"invoice_id":' + JsonQuote(LInv.PublicId) + ',"status":' + JsonQuote(APay.Status) + ',"detail":' +
            JsonQuote(APay.StatusDetail) + '}', 'payfail:' + APay.Id, ANow);
          AddSubscriptionEvent(ATx, LSub.Id, 'payment_failed', DetailPay(APay), ANow);
        end;
        LResult := 'failure_recorded';
      end
      else if (APay.Status = 'pending') or (APay.Status = 'in_process') then
        LResult := 'pending'
      else
        LResult := 'ignored';
    end);
  Result := TJSONObject.Create;
  Result.AddPair('result', LResult);
  Result.AddPair('payment_id', APay.Id);
  if LInvoice > 0 then
  begin
    Result.AddPair('invoice_id', TJSONNumber.Create(LInvoice));
    Result.AddPair('subscription_id', TJSONNumber.Create(LSubscription));
  end;
end;

{ ---- aviso do Mercado Pago ---- }

function HandleMercadoPagoNotice(const AQueryDataId, AQueryType, ARequestId, ASignature, ABody: string;
  const ANow: TDateTime): TJSONObject;
var
  LSecret, LType, LAction, LDataId, LPayload, LEventId, LStatus, LNote: string;
  LBody: TJSONValue;
  LData: TJSONValue;
  LSigOk: Boolean;
  LPay: TGatewayPayment;
  LFound: Boolean;
  LResult: TJSONObject;
begin
  LSecret := IntegrationValue('mercadopago', 'webhook_secret');
  if LSecret = '' then
    raise EAdminHttp.Create(503, 'NOT-CONFIGURED', Pt('O segredo dos avisos do Mercado Pago n'#$00E3'o est'#$00E1' configurado.'));
  LType := AQueryType;
  LAction := '';
  LDataId := AQueryDataId;
  LPayload := '{}';
  LBody := TJSONObject.ParseJSONValue(ABody);
  try
    if LBody is TJSONObject then
    begin
      if LType = '' then
        LType := JStr(TJSONObject(LBody), 'type');
      LAction := JStr(TJSONObject(LBody), 'action');
      LData := JVal(TJSONObject(LBody), 'data');
      if (LDataId = '') and (LData is TJSONObject) then
      begin
        if JVal(TJSONObject(LData), 'id') is TJSONString then
          LDataId := JStr(TJSONObject(LData), 'id')
        else if JVal(TJSONObject(LData), 'id') is TJSONNumber then
          LDataId := TJSONNumber(JVal(TJSONObject(LData), 'id')).ToString;
      end;
      LPayload := Copy(ABody, 1, 8000);
    end
    else
      LPayload := '{"invalid_body":true}';
  finally
    LBody.Free;
  end;
  LType := Copy(LType, 1, 60);
  LAction := Copy(LAction, 1, 60);
  LDataId := Copy(LDataId, 1, 80);
  LSigOk := VerifyMpSignature(LSecret, ASignature, ARequestId, LDataId);
  { guarda o aviso (mesmo o de assinatura falsa, para a equipe ver tentativas) }
  LEventId := QueryScalar('INSERT INTO provider_events (provider, type, action, data_id, request_id, signature_ok, payload, status, ' +
    'received_at, processed_at) VALUES (''mercadopago'', :t, :a, :d, :r, CAST(:s AS boolean), CAST(:p AS jsonb), :st, ' +
    'CAST(:n AS timestamptz), CAST(:n2 AS timestamptz)) RETURNING CAST(id AS text)',
    [PTxt('t', LType), PTxt('a', LAction), PTxt('d', LDataId), PTxt('r', Copy(ARequestId, 1, 80)),
     PTxt('s', LowerCase(BoolToStr(LSigOk, True))), PTxt('p', LPayload), PTxt('st', 'received'), PTxt('n', IsoUtcMs(ANow)),
     PTxt('n2', IsoUtcMs(ANow))]);
  if not LSigOk then
  begin
    GDb.Execute('UPDATE provider_events SET status = ''error'', result = CAST(:r AS jsonb) WHERE id = CAST(:i AS bigint)',
      [PTxt('r', '{"error":"signature"}'), PTxt('i', LEventId)]);
    raise EAdminHttp.Create(401, 'SIGNATURE', Pt('Assinatura inv'#$00E1'lida.'));
  end;

  LResult := TJSONObject.Create;
  try
    // order = API de Orders (o normal agora); payment = modelo antigo (o gateway acha a order pela fatura)
    if ((LType <> 'order') and (LType <> 'orders') and (LType <> 'payment')) or (LDataId = '') then
    begin
      LResult.AddPair('result', 'type_not_handled');
      LStatus := 'ignored';
      LNote := '{"result":"type_not_handled"}';
    end
    else
    begin
      try
        LFound := PaymentGateway.GetPayment(LDataId, LPay);
      except
        on E: EProviderError do
        begin
          GDb.Execute('UPDATE provider_events SET status = ''error'', result = CAST(:r AS jsonb) WHERE id = CAST(:i AS bigint)',
            [PTxt('r', '{"error":"provider"}'), PTxt('i', LEventId)]);
          raise EAdminHttp.Create(502, 'PROVIDER-ERROR', Pt('N'#$00E3'o foi poss'#$00ED'vel consultar o pagamento agora.'));
        end;
      end;
      if not LFound then
      begin
        LResult.AddPair('result', 'payment_not_found');
        LStatus := 'ignored';
        LNote := '{"result":"payment_not_found"}';
      end
      else
      begin
        FreeAndNil(LResult);
        LResult := ProcessPayment(LPay, ANow);
        LStatus := 'processed';
        LNote := LResult.ToJSON;
        if JStr(LResult, 'result') = 'unknown_reference' then
          LStatus := 'ignored';
      end;
    end;
    GDb.Execute('UPDATE provider_events SET status = :s, result = CAST(:r AS jsonb), processed_at = CAST(:n AS timestamptz) ' +
      'WHERE id = CAST(:i AS bigint)', [PTxt('s', LStatus), PTxt('r', LNote), PTxt('n', IsoUtcMs(ANow)), PTxt('i', LEventId)]);
    Result := LResult;
    LResult := nil;
  finally
    LResult.Free;
  end;
end;

{ ---- cancelamento ---- }

type
  TCancelPlan = record
    Kind: string;            { pending | withdrawal | monthly_end | annual }
    RefundCents: Int64;
    EndsOn: TDateTime;
    InvoiceId: Int64;        { fatura que gera o estorno }
    PaymentId: string;
    FirstPurchase: Boolean;
    MonthsStarted: Integer;
    BalanceCents: Int64;
    FeeCents: Int64;
  end;

function PlanCancellation(const ATx: IFwkTransaction; const ASub: TSubRow; const AToday: TDateTime): TCancelPlan;
var
  LRow: TFwkRow;
  LKind, LPaidDay: string;
  LPrincipal, LPaid, LRefunded: Int64;
  LPaidDate: TDateTime;
  LCalc: TAnnualRefundResult;
  LDays: Integer;
  LFirst: Boolean;
  LOtherStarted, LRenewalsPaid: Int64;
begin
  Result.Kind := 'monthly_end';
  Result.RefundCents := 0;
  Result.EndsOn := ASub.PeriodEnd;
  Result.InvoiceId := 0;
  Result.PaymentId := '';
  Result.FirstPurchase := False;
  Result.MonthsStarted := 0;
  Result.BalanceCents := 0;
  Result.FeeCents := 0;
  if ASub.Status = 'pending' then
  begin
    Result.Kind := 'pending';
    Result.EndsOn := AToday;
    Exit;
  end;
  if not GDb.QueryOne('SELECT id, kind, principal_cents, COALESCE(paid_cents, 0) AS paid_cents, refunded_cents, ' +
    'COALESCE(mp_payment_id, '''') AS mp_payment_id, CAST(CAST(paid_at AT TIME ZONE ''America/Sao_Paulo'' AS date) AS text) AS paid_day ' +
    'FROM invoices WHERE subscription_id = CAST(:s AS bigint) AND status IN (''paid'', ''partially_refunded'') ' +
    'AND kind IN (''first'', ''renewal'') ORDER BY paid_at DESC, id DESC LIMIT 1', [PNum('s', ASub.Id)], LRow, ATx) then
  begin
    if ASub.Cycle = 'annual' then
      Result.Kind := 'annual';
    Exit;
  end;
  try
    Result.InvoiceId := Int64(LRow['id']);
    LKind := VarText(LRow['kind']);
    LPrincipal := Int64(LRow['principal_cents']);
    LPaid := Int64(LRow['paid_cents']);
    LRefunded := Int64(LRow['refunded_cents']);
    Result.PaymentId := VarText(LRow['mp_payment_id']);
    LPaidDay := VarText(LRow['paid_day']);
  finally
    LRow.Free;
  end;
  { periodo sem cobranca (cupom de 100%): nao ha o que devolver; o acesso vai ate o fim dele }
  if LPaid = 0 then
    Exit;
  if not ParseIsoDate(LPaidDay, LPaidDate) then
    LPaidDate := AToday;
  { primeira contratacao: a primeira fatura, sem renovacao paga e sem assinatura anterior que tenha sido paga }
  LRenewalsPaid := StrToInt64Def(QueryScalar('SELECT CAST(count(*) AS text) FROM invoices WHERE subscription_id = CAST(:s AS bigint) ' +
    'AND kind = ''renewal'' AND paid_at IS NOT NULL', [PNum('s', ASub.Id)], ATx), 0);
  LOtherStarted := StrToInt64Def(QueryScalar('SELECT CAST(count(*) AS text) FROM subscriptions WHERE customer_id = CAST(:c AS bigint) ' +
    'AND id <> CAST(:s AS bigint) AND started_at IS NOT NULL', [PNum('c', ASub.CustomerId), PNum('s', ASub.Id)], ATx), 0);
  LFirst := (LKind = 'first') and (LRenewalsPaid = 0) and (LOtherStarted = 0);
  Result.FirstPurchase := LFirst;
  LDays := Trunc(AToday) - Trunc(LPaidDate);
  if LFirst and (LDays <= Integer(SettingInt('first_purchase_refund_days', ATx))) then
  begin
    Result.Kind := 'withdrawal';
    Result.RefundCents := LPaid - LRefunded;
    Result.EndsOn := AToday;
    if Result.EndsOn < ASub.PeriodStart then
      Result.EndsOn := ASub.PeriodStart;
    Result.BalanceCents := LPaid;
    Exit;
  end;
  if ASub.Cycle = 'annual' then
  begin
    Result.Kind := 'annual';
    LCalc := CalcAnnualRefund(LPrincipal, ASub.PeriodStart, AToday, Integer(SettingInt('annual_cancel_fee_bps', ATx)), False, 0);
    Result.MonthsStarted := LCalc.MonthsStarted;
    Result.BalanceCents := LCalc.BalanceCents;
    Result.FeeCents := LCalc.FeeCents;
    Result.RefundCents := LCalc.RefundCents;
    if Result.RefundCents > LPaid - LRefunded then
      Result.RefundCents := LPaid - LRefunded;
    if Result.RefundCents < 0 then
      Result.RefundCents := 0;
    Result.EndsOn := Trunc(IncMonth(ASub.PeriodStart, LCalc.MonthsStarted));
    if Result.EndsOn > ASub.PeriodEnd then
      Result.EndsOn := ASub.PeriodEnd;
  end;
end;

function PlanToJson(const APlan: TCancelPlan; const ASub: TSubRow): TJSONObject;
begin
  Result := TJSONObject.Create;
  Result.AddPair('kind', APlan.Kind);
  Result.AddPair('refund_cents', TJSONNumber.Create(APlan.RefundCents));
  Result.AddPair('access_until', FormatIsoDate(APlan.EndsOn));
  Result.AddPair('first_purchase', TJSONBool.Create(APlan.FirstPurchase));
  if APlan.Kind = 'annual' then
  begin
    Result.AddPair('months_started', TJSONNumber.Create(APlan.MonthsStarted));
    Result.AddPair('balance_cents', TJSONNumber.Create(APlan.BalanceCents));
    Result.AddPair('fee_cents', TJSONNumber.Create(APlan.FeeCents));
  end;
  Result.AddPair('subscription_status', ASub.Status);
end;

function CancellationPreviewJson(const ACustomerId: Int64; const ANow: TDateTime): TJSONObject;
var
  LJson: string;
begin
  LJson := '';
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LSub: TSubRow;
      LPlan: TCancelPlan;
      LObj: TJSONObject;
    begin
      if not LoadLiveSub(ATx, ACustomerId, False, LSub) then
        raise EAdminHttp.Create(404, 'NO-SUBSCRIPTION', Pt('Este escrit'#$00F3'rio n'#$00E3'o tem assinatura.'));
      LPlan := PlanCancellation(ATx, LSub, UtcToBrtDate(ANow));
      LObj := PlanToJson(LPlan, LSub);
      try
        LJson := LObj.ToJSON;
      finally
        LObj.Free;
      end;
    end);
  Result := TJSONObject.ParseJSONValue(LJson) as TJSONObject;
end;

procedure HandleTaxAfterRefund(const AInvoiceId: Int64; const AFull: Boolean; const ANow: TDateTime); forward;

function CancelSubscription(const ACustomerId: Int64; const AActor: string; const ANow: TDateTime): TJSONObject;
var
  LResultJson: string;
  LRefundId: Int64;
  LRefundStatus: string;
  LObj: TJSONObject;
begin
  LResultJson := '';
  LRefundId := 0;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LSub: TSubRow;
      LPlan: TCancelPlan;
      LToday: TDateTime;
      LObj2: TJSONObject;
      LOwner, LEvent: string;
      LNewEnd: TDateTime;
    begin
      if not LoadLiveSub(ATx, ACustomerId, True, LSub) then
        raise EAdminHttp.Create(404, 'NO-SUBSCRIPTION', Pt('Este escrit'#$00F3'rio n'#$00E3'o tem assinatura.'));
      if LSub.CancelAtEnd then
        raise EAdminHttp.Create(409, 'ALREADY-CANCELING', Pt('O cancelamento j'#$00E1' foi pedido.'));
      LToday := UtcToBrtDate(ANow);
      LPlan := PlanCancellation(ATx, LSub, LToday);
      LOwner := CustomerOwnerEmail(ATx, ACustomerId);

      { o que ainda nao foi cobrado deixa de ser cobrado; mudanca de plano marcada perde o sentido }
      GDb.Execute('UPDATE invoices SET status = ''canceled'' WHERE subscription_id = CAST(:s AS bigint) AND status IN (''pending'', ''overdue'')',
        [PNum('s', LSub.Id)], ATx);
      GDb.Execute('UPDATE scheduled_changes SET status = ''canceled'', canceled_reason = ''subscription_canceled'' ' +
        'WHERE subscription_id = CAST(:s AS bigint) AND status IN (''scheduled'', ''held'')', [PNum('s', LSub.Id)], ATx);

      if LPlan.Kind = 'pending' then
      begin
        GDb.Execute('UPDATE subscriptions SET status = ''canceled'', canceled_at = CAST(:n AS timestamptz), cancel_reason = ''customer'' ' +
          'WHERE id = CAST(:s AS bigint)', [PTxt('n', IsoUtcMs(ANow)), PNum('s', LSub.Id)], ATx);
        AddSubscriptionEvent(ATx, LSub.Id, 'canceled', '{"kind":"pending","by":' + JsonQuote(AActor) + '}', ANow);
        { nunca foi paga: o uso do cupom volta a valer }
        ReleaseCouponOf(ATx, LSub.Id, ANow);
      end
      else if LPlan.Kind = 'withdrawal' then
      begin
        LNewEnd := LPlan.EndsOn;
        GDb.Execute('UPDATE subscriptions SET status = ''canceled'', canceled_at = CAST(:n AS timestamptz), cancel_reason = ''withdrawal'', ' +
          'cancel_requested_at = CAST(:n2 AS timestamptz), period_end = CAST(:pe AS date) WHERE id = CAST(:s AS bigint)',
          [PTxt('n', IsoUtcMs(ANow)), PTxt('n2', IsoUtcMs(ANow)), PTxt('pe', FormatIsoDate(LNewEnd)), PNum('s', LSub.Id)], ATx);
        AddSubscriptionEvent(ATx, LSub.Id, 'canceled', '{"kind":"withdrawal","by":' + JsonQuote(AActor) + ',"refund_cents":' +
          IntToStr(LPlan.RefundCents) + '}', ANow);
        { o acesso acaba agora: o Tramo e avisado na hora }
        QueueLicenseEvent(ATx, LSub.Id, 'license.canceled', ANow);
      end
      else
      begin
        { mensal: vale no fim do mes pago. anual: o acesso vai ate o fim do ultimo mes iniciado }
        LNewEnd := LPlan.EndsOn;
        if LNewEnd < LSub.PeriodStart then
          LNewEnd := LSub.PeriodStart;
        GDb.Execute('UPDATE subscriptions SET cancel_at_period_end = true, cancel_requested_at = CAST(:n AS timestamptz), ' +
          'period_end = CAST(:pe AS date) WHERE id = CAST(:s AS bigint)',
          [PTxt('n', IsoUtcMs(ANow)), PTxt('pe', FormatIsoDate(LNewEnd)), PNum('s', LSub.Id)], ATx);
        AddSubscriptionEvent(ATx, LSub.Id, 'cancel_requested', '{"kind":' + JsonQuote(LPlan.Kind) + ',"by":' + JsonQuote(AActor) +
          ',"access_until":' + JsonQuote(FormatIsoDate(LNewEnd)) + ',"refund_cents":' + IntToStr(LPlan.RefundCents) + '}', ANow);
        { a licenca segue ativa; so ganha a data em que acaba (cancels_at e o novo valid_until) }
        QueueLicenseEvent(ATx, LSub.Id, 'license.updated', ANow);
      end;

      if LPlan.RefundCents > 0 then
      begin
        if LPlan.Kind = 'withdrawal' then
          LEvent := 'withdrawal'
        else
          LEvent := 'annual_cancel';
        LRefundId := StrToInt64(QueryScalar('INSERT INTO refunds (invoice_id, subscription_id, amount_cents, reason, mp_payment_id, ' +
          'requested_by, created_at) VALUES (CAST(:i AS bigint), CAST(:s AS bigint), CAST(:a AS bigint), :r, :p, :by, ' +
          'CAST(:n AS timestamptz)) RETURNING CAST(id AS text)', [PNum('i', LPlan.InvoiceId), PNum('s', LSub.Id),
          PNum('a', LPlan.RefundCents), PTxt('r', LEvent), PTxt('p', LPlan.PaymentId), PTxt('by', Copy(AActor, 1, 80)),
          PTxt('n', IsoUtcMs(ANow))], ATx));
      end;
      QueueEmail(ATx, 'cancel_confirmed', ACustomerId, LOwner, '{"kind":' + JsonQuote(LPlan.Kind) + ',"access_until":' +
        JsonQuote(FormatIsoDate(LPlan.EndsOn)) + ',"refund_cents":' + IntToStr(LPlan.RefundCents) + '}',
        'cancel:' + IntToStr(LSub.Id), ANow);
      LObj2 := PlanToJson(LPlan, LSub);
      try
        LResultJson := LObj2.ToJSON;
      finally
        LObj2.Free;
      end;
    end);

  { o estorno e feito depois de gravar o cancelamento (chamada de rede fora da transacao) }
  LRefundStatus := '';
  if LRefundId > 0 then
    LRefundStatus := ExecuteRefund(LRefundId, ANow);
  LObj := TJSONObject.ParseJSONValue(LResultJson) as TJSONObject;
  if LRefundId > 0 then
  begin
    LObj.AddPair('refund_id', TJSONNumber.Create(LRefundId));
    LObj.AddPair('refund_status', LRefundStatus);
  end
  else
    LObj.AddPair('refund_status', TJSONNull.Create);
  Result := LObj;
end;

{ ---- estorno ---- }

function ExecuteRefund(const ARefundId: Int64; const ANow: TDateTime): string;
var
  LRow: TFwkRow;
  LInvoiceId, LSubId, LAmount: Int64;
  LPaymentId, LIdem, LStatus, LReason, LMpRefund, LOwnPay, LError: string;
  LCustomerId: Int64;
begin
  Result := '';
  if not GDb.QueryOne('SELECT r.id, r.invoice_id, r.subscription_id, r.amount_cents, r.reason, r.status, r.mp_payment_id, ' +
    'CAST(r.idempotency_key AS text) AS idem, i.customer_id, COALESCE(i.mp_payment_id, '''') AS own_pay FROM refunds r ' +
    'JOIN invoices i ON i.id = r.invoice_id WHERE r.id = CAST(:i AS bigint)', [PNum('i', ARefundId)], LRow) then
    Exit;
  try
    LInvoiceId := Int64(LRow['invoice_id']);
    LSubId := Int64(LRow['subscription_id']);
    LAmount := Int64(LRow['amount_cents']);
    LReason := VarText(LRow['reason']);
    LStatus := VarText(LRow['status']);
    LPaymentId := VarText(LRow['mp_payment_id']);
    LIdem := VarText(LRow['idem']);
    LCustomerId := Int64(LRow['customer_id']);
    LOwnPay := VarText(LRow['own_pay']);
  finally
    LRow.Free;
  end;
  if LStatus <> 'requested' then
    Exit(LStatus);

  LError := '';
  try
    LMpRefund := PaymentGateway.Refund(LPaymentId, LAmount, LIdem);
  except
    on E: EProviderError do
      LError := Copy(E.Message, 1, 300);
  end;
  if LError <> '' then
  begin
    RunTx(
      procedure(const ATx: IFwkTransaction)
      begin
        GDb.Execute('UPDATE refunds SET status = ''failed'', error = :e WHERE id = CAST(:i AS bigint) AND status = ''requested''',
          [PTxt('e', LError), PNum('i', ARefundId)], ATx);
        RaiseBillingException('refund_failed', 'refund:' + IntToStr(ARefundId), LCustomerId, LSubId, LInvoiceId, LPaymentId,
          '{"refund_id":' + IntToStr(ARefundId) + ',"amount_cents":' + IntToStr(LAmount) + ',"error":' + JsonQuote(LError) + '}',
          ANow, ATx);
      end);
    Exit('failed');
  end;

  Result := 'done';
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LRows: TFwkRowSet;
      LInv: TInvRow;
      LNewRefunded: Int64;
      LFull: Boolean;
    begin
      { so um fecha o estorno (se dois rodarem juntos, o segundo ve que ja foi fechado) }
      LRows := GDb.Query('UPDATE refunds SET status = ''done'', mp_refund_id = :m, done_at = CAST(:n AS timestamptz), error = '''' ' +
        'WHERE id = CAST(:i AS bigint) AND status = ''requested'' RETURNING id',
        [PTxt('m', LMpRefund), PTxt('n', IsoUtcMs(ANow)), PNum('i', ARefundId)], ATx);
      try
        if LRows.Count = 0 then
          Exit;
      finally
        LRows.Free;
      end;
      { o pagamento estornado e o da fatura (e nao um pagamento em duplicidade)? }
      if (LOwnPay = LPaymentId) and LoadInvoice(ATx, LInvoiceId, True, LInv) then
      begin
        LNewRefunded := LInv.RefundedCents + LAmount;
        if LNewRefunded > LInv.PaidCents then
          LNewRefunded := LInv.PaidCents;
        LFull := LNewRefunded >= LInv.PaidCents;
        if LFull then
          GDb.Execute('UPDATE invoices SET refunded_cents = CAST(:r AS bigint), status = ''refunded'' WHERE id = CAST(:i AS bigint)',
            [PNum('r', LNewRefunded), PNum('i', LInvoiceId)], ATx)
        else
          GDb.Execute('UPDATE invoices SET refunded_cents = CAST(:r AS bigint), status = ''partially_refunded'' WHERE id = CAST(:i AS bigint)',
            [PNum('r', LNewRefunded), PNum('i', LInvoiceId)], ATx);
      end;
      { fecha a excecao de estorno que falhou antes, se houver }
      GDb.Execute('UPDATE billing_exceptions SET status = ''resolved'', resolved_at = CAST(:n AS timestamptz), resolved_by = ''system'', ' +
        'resolution = ''refunded'' WHERE dedupe_key = :k AND status = ''open''',
        [PTxt('n', IsoUtcMs(ANow)), PTxt('k', 'refund:' + IntToStr(ARefundId))], ATx);
      { e as excecoes que pediam o estorno deste pagamento (duplicidade, valor diferente...): o dinheiro ja voltou }
      if LReason = 'duplicate_payment' then
        GDb.Execute('UPDATE billing_exceptions SET status = ''resolved'', resolved_at = CAST(:n AS timestamptz), resolved_by = ''system'', ' +
          'resolution = ''refunded'' WHERE payment_id = :p AND invoice_id = CAST(:i AS bigint) AND status = ''open'' AND kind IN ' +
          '(''duplicate_payment'', ''payment_closed_invoice'', ''amount_mismatch'', ''reactivation_conflict'', ''payment_reused'')',
          [PTxt('n', IsoUtcMs(ANow)), PTxt('p', LPaymentId), PNum('i', LInvoiceId)], ATx);
      QueueEmail(ATx, 'refund_done', LCustomerId, CustomerOwnerEmail(ATx, LCustomerId),
        '{"amount_cents":' + IntToStr(LAmount) + ',"reason":' + JsonQuote(LReason) + '}', 'refund:' + IntToStr(ARefundId), ANow);
      AddSubscriptionEvent(ATx, LSubId, 'refund_done', '{"refund_id":' + IntToStr(ARefundId) + ',"amount_cents":' + IntToStr(LAmount) +
        ',"reason":' + JsonQuote(LReason) + '}', ANow);
    end);
  if LOwnPay = LPaymentId then
    HandleTaxAfterRefund(LInvoiceId, QueryScalar('SELECT CAST(status = ''refunded'' AS text) FROM invoices WHERE id = CAST(:i AS bigint)',
      [PNum('i', LInvoiceId)]) = 'true', ANow);
end;

{ Estorno de uma fatura: a nota ainda nao emitida some; a emitida e cancelada no prazo; o resto vai para uma pessoa. }
procedure HandleTaxAfterRefund(const AInvoiceId: Int64; const AFull: Boolean; const ANow: TDateTime);
var
  LRow: TFwkRow;
  LTaxId, LCustomerId: Int64;
  LStatus, LExternal, LIssuedDay: string;
  LIssued: TDateTime;
  LWindow: Integer;
  LCancelError: string;
begin
  if not GDb.QueryOne('SELECT id, customer_id, status, external_id, CAST(CAST(issued_at AT TIME ZONE ''America/Sao_Paulo'' AS date) AS text) AS issued_day ' +
    'FROM tax_invoices WHERE invoice_id = CAST(:i AS bigint)', [PNum('i', AInvoiceId)], LRow) then
    Exit;
  try
    LTaxId := Int64(LRow['id']);
    LCustomerId := Int64(LRow['customer_id']);
    LStatus := VarText(LRow['status']);
    LExternal := VarText(LRow['external_id']);
    LIssuedDay := VarText(LRow['issued_day']);
  finally
    LRow.Free;
  end;
  if LStatus = 'canceled' then
    Exit;
  if (LStatus = 'pending') and AFull then
  begin
    { nunca saiu: nao sai mais }
    GDb.Execute('UPDATE tax_invoices SET status = ''canceled'', last_error = ''estorno antes da emissao'' WHERE id = CAST(:i AS bigint) ' +
      'AND status = ''pending''', [PNum('i', LTaxId)]);
    Exit;
  end;
  LWindow := Integer(SettingInt('tax_cancel_window_days'));
  LCancelError := '';
  if LExternal = 'BLING-MANUAL' then
    LCancelError := 'nota emitida direto no Bling: cancele la'
  else if (LStatus = 'issued') and AFull and ParseIsoDate(LIssuedDay, LIssued) and
    (Trunc(UtcToBrtDate(ANow)) - Trunc(LIssued) <= LWindow) then
  begin
    try
      TaxGateway.CancelNote(LExternal);
      GDb.Execute('UPDATE tax_invoices SET status = ''canceled'' WHERE id = CAST(:i AS bigint)', [PNum('i', LTaxId)]);
      Exit;
    except
      on E: EProviderError do
        LCancelError := Copy(E.Message, 1, 300);
    end;
  end;
  { estorno parcial, prazo vencido, nota que nao cancelou ou nota ainda a emitir com estorno parcial: uma pessoa decide }
  GDb.Execute('UPDATE tax_invoices SET status = ''review'', last_error = :e WHERE id = CAST(:i AS bigint) AND status <> ''canceled''',
    [PTxt('e', Copy('revisar: ' + LCancelError, 1, 300)), PNum('i', LTaxId)]);
  RaiseBillingException('tax_review', 'taxrev:' + IntToStr(LTaxId), LCustomerId, 0, AInvoiceId, '',
    '{"tax_invoice_id":' + IntToStr(LTaxId) + ',"full_refund":' + LowerCase(BoolToStr(AFull, True)) + '}', ANow);
end;

function RefundException(const AExceptionId: Int64; const AUser: string; const ANow: TDateTime): string;
var
  LRow: TFwkRow;
  LKind, LPaymentId, LStatus, LDetail, LExisting: string;
  LInvoiceId, LSubId, LAmount, LRefundId: Int64;
  LJson: TJSONValue;
begin
  if not GDb.QueryOne('SELECT kind, status, payment_id, COALESCE(invoice_id, 0) AS invoice_id, COALESCE(subscription_id, 0) AS sub_id, ' +
    'CAST(detail AS text) AS detail FROM billing_exceptions WHERE id = CAST(:i AS bigint)',
    [PNum('i', AExceptionId)], LRow) then
    raise EAdminHttp.Create(404, 'EXCEPTION-NOT-FOUND', Pt('Exce'#$00E7#$00E3'o n'#$00E3'o encontrada.'));
  try
    LKind := VarText(LRow['kind']);
    LStatus := VarText(LRow['status']);
    LPaymentId := VarText(LRow['payment_id']);
    LInvoiceId := Int64(LRow['invoice_id']);
    LSubId := Int64(LRow['sub_id']);
    LDetail := VarText(LRow['detail']);
  finally
    LRow.Free;
  end;
  if LStatus <> 'open' then
    raise EAdminHttp.Create(409, 'EXCEPTION-CLOSED', Pt('Esta exce'#$00E7#$00E3'o j'#$00E1' foi resolvida.'));

  LJson := TJSONObject.ParseJSONValue(LDetail);
  try
    if LKind = 'refund_failed' then
    begin
      { tenta de novo o mesmo estorno (mesma chave: o provedor nao estorna duas vezes) }
      if not (LJson is TJSONObject) or not JIntOf(JVal(TJSONObject(LJson), 'refund_id'), LRefundId) then
        raise EAdminHttp.Create(422, 'EXCEPTION-INVALID', Pt('A exce'#$00E7#$00E3'o n'#$00E3'o guarda o estorno.'));
      GDb.Execute('UPDATE refunds SET status = ''requested'' WHERE id = CAST(:i AS bigint) AND status = ''failed''',
        [PNum('i', LRefundId)]);
      Result := ExecuteRefund(LRefundId, ANow);
    end
    else if (LKind = 'duplicate_payment') or (LKind = 'payment_closed_invoice') or (LKind = 'amount_mismatch') or
      (LKind = 'reactivation_conflict') or (LKind = 'payment_reused') then
    begin
      if (not (LJson is TJSONObject)) or (not JIntOf(JVal(TJSONObject(LJson), 'amount_cents'), LAmount)) or (LAmount <= 0) or
        (LPaymentId = '') or (LInvoiceId = 0) or (LSubId = 0) then
        raise EAdminHttp.Create(422, 'EXCEPTION-INVALID', Pt('A exce'#$00E7#$00E3'o n'#$00E3'o tem o pagamento a estornar.'));
      { um pedido de estorno por pagamento: se ja existe (feito, pedido ou que falhou), reaproveita, com a mesma chave de
        idempotencia. Assim estornar de novo a mesma excecao, ou ela e a do estorno que falhou, nunca devolve duas vezes. }
      LExisting := '';
      RunTx(
        procedure(const ATx: IFwkTransaction)
        begin
          QueryScalar('SELECT CAST(id AS text) FROM invoices WHERE id = CAST(:i AS bigint) FOR UPDATE', [PNum('i', LInvoiceId)], ATx);
          LExisting := QueryScalar('SELECT CAST(id AS text) || ''|'' || status FROM refunds WHERE invoice_id = CAST(:i AS bigint) ' +
            'AND mp_payment_id = :p AND reason = ''duplicate_payment'' ORDER BY id DESC LIMIT 1',
            [PNum('i', LInvoiceId), PTxt('p', LPaymentId)], ATx);
          if LExisting = '' then
            LRefundId := StrToInt64(QueryScalar('INSERT INTO refunds (invoice_id, subscription_id, amount_cents, reason, mp_payment_id, ' +
              'requested_by, created_at) VALUES (CAST(:i AS bigint), CAST(:s AS bigint), CAST(:a AS bigint), :r, :p, :by, ' +
              'CAST(:n AS timestamptz)) RETURNING CAST(id AS text)', [PNum('i', LInvoiceId), PNum('s', LSubId), PNum('a', LAmount),
              PTxt('r', 'duplicate_payment'), PTxt('p', LPaymentId), PTxt('by', Copy(AUser, 1, 80)), PTxt('n', IsoUtcMs(ANow))], ATx))
          else
          begin
            LRefundId := StrToInt64(Copy(LExisting, 1, Pos('|', LExisting) - 1));
            GDb.Execute('UPDATE refunds SET status = ''requested'' WHERE id = CAST(:i AS bigint) AND status = ''failed''',
              [PNum('i', LRefundId)], ATx);
          end;
        end);
      Result := ExecuteRefund(LRefundId, ANow);
    end
    else
      raise EAdminHttp.Create(422, 'EXCEPTION-NO-REFUND', Pt('Este tipo de exce'#$00E7#$00E3'o n'#$00E3'o se resolve com estorno.'));
  finally
    LJson.Free;
  end;
  { fecha em nome de quem pediu o estorno (o estorno pode ja ter fechado esta excecao como "system") }
  if Result = 'done' then
    GDb.Execute('UPDATE billing_exceptions SET status = ''resolved'', resolved_at = CAST(:n AS timestamptz), resolved_by = :u, ' +
      'resolution = ''refunded'' WHERE id = CAST(:i AS bigint) AND (status = ''open'' OR (resolution = ''refunded'' AND resolved_by = ''system''))',
      [PTxt('n', IsoUtcMs(ANow)), PTxt('u', Copy(AUser, 1, 60)), PNum('i', AExceptionId)]);
end;

procedure ResolveException(const AExceptionId: Int64; const AUser, ANote: string; const ANow: TDateTime);
begin
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LRows: TFwkRowSet;
      LKind, LChange: string;
    begin
      LRows := GDb.Query('UPDATE billing_exceptions SET status = ''resolved'', resolved_at = CAST(:n AS timestamptz), resolved_by = :u, ' +
        'resolution = :r WHERE id = CAST(:i AS bigint) AND status = ''open'' RETURNING kind, COALESCE(detail ->> ''change_id'', '''') AS change_id',
        [PTxt('n', IsoUtcMs(ANow)), PTxt('u', Copy(AUser, 1, 60)), PTxt('r', Copy(ANote, 1, 500)), PNum('i', AExceptionId)], ATx);
      try
        if LRows.Count = 0 then
          raise EAdminHttp.Create(404, 'EXCEPTION-NOT-FOUND', Pt('Exce'#$00E7#$00E3'o n'#$00E3'o encontrada ou j'#$00E1' resolvida.'));
        LKind := VarText(LRows[0]['kind']);
        LChange := VarText(LRows[0]['change_id']);
      finally
        LRows.Free;
      end;
      { troca de plano parada por aviso que nao saiu: quem resolve assume o aviso (e fica registrado); a troca segue }
      if (LKind = 'plan_change_held') and (LChange <> '') then
        GDb.Execute('UPDATE scheduled_changes SET status = ''scheduled'', hold_reason = '''', notice_email_id = NULL ' +
          'WHERE id = CAST(:c AS bigint) AND status = ''held''', [PTxt('c', LChange)], ATx);
    end);
end;

end.
