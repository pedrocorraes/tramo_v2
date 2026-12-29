unit AdminCouponControllerU;

// Cupons de desconto no painel: lista, cadastro, detalhe (com quem usou) e mudancas do que pode mudar. A regra fica em
// AdminCouponU; a aplicacao na contratacao e nas renovacoes, em AdminBillingU e AdminSchedulerU.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/coupons')]
  [MVCSwagAuthentication]
  TAdminCouponController = class(TAdminBaseController)
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Cupons', 'Os cupons de desconto, com a situa'#$00E7#$00E3'o de hoje (state: active, inactive, scheduled, expired, exhausted), ' +
      'os usos (redemptions), os usos j'#$00E1' pagos (paid_redemptions) e o desconto dado em cobran'#$00E7'as pagas (discount_given_cents).', 'listCoupons')]
    [MVCSwagResponses(200, 'Lista de cupons')]
    procedure ListCoupons;

    [MVCPath('')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Cupons', 'Cria um cupom. O c'#$00F3'digo, o desconto e a dura'#$00E7#$00E3'o n'#$00E3'o mudam depois. Se o desconto zerar a cobran'#$00E7'a, ela nasce quitada, sem link de pagamento e sem nota; se sobrar menos de R$ 1,00, cobra R$ 1,00.', 'createCoupon')]
    [MVCSwagParam(plBody, 'body', 'O cupom', TCouponBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'O cupom criado')]
    [MVCSwagResponses(409, 'C'#$00F3'digo repetido (DUP-COUPON)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-COUPON)', TAdminErrorResponse)]
    procedure CreateCouponRoute;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Cupons', 'Um cupom e quem usou (uses: escrit'#$00F3'rio, assinatura, cobran'#$00E7'as com desconto, desconto dado; released_at = contrata'#$00E7#$00E3'o nunca paga, o uso voltou).', 'getCoupon')]
    [MVCSwagParam(plPath, 'id', 'Identificador do cupom', ptInteger, True)]
    [MVCSwagResponses(200, 'O cupom')]
    [MVCSwagResponses(404, 'N'#$00E3'o existe (COUPON-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetCoupon;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    [MVCSwagSummary('Cupons', 'Muda descri'#$00E7#$00E3'o, ativo, validade, limite de usos, planos e ciclos. O c'#$00F3'digo, o desconto e a dura'#$00E7#$00E3'o: 422 COUPON-IMMUTABLE (crie outro cupom). ' +
      'Desativar ou vencer o cupom n'#$00E3'o tira o desconto de quem j'#$00E1' usou.', 'updateCoupon')]
    [MVCSwagParam(plPath, 'id', 'Identificador do cupom', ptInteger, True)]
    [MVCSwagParam(plBody, 'body', 'Os campos que mudam', TCouponBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'O cupom')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-COUPON, COUPON-IMMUTABLE)', TAdminErrorResponse)]
    procedure UpdateCouponRoute;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminAuthU,
  AdminCouponU;

procedure TAdminCouponController.ListCoupons;
begin
  try
    Authenticate;
    RenderDataText(200, CouponsListJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCouponController.CreateCouponRoute;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LId: Int64;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LBody := ReadBody;
      LId := CreateCoupon(LBody, LUser.Username, ClientIp);
      RenderDataText(201, CouponJson(LId));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminCouponController.GetCoupon;
begin
  try
    Authenticate;
    RenderDataText(200, CouponJson(PathId('id')));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCouponController.UpdateCouponRoute;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LId: Int64;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LId := PathId('id');
      LBody := ReadBody;
      UpdateCoupon(LId, LBody, LUser.Username, ClientIp);
      RenderDataText(200, CouponJson(LId));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

end.
