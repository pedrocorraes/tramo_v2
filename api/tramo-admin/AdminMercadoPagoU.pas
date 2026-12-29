unit AdminMercadoPagoU;

// O Mercado Pago de verdade atras da interface IPaymentGateway (AdminProviderU), pela API de Orders (Checkout Pro): link de
// pagamento, consulta, busca por referencia e estorno. Quem decide o que o pagamento significa continua sendo AdminPaymentU;
// aqui so se fala com o provedor.
//
// Por que Orders: ao criar a aplicacao Checkout Pro (dez/2026) o Mercado Pago avisa que a API de Preferences "sera
// descontinuada em breve". Na API de Orders a ORDER e a transacao inteira (os pagamentos e estornos ficam dentro dela);
// por isso, para o resto do sistema, "o pagamento" (TGatewayPayment.Id) e o id da order (ORD...).
//
// Regras
//  - O aviso (webhook) so diz que uma order mudou: o estado vem sempre de GET /v1/orders/{id} (a fonte da verdade).
//  - FinancingCents = total_paid_amount menos total_amount (o que o comprador pagou a mais pelo parcelamento). A documentacao
//    nao diz com todas as letras que paid_amount inclui os juros do parcelamento: conferir no primeiro teste parcelado.
//  - Toda chamada que cria ou muda algo leva X-Idempotency-Key (obrigatorio na API de Orders).
//  - Nada de chamada ao provedor dentro de transacao do banco (quem chama garante).
//  - O token nunca vai para log, mensagem de erro nem resposta da API.
//  - Order sem pagamento: procura-se o pagamento comum pela preference do link (pref_id no checkout_url, merchant order,
//    /v1/payments). Foi assim no primeiro teste de verdade (21/12/2026): pagamento aprovado e a order parada em "created".
//    O estado, o valor pago, o meio e as parcelas vem dele, e o estorno vai em /v1/payments/(id)/refunds. O id segue o da order.
//  - Id so de digitos (aviso do tipo "payment", do modelo antigo): procura-se o pagamento, pega-se a fatura dele
//    (external_reference) e a order pela busca. Defensivo: a documentacao do Checkout Pro com Orders se contradiz sobre o
//    topico do aviso ("order" ou "payment").
//
// Configuracao: o token, o endereco de volta e o ambiente vem das Integracoes do painel (AdminIntegrationsU); API_URL
// (APP_MERCADOPAGO__API_URL, padrao https://api.mercadopago.com) so muda para testar com um servidor falso. O endereco dos
// avisos NAO vai em cada order (a API de Orders nao documenta esse campo): cadastra-se no painel do Mercado Pago
// (Suas integracoes > a aplicacao > Webhooks, evento Order). Sem aviso, confere-se por POST /invoices/{id}/reconcile.

interface

uses
  System.SysUtils,
  AdminProviderU;

{ mercadopago.mode = real? }
function MercadoPagoReal: Boolean;

{ O gateway de verdade. Sem token, as chamadas levantam EProviderError. }
function MercadoPagoGateway: IPaymentGateway;

{ Quem emite os links agora: "mp:<ambiente>:<16 primeiros hex do SHA-256 do token>" (nunca o token). Muda quando muda o token
  ou o ambiente; o link guardado com outro valor esta aposentado (migration 013). }
function MercadoPagoIssuer: string;

type
  { A conta dona de um Access Token (GET /users/me). IsTest = usuario de teste do Mercado Pago (apelido TESTUSER... ou etiqueta
    test_user): e o que a homologacao exige e a producao recusa. }
  TMpAccount = record
    Id, Nickname, Email: string;
    IsTest: Boolean;
  end;

{ Pergunta ao Mercado Pago de quem e o token. Devolve o HTTP (0 = nem chegou la); a conta so vale com 200. Nao grava nada. }
function MercadoPagoWhoAmI(const AToken: string; out AAccount: TMpAccount): Integer;

{ Reais em texto ("1250.5", "1250.50", "1250") em centavos; texto invalido = -1. Exposto para a bateria de unidade. }
function MpMoneyTextToCents(const AText: string): Int64;

{ Duracao ISO 8601 (P1DT2H30M) para a validade da order. Minimo de 30 minutos. }
function MpIsoDuration(const AMinutes: Int64): string;

implementation

uses
  System.Classes,
  System.DateUtils,
  System.Hash,
  System.JSON,
  System.NetEncoding,
  System.Net.HttpClient,
  System.Net.URLClient,
  System.RegularExpressions,
  System.StrUtils,
  Fwk.Database,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminUtilU;

const
  DEFAULT_API = 'https://api.mercadopago.com';
  TIMEOUT_MS = 20000;
  { a busca da API de Orders exige janela de ate 30 dias; olhamos 2 janelas (60 dias, o mesmo da conciliacao diaria) }
  SEARCH_WINDOWS = 2;
  SEARCH_DAYS = 30;

type
  TMercadoPagoGateway = class(TInterfacedObject, IPaymentGateway)
  public
    function CreateCheckout(const AReq: TCheckoutRequest): TCheckoutResult;
    function GetPayment(const AId: string; out APay: TGatewayPayment): Boolean;
    function FindByReference(const AReference: string): TArray<TGatewayPayment>;
    function Refund(const APaymentId: string; const ACents: Int64; const AIdemKey: string): string;
  end;

var
  GGateway: IPaymentGateway;

function MercadoPagoReal: Boolean;
begin
  Result := IntegrationIsReal('mercadopago');
end;

function AccessToken: string;
begin
  Result := IntegrationValue('mercadopago', 'access_token');
end;

