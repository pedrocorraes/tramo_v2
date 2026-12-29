unit TramoS3U;

// Cliente minimo de armazenamento compativel com S3 (Cloudflare R2, Backblaze B2 e outros): gravar, ler, conferir, apagar e
// listar, com assinatura AWS Signature V4 e endereco no estilo "caminho" (endpoint/bucket/chave). Os objetos sao pequenos
// (ate 25 MB, o maior limite dos anexos), por isso vao em um pedido so.

interface

uses
  System.SysUtils,
  System.Classes,
  System.Generics.Collections;

type
  EStorageRemote = class(Exception);

  TS3Config = record
    Endpoint: string;  // https://<conta>.r2.cloudflarestorage.com, https://s3.<regiao>.backblazeb2.com
    Region: string;    // R2: auto
    Bucket: string;
    Prefix: string;    // '' ou termina em '/'
    KeyId: string;
    Secret: string;
    function Valid: Boolean;
  end;

{ Grava (sobrescreve: quem chama confere antes). }
procedure S3Put(const ACfg: TS3Config; const AKey: string; const ABytes: TBytes);
{ False se nao existe. Grava o conteudo em AStream. }
function S3Get(const ACfg: TS3Config; const AKey: string; const AStream: TStream): Boolean;
{ Tamanho do objeto, ou -1 se nao existe. }
function S3Size(const ACfg: TS3Config; const AKey: string): Int64;
procedure S3Delete(const ACfg: TS3Config; const AKey: string);
{ Chave (sem o prefixo configurado) -> tamanho, de tudo o que comeca por AKeyPrefix. }
procedure S3List(const ACfg: TS3Config; const AKeyPrefix: string; const AInto: TDictionary<string, Int64>);

implementation

uses
  System.DateUtils,
  System.Hash,
  System.Net.HttpClient,
  System.Net.URLClient;

const
  EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function TS3Config.Valid: Boolean;
begin
  Result := (Endpoint <> '') and (Bucket <> '') and (KeyId <> '') and (Secret <> '');
end;

{ Codificacao da RFC 3986 (a do AWS); com AKeepSlash a barra fica. }
function Encode(const AText: string; const AKeepSlash: Boolean): string;
var
  B: Byte;
begin
  Result := '';
  for B in TEncoding.UTF8.GetBytes(AText) do
    if (B in [Ord('A')..Ord('Z'), Ord('a')..Ord('z'), Ord('0')..Ord('9'), Ord('-'), Ord('_'), Ord('.'), Ord('~')]) or
      (AKeepSlash and (B = Ord('/'))) then
      Result := Result + Char(B)
    else
      Result := Result + '%' + IntToHex(B, 2);
end;

function Sha256OfBytes(const ABytes: TBytes): string;
var
  LHash: THashSHA2;
begin
  if Length(ABytes) = 0 then
    Exit(EMPTY_SHA256);
  LHash := THashSHA2.Create;
  LHash.Update(ABytes);
  Result := LHash.HashAsString;
end;

// Um pedido assinado. AObjectKey = chave completa (com o prefixo) ou '' para o bucket. AQuery ja codificada e em ordem.
function Send(const ACfg: TS3Config; const AMethod, AObjectKey, AQuery: string; const ABody: TBytes;
  const AResponse: TStream; out ALength: Int64): Integer;
var
  LUrl, LHost, LPath, LNowText, LDay, LBodyHash, LCanonical, LScope, LToSign, LSignature: string;
  LKey: TBytes;
  LClient: THTTPClient;
  LRequest: IHTTPRequest;
  LStream: TBytesStream;
  LResp: IHTTPResponse;
  LUri: TURI;
  LNow: TDateTime;
