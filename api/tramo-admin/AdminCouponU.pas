unit AdminCouponU;

// Cupons de desconto da Tramo (migration 014). O Socio digita o codigo ao contratar; o Tramo confere, aplica o desconto na
// cobranca ANTES de criar o link (o Mercado Pago so ve o valor com desconto) e repete o desconto nas renovacoes conforme a
// duracao do cupom.
//
// Regras (docs/cobranca/REGRAS-DE-NEGOCIO.md, Cupons):
//   - percentual (0,01% a 100%) ou valor fixo. O desconto pode zerar a cobranca: ela nasce quitada, sem link e sem nota, e a
//     cobranca so comeca no proximo vencimento (AdminPaymentU.SettleFreeInvoice). O que sobrar entre zero e
//     COUPON_MIN_CHARGE_CENTS e cobrado por COUPON_MIN_CHARGE_CENTS (o provedor nao cobra centavos);
//   - duracao: once (so a primeira cobranca), repeating (as N primeiras) ou forever (enquanto a assinatura durar);
//   - validade em dias (inclusive, horario de Brasilia), limite total de usos, planos e ciclos em que vale, ativo/inativo;
//   - um uso por escritorio; a contratacao nunca paga (substituida ou vencida) devolve o uso;
//   - a cobranca guarda o desconto (invoices.discount_cents) e o cupom; principal_cents ja e o valor com desconto;
//   - o codigo e a regra economica (tipo, valor, duracao) nao mudam depois de criados.

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

const
  { a menor cobranca que se faz (R$ 1,00): abaixo disto, so zero }
  COUPON_MIN_CHARGE_CENTS = 100;

type
  TCoupon = record
    Id: Int64;
    Code: string;
    Description: string;
    Kind: string;              // percent | fixed
    PercentBps: Integer;       // 1500 = 15%
    AmountCents: Int64;
    Duration: string;          // once | repeating | forever
    DurationCharges: Integer;  // so em repeating
  end;

{ Codigo como fica guardado: sem espacos nas pontas, maiusculo. Nao valida. }
function NormalizeCouponCode(const AText: string): string;

{ O desconto para um preco: a cobranca fica em zero ou em COUPON_MIN_CHARGE_CENTS para cima. }
function CouponDiscountCents(const AKind: string; const APercentBps: Integer; const AAmountCents, APriceCents: Int64): Int64;

{ Confere se o cupom serve AGORA para o escritorio, o plano e o ciclo (trava o cupom ate o fim da transacao, por causa do
  limite de usos). Levanta EAdminHttp 422 COUPON-... com a explicacao para o Socio. }
function CheckCoupon(const ATx: IFwkTransaction; const ACode: string; const ACustomerId, APlanId: Int64; const ACycle: string;
  const ANow: TDateTime): TCoupon;

{ Registra o uso e liga o cupom a assinatura. }
procedure RedeemCoupon(const ATx: IFwkTransaction; const ACoupon: TCoupon; const ACustomerId, ASubId: Int64; const ANow: TDateTime);

{ Contratacao que nunca foi paga (substituida ou vencida): o uso volta a valer. }
procedure ReleaseCouponOf(const ATx: IFwkTransaction; const ASubId: Int64; const ANow: TDateTime);

{ O desconto da proxima cobranca da assinatura para APriceCents. ACouponId <> 0 = o cupom vale para ela (quem chama grava a
  cobranca e chama ConsumeCouponCharge); 0 = sem cupom ou o cupom ja acabou. Nao grava. }
function NextCouponDiscount(const ATx: IFwkTransaction; const ASubId, APriceCents: Int64; out ACouponId: Int64): Int64;

{ Mais uma cobranca teve o desconto. }
procedure ConsumeCouponCharge(const ATx: IFwkTransaction; const ASubId: Int64);

{ Resumo para quem contrata: codigo, descricao, regra, preco, desconto e o valor da primeira cobranca. Quem chama libera. }
function CouponPreviewJson(const ACoupon: TCoupon; const APriceCents: Int64): TJSONObject;

{ Expressao SQL com o cupom da assinatura (alias ASubAlias) em JSON, ou null: codigo, regra, cobrancas com desconto ja
  feitas (charges_used) e as que faltam (charges_left; null = para sempre). }
function SubCouponJsonSql(const ASubAlias: string): string;

{ Os dados de cupom para os e-mails de uma cobranca (renovacao), como pedaco de JSON que comeca com virgula (ou ''):
  com desconto: discount_cents, coupon_code e price_cents (o preco sem o desconto); sem desconto, mas a cobranca anterior
  da assinatura teve: coupon_ended_code (o desconto terminou e o valor volta ao preco do plano). }
function CouponEmailFields(const ATx: IFwkTransaction; const AInvoiceId: Int64): string;

{ Para o e-mail que oferece um cupom: confere se ele esta valendo e se o escritorio ainda nao o usou, e poe em AData os textos
  cupom, desconto, condicoes e validade. 422 COUPON-... com a explicacao para quem envia. }
procedure AddCouponOffer(const ACode, AOfficeId: string; const AData: TJSONObject);

{ ---- cadastro (painel) ---- }