function MercadoPagoIssuer: string;
begin
  Result := 'mp:' + IntegrationEnv('mercadopago') + ':' + LowerCase(Copy(THashSHA2.GetHashString(AccessToken), 1, 16));
end;

function ApiUrl: string;
begin
  Result := Trim(GCfg.Get('mercadopago.api_url', ''));
  if Result = '' then
    Result := DEFAULT_API;
  while (Result <> '') and (Result[Length(Result)] = '/') do
    Delete(Result, Length(Result), 1);
end;

function Fail(const AMsg: string): EProviderError;
begin
  Result := EProviderError.Create(AMsg);
end;

function NewIdemKey: string;
begin
  Result := LowerCase(TGUID.NewGuid.ToString);
  Result := StringReplace(StringReplace(Result, '{', '', []), '}', '', []);
end;

{ Faz a chamada. AStatus 0 = nem chegou la. O corpo vem como texto; nada de token em mensagem de erro. }
function MpCall(const AMethod, APath, ABody, AIdemKey: string; out AStatus: Integer): string;
var
  LClient: THTTPClient;
  LStream: TStringStream;
  LResp: IHTTPResponse;
  LHeaders: TArray<TNameValuePair>;
begin
  if AccessToken = '' then
    raise Fail(Pt('O Mercado Pago n\u00E3o est\u00E1 configurado (falta o token de acesso).'));
  AStatus := 0;
  Result := '';
  LHeaders := [TNameValuePair.Create('Authorization', 'Bearer ' + AccessToken),
    TNameValuePair.Create('Accept', 'application/json'),
    TNameValuePair.Create('Content-Type', 'application/json; charset=utf-8')];
  if AIdemKey <> '' then
    LHeaders := LHeaders + [TNameValuePair.Create('X-Idempotency-Key', AIdemKey)];
  LClient := THTTPClient.Create;
  LStream := nil;
  try
    LClient.ConnectionTimeout := TIMEOUT_MS;
    LClient.ResponseTimeout := TIMEOUT_MS;
    try
      if AMethod = 'POST' then
      begin
        LStream := TStringStream.Create(ABody, TEncoding.UTF8, False);
        LResp := LClient.Post(ApiUrl + APath, LStream, nil, LHeaders);
      end
      else
        LResp := LClient.Get(ApiUrl + APath, nil, LHeaders);
      AStatus := LResp.StatusCode;
      Result := LResp.ContentAsString(TEncoding.UTF8);
    except
      on E: Exception do
        raise Fail(Pt('O Mercado Pago n\u00E3o respondeu (') + E.ClassName + ').');
    end;
  finally
    LStream.Free;
    LClient.Free;
  end;
end;

function MercadoPagoWhoAmI(const AToken: string; out AAccount: TMpAccount): Integer;
var
  LClient: THTTPClient;
  LResp: IHTTPResponse;
  LText: string;
  LVal, LTags: TJSONValue;
  I: Integer;
begin
  AAccount.Id := '';
  AAccount.Nickname := '';
  AAccount.Email := '';
  AAccount.IsTest := False;
  Result := 0;
  if Trim(AToken) = '' then
    Exit;
  LClient := THTTPClient.Create;
  try
    LClient.ConnectionTimeout := 10000;
    LClient.ResponseTimeout := 10000;
    try
      LResp := LClient.Get(ApiUrl + '/users/me', nil, [TNameValuePair.Create('Authorization', 'Bearer ' + Trim(AToken)),
        TNameValuePair.Create('Accept', 'application/json')]);
      Result := LResp.StatusCode;
      LText := LResp.ContentAsString(TEncoding.UTF8);
    except
      Exit(0);
    end;
  finally
    LClient.Free;
  end;
  if Result <> 200 then
    Exit;
  LVal := TJSONObject.ParseJSONValue(LText);
  try
    if not (LVal is TJSONObject) then
      Exit(0);
    AAccount.Id := JStr(TJSONObject(LVal), 'id');          // numero: TJSONNumber herda de TJSONString
    AAccount.Nickname := JStr(TJSONObject(LVal), 'nickname');
    AAccount.Email := JStr(TJSONObject(LVal), 'email');
    AAccount.IsTest := Pos('TESTUSER', UpperCase(AAccount.Nickname)) = 1;
    LTags := TJSONObject(LVal).GetValue('tags');
    if LTags is TJSONArray then
      for I := 0 to TJSONArray(LTags).Count - 1 do
        if SameText(TJSONArray(LTags).Items[I].Value, 'test_user') then
          AAccount.IsTest := True;
    if AAccount.Id = '' then
      Result := 0;
  finally
    LVal.Free;
  end;
end;

{ O motivo que o Mercado Pago deu (message, ou errors[0].message na API de Orders), sem nada de segredo. }
function MpReason(const ABody: string; const AStatus: Integer): string;
var
  LVal, LErrs: TJSONValue;
  LMsg: string;
begin
  Result := 'HTTP ' + IntToStr(AStatus);
  LVal := nil;
  try
    LVal := TJSONObject.ParseJSONValue(ABody);
    if LVal is TJSONObject then
    begin
      LMsg := JStr(TJSONObject(LVal), 'message');
      LErrs := TJSONObject(LVal).GetValue('errors');
      if (LMsg = '') and (LErrs is TJSONArray) and (TJSONArray(LErrs).Count > 0) and (TJSONArray(LErrs).Items[0] is TJSONObject) then
        LMsg := JStr(TJSONObject(TJSONArray(LErrs).Items[0]), 'message', JStr(TJSONObject(TJSONArray(LErrs).Items[0]), 'code'));
      if LMsg <> '' then
        Result := Result + ': ' + Copy(LMsg, 1, 160);
    end;
  except
    // corpo que nao e JSON: fica so o status
  end;
  LVal.Free;
