unit AdminProviderU;

// Os provedores de fora, atras de interfaces: pagamento (Mercado Pago), nota fiscal (Bling) e e-mail. Na Etapa 3 so existem
// as versoes SIMULADAS (guardam tudo no proprio banco, tabelas sim_*), e so rodam fora de producao. Nas Etapas 5 e 6 entram
// as de verdade com a mesma interface, e o resto do codigo nao muda.
//
// REGRA: chamada ao provedor NUNCA fica dentro de uma transacao do banco aberta pela regra de negocio (ela seguraria
// travas durante uma chamada de rede). O simulado grava no banco por conexao propria (sem ATx).
//
// Falhas simuladas (para os testes): POST /sim/mode liga uma falha para as proximas N chamadas de um provedor.

interface

uses
  System.SysUtils,
  System.JSON;

type
  { Falha do provedor: rede, recusa, resposta perdida. A regra decide se tenta de novo. }
  EProviderError = class(Exception);
  { O Bling nao esta conectado (ou a conexao venceu): o administrador precisa conectar de novo. }
  EBlingNotConnected = class(EProviderError);
  { A nota nao pode sair neste ambiente (por exemplo, valor acima do maximo da homologacao): nao adianta tentar de novo. }
  ETaxBlocked = class(EProviderError);

  TCheckoutRequest = record
    Reference: string;      { public_id da fatura }
    AmountCents: Int64;
    Method: string;         { card | pix | boleto }
    Installments: Integer;
    PayerEmail: string;
    Description: string;
    ExpiresAt: TDateTime;   { UTC }
    ReturnUrl: string;      { para onde o comprador volta; '' = o endereco padrao da integracao }
  end;

  TCheckoutResult = record
    PreferenceId: string;
    CheckoutUrl: string;
    PixCode: string;
    BoletoLine: string;
    ExpiresAt: TDateTime;
  end;

  { Um pagamento como o provedor o enxerga AGORA (a fonte da verdade; o aviso so diz que existe). }
  TGatewayPayment = record
    Id: string;
    Reference: string;
    Status: string;         { approved | pending | in_process | rejected | cancelled | refunded | charged_back }
    StatusDetail: string;
    Method: string;
    AmountCents: Int64;     { o que pedimos (valor da cobranca: principal, multa e juros de atraso) }
    { O que o comprador pagou a mais pelo parcelamento (juros e taxas do cartao): no Mercado Pago de verdade e o total pago
      menos o valor pedido. Entra no valor da nota, nao no da cobranca. }
    FinancingCents: Int64;
    RefundedCents: Int64;
    Installments: Integer;
    PayerEmail: string;
    UpdatedAt: TDateTime;   { UTC }
  end;

  TTaxRequest = record
    Reference: string;      { chave para nao emitir duas vezes }
    CustomerName: string;
    Document: string;
    Email: string;
    AmountCents: Int64;
    Competence: TDateTime;
    Description: string;
    { endereco e telefone do cliente (a nota de servico pede) }
    Street, Number, Complement, District, City, State, Zip, Phone: string;
  end;

  TTaxNote = record
    Id: string;
    Number: string;
    Series: string;
    PdfUrl: string;
    XmlUrl: string;
    IssuedAt: TDateTime;    { UTC }
    Held: Boolean;          { criada no Bling e NAO enviada a prefeitura }
    State: string;          { so em ReadNote: pending, sent, canceled; '' = o provedor nao disse }
  end;

  IPaymentGateway = interface
    ['{6D1C7B2A-5E4F-4B83-9A0C-2F7E1D3B8A41}']
    function CreateCheckout(const AReq: TCheckoutRequest): TCheckoutResult;
    function GetPayment(const AId: string; out APay: TGatewayPayment): Boolean;
    function FindByReference(const AReference: string): TArray<TGatewayPayment>;
    { Devolve o id do estorno. AIdemKey repetida devolve o mesmo estorno (nao estorna duas vezes). }
    function Refund(const APaymentId: string; const ACents: Int64; const AIdemKey: string): string;
  end;

  ITaxGateway = interface
    ['{0B9F3A64-7C21-4D58-8E16-5A4C9E2D7F30}']
    function FindByReference(const AReference: string; out ANote: TTaxNote): Boolean;
    { Pode ter emitido a nota e falhar na resposta: quem chama procura por FindByReference antes de tentar de novo. }
    function Emit(const AReq: TTaxRequest): TTaxNote;
    procedure CancelNote(const ANoteId: string);
    { Como a nota esta hoje no provedor. False = ele nao a conhece. }
    function ReadNote(const ANoteId: string; out ANote: TTaxNote): Boolean;
    { EMISSAO DE VERDADE: manda a prefeitura uma nota ja criada. ETaxBlocked se o valor passa do maximo do ambiente. }
    procedure SendNote(const ANoteId: string; const AAmountCents: Int64);
  end;

  { Um servico (produto tipo S) do Bling como a consulta de SKU o enxerga. So leitura. }
  TBlingProduct = record
    Found: Boolean;
    Inactive: Boolean;      { existe, mas esta inativo no Bling }
    Id: string;
    Name: string;
    Kind: string;           { S = servico }
    ServiceList: string;    { codigo da lista de servicos, ex.: 01.05 }
    PriceCents: Int64;      { preco de venda cadastrado no Bling; 0 = sem preco }
  end;

  { Consulta de SKU no cadastro do Bling (so leitura: nao cria nem muda nada la). Quem nao conseguiu perguntar levanta
    EProviderError: erro NUNCA vira "encontrado". }
  IBlingCatalog = interface
    ['{8A4E2C91-3B7D-4F06-9D15-6E0B7A3C5D82}']
    function LookupSku(const ASku: string): TBlingProduct;
  end;

  IMailer = interface
    ['{3E8A5D17-9B02-4C6F-A1D4-7F3B2C8E6A59}']
    { O assunto e o HTML ja vem montados do modelo (AdminEmailU). }
    procedure Send(const AKind, AToEmail, ASubject, AHtml: string);
  end;

