unit TramoProjectCoreU;

// Operacoes de projeto que o front de hoje faz em varias idas ao banco, sem transacao (criar projeto = 1 funcao + 6 consultas;
// aplicar modelo = 1 consulta por coluna, por tarefa e por checklist). Aqui cada uma roda numa transacao so, como a pessoa
// logada: se algo falha, nada fica pela metade (hoje um projeto pode nascer sem a coluna Geral, ou so com parte das tarefas
// do modelo).

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

type
  TNewProject = record
    Title: string;
    ClientId: string;
    CategoryId: string;   // '' = sem categoria
    TemplateId: string;   // '' = folha em branco (so a coluna Geral)
    Status: string;       // '' = 'Em Andamento'
    Budget: string;       // numero em texto; '' = 0
    Obs: string;
    StartDate: string;    // AAAA-MM-DD; '' = sem data
  end;

{ Etapas padrao do funil de vendas, em JSON (as mesmas do front de hoje). Os \u00e3 e \u00e7 sao escapes de JSON: o Postgres os
  decodifica. }
function DefaultCrmStages: string;

{ Expressao SQL (booleana) "este projeto e uma proposta ABERTA?", a mesma regra do front (isOpenProposalProject): sem fechamento,
  status fora de Em Andamento/Em Obra e (tem linha de proposta, ou status Proposta, ou status/etapa e uma etapa do funil). Usa o
  alias p para projects e o parametro :defstages (DefaultCrmStages). }
function OpenProposalSql: string;

{ Expressao SQL: a pessoa logada tem um papel que NAO ve proposta nem projeto fora da equipe (team ou member). }
function RestrictedViewerSql: string;

{ 422 se o cliente, a categoria ou o modelo nao existe NO ESCRITORIO da pessoa. create_project_complete e SECURITY DEFINER e
  nao confere o cliente; sem isto um uuid de outro escritorio entraria no projeto. }
procedure RequireOwnClient(const ATx: IFwkTransaction; const AId: string);
procedure RequireOwnCategory(const ATx: IFwkTransaction; const AId: string);
procedure RequireUsableTemplate(const ATx: IFwkTransaction; const AId: string);

{ 422 se a coluna nao e deste projeto (current_column_id nao pode apontar para fase de outro projeto). }
procedure RequireColumnOfProject(const ATx: IFwkTransaction; const AProjectId, AColumnId: string);

{ Copia as fases, tarefas e checklists do modelo para o projeto (mesma regra do front: a Geral que ja existe e reaproveitada
  e vai para o fim). Devolve quantas tarefas copiou. 404 se o projeto nao e do escritorio. }
function ApplyTemplate(const ATx: IFwkTransaction; const AProjectId, ATemplateId: string): Integer;

{ Cria o projeto inteiro: funcao do banco, data de inicio, margem esperada, modelo ou coluna Geral. Devolve o projeto (json). }
function CreateProject(const ATx: IFwkTransaction; const ANew: TNewProject): TJSONValue;

{ Garante as categorias financeiras <categoria> / <nome do cliente> / <TITULO DO PROJETO> (melhor esforco, em transacao propria:
  como no front, falha aqui nao desfaz o projeto). }
procedure SyncFinancialCategories(const AUserId, AClientId, ACategoryId, ATitle: string);

implementation

uses
  System.Generics.Collections,
  TramoGlobalsU,
  TramoDbU,
  TramoQueryU,
  TramoUtilU;

function DefaultCrmStages: string;
begin
  Result := '[' + '"Contato Inicial","Reuni\u00e3o","Elabora\u00e7\u00e3o","Apresenta\u00e7\u00e3o",' +
    '"Negocia\u00e7\u00e3o","Aguardando Aprova\u00e7\u00e3o"' + ']';
end;

function OpenProposalSql: string;
var
  LStages: string;
