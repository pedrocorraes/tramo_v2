unit AdminWebhookControllerU;

// Aviso do Mercado Pago ("seu pagamento mudou"). O aviso NAO e confiado: confere-se a assinatura (x-signature), o pagamento
// e consultado no provedor e so o que ele responde vale. A resposta e rapida (o Mercado Pago espera ate 22 s e repete se
// vier erro): 2xx quando o aviso foi entendido, mesmo que seja repetido ou fora de ordem; 401 assinatura errada; 503 sem
// segredo configurado; 502 se o provedor nao respondeu (o Mercado Pago repete).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/webhooks')]
  TAdminWebhookController = class(TAdminBaseController)
  public
    [MVCPath('/mercadopago')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Avisos', 'Recebe o aviso do Mercado Pago (API de Orders: evento Order, cadastrado no painel do Mercado Pago). Cabe'#$00E7'alhos x-signature (ts=...,v1=...) e x-request-id; o id da order (ORD...) vem em ?data.id=. Aviso do tipo payment (modelo antigo) tamb'#$00E9'm '#$00E9' aceito.', 'mercadoPagoWebhook')]
    [MVCSwagParam(plQuery, 'data.id', 'Id da order (ORD...) ou, no modelo antigo, do pagamento', ptString, True)]
    [MVCSwagParam(plQuery, 'type', 'order (ou payment)', ptString, False)]
    [MVCSwagParam(plHeader, 'x-signature', 'ts=...,v1=...', ptString, True)]
    [MVCSwagParam(plHeader, 'x-request-id', 'Id do pedido', ptString, True)]
    [MVCSwagResponses(200, 'Aviso entendido')]
    [MVCSwagResponses(401, 'Assinatura inv'#$00E1'lida (SIGNATURE)', TAdminErrorResponse)]
    [MVCSwagResponses(503, 'Sem segredo configurado (NOT-CONFIGURED) ou cobran'#$00E7'a desligada (BILLING-OFF)', TAdminErrorResponse)]
    procedure MercadoPago;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminClockU,
  AdminPaymentU,
  AdminProviderU,
  AdminUtilU;

procedure TAdminWebhookController.MercadoPago;
var
  LData: TJSONObject;
begin
  try
    if not BillingAvailable then
      raise EAdminHttp.Create(503, 'BILLING-OFF', Pt('A cobran'#$00E7'a n'#$00E3'o est'#$00E1' ligada neste ambiente.'));
    Context.Data['admin_user'] := 'mercadopago';
    LData := HandleMercadoPagoNotice(Context.Request.QueryStringParam('data.id'), Context.Request.QueryStringParam('type'),
      Context.Request.Headers['x-request-id'], Context.Request.Headers['x-signature'], Context.Request.Body, BillingNowUtc);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
