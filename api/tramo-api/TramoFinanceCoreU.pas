unit TramoFinanceCoreU;

// Pecas comuns do financeiro (lancamentos, orcamentos, categorias, metas): os blocos que o front pedia ao PostgREST
// ("categoria:transaction_categories!fk_...(name, cor, icone)") montados no proprio SELECT, a conferencia de que o que o
// lancamento referencia e DO ESCRITORIO, o "hoje" no fuso do escritorio e a chave de comparacao de nomes.
//
// Por que conferir as referencias aqui: as FKs do banco so garantem que o registro EXISTE, nao de quem ele e. Sem a conferencia,
// o uuid de uma categoria, cliente, fornecedor ou projeto de OUTRO escritorio entraria no lancamento (a mesma lacuna que a
// fatia 2.3 fechou no projeto).

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

type
  TRefKind = (rkCategory, rkClient, rkSupplier, rkProject, rkBudget);

const
  MY_OFFICE = 'public.get_my_office_id()';

  // hoje no fuso do escritorio (quem usa acrescenta TzParam)
  SQL_TODAY = 'CAST(timezone(CAST(:tz AS text), now()) AS date)';

  // Lancamento com os blocos que o front recebia: categoria, cliente, fornecedor e projeto (com o cliente do projeto). Sem linha = null.
  LANC_COLUMNS =
    'l.*, ' +
    '(SELECT jsonb_build_object(''id'', c.id, ''name'', c.name, ''cor'', c.cor, ''icone'', c.icone, ''parent_id'', c.parent_id, ''dre_group'', c.dre_group, ''supplier_id'', c.supplier_id) FROM public.transaction_categories c ' +
    'WHERE c.id = l.categoria_id) AS categoria, ' +
    '(SELECT jsonb_build_object(''id'', k.id, ''name'', k.name, ''email'', k.email) FROM public.clients k ' +
    'WHERE k.id = l.cliente_id) AS cliente, ' +
    '(SELECT jsonb_build_object(''id'', s.id, ''name'', s.name) FROM public.suppliers s WHERE s.id = l.fornecedor_id) AS fornecedor, ' +
    '(SELECT jsonb_build_object(''id'', p.id, ''title'', p.title, ''nome_project'', p.nome_project, ''client_id'', p.client_id, ' +
    '''cliente'', (SELECT jsonb_build_object(''id'', k2.id, ''name'', k2.name) FROM public.clients k2 WHERE k2.id = p.client_id)) ' +
    'FROM public.projects p WHERE p.id = l.projeto_id) AS projeto';

  // O mesmo para o orcamento (a programacao): o projeto leva so id, title e o cliente, como o orcamentoService pedia.
  ORC_COLUMNS =
    'o.*, ' +
    '(SELECT jsonb_build_object(''id'', c.id, ''name'', c.name, ''cor'', c.cor, ''icone'', c.icone, ''parent_id'', c.parent_id, ''dre_group'', c.dre_group, ''supplier_id'', c.supplier_id) FROM public.transaction_categories c ' +
    'WHERE c.id = o.categoria_id) AS categoria, ' +
    '(SELECT jsonb_build_object(''id'', k.id, ''name'', k.name, ''email'', k.email) FROM public.clients k ' +
    'WHERE k.id = o.cliente_id) AS cliente, ' +
    '(SELECT jsonb_build_object(''id'', s.id, ''name'', s.name) FROM public.suppliers s WHERE s.id = o.fornecedor_id) AS fornecedor, ' +
    '(SELECT jsonb_build_object(''id'', p.id, ''title'', p.title, ''client_id'', p.client_id, ' +
    '''cliente'', (SELECT jsonb_build_object(''id'', k2.id, ''name'', k2.name) FROM public.clients k2 WHERE k2.id = p.client_id)) ' +
    'FROM public.projects p WHERE p.id = o.projeto_id) AS projeto';

function TzParam: TFwkParam;

{ O lancamento (com os blocos) ou JSON null. Dentro de RunAsUser, com a mesma ATx. }
function LancamentoJson(const ATx: IFwkTransaction; const AId: string): TJSONValue;

{ O orcamento (com a categoria) ou JSON null. }
function OrcamentoJson(const ATx: IFwkTransaction; const AId: string): TJSONValue;