function CouponsListJson: string;
function CouponJson(const AId: Int64): string;
{ Cria; devolve o id. 422 VAL-COUPON; 409 DUP-COUPON. }
function CreateCoupon(const ABody: TJSONObject; const AUser, AIp: string): Int64;
{ Muda o que pode mudar (descricao, ativo, validade, limite de usos, planos e ciclos). 422 COUPON-IMMUTABLE no resto. }
procedure UpdateCoupon(const AId: Int64; const ABody: TJSONObject; const AUser, AIp: string);

implementation

uses
  System.Variants,
  AdminCatalogU,
  System.StrUtils,
  System.RegularExpressions,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminUtilU;

const
  CODE_RE = '^[A-Z0-9][A-Z0-9_-]{2,39}$';

function NormalizeCouponCode(const AText: string): string;
begin
  Result := UpperCase(Trim(AText));
end;

function CouponDiscountCents(const AKind: string; const APercentBps: Integer; const AAmountCents, APriceCents: Int64): Int64;
begin
  Result := 0;
  if APriceCents <= 0 then
    Exit;
  if AKind = 'percent' then
    { metade para cima, em centavos }
    Result := (APriceCents * APercentBps * 2 + 10000) div 20000
  else if AKind = 'fixed' then
    Result := AAmountCents;
  if Result >= APriceCents then
    Exit(APriceCents);
  if Result > APriceCents - COUPON_MIN_CHARGE_CENTS then
    Result := APriceCents - COUPON_MIN_CHARGE_CENTS;
  if Result < 0 then
    Result := 0;
end;

function BrDate(const AIso: string): string;
var
  LDate: TDateTime;
begin
  if ParseIsoDate(AIso, LDate) then
    Result := FormatDateTime('dd"/"mm"/"yyyy', LDate)
  else
    Result := AIso;
end;

function RowToCoupon(const ARow: TFwkRow): TCoupon;
begin
  Result.Id := Int64(ARow['id']);
  Result.Code := VarText(ARow['code']);
  Result.Description := VarText(ARow['description']);
  Result.Kind := VarText(ARow['kind']);
  Result.PercentBps := 0;
  if not VarIsNull(ARow['percent_bps']) then
    Result.PercentBps := Integer(ARow['percent_bps']);
  Result.AmountCents := 0;
  if not VarIsNull(ARow['amount_cents']) then
    Result.AmountCents := Int64(ARow['amount_cents']);
  Result.Duration := VarText(ARow['duration']);
  Result.DurationCharges := 0;
  if not VarIsNull(ARow['duration_charges']) then
    Result.DurationCharges := Integer(ARow['duration_charges']);
end;

function CheckCoupon(const ATx: IFwkTransaction; const ACode: string; const ACustomerId, APlanId: Int64; const ACycle: string;
  const ANow: TDateTime): TCoupon;
var
  LRow: TFwkRow;
  LCode, LFrom, LUntil, LToday: string;
  LActive, LMonthly, LAnnual: Boolean;
  LMax, LUsed: Int64;
