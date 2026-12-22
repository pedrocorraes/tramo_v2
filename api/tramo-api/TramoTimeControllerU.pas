unit TramoTimeControllerU;

// Cronometro e expediente: o registro de horas das tarefas (task_time_logs) e o ponto do dia (work_shifts).
//
// O que o front de hoje faz em varias idas ao banco, sem transacao, a API faz numa so:
//  - ligar o cronometro = achar o que ja esta ligado, pausar os outros, abrir este e ligar o dia (retomar a pausa ou
//    iniciar). Se a parte do dia falhar, o cronometro fica (savepoint), como a tela de hoje.
//  - inserir intervalo no ponto = encurtar o periodo e abrir o outro; um sem o outro nao existe.
// Quem pode o que e do BANCO: task_time_logs_* (so manager+, o responsavel e a equipe ligam; so o dono ou manager+ mexe),
// guard_work_shifts (sobreposicao, futuro, hierarquia), uq_work_shifts_open_shift e o indice de um cronometro aberto por
// pessoa. A API acrescenta que tarefa e pessoa sao DO escritorio e que "hoje" e o dia no fuso do escritorio.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/time-logs')]
  TTimeLogsController = class(TTramoController)
  public
    // GET ?task_id= -> registros da tarefa, mais novos primeiro, com `user` e o nome de quem lancou/editou.
    // Em lote: ?project_id= (todas as tarefas do projeto) ou ?user_id=&from=&to= (os de uma pessoa no intervalo, ISO 8601, pelo inicio).
    // &with=task acrescenta `task` { content, project { nome_project } }.
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListLogs;

    // GET ?task_id= -> { total_minutes, has_logs }: soma (o aberto conta ate agora) e se ha hora lancada por QUALQUER pessoa
    [MVCPath('/summary')]
    [MVCHTTPMethod([httpGET])]
    procedure Summary;

    // GET -> meus cronometros abertos, com titulo, status e projeto da tarefa
    [MVCPath('/open')]
    [MVCHTTPMethod([httpGET])]
    procedure OpenTimers;

    // GET ?task_id= -> meu cronometro aberto nesta tarefa, ou null
    [MVCPath('/active')]
    [MVCHTTPMethod([httpGET])]
    procedure Active;

    // GET ?since=<ISO>&dismissed=<uuid> -> a tarefa pausada que fica no cabecalho, ou null
    [MVCPath('/header-task')]
    [MVCHTTPMethod([httpGET])]
    procedure HeaderTask;

    // POST { task_id } -> { log, stopped: [{ task_id, task_title, minutes }], day: { action, shift } }. Idempotente se esta tarefa
    // ja esta ligada. 409 TIMER-NEEDS-REVIEW se o OUTRO cronometro esta "longo" (mais de 8 h ou de outro dia): nada e pausado
    // as cegas. 403 TIMER-NOT-ALLOWED se o banco recusa o play. 422 se a tarefa esta concluida.
    [MVCPath('/start')]
    [MVCHTTPMethod([httpPOST])]
    procedure Start;

    // POST { adjusted_minutes? } -> pausa. Idempotente: parar o que ja parou devolve o registro.
    [MVCPath('/($id)/stop')]
    [MVCHTTPMethod([httpPOST])]
    procedure Stop;

    // POST { task_id, date: AAAA-MM-DD, hours, minutes, user_id?, description?, revision_number? } -> 201 (lancamento manual)
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure LogManual;

    // PATCH { date, hours, minutes, description?, revision_number? }
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateLog;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveLog;
  end;

  [MVCPath('/api/v1/day')]
  TWorkDayController = class(TTramoController)
  public
    // GET -> { state: none|working|paused|ended, shift, worked_before_ms, last_ended_at } do dia (no fuso do escritorio)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure Status;
  end;

  [MVCPath('/api/v1/work-shifts')]
  TWorkShiftsController = class(TTramoController)
  public
    // GET -> [{ id, full_name }] de quem aparece em ?ids=a,b (ate 200), inclusive arquivados (a lista da equipe so traz os ativos)
    [MVCPath('/authors')]
    [MVCHTTPMethod([httpGET])]
    procedure Authors;

    // GET ?user_id=&from=&to= -> periodos de ponto cujo INICIO cai no intervalo (a propria pessoa, ou manager+ de qualquer uma)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListShifts;

    // POST {} -> iniciar o dia (idempotente: devolve o periodo aberto se ja houver).
    // POST { started_at, ended_at, ended_reason?, user_id? } -> ponto manual (a guarda do banco decide quem pode).
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateShift;

    // PATCH { started_at?, ended_at?, ended_reason? } -> fechar (saida/pausa), reabrir (ended_at e ended_reason null), trocar o motivo
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateShift;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveShift;

    // POST { break_start, break_end } -> parte um periodo FECHADO em dois, numa transacao so
    [MVCPath('/($id)/break')]
    [MVCHTTPMethod([httpPOST])]
    procedure InsertBreak;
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
  MY_OFFICE = 'public.get_my_office_id()';
  STALE_TIMER_MINUTES = 480;   // cronometro "longo": mais de 8 h ligado ou ligado em outro dia (mesmo limite do front)

  LOG_COLS =
    'l.id, l.task_id, l.user_id, l.office_id, l.start_time, l.end_time, l.duration_minutes, l.description, l.is_manual, ' +
    'l.revision_number, l.created_by, l.updated_by, l.updated_at, l.created_at';
  LOG_FIELDS: array[0..13] of string = ('id', 'task_id', 'user_id', 'office_id', 'start_time', 'end_time', 'duration_minutes',
    'description', 'is_manual', 'revision_number', 'created_by', 'updated_by', 'updated_at', 'created_at');
  SHIFT_FIELDS: array[0..9] of string = ('id', 'user_id', 'office_id', 'started_at', 'ended_at', 'ended_reason', 'created_by',
    'updated_by', 'is_manual', 'created_at');

  // Estado do dia da pessoa logada. :tz = fuso do escritorio. "Pausa que atravessa a noite" nao conta: so vale pausa de HOJE.
  SQL_DAY =
    'WITH today AS (SELECT date_trunc(''day'', now() AT TIME ZONE CAST(:tz AS text)) AT TIME ZONE CAST(:tz AS text) AS t), ' +
    'op AS (SELECT s.* FROM public.work_shifts s WHERE s.user_id = auth.uid() AND s.ended_at IS NULL ORDER BY s.started_at DESC LIMIT 1), ' +
    'cl AS (SELECT s.* FROM public.work_shifts s, today WHERE s.user_id = auth.uid() AND s.ended_at IS NOT NULL AND s.started_at >= today.t) ' +
    'SELECT CAST(jsonb_build_object(' +
    '''state'', CASE WHEN EXISTS (SELECT 1 FROM op) THEN ''working'' WHEN NOT EXISTS (SELECT 1 FROM cl) THEN ''none'' ' +
    'WHEN (SELECT c.ended_reason FROM cl c ORDER BY c.ended_at DESC LIMIT 1) = ''pause'' AND (SELECT c.ended_at FROM cl c ' +
    'ORDER BY c.ended_at DESC LIMIT 1) >= (SELECT t FROM today) THEN ''paused'' ELSE ''ended'' END, ' +
    '''shift'', coalesce((SELECT to_jsonb(o) FROM op o), (SELECT to_jsonb(c) FROM cl c ORDER BY c.ended_at DESC LIMIT 1)), ' +
    '''worked_before_ms'', coalesce((SELECT sum(greatest(0, extract(epoch FROM (c.ended_at - c.started_at)) * 1000)) FROM cl c), 0), ' +
    '''last_ended_at'', (SELECT c.ended_at FROM cl c WHERE c.ended_reason IS DISTINCT FROM ''pause'' ORDER BY c.ended_at DESC LIMIT 1)' +
    ') AS text) AS j';

