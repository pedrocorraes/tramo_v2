unit AdminBillingU;

// Clientes, sessao de gestao do Socio, catalogo de venda, contratacao, links de pagamento e as consultas de assinatura,
// cobrancas e notas. A aplicacao de pagamentos, o cancelamento e os estornos estao em AdminPaymentU.
//
// Regras (REGRAS-DE-NEGOCIO.md):
//   - o preco, as parcelas e a versao vem SEMPRE do servidor (o corpo do pedido nunca traz valor);
//   - uma assinatura viva por escritorio; uma contratacao pendente (sem pagar) e substituida pela nova;
//   - equipe maior que o plano escolhido: contratacao recusada;
//   - toda renovacao e por link: o cliente recebe o endereco da pagina de pagamento (RenewalPayUrl), escolhe a forma e so
//     entao o link do Mercado Pago e criado (charge_mode auto ficou so no historico);
//   - o aceite dos Termos fica registrado (versao, quem, quando, de onde).

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

type
  TSubRow = record
    Id: Int64;
    CustomerId: Int64;
    PlanId: Int64;
    PlanVersionId: Int64;
    Status: string;
    Cycle: string;
    PriceCents: Int64;
    Method: string;
    Installments: Integer;
    ChargeMode: string;
    HasPeriod: Boolean;
    AnchorDate: TDateTime;
    PeriodStart: TDateTime;
    PeriodEnd: TDateTime;
    CancelAtEnd: Boolean;
    CancelReason: string;
    PastDueSince: TDateTime;
    HasPastDue: Boolean;
  end;

  TInvRow = record
    Id: Int64;
    PublicId: string;
    SubscriptionId: Int64;
    CustomerId: Int64;
    Kind: string;
    Status: string;
    VersionId: Int64;
    PrincipalCents: Int64;
    DueDate: TDateTime;
    HasPeriod: Boolean;
    PeriodStart: TDateTime;
    PeriodEnd: TDateTime;
    ChargeMode: string;
    Method: string;
    Installments: Integer;
    MpPaymentId: string;
    PaidCents: Int64;
    RefundedCents: Int64;
    { desconto de cupom dado nesta cobranca (PrincipalCents ja vem com ele descontado) }
    DiscountCents: Int64;
  end;

  { Quem esta do outro lado de uma sessao de gestao (o Socio de UM escritorio). }
  TMgmtSession = record
    LinkId: Int64;
    CustomerId: Int64;
    OfficeId: string;
    CustomerName: string;
    OwnerEmail: string;
    UserName: string;
    UserEmail: string;
    ActiveUsers: Integer;
    StorageGbUsed: Double;
  end;

function LoadSub(const ATx: IFwkTransaction; const AId: Int64; const ALock: Boolean; out ARow: TSubRow): Boolean;
{ A assinatura viva do cliente (qualquer situacao menos canceled); false se nao houver. }
function LoadLiveSub(const ATx: IFwkTransaction; const ACustomerId: Int64; const ALock: Boolean; out ARow: TSubRow): Boolean;
function LoadInvoice(const ATx: IFwkTransaction; const AId: Int64; const ALock: Boolean; out ARow: TInvRow): Boolean;
function LoadInvoiceByPublicId(const ATx: IFwkTransaction; const APublicId: string; const ALock: Boolean;
  out ARow: TInvRow): Boolean;

{ id do cliente pelo escritorio do Tramo; 0 se nao existir. }
function CustomerIdByOffice(const AOfficeId: string; const ATx: IFwkTransaction = nil): Int64;
function CustomerOwnerEmail(const ATx: IFwkTransaction; const ACustomerId: Int64): string;

{ Fim exclusivo do proximo periodo: a primeira data da serie ancora + k x passo que vem depois de AAfter. }
function NextPeriodEnd(const AAnchor: TDateTime; const AStepMonths: Integer; const AAfter: TDateTime): TDateTime;
function StepMonths(const ACycle: string): Integer;

{ POST /clientes (cria ou atualiza). Levanta EAdminHttp 422 VAL-CUSTOMER. Quem chama libera. }
function UpsertCustomer(const ABody: TJSONObject; out ACreated: Boolean): TJSONObject;
{ So o nome de um cliente que ja existe (o escritorio mudou o nome no app). Nao cria cliente. }
function RenameCustomer(const ABody: TJSONObject): TJSONObject;

{ POST /sessoes-gestao: link de uso unico (cinco minutos, por padrao). }
function CreateManagementLink(const ABody: TJSONObject): TJSONObject;
{ Troca o codigo do link por uma sessao (token Bearer). 401 LINK-INVALID se usado, vencido ou desconhecido. }
function ExchangeManagementCode(const ACode, AIp: string): TJSONObject;
function ManagementSession(const AToken: string; out ASession: TMgmtSession): Boolean;

{ Catalogo para vender: planos a venda com versao publicada e preco, parcelas do anual, se cabe a equipe. Texto JSON. }
function ManagementCatalogJson(const ASession: TMgmtSession): string;

{ POST /gestao/cupom: confere o cupom para o plano e o ciclo e mostra o desconto, sem gravar nada. 422 COUPON-... }
function PreviewCoupon(const ASession: TMgmtSession; const ABody: TJSONObject): TJSONObject;

{ POST /gestao/contratar. Devolve subscription, invoice e checkout. }
function ContractPlan(const ASession: TMgmtSession; const ABody: TJSONObject; const AIp, AUserAgent: string): TJSONObject;

{ Gera (ou reaproveita) o link de pagamento da fatura, com multa e juros do dia se estiver vencida. APublicId so serve se a
  fatura for do cliente ACustomerId (0 = qualquer, uso administrativo e pagina de pagamento). Na renovacao, AMethod e
  AInstallments sao a escolha do cliente ('' = a forma que ja esta na fatura); na primeira cobranca, nao mudam nada. }
function CreateInvoiceCheckout(const ACustomerId: Int64; const APublicId: string; const ANow: TDateTime;
  const AMethod: string = ''; const AInstallments: Integer = 0): TJSONObject;

{ O endereco da pagina em que o cliente escolhe como pagar uma renovacao; '' se o front nao tem endereco. }
function RenewalPayUrl(const APublicId: string): string;
{ GET /pagamento/<id>: o que a pagina de pagamento mostra (valor do dia, formas ligadas no painel, parcelas do anual).
  So renovacao: 404 INVOICE-NOT-FOUND para a primeira cobranca e para o que nao existe. }
function PaymentPageJson(const APublicId: string; const ANow: TDateTime): TJSONObject;

{ Consultas (texto JSON). }
function SubscriptionSummaryJson(const ACustomerId: Int64): string;
function InvoicesJson(const ACustomerId: Int64): string;
function TaxInvoicesJson(const ACustomerId: Int64): string;

{ Parcelas oferecidas hoje para um total (regra de parcelamento vigente). }
function InstallmentsJson(const ATx: IFwkTransaction; const ATotalCents: Int64; const ANow: TDateTime): TJSONObject;

implementation

uses
  System.Variants,
  System.DateUtils,
  System.StrUtils,
  System.Generics.Collections,
  AdminCalcU,
  AdminCatalogU,
  AdminClockU,
  AdminCouponU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminNotifyU,
  AdminPaymentU,
  AdminProviderU,
  AdminSettingsU,
  AdminUtilU;

{ ---- carregamento ---- }

function DateOrZero(const ARow: TFwkRow; const AName: string; out AHas: Boolean): TDateTime;
var
  LText: string;
begin
  LText := VarText(ARow[AName]);
  AHas := ParseIsoDate(LText, Result);
  if not AHas then
    Result := 0;
end;

const
  SUB_COLS =
    'id, customer_id, plan_id, plan_version_id, status, cycle, price_cents, payment_method, installments, charge_mode, ' +
    'CAST(anchor_date AS text) AS anchor_date, CAST(period_start AS text) AS period_start, CAST(period_end AS text) AS period_end, ' +
    'cancel_at_period_end, cancel_reason, CAST(past_due_since AS text) AS past_due_since';

function RowToSub(const ARow: TFwkRow): TSubRow;
var
  LHasAnchor, LHasStart, LHasEnd: Boolean;
begin
  Result.Id := Int64(ARow['id']);
  Result.CustomerId := Int64(ARow['customer_id']);
  Result.PlanId := Int64(ARow['plan_id']);
  Result.PlanVersionId := Int64(ARow['plan_version_id']);
  Result.Status := VarText(ARow['status']);
  Result.Cycle := VarText(ARow['cycle']);
  Result.PriceCents := Int64(ARow['price_cents']);
  Result.Method := VarText(ARow['payment_method']);
  Result.Installments := Integer(ARow['installments']);
  Result.ChargeMode := VarText(ARow['charge_mode']);
  Result.AnchorDate := DateOrZero(ARow, 'anchor_date', LHasAnchor);
  Result.PeriodStart := DateOrZero(ARow, 'period_start', LHasStart);
  Result.PeriodEnd := DateOrZero(ARow, 'period_end', LHasEnd);
  Result.HasPeriod := LHasAnchor and LHasStart and LHasEnd;
  Result.CancelAtEnd := Boolean(ARow['cancel_at_period_end']);
  Result.CancelReason := VarText(ARow['cancel_reason']);
  Result.PastDueSince := DateOrZero(ARow, 'past_due_since', Result.HasPastDue);