{ billing.provider_mode: simulated (unica disponivel na Etapa 3). }
function ProviderMode: string;
{ A cobranca esta ligada neste ambiente? (simulada fora de producao; em producao so com provedor de verdade) }
function BillingAvailable: Boolean;
{ Rotas de simulacao e agendador manual: so fora de producao e com o provedor simulado. }
function SimulationAvailable: Boolean;
{ O Mercado Pago de verdade esta ligado (mercadopago.mode = real)? Ai as rotas /sim/mercadopago/... nao servem. }
function MercadoPagoLive: Boolean;

function PaymentGateway: IPaymentGateway;
{ Quem emite os links de pagamento agora: "sim" no simulado; no real, MercadoPagoIssuer (muda com o token ou o ambiente).
  Link guardado com outro valor esta aposentado: nao aparece nem e reaproveitado. }
function PaymentIssuer: string;
function TaxGateway: ITaxGateway;
function BlingCatalog: IBlingCatalog;
function Mailer: IMailer;

{ Simulacao: cria ou muda um pagamento do "Mercado Pago". AId vazio = pagamento novo. }
function SimUpsertPayment(const AId, AReference: string; const AAmountCents: Int64; const AStatus, AMethod: string;
  const AInstallments: Integer; const APayerEmail: string; const AFinancingCents: Int64 = 0): TGatewayPayment;

{ Simulacao: a proxima AUses chamada de AProvider (bling | bling_lookup | refund | checkout) falha com AMode (fail | lose). '' desliga. }
procedure SimSetMode(const AProvider, AMode: string; const AUses: Integer);

implementation

uses
  System.Classes,
  System.Net.HttpClient,
  System.Net.URLClient,
  AdminBlingU,
  AdminIntegrationsU,
  AdminMercadoPagoU,
  System.Variants,
  Fwk.Database,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminUtilU;

const
  SIM_FAIL_DOMAIN = '@falha.invalid';