end;

function ParseObject(const ABody: string): TJSONObject;
var
  LVal: TJSONValue;
begin
  LVal := nil;
  try
    LVal := TJSONObject.ParseJSONValue(ABody);
  except
    LVal := nil;
  end;
  if not (LVal is TJSONObject) then
  begin
    LVal.Free;
    raise Fail(Pt('A resposta do Mercado Pago n\u00E3o p\u00F4de ser lida.'));
  end;
  Result := TJSONObject(LVal);
end;

function MpMoneyTextToCents(const AText: string): Int64;
var
  LText, LInt, LFrac: string;
  LDot: Integer;
  LNeg: Boolean;
begin
  Result := -1;
  LText := Trim(AText);
  LNeg := (LText <> '') and (LText[1] = '-');
  if LNeg then
    Delete(LText, 1, 1);
  if not TRegEx.IsMatch(LText, '^\d{1,15}(\.\d{0,6})?$') then
    Exit;
  LDot := Pos('.', LText);
  if LDot = 0 then
  begin
    LInt := LText;
    LFrac := '';
  end
  else
  begin
    LInt := Copy(LText, 1, LDot - 1);
    LFrac := Copy(LText, LDot + 1, MaxInt);
  end;
  LFrac := Copy(LFrac + '00', 1, 2);
  Result := StrToInt64(LInt) * 100 + StrToInt(LFrac);
  if LNeg then
    Result := -Result;
end;

{ Valor em reais (texto na API de Orders; numero por garantia) em centavos. Ausente ou invalido = 0. }
function CentsOf(const AVal: TJSONValue): Int64;
begin
  Result := 0;
  if AVal is TJSONNumber then       // antes de TJSONString: TJSONNumber herda dela
    Result := Round(TJSONNumber(AVal).AsDouble * 100)
  else if AVal is TJSONString then
    Result := MpMoneyTextToCents(TJSONString(AVal).Value);
  if Result < 0 then
    Result := 0;
end;

{ Centavos no texto que a API de Orders pede ("1250.00"). }
function MoneyText(const ACents: Int64): string;
begin
  Result := IntToStr(ACents div 100) + '.' + Format('%.2d', [ACents mod 100]);
end;

function MpIsoDuration(const AMinutes: Int64): string;
var
  LMin, LDays, LHours: Int64;
begin
  LMin := AMinutes;
  if LMin < 30 then
    LMin := 30;
  LDays := LMin div 1440;
  LMin := LMin mod 1440;
  LHours := LMin div 60;
  LMin := LMin mod 60;
  Result := 'P';
  if LDays > 0 then
    Result := Result + IntToStr(LDays) + 'D';
  if (LHours > 0) or (LMin > 0) then
  begin
    Result := Result + 'T';
    if LHours > 0 then
      Result := Result + IntToStr(LHours) + 'H';
    if LMin > 0 then
      Result := Result + IntToStr(LMin) + 'M';
  end;
end;

function Rfc3339(const AUtc: TDateTime): string;
begin
  Result := FormatDateTime('yyyy"-"mm"-"dd"T"hh":"nn":"ss"Z"', AUtc);
end;

function IdText(const AVal: TJSONValue): string;
begin
  Result := '';
  if AVal is TJSONNumber then
    Result := TJSONNumber(AVal).ToString
  else if AVal is TJSONString then
    Result := TJSONString(AVal).Value;
end;

{ id de order (ORD...) ou de pagamento antigo (so digitos): letras, digitos, - e _, ate 64 }
function ValidId(const AId: string): Boolean;
begin
  Result := TRegEx.IsMatch(AId, '^[A-Za-z0-9_-]{1,64}$');
end;

{ O estado da ORDER no vocabulario do sistema (o mesmo de antes: approved, pending, in_process, rejected, cancelled,
  refunded, charged_back). }
function MapOrderStatus(const AStatus, ADetail: string): string;
begin
  if AStatus = 'processed' then
  begin
    if ADetail = 'waiting_capture' then
      Exit('pending');
    Exit('approved');               // accredited, partially_refunded (o estorno parcial vem em RefundedCents)
  end;
  if AStatus = 'refunded' then
    Exit('refunded');
  if AStatus = 'charged_back' then
    Exit('charged_back');
  if AStatus = 'failed' then
    Exit('rejected');
  if (AStatus = 'canceled') or (AStatus = 'expired') then
    Exit('cancelled');
  if AStatus = 'processing' then
    Exit('in_process');
  { created, action_required (Pix ou boleto gerado, esperando) e qualquer coisa nova: ainda nao e dinheiro na mao }
  Result := 'pending';
end;

function MapMethod(const ATypeId, AMethodId: string): string;
begin
  if (ATypeId = 'credit_card') or (ATypeId = 'debit_card') or (ATypeId = 'prepaid_card') then
    Exit('card');
  if (AMethodId = 'pix') or (ATypeId = 'bank_transfer') then
    Exit('pix');
  if ATypeId = 'ticket' then
    Exit('boleto');
  Result := ATypeId;
end;

{ O pagamento principal da order: o processado, senao o primeiro. }
function MainPayment(const AOrder: TJSONObject): TJSONObject;
var
  LTx, LPays: TJSONValue;
  I: Integer;
begin
  Result := nil;
  LTx := AOrder.GetValue('transactions');
  if not (LTx is TJSONObject) then
    Exit;
  LPays := TJSONObject(LTx).GetValue('payments');
  if not (LPays is TJSONArray) then
    Exit;
  for I := 0 to TJSONArray(LPays).Count - 1 do
    if TJSONArray(LPays).Items[I] is TJSONObject then
    begin
      if Result = nil then
        Result := TJSONObject(TJSONArray(LPays).Items[I]);
      if JStr(TJSONObject(TJSONArray(LPays).Items[I]), 'status') = 'processed' then
        Exit(TJSONObject(TJSONArray(LPays).Items[I]));
    end;
