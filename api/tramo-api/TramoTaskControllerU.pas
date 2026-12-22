unit TramoTaskControllerU;

// Tarefas: lista global (calendario, central, kanban pessoal), por projeto, criar, editar, mover em lote, apagar, duplicar, e
// o que mora dentro da tarefa: checklist, colaboradores, comentarios e agendamentos adicionais (task_time_blocks).
//
// QUEM PODE O QUE e do BANCO e a API herda (nenhuma regra do servidor aqui): project_tasks_* (D10: team e member so escrevem em
// projeto onde estao na equipe, ou tarefa avulsa deles), can_edit_task() nas tabelas filhas, comentario so do autor. A API
// acrescenta o que o banco nao confere: o cliente nao escolhe o escritorio, e projeto, fase e responsavel enviados tem que ser
// DO escritorio (sem isso um uuid de outro escritorio entraria na tarefa).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/tasks')]
  TTasksController = class(TTramoController)
  public
    // GET ?project_id= -> tarefas do projeto por order_index. Outras consultas em lote (a tela baixava tudo e filtrava):
    //   ?project_ids=a,b (ate 200) | ?sector_id= (tarefas das colunas do setor) | ?column_id= [&project_id=] (a coluna; com project_id, so as dele ou avulsas)
    //   | ?gantt=1 (as do Gantt global: com inicio e prazo, ou concluidas sem inicio) | ?ids=a,b (ate 200, por id)
    // &with=assignee,collaborators acrescenta `assignee` { id, full_name, email, avatar_url, is_active } e `collaborator_ids`.
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListByProject;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetTask;

    // POST { content, project_id?, column_id?, description?, priority?, status?, assignee_id?, start_date?, due_date?,
    // deadline_date?, estimated_hours?, order_index? } -> 201. Sem status nasce "todo"; sem order_index vai para o fim da fase.
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateTask;

    // PATCH. status, task_status e completed andam juntos (a mesma regra do front: done <-> completed, completed_at carimbado).
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateTask;

    // DELETE. Se a tarefa e a primeira de uma serie de repeticoes, a serie passa para outra repeticao ANTES (como no front); se
    // nao der, nada e apagado.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTask;

    // POST { updates: [{ id, order_index, column_id? }] } -> tudo ou nada (numa transacao so)
    [MVCPath('/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure Reorder;

    // PUT { new_count } -> grava a auditoria (task_status_history) e o contador NA MESMA transacao
    [MVCPath('/($id)/revision-count')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetRevisionCount;

    // POST { new_date: AAAA-MM-DD } -> copia uma tarefa AVULSA para outra data, com o checklist
    [MVCPath('/($id)/duplicate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Duplicate;

    [MVCPath('/($id)/checklist')]
    [MVCHTTPMethod([httpGET])]
    procedure Checklist;

    // POST { content, assignee_id?, order_index? } -> 201
    [MVCPath('/($id)/checklist')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddChecklistItem;

    // POST { items: [{ id, order_index }] } -> tudo ou nada
    [MVCPath('/($id)/checklist/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReorderChecklist;

    [MVCPath('/($id)/collaborators')]
    [MVCHTTPMethod([httpGET])]
    procedure Collaborators;

    // PUT { user_ids: [...] } -> substitui todos, numa transacao so
    [MVCPath('/($id)/collaborators')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetCollaborators;

    // POST { user_id } -> 201
    [MVCPath('/($id)/collaborators')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddCollaborator;

    [MVCPath('/($id)/collaborators/($userId)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveCollaborator;

    [MVCPath('/($id)/comments')]
    [MVCHTTPMethod([httpGET])]
    procedure Comments;

    // POST { content } -> 201
    [MVCPath('/($id)/comments')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddComment;

    [MVCPath('/($id)/time-blocks')]
    [MVCHTTPMethod([httpGET])]
    procedure TimeBlocks;

    // POST { start_time, end_time, revision_number? } -> 201
    [MVCPath('/($id)/time-blocks')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddTimeBlock;

    // DELETE -> apaga todos os agendamentos adicionais da tarefa
    [MVCPath('/($id)/time-blocks')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTaskTimeBlocks;
  end;

  [MVCPath('/api/v1/task-overview')]
  TTaskOverviewController = class(TTramoController)
  public
    // GET -> { tasks, checklist_items }: tudo que o calendario, a central e o kanban pessoal pedem de uma vez. Sem limite de 1000
    // linhas. Fora: projeto arquivado; em projeto "Em Obra" so a coluna Geral. checklist_items traz so os itens com responsavel,
    // cada um com a tarefa-mae (o front monta a tarefa virtual).
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure Overview;
  end;

  [MVCPath('/api/v1/task-checklists')]
  TTaskChecklistProgressController = class(TTramoController)
  public
    // GET ?project_id= | ?sector_id= -> [{ task_id, total, done }]: o andamento do checklist de cada tarefa, numa consulta so
    [MVCPath('/progress')]
    [MVCHTTPMethod([httpGET])]
    procedure Progress;
  end;

  [MVCPath('/api/v1/checklist-items')]
  TChecklistItemsController = class(TTramoController)
  public
    // PATCH { content?, completed?, assignee_id?, status? } (status done <-> completed). Quem pode: can_edit_task OU o item e dele.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateItem;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveItem;
  end;

  [MVCPath('/api/v1/task-comments')]
  TTaskCommentsController = class(TTramoController)
  public
    // PATCH { content } e DELETE: so o autor (policy)
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateComment;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveComment;
  end;

  [MVCPath('/api/v1/time-blocks')]
  TTimeBlocksController = class(TTramoController)
  public
    // GET ?task_ids=a,b,c -> { "<task_id>": fim do ultimo agendamento adicional } (selo "Atrasado")
    [MVCPath('/last-ends')]
    [MVCHTTPMethod([httpGET])]
    procedure LastEnds;

    // PATCH { start_time?, end_time? } (mover/esticar)
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateBlock;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveBlock;

    // DELETE ?ids=a,b,c -> apaga em lote; nenhum apagado = 403
    [MVCPath]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveBlocks;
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
  TramoTaskSqlU,
  TramoUtilU;

const
  MY_OFFICE = 'public.get_my_office_id()';
  PRIORITIES = ',low,medium,high,urgent,';

  CHECKLIST_FIELDS: array[0..9] of string = ('id', 'task_id', 'content', 'completed', 'assignee_id', 'order_index', 'user_id',
    'created_at', 'status', 'office_id');
  BLOCK_FIELDS: array[0..5] of string = ('id', 'task_id', 'start_time', 'end_time', 'created_at', 'revision_number');

{ 404 se a tarefa nao e do escritorio. }
procedure RequireTask(const ATx: IFwkTransaction; const AId: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne('SELECT 1 AS x FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
    [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa n\u00e3o encontrada'));
  LRow.Free;
end;

procedure RequireRef(const ATx: IFwkTransaction; const ASql, AId, ACode, AMessage: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne(ASql, [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(422, ACode, AMessage);
  LRow.Free;
end;

procedure RequireOwnProject(const ATx: IFwkTransaction; const AId: string);
begin
  RequireRef(ATx, 'SELECT 1 AS x FROM public.projects p WHERE p.id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE, AId,
    'REF-PROJECT', Pt('O projeto escolhido n\u00e3o existe mais.'));
end;

procedure RequireOwnColumn(const ATx: IFwkTransaction; const AId: string);
begin
  RequireRef(ATx, 'SELECT 1 AS x FROM public.project_columns c WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE, AId,
    'REF-COLUMN', Pt('A fase escolhida n\u00e3o existe mais.'));
end;

procedure RequireOfficeMember(const ATx: IFwkTransaction; const AId: string);
begin
  RequireRef(ATx, 'SELECT 1 AS x FROM public.profiles p WHERE p.id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE, AId,
    'REF-USER', Pt('A pessoa escolhida n\u00e3o \u00e9 do escrit\u00f3rio.'));
end;

{ Valor de uuid do corpo se for texto (minusculo), '' se ausente ou nulo. 400 se nao for uuid. }
function BodyUuid(const ABody: TJSONObject; const AName: string): string;
begin
  Result := LowerCase(Trim(JsonStr(ABody, AName)));
  if (Result <> '') and not IsUuid(Result) then
    raise ETramoHttp.Create(400, 'VAL-ID', Format(Pt('O campo %s n\u00e3o \u00e9 um identificador v\u00e1lido'), [AName]));
end;

{ Aplica a regra de status do front: status, task_status e completed andam juntos.
    completed=true -> done; completed=false e done -> todo; status done -> completed=true; outro status -> completed=false.
  Ao terminar o corpo tem status, task_status e completed coerentes; AStampNow diz se completed_at e "agora" (true), nulo
  (false) ou nao muda. }
procedure NormalizeStatus(const ABody: TJSONObject; out AStampNow: Boolean; out AClear: Boolean);
var
  LStatus: string;
  LCompleted, LHasCompleted: Boolean;
  LValue: TJSONValue;
begin
  AStampNow := False;
  AClear := False;
  LStatus := Trim(JsonStr(ABody, 'status'));
  if LStatus = '' then
    LStatus := Trim(JsonStr(ABody, 'task_status'));
  LValue := ABody.GetValue('completed');
  LHasCompleted := LValue is TJSONBool;
  LCompleted := LHasCompleted and TJSONBool(LValue).AsBoolean;
  if (LStatus = '') and not LHasCompleted then
    Exit;
  if LHasCompleted and LCompleted then
    LStatus := 'done'
  else if LHasCompleted and (not LCompleted) and (LStatus = 'done') then
    LStatus := 'todo'
  else if LStatus = 'done' then
  begin
    LHasCompleted := True;
    LCompleted := True;
  end
  else if LStatus <> '' then
  begin
    LHasCompleted := True;
    LCompleted := False;
  end;
  if LStatus = '' then
    Exit;
  if Length(LStatus) > 40 then
    raise ETramoHttp.Create(400, 'VAL-STATUS', Pt('Status inv\u00e1lido'));
  while ABody.GetValue('status') <> nil do
    ABody.RemovePair('status').Free;
  while ABody.GetValue('task_status') <> nil do
    ABody.RemovePair('task_status').Free;
  while ABody.GetValue('completed') <> nil do
    ABody.RemovePair('completed').Free;
  while ABody.GetValue('completed_at') <> nil do
    ABody.RemovePair('completed_at').Free;
  ABody.AddPair('status', LStatus);
  ABody.AddPair('task_status', LStatus);
  ABody.AddPair('completed', TJSONBool.Create(LCompleted));
  AStampNow := LCompleted;
  AClear := not LCompleted;
end;

function TaskFields: TArray<TPatchField>;
begin
  SetLength(Result, 17);
  Result[0] := PF('content', pkText);
  Result[1] := PF('description', pkText);
  Result[2] := PF('priority', pkText);
  Result[3] := PF('status', pkText);
  Result[4] := PF('task_status', pkText);
  Result[5] := PF('completed', pkBool);
  Result[6] := PF('assignee_id', pkUuid);
  Result[7] := PF('start_date', pkTimestamp);
  Result[8] := PF('due_date', pkTimestamp);
  Result[9] := PF('deadline_date', pkDate);
  Result[10] := PF('blocked_reason', pkText);
  Result[11] := PF('archived_at', pkTimestamp);
  Result[12] := PF('estimated_hours', pkNumber);
  Result[13] := PF('column_id', pkUuid);
  Result[14] := PF('order_index', pkNumber);
  Result[15] := PF('card_color', pkText);
  Result[16] := PF('project_id', pkUuid);
end;

procedure ValidateTaskBody(const ABody: TJSONObject; const AOnCreate: Boolean);
var
  LPriority: string;
begin
  TrimRequired(ABody, 'content', 1000);
  LPriority := Trim(JsonStr(ABody, 'priority'));
  if (LPriority <> '') and (Pos(',' + LPriority + ',', PRIORITIES) = 0) then
    raise ETramoHttp.Create(400, 'VAL-PRIORITY', Pt('Prioridade inv\u00e1lida'));
  if (not AOnCreate) and (ABody.GetValue('project_id') <> nil) then
    raise ETramoHttp.Create(400, 'VAL-FIELD', Pt('A tarefa n\u00e3o muda de projeto por aqui'));
end;

{ O corpo referencia projeto, fase e responsavel: tem que ser do escritorio. }
procedure CheckTaskRefs(const ATx: IFwkTransaction; const ABody: TJSONObject);
var
  LId: string;
begin
  LId := BodyUuid(ABody, 'project_id');
  if LId <> '' then
    RequireOwnProject(ATx, LId);
  LId := BodyUuid(ABody, 'column_id');
  if LId <> '' then
    RequireOwnColumn(ATx, LId);
  LId := BodyUuid(ABody, 'assignee_id');
  if LId <> '' then
    RequireOfficeMember(ATx, LId);
end;

procedure TTasksController.ListByProject;
var
  LCaller: TTramoCaller;
  LProject, LSector, LColumn, LIds, LWith, LWhere, LOrder, LExtra: string;
  LParams: TArray<TFwkParam>;
begin
  try
    LCaller := Authenticate;
    LProject := LowerCase(Trim(Context.Request.QueryStringParam('project_id')));
    LSector := LowerCase(Trim(Context.Request.QueryStringParam('sector_id')));
    LColumn := LowerCase(Trim(Context.Request.QueryStringParam('column_id')));
    LIds := Trim(Context.Request.QueryStringParam('project_ids'));
    LWith := ',' + LowerCase(StringReplace(Trim(Context.Request.QueryStringParam('with')), ' ', '', [rfReplaceAll])) + ',';
    if ((LProject <> '') and not IsUuid(LProject)) or ((LSector <> '') and not IsUuid(LSector)) or ((LColumn <> '') and not IsUuid(LColumn)) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido na consulta'));
    LWhere := 't.office_id = ' + MY_OFFICE;
    SetLength(LParams, 0);
    if Context.Request.QueryStringParam('gantt') = '1' then
    begin
      { as duas consultas do Gantt global numa so: com inicio e prazo, ou concluidas sem inicio (o front separa depois) }
      LWhere := LWhere + ' AND ((t.start_date IS NOT NULL AND t.due_date IS NOT NULL) OR (t.completed = true AND t.start_date IS NULL))';
      LOrder := 'x.start_date NULLS LAST, x.id';
    end
    else if Trim(Context.Request.QueryStringParam('ids')) <> '' then
    begin
      { tarefas por id (o Cronograma Geral do v1 rel\u00ea as que mudaram) }
      LWhere := LWhere + ' AND t.id IN (SELECT CAST(v AS uuid) FROM jsonb_array_elements_text(CAST(:tids AS jsonb)) v)';
      LParams := [TFwkParam.Create('tids', UuidCsvToJson(Trim(Context.Request.QueryStringParam('ids')), 200, 'ids'))];
      LOrder := 'x.id';
    end
    else if LIds <> '' then
    begin
      LWhere := LWhere + ' AND t.project_id IN (SELECT CAST(v AS uuid) FROM jsonb_array_elements_text(CAST(:ids AS jsonb)) v)';
      LParams := [TFwkParam.Create('ids', UuidCsvToJson(LIds, 200, 'project_ids'))];
      LOrder := 'x.project_id, x.order_index, x.id';
    end
    else if LSector <> '' then
    begin
      LWhere := LWhere + ' AND t.column_id IN (SELECT c.id FROM public.project_columns c WHERE c.sector_id = CAST(:sid AS uuid) AND c.office_id = ' + MY_OFFICE + ')';
      LParams := [TFwkParam.Create('sid', LSector)];
      LOrder := 'x.order_index, x.id';
    end
    else if LColumn <> '' then
    begin
      LWhere := LWhere + ' AND t.column_id = CAST(:cid AS uuid)';
      LParams := [TFwkParam.Create('cid', LColumn)];
      if LProject <> '' then
      begin
        LWhere := LWhere + ' AND (t.project_id = CAST(:pid AS uuid) OR t.project_id IS NULL)';
        SetLength(LParams, 2);
        LParams[1] := TFwkParam.Create('pid', LProject);
      end;
      LOrder := 'x.created_at, x.id';
    end
    else if LProject <> '' then
    begin
      LWhere := LWhere + ' AND t.project_id = CAST(:pid AS uuid)';
      LParams := [TFwkParam.Create('pid', LProject)];
      LOrder := 'x.order_index ASC, x.id';
    end
    else
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe project_id, project_ids, sector_id, column_id ou gantt=1'));
    LExtra := '';
    if Pos(',assignee,', LWith) > 0 then
      LExtra := LExtra + ', (SELECT jsonb_build_object(''id'', pr.id, ''full_name'', pr.full_name, ''email'', pr.email, ''avatar_url'', pr.avatar_url, ' +
        '''is_active'', pr.is_active) FROM public.profiles pr WHERE pr.id = t.assignee_id) AS assignee';
    if Pos(',collaborators,', LWith) > 0 then
      LExtra := LExtra + ', coalesce((SELECT jsonb_agg(c2.user_id) FROM public.task_collaborators c2 WHERE c2.task_id = t.id), CAST(''[]'' AS jsonb)) AS collaborator_ids';
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList('SELECT t.*' + LExtra + ' FROM public.project_tasks t WHERE ' + LWhere, LOrder), LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTaskChecklistProgressController.Progress;
var
  LCaller: TTramoCaller;
  LProject, LSector, LScope, LId: string;
begin
  try
    LCaller := Authenticate;
    LProject := LowerCase(Trim(Context.Request.QueryStringParam('project_id')));
    LSector := LowerCase(Trim(Context.Request.QueryStringParam('sector_id')));
    if LProject <> '' then
    begin
      LId := LProject;
      LScope := 't.project_id = CAST(:s AS uuid)';
    end
    else if LSector <> '' then
    begin
      LId := LSector;
      LScope := 't.column_id IN (SELECT c.id FROM public.project_columns c WHERE c.sector_id = CAST(:s AS uuid) AND c.office_id = ' + MY_OFFICE + ')';
    end
    else
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe project_id ou sector_id'));
    if not IsUuid(LId) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido na consulta'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList('SELECT k.task_id, count(*) AS total, count(*) FILTER (WHERE k.completed) AS done ' +
      'FROM public.task_checklists k JOIN public.project_tasks t ON t.id = k.task_id WHERE t.office_id = ' + MY_OFFICE + ' AND ' + LScope +
      ' GROUP BY k.task_id', 'x.task_id'), [TFwkParam.Create('s', LId)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTasksController.GetTask;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(t) AS text) AS j FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTasksController.CreateTask;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LResult: TJSONValue;
  LCols, LVals: string;
  LParams: TArray<TFwkParam>;
  LStampNow, LClear: Boolean;
  LHasOrder: Boolean;
  LColumn: string;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('content') = nil then
      raise ETramoHttp.Create(400, 'VAL-CONTENT', Pt('O t\u00edtulo da tarefa \u00e9 obrigat\u00f3rio'));
    ValidateTaskBody(LBody, True);
    { Sem status informado a tarefa nasce "A Fazer"; completed segue o status. }
    if (LBody.GetValue('status') = nil) and (LBody.GetValue('task_status') = nil) and (LBody.GetValue('completed') = nil) then
      LBody.AddPair('status', 'todo');
    NormalizeStatus(LBody, LStampNow, LClear);
    LColumn := BodyUuid(LBody, 'column_id');
    LHasOrder := LBody.GetValue('order_index') <> nil;
    BuildInsert(LBody, TaskFields, LCols, LVals, LParams);
    if not LHasOrder then
    begin
      { Fim da fase: maior order_index + 1 (0 se a fase esta vazia ou a tarefa nao tem fase). }
      LCols := LCols + ', order_index';
      if LColumn <> '' then
      begin
        LVals := LVals + ', coalesce((SELECT max(z.order_index) + 1 FROM public.project_tasks z WHERE z.column_id = ' +
          'CAST(:ocol AS uuid) AND z.office_id = ' + MY_OFFICE + '), 0)';
        SetLength(LParams, Length(LParams) + 1);
        LParams[High(LParams)] := TFwkParam.Create('ocol', LColumn);
      end
      else
        LVals := LVals + ', 0';
    end;
    if LStampNow then
    begin
      LCols := LCols + ', completed_at';
      LVals := LVals + ', now()';
    end;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        CheckTaskRefs(ATx, LBody);
        LResult := QueryJson(ATx, 'INSERT INTO public.project_tasks AS t (office_id, user_id, ' + LCols + ') VALUES (' + MY_OFFICE +
          ', auth.uid(), ' + LVals + ') RETURNING CAST(to_jsonb(t) AS text) AS j', LParams);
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

procedure TTasksController.UpdateTask;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LResult: TJSONValue;
  LSet, LId: string;
  LParams: TArray<TFwkParam>;
  LStampNow, LClear: Boolean;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    ValidateTaskBody(LBody, False);
    NormalizeStatus(LBody, LStampNow, LClear);
    { completed_at do front e sempre "agora" ou nulo conforme completed; o servidor carimba e ignora o valor enviado. }
    if (LBody.GetValue('completed_at') <> nil) then
      LBody.RemovePair('completed_at').Free;
    LSet := BuildPatch(LBody, TaskFields, LParams);
    if LStampNow then
      LSet := LSet + ', completed_at = now()'
    else if LClear then
      LSet := LSet + ', completed_at = NULL';
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', LId);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        CheckTaskRefs(ATx, LBody);
        LResult := QueryJson(ATx, 'UPDATE public.project_tasks AS t SET ' + LSet + ', updated_at = now() WHERE t.id = CAST(:id AS uuid) ' +
          'AND t.office_id = ' + MY_OFFICE + ' RETURNING CAST(to_jsonb(t) AS text) AS j', LParams);
        { A policy esconde a linha de quem nao pode alterar (a tarefa e visivel a todo o escritorio): sem linha = sem permissao. }
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para alterar esta tarefa'));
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

procedure TTasksController.RemoveTask;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { Serie de repeticoes: se esta e a PRIMEIRA tarefa de uma serie, o gatilho do banco (fn_task_recurrence_handoff, DEFINER)
      passa a serie para a repeticao seguinte ANTES de apagar; se nao houver como, ele recusa (P0001) com a mensagem pronta e
      nada e apagado. A regra mora so no banco (o front de hoje ainda a repete no service). }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      if PgSqlState(E) = 'P0001' then
        RenderRuleException(E)
      else
        RenderException(E);
  end;
end;

procedure TTasksController.Reorder;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LList: TJSONArray;
  LId, LColumn: string;
  LOrder: Integer;
  LCount: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if not (LBody.GetValue('updates') is TJSONArray) then
      raise ETramoHttp.Create(400, 'VAL-UPDATES', Pt('Informe updates: uma lista de { id, order_index }'));
    LList := TJSONArray(LBody.GetValue('updates'));
    if LList.Count > 500 then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Atualize at\u00e9 500 tarefas por vez'));
    LCount := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LSql: string;
        LParams: TArray<TFwkParam>;
        LItem: TJSONValue;
      begin
        for LItem in LList do
        begin
          if not (LItem is TJSONObject) or not BodyInt(TJSONObject(LItem), 'order_index', LOrder) then
            raise ETramoHttp.Create(400, 'VAL-UPDATES', Pt('Cada item precisa de id e order_index'));
          LId := BodyUuid(TJSONObject(LItem), 'id');
          if LId = '' then
            raise ETramoHttp.Create(400, 'VAL-UPDATES', Pt('Cada item precisa de id e order_index'));
          LColumn := BodyUuid(TJSONObject(LItem), 'column_id');
          LSql := 'UPDATE public.project_tasks SET order_index = :o';
          LParams := [TFwkParam.Create('o', LOrder), TFwkParam.Create('id', LId)];
          if LColumn <> '' then
          begin
            RequireOwnColumn(ATx, LColumn);
            LSql := LSql + ', column_id = CAST(:c AS uuid)';
            SetLength(LParams, Length(LParams) + 1);
            LParams[High(LParams)] := TFwkParam.Create('c', LColumn);
          end;
          { 0 linhas = o banco nao deixou mexer nesta tarefa: desfaz TUDO (a tela de hoje deixaria a lista pela metade). }
          if GDb.Execute(LSql + ' WHERE id = CAST(:id AS uuid) AND office_id = ' + MY_OFFICE, LParams, ATx) = 0 then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para mover tarefas neste projeto'));
          Inc(LCount);
        end;
      end);
    RenderOk(TJSONObject.Create.AddPair('updated', TJSONNumber.Create(LCount)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TTasksController.SetRevisionCount;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCount: Integer;
  LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    if not BodyInt(LBody, 'new_count', LCount) or (LCount < 0) or (LCount > 10000) then
      raise ETramoHttp.Create(400, 'VAL-COUNT', Pt('new_count deve ser um n\u00famero inteiro de 0 a 10000'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        { O valor antigo vem do BANCO (nao do cliente) e a auditoria e o contador vao na mesma transacao: o furo que o front
          documenta (auditoria gravada e contador nao) deixa de existir. task_status_history.to_status e NOT NULL: o evento nao
          muda o status, entao repete o atual. }
        if GDb.Execute('INSERT INTO public.task_status_history (task_id, from_status, to_status, event_type, old_value, new_value, ' +
          'changed_by, task_title, project_id, office_id) SELECT t.id, t.status, coalesce(t.status, ''todo''), ''revision_edit'', ' +
          'CAST(t.revision_count AS text), CAST(:n AS text), auth.uid(), t.content, t.project_id, t.office_id ' +
          'FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('n', LCount), TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa n\u00e3o encontrada'));
        LResult := QueryJson(ATx, 'UPDATE public.project_tasks AS t SET revision_count = :n WHERE t.id = CAST(:id AS uuid) ' +
          'AND t.office_id = ' + MY_OFFICE + ' RETURNING CAST(to_jsonb(t) AS text) AS j',
          [TFwkParam.Create('n', LCount), TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para alterar esta tarefa'));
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

procedure TTasksController.Duplicate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LDate: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LDate := Trim(JsonStr(LBody, 'new_date'));
    if (Length(LDate) <> 10) or (LDate[5] <> '-') or (LDate[8] <> '-') then
      raise ETramoHttp.Create(400, 'VAL-DATE', Pt('new_date deve ser AAAA-MM-DD'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LNewId: string;
      begin
        if not GDb.QueryOne('SELECT CAST(t.project_id AS text) AS pid FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) ' +
          'AND t.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa n\u00e3o encontrada'));
        try
          if VarText(LRow['pid']) <> '' then
            raise ETramoHttp.Create(422, 'RULE', Pt('Duplica\u00e7\u00e3o dispon\u00edvel apenas para tarefas avulsas.'));
        finally
          LRow.Free;
        end;
        { Mantem hora:minuto de inicio e a duracao originais; so troca a data. Tudo em UTC, sem depender do fuso do servidor
          (a tarefa "Dia Todo" e meia-noite UTC). Sem start_date, a copia nasce sem agendamento. }
        if not GDb.QueryOne('INSERT INTO public.project_tasks (office_id, user_id, content, description, priority, assignee_id, ' +
          'estimated_hours, status, task_status, completed, order_index, start_date, due_date) SELECT ' + MY_OFFICE + ', auth.uid(), ' +
          't.content, t.description, coalesce(t.priority, ''low''), t.assignee_id, t.estimated_hours, ''todo'', ''todo'', false, 0, ' +
          'CASE WHEN t.start_date IS NULL THEN NULL ELSE timezone(''UTC'', CAST(:nd AS date) + CAST(timezone(''UTC'', t.start_date) AS time)) END, ' +
          'CASE WHEN t.start_date IS NULL OR t.due_date IS NULL THEN NULL ELSE timezone(''UTC'', CAST(:nd AS date) + ' +
          'CAST(timezone(''UTC'', t.start_date) AS time)) + (t.due_date - t.start_date) END ' +
          'FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE + ' RETURNING CAST(id AS text) AS id',
          [TFwkParam.Create('nd', LDate), TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para criar a tarefa'));
        try
          LNewId := VarText(LRow['id']);
        finally
          LRow.Free;
        end;
        GDb.Execute('INSERT INTO public.task_checklists (task_id, content, completed, assignee_id, order_index, user_id, office_id, status) ' +
          'SELECT CAST(:nt AS uuid), k.content, k.completed, k.assignee_id, k.order_index, auth.uid(), ' + MY_OFFICE + ', k.status ' +
          'FROM public.task_checklists k WHERE k.task_id = CAST(:id AS uuid)', [TFwkParam.Create('nt', LNewId), TFwkParam.Create('id', LId)], ATx);
        LResult := QueryJson(ATx, 'SELECT CAST(to_jsonb(t) AS text) AS j FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid)',
          [TFwkParam.Create('id', LNewId)]);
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

{ ---------- checklist ---------- }

procedure TTasksController.Checklist;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + ColumnList('k', CHECKLIST_FIELDS) + ' FROM public.task_checklists k WHERE k.task_id = CAST(:id AS uuid)',
      'x.order_index ASC'), [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTasksController.AddChecklistItem;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LContent, LAssignee, LId: string;
  LOrder: Integer;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LContent := Trim(JsonStr(LBody, 'content'));
    if (LContent = '') or (Length(LContent) > 1000) then
      raise ETramoHttp.Create(400, 'VAL-CONTENT', Pt('O texto do item \u00e9 obrigat\u00f3rio (at\u00e9 1000 caracteres)'));
    LAssignee := BodyUuid(LBody, 'assignee_id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireTask(ATx, LId);
        if LAssignee <> '' then
          RequireOfficeMember(ATx, LAssignee);
        { Alem do que o front de hoje grava, o item nasce com autor e escritorio (a policy usa can_edit_task, nao esses campos). }
        if BodyInt(LBody, 'order_index', LOrder) then
          LResult := QueryJson(ATx, 'INSERT INTO public.task_checklists AS k (task_id, content, completed, assignee_id, order_index, ' +
            'user_id, office_id) VALUES (CAST(:id AS uuid), :c, false, CAST(NULLIF(:a, '''') AS uuid), :o, auth.uid(), ' + MY_OFFICE + ') ' +
            'RETURNING ' + ReturningJson('k', CHECKLIST_FIELDS), [TFwkParam.Create('id', LId), TFwkParam.Create('c', LContent),
            TFwkParam.Create('a', LAssignee), TFwkParam.Create('o', LOrder)])
        else
          LResult := QueryJson(ATx, 'INSERT INTO public.task_checklists AS k (task_id, content, completed, assignee_id, order_index, ' +
            'user_id, office_id) VALUES (CAST(:id AS uuid), :c, false, CAST(NULLIF(:a, '''') AS uuid), coalesce((SELECT max(z.order_index) + 1 ' +
            'FROM public.task_checklists z WHERE z.task_id = CAST(:id AS uuid)), 0), auth.uid(), ' + MY_OFFICE + ') ' +
            'RETURNING ' + ReturningJson('k', CHECKLIST_FIELDS), [TFwkParam.Create('id', LId), TFwkParam.Create('c', LContent),
            TFwkParam.Create('a', LAssignee)]);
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

procedure TTasksController.ReorderChecklist;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LList: TJSONArray;
  LOrder, LCount: Integer;
  LId, LTask: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LTask := PathUuid('id');
    LBody := ReadBody;
    if not (LBody.GetValue('items') is TJSONArray) then
      raise ETramoHttp.Create(400, 'VAL-ITEMS', Pt('Informe items: uma lista de { id, order_index }'));
    LList := TJSONArray(LBody.GetValue('items'));
    if LList.Count > 500 then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Reordene at\u00e9 500 itens por vez'));
    LCount := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LItem: TJSONValue;
      begin
        for LItem in LList do
        begin
          if not (LItem is TJSONObject) or not BodyInt(TJSONObject(LItem), 'order_index', LOrder) then
            raise ETramoHttp.Create(400, 'VAL-ITEMS', Pt('Cada item precisa de id e order_index'));
          LId := BodyUuid(TJSONObject(LItem), 'id');
          if LId = '' then
            raise ETramoHttp.Create(400, 'VAL-ITEMS', Pt('Cada item precisa de id e order_index'));
          if GDb.Execute('UPDATE public.task_checklists SET order_index = :o WHERE id = CAST(:id AS uuid) AND task_id = CAST(:t AS uuid)',
            [TFwkParam.Create('o', LOrder), TFwkParam.Create('id', LId), TFwkParam.Create('t', LTask)], ATx) = 0 then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para reordenar este checklist'));
          Inc(LCount);
        end;
      end);
    RenderOk(TJSONObject.Create.AddPair('updated', TJSONNumber.Create(LCount)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TChecklistItemsController.UpdateItem;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet, LStatus, LAssignee: string;
  LValue: TJSONValue;
  LDone: Boolean;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    TrimRequired(LBody, 'content', 1000);
    { done <-> completed, como o front de hoje faz nos itens de checklist. }
    LStatus := Trim(JsonStr(LBody, 'status'));
    LValue := LBody.GetValue('completed');
    if LValue is TJSONBool then
    begin
      LDone := TJSONBool(LValue).AsBoolean;
      if LDone then
        LStatus := 'done'
      else if LStatus = 'done' then
        LStatus := 'todo';
    end
    else if LStatus <> '' then
    begin
      LDone := LStatus = 'done';
      LBody.AddPair('completed', TJSONBool.Create(LDone));
    end;
    if LStatus <> '' then
    begin
      while LBody.GetValue('status') <> nil do
        LBody.RemovePair('status').Free;
      LBody.AddPair('status', LStatus);
    end;
    LAssignee := BodyUuid(LBody, 'assignee_id');
    LSet := BuildPatch(LBody, [PF('content', pkText), PF('completed', pkBool), PF('assignee_id', pkUuid), PF('status', pkText)], LParams);
    { Desmarcar um item que estava done volta para todo; um item em andamento continua em andamento. }
    if (LValue is TJSONBool) and (not TJSONBool(LValue).AsBoolean) and (LStatus = '') then
      LSet := LSet + ', status = CASE WHEN k.status = ''done'' THEN ''todo'' ELSE k.status END';
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', PathUuid('id'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        if LAssignee <> '' then
          RequireOfficeMember(ATx, LAssignee);
        { Pela policy: can_edit_task da tarefa OU o item e da pessoa. Sem linha = sem permissao. }
        LResult := QueryJson(ATx, 'UPDATE public.task_checklists AS k SET ' + LSet + ' WHERE k.id = CAST(:id AS uuid) RETURNING ' +
          ReturningJson('k', CHECKLIST_FIELDS), LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para alterar este item'));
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

procedure TChecklistItemsController.RemoveItem;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.task_checklists k WHERE k.id = CAST(:id AS uuid) RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- colaboradores ---------- }

procedure TTasksController.Collaborators;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { task_collaborators.user_id aponta para a conta; o perfil vem junto (o front de hoje faz uma consulta a parte) para o
      rotulo "Arquivado" de quem saiu do escritorio. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT c.id, c.task_id, c.user_id, c.created_at, (SELECT jsonb_build_object(''full_name'', p.full_name, ''avatar_url'', ' +
      'p.avatar_url, ''is_active'', p.is_active) FROM public.profiles p WHERE p.id = c.user_id) AS profile ' +
      'FROM public.task_collaborators c WHERE c.task_id = CAST(:id AS uuid)', 'x.created_at ASC'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTasksController.SetCollaborators;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LList: TJSONArray;
  LId, LUser: string;
  LCount: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    if not (LBody.GetValue('user_ids') is TJSONArray) then
      raise ETramoHttp.Create(400, 'VAL-USERS', Pt('Informe user_ids: uma lista de identificadores'));
    LList := TJSONArray(LBody.GetValue('user_ids'));
    if LList.Count > 100 then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('At\u00e9 100 colaboradores'));
    LCount := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LItem: TJSONValue;
      begin
        RequireTask(ATx, LId);
        { Substitui todos numa transacao so: o front de hoje apaga e depois insere, e uma falha no meio deixa a tarefa sem ninguem. }
        GDb.Execute('DELETE FROM public.task_collaborators WHERE task_id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx);
        for LItem in LList do
        begin
          if not (LItem is TJSONString) or not IsUuid(LowerCase(TJSONString(LItem).Value)) then
            raise ETramoHttp.Create(400, 'VAL-USERS', Pt('user_ids deve ser uma lista de identificadores'));
          LUser := LowerCase(TJSONString(LItem).Value);
          RequireOfficeMember(ATx, LUser);
          GDb.Execute('INSERT INTO public.task_collaborators (task_id, user_id) VALUES (CAST(:id AS uuid), CAST(:u AS uuid)) ' +
            'ON CONFLICT DO NOTHING', [TFwkParam.Create('id', LId), TFwkParam.Create('u', LUser)], ATx);
          Inc(LCount);
        end;
      end);
    RenderOk(TJSONObject.Create.AddPair('count', TJSONNumber.Create(LCount)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TTasksController.AddCollaborator;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LUser, LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LUser := BodyUuid(LBody, 'user_id');
    if LUser = '' then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe user_id'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireTask(ATx, LId);
        RequireOfficeMember(ATx, LUser);
        LResult := QueryJson(ATx, 'INSERT INTO public.task_collaborators AS c (task_id, user_id) VALUES (CAST(:id AS uuid), CAST(:u AS uuid)) ' +
          'RETURNING ' + ReturningJson('c', ['id', 'task_id', 'user_id', 'created_at']),
          [TFwkParam.Create('id', LId), TFwkParam.Create('u', LUser)]);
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

procedure TTasksController.RemoveCollaborator;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.task_collaborators c WHERE c.task_id = CAST(:id AS uuid) AND c.user_id = CAST(:u AS uuid) ' +
      'RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id')), TFwkParam.Create('u', PathUuid('userId'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- comentarios ---------- }

procedure TTasksController.Comments;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT c.id, c.task_id, c.user_id, c.office_id, c.content, c.created_at, c.author_name, (SELECT jsonb_build_object(''full_name'', p.full_name, ' +
      '''avatar_url'', p.avatar_url) FROM public.profiles p WHERE p.id = c.user_id) AS "user" FROM public.task_comments c ' +
      'WHERE c.task_id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE, 'x.created_at ASC'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTasksController.AddComment;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LContent, LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LContent := Trim(JsonStr(LBody, 'content'));
    if (LContent = '') or (Length(LContent) > 10000) then
      raise ETramoHttp.Create(400, 'VAL-CONTENT', Pt('O coment\u00e1rio \u00e9 obrigat\u00f3rio (at\u00e9 10000 caracteres)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireTask(ATx, LId);
        LResult := QueryJson(ATx, 'INSERT INTO public.task_comments AS c (task_id, user_id, content, office_id) VALUES ' +
          '(CAST(:id AS uuid), auth.uid(), :c, ' + MY_OFFICE + ') RETURNING ' +
          ReturningJson('c', ['id', 'task_id', 'user_id', 'office_id', 'content', 'created_at', 'author_name']),
          [TFwkParam.Create('id', LId), TFwkParam.Create('c', LContent)]);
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

procedure TTaskCommentsController.UpdateComment;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LContent: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LContent := Trim(JsonStr(LBody, 'content'));
    if (LContent = '') or (Length(LContent) > 10000) then
      raise ETramoHttp.Create(400, 'VAL-CONTENT', Pt('O coment\u00e1rio \u00e9 obrigat\u00f3rio (at\u00e9 10000 caracteres)'));
    { So o autor altera (policy): sem linha = n\u00e3o \u00e9 dele. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.task_comments AS c SET content = :c WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE +
      ' RETURNING ' + ReturningJson('c', ['id', 'task_id', 'user_id', 'office_id', 'content', 'created_at', 'author_name']),
      [TFwkParam.Create('c', LContent), TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TTaskCommentsController.RemoveComment;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.task_comments c WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- agendamentos adicionais ---------- }

procedure TTasksController.TimeBlocks;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + ColumnList('b', BLOCK_FIELDS) + ' FROM public.task_time_blocks b WHERE b.task_id = CAST(:id AS uuid)',
      'x.start_time ASC'), [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTasksController.AddTimeBlock;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LStart, LEnd, LId: string;
  LRev: Integer;
  LRevText: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LStart := Trim(JsonStr(LBody, 'start_time'));
    LEnd := Trim(JsonStr(LBody, 'end_time'));
    if (LStart = '') or (LEnd = '') then
      raise ETramoHttp.Create(400, 'VAL-TIME', Pt('Informe start_time e end_time'));
    LRevText := '';
    if BodyInt(LBody, 'revision_number', LRev) then
      LRevText := IntToStr(LRev);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireTask(ATx, LId);
        LResult := QueryJson(ATx, 'INSERT INTO public.task_time_blocks AS b (task_id, start_time, end_time, revision_number) ' +
          'SELECT CAST(:id AS uuid), CAST(:s AS timestamptz), CAST(:e AS timestamptz), CAST(NULLIF(:r, '''') AS integer) ' +
          'WHERE CAST(:e AS timestamptz) > CAST(:s AS timestamptz) RETURNING ' + ReturningJson('b', BLOCK_FIELDS),
          [TFwkParam.Create('id', LId), TFwkParam.Create('s', LStart), TFwkParam.Create('e', LEnd), TFwkParam.Create('r', LRevText)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(400, 'VAL-TIME', Pt('O fim do agendamento deve ser depois do in\u00edcio'));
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

procedure TTasksController.RemoveTaskTimeBlocks;
var
  LCaller: TTramoCaller;
  LDeleted: Integer;
begin
  try
    LCaller := Authenticate;
    LDeleted := ExecAsUser(LCaller.UserId, rlNone, 'DELETE FROM public.task_time_blocks WHERE task_id = CAST(:id AS uuid)',
      [TFwkParam.Create('id', PathUuid('id'))]);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONNumber.Create(LDeleted)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTimeBlocksController.LastEnds;
var
  LCaller: TTramoCaller;
  LIds, LItem: string;
  LCount: Integer;
begin
  try
    LCaller := Authenticate;
    LIds := StringReplace(Trim(Context.Request.QueryStringParam('task_ids')), ' ', '', [rfReplaceAll]);
    LCount := 0;
    if LIds <> '' then
      for LItem in LIds.Split([',']) do
      begin
        Inc(LCount);
        if not IsUuid(LItem) then
          raise ETramoHttp.Create(400, 'VAL-ID', Pt('task_ids deve ser uma lista de identificadores'));
      end;
    if LCount > 500 then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('task_ids aceita at\u00e9 500 identificadores'));
    if LCount = 0 then
    begin
      RenderOk(TJSONObject.Create);
      Exit;
    end;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_object_agg(CAST(m.task_id AS text), m.e), jsonb_build_object()) AS text) AS j FROM (' +
      'SELECT b.task_id, max(b.end_time) AS e FROM public.task_time_blocks b WHERE b.task_id = ANY(CAST(' +
      'string_to_array(CAST(:ids AS text), '','') AS uuid[])) GROUP BY b.task_id) m', [TFwkParam.Create('ids', LIds)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTimeBlocksController.UpdateBlock;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LSet := BuildPatch(LBody, [PF('start_time', pkTimestamp), PF('end_time', pkTimestamp)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', PathUuid('id'));
    { O banco confere (can_edit_task) e o CHECK impede fim antes do inicio; sem linha = sem permissao. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.task_time_blocks AS b SET ' + LSet + ' WHERE b.id = CAST(:id AS uuid) RETURNING ' + ReturningJson('b', BLOCK_FIELDS),
      LParams, True));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TTimeBlocksController.RemoveBlock;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.task_time_blocks b WHERE b.id = CAST(:id AS uuid) RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTimeBlocksController.RemoveBlocks;
var
  LCaller: TTramoCaller;
  LIds, LItem: string;
  LCount, LDeleted: Integer;
begin
  try
    LCaller := Authenticate;
    LIds := StringReplace(Trim(Context.Request.QueryStringParam('ids')), ' ', '', [rfReplaceAll]);
    LCount := 0;
    if LIds <> '' then
      for LItem in LIds.Split([',']) do
      begin
        Inc(LCount);
        if not IsUuid(LItem) then
          raise ETramoHttp.Create(400, 'VAL-ID', Pt('ids deve ser uma lista de identificadores'));
      end;
    if (LCount = 0) or (LCount > 500) then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Informe de 1 a 500 identificadores em ids'));
    LDeleted := ExecAsUser(LCaller.UserId, rlNone,
      'DELETE FROM public.task_time_blocks WHERE id = ANY(CAST(string_to_array(CAST(:ids AS text), '','') AS uuid[]))',
      [TFwkParam.Create('ids', LIds)]);
    if LDeleted = 0 then
      raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para apagar os agendamentos'));
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONNumber.Create(LDeleted)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- visao geral ---------- }

procedure TTaskOverviewController.Overview;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'WITH pr AS (SELECT p.id, p.status FROM public.projects p WHERE p.office_id = ' + MY_OFFICE + ' AND (p.archived IS NULL OR ' +
      'p.archived = false)), geral AS (SELECT c.id FROM public.project_columns c WHERE c.is_general = true AND c.project_id IN ' +
      '(SELECT id FROM pr WHERE status = ''Em Obra'')) ' +
      'SELECT CAST(jsonb_build_object(''tasks'', coalesce((SELECT jsonb_agg(x.j ORDER BY x.id) FROM (SELECT t.id, to_jsonb(t) || ' +
      'jsonb_build_object(''status'', coalesce(NULLIF(t.status, ''''), NULLIF(t.task_status, ''''), CASE WHEN t.completed THEN ''done'' ' +
      'ELSE ''standby'' END), ''project'', ' + TASK_PROJECT + ', ''column'', ' + TASK_COLUMN + ', ''followers_ids'', coalesce((SELECT ' +
      'jsonb_agg(f.user_id) FROM public.task_followers f WHERE f.task_id = t.id), CAST(''[]'' AS jsonb)), ''collaborator_ids'', ' +
      'coalesce((SELECT jsonb_agg(c2.user_id) FROM public.task_collaborators c2 WHERE c2.task_id = t.id), CAST(''[]'' AS jsonb))) AS j ' +
      'FROM public.project_tasks t WHERE (t.office_id = ' + MY_OFFICE + ' OR (t.office_id IS NULL AND t.project_id IN (SELECT id FROM pr))) ' +
      'AND (t.project_id IS NULL OR t.project_id IN (SELECT id FROM pr)) ' +
      'AND (t.project_id IS NULL OR t.project_id NOT IN (SELECT id FROM pr WHERE status = ''Em Obra'') OR t.column_id IN (SELECT id FROM geral))) x), ' +
      'CAST(''[]'' AS jsonb)), ''checklist_items'', coalesce((SELECT jsonb_agg(to_jsonb(k) || jsonb_build_object(''parent_task'', ' +
      'jsonb_build_object(''id'', t.id, ''project_id'', t.project_id, ''column_id'', t.column_id, ''priority'', t.priority, ' +
      '''start_date'', t.start_date, ''due_date'', t.due_date, ''deadline_date'', t.deadline_date, ''content'', t.content, ' +
      '''office_id'', t.office_id, ''status'', t.status, ''task_status'', t.task_status, ''recurrence_id'', t.recurrence_id, ' +
      '''project'', ' + TASK_PROJECT + ', ''column'', ' + TASK_COLUMN + ')) ORDER BY k.id) FROM public.task_checklists k ' +
      'JOIN public.project_tasks t ON t.id = k.task_id WHERE k.assignee_id IS NOT NULL AND ' +
      '((t.project_id IS NULL AND t.office_id = ' + MY_OFFICE + ') OR t.project_id IN (SELECT id FROM pr)) AND ' +
      '(t.project_id IS NULL OR t.project_id NOT IN (SELECT id FROM pr WHERE status = ''Em Obra'') OR t.column_id IN (SELECT id FROM geral))), ' +
      'CAST(''[]'' AS jsonb))) AS text) AS j', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
