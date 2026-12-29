unit TramoUtilU;

// Utilitarios pequenos e sem estado. Codigo-fonte somente ASCII: textos com acento usam \uXXXX e passam por Pt().

interface

uses
  System.SysUtils,
  System.JSON;

type
  { Erro que ja carrega o status HTTP e o codigo estavel que o front pode usar para escolher a mensagem. }
  ETramoHttp = class(Exception)
  private
    FStatus: Integer;
    FCode: string;
    FData: TJSONValue;
  public
    constructor Create(const AStatus: Integer; const ACode, AMessage: string);
    { Com um campo `data` na resposta (ex.: quando termina o bloqueio). A excecao fica dona de AData. }
    constructor CreateData(const AStatus: Integer; const ACode, AMessage: string; const AData: TJSONValue);
    destructor Destroy; override;
    { Entrega o `data` a quem vai responder (que passa a ser o dono); nil se nao houver. }
    function TakeData: TJSONValue;
    property Status: Integer read FStatus;
    property Code: string read FCode;
    property Data: TJSONValue read FData;
  end;

{ Converte sequencias \uXXXX (4 digitos hexa) em caracteres. Permite mensagens em portugues num fonte ASCII. }
function Pt(const AText: string): string;

{ GUID novo, minusculo, sem chaves (formato do Postgres). }
function NewUuid: string;

function IsUuid(const AText: string): Boolean;
function IsEmail(const AText: string): Boolean;

{ "a,b,c" (uuids separados por virgula) -> '["a","b","c"]' para CAST(:p AS jsonb) numa consulta em lote; 400 VAL-IDS se algum nao for uuid ou passar de AMax. }
function UuidCsvToJson(const AText: string; const AMax: Integer; const AName: string): string;

{ Le um campo string de um objeto JSON; ADefault se ausente ou nao for string. }
function JsonStr(const AObj: TJSONObject; const AName: string; const ADefault: string = ''): string;

{ A FORMA do corpo da requisicao, para o log de erro: chave -> tipo e tamanho ("string(12)", "number", "bool", "null",
  "array(3)"), ate 2 niveis e 50 chaves. O VALOR so fica quando e um uuid (sao os ids que reproduzem o erro, ex.:
  root_id e supplier_id) e a chave nao e sensivel (senha, token, cpf...). Texto, e-mail, nome e valor nunca entram
  (LGPD). nil se o corpo estiver vazio. Quem chama libera. }
function BodyShape(const ABody: string): TJSONValue;

{ CPF (11 digitos) ou CNPJ (14) com os digitos verificadores certos. So digitos. }
function IsValidDocument(const ADigits: string): Boolean;

implementation

constructor ETramoHttp.Create(const AStatus: Integer; const ACode, AMessage: string);
begin
  inherited Create(AMessage);
  FStatus := AStatus;
  FCode := ACode;
end;

constructor ETramoHttp.CreateData(const AStatus: Integer; const ACode, AMessage: string; const AData: TJSONValue);
begin
  Create(AStatus, ACode, AMessage);
  FData := AData;
end;

destructor ETramoHttp.Destroy;
begin
  FData.Free;
  inherited;
end;

function ETramoHttp.TakeData: TJSONValue;
begin
  Result := FData;
  FData := nil;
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

function NewUuid: string;
begin
  Result := LowerCase(GUIDToString(TGUID.NewGuid));
  Result := Copy(Result, 2, Length(Result) - 2);
end;

function IsUuid(const AText: string): Boolean;
var
  I: Integer;
begin
  Result := Length(AText) = 36;
  if not Result then
    Exit;
  for I := 1 to 36 do
    if (I in [9, 14, 19, 24]) then
    begin
      if AText[I] <> '-' then
        Exit(False);
    end
    else if not CharInSet(AText[I], ['0'..'9', 'a'..'f', 'A'..'F']) then
      Exit(False);
end;

function IsEmail(const AText: string): Boolean;
var
  LAt, LDot: Integer;
begin
  Result := False;
  if (Length(AText) < 5) or (Length(AText) > 254) or (Pos(' ', AText) > 0) then
    Exit;
  LAt := Pos('@', AText);
  if (LAt < 2) or (LAt <> LastDelimiter('@', AText)) then
    Exit;
  LDot := LastDelimiter('.', AText);
  Result := (LDot > LAt + 1) and (LDot < Length(AText));
end;

function UuidCsvToJson(const AText: string; const AMax: Integer; const AName: string): string;
var
  LParts: TArray<string>;
  LPart: string;
  LArr: TJSONArray;
begin
  LParts := AText.Split([',']);
  if (Trim(AText) = '') or (Length(LParts) > AMax) then
    raise ETramoHttp.Create(400, 'VAL-IDS', Format(Pt('%s: informe de 1 a %d identificadores separados por v\u00edrgula'), [AName, AMax]));
  LArr := TJSONArray.Create;
  try
    for LPart in LParts do
    begin
      if not IsUuid(Trim(LPart)) then
        raise ETramoHttp.Create(400, 'VAL-IDS', Format(Pt('%s: identificador inv\u00e1lido'), [AName]));
      LArr.Add(LowerCase(Trim(LPart)));
    end;
    Result := LArr.ToJSON;
  finally
    LArr.Free;
  end;
end;

