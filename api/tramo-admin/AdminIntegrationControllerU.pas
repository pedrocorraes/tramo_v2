unit AdminIntegrationControllerU;

// Rotas que o SERVIDOR do Tramo chama (nunca o navegador): cadastro do escritorio, link de gestao, licenca, cobrancas e
// notas. Cada chamada vem assinada: X-App-Key, X-Timestamp (segundos Unix, UTC) e X-Signature = HMAC-SHA256(segredo,
// timestamp + "." + corpo_bruto) em hexadecimal. Fora da janela de 5 minutos, ou com assinatura repetida em um POST, e 401.
// Sem chave configurada a rota nao responde (503); com a cobranca desligada no ambiente tambem (BILLING-OFF).
// A resposta de falha de autenticacao e sempre a mesma: quem chama nao descobre qual parte errou.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1')]
  TAdminIntegrationController = class(TAdminBaseController)
  private
    procedure VerifyIntegration(const AIsPost: Boolean; const ARequireBilling: Boolean = True);
    function OfficeFromPath: string;
  public
    [MVCPath('/clientes')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Integra'#$00E7''#$00E3'o (Tramo)', 'Cria ou atualiza o cliente (escrit'#$00F3'rio) pelo tramo_office_id. Chamada assinada pelo servidor do Tramo (X-App-Key, X-Timestamp, X-Signature).', 'integrationUpsertCustomer')]
    [MVCSwagParam(plHeader, 'X-App-Key', 'Chave da aplica'#$00E7''#$00E3'o', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Timestamp', 'Segundos Unix (UTC)', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Signature', 'HMAC-SHA256(segredo, timestamp + "." + corpo) em hexadecimal', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Dados do escrit'#$00F3'rio', TIntegrationCustomerBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'Cliente criado')]
    [MVCSwagResponses(200, 'Cliente atualizado')]
    [MVCSwagResponses(401, 'Assinatura inv'#$00E1'lida (INTEGRATION-AUTH)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-CUSTOMER)', TAdminErrorResponse)]
    procedure UpsertCustomerRoute;

    [MVCPath('/clientes/nome')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Integra'#$00E7''#$00E3'o (Tramo)', 'Muda o nome de um cliente j'#$00E1' cadastrado (tramo_office_id, office_name). N'#$00E3'o cria cliente. Chamada assinada.', 'integrationRenameCustomer')]
    [MVCSwagResponses(200, 'data: renamed')]
    procedure RenameCustomerRoute;

    [MVCPath('/sessoes-gestao')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Integra'#$00E7''#$00E3'o (Tramo)', 'Gera o link de uso '#$00FA'nico (poucos minutos) para o S'#$00F3'cio abrir a tela de gest'#$00E3'o da assinatura. O front troca o c'#$00F3'digo por uma sess'#$00E3'o em POST /gestao/sessao.', 'integrationCreateLink')]
    [MVCSwagParam(plHeader, 'X-App-Key', 'Chave da aplica'#$00E7''#$00E3'o', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Timestamp', 'Segundos Unix (UTC)', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Signature', 'HMAC-SHA256(segredo, timestamp + "." + corpo) em hexadecimal', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Escrit'#$00F3'rio, quem est'#$00E1' abrindo e a equipe de hoje', TManagementLinkBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'data: code, url, expires_at, single_use')]
    [MVCSwagResponses(404, 'Escrit'#$00F3'rio n'#$00E3'o cadastrado (CUSTOMER-NOT-FOUND)', TAdminErrorResponse)]
    procedure CreateLinkRoute;

    [MVCPath('/licencas/($office)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Integra'#$00E7''#$00E3'o (Tramo)', 'A licen'#$00E7'a de hoje do escrit'#$00F3'rio, no mesmo formato do bloco license dos eventos. license vem null se ainda n'#$00E3'o houve pagamento.', 'integrationGetLicense')]
    [MVCSwagParam(plHeader, 'X-App-Key', 'Chave da aplica'#$00E7''#$00E3'o', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Timestamp', 'Segundos Unix (UTC)', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Signature', 'HMAC-SHA256(segredo, timestamp + ".") em hexadecimal (corpo vazio)', ptString, True)]
    [MVCSwagResponses(200, 'data: { tramo_office_id, license }')]
    [MVCSwagResponses(404, 'Escrit'#$00F3'rio n'#$00E3'o cadastrado (CUSTOMER-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetLicenseRoute;

    [MVCPath('/cobrancas/($office)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Integra'#$00E7''#$00E3'o (Tramo)', 'Hist'#$00F3'rico de cobran'#$00E7'as do escrit'#$00F3'rio: data, valor, situa'#$00E7''#$00E3'o e comprovante.', 'integrationInvoices')]
    [MVCSwagParam(plHeader, 'X-App-Key', 'Chave da aplica'#$00E7''#$00E3'o', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Timestamp', 'Segundos Unix (UTC)', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Signature', 'HMAC-SHA256(segredo, timestamp + ".") em hexadecimal (corpo vazio)', ptString, True)]
    [MVCSwagResponses(200, 'Lista de cobran'#$00E7'as')]
    [MVCSwagResponses(404, 'Escrit'#$00F3'rio n'#$00E3'o cadastrado (CUSTOMER-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetInvoicesRoute;

    [MVCPath('/notas-fiscais/($office)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Integra'#$00E7''#$00E3'o (Tramo)', 'Notas fiscais do escrit'#$00F3'rio: n'#$00FA'mero, emiss'#$00E3'o, valor, situa'#$00E7''#$00E3'o e compet'#$00EA'ncia.', 'integrationTaxInvoices')]
    [MVCSwagParam(plHeader, 'X-App-Key', 'Chave da aplica'#$00E7''#$00E3'o', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Timestamp', 'Segundos Unix (UTC)', ptString, True)]
    [MVCSwagParam(plHeader, 'X-Signature', 'HMAC-SHA256(segredo, timestamp + ".") em hexadecimal (corpo vazio)', ptString, True)]
    [MVCSwagResponses(200, 'Lista de notas')]
    [MVCSwagResponses(404, 'Escrit'#$00F3'rio n'#$00E3'o cadastrado (CUSTOMER-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetTaxInvoicesRoute;

    [MVCPath('/integration/armazenamento')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Integra'#$00E7''#$00E3'o (Tramo)', 'S'#$00F3' dentro da rede do servidor (o nginx n'#$00E3'o deixa passar): a API do Tramo informa a contagem de arquivos, o teste e a transfer'#$00EA'ncia, e recebe onde guardar os arquivos.', 'integrationStorage')]
    [MVCSwagResponses(200, 'mode, remote_in_use, remote, transfer, check')]
    [MVCSwagResponses(401, 'Assinatura inv'#$00E1'lida (INTEGRATION-AUTH)', TAdminErrorResponse)]
    procedure StorageRoute;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  System.DateUtils,
  System.SyncObjs,
  System.Generics.Collections,
  AdminBillingU,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminLicenseU,
  AdminProviderU,
  AdminStorageU,
  AdminUtilU;

const
  WINDOW_SECONDS = 300;
  REPLAY_KEEP_SECONDS = 700;
  REPLAY_MAX = 5000;

var
  GReplayLock: TCriticalSection;
  { assinatura ja vista num POST -> ate quando lembrar (segundos Unix) }
  GReplay: TDictionary<string, Int64>;

procedure AuthFail;
begin
  raise EAdminHttp.Create(401, 'INTEGRATION-AUTH', Pt('Autentica'#$00E7''#$00E3'o da integra'#$00E7''#$00E3'o inv'#$00E1'lida.'));
end;

{ True se a assinatura ja foi usada (e lembra dela); limpa as vencidas quando a lista cresce. }
function SeenBefore(const ASignature: string; const ANowSec: Int64): Boolean;
var
  LExpire: Int64;
  LKey: string;
  LOld: TArray<string>;
begin
  GReplayLock.Enter;
  try
    if GReplay.TryGetValue(ASignature, LExpire) and (LExpire > ANowSec) then
      Exit(True);
    if GReplay.Count >= REPLAY_MAX then
    begin
      LOld := nil;
      for LKey in GReplay.Keys do
        if GReplay[LKey] <= ANowSec then
        begin
          SetLength(LOld, Length(LOld) + 1);
          LOld[High(LOld)] := LKey;
        end;
      for LKey in LOld do
        GReplay.Remove(LKey);
      { cheio de assinaturas ainda validas: melhor recusar do que esquecer uma e aceitar repeticao }
      if GReplay.Count >= REPLAY_MAX then
        raise EAdminHttp.Create(503, 'RETRY', Pt('Tente novamente em instantes.'));
    end;
    GReplay.AddOrSetValue(ASignature, ANowSec + REPLAY_KEEP_SECONDS);
    Result := False;
  finally
    GReplayLock.Leave;
  end;
end;

procedure TAdminIntegrationController.VerifyIntegration(const AIsPost, ARequireBilling: Boolean);
var
  LKey, LSecret, LPrevious, LStamp, LSignature, LBody, LPayload: string;
  LTs, LNow: Int64;
  LOk: Boolean;
begin
  if ARequireBilling and not BillingAvailable then
    raise EAdminHttp.Create(503, 'BILLING-OFF', Pt('A cobran'#$00E7'a n'#$00E3'o est'#$00E1' ligada neste ambiente.'));
  LKey := Trim(GCfg.Get('integration.app_key', ''));
  LSecret := GCfg.Get('integration.secret', '');
  if (LKey = '') or (LSecret = '') then
    raise EAdminHttp.Create(503, 'INTEGRATION-OFF', Pt('A integra'#$00E7''#$00E3'o n'#$00E3'o est'#$00E1' configurada neste ambiente.'));
  LPrevious := GCfg.Get('integration.secret_previous', '');

  if not SameSecret(Trim(Context.Request.Headers['X-App-Key']), LKey) then
    AuthFail;
  LStamp := Trim(Context.Request.Headers['X-Timestamp']);
  LSignature := LowerCase(Trim(Context.Request.Headers['X-Signature']));
  if (LStamp = '') or (Length(LStamp) > 12) or (LSignature = '') or (Length(LSignature) <> 64) then
    AuthFail;
  LTs := StrToInt64Def(LStamp, -1);
  if LTs < 0 then
    AuthFail;
  { a janela e do relogio de verdade, nunca do simulado }
  LNow := DateTimeToUnix(RealNowUtc, True);
  if Abs(LNow - LTs) > WINDOW_SECONDS then
    AuthFail;

  LBody := Context.Request.Body;
  LPayload := LStamp + '.' + LBody;
  LOk := SameSecret(LSignature, HmacSha256Hex(LSecret, LPayload));
  if (not LOk) and (LPrevious <> '') then
    LOk := SameSecret(LSignature, HmacSha256Hex(LPrevious, LPayload));
  if not LOk then
    AuthFail;
  if AIsPost and SeenBefore(LSignature, LNow) then
    raise EAdminHttp.Create(401, 'INTEGRATION-REPLAY', Pt('Autentica'#$00E7''#$00E3'o da integra'#$00E7''#$00E3'o inv'#$00E1'lida.'));
  Context.Data['admin_user'] := 'integracao';
end;

function TAdminIntegrationController.OfficeFromPath: string;
begin
  Result := NormalizeUuid(Context.Request.Params['office']);
  if Result = '' then
    raise EAdminHttp.Create(400, 'VAL-OFFICE', Pt('O escrit'#$00F3'rio precisa ser um UUID.'));
end;

procedure TAdminIntegrationController.UpsertCustomerRoute;
var
  LBody, LData: TJSONObject;
  LCreated: Boolean;
begin
  LBody := nil;
  try
    try
      VerifyIntegration(True);
      LBody := ReadBody;
      LData := UpsertCustomer(LBody, LCreated);
      if LCreated then
        RenderCreated(LData)
      else
        RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminIntegrationController.RenameCustomerRoute;
var
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      VerifyIntegration(True);
      LBody := ReadBody;
      RenderOk(RenameCustomer(LBody));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminIntegrationController.CreateLinkRoute;
var
  LBody, LData: TJSONObject;
begin
  LBody := nil;
  try
    try
      VerifyIntegration(True);
      LBody := ReadBody;
      LData := CreateManagementLink(LBody);
      RenderCreated(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminIntegrationController.StorageRoute;
var
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      { os arquivos existem com ou sem cobranca }
      VerifyIntegration(True, False);
      LBody := ReadBody;
      RenderDataText(200, SyncStorage(LBody));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminIntegrationController.GetLicenseRoute;
var
  LOffice, LSubId: string;
  LCustomerId: Int64;
  LData: TJSONObject;
  LLicense: TJSONObject;
begin
  try
    VerifyIntegration(False);
    LOffice := OfficeFromPath;
    LCustomerId := CustomerIdByOffice(LOffice);
    if LCustomerId = 0 then
      raise EAdminHttp.Create(404, 'CUSTOMER-NOT-FOUND', Pt('Escrit'#$00F3'rio n'#$00E3'o cadastrado.'));
    LSubId := QueryScalar('SELECT CAST(id AS text) FROM subscriptions WHERE customer_id = CAST(:c AS bigint) AND status <> ''pending'' ' +
      'ORDER BY (status <> ''canceled'') DESC, id DESC LIMIT 1', [PNum('c', LCustomerId)]);
    LLicense := nil;
    if LSubId <> '' then
      LLicense := BuildLicense(nil, StrToInt64(LSubId));
    LData := TJSONObject.Create;
    LData.AddPair('tramo_office_id', LOffice);
    if LLicense = nil then
      LData.AddPair('license', TJSONNull.Create)
    else
      LData.AddPair('license', LLicense);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminIntegrationController.GetInvoicesRoute;
var
  LCustomerId: Int64;
begin
  try
    VerifyIntegration(False);
    LCustomerId := CustomerIdByOffice(OfficeFromPath);
    if LCustomerId = 0 then
      raise EAdminHttp.Create(404, 'CUSTOMER-NOT-FOUND', Pt('Escrit'#$00F3'rio n'#$00E3'o cadastrado.'));
    RenderDataText(200, InvoicesJson(LCustomerId));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminIntegrationController.GetTaxInvoicesRoute;
var
  LCustomerId: Int64;
begin
  try
    VerifyIntegration(False);
    LCustomerId := CustomerIdByOffice(OfficeFromPath);
    if LCustomerId = 0 then
      raise EAdminHttp.Create(404, 'CUSTOMER-NOT-FOUND', Pt('Escrit'#$00F3'rio n'#$00E3'o cadastrado.'));
    RenderDataText(200, TaxInvoicesJson(LCustomerId));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

initialization
  GReplayLock := TCriticalSection.Create;
  GReplay := TDictionary<string, Int64>.Create;

finalization
  GReplay.Free;
  GReplayLock.Free;

end.