end;

function LoadSub(const ATx: IFwkTransaction; const AId: Int64; const ALock: Boolean; out ARow: TSubRow): Boolean;
var
  LRow: TFwkRow;
  LSql: string;
begin
  LSql := 'SELECT ' + SUB_COLS + ' FROM subscriptions WHERE id = CAST(:i AS bigint)';
  if ALock then
    LSql := LSql + ' FOR UPDATE';
  Result := GDb.QueryOne(LSql, [PNum('i', AId)], LRow, ATx);
  if Result then
    try
      ARow := RowToSub(LRow);
    finally
      LRow.Free;
    end;
end;

function LoadLiveSub(const ATx: IFwkTransaction; const ACustomerId: Int64; const ALock: Boolean; out ARow: TSubRow): Boolean;
var
  LRow: TFwkRow;
  LSql: string;
begin
  LSql := 'SELECT ' + SUB_COLS + ' FROM subscriptions WHERE customer_id = CAST(:c AS bigint) AND status <> ''canceled''';
  if ALock then
    LSql := LSql + ' FOR UPDATE';
  Result := GDb.QueryOne(LSql, [PNum('c', ACustomerId)], LRow, ATx);
  if Result then
    try
      ARow := RowToSub(LRow);
    finally
      LRow.Free;
    end;
end;

const
  INV_COLS =
    'id, CAST(public_id AS text) AS public_id, subscription_id, customer_id, kind, status, plan_version_id, principal_cents, ' +
    'CAST(due_date AS text) AS due_date, CAST(period_start AS text) AS period_start, CAST(period_end AS text) AS period_end, ' +
    'charge_mode, payment_method, installments, COALESCE(mp_payment_id, '''') AS mp_payment_id, COALESCE(paid_cents, 0) AS paid_cents, ' +
    'refunded_cents, discount_cents';

function RowToInv(const ARow: TFwkRow): TInvRow;
var
  LHasDue, LHasStart, LHasEnd: Boolean;
begin
  Result.Id := Int64(ARow['id']);
  Result.PublicId := VarText(ARow['public_id']);
  Result.SubscriptionId := Int64(ARow['subscription_id']);
  Result.CustomerId := Int64(ARow['customer_id']);
  Result.Kind := VarText(ARow['kind']);
  Result.Status := VarText(ARow['status']);
  Result.VersionId := Int64(ARow['plan_version_id']);
  Result.PrincipalCents := Int64(ARow['principal_cents']);
  Result.DueDate := DateOrZero(ARow, 'due_date', LHasDue);
  Result.PeriodStart := DateOrZero(ARow, 'period_start', LHasStart);
  Result.PeriodEnd := DateOrZero(ARow, 'period_end', LHasEnd);
  Result.HasPeriod := LHasStart and LHasEnd;
  Result.ChargeMode := VarText(ARow['charge_mode']);
  Result.Method := VarText(ARow['payment_method']);
  Result.Installments := Integer(ARow['installments']);
  Result.MpPaymentId := VarText(ARow['mp_payment_id']);
  Result.PaidCents := Int64(ARow['paid_cents']);
  Result.RefundedCents := Int64(ARow['refunded_cents']);
  Result.DiscountCents := Int64(ARow['discount_cents']);
end;

function LoadInvoice(const ATx: IFwkTransaction; const AId: Int64; const ALock: Boolean; out ARow: TInvRow): Boolean;
var
  LRow: TFwkRow;
  LSql: string;
begin
  LSql := 'SELECT ' + INV_COLS + ' FROM invoices WHERE id = CAST(:i AS bigint)';
  if ALock then
    LSql := LSql + ' FOR UPDATE';
  Result := GDb.QueryOne(LSql, [PNum('i', AId)], LRow, ATx);
  if Result then
    try
      ARow := RowToInv(LRow);
    finally
      LRow.Free;
    end;
end;

function LoadInvoiceByPublicId(const ATx: IFwkTransaction; const APublicId: string; const ALock: Boolean;
  out ARow: TInvRow): Boolean;
var
  LRow: TFwkRow;
  LSql, LId: string;
begin
  Result := False;
  LId := NormalizeUuid(APublicId);
  if LId = '' then
    Exit;
  LSql := 'SELECT ' + INV_COLS + ' FROM invoices WHERE public_id = CAST(:p AS uuid)';
  if ALock then
    LSql := LSql + ' FOR UPDATE';
  Result := GDb.QueryOne(LSql, [PTxt('p', LId)], LRow, ATx);
  if Result then
    try
      ARow := RowToInv(LRow);
    finally
      LRow.Free;
    end;
end;

function CustomerIdByOffice(const AOfficeId: string; const ATx: IFwkTransaction): Int64;
var
  LId: string;
begin
  Result := 0;
  LId := NormalizeUuid(AOfficeId);
  if LId = '' then
    Exit;
  Result := StrToInt64Def(QueryScalar('SELECT CAST(id AS text) FROM customers WHERE office_id = CAST(:o AS uuid)',
    [PTxt('o', LId)], ATx), 0);
end;

function CustomerOwnerEmail(const ATx: IFwkTransaction; const ACustomerId: Int64): string;
begin
  Result := QueryScalar('SELECT owner_email FROM customers WHERE id = CAST(:c AS bigint)', [PNum('c', ACustomerId)], ATx);
end;

function StepMonths(const ACycle: string): Integer;
begin
  if ACycle = 'annual' then
    Result := 12
  else
    Result := 1;
end;

function NextPeriodEnd(const AAnchor: TDateTime; const AStepMonths: Integer; const AAfter: TDateTime): TDateTime;
var
  K: Integer;
begin
  for K := 1 to 5000 do
  begin
    Result := Trunc(IncMonth(Trunc(AAnchor), K * AStepMonths));
    if Result > Trunc(AAfter) then
      Exit;
  end;
  Result := Trunc(IncMonth(Trunc(AAfter), AStepMonths));
end;

{ ---- cliente ---- }

function BodyTextReq(const ABody: TJSONObject; const AName: string; const AMax: Integer; const ARequired: Boolean): string;
var
  LVal: TJSONValue;
begin
  LVal := JVal(ABody, AName);
  if JIsNull(LVal) then
  begin
    if ARequired then
      raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Format(Pt('%s '#$00E9' obrigat'#$00F3'rio.'), [AName]));
    Exit('');
  end;
  if not (LVal is TJSONString) then
    raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Format(Pt('%s precisa ser um texto.'), [AName]));
  Result := CleanText(TJSONString(LVal).Value, AMax + 1);
  if ARequired and (Result = '') then
    raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Format(Pt('%s '#$00E9' obrigat'#$00F3'rio.'), [AName]));
  if Length(Result) > AMax then
    raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Format(Pt('%s aceita no m'#$00E1'ximo %d caracteres.'), [AName, AMax]));
end;

const
  CUSTOMER_JSON =
    'jsonb_build_object(''tramo_office_id'', c.office_id, ''name'', c.name, ''owner_name'', c.owner_name, ' +
    '''owner_email'', c.owner_email, ''document'', c.document, ''phone'', c.phone, ''address'', c.address, ' +
    '''trial_ends_at'', %s, ''active_users'', c.active_users, ''storage_gb_used'', c.storage_gb_used, ' +
    '''created_at'', %s, ''updated_at'', %s)';

function CustomerJsonExpr: string;
begin
  Result := Format(CUSTOMER_JSON, [SqlIso('c.trial_ends_at'), SqlIso('c.created_at'), SqlIso('c.updated_at')]);
end;

function RenameCustomer(const ABody: TJSONObject): TJSONObject;
var
  LOffice, LName: string;
  LCount: Integer;
begin
  LOffice := NormalizeUuid(JStr(ABody, 'tramo_office_id'));
  LName := BodyTextReq(ABody, 'office_name', 160, True);
  if LOffice = '' then
    raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Pt('tramo_office_id inv\u00E1lido.'));
  LCount := GDb.Execute('UPDATE customers SET name = :n, updated_at = now() WHERE office_id = CAST(:o AS uuid)',
    [PTxt('n', LName), PTxt('o', LOffice)]);
  Result := TJSONObject.Create;
  Result.AddPair('renamed', TJSONBool.Create(LCount > 0));
end;

function UpsertCustomer(const ABody: TJSONObject; out ACreated: Boolean): TJSONObject;
var
  LOffice, LName, LOwner, LEmail, LDoc, LPhone, LAddress, LTrialText: string;
  LAddr, LSrc: TJSONObject;
  LKey: string;
  LTrial: TDateTime;
  LVal: TJSONValue;
  LTrialIso, LJson: string;
  LCreated: Boolean;