{ Expressao SQL que compara nomes como o front (categoryNameKey): sem diferenca de maiusculas, acentos e espacos repetidos. }
function NameKey(const AExpr: string): string;

{ 422 se o registro nao existir NO ESCRITORIO de quem esta logado; AId vazio nao confere nada. }
procedure RequireRef(const ATx: IFwkTransaction; const AKind: TRefKind; const AId: string);

{ 422 se a categoria nao existir no escritorio ou nao for do tipo informado (receita ou despesa). }
procedure RequireCategoryType(const ATx: IFwkTransaction; const AId, ATipo: string);

{ Campo presente e diferente de null. }
function BodyHas(const ABody: TJSONObject; const AName: string): Boolean;

{ Troca o texto vazio (ou so espacos) por null, como o `|| null` do front; aparado. Ausente ou nao texto: nao muda. }
procedure NullIfEmpty(const ABody: TJSONObject; const AName: string);

{ Campo uuid opcional do corpo, minusculo; '' se ausente ou nulo; 400 se nao for uuid. }
function BodyUuid(const ABody: TJSONObject; const AName: string): string;

{ Data AAAA-MM-DD opcional do corpo; '' se ausente ou nula; 400 se nao for uma data real. }
function BodyDate(const ABody: TJSONObject; const AName: string): string;

{ Ultimo dia do mes (AAAA, MM). }
function LastDayOfMonth(const AYear, AMonth: Integer): Integer;

{ A consulta devolve alguma linha? }
function RowExists(const ATx: IFwkTransaction; const ASql: string; const AParams: TArray<TFwkParam>): Boolean;

{ Escritorio de quem esta logado (uuid em texto); '' se a pessoa nao tem escritorio. }
function MyOfficeId(const ATx: IFwkTransaction): string;

{ Trava de transacao por chave de texto: duas requisicoes com a mesma chave passam uma depois da outra (acaba o "achei que nao existia"
  entre o SELECT e o INSERT). Solta sozinha no fim da transacao. }
procedure AdvisoryLock(const ATx: IFwkTransaction; const AKey: string);

{ Chave de primeiro nivel fora da lista = 400 (pega erro de digitacao e tentativa de gravar office_id, user_id, ...). }
procedure RejectUnknownKeys(const ABody: TJSONObject; const AAllowed: array of string);