type
  TSimPaymentGateway = class(TInterfacedObject, IPaymentGateway)
  public
    function CreateCheckout(const AReq: TCheckoutRequest): TCheckoutResult;
    function GetPayment(const AId: string; out APay: TGatewayPayment): Boolean;
    function FindByReference(const AReference: string): TArray<TGatewayPayment>;
    function Refund(const APaymentId: string; const ACents: Int64; const AIdemKey: string): string;
  end;

  TSimTaxGateway = class(TInterfacedObject, ITaxGateway)
  public
    function FindByReference(const AReference: string; out ANote: TTaxNote): Boolean;
    function Emit(const AReq: TTaxRequest): TTaxNote;
    procedure CancelNote(const ANoteId: string);
    function ReadNote(const ANoteId: string; out ANote: TTaxNote): Boolean;
    procedure SendNote(const ANoteId: string; const AAmountCents: Int64);
  end;

  { Bling simulado, so a consulta de SKU: existe todo SKU que comeca com SIM- (sem diferenca de caixa). }
  TSimBlingCatalog = class(TInterfacedObject, IBlingCatalog)
  public
    function LookupSku(const ASku: string): TBlingProduct;
  end;

  TSimMailer = class(TInterfacedObject, IMailer)
  public
    procedure Send(const AKind, AToEmail, ASubject, AHtml: string);
  end;

  { O servico de envio do Tramo (api/sendmail): recebe a chave, a conexao SMTP, o HTML e o destinatario e entrega por SMTP. }
  TSendmailMailer = class(TInterfacedObject, IMailer)
  public
    procedure Send(const AKind, AToEmail, ASubject, AHtml: string);
  end;

var
  GPaymentGateway: IPaymentGateway;
  GTaxGateway: ITaxGateway;
  GBlingCatalog: IBlingCatalog;
  GMailer: IMailer;

function ProviderMode: string;
begin
  Result := LowerCase(Trim(GCfg.Get('billing.provider_mode', 'simulated')));
end;

function SimulationAvailable: Boolean;
begin
  Result := (ProviderMode = 'simulated') and (not IsProductionEnv);
end;

function MercadoPagoLive: Boolean;
begin
  Result := MercadoPagoReal;
end;

function BillingAvailable: Boolean;
begin
  { Simulado so fora de producao. Os provedores de verdade entram nas Etapas 5 e 6. }
  Result := SimulationAvailable;
end;

function PaymentGateway: IPaymentGateway;
begin
  { mercadopago.mode = real: o Mercado Pago de verdade; senao, o simulado. }
  if MercadoPagoReal then
    Exit(MercadoPagoGateway);
  if GPaymentGateway = nil then
    GPaymentGateway := TSimPaymentGateway.Create;
  Result := GPaymentGateway;
end;

function PaymentIssuer: string;
begin
  if MercadoPagoReal then
    Exit(MercadoPagoIssuer);
  Result := 'sim';
end;

function TaxGateway: ITaxGateway;
begin
  { integracao Nota fiscal de servico em homologacao ou producao: a emissao pelo Bling de verdade; senao, a simulada }
  if IntegrationIsReal('nfse') then
    Exit(BlingTaxGateway);
  if GTaxGateway = nil then
    GTaxGateway := TSimTaxGateway.Create;
  Result := GTaxGateway;
end;

