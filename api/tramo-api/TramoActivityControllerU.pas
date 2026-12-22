unit TramoActivityControllerU;

// Historico de atividade das tarefas e recalculo da estimativa de horas.
//
// Historico: o que o front de hoje faz em 3 consultas + 1 de nomes (task_status_history, task_activity_log e as tarefas do projeto,
// cada uma em paginas de 1000) a API faz numa so, com o JSON montado pelo Postgres. O que e APRESENTACAO continua no front
// (traduzir o evento em frase, agrupar por dia ou por tarefa, juntar as criacoes em rajada): so entregamos os eventos, ja
// filtrados por escopo e com o nome de quem agiu e dos responsaveis.
//
// Estimativa: taskEstimateService.recalculateTaskEstimate soma o agendamento principal e os blocos adicionais e grava em
// project_tasks.programmed_hours. Aqui o calculo roda no banco, no mesmo UPDATE que grava (sem ler, calcular no navegador e
// gravar depois). "Dia local" e o dia no fuso do escritorio (o front usa o fuso do navegador).
// Quem pode ver/gravar e do BANCO: as policies de leitura sao do escritorio (como o resto das tarefas) e o UPDATE passa pela
// policy de project_tasks.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/task-activity')]
  TTaskActivityController = class(TTramoController)
  public
    // GET ?project_id=&scope=main|all  -> eventos do projeto (inclui tarefas ja excluidas), do mais novo ao mais velho.
    // GET ?task_id=                    -> eventos de UMA tarefa.
    // Cada evento: { id, task_id, task_title, project_id, event_type, actor_id, actor_name, payload, created_at }.
    // "Sistema" quando nao ha autor; "Usuario Removido" quando o autor nao e mais do escritorio. Em eventos de troca de
    // responsavel o payload ganha old_assignee_name / new_assignee_name.
    // scope=main (padrao do front no projeto e "main"; sem scope = "all"): comentario, edicao de titulo/descricao, troca de
    // responsavel, exclusao, tarefa criada, status para Concluida/Revisao/Travada e mudanca do PRAZO FINAL.
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure Events;
  end;

  [MVCPath('/api/v1/task-estimates')]
  TTaskEstimatesController = class(TTramoController)
  public
    // POST -> recalcula e grava programmed_hours da tarefa. Resposta { id, programmed_hours }.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPOST])]
    procedure Recalculate;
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
  MAX_EVENTS = 10000;   // por fonte; o front corta em 10 paginas de 1000

  // Status que tornam o evento "principal" (mesma lista do front)
  MAIN_STATUS_FILTER = ' AND h.event_type = ''status_change'' AND h.to_status IN (''done'', ''review'', ''stuck'', ''blocked'')';
  MAIN_LOG_FILTER = ' AND (l.event_type IN (''comment_added'', ''content_edited'', ''assignee_changed'', ''task_deleted'') ' +
    'OR (l.event_type = ''rescheduled'' AND (l.payload->>''old_deadline_date'') IS DISTINCT FROM (l.payload->>''new_deadline_date'')))';

{ Monta a consulta do historico. :k = project_id ou task_id; :gone = "Usuario Removido"; :system = "Sistema". }
function ActivitySql(const AByTask, AMain: Boolean): string;
var
  LKey, LStatusExtra, LLogExtra, LCreated: string;