end;

{ Soma dos estornos da order que nao falharam. }
function RefundedOf(const AOrder: TJSONObject): Int64;
var
  LTx, LRefs: TJSONValue;
  LSt: string;
  I: Integer;
begin
  Result := 0;
  LTx := AOrder.GetValue('transactions');
  if not (LTx is TJSONObject) then
    Exit;
  LRefs := TJSONObject(LTx).GetValue('refunds');
  if not (LRefs is TJSONArray) then
    Exit;
  for I := 0 to TJSONArray(LRefs).Count - 1 do
    if TJSONArray(LRefs).Items[I] is TJSONObject then
    begin
      LSt := JStr(TJSONObject(TJSONArray(LRefs).Items[I]), 'status');
      if (LSt <> 'failed') and (LSt <> 'rejected') and (LSt <> 'canceled') then
        Inc(Result, CentsOf(JVal(TJSONObject(TJSONArray(LRefs).Items[I]), 'amount')));
    end;
end;

function ToPayment(const AOrder: TJSONObject): TGatewayPayment;
var
  LPay, LPm, LPayer: TJSONValue;
  LAsked, LPaid: Int64;
  LUpdated: string;
begin
  Result.Id := IdText(JVal(AOrder, 'id'));
  Result.Reference := JStr(AOrder, 'external_reference');
  Result.Status := MapOrderStatus(JStr(AOrder, 'status'), JStr(AOrder, 'status_detail'));
  Result.StatusDetail := Copy(JStr(AOrder, 'status_detail'), 1, 80);
  LAsked := CentsOf(JVal(AOrder, 'total_amount'));
  Result.AmountCents := LAsked;
  LPaid := CentsOf(JVal(AOrder, 'total_paid_amount'));
  Result.FinancingCents := 0;
  if LPaid > LAsked then
    Result.FinancingCents := LPaid - LAsked;
  Result.RefundedCents := RefundedOf(AOrder);
  { order estornada sem a lista de estornos (ex.: resumo da busca): vale o total pago }
  if (Result.Status = 'refunded') and (Result.RefundedCents = 0) then
  begin
    Result.RefundedCents := LPaid;
    if Result.RefundedCents = 0 then
      Result.RefundedCents := LAsked;
  end;
  { pago MENOS que o pedido (cupom do proprio Mercado Pago, por exemplo): vale o que foi pago, e o sistema acusa "valor
    diferente" em vez de dar a cobranca por paga pelo valor cheio }
  if (Result.Status = 'approved') and (Result.RefundedCents = 0) and (LPaid > 0) and (LPaid < LAsked) then
    Result.AmountCents := LPaid;
  Result.Method := '';
  Result.Installments := 1;
  LPay := MainPayment(AOrder);
  if LPay is TJSONObject then
  begin
    LPm := TJSONObject(LPay).GetValue('payment_method');
    if LPm is TJSONObject then
    begin
      Result.Method := MapMethod(JStr(TJSONObject(LPm), 'type'), JStr(TJSONObject(LPm), 'id'));
      if JVal(TJSONObject(LPm), 'installments') is TJSONNumber then
        Result.Installments := Round(TJSONNumber(JVal(TJSONObject(LPm), 'installments')).AsDouble);
    end;
  end;
  if Result.Installments < 1 then
    Result.Installments := 1;
  Result.PayerEmail := '';
  LPayer := JVal(AOrder, 'payer');
  if LPayer is TJSONObject then
    Result.PayerEmail := Copy(JStr(TJSONObject(LPayer), 'email'), 1, 160);
  LUpdated := JStr(AOrder, 'last_updated_date');
  if LUpdated = '' then
    LUpdated := JStr(AOrder, 'created_date');
  try
    Result.UpdatedAt := ISO8601ToDate(LUpdated, True);
  except
    Result.UpdatedAt := RealNowUtc;
  end;
end;

// GET /v1/orders/(id): a order inteira (o chamador libera). nil = nao existe.
function FetchOrder(const AId: string): TJSONObject;
var
  LStatus: Integer;
  LText: string;
begin
  Result := nil;
  if not ValidId(AId) then
    Exit;
  LText := MpCall('GET', '/v1/orders/' + TNetEncoding.URL.Encode(AId), '', '', LStatus);
  if (LStatus = 404) or (LStatus = 400) then
    Exit;
  if LStatus <> 200 then
    raise Fail(Pt('O Mercado Pago n\u00E3o devolveu a cobran\u00E7a (') + MpReason(LText, LStatus) + ').');
  Result := ParseObject(LText);
end;

{ ---- o pagamento comum por tras da order ----
  Visto no primeiro teste de verdade (21/12/2026, ambiente de teste): no Checkout Pro com Orders o Mercado Pago cria uma
  preference por tras (o pref_id vem no checkout_url) e o pagamento entra como pagamento comum (/v1/payments), ligado a uma
  merchant order dessa preference; a order ficou "created", sem transacoes, depois do pagamento aprovado. Por isso: order
  sem pagamento = procura-se o pagamento comum pela preference do link. O id continua sendo o da order (uma compra, um id:
  nada em dobro se um dia a order passar a refletir o pagamento). }

{ O pref_id do link guardado para a order ('' = link sem preference, nada a procurar). }
function StoredPrefOf(const AOrderId: string): string;
var
  LUrl: string;
  LMatch: TMatch;
begin
  Result := '';
  LUrl := QueryScalar('SELECT checkout_url FROM invoice_checkouts WHERE preference_id = :o ORDER BY id DESC LIMIT 1',
    [PTxt('o', AOrderId)]);
  LMatch := TRegEx.Match(LUrl, '[?&]pref_id=([A-Za-z0-9_-]{1,64})');
  if LMatch.Success then
    Result := LMatch.Groups[1].Value;
end;

{ Peso do estado do pagamento comum para escolher o que vale: dinheiro que entrou > em andamento > recusado. }
function ClassicRank(const AStatus: string): Integer;
begin
  if (AStatus = 'approved') or (AStatus = 'refunded') or (AStatus = 'charged_back') or (AStatus = 'in_mediation') then
    Exit(3);
  if (AStatus = 'pending') or (AStatus = 'in_process') or (AStatus = 'authorized') then
    Exit(2);
  Result := 1;
end;

{ O pagamento comum da preference (GET /merchant_orders/search e /v1/payments/(id)), o chamador libera. nil = nenhum. }
function LinkedPayment(const APrefId: string): TJSONObject;
var
  LStatus, I, J, LBestRank, LRank: Integer;
  LText, LBestId, LId: string;
  LObj: TJSONObject;
  LElems, LPays: TJSONValue;
  LPay: TJSONObject;
begin
  Result := nil;
  if (APrefId = '') or not ValidId(APrefId) then
    Exit;
  LText := MpCall('GET', '/merchant_orders/search?preference_id=' + TNetEncoding.URL.Encode(APrefId), '', '', LStatus);
  if LStatus <> 200 then
    raise Fail(Pt('O Mercado Pago n\u00E3o fez a busca do pagamento (') + MpReason(LText, LStatus) + ').');
  LBestId := '';
  LBestRank := 0;
  LObj := ParseObject(LText);
  try
    LElems := JVal(LObj, 'elements');
    if LElems is TJSONArray then
      for I := 0 to TJSONArray(LElems).Count - 1 do
        if (TJSONArray(LElems).Items[I] is TJSONObject) and
          (JStr(TJSONObject(TJSONArray(LElems).Items[I]), 'preference_id') = APrefId) then
        begin
          LPays := JVal(TJSONObject(TJSONArray(LElems).Items[I]), 'payments');
          if LPays is TJSONArray then
            for J := 0 to TJSONArray(LPays).Count - 1 do
              if TJSONArray(LPays).Items[J] is TJSONObject then
              begin
                LPay := TJSONObject(TJSONArray(LPays).Items[J]);
                LId := IdText(JVal(LPay, 'id'));
                LRank := ClassicRank(JStr(LPay, 'status'));
                { o de maior peso; empate: o mais novo (id maior) }
                if (LId <> '') and (OnlyDigits(LId) = LId) and ((LRank > LBestRank) or
                  ((LRank = LBestRank) and ((Length(LId) > Length(LBestId)) or
                  ((Length(LId) = Length(LBestId)) and (LId > LBestId))))) then
                begin
                  LBestId := LId;
                  LBestRank := LRank;
                end;
              end;
        end;
  finally
    LObj.Free;
  end;
  if LBestId = '' then
    Exit;
  LText := MpCall('GET', '/v1/payments/' + LBestId, '', '', LStatus);
  if LStatus <> 200 then
    raise Fail(Pt('O Mercado Pago n\u00E3o devolveu o pagamento (') + MpReason(LText, LStatus) + ').');
  Result := ParseObject(LText);
end;

{ O estado do pagamento comum no vocabulario do sistema. }
function MapClassicStatus(const AStatus: string): string;
begin
  if (AStatus = 'approved') or (AStatus = 'in_mediation') then
    Exit('approved');               // em disputa o dinheiro entrou; o chargeback, se vier, chega como charged_back
  if (AStatus = 'refunded') or (AStatus = 'charged_back') or (AStatus = 'in_process') or (AStatus = 'rejected') then
    Exit(AStatus);
  if AStatus = 'cancelled' then
    Exit('cancelled');
  Result := 'pending';              // pending, authorized e qualquer coisa nova
end;

{ Poe no pagamento da order o que o pagamento comum diz (estado, pago, taxa, estorno, meio, parcelas). }
procedure ApplyClassic(var APay: TGatewayPayment; const AClassic: TJSONObject);
var
  LDet, LPayer: TJSONValue;
  LPaid: Int64;
  LUpdated: string;
begin
  APay.Status := MapClassicStatus(JStr(AClassic, 'status'));
  APay.StatusDetail := Copy(JStr(AClassic, 'status_detail'), 1, 80);
  LPaid := 0;
  LDet := JVal(AClassic, 'transaction_details');
  if LDet is TJSONObject then
    LPaid := CentsOf(JVal(TJSONObject(LDet), 'total_paid_amount'));
  if LPaid = 0 then
    LPaid := CentsOf(JVal(AClassic, 'transaction_amount'));
  APay.FinancingCents := 0;
  if LPaid > APay.AmountCents then
    APay.FinancingCents := LPaid - APay.AmountCents;
  APay.RefundedCents := CentsOf(JVal(AClassic, 'transaction_amount_refunded'));
  if (APay.Status = 'refunded') and (APay.RefundedCents = 0) then
    APay.RefundedCents := LPaid;
  { pago MENOS que o pedido (cupom do proprio Mercado Pago): vale o que foi pago (o sistema acusa "valor diferente") }
  if (APay.Status = 'approved') and (APay.RefundedCents = 0) and (LPaid > 0) and (LPaid < APay.AmountCents) then
    APay.AmountCents := LPaid;
  APay.Method := MapMethod(JStr(AClassic, 'payment_type_id'), JStr(AClassic, 'payment_method_id'));
  APay.Installments := 1;
  if JVal(AClassic, 'installments') is TJSONNumber then
    APay.Installments := Round(TJSONNumber(JVal(AClassic, 'installments')).AsDouble);
  if APay.Installments < 1 then
    APay.Installments := 1;
  if APay.PayerEmail = '' then
  begin
    LPayer := JVal(AClassic, 'payer');
    if LPayer is TJSONObject then
      APay.PayerEmail := Copy(JStr(TJSONObject(LPayer), 'email'), 1, 160);
  end;
  LUpdated := JStr(AClassic, 'date_last_updated');
  if LUpdated <> '' then
    try
      APay.UpdatedAt := ISO8601ToDate(LUpdated, True);
    except
      { fica a data da order }
    end;
end;

{ ---- o gateway ---- }

function TMercadoPagoGateway.CreateCheckout(const AReq: TCheckoutRequest): TCheckoutResult;
var
  LBody, LItem, LPayer, LConfig, LPm, LOnline: TJSONObject;
  LItems, LExcl: TJSONArray;
  LTypes: TArray<string>;
  LType, LText, LReturn: string;
  LResp: TJSONObject;
  LInstallments, LStatus: Integer;
  LMinutes: Int64;
begin
  LBody := TJSONObject.Create;
  try
    LBody.AddPair('type', 'online');
    LBody.AddPair('processing_mode', 'manual');       // o unico valor do Checkout Pro
    LBody.AddPair('total_amount', MoneyText(AReq.AmountCents));
    LBody.AddPair('external_reference', AReq.Reference);
    LBody.AddPair('description', Copy(AReq.Description, 1, 120));
    LMinutes := MinutesBetween(AReq.ExpiresAt, RealNowUtc);
    if AReq.ExpiresAt < RealNowUtc then
      LMinutes := 0;
    LBody.AddPair('expiration_time', MpIsoDuration(LMinutes));
    LItem := TJSONObject.Create;
    LItem.AddPair('title', Copy(AReq.Description, 1, 120));
    LItem.AddPair('unit_price', MoneyText(AReq.AmountCents));
    LItem.AddPair('quantity', TJSONNumber.Create(1));
    LItem.AddPair('external_code', Copy(AReq.Reference, 1, 30));
    LItems := TJSONArray.Create;
    LItems.AddElement(LItem);
    LBody.AddPair('items', LItems);
    if AReq.PayerEmail <> '' then
    begin
      LPayer := TJSONObject.Create;
      LPayer.AddPair('email', AReq.PayerEmail);
      LBody.AddPair('payer', LPayer);
    end;

    LConfig := TJSONObject.Create;
    LBody.AddPair('config', LConfig);
    LConfig.AddPair('statement_descriptor', 'TRAMO');
    { o meio de pagamento escolhido na contratacao: o resto fica de fora do link }
    if AReq.Method = 'pix' then
      LTypes := ['credit_card', 'debit_card', 'prepaid_card', 'ticket', 'atm']
    else if AReq.Method = 'boleto' then
      LTypes := ['credit_card', 'debit_card', 'prepaid_card', 'bank_transfer', 'atm']
    else
      LTypes := ['debit_card', 'prepaid_card', 'ticket', 'bank_transfer', 'atm'];
    LExcl := TJSONArray.Create;
    for LType in LTypes do
      LExcl.Add(LType);
    LPm := TJSONObject.Create;
    LPm.AddPair('not_allowed_types', LExcl);
    LInstallments := AReq.Installments;
    if (AReq.Method <> 'card') or (LInstallments < 1) then
      LInstallments := 1;
    LPm.AddPair('max_installments', TJSONNumber.Create(LInstallments));
    LConfig.AddPair('payment_method', LPm);
    LReturn := IntegrationValue('mercadopago', 'return_url');
    { sem endereco no painel: volta para a tela da assinatura (o Mercado Pago so aceita https) }
    if (LReturn = '') and Trim(GCfg.Get('management.front_url', '')).StartsWith('https://', True) then
      LReturn := Trim(GCfg.Get('management.front_url', ''));
    { renovacao: volta para a pagina de pagamento dela, que abre sem entrar no Tramo }
    if AReq.ReturnUrl.StartsWith('https://', True) then
      LReturn := AReq.ReturnUrl;
    if LReturn <> '' then
    begin
      LOnline := TJSONObject.Create;
      LOnline.AddPair('success_url', LReturn);
      LOnline.AddPair('pending_url', LReturn);
      LOnline.AddPair('failure_url', LReturn);
      LOnline.AddPair('auto_return', 'approved');
      LConfig.AddPair('online', LOnline);
    end;
    LText := MpCall('POST', '/v1/orders', LBody.ToJSON, NewIdemKey, LStatus);
  finally
    LBody.Free;
  end;
  if (LStatus <> 200) and (LStatus <> 201) then
    raise Fail(Pt('O Mercado Pago recusou o link de pagamento (') + MpReason(LText, LStatus) + ').');
  LResp := ParseObject(LText);
  try
    Result.PreferenceId := IdText(JVal(LResp, 'id'));     // o id da order (a coluna guarda o id do provedor)
    Result.CheckoutUrl := JStr(LResp, 'checkout_url');
  finally
    LResp.Free;
  end;
  if (Result.PreferenceId = '') or (Result.CheckoutUrl = '') then
    raise Fail(Pt('O Mercado Pago n\u00E3o devolveu o link de pagamento.'));
  { Checkout Pro mostra o Pix e o boleto na propria pagina do Mercado Pago: nao ha codigo para guardar aqui }
  Result.PixCode := '';
  Result.BoletoLine := '';
  Result.ExpiresAt := AReq.ExpiresAt;
end;

{ Aviso do modelo antigo (id de pagamento so com digitos): a fatura do pagamento e, dela, a order. }
function LegacyPaymentToOrder(const AGateway: TMercadoPagoGateway; const APaymentId: string; out APay: TGatewayPayment): Boolean;
var
  LStatus, I: Integer;
  LText, LRef: string;
  LObj: TJSONObject;
  LOrders: TArray<TGatewayPayment>;
begin
  Result := False;
  LText := MpCall('GET', '/v1/payments/' + APaymentId, '', '', LStatus);
  if LStatus <> 200 then
    Exit;
  LObj := ParseObject(LText);
  try
    LRef := JStr(LObj, 'external_reference');
  finally
    LObj.Free;
  end;
  if LRef = '' then
    Exit;
  LOrders := AGateway.FindByReference(LRef);
  for I := 0 to High(LOrders) do
    if (not Result) or (LOrders[I].Status = 'approved') then
    begin
      APay := LOrders[I];
      Result := True;
      if APay.Status = 'approved' then
        Exit;
    end;
end;

function TMercadoPagoGateway.GetPayment(const AId: string; out APay: TGatewayPayment): Boolean;
var
  LObj, LClassic: TJSONObject;
  LNoPayment: Boolean;
begin
  if not ValidId(AId) then
    Exit(False);
  if OnlyDigits(AId) = AId then
    Exit(LegacyPaymentToOrder(Self, AId, APay));
  LObj := FetchOrder(AId);
  if LObj = nil then
    Exit(False);
  try
    APay := ToPayment(LObj);
    LNoPayment := MainPayment(LObj) = nil;
  finally
    LObj.Free;
  end;
  { order sem pagamento: o pagamento comum da preference do link (o Checkout Pro com Orders paga por ali) }
  if LNoPayment then
  begin
    LClassic := LinkedPayment(StoredPrefOf(AId));
    if LClassic <> nil then
      try
        ApplyClassic(APay, LClassic);
      finally
        LClassic.Free;
      end;
  end;
  Result := True;
end;

function TMercadoPagoGateway.FindByReference(const AReference: string): TArray<TGatewayPayment>;
var
  LStatus, I, W: Integer;
  LText, LId: string;
  LObj: TJSONObject;
  LList: TJSONValue;
  LEnd, LBegin: TDateTime;
  LIds: TArray<string>;
  LPay: TGatewayPayment;
  LRows: TFwkRowSet;
  LRow: TFwkRow;
begin
  SetLength(Result, 0);
  if (AReference = '') or not TRegEx.IsMatch(AReference, '^[A-Za-z0-9_-]{1,64}$') then
    Exit;
  SetLength(LIds, 0);
  { 1) as orders que o proprio Tramo criou para a fatura com a credencial atual (o id fica guardado no link): nao dependem
    da busca. Link de outra credencial e de outra conta: o Mercado Pago nem mostraria. }
  LRows := GDb.Query('SELECT DISTINCT k.preference_id FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id ' +
    'WHERE CAST(i.public_id AS text) = :r AND k.preference_id <> '''' AND k.issuer = :iss',
    [PTxt('r', AReference), PTxt('iss', MercadoPagoIssuer)]);
  try
    for LRow in LRows do
      if ValidId(VarText(LRow['preference_id'])) then
        LIds := LIds + [VarText(LRow['preference_id'])];
  finally
    LRows.Free;
  end;
  { 2) a busca do Mercado Pago (pega order criada por fora, por exemplo um link antigo): janelas de ate 30 dias; o fim
    fica uns minutos a frente para nao perder a order criada agora (a busca corta no segundo) }
  LEnd := IncMinute(RealNowUtc, 5);
  for W := 1 to SEARCH_WINDOWS do
  begin
    LBegin := IncDay(LEnd, -SEARCH_DAYS);
    LText := MpCall('GET', '/v1/orders?external_reference=' + TNetEncoding.URL.Encode(AReference) + '&begin_date=' +
      TNetEncoding.URL.Encode(Rfc3339(LBegin)) + '&end_date=' + TNetEncoding.URL.Encode(Rfc3339(LEnd)) + '&limit=50', '', '', LStatus);
    if LStatus <> 200 then
      raise Fail(Pt('O Mercado Pago n\u00E3o fez a busca (') + MpReason(LText, LStatus) + ').');
    LObj := ParseObject(LText);
    try
      LList := JVal(LObj, 'data');
      if LList is TJSONArray then
        for I := 0 to TJSONArray(LList).Count - 1 do
          if TJSONArray(LList).Items[I] is TJSONObject then
          begin
            LId := IdText(JVal(TJSONObject(TJSONArray(LList).Items[I]), 'id'));
            if (LId <> '') and (JStr(TJSONObject(TJSONArray(LList).Items[I]), 'external_reference') = AReference) and
              (IndexStr(LId, LIds) < 0) then
              LIds := LIds + [LId];
          end;
    finally
      LObj.Free;
    end;
    LEnd := LBegin;
  end;
  { o resumo da busca nao traz tudo (estornos, e-mail): cada order e lida inteira }
  for LId in LIds do
    if (OnlyDigits(LId) <> LId) and GetPayment(LId, LPay) then
      Result := Result + [LPay];
end;

{ Estorno no pagamento comum (POST /v1/payments/(id)/refunds): sem corpo = total; com amount (em reais, numero) = parcial. }
function RefundClassic(const AOrderId: string; const ACents: Int64; const AIdemKey: string): string;
var
  LStatus: Integer;
  LText, LPayId, LBodyText, LKey: string;
  LClassic, LResp: TJSONObject;
  LDet: TJSONValue;
  LPaid, LAlready: Int64;
begin
  LClassic := LinkedPayment(StoredPrefOf(AOrderId));
  if LClassic = nil then
    raise Fail(Pt('O Mercado Pago n\u00E3o informou o pagamento da cobran\u00E7a para o estorno.'));
  try
    LPayId := IdText(JVal(LClassic, 'id'));
    LPaid := 0;
    LDet := JVal(LClassic, 'transaction_details');
    if LDet is TJSONObject then
      LPaid := CentsOf(JVal(TJSONObject(LDet), 'total_paid_amount'));
    if LPaid = 0 then
      LPaid := CentsOf(JVal(LClassic, 'transaction_amount'));
    LAlready := CentsOf(JVal(LClassic, 'transaction_amount_refunded'));
  finally
    LClassic.Free;
  end;
  if (LPayId = '') or (OnlyDigits(LPayId) <> LPayId) then
    raise Fail(Pt('O Mercado Pago n\u00E3o informou o pagamento da cobran\u00E7a para o estorno.'));
  if (LAlready = 0) and (ACents >= LPaid) then
    LBodyText := ''
  else
    LBodyText := '{"amount":' + MoneyText(ACents) + '}';
  LKey := AIdemKey;
  if LKey = '' then
    LKey := NewIdemKey;
  LText := MpCall('POST', '/v1/payments/' + LPayId + '/refunds', LBodyText, Copy(LKey, 1, 128), LStatus);
  if (LStatus <> 200) and (LStatus <> 201) then
    raise Fail(Pt('O Mercado Pago recusou o estorno (') + MpReason(LText, LStatus) + ').');
  LResp := ParseObject(LText);
  try
    Result := IdText(JVal(LResp, 'id'));
  finally
    LResp.Free;
  end;
  if Result = '' then
    Result := LPayId + ':refund';
end;

function TMercadoPagoGateway.Refund(const APaymentId: string; const ACents: Int64; const AIdemKey: string): string;
var
  LStatus, I: Integer;
  LText, LTxId, LBodyText, LKey: string;
  LOrder, LBody, LOne, LResp: TJSONObject;
  LArr: TJSONArray;
  LPay: TJSONObject;
  LPaid, LAlready: Int64;
  LTx, LRefs: TJSONValue;
begin
  if (APaymentId = '') or (OnlyDigits(APaymentId) = APaymentId) or not ValidId(APaymentId) or (ACents < 1) then
    raise Fail(Pt('Pedido de estorno inv\u00E1lido.'));
  LOrder := FetchOrder(APaymentId);
  if LOrder = nil then
    raise Fail(Pt('O Mercado Pago n\u00E3o achou a cobran\u00E7a para estornar.'));
  try
    LPaid := CentsOf(JVal(LOrder, 'total_paid_amount'));
    if LPaid = 0 then
      LPaid := CentsOf(JVal(LOrder, 'total_amount'));
    LAlready := RefundedOf(LOrder);
    LPay := MainPayment(LOrder);
    LTxId := '';
    if LPay <> nil then
      LTxId := IdText(JVal(LPay, 'id'));
  finally
    LOrder.Free;
  end;
  { order sem pagamento: o dinheiro entrou pelo pagamento comum da preference; o estorno vai nele }
  if LTxId = '' then
    Exit(RefundClassic(APaymentId, ACents, AIdemKey));
  { tudo o que falta devolver = estorno total (sem corpo); menos que isso = parcial no pagamento da order }
  if (LAlready = 0) and (ACents >= LPaid) then
    LBodyText := ''
  else
  begin
    if LTxId = '' then
      raise Fail(Pt('O Mercado Pago n\u00E3o informou o pagamento da cobran\u00E7a para o estorno parcial.'));
    LBody := TJSONObject.Create;
    try
      LOne := TJSONObject.Create;
      LOne.AddPair('id', LTxId);
      LOne.AddPair('amount', MoneyText(ACents));
      LArr := TJSONArray.Create;
      LArr.AddElement(LOne);
      LBody.AddPair('transactions', LArr);
      LBodyText := LBody.ToJSON;
    finally
      LBody.Free;
    end;
  end;
  LKey := AIdemKey;
  if LKey = '' then
    LKey := NewIdemKey;
  LText := MpCall('POST', '/v1/orders/' + TNetEncoding.URL.Encode(APaymentId) + '/refund', LBodyText, Copy(LKey, 1, 128), LStatus);
  if (LStatus <> 200) and (LStatus <> 201) then
    raise Fail(Pt('O Mercado Pago recusou o estorno (') + MpReason(LText, LStatus) + ').');
  LResp := ParseObject(LText);
  try
    { o id do estorno: o ultimo de transactions.refunds }
    Result := '';
    LTx := LResp.GetValue('transactions');
    if LTx is TJSONObject then
    begin
      LRefs := TJSONObject(LTx).GetValue('refunds');
      if LRefs is TJSONArray then
        for I := TJSONArray(LRefs).Count - 1 downto 0 do
          if TJSONArray(LRefs).Items[I] is TJSONObject then
          begin
            Result := IdText(JVal(TJSONObject(TJSONArray(LRefs).Items[I]), 'id'));
            if Result <> '' then
              Break;
          end;
    end;
    if Result = '' then
      Result := APaymentId + ':refund';
  finally
    LResp.Free;
  end;
end;

function MercadoPagoGateway: IPaymentGateway;
begin
  if GGateway = nil then
    GGateway := TMercadoPagoGateway.Create;
  Result := GGateway;
end;

initialization

finalization
  GGateway := nil;

end.