begin
  LStages := 'ARRAY(SELECT lower(btrim(cs)) FROM jsonb_array_elements_text(coalesce(NULLIF((SELECT f.stages FROM ' +
    'public.office_crm_funnel f WHERE f.office_id = public.get_my_office_id()), CAST(''[]'' AS jsonb)), ' +
    'CAST(:defstages AS jsonb))) cs)';
  Result := '(NOT EXISTS (SELECT 1 FROM public.project_proposals xc WHERE xc.project_id = p.id AND xc.closed_at IS NOT NULL) ' +
    'AND coalesce(p.status, '''') NOT IN (''Em Obra'', ''Em Andamento'') AND (EXISTS (SELECT 1 FROM ' +
    'public.project_proposals xp WHERE xp.project_id = p.id) OR lower(btrim(coalesce(p.status, ''''))) = ''proposta'' ' +
    'OR coalesce(lower(btrim(coalesce(p.status, ''''))) = ANY(' + LStages + '), false) ' +
    'OR (coalesce(p.stage, '''') <> '''' AND coalesce(lower(btrim(p.stage)) = ANY(' + LStages + '), false))))';
end;

function RestrictedViewerSql: string;
begin
  Result := 'coalesce(public.caller_role() IN (''team'', ''member''), false)';
end;

procedure RequireRow(const ATx: IFwkTransaction; const ASql: string; const AParams: TArray<TFwkParam>;
  const ACode, AMessage: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne(ASql, AParams, LRow, ATx) then
    raise ETramoHttp.Create(422, ACode, AMessage);
  LRow.Free;
end;

procedure RequireOwnClient(const ATx: IFwkTransaction; const AId: string);
begin
  RequireRow(ATx, 'SELECT 1 AS x FROM public.clients c WHERE c.id = CAST(:id AS uuid) ' +
    'AND c.office_id = public.get_my_office_id()', [TFwkParam.Create('id', AId)], 'REF-CLIENT',
    Pt('O cliente escolhido n\u00e3o existe mais. Recarregue a lista e tente de novo.'));
end;

procedure RequireOwnCategory(const ATx: IFwkTransaction; const AId: string);
begin
  RequireRow(ATx, 'SELECT 1 AS x FROM public.transaction_categories c WHERE c.id = CAST(:id AS uuid) ' +
    'AND c.office_id = public.get_my_office_id()', [TFwkParam.Create('id', AId)], 'REF-CATEGORY',
    Pt('A categoria escolhida n\u00e3o existe mais. Recarregue a lista e tente de novo.'));
end;

procedure RequireUsableTemplate(const ATx: IFwkTransaction; const AId: string);
begin
  RequireRow(ATx, 'SELECT 1 AS x FROM public.project_templates t WHERE t.id = CAST(:id AS uuid) ' +
    'AND (t.is_system = true OR t.office_id = public.get_my_office_id())', [TFwkParam.Create('id', AId)],
    'REF-TEMPLATE', Pt('O modelo escolhido n\u00e3o existe mais. Recarregue a lista e tente de novo.'));
end;

procedure RequireColumnOfProject(const ATx: IFwkTransaction; const AProjectId, AColumnId: string);
begin
  RequireRow(ATx, 'SELECT 1 AS x FROM public.project_columns c WHERE c.id = CAST(:cid AS uuid) ' +
    'AND c.project_id = CAST(:pid AS uuid) AND c.office_id = public.get_my_office_id()',
    [TFwkParam.Create('cid', AColumnId), TFwkParam.Create('pid', AProjectId)], 'REF-COLUMN',
    Pt('A fase escolhida n\u00e3o pertence a este projeto.'));
end;

{ Insere uma coluna (fase) no projeto e devolve o id. }
function InsertColumn(const ATx: IFwkTransaction; const AProjectId, ATitle: string; const AOrder: Integer): string;
var
  LRow: TFwkRow;
begin
  Result := '';
  if GDb.QueryOne('INSERT INTO public.project_columns (project_id, title, order_index, office_id, user_id) ' +
    'VALUES (CAST(:pid AS uuid), :t, :o, public.get_my_office_id(), auth.uid()) RETURNING CAST(id AS text) AS id',
    [TFwkParam.Create('pid', AProjectId), TFwkParam.Create('t', ATitle), TFwkParam.Create('o', AOrder)], LRow, ATx) then
    try
      Result := VarText(LRow['id']);
    finally
      LRow.Free;
    end;
end;

procedure SetColumnOrder(const ATx: IFwkTransaction; const AColumnId: string; const AOrder: Integer);
begin
  GDb.Execute('UPDATE public.project_columns SET order_index = :o WHERE id = CAST(:id AS uuid) ' +
    'AND office_id = public.get_my_office_id()', [TFwkParam.Create('o', AOrder), TFwkParam.Create('id', AColumnId)], ATx);
end;

function ToIntDef(const AText: string; const ADefault: Integer): Integer;
begin
  Result := StrToIntDef(AText, ADefault);
end;

function ApplyTemplate(const ATx: IFwkTransaction; const AProjectId, ATemplateId: string): Integer;
var
  LTmplCols, LExisting, LTasks: TFwkRowSet;
  LRow, LOne: TFwkRow;
  LColMap, LTaskMap: TDictionary<string, string>;
  LGeralId, LExistingGeralId, LNewId, LTitle: string;
  LBase, LLast, LOrder, LNonGeral, LMaxNonGeral, LOrderOf, I: Integer;
  LIsGeral: Boolean;
begin
  Result := 0;
  { O projeto e do escritorio? Grava o modelo nele (a mesma primeira escrita do front). }
  if GDb.Execute('UPDATE public.projects SET template_id = CAST(:tpl AS uuid) WHERE id = CAST(:id AS uuid) ' +
    'AND office_id = public.get_my_office_id()', [TFwkParam.Create('tpl', ATemplateId), TFwkParam.Create('id', AProjectId)],
    ATx) = 0 then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Projeto n\u00e3o encontrado ou sem permiss\u00e3o'));

  LTmplCols := GDb.Query('SELECT CAST(c.id AS text) AS id, c.title AS title, CAST(c.order_index AS text) AS oi ' +
    'FROM public.project_columns c WHERE c.template_id = CAST(:tpl AS uuid) ORDER BY c.order_index',
    [TFwkParam.Create('tpl', ATemplateId)], ATx);
  LExisting := GDb.Query('SELECT CAST(c.id AS text) AS id, CAST(c.order_index AS text) AS oi, ' +
    'CAST(coalesce(c.is_general, false) AS text) AS g FROM public.project_columns c ' +
    'WHERE c.project_id = CAST(:pid AS uuid)', [TFwkParam.Create('pid', AProjectId)], ATx);
  LColMap := TDictionary<string, string>.Create;
  LTaskMap := TDictionary<string, string>.Create;
  LTasks := nil;
  try
    { A Geral que o projeto ja tem (Proposta Rapida, projeto sem modelo) e as fases dele. As do modelo entram DEPOIS delas. }
    LExistingGeralId := '';
    LNonGeral := 0;
    LMaxNonGeral := 0;
    for LRow in LExisting do
      if SameText(VarText(LRow['g']), 'true') then
      begin
        if LExistingGeralId = '' then
          LExistingGeralId := VarText(LRow['id']);
      end
      else
      begin
        Inc(LNonGeral);
        if ToIntDef(VarText(LRow['oi']), 0) > LMaxNonGeral then
          LMaxNonGeral := ToIntDef(VarText(LRow['oi']), 0);
      end;
    if LNonGeral > 0 then
      LBase := LMaxNonGeral + 1
    else
      LBase := 0;
    LGeralId := LExistingGeralId;

    if LTmplCols.Count = 0 then
    begin
      if LGeralId = '' then
        InsertColumn(ATx, AProjectId, 'Geral', 0);
      Exit;
    end;

    LLast := LBase - 1;
    for I := 0 to LTmplCols.Count - 1 do
    begin
      LRow := LTmplCols[I];
      LTitle := VarText(LRow['title']);
      LIsGeral := SameText(Trim(LTitle), 'geral');
      { Coluna "Geral" no modelo com a Geral ja no projeto: as tarefas dela vao para a existente (o banco ignoraria a copia). }
      if LIsGeral and (LGeralId <> '') then
      begin
        LColMap.AddOrSetValue(VarText(LRow['id']), LGeralId);
        Continue;
      end;
      LOrderOf := ToIntDef(VarText(LRow['oi']), I);
      LOrder := LBase + LOrderOf;
      if LOrder > LLast then
        LLast := LOrder;
      LNewId := InsertColumn(ATx, AProjectId, LTitle, LOrder);
      if LNewId <> '' then
      begin
        LColMap.AddOrSetValue(VarText(LRow['id']), LNewId);
        if LIsGeral then
          LGeralId := LNewId;
      end;
    end;

    { A Geral que ja existia vai para o fim, depois das fases do modelo. }
    if LExistingGeralId <> '' then
      SetColumnOrder(ATx, LExistingGeralId, LLast + 1);

    { Tarefas do modelo, uma a uma para guardar o id novo de cada (os checklists dependem dele). Cada INSERT copia direto do
      modelo (INSERT ... SELECT): descricao nula continua nula, horas estimadas mantem o tipo. }
    LTasks := GDb.Query('SELECT CAST(t.id AS text) AS id, CAST(t.template_column_id AS text) AS tcid ' +
      'FROM public.project_template_tasks t WHERE t.template_column_id IN (SELECT c.id FROM public.project_columns c ' +
      'WHERE c.template_id = CAST(:tpl AS uuid)) ORDER BY t.order_index', [TFwkParam.Create('tpl', ATemplateId)], ATx);
    for LRow in LTasks do
    begin
      if not LColMap.TryGetValue(VarText(LRow['tcid']), LNewId) then
        Continue;
      if GDb.QueryOne('INSERT INTO public.project_tasks (project_id, column_id, office_id, user_id, content, description, ' +
        'priority, status, task_status, completed, order_index, estimated_hours) SELECT CAST(:pid AS uuid), ' +
        'CAST(:col AS uuid), public.get_my_office_id(), auth.uid(), t.content, t.description, ''low'', ''standby'', ' +
        '''standby'', false, t.order_index, t.estimated_hours FROM public.project_template_tasks t ' +
        'WHERE t.id = CAST(:tid AS uuid) RETURNING CAST(id AS text) AS id',
        [TFwkParam.Create('pid', AProjectId), TFwkParam.Create('col', LNewId), TFwkParam.Create('tid', VarText(LRow['id']))],
        LOne, ATx) then
        try
          LTaskMap.AddOrSetValue(VarText(LRow['id']), VarText(LOne['id']));
          Inc(Result);
        finally
          LOne.Free;
        end;
    end;

    { Checklists de cada tarefa, no mesmo padrao. }
    for LRow in LTasks do
      if LTaskMap.TryGetValue(VarText(LRow['id']), LNewId) then
        GDb.Execute('INSERT INTO public.task_checklists (task_id, content, order_index, user_id, office_id, completed) ' +
          'SELECT CAST(:nt AS uuid), k.content, k.order_index, auth.uid(), public.get_my_office_id(), false ' +
          'FROM public.project_template_task_checklists k WHERE k.template_task_id = CAST(:tid AS uuid) ' +
          'ORDER BY k.order_index', [TFwkParam.Create('nt', LNewId), TFwkParam.Create('tid', VarText(LRow['id']))], ATx);

    { A Geral fica no fim, depois de todas as fases: ja existe so muda de posicao; senao e criada ali. }
    LOrder := 0;
    if GDb.QueryOne('SELECT CAST(max(c.order_index) AS text) AS m FROM public.project_columns c ' +
      'WHERE c.project_id = CAST(:pid AS uuid) AND c.is_general = false', [TFwkParam.Create('pid', AProjectId)],
      LOne, ATx) then
      try
        if VarText(LOne['m']) <> '' then
          LOrder := ToIntDef(VarText(LOne['m']), 0) + 1
        else
          LOrder := LLast + 1;
      finally
        LOne.Free;
      end;
    if LGeralId <> '' then
      SetColumnOrder(ATx, LGeralId, LOrder)
    else
      InsertColumn(ATx, AProjectId, 'Geral', LOrder);
  finally
    LTasks.Free;
    LTaskMap.Free;
    LColMap.Free;
    LExisting.Free;
    LTmplCols.Free;
  end;
