unit TramoQueryU;

// Consultas como a pessoa logada, com a resposta em JSON montada pelo proprio Postgres (to_jsonb / jsonb_agg).
//
// Por que o JSON nasce no banco: uuid, numeric, timestamptz e arrays chegam ao front exatamente como o PostgREST
// entregava (texto ISO 8601, numero, array), sem passar pelo mapeamento de tipos do FireDAC. Cada rota fica com uma
// consulta e quase nenhum codigo Delphi.
//
// Regras de SQL deste projeto (o FireDAC reinterpreta alguns caracteres):
//  - sem '::' (use CAST), sem '{' '}' (use jsonb_build_object() e CAST('[]' AS jsonb)), sem '?' e sem '&'
//  - o nome de coluna do resultado e SEMPRE "j" (texto JSON)
//  - DML nunca dentro de WITH: o FireDAC abre "WITH ..." como cursor e o Postgres recusa (0A000). Escrita = INSERT /
//    UPDATE / DELETE ... RETURNING (ver ReturningJson); contagem de linhas = ExecAsUser
//  - parametros so para VALORES; nome de coluna ou tabela nunca vem do cliente

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoPermissionsU;

type
  TPatchKind = (pkText, pkNumber, pkBool, pkDate, pkTimestamp, pkUuid, pkLocalDate, pkIntArray, pkJson, pkTime, pkUuidArray);

  TPatchField = record
    Name: string;
    Kind: TPatchKind;
  end;

function PF(const AName: string; const AKind: TPatchKind): TPatchField;

{ SELECT que devolve uma lista JSON ordenada. AInner e um SELECT cujas colunas viram as chaves; AOrder usa o alias x. }
function SqlList(const AInner, AOrder: string): string;

{ Lista de uuids do corpo (campo opcional) como texto separado por virgula, para string_to_array no SQL; '' se ausente.
  400 se nao for lista de uuids ou passar de AMax. }
function BodyIdList(const ABody: TJSONObject; const AName: string; const AMax: Integer): string;

{ Bloco 36 do v1 na API: a linha do cliente como jsonb, sem data_nascimento para quem nao e da gestao (o dia e o mes do
  aniversario saem pela funcao client_birthdays). AAlias e o alias de public.clients na consulta. }
function ClientJson(const AAlias: string): string;

{ SELECT que devolve UM objeto JSON (ou nenhuma linha). }
function SqlOne(const AInner: string): string;

{ "p.id, p.email, ..." : lista de colunas de um alias, para o SELECT de dentro de SqlList/SqlOne. }
function ColumnList(const AAlias: string; const AColumns: array of string): string;

{ Fim de um INSERT/UPDATE/DELETE que devolve a linha como JSON na coluna j:
    RETURNING CAST(jsonb_build_object('id', p.id, ...) AS text) AS j
  O FireDAC abre "WITH ..." como cursor e o Postgres recusa DML dentro de WITH nesse caso; por isso as escritas SEMPRE
  comecam com INSERT/UPDATE/DELETE e usam RETURNING, nunca "WITH x AS (UPDATE ...) SELECT". }
function ReturningJson(const AAlias: string; const AColumns: array of string): string;

{ Roda a consulta (coluna j) dentro de ATx e devolve o JSON; TJSONNull se nao houver linha. Nunca devolve nil. }
function QueryJson(const ATx: IFwkTransaction; const ASql: string; const AParams: TArray<TFwkParam>): TJSONValue;

{ Uma transacao como a pessoa (RLS + guardas), com a regra extra opcional, e a consulta. TJSONNull se nao houver linha. }
function JsonAsUser(const AUserId: string; const ARule: TTramoRule; const ASql: string;
  const AParams: TArray<TFwkParam>): TJSONValue;

{ Igual a JsonAsUser, mas "sem linha" vira erro: 404 NOT-FOUND, ou 403 FORBIDDEN se AMissingIsForbidden (o registro e
  da propria pessoa/escritorio e a RLS e quem o escondeu). }
function JsonAsUserFound(const AUserId: string; const ARule: TTramoRule; const ASql: string;
  const AParams: TArray<TFwkParam>; const AMissingIsForbidden: Boolean = False): TJSONValue;

