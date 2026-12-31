unit AdminBlingU;

// A conexao da tramo-admin com o Bling (API v3, OAuth 2): consulta o cadastro de produtos pelo codigo exato (o SKU) e, so
// com a integracao "Nota fiscal de servico" em homologacao ou producao, emite a NFS-e (Etapa 6, pronta e DESLIGADA ate o
// contador responder; em homologacao so ate o valor maximo configurado).
//
// ATENCAO (Etapa 6): o formato do POST /nfse abaixo foi deduzido das mensagens de validacao do proprio Bling (contato com
// nome, documento, uf, bairro, cidade; descricao, valor e codigo do servico) e NAO foi conferido numa emissao de verdade.
// O caminho de envio a prefeitura (/nfse/{id}/enviar) e os nomes da resposta (numero, linkPDF, linkXML) tambem nao.
// A primeira nota (valor baixo, combinada com o contador) e o teste: o corpo pode ser visto antes em
// GET /integrations/nfse/preview. O cancelamento NAO e automatico: vira pendencia para uma pessoa cancelar no Bling.
//
// O token fica no banco CIFRADO (pgcrypto; a chave e bling.token_key, do ambiente). O Bling renova o refresh_token a cada
// renovacao e ele vale 30 dias sem uso: quem renova grava o novo na hora. Chamadas ao Bling nunca ficam dentro de transacao.
//
// Configuracao (APP_BLING__...): CLIENT_ID e CLIENT_SECRET (o aplicativo cadastrado no Bling), TOKEN_KEY (a chave da cifra,
// pelo menos 16 caracteres) e LOOKUP = real para a consulta de SKU usar o Bling de verdade (padrao: sim, o simulador).

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  AdminProviderU;

{ bling.lookup: real ou sim (padrao). }
function BlingLookupReal: Boolean;

{ A consulta de SKU de verdade (so leitura). Sem conexao, levanta EBlingNotConnected. }
function BlingRealCatalog: IBlingCatalog;

{ Esta tramo-admin tem o que precisa para conectar (id, segredo e chave da cifra)? }
function BlingConfigured: Boolean;

{ O estado da conexao, sem nenhum segredo: configured, lookup, connected, expires_at, refresh_expires_at, connected_by... }
function BlingStatusJson: TJSONObject;

{ Cria o "state" e devolve o endereco onde o administrador autoriza o aplicativo no Bling. }
function BlingStartConnect(const AUser: string): string;

{ Tira o code e o state de um endereco colado (ou de "code=...&state=..."). False se nao houver code. }
function BlingParseReturn(const AText: string; out ACode, AState: string): Boolean;

{ Troca o code por token e guarda. Devolve quem pediu a conexao. 400 BLING-STATE se o state nao serve, 422 BLING-AUTH se o Bling recusar. }
function BlingFinishConnect(const ACode, AState: string): string;

procedure BlingDisconnect;

{ A emissao de NFS-e pelo Bling (Etapa 6). }
function BlingTaxGateway: ITaxGateway;

{ O corpo que seria enviado ao Bling para esta nota, para conferir antes da primeira emissao. Quem chama libera. }
function BlingNfseBody(const AReq: TTaxRequest): TJSONObject;

{ O pedido de venda de TESTE: cria so o pedido (sem nota, contas ou estoque), um por vez, e apaga depois. O estado traz tudo
  de BlingStatusJson mais "order" (o pedido em aberto, ou o ultimo). }
function BlingTestOrderJson: TJSONObject;
procedure BlingCreateTestOrder(const APlanCode, ACycle, AUser: string);
procedure BlingDeleteTestOrder(const AId: Int64; const AUser: string);

{ So na homologacao: o pagamento confirmado entra na fila de "pedido de venda de teste" (chave order_on_payment da
  integracao Bling), junto com a transacao do pagamento. }
procedure BlingQueuePaymentOrder(const ATx: IFwkTransaction; const AInvoiceId: Int64; const ANow: TDateTime);
{ Etapa do agendador: cria no Bling os pedidos da fila. Devolve quantos entraram. }
function BlingSendPaymentOrders(const ANow: TDateTime): Integer;

implementation

uses
  System.Classes,
  System.DateUtils,
  System.NetEncoding,
  System.SyncObjs,
  System.Net.HttpClient,
  System.Net.URLClient,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminUtilU,
  System.Generics.Collections;

const
  DEFAULT_OAUTH_URL = 'https://www.bling.com.br/Api/v3/oauth';
  DEFAULT_API_URL = 'https://api.bling.com.br/Api/v3';
  REFRESH_DAYS = 30;
  TIMEOUT_MS = 15000;
  MIN_GAP_MS = 400;     { o Bling aceita 3 chamadas por segundo para a conta toda }

type
  TBlingRealCatalog = class(TInterfacedObject, IBlingCatalog)
  public
    function LookupSku(const ASku: string): TBlingProduct;
  end;

var
  GLock: TCriticalSection;       { so o espacamento das chamadas }
  GTokenLock: TCriticalSection;  { so a leitura e a renovacao do token }
  GLastCallTick: UInt64;
  GCatalog: IBlingCatalog;

{ bling.api_url so existe para as baterias (servidor falso); vazio = o Bling de verdade. }
function ApiUrl: string;
begin
  Result := Trim(GCfg.Get('bling.api_url', ''));
  if Result = '' then
    Result := DEFAULT_API_URL;
end;

function OAuthUrl: string;
begin
  Result := Trim(GCfg.Get('bling.oauth_url', ''));
  if Result = '' then
    Result := DEFAULT_OAUTH_URL;
end;

{ Cada ambiente tem o proprio token guardado: a producao nao usa o da homologacao. }
function TokenProvider: string;
begin
  if IntegrationEnv('bling') = ENV_PRD then
    Result := 'bling-producao'
  else
    Result := 'bling';
end;

function ClientId: string;
begin
  Result := IntegrationValue('bling', 'client_id');
end;

function ClientSecret: string;
begin
  Result := IntegrationValue('bling', 'client_secret');
end;

function TokenKey: string;
begin
  Result := Trim(GCfg.Get('bling.token_key', ''));
end;

function BlingLookupReal: Boolean;
begin
  Result := IntegrationIsReal('bling');
end;

function BlingConfigured: Boolean;
begin
  Result := (ClientId <> '') and (ClientSecret <> '') and (Length(TokenKey) >= 16);
end;

procedure NeedConfigured;
begin
  if not BlingConfigured then
    raise EAdminHttp.Create(503, 'BLING-NOT-CONFIGURED',
      Pt('O Bling n\u00E3o est\u00E1 configurado neste servidor (faltam o aplicativo ou a chave de cifra).'));
end;

{ boolean do Postgres vem como texto (true, True, t, 1 conforme o driver) }
function IsTrueText(const AText: string): Boolean;
begin
  Result := SameText(AText, 'true') or SameText(AText, 't') or (AText = '1');
end;

function NotConnected(const AMsg: string): EBlingNotConnected;
begin
  Result := EBlingNotConnected.Create(AMsg);
end;

{ ---- HTTP ---- }

{ Faz a chamada e devolve o corpo; AStatus 0 = nem chegou la (rede, tempo). Nunca registra token nem segredo. }
function HttpCall(const AMethod, AUrl: string; const AHeaders: TArray<TNameValuePair>; const ABody: string;
  out AStatus: Integer): string;
var
  LClient: THTTPClient;
  LStream: TStringStream;
  LResp: IHTTPResponse;