end;

function CreateProject(const ATx: IFwkTransaction; const ANew: TNewProject): TJSONValue;
var
  LProject: TJSONValue;
  LId, LStatus, LBudget: string;
begin
  RequireOwnClient(ATx, ANew.ClientId);
  if ANew.CategoryId <> '' then
    RequireOwnCategory(ATx, ANew.CategoryId);
  if ANew.TemplateId <> '' then
    RequireUsableTemplate(ATx, ANew.TemplateId);

  LStatus := ANew.Status;
  if LStatus = '' then
    LStatus := 'Em Andamento';
  LBudget := ANew.Budget;
  if LBudget = '' then
    LBudget := '0';

  { A funcao do banco confere o papel (owner/admin/manager) e o modelo; o progresso nasce vazio e o banco calcula depois. }
  LProject := QueryJson(ATx,
    'SELECT CAST(public.create_project_complete(CAST(:title AS text), CAST(:cli AS uuid), ' +
    'CAST(NULLIF(:cat, '''') AS uuid), auth.uid(), public.get_my_office_id(), CAST(NULL AS uuid), CAST(:status AS text), ' +
    'CAST(NULL AS integer), CAST(:budget AS numeric), CAST(NULLIF(:obs, '''') AS text)) AS text) AS j',
    [TFwkParam.Create('title', ANew.Title), TFwkParam.Create('cli', ANew.ClientId), TFwkParam.Create('cat', ANew.CategoryId),
     TFwkParam.Create('status', LStatus), TFwkParam.Create('budget', LBudget), TFwkParam.Create('obs', ANew.Obs)]);
  try
    if not (LProject is TJSONObject) then
      raise ETramoHttp.Create(500, 'INTERNAL', Pt('Erro interno'));
    LId := TJSONObject(LProject).GetValue<string>('id', '');
  finally
    LProject.Free;
  end;
  if not IsUuid(LId) then
    raise ETramoHttp.Create(500, 'INTERNAL', Pt('Erro interno'));

  if ANew.StartDate <> '' then
    GDb.Execute('UPDATE public.projects SET start_date = timezone(CAST(:tz AS text), CAST(:sd AS timestamp)) ' +
      'WHERE id = CAST(:id AS uuid) AND office_id = public.get_my_office_id()',
      [TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo')), TFwkParam.Create('sd', ANew.StartDate),
       TFwkParam.Create('id', LId)], ATx);

  { Margem esperada pelo modo do escritorio (geral, por modelo ou por categoria); so grava se houver valor. }
  GDb.Execute('UPDATE public.projects p SET expected_margin = m.v FROM (SELECT CASE ' +
    'WHEN o.margin_mode = ''template'' AND CAST(:tpl AS text) <> '''' THEN (SELECT CASE WHEN coalesce(t.is_system, false) THEN ' +
    '(SELECT om.expected_margin FROM public.office_template_margins om WHERE om.office_id = o.id AND om.template_id = t.id) ELSE t.expected_margin END FROM ' +
    'public.project_templates t WHERE t.id = CAST(NULLIF(:tpl, '''') AS uuid)) ' +
    'WHEN o.margin_mode = ''categoria'' AND CAST(:cat AS text) <> '''' THEN (SELECT c.expected_margin FROM ' +
    'public.transaction_categories c WHERE c.id = CAST(NULLIF(:cat, '''') AS uuid)) ' +
    'ELSE o.default_expected_margin END AS v FROM public.offices o WHERE o.id = public.get_my_office_id()) m ' +
    'WHERE p.id = CAST(:id AS uuid) AND m.v IS NOT NULL',
    [TFwkParam.Create('tpl', ANew.TemplateId), TFwkParam.Create('cat', ANew.CategoryId), TFwkParam.Create('id', LId)], ATx);

  { A coluna Geral nasce sozinha (gatilho trg_projects_create_general); com modelo, as fases entram antes dela. }
  if ANew.TemplateId <> '' then
    ApplyTemplate(ATx, LId, ANew.TemplateId);

  Result := QueryJson(ATx, 'SELECT CAST(to_jsonb(p) AS text) AS j FROM public.projects p WHERE p.id = CAST(:id AS uuid)',
    [TFwkParam.Create('id', LId)]);