{ Como JsonAsUser, mas para escrita sem resposta de linha: devolve quantas linhas foram afetadas (DELETE/UPDATE em lote). }
function ExecAsUser(const AUserId: string; const ARule: TTramoRule; const ASql: string;
  const AParams: TArray<TFwkParam>): Integer;

{ Monta "coluna = valor, ..." de um UPDATE a partir do corpo, so com os campos da lista branca. Campo fora da lista
  = 400 (pega erro de digitacao e tentativa de gravar o que nao deve). updated_at e ignorado: quem carimba e o servidor.
  JSON null vira NULL. Nenhum campo = 400. AParams devolve os parametros p0, p1, ... }
function BuildPatch(const ABody: TJSONObject; const AFields: array of TPatchField;
  out AParams: TArray<TFwkParam>): string;

{ Mesma lista branca e mesmas validacoes, para INSERT: devolve "a, b, c" e "expr1, expr2, expr3" (vazios se o corpo nao trouxe
  campo algum; quem chama acrescenta os campos fixos, como office_id e user_id). }
procedure BuildInsert(const ABody: TJSONObject; const AFields: array of TPatchField;
  out AColumns, AValues: string; out AParams: TArray<TFwkParam>);

{ CRUD de uma tabela pela lista branca, como a pessoa (a RLS e as guardas do banco decidem; 0 linhas = 404, ou 403 com
  AMissingIsForbidden). A linha volta inteira como JSON (to_jsonb). AFixedCols/AFixedVals: colunas que o servidor carimba
  (ex.: 'office_id', 'public.get_my_office_id()'); vazios se nao houver. AWhere: condicao extra com o alias r. }
function InsertRow(const AUserId: string; const ARule: TTramoRule; const ATable: string; const AFields: array of TPatchField;
  const ABody: TJSONObject; const AFixedCols, AFixedVals: string): TJSONValue;
function PatchRow(const AUserId: string; const ARule: TTramoRule; const ATable: string; const AFields: array of TPatchField;
  const ABody: TJSONObject; const AId, AWhere: string): TJSONValue;
function DeleteRow(const AUserId: string; const ARule: TTramoRule; const ATable, AId, AWhere: string): TJSONValue;

{ Inteiro do corpo (numero JSON arredondado); False se ausente ou nao numerico. }
function BodyInt(const ABody: TJSONObject; const AName: string; out AValue: Integer): Boolean;

{ Troca o texto do campo por ele aparado; vazio ou acima de AMaxLen e 400. Campo ausente nao muda nada. }
procedure TrimRequired(const ABody: TJSONObject; const AName: string; const AMaxLen: Integer);

{ Deixa so os digitos (CPF, CNPJ, telefone, CEP chegam com mascara); vazio vira JSON null. Campo ausente nao muda nada. }
procedure DigitsOnly(const ABody: TJSONObject; const AName: string);

implementation

uses
  TramoGlobalsU,
  TramoDbU,
  TramoUtilU;

const
  MAX_JSON_FIELD = 262144;

function PF(const AName: string; const AKind: TPatchKind): TPatchField;
begin
  Result.Name := AName;
  Result.Kind := AKind;
end;

function SqlList(const AInner, AOrder: string): string;
begin
  Result := 'SELECT CAST(coalesce(jsonb_agg(to_jsonb(x) ORDER BY ' + AOrder + '), CAST(''[]'' AS jsonb)) AS text) AS j ' +
    'FROM (' + AInner + ') x';
end;