begin
  LCode := NormalizeCouponCode(ACode);
  if not TRegEx.IsMatch(LCode, CODE_RE) then
    raise EAdminHttp.Create(422, 'COUPON-NOT-FOUND', Pt('Cupom n'#$00E3'o encontrado. Confira o c'#$00F3'digo.'));
  if not GDb.QueryOne('SELECT id, code, description, kind, percent_bps, amount_cents, duration, duration_charges, for_monthly, ' +
    'for_annual, COALESCE(CAST(valid_from AS text), '''') AS valid_from, COALESCE(CAST(valid_until AS text), '''') AS valid_until, ' +
    'COALESCE(max_redemptions, 0) AS max_redemptions, active FROM coupons WHERE code = :c FOR UPDATE', [PTxt('c', LCode)], LRow, ATx) then
    raise EAdminHttp.Create(422, 'COUPON-NOT-FOUND', Pt('Cupom n'#$00E3'o encontrado. Confira o c'#$00F3'digo.'));
  try
    Result := RowToCoupon(LRow);
    LActive := Boolean(LRow['active']);
    LMonthly := Boolean(LRow['for_monthly']);
    LAnnual := Boolean(LRow['for_annual']);
    LFrom := VarText(LRow['valid_from']);
    LUntil := VarText(LRow['valid_until']);
    LMax := Int64(LRow['max_redemptions']);
  finally
    LRow.Free;
  end;
  if not LActive then
    raise EAdminHttp.Create(422, 'COUPON-INACTIVE', Pt('Este cupom n'#$00E3'o est'#$00E1' mais valendo.'));
  LToday := FormatIsoDate(UtcToBrtDate(ANow));
  if (LFrom <> '') and (LToday < LFrom) then
    raise EAdminHttp.Create(422, 'COUPON-NOT-YET', Pt('Este cupom vale a partir de ') + BrDate(LFrom) + '.');
  if (LUntil <> '') and (LToday > LUntil) then
    raise EAdminHttp.Create(422, 'COUPON-EXPIRED', Pt('Este cupom venceu em ') + BrDate(LUntil) + '.');
  if (ACycle = 'monthly') and not LMonthly then
    raise EAdminHttp.Create(422, 'COUPON-NOT-FOR-CYCLE', Pt('Este cupom vale s'#$00F3' para o plano anual.'));
  if (ACycle = 'annual') and not LAnnual then
    raise EAdminHttp.Create(422, 'COUPON-NOT-FOR-CYCLE', Pt('Este cupom vale s'#$00F3' para o plano mensal.'));
  if (QueryScalar('SELECT CAST(count(*) AS text) FROM coupon_plans WHERE coupon_id = CAST(:c AS bigint)',
    [PNum('c', Result.Id)], ATx) <> '0') and
    (QueryScalar('SELECT CAST(count(*) AS text) FROM coupon_plans WHERE coupon_id = CAST(:c AS bigint) AND plan_id = CAST(:p AS bigint)',
    [PNum('c', Result.Id), PNum('p', APlanId)], ATx) = '0') then
    raise EAdminHttp.Create(422, 'COUPON-NOT-FOR-PLAN', Pt('Este cupom n'#$00E3'o vale para este plano.'));
  if QueryScalar('SELECT CAST(count(*) AS text) FROM coupon_redemptions WHERE coupon_id = CAST(:c AS bigint) ' +
    'AND customer_id = CAST(:u AS bigint) AND released_at IS NULL', [PNum('c', Result.Id), PNum('u', ACustomerId)], ATx) <> '0' then
    raise EAdminHttp.Create(422, 'COUPON-ALREADY-USED', Pt('Este escrit'#$00F3'rio j'#$00E1' usou este cupom.'));
  if LMax > 0 then
  begin
    LUsed := StrToInt64Def(QueryScalar('SELECT CAST(count(*) AS text) FROM coupon_redemptions WHERE coupon_id = CAST(:c AS bigint) ' +
      'AND released_at IS NULL', [PNum('c', Result.Id)], ATx), 0);
    if LUsed >= LMax then
      raise EAdminHttp.Create(422, 'COUPON-EXHAUSTED', Pt('Este cupom j'#$00E1' atingiu o limite de usos.'));
  end;
end;

procedure RedeemCoupon(const ATx: IFwkTransaction; const ACoupon: TCoupon; const ACustomerId, ASubId: Int64; const ANow: TDateTime);
begin
  GDb.Execute('INSERT INTO coupon_redemptions (coupon_id, customer_id, subscription_id, redeemed_at) VALUES (CAST(:c AS bigint), ' +
    'CAST(:u AS bigint), CAST(:s AS bigint), CAST(:n AS timestamptz))',
    [PNum('c', ACoupon.Id), PNum('u', ACustomerId), PNum('s', ASubId), PTxt('n', IsoUtcMs(ANow))], ATx);
  GDb.Execute('UPDATE subscriptions SET coupon_id = CAST(:c AS bigint), coupon_charges_used = 0 WHERE id = CAST(:s AS bigint)',
    [PNum('c', ACoupon.Id), PNum('s', ASubId)], ATx);
end;

procedure ReleaseCouponOf(const ATx: IFwkTransaction; const ASubId: Int64; const ANow: TDateTime);
begin
  GDb.Execute('UPDATE coupon_redemptions SET released_at = CAST(:n AS timestamptz) WHERE subscription_id = CAST(:s AS bigint) ' +
    'AND released_at IS NULL', [PTxt('n', IsoUtcMs(ANow)), PNum('s', ASubId)], ATx);
end;

function NextCouponDiscount(const ATx: IFwkTransaction; const ASubId, APriceCents: Int64; out ACouponId: Int64): Int64;
var
  LRow: TFwkRow;
  LCoupon: TCoupon;
  LUsed: Integer;
begin
  Result := 0;
  ACouponId := 0;
  if not GDb.QueryOne('SELECT c.id, c.code, c.description, c.kind, c.percent_bps, c.amount_cents, c.duration, c.duration_charges, ' +
    's.coupon_charges_used FROM subscriptions s JOIN coupons c ON c.id = s.coupon_id WHERE s.id = CAST(:s AS bigint)',
    [PNum('s', ASubId)], LRow, ATx) then
    Exit;
  try
    LCoupon := RowToCoupon(LRow);
    LUsed := Integer(LRow['coupon_charges_used']);
  finally
    LRow.Free;
  end;
  { a regra vale como foi contratada: desativar ou vencer o cupom depois nao tira o desconto de quem ja usou }
  if (LCoupon.Duration = 'once') and (LUsed >= 1) then
    Exit;
  if (LCoupon.Duration = 'repeating') and (LUsed >= LCoupon.DurationCharges) then
    Exit;
  { o cupom ainda vale para esta cobranca (mesmo que o desconto de hoje de zero, por causa do minimo): ela conta }
  ACouponId := LCoupon.Id;
  Result := CouponDiscountCents(LCoupon.Kind, LCoupon.PercentBps, LCoupon.AmountCents, APriceCents);
end;

procedure ConsumeCouponCharge(const ATx: IFwkTransaction; const ASubId: Int64);
begin
  GDb.Execute('UPDATE subscriptions SET coupon_charges_used = coupon_charges_used + 1 WHERE id = CAST(:s AS bigint)',
    [PNum('s', ASubId)], ATx);
end;

function CouponPreviewJson(const ACoupon: TCoupon; const APriceCents: Int64): TJSONObject;
var
  LDiscount: Int64;
begin
  LDiscount := CouponDiscountCents(ACoupon.Kind, ACoupon.PercentBps, ACoupon.AmountCents, APriceCents);
  Result := TJSONObject.Create;
  Result.AddPair('code', ACoupon.Code);
  Result.AddPair('description', ACoupon.Description);
  Result.AddPair('kind', ACoupon.Kind);
  if ACoupon.Kind = 'percent' then
    Result.AddPair('percent', TJSONNumber.Create(ACoupon.PercentBps / 100))
  else
    Result.AddPair('amount_cents', TJSONNumber.Create(ACoupon.AmountCents));
  Result.AddPair('duration', ACoupon.Duration);
  if ACoupon.Duration = 'repeating' then
    Result.AddPair('duration_charges', TJSONNumber.Create(ACoupon.DurationCharges))
  else
    Result.AddPair('duration_charges', TJSONNull.Create);
  Result.AddPair('price_cents', TJSONNumber.Create(APriceCents));
  Result.AddPair('discount_cents', TJSONNumber.Create(LDiscount));
  Result.AddPair('first_charge_cents', TJSONNumber.Create(APriceCents - LDiscount));
end;

function CouponEmailFields(const ATx: IFwkTransaction; const AInvoiceId: Int64): string;
var
  LRow: TFwkRow;
  LDiscount, LPrincipal, LSubId: Int64;
  LCode, LSubCode, LPrev: string;
begin
  Result := '';
  if not GDb.QueryOne('SELECT i.discount_cents, i.principal_cents, i.subscription_id, COALESCE(ci.code, '''') AS code, ' +
    'COALESCE(cs.code, '''') AS sub_code FROM invoices i JOIN subscriptions s ON s.id = i.subscription_id ' +
    'LEFT JOIN coupons ci ON ci.id = i.coupon_id LEFT JOIN coupons cs ON cs.id = s.coupon_id WHERE i.id = CAST(:i AS bigint)',
    [PNum('i', AInvoiceId)], LRow, ATx) then
    Exit;
  try
    LDiscount := Int64(LRow['discount_cents']);
    LPrincipal := Int64(LRow['principal_cents']);
    LSubId := Int64(LRow['subscription_id']);
    LCode := VarText(LRow['code']);
    LSubCode := VarText(LRow['sub_code']);
  finally
    LRow.Free;
  end;
  if LDiscount > 0 then
    Exit(',"discount_cents":' + IntToStr(LDiscount) + ',"coupon_code":' + JsonQuote(LCode) + ',"price_cents":' +
      IntToStr(LPrincipal + LDiscount));
  { sem desconto agora: se a cobranca anterior da assinatura teve, o desconto acabou nesta }
  if LSubCode = '' then
    Exit;
  LPrev := QueryScalar('SELECT CAST(discount_cents AS text) FROM invoices WHERE subscription_id = CAST(:s AS bigint) ' +
    'AND id < CAST(:i AS bigint) AND status <> ''canceled'' AND kind IN (''first'', ''renewal'') ORDER BY id DESC LIMIT 1',
    [PNum('s', LSubId), PNum('i', AInvoiceId)], ATx);
  if (LPrev <> '') and (LPrev <> '0') then
    Result := ',"coupon_ended_code":' + JsonQuote(LSubCode);
end;

function SubCouponJsonSql(const ASubAlias: string): string;
begin
  Result := '(SELECT jsonb_build_object(''id'', cc.id, ''code'', cc.code, ''description'', cc.description, ''kind'', cc.kind, ' +
    '''percent'', CASE WHEN cc.kind = ''percent'' THEN round(cc.percent_bps / 100.0, 2) END, ''amount_cents'', cc.amount_cents, ' +
    '''duration'', cc.duration, ''duration_charges'', cc.duration_charges, ''charges_used'', ' + ASubAlias + '.coupon_charges_used, ' +
    '''charges_left'', CASE cc.duration WHEN ''once'' THEN greatest(1 - ' + ASubAlias + '.coupon_charges_used, 0) ' +
    'WHEN ''repeating'' THEN greatest(cc.duration_charges - ' + ASubAlias + '.coupon_charges_used, 0) END) ' +
    'FROM coupons cc WHERE cc.id = ' + ASubAlias + '.coupon_id)';
end;

{ ---- cadastro ---- }

const
  { os usos que valem (sem os devolvidos), os pagos e o total de desconto dado em cobrancas pagas }
  COUPON_COLS =
    '''id'', c.id, ''code'', c.code, ''description'', c.description, ''kind'', c.kind, ' +
    '''percent'', CASE WHEN c.kind = ''percent'' THEN round(c.percent_bps / 100.0, 2) END, ''amount_cents'', c.amount_cents, ' +
    '''duration'', c.duration, ''duration_charges'', c.duration_charges, ''for_monthly'', c.for_monthly, ''for_annual'', c.for_annual, ' +
    '''valid_from'', c.valid_from, ''valid_until'', c.valid_until, ''max_redemptions'', c.max_redemptions, ''active'', c.active, ' +
    '''plans'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''code'', p.code, ''name'', p.name) ORDER BY p.sort, p.code), ' +
    '  CAST(''[]'' AS jsonb)) FROM coupon_plans cp JOIN plans p ON p.id = cp.plan_id WHERE cp.coupon_id = c.id), ' +
    '''redemptions'', (SELECT count(*) FROM coupon_redemptions r WHERE r.coupon_id = c.id AND r.released_at IS NULL), ' +
    '''paid_redemptions'', (SELECT count(*) FROM coupon_redemptions r JOIN subscriptions s ON s.id = r.subscription_id ' +
    '  WHERE r.coupon_id = c.id AND r.released_at IS NULL AND s.started_at IS NOT NULL), ' +
    '''discount_given_cents'', (SELECT COALESCE(sum(i.discount_cents), 0) FROM invoices i WHERE i.coupon_id = c.id ' +
    '  AND i.status IN (''paid'', ''partially_refunded'', ''refunded'')), ' +
    '''state'', CASE WHEN NOT c.active THEN ''inactive'' ' +
    '  WHEN c.valid_until IS NOT NULL AND c.valid_until < CAST(:today AS date) THEN ''expired'' ' +
    '  WHEN c.valid_from IS NOT NULL AND c.valid_from > CAST(:today AS date) THEN ''scheduled'' ' +
    '  WHEN c.max_redemptions IS NOT NULL AND (SELECT count(*) FROM coupon_redemptions r WHERE r.coupon_id = c.id ' +
    '    AND r.released_at IS NULL) >= c.max_redemptions THEN ''exhausted'' ELSE ''active'' END, ' +
    '''created_at'', ';

function TodayParam: TFwkParam;
begin
  Result := PTxt('today', FormatIsoDate(UtcToBrtDate(BillingNowUtc)));
end;

function CouponsListJson: string;
begin
  Result := QueryJsonRows('SELECT CAST(jsonb_build_object(' + COUPON_COLS + SqlIso('c.created_at') + ', ''created_by'', c.created_by) ' +
    'AS text) AS j FROM coupons c ORDER BY c.active DESC, c.created_at DESC, c.id DESC LIMIT 500', [TodayParam]);
end;

function CouponJson(const AId: Int64): string;
begin
  Result := QueryJsonText('SELECT CAST(jsonb_build_object(' + COUPON_COLS + SqlIso('c.created_at') + ', ''created_by'', c.created_by, ' +
    '''updated_at'', ' + SqlIso('c.updated_at') + ', ''updated_by'', c.updated_by, ' +
    '''uses'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''subscription_id'', s.id, ''office_name'', cu.name, ' +
    '  ''plan_code'', p.code, ''plan_name'', p.name, ''cycle'', s.cycle, ''subscription_status'', s.status, ' +
    '  ''redeemed_at'', ' + SqlIso('r.redeemed_at') + ', ''released_at'', ' + SqlIso('r.released_at') + ', ' +
    '  ''charges_used'', s.coupon_charges_used, ''discount_given_cents'', (SELECT COALESCE(sum(i.discount_cents), 0) FROM invoices i ' +
    '    WHERE i.subscription_id = s.id AND i.coupon_id = c.id AND i.status IN (''paid'', ''partially_refunded'', ''refunded''))) ' +
    '  ORDER BY r.redeemed_at DESC, r.id DESC), CAST(''[]'' AS jsonb)) FROM (SELECT * FROM coupon_redemptions WHERE coupon_id = c.id ' +
    '  ORDER BY redeemed_at DESC, id DESC LIMIT 500) r JOIN subscriptions s ON s.id = r.subscription_id ' +
    '  JOIN customers cu ON cu.id = r.customer_id JOIN plans p ON p.id = s.plan_id)) AS text) AS j ' +
    'FROM coupons c WHERE c.id = CAST(:id AS bigint)', [TodayParam, PNum('id', AId)]);
  if Result = '' then
    raise EAdminHttp.Create(404, 'COUPON-NOT-FOUND', Pt('Cupom n'#$00E3'o encontrado.'));
end;

procedure AddCouponOffer(const ACode, AOfficeId: string; const AData: TJSONObject);
var
  LText, LState, LOff, LRule, LNames: string;
  LCoupon: TJSONObject;
  LPlans: TJSONArray;
  I: Integer;
  LFormat: TFormatSettings;
begin
  LText := QueryJsonText('SELECT CAST(jsonb_build_object(' + COUPON_COLS + SqlIso('c.created_at') + ', ''percent_bps'', c.percent_bps, ' +
    '''used'', EXISTS (SELECT 1 FROM coupon_redemptions r JOIN customers u ON u.id = r.customer_id WHERE r.coupon_id = c.id ' +
    'AND r.released_at IS NULL AND u.office_id = CAST(:o AS uuid))) AS text) AS j FROM coupons c WHERE c.code = :c',
    [TodayParam, PTxt('o', AOfficeId), PTxt('c', NormalizeCouponCode(ACode))]);
  if LText = '' then
    raise EAdminHttp.Create(422, 'COUPON-NOT-FOUND', Pt('Escolha o cupom que vai no e-mail.'));
  LCoupon := TJSONObject.ParseJSONValue(LText) as TJSONObject;
  try
    LState := JStr(LCoupon, 'state');
    if LState <> 'active' then
      raise EAdminHttp.Create(422, 'COUPON-INACTIVE', Pt('Este cupom n'#$00E3'o est'#$00E1' valendo. Escolha outro.'));
    if LCoupon.GetValue<Boolean>('used', False) then
      raise EAdminHttp.Create(422, 'COUPON-ALREADY-USED', Pt('Este escrit'#$00F3'rio j'#$00E1' usou este cupom. Escolha outro.'));
    if JStr(LCoupon, 'kind') = 'percent' then
    begin
      LFormat := TFormatSettings.Invariant;
      LFormat.DecimalSeparator := ',';
      LOff := FormatFloat('0.##', StrToIntDef(JStr(LCoupon, 'percent_bps'), 0) / 100, LFormat) + '%';
    end
    else
      LOff := MoneyBr(StrToInt64Def(JStr(LCoupon, 'amount_cents'), 0));
    LOff := LOff + ' de desconto ';
    if JStr(LCoupon, 'duration') = 'once' then
      LOff := LOff + Pt('na primeira cobran'#$00E7'a')
    else if JStr(LCoupon, 'duration') = 'repeating' then
      LOff := LOff + 'nas ' + JStr(LCoupon, 'duration_charges') + Pt(' primeiras cobran'#$00E7'as')
    else
      LOff := LOff + Pt('em todas as cobran'#$00E7'as');
    LRule := '';
    if not LCoupon.GetValue<Boolean>('for_monthly', True) then
      LRule := ' no pagamento anual'
    else if not LCoupon.GetValue<Boolean>('for_annual', True) then
      LRule := ' no pagamento mensal';
    LPlans := LCoupon.GetValue('plans') as TJSONArray;
    LNames := '';
    for I := 0 to LPlans.Count - 1 do
    begin
      if I > 0 then
        LNames := LNames + IfThen(I = LPlans.Count - 1, ' e ', ', ');
      LNames := LNames + JStr(LPlans.Items[I] as TJSONObject, 'name');
    end;
    if LNames <> '' then
      LRule := LRule + IfThen(LRule <> '', ' e', '') + IfThen(LPlans.Count = 1, ' no plano ', ' nos planos ') + LNames;
    if LRule <> '' then
      LRule := Pt('Vale s'#$00F3'') + LRule + '.';
    AData.AddPair('cupom', JStr(LCoupon, 'code'));
    AData.AddPair('desconto', LOff);
    AData.AddPair('condicoes', LRule);
    AData.AddPair('validade', JStr(LCoupon, 'valid_until'));
  finally
    LCoupon.Free;
  end;
end;

function Bad(const AMsg: string): EAdminHttp;
begin
  Result := EAdminHttp.Create(422, 'VAL-COUPON', AMsg);
end;

{ Data opcional (AAAA-MM-DD) do corpo: '' = sem data; AHas diz se o campo veio. }
function DateField(const ABody: TJSONObject; const AName: string; out AHas: Boolean): string;
var
  LVal: TJSONValue;
  LDate: TDateTime;
begin
  Result := '';
  AHas := JHas(ABody, AName);
  LVal := JVal(ABody, AName);
  if JIsNull(LVal) then
    Exit;
  Result := Trim(JStr(ABody, AName));
  if Result = '' then
    Exit;
  if not ParseIsoDate(Result, LDate) then
    raise Bad(AName + Pt(' precisa ser uma data AAAA-MM-DD.'));
  Result := FormatIsoDate(LDate);
end;

{ Planos pelo codigo; lista vazia = todos. 422 se algum nao existir. }
function PlanIdsOf(const ATx: IFwkTransaction; const ABody: TJSONObject): TArray<Int64>;
var
  LArr: TJSONValue;
  I: Integer;
  LCode, LId: string;
begin
  SetLength(Result, 0);
  LArr := JVal(ABody, 'plan_codes');
  if JIsNull(LArr) then
    Exit;
  if not (LArr is TJSONArray) then
    raise Bad(Pt('plan_codes precisa ser uma lista de c'#$00F3'digos de plano.'));
  for I := 0 to TJSONArray(LArr).Count - 1 do
  begin
    LCode := LowerCase(Trim(TJSONArray(LArr).Items[I].Value));
    LId := QueryScalar('SELECT CAST(id AS text) FROM plans WHERE code = :c', [PTxt('c', LCode)], ATx);
    if LId = '' then
      raise Bad(Pt('O plano "') + LCode + Pt('" n'#$00E3'o existe.'));
    Result := Result + [StrToInt64(LId)];
  end;
end;

procedure SavePlans(const ATx: IFwkTransaction; const ACouponId: Int64; const AIds: TArray<Int64>);
var
  LId: Int64;
begin
  GDb.Execute('DELETE FROM coupon_plans WHERE coupon_id = CAST(:c AS bigint)', [PNum('c', ACouponId)], ATx);
  for LId in AIds do
    GDb.Execute('INSERT INTO coupon_plans (coupon_id, plan_id) VALUES (CAST(:c AS bigint), CAST(:p AS bigint)) ON CONFLICT DO NOTHING',
      [PNum('c', ACouponId), PNum('p', LId)], ATx);
end;

function BoolField(const ABody: TJSONObject; const AName: string; const ADefault: Boolean): Boolean;
var
  LVal: TJSONValue;
begin
  Result := ADefault;
  LVal := JVal(ABody, AName);
  if JIsNull(LVal) then
    Exit;
  if not (LVal is TJSONBool) then
    raise Bad(AName + Pt(' precisa ser true ou false.'));
  Result := TJSONBool(LVal).AsBoolean;
end;

{ Limite de usos: '' = sem limite. }
function MaxField(const ABody: TJSONObject): string;
var
  LVal: TJSONValue;
  LInt: Int64;
begin
  Result := '';
  LVal := JVal(ABody, 'max_redemptions');
  if JIsNull(LVal) then
    Exit;
  if (not JIntOf(LVal, LInt)) or (LInt < 1) or (LInt > 1000000) then
    raise Bad(Pt('max_redemptions precisa ser um n'#$00FA'mero de 1 em diante (ou vazio, sem limite).'));
  Result := IntToStr(LInt);
end;

function CreateCoupon(const ABody: TJSONObject; const AUser, AIp: string): Int64;
var
  LCode, LDesc, LKind, LDuration, LFrom, LUntil, LMax: string;
  LBps, LCharges: Integer;
  LAmount, LInt: Int64;
  LPct: Double;
  LMonthly, LAnnual, LActive, LHas: Boolean;
  LVal: TJSONValue;
  LNewId: Int64;
begin
  LCode := NormalizeCouponCode(JStr(ABody, 'code'));
  if not TRegEx.IsMatch(LCode, CODE_RE) then
    raise Bad(Pt('O c'#$00F3'digo precisa ter de 3 a 40 caracteres: letras, n'#$00FA'meros, - ou _ (sem espa'#$00E7'o e sem acento).'));
  LDesc := CleanText(JStr(ABody, 'description'), 200);
  LKind := LowerCase(Trim(JStr(ABody, 'kind')));
  LBps := 0;
  LAmount := 0;
  if LKind = 'percent' then
  begin
    LVal := JVal(ABody, 'percent');
    if not (LVal is TJSONNumber) then
      raise Bad(Pt('Informe o percentual de desconto (percent), de 0,01 a 100.'));
    LPct := TJSONNumber(LVal).AsDouble;
    LBps := Round(LPct * 100);
    if (LBps < 1) or (LBps > 10000) or (Abs(LPct * 100 - LBps) > 0.0001) then
      raise Bad(Pt('O percentual vai de 0,01 a 100, com at'#$00E9' duas casas.'));
  end
  else if LKind = 'fixed' then
  begin
    if (not JIntOf(JVal(ABody, 'amount_cents'), LAmount)) or (LAmount < 1) or (LAmount > 100000000) then
      raise Bad(Pt('Informe o valor do desconto em centavos (amount_cents), de 1 em diante.'));
  end
  else
    raise Bad(Pt('kind precisa ser percent (percentual) ou fixed (valor fixo).'));
  LDuration := LowerCase(Trim(JStr(ABody, 'duration')));
  LCharges := 0;
  if LDuration = 'repeating' then
  begin
    if (not JIntOf(JVal(ABody, 'duration_charges'), LInt)) or (LInt < 2) or (LInt > 120) then
      raise Bad(Pt('Informe em quantas cobran'#$00E7'as o desconto vale (duration_charges), de 2 a 120. Para uma s'#$00F3', use duration once.'));
    LCharges := Integer(LInt);
  end
  else if (LDuration <> 'once') and (LDuration <> 'forever') then
    raise Bad(Pt('duration precisa ser once (s'#$00F3' a primeira cobran'#$00E7'a), repeating (as N primeiras) ou forever (sempre).'));
  LMonthly := BoolField(ABody, 'for_monthly', True);
  LAnnual := BoolField(ABody, 'for_annual', True);
  if not (LMonthly or LAnnual) then
    raise Bad(Pt('O cupom precisa valer para o mensal, o anual ou os dois.'));
  LFrom := DateField(ABody, 'valid_from', LHas);
  LUntil := DateField(ABody, 'valid_until', LHas);
  if (LFrom <> '') and (LUntil <> '') and (LUntil < LFrom) then
    raise Bad(Pt('A data final vem antes da inicial.'));
  LMax := MaxField(ABody);
  LActive := BoolField(ABody, 'active', True);
  LNewId := 0;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LPlans: TArray<Int64>;
      LRows: TFwkRowSet;
    begin
      LPlans := PlanIdsOf(ATx, ABody);
      if QueryScalar('SELECT CAST(id AS text) FROM coupons WHERE code = :c', [PTxt('c', LCode)], ATx) <> '' then
        raise EAdminHttp.Create(409, 'DUP-COUPON', Pt('J'#$00E1' existe um cupom com este c'#$00F3'digo.'));
      LRows := GDb.Query('INSERT INTO coupons (code, description, kind, percent_bps, amount_cents, duration, duration_charges, ' +
        'for_monthly, for_annual, valid_from, valid_until, max_redemptions, active, created_by, updated_by) VALUES (:c, :d, :k, ' +
        'CAST(NULLIF(:bps, '''') AS integer), CAST(NULLIF(:amt, '''') AS bigint), :du, CAST(NULLIF(:ch, '''') AS integer), ' +
        'CAST(:fm AS boolean), CAST(:fa AS boolean), CAST(NULLIF(:vf, '''') AS date), CAST(NULLIF(:vu, '''') AS date), ' +
        'CAST(NULLIF(:mx, '''') AS integer), CAST(:ac AS boolean), :u, :u2) RETURNING id',
        [PTxt('c', LCode), PTxt('d', LDesc), PTxt('k', LKind), PTxt('bps', IfThen(LBps > 0, IntToStr(LBps), '')),
         PTxt('amt', IfThen(LAmount > 0, IntToStr(LAmount), '')), PTxt('du', LDuration),
         PTxt('ch', IfThen(LCharges > 0, IntToStr(LCharges), '')), PTxt('fm', BoolToStr(LMonthly, True)),
         PTxt('fa', BoolToStr(LAnnual, True)), PTxt('vf', LFrom), PTxt('vu', LUntil), PTxt('mx', LMax),
         PTxt('ac', BoolToStr(LActive, True)), PTxt('u', Copy(AUser, 1, 80)), PTxt('u2', Copy(AUser, 1, 80))], ATx);
      try
        LNewId := Int64(LRows[0]['id']);
      finally
        LRows.Free;
      end;
      SavePlans(ATx, LNewId, LPlans);
      AuditAdd(ATx, AUser, 'coupon.create', 'coupon', IntToStr(LNewId), AIp, '{"code":' + JsonQuote(LCode) + '}');
    end);
  Result := LNewId;
end;

procedure UpdateCoupon(const AId: Int64; const ABody: TJSONObject; const AUser, AIp: string);
const
  FIXED: array [0 .. 5] of string = ('code', 'kind', 'percent', 'amount_cents', 'duration', 'duration_charges');
var
  LName: string;
begin
  for LName in FIXED do
    if JHas(ABody, LName) then
      raise EAdminHttp.Create(422, 'COUPON-IMMUTABLE',
        Pt('O c'#$00F3'digo, o desconto e a dura'#$00E7#$00E3'o de um cupom n'#$00E3'o mudam depois de criados (quem j'#$00E1' usou tem essa regra). ' +
        'Para outra regra, crie outro cupom e desative este.'));
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LRow: TFwkRow;
      LDesc, LFrom, LUntil, LMax: string;
      LMonthly, LAnnual, LActive, LHasFrom, LHasUntil: Boolean;
    begin
      if not GDb.QueryOne('SELECT description, for_monthly, for_annual, COALESCE(CAST(valid_from AS text), '''') AS valid_from, ' +
        'COALESCE(CAST(valid_until AS text), '''') AS valid_until, COALESCE(CAST(max_redemptions AS text), '''') AS max_redemptions, ' +
        'active FROM coupons WHERE id = CAST(:id AS bigint) FOR UPDATE', [PNum('id', AId)], LRow, ATx) then
        raise EAdminHttp.Create(404, 'COUPON-NOT-FOUND', Pt('Cupom n'#$00E3'o encontrado.'));
      try
        LDesc := VarText(LRow['description']);
        LMonthly := Boolean(LRow['for_monthly']);
        LAnnual := Boolean(LRow['for_annual']);
        LFrom := VarText(LRow['valid_from']);
        LUntil := VarText(LRow['valid_until']);
        LMax := VarText(LRow['max_redemptions']);
        LActive := Boolean(LRow['active']);
      finally
        LRow.Free;
      end;
      if JHas(ABody, 'description') then
        LDesc := CleanText(JStr(ABody, 'description'), 200);
      LMonthly := BoolField(ABody, 'for_monthly', LMonthly);
      LAnnual := BoolField(ABody, 'for_annual', LAnnual);
      if not (LMonthly or LAnnual) then
        raise Bad(Pt('O cupom precisa valer para o mensal, o anual ou os dois.'));
      LActive := BoolField(ABody, 'active', LActive);
      { datas: o campo que veio manda (null ou vazio = sem data); o que nao veio fica }
      if JHas(ABody, 'valid_from') then
        LFrom := DateField(ABody, 'valid_from', LHasFrom);
      if JHas(ABody, 'valid_until') then
        LUntil := DateField(ABody, 'valid_until', LHasUntil);
      if (LFrom <> '') and (LUntil <> '') and (LUntil < LFrom) then
        raise Bad(Pt('A data final vem antes da inicial.'));
      if JHas(ABody, 'max_redemptions') then
        LMax := MaxField(ABody);
      GDb.Execute('UPDATE coupons SET description = :d, for_monthly = CAST(:fm AS boolean), for_annual = CAST(:fa AS boolean), ' +
        'valid_from = CAST(NULLIF(:vf, '''') AS date), valid_until = CAST(NULLIF(:vu, '''') AS date), ' +
        'max_redemptions = CAST(NULLIF(:mx, '''') AS integer), active = CAST(:ac AS boolean), updated_at = now(), updated_by = :u ' +
        'WHERE id = CAST(:id AS bigint)',
        [PTxt('d', LDesc), PTxt('fm', BoolToStr(LMonthly, True)), PTxt('fa', BoolToStr(LAnnual, True)), PTxt('vf', LFrom),
         PTxt('vu', LUntil), PTxt('mx', LMax), PTxt('ac', BoolToStr(LActive, True)), PTxt('u', Copy(AUser, 1, 80)),
         PNum('id', AId)], ATx);
      if JHas(ABody, 'plan_codes') then
        SavePlans(ATx, AId, PlanIdsOf(ATx, ABody));
      AuditAdd(ATx, AUser, 'coupon.update', 'coupon', IntToStr(AId), AIp, '{}');
    end);
end;

end.
