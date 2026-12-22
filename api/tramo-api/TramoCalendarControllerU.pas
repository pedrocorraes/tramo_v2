unit TramoCalendarControllerU;

// Leituras do Calendario (calendarService do front): projetos ativos, tarefas com data, tarefas "A agendar", tarefas antigas sem
// escritorio, fases Geral dos projetos "Em Obra", itens de checklist com responsavel, e, de uma vez so, os agendamentos
// adicionais, a ultima entrada em Revisao e quem tem comentario. Cada rota devolve o mesmo formato do PostgREST (projeto, fase/setor
// e colaboradores embutidos na tarefa), sem o limite de 1000 linhas.
//
// So leitura, e quem pode ler e do BANCO (policies de escritorio): todo papel recebe o escritorio inteiro, como as tarefas; a tela
// escolhe o que mostrar. O que o front decide por papel (so os itens de checklist da propria pessoa) vem como parametro
// assignee_id, igual ao de hoje. Os filtros por projeto/fase "Em Obra" continuam no front (passesCalendarFilters).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/calendar')]
  TCalendarController = class(TTramoController)
  public
    // GET -> [{ id, status }] projetos nao arquivados do escritorio
    [MVCPath('/projects')]
    [MVCHTTPMethod([httpGET])]
    procedure ActiveProjects;

    // GET -> tarefas com prazo (due_date), por due_date e id
    [MVCPath('/dated-tasks')]
    [MVCHTTPMethod([httpGET])]
    procedure DatedTasks;

    // GET -> tarefas sem data e com responsavel (a lista "A agendar"), por order_index e id
    [MVCPath('/undated-tasks')]
    [MVCHTTPMethod([httpGET])]
    procedure UndatedTasks;

    // GET ?assignee_id= -> tarefas antigas sem escritorio dos projetos ativos (legado; hoje vem vazio). assignee_id opcional.
    [MVCPath('/legacy-tasks')]
    [MVCHTTPMethod([httpGET])]
    procedure LegacyTasks;

    // GET -> [uuid] fases Geral dos projetos ativos em acompanhamento ("Em Obra")
    [MVCPath('/general-columns')]
    [MVCHTTPMethod([httpGET])]
    procedure GeneralColumns;

    // GET ?assignee_id= -> itens de checklist com responsavel (todos, ou so os da pessoa), com a tarefa-mae. assignee_id opcional.
    [MVCPath('/assigned-checklists')]
    [MVCHTTPMethod([httpGET])]
    procedure AssignedChecklists;

    // POST { block_task_ids?, review_task_ids?, comment_task_ids? } (ate 5000 ids cada)
    //   -> { blocks, review_entered_at, tasks_with_comments }: agendamentos adicionais dessas tarefas; mapa tarefa -> ultima entrada em
    //   Revisao; e quais das tarefas tem pelo menos um comentario. E POST so porque a lista de ids nao cabe na URL.
    [MVCPath('/task-extras')]
    [MVCHTTPMethod([httpPOST])]
    procedure TaskExtras;

    // GET -> uma tarefa com os mesmos campos da carga (para reler so ela depois de gravar)
    [MVCPath('/tasks/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure CalendarTask;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoPermissionsU,
  TramoQueryU,
  TramoTaskSqlU,
  TramoUtilU;

const
  MY_OFFICE = 'public.get_my_office_id()';
  MAX_IDS = 5000;

  // A tarefa como o calendario a recebe: a linha inteira + projeto, colaboradores e fase/setor. t = project_tasks.
  CAL_TASK = 'to_jsonb(t) || jsonb_build_object(''project'', ' + TASK_PROJECT + ', ''collaborators'', ' + TASK_COLLABORATORS +
    ', ''column'', ' + TASK_COLUMN + ')';

  // Projetos do escritorio que nao estao arquivados
  ACTIVE_PROJECTS = '(SELECT p.id FROM public.projects p WHERE p.office_id = ' + MY_OFFICE + ' AND (p.archived IS NULL OR p.archived = false))';

function OptionalUuid(const AValue, AName: string): string;
begin
  Result := LowerCase(Trim(AValue));
  if (Result <> '') and not IsUuid(Result) then
    raise ETramoHttp.Create(400, 'VAL-ID', Format(Pt('%s inv\u00e1lido'), [AName]));
end;

// Lista de uuids do corpo (campo opcional) como texto separado por virgula, para string_to_array no SQL.
function IdList(const ABody: TJSONObject; const AName: string): string;
var
  LValue, LItem: TJSONValue;
begin
  Result := '';
  LValue := ABody.GetValue(AName);
  if (LValue = nil) or (LValue is TJSONNull) then
    Exit;
  if not (LValue is TJSONArray) then
    raise ETramoHttp.Create(400, 'VAL-IDS', Format(Pt('%s deve ser uma lista de identificadores'), [AName]));
  if TJSONArray(LValue).Count > MAX_IDS then
    raise ETramoHttp.Create(400, 'VAL-SIZE', Format(Pt('%s aceita at\u00e9 %d identificadores'), [AName, MAX_IDS]));
  for LItem in TJSONArray(LValue) do
  begin
    if not (LItem is TJSONString) or not IsUuid(TJSONString(LItem).Value) then
      raise ETramoHttp.Create(400, 'VAL-IDS', Format(Pt('%s deve ser uma lista de identificadores'), [AName]));
    if Result <> '' then
      Result := Result + ',';
    Result := Result + LowerCase(TJSONString(LItem).Value);
  end;
end;

procedure TCalendarController.ActiveProjects;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(jsonb_build_object(''id'', p.id, ''status'', p.status) ORDER BY p.id), jsonb_build_array()) AS text) AS j ' +
      'FROM public.projects p WHERE p.office_id = ' + MY_OFFICE + ' AND (p.archived IS NULL OR p.archived = false)', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCalendarController.DatedTasks;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(x.j ORDER BY x.due_date, x.id), jsonb_build_array()) AS text) AS j FROM (' +
      'SELECT t.id, t.due_date, ' + CAL_TASK + ' AS j FROM public.project_tasks t WHERE t.office_id = ' + MY_OFFICE +
      ' AND t.due_date IS NOT NULL) x', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCalendarController.UndatedTasks;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(x.j ORDER BY x.order_index, x.id), jsonb_build_array()) AS text) AS j FROM (' +
      'SELECT t.id, t.order_index, ' + CAL_TASK + ' AS j FROM public.project_tasks t WHERE t.office_id = ' + MY_OFFICE +
      ' AND t.due_date IS NULL AND t.start_date IS NULL AND t.assignee_id IS NOT NULL) x', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCalendarController.LegacyTasks;
var
  LCaller: TTramoCaller;
  LAssignee: string;
begin
  try
    LCaller := Authenticate;
    LAssignee := OptionalUuid(Context.Request.QueryStringParam('assignee_id'), 'assignee_id');
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(x.j ORDER BY x.order_index, x.id), jsonb_build_array()) AS text) AS j FROM (' +
      'SELECT t.id, t.order_index, to_jsonb(t) || jsonb_build_object(''project'', ' + TASK_PROJECT + ') AS j FROM public.project_tasks t ' +
      'WHERE t.office_id IS NULL AND t.project_id IN ' + ACTIVE_PROJECTS +
      ' AND (CAST(:a AS text) = '''' OR t.assignee_id = CAST(NULLIF(:a, '''') AS uuid))) x', [TFwkParam.Create('a', LAssignee)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCalendarController.GeneralColumns;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(c.id ORDER BY c.id), jsonb_build_array()) AS text) AS j FROM public.project_columns c ' +
      'WHERE c.is_general = true AND c.project_id IN (SELECT p.id FROM public.projects p WHERE p.office_id = ' + MY_OFFICE +
      ' AND (p.archived IS NULL OR p.archived = false) AND p.status = ''Em Obra'')', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCalendarController.AssignedChecklists;