begin
  LOffice := NormalizeUuid(BodyTextReq(ABody, 'tramo_office_id', 40, True));
  if LOffice = '' then
    raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Pt('tramo_office_id precisa ser um UUID.'));
  LName := BodyTextReq(ABody, 'office_name', 160, True);
  LOwner := BodyTextReq(ABody, 'owner_name', 160, True);
  LEmail := LowerCase(BodyTextReq(ABody, 'owner_email', 160, True));
  if not IsValidEmail(LEmail) then
    raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Pt('owner_email n'#$00E3'o '#$00E9' um e-mail v'#$00E1'lido.'));
  LDoc := OnlyDigits(BodyTextReq(ABody, 'document', 30, True));
  if not IsValidDocument(LDoc) then
    raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Pt('document precisa ser um CPF ou CNPJ v'#$00E1'lido.'));
  LPhone := BodyTextReq(ABody, 'phone', 30, False);

  LAddr := TJSONObject.Create;
  try
    LVal := JVal(ABody, 'address');
    if not JIsNull(LVal) then
    begin
      if not (LVal is TJSONObject) then
        raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Pt('address precisa ser um objeto.'));
      LSrc := TJSONObject(LVal);
      for LKey in ['street', 'number', 'complement', 'district', 'city', 'state', 'zip'] do
        if JHas(LSrc, LKey) then
        begin
          if not (JVal(LSrc, LKey) is TJSONString) then
            raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Format(Pt('address.%s precisa ser um texto.'), [LKey]));
          LAddr.AddPair(LKey, CleanText(JStr(LSrc, LKey), 100));
        end;
    end;
    LAddress := LAddr.ToJSON;
  finally
    LAddr.Free;
  end;

  LTrialIso := '';
  LVal := JVal(ABody, 'trial_ends_at');
  if not JIsNull(LVal) then
  begin
    if not (LVal is TJSONString) then
      raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Pt('trial_ends_at precisa ser uma data e hora (AAAA-MM-DDTHH:MM:SSZ).'));
    LTrialText := TJSONString(LVal).Value;
    if not TryParseIsoInstant(LTrialText, LTrial) then
      raise EAdminHttp.Create(422, 'VAL-CUSTOMER', Pt('trial_ends_at precisa ser uma data e hora (AAAA-MM-DDTHH:MM:SSZ).'));
    LTrialIso := IsoUtcMs(LTrial);
  end;

  LCreated := False;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LId: string;
    begin
      LId := QueryScalar('SELECT CAST(id AS text) FROM customers WHERE office_id = CAST(:o AS uuid) FOR UPDATE',
        [PTxt('o', LOffice)], ATx);
      if LId = '' then
      begin
        LCreated := True;
        GDb.Execute('INSERT INTO customers (office_id, name, owner_name, owner_email, document, phone, address, trial_ends_at) ' +
          'VALUES (CAST(:o AS uuid), :n, :on, :em, :d, :ph, CAST(:ad AS jsonb), CAST(NULLIF(:t, '''') AS timestamptz))',
          [PTxt('o', LOffice), PTxt('n', LName), PTxt('on', LOwner), PTxt('em', LEmail), PTxt('d', LDoc), PTxt('ph', LPhone),
           PTxt('ad', LAddress), PTxt('t', LTrialIso)], ATx);
      end
      else
        GDb.Execute('UPDATE customers SET name = :n, owner_name = :on, owner_email = :em, document = :d, phone = :ph, ' +
          'address = CAST(:ad AS jsonb), trial_ends_at = COALESCE(CAST(NULLIF(:t, '''') AS timestamptz), trial_ends_at), updated_at = now() ' +
          'WHERE id = CAST(:i AS bigint)',
          [PTxt('n', LName), PTxt('on', LOwner), PTxt('em', LEmail), PTxt('d', LDoc), PTxt('ph', LPhone), PTxt('ad', LAddress),
           PTxt('t', LTrialIso), PTxt('i', LId)], ATx);
      LJson := QueryJsonText('SELECT CAST(' + CustomerJsonExpr + ' AS text) AS j FROM customers c WHERE c.office_id = CAST(:o AS uuid)',
        [PTxt('o', LOffice)], ATx);
    end);
  ACreated := LCreated;
  Result := TJSONObject.ParseJSONValue(LJson) as TJSONObject;
end;

{ ---- sessao de gestao ---- }

function MgmtTtl(const AKey: string; const ADefault, AMin, AMax: Integer): Integer;
begin
  Result := Round(GCfg.GetNumber(AKey, ADefault));
  if Result < AMin then
    Result := AMin;
  if Result > AMax then
    Result := AMax;
end;

function CreateManagementLink(const ABody: TJSONObject): TJSONObject;
var
  LOffice, LUserName, LUserEmail, LCode, LFront, LExpires: string;
  LCustomerId: Int64;
  LUsers: Int64;
  LStorage: Double;
  LVal: TJSONValue;
  LTtl: Integer;