{ Item 298 R5-17 do v1: os caminhos (separados por #10) dos anexos dos lancamentos que vao sair. AWhere sobre o alias l de lancamentos
  (o escritorio ja entra). Chamar ANTES do DELETE: a linha do anexo cai em cascata, o arquivo no disco nao. }
function AnexoPaths(const ATx: IFwkTransaction; const AWhere: string; const AParams: TArray<TFwkParam>): string;

{ Apaga do disco os arquivos de AnexoPaths. Chamar DEPOIS do commit; falha num arquivo nao para os outros (fica orfao no disco). }
procedure DeleteAnexoFiles(const APaths: string);

implementation

uses
  System.DateUtils,
  TramoGlobalsU,
  TramoDbU,
  TramoQueryU,
  TramoStorageU,
  TramoUtilU;

function TzParam: TFwkParam;
begin
  Result := TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo'));
end;

function LancamentoJson(const ATx: IFwkTransaction; const AId: string): TJSONValue;
begin
  Result := QueryJson(ATx, SqlOne('SELECT ' + LANC_COLUMNS + ' FROM public.lancamentos l WHERE l.id = CAST(:id AS uuid) ' +
    'AND l.office_id = ' + MY_OFFICE), [TFwkParam.Create('id', AId)]);
end;

function OrcamentoJson(const ATx: IFwkTransaction; const AId: string): TJSONValue;
begin
  Result := QueryJson(ATx, SqlOne('SELECT ' + ORC_COLUMNS + ' FROM public.orcamentos o WHERE o.id = CAST(:id AS uuid) ' +
    'AND o.office_id = ' + MY_OFFICE), [TFwkParam.Create('id', AId)]);
end;

function NameKey(const AExpr: string): string;
const
  // 27 minusculas e 26 maiusculas acentuadas, e as letras simples correspondentes; tab e quebras de linha viram espaco
  ACCENTED = '\u00e1\u00e0\u00e2\u00e3\u00e4\u00e5\u00e9\u00e8\u00ea\u00eb\u00ed\u00ec\u00ee\u00ef\u00f3\u00f2\u00f4\u00f5\u00f6\u00fa\u00f9\u00fb\u00fc\u00fd\u00ff\u00e7\u00f1' +
    '\u00c1\u00c0\u00c2\u00c3\u00c4\u00c5\u00c9\u00c8\u00ca\u00cb\u00cd\u00cc\u00ce\u00cf\u00d3\u00d2\u00d4\u00d5\u00d6\u00da\u00d9\u00db\u00dc\u00dd\u00c7\u00d1';
  PLAIN = 'aaaaaaeeeeiiiiooooouuuuyycnAAAAAAEEEEIIIIOOOOOUUUUYCN';
begin
  Result := 'lower(btrim(regexp_replace(translate(' + AExpr + ', ' + QuotedStr(Pt(ACCENTED)) + ' || chr(9) || chr(10) || chr(13), ' +
    QuotedStr(PLAIN) + ' || ''   ''), '' +'', '' '', ''g'')))';
end;

function RefCode(const AKind: TRefKind): string;
begin
  case AKind of
    rkCategory: Result := 'REF-CATEGORY';
    rkClient: Result := 'REF-CLIENT';
    rkSupplier: Result := 'REF-SUPPLIER';
    rkProject: Result := 'REF-PROJECT';
  else
    Result := 'REF-BUDGET';
  end;
end;

function RefMessage(const AKind: TRefKind): string;
begin
  case AKind of
    rkCategory: Result := Pt('A categoria escolhida n\u00e3o existe mais neste escrit\u00f3rio (foi apagada ou trocada). Escolha a categoria de novo e salve.');
    rkClient: Result := Pt('O cliente escolhido n\u00e3o existe mais. Escolha de novo e salve.');
    rkSupplier: Result := Pt('O fornecedor escolhido n\u00e3o existe mais. Escolha de novo e salve.');
    rkProject: Result := Pt('O projeto escolhido n\u00e3o existe mais. Escolha de novo e salve.');
  else
    Result := Pt('A programa\u00e7\u00e3o escolhida n\u00e3o existe mais.');
  end;
end;

procedure RequireRef(const ATx: IFwkTransaction; const AKind: TRefKind; const AId: string);
const
  TABLES: array[TRefKind] of string = ('transaction_categories', 'clients', 'suppliers', 'projects', 'orcamentos');
var
  LRow: TFwkRow;
begin
  if AId = '' then
    Exit;
  if not GDb.QueryOne('SELECT 1 AS x FROM public.' + TABLES[AKind] + ' t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
    [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(422, RefCode(AKind), RefMessage(AKind));
  LRow.Free;
end;

procedure RequireCategoryType(const ATx: IFwkTransaction; const AId, ATipo: string);
var
  LRow: TFwkRow;
  LActual: string;
begin
  if AId = '' then
    Exit;
  if not GDb.QueryOne('SELECT t.tipo AS tipo FROM public.transaction_categories t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' +
    MY_OFFICE, [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(422, RefCode(rkCategory), RefMessage(rkCategory));
  try
    LActual := VarText(LRow['tipo']);
  finally
    LRow.Free;
  end;
  if LActual <> ATipo then
  begin
    if ATipo = 'receita' then
      raise ETramoHttp.Create(422, 'REF-CATEGORY-TYPE', Pt('A categoria escolhida \u00e9 de despesa. Escolha uma categoria de receita.'))
    else
      raise ETramoHttp.Create(422, 'REF-CATEGORY-TYPE', Pt('A categoria escolhida \u00e9 de receita. Escolha uma categoria de despesa.'));
  end;
end;

function BodyHas(const ABody: TJSONObject; const AName: string): Boolean;
var
  LValue: TJSONValue;
begin
  LValue := ABody.GetValue(AName);
  Result := (LValue <> nil) and not (LValue is TJSONNull);
end;

procedure NullIfEmpty(const ABody: TJSONObject; const AName: string);
var
  LValue: TJSONValue;
  LText: string;
begin
  LValue := ABody.GetValue(AName);
  if not (LValue is TJSONString) then
    Exit;
  LText := Trim(TJSONString(LValue).Value);
  ABody.RemovePair(AName).Free;
  if LText = '' then
    ABody.AddPair(AName, TJSONNull.Create)
  else
    ABody.AddPair(AName, LText);
end;

function BodyUuid(const ABody: TJSONObject; const AName: string): string;
var
  LValue: TJSONValue;
begin
  Result := '';
  LValue := ABody.GetValue(AName);
  if (LValue = nil) or (LValue is TJSONNull) then
    Exit;
  if not (LValue is TJSONString) or not IsUuid(TJSONString(LValue).Value) then
    raise ETramoHttp.Create(400, 'VAL-ID', Format(Pt('O campo %s deve ser um identificador (uuid)'), [AName]));
  Result := LowerCase(TJSONString(LValue).Value);
end;

function BodyDate(const ABody: TJSONObject; const AName: string): string;
var
  LValue: TJSONValue;
  LDate: TDateTime;
begin
  Result := '';
  LValue := ABody.GetValue(AName);
  if (LValue = nil) or (LValue is TJSONNull) then
    Exit;
  if not (LValue is TJSONString) or (Length(TJSONString(LValue).Value) <> 10) or not TryISO8601ToDate(TJSONString(LValue).Value, LDate) then
    raise ETramoHttp.Create(400, 'VAL-DATE', Format(Pt('O campo %s deve ser uma data AAAA-MM-DD'), [AName]));
  Result := TJSONString(LValue).Value;
end;

function LastDayOfMonth(const AYear, AMonth: Integer): Integer;
begin
  Result := DaysInAMonth(AYear, AMonth);
end;

function RowExists(const ATx: IFwkTransaction; const ASql: string; const AParams: TArray<TFwkParam>): Boolean;
var
  LRow: TFwkRow;
begin
  Result := GDb.QueryOne(ASql, AParams, LRow, ATx);
  if Result then
    LRow.Free;
end;

function MyOfficeId(const ATx: IFwkTransaction): string;
var
  LRow: TFwkRow;
begin
  Result := '';
  if GDb.QueryOne('SELECT CAST(' + MY_OFFICE + ' AS text) AS oid', nil, LRow, ATx) then
    try
      Result := VarText(LRow['oid']);
    finally
      LRow.Free;
    end;
end;

procedure AdvisoryLock(const ATx: IFwkTransaction; const AKey: string);
var
  LRow: TFwkRow;
begin
  if GDb.QueryOne('SELECT CAST(pg_advisory_xact_lock(hashtextextended(CAST(:k AS text), 0)) AS text) AS x',
    [TFwkParam.Create('k', AKey)], LRow, ATx) then
    LRow.Free;
end;

procedure RejectUnknownKeys(const ABody: TJSONObject; const AAllowed: array of string);
var
  LPair: TJSONPair;
  LKey: string;
  LOk: Boolean;
  I: Integer;
begin
  for LPair in ABody do
  begin
    LKey := LPair.JsonString.Value;
    LOk := False;
    for I := Low(AAllowed) to High(AAllowed) do
      if SameText(LKey, AAllowed[I]) then
        LOk := True;
    if not LOk then
      raise ETramoHttp.Create(400, 'VAL-FIELD', Format(Pt('O campo %s n\u00e3o pode ser enviado aqui'), [LKey]));
  end;
end;

function AnexoPaths(const ATx: IFwkTransaction; const AWhere: string; const AParams: TArray<TFwkParam>): string;
var
  LRow: TFwkRow;
begin
  Result := '';
  if GDb.QueryOne('SELECT coalesce(string_agg(a.arquivo_path, chr(10)), '''') AS p FROM public.lancamento_anexos a ' +
    'JOIN public.lancamentos l ON l.id = a.lancamento_id WHERE l.office_id = ' + MY_OFFICE + ' AND ' + AWhere, AParams, LRow, ATx) then
    try
      Result := VarText(LRow['p']);
    finally
      LRow.Free;
    end;
end;

procedure DeleteAnexoFiles(const APaths: string);
var
  LPath: string;
begin
  for LPath in APaths.Split([#10]) do
    if LPath <> '' then
      try
        StorageDelete('lancamento-anexos', NormalizeStoredPath('lancamento-anexos', LPath));
      except
      end;
end;

end.