var
  LCaller: TTramoCaller;
  LAssignee: string;
begin
  try
    LCaller := Authenticate;
    LAssignee := OptionalUuid(Context.Request.QueryStringParam('assignee_id'), 'assignee_id');
    // a tarefa-mae tem que ser do escritorio (ou antiga sem escritorio, de projeto do escritorio): a RLS ja isola, isto e o cinto
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(to_jsonb(k) || jsonb_build_object(''parent_task'', jsonb_build_object(''id'', t.id, ' +
      '''project_id'', t.project_id, ''column_id'', t.column_id, ''priority'', t.priority, ''start_date'', t.start_date, ' +
      '''due_date'', t.due_date, ''content'', t.content, ''office_id'', t.office_id, ''status'', t.status, ''project'', ' + TASK_PROJECT +
      ')) ORDER BY k.id), jsonb_build_array()) AS text) AS j FROM public.task_checklists k JOIN public.project_tasks t ON t.id = k.task_id ' +
      'WHERE k.assignee_id IS NOT NULL AND (CAST(:a AS text) = '''' OR k.assignee_id = CAST(NULLIF(:a, '''') AS uuid)) ' +
      'AND (t.office_id = ' + MY_OFFICE + ' OR (t.office_id IS NULL AND t.project_id IN ' + ACTIVE_PROJECTS + '))',
      [TFwkParam.Create('a', LAssignee)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCalendarController.TaskExtras;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LBlocks, LReview, LComments: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LBlocks := IdList(LBody, 'block_task_ids');
    LReview := IdList(LBody, 'review_task_ids');
    LComments := IdList(LBody, 'comment_task_ids');
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(' +
      '''blocks'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', b.id, ''task_id'', b.task_id, ''start_time'', b.start_time, ' +
      '''end_time'', b.end_time, ''created_at'', b.created_at, ''revision_number'', b.revision_number) ORDER BY b.start_time, b.id) ' +
      'FROM public.task_time_blocks b WHERE b.task_id = ANY(CAST(string_to_array(:bt, '','') AS uuid[]))), jsonb_build_array()), ' +
      '''review_entered_at'', coalesce((SELECT jsonb_object_agg(CAST(h.task_id AS text), h.d) FROM (SELECT s.task_id, max(s.created_at) AS d ' +
      'FROM public.task_status_history s WHERE s.to_status = ''review'' AND s.event_type = ''status_change'' ' +
      'AND s.task_id = ANY(CAST(string_to_array(:rt, '','') AS uuid[])) GROUP BY s.task_id) h), jsonb_build_object()), ' +
      '''tasks_with_comments'', coalesce((SELECT jsonb_agg(DISTINCT m.task_id) FROM public.task_comments m WHERE m.office_id = ' + MY_OFFICE +
      ' AND m.task_id = ANY(CAST(string_to_array(:ct, '','') AS uuid[]))), jsonb_build_array())) AS text) AS j',
      [TFwkParam.Create('bt', LBlocks), TFwkParam.Create('rt', LReview), TFwkParam.Create('ct', LComments)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TCalendarController.CalendarTask;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(' + CAL_TASK + ' AS text) AS j FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