begin
  if AByTask then
    LKey := 'task_id'
  else
    LKey := 'project_id';
  LStatusExtra := '';
  LLogExtra := '';
  if AMain then
  begin
    LStatusExtra := MAIN_STATUS_FILTER;
    LLogExtra := MAIN_LOG_FILTER;
  end;

  // "Tarefa criada" nao existe como evento: vem das tarefas do projeto (sem as ocorrencias geradas por repeticao)
  LCreated := '';
  if not AByTask then
    LCreated := ' UNION ALL (SELECT ''created-'' || CAST(t.id AS text), t.id, t.content, t.project_id, ''task_created'', t.user_id, ' +
      'jsonb_build_object(), t.created_at FROM public.project_tasks t WHERE t.project_id = CAST(:k AS uuid) AND t.recurrence_id IS NULL ' +
      'AND t.office_id = ' + MY_OFFICE + ' ORDER BY t.created_at DESC, t.id LIMIT ' + IntToStr(MAX_EVENTS) + ')';

  Result :=
    'WITH raw AS ((SELECT CAST(h.id AS text) AS id, h.task_id, h.task_title, h.project_id, h.event_type, h.changed_by AS actor_id, ' +
    'CASE WHEN h.event_type = ''revision_edit'' THEN jsonb_build_object(''old_value'', h.old_value, ''new_value'', h.new_value) ' +
    'ELSE jsonb_build_object(''from_status'', h.from_status, ''to_status'', h.to_status, ''reason'', h.reason) END AS payload, ' +
    'h.created_at FROM public.task_status_history h WHERE h.' + LKey + ' = CAST(:k AS uuid) AND h.office_id = ' + MY_OFFICE +
    LStatusExtra + ' ORDER BY h.created_at DESC, h.id LIMIT ' + IntToStr(MAX_EVENTS) + ') ' +
    'UNION ALL (SELECT CAST(l.id AS text), l.task_id, l.task_title, l.project_id, l.event_type, l.actor_id, coalesce(l.payload, ' +
    'jsonb_build_object()), l.created_at FROM public.task_activity_log l WHERE l.' + LKey + ' = CAST(:k AS uuid) AND l.office_id = ' +
    MY_OFFICE + LLogExtra + ' ORDER BY l.created_at DESC, l.id LIMIT ' + IntToStr(MAX_EVENTS) + ')' + LCreated + '), ' +
    // nome de cada pessoa do escritorio: nome completo, senao a parte do e-mail antes do @ (chr(64))
    'nm AS (SELECT CAST(p.id AS text) AS id, coalesce(nullif(p.full_name, ''''), nullif(split_part(p.email, chr(64), 1), '''')) AS n ' +
    'FROM public.profiles p WHERE p.office_id = ' + MY_OFFICE + ') ' +
    'SELECT CAST(coalesce(jsonb_agg(jsonb_build_object(''id'', r.id, ''task_id'', r.task_id, ''task_title'', r.task_title, ' +
    '''project_id'', r.project_id, ''event_type'', r.event_type, ''actor_id'', r.actor_id, ' +
    '''actor_name'', CASE WHEN r.actor_id IS NULL THEN CAST(:system AS text) ELSE coalesce(a.n, CAST(:gone AS text)) END, ' +
    '''payload'', CASE WHEN r.event_type IN (''assignee_changed'', ''checklist_item_assignee_changed'') THEN r.payload || jsonb_build_object(' +
    '''old_assignee_name'', CASE WHEN nullif(r.payload->>''old_assignee_id'', '''') IS NULL THEN NULL ELSE coalesce(o.n, CAST(:gone AS text)) END, ' +
    '''new_assignee_name'', CASE WHEN nullif(r.payload->>''new_assignee_id'', '''') IS NULL THEN NULL ELSE coalesce(w.n, CAST(:gone AS text)) END) ' +
    'ELSE r.payload END, ''created_at'', r.created_at) ORDER BY r.created_at DESC, r.id), jsonb_build_array()) AS text) AS j ' +
    'FROM raw r LEFT JOIN nm a ON a.id = CAST(r.actor_id AS text) LEFT JOIN nm o ON o.id = r.payload->>''old_assignee_id'' ' +
    'LEFT JOIN nm w ON w.id = r.payload->>''new_assignee_id''';
end;

{ ---------- historico ---------- }

procedure TTaskActivityController.Events;
var
  LCaller: TTramoCaller;
  LProject, LTask, LScope: string;
  LByTask: Boolean;
begin
  try
    LCaller := Authenticate;
    LProject := LowerCase(Trim(Context.Request.QueryStringParam('project_id')));
    LTask := LowerCase(Trim(Context.Request.QueryStringParam('task_id')));
    LScope := LowerCase(Trim(Context.Request.QueryStringParam('scope')));
    if (LProject <> '') = (LTask <> '') then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe project_id ou task_id (um s\u00f3)'));
    if (LProject <> '') and not IsUuid(LProject) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('project_id inv\u00e1lido'));
    if (LTask <> '') and not IsUuid(LTask) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('task_id inv\u00e1lido'));
    if (LScope <> '') and (LScope <> 'main') and (LScope <> 'all') then
      raise ETramoHttp.Create(400, 'VAL-SCOPE', Pt('scope deve ser main ou all'));
    LByTask := LTask <> '';
    if LByTask then
      LProject := LTask;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, ActivitySql(LByTask, (LScope = 'main') and not LByTask),
      [TFwkParam.Create('k', LProject), TFwkParam.Create('gone', Pt('Usu\u00e1rio Removido')),
       TFwkParam.Create('system', 'Sistema')]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- estimativa ---------- }

procedure TTaskEstimatesController.Recalculate;
var
  LCaller: TTramoCaller;
  LId: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if not GDb.QueryOne('SELECT 1 AS x FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa n\u00e3o encontrada'));
        LRow.Free;
        LResult := RecalculateEstimate(ATx, LId);
        // a tarefa existe e e do escritorio: sem linha atualizada = a policy de UPDATE escondeu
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
end;

end.
