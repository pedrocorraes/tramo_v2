unit AdminUtilU;

// Utilitarios sem estado do tramo-admin. Fonte somente ASCII (mesma regra da API: tools\check-ascii.cjs); acento em
// mensagem vai por Pt() com a sequencia barra-u-4-digitos-hexa (ou, em atributo, por caractere #$00E9).

interface

uses
  System.SysUtils,
  System.JSON;

const
  ADMIN_VERSION = '1.0.0';

type
  { Erro de regra ou de entrada: vira a resposta HTTP com o status e o codigo dados. }
  EAdminHttp = class(Exception)
  private
    FStatus: Integer;
    FCode: string;
  public
    constructor Create(const AStatus: Integer; const ACode, AMessage: string);
    property Status: Integer read FStatus;
    property Code: string read FCode;
  end;

{ Converte \uXXXX em caractere (mensagem com acento num fonte ASCII; a mesma Pt da tramo-api). }
function Pt(const AText: string): string;

{ Agora, em ms UTC desde 1970. }
function NowUtcMs: Int64;

{ N bytes aleatorios de fonte criptografica (/dev/urandom no Linux; no Windows so para desenvolvimento). }
function SecureRandomHex(const ABytes: Integer): string;

function Sha256Hex(const AText: string): string;

{ HMAC-SHA256 em hexadecimal minusculo (texto em UTF-8). Assinatura da integracao: HmacSha256Hex(segredo, timestamp + '.' + corpo). }
function HmacSha256Hex(const AKey, AData: string): string;

{ Comparacao de texto em tempo constante (tokens). }
function SameSecret(const A, B: string): Boolean;

{ Leitura de campos de um objeto JSON sem excecao. JVal devolve nil se o campo faltar (TJSONNull se vier null). }
function JVal(const AObj: TJSONObject; const AName: string): TJSONValue;
function JStr(const AObj: TJSONObject; const AName: string; const ADefault: string = ''): string;
function JHas(const AObj: TJSONObject; const AName: string): Boolean;
function JIsNull(const AVal: TJSONValue): Boolean;

{ Inteiro de um valor JSON: so numero inteiro (nada de "12", 1.5 ou true). }
function JIntOf(const AVal: TJSONValue; out AInt: Int64): Boolean;

{ So os digitos. }
function OnlyDigits(const AText: string): string;

{ CNPJ com os dois digitos verificadores certos (aceita com ou sem mascara; recusa 00000000000000 e iguais). }
function IsValidCnpj(const AText: string): Boolean;
{ 12345678000195 -> 12.345.678/0001-95 }
function FormatCnpj(const AText: string): string;
{ CPF com os dois digitos verificadores certos (com ou sem mascara; recusa 11111111111 e iguais). }
function IsValidCpf(const AText: string): Boolean;
{ CPF ou CNPJ valido. }
function IsValidDocument(const AText: string): Boolean;

{ UUID em texto, com os 36 caracteres e os hifens no lugar (minusculo na saida de NormalizeUuid; '' se nao for UUID). }
function NormalizeUuid(const AText: string): string;

{ E-mail em formato simples: algo@dominio.tld, sem espaco, ate 160 caracteres. }
function IsValidEmail(const AText: string): Boolean;

{ Codigo de plano: minusculas, digitos, - e _, comecando por letra, de 2 a 40 caracteres. }
function IsValidPlanCode(const AText: string): Boolean;

{ "2026-03-01" -> data. False se o formato ou a data estiverem errados (dia 30 de fevereiro, etc.). }
function ParseIsoDate(const AText: string; out ADate: TDateTime): Boolean;
function FormatIsoDate(const ADate: TDateTime): string;

{ Texto com no maximo AMax caracteres, sem controle (so \n e \t no meio). }
function CleanText(const AText: string; const AMax: Integer): string;

{ Texto entre aspas, escapado, para montar JSON a mao: JsonQuote('a"b') -> "a\"b" (com as aspas). }
function JsonQuote(const AText: string): string;

{ Texto JSON de uma lista de inteiros: [1,2,3]. }
function IntListToJson(const AList: TArray<Integer>): string;

implementation

uses
  System.Classes,
  System.Hash,
  System.DateUtils;

{ EAdminHttp }

constructor EAdminHttp.Create(const AStatus: Integer; const ACode, AMessage: string);
begin
  inherited Create(AMessage);
  FStatus := AStatus;
  FCode := ACode;
end;

function Pt(const AText: string): string;
var
  I, LCode: Integer;
