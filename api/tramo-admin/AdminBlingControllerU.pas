unit AdminBlingControllerU;

// A conexao da tramo-admin com o Bling (consulta de SKU e o pedido de venda de teste). Quem conecta e o administrador logado; o Bling
// devolve o navegador para o endereco de retorno do aplicativo com ?code=...&state=... e o code vale poucos segundos.
// Dois caminhos, o mesmo resultado: se o retorno cadastrado no Bling for /integracoes/bling/callback desta API, ela
// mesma conclui; se for outro endereco, o administrador cola o endereco da barra do navegador em POST /autorizar.
// A logica fica em AdminBlingU.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/integracoes/bling')]
  TAdminBlingController = class(TAdminBaseController)
  public
    [MVCPath('/status')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Bling', 'O estado da conex'#$00E3'o com o Bling (nunca devolve token nem segredo): configured, lookup (real ou sim), connected, expires_at, refresh_expires_at, connected_by.', 'blingStatus')]
    [MVCSwagResponses(200, 'Estado da conex'#$00E3'o')]
    procedure Status;

    [MVCPath('/conectar')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Bling', 'Cria o pedido de conex'#$00E3'o e devolve o endere'#$00E7'o (url) onde o administrador autoriza o aplicativo no Bling. O pedido vale 15 minutos e s'#$00F3' uma vez.', 'blingConnect')]
    [MVCSwagResponses(200, 'data: { url }')]
    [MVCSwagResponses(503, 'Bling sem configura'#$00E7#$00E3'o neste servidor (BLING-NOT-CONFIGURED)', TAdminErrorResponse)]
    procedure Connect;

    [MVCPath('/autorizar')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Bling', 'Conclui a conex'#$00E3'o: recebe o endere'#$00E7'o para onde o Bling devolveu o navegador (com code e state) e guarda o token cifrado. O code vale poucos segundos.', 'blingAuthorize')]
    [MVCSwagParam(plBody, 'body', 'O endere'#$00E7'o de retorno', TBlingReturnBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Conectado (o mesmo de /status)')]
    [MVCSwagResponses(400, 'Pedido de conex'#$00E3'o vencido, usado ou de outra tela (BLING-STATE)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'O Bling recusou (BLING-AUTH)', TAdminErrorResponse)]
    procedure Authorize;

    [MVCPath('/callback')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Bling', 'Endere'#$00E7'o de retorno do aplicativo no Bling (sem login: vale o state, que s'#$00F3' o administrador que pediu conhece e s'#$00F3' serve uma vez). Mostra uma p'#$00E1'gina simples de "pronto" ou de erro.', 'blingCallback')]
    [MVCSwagParam(plQuery, 'code', 'O c'#$00F3'digo do Bling', ptString, True)]
    [MVCSwagParam(plQuery, 'state', 'O state do pedido', ptString, True)]
    procedure Callback;

    [MVCPath('')]
    [MVCHTTPMethod([httpDELETE])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Bling', 'Apaga o token guardado. A consulta de SKU para de funcionar at'#$00E9' conectar de novo.', 'blingDisconnect')]
    [MVCSwagResponses(200, 'Desconectado')]
    procedure Disconnect;

    [MVCPath('/pedido-teste')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Bling', 'O pedido de venda de teste: o estado da conex'#$00E3'o e "order" (o pedido em aberto ou o '#$00FA'ltimo; null se nunca houve).', 'blingTestOrder')]
    [MVCSwagResponses(200, 'Estado e o pedido')]
    procedure GetTestOrder;

    [MVCPath('/pedido-teste')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Bling', 'Cria no Bling DE VERDADE um pedido de venda de teste (um por vez), para um contato de teste sem documento. S'#$00F3' o pedido: n'#$00E3'o gera nota, n'#$00E3'o lan'#$00E7'a contas nem estoque.', 'blingCreateTestOrder')]
    [MVCSwagParam(plBody, 'body', 'O plano e o ciclo (monthly ou annual)', TBlingTestOrderBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'Pedido criado')]
    [MVCSwagResponses(409, 'Bling simulado, n'#$00E3'o conectado ou j'#$00E1' existe um pedido de teste', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Plano sem SKU, falta de permiss'#$00E3'o ou recusa do Bling', TAdminErrorResponse)]
    [MVCSwagResponses(503, 'O Bling n'#$00E3'o respondeu', TAdminErrorResponse)]
    procedure CreateTestOrder;

    [MVCPath('/pedido-teste/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    [MVCSwagAuthentication]
    [MVCSwagSummary('Bling', 'Apaga do Bling o pedido de teste criado por este painel.', 'blingDeleteTestOrder')]
    [MVCSwagParam(plPath, 'id', 'O id do pedido de teste (o do painel)', ptInteger, True)]
    [MVCSwagResponses(200, 'Apagado')]
    [MVCSwagResponses(404, 'N'#$00E3'o existe ou j'#$00E1' foi apagado', TAdminErrorResponse)]
    procedure DeleteTestOrder;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminAuthU,
  AdminBlingU,
  AdminDbU,
  AdminProviderU,
  AdminUtilU;

function HtmlEsc(const AText: string): string;
begin
  Result := StringReplace(StringReplace(StringReplace(AText, '&', '&amp;', [rfReplaceAll]), '<', '&lt;', [rfReplaceAll]), '>', '&gt;', [rfReplaceAll]);
end;

function HtmlPage(const ATitle, AText: string): string;
begin
  Result := '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + HtmlEsc(ATitle) + '</title></head><body><h3>' +
    HtmlEsc(ATitle) + '</h3><p>' + HtmlEsc(AText) + '</p></body></html>';
end;

procedure TAdminBlingController.Status;
begin
  try
    Authenticate;
    RenderOk(BlingStatusJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminBlingController.Connect;
var
  LUser: TAdminUser;
  LData: TJSONObject;
begin
  try
    LUser := Authenticate;
    LData := TJSONObject.Create;
    try
      LData.AddPair('url', BlingStartConnect(LUser.Username));
      AuditAdd(nil, LUser.Username, 'bling.connect_start', 'integration', 'bling', ClientIp, '{}');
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

procedure TAdminBlingController.Authorize;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LCode, LState: string;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LBody := ReadBody;
      if not BlingParseReturn(JStr(LBody, 'return_url'), LCode, LState) then
        raise EAdminHttp.Create(422, 'VAL-BLING',
          Pt('Cole o endere'#$00E7'o inteiro da barra do navegador, o que tem "code=" no meio.'));
      BlingFinishConnect(LCode, LState);
      AuditAdd(nil, LUser.Username, 'bling.connect', 'integration', 'bling', ClientIp, '{}');
      RenderOk(BlingStatusJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminBlingController.Callback;
var
  LUser: string;
begin
  Context.Response.ContentType := 'text/html; charset=utf-8';
  try
    LUser := BlingFinishConnect(Trim(Context.Request.QueryStringParam('code')), Trim(Context.Request.QueryStringParam('state')));
    Context.Data['admin_user'] := LUser;
    AuditAdd(nil, LUser, 'bling.connect', 'integration', 'bling', ClientIp, '{}');
    Render(200, HtmlPage(Pt('Bling conectado'), Pt('Pronto. Pode fechar esta aba e voltar ao painel.')));
  except
    on E: EAdminHttp do
      Render(E.Status, HtmlPage(Pt('N'#$00E3'o foi poss'#$00ED'vel conectar'), E.Message));
    on E: Exception do
      Render(500, HtmlPage(Pt('N'#$00E3'o foi poss'#$00ED'vel conectar'), Pt('Erro inesperado. Tente de novo.')));
  end;
end;

{ As falhas do Bling no pedido de teste, em codigo e texto que a tela mostra direto. }
function TestOrderError(const E: Exception): Exception;
begin
  if E is EBlingNotConnected then
    Result := EAdminHttp.Create(409, 'BLING-NOT-CONNECTED', E.Message)
  else if E is EProviderError then
    Result := EAdminHttp.Create(503, 'BLING-UNAVAILABLE', E.Message)
  else
    Result := nil;
end;

procedure TAdminBlingController.GetTestOrder;
begin
  try
    Authenticate;
    RenderOk(BlingTestOrderJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminBlingController.CreateTestOrder;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LPlan, LCycle: string;
  LErr: Exception;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LBody := ReadBody;
      LPlan := LowerCase(Trim(JStr(LBody, 'plan_code')));
      LCycle := JStr(LBody, 'cycle');
      BlingCreateTestOrder(LPlan, LCycle, LUser.Username);
      AuditAdd(nil, LUser.Username, 'bling.test_order', 'integration', 'bling', ClientIp,
        '{"plan_code":' + JsonQuote(LPlan) + ',"cycle":' + JsonQuote(LCycle) + '}');
      RenderCreated(BlingTestOrderJson);
    except
      on E: Exception do
      begin
        LErr := TestOrderError(E);
        if LErr = nil then
          RenderException(E)
        else
          try
            RenderException(LErr);
          finally
            LErr.Free;
          end;
      end;
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminBlingController.DeleteTestOrder;
var
  LUser: TAdminUser;
  LErr: Exception;
begin
  try
    LUser := Authenticate;
    BlingDeleteTestOrder(PathId('id'), LUser.Username);
    AuditAdd(nil, LUser.Username, 'bling.test_order_delete', 'integration', 'bling', ClientIp, '{}');
    RenderOk(BlingTestOrderJson);
  except
    on E: Exception do
    begin
      LErr := TestOrderError(E);
      if LErr = nil then
        RenderException(E)
      else
        try
          RenderException(LErr);
        finally
          LErr.Free;
        end;
    end;
  end;
end;

procedure TAdminBlingController.Disconnect;
var
  LUser: TAdminUser;
begin
  try
    LUser := Authenticate;
    BlingDisconnect;
    AuditAdd(nil, LUser.Username, 'bling.disconnect', 'integration', 'bling', ClientIp, '{}');
    RenderOk(BlingStatusJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
