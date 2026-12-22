unit AuditUtilU;

// Utilitarios sem estado do painel de auditoria. Fonte somente ASCII (mesma regra da API: tools\check-ascii.cjs).

interface

uses
  System.SysUtils,
  System.JSON;

{ Converte \uXXXX em caractere (mensagem com acento num fonte ASCII; a mesma Pt da tramo-api). }
function Pt(const AText: string): string;

{ Agora, em ms UTC desde 1970. }
function NowUtcMs: Int64;

{ "2026-12-05T14:34:01.123Z" (o timestamp do logger do Framework) -> ms UTC; 0 se nao der para ler. }
function IsoUtcToMs(const AText: string): Int64;

{ N bytes aleatorios de fonte criptografica (/dev/urandom no Linux; no Windows so para desenvolvimento). }
function SecureRandomHex(const ABytes: Integer): string;

function Sha1Hex(const AText: string): string; overload;
function Sha1Hex(const ABytes: TBytes; const ALen: Integer): string; overload;
function Sha256Hex(const AText: string): string;

{ Valor de um cookie a partir do cabecalho Cookie cru ("a=1; b=2"). '' se nao houver. }
function CookieFromHeader(const AHeader, AName: string): string;

{ Comparacao de texto em tempo constante (tokens). }
function SameSecret(const A, B: string): Boolean;

{ Le campos de um objeto JSON sem excecao (ADefault se faltar ou o tipo nao servir). }
function JStr(const AObj: TJSONObject; const AName: string; const ADefault: string = ''): string;
function JInt(const AObj: TJSONObject; const AName: string; const ADefault: Int64 = 0): Int64;
function JObj(const AObj: TJSONObject; const AName: string): TJSONObject;

implementation

uses
  System.Classes,
  System.Hash,
  System.DateUtils;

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

function IsoUtcToMs(const AText: string): Int64;
var
  Y, Mo, D, H, Mi, S, Ms: Integer;
  LDate: TDateTime;
begin
  Result := 0;
  { yyyy-mm-ddThh:nn:ss.zzzZ }
  if (Length(AText) < 19) or (AText[5] <> '-') or (AText[11] <> 'T') then
    Exit;
  Y := StrToIntDef(Copy(AText, 1, 4), -1);
  Mo := StrToIntDef(Copy(AText, 6, 2), -1);
  D := StrToIntDef(Copy(AText, 9, 2), -1);
  H := StrToIntDef(Copy(AText, 12, 2), -1);
  Mi := StrToIntDef(Copy(AText, 15, 2), -1);
  S := StrToIntDef(Copy(AText, 18, 2), -1);
  Ms := 0;
  if (Length(AText) >= 23) and (AText[20] = '.') then
    Ms := StrToIntDef(Copy(AText, 21, 3), 0);
  if not TryEncodeDateTime(Y, Mo, D, H, Mi, S, 0, LDate) then
    Exit;
  Result := DateTimeToUnix(LDate, True) * 1000 + Ms;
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

function Sha1Hex(const AText: string): string;
begin
  Result := THashSHA1.GetHashString(AText).ToLower;
end;

function Sha1Hex(const ABytes: TBytes; const ALen: Integer): string;
var
  LHash: THashSHA1;
begin
  LHash := THashSHA1.Create;
  if ALen > 0 then
    LHash.Update(ABytes[0], ALen);
  Result := BytesToHex(LHash.HashAsBytes);
end;

function Sha256Hex(const AText: string): string;
begin
  Result := THashSHA2.GetHashString(AText).ToLower;
end;

function CookieFromHeader(const AHeader, AName: string): string;
var
  LPart: string;
  LEq: Integer;
begin
  Result := '';
  for LPart in AHeader.Split([';']) do
  begin
    LEq := Pos('=', LPart);
    if (LEq > 0) and (Trim(Copy(LPart, 1, LEq - 1)) = AName) then
      Exit(Trim(Copy(LPart, LEq + 1, MaxInt)));
  end;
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

function JStr(const AObj: TJSONObject; const AName: string; const ADefault: string): string;
var
  LVal: TJSONValue;
begin
  Result := ADefault;
  if AObj = nil then
    Exit;
  LVal := AObj.GetValue(AName);
  if LVal is TJSONString then
    Result := TJSONString(LVal).Value
  else if LVal is TJSONNumber then
    Result := TJSONNumber(LVal).ToString;
end;

function JInt(const AObj: TJSONObject; const AName: string; const ADefault: Int64): Int64;
var
  LVal: TJSONValue;
begin
  Result := ADefault;
  if AObj = nil then
    Exit;
  LVal := AObj.GetValue(AName);
  if LVal is TJSONNumber then
    Result := TJSONNumber(LVal).AsInt64
  else if LVal is TJSONString then
    Result := StrToInt64Def(TJSONString(LVal).Value, ADefault);
end;

function JObj(const AObj: TJSONObject; const AName: string): TJSONObject;
var
  LVal: TJSONValue;
begin
  Result := nil;
  if AObj = nil then
    Exit;
  LVal := AObj.GetValue(AName);
  if LVal is TJSONObject then
    Result := TJSONObject(LVal);
end;

end.