begin
  ALength := 0;
  LUrl := ACfg.Endpoint;
  while LUrl.EndsWith('/') do
    Delete(LUrl, Length(LUrl), 1);
  LUri := TURI.Create(LUrl);
  LHost := LUri.Host;
  if ((SameText(LUri.Scheme, 'https')) and (LUri.Port <> 443) and (LUri.Port > 0)) or
    ((SameText(LUri.Scheme, 'http')) and (LUri.Port <> 80) and (LUri.Port > 0)) then
    LHost := LHost + ':' + IntToStr(LUri.Port);
  LPath := '/' + Encode(ACfg.Bucket, False);
  if AObjectKey <> '' then
    LPath := LPath + '/' + Encode(AObjectKey, True);

  LNow := TTimeZone.Local.ToUniversalTime(Now);
  LNowText := FormatDateTime('yyyymmdd"T"hhnnss"Z"', LNow);
  LDay := FormatDateTime('yyyymmdd', LNow);
  LBodyHash := Sha256OfBytes(ABody);
  LCanonical := AMethod + #10 + LPath + #10 + AQuery + #10 +
    'host:' + LHost + #10 + 'x-amz-content-sha256:' + LBodyHash + #10 + 'x-amz-date:' + LNowText + #10 + #10 +
    'host;x-amz-content-sha256;x-amz-date' + #10 + LBodyHash;
  LScope := LDay + '/' + ACfg.Region + '/s3/aws4_request';
  LToSign := 'AWS4-HMAC-SHA256' + #10 + LNowText + #10 + LScope + #10 + THashSHA2.GetHashString(LCanonical);
  LKey := THashSHA2.GetHMACAsBytes(LDay, TEncoding.UTF8.GetBytes('AWS4' + ACfg.Secret));
  LKey := THashSHA2.GetHMACAsBytes(ACfg.Region, LKey);
  LKey := THashSHA2.GetHMACAsBytes('s3', LKey);
  LKey := THashSHA2.GetHMACAsBytes('aws4_request', LKey);
  LSignature := THash.DigestAsString(THashSHA2.GetHMACAsBytes(LToSign, LKey));

  LUrl := LUrl + LPath;
  if AQuery <> '' then
    LUrl := LUrl + '?' + AQuery;
  LClient := THTTPClient.Create;
  LStream := nil;
  try
    LClient.ConnectionTimeout := 10000;
    LClient.ResponseTimeout := 120000;
    LClient.HandleRedirects := False;
    LRequest := LClient.GetRequest(AMethod, LUrl);
    LRequest.SetHeaderValue('x-amz-date', LNowText);
    LRequest.SetHeaderValue('x-amz-content-sha256', LBodyHash);
    LRequest.SetHeaderValue('Authorization', 'AWS4-HMAC-SHA256 Credential=' + ACfg.KeyId + '/' + LScope +
      ', SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=' + LSignature);
    if AMethod = 'PUT' then
    begin
      LStream := TBytesStream.Create(ABody);
      LRequest.SourceStream := LStream;
    end;
    try
      LResp := LClient.Execute(LRequest, AResponse);
    except
      on E: Exception do
        { a mensagem pode trazer o endereco; nunca traz a chave }
        raise EStorageRemote.Create('sem resposta do armazenamento externo');
    end;
    Result := LResp.StatusCode;
    ALength := StrToInt64Def(Trim(LResp.HeaderValue['Content-Length']), 0);
  finally
    LStream.Free;
    LClient.Free;
  end;
end;

procedure Refused(const AStatus: Integer);
begin
  if (AStatus = 401) or (AStatus = 403) then
    raise EStorageRemote.Create('o armazenamento externo recusou a chave de acesso');
  if AStatus = 404 then
    raise EStorageRemote.Create('o bucket nao existe no armazenamento externo');
  raise EStorageRemote.Create('o armazenamento externo respondeu com erro ' + IntToStr(AStatus));
end;

procedure S3Put(const ACfg: TS3Config; const AKey: string; const ABytes: TBytes);
var
  LStatus: Integer;
  LLength: Int64;
  LResponse: TMemoryStream;
begin
  LResponse := TMemoryStream.Create;
  try
    LStatus := Send(ACfg, 'PUT', ACfg.Prefix + AKey, '', ABytes, LResponse, LLength);
    if LStatus <> 200 then
      Refused(LStatus);
  finally
    LResponse.Free;
  end;
