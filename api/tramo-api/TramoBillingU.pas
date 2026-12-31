unit TramoBillingU;

// Cobranca (Etapa 4): o que a tramo-api precisa para falar com a plataforma de cobranca (tramo-admin) nos dois sentidos.
//
//  - RECEBER a licenca: a tramo-admin chama POST /api/v1/integration/license, assinada. Cabecalhos X-App-Key, X-Timestamp
//    (segundos Unix, UTC) e X-Signature = HMAC-SHA256(segredo, timestamp + "." + corpo_bruto) em hexadecimal minusculo.
//    VerifyLicenseWebhook confere tudo e responde sempre a MESMA coisa a quem erra (401): quem chama nao descobre qual
//    parte falhou. O segredo anterior (license_secret_previous) tambem vale, para trocar o segredo sem parar a entrega.
//  - CHAMAR a tramo-admin: cadastro do escritorio e link de gestao do Socio, assinados com o outro par (admin_*). O
//    navegador nunca ve nenhuma chave: so a API fala com a tramo-admin.
//
// Chaves em config/default.ini, secao [billing]; os segredos so entram por variavel de ambiente (APP_BILLING__...).

interface

uses
  System.SysUtils;

type
  TAdminReply = record
    Status: Integer;   // 0 = sem resposta (rede, tempo esgotado)
    Body: string;
  end;

{ HMAC-SHA256 em hexadecimal minusculo (a chave e o texto em UTF-8). }
function HmacSha256Hex(const ASecret, APayload: string): string;

{ Comparacao em tempo constante (nao revela, pelo tempo, onde dois textos comecam a diferir). }
function SameSecret(const A, B: string): Boolean;

{ Segundos Unix do relogio de verdade (UTC). }
function UnixNowUtc: Int64;

{ Confere a chamada que a tramo-admin faz ao Tramo. 503 INTEGRATION-OFF sem chave configurada; 401 INTEGRATION-AUTH
  (sempre a mesma resposta) se a chave, o horario (janela de 5 minutos) ou a assinatura nao baterem. }
procedure VerifyLicenseWebhook(const AAppKey, ATimestamp, ASignature, ABody: string);

{ A tramo-admin esta configurada neste ambiente (endereco, chave e segredo)? }
function AdminConfigured: Boolean;

{ POST assinado na tramo-admin (APath comeca em "/", ex.: "/clientes"). Nunca levanta por falha de rede ou de HTTP:
  devolve Status = 0 (sem resposta) ou o status recebido. }
function AdminPost(const APath, ABody: string): TAdminReply;

{ Avisa a cobranca do nome novo do escritorio, sem segurar quem salvou e sem falhar se ela estiver fora do ar (a busca de
  uso, de hora em hora, acerta depois). }
procedure NotifyOfficeName(const AOfficeId, AName: string);

implementation

uses
  System.Classes,
  System.DateUtils,
  System.Hash,
  System.JSON,
  System.Math,
  IdHTTP,
  TramoGlobalsU,
  TramoUtilU;

const
  WINDOW_SECONDS = 300;

function HmacSha256Hex(const ASecret, APayload: string): string;
begin
  Result := THashSHA2.GetHMAC(APayload, ASecret);
end;

function SameSecret(const A, B: string): Boolean;
var
  LA, LB: TBytes;
  I, LDiff: Integer;
begin
  LA := TEncoding.UTF8.GetBytes(A);
  LB := TEncoding.UTF8.GetBytes(B);
  LDiff := Length(LA) xor Length(LB);
  for I := 0 to Min(Length(LA), Length(LB)) - 1 do
    LDiff := LDiff or (LA[I] xor LB[I]);
  Result := LDiff = 0;
end;

function UnixNowUtc: Int64;
begin
  Result := DateTimeToUnix(TTimeZone.Local.ToUniversalTime(Now), True);
end;

procedure AuthFail;
begin
  raise ETramoHttp.Create(401, 'INTEGRATION-AUTH', Pt('Autentica\u00e7\u00e3o da integra\u00e7\u00e3o inv\u00e1lida.'));
end;

procedure VerifyLicenseWebhook(const AAppKey, ATimestamp, ASignature, ABody: string);
var
  LKey, LSecret, LPrevious, LPayload: string;
  LTs: Int64;
  LOk: Boolean;