function ClientJson(const AAlias: string): string;
begin
  Result := '(to_jsonb(' + AAlias + ') - CASE WHEN public.has_role(ARRAY[''owner'', ''admin'', ''manager'']) IS TRUE ' +
    'THEN CAST('''' AS text) ELSE CAST(''data_nascimento'' AS text) END)';
end;

function BodyIdList(const ABody: TJSONObject; const AName: string; const AMax: Integer): string;
var
  LValue, LItem: TJSONValue;
begin
  Result := '';
  LValue := ABody.GetValue(AName);
  if (LValue = nil) or (LValue is TJSONNull) then
    Exit;
  if not (LValue is TJSONArray) then
    raise ETramoHttp.Create(400, 'VAL-IDS', Format(Pt('%s deve ser uma lista de identificadores'), [AName]));
  if TJSONArray(LValue).Count > AMax then
    raise ETramoHttp.Create(400, 'VAL-SIZE', Format(Pt('%s aceita at\u00e9 %d identificadores'), [AName, AMax]));
  for LItem in TJSONArray(LValue) do
  begin
    if not (LItem is TJSONString) or not IsUuid(TJSONString(LItem).Value) then
      raise ETramoHttp.Create(400, 'VAL-IDS', Format(Pt('%s deve ser uma lista de identificadores'), [AName]));
    if Result <> '' then
      Result := Result + ',';
    Result := Result + LowerCase(TJSONString(LItem).Value);
  end;
end;

function SqlOne(const AInner: string): string;
begin
  Result := 'SELECT CAST(to_jsonb(x) AS text) AS j FROM (' + AInner + ') x';
end;

function ColumnList(const AAlias: string; const AColumns: array of string): string;
var
  I: Integer;
begin
  Result := '';
  for I := Low(AColumns) to High(AColumns) do
  begin
    if Result <> '' then
      Result := Result + ', ';
    Result := Result + AAlias + '.' + AColumns[I];
  end;
end;

function ReturningJson(const AAlias: string; const AColumns: array of string): string;
var
  I: Integer;
begin
  Result := '';
  for I := Low(AColumns) to High(AColumns) do
  begin
    if Result <> '' then
      Result := Result + ', ';
    Result := Result + '''' + AColumns[I] + ''', ' + AAlias + '.' + AColumns[I];
  end;
  Result := 'CAST(jsonb_build_object(' + Result + ') AS text) AS j';
end;

function ExecAsUser(const AUserId: string; const ARule: TTramoRule; const ASql: string;
  const AParams: TArray<TFwkParam>): Integer;
var
  LCount: Integer;
begin
  LCount := 0;
  RunAsUser(GDb, AUserId,
    procedure(const ATx: IFwkTransaction)
    begin
      RequireRule(ATx, ARule);
      LCount := GDb.Execute(ASql, AParams, ATx);
    end);
  Result := LCount;
end;

function QueryJson(const ATx: IFwkTransaction; const ASql: string; const AParams: TArray<TFwkParam>): TJSONValue;
var
  LRow: TFwkRow;
  LText: string;
begin
  LText := '';
  if GDb.QueryOne(ASql, AParams, LRow, ATx) then
    try
      LText := VarText(LRow['j']);
    finally
      LRow.Free;
    end;
  Result := nil;
  if LText <> '' then
    Result := TJSONObject.ParseJSONValue(LText);
  if Result = nil then
    Result := TJSONNull.Create;
end;

function JsonAsUser(const AUserId: string; const ARule: TTramoRule; const ASql: string;
  const AParams: TArray<TFwkParam>): TJSONValue;
var
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    RunAsUser(GDb, AUserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, ARule);
        LResult := QueryJson(ATx, ASql, AParams);
      end);
  except
    LResult.Free;
    raise;
  end;
  Result := LResult;
end;

function JsonAsUserFound(const AUserId: string; const ARule: TTramoRule; const ASql: string;
  const AParams: TArray<TFwkParam>; const AMissingIsForbidden: Boolean): TJSONValue;
begin
  Result := JsonAsUser(AUserId, ARule, ASql, AParams);
  if Result is TJSONNull then
  begin
    Result.Free;
    if AMissingIsForbidden then
      raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'))
    else
      raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Registro n\u00e3o encontrado ou sem permiss\u00e3o'));
  end;
end;

function BodyInt(const ABody: TJSONObject; const AName: string; out AValue: Integer): Boolean;
var
  LValue: TJSONValue;
begin
  LValue := ABody.GetValue(AName);
  Result := LValue is TJSONNumber;
  if Result then
    AValue := Round(TJSONNumber(LValue).AsDouble)
  else
    AValue := 0;
end;

