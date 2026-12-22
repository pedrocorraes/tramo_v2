unit TramoRecurrenceControllerU;

// Repeticao de tarefas avulsas (taskRecurrenceService do front): criar a serie, estende-la (a janela de ocorrencias geradas),
// previas, "esta e as futuras" / "serie inteira" para excluir e "esta e as futuras" para desagendar.
//
// O que o front de hoje faz em varias idas ao banco, e desfaz na mao quando uma falha no meio, aqui e UMA transacao: criar a serie,
// ligar a tarefa a ela e gerar as primeiras ocorrencias; apagar um lote; desagendar. Se qualquer passo falha, nada fica pela metade.
//
// A PASSAGEM DA SERIE para outra repeticao quando a primeira tarefa sai ou e apagada e do BANCO (gatilho fn_task_recurrence_handoff,
// DEFINER, ao apagar e ao trocar recurrence_id): aqui so se apaga/solta a tarefa e o gatilho cuida do resto, com a mensagem pronta
// (P0001) quando nao ha como passar. As ocorrencias geradas sao avulsas (sem projeto), com o responsavel da primeira, e nascem "A Fazer" (o banco, na regra enforce_standby_assignee_rule, nao deixa avulsa com responsavel em Standby); a janela
// (30 diarias, 12 semanais ou mensais) e o indice unico do banco (serie + prazo) tornam a geracao repetivel: duas telas abertas ao
// mesmo tempo nao duplicam (a linha da serie e travada e o INSERT ignora o que ja existe).
// Quem pode: a policy da serie e do escritorio; criar tarefa avulsa para outra pessoa e do banco (D10: abaixo de manager so para si),
// por isso estender as series dos outros e so manager+ (rlRecurrenceAll).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/task-recurrences')]
  TTaskRecurrencesController = class(TTramoController)
  public
    // POST { source_task_id, frequency: daily|weekly|monthly, end_type?: never|until_date|after_count, end_date?, end_count?,
    //        first_schedule?: { start_date, due_date } } -> 201 a serie (com generated = quantas ocorrencias nasceram).
    // So tarefa avulsa (sem projeto). Sem data, first_schedule e obrigatorio e a propria tarefa recebe essa data (sai do Standby).
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateRecurrence;

    // GET ?ids=a,b,... (ate 500) -> mapa serie -> frequencia (o selo "Repete toda semana")
    [MVCPath('/frequencies')]
    [MVCHTTPMethod([httpGET])]
    procedure Frequencies;

    // POST -> { generated, failed }: estende a janela das series ativas que estao perto de acabar (as da propria pessoa; manager+ todas)
    [MVCPath('/retop')]
    [MVCHTTPMethod([httpPOST])]
    procedure Retop;

    // GET -> a serie (id, active, frequency, ...) ou null se nao existe mais (serie apagada conta como inativa)
    [MVCPath('/($id)/status')]
    [MVCHTTPMethod([httpGET])]
    procedure Status;

    // GET ?task_id= -> { is_first }: a tarefa e a mais antiga entre as AINDA ABERTAS da serie
    [MVCPath('/($id)/is-first')]
    [MVCHTTPMethod([httpGET])]
    procedure IsFirst;

    // GET ?scope=forward&task_id= | ?scope=series -> [{ id, content, due_date }] o que a confirmacao vai mostrar
    [MVCPath('/($id)/preview')]
    [MVCHTTPMethod([httpGET])]
    procedure Preview;

    // DELETE ?scope=forward&task_id= | ?scope=series -> { deleted }. Tudo ou nada: se alguma nao puder ser apagada, 403 e nada muda.
    [MVCPath('/($id)/tasks')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTasks;

    // POST { task_id } -> { kept_task_id, deleted }: "esta e as futuras" para Desagendar. A serie para de gerar. Se a clicada e a primeira
    // aberta, ela sobrevive sem data, sem agendamentos adicionais e fora da serie, e as futuras sao apagadas; senao, todas sao apagadas.
    [MVCPath('/($id)/unschedule-forward')]
    [MVCHTTPMethod([httpPOST])]
    procedure UnscheduleForward;
  end;

implementation

uses
  System.SysUtils,
  System.Math,
  System.DateUtils,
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
  FREQ_VALUES = ',daily,weekly,monthly,';
  END_VALUES = ',never,until_date,after_count,';

  // Gera as proximas ocorrencias a partir da ULTIMA ja gerada (ou da tarefa original, se nenhuma) e devolve o id de cada uma.
  // Mesmas regras do front: a duracao (inicio -> prazo) da ancora e preservada (Dia Todo continua Dia Todo: multiplo exato de 24 h);
  // diaria soma dias, semanal soma 7 dias, mensal soma meses na data ORIGINAL da ancora (31 de janeiro + 1 mes = 28 de fevereiro),
  // tudo em UTC; "ate a data" corta no fim desse dia UTC. :slots = quantos periodos a frente, :rid = a serie.
  SQL_GENERATE =
    'INSERT INTO public.project_tasks (project_id, column_id, office_id, user_id, content, description, priority, status, ' +
    'task_status, completed, completed_at, assignee_id, start_date, due_date, order_index, recurrence_id) ' +
    'SELECT CAST(NULL AS uuid), CAST(NULL AS uuid), s.office_id, coalesce(auth.uid(), s.user_id), s.content, s.description, s.priority, ' +
    '''standby'', ''standby'', false, CAST(NULL AS timestamptz), s.assignee_id, ' +
    'n.due - make_interval(secs => CAST(a.dur AS double precision)), n.due, 0, r.id ' +
    'FROM public.task_recurrences r JOIN public.project_tasks s ON s.id = r.source_task_id ' +
    'LEFT JOIN LATERAL (SELECT o.due_date, o.start_date FROM public.project_tasks o WHERE o.recurrence_id = r.id ' +
    'AND o.due_date IS NOT NULL ORDER BY o.due_date DESC LIMIT 1) l ON true ' +
    'CROSS JOIN LATERAL (SELECT CASE WHEN l.due_date IS NOT NULL THEN l.due_date ELSE s.due_date END AS ad, ' +
    'greatest(0, extract(epoch FROM (CASE WHEN l.due_date IS NOT NULL THEN l.due_date ELSE s.due_date END - ' +
    'CASE WHEN l.due_date IS NOT NULL THEN l.start_date ELSE s.start_date END))) AS dur) a ' +
    'CROSS JOIN generate_series(1, CAST(:slots AS integer)) k ' +
    'CROSS JOIN LATERAL (SELECT timezone(''UTC'', timezone(''UTC'', a.ad) + CASE r.frequency WHEN ''daily'' THEN k * interval ''1 day'' ' +
    'WHEN ''weekly'' THEN k * interval ''7 days'' ELSE k * interval ''1 month'' END) AS due) n ' +
    'WHERE r.id = CAST(:rid AS uuid) AND a.ad IS NOT NULL AND (r.end_type <> ''until_date'' OR r.end_date IS NULL OR ' +
    'n.due <= timezone(''UTC'', CAST(r.end_date AS timestamp) + interval ''86399 seconds'')) ' +
    'ON CONFLICT (recurrence_id, due_date) WHERE recurrence_id IS NOT NULL DO NOTHING RETURNING CAST(id AS text) AS id';

  // Series ativas do escritorio perto de ficar sem ocorrencias: faltam (ultimo prazo - agora), em unidades da frequencia, 7 dias
  // (diaria) ou 3 (semanal/mensal) ou menos. :all = 'true' para todas; senao so as cuja primeira tarefa e da propria pessoa.
  LAST_DUE = 'CROSS JOIN LATERAL (SELECT max(t.due_date) AS d FROM public.project_tasks t WHERE t.recurrence_id = r.id AND t.due_date IS NOT NULL) l ';
  DUE_TIMING =
    'extract(epoch FROM (l.d - now())) / 86400 / (CASE r.frequency WHEN ''daily'' THEN 1 WHEN ''weekly'' THEN 7 ELSE 30 END) ' +
    '<= (CASE r.frequency WHEN ''daily'' THEN 7 ELSE 3 END)';
  SQL_DUE_SERIES =
    'SELECT CAST(r.id AS text) AS id, r.frequency AS fr FROM public.task_recurrences r ' + LAST_DUE +
    'WHERE r.office_id = ' + MY_OFFICE + ' AND r.active AND l.d IS NOT NULL AND (CAST(:all AS text) = ''true'' OR EXISTS ' +
    '(SELECT 1 FROM public.project_tasks s WHERE s.id = r.source_task_id AND s.assignee_id = auth.uid())) AND ' + DUE_TIMING +
    ' ORDER BY r.created_at, r.id';
  // A mesma conta para UMA serie, depois de travar a linha: duas telas pedindo ao mesmo tempo estendem uma vez so.
  SQL_STILL_DUE =
    'SELECT 1 AS x FROM public.task_recurrences r ' + LAST_DUE + 'WHERE r.id = CAST(:rid AS uuid) AND r.active AND l.d IS NOT NULL AND ' + DUE_TIMING;

  // "Esta e as futuras": a clicada (sempre) + as da serie com prazo igual ou depois do dela. "Serie inteira": todas.
  SQL_FORWARD =
    'SELECT t.id, t.content, t.due_date FROM public.project_tasks t, (SELECT x.due_date AS d FROM public.project_tasks x ' +
    'WHERE x.id = CAST(:tid AS uuid)) ref WHERE t.office_id = ' + MY_OFFICE + ' AND (t.id = CAST(:tid AS uuid) OR ' +
    '(t.recurrence_id = CAST(:rid AS uuid) AND ref.d IS NOT NULL AND t.due_date >= ref.d))';
  SQL_SERIES =
    'SELECT t.id, t.content, t.due_date FROM public.project_tasks t WHERE t.recurrence_id = CAST(:rid AS uuid) AND t.office_id = ' + MY_OFFICE;

function PeriodsAhead(const AFrequency: string): Integer;
begin
  if AFrequency = 'daily' then
    Result := 30
  else
    Result := 12;
end;

procedure RequireSeries(const ATx: IFwkTransaction; const ARid: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne('SELECT 1 AS x FROM public.task_recurrences r WHERE r.id = CAST(:id AS uuid) AND r.office_id = ' + MY_OFFICE,
    [TFwkParam.Create('id', ARid)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('S\u00e9rie de repeti\u00e7\u00e3o n\u00e3o encontrada'));
  LRow.Free;
end;

procedure RequireInSeries(const ATx: IFwkTransaction; const ARid, ATid: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne('SELECT 1 AS x FROM public.project_tasks t WHERE t.id = CAST(:tid AS uuid) AND t.recurrence_id = CAST(:rid AS uuid) ' +
    'AND t.office_id = ' + MY_OFFICE, [TFwkParam.Create('tid', ATid), TFwkParam.Create('rid', ARid)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('A tarefa n\u00e3o faz parte desta s\u00e9rie'));
  LRow.Free;
end;

// Confere o escopo da acao (forward ou series) e, para forward, a tarefa clicada. 400 se invalido. Normaliza os dois textos.
procedure CheckScope(var AScope, ATid: string);
begin
  AScope := LowerCase(Trim(AScope));
  ATid := LowerCase(Trim(ATid));
  if (AScope <> 'forward') and (AScope <> 'series') then
    raise ETramoHttp.Create(400, 'VAL-SCOPE', Pt('scope deve ser forward ou series'));
  if (AScope = 'forward') and not IsUuid(ATid) then
    raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe task_id'));
end;

// As tarefas do escopo: ids separados por virgula e quantas sao.
procedure Selection(const ATx: IFwkTransaction; const ARid, ATid, AScope: string; out AIds: string; out ACount: Integer);
var
  LRow: TFwkRow;
  LParams: TArray<TFwkParam>;
  LInner: string;
begin
  if AScope = 'forward' then
  begin
    LInner := SQL_FORWARD;
    LParams := [TFwkParam.Create('rid', ARid), TFwkParam.Create('tid', ATid)];
  end
  else
  begin
    LInner := SQL_SERIES;
    LParams := [TFwkParam.Create('rid', ARid)];
  end;
  AIds := '';
  ACount := 0;
  if GDb.QueryOne('SELECT coalesce(string_agg(CAST(f.id AS text), '','' ORDER BY f.due_date, f.id), '''') AS ids, count(*) AS n ' +
    'FROM (' + LInner + ') f', LParams, LRow, ATx) then
    try
      AIds := VarText(LRow['ids']);
      ACount := StrToIntDef(VarText(LRow['n']), 0);
    finally
      LRow.Free;
    end;