function JsonStr(const AObj: TJSONObject; const AName: string; const ADefault: string): string;
var
  LVal: TJSONValue;
begin
  Result := ADefault;
  if AObj = nil then
    Exit;
  LVal := AObj.GetValue(AName);
  if (LVal is TJSONString) then
    Result := TJSONString(LVal).Value;
end;

function IsSensitiveKey(const AKey: string): Boolean;
const
  SENSITIVE: array[0..8] of string = ('password', 'senha', 'token', 'secret', 'api_key', 'authorization', 'cpf',
    'cnpj', 'chave');
var
  LLower, LItem: string;
begin
  LLower := LowerCase(AKey);
  for LItem in SENSITIVE do
    if Pos(LItem, LLower) > 0 then
      Exit(True);
  Result := False;
end;

function ShapeOf(const AValue: TJSONValue; const AKey: string; const ADepth: Integer): TJSONValue;
var
  LObj: TJSONObject;
  LArr: TJSONArray;
  LIds: TJSONArray;
  LPair: TJSONPair;
  LItem: TJSONValue;
  LCount: Integer;
  LKeys: string;
begin
  if IsSensitiveKey(AKey) then
    Exit(TJSONString.Create('***'));
  if AValue is TJSONString then
  begin
    if IsUuid(TJSONString(AValue).Value) then
      Result := TJSONString.Create(LowerCase(TJSONString(AValue).Value))
    else
      Result := TJSONString.Create('string(' + IntToStr(Length(TJSONString(AValue).Value)) + ')');
  end
  else if AValue is TJSONNumber then
    Result := TJSONString.Create('number')
  else if AValue is TJSONBool then
    Result := TJSONString.Create('bool')
  else if AValue is TJSONNull then
    Result := TJSONString.Create('null')
  else if AValue is TJSONArray then
  begin
    LArr := TJSONArray(AValue);
    { Lista de uuids: os 5 primeiros (ex.: ids em lote). Qualquer outra lista: so o tamanho. }
    LIds := TJSONArray.Create;
    for LItem in LArr do
    begin
      if not ((LItem is TJSONString) and IsUuid(TJSONString(LItem).Value)) then
      begin
        FreeAndNil(LIds);
        Break;
      end;
      if LIds.Count < 5 then
        LIds.Add(LowerCase(TJSONString(LItem).Value));
    end;
    if (LIds <> nil) and (LArr.Count > 0) then
    begin
      if LArr.Count > 5 then
        LIds.Add('...(' + IntToStr(LArr.Count) + ')');
      Result := LIds;
    end
    else
    begin
      LIds.Free;
      Result := TJSONString.Create('array(' + IntToStr(LArr.Count) + ')');
    end;
  end
  else if AValue is TJSONObject then
  begin
    if ADepth >= 2 then
    begin
      LKeys := '';
      for LPair in TJSONObject(AValue) do
        LKeys := LKeys + ',' + LPair.JsonString.Value;
      Result := TJSONString.Create('object{' + Copy(LKeys, 2, 200) + '}');
      Exit;
    end;
    LObj := TJSONObject.Create;
    LCount := 0;
    for LPair in TJSONObject(AValue) do
    begin
      Inc(LCount);
      if LCount > 50 then
      begin
        LObj.AddPair('...', TJSONNumber.Create(TJSONObject(AValue).Count));
        Break;
      end;
      LObj.AddPair(Copy(LPair.JsonString.Value, 1, 60), ShapeOf(LPair.JsonValue, LPair.JsonString.Value, ADepth + 1));
    end;
    Result := LObj;
  end
  else
    Result := TJSONString.Create('?');
end;

function BodyShape(const ABody: string): TJSONValue;
var
  LValue: TJSONValue;
begin
  if Trim(ABody) = '' then
    Exit(nil);
  try
    LValue := TJSONObject.ParseJSONValue(ABody);
  except
    LValue := nil;
  end;
  if LValue = nil then
    Exit(TJSONString.Create('text(' + IntToStr(Length(ABody)) + ')'));
  try
    Result := ShapeOf(LValue, '', 0);
  finally
    LValue.Free;
  end;
end;

function IsValidDocument(const ADigits: string): Boolean;
var
  I, LPass, LLen, LWeight, LSum, LDigit: Integer;
begin
  LLen := Length(ADigits);
  if (LLen <> 11) and (LLen <> 14) then
    Exit(False);
  for I := 1 to LLen do
    if not CharInSet(ADigits[I], ['0'..'9']) then
      Exit(False);
  if ADigits = StringOfChar(ADigits[1], LLen) then
    Exit(False);
  { os dois ultimos digitos, um de cada vez; os pesos contam da direita: no CNPJ voltam a 2 depois do 9 }
  for LPass := LLen - 1 to LLen do
  begin
    LSum := 0;
    LWeight := 2;
    for I := LPass - 1 downto 1 do
    begin
      LSum := LSum + (Ord(ADigits[I]) - Ord('0')) * LWeight;
      Inc(LWeight);
      if (LLen = 14) and (LWeight > 9) then
        LWeight := 2;
    end;
    LDigit := 11 - (LSum mod 11);
    if LDigit > 9 then
      LDigit := 0;
    if LDigit <> Ord(ADigits[LPass]) - Ord('0') then
      Exit(False);
  end;
  Result := True;
end;

end.