procedure TrimRequired(const ABody: TJSONObject; const AName: string; const AMaxLen: Integer);
var
  LValue: TJSONValue;
  LText: string;
begin
  LValue := ABody.GetValue(AName);
  if LValue = nil then
    Exit;
  if not (LValue is TJSONString) then
    raise ETramoHttp.Create(400, 'VAL-TYPE', Format(Pt('O campo %s deve ser texto'), [AName]));
  LText := Trim(TJSONString(LValue).Value);
  if (LText = '') or (Length(LText) > AMaxLen) then
    raise ETramoHttp.Create(400, 'VAL-' + UpperCase(AName), Format(Pt('O campo %s \u00e9 obrigat\u00f3rio (at\u00e9 %d caracteres)'),
      [AName, AMaxLen]));
  ABody.RemovePair(AName).Free;
  ABody.AddPair(AName, LText);
end;

procedure DigitsOnly(const ABody: TJSONObject; const AName: string);
var
  LValue: TJSONValue;
  LText, LDigits: string;
  C: Char;
begin
  LValue := ABody.GetValue(AName);
  if (LValue = nil) or (LValue is TJSONNull) then
    Exit;
  if not (LValue is TJSONString) then
    raise ETramoHttp.Create(400, 'VAL-TYPE', Format(Pt('O campo %s deve ser texto'), [AName]));
  LText := TJSONString(LValue).Value;
  LDigits := '';
  for C in LText do
    if CharInSet(C, ['0'..'9']) then
      LDigits := LDigits + C;
  ABody.RemovePair(AName).Free;
  if LDigits = '' then
    ABody.AddPair(AName, TJSONNull.Create)
  else
    ABody.AddPair(AName, LDigits);
end;

procedure BadType(const AName, AExpected: string);
begin
  raise ETramoHttp.Create(400, 'VAL-TYPE', Format(Pt('O campo %s deve ser %s'), [AName, AExpected]));
end;

procedure CollectFields(const ABody: TJSONObject; const AFields: array of TPatchField;
  out ACols, AExprs: TArray<string>; out AParams: TArray<TFwkParam>);
var
  I, J, N: Integer;
  LKey, LName, LExpr, LText: string;
  LKind: TPatchKind;
  LFound: Boolean;
  LValue, LItem: TJSONValue;
  LIsNull: Boolean;
  LUsesTz: Boolean;
