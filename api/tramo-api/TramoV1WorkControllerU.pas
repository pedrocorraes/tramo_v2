unit TramoV1WorkControllerU;

// O trabalho do dia a dia que o v1 ganhou em 12/11/2026 (migration 011):
//  - /api/v1/sector-meetings: as atas de reuniao dos setores do Escritorio (Bloco 44, office_sector_meetings). So a
//    gestao le e grava (o banco recusa os outros); o escritorio e quem escreveu vem do gatilho do banco.
//  - /api/v1/personal-board: o Meu Kanban, o quadro pessoal de cada pessoa (Blocos 45 e 47: colunas, cartoes com
//    data/horario/cor/checklist e a repeticao). So o dono le e grava (RLS por user_id); o gatilho preenche o dono.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/sector-meetings')]
  TSectorMeetingsController = class(TTramoController)
  public
    // GET ?sector_id= -> [{ id, title, date, content, created_by }] da mais recente para a mais antiga
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure List;

    // GET ?sector_id= -> { count }: quantas atas o setor tem (a janela de excluir o setor avisa que elas saem junto)
    [MVCPath('/count')]
    [MVCHTTPMethod([httpGET])]
    procedure Count;

    // POST { sector_id, title, date, content } -> 201 + a ata
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure Add;

    // PATCH { title?, date?, content? } -> a ata
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure Update;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure Remove;
  end;

  [MVCPath('/api/v1/project-deletion')]
  TProjectDeletionController = class(TTramoController)
  public
    // GET -> { tarefas, task_ids, arquivos, pastas, referencias, eletros, atas, briefings, etapasObra, notasObra, convidados,
    //   propostas, cotacoes, arquivosNoArmazenamento, lancamentos, previstos }: o que a exclusao do projeto leva (a janela
    //   do Item 299). As horas a tela soma pelas tarefas (task_ids). A exclusao e o DELETE /projects/{id}.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure Impact;
  end;

  [MVCPath('/api/v1/finance-reports')]
  TFinanceReportsController = class(TTramoController)
  public
    // GET -> { de, ate }: os anos que os relatorios oferecem (do inicio do Financeiro ou do primeiro lancamento, pelo
    //   vencimento ou pelo pagamento, ate o ultimo ou o ano que vem). So o Socio Titular e o Socio-administrador.
    [MVCPath('/years')]
    [MVCHTTPMethod([httpGET])]
    procedure Years;
  end;

  [MVCPath('/api/v1/proposal-tasks')]
  TProposalTasksController = class(TTramoController)
  public
    // GET -> { column: { id, title, order_index } | null, archived }: a fase Geral do projeto e quantas tarefas dela
    //   estao arquivadas (a proposta perdida guarda as tarefas abertas da Geral, Item 304 do v1)
    [MVCPath('/($projectId)')]
    [MVCHTTPMethod([httpGET])]
    procedure General;

    // POST { lost_at } -> { archived }: arquiva (archived_at = lost_at) as tarefas abertas da Geral, numa transacao
    [MVCPath('/($projectId)/archive')]
    [MVCHTTPMethod([httpPOST])]
    procedure Archive;

    // POST { lost_at } -> { restored }: desarquiva as tarefas da Geral arquivadas com aquele lost_at
    [MVCPath('/($projectId)/restore')]
    [MVCHTTPMethod([httpPOST])]
    procedure Restore;
  end;

  [MVCPath('/api/v1/personal-board')]
  TPersonalBoardController = class(TTramoController)
  public
    // GET -> { columns: [...], cards: [...], series: [...] }: o quadro inteiro de quem esta logado
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure Board;

    // POST { title, position } -> 201 + a coluna
    [MVCPath('/columns')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddColumn;

    // PATCH { title?, position? } -> a coluna
    [MVCPath('/columns/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateColumn;

    // POST { items: [{ id, position }] } -> { updated }: a ordem nova inteira, tudo ou nada
    [MVCPath('/columns/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReorderColumns;

    // DELETE -> a coluna sai com os cartoes (cascata no banco)
    [MVCPath('/columns/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveColumn;

    // DELETE -> { deleted }: os cartoes concluidos da coluna
    [MVCPath('/columns/($id)/done-cards')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveDoneCards;

    // POST { column_id, title, position } -> 201 + o cartao
    [MVCPath('/cards')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddCard;

    // PATCH { title?, note?, due_date?, start_time?, end_time?, color?, checklist?, column_id?, position? } -> o cartao
    [MVCPath('/cards/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateCard;

    // POST { moves: [{ id, column_id, position }] } -> { updated }: arrastar, tudo ou nada
    [MVCPath('/cards/move')]
    [MVCHTTPMethod([httpPOST])]
    procedure MoveCards;

    [MVCPath('/cards/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveCard;

    // POST { done, today: 'AAAA-MM-DD' } -> { next_date, ended }: a bolinha (funcao personal_card_set_done; a repeticao
    //   cria o proximo cartao a partir de "hoje" no aparelho da pessoa)
    [MVCPath('/cards/($id)/done')]
    [MVCHTTPMethod([httpPOST])]
    procedure SetDone;

    // POST { card_id, frequency, end_type, end_date?, end_count?, anchor_day } -> 201 + a serie: liga a repeticao no
    //   cartao (a serie nova, com o cartao como o 1o), numa transacao
    [MVCPath('/series')]
    [MVCHTTPMethod([httpPOST])]
    procedure StartSeries;

    // PATCH { frequency?, end_type?, end_date?, end_count?, anchor_day?, active? } -> a serie (active=false para a repeticao)
    [MVCPath('/series/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateSeries;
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
  TramoUtilU;

const
  MEETING_COLS = 'm.id, m.title, m.date, coalesce(m.content, '''') AS content, m.created_by';
  CARD_COLS = 'c.id, c.column_id, c.title, coalesce(c.note, '''') AS note, c.due_date, to_char(c.start_time, ''HH24:MI'') AS start_time, ' +
    'to_char(c.end_time, ''HH24:MI'') AS end_time, c.color, c.position, c.done_at, coalesce(c.checklist, CAST(''[]'' AS jsonb)) AS checklist, ' +
    'c.series_id, c.occurrence';
  SERIES_COLS = 's.id, s.frequency, s.end_type, s.end_date, s.end_count, s.anchor_day, s.created_count, s.active';

function MeetingFields: TArray<TPatchField>;
begin
  SetLength(Result, 4);
  Result[0] := PF('sector_id', pkUuid);
  Result[1] := PF('title', pkText);
  Result[2] := PF('date', pkTimestamp);
  Result[3] := PF('content', pkText);
end;

function ColumnFields: TArray<TPatchField>;
begin
  SetLength(Result, 2);
  Result[0] := PF('title', pkText);
  Result[1] := PF('position', pkNumber);
end;

function CardFields: TArray<TPatchField>;
begin
  SetLength(Result, 9);
  Result[0] := PF('column_id', pkUuid);
  Result[1] := PF('title', pkText);
  Result[2] := PF('note', pkText);
  Result[3] := PF('due_date', pkDate);
  Result[4] := PF('start_time', pkTime);
  Result[5] := PF('end_time', pkTime);
  Result[6] := PF('color', pkText);
  Result[7] := PF('checklist', pkJson);
  Result[8] := PF('position', pkNumber);
end;

function SeriesFields: TArray<TPatchField>;
begin
  SetLength(Result, 6);
  Result[0] := PF('frequency', pkText);
  Result[1] := PF('end_type', pkText);
  Result[2] := PF('end_date', pkDate);
  Result[3] := PF('end_count', pkNumber);
  Result[4] := PF('anchor_day', pkNumber);
  Result[5] := PF('active', pkBool);
end;

{ TSectorMeetingsController }

procedure TSectorMeetingsController.List;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + MEETING_COLS + ', m.created_at FROM public.office_sector_meetings m ' +
      'WHERE m.sector_id = CAST(:s AS uuid) AND m.office_id = public.get_my_office_id()',
      'x.date DESC, x.created_at DESC'), [TFwkParam.Create('s', QueryUuid('sector_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TSectorMeetingsController.Count;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''count'', count(*)) AS text) AS j FROM public.office_sector_meetings m ' +
      'WHERE m.sector_id = CAST(:s AS uuid) AND m.office_id = public.get_my_office_id()', [TFwkParam.Create('s', QueryUuid('sector_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TSectorMeetingsController.Add;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('sector_id') = nil then
      raise ETramoHttp.Create(400, 'VAL-SECTOR', Pt('Informe o setor'));
    // o escritorio e quem escreveu: o gatilho a00_office_sector_meetings_preencher
    RenderCreated(InsertRow(LCaller.UserId, rlNone, 'office_sector_meetings', MeetingFields, LBody, '', ''));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TSectorMeetingsController.Update;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('sector_id') <> nil then
      raise ETramoHttp.Create(400, 'VAL-FIELD', Pt('Campo n\u00e3o permitido: ') + 'sector_id');
    RenderOk(PatchRow(LCaller.UserId, rlNone, 'office_sector_meetings', MeetingFields, LBody, PathUuid('id'),
      'r.office_id = public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TSectorMeetingsController.Remove;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(DeleteRow(LCaller.UserId, rlNone, 'office_sector_meetings', PathUuid('id'), 'r.office_id = public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ TPersonalBoardController }

procedure TPersonalBoardController.Board;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(' +
      '''columns'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', k.id, ''title'', k.title, ''position'', k.position) ' +
      'ORDER BY k.position, k.created_at) FROM public.personal_board_columns k WHERE k.user_id = auth.uid()), CAST(''[]'' AS jsonb)), ' +
      '''cards'', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.position) FROM (SELECT ' + CARD_COLS +
      ' FROM public.personal_board_cards c WHERE c.user_id = auth.uid()) x), CAST(''[]'' AS jsonb)), ' +
      '''series'', coalesce((SELECT jsonb_agg(to_jsonb(y)) FROM (SELECT ' + SERIES_COLS +
      ' FROM public.personal_board_series s WHERE s.user_id = auth.uid()) y), CAST(''[]'' AS jsonb))) AS text) AS j', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TPersonalBoardController.AddColumn;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    TrimRequired(LBody, 'title', 120);
    RenderCreated(InsertRow(LCaller.UserId, rlNone, 'personal_board_columns', ColumnFields, LBody,
      'office_id', 'public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TPersonalBoardController.UpdateColumn;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('title') <> nil then
      TrimRequired(LBody, 'title', 120);
    RenderOk(PatchRow(LCaller.UserId, rlNone, 'personal_board_columns', ColumnFields, LBody, PathUuid('id'), 'r.user_id = auth.uid()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

// Atualiza a posicao (e a coluna, se ATable for de cartoes) de cada item da lista, numa transacao: tudo ou nada.
procedure ApplyPositions(const AUserId, ATable, AListName: string; const ABody: TJSONObject; const AWithColumn: Boolean; out ACount: Integer);
var
  LList: TJSONValue;
  LCount: Integer;
begin
  LList := ABody.GetValue(AListName);
  if not (LList is TJSONArray) or (TJSONArray(LList).Count = 0) or (TJSONArray(LList).Count > 500) then
    raise ETramoHttp.Create(400, 'VAL-LIST', Format(Pt('%s deve ser uma lista (at\u00e9 500 itens)'), [AListName]));
  LCount := 0;
  RunAsUser(GDb, AUserId,
    procedure(const ATx: IFwkTransaction)
    var
      LItem: TJSONValue;
      LId, LCol: string;
      LPos: Integer;
    begin
      for LItem in TJSONArray(LList) do
      begin
        if not (LItem is TJSONObject) then
          raise ETramoHttp.Create(400, 'VAL-LIST', Pt('Item inv\u00e1lido'));
        LId := JsonStr(TJSONObject(LItem), 'id');
        if not IsUuid(LId) or not BodyInt(TJSONObject(LItem), 'position', LPos) then
          raise ETramoHttp.Create(400, 'VAL-LIST', Pt('Cada item precisa de id e position'));
        if AWithColumn then
        begin
          LCol := JsonStr(TJSONObject(LItem), 'column_id');
          if not IsUuid(LCol) then
            raise ETramoHttp.Create(400, 'VAL-LIST', Pt('Cada cart\u00e3o precisa de column_id'));
          if GDb.Execute('UPDATE public.' + ATable + ' r SET column_id = CAST(:c AS uuid), position = CAST(:p AS integer) ' +
            'WHERE r.id = CAST(:id AS uuid) AND r.user_id = auth.uid()',
            [TFwkParam.Create('c', LCol), TFwkParam.Create('p', IntToStr(LPos)), TFwkParam.Create('id', LId)], ATx) = 0 then
            raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Nada foi alterado (o item n\u00e3o existe mais).'));
        end
        else if GDb.Execute('UPDATE public.' + ATable + ' r SET position = CAST(:p AS integer) WHERE r.id = CAST(:id AS uuid) AND r.user_id = auth.uid()',
          [TFwkParam.Create('p', IntToStr(LPos)), TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Nada foi alterado (o item n\u00e3o existe mais).'));
        Inc(LCount);
      end;
    end);
  ACount := LCount;
end;

procedure TPersonalBoardController.ReorderColumns;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
  LCount: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    ApplyPositions(LCaller.UserId, 'personal_board_columns', 'items', LBody, False, LCount);
    LResult := TJSONObject.Create;
    LResult.AddPair('updated', TJSONNumber.Create(LCount));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TPersonalBoardController.RemoveColumn;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(DeleteRow(LCaller.UserId, rlNone, 'personal_board_columns', PathUuid('id'), 'r.user_id = auth.uid()'));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TPersonalBoardController.RemoveDoneCards;
var
  LCaller: TTramoCaller;
  LCount: Integer;
  LResult: TJSONObject;
begin
  try
    LCaller := Authenticate;
    LCount := ExecAsUser(LCaller.UserId, rlNone,
      'DELETE FROM public.personal_board_cards c WHERE c.column_id = CAST(:k AS uuid) AND c.user_id = auth.uid() AND c.done_at IS NOT NULL',
      [TFwkParam.Create('k', PathUuid('id'))]);
    LResult := TJSONObject.Create;
    LResult.AddPair('deleted', TJSONNumber.Create(LCount));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TPersonalBoardController.AddCard;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    TrimRequired(LBody, 'title', 300);
    if LBody.GetValue('column_id') = nil then
      raise ETramoHttp.Create(400, 'VAL-COLUMN', Pt('Informe a coluna'));
    RenderCreated(InsertRow(LCaller.UserId, rlNone, 'personal_board_cards', CardFields, LBody, 'office_id', 'public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TPersonalBoardController.UpdateCard;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('title') <> nil then
      TrimRequired(LBody, 'title', 300);
    RenderOk(PatchRow(LCaller.UserId, rlNone, 'personal_board_cards', CardFields, LBody, PathUuid('id'), 'r.user_id = auth.uid()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TPersonalBoardController.MoveCards;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
  LCount: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    ApplyPositions(LCaller.UserId, 'personal_board_cards', 'moves', LBody, True, LCount);
    LResult := TJSONObject.Create;
    LResult.AddPair('updated', TJSONNumber.Create(LCount));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TPersonalBoardController.RemoveCard;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(DeleteRow(LCaller.UserId, rlNone, 'personal_board_cards', PathUuid('id'), 'r.user_id = auth.uid()'));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TPersonalBoardController.SetDone;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LDone: TJSONValue;
  LToday: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LDone := LBody.GetValue('done');
    if not (LDone is TJSONBool) then
      raise ETramoHttp.Create(400, 'VAL-DONE', Pt('done deve ser verdadeiro ou falso'));
    LToday := JsonStr(LBody, 'today');
    if Length(LToday) <> 10 then
      raise ETramoHttp.Create(400, 'VAL-TODAY', Pt('today deve ser uma data (AAAA-MM-DD)'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(to_jsonb(public.personal_card_set_done(CAST(:c AS uuid), CAST(:d AS boolean), CAST(:t AS date))), ' +
      'CAST(''{}'' AS jsonb)) AS text) AS j',
      [TFwkParam.Create('c', PathUuid('id')), TFwkParam.Create('d', LowerCase(BoolToStr(TJSONBool(LDone).AsBoolean, True))),
       TFwkParam.Create('t', LToday)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TPersonalBoardController.StartSeries;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCardId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LCardId := JsonStr(LBody, 'card_id');
    if not IsUuid(LCardId) then
      raise ETramoHttp.Create(400, 'VAL-CARD', Pt('Informe o cart\u00e3o'));
    LBody.RemovePair('card_id').Free;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LCols, LVals, LSeriesId: string;
        LParams: TArray<TFwkParam>;
      begin
        BuildInsert(LBody, SeriesFields, LCols, LVals, LParams);
        if LCols = '' then
          raise ETramoHttp.Create(400, 'VAL-EMPTY', Pt('Informe a repeti\u00e7\u00e3o'));
        LResult := QueryJson(ATx, 'INSERT INTO public.personal_board_series AS r (office_id, ' + LCols + ') ' +
          'VALUES (public.get_my_office_id(), ' + LVals + ') RETURNING CAST(to_jsonb(r) AS text) AS j', LParams);
        if not (LResult is TJSONObject) then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        LSeriesId := JsonStr(TJSONObject(LResult), 'id');
        if GDb.Execute('UPDATE public.personal_board_cards c SET series_id = CAST(:s AS uuid), occurrence = 1 ' +
          'WHERE c.id = CAST(:c AS uuid) AND c.user_id = auth.uid()',
          [TFwkParam.Create('s', LSeriesId), TFwkParam.Create('c', LCardId)], ATx) = 0 then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Nada foi alterado (o item n\u00e3o existe mais).'));
      end);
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

procedure TPersonalBoardController.UpdateSeries;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(PatchRow(LCaller.UserId, rlNone, 'personal_board_series', SeriesFields, LBody, PathUuid('id'), 'r.user_id = auth.uid()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;


{ TProjectDeletionController }

procedure TProjectDeletionController.Impact;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlProjectsManage, SqlOne(
      'SELECT (SELECT count(*) FROM public.project_tasks t WHERE t.project_id = p.id) AS tarefas, ' +
      'coalesce((SELECT jsonb_agg(t.id) FROM public.project_tasks t WHERE t.project_id = p.id), CAST(''[]'' AS jsonb)) AS task_ids, ' +
      '(SELECT count(*) FROM public.project_files f WHERE f.project_id = p.id) AS arquivos, ' +
      '(SELECT count(*) FROM public.project_folders f WHERE f.project_id = p.id) AS pastas, ' +
      '(SELECT count(*) FROM public.project_references r WHERE r.project_id = p.id) AS referencias, ' +
      '(SELECT count(*) FROM public.project_items i WHERE i.project_id = p.id) AS eletros, ' +
      '(SELECT count(*) FROM public.project_meetings m WHERE m.project_id = p.id) AS atas, ' +
      '(SELECT count(*) FROM public.briefings b WHERE b.project_id = p.id) AS briefings, ' +
      '(SELECT count(*) FROM public.project_construction_stages s WHERE s.project_id = p.id) AS "etapasObra", ' +
      '(SELECT count(*) FROM public.project_construction_notes n WHERE n.project_id = p.id) AS "notasObra", ' +
      '(SELECT count(*) FROM public.project_guests g WHERE g.project_id = p.id) AS convidados, ' +
      '(SELECT count(*) FROM public.project_proposals pp WHERE pp.project_id = p.id) AS propostas, ' +
      '(SELECT count(*) FROM public.project_quotes q WHERE q.project_id = p.id) AS cotacoes, ' +
      '((SELECT count(*) FROM public.project_files f WHERE f.project_id = p.id AND coalesce(f.file_path, '''') <> '''') + ' +
      '(SELECT count(*) FROM public.project_items i WHERE i.project_id = p.id AND coalesce(i.image_url, '''') <> '''') + ' +
      '(SELECT count(*) FROM public.project_quotes q WHERE q.project_id = p.id AND coalesce(q.file_path, '''') <> '''') + ' +
      '(SELECT coalesce(sum(coalesce(cardinality(n.image_urls), 0)), 0) FROM public.project_construction_notes n WHERE n.project_id = p.id)) AS "arquivosNoArmazenamento", ' +
      '(SELECT count(*) FROM public.lancamentos l WHERE l.projeto_id = p.id) AS lancamentos, ' +
      '(SELECT count(*) FROM public.orcamentos o WHERE o.projeto_id = p.id) AS previstos ' +
      'FROM public.projects p WHERE p.id = CAST(:id AS uuid) AND p.office_id = public.get_my_office_id()'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ TFinanceReportsController }

procedure TFinanceReportsController.Years;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''de'', least(h.y, coalesce(cfg.y, h.y), coalesce(l.v1, h.y), coalesce(l.p1, h.y)), ' +
      '''ate'', greatest(h.y + 1, coalesce(l.v2, h.y), coalesce(l.p2, h.y))) AS text) AS j ' +
      'FROM (SELECT CAST(extract(year FROM now() AT TIME ZONE CAST(:tz AS text)) AS integer) AS y) h ' +
      'CROSS JOIN LATERAL (SELECT CAST(extract(year FROM min(c.data_inicio)) AS integer) AS y FROM public.configuracoes_financeiras c ' +
      'WHERE c.office_id = public.get_my_office_id()) cfg ' +
      'CROSS JOIN LATERAL (SELECT CAST(extract(year FROM min(x.data_transacao)) AS integer) AS v1, CAST(extract(year FROM max(x.data_transacao)) AS integer) AS v2, ' +
      'CAST(extract(year FROM min(x.data_pagamento)) AS integer) AS p1, CAST(extract(year FROM max(x.data_pagamento)) AS integer) AS p2 ' +
      'FROM public.lancamentos x WHERE x.office_id = public.get_my_office_id()) l',
      [TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ TProposalTasksController }

const
  GENERAL_COLUMN = '(SELECT c.id FROM public.project_columns c WHERE c.project_id = CAST(:p AS uuid) AND c.is_general ORDER BY c.order_index LIMIT 1)';
  OPEN_TASK = 'NOT coalesce(t.completed, false) AND t.status IS DISTINCT FROM ''done'' AND t.task_status IS DISTINCT FROM ''done''';

procedure TProposalTasksController.General;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''column'', (SELECT jsonb_build_object(''id'', c.id, ''title'', c.title, ''order_index'', c.order_index) ' +
      'FROM public.project_columns c WHERE c.id = ' + GENERAL_COLUMN + '), ''archived'', (SELECT count(*) FROM public.project_tasks t ' +
      'WHERE t.project_id = CAST(:p AS uuid) AND t.column_id = ' + GENERAL_COLUMN + ' AND t.archived_at IS NOT NULL)) AS text) AS j',
      [TFwkParam.Create('p', PathUuid('projectId'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// Arquiva (com a data da perda) as tarefas abertas da Geral, ou desarquiva as que foram arquivadas com aquela data.
function SetGeneralArchived(const AUserId, AProject: string; const ABody: TJSONObject; const AArchive: Boolean): Integer;
var
  LLostAt: string;
begin
  LLostAt := JsonStr(ABody, 'lost_at');
  if Length(LLostAt) < 10 then
    raise ETramoHttp.Create(400, 'VAL-LOST-AT', Pt('lost_at deve ser data e hora (ISO 8601)'));
  if AArchive then
    Result := ExecAsUser(AUserId, rlProjectsManage,
      'UPDATE public.project_tasks t SET archived_at = CAST(:l AS timestamptz) WHERE t.project_id = CAST(:p AS uuid) ' +
      'AND t.column_id = ' + GENERAL_COLUMN + ' AND t.archived_at IS NULL AND ' + OPEN_TASK,
      [TFwkParam.Create('l', LLostAt), TFwkParam.Create('p', AProject)])
  else
    Result := ExecAsUser(AUserId, rlProjectsManage,
      'UPDATE public.project_tasks t SET archived_at = NULL WHERE t.project_id = CAST(:p AS uuid) ' +
      'AND t.column_id = ' + GENERAL_COLUMN + ' AND t.archived_at = CAST(:l AS timestamptz)',
      [TFwkParam.Create('l', LLostAt), TFwkParam.Create('p', AProject)]);
end;

procedure TProposalTasksController.Archive;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LResult := TJSONObject.Create;
    LResult.AddPair('archived', TJSONNumber.Create(SetGeneralArchived(LCaller.UserId, PathUuid('projectId'), LBody, True)));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProposalTasksController.Restore;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LResult := TJSONObject.Create;
    LResult.AddPair('restored', TJSONNumber.Create(SetGeneralArchived(LCaller.UserId, PathUuid('projectId'), LBody, False)));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

end.