end;

function S3Get(const ACfg: TS3Config; const AKey: string; const AStream: TStream): Boolean;
var
  LStatus: Integer;
  LLength: Int64;
begin
  AStream.Size := 0;
  LStatus := Send(ACfg, 'GET', ACfg.Prefix + AKey, '', nil, AStream, LLength);
  if LStatus = 404 then
  begin
    AStream.Size := 0;
    Exit(False);
  end;
  if LStatus <> 200 then
    Refused(LStatus);
  AStream.Position := 0;
  Result := True;
end;

function S3Size(const ACfg: TS3Config; const AKey: string): Int64;
var
  LStatus: Integer;
begin
  LStatus := Send(ACfg, 'HEAD', ACfg.Prefix + AKey, '', nil, nil, Result);
  if LStatus = 404 then
    Exit(-1);
  if LStatus <> 200 then
    Refused(LStatus);
end;

procedure S3Delete(const ACfg: TS3Config; const AKey: string);
var
  LStatus: Integer;
  LLength: Int64;
  LResponse: TMemoryStream;
begin
  LResponse := TMemoryStream.Create;
  try
    LStatus := Send(ACfg, 'DELETE', ACfg.Prefix + AKey, '', nil, LResponse, LLength);
    if (LStatus <> 200) and (LStatus <> 204) and (LStatus <> 404) then
      Refused(LStatus);
  finally
    LResponse.Free;
  end;
end;

function XmlText(const AXml, ATag: string; var AFrom: Integer): string;
var
  LStart, LEnd: Integer;
begin
  Result := '';
  LStart := Pos('<' + ATag + '>', AXml, AFrom);
  if LStart = 0 then
  begin
    AFrom := 0;
    Exit;
  end;
  Inc(LStart, Length(ATag) + 2);
  LEnd := Pos('</' + ATag + '>', AXml, LStart);
  if LEnd = 0 then
  begin
    AFrom := 0;
    Exit;
  end;
  Result := Copy(AXml, LStart, LEnd - LStart);
  AFrom := LEnd + Length(ATag) + 3;
  Result := Result.Replace('&lt;', '<').Replace('&gt;', '>').Replace('&quot;', '"').Replace('&apos;', '''').Replace('&amp;', '&');
end;

procedure S3List(const ACfg: TS3Config; const AKeyPrefix: string; const AInto: TDictionary<string, Int64>);
var
  LToken, LQuery, LXml, LBlock, LKey, LTruncated: string;
  LStatus, LPos, LInner: Integer;
  LLength: Int64;
  LResponse: TStringStream;
begin
  LToken := '';
  repeat
    { parametros em ordem alfabetica: a assinatura exige }
    LQuery := '';
    if LToken <> '' then
      LQuery := 'continuation-token=' + Encode(LToken, False) + '&';
    LQuery := LQuery + 'list-type=2&prefix=' + Encode(ACfg.Prefix + AKeyPrefix, False);
    LResponse := TStringStream.Create('', TEncoding.UTF8);
    try
      LStatus := Send(ACfg, 'GET', '', LQuery, nil, LResponse, LLength);
      if LStatus <> 200 then
        Refused(LStatus);
      LXml := LResponse.DataString;
    finally
      LResponse.Free;
    end;
    LPos := 1;
    repeat
      LBlock := XmlText(LXml, 'Contents', LPos);
      if LPos = 0 then
        Break;
      LInner := 1;
      LKey := XmlText(LBlock, 'Key', LInner);
      LInner := 1;
      if LKey.StartsWith(ACfg.Prefix) then
        AInto.AddOrSetValue(Copy(LKey, Length(ACfg.Prefix) + 1, MaxInt), StrToInt64Def(XmlText(LBlock, 'Size', LInner), 0));
    until False;
    LInner := 1;
    LTruncated := XmlText(LXml, 'IsTruncated', LInner);
    LInner := 1;
    LToken := XmlText(LXml, 'NextContinuationToken', LInner);
  until (not SameText(LTruncated, 'true')) or (LToken = '');
end;

end.