end;

{ Cria a subcategoria sob AParent (herda tipo, icone e cor; ordem = proxima do tipo) e devolve o id ('' se o pai nao e do
  escritorio). AUpper grava o nome em MAIUSCULAS pelo banco, que cuida dos acentos. }
function AddSubcategory(const ATx: IFwkTransaction; const AName, AParent: string; const AUpper: Boolean): string;
var
  LNew: TFwkRow;
  LUp: string;
begin
  Result := '';
  if AUpper then
    LUp := 'true'
  else
    LUp := 'false';
  if GDb.QueryOne('INSERT INTO public.transaction_categories (user_id, office_id, name, tipo, icone, cor, ordem, parent_id) ' +
    'SELECT auth.uid(), pc.office_id, CASE WHEN CAST(:u AS text) = ''true'' THEN upper(CAST(:n AS text)) ELSE CAST(:n AS text) END, ' +
    'pc.tipo, pc.icone, pc.cor, coalesce((SELECT max(z.ordem) + 1 FROM public.transaction_categories z ' +
    'WHERE z.office_id = pc.office_id AND z.tipo = pc.tipo), 0), pc.id FROM public.transaction_categories pc ' +
    'WHERE pc.id = CAST(:p AS uuid) AND pc.office_id = public.get_my_office_id() RETURNING CAST(id AS text) AS id',
    [TFwkParam.Create('u', LUp), TFwkParam.Create('n', AName), TFwkParam.Create('p', AParent)], LNew, ATx) then
    try
      Result := VarText(LNew['id']);
    finally
      LNew.Free;
    end;