begin
  AStatus := 0;
  Result := '';
  LClient := THTTPClient.Create;
  LStream := nil;
  try
    LClient.ConnectionTimeout := TIMEOUT_MS;
    LClient.ResponseTimeout := TIMEOUT_MS;
    try
      if AMethod = 'POST' then
      begin
        LStream := TStringStream.Create(ABody, TEncoding.UTF8, False);
        LResp := LClient.Post(AUrl, LStream, nil, AHeaders);
      end
      else if AMethod = 'DELETE' then
        LResp := LClient.Delete(AUrl, nil, AHeaders)
      else
        LResp := LClient.Get(AUrl, nil, AHeaders);
      AStatus := LResp.StatusCode;
      Result := LResp.ContentAsString(TEncoding.UTF8);
    except
      on E: Exception do
        raise EProviderError.Create(Pt('O Bling n\u00E3o respondeu (') + E.ClassName + ').');
    end;
  finally
    LStream.Free;
    LClient.Free;
  end;
end;

{ Espaca as chamadas (3 por segundo no Bling). }
procedure Throttle;
var
  LNow: UInt64;
  LWait: Int64;
begin
  GLock.Enter;
  try
    LNow := TThread.GetTickCount64;
    if GLastCallTick <> 0 then
    begin
      LWait := Int64(GLastCallTick) + MIN_GAP_MS - Int64(LNow);
      if LWait > 0 then
        Sleep(Integer(LWait));
    end;
    GLastCallTick := TThread.GetTickCount64;
  finally
    GLock.Leave;
  end;
end;