function BlingCatalog: IBlingCatalog;
begin
  { bling.lookup = real: o Bling de verdade (somente leitura, vale ate em producao). Senao, so o simulado, fora de producao. }
  if BlingLookupReal then
    Exit(BlingRealCatalog);
  if not SimulationAvailable then
    raise EProviderError.Create('A consulta ao Bling n' + #$00E3 + 'o est' + #$00E1 + ' configurada neste ambiente.');
  if GBlingCatalog = nil then
    GBlingCatalog := TSimBlingCatalog.Create;
  Result := GBlingCatalog;
end;

function Mailer: IMailer;
begin
  { integracao E-mail em homologacao ou producao: o envio de verdade; senao, o simulado }
  if IntegrationIsReal('email') then
    Exit(TSendmailMailer.Create);
  if GMailer = nil then
    GMailer := TSimMailer.Create;
  Result := GMailer;
end;

{ ---- modos de falha da simulacao (scheduler_state, chave sim_mode:<provedor>, valor modo:restantes) ---- }

procedure SimSetMode(const AProvider, AMode: string; const AUses: Integer);
begin
  if AMode = '' then
  begin
    GDb.Execute('DELETE FROM scheduler_state WHERE key = :k', [PTxt('k', 'sim_mode:' + AProvider)]);
    Exit;
  end;
  GDb.Execute('INSERT INTO scheduler_state (key, value, updated_at) VALUES (:k, :v, now()) ' +
    'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()',
    [PTxt('k', 'sim_mode:' + AProvider), PTxt('v', AMode + ':' + IntToStr(AUses))]);
end;

{ Devolve o modo ligado ('' se nao ha) e gasta uma das chamadas. }
function SimTakeMode(const AProvider: string): string;
var
  LValue: string;
  LColon, LLeft: Integer;
begin
  Result := '';
  LValue := QueryScalar('SELECT value FROM scheduler_state WHERE key = :k', [PTxt('k', 'sim_mode:' + AProvider)]);
  if LValue = '' then
    Exit;
  LColon := Pos(':', LValue);
  if LColon < 2 then
    Exit;
  Result := Copy(LValue, 1, LColon - 1);
  LLeft := StrToIntDef(Copy(LValue, LColon + 1, MaxInt), 0) - 1;
  if LLeft <= 0 then
    SimSetMode(AProvider, '', 0)
  else
    SimSetMode(AProvider, Result, LLeft);
end;

{ ---- Mercado Pago simulado ---- }

function RowToPayment(const ARow: TFwkRow): TGatewayPayment;
begin
  Result.Id := VarText(ARow['id']);
  Result.Reference := VarText(ARow['reference']);
  Result.Status := VarText(ARow['status']);
  Result.StatusDetail := VarText(ARow['status_detail']);
  Result.Method := VarText(ARow['method']);
  Result.AmountCents := Int64(ARow['amount_cents']);
  Result.FinancingCents := Int64(ARow['financing_cents']);
  Result.RefundedCents := Int64(ARow['refunded_cents']);
  Result.Installments := Integer(ARow['installments']);
  Result.PayerEmail := VarText(ARow['payer_email']);
  if not TryParseIsoInstant(VarText(ARow['updated']), Result.UpdatedAt) then
    Result.UpdatedAt := RealNowUtc;
end;

const
  PAY_COLS = 'id, reference, status, status_detail, method, amount_cents, financing_cents, refunded_cents, installments, payer_email, ' +
    'to_char(updated_at AT TIME ZONE ''UTC'', ''YYYY-MM-DD"T"HH24:MI:SS"Z"'') AS updated';

function TSimPaymentGateway.CreateCheckout(const AReq: TCheckoutRequest): TCheckoutResult;
var
  LFront, LId: string;
begin
  if SimTakeMode('checkout') <> '' then
    raise EProviderError.Create('Simulado: o Mercado Pago n' + #$00E3 + 'o respondeu.');
  LId := SecureRandomHex(6);
  LFront := Trim(GCfg.Get('management.front_url', ''));
  Result.PreferenceId := 'SIM-PREF-' + LId;
  Result.CheckoutUrl := LFront + '/sim-checkout/' + Result.PreferenceId;
  Result.PixCode := '';
  Result.BoletoLine := '';
  if AReq.Method = 'pix' then
    Result.PixCode := '00020126SIM' + LId + OnlyDigits(IntToStr(AReq.AmountCents)) + 'SIMPIX'
  else if AReq.Method = 'boleto' then
    Result.BoletoLine := '23790.00000 SIM' + Copy(LId, 1, 5) + ' ' + OnlyDigits(IntToStr(AReq.AmountCents));
  Result.ExpiresAt := AReq.ExpiresAt;
end;

function TSimPaymentGateway.GetPayment(const AId: string; out APay: TGatewayPayment): Boolean;
var
  LRow: TFwkRow;
begin
  Result := GDb.QueryOne('SELECT ' + PAY_COLS + ' FROM sim_payments WHERE id = :i', [PTxt('i', AId)], LRow);
  if Result then
    try
      APay := RowToPayment(LRow);
    finally
      LRow.Free;
    end;
end;

function TSimPaymentGateway.FindByReference(const AReference: string): TArray<TGatewayPayment>;
var
  LRows: TFwkRowSet;
  I: Integer;
begin
  LRows := GDb.Query('SELECT ' + PAY_COLS + ' FROM sim_payments WHERE reference = :r ORDER BY created_at, id',
    [PTxt('r', AReference)]);
  try
    SetLength(Result, LRows.Count);
    for I := 0 to LRows.Count - 1 do
      Result[I] := RowToPayment(LRows[I]);
  finally
    LRows.Free;
  end;
end;

function TSimPaymentGateway.Refund(const APaymentId: string; const ACents: Int64; const AIdemKey: string): string;
var
  LDone, LId: string;
  LPay: TGatewayPayment;
  LNew: Int64;
begin
  LDone := QueryScalar('SELECT value FROM scheduler_state WHERE key = :k', [PTxt('k', 'sim_refund:' + AIdemKey)]);
  if LDone <> '' then
    Exit(LDone);   { repeticao com a mesma chave: o mesmo estorno, sem estornar de novo }
  if SimTakeMode('refund') <> '' then
    raise EProviderError.Create('Simulado: o Mercado Pago n' + #$00E3 + 'o respondeu ao estorno.');
  if not GetPayment(APaymentId, LPay) then
    raise EProviderError.Create('Simulado: pagamento n' + #$00E3 + 'o encontrado.');
  if LPay.Status <> 'approved' then
    raise EProviderError.Create('Simulado: s' + #$00F3 + ' se estorna pagamento aprovado.');
  LNew := LPay.RefundedCents + ACents;
  if (ACents <= 0) or (LNew > LPay.AmountCents + LPay.FinancingCents) then
    raise EProviderError.Create('Simulado: valor de estorno acima do pago.');
  LId := 'SIM-RF-' + SecureRandomHex(6);
  { o pagamento fica "approved" com refunded_cents maior; so vira "refunded" quando tudo foi devolvido }
  GDb.Execute('UPDATE sim_payments SET refunded_cents = CAST(:n AS bigint), updated_at = now(), ' +
    'status = CASE WHEN CAST(:n2 AS bigint) >= amount_cents + financing_cents THEN ''refunded'' ELSE status END WHERE id = :i',
    [PNum('n', LNew), PNum('n2', LNew), PTxt('i', APaymentId)]);
  GDb.Execute('INSERT INTO scheduler_state (key, value, updated_at) VALUES (:k, :v, now())',
    [PTxt('k', 'sim_refund:' + AIdemKey), PTxt('v', LId)]);
  Result := LId;
end;

function SimUpsertPayment(const AId, AReference: string; const AAmountCents: Int64; const AStatus, AMethod: string;
  const AInstallments: Integer; const APayerEmail: string; const AFinancingCents: Int64): TGatewayPayment;
var
  LId: string;
  LRow: TFwkRow;
begin
  LId := AId;
  if LId = '' then
    LId := 'SIM-PAY-' + SecureRandomHex(6);
  GDb.Execute('INSERT INTO sim_payments (id, reference, amount_cents, financing_cents, status, method, installments, payer_email) ' +
    'VALUES (:i, :r, CAST(:a AS bigint), CAST(:f AS bigint), :s, :m, CAST(:n AS integer), :e) ' +
    'ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, updated_at = now()',
    [PTxt('i', LId), PTxt('r', AReference), PNum('a', AAmountCents), PNum('f', AFinancingCents), PTxt('s', AStatus),
     PTxt('m', AMethod), PNum('n', AInstallments), PTxt('e', APayerEmail)]);
  if not GDb.QueryOne('SELECT ' + PAY_COLS + ' FROM sim_payments WHERE id = :i', [PTxt('i', LId)], LRow) then
    raise EProviderError.Create('Simulado: pagamento n' + #$00E3 + 'o gravado.');
  try
    Result := RowToPayment(LRow);
  finally
    LRow.Free;
  end;
end;

{ ---- Bling simulado ---- }

const
  NOTE_COLS = 'id, number, to_char(created_at AT TIME ZONE ''UTC'', ''YYYY-MM-DD"T"HH24:MI:SS"Z"'') AS issued';

function RowToNote(const ARow: TFwkRow): TTaxNote;
begin
  Result.Id := VarText(ARow['id']);
  Result.Number := VarText(ARow['number']);
  Result.Series := '1';
  { como no Bling de verdade: so vai a prefeitura se a integracao manda }
  Result.Held := IntegrationValue('nfse', 'send_to_city') <> 'sim';
  Result.State := '';
  Result.PdfUrl := 'https://sim.bling.invalid/nfse/' + Result.Id + '.pdf';
  Result.XmlUrl := 'https://sim.bling.invalid/nfse/' + Result.Id + '.xml';
  if not TryParseIsoInstant(VarText(ARow['issued']), Result.IssuedAt) then
    Result.IssuedAt := RealNowUtc;
end;

function TSimTaxGateway.FindByReference(const AReference: string; out ANote: TTaxNote): Boolean;
var
  LRow: TFwkRow;
begin
  Result := GDb.QueryOne('SELECT ' + NOTE_COLS + ' FROM sim_tax_notes WHERE reference = :r AND status = ''issued''',
    [PTxt('r', AReference)], LRow);
  if Result then
    try
      ANote := RowToNote(LRow);
    finally
      LRow.Free;
    end;
end;

function TSimTaxGateway.Emit(const AReq: TTaxRequest): TTaxNote;
var
  LMode, LId: string;
  LRow: TFwkRow;
begin
  LMode := SimTakeMode('bling');
  if LMode = 'fail' then
    raise EProviderError.Create('Simulado: o Bling n' + #$00E3 + 'o respondeu (nada foi emitido).');
  LId := 'SIM-NFSE-' + SecureRandomHex(5);
  { A tabela nao aceita duas notas com a mesma referencia: emitir duas vezes e erro de quem chama. }
  GDb.Execute('INSERT INTO sim_tax_notes (id, reference, number, amount_cents) VALUES (:i, :r, ' +
    '(SELECT COALESCE(max(number), 0) + 1 FROM sim_tax_notes), CAST(:a AS bigint))',
    [PTxt('i', LId), PTxt('r', AReq.Reference), PNum('a', AReq.AmountCents)]);
  if LMode = 'lose' then
    raise EProviderError.Create('Simulado: a nota foi emitida, mas a resposta do Bling se perdeu.');
  if not GDb.QueryOne('SELECT ' + NOTE_COLS + ' FROM sim_tax_notes WHERE id = :i', [PTxt('i', LId)], LRow) then
    raise EProviderError.Create('Simulado: nota n' + #$00E3 + 'o gravada.');
  try
    Result := RowToNote(LRow);
  finally
    LRow.Free;
  end;
end;

procedure TSimTaxGateway.CancelNote(const ANoteId: string);
begin
  GDb.Execute('UPDATE sim_tax_notes SET status = ''canceled'', canceled_at = now() WHERE id = :i',
    [PTxt('i', ANoteId)]);
end;

function TSimTaxGateway.ReadNote(const ANoteId: string; out ANote: TTaxNote): Boolean;
var
  LRow: TFwkRow;
begin
  Result := GDb.QueryOne('SELECT ' + NOTE_COLS + ', status FROM sim_tax_notes WHERE id = :i', [PTxt('i', ANoteId)], LRow);
  if Result then
    try
      ANote := RowToNote(LRow);
      if VarText(LRow['status']) = 'canceled' then
        ANote.State := 'canceled';
    finally
      LRow.Free;
    end;
end;

procedure TSimTaxGateway.SendNote(const ANoteId: string; const AAmountCents: Int64);
begin
  if SimTakeMode('bling') <> '' then
    raise EProviderError.Create('Simulado: o Bling n' + #$00E3 + 'o respondeu.');
end;

{ ---- consulta de SKU no Bling simulado ---- }

function TSimBlingCatalog.LookupSku(const ASku: string): TBlingProduct;
var
  LSku: string;
begin
  { a falha ligada em /sim/mode (provider bling_lookup) faz o Bling "nao responder" }
  if SimTakeMode('bling_lookup') <> '' then
    raise EProviderError.Create('Simulado: o Bling n' + #$00E3 + 'o respondeu.');
  LSku := Trim(ASku);
  Result.PriceCents := 0;
  Result.Found := LowerCase(Copy(LSku, 1, 4)) = 'sim-';
  Result.Inactive := False;
  Result.Id := '';
  Result.Name := '';
  Result.Kind := '';
  Result.ServiceList := '';
  if Result.Found then
  begin
    Result.Id := 'SIM-' + UpperCase(StringReplace(Copy(LSku, 5, MaxInt), ' ', '-', [rfReplaceAll]));
    Result.Name := 'Servi' + #$00E7 + 'o simulado ' + LSku;
    Result.Kind := 'S';
    Result.ServiceList := '01.05';
    { no simulado o preco vem do fim do SKU: SIM-qualquer-P8900 = R$ 89,00 }
    if LowerCase(LSku).LastIndexOf('-p') > 0 then
      Result.PriceCents := StrToInt64Def(LSku.Substring(LowerCase(LSku).LastIndexOf('-p') + 2), 0);
  end;
end;

{ ---- e-mail simulado ---- }

procedure TSimMailer.Send(const AKind, AToEmail, ASubject, AHtml: string);
begin
  { O endereco @falha.invalid simula um e-mail que nao saiu (caixa cheia, dominio errado...). }
  if LowerCase(AToEmail).EndsWith(SIM_FAIL_DOMAIN) then
    raise EProviderError.Create('Simulado: o e-mail n' + #$00E3 + 'o foi aceito pelo servidor.');
end;

procedure TSendmailMailer.Send(const AKind, AToEmail, ASubject, AHtml: string);
var
  LUrl, LKey, LSmtp, LFrom, LReply: string;
  LBody: TJSONObject;
  LClient: THttpClient;
  LStream: TStringStream;
  LResp: IHTTPResponse;
begin
  LUrl := IntegrationValue('email', 'sendmail_url');
  LKey := IntegrationValue('email', 'sendmail_api_key');
  LSmtp := IntegrationValue('email', 'smtp_url');
  LFrom := IntegrationValue('email', 'from_address');
  if (LUrl = '') or (LKey = '') or (LSmtp = '') or (LFrom = '') then
    raise EProviderError.Create('A integra' + #$00E7 + #$00E3 + 'o de e-mail est' + #$00E1 + ' incompleta (faltam servi' + #$00E7 + 'o, chave, SMTP ou remetente).');
  while (LUrl <> '') and (LUrl[Length(LUrl)] = '/') do
    Delete(LUrl, Length(LUrl), 1);
  LBody := TJSONObject.Create;
  LStream := nil;
  LClient := THttpClient.Create;
  try
    LBody.AddPair('smtp', LSmtp);
    LBody.AddPair('to', AToEmail);
    LBody.AddPair('subject', ASubject);
    LBody.AddPair('html', AHtml);
    LBody.AddPair('from', LFrom);
    { o remetente costuma ser um nao-responda: a resposta do cliente vai para o suporte da empresa, se ele estiver cadastrado }
    LReply := QueryScalar('SELECT btrim(email_support) FROM company WHERE id = 1', nil);
    if IsValidEmail(LReply) then
      LBody.AddPair('replyTo', LReply);
    LStream := TStringStream.Create(LBody.ToJSON, TEncoding.UTF8);
    LClient.ConnectionTimeout := 10000;
    LClient.ResponseTimeout := 45000;
    try
      LResp := LClient.Post(LUrl + '/v1/send', LStream, nil,
        [TNetHeader.Create('X-Api-Key', LKey), TNetHeader.Create('Content-Type', 'application/json')]);
    except
      on E: Exception do
        raise EProviderError.Create('N' + #$00E3 + 'o consegui falar com o servi' + #$00E7 + 'o de e-mail.');
    end;
    { nunca repete a resposta inteira: pode citar o servidor SMTP; so o codigo }
    if (LResp.StatusCode < 200) or (LResp.StatusCode > 299) then
      raise EProviderError.Create('O servi' + #$00E7 + 'o de e-mail recusou o envio (HTTP ' + IntToStr(LResp.StatusCode) + ').');
  finally
    LStream.Free;
    LClient.Free;
    LBody.Free;
  end;
end;

end.