begin
  LUsesTz := False;
  SetLength(ACols, 0);
  SetLength(AExprs, 0);
  SetLength(AParams, 0);
  N := 0;
  for I := 0 to ABody.Count - 1 do
  begin
    LKey := ABody.Pairs[I].JsonString.Value;
    if SameText(LKey, 'updated_at') then
      Continue;
    LFound := False;
    LKind := pkText;
    for J := Low(AFields) to High(AFields) do
      if AFields[J].Name = LKey then
      begin
        LFound := True;
        LKind := AFields[J].Kind;
        Break;
      end;
    if not LFound then
      raise ETramoHttp.Create(400, 'VAL-FIELD', Pt('Campo n\u00e3o permitido: ') + LKey);

    LValue := ABody.Pairs[I].JsonValue;
    LIsNull := LValue is TJSONNull;
    LName := 'p' + IntToStr(N);
    LExpr := '';
    LText := '';

    if not LIsNull then
      case LKind of
        pkText:
          begin
            if not (LValue is TJSONString) then
              BadType(LKey, 'texto');
            LExpr := ':' + LName;
            LText := TJSONString(LValue).Value;
          end;
        pkNumber:
          begin
            if not (LValue is TJSONNumber) then
              BadType(LKey, Pt('n\u00famero'));
            LExpr := 'CAST(:' + LName + ' AS numeric)';
            LText := TJSONNumber(LValue).ToString;
          end;
        pkBool:
          begin
            if not (LValue is TJSONBool) then
              BadType(LKey, 'verdadeiro ou falso');
            LExpr := 'CAST(:' + LName + ' AS boolean)';
            if TJSONBool(LValue).AsBoolean then
              LText := 'true'
            else
              LText := 'false';
          end;
        pkDate:
          begin
            if not (LValue is TJSONString) then
              BadType(LKey, 'data (AAAA-MM-DD)');
            LExpr := 'CAST(:' + LName + ' AS date)';
            LText := TJSONString(LValue).Value;
          end;
        pkUuid:
          begin
            if not (LValue is TJSONString) or not IsUuid(TJSONString(LValue).Value) then
              BadType(LKey, 'identificador (uuid)');
            LExpr := 'CAST(:' + LName + ' AS uuid)';
            LText := LowerCase(TJSONString(LValue).Value);
          end;
        pkLocalDate:
          begin
            { AAAA-MM-DD da tela = meia-noite no fuso do escritorio (convencao dos Itens 265 e 271.16), nao do servidor. }
            if not (LValue is TJSONString) or (Length(TJSONString(LValue).Value) <> 10) then
              BadType(LKey, 'data (AAAA-MM-DD)');
            LExpr := 'timezone(CAST(:tz AS text), CAST(:' + LName + ' AS timestamp))';
            LText := TJSONString(LValue).Value;
            if not LUsesTz then
            begin
              SetLength(AParams, Length(AParams) + 1);
              AParams[High(AParams)] := TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo'));
              LUsesTz := True;
            end;
          end;
        pkTimestamp:
          begin
            if not (LValue is TJSONString) then
              BadType(LKey, 'data e hora (ISO 8601)');
            LExpr := 'CAST(:' + LName + ' AS timestamptz)';
            LText := TJSONString(LValue).Value;
          end;
        pkIntArray:
          begin
            if not (LValue is TJSONArray) or (TJSONArray(LValue).Count > 31) then
              BadType(LKey, Pt('lista de n\u00fameros inteiros'));
            for LItem in TJSONArray(LValue) do
              if not (LItem is TJSONNumber) or (Pos('.', TJSONNumber(LItem).ToString) > 0)
                or (Pos('e', LowerCase(TJSONNumber(LItem).ToString)) > 0) then
                BadType(LKey, Pt('lista de n\u00fameros inteiros'));
            LExpr := 'CAST(ARRAY(SELECT jsonb_array_elements_text(CAST(:' + LName + ' AS jsonb))) AS integer[])';
            LText := LValue.ToJSON;
          end;
        pkTime:
          begin
            { HH:MM ou HH:MM:SS (o horario dos cartoes do Meu Kanban) }
            if not (LValue is TJSONString) or not (Length(TJSONString(LValue).Value) in [5, 8]) then
              BadType(LKey, Pt('hor\u00e1rio (HH:MM)'));
            LExpr := 'CAST(:' + LName + ' AS time)';
            LText := TJSONString(LValue).Value;
          end;
        pkUuidArray:
          begin
            if not (LValue is TJSONArray) or (TJSONArray(LValue).Count > 200) then
              BadType(LKey, 'lista de identificadores');
            for LItem in TJSONArray(LValue) do
              if not (LItem is TJSONString) or not IsUuid(TJSONString(LItem).Value) then
                BadType(LKey, 'lista de identificadores');
            LExpr := 'CAST(ARRAY(SELECT jsonb_array_elements_text(CAST(:' + LName + ' AS jsonb))) AS uuid[])';
            LText := LowerCase(LValue.ToJSON);
          end;
        pkJson:
          begin
            if not ((LValue is TJSONObject) or (LValue is TJSONArray)) then
              BadType(LKey, 'objeto ou lista');
            LText := LValue.ToJSON;
            if Length(LText) > MAX_JSON_FIELD then
              raise ETramoHttp.Create(400, 'VAL-SIZE', Format(Pt('O campo %s \u00e9 grande demais'), [LKey]));
            LExpr := 'CAST(:' + LName + ' AS jsonb)';
          end;
      end;

    SetLength(ACols, Length(ACols) + 1);
    SetLength(AExprs, Length(AExprs) + 1);
    ACols[High(ACols)] := LKey;
    if LIsNull then
      AExprs[High(AExprs)] := 'NULL'
    else
    begin
      AExprs[High(AExprs)] := LExpr;
      SetLength(AParams, Length(AParams) + 1);
      AParams[High(AParams)] := TFwkParam.Create(LName, LText);
    end;
    Inc(N);
  end;