end;

// Item 299 do v1 (Bloco 12): as ocorrencias com hora lancada nao saem (o banco recusaria); ficam, e a resposta diz quais.
// Tira de AIds/ACount as que tem hora (pela funcao task_has_time_logs, que conta tambem as de outra pessoa) e devolve
// essas em AKept (ids separados por virgula).
procedure SplitByHours(const ATx: IFwkTransaction; var AIds: string; var ACount: Integer; out AKept: string);
var
  LRow: TFwkRow;
  LLeft: string;
begin
  AKept := '';
  if AIds = '' then
    Exit;
  if GDb.QueryOne('SELECT coalesce(string_agg(CASE WHEN public.task_has_time_logs(i) IS TRUE THEN CAST(i AS text) END, '',''), '''') AS k, ' +
    'coalesce(string_agg(CASE WHEN public.task_has_time_logs(i) IS TRUE THEN NULL ELSE CAST(i AS text) END, '',''), '''') AS l ' +
    'FROM unnest(CAST(string_to_array(:ids, '','') AS uuid[])) AS i', [TFwkParam.Create('ids', AIds)], LRow, ATx) then
    try
      AKept := VarText(LRow['k']);
      LLeft := VarText(LRow['l']);
    finally
      LRow.Free;
    end;
  AIds := LLeft;
  if AIds = '' then
    ACount := 0
  else
    ACount := Length(AIds.Split([',']));