end;

procedure SyncFinancialCategories(const AUserId, AClientId, ACategoryId, ATitle: string);
begin
  try
    RunAsUser(GDb, AUserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LClientName, LSubId: string;
      begin
        if not GDb.QueryOne('SELECT c.name AS name FROM public.clients c WHERE c.id = CAST(:id AS uuid)',
          [TFwkParam.Create('id', AClientId)], LRow, ATx) then
          Exit;
        try
          LClientName := VarText(LRow['name']);
        finally
          LRow.Free;
        end;

        { 1) <categoria> / <nome do cliente> }
        if GDb.QueryOne('SELECT CAST(s.id AS text) AS id FROM public.transaction_categories s WHERE ' +
          's.office_id = public.get_my_office_id() AND s.parent_id = CAST(:p AS uuid) ' +
          'AND lower(btrim(s.name)) = lower(btrim(CAST(:n AS text))) LIMIT 1',
          [TFwkParam.Create('p', ACategoryId), TFwkParam.Create('n', LClientName)], LRow, ATx) then
          try
            LSubId := VarText(LRow['id']);
          finally
            LRow.Free;
          end
        else
          LSubId := AddSubcategory(ATx, LClientName, ACategoryId, False);
        if LSubId = '' then
          Exit;

        { 2) <categoria> / <cliente> / <TITULO DO PROJETO> }
        if GDb.QueryOne('SELECT 1 AS x FROM public.transaction_categories s WHERE s.office_id = public.get_my_office_id() ' +
          'AND s.parent_id = CAST(:p AS uuid) AND upper(s.name) = upper(CAST(:n AS text))',
          [TFwkParam.Create('p', LSubId), TFwkParam.Create('n', ATitle)], LRow, ATx) then
          LRow.Free
        else
          AddSubcategory(ATx, ATitle, LSubId, True);
      end);
  except
    on E: Exception do
      if Assigned(GLog) then
        GLog.Error('Aviso: nao foi possivel sincronizar as categorias financeiras do projeto: ' + E.Message);
  end;
end;

end.
