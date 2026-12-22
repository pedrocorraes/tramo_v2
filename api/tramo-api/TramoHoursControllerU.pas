unit TramoHoursControllerU;

// /api/v1/hours: as leituras de horas e de tarefas que as telas novas do v1 (Itens 298, 299 e 309; a conferencia de
// horas, as horas por tipo, o desempenho da pessoa, o Cronograma) fazem, numa consulta so cada uma. A RLS decide o que
// cada pessoa le (o Colaborador, so as horas das tarefas dele, Bloco 42). O nome do projeto que a pessoa nao le (a
// proposta, Bloco 37) vem da funcao task_project_titles (B2 do v1), como na tela do Pedro.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/hours')]
  THoursController = class(TTramoController)
  public
    // GET ?from=&to=&user_id=&open=1 -> os registros do escritorio que comecaram entre from e to (ISO 8601; sem to, ate
    //   agora), da pessoa (user_id) ou de todos, com setor { name, color } e task { id, content, project_id, column_id,
    //   project { nome_project }, column { sector_id, sector { name, color } } }. open=1 junta os cronometros abertos de
    //   qualquer data. Ordem: start_time, id.
    [MVCPath('/logs')]
    [MVCHTTPMethod([httpGET])]
    procedure Logs;

    // POST { task_ids: [..] (ate 200) } -> [{ task_id, user_id, user_name, start_time, end_time, duration_minutes }]
    [MVCPath('/by-tasks')]
    [MVCHTTPMethod([httpPOST])]
    procedure ByTasks;

    // GET ?sector_id= -> [{ user_id, user_name, start_time, end_time, duration_minutes }]: as horas que ficaram no setor
    //   (as das tarefas de setor ja excluidas, Item 309)
    [MVCPath('/by-sector')]
    [MVCHTTPMethod([httpGET])]
    procedure BySector;

    // POST { task_ids } -> [{ task_id, project_id, nome, is_proposal, archived }] (funcao task_project_titles)
    [MVCPath('/task-titles')]
    [MVCHTTPMethod([httpPOST])]
    procedure TaskTitles;

    // POST { task_ids } -> [{ id, content, project_id, project_name }]
    [MVCPath('/tasks')]
    [MVCHTTPMethod([httpPOST])]
    procedure Tasks;

    // POST { ids } -> [{ id, full_name, dias_trabalho, is_active }] (as pessoas do escritorio, inclusive arquivadas)
    [MVCPath('/people')]
    [MVCHTTPMethod([httpPOST])]
    procedure People;

    // GET ?task_id= -> { has_hours }: ha hora lancada na tarefa (funcao task_has_time_logs: conta tambem as de outra pessoa)
    // GET ?user_id= -> { count }: as tarefas abertas da pessoa (fora de projeto arquivado; a serie de repeticao conta uma vez),
    //   o aviso ao arquivar alguem na Equipe (v1)
    [MVCPath('/open-tasks')]
    [MVCHTTPMethod([httpGET])]
    procedure OpenTasks;

    // POST { task_ids } -> [{ task_id, start_time, end_time, revision_number }]: os agendamentos das tarefas (a carga da equipe)
    [MVCPath('/blocks')]
    [MVCHTTPMethod([httpPOST])]
    procedure Blocks;

    // POST { user_id, task_ids } -> [task_id]: as tarefas da lista em que a pessoa e colaboradora (Item 306 do v1)
    [MVCPath('/collaborations')]
    [MVCHTTPMethod([httpPOST])]
    procedure Collaborations;

    [MVCPath('/has-hours')]
    [MVCHTTPMethod([httpGET])]
    procedure HasHours;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoPermissionsU,
  TramoQueryU,
  TramoUtilU;