end;

// A lista de ids (texto separado por virgula) como array JSON.
function IdsJson(const AIds: string): TJSONArray;
var
  LId: string;
begin
  Result := TJSONArray.Create;
  if AIds <> '' then
    for LId in AIds.Split([',']) do
      Result.Add(LId);
end;

// Apaga as tarefas (ids separados por virgula, menos AKeepId se informado) e confere que TODAS foram: a RLS esconde em silencio as
// que a pessoa nao pode apagar, e uma serie apagada pela metade e pior que nenhuma.
function DeleteAll(const ATx: IFwkTransaction; const AIds: string; const AExpected: Integer; const AKeepId: string): Integer;
begin
  Result := GDb.Execute('DELETE FROM public.project_tasks WHERE id = ANY(CAST(string_to_array(:ids, '','') AS uuid[])) ' +
    'AND (CAST(:keep AS text) = '''' OR id <> CAST(NULLIF(:keep, '''') AS uuid)) AND office_id = ' + MY_OFFICE,
    [TFwkParam.Create('ids', AIds), TFwkParam.Create('keep', AKeepId)], ATx);
  if Result < AExpected then
    raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para apagar todas as tarefas da s\u00e9rie. Nada foi apagado.'));
end;

// Gera ate APeriods ocorrencias novas da serie, com o checklist da primeira (itens desmarcados) e a estimativa de horas de cada uma.
// Dentro de RunAsUser, com a mesma ATx. A linha da serie fica travada ate o fim da transacao; com AOnlyIfDue, so gera se, depois da
// trava, a serie ainda estiver perto de acabar (outra tela pode ter acabado de estender). Devolve quantas nasceram.
function GenerateAhead(const ATx: IFwkTransaction; const ARecId: string; const APeriods: Integer; const AOnlyIfDue: Boolean): Integer;
var
  LRow: TFwkRow;
  LRows: TFwkRowSet;
  LItem: TFwkRow;
  LEndType, LIds, LId: string;
  LEndCount, LDone, LSlots: Integer;
  LActive: Boolean;
  LRes: TJSONValue;