end;

function BuildPatch(const ABody: TJSONObject; const AFields: array of TPatchField;
  out AParams: TArray<TFwkParam>): string;
var
  LCols, LExprs: TArray<string>;
  I: Integer;
begin
  CollectFields(ABody, AFields, LCols, LExprs, AParams);
  if Length(LCols) = 0 then
    raise ETramoHttp.Create(400, 'VAL-EMPTY', Pt('Nenhum campo para alterar'));
  Result := '';
  for I := 0 to High(LCols) do
  begin
    if Result <> '' then
      Result := Result + ', ';
    Result := Result + LCols[I] + ' = ' + LExprs[I];
  end;
end;

function InsertRow(const AUserId: string; const ARule: TTramoRule; const ATable: string; const AFields: array of TPatchField;
  const ABody: TJSONObject; const AFixedCols, AFixedVals: string): TJSONValue;
var
  LCols, LVals: string;
  LParams: TArray<TFwkParam>;
begin
  BuildInsert(ABody, AFields, LCols, LVals, LParams);
  if (AFixedCols <> '') and (LCols <> '') then
  begin
    LCols := AFixedCols + ', ' + LCols;
    LVals := AFixedVals + ', ' + LVals;
  end
  else if AFixedCols <> '' then
  begin
    LCols := AFixedCols;
    LVals := AFixedVals;
  end;
  if LCols = '' then
    raise ETramoHttp.Create(400, 'VAL-EMPTY', Pt('Nenhum campo para gravar'));
  Result := JsonAsUserFound(AUserId, ARule, 'INSERT INTO public.' + ATable + ' AS r (' + LCols + ') VALUES (' + LVals + ') ' +
    'RETURNING CAST(to_jsonb(r) AS text) AS j', LParams, True);
end;

function PatchRow(const AUserId: string; const ARule: TTramoRule; const ATable: string; const AFields: array of TPatchField;
  const ABody: TJSONObject; const AId, AWhere: string): TJSONValue;
var
  LSet, LWhere: string;
  LParams: TArray<TFwkParam>;
begin
  LSet := BuildPatch(ABody, AFields, LParams);
  SetLength(LParams, Length(LParams) + 1);
  LParams[High(LParams)] := TFwkParam.Create('row_id', AId);
  LWhere := 'r.id = CAST(:row_id AS uuid)';
  if AWhere <> '' then
    LWhere := LWhere + ' AND ' + AWhere;
  Result := JsonAsUserFound(AUserId, ARule, 'UPDATE public.' + ATable + ' AS r SET ' + LSet + ' WHERE ' + LWhere +
    ' RETURNING CAST(to_jsonb(r) AS text) AS j', LParams);
end;

function DeleteRow(const AUserId: string; const ARule: TTramoRule; const ATable, AId, AWhere: string): TJSONValue;
var
  LWhere: string;
begin
  LWhere := 'r.id = CAST(:row_id AS uuid)';
  if AWhere <> '' then
    LWhere := LWhere + ' AND ' + AWhere;
  Result := JsonAsUserFound(AUserId, ARule, 'DELETE FROM public.' + ATable + ' AS r WHERE ' + LWhere +
    ' RETURNING CAST(jsonb_build_object(''id'', r.id, ''deleted'', true) AS text) AS j', [TFwkParam.Create('row_id', AId)]);
end;

procedure BuildInsert(const ABody: TJSONObject; const AFields: array of TPatchField;
  out AColumns, AValues: string; out AParams: TArray<TFwkParam>);
var
  LCols, LExprs: TArray<string>;
  I: Integer;
begin
  CollectFields(ABody, AFields, LCols, LExprs, AParams);
  AColumns := '';
  AValues := '';
  for I := 0 to High(LCols) do
  begin
    if I > 0 then
    begin
      AColumns := AColumns + ', ';
      AValues := AValues + ', ';
    end;
    AColumns := AColumns + LCols[I];
    AValues := AValues + LExprs[I];
  end;
end;

end.
