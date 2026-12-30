unit AdminManageControllerU;

// Tela de gestao da assinatura, usada pelo Socio do escritorio. O navegador chega com o codigo de uso unico que o servidor
// do Tramo pediu em POST /sessoes-gestao, troca por uma sessao (POST /gestao/sessao) e usa o token nas demais rotas.
// O escritorio vem SEMPRE da sessao: nenhuma rota aceita escritorio no corpo ou na rota, entao um Socio nao enxerga
// nem mexe na assinatura de outro.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminBillingU,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/gestao')]
  TAdminManageController = class(TAdminBaseController)
  private
    function Session: TMgmtSession;
  public
    [MVCPath('/sessao')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Troca o c'#$00F3'digo de uso '#$00FA'nico (vindo do link) por uma sess'#$00E3'o. O c'#$00F3'digo vale uma vez s'#$00F3' e poucos minutos. Devolve o token (Bearer) e os dados do escrit'#$00F3'rio.', 'manageExchange')]
    [MVCSwagParam(plBody, 'body', 'O c'#$00F3'digo do link', TManagementCodeBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: token, expires_at, office, user, team')]
    [MVCSwagResponses(401, 'Link inv'#$00E1'lido, usado ou vencido (LINK-INVALID)', TAdminErrorResponse)]
    procedure Exchange;

    [MVCPath('/catalogo')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Planos '#$00E0' venda com a vers'#$00E3'o e o pre'#$00E7'o de hoje, parcelas do anual e se a equipe atual cabe em cada plano.', 'manageCatalog')]
    [MVCSwagResponses(200, 'Planos e formas de pagar')]
    procedure Catalog;

    [MVCPath('/assinatura')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'A assinatura do escrit'#$00F3'rio (null se nunca contratou): plano, valor, pr'#$00F3'xima cobran'#$00E7'a, troca de plano agendada e a cobran'#$00E7'a em aberto.', 'manageSubscription')]
    [MVCSwagResponses(200, 'Assinatura ou null')]
    procedure Subscription;

    [MVCPath('/cupom')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Confere um cupom para o plano e o ciclo escolhidos e mostra o desconto, sem gravar nada: pre'#$00E7'o, desconto, valor da primeira cobran'#$00E7'a, por quantas cobran'#$00E7'as vale e, no anual, as parcelas sobre o valor com desconto.', 'manageCouponCheck')]
    [MVCSwagParam(plBody, 'body', 'C'#$00F3'digo, plano e ciclo', TCouponCheckBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: code, kind, percent ou amount_cents, duration, duration_charges, price_cents, discount_cents, first_charge_cents, installments')]
    [MVCSwagResponses(422, 'Cupom n'#$00E3'o serve (COUPON-NOT-FOUND, COUPON-INACTIVE, COUPON-NOT-YET, COUPON-EXPIRED, COUPON-EXHAUSTED, COUPON-ALREADY-USED, COUPON-NOT-FOR-PLAN, COUPON-NOT-FOR-CYCLE)', TAdminErrorResponse)]
    procedure CouponCheck;

    [MVCPath('/contratar')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Contrata um plano. Registra o aceite dos Termos de Uso (vers'#$00E3'o, data, IP e navegador), cria a assinatura e a primeira cobran'#$00E7'a e devolve o link de pagamento.', 'manageContract')]
    [MVCSwagParam(plBody, 'body', 'Plano, ciclo, forma de pagar e aceite dos termos', TContractBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'data: subscription, invoice, checkout')]
    [MVCSwagResponses(409, 'J'#$00E1' tem assinatura (ALREADY-SUBSCRIBED)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-CONTRACT, TERMS-REQUIRED, USERS-OVER-LIMIT) ou cupom que n'#$00E3'o serve (COUPON-...)', TAdminErrorResponse)]
    procedure Contract;

    [MVCPath('/cobrancas')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Hist'#$00F3'rico de cobran'#$00E7'as do escrit'#$00F3'rio.', 'manageInvoices')]
    [MVCSwagResponses(200, 'Lista de cobran'#$00E7'as')]
    procedure Invoices;

    [MVCPath('/cobrancas/($id)/pagar')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Gera (ou reaproveita) o link de pagamento de uma cobran'#$00E7'a em aberto. Se estiver vencida, o valor j'#$00E1' traz multa e juros do dia. Na renova'#$00E7''#$00E3'o, o corpo leva a forma de pagamento escolhida (sem ela, vale a que est'#$00E1' na cobran'#$00E7'a).', 'managePay')]
    [MVCSwagParam(plBody, 'body', 'A escolha do cliente (opcional)', TPayChoiceBody, ptNotDefined, False)]
    [MVCSwagParam(plPath, 'id', 'Identificador da cobran'#$00E7'a (UUID)', ptString, True)]
    [MVCSwagResponses(200, 'data: checkout (link, Pix, boleto), valores')]
    [MVCSwagResponses(404, 'Cobran'#$00E7'a n'#$00E3'o encontrada (INVOICE-NOT-FOUND)', TAdminErrorResponse)]
    procedure PayInvoice;

    [MVCPath('/notas-fiscais')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Notas fiscais do escrit'#$00F3'rio.', 'manageTaxInvoices')]
    [MVCSwagResponses(200, 'Lista de notas')]
    procedure TaxInvoices;

    [MVCPath('/cancelamento')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Pr'#$00E9'via do cancelamento, sem gravar nada: o que acontece (desist'#$00EA'ncia, fim do per'#$00ED'odo ou devolu'#$00E7''#$00E3'o do anual), at'#$00E9' quando vale e quanto volta.', 'manageCancelPreview')]
    [MVCSwagResponses(200, 'A pr'#$00E9'via')]
    procedure CancelPreview;

    [MVCPath('/cancelar')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Cancela a assinatura conforme a pr'#$00E9'via. Quem cancela fica registrado.', 'manageCancel')]
    [MVCSwagResponses(200, 'O que foi feito')]
    [MVCSwagResponses(404, 'Sem assinatura para cancelar (NO-SUBSCRIPTION)', TAdminErrorResponse)]
    procedure Cancel;

    [MVCPath('/visita')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Gest'#$00E3'o (S'#$00F3'cio)', 'Quanto tempo o Titular ficou na tela da assinatura (seconds), se escolheu algo (chose) e se acabou de abrir (open). Alimenta as listas de uso do painel.', 'manageVisit')]
    [MVCSwagResponses(200, 'data vazio')]
    [MVCSwagResponses(422, 'Segundos fora de 0 a 86400 (VAL-VISIT)', TAdminErrorResponse)]
    procedure Visit;
  end;

  { A pagina de pagamento da renovacao, aberta pelo link do e-mail, sem login. A chave e o public_id da cobranca (UUID
    aleatorio): quem o tem ve o valor daquela cobranca e pode paga-la, nada mais. }
  [MVCPath('/admin-api/v1/pagamento')]
  TAdminPayPageController = class(TAdminBaseController)
  private
    function InvoiceId: string;
  public
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('P'#$00E1'gina de pagamento', 'A cobran'#$00E7'a de renova'#$00E7''#$00E3'o para quem recebeu o link por e-mail, sem login: valor do dia (com multa e juros, se vencida), formas de pagamento ligadas no painel e, no anual, as parcelas do cart'#$00E3'o.', 'payPage')]
    [MVCSwagParam(plPath, 'id', 'Identificador da cobran'#$00E7'a (UUID)', ptString, True)]
    [MVCSwagResponses(200, 'data: status, open, amount_cents, fee_cents, interest_cents, payment_methods, installments')]
    [MVCSwagResponses(404, 'Cobran'#$00E7'a n'#$00E3'o encontrada ou que n'#$00E3'o '#$00E9' de renova'#$00E7''#$00E3'o (INVOICE-NOT-FOUND)', TAdminErrorResponse)]
    procedure Show;

    [MVCPath('/($id)/pagar')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('P'#$00E1'gina de pagamento', 'Registra a forma escolhida e gera (ou reaproveita) o link do Mercado Pago com ela.', 'payPageChoose')]
    [MVCSwagParam(plPath, 'id', 'Identificador da cobran'#$00E7'a (UUID)', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'A escolha do cliente', TPayChoiceBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: checkout (link, Pix, boleto), valores')]
    [MVCSwagResponses(409, 'J'#$00E1' paga ou cancelada (INVOICE-CLOSED)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Forma desligada (METHOD-UNAVAILABLE), inv'#$00E1'lida (VAL-PAYMENT) ou parcelas a mais (INSTALLMENTS-INVALID)', TAdminErrorResponse)]
    procedure Pay;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminPaymentU,
  AdminProviderU,
  AdminUsageU,
  AdminUtilU;

procedure RequireBilling;
begin
  if not BillingAvailable then
    raise EAdminHttp.Create(503, 'BILLING-OFF', Pt('A cobran'#$00E7'a n'#$00E3'o est'#$00E1' ligada neste ambiente.'));
end;

function TAdminManageController.Session: TMgmtSession;
var
  LHeader: string;
begin
  RequireBilling;
  LHeader := Context.Request.Headers['Authorization'];
  if not LHeader.StartsWith('Bearer ', True) then
    raise EAdminHttp.Create(401, 'SESSION', Pt('Entre novamente.'));
  if not ManagementSession(Trim(Copy(LHeader, 8, MaxInt)), Result) then
    raise EAdminHttp.Create(401, 'SESSION', Pt('Entre novamente.'));
  { so o escritorio vai para a linha de acesso (nunca o token) }
  Context.Data['admin_user'] := 'socio:' + Copy(Result.OfficeId, 1, 8);
end;

{ Quem esta agindo, para o historico: nome e e-mail que o Tramo informou ao abrir a sessao. }
function ActorOf(const ASession: TMgmtSession): string;
begin
  Result := Trim(ASession.UserName);
  if ASession.UserEmail <> '' then
    Result := Trim(Result + ' <' + ASession.UserEmail + '>');
  if Result = '' then
    Result := 'socio';
  Result := Copy(Result, 1, 200);
end;

procedure TAdminManageController.Exchange;
var
  LBody, LData: TJSONObject;
  LCode: string;
begin
  LBody := nil;
  try
    try
      RequireBilling;
      LBody := ReadBody;
      LCode := Trim(JStr(LBody, 'code'));
      if (Length(LCode) < 32) or (Length(LCode) > 128) then
        raise EAdminHttp.Create(401, 'LINK-INVALID', Pt('Link inv'#$00E1'lido ou vencido. Pe'#$00E7'a outro pelo Tramo.'));
      LData := ExchangeManagementCode(LCode, ClientIp);
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminManageController.Visit;
var
  LBody: TJSONObject;
  LSession: TMgmtSession;
begin
  LBody := nil;
  try
    try
      LSession := Session;
      LBody := ReadBody;
      RecordCheckoutVisit(LSession.OfficeId, LBody);
      RenderOk(TJSONObject.Create);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminManageController.Catalog;
begin
  try
    RenderDataText(200, ManagementCatalogJson(Session));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminManageController.Subscription;
begin
  try
    RenderDataText(200, SubscriptionSummaryJson(Session.CustomerId));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminManageController.CouponCheck;
var
  LBody: TJSONObject;
  LSession: TMgmtSession;
begin
  LBody := nil;
  try
    try
      LSession := Session;
      LBody := ReadBody;
      RenderOk(PreviewCoupon(LSession, LBody));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminManageController.Contract;
var
  LBody, LData: TJSONObject;
  LSession: TMgmtSession;
begin
  LBody := nil;
  try
    try
      LSession := Session;
      LBody := ReadBody;
      LData := ContractPlan(LSession, LBody, ClientIp, Copy(Context.Request.Headers['User-Agent'], 1, 300));
      RenderCreated(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminManageController.Invoices;
begin
  try
    RenderDataText(200, InvoicesJson(Session.CustomerId));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ A escolha no corpo: payment_method e installments (opcionais em /gestao). }
procedure ReadPayChoice(const ABody: TJSONObject; out AMethod: string; out AInstallments: Integer);
var
  LNumber: Int64;
begin
  AMethod := LowerCase(Trim(JStr(ABody, 'payment_method')));
  AInstallments := 0;
  if JHas(ABody, 'installments') then
  begin
    if (not JIntOf(JVal(ABody, 'installments'), LNumber)) or (LNumber < 1) or (LNumber > 12) then
      raise EAdminHttp.Create(422, 'VAL-PAYMENT', Pt('As parcelas v'#$00E3'o de 1 a 12.'));
    AInstallments := Integer(LNumber);
  end;
end;

procedure TAdminManageController.PayInvoice;
var
  LSession: TMgmtSession;
  LId, LMethod: string;
  LInstallments: Integer;
  LBody, LData: TJSONObject;
begin
  try
    LSession := Session;
    LMethod := '';
    LInstallments := 0;
    if Trim(Context.Request.Body) <> '' then
    begin
      LBody := ReadBody;
      try
        ReadPayChoice(LBody, LMethod, LInstallments);
      finally
        LBody.Free;
      end;
    end;
    LId := NormalizeUuid(Context.Request.Params['id']);
    if LId = '' then
      raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
    LData := CreateInvoiceCheckout(LSession.CustomerId, LId, BillingNowUtc, LMethod, LInstallments);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminManageController.TaxInvoices;
begin
  try
    RenderDataText(200, TaxInvoicesJson(Session.CustomerId));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminManageController.CancelPreview;
begin
  try
    RenderOk(CancellationPreviewJson(Session.CustomerId, BillingNowUtc));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// O motivo e opcional e nunca impede o cancelamento: {reason, note}.
procedure SaveCancelReason(const ACustomerId: Int64; const ABody: TJSONObject);
const
  REASONS: array[0..6] of string = ('price', 'not_using', 'missing_feature', 'difficult', 'competitor', 'closing', 'other');
var
  LReason, LNote, LItem: string;
  LKnown: Boolean;
begin
  LReason := JStr(ABody, 'reason');
  LNote := Copy(Trim(JStr(ABody, 'note')), 1, 500);
  LKnown := False;
  for LItem in REASONS do
    if LItem = LReason then
      LKnown := True;
  if not LKnown then
    LReason := '';
  if (LReason = '') and (LNote = '') then
    Exit;
  GDb.Execute('UPDATE subscriptions SET customer_reason = :r, customer_reason_note = :n WHERE id = (SELECT id FROM subscriptions ' +
    'WHERE customer_id = CAST(:c AS bigint) AND (cancel_at_period_end OR status = ''canceled'') ' +
    'ORDER BY cancel_requested_at DESC NULLS LAST, id DESC LIMIT 1)',
    [PTxt('r', LReason), PTxt('n', LNote), PNum('c', ACustomerId)]);
end;

procedure TAdminManageController.Cancel;
var
  LSession: TMgmtSession;
  LBody: TJSONObject;
  LResult: TJSONObject;
begin
  LBody := nil;
  try
    try
      LSession := Session;
      LBody := ReadBodyOptional;
      LResult := CancelSubscription(LSession.CustomerId, ActorOf(LSession), BillingNowUtc);
      try
        SaveCancelReason(LSession.CustomerId, LBody);
      except
        { o cancelamento ja foi feito: o motivo perdido nao vira erro para quem cancelou }
        on E: Exception do
          if GLog <> nil then
            GLog.Warn('motivo do cancelamento nao foi gravado: ' + E.Message);
      end;
      RenderOk(LResult);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

{ ---- pagina de pagamento ---- }

function TAdminPayPageController.InvoiceId: string;
begin
  RequireBilling;
  Result := NormalizeUuid(Context.Request.Params['id']);
  if Result = '' then
    raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
end;

procedure TAdminPayPageController.Show;
begin
  try
    RenderOk(PaymentPageJson(InvoiceId, BillingNowUtc));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminPayPageController.Pay;
var
  LBody: TJSONObject;
  LId, LMethod: string;
  LInstallments: Integer;
begin
  LBody := nil;
  try
    try
      LId := InvoiceId;
      LBody := ReadBody;
      ReadPayChoice(LBody, LMethod, LInstallments);
      if LMethod = '' then
        raise EAdminHttp.Create(422, 'VAL-PAYMENT', Pt('Escolha uma forma de pagamento v'#$00E1'lida.'));
      { so a renovacao tem pagina propria (404 para o resto) }
      PaymentPageJson(LId, BillingNowUtc).Free;
      RenderOk(CreateInvoiceCheckout(0, LId, BillingNowUtc, LMethod, LInstallments));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

end.