begin
  Result := 0;
  if not GDb.QueryOne('SELECT r.end_type AS et, coalesce(r.end_count, 0) AS ec, r.occurrences_generated AS og, ' +
    'CAST(r.active AS text) AS act FROM public.task_recurrences r WHERE r.id = CAST(:id AS uuid) AND r.office_id = ' + MY_OFFICE +
    ' FOR UPDATE', [TFwkParam.Create('id', ARecId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('S\u00e9rie de repeti\u00e7\u00e3o n\u00e3o encontrada'));
  try
    LEndType := VarText(LRow['et']);
    LEndCount := StrToIntDef(VarText(LRow['ec']), 0);
    LDone := StrToIntDef(VarText(LRow['og']), 0);
    LActive := SameText(VarText(LRow['act']), 'true');
  finally
    LRow.Free;
  end;
  if not LActive then
    Exit;
  if AOnlyIfDue then
  begin
    if not GDb.QueryOne(SQL_STILL_DUE, [TFwkParam.Create('rid', ARecId)], LRow, ATx) then
      Exit;
    LRow.Free;
  end;

  LSlots := APeriods;
  if (LEndType = 'after_count') and (LEndCount > 0) then
    LSlots := Min(LSlots, LEndCount - LDone);
  if LSlots <= 0 then
  begin
    GDb.Execute('UPDATE public.task_recurrences SET active = false WHERE id = CAST(:id AS uuid)', [TFwkParam.Create('id', ARecId)], ATx);
    Exit;
  end;

  LIds := '';
  LRows := GDb.Query(SQL_GENERATE, [TFwkParam.Create('slots', LSlots), TFwkParam.Create('rid', ARecId)], ATx);
  try
    for LItem in LRows do
    begin
      if LIds <> '' then
        LIds := LIds + ',';
      LIds := LIds + VarText(LItem['id']);
      Inc(Result);
    end;
  finally
    LRows.Free;
  end;

  if Result > 0 then
  begin
    GDb.Execute('INSERT INTO public.task_checklists (task_id, content, order_index, assignee_id, user_id, office_id, completed) ' +
      'SELECT n.id, c.content, c.order_index, c.assignee_id, coalesce(auth.uid(), s.user_id), s.office_id, false ' +
      'FROM public.task_recurrences r JOIN public.project_tasks s ON s.id = r.source_task_id ' +
      'JOIN public.task_checklists c ON c.task_id = s.id CROSS JOIN public.project_tasks n ' +
      'WHERE r.id = CAST(:rid AS uuid) AND n.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))',
      [TFwkParam.Create('rid', ARecId), TFwkParam.Create('ids', LIds)], ATx);
    // a estimativa de horas de cada ocorrencia nasce no padrao da coluna (0): o mesmo calculo de todo agendamento
    for LId in LIds.Split([',']) do
    begin
      LRes := RecalculateEstimate(ATx, LId);
      LRes.Free;
    end;
  end;

  GDb.Execute('UPDATE public.task_recurrences SET occurrences_generated = occurrences_generated + CAST(:n AS integer), ' +
    'active = CASE WHEN end_type = ''after_count'' AND coalesce(end_count, 0) > 0 AND ' +
    'occurrences_generated + CAST(:n AS integer) >= end_count THEN false ELSE active END WHERE id = CAST(:id AS uuid)',
    [TFwkParam.Create('n', Result), TFwkParam.Create('id', ARecId)], ATx);
end;

// Texto da data (AAAA-MM-DD) do corpo; 400 se vier fora do formato.
function BodyDate(const ABody: TJSONObject; const AName: string): string;
var
  LDate: TDateTime;
begin
  Result := Trim(JsonStr(ABody, AName));
  if (Result <> '') and ((Length(Result) <> 10) or not TryISO8601ToDate(Result, LDate)) then
    raise ETramoHttp.Create(400, 'VAL-DATE', Format(Pt('%s deve ser uma data AAAA-MM-DD'), [AName]));
end;

// Data e hora ISO 8601 do corpo (objeto AObj); 400 se vier fora do formato.
function ObjTimestamp(const AObj: TJSONObject; const AName: string): string;
var
  LDate: TDateTime;
begin
  Result := Trim(JsonStr(AObj, AName));
  if (Result <> '') and not TryISO8601ToDate(Result, LDate) then
    raise ETramoHttp.Create(400, 'VAL-DATE', Format(Pt('%s deve ser data e hora (ISO 8601)'), [AName]));
end;

procedure TTaskRecurrencesController.CreateRecurrence;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LSchedule: TJSONValue;
  LSource, LFrequency, LEndType, LEndDate, LFirstStart, LFirstDue: string;
  LEndCount: Integer;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LSource := LowerCase(Trim(JsonStr(LBody, 'source_task_id')));
    if not IsUuid(LSource) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe source_task_id'));
    LFrequency := LowerCase(Trim(JsonStr(LBody, 'frequency')));
    if (LFrequency = '') or (Pos(',' + LFrequency + ',', FREQ_VALUES) = 0) then
      raise ETramoHttp.Create(400, 'VAL-FREQ', Pt('frequency deve ser daily, weekly ou monthly'));
    LEndType := LowerCase(Trim(JsonStr(LBody, 'end_type', 'never')));
    if Pos(',' + LEndType + ',', END_VALUES) = 0 then
      raise ETramoHttp.Create(400, 'VAL-END', Pt('end_type deve ser never, until_date ou after_count'));
    LEndDate := '';
    LEndCount := 0;
    if LEndType = 'until_date' then
    begin
      LEndDate := BodyDate(LBody, 'end_date');
      if LEndDate = '' then
        raise ETramoHttp.Create(400, 'VAL-END', Pt('Informe a data final da repeti\u00e7\u00e3o'));
    end
    else if LEndType = 'after_count' then
    begin
      if not BodyInt(LBody, 'end_count', LEndCount) or (LEndCount < 1) or (LEndCount > 1000) then
        raise ETramoHttp.Create(400, 'VAL-END', Pt('end_count deve ser um n\u00famero de 1 a 1000'));
    end;
    LFirstStart := '';
    LFirstDue := '';
    LSchedule := LBody.GetValue('first_schedule');
    if (LSchedule <> nil) and (LSchedule is TJSONObject) then
    begin
      LFirstStart := ObjTimestamp(TJSONObject(LSchedule), 'start_date');
      LFirstDue := ObjTimestamp(TJSONObject(LSchedule), 'due_date');
    end;

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LRecId: string;
        LRec, LStep: TJSONValue;
        LGenerated: Integer;
      begin
        if not GDb.QueryOne('SELECT CAST(t.project_id AS text) AS pid, CAST(t.due_date AS text) AS due, CAST(coalesce((SELECT r.active FROM public.task_recurrences r ' +
          'WHERE r.id = t.recurrence_id), false) AS text) AS act FROM public.project_tasks t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LSource)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa n\u00e3o encontrada'));
        try
          if VarText(LRow['act']) = 'true' then
            raise ETramoHttp.Create(409, 'REC-ACTIVE', Pt('Esta tarefa j\u00e1 repete. Encerre a repeti\u00e7\u00e3o antes de criar outra.'));
          if VarText(LRow['pid']) <> '' then
            raise ETramoHttp.Create(422, 'REC-PROJECT', Pt('S\u00f3 tarefas avulsas (sem projeto) podem repetir'));
          // A propria tarefa e sempre a PRIMEIRA repeticao da serie: sem data, recebe a escolhida (e sai do Standby, ao agendar).
          if VarText(LRow['due']) = '' then
          begin
            if (LFirstStart = '') or (LFirstDue = '') then
              raise ETramoHttp.Create(422, 'REC-FIRST-DATE', Pt('Escolha a data da primeira repeti\u00e7\u00e3o.'));
            LStep := QueryJson(ATx, 'UPDATE public.project_tasks t SET start_date = CAST(:s AS timestamptz), due_date = CAST(:d AS timestamptz), ' +
              'status = CASE WHEN t.status = ''standby'' OR t.task_status = ''standby'' THEN ''todo'' ELSE t.status END, ' +
              'task_status = CASE WHEN t.status = ''standby'' OR t.task_status = ''standby'' THEN ''todo'' ELSE t.task_status END ' +
              'WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE + ' RETURNING CAST(jsonb_build_object(''id'', t.id) AS text) AS j',
              [TFwkParam.Create('s', LFirstStart), TFwkParam.Create('d', LFirstDue), TFwkParam.Create('id', LSource)]);
            try
              if LStep is TJSONNull then
                raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('N\u00e3o foi poss\u00edvel dar a data \u00e0 tarefa (o banco n\u00e3o deixou). Nada foi criado.'));
            finally
              LStep.Free;
            end;
          end;
        finally
          LRow.Free;
        end;

        // Se esta tarefa e a primeira de OUTRA serie (ex.: uma encerrada), essa serie passa para outra repeticao antes (gatilho do
        // banco, ao soltar a tarefa da serie antiga): senao apagar a tarefa depois apagaria as duas e soltaria as repeticoes.
        GDb.Execute('UPDATE public.project_tasks SET recurrence_id = NULL WHERE id = CAST(:id AS uuid) AND recurrence_id IS NOT NULL ' +
          'AND office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LSource)], ATx);

        LRec := QueryJson(ATx, 'INSERT INTO public.task_recurrences AS r (source_task_id, office_id, frequency, end_type, end_date, end_count, ' +
          'occurrences_generated, active, created_by) VALUES (CAST(:src AS uuid), ' + MY_OFFICE + ', :fr, :et, CAST(NULLIF(:ed, '''') AS date), ' +
          'NULLIF(:ec, 0), 1, true, auth.uid()) RETURNING CAST(jsonb_build_object(''id'', r.id) AS text) AS j',
          [TFwkParam.Create('src', LSource), TFwkParam.Create('fr', LFrequency), TFwkParam.Create('et', LEndType),
           TFwkParam.Create('ed', LEndDate), TFwkParam.Create('ec', LEndCount)]);
        try
          LRecId := JsonStr(TJSONObject(LRec), 'id');
        finally
          LRec.Free;
        end;

        // Liga a propria tarefa a serie. Se o banco nao deixar, a transacao toda desfaz (a serie nao nasce sem a primeira tarefa).
        LStep := QueryJson(ATx, 'UPDATE public.project_tasks t SET recurrence_id = CAST(:rid AS uuid) WHERE t.id = CAST(:id AS uuid) ' +
          'AND t.office_id = ' + MY_OFFICE + ' RETURNING CAST(jsonb_build_object(''id'', t.id) AS text) AS j',
          [TFwkParam.Create('rid', LRecId), TFwkParam.Create('id', LSource)]);
        try
          if LStep is TJSONNull then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('N\u00e3o foi poss\u00edvel ligar a tarefa \u00e0 s\u00e9rie (o banco n\u00e3o deixou). A s\u00e9rie n\u00e3o foi criada.'));
        finally
          LStep.Free;
        end;

        LGenerated := GenerateAhead(ATx, LRecId, PeriodsAhead(LFrequency), False);
        LResult := QueryJson(ATx, 'SELECT CAST(to_jsonb(r) || jsonb_build_object(''generated'', CAST(:n AS integer)) AS text) AS j ' +
          'FROM public.task_recurrences r WHERE r.id = CAST(:rid AS uuid)',
          [TFwkParam.Create('n', LGenerated), TFwkParam.Create('rid', LRecId)]);
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if PgSqlState(E) = 'P0001' then
        RenderRuleException(E)
      else if PgSqlState(E) = '23505' then
        RenderFail(409, 'REC-ACTIVE', Pt('Esta tarefa j\u00e1 \u00e9 a primeira de uma s\u00e9rie ativa.'))
      else
        RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TTaskRecurrencesController.Frequencies;
var
  LCaller: TTramoCaller;
  LIds, LItem: string;
  LCount: Integer;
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
    if LCount > 500 then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('ids aceita at\u00e9 500 identificadores'));
    if LCount = 0 then
    begin
      RenderOk(TJSONObject.Create);
      Exit;
    end;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_object_agg(CAST(r.id AS text), r.frequency), jsonb_build_object()) AS text) AS j ' +
      'FROM public.task_recurrences r WHERE r.office_id = ' + MY_OFFICE + ' AND r.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))',
      [TFwkParam.Create('ids', LIds)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTaskRecurrencesController.Retop;
var
  LCaller: TTramoCaller;
  LGenerated, LFailed: Integer;
begin
  LGenerated := 0;
  LFailed := 0;
  try
    LCaller := Authenticate;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRows: TFwkRowSet;
        LItem: TFwkRow;
        LIds, LFreqs: TArray<string>;
        LAll: Boolean;
        LAllText: string;
        I: Integer;
      begin
        LAll := HasRule(ATx, rlRecurrenceAll);
        if LAll then
          LAllText := 'true'
        else
          LAllText := 'false';
        SetLength(LIds, 0);
        SetLength(LFreqs, 0);
        LRows := GDb.Query(SQL_DUE_SERIES, [TFwkParam.Create('all', LAllText)], ATx);
        try
          for LItem in LRows do
          begin
            SetLength(LIds, Length(LIds) + 1);
            SetLength(LFreqs, Length(LFreqs) + 1);
            LIds[High(LIds)] := VarText(LItem['id']);
            LFreqs[High(LFreqs)] := VarText(LItem['fr']);
          end;
        finally
          LRows.Free;
        end;
        // cada serie num savepoint: uma que falha (ex.: a policy nao deixa) nao derruba as outras
        for I := 0 to High(LIds) do
        begin
          GDb.Execute('SAVEPOINT tramo_rec', nil, ATx);
          try
            Inc(LGenerated, GenerateAhead(ATx, LIds[I], PeriodsAhead(LFreqs[I]), True));
            GDb.Execute('RELEASE SAVEPOINT tramo_rec', nil, ATx);
          except
            GDb.Execute('ROLLBACK TO SAVEPOINT tramo_rec', nil, ATx);
            Inc(LFailed);
          end;
        end;
      end);
    RenderOk(TJSONObject.Create.AddPair('generated', TJSONNumber.Create(LGenerated)).AddPair('failed', TJSONNumber.Create(LFailed)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTaskRecurrencesController.Status;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(r) AS text) AS j FROM public.task_recurrences r WHERE r.id = CAST(:id AS uuid) AND r.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTaskRecurrencesController.IsFirst;
var
  LCaller: TTramoCaller;
  LTask: string;
begin
  try
    LCaller := Authenticate;
    LTask := LowerCase(Trim(Context.Request.QueryStringParam('task_id')));
    if not IsUuid(LTask) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe task_id'));
    // A "ancora efetiva" e a mais antiga ENTRE AS AINDA ABERTAS (as concluidas ficam de fora). created_at sozinho empata nas
    // ocorrencias geradas no mesmo lote: o prazo desempata, para valer a ordem cronologica da serie.
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''is_first'', coalesce((SELECT t.id FROM public.project_tasks t WHERE t.recurrence_id = CAST(:rid AS uuid) ' +
      'AND t.completed = false AND t.office_id = ' + MY_OFFICE + ' ORDER BY t.created_at ASC, t.due_date ASC NULLS LAST, t.id ASC LIMIT 1) = ' +
      'CAST(:tid AS uuid), false)) AS text) AS j', [TFwkParam.Create('rid', PathUuid('id')), TFwkParam.Create('tid', LTask)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTaskRecurrencesController.Preview;
var
  LCaller: TTramoCaller;
  LRid, LScope, LTid: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LRid := PathUuid('id');
    LScope := Context.Request.QueryStringParam('scope');
    LTid := Context.Request.QueryStringParam('task_id');
    CheckScope(LScope, LTid);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LInner: string;
        LParams: TArray<TFwkParam>;
      begin
        RequireSeries(ATx, LRid);
        if LScope = 'forward' then
        begin
          RequireInSeries(ATx, LRid, LTid);
          LInner := SQL_FORWARD;
          LParams := [TFwkParam.Create('rid', LRid), TFwkParam.Create('tid', LTid)];
        end
        else
        begin
          LInner := SQL_SERIES;
          LParams := [TFwkParam.Create('rid', LRid)];
        end;
        LResult := QueryJson(ATx, 'SELECT CAST(coalesce(jsonb_agg(jsonb_build_object(''id'', f.id, ''content'', f.content, ' +
          '''due_date'', f.due_date) ORDER BY f.due_date, f.id), jsonb_build_array()) AS text) AS j FROM (' + LInner + ') f', LParams);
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

