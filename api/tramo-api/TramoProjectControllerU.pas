unit TramoProjectControllerU;

// Recursos que moram DENTRO de um projeto: equipe ("Add Equipe"), atas de reuniao e ciclo de vida (recolher e reabrir).
// Quase tudo e do proprio banco, e a API herda: project_team_members (so owner/admin/manager mudam; o gatilho aceita so team e
// member), project_meetings (quem esta na equipe cria; manager+ e o autor mudam), recolher_projeto e reabrir_projeto
// (funcoes que conferem o papel e escrevem a mensagem). Nenhuma regra do servidor aqui.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/projects')]
  TProjectsController = class(TTramoController)
  public
    // GET -> equipe autorizada do projeto: { id, project_id, user_id, added_by, created_at }
    [MVCPath('/($id)/team')]
    [MVCHTTPMethod([httpGET])]
    procedure Team;

    // POST { user_id } -> 201 (owner/admin/manager; so team e member entram, o gatilho do banco explica)
    [MVCPath('/($id)/team')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddTeamMember;

    [MVCPath('/($id)/team/($userId)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTeamMember;

    // GET -> { count, names } das tarefas abertas fora da Geral, as que o "recolher" vai concluir
    [MVCPath('/($id)/open-phase-tasks')]
    [MVCHTTPMethod([httpGET])]
    procedure OpenPhaseTasks;

    // POST -> recolhe o projeto Em Andamento para acompanhamento: { tasks_completed }
    [MVCPath('/($id)/recolher')]
    [MVCHTTPMethod([httpPOST])]
    procedure Recolher;

    // GET -> o ultimo recolhimento ainda nao reaberto, ou null
    [MVCPath('/($id)/open-recolhimento')]
    [MVCHTTPMethod([httpGET])]
    procedure OpenRecolhimento;

    // POST { devolver? } -> reabre; devolve { tarefas_do_recolhimento, devolvidas, puladas }
    [MVCPath('/($id)/reabrir')]
    [MVCHTTPMethod([httpPOST])]
    procedure Reabrir;

    // GET -> atas, mais novas primeiro
    [MVCPath('/($id)/meetings')]
    [MVCHTTPMethod([httpGET])]
    procedure Meetings;

    // POST { title, date, content } -> 201
    [MVCPath('/($id)/meetings')]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateMeeting;

    // GET ?include_lost=true&mine=true -> projetos do escritorio (mais recentes primeiro). Cada um traz `client`
    // {id, name, email} e `category` {id, name, icone, cor}; title, client_id e category_id ja vem resolvidos (as colunas
    // antigas nome_project, cliente_id e categoria_id cobrem o que o front de hoje chama de "normalizacao hibrida").
    // mine=true: so os projetos em que a pessoa esta na equipe ("Add Equipe").
    // team e member SEMPRE recebem so os projetos da equipe e nunca proposta aberta (regra da tela, agora no servidor).
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListProjects;

    // GET -> o que o Pipeline de vendas usa: projetos NAO arquivados (perdidos inclusos) com `client` { id, name } e `tasks` [{ status, completed, column_title }].
    // Mesma visibilidade da lista (team/member so os da equipe, nunca proposta aberta)
    [MVCPath('/pipeline')]
    [MVCHTTPMethod([httpGET])]
    procedure Pipeline;

    // GET -> um projeto, com client, category e template_name. A RLS decide (escritorio ou convidado ativo do portal); proposta
    // aberta e 404 para team e member.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetProject;

    // POST { title, client_id, category_id?, template_id?, status?, budget?, observacoes_contratante?, start_date? } -> 201.
    // Uma transacao so: projeto, data, margem, fases do modelo (ou so a Geral) e categorias financeiras. owner/admin/manager.
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure NewProject;

    // PATCH (title, client_id, category_id, template_id, status, stage, progress, budget, tipo_project, current_column_id,
    // team_members, pets, endereco_obra, start_date, archived, lost, observacoes_contratante). owner/admin/manager e o
    // Coordenador (team), que a guarda do banco limita as informacoes do projeto (Bloco 8); so current_column_id (o Kanban
    // pessoal move o projeto) fica sem regra extra, com a policy do banco decidindo.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateProject;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveProject;

    // GET -> fases (project_columns) do projeto, em ordem
    [MVCPath('/($id)/columns')]
    [MVCHTTPMethod([httpGET])]
    procedure ProjectColumns;

    // POST { title, order_index? } -> 201 (manager+ ou equipe do projeto, pela policy)
    [MVCPath('/($id)/columns')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddProjectColumn;

    // GET -> { phases, tasks }: fases alem da Geral e tarefas (com qualquer uma, o Fechar Contrato nao aplica o modelo)
    [MVCPath('/($id)/structure')]
    [MVCHTTPMethod([httpGET])]
    procedure Structure;

    // POST { template_id } -> copia fases, tarefas e checklists do modelo, numa transacao so
    [MVCPath('/($id)/apply-template')]
    [MVCHTTPMethod([httpPOST])]
    procedure ApplyProjectTemplate;

    // GET -> a proposta do projeto ou null (owner/admin/manager)
    [MVCPath('/($id)/proposal')]
    [MVCHTTPMethod([httpGET])]
    procedure GetProposal;

    // PUT { escopo?, valor?, prazo?, condicoes_pagamento?, briefing_draft?, briefing_template_id?, briefing_template_name? }
    // -> cria ou atualiza so os campos enviados. closed_at/closed_by nunca vao por aqui. owner/admin/manager.
    [MVCPath('/($id)/proposal')]
    [MVCHTTPMethod([httpPUT])]
    procedure SaveProposal;

    // POST -> fecha o contrato uma unica vez (o gatilho do banco grava hora, autor e o status Em Andamento)
    [MVCPath('/($id)/proposal/close')]
    [MVCHTTPMethod([httpPOST])]
    procedure CloseProposal;

    // GET -> o que o "Fechar Contrato" vai fazer (owner/admin/manager)
    [MVCPath('/($id)/proposal/close-preview')]
    [MVCHTTPMethod([httpGET])]
    procedure ClosePreview;

    // GET -> { status, stage, has_proposal, closed_at } para decidir "este projeto abre como proposta?" (qualquer papel;
    // nao traz o conteudo da proposta)
    [MVCPath('/($id)/proposal-state')]
    [MVCHTTPMethod([httpGET])]
    procedure ProposalState;
  end;

  [MVCPath('/api/v1/project-meetings')]
  TProjectMeetingsController = class(TTramoController)
  public
    // PATCH { title?, date?, content? } -> manager+ e o autor
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateMeeting;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveMeeting;
  end;

  [MVCPath('/api/v1/project-columns')]
  TProjectColumnsController = class(TTramoController)
  public
    // GET ?project_ids=a,b (ate 200) -> fases de varios projetos: { id, project_id, title, order_index, is_general }
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListColumns;

    // DELETE: fase com tarefa o gatilho recusa (a mensagem do banco explica); sem linha = sem permissao
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveColumn;
  end;

  [MVCPath('/api/v1/project-lookups')]
  TProjectLookupsController = class(TTramoController)
  public
    // GET ?title=...&exclude_id=... -> { exists }: ja ha projeto nao arquivado com esse nome (sem diferenciar caixa)
    [MVCPath('/title-exists')]
    [MVCHTTPMethod([httpGET])]
    procedure TitleExists;
  end;

  [MVCPath('/api/v1/proposals')]
  TProposalsController = class(TTramoController)
  public
    // GET ?project_ids=a,b,c -> [{ project_id, closed_at }] (a coluna "Propostas" do quadro; qualquer papel)
    [MVCPath('/status')]
    [MVCHTTPMethod([httpGET])]
    procedure Status;

    // GET -> { projects: [{id,status,stage}], proposals: [{project_id,closed_at}] } do escritorio: o front aplica a regra de
    // "proposta aberta" com as etapas do funil (qualquer papel; nao traz o conteudo)
    [MVCPath('/overview')]
    [MVCHTTPMethod([httpGET])]
    procedure Overview;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoProjectCoreU,
  TramoQueryU,
  TramoStorageU,
  TramoUtilU;

const
  MEETING_FIELDS: array[0..8] of string = ('id', 'project_id', 'title', 'date', 'content', 'attendees', 'created_by',
    'created_at', 'updated_at');
  TEAM_FIELDS: array[0..4] of string = ('id', 'project_id', 'user_id', 'added_by', 'created_at');

procedure TProjectsController.Team;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + ColumnList('m', TEAM_FIELDS) + ' FROM public.project_team_members m ' +
      'WHERE m.project_id = CAST(:id AS uuid) AND m.office_id = public.get_my_office_id()', 'x.created_at ASC'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.AddTeamMember;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LUser: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LUser := LowerCase(Trim(JsonStr(LBody, 'user_id')));
    if not IsUuid(LUser) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido'));
    { A policy (manager+) e o gatilho (so team e member; copia o office_id do projeto) decidem. }
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.project_team_members AS m (project_id, user_id, office_id) ' +
      'VALUES (CAST(:pid AS uuid), CAST(:uid AS uuid), public.get_my_office_id()) RETURNING ' +
      ReturningJson('m', TEAM_FIELDS), [TFwkParam.Create('pid', PathUuid('id')), TFwkParam.Create('uid', LUser)]));
  except
    on E: Exception do
      { O gatilho do banco explica o motivo (ex.: so team e member entram); a policy de INSERT e generica. }
      if PgSqlState(E) = 'P0001' then
        RenderRuleException(E)
      else
        RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectsController.RemoveTeamMember;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { A RLS recusa apagar sem erro (0 linhas): sem linha = sem permissao, como a tela de hoje entende. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.project_team_members m WHERE m.project_id = CAST(:pid AS uuid) ' +
      'AND m.user_id = CAST(:uid AS uuid) AND m.office_id = public.get_my_office_id() ' +
      'RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j',
      [TFwkParam.Create('pid', PathUuid('id')), TFwkParam.Create('uid', PathUuid('userId'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.OpenPhaseTasks;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { Tarefa aberta fora da Geral: coluna que nao e a Geral (ou sem coluna) e status fora da lista de concluidos do banco
      (is_done_task_status). Inclui linhas antigas sem office_id (a RLS ja limita ao escritorio pelo projeto): contar a
      menos seria o erro perigoso. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''count'', count(*), ''names'', coalesce(jsonb_agg(' +
      'coalesce(NULLIF(btrim(t.content), ''''), CAST(:untitled AS text)) ORDER BY coalesce(t.order_index, 0)), ' +
      'CAST(''[]'' AS jsonb))) AS text) AS j FROM public.project_tasks t ' +
      'WHERE t.project_id = CAST(:id AS uuid) AND (t.office_id = public.get_my_office_id() OR t.office_id IS NULL) ' +
      'AND (t.column_id IS NULL OR t.column_id NOT IN (SELECT g.id FROM public.project_columns g ' +
      'WHERE g.project_id = CAST(:id AS uuid) AND g.is_general = true ' +
      'AND (g.office_id = public.get_my_office_id() OR g.office_id IS NULL))) ' +
      'AND NOT public.is_done_task_status(t.status)',
      [TFwkParam.Create('untitled', Pt('Sem t\u00edtulo')), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.Recolher;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''tasks_completed'', public.recolher_projeto(CAST(:id AS uuid))) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderRuleException(E);
  end;
end;

procedure TProjectsController.OpenRecolhimento;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''id'', r.id, ''tarefas_concluidas'', r.tarefas_concluidas, ' +
      '''recolhido_em'', r.recolhido_em) AS text) AS j FROM public.project_recolhimentos r ' +
      'WHERE r.project_id = CAST(:id AS uuid) AND r.office_id = public.get_my_office_id() AND r.reaberto_em IS NULL ' +
      'ORDER BY r.recolhido_em DESC LIMIT 1', [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.Reabrir;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LValue: TJSONValue;
  LBackText: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBackText := 'false';
    { O corpo e opcional: sem ele, as tarefas do recolhimento ficam concluidas. }
    if Trim(Context.Request.Body) <> '' then
    begin
      LBody := ReadBody;
      LValue := LBody.GetValue('devolver');
      if LValue is TJSONBool then
        if TJSONBool(LValue).AsBoolean then
          LBackText := 'true';
    end;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(public.reabrir_projeto(CAST(:id AS uuid), CAST(:back AS boolean)) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id')), TFwkParam.Create('back', LBackText)]));
  except
    on E: Exception do
      RenderRuleException(E);
  end;
  LBody.Free;
end;

procedure TProjectsController.Meetings;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + ColumnList('m', MEETING_FIELDS) + ' FROM public.project_meetings m ' +
      'WHERE m.project_id = CAST(:id AS uuid) AND m.office_id = public.get_my_office_id()', 'x.date DESC'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.CreateMeeting;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCols, LVals: string;
  LParams: TArray<TFwkParam>;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('title') = nil then
      raise ETramoHttp.Create(400, 'VAL-TITLE', Pt('O t\u00edtulo da ata \u00e9 obrigat\u00f3rio'));
    TrimRequired(LBody, 'title', 200);
    BuildInsert(LBody, [PF('title', pkText), PF('date', pkTimestamp), PF('content', pkText)], LCols, LVals, LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('pid', PathUuid('id'));
    { created_by e sempre a pessoa logada (a policy exige); quem pode criar e a equipe do projeto e manager+ (can_work_on_project). }
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.project_meetings AS m (project_id, office_id, created_by, ' + LCols + ') VALUES ' +
      '(CAST(:pid AS uuid), public.get_my_office_id(), auth.uid(), ' + LVals + ') RETURNING ' +
      ReturningJson('m', MEETING_FIELDS), LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectMeetingsController.UpdateMeeting;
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
    TrimRequired(LBody, 'title', 200);
    LSet := BuildPatch(LBody, [PF('title', pkText), PF('date', pkTimestamp), PF('content', pkText)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', PathUuid('id'));
    { A policy deixa manager+ e o autor; a RLS esconde a linha dos demais (e as atas antigas, sem autor, so do manager+). }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.project_meetings AS m SET ' + LSet + ', updated_at = now() WHERE m.id = CAST(:id AS uuid) ' +
      'AND m.office_id = public.get_my_office_id() RETURNING ' + ReturningJson('m', MEETING_FIELDS), LParams, True));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectMeetingsController.RemoveMeeting;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.project_meetings m WHERE m.id = CAST(:id AS uuid) AND m.office_id = public.get_my_office_id() ' +
      'RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- projetos ---------- }

const
  // O projeto como o front espera: as colunas do banco + client e category (junto), com title, client_id e category_id ja
  // resolvidos (as colunas antigas nome_project, cliente_id e categoria_id cobrem linhas legadas).
  PROJECT_JSON =
    'to_jsonb(p) || jsonb_build_object(' +
    '''title'', coalesce(p.title, p.nome_project), ''nome_project'', coalesce(p.title, p.nome_project), ' +
    '''client_id'', coalesce(p.client_id, p.cliente_id), ''category_id'', coalesce(p.category_id, p.categoria_id), ' +
    '''client'', (SELECT jsonb_build_object(''id'', c.id, ''name'', c.name, ''email'', c.email) FROM public.clients c ' +
    'WHERE c.id = coalesce(p.client_id, p.cliente_id)), ' +
    '''category'', (SELECT jsonb_build_object(''id'', t.id, ''name'', t.name, ''icone'', t.icone, ''cor'', t.cor) ' +
    'FROM public.transaction_categories t WHERE t.id = coalesce(p.category_id, p.categoria_id)))';

  PROJECT_MINE = 'p.office_id = public.get_my_office_id()';
  PROJECT_OFFICE_ID = 'public.get_my_office_id()';

procedure TProjectsController.ListProjects;
var
  LCaller: TTramoCaller;
  LMine, LClient: string;
  LParams: TArray<TFwkParam>;
begin
  try
    LCaller := Authenticate;
    LMine := '';
    if SameText(Trim(Context.Request.QueryStringParam('mine')), 'true') then
      LMine := ' AND EXISTS (SELECT 1 FROM public.project_team_members m WHERE m.project_id = p.id ' +
        'AND m.user_id = auth.uid())';
    LParams := [TFwkParam.Create('lost', LowerCase(Trim(Context.Request.QueryStringParam('include_lost')))),
      TFwkParam.Create('defstages', DefaultCrmStages)];
    { ?client_id=: so os projetos do cliente (a ficha do cliente baixava todos e filtrava) }
    LClient := LowerCase(Trim(Context.Request.QueryStringParam('client_id')));
    if LClient <> '' then
    begin
      if not IsUuid(LClient) then
        raise ETramoHttp.Create(400, 'VAL-ID', Pt('client_id inv\u00e1lido'));
      LMine := LMine + ' AND coalesce(p.client_id, p.cliente_id) = CAST(:cid AS uuid)';
      SetLength(LParams, 3);
      LParams[2] := TFwkParam.Create('cid', LClient);
    end;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(x.j ORDER BY x.upd DESC NULLS LAST), CAST(''[]'' AS jsonb)) AS text) AS j FROM (' +
      'SELECT p.updated_at AS upd, ' + PROJECT_JSON + ' || jsonb_build_object(''template_name'', coalesce((SELECT t.name FROM ' +
      'public.project_templates t WHERE t.id = p.template_id), '''')) AS j FROM public.projects p WHERE ' + PROJECT_MINE +
      ' AND (CAST(:lost AS text) = ''true'' OR p.lost IS NOT TRUE)' + LMine +
      { team e member veem so os projetos da equipe ("Add Equipe") e nunca proposta aberta; os demais papeis veem tudo. }
      ' AND (NOT ' + RestrictedViewerSql + ' OR (EXISTS (SELECT 1 FROM public.project_team_members tm WHERE ' +
      'tm.project_id = p.id AND tm.user_id = auth.uid()) AND NOT ' + OpenProposalSql + '))) x', LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.Pipeline;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC NULLS LAST, x.id), CAST(''[]'' AS jsonb)) AS text) AS j FROM (' +
      'SELECT p.id, p.created_at, jsonb_build_object(''id'', p.id, ''title'', coalesce(p.title, p.nome_project), ' +
      '''client_id'', coalesce(p.client_id, p.cliente_id), ''client'', (SELECT jsonb_build_object(''id'', c.id, ''name'', c.name) FROM public.clients c ' +
      'WHERE c.id = coalesce(p.client_id, p.cliente_id)), ''template_id'', p.template_id, ''status'', p.status, ''stage'', p.stage, ' +
      '''lost'', coalesce(p.lost, false), ''created_at'', p.created_at, ''tasks'', coalesce((SELECT jsonb_agg(jsonb_build_object(''status'', t.status, ' +
      '''completed'', t.completed, ''column_title'', (SELECT cc.title FROM public.project_columns cc WHERE cc.id = t.column_id))) ' +
      'FROM public.project_tasks t WHERE t.project_id = p.id AND t.office_id = ' + PROJECT_OFFICE_ID + '), CAST(''[]'' AS jsonb))) AS j ' +
      'FROM public.projects p WHERE ' + PROJECT_MINE + ' AND (p.archived IS NULL OR p.archived = false)' +
      ' AND (NOT ' + RestrictedViewerSql + ' OR (EXISTS (SELECT 1 FROM public.project_team_members tm WHERE ' +
      'tm.project_id = p.id AND tm.user_id = auth.uid()) AND NOT ' + OpenProposalSql + '))) x',
      [TFwkParam.Create('defstages', DefaultCrmStages)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectColumnsController.ListColumns;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList('SELECT c.id, c.project_id, c.title, c.order_index, c.is_general ' +
      'FROM public.project_columns c WHERE c.office_id = public.get_my_office_id() AND c.project_id IN ' +
      '(SELECT CAST(v AS uuid) FROM jsonb_array_elements_text(CAST(:ids AS jsonb)) v)', 'x.project_id, x.order_index, x.id'),
      [TFwkParam.Create('ids', UuidCsvToJson(Context.Request.QueryStringParam('project_ids'), 200, 'project_ids'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.GetProject;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { Sem filtro de escritorio de proposito: a RLS entrega o projeto ao escritorio e ao convidado ativo do portal. Proposta
      aberta nao chega a team nem a member (decisao do Pedro, 16/10/2026): 404, como se nao existisse. A equipe do projeto
      NAO e exigida aqui: a tela so filtra por ela na LISTA. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(' + PROJECT_JSON + ' || jsonb_build_object(''template_name'', coalesce((SELECT t.name FROM ' +
      'public.project_templates t WHERE t.id = p.template_id), '''')) AS text) AS j FROM public.projects p ' +
      'WHERE p.id = CAST(:id AS uuid) AND (NOT ' + RestrictedViewerSql + ' OR NOT ' + OpenProposalSql + ')',
      [TFwkParam.Create('id', PathUuid('id')), TFwkParam.Create('defstages', DefaultCrmStages)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ Texto de uuid opcional do corpo: '' se ausente ou nulo; 400 se vier e nao for uuid. }
function OptionalUuid(const ABody: TJSONObject; const AName: string): string;
begin
  Result := LowerCase(Trim(JsonStr(ABody, AName)));
  if (Result <> '') and not IsUuid(Result) then
    raise ETramoHttp.Create(400, 'VAL-ID', Format(Pt('O campo %s n\u00e3o \u00e9 um identificador v\u00e1lido'), [AName]));
end;

procedure TProjectsController.NewProject;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LNew: TNewProject;
  LResult: TJSONValue;
  LValue: TJSONValue;
  LMsg: string;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('title') = nil then
      raise ETramoHttp.Create(400, 'VAL-TITLE', Pt('O nome do projeto \u00e9 obrigat\u00f3rio'));
    TrimRequired(LBody, 'title', 200);
    LNew.Title := JsonStr(LBody, 'title');
    LNew.ClientId := OptionalUuid(LBody, 'client_id');
    if LNew.ClientId = '' then
      raise ETramoHttp.Create(400, 'VAL-CLIENT', Pt('O cliente \u00e9 obrigat\u00f3rio'));
    LNew.CategoryId := OptionalUuid(LBody, 'category_id');
    LNew.TemplateId := OptionalUuid(LBody, 'template_id');
    LNew.Status := Trim(JsonStr(LBody, 'status'));
    if Length(LNew.Status) > 60 then
      raise ETramoHttp.Create(400, 'VAL-STATUS', Pt('Status inv\u00e1lido'));
    LNew.Obs := JsonStr(LBody, 'observacoes_contratante');
    if Length(LNew.Obs) > 10000 then
      raise ETramoHttp.Create(400, 'VAL-OBS', Pt('Observa\u00e7\u00f5es grandes demais'));
    LNew.Budget := '';
    LValue := LBody.GetValue('budget');
    if LValue is TJSONNumber then
      LNew.Budget := TJSONNumber(LValue).ToString
    else if (LValue <> nil) and not (LValue is TJSONNull) then
      raise ETramoHttp.Create(400, 'VAL-BUDGET', Pt('O or\u00e7amento deve ser um n\u00famero'));
    LNew.StartDate := Trim(JsonStr(LBody, 'start_date'));
    if (LNew.StartDate <> '') and ((Length(LNew.StartDate) <> 10) or (LNew.StartDate[5] <> '-') or (LNew.StartDate[8] <> '-')) then
      raise ETramoHttp.Create(400, 'VAL-DATE', Pt('A data de in\u00edcio deve ser AAAA-MM-DD'));

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlProjectsManage);
        LResult := CreateProject(ATx, LNew);
      end);
    { Categorias financeiras do cliente e do projeto: melhor esforco e FORA da transacao do projeto (como no front de hoje). }
    if LNew.CategoryId <> '' then
      SyncFinancialCategories(LCaller.UserId, LNew.ClientId, LNew.CategoryId, LNew.Title);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if PgSqlState(E) = '23503' then
        RenderFail(409, 'REFERENCE', Pt('O cliente, a categoria ou o modelo escolhido n\u00e3o existe mais. Recarregue a lista e tente de novo.'))
      else if (PgSqlState(E) = '42501') and (Pos('create_project_complete', E.Message) > 0) then
      begin
        { A funcao do banco escreve a mensagem para a pessoa; sai so o prefixo tecnico. }
        LMsg := PgMessage(E).Replace('create_project_complete: ', '');
        RenderFail(403, 'FORBIDDEN', LMsg);
      end
      else
        RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TProjectsController.UpdateProject;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet, LId: string;
  LRule: TTramoRule;
  LResult: TJSONValue;
  LTitle: string;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    { O nome mora em duas colunas (title e nome_project): aceita o alias antigo e grava as duas iguais. }
    if (LBody.GetValue('title') = nil) and (LBody.GetValue('nome_project') is TJSONString) then
      LBody.AddPair('title', TJSONString(LBody.GetValue('nome_project')).Value);
    if LBody.GetValue('nome_project') <> nil then
      LBody.RemovePair('nome_project').Free;
    TrimRequired(LBody, 'title', 200);
    if LBody.GetValue('title') <> nil then
    begin
      LTitle := JsonStr(LBody, 'title');
      LBody.AddPair('nome_project', LTitle);
    end;
    { O Kanban pessoal (Minhas Tarefas) move o projeto de fase: sem regra extra, o banco decide (desde o Item 305 a policy
      projects_update e do team para cima; o Colaborador recebe 404 e a tela segue sem erro, como no v1). O resto e da
      gestao e do Coordenador (Item 306); as colunas so da gestao, a guarda do banco recusa para o team. }
    if (LBody.Count = 1) and (LBody.GetValue('current_column_id') <> nil) then
      LRule := rlNone
    else
      LRule := rlProjectsEdit;
    LSet := BuildPatch(LBody, [PF('title', pkText), PF('nome_project', pkText), PF('client_id', pkUuid),
      PF('category_id', pkUuid), PF('template_id', pkUuid), PF('status', pkText), PF('stage', pkText),
      PF('observacoes_contratante', pkText), PF('progress', pkNumber), PF('budget', pkNumber),
      PF('tipo_project', pkText), PF('current_column_id', pkUuid), PF('team_members', pkJson), PF('pets', pkJson),
      PF('endereco_obra', pkJson), PF('start_date', pkLocalDate), PF('archived', pkBool), PF('lost', pkBool)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', LId);

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, LRule);
        { Referencias tem que ser do escritorio / do projeto (a policy de projects so olha o escritorio da linha). }
        if LBody.GetValue('client_id') is TJSONString then
          RequireOwnClient(ATx, LowerCase(TJSONString(LBody.GetValue('client_id')).Value));
        if LBody.GetValue('category_id') is TJSONString then
          RequireOwnCategory(ATx, LowerCase(TJSONString(LBody.GetValue('category_id')).Value));
        if LBody.GetValue('template_id') is TJSONString then
          RequireUsableTemplate(ATx, LowerCase(TJSONString(LBody.GetValue('template_id')).Value));
        if LBody.GetValue('current_column_id') is TJSONString then
          RequireColumnOfProject(ATx, LId, LowerCase(TJSONString(LBody.GetValue('current_column_id')).Value));
        LResult := QueryJson(ATx, 'UPDATE public.projects AS p SET ' + LSet + ', updated_at = now() ' +
          'WHERE p.id = CAST(:id AS uuid) AND p.office_id = public.get_my_office_id() ' +
          'RETURNING CAST(to_jsonb(p) AS text) AS j', LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Projeto n\u00e3o encontrado ou sem permiss\u00e3o'));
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

procedure TProjectsController.RemoveProject;
var
  LCaller: TTramoCaller;
  LId: string;
  LResult: TJSONValue;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    // lancamentos_guardados: os lancamentos ligados, que o banco solta e guarda o nome em projeto_avulso (Bloco 4).
    // Com hora lancada em alguma tarefa, o banco recusa (422 tem_horas, Bloco 12) e nada sai.
    LResult := JsonAsUserFound(LCaller.UserId, rlProjectsManage,
      'DELETE FROM public.projects p WHERE p.id = CAST(:id AS uuid) AND p.office_id = public.get_my_office_id() ' +
      'RETURNING CAST(jsonb_build_object(''deleted'', true, ''lancamentos_guardados'', (SELECT count(*) FROM public.lancamentos l ' +
      'WHERE l.projeto_id = p.id)) AS text) AS j', [TFwkParam.Create('id', LId)]);
    // O banco apagou as linhas em cascata (pastas, arquivos, itens, referencias, diario de obra); os arquivos do projeto saem do disco junto.
    StorageDeleteTree('project-files', LId);
    StorageDeleteTree('construction_media', LId);
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.ProjectColumns;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT c.* FROM public.project_columns c WHERE c.project_id = CAST(:id AS uuid) ' +
      'AND c.office_id = public.get_my_office_id()', 'x.order_index ASC NULLS LAST'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.AddProjectColumn;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LTitle: string;
  LOrder: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LTitle := Trim(JsonStr(LBody, 'title'));
    if (LTitle = '') or (Length(LTitle) > 100) then
      raise ETramoHttp.Create(400, 'VAL-TITLE', Pt('O t\u00edtulo da fase \u00e9 obrigat\u00f3rio (at\u00e9 100 caracteres)'));
    if not BodyInt(LBody, 'order_index', LOrder) then
      LOrder := 0;
    { Quem pode e decidido pela policy: owner/admin/manager ou quem esta na equipe do projeto. O projeto tem que ser do escritorio. }
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.project_columns AS c (project_id, title, order_index, office_id, user_id) ' +
      'SELECT p.id, CAST(:t AS text), CAST(:o AS integer), p.office_id, auth.uid() FROM public.projects p ' +
      'WHERE p.id = CAST(:pid AS uuid) AND p.office_id = public.get_my_office_id() ' +
      'RETURNING CAST(to_jsonb(c) AS text) AS j',
      [TFwkParam.Create('t', LTitle), TFwkParam.Create('o', LOrder), TFwkParam.Create('pid', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectsController.Structure;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { Conta tambem linhas antigas sem office_id (a RLS ja limita ao escritorio pelo projeto): contar a menos seria o erro
      perigoso. A Geral e reconhecida pela marcacao is_general, nao pelo titulo. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''phases'', (SELECT count(*) FROM public.project_columns c ' +
      'WHERE c.project_id = CAST(:id AS uuid) AND (c.office_id = public.get_my_office_id() OR c.office_id IS NULL) ' +
      'AND c.is_general IS NOT TRUE), ''tasks'', (SELECT count(*) FROM public.project_tasks t ' +
      'WHERE t.project_id = CAST(:id AS uuid) AND (t.office_id = public.get_my_office_id() OR t.office_id IS NULL))) ' +
      'AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.ApplyProjectTemplate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LTemplate: string;
  LTasks: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LTemplate := OptionalUuid(LBody, 'template_id');
    if LTemplate = '' then
      raise ETramoHttp.Create(400, 'VAL-TEMPLATE', Pt('Informe o modelo (template_id)'));
    LTasks := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlProjectsManage);
        RequireUsableTemplate(ATx, LTemplate);
        LTasks := ApplyTemplate(ATx, LId, LTemplate);
      end);
    RenderOk(TJSONObject.Create.AddPair('applied', TJSONBool.Create(True)).AddPair('tasks', TJSONNumber.Create(LTasks)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

{ ---------- proposta ---------- }

const
  PROPOSAL_OF_MY_PROJECT = 'EXISTS (SELECT 1 FROM public.projects pr WHERE pr.id = pp.project_id ' +
    'AND pr.office_id = public.get_my_office_id())';

procedure TProjectsController.GetProposal;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlProposals,
      'SELECT CAST(to_jsonb(pp) AS text) AS j FROM public.project_proposals pp WHERE pp.project_id = CAST(:id AS uuid) ' +
      'AND ' + PROPOSAL_OF_MY_PROJECT, [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.SaveProposal;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCols, LVals, LSets, LCol: string;
  LParams: TArray<TFwkParam>;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    { closed_at e closed_by nao estao na lista: fechar e so por /proposal/close. Campo fora da lista = 400. }
    BuildInsert(LBody, [PF('escopo', pkText), PF('valor', pkNumber), PF('prazo', pkText), PF('condicoes_pagamento', pkText),
      PF('briefing_draft', pkJson), PF('briefing_template_id', pkUuid), PF('briefing_template_name', pkText)],
      LCols, LVals, LParams);
    LSets := '';
    if LCols <> '' then
      for LCol in LCols.Split([', ']) do
        LSets := LSets + LCol + ' = EXCLUDED.' + LCol + ', ';
    if LCols <> '' then
    begin
      LCols := ', ' + LCols;
      LVals := ', ' + LVals;
    end;
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('pid', PathUuid('id'));
    { A policy de project_proposals confere que o projeto e do escritorio (WITH CHECK), no INSERT e no UPDATE do upsert. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlProposals,
      'INSERT INTO public.project_proposals AS pp (project_id, office_id' + LCols + ') VALUES (CAST(:pid AS uuid), ' +
      'public.get_my_office_id()' + LVals + ') ON CONFLICT (project_id) DO UPDATE SET ' + LSets + 'updated_at = now() ' +
      'RETURNING CAST(to_jsonb(pp) AS text) AS j', LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectsController.CloseProposal;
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
        LExists, LClosed: Boolean;
      begin
        RequireRule(ATx, rlProposals);
        LExists := False;
        LClosed := False;
        if GDb.QueryOne('SELECT CAST(pp.closed_at AS text) AS c FROM public.project_proposals pp ' +
          'WHERE pp.project_id = CAST(:id AS uuid) AND ' + PROPOSAL_OF_MY_PROJECT, [TFwkParam.Create('id', LId)],
          LRow, ATx) then
          try
            LExists := True;
            LClosed := VarText(LRow['c']) <> '';
          finally
            LRow.Free;
          end;
        if LClosed then
          raise ETramoHttp.Create(409, 'CONTRACT-CLOSED', Pt('Este contrato j\u00e1 foi fechado.'));
        { Projeto em tela de proposta sem linha em project_proposals: a linha nasce aberta (a policy confere o escritorio). }
        if not LExists then
          GDb.Execute('INSERT INTO public.project_proposals (project_id, office_id) VALUES (CAST(:id AS uuid), ' +
            'public.get_my_office_id()) ON CONFLICT (project_id) DO NOTHING', [TFwkParam.Create('id', LId)], ATx);
        { Fecha so se ainda aberta; o valor enviado nao importa: o gatilho do banco grava now(), o autor e, no mesmo comando,
          o status Em Andamento e o inicio do projeto. }
        LResult := QueryJson(ATx, 'UPDATE public.project_proposals AS pp SET closed_at = now() ' +
          'WHERE pp.project_id = CAST(:id AS uuid) AND pp.closed_at IS NULL AND ' + PROPOSAL_OF_MY_PROJECT +
          ' RETURNING CAST(jsonb_build_object(''closed_at'', pp.closed_at) AS text) AS j', [TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(409, 'CONTRACT-CLOSED', Pt('Este contrato j\u00e1 foi fechado.'));
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      { Outra aba fechou no meio do caminho: o gatilho recusa (P0001) com a data do fechamento. }
      if PgSqlState(E) = 'P0001' then
        RenderFail(409, 'CONTRACT-CLOSED', PgMessage(E))
      else if PgSqlState(E) = '42501' then
        RenderRuleException(E)
      else
        RenderException(E);
    end;
  end;
end;

procedure TProjectsController.ClosePreview;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlProposals,
      'SELECT CAST(jsonb_build_object(''is_closed'', (pp.closed_at IS NOT NULL), ''closed_at'', pp.closed_at, ' +
      '''has_draft'', CASE WHEN jsonb_typeof(pp.briefing_draft) = ''array'' THEN EXISTS (SELECT 1 FROM ' +
      'jsonb_array_elements(pp.briefing_draft) e WHERE e ->> ''sectorKey'' IS DISTINCT FROM ''__taxas'') ELSE false END, ' +
      '''briefing_count'', (SELECT count(*) FROM public.briefings b WHERE b.project_id = pr.id ' +
      'AND b.office_id = public.get_my_office_id()), ''briefing_template_id'', pp.briefing_template_id, ' +
      '''briefing_template_name'', pp.briefing_template_name, ''structure'', jsonb_build_object(''phases'', ' +
      '(SELECT count(*) FROM public.project_columns c WHERE c.project_id = pr.id AND (c.office_id = ' +
      'public.get_my_office_id() OR c.office_id IS NULL) AND c.is_general IS NOT TRUE), ''tasks'', ' +
      '(SELECT count(*) FROM public.project_tasks t WHERE t.project_id = pr.id AND (t.office_id = ' +
      'public.get_my_office_id() OR t.office_id IS NULL)))) AS text) AS j FROM public.projects pr ' +
      'LEFT JOIN public.project_proposals pp ON pp.project_id = pr.id ' +
      'WHERE pr.id = CAST(:id AS uuid) AND pr.office_id = public.get_my_office_id()',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectsController.ProposalState;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''status'', pr.status, ''stage'', pr.stage, ''has_proposal'', (pp.id IS NOT NULL), ' +
      '''closed_at'', pp.closed_at) AS text) AS j FROM public.projects pr ' +
      'LEFT JOIN public.project_proposals pp ON pp.project_id = pr.id ' +
      'WHERE pr.id = CAST(:id AS uuid) AND pr.office_id = public.get_my_office_id()',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- fases, consultas e modelos ---------- }

procedure TProjectColumnsController.RemoveColumn;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { Fase com tarefa: o gatilho recusa (P0001) e a mensagem ja vem pronta. Sem linha = a policy nao deixou (quem esta na
      equipe apaga so a fase vazia que criou). }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.project_columns c WHERE c.id = CAST(:id AS uuid) AND c.office_id = public.get_my_office_id() ' +
      'RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      if PgSqlState(E) = 'P0001' then
        RenderRuleException(E)
      else
        RenderException(E);
  end;
end;

procedure TProjectLookupsController.TitleExists;
var
  LCaller: TTramoCaller;
  LTitle, LExclude: string;
begin
  try
    LCaller := Authenticate;
    LTitle := Trim(Context.Request.QueryStringParam('title'));
    LExclude := LowerCase(Trim(Context.Request.QueryStringParam('exclude_id')));
    if (LExclude <> '') and not IsUuid(LExclude) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido'));
    if LTitle = '' then
    begin
      RenderOk(TJSONObject.Create.AddPair('exists', TJSONBool.Create(False)));
      Exit;
    end;
    { ILIKE sem curingas: o nome inteiro, sem diferenciar caixa. % _ e \ do nome sao escapados. }
    LTitle := LTitle.Replace('\', '\\').Replace('%', '\%').Replace('_', '\_');
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''exists'', EXISTS (SELECT 1 FROM public.projects p WHERE ' + PROJECT_MINE +
      ' AND p.archived = false AND p.title ILIKE CAST(:t AS text) AND (CAST(:ex AS text) = '''' ' +
      'OR p.id <> CAST(NULLIF(:ex, '''') AS uuid)))) AS text) AS j',
      [TFwkParam.Create('t', LTitle), TFwkParam.Create('ex', LExclude)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProposalsController.Status;
var
  LCaller: TTramoCaller;
  LIds, LItem: string;
  LCount: Integer;
begin
  try
    LCaller := Authenticate;
    LIds := Trim(Context.Request.QueryStringParam('project_ids'));
    LCount := 0;
    if LIds <> '' then
      for LItem in LIds.Split([',']) do
      begin
        Inc(LCount);
        if not IsUuid(Trim(LItem)) then
          raise ETramoHttp.Create(400, 'VAL-ID', Pt('project_ids deve ser uma lista de identificadores'));
      end;
    if LCount > 500 then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('project_ids aceita at\u00e9 500 identificadores'));
    if LCount = 0 then
    begin
      RenderOk(TJSONArray.Create);
      Exit;
    end;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT pp.project_id, pp.closed_at FROM public.project_proposals pp WHERE pp.project_id = ANY(CAST(' +
      'string_to_array(CAST(:ids AS text), '','') AS uuid[])) AND ' + PROPOSAL_OF_MY_PROJECT, 'x.project_id'),
      [TFwkParam.Create('ids', StringReplace(LIds, ' ', '', [rfReplaceAll]))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProposalsController.Overview;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''projects'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', p.id, ' +
      '''status'', p.status, ''stage'', p.stage)) FROM public.projects p WHERE ' + PROJECT_MINE + '), CAST(''[]'' AS jsonb)), ' +
      '''proposals'', coalesce((SELECT jsonb_agg(jsonb_build_object(''project_id'', pp.project_id, ''closed_at'', ' +
      'pp.closed_at)) FROM public.project_proposals pp WHERE pp.office_id = public.get_my_office_id()), ' +
      'CAST(''[]'' AS jsonb))) AS text) AS j', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