begin
  Result := '';
  I := 1;
  while I <= Length(AText) do
  begin
    if (AText[I] = '\') and (I + 5 <= Length(AText)) and (AText[I + 1] = 'u')
      and TryStrToInt('$' + Copy(AText, I + 2, 4), LCode) then
    begin
      Result := Result + Char(LCode);
      Inc(I, 6);
    end
    else
    begin
      Result := Result + AText[I];
      Inc(I);
    end;
  end;
end;

function NowUtcMs: Int64;
begin
  Result := DateTimeToUnix(TTimeZone.Local.ToUniversalTime(Now), True) * 1000 + MilliSecondOf(Now);
end;

function BytesToHex(const ABytes: TBytes): string;
const
  HEX: array[0..15] of Char = ('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'a', 'b', 'c', 'd', 'e', 'f');
var
  I: Integer;
begin
  SetLength(Result, Length(ABytes) * 2);
  for I := 0 to High(ABytes) do
  begin
    Result[I * 2 + 1] := HEX[ABytes[I] shr 4];
    Result[I * 2 + 2] := HEX[ABytes[I] and $F];
  end;
end;

function SecureRandomHex(const ABytes: Integer): string;
var
  LBytes: TBytes;
{$IF Defined(LINUX)}
  LStream: TFileStream;
{$ELSE}
  I: Integer;
  LSeed: string;
{$ENDIF}
begin
  SetLength(LBytes, ABytes);
{$IF Defined(LINUX)}
  LStream := TFileStream.Create('/dev/urandom', fmOpenRead or fmShareDenyNone);
  try
    LStream.ReadBuffer(LBytes[0], ABytes);
  finally
    LStream.Free;
  end;
{$ELSE}
  { Desenvolvimento no Windows: GUIDs (CoCreateGuid usa o gerador do sistema) passados por SHA-256. }
  LSeed := '';
  for I := 0 to 3 do
    LSeed := LSeed + GUIDToString(TGUID.NewGuid);
  LBytes := Copy(THashSHA2.GetHashBytes(LSeed), 0, ABytes);
{$ENDIF}
  Result := BytesToHex(LBytes);
end;

function Sha256Hex(const AText: string): string;
begin
  Result := THashSHA2.GetHashString(AText).ToLower;
end;

function HmacSha256Hex(const AKey, AData: string): string;
begin
  Result := THashSHA2.GetHMAC(AData, AKey).ToLower;
end;

function SameSecret(const A, B: string): Boolean;
var
  I: Integer;
  LDiff: Integer;
begin
  if Length(A) <> Length(B) then
    Exit(False);
  LDiff := 0;
  for I := 1 to Length(A) do
    LDiff := LDiff or (Ord(A[I]) xor Ord(B[I]));
  Result := LDiff = 0;
end;

function JVal(const AObj: TJSONObject; const AName: string): TJSONValue;
begin
  if AObj = nil then
    Result := nil
  else
    Result := AObj.GetValue(AName);
end;

function JHas(const AObj: TJSONObject; const AName: string): Boolean;
begin
  Result := JVal(AObj, AName) <> nil;
end;

function JIsNull(const AVal: TJSONValue): Boolean;
begin
  Result := (AVal = nil) or (AVal is TJSONNull);
end;

function JStr(const AObj: TJSONObject; const AName: string; const ADefault: string): string;
var
  LVal: TJSONValue;
begin
  Result := ADefault;
  LVal := JVal(AObj, AName);
  if LVal is TJSONString then
    Result := TJSONString(LVal).Value;
end;

function JIntOf(const AVal: TJSONValue; out AInt: Int64): Boolean;
var
  LText: string;
begin
  Result := False;
  AInt := 0;
  if not (AVal is TJSONNumber) then
    Exit;
  LText := TJSONNumber(AVal).ToString;
  if (Pos('.', LText) > 0) or (Pos('e', LowerCase(LText)) > 0) then
    Exit;
  Result := TryStrToInt64(LText, AInt);
end;

function OnlyDigits(const AText: string): string;
var
  C: Char;
begin
  Result := '';
  for C in AText do
    if CharInSet(C, ['0'..'9']) then
      Result := Result + C;
end;

function IsValidCnpj(const AText: string): Boolean;
const
  W1: array[0..11] of Integer = (5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2);
  W2: array[0..12] of Integer = (6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2);
var
  D: string;
  I, LSum, LDig1, LDig2: Integer;
  LAllSame: Boolean;
begin
  D := OnlyDigits(AText);
  if Length(D) <> 14 then
    Exit(False);
  LAllSame := True;
  for I := 2 to 14 do
    if D[I] <> D[1] then
      LAllSame := False;
  if LAllSame then
    Exit(False);
  LSum := 0;
  for I := 0 to 11 do
    LSum := LSum + (Ord(D[I + 1]) - 48) * W1[I];
  LDig1 := LSum mod 11;
  if LDig1 < 2 then
    LDig1 := 0
  else
    LDig1 := 11 - LDig1;
  if LDig1 <> Ord(D[13]) - 48 then
    Exit(False);
  LSum := 0;
  for I := 0 to 12 do
    LSum := LSum + (Ord(D[I + 1]) - 48) * W2[I];
  LDig2 := LSum mod 11;
  if LDig2 < 2 then
    LDig2 := 0
  else
    LDig2 := 11 - LDig2;
  Result := LDig2 = Ord(D[14]) - 48;
end;

function IsValidCpf(const AText: string): Boolean;
var
  D: string;
  I, LSum, LDig1, LDig2: Integer;
  LAllSame: Boolean;
begin
  D := OnlyDigits(AText);
  if Length(D) <> 11 then
    Exit(False);
  LAllSame := True;
  for I := 2 to 11 do
    if D[I] <> D[1] then
      LAllSame := False;
  if LAllSame then
    Exit(False);
  LSum := 0;
  for I := 1 to 9 do
    LSum := LSum + (Ord(D[I]) - 48) * (11 - I);
  LDig1 := (LSum * 10) mod 11;
  if LDig1 = 10 then
    LDig1 := 0;
  if LDig1 <> Ord(D[10]) - 48 then
    Exit(False);
  LSum := 0;
  for I := 1 to 10 do
    LSum := LSum + (Ord(D[I]) - 48) * (12 - I);
  LDig2 := (LSum * 10) mod 11;
  if LDig2 = 10 then
    LDig2 := 0;
  Result := LDig2 = Ord(D[11]) - 48;
end;

function IsValidDocument(const AText: string): Boolean;
begin
  case Length(OnlyDigits(AText)) of
    11: Result := IsValidCpf(AText);
    14: Result := IsValidCnpj(AText);
  else
    Result := False;
  end;
end;

function NormalizeUuid(const AText: string): string;
var
  I: Integer;
  C: Char;
begin
  Result := '';
  if Length(AText) <> 36 then
    Exit;
  for I := 1 to 36 do
  begin
    C := AText[I];
    if (I = 9) or (I = 14) or (I = 19) or (I = 24) then
    begin
      if C <> '-' then
        Exit;
    end
    else if not CharInSet(C, ['0'..'9', 'a'..'f', 'A'..'F']) then
      Exit;
  end;
  Result := LowerCase(AText);
end;

function FormatCnpj(const AText: string): string;
var
  D: string;
begin
  D := OnlyDigits(AText);
  if Length(D) <> 14 then
    Exit(AText);
  Result := Copy(D, 1, 2) + '.' + Copy(D, 3, 3) + '.' + Copy(D, 6, 3) + '/' + Copy(D, 9, 4) + '-' + Copy(D, 13, 2);
end;

function IsValidEmail(const AText: string): Boolean;
var
  LAt, LDot, I: Integer;
  LDomain: string;
begin
  Result := False;
  if (Length(AText) < 6) or (Length(AText) > 160) then
    Exit;
  for I := 1 to Length(AText) do
    if (AText[I] <= ' ') or (AText[I] > '~') then
      Exit;
  LAt := Pos('@', AText);
  if (LAt < 2) or (LAt <> LastDelimiter('@', AText)) then
    Exit;
  LDomain := Copy(AText, LAt + 1, MaxInt);
  LDot := LastDelimiter('.', LDomain);
  Result := (LDot > 1) and (LDot < Length(LDomain) - 1) and (Pos('..', LDomain) = 0) and (LDomain[1] <> '.');
end;

function IsValidPlanCode(const AText: string): Boolean;
var
  I: Integer;
begin
  Result := (Length(AText) >= 2) and (Length(AText) <= 40) and CharInSet(AText[1], ['a'..'z']);
  if not Result then
    Exit;
  for I := 2 to Length(AText) do
    if not CharInSet(AText[I], ['a'..'z', '0'..'9', '-', '_']) then
      Exit(False);
end;

function ParseIsoDate(const AText: string; out ADate: TDateTime): Boolean;
var
  Y, M, D: Integer;
begin
  Result := False;
  ADate := 0;
  if (Length(AText) <> 10) or (AText[5] <> '-') or (AText[8] <> '-') then
    Exit;
  if not (TryStrToInt(Copy(AText, 1, 4), Y) and TryStrToInt(Copy(AText, 6, 2), M) and TryStrToInt(Copy(AText, 9, 2), D)) then
    Exit;
  if (Y < 1900) or (Y > 2200) then
    Exit;
  Result := TryEncodeDate(Y, M, D, ADate);
end;

function FormatIsoDate(const ADate: TDateTime): string;
var
  Y, M, D: Word;
begin
  DecodeDate(ADate, Y, M, D);
  Result := Format('%.4d-%.2d-%.2d', [Y, M, D]);
end;

function CleanText(const AText: string; const AMax: Integer): string;
var
  C: Char;
begin
  Result := '';
  for C in Trim(AText) do
    if (C >= ' ') or (C = #10) or (C = #9) then
      Result := Result + C;
  if Length(Result) > AMax then
    Result := Copy(Result, 1, AMax);
end;

function JsonQuote(const AText: string): string;
var
  LStr: TJSONString;
begin
  LStr := TJSONString.Create(AText);
  try
    Result := LStr.ToJSON;
  finally
    LStr.Free;
  end;
end;

function IntListToJson(const AList: TArray<Integer>): string;
var
  I: Integer;
begin
  Result := '[';
  for I := 0 to High(AList) do
  begin
    if I > 0 then
      Result := Result + ',';
    Result := Result + IntToStr(AList[I]);
  end;
  Result := Result + ']';
end;

end.