procedure TTaskRecurrencesController.RemoveTasks;
var
  LCaller: TTramoCaller;
  LRid, LScope, LTid, LKept: string;
  LDeleted: Integer;
  LWithHours: Boolean;
  LOut: TJSONObject;
begin
  LDeleted := 0;
  LKept := '';
  LWithHours := SameText(Trim(Context.Request.QueryStringParam('include_with_hours')), 'true');
  try
    LCaller := Authenticate;
    LRid := PathUuid('id');
    LScope := Context.Request.QueryStringParam('scope');
    LTid := Context.Request.QueryStringParam('task_id');
    CheckScope(LScope, LTid);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LIds: string;
        LCount: Integer;
      begin
        RequireSeries(ATx, LRid);
        if LScope = 'forward' then
          RequireInSeries(ATx, LRid, LTid);
        Selection(ATx, LRid, LTid, LScope, LIds, LCount);
        // sem include_with_hours, as que tem hora ficam (com: tarefa de setor, as horas passam ao setor, Bloco 15)
        if not LWithHours then
          SplitByHours(ATx, LIds, LCount, LKept);
        if LCount = 0 then
        begin
          GDb.Execute('UPDATE public.task_recurrences SET active = false WHERE id = CAST(:id AS uuid)', [TFwkParam.Create('id', LRid)], ATx);
          Exit;
        end;
        // O gatilho do banco passa a serie para uma repeticao que fica, linha a linha; sem como passar ele recusa (P0001) e nada e apagado.
        LDeleted := DeleteAll(ATx, LIds, LCount, '');
        // as anteriores ficam: a serie para de gerar (se ela sumiu junto com a primeira tarefa, este UPDATE nao acha linha)
        if LScope = 'forward' then
          GDb.Execute('UPDATE public.task_recurrences SET active = false WHERE id = CAST(:id AS uuid)', [TFwkParam.Create('id', LRid)], ATx);
      end);
    LOut := TJSONObject.Create;
    LOut.AddPair('deleted', TJSONNumber.Create(LDeleted));
    LOut.AddPair('kept_ids', IdsJson(LKept));
    RenderOk(LOut);
  except
    on E: Exception do
      if PgSqlState(E) = 'P0001' then
        RenderRuleException(E)
      else
        RenderException(E);
  end;