begin
  LKey := Trim(GCfg.Get('billing.license_app_key', ''));
  LSecret := GCfg.Get('billing.license_secret', '');
  if (LKey = '') or (LSecret = '') then
    raise ETramoHttp.Create(503, 'INTEGRATION-OFF',
      Pt('A integra\u00e7\u00e3o de licen\u00e7as n\u00e3o est\u00e1 configurada neste ambiente.'));
  LPrevious := GCfg.Get('billing.license_secret_previous', '');

  if not SameSecret(AAppKey, LKey) then
    AuthFail;
  if (ATimestamp = '') or (Length(ATimestamp) > 12) or (Length(ASignature) <> 64) then
    AuthFail;
  LTs := StrToInt64Def(ATimestamp, -1);
  if LTs < 0 then
    AuthFail;
  if Abs(UnixNowUtc - LTs) > WINDOW_SECONDS then
    AuthFail;

  LPayload := ATimestamp + '.' + ABody;
  LOk := SameSecret(ASignature, HmacSha256Hex(LSecret, LPayload));
  if (not LOk) and (LPrevious <> '') then
    LOk := SameSecret(ASignature, HmacSha256Hex(LPrevious, LPayload));
  if not LOk then
    AuthFail;
end;

function AdminConfigured: Boolean;
begin
  Result := (Trim(GCfg.Get('billing.admin_url', '')) <> '') and (Trim(GCfg.Get('billing.admin_app_key', '')) <> '')
    and (GCfg.Get('billing.admin_secret', '') <> '');
end;

function AdminPost(const APath, ABody: string): TAdminReply;
var
  LHttp: TIdHTTP;
  LReq: TStringStream;
  LResp: TMemoryStream;
  LBytes: TBytes;
  LStamp, LUrl: string;
  LTimeout: Integer;
begin
  Result.Status := 0;
  Result.Body := '';
  LUrl := Trim(GCfg.Get('billing.admin_url', ''));
  while (LUrl <> '') and (LUrl[Length(LUrl)] = '/') do
    Delete(LUrl, Length(LUrl), 1);
  LUrl := LUrl + APath;
  LTimeout := StrToIntDef(GCfg.Get('billing.admin_timeout_s', '10'), 10);
  if (LTimeout < 1) or (LTimeout > 60) then
    LTimeout := 10;
  LStamp := IntToStr(UnixNowUtc);

  LHttp := TIdHTTP.Create(nil);
  LReq := TStringStream.Create(ABody, TEncoding.UTF8, False);
  LResp := TMemoryStream.Create;
  try
    LHttp.ConnectTimeout := LTimeout * 1000;
    LHttp.ReadTimeout := LTimeout * 1000;
    LHttp.HandleRedirects := False;
    { 4xx e 5xx nao levantam excecao: o chamador decide pelo status e le o corpo de erro }
    LHttp.HTTPOptions := LHttp.HTTPOptions + [hoNoProtocolErrorException, hoWantProtocolErrorContent];
    LHttp.Request.ContentType := 'application/json';
    LHttp.Request.CharSet := 'utf-8';
    LHttp.Request.CustomHeaders.Values['X-App-Key'] := Trim(GCfg.Get('billing.admin_app_key', ''));
    LHttp.Request.CustomHeaders.Values['X-Timestamp'] := LStamp;
    LHttp.Request.CustomHeaders.Values['X-Signature'] := HmacSha256Hex(GCfg.Get('billing.admin_secret', ''), LStamp + '.' + ABody);
    try
      LHttp.Post(LUrl, LReq, LResp);
      Result.Status := LHttp.ResponseCode;
      if LResp.Size > 0 then
      begin
        SetLength(LBytes, LResp.Size);
        LResp.Position := 0;
        LResp.ReadBuffer(LBytes[0], LResp.Size);
        Result.Body := TEncoding.UTF8.GetString(LBytes);
      end;
    except
      on Exception do
        Result.Status := 0;
    end;
  finally
    LResp.Free;
    LReq.Free;
    LHttp.Free;
  end;
end;

procedure NotifyOfficeName(const AOfficeId, AName: string);
var
  LBody: TJSONObject;
  LText: string;
begin
  if (AOfficeId = '') or (Trim(AName) = '') or not AdminConfigured then
    Exit;
  LBody := TJSONObject.Create;
  try
    LBody.AddPair('tramo_office_id', AOfficeId);
    LBody.AddPair('office_name', Trim(AName));
    LText := LBody.ToJSON;
  finally
    LBody.Free;
  end;
  TThread.CreateAnonymousThread(
    procedure
    begin
      AdminPost('/clientes/nome', LText);
    end).Start;
end;

end.