begin
  LOffice := NormalizeUuid(JStr(ABody, 'tramo_office_id'));
  if LOffice = '' then
    raise EAdminHttp.Create(422, 'VAL-LINK', Pt('tramo_office_id precisa ser um UUID.'));
  LCustomerId := CustomerIdByOffice(LOffice);
  if LCustomerId = 0 then
    raise EAdminHttp.Create(404, 'CUSTOMER-NOT-FOUND', Pt('Esse escrit'#$00F3'rio n'#$00E3'o est'#$00E1' cadastrado (use POST /clientes antes).'));
  LUserName := BodyTextReq(ABody, 'user_name', 160, False);
  LUserEmail := LowerCase(BodyTextReq(ABody, 'user_email', 160, False));
  if (LUserEmail <> '') and (not IsValidEmail(LUserEmail)) then
    raise EAdminHttp.Create(422, 'VAL-LINK', Pt('user_email n'#$00E3'o '#$00E9' um e-mail v'#$00E1'lido.'));
  LVal := JVal(ABody, 'active_users');
  if (not JIntOf(LVal, LUsers)) or (LUsers < 0) or (LUsers > 100000) then
    raise EAdminHttp.Create(422, 'VAL-LINK', Pt('active_users precisa ser um n'#$00FA'mero inteiro (usu'#$00E1'rios ativos hoje).'));
  LStorage := 0;
  LVal := JVal(ABody, 'storage_gb_used');
  if not JIsNull(LVal) then
  begin
    if not (LVal is TJSONNumber) then
      raise EAdminHttp.Create(422, 'VAL-LINK', Pt('storage_gb_used precisa ser um n'#$00FA'mero.'));
    LStorage := TJSONNumber(LVal).AsDouble;
    if (LStorage < 0) or (LStorage > 100000000) then
      raise EAdminHttp.Create(422, 'VAL-LINK', Pt('storage_gb_used fora do limite.'));
  end;
  LTtl := MgmtTtl('management.link_ttl_minutes', 5, 1, 60);
  LCode := SecureRandomHex(32);
  LExpires := '';
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      GDb.Execute('UPDATE customers SET active_users = CAST(:u AS integer), storage_gb_used = CAST(:g AS numeric), updated_at = now() ' +
        'WHERE id = CAST(:c AS bigint)', [PNum('u', LUsers), PTxt('g', StringReplace(FloatToStr(LStorage), ',', '.', [])),
        PNum('c', LCustomerId)], ATx);
      LExpires := QueryScalar('INSERT INTO management_links (code_hash, customer_id, user_name, user_email, active_users, ' +
        'storage_gb_used, expires_at) VALUES (:h, CAST(:c AS bigint), :un, :ue, CAST(:u AS integer), CAST(:g AS numeric), ' +
        'now() + (CAST(:t AS integer) * interval ''1 minute'')) RETURNING ' + SqlIso('expires_at'),
        [PTxt('h', Sha256Hex(LCode)), PNum('c', LCustomerId), PTxt('un', LUserName), PTxt('ue', LUserEmail), PNum('u', LUsers),
         PTxt('g', StringReplace(FloatToStr(LStorage), ',', '.', [])), PNum('t', LTtl)], ATx);
    end);
  LFront := Trim(GCfg.Get('management.front_url', ''));
  Result := TJSONObject.Create;
  Result.AddPair('code', LCode);
  if LFront = '' then
    Result.AddPair('url', '')
  else
    Result.AddPair('url', LFront + '?codigo=' + LCode);
  Result.AddPair('expires_at', LExpires);
  Result.AddPair('single_use', TJSONBool.Create(True));
end;

function ExchangeManagementCode(const ACode, AIp: string): TJSONObject;
var
  LToken, LExpires, LJson: string;
  LHash: string;
  LSessionMin: Integer;
begin
  LHash := Sha256Hex(Trim(ACode));
  LToken := SecureRandomHex(32);
  LSessionMin := MgmtTtl('management.session_minutes', 120, 5, 720);
  LJson := '';
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LRow: TFwkRow;
      LId: Int64;
    begin
      if not GDb.QueryOne('SELECT id, used_at IS NOT NULL AS used, expires_at <= now() AS expired FROM management_links ' +
        'WHERE code_hash = :h FOR UPDATE', [PTxt('h', LHash)], LRow, ATx) then
        raise EAdminHttp.Create(401, 'LINK-INVALID', Pt('Link inv'#$00E1'lido ou vencido. Pe'#$00E7'a outro pelo Tramo.'));
      try
        LId := Int64(LRow['id']);
        if Boolean(LRow['used']) or Boolean(LRow['expired']) then
          raise EAdminHttp.Create(401, 'LINK-INVALID', Pt('Link inv'#$00E1'lido ou vencido. Pe'#$00E7'a outro pelo Tramo.'));
      finally
        LRow.Free;
      end;
      LExpires := QueryScalar('UPDATE management_links SET used_at = now(), token_hash = :t, last_ip = :ip, ' +
        'session_expires_at = now() + (CAST(:m AS integer) * interval ''1 minute'') WHERE id = CAST(:i AS bigint) RETURNING ' +
        SqlIso('session_expires_at'), [PTxt('t', Sha256Hex(LToken)), PTxt('ip', Copy(AIp, 1, 64)), PNum('m', LSessionMin),
        PNum('i', LId)], ATx);
      LJson := QueryJsonText('SELECT CAST(jsonb_build_object(''office'', jsonb_build_object(''tramo_office_id'', c.office_id, ' +
        '''name'', c.name), ''user'', jsonb_build_object(''name'', l.user_name, ''email'', l.user_email), ''team'', ' +
        'jsonb_build_object(''active_users'', l.active_users, ''storage_gb_used'', l.storage_gb_used)) AS text) AS j ' +
        'FROM management_links l JOIN customers c ON c.id = l.customer_id WHERE l.id = CAST(:i AS bigint)',
        [PNum('i', LId)], ATx);
    end);
  Result := TJSONObject.ParseJSONValue(LJson) as TJSONObject;
  Result.AddPair('token', LToken);
  Result.AddPair('expires_at', LExpires);
end;

function ManagementSession(const AToken: string; out ASession: TMgmtSession): Boolean;
var
  LRow: TFwkRow;
begin
  Result := False;
  if Length(AToken) < 32 then
    Exit;
  if not GDb.QueryOne('SELECT l.id, l.customer_id, CAST(c.office_id AS text) AS office_id, c.name, c.owner_email, l.user_name, ' +
    'l.user_email, l.active_users, CAST(l.storage_gb_used AS text) AS storage FROM management_links l ' +
    'JOIN customers c ON c.id = l.customer_id WHERE l.token_hash = :h AND l.session_expires_at > now()',
    [PTxt('h', Sha256Hex(AToken))], LRow) then
    Exit;
  try
    ASession.LinkId := Int64(LRow['id']);
    ASession.CustomerId := Int64(LRow['customer_id']);
    ASession.OfficeId := VarText(LRow['office_id']);
    ASession.CustomerName := VarText(LRow['name']);
    ASession.OwnerEmail := VarText(LRow['owner_email']);
    ASession.UserName := VarText(LRow['user_name']);
    ASession.UserEmail := VarText(LRow['user_email']);
    ASession.ActiveUsers := Integer(LRow['active_users']);
    ASession.StorageGbUsed := StrToFloatDef(StringReplace(VarText(LRow['storage']), '.', FormatSettings.DecimalSeparator, []), 0);
  finally
    LRow.Free;
  end;
  Result := True;
end;

{ ---- parcelas e catalogo ---- }

function InstallmentsJson(const ATx: IFwkTransaction; const ATotalCents: Int64; const ANow: TDateTime): TJSONObject;
var
  LRow: TFwkRow;
  LMax: Integer;
  LMin: Int64;
  LOptions: TArray<TInstallmentOption>;
  LArr: TJSONArray;
  LItem: TJSONObject;
  I: Integer;
begin
  LMax := 1;
  LMin := 0;
  if GDb.QueryOne('SELECT max_installments, min_installment_cents FROM installment_rules WHERE valid_from <= CAST(:n AS timestamptz) ' +
    'ORDER BY valid_from DESC, id DESC LIMIT 1', [PTxt('n', IsoUtcMs(ANow))], LRow, ATx) then
    try
      LMax := Integer(LRow['max_installments']);
      LMin := Int64(LRow['min_installment_cents']);
    finally
      LRow.Free;
    end;
  LOptions := InstallmentOptions(ATotalCents, LMin, LMax);
  LArr := TJSONArray.Create;
  for I := 0 to High(LOptions) do
  begin
    LItem := TJSONObject.Create;
    LItem.AddPair('n', TJSONNumber.Create(LOptions[I].N));
    LItem.AddPair('first_cents', TJSONNumber.Create(LOptions[I].FirstCents));
    LItem.AddPair('other_cents', TJSONNumber.Create(LOptions[I].OtherCents));
    LArr.AddElement(LItem);
  end;
  Result := TJSONObject.Create;
  Result.AddPair('max', TJSONNumber.Create(Length(LOptions)));
  Result.AddPair('options', LArr);
end;

function UsersLimitOf(const ASnap: TSnap): Int64;
begin
  { sem limite = High(Int64); nao definido = 0 }
  Result := ASnap.LimitNum('max_users');
end;

{ Os dias para desistir da primeira compra com o dinheiro de volta. So para quem ainda nao teve assinatura: e a mesma
  condicao do cancelamento (AdminPaymentU). 0 = sem esse direito. }
function RefundDaysOffered(const ACustomerId: Int64): Int64;
begin
  Result := 0;
  if QueryScalar('SELECT CAST(count(*) AS text) FROM subscriptions WHERE customer_id = CAST(:c AS bigint) AND started_at IS NOT NULL',
    [PNum('c', ACustomerId)]) = '0' then
    Result := SettingInt('first_purchase_refund_days');
end;

function ManagementCatalogJson(const ASession: TMgmtSession): string;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LSnap: TSnap;
  LMeta: TList<TResMeta>;
  LRes: TResMeta;
  LRoot, LPlan, LPrices, LFeatures, LLimits: TJSONObject;
  LPlans, LMethods: TJSONArray;
  LLimit: Int64;
  LNow: TDateTime;
  LCurrent, LMethod: string;
begin
  LNow := BillingNowUtc;
  LRoot := TJSONObject.Create;
  LPlans := TJSONArray.Create;
  LRoot.AddPair('plans', LPlans);
  LMeta := nil;
  try
    LMeta := LoadMeta(nil);
    LCurrent := QueryScalar('SELECT p.code FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.customer_id = CAST(:c AS bigint) ' +
      'AND s.status <> ''canceled''', [PNum('c', ASession.CustomerId)]);
    if LCurrent = '' then
      LRoot.AddPair('current_plan', TJSONNull.Create)
    else
      LRoot.AddPair('current_plan', LCurrent);
    { os nomes das funcoes como estao no painel, para a comparacao entre os planos }
    LRoot.AddPair('features', FeatureTextsJson(nil));
    { as formas de pagamento ligadas no painel (Configuracoes) }
    LMethods := TJSONArray.Create;
    LRoot.AddPair('payment_methods', LMethods);
    for LMethod in EnabledPaymentMethods do
      LMethods.Add(LMethod);
    { a garantia mostrada ao lado do pagamento }
    LRoot.AddPair('refund_days', TJSONNumber.Create(RefundDaysOffered(ASession.CustomerId)));
    LRoot.AddPair('team', TJSONObject.Create.AddPair('active_users', TJSONNumber.Create(ASession.ActiveUsers))
      .AddPair('storage_gb_used', TJSONNumber.Create(ASession.StorageGbUsed)));
    LRows := GDb.Query('SELECT p.code, p.name, v.id AS vid, v.number FROM plans p JOIN plan_versions v ON v.plan_id = p.id ' +
      'AND v.status = ''published'' WHERE p.kind = ''plan'' AND p.on_sale ORDER BY p.sort, p.id', nil);
    try
      for LRow in LRows do
      begin
        LSnap := LoadSnapById(nil, Int64(LRow['vid']));
        try
          if (LSnap.Monthly = 0) and (LSnap.Annual = 0) then
            Continue;   { sem preco nao se vende }
          LPlan := TJSONObject.Create;
          LPlans.AddElement(LPlan);
          LPlan.AddPair('code', VarText(LRow['code']));
          LPlan.AddPair('name', VarText(LRow['name']));
          LPlan.AddPair('version', TJSONNumber.Create(Integer(LRow['number'])));
          LPrices := TJSONObject.Create;
          if LSnap.Monthly > 0 then
            LPrices.AddPair('monthly', TJSONNumber.Create(LSnap.Monthly))
          else
            LPrices.AddPair('monthly', TJSONNull.Create);
          if LSnap.Annual > 0 then
            LPrices.AddPair('annual', TJSONNumber.Create(LSnap.Annual))
          else
            LPrices.AddPair('annual', TJSONNull.Create);
          LPlan.AddPair('prices', LPrices);
          if LSnap.Annual > 0 then
            LPlan.AddPair('annual_installments', InstallmentsJson(nil, LSnap.Annual, LNow))
          else
            LPlan.AddPair('annual_installments', TJSONNull.Create);
          LFeatures := TJSONObject.Create;
          LLimits := TJSONObject.Create;
          for LRes in LMeta do
            if LRes.Kind = 'feature' then
              LFeatures.AddPair(LRes.Key, TJSONBool.Create(LSnap.FeatureOn(LRes.Key)))
            else if LSnap.LimitNum(LRes.Key) = High(Int64) then
              LLimits.AddPair(LRes.Key, TJSONNull.Create)
            else
              LLimits.AddPair(LRes.Key, TJSONNumber.Create(LSnap.LimitNum(LRes.Key)));
          LPlan.AddPair('resources', TJSONObject.Create.AddPair('features', LFeatures).AddPair('limits', LLimits));
          LLimit := UsersLimitOf(LSnap);
          LPlan.AddPair('fits_team', TJSONBool.Create(ASession.ActiveUsers <= LLimit));
        finally
          LSnap.Free;
        end;
      end;
    finally
      LRows.Free;
    end;
    Result := LRoot.ToJSON;
  finally
    LMeta.Free;
    LRoot.Free;
  end;
end;

{ ---- contratar ---- }

function LateFor(const APrincipal: Int64; const ADue: TDateTime; const AToday: TDateTime; const ATx: IFwkTransaction): TLateResult;
begin
  Result := CalcLate(APrincipal, ADue, AToday, Integer(SettingInt('late_fee_bps', ATx)),
    Integer(SettingInt('late_interest_monthly_bps', ATx)));
end;

function PreviewCoupon(const ASession: TMgmtSession; const ABody: TJSONObject): TJSONObject;
var
  LPlanCode, LCycle, LCode: string;
  LNow: TDateTime;
  LOut: TJSONObject;
begin
  LPlanCode := LowerCase(Trim(JStr(ABody, 'plan_code')));
  LCycle := LowerCase(Trim(JStr(ABody, 'cycle')));
  LCode := NormalizeCouponCode(JStr(ABody, 'code'));
  if LCode = '' then
    raise EAdminHttp.Create(422, 'VAL-COUPON', Pt('Digite o c'#$00F3'digo do cupom.'));
  if not IsValidPlanCode(LPlanCode) then
    raise EAdminHttp.Create(422, 'VAL-COUPON', Pt('plan_code '#$00E9' obrigat'#$00F3'rio.'));
  if (LCycle <> 'monthly') and (LCycle <> 'annual') then
    raise EAdminHttp.Create(422, 'VAL-COUPON', Pt('cycle precisa ser monthly ou annual.'));
  LNow := BillingNowUtc;
  LOut := nil;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LPlan: TPlanRow;
      LSnap: TSnap;
      LPrice: Int64;
      LCoupon: TCoupon;
      LOpts: TJSONObject;
    begin
      LPlan := LoadPlan(ATx, LPlanCode, False);
      if (LPlan.Kind <> 'plan') or (QueryScalar('SELECT CAST(on_sale AS text) FROM plans WHERE id = CAST(:p AS bigint)',
        [PNum('p', LPlan.Id)], ATx) <> 'true') then
        raise EAdminHttp.Create(422, 'NOT-FOR-SALE', Pt('Este plano n'#$00E3'o est'#$00E1' '#$00E0' venda.'));
      LSnap := LoadSnapByStatus(ATx, LPlan.Id, 'published');
      if LSnap = nil then
        raise EAdminHttp.Create(422, 'NOT-FOR-SALE', Pt('Este plano n'#$00E3'o est'#$00E1' '#$00E0' venda.'));
      try
        if LCycle = 'annual' then
          LPrice := LSnap.Annual
        else
          LPrice := LSnap.Monthly;
      finally
        LSnap.Free;
      end;
      if LPrice <= 0 then
        raise EAdminHttp.Create(422, 'NO-PRICE', Pt('Este plano n'#$00E3'o tem pre'#$00E7'o para esse ciclo.'));
      LCoupon := CheckCoupon(ATx, LCode, ASession.CustomerId, LPlan.Id, LCycle, LNow);
      LOut := CouponPreviewJson(LCoupon, LPrice);
      if LCycle = 'annual' then
      begin
        LOpts := InstallmentsJson(ATx, LPrice - CouponDiscountCents(LCoupon.Kind, LCoupon.PercentBps, LCoupon.AmountCents, LPrice), LNow);
        LOut.AddPair('installments', LOpts);
      end;
    end);
  Result := LOut;
end;

function ContractPlan(const ASession: TMgmtSession; const ABody: TJSONObject; const AIp, AUserAgent: string): TJSONObject;
var
  LPlanCode, LCycle, LMethod, LTerms, LCouponCode: string;
  LInstallments: Int64;
  LVal: TJSONValue;
  LNow: TDateTime;
  LInvoiceId, LSubId: string;
  LCheckout: TJSONObject;
  LSubJson, LInvJson: string;
  LFree: Boolean;
begin
  LFree := False;
  LPlanCode := LowerCase(Trim(JStr(ABody, 'plan_code')));
  LCycle := LowerCase(Trim(JStr(ABody, 'cycle')));
  LMethod := LowerCase(Trim(JStr(ABody, 'payment_method')));
  LTerms := CleanText(JStr(ABody, 'terms_version'), 40);
  LCouponCode := NormalizeCouponCode(JStr(ABody, 'coupon_code'));
  if not IsValidPlanCode(LPlanCode) then
    raise EAdminHttp.Create(422, 'VAL-CONTRACT', Pt('plan_code '#$00E9' obrigat'#$00F3'rio.'));
  if (LCycle <> 'monthly') and (LCycle <> 'annual') then
    raise EAdminHttp.Create(422, 'VAL-CONTRACT', Pt('cycle precisa ser monthly ou annual.'));
  if (LMethod <> 'card') and (LMethod <> 'pix') and (LMethod <> 'boleto') then
    raise EAdminHttp.Create(422, 'VAL-CONTRACT', Pt('payment_method precisa ser card, pix ou boleto.'));
  if not PaymentMethodEnabled(LMethod) then
    raise EAdminHttp.Create(422, 'METHOD-UNAVAILABLE', Pt('Esta forma de pagamento n'#$00E3'o est'#$00E1' dispon'#$00ED'vel. Escolha outra.'));
  LInstallments := 1;
  LVal := JVal(ABody, 'installments');
  if not JIsNull(LVal) then
    if (not JIntOf(LVal, LInstallments)) or (LInstallments < 1) or (LInstallments > 12) then
      raise EAdminHttp.Create(422, 'VAL-CONTRACT', Pt('installments precisa ser um n'#$00FA'mero de 1 a 12.'));
  if not (JVal(ABody, 'accept_terms') is TJSONBool) or not TJSONBool(JVal(ABody, 'accept_terms')).AsBoolean then
    raise EAdminHttp.Create(422, 'TERMS-REQUIRED', Pt('Para contratar '#$00E9' preciso aceitar os Termos de Uso (accept_terms: true).'));
  if LTerms = '' then
    raise EAdminHttp.Create(422, 'TERMS-REQUIRED', Pt('Informe a vers'#$00E3'o dos Termos aceita (terms_version).'));
  LNow := BillingNowUtc;
  LSubId := '';
  LInvoiceId := '';

  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LPlan: TPlanRow;
      LSnap: TSnap;
      LPrice, LUsersLimit: Int64;
      LOld: TSubRow;
      LToday: TDateTime;
      LChargeMode, LPubId: string;
      LRows: TFwkRowSet;
      LOffered: Integer;
      LAnnualOpts: TJSONObject;
      LCoupon: TCoupon;
      LDiscount, LCharge, LInvRowId: Int64;
    begin
      LToday := UtcToBrtDate(LNow);
      LCoupon := Default(TCoupon);
      LDiscount := 0;
      { trava o cliente: duas contratacoes ao mesmo tempo viram uma so }
      if QueryScalar('SELECT CAST(id AS text) FROM customers WHERE id = CAST(:c AS bigint) FOR UPDATE',
        [PNum('c', ASession.CustomerId)], ATx) = '' then
        raise EAdminHttp.Create(404, 'CUSTOMER-NOT-FOUND', Pt('Cliente n'#$00E3'o encontrado.'));
      if LoadLiveSub(ATx, ASession.CustomerId, True, LOld) then
      begin
        if LOld.Status <> 'pending' then
          raise EAdminHttp.Create(409, 'ALREADY-SUBSCRIBED',
            Pt('Este escrit'#$00F3'rio j'#$00E1' tem uma assinatura. Para mudar de plano, use a tela da assinatura.'));
        { contratacao anterior que ficou sem pagar: a nova a substitui }
        GDb.Execute('UPDATE invoices SET status = ''canceled'' WHERE subscription_id = CAST(:s AS bigint) AND status IN (''pending'', ''overdue'')',
          [PNum('s', LOld.Id)], ATx);
        GDb.Execute('UPDATE subscriptions SET status = ''canceled'', canceled_at = CAST(:n AS timestamptz), cancel_reason = ''replaced'' ' +
          'WHERE id = CAST(:s AS bigint)', [PTxt('n', IsoUtcMs(LNow)), PNum('s', LOld.Id)], ATx);
        AddSubscriptionEvent(ATx, LOld.Id, 'replaced', '{}', LNow);
        ReleaseCouponOf(ATx, LOld.Id, LNow);
      end;

      LPlan := LoadPlan(ATx, LPlanCode, False);
      if (LPlan.Kind <> 'plan') or (QueryScalar('SELECT CAST(on_sale AS text) FROM plans WHERE id = CAST(:p AS bigint)',
        [PNum('p', LPlan.Id)], ATx) <> 'true') then
        raise EAdminHttp.Create(422, 'NOT-FOR-SALE', Pt('Este plano n'#$00E3'o est'#$00E1' '#$00E0' venda.'));
      LSnap := LoadSnapByStatus(ATx, LPlan.Id, 'published');
      if LSnap = nil then
        raise EAdminHttp.Create(422, 'NOT-FOR-SALE', Pt('Este plano n'#$00E3'o est'#$00E1' '#$00E0' venda.'));
      try
        if LCycle = 'annual' then
          LPrice := LSnap.Annual
        else
          LPrice := LSnap.Monthly;
        if LPrice <= 0 then
          raise EAdminHttp.Create(422, 'NO-PRICE', Pt('Este plano n'#$00E3'o tem pre'#$00E7'o para esse ciclo.'));
        { equipe maior que o plano: recusa }
        LUsersLimit := UsersLimitOf(LSnap);
        if ASession.ActiveUsers > LUsersLimit then
          raise EAdminHttp.Create(422, 'TEAM-TOO-BIG',
            Format(Pt('A equipe tem %d usu'#$00E1'rios ativos e este plano aceita %d. Escolha um plano maior ou reduza a equipe.'),
              [ASession.ActiveUsers, LUsersLimit]));
        { cupom: confere e calcula o desconto da primeira cobranca (o link ja sai com o valor com desconto) }
        if LCouponCode <> '' then
        begin
          LCoupon := CheckCoupon(ATx, LCouponCode, ASession.CustomerId, LPlan.Id, LCycle, LNow);
          LDiscount := CouponDiscountCents(LCoupon.Kind, LCoupon.PercentBps, LCoupon.AmountCents, LPrice);
        end;
        LCharge := LPrice - LDiscount;
        LFree := LCharge = 0;
        if LFree then
          LInstallments := 1;
        { parcelas: so no anual, so no cartao, no maximo o que a regra vigente oferece para esse total (a conta e do servidor) }
        if LInstallments > 1 then
        begin
          if (LCycle <> 'annual') or (LMethod <> 'card') then
            raise EAdminHttp.Create(422, 'INSTALLMENTS-INVALID', Pt('S'#$00F3' o plano anual no cart'#$00E3'o pode ser parcelado.'));
          LAnnualOpts := InstallmentsJson(ATx, LCharge, LNow);
          try
            LOffered := Integer(TJSONNumber(LAnnualOpts.GetValue('max')).AsInt);
          finally
            LAnnualOpts.Free;
          end;
          if LInstallments > LOffered then
            raise EAdminHttp.Create(422, 'INSTALLMENTS-INVALID',
              Format(Pt('Para este valor, o m'#$00E1'ximo de parcelas '#$00E9' %d.'), [LOffered]));
        end;
        LChargeMode := 'link';
        LRows := GDb.Query('INSERT INTO subscriptions (customer_id, plan_id, plan_version_id, status, cycle, price_cents, ' +
          'payment_method, installments, charge_mode, created_at) VALUES (CAST(:c AS bigint), CAST(:p AS bigint), ' +
          'CAST(:v AS bigint), ''pending'', :cy, CAST(:pr AS bigint), :m, CAST(:i AS integer), :cm, CAST(:n AS timestamptz)) ' +
          'RETURNING id', [PNum('c', ASession.CustomerId), PNum('p', LPlan.Id), PNum('v', LSnap.VersionId), PTxt('cy', LCycle),
          PNum('pr', LPrice), PTxt('m', LMethod), PNum('i', LInstallments), PTxt('cm', LChargeMode), PTxt('n', IsoUtcMs(LNow))], ATx);
        try
          LSubId := IntToStr(Int64(LRows[0]['id']));
        finally
          LRows.Free;
        end;
        if LCoupon.Id <> 0 then
        begin
          RedeemCoupon(ATx, LCoupon, ASession.CustomerId, StrToInt64(LSubId), LNow);
          ConsumeCouponCharge(ATx, StrToInt64(LSubId));
        end;
        LRows := GDb.Query('INSERT INTO invoices (subscription_id, customer_id, kind, plan_version_id, due_date, principal_cents, ' +
          'charge_mode, payment_method, installments, created_at, discount_cents, coupon_id) VALUES (CAST(:s AS bigint), ' +
          'CAST(:c AS bigint), ''first'', CAST(:v AS bigint), CAST(:d AS date), CAST(:pr AS bigint), :cm, :m, CAST(:i AS integer), ' +
          'CAST(:n AS timestamptz), CAST(:dc AS bigint), CAST(NULLIF(:cp, '''') AS bigint)) ' +
          'RETURNING id, CAST(public_id AS text) AS pid', [PTxt('s', LSubId), PNum('c', ASession.CustomerId), PNum('v', LSnap.VersionId),
          PTxt('d', FormatIsoDate(LToday)), PNum('pr', LCharge), PTxt('cm', LChargeMode), PTxt('m', LMethod),
          PNum('i', LInstallments), PTxt('n', IsoUtcMs(LNow)), PNum('dc', LDiscount),
          PTxt('cp', IfThen(LCoupon.Id <> 0, IntToStr(LCoupon.Id), ''))], ATx);
        try
          LPubId := VarText(LRows[0]['pid']);
          LInvRowId := Int64(LRows[0]['id']);
        finally
          LRows.Free;
        end;
        LInvoiceId := LPubId;
        GDb.Execute('INSERT INTO contract_acceptances (customer_id, subscription_id, terms_version, accepted_by, ip, user_agent, ' +
          'accepted_at) VALUES (CAST(:c AS bigint), CAST(:s AS bigint), :t, :by, :ip, :ua, CAST(:n AS timestamptz))',
          [PNum('c', ASession.CustomerId), PTxt('s', LSubId), PTxt('t', LTerms), PTxt('by', Copy(ASession.UserEmail, 1, 160)),
           PTxt('ip', Copy(AIp, 1, 64)), PTxt('ua', Copy(AUserAgent, 1, 300)), PTxt('n', IsoUtcMs(LNow))], ATx);
        AddSubscriptionEvent(ATx, StrToInt64(LSubId), 'contracted',
          '{"plan":' + JsonQuote(LPlanCode) + ',"cycle":' + JsonQuote(LCycle) + ',"payment_method":' + JsonQuote(LMethod) +
          ',"installments":' + IntToStr(LInstallments) + ',"price_cents":' + IntToStr(LPrice) + ',"terms_version":' +
          JsonQuote(LTerms) + IfThen(LCoupon.Id <> 0, ',"coupon":' + JsonQuote(LCoupon.Code) + ',"discount_cents":' + IntToStr(LDiscount), '') +
          '}', LNow);
        { o cupom cobriu o preco inteiro: vale desde ja, sem link e sem nota; a cobranca comeca no proximo vencimento }
        if LFree then
          SettleFreeInvoice(ATx, LInvRowId, LNow);
      finally
        LSnap.Free;
      end;
    end);

  { link de pagamento: fora da transacao (chamada ao provedor). Sem valor a pagar, nao ha link }
  LCheckout := nil;
  if not LFree then
    LCheckout := CreateInvoiceCheckout(ASession.CustomerId, LInvoiceId, LNow);
  LSubJson := QueryJsonText('SELECT CAST(jsonb_build_object(''id'', s.id, ''status'', s.status, ''plan'', p.code, ''cycle'', s.cycle, ' +
    '''price_cents'', s.price_cents, ''payment_method'', s.payment_method, ''installments'', s.installments, ''charge_mode'', ' +
    's.charge_mode, ''coupon'', ' + SubCouponJsonSql('s') + ') AS text) AS j FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.id = CAST(:s AS bigint)',
    [PTxt('s', LSubId)]);
  LInvJson := QueryJsonText('SELECT CAST(jsonb_build_object(''id'', i.public_id, ''kind'', i.kind, ''status'', i.status, ' +
    '''due_date'', i.due_date, ''principal_cents'', i.principal_cents, ''discount_cents'', i.discount_cents, ''period_end'', i.period_end) AS text) AS j FROM invoices i ' +
    'WHERE i.public_id = CAST(:p AS uuid)', [PTxt('p', LInvoiceId)]);
  Result := TJSONObject.Create;
  Result.AddPair('subscription', TJSONObject.ParseJSONValue(LSubJson));
  Result.AddPair('invoice', TJSONObject.ParseJSONValue(LInvJson));
  if LFree then
    Result.AddPair('checkout', TJSONNull.Create)
  else
    Result.AddPair('checkout', LCheckout);
end;

{ ---- link de pagamento ---- }

function RenewalPayUrl(const APublicId: string): string;
begin
  Result := Trim(GCfg.Get('management.front_url', ''));
  if Result <> '' then
    Result := Result + '?pagar=' + APublicId;
end;

{ Quantas parcelas o cartao pode ter nesta fatura: mais de uma so no anual, pela regra vigente. }
function OfferedInstallments(const ATx: IFwkTransaction; const ASubscriptionId, ATotalCents: Int64; const ANow: TDateTime): TJSONObject;
begin
  Result := nil;
  if QueryScalar('SELECT cycle FROM subscriptions WHERE id = CAST(:s AS bigint)', [PNum('s', ASubscriptionId)], ATx) = 'annual' then
    Result := InstallmentsJson(ATx, ATotalCents, ANow);
end;

function PaymentPageJson(const APublicId: string; const ANow: TDateTime): TJSONObject;
var
  LInv: TInvRow;
  LLate: TLateResult;
  LToday: TDateTime;
  LMethods: TJSONArray;
  LMethod, LText: string;
  LOptions: TJSONObject;
  LOpen: Boolean;
begin
  if not LoadInvoiceByPublicId(nil, APublicId, False, LInv) or (LInv.Kind = 'first') then
    raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
  LToday := UtcToBrtDate(ANow);
  LOpen := (LInv.Status = 'pending') or (LInv.Status = 'overdue');
  LLate.DaysLate := 0;
  LLate.FeeCents := 0;
  LLate.InterestCents := 0;
  LLate.TotalCents := LInv.PrincipalCents;
  if LOpen and (LToday > LInv.DueDate) then
    LLate := LateFor(LInv.PrincipalCents, LInv.DueDate, LToday, nil);
  LText := QueryJsonText('SELECT CAST(jsonb_build_object(''id'', i.public_id, ''status'', i.status, ''office'', c.name, ''plan'', p.name, ' +
    '''cycle'', s.cycle, ''due_date'', i.due_date, ''period_start'', i.period_start, ''period_end'', i.period_end, ' +
    '''principal_cents'', i.principal_cents, ''discount_cents'', i.discount_cents, ''paid_cents'', i.paid_cents, ' +
    '''payment_method'', i.payment_method) AS text) AS j FROM invoices i JOIN customers c ON c.id = i.customer_id ' +
    'JOIN subscriptions s ON s.id = i.subscription_id JOIN plans p ON p.id = s.plan_id WHERE i.id = CAST(:i AS bigint)',
    [PNum('i', LInv.Id)]);
  Result := TJSONObject(TJSONObject.ParseJSONValue(LText));
  try
    Result.AddPair('open', TJSONBool.Create(LOpen));
    Result.AddPair('amount_cents', TJSONNumber.Create(LLate.TotalCents));
    Result.AddPair('fee_cents', TJSONNumber.Create(LLate.FeeCents));
    Result.AddPair('interest_cents', TJSONNumber.Create(LLate.InterestCents));
    Result.AddPair('days_late', TJSONNumber.Create(LLate.DaysLate));
    LMethods := TJSONArray.Create;
    Result.AddPair('payment_methods', LMethods);
    if LOpen then
      for LMethod in EnabledPaymentMethods do
        LMethods.Add(LMethod);
    LOptions := nil;
    if LOpen then
      LOptions := OfferedInstallments(nil, LInv.SubscriptionId, LLate.TotalCents, ANow);
    if LOptions <> nil then
      Result.AddPair('installments', LOptions)
    else
      Result.AddPair('installments', TJSONNull.Create);
  except
    Result.Free;
    raise;
  end;
end;

{ Renovacao: a forma e as parcelas que o cliente escolheu ficam na fatura. Sem escolha, vale a que ja esta nela. }
procedure ApplyPaymentChoice(const ATx: IFwkTransaction; var AInv: TInvRow; const AMethod: string; const AInstallments: Integer;
  const ATotalCents: Int64; const ANow: TDateTime);
var
  LMethod: string;
  LInstallments, LMax: Integer;
  LOffered: TJSONObject;
begin
  LMethod := AMethod;
  LInstallments := AInstallments;
  if LMethod = '' then
  begin
    LMethod := AInv.Method;
    if LInstallments < 1 then
      LInstallments := AInv.Installments;
  end;
  if (LMethod <> 'card') and (LMethod <> 'pix') and (LMethod <> 'boleto') then
    raise EAdminHttp.Create(422, 'VAL-PAYMENT', Pt('Escolha uma forma de pagamento v'#$00E1'lida.'));
  if not PaymentMethodEnabled(LMethod, ATx) then
    raise EAdminHttp.Create(422, 'METHOD-UNAVAILABLE', Pt('Esta forma de pagamento n'#$00E3'o est'#$00E1' dispon'#$00ED'vel. Escolha outra.'));
  if LInstallments < 1 then
    LInstallments := 1;
  if LInstallments > 1 then
  begin
    LMax := 1;
    if LMethod = 'card' then
    begin
      LOffered := OfferedInstallments(ATx, AInv.SubscriptionId, ATotalCents, ANow);
      try
        if LOffered <> nil then
          LMax := Integer(TJSONNumber(LOffered.GetValue('max')).AsInt);
      finally
        LOffered.Free;
      end;
    end;
    if LInstallments > LMax then
    begin
      if AInstallments > 1 then
        raise EAdminHttp.Create(422, 'INSTALLMENTS-INVALID',
          Format(Pt('Para este valor, o m'#$00E1'ximo de parcelas '#$00E9' %d.'), [LMax]));
      LInstallments := LMax;   { veio da contratacao e a regra mudou }
    end;
  end;
  if (LMethod <> AInv.Method) or (LInstallments <> AInv.Installments) then
    GDb.Execute('UPDATE invoices SET payment_method = :m, installments = CAST(:n AS integer) WHERE id = CAST(:i AS bigint) ' +
      'AND status IN (''pending'', ''overdue'')', [PTxt('m', LMethod), PNum('n', LInstallments), PNum('i', AInv.Id)], ATx);
  AInv.Method := LMethod;
  AInv.Installments := LInstallments;
end;

function CreateInvoiceCheckout(const ACustomerId: Int64; const APublicId: string; const ANow: TDateTime;
  const AMethod: string; const AInstallments: Integer): TJSONObject;
var
  LInv: TInvRow;
  LToday: TDateTime;
  LLate: TLateResult;
  LAmount: Int64;
  LEmail, LDesc: string;
  LReq: TCheckoutRequest;
  LRes: TCheckoutResult;
  LExpireDays: Integer;
  LExisting: string;
  LHasExisting: Boolean;
  LExp: TDateTime;
  LCheckoutJson: string;
  LIssuer: string;
begin
  LToday := UtcToBrtDate(ANow);
  { a credencial atual: link criado com outra (token ou ambiente trocado) nao vale mais e nao e reaproveitado }
  LIssuer := PaymentIssuer;
  { 1) le a fatura e decide o valor do dia }
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      if not LoadInvoiceByPublicId(ATx, APublicId, True, LInv) then
        raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
      if (ACustomerId <> 0) and (LInv.CustomerId <> ACustomerId) then
        raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
      if (LInv.Status <> 'pending') and (LInv.Status <> 'overdue') then
        raise EAdminHttp.Create(409, 'INVOICE-CLOSED', Pt('Esta cobran'#$00E7'a n'#$00E3'o est'#$00E1' em aberto.'));
      LLate.DaysLate := 0;
      LLate.FeeCents := 0;
      LLate.InterestCents := 0;
      LLate.TotalCents := LInv.PrincipalCents;
      if (LInv.Kind <> 'first') and (LToday > LInv.DueDate) then
        LLate := LateFor(LInv.PrincipalCents, LInv.DueDate, LToday, ATx);
      LAmount := LLate.TotalCents;
      if LInv.Kind <> 'first' then
        ApplyPaymentChoice(ATx, LInv, AMethod, AInstallments, LAmount, ANow);
      LEmail := CustomerOwnerEmail(ATx, LInv.CustomerId);
      LExpireDays := Integer(SettingInt('checkout_expire_days', ATx));
      { link do mesmo valor e da mesma forma, ainda valido e da credencial atual: reaproveita }
      LExisting := QueryScalar('SELECT CAST(id AS text) FROM invoice_checkouts WHERE invoice_id = CAST(:i AS bigint) ' +
        'AND amount_cents = CAST(:a AS bigint) AND expires_at > CAST(:n AS timestamptz) AND issuer = :iss ' +
        'AND payment_method = :m AND installments = CAST(:ins AS integer) ORDER BY id DESC LIMIT 1',
        [PNum('i', LInv.Id), PNum('a', LAmount), PTxt('n', IsoUtcMs(ANow)), PTxt('iss', LIssuer), PTxt('m', LInv.Method),
         PNum('ins', LInv.Installments)], ATx);
      LHasExisting := LExisting <> '';
      if LHasExisting then
        LCheckoutJson := QueryJsonText('SELECT CAST(jsonb_build_object(''url'', checkout_url, ''pix_code'', pix_code, ' +
          '''boleto_line'', boleto_line, ''expires_at'', ' + SqlIso('expires_at') + ', ''preference_id'', preference_id) AS text) AS j ' +
          'FROM invoice_checkouts WHERE id = CAST(:i AS bigint)', [PTxt('i', LExisting)], ATx);
    end);

  Result := TJSONObject.Create;
  try
    Result.AddPair('invoice_id', LInv.PublicId);
    Result.AddPair('amount_cents', TJSONNumber.Create(LAmount));
    Result.AddPair('principal_cents', TJSONNumber.Create(LInv.PrincipalCents));
    Result.AddPair('fee_cents', TJSONNumber.Create(LLate.FeeCents));
    Result.AddPair('interest_cents', TJSONNumber.Create(LLate.InterestCents));
    Result.AddPair('days_late', TJSONNumber.Create(LLate.DaysLate));
    if LHasExisting then
    begin
      Result.AddPair('checkout', TJSONObject.ParseJSONValue(LCheckoutJson));
      Exit;
    end;
    { 2) chamada ao provedor, fora de transacao }
    if LLate.DaysLate > 0 then
      LExp := ANow + 1
    else if LInv.Kind = 'first' then
      LExp := ANow + LExpireDays
    else
      LExp := BrtDateToUtc(LInv.DueDate + 1);
    if LExp < ANow + 1 / 24 then
      LExp := ANow + 1;
    LDesc := 'Tramo - assinatura';
    LReq.Reference := LInv.PublicId;
    LReq.AmountCents := LAmount;
    LReq.Method := LInv.Method;
    LReq.Installments := LInv.Installments;
    LReq.PayerEmail := LEmail;
    LReq.Description := LDesc;
    LReq.ExpiresAt := LExp;
    if LInv.Kind = 'first' then
      LReq.ReturnUrl := ''
    else
      LReq.ReturnUrl := RenewalPayUrl(LInv.PublicId);
    try
      LRes := PaymentGateway.CreateCheckout(LReq);
    except
      on E: EProviderError do
        raise EAdminHttp.Create(502, 'PROVIDER-ERROR',
          Pt('N'#$00E3'o foi poss'#$00ED'vel gerar o link de pagamento agora. Tente novamente em instantes.'));
    end;
    { 3) guarda o link, com o valor e a multa daquele dia }
    RunTx(
      procedure(const ATx: IFwkTransaction)
      begin
        GDb.Execute('INSERT INTO invoice_checkouts (invoice_id, amount_cents, principal_cents, fee_cents, interest_cents, days_late, ' +
          'preference_id, checkout_url, pix_code, boleto_line, expires_at, created_at, issuer, payment_method, installments) VALUES (CAST(:i AS bigint), ' +
          'CAST(:a AS bigint), CAST(:pr AS bigint), CAST(:f AS bigint), CAST(:it AS bigint), CAST(:d AS integer), :pf, :u, :px, :bl, ' +
          'CAST(:e AS timestamptz), CAST(:n AS timestamptz), :iss, :m, CAST(:ins AS integer))',
          [PNum('i', LInv.Id), PNum('a', LAmount), PNum('pr', LInv.PrincipalCents), PNum('f', LLate.FeeCents),
           PNum('it', LLate.InterestCents), PNum('d', LLate.DaysLate), PTxt('pf', LRes.PreferenceId), PTxt('u', LRes.CheckoutUrl),
           PTxt('px', LRes.PixCode), PTxt('bl', LRes.BoletoLine), PTxt('e', IsoUtcMs(LRes.ExpiresAt)), PTxt('n', IsoUtcMs(ANow)),
           PTxt('iss', LIssuer), PTxt('m', LInv.Method), PNum('ins', LInv.Installments)], ATx);
      end);
    Result.AddPair('checkout', TJSONObject.Create
      .AddPair('url', LRes.CheckoutUrl)
      .AddPair('pix_code', LRes.PixCode)
      .AddPair('boleto_line', LRes.BoletoLine)
      .AddPair('expires_at', IsoUtcMs(LRes.ExpiresAt))
      .AddPair('preference_id', LRes.PreferenceId));
  except
    Result.Free;
    raise;
  end;
end;

{ ---- consultas ---- }

function SubscriptionSummaryJson(const ACustomerId: Int64): string;
begin
  Result := QueryJsonText(
    'SELECT CAST(jsonb_build_object(' +
    '''id'', s.id, ''status'', s.status, ''plan'', jsonb_build_object(''code'', p.code, ''name'', p.name, ''version'', v.number), ' +
    '''cycle'', s.cycle, ''price_cents'', s.price_cents, ''payment_method'', s.payment_method, ''installments'', s.installments, ' +
    '''charge_mode'', s.charge_mode, ''period_start'', s.period_start, ''period_end'', s.period_end, ' +
    '''coupon'', ' + SubCouponJsonSql('s') + ', ' +
    '''next_charge_date'', CASE WHEN s.cancel_at_period_end OR s.status = ''pending'' THEN NULL ELSE s.period_end END, ' +
    '''cancel_at_period_end'', s.cancel_at_period_end, ''canceled_at'', ' + SqlIso('s.canceled_at') + ', ' +
    '''cancel_reason'', s.cancel_reason, ''past_due_since'', s.past_due_since, ''started_at'', ' + SqlIso('s.started_at') + ', ' +
    '''scheduled_change'', (SELECT jsonb_build_object(''id'', sc.id, ''status'', sc.status, ''effect'', sc.effect, ' +
    '   ''effective_at'', sc.effective_at, ''to_version'', v2.number, ''new_price_cents'', ' +
    '   (SELECT pr.amount_cents FROM plan_version_prices pr WHERE pr.version_id = sc.to_version_id AND pr.cycle = s.cycle)) ' +
    '   FROM scheduled_changes sc JOIN plan_versions v2 ON v2.id = sc.to_version_id ' +
    '   WHERE sc.subscription_id = s.id AND sc.status IN (''scheduled'', ''held'')), ' +
    '''open_invoice'', (SELECT jsonb_build_object(''id'', i.public_id, ''kind'', i.kind, ''status'', i.status, ' +
    '   ''due_date'', i.due_date, ''principal_cents'', i.principal_cents, ''discount_cents'', i.discount_cents, ' +
    { Mercado Pago em modo de teste: a tela explica como pagar em janela anonima, com o comprador de teste }
    '   ''test_payment'', CAST(:t AS boolean)) FROM invoices i ' +
    '   WHERE i.subscription_id = s.id AND i.status IN (''pending'', ''overdue'') ORDER BY i.id DESC LIMIT 1)) AS text) AS j ' +
    'FROM subscriptions s JOIN plans p ON p.id = s.plan_id JOIN plan_versions v ON v.id = s.plan_version_id ' +
    'WHERE s.customer_id = CAST(:c AS bigint) ORDER BY (s.status <> ''canceled'') DESC, s.id DESC LIMIT 1',
    [PNum('c', ACustomerId), PTxt('t', LowerCase(BoolToStr(IntegrationEnv('mercadopago') = ENV_HML, True)))]);
end;

function InvoicesJson(const ACustomerId: Int64): string;
begin
  Result := QueryJsonRows(
    'SELECT jsonb_build_object(''id'', i.public_id, ''kind'', i.kind, ''status'', i.status, ''plan_version'', v.number, ' +
    '''due_date'', i.due_date, ''period_start'', i.period_start, ''period_end'', i.period_end, ' +
    '''principal_cents'', i.principal_cents, ''discount_cents'', i.discount_cents, ''fee_cents'', i.fee_cents, ''interest_cents'', i.interest_cents, ' +
    '''paid_cents'', i.paid_cents, ''paid_at'', ' + SqlIso('i.paid_at') + ', ''refunded_cents'', i.refunded_cents, ' +
    '''payment_method'', i.payment_method, ''installments'', i.installments, ''charge_mode'', i.charge_mode, ' +
    '''receipt_url'', i.receipt_url, ''open_checkout'', (SELECT jsonb_build_object(''amount_cents'', k.amount_cents, ''url'', k.checkout_url, ' +
    '   ''pix_code'', k.pix_code, ''boleto_line'', k.boleto_line, ''expires_at'', ' + SqlIso('k.expires_at') + ') ' +
    '   FROM invoice_checkouts k WHERE k.invoice_id = i.id AND i.status IN (''pending'', ''overdue'') AND k.issuer = :iss ' +
    '   ORDER BY k.id DESC LIMIT 1)) AS j ' +
    'FROM invoices i JOIN plan_versions v ON v.id = i.plan_version_id WHERE i.customer_id = CAST(:c AS bigint) ' +
    'ORDER BY i.id DESC LIMIT 200', [PNum('c', ACustomerId), PTxt('iss', PaymentIssuer)]);
end;

function TaxInvoicesJson(const ACustomerId: Int64): string;
begin
  Result := QueryJsonRows(
    'SELECT jsonb_build_object(''id'', t.id, ''invoice_id'', i.public_id, ''status'', t.status, ''number'', t.number, ' +
    '''series'', t.series, ''sent_to_city'', t.sent_to_city, ''amount_cents'', t.amount_cents, ''competence'', t.competence, ''issued_at'', ' + SqlIso('t.issued_at') + ', ' +
    '''pdf_url'', t.pdf_url, ''xml_url'', t.xml_url) AS j FROM tax_invoices t JOIN invoices i ON i.id = t.invoice_id ' +
    'WHERE t.customer_id = CAST(:c AS bigint) ORDER BY t.id DESC LIMIT 200', [PNum('c', ACustomerId)]);
end;

end.