const
  // o nome do projeto: o que a pessoa le, senao o da funcao (a proposta que ela nao le); a fase e o setor da tarefa
  TASK_JSON =
    'CASE WHEN t.id IS NULL THEN NULL ELSE jsonb_build_object(''id'', t.id, ''content'', t.content, ''project_id'', t.project_id, ' +
    '''column_id'', t.column_id, ''project'', CASE WHEN t.project_id IS NULL THEN NULL ELSE jsonb_build_object(''nome_project'', ' +
    'coalesce(pr.nome_project, (SELECT n.nome FROM public.task_project_titles(ARRAY[t.id]) n LIMIT 1))) END, ' +
    '''column'', CASE WHEN pc.id IS NULL THEN NULL ELSE jsonb_build_object(''sector_id'', pc.sector_id, ''sector'', ' +
    'CASE WHEN cs.id IS NULL THEN NULL ELSE jsonb_build_object(''name'', cs.name, ''color'', cs.color) END) END) END';

  LOG_FROM =
    'FROM public.task_time_logs l ' +
    'LEFT JOIN public.office_sectors ls ON ls.id = l.setor_id ' +
    'LEFT JOIN public.project_tasks t ON t.id = l.task_id ' +
    'LEFT JOIN public.projects pr ON pr.id = t.project_id ' +
    'LEFT JOIN public.project_columns pc ON pc.id = t.column_id ' +
    'LEFT JOIN public.office_sectors cs ON cs.id = pc.sector_id ';

function IsoParam(const AController: TTramoController; const AValue, AName: string): string;
begin
  Result := Trim(AValue);
  if (Result <> '') and (Length(Result) < 10) then
    raise ETramoHttp.Create(400, 'VAL-' + UpperCase(AName), Format(Pt('%s deve ser uma data (ISO 8601)'), [AName]));
end;

procedure THoursController.Logs;
var
  LCaller: TTramoCaller;
  LFrom, LTo, LUser, LOpen: string;
begin
  try
    LCaller := Authenticate;
    LFrom := IsoParam(Self, Context.Request.QueryStringParam('from'), 'from');
    LTo := IsoParam(Self, Context.Request.QueryStringParam('to'), 'to');
    LUser := Trim(Context.Request.QueryStringParam('user_id'));
    if (LUser <> '') and not IsUuid(LUser) then
      raise ETramoHttp.Create(400, 'VAL-USER', Pt('user_id inv\u00e1lido'));
    LOpen := Trim(Context.Request.QueryStringParam('open'));
    if LFrom = '' then
      raise ETramoHttp.Create(400, 'VAL-FROM', Pt('Informe o in\u00edcio do per\u00edodo (from)'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT l.*, CASE WHEN ls.id IS NULL THEN NULL ELSE jsonb_build_object(''name'', ls.name, ''color'', ls.color) END AS setor, ' +
      TASK_JSON + ' AS task ' + LOG_FROM +
      'WHERE l.office_id = public.get_my_office_id() ' +
      'AND (:u = '''' OR l.user_id = CAST(NULLIF(:u, '''') AS uuid)) ' +
      'AND ((l.start_time >= CAST(:f AS timestamptz) AND (:t = '''' OR l.start_time <= CAST(NULLIF(:t, '''') AS timestamptz))) ' +
      'OR (:o = ''1'' AND l.end_time IS NULL))',
      'x.start_time, x.id'),
      [TFwkParam.Create('u', LowerCase(LUser)), TFwkParam.Create('f', LFrom), TFwkParam.Create('t', LTo), TFwkParam.Create('o', LOpen)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure THoursController.ByTasks;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LIds: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LIds := BodyIdList(LBody, 'task_ids', 200);
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT l.id, l.task_id, l.user_id, p.full_name AS user_name, l.start_time, l.end_time, l.duration_minutes ' +
      'FROM public.task_time_logs l LEFT JOIN public.profiles p ON p.id = l.user_id ' +
      'WHERE l.office_id = public.get_my_office_id() AND :ids <> '''' ' +
      'AND l.task_id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', 'x.start_time, x.id'),
      [TFwkParam.Create('ids', LIds)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THoursController.BySector;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT l.id, l.user_id, p.full_name AS user_name, l.start_time, l.end_time, l.duration_minutes ' +
      'FROM public.task_time_logs l LEFT JOIN public.profiles p ON p.id = l.user_id ' +
      'WHERE l.office_id = public.get_my_office_id() AND l.setor_id = CAST(:s AS uuid)', 'x.id'),
      [TFwkParam.Create('s', QueryUuid('sector_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure THoursController.TaskTitles;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT n.task_id, n.project_id, n.nome, n.is_proposal, n.archived ' +
      'FROM public.task_project_titles(CAST(string_to_array(:ids, '','') AS uuid[])) n WHERE :ids <> ''''', 'x.task_id'),
      [TFwkParam.Create('ids', BodyIdList(LBody, 'task_ids', 200))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THoursController.Tasks;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT t.id, t.content, t.project_id, CASE WHEN t.project_id IS NULL THEN NULL ELSE ' +
      'coalesce(pr.nome_project, (SELECT n.nome FROM public.task_project_titles(ARRAY[t.id]) n LIMIT 1)) END AS project_name ' +
      'FROM public.project_tasks t LEFT JOIN public.projects pr ON pr.id = t.project_id ' +
      'WHERE :ids <> '''' AND t.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', 'x.id'),
      [TFwkParam.Create('ids', BodyIdList(LBody, 'task_ids', 200))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THoursController.People;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT p.id, p.full_name, p.dias_trabalho, p.is_active FROM public.profiles p ' +
      'WHERE p.office_id = public.get_my_office_id() AND :ids <> '''' AND p.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', 'x.id'),
      [TFwkParam.Create('ids', BodyIdList(LBody, 'ids', 200))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THoursController.Blocks;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT b.task_id, b.start_time, b.end_time, b.revision_number FROM public.task_time_blocks b ' +
      'WHERE :ids <> '''' AND b.task_id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', 'x.task_id, x.start_time'),
      [TFwkParam.Create('ids', BodyIdList(LBody, 'task_ids', 200))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THoursController.Collaborations;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LUser: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LUser := JsonStr(LBody, 'user_id');
    if not IsUuid(LUser) then
      raise ETramoHttp.Create(400, 'VAL-USER', Pt('user_id inv\u00e1lido'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(DISTINCT c.task_id), CAST(''[]'' AS jsonb)) AS text) AS j FROM public.task_collaborators c ' +
      'WHERE c.user_id = CAST(:u AS uuid) AND :ids <> '''' AND c.task_id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))',
      [TFwkParam.Create('u', LUser), TFwkParam.Create('ids', BodyIdList(LBody, 'task_ids', 200))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THoursController.OpenTasks;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''count'', count(DISTINCT coalesce(t.recurrence_id, t.id))) AS text) AS j ' +
      'FROM public.project_tasks t LEFT JOIN public.projects p ON p.id = t.project_id ' +
      'WHERE t.office_id = public.get_my_office_id() AND t.assignee_id = CAST(:u AS uuid) AND t.status IS DISTINCT FROM ''done'' ' +
      'AND p.archived IS NOT TRUE', [TFwkParam.Create('u', QueryUuid('user_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure THoursController.HasHours;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''has_hours'', public.task_has_time_logs(CAST(:t AS uuid)) IS TRUE) AS text) AS j',
      [TFwkParam.Create('t', QueryUuid('task_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
