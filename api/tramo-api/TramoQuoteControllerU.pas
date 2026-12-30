unit TramoQuoteControllerU;

// As Cotacoes do v1 (Bloco 43, migration 011): a lista de setores do escritorio (office_quote_sectors), as cotacoes de
// cada projeto (project_quotes), os itens (project_quote_items), os fechamentos parciais (project_quote_partial_closings)
// e os setores ocultos no projeto (project_quote_hidden_sectors). Quem le e grava e o banco: a gestao grava; lancar
// cotacao exige Cotacoes no plano (Pro e Premium: o gatilho recusa com fora_do_plano); a cotacao "inteira" so uma
// fechada por setor (indice unico). O arquivo da cotacao fica em project-files, na pasta <projeto>/cotacoes/<cotacao>/
// (a regra de storage do Bloco 43: so a gestao), e sai junto com a cotacao.
// As validacoes da janela (fornecedor, datas, itens) continuam no service do front, como no v1.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU,
  TramoFilesControllerU;

type
  [MVCPath('/api/v1/quote-sectors')]
  TQuoteSectorsController = class(TTramoController)
  public
    // GET -> [{ id, name, position }] (por position, name)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure List;

    // POST { name, position } -> 201 + o setor. Nome repetido no escritorio: 409.
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure Add;

    // PATCH { name?, position? } -> o setor
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure Update;

    // POST { items: [{ id, position }] } -> { updated }: a ordem nova, tudo ou nada
    [MVCPath('/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure Reorder;

    // GET -> { cotacoes, projetos: [nome] (ate 20, mais "e mais N"), fornecedores: [nome] }: o uso, antes de tirar da lista
    [MVCPath('/($id)/usage')]
    [MVCHTTPMethod([httpGET])]
    procedure Usage;

    // DELETE -> o setor sai da lista. Em uso: o banco recusa (setor_em_uso, com a mensagem).
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure Remove;
  end;

  [MVCPath('/api/v1/quotes')]
  TQuotesController = class(TFileController)
  public
    // GET ?project_id= -> { ocultos: [sector_id], cotacoes: [{ ..., itens: [...], parciais: [...] }] } por created_at
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure Board;

    // GET -> a cotacao, com itens e parciais
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetQuote;

    // POST { project_id, sector_id, supplier_id, supplier_name, amount?, requested_on?, received_on?, prazo_entrega?,
    //   condicao_pagamento?, frete?, notes?, itens?: [{ description, quantity, unit, unit_price, total, position }] }
    //   -> 201 + a cotacao: a cotacao e os itens numa transacao
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure Add;

    // PATCH (os campos acima, menos project_id e sector_id; itens? = a lista inteira: os que tem id e sao da cotacao mudam,
    //   os sem id entram, os que nao vieram saem; com itens, o fechamento passa para os itens) -> a cotacao
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure Update;

    // DELETE -> a cotacao sai (os itens e os parciais em cascata) e o arquivo dela sai do disco
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure Remove;

    // PUT (o arquivo no corpo, ?name=&kind=) -> a cotacao: grava o arquivo (o anterior sai do disco)
    [MVCPath('/($id)/file')]
    [MVCHTTPMethod([httpPUT])]
    procedure PutFile;

    // DELETE -> a cotacao, sem o arquivo (que sai do disco)
    [MVCPath('/($id)/file')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveFile;

    // POST { closed } -> a cotacao: fecha a cotacao inteira (desfaz o fechamento de outra do mesmo setor) ou desfaz
    [MVCPath('/($id)/close')]
    [MVCHTTPMethod([httpPOST])]
    procedure SetClosed;

    // POST { close_ids, release_ids } -> { fechados, liberados }: fecha itens (e libera os de outra cotacao), numa transacao
    [MVCPath('/items/close')]
    [MVCHTTPMethod([httpPOST])]
    procedure CloseItems;

    // POST { ids } -> { desfeitos }: desfaz o fechamento dos itens
    [MVCPath('/items/reopen')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReopenItems;

    // POST { description, amount } -> 201 + o fechamento parcial
    [MVCPath('/($id)/partials')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddPartial;

    [MVCPath('/partials/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemovePartial;

    // POST { project_id, sector_id } -> oculta o setor no projeto (ja oculto = sucesso)
    [MVCPath('/hidden')]
    [MVCHTTPMethod([httpPOST])]
    procedure Hide;

    // DELETE ?project_id=&sector_id= -> mostra o setor no projeto
    [MVCPath('/hidden')]
    [MVCHTTPMethod([httpDELETE])]
    procedure Show;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoQueryU,
  TramoStorageU,
  TramoUsageU,
  TramoUtilU;

const
  QUOTE_BUCKET = 'project-files';
  QUOTE_JSON =
    'SELECT q.id, q.sector_id, q.project_id, q.supplier_id, q.supplier_name, q.amount, q.requested_on, q.received_on, ' +
    'q.prazo_entrega, q.condicao_pagamento, q.frete, q.notes, q.file_path, q.file_name, q.file_kind, q.file_size, q.closed_at, q.created_at, ' +
    'coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', i.id, ''quote_id'', i.quote_id, ''description'', i.description, ' +
    '''quantity'', i.quantity, ''unit'', i.unit, ''unit_price'', i.unit_price, ''total'', i.total, ''position'', i.position, ' +
    '''closed_at'', i.closed_at) ORDER BY i.position) FROM public.project_quote_items i WHERE i.quote_id = q.id), CAST(''[]'' AS jsonb)) AS itens, ' +
    'coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', s.id, ''quote_id'', s.quote_id, ''description'', s.description, ' +
    '''amount'', s.amount, ''created_at'', s.created_at) ORDER BY s.created_at) FROM public.project_quote_partial_closings s ' +
    'WHERE s.quote_id = q.id), CAST(''[]'' AS jsonb)) AS parciais FROM public.project_quotes q ';

function SectorFields: TArray<TPatchField>;
begin
  SetLength(Result, 2);
  Result[0] := PF('name', pkText);
  Result[1] := PF('position', pkNumber);
end;

function QuoteFields(const AWithKeys: Boolean): TArray<TPatchField>;
var
  N: Integer;
begin
  SetLength(Result, 12);
  N := 0;
  if AWithKeys then
  begin
    Result[N] := PF('project_id', pkUuid); Inc(N);
    Result[N] := PF('sector_id', pkUuid); Inc(N);
  end;
  Result[N] := PF('supplier_id', pkUuid); Inc(N);
  Result[N] := PF('supplier_name', pkText); Inc(N);
  Result[N] := PF('amount', pkNumber); Inc(N);
  Result[N] := PF('requested_on', pkDate); Inc(N);
  Result[N] := PF('received_on', pkDate); Inc(N);
  Result[N] := PF('prazo_entrega', pkText); Inc(N);
  Result[N] := PF('condicao_pagamento', pkText); Inc(N);
  Result[N] := PF('frete', pkText); Inc(N);
  Result[N] := PF('notes', pkText); Inc(N);
  SetLength(Result, N);
end;

function ItemFields: TArray<TPatchField>;
begin
  SetLength(Result, 6);
  Result[0] := PF('description', pkText);
  Result[1] := PF('quantity', pkNumber);
  Result[2] := PF('unit', pkText);
  Result[3] := PF('unit_price', pkNumber);
  Result[4] := PF('total', pkNumber);
  Result[5] := PF('position', pkNumber);
end;

// A primeira coluna da primeira linha, como texto ('' sem linha).
function QueryText(const ATx: IFwkTransaction; const ASql: string; const AParams: TArray<TFwkParam>): string;
var
  LRow: TFwkRow;
begin
  Result := '';
  if GDb.QueryOne(ASql, AParams, LRow, ATx) then
    try
      Result := VarText(LRow['v']);
    finally
      LRow.Free;
    end;
end;

function ReadQuote(const ATx: IFwkTransaction; const AId: string): TJSONValue;
begin
  Result := QueryJson(ATx, SqlOne(QUOTE_JSON + 'WHERE q.id = CAST(:id AS uuid) AND q.office_id = public.get_my_office_id()'),
    [TFwkParam.Create('id', AId)]);
  if Result is TJSONNull then
  begin
    Result.Free;
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Cota\u00e7\u00e3o n\u00e3o encontrada.'));
  end;
end;

// Grava a lista inteira de itens da cotacao: os que tem id da cotacao mudam, os outros entram, os que nao vieram saem.
procedure SyncItems(const ATx: IFwkTransaction; const AQuoteId: string; const AItems: TJSONArray);
var
  LItem: TJSONValue;
  LObj: TJSONObject;
  LId, LSet, LCols, LVals, LKeep: string;
  LParams: TArray<TFwkParam>;
begin
  LKeep := '';
  for LItem in AItems do
  begin
    if not (LItem is TJSONObject) then
      raise ETramoHttp.Create(400, 'VAL-ITENS', Pt('Item inv\u00e1lido'));
    LObj := TJSONObject(LItem.Clone);
    try
      LId := JsonStr(LObj, 'id');
      LObj.RemovePair('id').Free;
      LObj.RemovePair('closed_at').Free;
      LObj.RemovePair('quote_id').Free;
      if (LId <> '') and IsUuid(LId) and (GDb.Execute('UPDATE public.project_quote_items i SET ' + BuildPatch(LObj, ItemFields, LParams) +
        ' WHERE i.id = CAST(:item_id AS uuid) AND i.quote_id = CAST(:quote_id AS uuid)',
        LParams + [TFwkParam.Create('item_id', LId), TFwkParam.Create('quote_id', AQuoteId)], ATx) > 0) then
      begin
        LKeep := LKeep + ',' + LowerCase(LId);
        Continue;
      end;
      // novo: o fechamento acompanha o da cotacao (que passa para os itens, abaixo)
      BuildInsert(LObj, ItemFields, LCols, LVals, LParams);
      LId := QueryText(ATx, 'INSERT INTO public.project_quote_items (quote_id, office_id, closed_at, ' + LCols + ') ' +
        'SELECT q.id, q.office_id, q.closed_at, ' + LVals + ' FROM public.project_quotes q WHERE q.id = CAST(:quote_id AS uuid) RETURNING CAST(id AS text) AS v',
        LParams + [TFwkParam.Create('quote_id', AQuoteId)]);
      LKeep := LKeep + ',' + LowerCase(LId);
    finally
      LObj.Free;
    end;
  end;
  LSet := Copy(LKeep, 2, MaxInt);
  GDb.Execute('DELETE FROM public.project_quote_items i WHERE i.quote_id = CAST(:quote_id AS uuid) ' +
    'AND (:keep = '''' OR NOT (i.id = ANY(CAST(string_to_array(:keep, '','') AS uuid[]))))',
    [TFwkParam.Create('quote_id', AQuoteId), TFwkParam.Create('keep', LSet)], ATx);
  if AItems.Count > 0 then
    GDb.Execute('UPDATE public.project_quotes q SET closed_at = NULL WHERE q.id = CAST(:quote_id AS uuid) AND q.closed_at IS NOT NULL',
      [TFwkParam.Create('quote_id', AQuoteId)], ATx);
end;

{ TQuoteSectorsController }

procedure TQuoteSectorsController.List;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT s.id, s.name, s.position FROM public.office_quote_sectors s WHERE s.office_id = public.get_my_office_id()',
      'x.position, x.name'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TQuoteSectorsController.Add;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    TrimRequired(LBody, 'name', 120);
    RenderCreated(InsertRow(LCaller.UserId, rlNone, 'office_quote_sectors', SectorFields, LBody, 'office_id', 'public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TQuoteSectorsController.Update;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('name') <> nil then
      TrimRequired(LBody, 'name', 120);
    RenderOk(PatchRow(LCaller.UserId, rlNone, 'office_quote_sectors', SectorFields, LBody, PathUuid('id'), 'r.office_id = public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TQuoteSectorsController.Reorder;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
  LList: TJSONValue;
  LCount: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LList := LBody.GetValue('items');
    if not (LList is TJSONArray) or (TJSONArray(LList).Count > 500) then
      raise ETramoHttp.Create(400, 'VAL-LIST', Pt('items deve ser uma lista (at\u00e9 500 itens)'));
    LCount := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LItem: TJSONValue;
        LPos: Integer;
      begin
        for LItem in TJSONArray(LList) do
        begin
          if not (LItem is TJSONObject) or not IsUuid(JsonStr(TJSONObject(LItem), 'id')) or not BodyInt(TJSONObject(LItem), 'position', LPos) then
            raise ETramoHttp.Create(400, 'VAL-LIST', Pt('Cada item precisa de id e position'));
          Inc(LCount, GDb.Execute('UPDATE public.office_quote_sectors s SET position = CAST(:p AS integer) ' +
            'WHERE s.id = CAST(:id AS uuid) AND s.office_id = public.get_my_office_id()',
            [TFwkParam.Create('p', IntToStr(LPos)), TFwkParam.Create('id', JsonStr(TJSONObject(LItem), 'id'))], ATx));
        end;
      end);
    LResult := TJSONObject.Create;
    LResult.AddPair('updated', TJSONNumber.Create(LCount));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TQuoteSectorsController.Usage;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(' +
      '''cotacoes'', (SELECT count(*) FROM public.project_quotes q WHERE q.sector_id = CAST(:s AS uuid) AND q.office_id = public.get_my_office_id()), ' +
      '''projetos'', coalesce((SELECT jsonb_agg(n ORDER BY n) FROM (SELECT DISTINCT coalesce(NULLIF(p.nome_project, ''''), NULLIF(p.title, ''''), ''Projeto'') AS n ' +
      'FROM public.project_quotes q JOIN public.projects p ON p.id = q.project_id WHERE q.sector_id = CAST(:s AS uuid) ' +
      'AND q.office_id = public.get_my_office_id()) z), CAST(''[]'' AS jsonb)), ' +
      '''fornecedores'', coalesce((SELECT jsonb_agg(f.name ORDER BY f.name) FROM public.suppliers f WHERE f.office_id = public.get_my_office_id() ' +
      'AND CAST(:s AS uuid) = ANY(f.quote_sector_ids)), CAST(''[]'' AS jsonb))) AS text) AS j',
      [TFwkParam.Create('s', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TQuoteSectorsController.Remove;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(DeleteRow(LCaller.UserId, rlNone, 'office_quote_sectors', PathUuid('id'), 'r.office_id = public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ TQuotesController }

procedure TQuotesController.Board;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(' +
      '''ocultos'', coalesce((SELECT jsonb_agg(h.sector_id) FROM public.project_quote_hidden_sectors h WHERE h.project_id = CAST(:p AS uuid) ' +
      'AND h.office_id = public.get_my_office_id()), CAST(''[]'' AS jsonb)), ' +
      '''cotacoes'', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at, x.id) FROM (' + QUOTE_JSON +
      'WHERE q.project_id = CAST(:p AS uuid) AND q.office_id = public.get_my_office_id()) x), CAST(''[]'' AS jsonb))) AS text) AS j',
      [TFwkParam.Create('p', QueryUuid('project_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TQuotesController.GetQuote;
var
  LCaller: TTramoCaller;
  LResult: TJSONValue;
  LId: string;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        LResult := ReadQuote(ATx, LId);
      end);
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TQuotesController.Add;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LItems: TJSONPair;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LItems := LBody.RemovePair('itens');
    try
      if (LItems <> nil) and not (LItems.JsonValue is TJSONArray) then
        raise ETramoHttp.Create(400, 'VAL-ITENS', Pt('itens deve ser uma lista'));
      RunAsUser(GDb, LCaller.UserId,
        procedure(const ATx: IFwkTransaction)
        var
          LCols, LVals, LId: string;
          LParams: TArray<TFwkParam>;
        begin
          BuildInsert(LBody, QuoteFields(True), LCols, LVals, LParams);
          if LCols = '' then
            raise ETramoHttp.Create(400, 'VAL-EMPTY', Pt('Nenhum campo para gravar'));
          LId := QueryText(ATx, 'INSERT INTO public.project_quotes (office_id, ' + LCols + ') VALUES (public.get_my_office_id(), ' + LVals + ') RETURNING CAST(id AS text) AS v',
            LParams);
          if (LItems <> nil) and (TJSONArray(LItems.JsonValue).Count > 0) then
            SyncItems(ATx, LId, TJSONArray(LItems.JsonValue));
          LResult := ReadQuote(ATx, LId);
        end);
    finally
      LItems.Free;
    end;
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TQuotesController.Update;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LItems: TJSONPair;
  LResult: TJSONValue;
  LId: string;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LItems := LBody.RemovePair('itens');
    try
      if (LItems <> nil) and not (LItems.JsonValue is TJSONArray) then
        raise ETramoHttp.Create(400, 'VAL-ITENS', Pt('itens deve ser uma lista'));
      RunAsUser(GDb, LCaller.UserId,
        procedure(const ATx: IFwkTransaction)
        var
          LParams: TArray<TFwkParam>;
          LSet: string;
        begin
          if LBody.Count > 0 then
          begin
            LSet := BuildPatch(LBody, QuoteFields(False), LParams);
            if GDb.Execute('UPDATE public.project_quotes q SET ' + LSet + ' WHERE q.id = CAST(:quote_id AS uuid) AND q.office_id = public.get_my_office_id()',
              LParams + [TFwkParam.Create('quote_id', LId)], ATx) = 0 then
              raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Nada foi alterado (a cota\u00e7\u00e3o n\u00e3o existe mais ou falta permiss\u00e3o).'));
          end;
          if LItems <> nil then
            SyncItems(ATx, LId, TJSONArray(LItems.JsonValue));
          LResult := ReadQuote(ATx, LId);
        end);
    finally
      LItems.Free;
    end;
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TQuotesController.Remove;
var
  LCaller: TTramoCaller;
  LPath: string;
  LResult: TJSONObject;
begin
  try
    LCaller := Authenticate;
    LPath := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if not GDb.QueryOne('DELETE FROM public.project_quotes q WHERE q.id = CAST(:id AS uuid) AND q.office_id = public.get_my_office_id() ' +
          'RETURNING coalesce(q.file_path, '''') AS p', [TFwkParam.Create('id', PathUuid('id'))], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Nada foi exclu\u00eddo (a cota\u00e7\u00e3o n\u00e3o existe mais ou falta permiss\u00e3o).'));
        try
          LPath := VarText(LRow['p']);
        finally
          LRow.Free;
        end;
      end);
    if LPath <> '' then
      StorageDelete(QUOTE_BUCKET, LPath);
    LResult := TJSONObject.Create;
    LResult.AddPair('deleted', TJSONBool.Create(True));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TQuotesController.PutFile;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LMime, LId, LName, LKind, LPath, LOld: string;
  LBytes: TBytes;
  LResult: TJSONValue;
begin
  LResult := nil;
  LPath := '';
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LName := UploadName;
    LKind := LowerCase(Trim(Context.Request.QueryStringParam('kind')));
    if (LKind = '') or (LKind = 'outro') then
      LKind := '';
    LBytes := ReadUpload(QUOTE_BUCKET, LBucket, LMime);
    RequireStorageSpace(LCaller.UserId, '', Length(LBytes));
    LOld := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LProject: string;
      begin
        // a pasta das cotacoes e da gestao (a regra de storage do Bloco 43)
        RequireRule(ATx, rlProjectsManage);
        if not GDb.QueryOne('SELECT CAST(q.project_id AS text) AS p, coalesce(q.file_path, '''') AS f FROM public.project_quotes q ' +
          'WHERE q.id = CAST(:id AS uuid) AND q.office_id = public.get_my_office_id() FOR UPDATE', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Cota\u00e7\u00e3o n\u00e3o encontrada.'));
        try
          LProject := VarText(LRow['p']);
          LOld := VarText(LRow['f']);
        finally
          LRow.Free;
        end;
        LPath := LProject + '/cotacoes/' + LId + '/' + UploadStamp + '_' + SafeFileName(LName);
        if GDb.Execute('UPDATE public.project_quotes q SET file_path = :fp, file_name = :fn, file_kind = NULLIF(:fk, ''''), ' +
          'file_size = CAST(:fs AS bigint) WHERE q.id = CAST(:id AS uuid)',
          [TFwkParam.Create('fp', LPath), TFwkParam.Create('fn', LName), TFwkParam.Create('fk', LKind),
           TFwkParam.Create('fs', IntToStr(Length(LBytes))), TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        // o arquivo vai ao disco dentro da transacao: se a gravacao falhar, a linha nao muda
        StoragePut(QUOTE_BUCKET, LPath, LBytes);
        LResult := ReadQuote(ATx, LId);
      end);
    if (LOld <> '') and (LOld <> LPath) then
      StorageDelete(QUOTE_BUCKET, LOld);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      // a linha voltou ao que era: o arquivo novo, se chegou a ir ao disco, sai
      if LPath <> '' then
        try
          StorageDelete(QUOTE_BUCKET, LPath);
        except
        end;
      RenderException(E);
    end;
  end;
end;

procedure TQuotesController.RemoveFile;
var
  LCaller: TTramoCaller;
  LId, LOld: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LOld := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        RequireRule(ATx, rlProjectsManage);
        if not GDb.QueryOne('UPDATE public.project_quotes q SET file_path = NULL, file_name = NULL, file_kind = NULL, file_size = NULL ' +
          'WHERE q.id = CAST(:id AS uuid) AND q.office_id = public.get_my_office_id() ' +
          'RETURNING coalesce((SELECT o.file_path FROM public.project_quotes o WHERE o.id = q.id), '''') AS f',
          [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Cota\u00e7\u00e3o n\u00e3o encontrada.'));
        try
          LOld := VarText(LRow['f']);
        finally
          LRow.Free;
        end;
        LResult := ReadQuote(ATx, LId);
      end);
    if LOld <> '' then
      StorageDelete(QUOTE_BUCKET, LOld);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

procedure TQuotesController.SetClosed;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LClosed: TJSONValue;
  LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LClosed := LBody.GetValue('closed');
    if not (LClosed is TJSONBool) then
      raise ETramoHttp.Create(400, 'VAL-CLOSED', Pt('closed deve ser verdadeiro ou falso'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        if TJSONBool(LClosed).AsBoolean then
        begin
          // so uma cotacao inteira fechada por setor do projeto: a outra fechada deixa de estar
          GDb.Execute('UPDATE public.project_quotes o SET closed_at = NULL FROM public.project_quotes q ' +
            'WHERE q.id = CAST(:id AS uuid) AND q.office_id = public.get_my_office_id() AND o.project_id = q.project_id ' +
            'AND o.sector_id = q.sector_id AND o.id <> q.id AND o.closed_at IS NOT NULL', [TFwkParam.Create('id', LId)], ATx);
          if GDb.Execute('UPDATE public.project_quotes q SET closed_at = now() WHERE q.id = CAST(:id AS uuid) AND q.office_id = public.get_my_office_id()',
            [TFwkParam.Create('id', LId)], ATx) = 0 then
            raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Nada foi alterado (a cota\u00e7\u00e3o n\u00e3o existe mais ou falta permiss\u00e3o).'));
        end
        else if GDb.Execute('UPDATE public.project_quotes q SET closed_at = NULL WHERE q.id = CAST(:id AS uuid) AND q.office_id = public.get_my_office_id()',
          [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Nada foi alterado (a cota\u00e7\u00e3o n\u00e3o existe mais ou falta permiss\u00e3o).'));
        LResult := ReadQuote(ATx, LId);
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TQuotesController.CloseItems;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
  LClose, LRelease: string;
  LFechados, LLiberados: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LClose := BodyIdList(LBody, 'close_ids', 500);
    LRelease := BodyIdList(LBody, 'release_ids', 500);
    LFechados := 0;
    LLiberados := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        if LRelease <> '' then
          LLiberados := GDb.Execute('UPDATE public.project_quote_items i SET closed_at = NULL WHERE i.office_id = public.get_my_office_id() ' +
            'AND i.closed_at IS NOT NULL AND i.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', [TFwkParam.Create('ids', LRelease)], ATx);
        if LClose <> '' then
          LFechados := GDb.Execute('UPDATE public.project_quote_items i SET closed_at = now() WHERE i.office_id = public.get_my_office_id() ' +
            'AND i.closed_at IS NULL AND i.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', [TFwkParam.Create('ids', LClose)], ATx);
      end);
    LResult := TJSONObject.Create;
    LResult.AddPair('fechados', TJSONNumber.Create(LFechados));
    LResult.AddPair('liberados', TJSONNumber.Create(LLiberados));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TQuotesController.ReopenItems;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
  LIds: string;
  LCount: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LIds := BodyIdList(LBody, 'ids', 500);
    LCount := 0;
    if LIds <> '' then
      LCount := ExecAsUser(LCaller.UserId, rlNone, 'UPDATE public.project_quote_items i SET closed_at = NULL WHERE i.office_id = public.get_my_office_id() ' +
        'AND i.closed_at IS NOT NULL AND i.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', [TFwkParam.Create('ids', LIds)]);
    LResult := TJSONObject.Create;
    LResult.AddPair('desfeitos', TJSONNumber.Create(LCount));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TQuotesController.AddPartial;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LFields: TArray<TPatchField>;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    SetLength(LFields, 2);
    LFields[0] := PF('description', pkText);
    LFields[1] := PF('amount', pkNumber);
    TrimRequired(LBody, 'description', 300);
    RenderCreated(InsertRow(LCaller.UserId, rlNone, 'project_quote_partial_closings', LFields, LBody,
      'quote_id, office_id', 'CAST(''' + PathUuid('id') + ''' AS uuid), public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TQuotesController.RemovePartial;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(DeleteRow(LCaller.UserId, rlNone, 'project_quote_partial_closings', PathUuid('id'), 'r.office_id = public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TQuotesController.Hide;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
  LProject, LSector: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LProject := JsonStr(LBody, 'project_id');
    LSector := JsonStr(LBody, 'sector_id');
    if not IsUuid(LProject) or not IsUuid(LSector) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe o projeto e o setor'));
    ExecAsUser(LCaller.UserId, rlNone, 'INSERT INTO public.project_quote_hidden_sectors (project_id, sector_id, office_id) ' +
      'VALUES (CAST(:p AS uuid), CAST(:s AS uuid), public.get_my_office_id()) ON CONFLICT DO NOTHING',
      [TFwkParam.Create('p', LProject), TFwkParam.Create('s', LSector)]);
    LResult := TJSONObject.Create;
    LResult.AddPair('hidden', TJSONBool.Create(True));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TQuotesController.Show;
var
  LCaller: TTramoCaller;
  LResult: TJSONObject;
begin
  try
    LCaller := Authenticate;
    ExecAsUser(LCaller.UserId, rlNone, 'DELETE FROM public.project_quote_hidden_sectors h WHERE h.project_id = CAST(:p AS uuid) ' +
      'AND h.sector_id = CAST(:s AS uuid) AND h.office_id = public.get_my_office_id()',
      [TFwkParam.Create('p', QueryUuid('project_id')), TFwkParam.Create('s', QueryUuid('sector_id'))]);
    LResult := TJSONObject.Create;
    LResult.AddPair('hidden', TJSONBool.Create(False));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