function Tz: string;
begin
  Result := GCfg.Get('tramo.timezone', 'America/Sao_Paulo');
end;

procedure RequireTask(const ATx: IFwkTransaction; const AId: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne('SELECT 1 AS x FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
    [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa n\u00e3o encontrada'));
  LRow.Free;
end;

procedure RequireOfficeMember(const ATx: IFwkTransaction; const AId: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne('SELECT 1 AS x FROM public.profiles p WHERE p.id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE,
    [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(422, 'REF-USER', Pt('A pessoa escolhida n\u00e3o \u00e9 do escrit\u00f3rio.'));
  LRow.Free;
end;

function BodyUuid(const ABody: TJSONObject; const AName: string): string;
begin
  Result := LowerCase(Trim(JsonStr(ABody, AName)));
  if (Result <> '') and not IsUuid(Result) then
    raise ETramoHttp.Create(400, 'VAL-ID', Format(Pt('O campo %s n\u00e3o \u00e9 um identificador v\u00e1lido'), [AName]));
end;

function IsIsoDate(const AText: string): Boolean;
begin
  Result := (Length(AText) = 10) and (AText[5] = '-') and (AText[8] = '-');
end;

{ ---------- registros de horas ---------- }

procedure TTimeLogsController.ListLogs;
var
  LCaller: TTramoCaller;
  LTask, LProject, LUser, LFrom, LTo, LWith, LWhere, LExtra: string;
  LParams: TArray<TFwkParam>;
begin
  try
    LCaller := Authenticate;
    LTask := LowerCase(Trim(Context.Request.QueryStringParam('task_id')));
    LProject := LowerCase(Trim(Context.Request.QueryStringParam('project_id')));
    LUser := LowerCase(Trim(Context.Request.QueryStringParam('user_id')));
    LFrom := Trim(Context.Request.QueryStringParam('from'));
    LTo := Trim(Context.Request.QueryStringParam('to'));
    LWith := ',' + LowerCase(StringReplace(Trim(Context.Request.QueryStringParam('with')), ' ', '', [rfReplaceAll])) + ',';
    if LTask <> '' then
    begin
      if not IsUuid(LTask) then
        raise ETramoHttp.Create(400, 'VAL-ID', Pt('task_id inv\u00e1lido'));
      LWhere := 'l.task_id = CAST(:id AS uuid)';
      LParams := [TFwkParam.Create('id', LTask)];
    end
    else if LProject <> '' then
    begin
      if not IsUuid(LProject) then
        raise ETramoHttp.Create(400, 'VAL-ID', Pt('project_id inv\u00e1lido'));
      LWhere := 'l.task_id IN (SELECT pt.id FROM public.project_tasks pt WHERE pt.project_id = CAST(:id AS uuid) AND pt.office_id = ' + MY_OFFICE + ')';
      LParams := [TFwkParam.Create('id', LProject)];
    end
    else if LUser <> '' then
    begin
      if not IsUuid(LUser) then
        raise ETramoHttp.Create(400, 'VAL-ID', Pt('user_id inv\u00e1lido'));
      if (LFrom = '') or (LTo = '') then
        raise ETramoHttp.Create(400, 'VAL-RANGE', Pt('Informe from e to (data e hora ISO 8601)'));
      LWhere := 'l.user_id = CAST(:id AS uuid) AND l.start_time >= CAST(:f AS timestamptz) AND l.start_time <= CAST(:t AS timestamptz)';
      LParams := [TFwkParam.Create('id', LUser), TFwkParam.Create('f', LFrom), TFwkParam.Create('t', LTo)];
    end
    else
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe task_id, project_id ou user_id (com from e to)'));
    LExtra := '';
    if Pos(',task,', LWith) > 0 then
      LExtra := ', (SELECT jsonb_build_object(''content'', pt2.content, ''project'', (SELECT jsonb_build_object(''nome_project'', pj.nome_project) ' +
        'FROM public.projects pj WHERE pj.id = pt2.project_id)) FROM public.project_tasks pt2 WHERE pt2.id = l.task_id) AS task';
    { A policy mostra o cronometro ABERTO de outra pessoa so para manager+ (os fechados, a todos). }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + LOG_COLS + ', (SELECT p.full_name FROM public.profiles p WHERE p.id = l.created_by) AS created_by_name, ' +
      '(SELECT p.full_name FROM public.profiles p WHERE p.id = l.updated_by) AS updated_by_name, ' +
      '(SELECT jsonb_build_object(''full_name'', p.full_name, ''email'', p.email) FROM public.profiles p WHERE p.id = l.user_id) AS "user"' + LExtra +
      ' FROM public.task_time_logs l WHERE ' + LWhere + ' AND l.office_id = ' + MY_OFFICE, 'x.start_time DESC, x.id'), LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTimeLogsController.Summary;
var
  LCaller: TTramoCaller;
  LTask: string;
begin
  try
    LCaller := Authenticate;
    LTask := LowerCase(Trim(Context.Request.QueryStringParam('task_id')));
    if not IsUuid(LTask) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe task_id'));
    { total_minutes: o que a policy deixa ver (manager+ ve todos; os outros, os fechados e os proprios). has_logs: a funcao do banco
      roda como dona e enxerga tudo, para a tela saber se ha hora de QUALQUER pessoa antes de oferecer o Excluir. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''total_minutes'', coalesce((SELECT sum(CASE WHEN l.end_time IS NOT NULL THEN ' +
      'coalesce(l.duration_minutes, 0) ELSE greatest(0, round(extract(epoch FROM (now() - l.start_time)) / 60)) END) ' +
      'FROM public.task_time_logs l WHERE l.task_id = CAST(:id AS uuid)), 0), ''has_logs'', public.task_has_time_logs(CAST(:id AS uuid))) ' +
      'AS text) AS j', [TFwkParam.Create('id', LTask)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTimeLogsController.OpenTimers;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT l.id, l.task_id, l.start_time, coalesce(NULLIF(t.content, ''''), ''tarefa'') AS task_title, ' +
      'coalesce(NULLIF(t.task_status, ''''), t.status) AS task_status, t.project_id, pr.nome_project AS project_name ' +
      'FROM public.task_time_logs l LEFT JOIN public.project_tasks t ON t.id = l.task_id ' +
      'LEFT JOIN public.projects pr ON pr.id = t.project_id WHERE l.user_id = auth.uid() AND l.end_time IS NULL', 'x.start_time ASC'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTimeLogsController.Active;
var
  LCaller: TTramoCaller;
  LTask: string;
begin
  try
    LCaller := Authenticate;
    LTask := LowerCase(Trim(Context.Request.QueryStringParam('task_id')));
    if not IsUuid(LTask) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe task_id'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(l) AS text) AS j FROM public.task_time_logs l WHERE l.task_id = CAST(:id AS uuid) AND l.user_id = auth.uid() ' +
      'AND l.end_time IS NULL ORDER BY l.start_time DESC LIMIT 1', [TFwkParam.Create('id', LTask)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTimeLogsController.HeaderTask;
var
  LCaller: TTramoCaller;
  LSince, LDismissed: string;
begin
  try
    LCaller := Authenticate;
    LSince := Trim(Context.Request.QueryStringParam('since'));
    LDismissed := LowerCase(Trim(Context.Request.QueryStringParam('dismissed')));
    if LSince = '' then
      raise ETramoHttp.Create(400, 'VAL-SINCE', Pt('Informe since (data e hora ISO 8601)'));
    if (LDismissed <> '') and not IsUuid(LDismissed) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido'));
    { A ultima tarefa cronometrada desde `since` (inicio do dia ou ultimo "Encerrar o dia"), se ainda estiver Em andamento ou Em
      revisao, nao arquivada e a pessoa nao a tirou do cabecalho. Os minutos de hoje sao no fuso do escritorio. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'WITH today AS (SELECT date_trunc(''day'', now() AT TIME ZONE CAST(:tz AS text)) AT TIME ZONE CAST(:tz AS text) AS t), ' +
      'lst AS (SELECT l.id, l.task_id FROM public.task_time_logs l WHERE l.user_id = auth.uid() AND l.is_manual = false ' +
      'AND l.end_time IS NOT NULL AND l.end_time >= CAST(:since AS timestamptz) ORDER BY l.end_time DESC LIMIT 1) ' +
      'SELECT CAST(jsonb_build_object(''log_id'', lst.id, ''task_id'', t.id, ''title'', coalesce(NULLIF(t.content, ''''), ''tarefa''), ' +
      '''status'', coalesce(NULLIF(t.task_status, ''''), t.status), ''project_id'', t.project_id, ''project_name'', pr.nome_project, ' +
      '''minutes_today'', coalesce((SELECT sum(l2.duration_minutes) FROM public.task_time_logs l2, today WHERE l2.user_id = auth.uid() ' +
      'AND l2.task_id = t.id AND l2.is_manual = false AND l2.end_time IS NOT NULL AND l2.start_time >= today.t), 0)) AS text) AS j ' +
      'FROM lst JOIN public.project_tasks t ON t.id = lst.task_id LEFT JOIN public.projects pr ON pr.id = t.project_id ' +
      'WHERE t.archived_at IS NULL AND coalesce(NULLIF(t.task_status, ''''), t.status, ''standby'') IN (''in_progress'', ''doing'', ''review'') ' +
      'AND (CAST(:dis AS text) = '''' OR lst.id <> CAST(NULLIF(:dis, '''') AS uuid))',
      [TFwkParam.Create('tz', Tz), TFwkParam.Create('since', LSince), TFwkParam.Create('dis', LDismissed)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// Liga o cronometro numa transacao. Devolve um objeto com log, stopped e day.
function StartTimer(const AUserId, ATaskId: string): TJSONObject;
var
  LResult: TJSONObject;
begin
  LResult := TJSONObject.Create;
  try
    RunAsUser(GDb, AUserId,
      procedure(const ATx: IFwkTransaction)
      var
        LOpen: TFwkRowSet;
        LRow, LOne: TFwkRow;
        LStopped: TJSONArray;
        LStatus, LDayState, LAction, LSavepointErr: string;
        LExisting, LShift, LDay: TJSONValue;
        LDayObj: TJSONObject;
        LHasSame, LHasLong: Boolean;
        LTitle: string;
      begin
        { A tarefa tem que ser do escritorio e nao estar concluida (a tela nao oferece Play em tarefa concluida). }
        if not GDb.QueryOne('SELECT coalesce(NULLIF(t.task_status, ''''), t.status, ''standby'') AS st FROM public.project_tasks t ' +
          'WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', ATaskId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa n\u00e3o encontrada'));
        try
          LStatus := VarText(LRow['st']);
        finally
          LRow.Free;
        end;
        if LStatus = 'done' then
          raise ETramoHttp.Create(422, 'RULE', Pt('Tarefa conclu\u00edda n\u00e3o tem cron\u00f4metro'));

        { Meus cronometros abertos: o desta tarefa (idempotente), os outros e se algum deles esta "longo". }
        LOpen := GDb.Query('SELECT CAST(l.id AS text) AS id, CAST(l.task_id AS text) AS task_id, ' +
          'coalesce(NULLIF(t.content, ''''), ''tarefa'') AS title, ((extract(epoch FROM (now() - l.start_time)) / 60) > ' +
          IntToStr(STALE_TIMER_MINUTES) + ' OR date_trunc(''day'', l.start_time AT TIME ZONE CAST(:tz AS text)) <> ' +
          'date_trunc(''day'', now() AT TIME ZONE CAST(:tz AS text))) AS is_long FROM public.task_time_logs l ' +
          'LEFT JOIN public.project_tasks t ON t.id = l.task_id WHERE l.user_id = auth.uid() AND l.end_time IS NULL ' +
          'ORDER BY l.start_time ASC', [TFwkParam.Create('tz', Tz)], ATx);
        LStopped := TJSONArray.Create;
        LResult.AddPair('stopped', LStopped);
        try
          LHasSame := False;
          LHasLong := False;
          for LRow in LOpen do
            if VarText(LRow['task_id']) = ATaskId then
              LHasSame := True
            else if SameText(VarText(LRow['is_long']), 'true') or (VarText(LRow['is_long']) = '1') or (VarText(LRow['is_long']) = '-1') then
              LHasLong := True;

          if LHasSame then
          begin
            LExisting := QueryJson(ATx, 'SELECT CAST(to_jsonb(l) AS text) AS j FROM public.task_time_logs l WHERE l.task_id = CAST(:id AS uuid) ' +
              'AND l.user_id = auth.uid() AND l.end_time IS NULL ORDER BY l.start_time DESC LIMIT 1', [TFwkParam.Create('id', ATaskId)]);
            LResult.AddPair('log', LExisting);
            LResult.AddPair('day', TJSONObject.Create.AddPair('action', 'none'));
            Exit;
          end;

          if LHasLong then
            raise ETramoHttp.Create(409, 'TIMER-NEEDS-REVIEW', Pt('H\u00e1 um cron\u00f4metro ligado h\u00e1 muito tempo: ajuste-o antes de ligar outro'));

          { Um cronometro por pessoa: pausa os outros, sem perguntar status (duracao minima de 1 minuto). }
          for LRow in LOpen do
          begin
            LTitle := VarText(LRow['title']);
            if GDb.QueryOne('UPDATE public.task_time_logs SET end_time = now(), duration_minutes = greatest(1, round(extract(epoch FROM ' +
              '(now() - start_time)) / 60)) WHERE id = CAST(:id AS uuid) AND end_time IS NULL RETURNING duration_minutes AS m',
              [TFwkParam.Create('id', VarText(LRow['id']))], LOne, ATx) then
              try
                LStopped.AddElement(TJSONObject.Create.AddPair('task_id', VarText(LRow['task_id'])).AddPair('task_title', LTitle)
                  .AddPair('minutes', TJSONNumber.Create(StrToIntDef(VarText(LOne['m']), 1))));
              finally
                LOne.Free;
              end;
          end;
        finally
          LOpen.Free;
        end;

        { Abre este. O banco confere quem pode ligar (manager+, o responsavel e a equipe) e que so ha um aberto por pessoa. }
        LResult.AddPair('log', QueryJson(ATx, 'INSERT INTO public.task_time_logs AS l (task_id, user_id, office_id, start_time, is_manual) ' +
          'VALUES (CAST(:id AS uuid), auth.uid(), ' + MY_OFFICE + ', now(), false) RETURNING CAST(to_jsonb(l) AS text) AS j',
          [TFwkParam.Create('id', ATaskId)]));

        { O dia liga junto: pausa -> retoma; sem dia ou encerrado -> inicia. Se falhar, o cronometro fica (savepoint). }
        LDayObj := TJSONObject.Create;
        LResult.AddPair('day', LDayObj);
        LAction := 'none';
        LSavepointErr := '';
        GDb.Execute('SAVEPOINT tramo_day', nil, ATx);
        try
          LDay := QueryJson(ATx, SQL_DAY, [TFwkParam.Create('tz', Tz)]);
          try
            LDayState := '';
            if LDay is TJSONObject then
              LDayState := TJSONObject(LDay).GetValue<string>('state', '');
          finally
            LDay.Free;
          end;
          if LDayState = 'paused' then
            LAction := 'resumed'
          else if LDayState = 'none' then
            LAction := 'started'
          else if LDayState = 'ended' then
            LAction := 'new_period';
          if LAction <> 'none' then
          begin
            LShift := QueryJson(ATx, 'INSERT INTO public.work_shifts AS s (user_id, office_id) VALUES (auth.uid(), ' + MY_OFFICE +
              ') RETURNING CAST(to_jsonb(s) AS text) AS j', nil);
            LDayObj.AddPair('shift', LShift);
          end;
          GDb.Execute('RELEASE SAVEPOINT tramo_day', nil, ATx);
        except
          on E: Exception do
          begin
            GDb.Execute('ROLLBACK TO SAVEPOINT tramo_day', nil, ATx);
            LAction := 'failed';
            LSavepointErr := PgMessage(E);
            while LDayObj.GetValue('shift') <> nil do
              LDayObj.RemovePair('shift').Free;
          end;
        end;
        LDayObj.AddPair('action', LAction);
        if LSavepointErr <> '' then
          LDayObj.AddPair('error', LSavepointErr);
      end);
  except
    LResult.Free;
    raise;
  end;
  Result := LResult;
end;

procedure TTimeLogsController.Start;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LTask: string;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LTask := BodyUuid(LBody, 'task_id');
    if LTask = '' then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe task_id'));
    try
      LResult := StartTimer(LCaller.UserId, LTask);
    except
      on E: Exception do
        { Outra aba ligou um cronometro no meio (indice unico de um aberto por pessoa): rel\u00ea e tenta UMA vez de novo. }
        if PgSqlState(E) = '23505' then
          LResult := StartTimer(LCaller.UserId, LTask)
        else
          raise;
    end;
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if PgSqlState(E) = '42501' then
        RenderFail(403, 'TIMER-NOT-ALLOWED', Pt('S\u00f3 o respons\u00e1vel ou quem est\u00e1 na equipe do projeto liga o cron\u00f4metro.'))
      else if PgSqlState(E) = '23505' then
        RenderFail(409, 'TIMER-CONFLICT', Pt('Outro cron\u00f4metro foi ligado em outra aba. Atualize a tela.'))
      else
        RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TTimeLogsController.Stop;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LAdjusted: Integer;
  LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LAdjusted := 0;
    if Trim(Context.Request.Body) <> '' then
    begin
      LBody := ReadBody;
      if not BodyInt(LBody, 'adjusted_minutes', LAdjusted) then
        LAdjusted := 0;
      if (LAdjusted < 0) or (LAdjusted > 1440) then
        raise ETramoHttp.Create(400, 'VAL-MINUTES', Pt('adjusted_minutes deve ir de 1 a 1440'));
    end;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        { Duracao: o ajuste pedido (o fim passa a ser inicio + ajuste, como o aviso de cronometro esquecido) ou o tempo ate agora; minimo 1. }
        if LAdjusted > 0 then
          LResult := QueryJson(ATx, 'UPDATE public.task_time_logs AS l SET end_time = l.start_time + (CAST(:m AS integer) * interval ''1 minute''), ' +
            'duration_minutes = CAST(:m AS integer) WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE + ' AND l.end_time IS NULL ' +
            'RETURNING CAST(to_jsonb(l) AS text) AS j', [TFwkParam.Create('m', LAdjusted), TFwkParam.Create('id', LId)])
        else
          LResult := QueryJson(ATx, 'UPDATE public.task_time_logs AS l SET end_time = now(), duration_minutes = greatest(1, ' +
            'round(extract(epoch FROM (now() - l.start_time)) / 60)) WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE +
            ' AND l.end_time IS NULL RETURNING CAST(to_jsonb(l) AS text) AS j', [TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
        begin
          { Nada aberto com esse id: ou ja foi parado (devolve como esta, parar duas vezes nao estraga) ou nao e visivel. }
          LResult.Free;
          LResult := QueryJson(ATx, 'SELECT CAST(to_jsonb(l) AS text) AS j FROM public.task_time_logs l WHERE l.id = CAST(:id AS uuid) ' +
            'AND l.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)]);
          if LResult is TJSONNull then
            raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Registro n\u00e3o encontrado'));
        end;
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

procedure TTimeLogsController.LogManual;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LTask, LUser, LDate, LDesc, LRevText: string;
  LHours, LMinutes, LRev, LTotal: Integer;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LTask := BodyUuid(LBody, 'task_id');
    LUser := BodyUuid(LBody, 'user_id');
    LDate := Trim(JsonStr(LBody, 'date'));
    LDesc := Trim(JsonStr(LBody, 'description'));
    if (LTask = '') or not IsIsoDate(LDate) then
      raise ETramoHttp.Create(400, 'VAL-LOG', Pt('Informe task_id e date (AAAA-MM-DD)'));
    if not BodyInt(LBody, 'hours', LHours) then
      LHours := 0;
    if not BodyInt(LBody, 'minutes', LMinutes) then
      LMinutes := 0;
    LTotal := LHours * 60 + LMinutes;
    if (LHours < 0) or (LMinutes < 0) or (LTotal <= 0) or (LTotal > 1440) then
      raise ETramoHttp.Create(400, 'VAL-LOG', Pt('Informe de 1 minuto a 24 horas'));
    if Length(LDesc) > 2000 then
      raise ETramoHttp.Create(400, 'VAL-LOG', Pt('Descri\u00e7\u00e3o grande demais'));
    LRevText := '';
    if BodyInt(LBody, 'revision_number', LRev) then
      LRevText := IntToStr(LRev);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LCols, LVals: string;
        LParams: TArray<TFwkParam>;
      begin
        RequireTask(ATx, LTask);
        if LUser <> '' then
          RequireOfficeMember(ATx, LUser);
        { O dia escolhido vale as 12:00 no fuso do escritorio (evita deslocar o dia). created_by e a revisao (quando nao
          enviada) o banco preenche; quem pode lancar para outra pessoa e a policy (owner/admin/manager). }
        LCols := '';
        LVals := '';
        LParams := [TFwkParam.Create('t', LTask), TFwkParam.Create('u', LUser), TFwkParam.Create('m', LTotal), TFwkParam.Create('d', LDesc),
          TFwkParam.Create('tz', Tz), TFwkParam.Create('dt', LDate)];
        if LRevText <> '' then
        begin
          LCols := ', revision_number';
          LVals := ', CAST(:r AS integer)';
          SetLength(LParams, Length(LParams) + 1);
          LParams[High(LParams)] := TFwkParam.Create('r', LRevText);
        end;
        LResult := QueryJson(ATx, 'INSERT INTO public.task_time_logs AS l (task_id, user_id, office_id, start_time, end_time, ' +
          'duration_minutes, description, is_manual' + LCols + ') SELECT CAST(:t AS uuid), ' +
          'coalesce(CAST(NULLIF(:u, '''') AS uuid), auth.uid()), ' + MY_OFFICE + ', s.st, s.st + (CAST(:m AS integer) * interval ''1 minute''), ' +
          'CAST(:m AS integer), NULLIF(CAST(:d AS text), ''''), true' + LVals + ' FROM (SELECT timezone(CAST(:tz AS text), ' +
          'CAST(:dt AS date) + time ''12:00'') AS st) s RETURNING CAST(to_jsonb(l) AS text) AS j', LParams);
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

procedure TTimeLogsController.UpdateLog;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LDate, LDesc, LStart, LSet: string;
  LHours, LMinutes, LTotal, LRev: Integer;
  LParams: TArray<TFwkParam>;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LDate := Trim(JsonStr(LBody, 'date'));
    if not IsIsoDate(LDate) then
      raise ETramoHttp.Create(400, 'VAL-LOG', Pt('Informe date (AAAA-MM-DD)'));
    if not BodyInt(LBody, 'hours', LHours) then
      LHours := 0;
    if not BodyInt(LBody, 'minutes', LMinutes) then
      LMinutes := 0;
    LTotal := LHours * 60 + LMinutes;
    if (LHours < 0) or (LMinutes < 0) or (LTotal <= 0) or (LTotal > 1440) then
      raise ETramoHttp.Create(400, 'VAL-LOG', Pt('Informe de 1 minuto a 24 horas'));
    LSet := 'end_time = CAST(:s AS timestamptz) + (CAST(:m AS integer) * interval ''1 minute''), duration_minutes = CAST(:m AS integer), ' +
      'start_time = CAST(:s AS timestamptz)';
    LParams := [TFwkParam.Create('m', LTotal), TFwkParam.Create('id', LId)];
    if LBody.GetValue('description') <> nil then
    begin
      LDesc := Trim(JsonStr(LBody, 'description'));
      if Length(LDesc) > 2000 then
        raise ETramoHttp.Create(400, 'VAL-LOG', Pt('Descri\u00e7\u00e3o grande demais'));
      LSet := LSet + ', description = NULLIF(:d, '''')';
      SetLength(LParams, Length(LParams) + 1);
      LParams[High(LParams)] := TFwkParam.Create('d', LDesc);
    end;
    if BodyInt(LBody, 'revision_number', LRev) then
    begin
      { So owner/admin/manager mudam a revisao: o banco confere. }
      LSet := LSet + ', revision_number = CAST(:r AS integer)';
      SetLength(LParams, Length(LParams) + 1);
      LParams[High(LParams)] := TFwkParam.Create('r', LRev);
    end;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        { Se o dia nao mudou (no fuso do escritorio) o horario de inicio e preservado; senao vira meio-dia do novo dia. O inicio
          atual vem do BANCO, nao do cliente. }
        if not GDb.QueryOne('SELECT CAST(CASE WHEN to_char(timezone(CAST(:tz AS text), l.start_time), ''YYYY-MM-DD'') = CAST(:dt AS text) ' +
          'THEN l.start_time ELSE timezone(CAST(:tz AS text), CAST(:dt AS date) + time ''12:00'') END AS text) AS s ' +
          'FROM public.task_time_logs l WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('tz', Tz), TFwkParam.Create('dt', LDate), TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Registro n\u00e3o encontrado'));
        try
          LStart := VarText(LRow['s']);
        finally
          LRow.Free;
        end;
        SetLength(LParams, Length(LParams) + 1);
        LParams[High(LParams)] := TFwkParam.Create('s', LStart);
        LResult := QueryJson(ATx, 'UPDATE public.task_time_logs AS l SET ' + LSet + ' WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE +
          ' RETURNING CAST(to_jsonb(l) AS text) AS j', LParams);
        { A policy: so o dono do registro ou manager+; sem linha = sem permissao. }
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para alterar este lan\u00e7amento'));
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

procedure TTimeLogsController.RemoveLog;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.task_time_logs l WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- o dia ---------- }

procedure TWorkDayController.Status;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SQL_DAY, [TFwkParam.Create('tz', Tz)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- ponto ---------- }

procedure TWorkShiftsController.Authors;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList('SELECT p.id, p.full_name FROM public.profiles p WHERE p.office_id = ' + MY_OFFICE +
      ' AND p.id IN (SELECT CAST(v AS uuid) FROM jsonb_array_elements_text(CAST(:ids AS jsonb)) v)', 'x.full_name, x.id'),
      [TFwkParam.Create('ids', UuidCsvToJson(Context.Request.QueryStringParam('ids'), 200, 'ids'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TWorkShiftsController.ListShifts;
var
  LCaller: TTramoCaller;
  LUser, LFrom, LTo: string;
begin
  try
    LCaller := Authenticate;
    LUser := LowerCase(Trim(Context.Request.QueryStringParam('user_id')));
    LFrom := Trim(Context.Request.QueryStringParam('from'));
    LTo := Trim(Context.Request.QueryStringParam('to'));
    if (LUser <> '') and not IsUuid(LUser) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido'));
    if (LFrom = '') or (LTo = '') then
      raise ETramoHttp.Create(400, 'VAL-RANGE', Pt('Informe from e to (data e hora ISO 8601)'));
    { A policy mostra os periodos de outras pessoas so a owner/admin/manager do escritorio. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT s.id, s.user_id, s.office_id, s.started_at, s.ended_at, s.ended_reason, s.created_by, s.updated_by, s.is_manual, ' +
      'CASE WHEN s.created_by IS NULL THEN NULL ELSE (SELECT coalesce(p.full_name, ''Sem nome'') FROM public.profiles p WHERE p.id = s.created_by) END AS created_by_name, ' +
      'CASE WHEN s.updated_by IS NULL THEN NULL ELSE (SELECT coalesce(p.full_name, ''Sem nome'') FROM public.profiles p WHERE p.id = s.updated_by) END AS updated_by_name ' +
      'FROM public.work_shifts s WHERE s.user_id = coalesce(CAST(NULLIF(:u, '''') AS uuid), auth.uid()) AND s.office_id = ' + MY_OFFICE +
      ' AND s.started_at >= CAST(:f AS timestamptz) AND s.started_at <= CAST(:t AS timestamptz)', 'x.started_at DESC'),
      [TFwkParam.Create('u', LUser), TFwkParam.Create('f', LFrom), TFwkParam.Create('t', LTo)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TWorkShiftsController.CreateShift;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LResult: TJSONValue;
  LStarted, LEnded, LReason, LUser: string;
  LExisting: Boolean;

  function Attempt: TJSONValue;
  var
    LOut: TJSONValue;
  begin
    LOut := nil;
    try
      RunAsUser(GDb, LCaller.UserId,
        procedure(const ATx: IFwkTransaction)
        begin
          if LStarted = '' then
          begin
            { Iniciar o dia: se ja ha periodo aberto, devolve esse (clicar duas vezes ou duas abas nao abre dois). }
            LOut := QueryJson(ATx, 'SELECT CAST(to_jsonb(s) AS text) AS j FROM public.work_shifts s WHERE s.user_id = auth.uid() ' +
              'AND s.ended_at IS NULL ORDER BY s.started_at DESC LIMIT 1', nil);
            if not (LOut is TJSONNull) then
            begin
              LExisting := True;
              Exit;
            end;
            FreeAndNil(LOut); { nil: se o INSERT falhar, o except la fora nao libera de novo (achado 19) }
            LOut := QueryJson(ATx, 'INSERT INTO public.work_shifts AS s (user_id, office_id) VALUES (auth.uid(), ' + MY_OFFICE +
              ') RETURNING ' + ReturningJson('s', SHIFT_FIELDS), nil);
          end
          else
          begin
            if LUser <> '' then
              RequireOfficeMember(ATx, LUser);
            LOut := QueryJson(ATx, 'INSERT INTO public.work_shifts AS s (user_id, office_id, started_at, ended_at, ended_reason) VALUES ' +
              '(coalesce(CAST(NULLIF(:u, '''') AS uuid), auth.uid()), ' + MY_OFFICE + ', CAST(:s AS timestamptz), CAST(:e AS timestamptz), :r) ' +
              'RETURNING ' + ReturningJson('s', SHIFT_FIELDS), [TFwkParam.Create('u', LUser), TFwkParam.Create('s', LStarted),
              TFwkParam.Create('e', LEnded), TFwkParam.Create('r', LReason)]);
          end;
        end);
    except
      LOut.Free;
      raise;
    end;
    Result := LOut;
  end;

begin
  LBody := nil;
  LResult := nil;
  LExisting := False;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LStarted := Trim(JsonStr(LBody, 'started_at'));
    LEnded := Trim(JsonStr(LBody, 'ended_at'));
    LReason := Trim(JsonStr(LBody, 'ended_reason'));
    LUser := BodyUuid(LBody, 'user_id');
    if LStarted <> '' then
    begin
      { Ponto manual: periodo fechado, com motivo pausa ou fim. A guarda do banco confere sobreposicao, futuro e hierarquia. }
      if LEnded = '' then
        raise ETramoHttp.Create(400, 'VAL-SHIFT', Pt('Informe ended_at junto de started_at'));
      if LReason = '' then
        LReason := 'end';
      if (LReason <> 'end') and (LReason <> 'pause') then
        raise ETramoHttp.Create(400, 'VAL-SHIFT', Pt('ended_reason deve ser end ou pause'));
    end;
    try
      LResult := Attempt;
    except
      on E: Exception do
        { Outra aba ganhou a corrida do "Iniciar dia" (indice unico de um periodo aberto): devolve o que ficou aberto. }
        if (LStarted = '') and (PgSqlState(E) = '23505') then
        begin
          LResult := Attempt;
          LExisting := True;
        end
        else
          raise;
    end;
    if LExisting then
      RenderOk(LResult)
    else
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

procedure TWorkShiftsController.UpdateShift;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet: string;
  LReason: TJSONValue;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LReason := LBody.GetValue('ended_reason');
    if (LReason is TJSONString) and (TJSONString(LReason).Value <> 'end') and (TJSONString(LReason).Value <> 'pause') then
      raise ETramoHttp.Create(400, 'VAL-SHIFT', Pt('ended_reason deve ser end ou pause'));
    LSet := BuildPatch(LBody, [PF('started_at', pkTimestamp), PF('ended_at', pkTimestamp), PF('ended_reason', pkText)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', PathUuid('id'));
    { Fechar (saida ou pausa), reabrir (ended_at e ended_reason nulos), trocar o motivo ou ajustar os horarios: quem pode e a policy
      work_shifts_update (o proprio periodo, ou a hierarquia) e a guarda do banco; sem linha = sem permissao. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.work_shifts AS s SET ' + LSet + ' WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE +
      ' RETURNING ' + ReturningJson('s', SHIFT_FIELDS), LParams, True));
  except
    on E: Exception do
      if PgSqlState(E) = '23505' then
        RenderFail(409, 'SHIFT-OPEN', Pt('Voc\u00ea j\u00e1 tem outro dia aberto.'))
      else
        RenderException(E);
  end;
  LBody.Free;
end;

procedure TWorkShiftsController.RemoveShift;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.work_shifts s WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TWorkShiftsController.InsertBreak;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LStart, LEnd: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LStart := Trim(JsonStr(LBody, 'break_start'));
    LEnd := Trim(JsonStr(LBody, 'break_end'));
    if (LStart = '') or (LEnd = '') then
      raise ETramoHttp.Create(400, 'VAL-BREAK', Pt('Informe break_start e break_end'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LEndedAt, LReason: string;
      begin
        { Periodo fechado do escritorio; o intervalo tem que ficar DENTRO dele. }
        if not GDb.QueryOne('SELECT CAST(s.ended_at AS text) AS e, coalesce(s.ended_reason, '''') AS r, ' +
          '(CAST(:bs AS timestamptz) > s.started_at AND CAST(:be AS timestamptz) < s.ended_at AND CAST(:be AS timestamptz) > CAST(:bs AS timestamptz)) AS ok ' +
          'FROM public.work_shifts s WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE + ' AND s.ended_at IS NOT NULL',
          [TFwkParam.Create('bs', LStart), TFwkParam.Create('be', LEnd), TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('S\u00f3 d\u00e1 para inserir intervalo num per\u00edodo j\u00e1 encerrado'));
        try
          LEndedAt := VarText(LRow['e']);
          LReason := VarText(LRow['r']);
          if not SameText(VarText(LRow['ok']), 'true') then
            raise ETramoHttp.Create(422, 'RULE', Pt('O intervalo precisa ficar dentro do per\u00edodo'));
        finally
          LRow.Free;
        end;
        { Um periodo vira dois NA MESMA transacao: o primeiro termina no inicio do intervalo (motivo pausa), o segundo volta no fim
          do intervalo e sai no horario original, com o motivo que o periodo tinha. Se o segundo falhar, o primeiro desfaz (rollback). }
        if GDb.Execute('UPDATE public.work_shifts SET ended_at = CAST(:bs AS timestamptz), ended_reason = ''pause'' WHERE id = CAST(:id AS uuid) ' +
          'AND office_id = ' + MY_OFFICE, [TFwkParam.Create('bs', LStart), TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para alterar este registro'));
        LResult := QueryJson(ATx, 'INSERT INTO public.work_shifts AS s (user_id, office_id, started_at, ended_at, ended_reason) ' +
          'SELECT o.user_id, o.office_id, CAST(:be AS timestamptz), CAST(:orig AS timestamptz), CASE WHEN CAST(:r AS text) = ''pause'' THEN ''pause'' ELSE ''end'' END ' +
          'FROM public.work_shifts o WHERE o.id = CAST(:id AS uuid) RETURNING ' + ReturningJson('s', SHIFT_FIELDS),
          [TFwkParam.Create('be', LEnd), TFwkParam.Create('orig', LEndedAt), TFwkParam.Create('r', LReason), TFwkParam.Create('id', LId)]);
        if (LEndedAt = '') or (LResult is TJSONNull) then
          raise ETramoHttp.Create(500, 'INTERNAL', Pt('Erro interno'));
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

end.