function BasicAuth: string;
begin
  Result := 'Basic ' + TNetEncoding.Base64.Encode(ClientId + ':' + ClientSecret).Replace(#13, '').Replace(#10, '');
end;

{ Pede token ao Bling (grant_type=authorization_code ou refresh_token). Devolve o JSON da resposta; AOk diz se veio token. }
function TokenRequest(const AForm: string; out AOk: Boolean; out AMessage: string): TJSONObject;
var
  LStatus: Integer;
  LText: string;
  LVal: TJSONValue;
  LErr: TJSONValue;
begin
  Throttle;
  LText := HttpCall('POST', OAuthUrl + '/token', [
    TNameValuePair.Create('Authorization', BasicAuth),
    TNameValuePair.Create('Content-Type', 'application/x-www-form-urlencoded'),
    TNameValuePair.Create('Accept', '1.0')], AForm, LStatus);
  Result := nil;
  AOk := False;
  AMessage := '';
  LVal := nil;
  try
    LVal := TJSONObject.ParseJSONValue(LText);
  except
    LVal := nil;
  end;
  if (LVal <> nil) and (LVal is TJSONObject) then
    Result := TJSONObject(LVal)
  else
  begin
    LVal.Free;
    Result := nil;
  end;
  if (Result <> nil) and (JStr(Result, 'access_token') <> '') and (JStr(Result, 'refresh_token') <> '') then
  begin
    AOk := True;
    Exit;
  end;
  { o motivo da recusa, sem repetir nada que seja segredo }
  if Result <> nil then
  begin
    LErr := Result.GetValue('error');
    if LErr is TJSONObject then
      AMessage := JStr(TJSONObject(LErr), 'description', JStr(TJSONObject(LErr), 'type'))
    else if LErr <> nil then
      AMessage := LErr.Value;
    if AMessage = '' then
      AMessage := JStr(Result, 'error_description');
  end;
  if AMessage = '' then
    AMessage := 'HTTP ' + IntToStr(LStatus);
  AMessage := Copy(AMessage, 1, 200);
end;

{ Grava (ou troca) o token, cifrado. }
procedure StoreToken(const AJson: TJSONObject; const AUser: string; const AKeepConnectedBy: Boolean);
var
  LExpires: Int64;
  LSql: string;
begin
  LExpires := 21600;
  if (JVal(AJson, 'expires_in') <> nil) and not JIsNull(JVal(AJson, 'expires_in')) then
    JIntOf(JVal(AJson, 'expires_in'), LExpires);
  if LExpires < 60 then
    LExpires := 60;
  LSql := 'INSERT INTO provider_tokens (provider, access_enc, refresh_enc, expires_at, refresh_expires_at, scope, connected_by) ' +
    'VALUES (:p, pgp_sym_encrypt(CAST(:a AS text), CAST(:k AS text)), pgp_sym_encrypt(CAST(:r AS text), CAST(:k2 AS text)), ' +
    'now() + (CAST(:e AS integer) * interval ''1 second''), now() + (CAST(:d AS integer) * interval ''1 day''), :s, :u) ' +
    'ON CONFLICT (provider) DO UPDATE SET access_enc = EXCLUDED.access_enc, refresh_enc = EXCLUDED.refresh_enc, ' +
    'expires_at = EXCLUDED.expires_at, refresh_expires_at = EXCLUDED.refresh_expires_at, scope = EXCLUDED.scope, ' +
    'refreshed_at = now()';
  if not AKeepConnectedBy then
    LSql := LSql + ', connected_by = EXCLUDED.connected_by, connected_at = now()';
  GDb.Execute(LSql, [PTxt('p', TokenProvider), PTxt('a', JStr(AJson, 'access_token')), PTxt('k', TokenKey),
    PTxt('r', JStr(AJson, 'refresh_token')), PTxt('k2', TokenKey), PNum('e', LExpires), PNum('d', REFRESH_DAYS),
    PTxt('s', Copy(JStr(AJson, 'scope'), 1, 500)), PTxt('u', Copy(AUser, 1, 80))]);
end;

{ O access_token que vale agora; renova se estiver para vencer. AForceRefresh: o Bling disse 401. }
function ValidAccessToken(const AForceRefresh: Boolean): string;
var
  LRows: TFwkRowSet;
  LAccess, LRefresh: string;
  LFresh, LRefreshOk: Boolean;
  LJson: TJSONObject;
  LOk: Boolean;
  LMsg: string;
begin
  NeedConfigured;
  GTokenLock.Enter;
  try
    LRows := GDb.Query('SELECT pgp_sym_decrypt(access_enc, CAST(:k AS text)) AS a, pgp_sym_decrypt(refresh_enc, CAST(:k2 AS text)) AS r, ' +
      '(expires_at > now() + interval ''90 seconds'') AS fresh, (refresh_expires_at > now()) AS rok ' +
      'FROM provider_tokens WHERE provider = :p', [PTxt('k', TokenKey), PTxt('k2', TokenKey), PTxt('p', TokenProvider)]);
    try
      if LRows.Count = 0 then
        raise NotConnected(Pt('O Bling ainda n\u00E3o est\u00E1 conectado. Conecte o Bling para conferir os SKUs.'));
      LAccess := VarText(LRows[0]['a']);
      LRefresh := VarText(LRows[0]['r']);
      LFresh := IsTrueText(VarText(LRows[0]['fresh']));
      LRefreshOk := IsTrueText(VarText(LRows[0]['rok']));
    finally
      LRows.Free;
    end;
    if LFresh and (not AForceRefresh) then
      Exit(LAccess);
    if not LRefreshOk then
      raise NotConnected(Pt('A conex\u00E3o com o Bling venceu (30 dias sem uso). Conecte de novo.'));
    LJson := TokenRequest('grant_type=refresh_token&refresh_token=' + TNetEncoding.URL.Encode(LRefresh), LOk, LMsg);
    try
      if not LOk then
        raise NotConnected(Pt('O Bling recusou renovar a conex\u00E3o (') + LMsg + Pt('). Conecte de novo.'));
      StoreToken(LJson, '', True);
      Result := JStr(LJson, 'access_token');
    finally
      LJson.Free;
    end;
  finally
    GTokenLock.Leave;
  end;
end;

{ ---- a consulta de SKU ---- }

function TBlingRealCatalog.LookupSku(const ASku: string): TBlingProduct;
var
  LSku, LBody, LToken, LCode: string;
  LStatus, LTry: Integer;
  LVal: TJSONValue;
  LData: TJSONArray;
  LItem: TJSONObject;
  I: Integer;
begin
  LSku := Trim(ASku);
  Result.Found := False;
  Result.Inactive := False;
  Result.Id := '';
  Result.Name := '';
  Result.Kind := '';
  Result.ServiceList := '';
  Result.PriceCents := 0;
  if LSku = '' then
    Exit;
  for LTry := 0 to 1 do
  begin
    LToken := ValidAccessToken(LTry = 1);
    Throttle;
    LBody := HttpCall('GET', ApiUrl + '/produtos?limite=5&codigos%5B%5D=' + TNetEncoding.URL.Encode(LSku), [
      TNameValuePair.Create('Authorization', 'Bearer ' + LToken),
      TNameValuePair.Create('Accept', 'application/json')], '', LStatus);
    if (LStatus = 401) and (LTry = 0) then
      Continue;
    Break;
  end;
  if LStatus = 401 then
    raise NotConnected(Pt('O Bling recusou a conex\u00E3o. Conecte de novo.'));
  if LStatus = 429 then
    raise EProviderError.Create(Pt('O Bling pediu para esperar um pouco (muitas consultas).'));
  if LStatus <> 200 then
    raise EProviderError.Create(Pt('O Bling respondeu com erro (HTTP ') + IntToStr(LStatus) + ').');
  LVal := nil;
  try
    LVal := TJSONObject.ParseJSONValue(LBody);
  except
    LVal := nil;
  end;
  try
    if not (LVal is TJSONObject) then
      raise EProviderError.Create(Pt('A resposta do Bling n\u00E3o p\u00F4de ser lida.'));
    LData := TJSONObject(LVal).GetValue('data') as TJSONArray;
    if LData = nil then
      raise EProviderError.Create(Pt('A resposta do Bling n\u00E3o p\u00F4de ser lida.'));
    { o filtro "codigos[]" e exato; por garantia, confere de novo (sem diferenca de caixa) }
    for I := 0 to LData.Count - 1 do
    begin
      if not (LData.Items[I] is TJSONObject) then
        Continue;
      LItem := TJSONObject(LData.Items[I]);
      LCode := JStr(LItem, 'codigo');
      if SameText(Trim(LCode), LSku) then
      begin
        Result.Found := True;
        if JVal(LItem, 'id') <> nil then
          Result.Id := JVal(LItem, 'id').Value;
        Result.Name := JStr(LItem, 'nome');
        Result.Kind := UpperCase(JStr(LItem, 'tipo'));
        Result.Inactive := UpperCase(JStr(LItem, 'situacao', 'A')) <> 'A';
        if LItem.GetValue('preco') is TJSONNumber then
          Result.PriceCents := Round(TJSONNumber(LItem.GetValue('preco')).AsDouble * 100);
        Break;
      end;
    end;
  finally
    LVal.Free;
  end;
end;

function BlingRealCatalog: IBlingCatalog;
begin
  if GCatalog = nil then
    GCatalog := TBlingRealCatalog.Create;
  Result := GCatalog;
end;

{ ---- conectar ---- }

function BlingStatusJson: TJSONObject;
var
  LRows: TFwkRowSet;
  LMode: string;
begin
  Result := TJSONObject.Create;
  try
    if BlingLookupReal then
      LMode := 'real'
    else
      LMode := 'sim';
    Result.AddPair('lookup', LMode);
    Result.AddPair('configured', TJSONBool.Create(BlingConfigured));
    Result.AddPair('connected', TJSONBool.Create(False));
    Result.AddPair('expires_at', TJSONNull.Create);
    Result.AddPair('refresh_expires_at', TJSONNull.Create);
    Result.AddPair('connected_by', TJSONNull.Create);
    Result.AddPair('connected_at', TJSONNull.Create);
    LRows := GDb.Query('SELECT ' + SqlIso('expires_at') + ' AS ex, ' + SqlIso('refresh_expires_at') + ' AS rex, ' +
      SqlIso('connected_at') + ' AS cat, connected_by AS cby, (refresh_expires_at > now()) AS rok ' +
      'FROM provider_tokens WHERE provider = :p', [PTxt('p', TokenProvider)]);
    try
      if LRows.Count > 0 then
      begin
        Result.RemovePair('connected').Free;
        Result.AddPair('connected', TJSONBool.Create(IsTrueText(VarText(LRows[0]['rok']))));
        Result.RemovePair('expires_at').Free;
        Result.AddPair('expires_at', VarText(LRows[0]['ex']));
        Result.RemovePair('refresh_expires_at').Free;
        Result.AddPair('refresh_expires_at', VarText(LRows[0]['rex']));
        Result.RemovePair('connected_by').Free;
        Result.AddPair('connected_by', VarText(LRows[0]['cby']));
        Result.RemovePair('connected_at').Free;
        Result.AddPair('connected_at', VarText(LRows[0]['cat']));
      end;
    finally
      LRows.Free;
    end;
  except
    Result.Free;
    raise;
  end;
end;

function BlingStartConnect(const AUser: string): string;
var
  LState: string;
begin
  NeedConfigured;
  LState := SecureRandomHex(16);
  GDb.Execute('DELETE FROM provider_oauth_states WHERE created_at < now() - interval ''1 day''');
  GDb.Execute('INSERT INTO provider_oauth_states (state, provider, created_by) VALUES (:s, :p, :u)',
    [PTxt('s', LState), PTxt('p', TokenProvider), PTxt('u', Copy(AUser, 1, 80))]);
  Result := OAuthUrl + '/authorize?response_type=code&client_id=' + TNetEncoding.URL.Encode(ClientId) + '&state=' + LState;
end;

function BlingParseReturn(const AText: string; out ACode, AState: string): Boolean;
var
  LText, LPart, LName, LValue: string;
  LParts: TArray<string>;
  LQ, LEq: Integer;
begin
  ACode := '';
  AState := '';
  LText := Trim(AText);
  LQ := Pos('?', LText);
  if LQ > 0 then
    LText := Copy(LText, LQ + 1, MaxInt);
  LQ := Pos('#', LText);
  if LQ > 0 then
    LText := Copy(LText, 1, LQ - 1);
  LParts := LText.Split(['&']);
  for LPart in LParts do
  begin
    LEq := Pos('=', LPart);
    if LEq < 2 then
      Continue;
    LName := Trim(Copy(LPart, 1, LEq - 1));
    LValue := Trim(TNetEncoding.URL.Decode(Copy(LPart, LEq + 1, MaxInt)));
    if LName = 'code' then
      ACode := LValue
    else if LName = 'state' then
      AState := LValue;
  end;
  Result := ACode <> '';
end;

function BlingFinishConnect(const ACode, AState: string): string;
var
  LRows: TFwkRowSet;
  LJson: TJSONObject;
  LOk: Boolean;
  LMsg: string;
begin
  NeedConfigured;
  if (Length(AState) < 16) or (Length(AState) > 80) then
    raise EAdminHttp.Create(400, 'BLING-STATE',
      Pt('O endere\u00E7o n\u00E3o veio de um pedido de conex\u00E3o desta tela. Comece de novo em "Conectar ao Bling".'));
  { o state vale uma vez so e por 15 minutos }
  LRows := GDb.Query('DELETE FROM provider_oauth_states WHERE state = :s AND provider = :p ' +
    'AND created_at > now() - interval ''15 minutes'' RETURNING created_by', [PTxt('s', AState), PTxt('p', TokenProvider)]);
  try
    if LRows.Count = 0 then
      raise EAdminHttp.Create(400, 'BLING-STATE',
        Pt('Esse pedido de conex\u00E3o venceu ou j\u00E1 foi usado. Comece de novo em "Conectar ao Bling".'));
    Result := VarText(LRows[0]['created_by']);
  finally
    LRows.Free;
  end;
  try
    LJson := TokenRequest('grant_type=authorization_code&code=' + TNetEncoding.URL.Encode(ACode), LOk, LMsg);
  except
    on E: EProviderError do
      raise EAdminHttp.Create(503, 'BLING-UNAVAILABLE', Pt('N\u00E3o foi poss\u00EDvel falar com o Bling agora. Tente de novo.'));
  end;
  try
    if not LOk then
      raise EAdminHttp.Create(422, 'BLING-AUTH',
        Pt('O Bling recusou a autoriza\u00E7\u00E3o (') + LMsg + Pt('). O c\u00F3digo vale poucos segundos: comece de novo e cole o endere\u00E7o logo em seguida.'));
    StoreToken(LJson, Result, False);
  finally
    LJson.Free;
  end;
end;

procedure BlingDisconnect;
begin
  GDb.Execute('DELETE FROM provider_tokens WHERE provider = :p', [PTxt('p', TokenProvider)]);
end;

{ ---- emissao de NFS-e (Etapa 6) ---- }

type
  TBlingTaxGateway = class(TInterfacedObject, ITaxGateway)
  public
    function FindByReference(const AReference: string; out ANote: TTaxNote): Boolean;
    function Emit(const AReq: TTaxRequest): TTaxNote;
    procedure CancelNote(const ANoteId: string);
    function ReadNote(const ANoteId: string; out ANote: TTaxNote): Boolean;
    procedure SendNote(const ANoteId: string; const AAmountCents: Int64);
  end;

var
  GTaxGatewayReal: ITaxGateway;

function BlingTaxGateway: ITaxGateway;
begin
  if GTaxGatewayReal = nil then
    GTaxGatewayReal := TBlingTaxGateway.Create;
  Result := GTaxGatewayReal;
end;

function OnlyDigitsText(const AText: string): string;
var
  C: Char;
begin
  Result := '';
  for C in AText do
    if CharInSet(C, ['0'..'9']) then
      Result := Result + C;
end;

function CentsToDecimal(const ACents: Int64): TJSONNumber;
begin
  Result := TJSONNumber.Create(ACents / 100);
end;

function BlingNfseBody(const AReq: TTaxRequest): TJSONObject;
var
  LContato, LServico: TJSONObject;
  LServicos: TJSONArray;
  LDesc: string;
begin
  Result := TJSONObject.Create;
  LContato := TJSONObject.Create;
  LContato.AddPair('nome', AReq.CustomerName);
  LContato.AddPair('numeroDocumento', OnlyDigitsText(AReq.Document));
  LContato.AddPair('email', AReq.Email);
  LContato.AddPair('telefone', AReq.Phone);
  LContato.AddPair('endereco', AReq.Street);
  LContato.AddPair('numero', AReq.Number);
  LContato.AddPair('complemento', AReq.Complement);
  LContato.AddPair('bairro', AReq.District);
  LContato.AddPair('cidade', AReq.City);
  LContato.AddPair('uf', UpperCase(AReq.State));
  LContato.AddPair('cep', OnlyDigitsText(AReq.Zip));
  Result.AddPair('contato', LContato);
  Result.AddPair('dataEmissao', FormatDateTime('yyyy-mm-dd', AReq.Competence));
  LDesc := IntegrationValue('nfse', 'service_description');
  if LDesc = '' then
    LDesc := AReq.Description;
  LServicos := TJSONArray.Create;
  LServico := TJSONObject.Create;
  LServico.AddPair('codigo', IntegrationValue('nfse', 'service_code'));
  LServico.AddPair('descricao', LDesc);
  LServico.AddPair('valor', CentsToDecimal(AReq.AmountCents));
  LServicos.AddElement(LServico);
  Result.AddPair('servicos', LServicos);
  { a referencia (o pagamento) na nota: assim se acha a nota de cada pagamento }
  Result.AddPair('observacoes', 'Ref. Tramo ' + AReq.Reference);
end;

{ Chamada autenticada, com uma nova tentativa se o token venceu. }
function NfseCall(const AMethod, APath, ABody: string; out AStatus: Integer): string;
var
  LTry: Integer;
  LToken: string;
begin
  Result := '';
  AStatus := 0;
  for LTry := 0 to 1 do
  begin
    LToken := ValidAccessToken(LTry = 1);
    Throttle;
    Result := HttpCall(AMethod, ApiUrl + APath, [
      TNameValuePair.Create('Authorization', 'Bearer ' + LToken),
      TNameValuePair.Create('Accept', 'application/json'),
      TNameValuePair.Create('Content-Type', 'application/json')], ABody, AStatus);
    if (AStatus = 401) and (LTry = 0) then
      Continue;
    Break;
  end;
  if AStatus = 401 then
    raise NotConnected(Pt('O Bling recusou a conex\u00E3o. Conecte de novo.'));
  if AStatus = 429 then
    raise EProviderError.Create(Pt('O Bling pediu para esperar um pouco (muitas chamadas).'));
end;

{ Mensagem de erro do Bling, curta e sem dados do cliente. }
function BlingError(const ABody: string; const AStatus: Integer; const AWhat: string = 'a nota'): string;
var
  LVal: TJSONValue;
  LErr: TJSONValue;
  LFields: TJSONValue;
  I: Integer;
begin
  Result := Pt('O Bling recusou ') + AWhat + ' (HTTP ' + IntToStr(AStatus) + ')';
  LVal := nil;
  try
    LVal := TJSONObject.ParseJSONValue(ABody);
  except
    LVal := nil;
  end;
  try
    if LVal is TJSONObject then
    begin
      LErr := TJSONObject(LVal).GetValue('error');
      if LErr is TJSONObject then
      begin
        Result := Result + ': ' + JStr(TJSONObject(LErr), 'description', JStr(TJSONObject(LErr), 'message'));
        LFields := TJSONObject(LErr).GetValue('fields');
        if LFields is TJSONArray then
          for I := 0 to TJSONArray(LFields).Count - 1 do
            if TJSONArray(LFields).Items[I] is TJSONObject then
              Result := Result + ' | ' + JStr(TJSONObject(TJSONArray(LFields).Items[I]), 'element') + ': ' +
                JStr(TJSONObject(TJSONArray(LFields).Items[I]), 'message');
      end;
    end;
  finally
    LVal.Free;
  end;
  Result := Copy(Result, 1, 290);
end;

{ Le a nota no Bling (numero e links). False se o Bling nao a conhece. }
function ReadBlingNote(const AId: string; out ANote: TTaxNote): Boolean;
var
  LBody: string;
  LStatus: Integer;
  LVal, LData: TJSONValue;
begin
  Result := False;
  LBody := NfseCall('GET', '/nfse/' + TNetEncoding.URL.Encode(AId), '', LStatus);
  if LStatus = 404 then
    Exit;
  if LStatus <> 200 then
    raise EProviderError.Create(BlingError(LBody, LStatus));
  LVal := TJSONObject.ParseJSONValue(LBody);
  try
    if not (LVal is TJSONObject) then
      raise EProviderError.Create(Pt('A resposta do Bling n\u00E3o p\u00F4de ser lida.'));
    LData := TJSONObject(LVal).GetValue('data');
    if not (LData is TJSONObject) then
      raise EProviderError.Create(Pt('A resposta do Bling n\u00E3o p\u00F4de ser lida.'));
    ANote.Id := AId;
    ANote.Number := JStr(TJSONObject(LData), 'numero');
    if (ANote.Number = '') and (TJSONObject(LData).GetValue('numero') is TJSONNumber) then
      ANote.Number := TJSONObject(LData).GetValue('numero').Value;
    ANote.Series := JStr(TJSONObject(LData), 'serie');
    ANote.PdfUrl := JStr(TJSONObject(LData), 'linkPDF', JStr(TJSONObject(LData), 'link'));
    ANote.XmlUrl := JStr(TJSONObject(LData), 'linkXML', JStr(TJSONObject(LData), 'xml'));
    ANote.IssuedAt := RealNowUtc;
    ANote.Held := IntegrationValue('nfse', 'send_to_city') <> 'sim';
    { situacao: 0 pendente, 1 emitida, 2 disponivel para consulta, 3 cancelada (documentacao do Bling; falta conferir com
      uma nota de verdade). Se vier outra coisa, State fica vazio e ninguem muda nada por conta disso. }
    ANote.State := '';
    if TJSONObject(LData).GetValue('situacao') is TJSONNumber then
      case StrToIntDef(TJSONObject(LData).GetValue('situacao').Value, -1) of
        0: ANote.State := 'pending';
        1, 2: ANote.State := 'sent';
        3: ANote.State := 'canceled';
      end;
    if ANote.State = 'sent' then
      ANote.Held := False;
    Result := True;
  finally
    LVal.Free;
  end;
end;

function TBlingTaxGateway.FindByReference(const AReference: string; out ANote: TTaxNote): Boolean;
var
  LId: string;
begin
  { a nota criada guarda o id do Bling na hora (antes de mandar a prefeitura): com ele se acha a nota de novo }
  LId := QueryScalar('SELECT external_id FROM tax_invoices WHERE reference = :r', [PTxt('r', AReference)]);
  Result := False;
  if Trim(LId) = '' then
    Exit;
  Result := ReadBlingNote(LId, ANote) and (ANote.Number <> '');
end;

{ trava do ambiente: em homologacao so ate o valor maximo (padrao R$ 5,00); em producao, so se houver maximo }
procedure CheckMaxValue(const AAmountCents: Int64);
var
  LMax: string;
  LMaxCents: Int64;
begin
  LMax := IntegrationValue('nfse', 'max_cents');
  if (LMax = '') and (IntegrationEnv('nfse') = ENV_HML) then
    LMax := '500';
  LMaxCents := StrToInt64Def(LMax, 0);
  if (LMax <> '') and (AAmountCents > LMaxCents) then
    raise ETaxBlocked.Create(Format(Pt('Nota n\u00E3o emitida: R$ %s passa do m\u00E1ximo deste ambiente (R$ %s).'),
      [FormatFloat('0.00', AAmountCents / 100), FormatFloat('0.00', LMaxCents / 100)]));
end;

function TBlingTaxGateway.ReadNote(const ANoteId: string; out ANote: TTaxNote): Boolean;
begin
  Result := ReadBlingNote(ANoteId, ANote);
end;

procedure TBlingTaxGateway.SendNote(const ANoteId: string; const AAmountCents: Int64);
var
  LResp: string;
  LStatus: Integer;
begin
  CheckMaxValue(AAmountCents);
  LResp := NfseCall('POST', '/nfse/' + TNetEncoding.URL.Encode(ANoteId) + '/enviar', '{}', LStatus);
  if (LStatus < 200) or (LStatus > 299) then
    raise EProviderError.Create(BlingError(LResp, LStatus));
end;

function TBlingTaxGateway.Emit(const AReq: TTaxRequest): TTaxNote;
var
  LId, LText: string;
  LBody: TJSONObject;
  LResp: string;
  LStatus: Integer;
  LVal, LData: TJSONValue;
begin
  CheckMaxValue(AReq.AmountCents);
  if IntegrationValue('nfse', 'service_code') = '' then
    raise ETaxBlocked.Create(Pt('Nota n\u00E3o emitida: falta o c\u00F3digo do servi\u00E7o na integra\u00E7\u00E3o Nota fiscal.'));
  { ja criada antes (a resposta da prefeitura se perdeu)? }
  LId := Trim(QueryScalar('SELECT external_id FROM tax_invoices WHERE reference = :r', [PTxt('r', AReq.Reference)]));
  if LId = '' then
  begin
    LBody := BlingNfseBody(AReq);
    try
      LText := LBody.ToJSON;
    finally
      LBody.Free;
    end;
    LResp := NfseCall('POST', '/nfse', LText, LStatus);
    if (LStatus < 200) or (LStatus > 299) then
      raise EProviderError.Create(BlingError(LResp, LStatus));
    LVal := TJSONObject.ParseJSONValue(LResp);
    try
      LData := nil;
      if LVal is TJSONObject then
        LData := TJSONObject(LVal).GetValue('data');
      if (LData is TJSONObject) and (TJSONObject(LData).GetValue('id') <> nil) then
        LId := TJSONObject(LData).GetValue('id').Value;
    finally
      LVal.Free;
    end;
    if LId = '' then
      raise EProviderError.Create(Pt('O Bling criou a nota mas n\u00E3o devolveu o n\u00FAmero dela; confira no Bling antes de tentar de novo.'));
    { guarda o id na hora: daqui em diante a nota nunca e criada duas vezes }
    GDb.Execute('UPDATE tax_invoices SET external_id = :e WHERE reference = :r', [PTxt('e', LId), PTxt('r', AReq.Reference)]);
  end;
  { so vai para a prefeitura (Receita) se alguem ligar de proposito }
  if IntegrationValue('nfse', 'send_to_city') = 'sim' then
  begin
    LResp := NfseCall('POST', '/nfse/' + TNetEncoding.URL.Encode(LId) + '/enviar', '{}', LStatus);
    if (LStatus < 200) or (LStatus > 299) then
      raise EProviderError.Create(BlingError(LResp, LStatus));
  end;
  if not ReadBlingNote(LId, Result) then
    raise EProviderError.Create(Pt('A nota sumiu do Bling depois de criada; confira no Bling.'));
  if (Result.Number = '') and (IntegrationValue('nfse', 'send_to_city') = 'sim') then
    raise EProviderError.Create(Pt('A nota foi enviada \u00E0 prefeitura e ainda n\u00E3o tem n\u00FAmero; o sistema confere de novo mais tarde.'));
end;

procedure TBlingTaxGateway.CancelNote(const ANoteId: string);
begin
  { o cancelamento pela API ainda nao foi conferido: vira pendencia para uma pessoa cancelar no Bling }
  raise EProviderError.Create(Pt('Cancelamento autom\u00E1tico da NFS-e ainda n\u00E3o ligado: cancele a nota ') + ANoteId +
    Pt(' no Bling.'));
end;

{ ---- pedido de venda de TESTE ----
  So o pedido: POST /pedidos/vendas. Gerar nota (gerar-nfe, gerar-nfce), lancar contas e lancar estoque sao OUTRAS rotas do
  Bling e nenhuma e chamada aqui. O cliente e um contato proprio de teste, sem CPF nem CNPJ: assim ninguem fatura por engano. }

const
  TEST_CONTACT_CODE = 'TRAMO-TESTE';
  TEST_CONTACT_NAME = 'TESTE TRAMO - NAO FATURAR';

function IdOf(const AObj: TJSONObject): string;
begin
  Result := '';
  if (AObj <> nil) and (AObj.GetValue('id') <> nil) and not (AObj.GetValue('id') is TJSONNull) then
    Result := AObj.GetValue('id').Value;
  if StrToInt64Def(Result, 0) <= 0 then
    Result := '';
end;

{ O "data" da resposta. Quem chama libera ARoot. nil se nao veio objeto. }
function DataOf(const ABody: string; out ARoot: TJSONValue): TJSONValue;
begin
  Result := nil;
  ARoot := nil;
  try
    ARoot := TJSONObject.ParseJSONValue(ABody);
  except
    ARoot := nil;
  end;
  if ARoot is TJSONObject then
    Result := TJSONObject(ARoot).GetValue('data');
end;

procedure RaiseRefused(const ABody: string; const AStatus: Integer; const AWhat: string);
begin
  if AStatus = 403 then
    raise EAdminHttp.Create(422, 'BLING-SCOPE', Pt('O aplicativo do Bling n\u00E3o tem permiss\u00E3o para ') + AWhat +
      Pt('. No Bling, abra o aplicativo, acrescente os escopos Contatos e Pedidos de Venda, salve e use Conectar ao Bling de novo.'));
  raise EAdminHttp.Create(422, 'BLING-REFUSED', BlingError(ABody, AStatus, AWhat));
end;

function TestContactId: string;
var
  LBody: string;
  LStatus, I: Integer;
  LRoot, LData: TJSONValue;
  LReq, LItem: TJSONObject;
begin
  Result := '';
  LBody := NfseCall('GET', '/contatos?limite=100&criterio=1&pesquisa=' + TEST_CONTACT_CODE, '', LStatus);
  if LStatus <> 200 then
    RaiseRefused(LBody, LStatus, 'consultar contatos');
  LData := DataOf(LBody, LRoot);
  try
    if LData is TJSONArray then
      for I := 0 to TJSONArray(LData).Count - 1 do
        if TJSONArray(LData).Items[I] is TJSONObject then
        begin
          LItem := TJSONObject(TJSONArray(LData).Items[I]);
          if SameText(Trim(JStr(LItem, 'codigo')), TEST_CONTACT_CODE) and (UpperCase(JStr(LItem, 'situacao', 'A')) = 'A') then
            Exit(IdOf(LItem));
        end;
  finally
    LRoot.Free;
  end;
  LReq := TJSONObject.Create;
  try
    LReq.AddPair('nome', TEST_CONTACT_NAME);
    LReq.AddPair('codigo', TEST_CONTACT_CODE);
    LReq.AddPair('situacao', 'A');
    LReq.AddPair('tipo', 'F');
    LBody := NfseCall('POST', '/contatos', LReq.ToJSON, LStatus);
  finally
    LReq.Free;
  end;
  if (LStatus < 200) or (LStatus > 299) then
    RaiseRefused(LBody, LStatus, 'criar o contato de teste');
  LData := DataOf(LBody, LRoot);
  try
    if LData is TJSONObject then
      Result := IdOf(TJSONObject(LData));
  finally
    LRoot.Free;
  end;
  if Result = '' then
    raise EProviderError.Create(Pt('O Bling n\u00E3o devolveu o contato de teste; tente de novo.'));
end;

function BlingTestOrderJson: TJSONObject;
var
  LText: string;
begin
  Result := BlingStatusJson;
  try
    LText := QueryScalar('SELECT CAST(jsonb_build_object(''id'', id, ''environment'', environment, ''status'', status, ' +
      '''plan_code'', plan_code, ''cycle'', cycle, ''sku'', sku, ''product_name'', product_name, ''amount_cents'', amount_cents, ' +
      '''bling_id'', bling_id, ''number'', number, ''has_invoice'', has_invoice, ''error'', error, ''created_by'', created_by, ' +
      '''created_at'', ' + SqlIso('created_at') + ', ''deleted_at'', ' + SqlIso('deleted_at') + ') AS text) ' +
      'FROM bling_test_orders WHERE environment = :e ORDER BY (status IN (''sending'', ''created'')) DESC, id DESC LIMIT 1',
      [PTxt('e', IntegrationEnv('bling'))]);
    if LText = '' then
      Result.AddPair('order', TJSONNull.Create)
    else
      Result.AddPair('order', TJSONObject.ParseJSONValue(LText));
  except
    Result.Free;
    raise;
  end;
end;

procedure NeedRealBling;
begin
  if not BlingLookupReal then
    raise EAdminHttp.Create(409, 'BLING-SIM', Pt('O Bling est\u00E1 no simulado. Escolha outro ambiente na integra\u00E7\u00E3o Bling e conecte antes de testar o pedido.'));
end;

{ O corpo do pedido de teste: contato proprio, um item com o servico do Bling e o aviso de nao faturar. }
function TestOrderBody(const AContactId, ASku: string; const AProd: TBlingProduct; const ACents: Int64;
  const ANote: string): string;
var
  LToday: string;
  LReq, LItem, LSub: TJSONObject;
  LItems: TJSONArray;
begin
  LToday := QueryScalar('SELECT to_char(now() AT TIME ZONE ''America/Sao_Paulo'', ''YYYY-MM-DD'')', nil);
  LReq := TJSONObject.Create;
  try
    LReq.AddPair('data', LToday);
    LReq.AddPair('dataSaida', LToday);
    LReq.AddPair('dataPrevista', LToday);
    LSub := TJSONObject.Create;
    LSub.AddPair('id', TJSONNumber.Create(StrToInt64(AContactId)));
    LReq.AddPair('contato', LSub);
    LItem := TJSONObject.Create;
    LItem.AddPair('codigo', ASku);
    LItem.AddPair('descricao', AProd.Name);
    LItem.AddPair('unidade', 'UN');
    LItem.AddPair('quantidade', TJSONNumber.Create(1));
    LItem.AddPair('valor', CentsToDecimal(ACents));
    LSub := TJSONObject.Create;
    LSub.AddPair('id', TJSONNumber.Create(StrToInt64(AProd.Id)));
    LItem.AddPair('produto', LSub);
    LItems := TJSONArray.Create;
    LItems.AddElement(LItem);
    LReq.AddPair('itens', LItems);
    LReq.AddPair('observacoes', 'PEDIDO DE TESTE DO TRAMO. NAO FATURAR.' + ANote);
    LReq.AddPair('observacoesInternas', 'PEDIDO DE TESTE DO TRAMO. NAO FATURAR. Pode apagar.');
    Result := LReq.ToJSON;
  finally
    LReq.Free;
  end;
end;

{ Le o pedido recem-criado: o numero e se ha nota ligada a ele. Falha aqui nao desfaz nada. }
procedure CheckTestOrder(const AId: Int64; const ABlingId: string);
var
  LBody, LNumber, LHas: string;
  LStatus: Integer;
  LRoot, LData: TJSONValue;
begin
  try
    LBody := NfseCall('GET', '/pedidos/vendas/' + ABlingId, '', LStatus);
    if LStatus <> 200 then
      Exit;
    LData := DataOf(LBody, LRoot);
    try
      if not (LData is TJSONObject) then
        Exit;
      LNumber := '';
      if (TJSONObject(LData).GetValue('numero') <> nil) and not (TJSONObject(LData).GetValue('numero') is TJSONNull) then
        LNumber := TJSONObject(LData).GetValue('numero').Value;
      LHas := 'false';
      if (TJSONObject(LData).GetValue('notaFiscal') is TJSONObject) and
        (IdOf(TJSONObject(TJSONObject(LData).GetValue('notaFiscal'))) <> '') then
        LHas := 'true';
    finally
      LRoot.Free;
    end;
    GDb.Execute('UPDATE bling_test_orders SET number = :n, has_invoice = CAST(:h AS boolean) WHERE id = CAST(:i AS bigint)',
      [PTxt('n', Copy(LNumber, 1, 40)), PTxt('h', LHas), PNum('i', AId)]);
  except
    on E: EProviderError do
      Exit;
  end;
end;

procedure BlingCreateTestOrder(const APlanCode, ACycle, AUser: string);
var
  LSku, LContact, LText, LResp, LBlingId, LErr: string;
  LProd: TBlingProduct;
  LCents, LRowId: Int64;
  LStatus: Integer;
  LRoot, LData: TJSONValue;
begin
  NeedRealBling;
  if (ACycle <> 'monthly') and (ACycle <> 'annual') then
    raise EAdminHttp.Create(422, 'VAL-CYCLE', Pt('Escolha o ciclo mensal ou anual.'));
  LSku := QueryScalar('SELECT s.sku FROM plan_bling_skus s JOIN plans p ON p.id = s.plan_id WHERE p.code = :c AND s.cycle = :y',
    [PTxt('c', APlanCode), PTxt('y', ACycle)]);
  if LSku = '' then
    raise EAdminHttp.Create(422, 'NO-SKU', Pt('Este plano n\u00E3o tem SKU do Bling neste ciclo. Informe o SKU no cadastro do plano.'));
  { ficou no meio (o servidor caiu): ninguem sabe se o pedido entrou }
  GDb.Execute('UPDATE bling_test_orders SET status = ''unknown'', error = :m WHERE status = ''sending'' ' +
    'AND created_at < now() - interval ''5 minutes''', [PTxt('m', Pt('Sem resposta: confira no Bling se o pedido entrou.'))]);
  if QueryScalar('SELECT 1 FROM bling_test_orders WHERE environment = :e AND status IN (''sending'', ''created'')',
    [PTxt('e', IntegrationEnv('bling'))]) <> '' then
    raise EAdminHttp.Create(409, 'TEST-ORDER-OPEN', Pt('J\u00E1 existe um pedido de teste no Bling. Apague esse antes de criar outro.'));

  LProd := BlingRealCatalog.LookupSku(LSku);
  if not LProd.Found or LProd.Inactive or (StrToInt64Def(LProd.Id, 0) <= 0) then
    raise EAdminHttp.Create(422, 'SKU-NOT-FOUND', Format(Pt('O SKU %s n\u00E3o existe ou est\u00E1 inativo no Bling.'), [LSku]));
  LCents := LProd.PriceCents;
  if LCents <= 0 then
    LCents := 100;
  LContact := TestContactId;
  LText := TestOrderBody(LContact, LSku, LProd, LCents, '');

  { a linha nasce antes da chamada: dois cliques param no indice unico }
  LRowId := StrToInt64Def(QueryScalar('INSERT INTO bling_test_orders (environment, status, plan_code, cycle, sku, product_name, amount_cents, created_by) ' +
    'VALUES (:e, ''sending'', :p, :c, :s, :n, CAST(:a AS bigint), :u) ON CONFLICT DO NOTHING RETURNING id', [PTxt('e', IntegrationEnv('bling')), PTxt('p', APlanCode),
    PTxt('c', ACycle), PTxt('s', LSku), PTxt('n', Copy(LProd.Name, 1, 200)), PNum('a', LCents), PTxt('u', Copy(AUser, 1, 80))]), 0);
  if LRowId = 0 then
    raise EAdminHttp.Create(409, 'TEST-ORDER-OPEN', Pt('J\u00E1 existe um pedido de teste no Bling. Apague esse antes de criar outro.'));

  LBlingId := '';
  LErr := Pt('O Bling n\u00E3o confirmou o pedido: confira no Bling se ele entrou antes de criar outro.');
  LStatus := 0;
  LResp := '';
  try
    LResp := NfseCall('POST', '/pedidos/vendas', LText, LStatus);
  except
    on E: EBlingNotConnected do
    begin
      GDb.Execute('UPDATE bling_test_orders SET status = ''failed'', error = :m WHERE id = CAST(:i AS bigint)', [PTxt('m', Copy(E.Message, 1, 290)), PNum('i', LRowId)]);
      raise;
    end;
    on E: Exception do
      LStatus := 0;     { sem resposta: nao se sabe se entrou }
  end;
  if (LStatus >= 200) and (LStatus <= 299) then
  begin
    LData := DataOf(LResp, LRoot);
    try
      if LData is TJSONObject then
        LBlingId := IdOf(TJSONObject(LData));
    finally
      LRoot.Free;
    end;
  end;
  if (LStatus >= 400) and (LStatus <= 499) then
  begin
    GDb.Execute('UPDATE bling_test_orders SET status = ''failed'', error = :m WHERE id = CAST(:i AS bigint)',
      [PTxt('m', BlingError(LResp, LStatus, 'criar o pedido')), PNum('i', LRowId)]);
    RaiseRefused(LResp, LStatus, 'criar o pedido');
  end;
  if LBlingId = '' then
  begin
    GDb.Execute('UPDATE bling_test_orders SET status = ''unknown'', error = :m WHERE id = CAST(:i AS bigint)', [PTxt('m', LErr), PNum('i', LRowId)]);
    raise EAdminHttp.Create(503, 'BLING-UNKNOWN', LErr);
  end;
  GDb.Execute('UPDATE bling_test_orders SET status = ''created'', bling_id = :b WHERE id = CAST(:i AS bigint)', [PTxt('b', LBlingId), PNum('i', LRowId)]);
  CheckTestOrder(LRowId, LBlingId);
end;

procedure BlingDeleteTestOrder(const AId: Int64; const AUser: string);
var
  LBlingId, LResp: string;
  LStatus: Integer;
begin
  NeedRealBling;
  { so apaga o pedido que este painel criou neste ambiente: o id do Bling vem do banco, nunca de quem chama }
  LBlingId := QueryScalar('SELECT bling_id FROM bling_test_orders WHERE id = CAST(:i AS bigint) AND environment = :e AND status = ''created''',
    [PNum('i', AId), PTxt('e', IntegrationEnv('bling'))]);
  if LBlingId = '' then
    raise EAdminHttp.Create(404, 'TEST-ORDER-NOT-FOUND', Pt('Esse pedido de teste n\u00E3o existe ou j\u00E1 foi apagado.'));
  LResp := NfseCall('DELETE', '/pedidos/vendas/' + LBlingId, '', LStatus);
  if (LStatus <> 404) and ((LStatus < 200) or (LStatus > 299)) then
    RaiseRefused(LResp, LStatus, 'apagar o pedido');
  GDb.Execute('UPDATE bling_test_orders SET status = ''deleted'', deleted_by = :u, deleted_at = now() WHERE id = CAST(:i AS bigint)',
    [PTxt('u', Copy(AUser, 1, 80)), PNum('i', AId)]);
end;

{ ---- pedido de teste a cada pagamento (so homologacao) ---- }

function PaymentOrderWanted: Boolean;
begin
  Result := (not IntegrationProductionAllowed) and (IntegrationEnv('bling') = ENV_HML) and
    (IntegrationValue('bling', 'order_on_payment') <> 'nao');
end;

procedure BlingQueuePaymentOrder(const ATx: IFwkTransaction; const AInvoiceId: Int64; const ANow: TDateTime);
begin
  if not PaymentOrderWanted then
    Exit;
  GDb.Execute('INSERT INTO bling_payment_orders (invoice_id, created_at) VALUES (CAST(:i AS bigint), ' +
    'CAST(:n AS timestamptz)) ON CONFLICT (invoice_id) DO NOTHING', [PNum('i', AInvoiceId), PTxt('n', IsoUtcMs(ANow))], ATx);
end;

procedure SetPaymentOrder(const AInvoiceId: Int64; const AStatus, AError: string);
begin
  GDb.Execute('UPDATE bling_payment_orders SET status = :s, error = :e, next_attempt_at = NULL WHERE invoice_id = CAST(:i AS bigint)',
    [PTxt('s', AStatus), PTxt('e', Copy(AError, 1, 290)), PNum('i', AInvoiceId)]);
end;

{ Nada foi mandado ao Bling: volta para a fila. Depois de muitas tentativas, desiste e mostra o motivo. }
procedure RetryPaymentOrder(const AInvoiceId: Int64; const AError: string; const ANow: TDateTime);
begin
  GDb.Execute('UPDATE bling_payment_orders SET status = CASE WHEN attempts >= 20 THEN ''failed'' ELSE ''pending'' END, ' +
    'attempts = attempts + 1, error = :e, next_attempt_at = CAST(:n AS timestamptz) WHERE invoice_id = CAST(:i AS bigint)',
    [PTxt('e', Copy(AError, 1, 290)), PTxt('n', IsoUtcMs(IncMinute(ANow, 5))), PNum('i', AInvoiceId)]);
end;

function SendPaymentOrder(const AInvoiceId, APlanId, ACents: Int64; const ACycle, ARef: string; const ANow: TDateTime): Boolean;
var
  LSku, LText, LResp, LBlingId, LNumber: string;
  LProd: TBlingProduct;
  LStatus: Integer;
  LRoot, LData: TJSONValue;
begin
  Result := False;
  LSku := QueryScalar('SELECT sku FROM plan_bling_skus WHERE plan_id = CAST(:p AS bigint) AND cycle = :y',
    [PNum('p', APlanId), PTxt('y', ACycle)]);
  if LSku = '' then
  begin
    SetPaymentOrder(AInvoiceId, 'failed', Pt('O plano n\u00E3o tem SKU do Bling neste ciclo. Informe o SKU no cadastro do plano.'));
    Exit;
  end;
  LProd := BlingRealCatalog.LookupSku(LSku);
  if not LProd.Found or LProd.Inactive or (StrToInt64Def(LProd.Id, 0) <= 0) then
  begin
    SetPaymentOrder(AInvoiceId, 'failed', Format(Pt('O SKU %s n\u00E3o existe ou est\u00E1 inativo no Bling.'), [LSku]));
    Exit;
  end;
  LText := TestOrderBody(TestContactId, LSku, LProd, ACents, ' Cobranca ' + ARef + '.');

  { marca antes de mandar: se o servidor cair no meio, o pedido nao e repetido sozinho }
  SetPaymentOrder(AInvoiceId, 'sending', '');
  LStatus := 0;
  LResp := '';
  try
    LResp := NfseCall('POST', '/pedidos/vendas', LText, LStatus);
  except
    on E: EBlingNotConnected do
      raise;
    on E: Exception do
      LStatus := 0;     { sem resposta: nao se sabe se entrou }
  end;
  LBlingId := '';
  if (LStatus >= 200) and (LStatus <= 299) then
  begin
    LData := DataOf(LResp, LRoot);
    try
      if LData is TJSONObject then
        LBlingId := IdOf(TJSONObject(LData));
    finally
      LRoot.Free;
    end;
  end;
  if (LStatus = 403) or (LStatus = 429) then
  begin
    RetryPaymentOrder(AInvoiceId, BlingError(LResp, LStatus, 'criar o pedido') +
      Pt('. Confira os escopos Contatos e Pedidos de Venda no aplicativo do Bling.'), ANow);
    Exit;
  end;
  if (LStatus >= 400) and (LStatus <= 499) then
  begin
    SetPaymentOrder(AInvoiceId, 'failed', BlingError(LResp, LStatus, 'criar o pedido'));
    Exit;
  end;
  if LBlingId = '' then
  begin
    SetPaymentOrder(AInvoiceId, 'unknown', Pt('O Bling n\u00E3o confirmou o pedido: confira no Bling se ele entrou.'));
    Exit;
  end;

  { o numero do pedido no Bling; falha aqui nao desfaz nada }
  LNumber := '';
  try
    LResp := NfseCall('GET', '/pedidos/vendas/' + LBlingId, '', LStatus);
    if LStatus = 200 then
    begin
      LData := DataOf(LResp, LRoot);
      try
        if (LData is TJSONObject) and (TJSONObject(LData).GetValue('numero') <> nil) and
          not (TJSONObject(LData).GetValue('numero') is TJSONNull) then
          LNumber := TJSONObject(LData).GetValue('numero').Value;
      finally
        LRoot.Free;
      end;
    end;
  except
    on E: EProviderError do
      LNumber := '';
  end;
  GDb.Execute('UPDATE bling_payment_orders SET status = ''created'', bling_id = :b, number = :m, error = '''', ' +
    'attempts = attempts + 1 WHERE invoice_id = CAST(:i AS bigint)', [PTxt('b', LBlingId), PTxt('m', Copy(LNumber, 1, 40)), PNum('i', AInvoiceId)]);
  Result := True;
end;

function BlingSendPaymentOrders(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LInvoiceId: Int64;
begin
  Result := 0;
  { o agendador roda um por vez: o que ficou "indo" e de uma rodada interrompida }
  GDb.Execute('UPDATE bling_payment_orders SET status = ''unknown'', error = :m WHERE status = ''sending''',
    [PTxt('m', Pt('Sem resposta: confira no Bling se o pedido entrou.'))]);
  if not PaymentOrderWanted then
    Exit;
  LRows := GDb.Query('SELECT o.invoice_id, CAST(i.public_id AS text) AS ref, i.paid_cents, s.cycle, s.plan_id ' +
    'FROM bling_payment_orders o JOIN invoices i ON i.id = o.invoice_id JOIN subscriptions s ON s.id = i.subscription_id ' +
    'WHERE o.status = ''pending'' AND (o.next_attempt_at IS NULL OR o.next_attempt_at <= CAST(:n AS timestamptz)) ' +
    'ORDER BY o.invoice_id LIMIT 20', [PTxt('n', IsoUtcMs(ANow))]);
  try
    for LRow in LRows do
    begin
      LInvoiceId := Int64(LRow['invoice_id']);
      try
        if SendPaymentOrder(LInvoiceId, Int64(LRow['plan_id']), Int64(LRow['paid_cents']), VarText(LRow['cycle']),
          VarText(LRow['ref']), ANow) then
          Inc(Result);
      except
        { so chega aqui o que falhou sem mandar o pedido (sem conexao, consulta do SKU ou do contato) }
        on E: Exception do
          RetryPaymentOrder(LInvoiceId, E.Message, ANow);
      end;
    end;
  finally
    LRows.Free;
  end;
end;

initialization
  GLock := TCriticalSection.Create;
  GTokenLock := TCriticalSection.Create;

finalization
  GCatalog := nil;
  GTokenLock.Free;
  GLock.Free;

end.