end;

procedure TTaskRecurrencesController.UnscheduleForward;
var
  LCaller: TTramoCaller;
  LBody, LOut: TJSONObject;
  LRid, LTid, LKeptIds: string;
  LDeleted: Integer;
  LKept: Boolean;
begin
  LBody := nil;
  LDeleted := 0;
  LKept := False;
  LKeptIds := '';
  try
    LCaller := Authenticate;
    LRid := PathUuid('id');
    LBody := ReadBody;
    LTid := LowerCase(Trim(JsonStr(LBody, 'task_id')));
    if not IsUuid(LTid) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe task_id'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LIds: string;
        LCount: Integer;
        LRow: TFwkRow;
        LFirst: Boolean;
        LStep: TJSONValue;
      begin
        RequireSeries(ATx, LRid);
        RequireInSeries(ATx, LRid, LTid);
        Selection(ATx, LRid, LTid, 'forward', LIds, LCount);
        // as que tem hora lancada ficam como estao (Item 299 do v1)
        SplitByHours(ATx, LIds, LCount, LKeptIds);
        LFirst := False;
        if GDb.QueryOne('SELECT CAST((SELECT t.id FROM public.project_tasks t WHERE t.recurrence_id = CAST(:rid AS uuid) AND t.completed = false ' +
          'AND t.office_id = ' + MY_OFFICE + ' ORDER BY t.created_at ASC, t.due_date ASC NULLS LAST, t.id ASC LIMIT 1) = CAST(:tid AS uuid) AS text) AS f',
          [TFwkParam.Create('rid', LRid), TFwkParam.Create('tid', LTid)], LRow, ATx) then
          try
            LFirst := SameText(VarText(LRow['f']), 'true');
          finally
            LRow.Free;
          end;
        // a serie para de gerar
        GDb.Execute('UPDATE public.task_recurrences SET active = false WHERE id = CAST(:id AS uuid)', [TFwkParam.Create('id', LRid)], ATx);
        if LFirst then
        begin
          // a clicada sobrevive como avulsa comum, livre para um "Repetir" novo; as futuras saem
          GDb.Execute('DELETE FROM public.task_time_blocks WHERE task_id = CAST(:id AS uuid)', [TFwkParam.Create('id', LTid)], ATx);
          LStep := QueryJson(ATx, 'UPDATE public.project_tasks t SET start_date = NULL, due_date = NULL, recurrence_id = NULL ' +
            'WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE + ' RETURNING CAST(jsonb_build_object(''id'', t.id) AS text) AS j',
            [TFwkParam.Create('id', LTid)]);
          try
            if LStep is TJSONNull then
              raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para desagendar esta tarefa. Nada foi alterado.'));
          finally
            LStep.Free;
          end;
          LKept := True;
          // a clicada sobrevive (desagendada): nao entra na conta das apagadas, nem na das que ficaram por ter hora
          if Pos(LTid, LIds) > 0 then
          begin
            if LCount > 1 then
              LDeleted := DeleteAll(ATx, LIds, LCount - 1, LTid);
          end
          else
          begin
            if LCount > 0 then
              LDeleted := DeleteAll(ATx, LIds, LCount, '');
            LKeptIds := StringReplace(StringReplace(LKeptIds, LTid + ',', '', []), LTid, '', []);
            if LKeptIds.EndsWith(',') then
              LKeptIds := Copy(LKeptIds, 1, Length(LKeptIds) - 1);
          end;
        end
        else if LCount > 0 then
          LDeleted := DeleteAll(ATx, LIds, LCount, '');
      end);
    LOut := TJSONObject.Create;
    if LKept then
      LOut.AddPair('kept_task_id', LTid)
    else
      LOut.AddPair('kept_task_id', TJSONNull.Create);
    LOut.AddPair('deleted', TJSONNumber.Create(LDeleted));
    LOut.AddPair('kept_ids', IdsJson(LKeptIds));
    RenderOk(LOut);
  except
    on E: Exception do
      if PgSqlState(E) = 'P0001' then
        RenderRuleException(E)
      else
        RenderException(E);
  end;
  LBody.Free;
end;

end.
