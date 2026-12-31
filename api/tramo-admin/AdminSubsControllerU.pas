unit AdminSubsControllerU;

// Painel administrativo das assinaturas (quem entrou com usuario e senha): lista e detalhe, excecoes que pedem uma pessoa,
// filas de licenca e de e-mail, agendador. As rotas /sim/* e o agendador manual so existem fora de producao, com o provedor
// simulado: servem para o front e o Pedro verem o fluxo inteiro sem Mercado Pago de verdade.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1')]
  [MVCSwagAuthentication]
  TAdminSubsController = class(TAdminBaseController)
  public
    [MVCPath('/subscriptions')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Assinaturas', 'Lista de assinaturas (mais nova primeiro). Filtros: ?status= (pending, active, past_due, suspended, canceled) &q= (parte do nome do escrit'#$00F3'rio) &limit=1..200 &before_id= (para a p'#$00E1'gina seguinte, o menor id recebido).', 'listSubscriptions')]
    [MVCSwagParam(plQuery, 'status', 'Situa'#$00E7''#$00E3'o', ptString, False)]
    [MVCSwagParam(plQuery, 'q', 'Parte do nome do escrit'#$00F3'rio', ptString, False)]
    [MVCSwagParam(plQuery, 'limit', 'Quantas (padr'#$00E3'o 50, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagParam(plQuery, 'before_id', 'S'#$00F3' ids menores que este', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de assinaturas')]
    [MVCSwagResponses(503, 'Cobran'#$00E7'a desligada neste ambiente (BILLING-OFF)', TAdminErrorResponse)]
    procedure ListSubscriptions;

    [MVCPath('/subscriptions/($id)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Assinaturas', 'Uma assinatura por inteiro: cliente, plano, cobran'#$00E7'as, hist'#$00F3'rico, notas fiscais, estornos, trocas de plano agendadas e a licen'#$00E7'a de hoje.', 'getSubscription')]
    [MVCSwagParam(plPath, 'id', 'N'#$00FA'mero da assinatura', ptInteger, True)]
    [MVCSwagResponses(200, 'Assinatura')]
    [MVCSwagResponses(404, 'N'#$00E3'o encontrada (NOT-FOUND)', TAdminErrorResponse)]
    procedure GetSubscription;

    [MVCPath('/exceptions')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Exce'#$00E7''#$00F5'es', 'Casos que pedem uma pessoa: pagamento em duplicidade, valor diferente, estorno que falhou, nota fiscal que n'#$00E3'o saiu, troca de plano parada, licen'#$00E7'a recusada pelo Tramo, chargeback. ?status=open (padr'#$00E3'o) | resolved | all, ?limit=1..200, ?before_id=.', 'listExceptions')]
    [MVCSwagParam(plQuery, 'status', 'open (padr'#$00E3'o), resolved ou all', ptString, False)]
    [MVCSwagParam(plQuery, 'limit', 'Quantas (padr'#$00E3'o 50, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagParam(plQuery, 'before_id', 'S'#$00F3' ids menores que este', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de exce'#$00E7''#$00F5'es')]
    procedure ListExceptions;

    [MVCPath('/exceptions/($id)/resolve')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Exce'#$00E7''#$00F5'es', 'Marca a exce'#$00E7''#$00E3'o como resolvida, com uma anota'#$00E7''#$00E3'o de quem resolveu e como. Numa troca de plano parada, solta a troca.', 'resolveException')]
    [MVCSwagParam(plPath, 'id', 'N'#$00FA'mero da exce'#$00E7''#$00E3'o', ptInteger, True)]
    [MVCSwagParam(plBody, 'body', 'Anota'#$00E7''#$00E3'o', TResolveExceptionBody, ptNotDefined, False)]
    [MVCSwagResponses(200, 'Exce'#$00E7''#$00E3'o resolvida')]
    [MVCSwagResponses(404, 'N'#$00E3'o encontrada (NOT-FOUND)', TAdminErrorResponse)]
    procedure ResolveException;

    [MVCPath('/exceptions/($id)/refund')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Exce'#$00E7''#$00F5'es', 'Estorna o pagamento de uma exce'#$00E7''#$00E3'o (duplicidade, valor diferente, cobran'#$00E7'a j'#$00E1' fechada) ou tenta de novo um estorno que falhou. Fecha a exce'#$00E7''#$00E3'o se der certo.', 'refundException')]
    [MVCSwagParam(plPath, 'id', 'N'#$00FA'mero da exce'#$00E7''#$00E3'o', ptInteger, True)]
    [MVCSwagResponses(200, 'data: status do estorno (done ou failed)')]
    [MVCSwagResponses(409, 'Essa exce'#$00E7''#$00E3'o n'#$00E3'o tem o que estornar (NOT-REFUNDABLE)', TAdminErrorResponse)]
    procedure RefundException;

    [MVCPath('/invoices')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Cobran'#$00E7'as', 'As cobran'#$00E7'as de todos os escrit'#$00F3'rios (as 200 de vencimento mais novo) e os totais. Filtros: ?group= (open, overdue, paid, refunded, canceled) &q= (parte do nome) &month= (AAAA-MM, pelo vencimento). Os totais seguem q e month, n'#$00E3'o o group.', 'listInvoices')]
    [MVCSwagParam(plQuery, 'group', 'Situa'#$00E7''#$00E3'o', ptString, False)]
    [MVCSwagParam(plQuery, 'q', 'Parte do nome do escrit'#$00F3'rio', ptString, False)]
    [MVCSwagParam(plQuery, 'month', 'M'#$00EA's do vencimento, AAAA-MM', ptString, False)]
    [MVCSwagResponses(200, 'data: totals, counts, items')]
    procedure ListInvoices;

    [MVCPath('/invoices/($id)/reconcile')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Cobran'#$00E7'as', 'Confere no Mercado Pago os pagamentos de uma cobran'#$00E7'a (pela refer'#$00EA'ncia) e aplica o que encontrar, do mais antigo para o mais novo. Serve quando o aviso (webhook) n'#$00E3'o chegou, por exemplo no desenvolvimento sem endere'#$00E7'o p'#$00FA'blico. Repetir n'#$00E3'o faz mal: a aplica'#$00E7''#$00E3'o do pagamento '#$00E9' idempotente.', 'reconcileInvoice')]
    [MVCSwagParam(plPath, 'id', 'Identificador da cobran'#$00E7'a', ptString, True)]
    [MVCSwagResponses(200, 'data: invoice_id, payments, results')]
    [MVCSwagResponses(404, 'Cobran'#$00E7'a n'#$00E3'o encontrada (INVOICE-NOT-FOUND)', TAdminErrorResponse)]
    [MVCSwagResponses(502, 'O Mercado Pago n'#$00E3'o respondeu (PROVIDER-ERROR)', TAdminErrorResponse)]
    procedure ReconcileInvoice;

    [MVCPath('/invoices/($id)/checkout')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Cobran'#$00E7'as', 'Gera (ou reaproveita, se ainda valer) o link de pagamento de uma cobran'#$00E7'a em aberto, com a multa e os juros do dia. Serve para refazer um link vencido.', 'createInvoiceCheckoutAdmin')]
    [MVCSwagParam(plPath, 'id', 'Identificador da cobran'#$00E7'a', ptString, True)]
    [MVCSwagResponses(200, 'O link e os valores')]
    [MVCSwagResponses(404, 'Cobran'#$00E7'a n'#$00E3'o encontrada (INVOICE-NOT-FOUND)', TAdminErrorResponse)]
    [MVCSwagResponses(409, 'A cobran'#$00E7'a n'#$00E3'o est'#$00E1' em aberto (INVOICE-CLOSED)', TAdminErrorResponse)]
    procedure CreateInvoiceCheckoutAdmin;

    [MVCPath('/billing/status')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Cobran'#$00E7'as', 'Como a cobran'#$00E7'a est'#$00E1' neste ambiente: ligada, se tem simula'#$00E7''#$00E3'o (fora de produ'#$00E7''#$00E3'o) e se o Mercado Pago '#$00E9' o de verdade. O painel usa para mostrar ou esconder o que s'#$00F3' vale em teste.', 'billingStatus')]
    [MVCSwagResponses(200, 'data: billing, simulation, mercadopago_live')]
    procedure BillingStatus;

    [MVCPath('/license-outbox')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Filas', 'Eventos de licen'#$00E7'a a entregar ao Tramo (mais novo primeiro). Filtros: ?status=pending|delivered|failed, ?office=, ?payload=1 (inclui o corpo enviado), ?limit=, ?before_id=.', 'listLicenseOutbox')]
    [MVCSwagParam(plQuery, 'status', 'pending, delivered ou failed', ptString, False)]
    [MVCSwagParam(plQuery, 'office', 'tramo_office_id', ptString, False)]
    [MVCSwagParam(plQuery, 'payload', '1 para incluir o corpo', ptString, False)]
    [MVCSwagParam(plQuery, 'limit', 'Quantas (padr'#$00E3'o 50, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagParam(plQuery, 'before_id', 'S'#$00F3' ids menores que este', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de eventos')]
    procedure ListLicenseOutbox;

    [MVCPath('/email-outbox')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Filas', 'E-mails a enviar (mais novo primeiro). Filtros: ?status=pending|sent|failed, ?kind=, ?limit=, ?before_id=.', 'listEmailOutbox')]
    [MVCSwagParam(plQuery, 'status', 'pending, sent ou failed', ptString, False)]
    [MVCSwagParam(plQuery, 'kind', 'Tipo do e-mail', ptString, False)]
    [MVCSwagParam(plQuery, 'limit', 'Quantas (padr'#$00E3'o 50, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagParam(plQuery, 'before_id', 'S'#$00F3' ids menores que este', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de e-mails')]
    procedure ListEmailOutbox;

    [MVCPath('/scheduler/runs')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Agendador', 'As '#$00FA'ltimas rodadas do agendador, com o resumo do que cada uma fez.', 'listSchedulerRuns')]
    [MVCSwagParam(plQuery, 'limit', 'Quantas (padr'#$00E3'o 20, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de rodadas')]
    procedure ListSchedulerRuns;

    [MVCPath('/scheduler/run')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Agendador', 'Roda o agendador agora (s'#$00F3' fora de produ'#$00E7''#$00E3'o). Com at (data e hora), muda antes o rel'#$00F3'gio simulado da cobran'#$00E7'a; at null volta ao rel'#$00F3'gio de verdade.', 'runScheduler')]
    [MVCSwagParam(plBody, 'body', 'Opcional: at', TSchedulerRunBody, ptNotDefined, False)]
    [MVCSwagResponses(200, 'Resumo da rodada')]
    [MVCSwagResponses(409, 'J'#$00E1' h'#$00E1' uma rodada em curso (SCHEDULER-BUSY)', TAdminErrorResponse)]
    procedure RunSchedulerNow;

    [MVCPath('/sim/clock')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'O rel'#$00F3'gio da cobran'#$00E7'a (real ou simulado). S'#$00F3' fora de produ'#$00E7''#$00E3'o.', 'getSimClock')]
    [MVCSwagResponses(200, 'data: active, now, real_now')]
    procedure GetSimClock;

    [MVCPath('/sim/clock')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'Muda o rel'#$00F3'gio da cobran'#$00E7'a para viajar no tempo (at = data e hora UTC) ou volta ao de verdade (at null). S'#$00F3' fora de produ'#$00E7''#$00E3'o.', 'putSimClock')]
    [MVCSwagParam(plBody, 'body', 'at', TSimClockBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: active, now, real_now')]
    procedure PutSimClock;

    [MVCPath('/sim/test-subscription')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'Cria um escrit'#$00F3'rio de teste e contrata o plano por ele (como o S'#$00F3'cio faria no Tramo): devolve a assinatura, a primeira cobran'#$00E7'a e o link de pagamento. Funciona com o Mercado Pago simulado e com o de teste/verdade. S'#$00F3' fora de produ'#$00E7''#$00E3'o.', 'createTestSubscription')]
    [MVCSwagParam(plBody, 'body', 'Plano e forma de pagamento', TTestSubscriptionBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'subscription, invoice, checkout e o escrit'#$00F3'rio de teste')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos ou plano fora de venda', TAdminErrorResponse)]
    procedure CreateTestSubscription;

    [MVCPath('/sim/mercadopago/payments')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'Pagamentos do Mercado Pago simulado (mais novo primeiro).', 'listSimPayments')]
    [MVCSwagParam(plQuery, 'limit', 'Quantos (padr'#$00E3'o 50, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de pagamentos')]
    procedure ListSimPayments;

    [MVCPath('/sim/mercadopago/payments')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'Cria (sem id) ou muda (com id) um pagamento no Mercado Pago simulado. N'#$00E3'o avisa o sistema: use /sim/mercadopago/notify.', 'upsertSimPayment')]
    [MVCSwagParam(plBody, 'body', 'O pagamento', TSimPaymentBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'O pagamento')]
    procedure UpsertSimPayment;

    [MVCPath('/sim/mercadopago/notify')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'Manda ao sistema o aviso de um pagamento, assinado como o Mercado Pago assinaria (precisa do segredo de avisos configurado). O sistema consulta o pagamento e aplica.', 'notifySimPayment')]
    [MVCSwagParam(plBody, 'body', 'O pagamento avisado', TSimNotifyBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'O que o sistema fez com o aviso')]
    procedure NotifySimPayment;

    [MVCPath('/sim/mercadopago/pay')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'Atalho: paga uma cobran'#$00E7'a (aprovado, no valor do link ou o enviado) e avisa o sistema, como se o cliente tivesse pago.', 'paySimInvoice')]
    [MVCSwagParam(plBody, 'body', 'A cobran'#$00E7'a', TSimPayBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'O pagamento e o que o sistema fez')]
    [MVCSwagResponses(404, 'Cobran'#$00E7'a n'#$00E3'o encontrada (INVOICE-NOT-FOUND)', TAdminErrorResponse)]
    procedure PaySimInvoice;

    [MVCPath('/sim/mode')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00E3'o da cobran'#$00E7'a', 'Faz as pr'#$00F3'ximas chamadas a um provedor falharem: mode fail (recusa) ou lose (executa e perde a resposta); uses = quantas. mode vazio desliga. provider bling_lookup '#$00E9' a consulta de SKU do cadastro do plano.', 'setSimMode')]
    [MVCSwagParam(plBody, 'body', 'Provedor e modo', TSimModeBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Modo gravado')]
    procedure SetSimMode;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  System.DateUtils,
  Fwk.Database,
  AdminAuthU,
  AdminBillingU,
  AdminClockU,
  AdminCouponU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminLicenseU,
  AdminPaymentU,
  AdminProviderU,
  AdminSchedulerU,
  AdminUtilU;

procedure RequireBilling;
begin
  if not BillingAvailable then
    raise EAdminHttp.Create(503, 'BILLING-OFF', Pt('A cobran'#$00E7'a n'#$00E3'o est'#$00E1' ligada neste ambiente.'));
end;

procedure RequireSim;
begin
  if not SimulationAvailable then
    raise EAdminHttp.Create(404, 'NOT-FOUND', Pt('N'#$00E3'o encontrado'));
end;

{ As rotas do Mercado Pago simulado: nao servem com o de verdade ligado (os pagamentos simulados nao existem la). }
procedure RequireSimMp;
begin
  RequireSim;
  if MercadoPagoLive then
    raise EAdminHttp.Create(409, 'MP-LIVE', Pt('O Mercado Pago de verdade est'#$00E1' ligado neste ambiente: pague pelo link e use POST /invoices/{id}/reconcile.'));
end;

{ Texto de um filtro de consulta: so letras, digitos, - e _ (cai em '' se vier outra coisa). }
function SafeFilter(const AText: string; const AMax: Integer): string;
var
  C: Char;
begin
  Result := Trim(AText);
  if Length(Result) > AMax then
    Exit('');
  for C in Result do
    if not CharInSet(C, ['a'..'z', 'A'..'Z', '0'..'9', '-', '_', '.']) then
      Exit('');
end;

function ClockJson: string;
begin
  Result := '{"active":' + LowerCase(BoolToStr(SimClockActive, True)) + ',"now":' + JsonQuote(IsoUtcMs(BillingNowUtc)) +
    ',"real_now":' + JsonQuote(IsoUtcMs(RealNowUtc)) + '}';
end;

{ Os passos de uma cobranca: checkout_sent_at = quando foi ao Mercado Pago (o primeiro link); tax = a nota do pagamento.
  A fatura e o alias i. }
function ChargeStepsSql: string;
begin
  Result := '''free'', i.principal_cents = 0, ''checkout_sent_at'', (SELECT ' + SqlIso('min(k0.created_at)') + ' FROM invoice_checkouts k0 WHERE k0.invoice_id = i.id), ' +
    '''tax'', (SELECT jsonb_build_object(''id'', t.id, ''status'', t.status, ''sent_to_city'', t.sent_to_city, ''number'', t.number, ' +
    '''issued_at'', ' + SqlIso('t.issued_at') + ', ''city_sent_at'', ' + SqlIso('t.city_sent_at') + ', ''last_error'', t.last_error, ''awaiting_command'', t.awaiting_command, ' +
    { nota do Bling simulado: a tela nao pode dizer que ela existe no Bling }
    '''simulated'', COALESCE(t.external_id, '''') LIKE ''SIM-%'') ' +
    'FROM tax_invoices t WHERE t.invoice_id = i.id), ' +
    '''order'', (SELECT jsonb_build_object(''status'', o.status, ''number'', o.number, ''error'', o.error) ' +
    'FROM bling_payment_orders o WHERE o.invoice_id = i.id)';
end;

{ ---- assinaturas ---- }

procedure TAdminSubsController.ListSubscriptions;
var
  LStatus, LQuery, LBefore: string;
  LLimit: Integer;
begin
  try
    Authenticate;
    RequireBilling;
    LStatus := SafeFilter(Context.Request.QueryStringParam('status'), 20);
    LQuery := CleanText(Context.Request.QueryStringParam('q'), 60);
    LLimit := QueryInt('limit', 50, 1, 200);
    LBefore := IntToStr(QueryInt('before_id', 0, 0, MaxInt));
    if LBefore = '0' then
      LBefore := '';
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', s.id, ''status'', s.status, ''tramo_office_id'', c.office_id, ' +
      '''office_name'', c.name, ''plan_code'', p.code, ''plan_name'', p.name, ''plan_version'', v.number, ''cycle'', s.cycle, ' +
      '''price_cents'', s.price_cents, ''payment_method'', s.payment_method, ''period_start'', s.period_start, ' +
      '''period_end'', s.period_end, ''cancel_at_period_end'', s.cancel_at_period_end, ''past_due_since'', s.past_due_since, ' +
      '''last_invoice'', (SELECT jsonb_build_object(''id'', i.public_id, ''status'', i.status, ''due_date'', i.due_date, ''paid_at'', ' + SqlIso('i.paid_at') + ', ' +
      ChargeStepsSql + ') FROM invoices i WHERE i.subscription_id = s.id ORDER BY i.id DESC LIMIT 1), ' +
      '''created_at'', ' + SqlIso('s.created_at') + ') AS text) AS j ' +
      'FROM subscriptions s JOIN customers c ON c.id = s.customer_id JOIN plans p ON p.id = s.plan_id ' +
      'JOIN plan_versions v ON v.id = s.plan_version_id ' +
      'WHERE (:st = '''' OR s.status = :st2) AND (:q = '''' OR lower(c.name) LIKE ''%'' || lower(:q2) || ''%'') ' +
      'AND (:b = '''' OR s.id < CAST(NULLIF(:b2, '''') AS bigint)) ORDER BY s.id DESC LIMIT ' + IntToStr(LLimit),
      [PTxt('st', LStatus), PTxt('st2', LStatus), PTxt('q', LQuery), PTxt('q2', LQuery), PTxt('b', LBefore), PTxt('b2', LBefore)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminSubsController.ListInvoices;
const
  GROUP_SQL = '(CASE WHEN i.status = ''pending'' THEN ''open'' WHEN i.status IN (''refunded'', ''partially_refunded'', ''chargeback'') THEN ''refunded'' ELSE i.status END)';
  FROM_SQL = ' FROM invoices i JOIN customers c ON c.id = i.customer_id WHERE (:q = '''' OR strpos(lower(c.name), lower(:q2)) > 0) ' +
    'AND (:m = '''' OR to_char(i.due_date, ''YYYY-MM'') = :m2) ';
var
  LGroup, LQuery, LMonth, LTotals, LCounts, LItems: string;
  LParams: TArray<TFwkParam>;
begin
  try
    Authenticate;
    RequireBilling;
    LGroup := SafeFilter(Context.Request.QueryStringParam('group'), 20);
    LQuery := CleanText(Context.Request.QueryStringParam('q'), 60);
    LMonth := SafeFilter(Context.Request.QueryStringParam('month'), 7);
    LParams := [PTxt('q', LQuery), PTxt('q2', LQuery), PTxt('m', LMonth), PTxt('m2', LMonth)];
    { recebido = o que entrou menos o que foi devolvido; contestado nao conta (o dinheiro esta retido) }
    LTotals := QueryJsonText('SELECT CAST(jsonb_build_object(''received_cents'', COALESCE(sum(i.paid_cents - i.refunded_cents) FILTER (WHERE i.paid_at IS NOT NULL AND i.status <> ''chargeback''), 0), ' +
      '''open_cents'', COALESCE(sum(i.principal_cents) FILTER (WHERE i.status = ''pending''), 0), ' +
      '''overdue_cents'', COALESCE(sum(i.principal_cents) FILTER (WHERE i.status = ''overdue''), 0)) AS text) AS j' + FROM_SQL, LParams);
    LCounts := QueryJsonText('SELECT CAST(COALESCE(jsonb_object_agg(x.g, x.n), jsonb_build_object()) AS text) AS j FROM (SELECT ' + GROUP_SQL + ' AS g, count(*) AS n' +
      FROM_SQL + 'GROUP BY 1) x', LParams);
    LItems := QueryJsonRows('SELECT CAST(jsonb_build_object(''id'', i.public_id, ''subscription_id'', i.subscription_id, ''office_name'', c.name, ' +
      '''plan_name'', (SELECT p.name FROM plan_versions v JOIN plans p ON p.id = v.plan_id WHERE v.id = i.plan_version_id), ''kind'', i.kind, ''status'', i.status, ' +
      '''due_date'', i.due_date, ''principal_cents'', i.principal_cents, ''paid_cents'', i.paid_cents, ''refunded_cents'', i.refunded_cents, ' +
      '''payment_method'', i.payment_method, ''paid_at'', ' + SqlIso('i.paid_at') + ', ' + ChargeStepsSql + ') AS text) AS j' + FROM_SQL +
      'AND (:g = '''' OR ' + GROUP_SQL + ' = :g2) ORDER BY i.due_date DESC, i.id DESC LIMIT 200', LParams + [PTxt('g', LGroup), PTxt('g2', LGroup)]);
    RenderDataText(200, '{"totals":' + LTotals + ',"counts":' + LCounts + ',"items":' + LItems + '}');
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminSubsController.GetSubscription;
var
  LId: Int64;
  LJson: string;
  LData: TJSONObject;
  LLicense: TJSONObject;
begin
  try
    Authenticate;
    RequireBilling;
    LId := PathId('id');
    LJson := QueryJsonText(
      'SELECT CAST(jsonb_build_object(''id'', s.id, ''status'', s.status, ''cycle'', s.cycle, ''price_cents'', s.price_cents, ' +
      '''payment_method'', s.payment_method, ''installments'', s.installments, ''charge_mode'', s.charge_mode, ' +
      '''anchor_date'', s.anchor_date, ''period_start'', s.period_start, ''period_end'', s.period_end, ' +
      '''coupon'', ' + SubCouponJsonSql('s') + ', ' +
      '''cancel_at_period_end'', s.cancel_at_period_end, ''cancel_reason'', s.cancel_reason, ''past_due_since'', s.past_due_since, ' +
      '''started_at'', ' + SqlIso('s.started_at') + ', ''canceled_at'', ' + SqlIso('s.canceled_at') + ', ''suspended_at'', ' +
      SqlIso('s.suspended_at') + ', ''created_at'', ' + SqlIso('s.created_at') + ', ' +
      '''customer'', jsonb_build_object(''id'', c.id, ''tramo_office_id'', c.office_id, ''name'', c.name, ''owner_name'', c.owner_name, ' +
      '  ''owner_email'', c.owner_email, ''document'', c.document, ''trial_ends_at'', ' + SqlIso('c.trial_ends_at') + '), ' +
      '''plan'', jsonb_build_object(''code'', p.code, ''name'', p.name, ''version'', v.number, ''version_id'', v.id), ' +
      '''invoices'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'', i.public_id, ''kind'', i.kind, ''status'', i.status, ' +
      '  ''due_date'', i.due_date, ''period_start'', i.period_start, ''period_end'', i.period_end, ''principal_cents'', i.principal_cents, ' +
      '  ''fee_cents'', i.fee_cents, ''interest_cents'', i.interest_cents, ''paid_cents'', i.paid_cents, ''paid_at'', ' + SqlIso('i.paid_at') + ', ' +
      '  ''refunded_cents'', i.refunded_cents, ''mp_payment_id'', i.mp_payment_id, ''attempts'', i.attempts, ''charge_mode'', i.charge_mode, ' +
      '  ''financing_cents'', i.financing_cents, ''payment_method'', i.payment_method, ''installments'', i.installments, ' +
      '  ''discount_cents'', i.discount_cents, ''coupon_code'', (SELECT cc.code FROM coupons cc WHERE cc.id = i.coupon_id), ' + ChargeStepsSql + ', ' +
      { renovacao em aberto: a pagina em que o cliente escolhe como pagar (a mesma do e-mail) }
      '  ''pay_url'', CASE WHEN i.kind <> ''first'' AND i.status IN (''pending'', ''overdue'') AND CAST(:pu1 AS text) <> '''' THEN ' +
      '    CAST(:pu2 AS text) || CAST(i.public_id AS text) END, ' +
      '  ''checkout'', (SELECT jsonb_build_object(''url'', k.checkout_url, ''amount_cents'', k.amount_cents, ''expires_at'', ' + SqlIso('k.expires_at') +
      ') FROM invoice_checkouts k WHERE k.invoice_id = i.id AND i.status IN (''pending'', ''overdue'') AND k.issuer = :iss ' +
      '  ORDER BY k.id DESC LIMIT 1)) ' +
      '  ORDER BY i.id DESC), CAST(''[]'' AS jsonb)) FROM invoices i WHERE i.subscription_id = s.id), ' +
      '''events'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''at'', ' + SqlIso('e.at') + ', ''kind'', e.kind, ''detail'', e.detail) ' +
      '  ORDER BY e.id DESC), CAST(''[]'' AS jsonb)) FROM (SELECT * FROM subscription_events WHERE subscription_id = s.id ' +
      '  ORDER BY id DESC LIMIT 100) e), ' +
      '''tax_invoices'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'', t.id, ''status'', t.status, ''amount_cents'', t.amount_cents, ' +
      '  ''number'', t.number, ''competence'', t.competence, ''attempts'', t.attempts, ''last_error'', t.last_error, ''pdf_url'', t.pdf_url, ''sent_to_city'', t.sent_to_city, ''awaiting_command'', t.awaiting_command, ''simulated'', COALESCE(t.external_id, '''') LIKE ''SIM-%'') ' +
      '  ORDER BY t.id DESC), CAST(''[]'' AS jsonb)) FROM tax_invoices t JOIN invoices i2 ON i2.id = t.invoice_id WHERE i2.subscription_id = s.id), ' +
      '''refunds'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'', r.id, ''reason'', r.reason, ''status'', r.status, ' +
      '  ''amount_cents'', r.amount_cents, ''mp_payment_id'', r.mp_payment_id, ''error'', r.error, ''requested_by'', r.requested_by, ' +
      '  ''created_at'', ' + SqlIso('r.created_at') + ') ORDER BY r.id DESC), CAST(''[]'' AS jsonb)) FROM refunds r WHERE r.subscription_id = s.id), ' +
      '''scheduled_changes'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'', sc.id, ''status'', sc.status, ''effect'', sc.effect, ' +
      '  ''effective_at'', sc.effective_at, ''hold_reason'', sc.hold_reason, ''canceled_reason'', sc.canceled_reason, ' +
      '  ''from_version_id'', sc.from_version_id, ''to_version_id'', sc.to_version_id) ORDER BY sc.id DESC), CAST(''[]'' AS jsonb)) ' +
      '  FROM scheduled_changes sc WHERE sc.subscription_id = s.id)) AS text) AS j ' +
      'FROM subscriptions s JOIN customers c ON c.id = s.customer_id JOIN plans p ON p.id = s.plan_id ' +
      'JOIN plan_versions v ON v.id = s.plan_version_id WHERE s.id = CAST(:i AS bigint)', [PNum('i', LId), PTxt('iss', PaymentIssuer),
      PTxt('pu1', RenewalPayUrl('')), PTxt('pu2', RenewalPayUrl(''))]);
    if LJson = '' then
      raise EAdminHttp.Create(404, 'NOT-FOUND', Pt('Assinatura n'#$00E3'o encontrada.'));
    LData := TJSONObject.ParseJSONValue(LJson) as TJSONObject;
    try
      LLicense := BuildLicense(nil, LId);
      if LLicense = nil then
        LData.AddPair('license', TJSONNull.Create)
      else
        LData.AddPair('license', LLicense);
    except
      LData.Free;
      raise;
    end;
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---- excecoes ---- }

procedure TAdminSubsController.ListExceptions;
var
  LStatus, LBefore: string;
  LLimit: Integer;
begin
  try
    Authenticate;
    RequireBilling;
    LStatus := SafeFilter(Context.Request.QueryStringParam('status'), 12);
    if LStatus = '' then
      LStatus := 'open';
    if LStatus = 'all' then
      LStatus := '';
    LLimit := QueryInt('limit', 50, 1, 200);
    LBefore := IntToStr(QueryInt('before_id', 0, 0, MaxInt));
    if LBefore = '0' then
      LBefore := '';
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', e.id, ''kind'', e.kind, ''status'', e.status, ''customer_id'', e.customer_id, ' +
      '''office_name'', c.name, ''tramo_office_id'', c.office_id, ''subscription_id'', e.subscription_id, ''invoice_id'', i.public_id, ' +
      '''payment_id'', e.payment_id, ''detail'', e.detail, ''created_at'', ' + SqlIso('e.created_at') + ', ''resolved_at'', ' +
      SqlIso('e.resolved_at') + ', ''resolved_by'', e.resolved_by, ''resolution'', e.resolution) AS text) AS j ' +
      'FROM billing_exceptions e LEFT JOIN customers c ON c.id = e.customer_id LEFT JOIN invoices i ON i.id = e.invoice_id ' +
      'WHERE (:st = '''' OR e.status = :st2) AND (:b = '''' OR e.id < CAST(NULLIF(:b2, '''') AS bigint)) ' +
      'ORDER BY e.id DESC LIMIT ' + IntToStr(LLimit),
      [PTxt('st', LStatus), PTxt('st2', LStatus), PTxt('b', LBefore), PTxt('b2', LBefore)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminSubsController.ResolveException;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LId: Int64;
  LNote: string;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      RequireBilling;
      LId := PathId('id');
      LBody := ReadBodyOptional;
      LNote := CleanText(JStr(LBody, 'note'), 500);
      AdminPaymentU.ResolveException(LId, LUser.Username, LNote, BillingNowUtc);
      AuditAdd(nil, LUser.Username, 'billing.exception_resolve', 'billing_exception', IntToStr(LId), ClientIp, '{}');
      RenderDataText(200, '{"id":' + IntToStr(LId) + ',"status":"resolved"}');
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSubsController.RefundException;
var
  LUser: TAdminUser;
  LId: Int64;
  LStatus: string;
begin
  try
    LUser := Authenticate;
    RequireBilling;
    LId := PathId('id');
    LStatus := AdminPaymentU.RefundException(LId, LUser.Username, BillingNowUtc);
    AuditAdd(nil, LUser.Username, 'billing.exception_refund', 'billing_exception', IntToStr(LId), ClientIp,
      '{"refund_status":' + JsonQuote(LStatus) + '}');
    RenderDataText(200, '{"id":' + IntToStr(LId) + ',"refund_status":' + JsonQuote(LStatus) + '}');
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---- filas ---- }

procedure TAdminSubsController.ListLicenseOutbox;
var
  LStatus, LOffice, LBefore, LPayload: string;
  LLimit: Integer;
begin
  try
    Authenticate;
    RequireBilling;
    LStatus := SafeFilter(Context.Request.QueryStringParam('status'), 12);
    LOffice := '';
    if Trim(Context.Request.QueryStringParam('office')) <> '' then
    begin
      LOffice := NormalizeUuid(Context.Request.QueryStringParam('office'));
      if LOffice = '' then
        raise EAdminHttp.Create(400, 'VAL-OFFICE', Pt('O escrit'#$00F3'rio precisa ser um UUID.'));
    end;
    if Trim(Context.Request.QueryStringParam('payload')) = '1' then
      LPayload := '1'
    else
      LPayload := '';
    LLimit := QueryInt('limit', 50, 1, 200);
    LBefore := IntToStr(QueryInt('before_id', 0, 0, MaxInt));
    if LBefore = '0' then
      LBefore := '';
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', o.id, ''event_id'', o.event_id, ''event_type'', o.event_type, ' +
      '''tramo_office_id'', o.office_id, ''subscription_id'', o.subscription_id, ''status'', o.status, ''attempts'', o.attempts, ' +
      '''next_attempt_at'', ' + SqlIso('o.next_attempt_at') + ', ''last_status'', o.last_status, ''last_error'', o.last_error, ' +
      '''occurred_at'', ' + SqlIso('o.occurred_at') + ', ''delivered_at'', ' + SqlIso('o.delivered_at') + ', ''created_at'', ' +
      SqlIso('o.created_at') + ') || CASE WHEN :p = ''1'' THEN jsonb_build_object(''payload'', o.payload) ELSE jsonb_build_object() END AS text) AS j ' +
      'FROM license_outbox o WHERE (:st = '''' OR o.status = :st2) AND (:o = '''' OR o.office_id = CAST(NULLIF(:o2, '''') AS uuid)) ' +
      'AND (:b = '''' OR o.id < CAST(NULLIF(:b2, '''') AS bigint)) ORDER BY o.id DESC LIMIT ' + IntToStr(LLimit),
      [PTxt('p', LPayload), PTxt('st', LStatus), PTxt('st2', LStatus), PTxt('o', LOffice), PTxt('o2', LOffice), PTxt('b', LBefore),
       PTxt('b2', LBefore)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminSubsController.ListEmailOutbox;
var
  LStatus, LKind, LBefore: string;
  LLimit: Integer;
begin
  try
    Authenticate;
    RequireBilling;
    LStatus := SafeFilter(Context.Request.QueryStringParam('status'), 12);
    LKind := SafeFilter(Context.Request.QueryStringParam('kind'), 60);
    LLimit := QueryInt('limit', 50, 1, 200);
    LBefore := IntToStr(QueryInt('before_id', 0, 0, MaxInt));
    if LBefore = '0' then
      LBefore := '';
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', m.id, ''kind'', m.kind, ''customer_id'', m.customer_id, ''to_email'', m.to_email, ' +
      '''data'', m.data, ''status'', m.status, ''attempts'', m.attempts, ''last_error'', m.last_error, ''created_at'', ' +
      SqlIso('m.created_at') + ', ''sent_at'', ' + SqlIso('m.sent_at') + ') AS text) AS j FROM email_outbox m ' +
      'WHERE (:st = '''' OR m.status = :st2) AND (:k = '''' OR m.kind = :k2) AND (:b = '''' OR m.id < CAST(NULLIF(:b2, '''') AS bigint)) ' +
      'ORDER BY m.id DESC LIMIT ' + IntToStr(LLimit),
      [PTxt('st', LStatus), PTxt('st2', LStatus), PTxt('k', LKind), PTxt('k2', LKind), PTxt('b', LBefore), PTxt('b2', LBefore)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---- agendador ---- }

procedure TAdminSubsController.ListSchedulerRuns;
var
  LLimit: Integer;
begin
  try
    Authenticate;
    RequireBilling;
    LLimit := QueryInt('limit', 20, 1, 200);
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', r.id, ''trigger'', r.trigger, ''started_at'', ' + SqlIso('r.started_at') +
      ', ''finished_at'', ' + SqlIso('r.finished_at') + ', ''clock_at'', ' + SqlIso('r.clock_at') + ', ''summary'', r.summary, ' +
      '''error'', r.error) AS text) AS j FROM scheduler_runs r ORDER BY r.id DESC LIMIT ' + IntToStr(LLimit), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ at no corpo: instante (muda o relogio) ou null (volta ao de verdade). Sem at, nao mexe. }
procedure ApplyClockFrom(const ABody: TJSONObject);
var
  LAt: TDateTime;
  LVal: TJSONValue;
begin
  if not JHas(ABody, 'at') then
    Exit;
  LVal := JVal(ABody, 'at');
  if JIsNull(LVal) then
  begin
    ResetSimClock;
    Exit;
  end;
  if not (LVal is TJSONString) or not TryParseIsoInstant(TJSONString(LVal).Value, LAt) then
    raise EAdminHttp.Create(422, 'VAL-CLOCK', Pt('at precisa ser data e hora (AAAA-MM-DDTHH:MM:SSZ) ou null.'));
  SetSimClock(LAt);
end;

procedure TAdminSubsController.RunSchedulerNow;
var
  LBody, LResult: TJSONObject;
begin
  LBody := nil;
  try
    try
      Authenticate;
      RequireSim;
      LBody := ReadBodyOptional;
      ApplyClockFrom(LBody);
      LResult := nil;
      if not RunScheduler('manual', LResult) then
        raise EAdminHttp.Create(409, 'SCHEDULER-BUSY', Pt('J'#$00E1' h'#$00E1' uma rodada do agendador em curso.'));
      RenderOk(LResult);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

{ ---- simulacao ---- }

procedure TAdminSubsController.GetSimClock;
begin
  try
    Authenticate;
    RequireSim;
    RenderDataText(200, ClockJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminSubsController.PutSimClock;
var
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      Authenticate;
      RequireSim;
      LBody := ReadBody;
      if not JHas(LBody, 'at') then
        raise EAdminHttp.Create(422, 'VAL-CLOCK', Pt('Informe at (data e hora ou null).'));
      ApplyClockFrom(LBody);
      RenderDataText(200, ClockJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSubsController.ListSimPayments;
var
  LLimit: Integer;
begin
  try
    Authenticate;
    RequireSimMp;
    LLimit := QueryInt('limit', 50, 1, 200);
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', p.id, ''reference'', p.reference, ''amount_cents'', p.amount_cents, ''financing_cents'', p.financing_cents, ''status'', p.status, ' +
      '''status_detail'', p.status_detail, ''method'', p.method, ''installments'', p.installments, ''payer_email'', p.payer_email, ' +
      '''refunded_cents'', p.refunded_cents, ''created_at'', ' + SqlIso('p.created_at') + ', ''updated_at'', ' + SqlIso('p.updated_at') +
      ') AS text) AS j FROM sim_payments p ORDER BY p.created_at DESC, p.id DESC LIMIT ' + IntToStr(LLimit), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

function PayJson(const APay: TGatewayPayment): TJSONObject;
begin
  Result := TJSONObject.Create;
  Result.AddPair('id', APay.Id);
  Result.AddPair('reference', APay.Reference);
  Result.AddPair('status', APay.Status);
  Result.AddPair('status_detail', APay.StatusDetail);
  Result.AddPair('method', APay.Method);
  Result.AddPair('amount_cents', TJSONNumber.Create(APay.AmountCents));
  Result.AddPair('financing_cents', TJSONNumber.Create(APay.FinancingCents));
  Result.AddPair('refunded_cents', TJSONNumber.Create(APay.RefundedCents));
  Result.AddPair('installments', TJSONNumber.Create(APay.Installments));
  Result.AddPair('payer_email', APay.PayerEmail);
end;

procedure TAdminSubsController.UpsertSimPayment;
var
  LBody: TJSONObject;
  LId, LRef, LStatus, LMethod, LEmail: string;
  LAmount, LInstallments, LFinancing: Int64;
  LPay: TGatewayPayment;
begin
  LBody := nil;
  try
    try
      Authenticate;
      RequireSimMp;
      LBody := ReadBody;
      LId := Trim(JStr(LBody, 'id'));
      LRef := Trim(JStr(LBody, 'reference'));
      LStatus := LowerCase(Trim(JStr(LBody, 'status', 'approved')));
      LMethod := LowerCase(Trim(JStr(LBody, 'method', 'card')));
      LEmail := Trim(JStr(LBody, 'payer_email'));
      if (not JIntOf(JVal(LBody, 'amount_cents'), LAmount)) or (LAmount < 1) or (LAmount > 100000000000) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('amount_cents precisa ser um n'#$00FA'mero inteiro de centavos.'));
      LInstallments := 1;
      if JHas(LBody, 'installments') and (not JIntOf(JVal(LBody, 'installments'), LInstallments)) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('installments precisa ser um n'#$00FA'mero inteiro.'));
      if (LRef = '') or (Length(LRef) > 80) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('reference '#$00E9' obrigat'#$00F3'ria (o id da cobran'#$00E7'a).'));
      if Length(LId) > 40 then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('id longo demais.'));
      if (LStatus <> 'approved') and (LStatus <> 'pending') and (LStatus <> 'in_process') and (LStatus <> 'rejected') and
        (LStatus <> 'cancelled') and (LStatus <> 'refunded') and (LStatus <> 'charged_back') then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('status do pagamento inv'#$00E1'lido.'));
      if (LMethod <> 'card') and (LMethod <> 'pix') and (LMethod <> 'boleto') then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('method precisa ser card, pix ou boleto.'));
      if (LInstallments < 1) or (LInstallments > 12) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('installments de 1 a 12.'));
      LFinancing := 0;
      if JHas(LBody, 'financing_cents') then
        if (not JIntOf(JVal(LBody, 'financing_cents'), LFinancing)) or (LFinancing < 0) or (LFinancing > 100000000000) then
          raise EAdminHttp.Create(422, 'VAL-SIM', Pt('financing_cents precisa ser um n'#$00FA'mero inteiro de centavos (0 ou mais).'));
      if (LFinancing > 0) and (LInstallments < 2) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('financing_cents s'#$00F3' vale com parcelamento (installments de 2 a 12).'));
      LPay := SimUpsertPayment(LId, LRef, LAmount, LStatus, LMethod, Integer(LInstallments), LEmail, LFinancing);
      RenderOk(PayJson(LPay));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

{ O aviso do Mercado Pago, assinado como ele assinaria. Quem chama libera o resultado. }
function SendSignedNotice(const APaymentId: string): TJSONObject;
var
  LSecret, LRequestId, LStamp, LManifest, LSignature, LBody: string;
begin
  LSecret := IntegrationValue('mercadopago', 'webhook_secret');
  if LSecret = '' then
    raise EAdminHttp.Create(503, 'NOT-CONFIGURED', Pt('O segredo dos avisos do Mercado Pago n'#$00E3'o est'#$00E1' configurado.'));
  LRequestId := SecureRandomHex(12);
  LStamp := IntToStr(DateTimeToUnix(RealNowUtc, True));
  LManifest := 'id:' + LowerCase(APaymentId) + ';request-id:' + LRequestId + ';ts:' + LStamp + ';';
  LSignature := 'ts=' + LStamp + ',v1=' + HmacSha256Hex(LSecret, LManifest);
  LBody := '{"type":"payment","action":"payment.updated","data":{"id":' + JsonQuote(APaymentId) + '}}';
  Result := HandleMercadoPagoNotice(APaymentId, 'payment', LRequestId, LSignature, LBody, BillingNowUtc);
end;

procedure TAdminSubsController.NotifySimPayment;
var
  LBody: TJSONObject;
  LId: string;
begin
  LBody := nil;
  try
    try
      Authenticate;
      RequireSimMp;
      LBody := ReadBody;
      LId := Trim(JStr(LBody, 'payment_id'));
      if (LId = '') or (Length(LId) > 40) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('payment_id '#$00E9' obrigat'#$00F3'rio.'));
      RenderOk(SendSignedNotice(LId));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSubsController.PaySimInvoice;
var
  LBody, LData: TJSONObject;
  LInvoice, LMethod, LEmail, LAmountText: string;
  LAmount, LInstallments, LFinancing: Int64;
  LPay: TGatewayPayment;
begin
  LBody := nil;
  try
    try
      Authenticate;
      RequireSimMp;
      LBody := ReadBody;
      LInvoice := NormalizeUuid(JStr(LBody, 'invoice_id'));
      if LInvoice = '' then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('invoice_id '#$00E9' obrigat'#$00F3'rio (o identificador da cobran'#$00E7'a).'));
      { renovacao sem link ainda (o cliente nao escolheu a forma): cria um, como a pagina de pagamento faria }
      if QueryScalar('SELECT CAST(i.id AS text) FROM invoices i WHERE i.public_id = CAST(:p AS uuid) AND i.kind <> ''first'' ' +
        'AND i.status IN (''pending'', ''overdue'') AND NOT EXISTS (SELECT 1 FROM invoice_checkouts k WHERE k.invoice_id = i.id)',
        [PTxt('p', LInvoice)]) <> '' then
        CreateInvoiceCheckout(0, LInvoice, BillingNowUtc).Free;
      { o valor do link mais recente (com multa e juros, se for o caso); sem link, o principal }
      LAmountText := QueryScalar('SELECT CAST(COALESCE((SELECT k.amount_cents FROM invoice_checkouts k WHERE k.invoice_id = i.id ' +
        'ORDER BY k.id DESC LIMIT 1), i.principal_cents) AS text) FROM invoices i WHERE i.public_id = CAST(:p AS uuid)',
        [PTxt('p', LInvoice)]);
      if LAmountText = '' then
        raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
      LAmount := StrToInt64Def(LAmountText, 0);
      if JHas(LBody, 'amount_cents') then
        if (not JIntOf(JVal(LBody, 'amount_cents'), LAmount)) or (LAmount < 1) then
          raise EAdminHttp.Create(422, 'VAL-SIM', Pt('amount_cents precisa ser um n'#$00FA'mero inteiro de centavos.'));
      LMethod := LowerCase(Trim(JStr(LBody, 'method', QueryScalar('SELECT payment_method FROM invoices WHERE public_id = CAST(:p AS uuid)',
        [PTxt('p', LInvoice)]))));
      if (LMethod <> 'card') and (LMethod <> 'pix') and (LMethod <> 'boleto') then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('method precisa ser card, pix ou boleto.'));
      LInstallments := 1;
      if JHas(LBody, 'installments') then
        if (not JIntOf(JVal(LBody, 'installments'), LInstallments)) or (LInstallments < 1) or (LInstallments > 12) then
          raise EAdminHttp.Create(422, 'VAL-SIM', Pt('installments de 1 a 12.'));
      LFinancing := 0;
      if JHas(LBody, 'financing_cents') then
        if (not JIntOf(JVal(LBody, 'financing_cents'), LFinancing)) or (LFinancing < 0) or (LFinancing > 100000000000) then
          raise EAdminHttp.Create(422, 'VAL-SIM', Pt('financing_cents precisa ser um n'#$00FA'mero inteiro de centavos (0 ou mais).'));
      if (LFinancing > 0) and (LInstallments < 2) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('financing_cents s'#$00F3' vale com parcelamento (installments de 2 a 12).'));
      LEmail := Trim(JStr(LBody, 'payer_email'));
      LPay := SimUpsertPayment('', LInvoice, LAmount, 'approved', LMethod, Integer(LInstallments), LEmail, LFinancing);
      LData := TJSONObject.Create;
      try
        LData.AddPair('payment', PayJson(LPay));
        LData.AddPair('notice', SendSignedNotice(LPay.Id));
      except
        LData.Free;
        raise;
      end;
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSubsController.ReconcileInvoice;
var
  LInvoice: string;
  LFound: Boolean;
  LPays: TArray<TGatewayPayment>;
  LResults: TJSONArray;
  LData: TJSONObject;
  LNow: TDateTime;
  I: Integer;
begin
  try
    Authenticate;
    RequireBilling;
    LInvoice := NormalizeUuid(Context.Request.Params['id']);
    if LInvoice = '' then
      raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
    LFound := QueryScalar('SELECT CAST(count(*) AS text) FROM invoices WHERE public_id = CAST(:p AS uuid)', [PTxt('p', LInvoice)]) <> '0';
    if not LFound then
      raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
    try
      LPays := PaymentGateway.FindByReference(LInvoice);
    except
      on E: EProviderError do
        raise EAdminHttp.Create(502, 'PROVIDER-ERROR', Pt('N'#$00E3'o foi poss'#$00ED'vel consultar o Mercado Pago agora.'));
    end;
    LNow := BillingNowUtc;
    LResults := TJSONArray.Create;
    try
      { do mais antigo para o mais novo: a busca devolve o mais novo primeiro }
      for I := High(LPays) downto 0 do
        LResults.AddElement(ProcessPayment(LPays[I], LNow));
      LData := TJSONObject.Create;
    except
      LResults.Free;
      raise;
    end;
    LData.AddPair('invoice_id', LInvoice);
    LData.AddPair('payments', TJSONNumber.Create(Length(LPays)));
    LData.AddPair('results', LResults);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminSubsController.CreateInvoiceCheckoutAdmin;
var
  LInvoice: string;
begin
  try
    Authenticate;
    RequireBilling;
    LInvoice := NormalizeUuid(Context.Request.Params['id']);
    if LInvoice = '' then
      raise EAdminHttp.Create(404, 'INVOICE-NOT-FOUND', Pt('Cobran'#$00E7'a n'#$00E3'o encontrada.'));
    RenderOk(CreateInvoiceCheckout(0, LInvoice, BillingNowUtc));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminSubsController.BillingStatus;
var
  LData: TJSONObject;
begin
  try
    Authenticate;
    LData := TJSONObject.Create;
    LData.AddPair('billing', TJSONBool.Create(BillingAvailable));
    LData.AddPair('simulation', TJSONBool.Create(SimulationAvailable));
    LData.AddPair('mercadopago_live', TJSONBool.Create(MercadoPagoLive));
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ CNPJ valido e aleatorio, so para os escritorios de teste. }
function TestCnpj: string;
const
  W1: array[0..11] of Integer = (5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2);
  W2: array[0..12] of Integer = (6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2);
var
  D: array[0..13] of Integer;
  LHex: string;
  I, S: Integer;
begin
  LHex := SecureRandomHex(4);
  for I := 0 to 7 do
    D[I] := StrToInt('$' + LHex[I + 1]) mod 10;
  D[8] := 0;
  D[9] := 0;
  D[10] := 0;
  D[11] := 1;
  S := 0;
  for I := 0 to 11 do
    S := S + D[I] * W1[I];
  S := S mod 11;
  if S < 2 then
    D[12] := 0
  else
    D[12] := 11 - S;
  S := 0;
  for I := 0 to 12 do
    S := S + D[I] * W2[I];
  S := S mod 11;
  if S < 2 then
    D[13] := 0
  else
    D[13] := 11 - S;
  Result := '';
  for I := 0 to 13 do
    Result := Result + IntToStr(D[I]);
end;

procedure TAdminSubsController.CreateTestSubscription;
var
  LBody, LCustomer, LContract, LData, LOffice: TJSONObject;
  LOfficeId, LName, LEmail, LMethod: string;
  LCreated: Boolean;
  LCustomerId: Int64;
  LSession: TMgmtSession;
  LPlan, LCycle: string;
  LInstallments: Int64;
begin
  LBody := nil;
  try
    try
      Authenticate;
      RequireSim;
      RequireBilling;
      LBody := ReadBody;
      LPlan := LowerCase(Trim(JStr(LBody, 'plan_code')));
      LCycle := LowerCase(Trim(JStr(LBody, 'cycle')));
      LMethod := LowerCase(Trim(JStr(LBody, 'payment_method', 'card')));
      LInstallments := 1;
      if JHas(LBody, 'installments') then
        if (not JIntOf(JVal(LBody, 'installments'), LInstallments)) or (LInstallments < 1) or (LInstallments > 12) then
          raise EAdminHttp.Create(422, 'VAL-SIM', Pt('installments precisa ser um n'#$00FA'mero de 1 a 12.'));
      LOfficeId := LowerCase(GUIDToString(TGUID.NewGuid)).Replace('{', '').Replace('}', '');
      LName := CleanText(JStr(LBody, 'office_name'), 120);
      if LName = '' then
        LName := Pt('Escrit'#$00F3'rio de teste ') + Copy(LOfficeId, 1, 4);
      { o e-mail do comprador: no Mercado Pago de teste precisa ser o de um usuario de teste dele (test_user_...@testuser.com) }
      LEmail := LowerCase(Trim(JStr(LBody, 'owner_email')));
      // vazio: o comprador de teste cadastrado em Integracoes > Mercado Pago (homologacao), se houver
      if (LEmail = '') and (IntegrationEnv('mercadopago') = ENV_HML) then
        LEmail := LowerCase(Trim(IntegrationStored('mercadopago', ENV_HML, 'test_buyer_email')));
      if LEmail = '' then
        LEmail := 'comprador-' + Copy(LOfficeId, 1, 8) + '@testuser.com'
      else if not IsValidEmail(LEmail) then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('owner_email n'#$00E3'o '#$00E9' um e-mail v'#$00E1'lido.'));
      LCustomer := TJSONObject.Create;
      try
        LCustomer.AddPair('tramo_office_id', LOfficeId);
        LCustomer.AddPair('office_name', LName);
        LCustomer.AddPair('owner_name', Pt('Comprador de teste'));
        LCustomer.AddPair('owner_email', LEmail);
        LCustomer.AddPair('document', TestCnpj);
        LCustomer.AddPair('phone', '11999990000');
        LData := UpsertCustomer(LCustomer, LCreated);
      finally
        LCustomer.Free;
      end;
      LData.Free;
      LCustomerId := CustomerIdByOffice(LOfficeId);
      if LCustomerId = 0 then
        raise EAdminHttp.Create(500, 'INTERNAL', Pt('N'#$00E3'o foi poss'#$00ED'vel criar o escrit'#$00F3'rio de teste.'));
      LSession := Default(TMgmtSession);
      LSession.CustomerId := LCustomerId;
      LSession.OfficeId := LOfficeId;
      LSession.CustomerName := LName;
      LSession.OwnerEmail := LEmail;
      LSession.UserName := Pt('Comprador de teste');
      LSession.UserEmail := LEmail;
      LSession.ActiveUsers := 1;
      LContract := TJSONObject.Create;
      try
        LContract.AddPair('plan_code', LPlan);
        LContract.AddPair('cycle', LCycle);
        LContract.AddPair('payment_method', LMethod);
        if LInstallments > 1 then
          LContract.AddPair('installments', TJSONNumber.Create(LInstallments));
        LContract.AddPair('accept_terms', TJSONBool.Create(True));
        LContract.AddPair('terms_version', 'teste-painel');
        if Trim(JStr(LBody, 'coupon_code')) <> '' then
          LContract.AddPair('coupon_code', Trim(JStr(LBody, 'coupon_code')));
        LData := ContractPlan(LSession, LContract, ClientIp, 'painel-teste');
      finally
        LContract.Free;
      end;
      try
        LOffice := TJSONObject.Create;
        LOffice.AddPair('tramo_office_id', LOfficeId);
        LOffice.AddPair('office_name', LName);
        LOffice.AddPair('owner_email', LEmail);
        LData.AddPair('test_office', LOffice);
      except
        LData.Free;
        raise;
      end;
      RenderCreated(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSubsController.SetSimMode;
var
  LBody: TJSONObject;
  LProvider, LMode: string;
  LUses: Int64;
begin
  LBody := nil;
  try
    try
      Authenticate;
      RequireSim;
      LBody := ReadBody;
      LProvider := LowerCase(Trim(JStr(LBody, 'provider')));
      LMode := LowerCase(Trim(JStr(LBody, 'mode')));
      if (LProvider <> 'bling') and (LProvider <> 'bling_lookup') and (LProvider <> 'refund') and (LProvider <> 'checkout') then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('provider precisa ser bling, bling_lookup, refund ou checkout.'));
      if (LMode <> '') and (LMode <> 'fail') and (LMode <> 'lose') then
        raise EAdminHttp.Create(422, 'VAL-SIM', Pt('mode precisa ser fail, lose ou vazio.'));
      LUses := 1;
      if JHas(LBody, 'uses') then
        if (not JIntOf(JVal(LBody, 'uses'), LUses)) or (LUses < 1) or (LUses > 1000) then
          raise EAdminHttp.Create(422, 'VAL-SIM', Pt('uses precisa ser de 1 a 1000.'));
      SimSetMode(LProvider, LMode, Integer(LUses));
      RenderDataText(200, '{"provider":' + JsonQuote(LProvider) + ',"mode":' + JsonQuote(LMode) + ',"uses":' + IntToStr(LUses) + '}');
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

end.
