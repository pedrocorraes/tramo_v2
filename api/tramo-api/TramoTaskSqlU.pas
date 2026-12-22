unit TramoTaskSqlU;

// SQL de tarefa que mais de um controller usa: os pedacos de JSON que o PostgREST entregava (projeto, fase/setor, colaboradores)
// e o calculo da estimativa de horas (programmed_hours), que o recalculo avulso e a geracao de repeticoes compartilham.

interface

uses
  System.JSON,
  Fwk.Database;

const
  // Fragmentos de JSON da tarefa. t = project_tasks.
  TASK_PROJECT = '(SELECT jsonb_build_object(''nome_project'', pj.nome_project) FROM public.projects pj WHERE pj.id = t.project_id)';
  TASK_COLUMN = '(SELECT jsonb_build_object(''sector_id'', cc.sector_id, ''sector'', (SELECT jsonb_build_object(''name'', ss.name, ''color'', ss.color) ' +
    'FROM public.office_sectors ss WHERE ss.id = cc.sector_id)) FROM public.project_columns cc WHERE cc.id = t.column_id)';
  TASK_COLLABORATORS = '(SELECT coalesce(jsonb_agg(jsonb_build_object(''user_id'', tc.user_id)), jsonb_build_array()) ' +
    'FROM public.task_collaborators tc WHERE tc.task_id = t.id)';

// Recalcula e grava programmed_hours da tarefa no mesmo UPDATE. Dentro de RunAsUser, com a mesma ATx. Devolve o objeto
// com id e programmed_hours, ou TJSONNull se a tarefa nao e do escritorio ou a policy de UPDATE escondeu a linha.
function RecalculateEstimate(const ATx: IFwkTransaction; const ATaskId: string): TJSONValue;

implementation

uses
  TramoGlobalsU,
  TramoQueryU;

const
  MY_OFFICE = 'public.get_my_office_id()';

  // Calculo da estimativa. Um UPDATE (nunca "WITH ... UPDATE": o FireDAC abre WITH como cursor); o calculo e uma tabela derivada.
  //   tk = a tarefa; m = capacidade e dias de trabalho do responsavel (cap nulo = sem dado); bh = horario do escritorio (8-20);
  //   p  = os periodos (principal + blocos); d = o periodo em hora local do escritorio; hh = horas de cada periodo.
  // Regras (as do front):
  //  - principal com inicio e fim a meia-noite UTC = "Dia Todo": jornada diaria (capacidade / dias de trabalho) vezes os dias de
  //    trabalho do intervalo, em datas UTC; sem responsavel com capacidade = 0.
  //  - periodo com hora que cabe em 1 dia local = duracao exata.
  //  - periodo com hora que atravessa dias = dia a dia, a sobreposicao com o horario do escritorio, so nos dias de trabalho
  //    (todos, sem teto, quando nao ha dado do responsavel), cada dia limitado pela jornada diaria. No maximo 366 dias.
  //  - total = soma, arredondada em 2 casas.
  // Dia Todo: no maximo 3660 dias (10 anos) por seguranca; o front nao tem teto, aqui evita uma serie gigante por datas absurdas.
  // Agregado que so usa colunas de FORA da subconsulta vira agregado da consulta de fora (Postgres): por isso count(*) * jornada.
  SQL_TASK_ESTIMATE =
    'UPDATE public.project_tasks AS t SET programmed_hours = c.total FROM (' +
    'WITH tk AS (SELECT x.start_date, x.due_date, x.assignee_id, x.office_id FROM public.project_tasks x WHERE x.id = CAST(:id AS uuid)), ' +
    'm AS (SELECT pr.work_capacity AS cap, pr.dias_trabalho AS dias FROM tk LEFT JOIN public.profiles pr ON pr.id = tk.assignee_id ' +
    'AND coalesce(pr.work_capacity, 0) <> 0 AND coalesce(cardinality(pr.dias_trabalho), 0) > 0), ' +
    'bh AS (SELECT coalesce(max(b.start_hour), 8) AS sh, coalesce(max(b.end_hour), 20) AS eh FROM tk ' +
    'LEFT JOIN public.office_business_hours b ON b.office_id = tk.office_id), ' +
    'p AS (SELECT true AS is_main, tk.start_date AS s, tk.due_date AS e FROM tk WHERE tk.start_date IS NOT NULL AND tk.due_date IS NOT NULL ' +
    'UNION ALL SELECT false, k.start_time, k.end_time FROM public.task_time_blocks k WHERE k.task_id = CAST(:id AS uuid)), ' +
    'd AS (SELECT p.is_main, p.s, p.e, timezone(CAST(:tz AS text), p.s) AS ls, timezone(CAST(:tz AS text), p.e) AS le, ' +
    'timezone(''UTC'', p.s) AS us, timezone(''UTC'', p.e) AS ue FROM p), ' +
    'hh AS (SELECT CASE ' +
    // Dia Todo
    'WHEN d.is_main AND extract(hour FROM d.us) = 0 AND extract(minute FROM d.us) = 0 ' +
    'AND extract(hour FROM d.ue) = 0 AND extract(minute FROM d.ue) = 0 THEN ' +
    'CASE WHEN m.cap IS NULL THEN 0 ELSE coalesce((SELECT round(count(*) * (m.cap / cardinality(m.dias)), 2) FROM (' +
    'SELECT g FROM generate_series(date_trunc(''day'', d.us), date_trunc(''day'', d.ue), interval ''1 day'') g LIMIT 3660) z ' +
    'WHERE extract(dow FROM z.g) = ANY(m.dias)), 0) END ' +
    // um dia local so: duracao exata
    'WHEN CAST(d.ls AS date) = CAST(d.le AS date) THEN greatest(0, extract(epoch FROM (d.e - d.s)) / 3600) ' +
    // atravessa dias: sobreposicao com o horario do escritorio, dia a dia
    'ELSE coalesce((SELECT round(sum(CASE WHEN m.cap IS NULL THEN o.v ELSE least(o.v, m.cap / cardinality(m.dias)) END), 2) FROM (' +
    'SELECT CAST(g AS date) AS dd FROM generate_series(date_trunc(''day'', d.ls), date_trunc(''day'', d.le), interval ''1 day'') g LIMIT 366) z ' +
    'CROSS JOIN LATERAL (SELECT greatest(0, least(CASE WHEN z.dd = CAST(d.le AS date) THEN extract(hour FROM d.le) + extract(minute FROM d.le) / 60.0 ' +
    'ELSE bh.eh END, bh.eh) - greatest(CASE WHEN z.dd = CAST(d.ls AS date) THEN extract(hour FROM d.ls) + extract(minute FROM d.ls) / 60.0 ' +
    'ELSE bh.sh END, bh.sh)) AS v) o ' +
    'WHERE m.cap IS NULL OR extract(dow FROM z.dd) = ANY(m.dias)), 0) END AS v ' +
    'FROM d CROSS JOIN m CROSS JOIN bh) ' +
    'SELECT coalesce(round(sum(hh.v), 2), 0) AS total FROM hh) c ' +
    'WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE + ' ' +
    'RETURNING CAST(jsonb_build_object(''id'', t.id, ''programmed_hours'', t.programmed_hours) AS text) AS j';

function RecalculateEstimate(const ATx: IFwkTransaction; const ATaskId: string): TJSONValue;
begin
  Result := QueryJson(ATx, SQL_TASK_ESTIMATE,
    [TFwkParam.Create('id', ATaskId), TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo'))]);
end;

end.
