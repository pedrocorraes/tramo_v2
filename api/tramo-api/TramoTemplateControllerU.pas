unit TramoTemplateControllerU;

// Modelos de PROJETO (fases, tarefas e checklists), modelos de OBRA (etapas) e a ordem dos modelos: projectTemplateService,
// constructionTemplateService e templateOrderService do front, mais o que o editor de modelos fazia direto no banco.
//
// O front de hoje grava um modelo em varias idas (o modelo, depois cada fase, cada tarefa, o checklist) e duplica um modelo com
// ~100 chamadas sem transacao; a API faz cada gesto numa transacao so: salvar a estrutura (nome, descricao e as fases na ordem),
// salvar uma tarefa com o checklist, mover tarefas em lote e duplicar o modelo inteiro (agora COM a descricao e as horas
// estimadas das tarefas, que a copia do front perdia).
//
// QUEM PODE O QUE. O banco impoe: modelo de SISTEMA so leitura (policies), fase de modelo so manager+ e nunca chamada "Geral"
// (CHECK project_columns_modelo_sem_geral), modelo em uso por projeto nao se apaga (FK). O banco NAO impoe e a tela sim: gravar o
// modelo, as tarefas e os checklists, ocultar modelo e a ordem (as rotas /projects/templates e o editor de obra sao manager+).
// Isso e a regra rlTemplatesWrite do servidor. Ler vale para todos os papeis (o modal de novo projeto lista os modelos).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/project-templates')]
  TProjectTemplatesController = class(TTramoController)
  public
    // GET -> modelos ativos que o escritorio nao escondeu, por nome (modal de novo projeto, aplicar modelo).
    // GET ?manage=1 -> tela de Modelos: todos (sistema primeiro, depois por nome), nao ocultos, com real_columns (titulos das fases).
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListTemplates;

    // POST { name, description? } -> 201 o modelo do escritorio (nunca de sistema)
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateTemplate;

    // GET ?ids=a,b,... (ate 500) -> mapa id -> nome, INCLUSIVE de modelo oculto (grafico "por modelo" das Metricas)
    [MVCPath('/names')]
    [MVCHTTPMethod([httpGET])]
    procedure Names;

    // GET -> [{ template_id, name, hidden_at }] modelos que o escritorio ocultou, mais recentes primeiro
    [MVCPath('/hidden')]
    [MVCHTTPMethod([httpGET])]
    procedure HiddenList;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetTemplate;

    // PATCH { name?, description? } -> 403 se for modelo de sistema
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateTemplate;

    // DELETE -> 409 TEMPLATE-IN-USE se algum projeto usa o modelo; 403 se for de sistema
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTemplate;

    // POST { name } -> 201 a copia (fases, tarefas com descricao e horas, checklists), numa transacao so. Pode copiar modelo de sistema.
    [MVCPath('/($id)/duplicate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Duplicate;

    // PUT -> oculta o modelo para o escritorio (idempotente) \u00b7 DELETE -> restaura
    [MVCPath('/($id)/hidden')]
    [MVCHTTPMethod([httpPUT])]
    procedure Hide;

    [MVCPath('/($id)/hidden')]
    [MVCHTTPMethod([httpDELETE])]
    procedure Unhide;

    // GET -> { template, columns: [{ id, title, order_index, tasks: [{ ..., checklist_count }] }] } (o que o editor carrega)
    [MVCPath('/($id)/structure')]
    [MVCHTTPMethod([httpGET])]
    procedure GetStructure;

    // PUT { name, description?, columns: [{ id?, title }] } -> a estrutura gravada. Atualiza nome e descricao, a ordem e o titulo das
    // fases que ja existem (pelo id), cria as sem id, tudo ou nada. NAO apaga fase que ficou de fora (apagar e DELETE explicito).
    [MVCPath('/($id)/structure')]
    [MVCHTTPMethod([httpPUT])]
    procedure SaveStructure;

    // POST { title } -> 201 a fase, no fim da lista
    [MVCPath('/($id)/columns')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddColumn;

    // GET -> { count } fases do modelo (resumo do Fechar Contrato)
    [MVCPath('/($id)/phase-count')]
    [MVCHTTPMethod([httpGET])]
    procedure PhaseCount;
  end;

  [MVCPath('/api/v1/project-template-columns')]
  TProjectTemplateColumnsController = class(TTramoController)
  public
    // DELETE -> apaga a fase do modelo e as tarefas dela
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveColumn;

    // POST { content, description?, estimated_hours?, checklist?: [texto ou { content }] } -> 201 a tarefa, no fim da fase
    [MVCPath('/($id)/tasks')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddTask;
  end;

  [MVCPath('/api/v1/project-template-tasks')]
  TProjectTemplateTasksController = class(TTramoController)
  public
    // POST { updates: [{ id, order_index, template_column_id? }] } -> { updated }: reordena e move entre fases do MESMO modelo, tudo ou nada
    [MVCPath('/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure Reorder;

    // PATCH { content?, description?, estimated_hours?, order_index?, template_column_id?, checklist?: [...] }
    // Com checklist, os itens sao SUBSTITUIDOS na mesma transacao.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateTask;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTask;

    [MVCPath('/($id)/checklist')]
    [MVCHTTPMethod([httpGET])]
    procedure GetChecklist;

    // PUT { items: [texto ou { content }] } -> substitui o checklist da tarefa (a ordem e a da lista)
    [MVCPath('/($id)/checklist')]
    [MVCHTTPMethod([httpPUT])]
    procedure PutChecklist;
  end;

  [MVCPath('/api/v1/construction-templates')]
  TConstructionTemplatesController = class(TTramoController)
  public
    // GET -> modelos de obra do escritorio, mais novos primeiro
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListTemplates;

    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateTemplate;

    // GET -> o modelo com as etapas (stages) por order_index
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetTemplate;

    // PATCH { name?, description? }
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateTemplate;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTemplate;

    // POST -> { id | null }: a copia padrao do roteiro do sistema para o escritorio (Bloco 53, funcao
    //   ensure_office_construction_template): o banco decide (a gestao, com os roteiros no plano, uma vez so)
    [MVCPath('/ensure-default')]
    [MVCHTTPMethod([httpPOST])]
    procedure EnsureDefault;

    // POST { name } -> { id }: duplica o roteiro (tambem a copia padrao), com as etapas (funcao duplicate_construction_template)
    [MVCPath('/($id)/duplicate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Duplicate;

    // PUT { stages: [{ id?, name, order_index?, concluido_quando?, vale_para? }] } -> grava as etapas numa transacao e devolve
    //   as gravadas: as que tem id do roteiro mudam, as outras entram, as que nao vieram saem (Bloco 53 do v1)
    [MVCPath('/($id)/stages')]
    [MVCHTTPMethod([httpPUT])]
    procedure PutStages;
  end;

  [MVCPath('/api/v1/template-order')]
  TTemplateOrderController = class(TTramoController)
  public
    // GET -> { template_id: display_order } do escritorio
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure GetOrder;

    // PUT { orders: [{ template_id, display_order }] } -> { saved }: grava a ordem de todos de uma vez (ate 500)
    [MVCPath]
    [MVCHTTPMethod([httpPUT])]
    procedure PutOrder;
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
  MAX_ITEMS = 100;     // itens de um checklist
  MAX_BATCH = 500;     // linhas de um lote (ordem, reordenar)

  // O modelo como o editor o recebe: o modelo + as fases + as tarefas de cada fase (com quantos itens de checklist tem)
  SQL_STRUCTURE =
    'SELECT CAST(jsonb_build_object(''template'', to_jsonb(t), ''columns'', coalesce((SELECT jsonb_agg(jsonb_build_object(' +
    '''id'', c.id, ''title'', c.title, ''order_index'', c.order_index, ''tasks'', coalesce((SELECT jsonb_agg(to_jsonb(k) || ' +
    'jsonb_build_object(''checklist_count'', (SELECT count(*) FROM public.project_template_task_checklists l WHERE l.template_task_id = k.id)) ' +
    'ORDER BY k.order_index, k.id) FROM public.project_template_tasks k WHERE k.template_column_id = c.id), jsonb_build_array())) ' +
    'ORDER BY c.order_index, c.id) FROM public.project_columns c WHERE c.template_id = t.id), jsonb_build_array())) AS text) AS j ' +
    'FROM public.project_templates t WHERE t.id = CAST(:id AS uuid)';

  TEMPLATE_TASK_JSON =
    'CAST(to_jsonb(k) || jsonb_build_object(''checklist_count'', (SELECT count(*) FROM public.project_template_task_checklists l ' +
    'WHERE l.template_task_id = k.id)) AS text) AS j';

// ---------- ajudantes ----------

function Param(const AName, AValue: string): TFwkParam;
begin
  Result := TFwkParam.Create(AName, AValue);
end;

// Nome reservado da fase Geral do projeto (sem diferenca de caixa, acento e espacos): o banco recusaria com um CHECK sem texto.
function IsReservedGeneral(const ATitle: string): Boolean;
var
  LText: string;
begin
  LText := LowerCase(Trim(ATitle));
  LText := StringReplace(LText, #$00E1, 'a', [rfReplaceAll]);
  LText := StringReplace(LText, #$00E0, 'a', [rfReplaceAll]);
  LText := StringReplace(LText, #$00E2, 'a', [rfReplaceAll]);
  LText := StringReplace(LText, #$00E3, 'a', [rfReplaceAll]);
  LText := StringReplace(LText, #$00E9, 'e', [rfReplaceAll]);
  LText := StringReplace(LText, #$00EA, 'e', [rfReplaceAll]);
  LText := StringReplace(LText, #$00ED, 'i', [rfReplaceAll]);
  LText := StringReplace(LText, #$00F3, 'o', [rfReplaceAll]);
  LText := StringReplace(LText, #$00F4, 'o', [rfReplaceAll]);
  LText := StringReplace(LText, #$00F5, 'o', [rfReplaceAll]);
  LText := StringReplace(LText, #$00FA, 'u', [rfReplaceAll]);
  while Pos('  ', LText) > 0 do
    LText := StringReplace(LText, '  ', ' ', [rfReplaceAll]);
  Result := LText = 'geral';
end;

// Titulo de fase do corpo: obrigatorio, aparado, ate 120 caracteres e nunca "Geral".
function ColumnTitle(const AValue: string): string;
begin
  Result := Trim(AValue);
  if (Result = '') or (Length(Result) > 120) then
    raise ETramoHttp.Create(400, 'VAL-TITLE', Pt('O t\u00edtulo da fase \u00e9 obrigat\u00f3rio (at\u00e9 120 caracteres)'));
  if IsReservedGeneral(Result) then
    raise ETramoHttp.Create(422, 'VAL-RESERVED', Pt('Esse nome \u00e9 reservado para a fase Geral do projeto'));
end;

// Lista de ids da URL (separados por virgula), validada. Vazio = ''.
function UrlIds(const AController: TTramoController; const AText: string; const AMax: Integer): string;
var
  LItem: string;
  LCount: Integer;
begin
  Result := StringReplace(Trim(AText), ' ', '', [rfReplaceAll]);
  LCount := 0;
  if Result <> '' then
    for LItem in Result.Split([',']) do
    begin
      Inc(LCount);
      if not IsUuid(LItem) then
        raise ETramoHttp.Create(400, 'VAL-ID', Pt('ids deve ser uma lista de identificadores'));
    end;
  if LCount > AMax then
    raise ETramoHttp.Create(400, 'VAL-SIZE', Format(Pt('ids aceita at\u00e9 %d identificadores'), [AMax]));
end;

// O modelo do escritorio existe e pode ser alterado: 404 se nao e visivel, 403 se e de sistema.
procedure RequireOwnTemplate(const ATx: IFwkTransaction; const AId: string);
var
  LRow: TFwkRow;
  LSystem, LOffice: string;
begin
  if not GDb.QueryOne('SELECT CAST(coalesce(t.is_system, false) AS text) AS s, coalesce(CAST(t.office_id AS text), '''') AS o ' +
    'FROM public.project_templates t WHERE t.id = CAST(:id AS uuid)', [Param('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Modelo n\u00e3o encontrado'));
  try
    LSystem := VarText(LRow['s']);
    LOffice := VarText(LRow['o']);
  finally
    LRow.Free;
  end;
  if SameText(LSystem, 'true') or (LOffice = '') then
    raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Este modelo n\u00e3o pode ser alterado (modelo de sistema).'));
end;

// A fase pertence a um modelo do escritorio: 404 se nao e visivel, 403 se e de modelo de sistema. Devolve o id do modelo.
function RequireOwnColumn(const ATx: IFwkTransaction; const AId: string): string;
var
  LRow: TFwkRow;
  LOffice: string;
begin
  if not GDb.QueryOne('SELECT CAST(c.template_id AS text) AS t, coalesce(CAST(c.office_id AS text), '''') AS o FROM public.project_columns c ' +
    'WHERE c.id = CAST(:id AS uuid) AND c.template_id IS NOT NULL', [Param('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Fase do modelo n\u00e3o encontrada'));
  try
    Result := VarText(LRow['t']);
    LOffice := VarText(LRow['o']);
  finally
    LRow.Free;
  end;
  if LOffice = '' then
    raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Este modelo n\u00e3o pode ser alterado (modelo de sistema).'));
end;

// A tarefa do modelo pertence a um modelo do escritorio. Devolve o id da fase e o do modelo.
procedure RequireOwnTask(const ATx: IFwkTransaction; const AId: string; out AColumnId, ATemplateId: string);
var
  LRow: TFwkRow;
  LOffice: string;
begin
  if not GDb.QueryOne('SELECT CAST(k.template_column_id AS text) AS c, CAST(c.template_id AS text) AS t, ' +
    'coalesce(CAST(c.office_id AS text), '''') AS o FROM public.project_template_tasks k JOIN public.project_columns c ' +
    'ON c.id = k.template_column_id WHERE k.id = CAST(:id AS uuid)', [Param('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Tarefa do modelo n\u00e3o encontrada'));
  try
    AColumnId := VarText(LRow['c']);
    ATemplateId := VarText(LRow['t']);
    LOffice := VarText(LRow['o']);
  finally
    LRow.Free;
  end;
  if LOffice = '' then
    raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Este modelo n\u00e3o pode ser alterado (modelo de sistema).'));
end;

// Itens de checklist do corpo (lista de textos ou de objetos com content), como texto JSON de uma lista de textos.
// Campo ausente = '' (nao mexe); lista vazia = '[]' (limpa).
function ChecklistJson(const AValue: TJSONValue): string;
var
  LItem: TJSONValue;
  LText: string;
  LList: TJSONArray;
begin
  Result := '';
  if (AValue = nil) or (AValue is TJSONNull) then
    Exit;
  if not (AValue is TJSONArray) then
    raise ETramoHttp.Create(400, 'VAL-CHECKLIST', Pt('checklist deve ser uma lista'));
  if TJSONArray(AValue).Count > MAX_ITEMS then
    raise ETramoHttp.Create(400, 'VAL-SIZE', Format(Pt('O checklist aceita at\u00e9 %d itens'), [MAX_ITEMS]));
  LList := TJSONArray.Create;
  try
    for LItem in TJSONArray(AValue) do
    begin
      if LItem is TJSONString then
        LText := Trim(TJSONString(LItem).Value)
      else if LItem is TJSONObject then
        LText := Trim(JsonStr(TJSONObject(LItem), 'content'))
      else
        LText := '';
      if (LText = '') or (Length(LText) > 500) then
        raise ETramoHttp.Create(400, 'VAL-CHECKLIST', Pt('Cada item do checklist precisa ter texto (at\u00e9 500 caracteres)'));
      LList.Add(LText);
    end;
    Result := LList.ToJSON;
  finally
    LList.Free;
  end;
end;

// Troca o checklist da tarefa do modelo pelos itens (texto JSON de uma lista de textos). Dentro de RunAsUser.
procedure ReplaceChecklist(const ATx: IFwkTransaction; const ATaskId, AItemsJson: string);
begin
  GDb.Execute('DELETE FROM public.project_template_task_checklists WHERE template_task_id = CAST(:t AS uuid)', [Param('t', ATaskId)], ATx);
  if AItemsJson <> '[]' then
    GDb.Execute('INSERT INTO public.project_template_task_checklists (template_task_id, content, order_index) ' +
      'SELECT CAST(:t AS uuid), e.value, e.ordinality - 1 FROM jsonb_array_elements_text(CAST(:items AS jsonb)) ' +
      'WITH ORDINALITY AS e(value, ordinality)', [Param('t', ATaskId), Param('items', AItemsJson)], ATx);
end;

// Horas estimadas do corpo: numero >= 0 ou nulo. Devolve o texto ('' = nulo). Ausente = False.
function HoursText(const ABody: TJSONObject; out AText: string): Boolean;
var
  LValue: TJSONValue;
  LNumber: Double;
begin
  AText := '';
  LValue := ABody.GetValue('estimated_hours');
  Result := LValue <> nil;
  if (LValue = nil) or (LValue is TJSONNull) then
    Exit;
  if not (LValue is TJSONNumber) then
    raise ETramoHttp.Create(400, 'VAL-HOURS', Pt('estimated_hours deve ser um n\u00famero'));
  LNumber := TJSONNumber(LValue).AsDouble;
  if (LNumber < 0) or (LNumber > 10000) then
    raise ETramoHttp.Create(400, 'VAL-HOURS', Pt('estimated_hours deve ficar entre 0 e 10000'));
  AText := TJSONNumber(LValue).ToString;
end;

// "(CAST('novo' AS uuid), CAST('antigo' AS uuid)), ..." para os ids lidos do banco, com ids novos gerados aqui.
function PairList(const AOld: TArray<string>): string;
var
  LOld: string;
begin
  Result := '';
  for LOld in AOld do
  begin
    if Result <> '' then
      Result := Result + ', ';
    Result := Result + '(CAST(''' + NewUuid + ''' AS uuid), CAST(''' + LOld + ''' AS uuid))';
  end;
end;

// ---------- modelos de projeto ----------

procedure TProjectTemplatesController.ListTemplates;
var
  LCaller: TTramoCaller;
  LManage: Boolean;
begin
  try
    LCaller := Authenticate;
    LManage := Context.Request.QueryStringParam('manage') = '1';
    if LManage then
      // Tela de Modelos: tudo que a RLS mostra (sistema e do escritorio), menos os ocultos, com os titulos das fases
      RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
        'SELECT t.*, coalesce((SELECT jsonb_agg(c.title ORDER BY c.order_index, c.id) FROM public.project_columns c ' +
        'WHERE c.template_id = t.id), jsonb_build_array()) AS real_columns FROM public.project_templates t WHERE NOT EXISTS ' +
        '(SELECT 1 FROM public.office_hidden_templates h WHERE h.office_id = ' + MY_OFFICE + ' AND h.template_id = t.id)',
        'x.is_system DESC NULLS LAST, x.name'), nil))
    else
      // Modelos de sistema que o escritorio escondeu nao aparecem nos modais de aplicar modelo
      RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
        'SELECT t.* FROM public.project_templates t WHERE t.is_active = true AND NOT EXISTS (SELECT 1 FROM ' +
        'public.office_hidden_templates h WHERE h.office_id = ' + MY_OFFICE + ' AND h.template_id = t.id)',
        'x.name'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplatesController.CreateTemplate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LName, LColumns, LValues: string;
  LParams: TArray<TFwkParam>;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LName := Trim(JsonStr(LBody, 'name'));
    if (LName = '') or (Length(LName) > 200) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome do modelo \u00e9 obrigat\u00f3rio (at\u00e9 200 caracteres)'));
    TrimRequired(LBody, 'name', 200);
    // lista branca: office_id, user_id e is_system no corpo dao 400 (o escritorio e o autor sao os do token; modelo de sistema ninguem cria)
    BuildInsert(LBody, [PF('name', pkText), PF('description', pkText)], LColumns, LValues, LParams);
    RenderCreated(JsonAsUser(LCaller.UserId, rlTemplatesWrite,
      'INSERT INTO public.project_templates AS t (' + LColumns + ', user_id, office_id, is_system) VALUES (' + LValues + ', auth.uid(), ' + MY_OFFICE +
      ', false) RETURNING CAST(to_jsonb(t) AS text) AS j', LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectTemplatesController.Names;
var
  LCaller: TTramoCaller;
  LIds: string;
begin
  try
    LCaller := Authenticate;
    LIds := UrlIds(Self, Context.Request.QueryStringParam('ids'), 500);
    if LIds = '' then
    begin
      RenderOk(TJSONObject.Create);
      Exit;
    end;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_object_agg(CAST(t.id AS text), t.name), jsonb_build_object()) AS text) AS j FROM public.project_templates t ' +
      'WHERE t.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))', [Param('ids', LIds)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplatesController.HiddenList;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT h.template_id, coalesce(pt.name, ''Template removido'') AS name, h.hidden_at FROM public.office_hidden_templates h ' +
      'LEFT JOIN public.project_templates pt ON pt.id = h.template_id WHERE h.office_id = ' + MY_OFFICE, 'x.hidden_at DESC'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplatesController.GetTemplate;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(t) AS text) AS j FROM public.project_templates t WHERE t.id = CAST(:id AS uuid)', [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplatesController.UpdateTemplate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet, LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    if LBody.GetValue('name') <> nil then
      TrimRequired(LBody, 'name', 200);
    LSet := BuildPatch(LBody, [PF('name', pkText), PF('description', pkText)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := Param('id', LId);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTemplate(ATx, LId);
        LResult := QueryJson(ATx, 'UPDATE public.project_templates AS t SET ' + LSet + ' WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE +
          ' RETURNING CAST(to_jsonb(t) AS text) AS j', LParams);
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

procedure TProjectTemplatesController.RemoveTemplate;
var
  LCaller: TTramoCaller;
  LId: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTemplate(ATx, LId);
        // fases, tarefas e checklists saem junto (cascata); o que impede e projeto usando o modelo (FK, 23503)
        if GDb.Execute('DELETE FROM public.project_templates WHERE id = CAST(:id AS uuid) AND office_id = ' + MY_OFFICE + ' AND NOT coalesce(is_system, false)',
          [Param('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para excluir este modelo.'));
      end);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      if PgSqlState(E) = '23503' then
        RenderFail(409, 'TEMPLATE-IN-USE', Pt('Este modelo est\u00e1 em uso por projetos e n\u00e3o pode ser exclu\u00eddo.'))
      else
        RenderException(E);
  end;
end;

procedure TProjectTemplatesController.Duplicate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LName: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LName := Trim(JsonStr(LBody, 'name'));
    if (LName = '') or (Length(LName) > 200) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome da c\u00f3pia \u00e9 obrigat\u00f3rio (at\u00e9 200 caracteres)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRows: TFwkRowSet;
        LItem: TFwkRow;
        LCols, LTasks: TArray<string>;
        LColPairs, LTaskPairs, LNewId: string;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        // a origem pode ser de sistema ou do escritorio (a RLS so mostra essas); a copia e sempre do escritorio e nunca de sistema
        LResult := QueryJson(ATx, 'INSERT INTO public.project_templates AS t (name, description, user_id, office_id, is_system) SELECT :n, o.description, ' +
          'auth.uid(), ' + MY_OFFICE + ', false FROM public.project_templates o WHERE o.id = CAST(:id AS uuid) RETURNING CAST(to_jsonb(t) AS text) AS j',
          [Param('n', LName), Param('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Modelo n\u00e3o encontrado'));
        LNewId := JsonStr(TJSONObject(LResult), 'id');

        SetLength(LCols, 0);
        LRows := GDb.Query('SELECT CAST(c.id AS text) AS id FROM public.project_columns c WHERE c.template_id = CAST(:id AS uuid) ORDER BY c.order_index, c.id',
          [Param('id', LId)], ATx);
        try
          for LItem in LRows do
          begin
            SetLength(LCols, Length(LCols) + 1);
            LCols[High(LCols)] := VarText(LItem['id']);
          end;
        finally
          LRows.Free;
        end;
        if Length(LCols) = 0 then
          Exit;
        // ids novos gerados aqui e ligados aos antigos por uma lista de pares: fases, tarefas e checklists em 3 comandos
        LColPairs := PairList(LCols);
        GDb.Execute('INSERT INTO public.project_columns (id, template_id, title, order_index, user_id, office_id) SELECT m.new_id, CAST(:nt AS uuid), c.title, ' +
          'c.order_index, auth.uid(), ' + MY_OFFICE + ' FROM (VALUES ' + LColPairs + ') AS m(new_id, old_id) JOIN public.project_columns c ON c.id = m.old_id',
          [Param('nt', LNewId)], ATx);

        SetLength(LTasks, 0);
        LRows := GDb.Query('SELECT CAST(k.id AS text) AS id FROM public.project_template_tasks k JOIN public.project_columns c ON c.id = k.template_column_id ' +
          'WHERE c.template_id = CAST(:id AS uuid) ORDER BY c.order_index, k.order_index, k.id', [Param('id', LId)], ATx);
        try
          for LItem in LRows do
          begin
            SetLength(LTasks, Length(LTasks) + 1);
            LTasks[High(LTasks)] := VarText(LItem['id']);
          end;
        finally
          LRows.Free;
        end;
        if Length(LTasks) = 0 then
          Exit;
        LTaskPairs := PairList(LTasks);
        GDb.Execute('INSERT INTO public.project_template_tasks (id, template_column_id, content, order_index, description, estimated_hours) SELECT mt.new_id, ' +
          'mc.new_id, k.content, k.order_index, k.description, k.estimated_hours FROM (VALUES ' + LTaskPairs + ') AS mt(new_id, old_id) ' +
          'JOIN public.project_template_tasks k ON k.id = mt.old_id JOIN (VALUES ' + LColPairs + ') AS mc(new_id, old_id) ON mc.old_id = k.template_column_id', nil, ATx);
        GDb.Execute('INSERT INTO public.project_template_task_checklists (template_task_id, content, order_index) SELECT mt.new_id, l.content, l.order_index ' +
          'FROM (VALUES ' + LTaskPairs + ') AS mt(new_id, old_id) JOIN public.project_template_task_checklists l ON l.template_task_id = mt.old_id', nil, ATx);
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

procedure TProjectTemplatesController.Hide;
var
  LCaller: TTramoCaller;
  LId: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        if not GDb.QueryOne('SELECT 1 AS x FROM public.project_templates t WHERE t.id = CAST(:id AS uuid)', [Param('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Modelo n\u00e3o encontrado'));
        LRow.Free;
        // UNIQUE (escritorio, modelo): ocultar duas vezes (clique duplo) nao e erro
        GDb.Execute('INSERT INTO public.office_hidden_templates (office_id, template_id, hidden_by) VALUES (' + MY_OFFICE + ', CAST(:id AS uuid), auth.uid()) ' +
          'ON CONFLICT (office_id, template_id) DO UPDATE SET hidden_by = EXCLUDED.hidden_by', [Param('id', LId)], ATx);
      end);
    RenderOk(TJSONObject.Create.AddPair('hidden', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplatesController.Unhide;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    ExecAsUser(LCaller.UserId, rlTemplatesWrite, 'DELETE FROM public.office_hidden_templates WHERE office_id = ' + MY_OFFICE +
      ' AND template_id = CAST(:id AS uuid)', [Param('id', PathUuid('id'))]);
    RenderOk(TJSONObject.Create.AddPair('hidden', TJSONBool.Create(False)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplatesController.GetStructure;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, SQL_STRUCTURE, [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplatesController.SaveStructure;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LName: string;
  LColumns: TJSONValue;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LName := Trim(JsonStr(LBody, 'name'));
    if (LName = '') or (Length(LName) > 200) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome do modelo \u00e9 obrigat\u00f3rio (at\u00e9 200 caracteres)'));
    LColumns := LBody.GetValue('columns');
    if not (LColumns is TJSONArray) or (TJSONArray(LColumns).Count = 0) or (TJSONArray(LColumns).Count > 100) then
      raise ETramoHttp.Create(400, 'VAL-COLUMNS', Pt('Mantenha de 1 a 100 fases no modelo'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LItem: TJSONValue;
        LCol: TJSONObject;
        LColId, LTitle: string;
        LIndex: Integer;
        LRow: TFwkRow;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTemplate(ATx, LId);
        GDb.Execute('UPDATE public.project_templates SET name = :n, description = :d WHERE id = CAST(:id AS uuid) AND office_id = ' + MY_OFFICE,
          [Param('n', LName), Param('d', Trim(JsonStr(LBody, 'description'))), Param('id', LId)], ATx);
        LIndex := 0;
        for LItem in TJSONArray(LColumns) do
        begin
          if not (LItem is TJSONObject) then
            raise ETramoHttp.Create(400, 'VAL-COLUMNS', Pt('Cada fase precisa ser um objeto com t\u00edtulo'));
          LCol := TJSONObject(LItem);
          LTitle := ColumnTitle(JsonStr(LCol, 'title'));
          LColId := LowerCase(Trim(JsonStr(LCol, 'id')));
          // id que nao e uuid (provisorio da tela, "temp-...") = fase nova
          if IsUuid(LColId) then
          begin
            if not GDb.QueryOne('UPDATE public.project_columns SET title = :t, order_index = CAST(:i AS integer) WHERE id = CAST(:id AS uuid) ' +
              'AND template_id = CAST(:tid AS uuid) AND office_id = ' + MY_OFFICE + ' RETURNING 1 AS x',
              [Param('t', LTitle), Param('i', IntToStr(LIndex)), Param('id', LColId), Param('tid', LId)], LRow, ATx) then
              raise ETramoHttp.Create(422, 'REF-COLUMN', Pt('Uma das fases n\u00e3o \u00e9 deste modelo.'));
            LRow.Free;
          end
          else
            GDb.Execute('INSERT INTO public.project_columns (template_id, title, order_index, user_id, office_id) VALUES (CAST(:tid AS uuid), :t, ' +
              'CAST(:i AS integer), auth.uid(), ' + MY_OFFICE + ')', [Param('tid', LId), Param('t', LTitle), Param('i', IntToStr(LIndex))], ATx);
          Inc(LIndex);
        end;
        LResult := QueryJson(ATx, SQL_STRUCTURE, [Param('id', LId)]);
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

procedure TProjectTemplatesController.AddColumn;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LTitle: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LTitle := ColumnTitle(JsonStr(LBody, 'title'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTemplate(ATx, LId);
        LResult := QueryJson(ATx, 'INSERT INTO public.project_columns AS c (template_id, title, order_index, user_id, office_id) SELECT CAST(:tid AS uuid), :t, ' +
          'coalesce((SELECT max(x.order_index) + 1 FROM public.project_columns x WHERE x.template_id = CAST(:tid AS uuid)), 0), auth.uid(), ' + MY_OFFICE +
          ' RETURNING ' + ReturningJson('c', ['id', 'template_id', 'title', 'order_index', 'color', 'office_id', 'created_at']),
          [Param('tid', LId), Param('t', LTitle)]);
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

procedure TProjectTemplatesController.PhaseCount;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''count'', count(*)) AS text) AS j FROM public.project_columns c ' +
      'WHERE c.template_id = CAST(:id AS uuid)', [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// ---------- fases e tarefas do modelo ----------

procedure TProjectTemplateColumnsController.RemoveColumn;
var
  LCaller: TTramoCaller;
  LId: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnColumn(ATx, LId);
        // as tarefas e os checklists da fase saem junto (cascata); so manager+ apaga fase (policy)
        if GDb.Execute('DELETE FROM public.project_columns WHERE id = CAST(:id AS uuid) AND template_id IS NOT NULL AND office_id = ' + MY_OFFICE,
          [Param('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para excluir esta fase.'));
      end);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplateColumnsController.AddTask;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LColumnId, LContent, LHours, LChecklist: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LColumnId := PathUuid('id');
    LBody := ReadBody;
    LContent := Trim(JsonStr(LBody, 'content'));
    if (LContent = '') or (Length(LContent) > 500) then
      raise ETramoHttp.Create(400, 'VAL-CONTENT', Pt('O t\u00edtulo da tarefa \u00e9 obrigat\u00f3rio (at\u00e9 500 caracteres)'));
    HoursText(LBody, LHours);
    LChecklist := ChecklistJson(LBody.GetValue('checklist'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LTaskId: string;
        LNew: TJSONValue;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnColumn(ATx, LColumnId);
        LNew := QueryJson(ATx, 'INSERT INTO public.project_template_tasks AS k (template_column_id, content, order_index, description, estimated_hours) VALUES ' +
          '(CAST(:c AS uuid), :t, coalesce((SELECT max(x.order_index) + 1 FROM public.project_template_tasks x WHERE x.template_column_id = CAST(:c AS uuid)), 0), ' +
          'NULLIF(:d, ''''), CAST(NULLIF(:h, '''') AS numeric)) RETURNING CAST(jsonb_build_object(''id'', k.id) AS text) AS j',
          [Param('c', LColumnId), Param('t', LContent), Param('d', Trim(JsonStr(LBody, 'description'))), Param('h', LHours)]);
        try
          LTaskId := JsonStr(TJSONObject(LNew), 'id');
        finally
          LNew.Free;
        end;
        if LChecklist <> '' then
          ReplaceChecklist(ATx, LTaskId, LChecklist);
        LResult := QueryJson(ATx, 'SELECT ' + TEMPLATE_TASK_JSON + ' FROM public.project_template_tasks k WHERE k.id = CAST(:id AS uuid)', [Param('id', LTaskId)]);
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

procedure TProjectTemplateTasksController.Reorder;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LUpdates: TJSONValue;
  LDone: Integer;
begin
  LBody := nil;
  LDone := 0;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LUpdates := LBody.GetValue('updates');
    if not (LUpdates is TJSONArray) or (TJSONArray(LUpdates).Count = 0) or (TJSONArray(LUpdates).Count > MAX_BATCH) then
      raise ETramoHttp.Create(400, 'VAL-UPDATES', Format(Pt('Informe de 1 a %d tarefas em updates'), [MAX_BATCH]));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LItem: TJSONValue;
        LObj: TJSONObject;
        LId, LColumn: string;
        LOrder: Integer;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        for LItem in TJSONArray(LUpdates) do
        begin
          if not (LItem is TJSONObject) then
            raise ETramoHttp.Create(400, 'VAL-UPDATES', Pt('Cada item de updates precisa ser um objeto'));
          LObj := TJSONObject(LItem);
          LId := LowerCase(Trim(JsonStr(LObj, 'id')));
          LColumn := LowerCase(Trim(JsonStr(LObj, 'template_column_id')));
          if not IsUuid(LId) or ((LColumn <> '') and not IsUuid(LColumn)) or not BodyInt(LObj, 'order_index', LOrder) then
            raise ETramoHttp.Create(400, 'VAL-UPDATES', Pt('Cada item precisa de id, order_index e, se mudar de fase, template_column_id'));
          // a tarefa e de modelo do escritorio e, se muda de fase, a fase nova e do MESMO modelo
          if GDb.Execute('UPDATE public.project_template_tasks k SET order_index = CAST(:o AS integer), template_column_id = coalesce(CAST(NULLIF(:c, '''') AS uuid), ' +
            'k.template_column_id) FROM public.project_columns pc WHERE k.id = CAST(:id AS uuid) AND pc.id = k.template_column_id AND pc.office_id = ' + MY_OFFICE +
            ' AND (CAST(:c AS text) = '''' OR EXISTS (SELECT 1 FROM public.project_columns nc WHERE nc.id = CAST(NULLIF(:c, '''') AS uuid) AND ' +
            'nc.template_id = pc.template_id AND nc.office_id = ' + MY_OFFICE + '))',
            [Param('o', IntToStr(LOrder)), Param('c', LColumn), Param('id', LId)], ATx) = 0 then
            raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Uma das tarefas n\u00e3o foi encontrada neste escrit\u00f3rio (ou a fase de destino n\u00e3o \u00e9 do mesmo modelo).'));
          Inc(LDone);
        end;
      end);
    RenderOk(TJSONObject.Create.AddPair('updated', TJSONNumber.Create(LDone)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectTemplateTasksController.UpdateTask;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LPair: TJSONPair;
  LParams: TArray<TFwkParam>;
  LSet, LId, LChecklist: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    // o checklist nao e coluna da tarefa: sai do corpo antes da lista branca
    LPair := LBody.RemovePair('checklist');
    try
      if LPair <> nil then
        LChecklist := ChecklistJson(LPair.JsonValue)
      else
        LChecklist := '';
    finally
      LPair.Free;
    end;
    if LBody.GetValue('content') <> nil then
      TrimRequired(LBody, 'content', 500);
    if (LBody.Count = 0) and (LChecklist <> '') then
      LSet := ''
    else
      LSet := BuildPatch(LBody, [PF('content', pkText), PF('description', pkText), PF('estimated_hours', pkNumber), PF('order_index', pkNumber),
        PF('template_column_id', pkUuid)], LParams);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LColumn, LTemplate: string;
        LNewColumn: string;
        LRow: TFwkRow;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTask(ATx, LId, LColumn, LTemplate);
        if LSet <> '' then
        begin
          // fase nova tem que ser do mesmo modelo
          LNewColumn := LowerCase(Trim(JsonStr(LBody, 'template_column_id')));
          if (LNewColumn <> '') and (LNewColumn <> LColumn) then
          begin
            if not GDb.QueryOne('SELECT 1 AS x FROM public.project_columns c WHERE c.id = CAST(:c AS uuid) AND c.template_id = CAST(:t AS uuid) AND c.office_id = ' +
              MY_OFFICE, [Param('c', LNewColumn), Param('t', LTemplate)], LRow, ATx) then
              raise ETramoHttp.Create(422, 'REF-COLUMN', Pt('A fase de destino n\u00e3o \u00e9 deste modelo.'));
            LRow.Free;
          end;
          SetLength(LParams, Length(LParams) + 1);
          LParams[High(LParams)] := Param('id', LId);
          GDb.Execute('UPDATE public.project_template_tasks SET ' + LSet + ' WHERE id = CAST(:id AS uuid)', LParams, ATx);
        end;
        if LChecklist <> '' then
          ReplaceChecklist(ATx, LId, LChecklist);
        LResult := QueryJson(ATx, 'SELECT ' + TEMPLATE_TASK_JSON + ' FROM public.project_template_tasks k WHERE k.id = CAST(:id AS uuid)', [Param('id', LId)]);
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

procedure TProjectTemplateTasksController.RemoveTask;
var
  LCaller: TTramoCaller;
  LId: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LColumn, LTemplate: string;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTask(ATx, LId, LColumn, LTemplate);
        GDb.Execute('DELETE FROM public.project_template_tasks WHERE id = CAST(:id AS uuid)', [Param('id', LId)], ATx);
      end);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplateTasksController.GetChecklist;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT l.* FROM public.project_template_task_checklists l WHERE l.template_task_id = CAST(:id AS uuid)', 'x.order_index, x.id'),
      [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectTemplateTasksController.PutChecklist;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LItems: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LItems := ChecklistJson(LBody.GetValue('items'));
    if LItems = '' then
      raise ETramoHttp.Create(400, 'VAL-CHECKLIST', Pt('Informe items (pode ser uma lista vazia)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LColumn, LTemplate: string;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTask(ATx, LId, LColumn, LTemplate);
        ReplaceChecklist(ATx, LId, LItems);
        LResult := QueryJson(ATx, SqlList('SELECT l.* FROM public.project_template_task_checklists l WHERE l.template_task_id = CAST(:id AS uuid)',
          'x.order_index, x.id'), [Param('id', LId)]);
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

// ---------- modelos de obra ----------

const
  CONSTRUCTION_FIELDS: array[0..6] of string = ('id', 'name', 'description', 'office_id', 'user_id', 'created_at', 'updated_at');

procedure TConstructionTemplatesController.ListTemplates;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT t.*, (SELECT count(*) FROM public.construction_template_stages s WHERE s.construction_template_id = t.id) AS stage_count ' +
      'FROM public.construction_templates t WHERE t.office_id = ' + MY_OFFICE, 'x.is_default DESC, x.created_at DESC, x.id'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TConstructionTemplatesController.CreateTemplate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LName, LColumns, LValues: string;
  LParams: TArray<TFwkParam>;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LName := Trim(JsonStr(LBody, 'name'));
    if (LName = '') or (Length(LName) > 200) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome do modelo de obra \u00e9 obrigat\u00f3rio (at\u00e9 200 caracteres)'));
    TrimRequired(LBody, 'name', 200);
    BuildInsert(LBody, [PF('name', pkText), PF('description', pkText)], LColumns, LValues, LParams);
    RenderCreated(JsonAsUser(LCaller.UserId, rlTemplatesWrite,
      'INSERT INTO public.construction_templates AS t (' + LColumns + ', office_id, user_id) VALUES (' + LValues + ', ' + MY_OFFICE + ', auth.uid()) RETURNING ' +
      ReturningJson('t', CONSTRUCTION_FIELDS), LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TConstructionTemplatesController.GetTemplate;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(t) || jsonb_build_object(''stages'', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.order_index, s.id) FROM ' +
      'public.construction_template_stages s WHERE s.construction_template_id = t.id), jsonb_build_array())) AS text) AS j ' +
      'FROM public.construction_templates t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE, [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TConstructionTemplatesController.UpdateTemplate;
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
    if LBody.GetValue('name') <> nil then
      TrimRequired(LBody, 'name', 200);
    LSet := BuildPatch(LBody, [PF('name', pkText), PF('description', pkText)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := Param('id', PathUuid('id'));
    RenderOk(JsonAsUserFound(LCaller.UserId, rlTemplatesWrite,
      'UPDATE public.construction_templates AS t SET ' + LSet + ', updated_at = now() WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE +
      ' RETURNING ' + ReturningJson('t', CONSTRUCTION_FIELDS), LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TConstructionTemplatesController.RemoveTemplate;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    // as etapas saem junto (cascata)
    RenderOk(JsonAsUserFound(LCaller.UserId, rlTemplatesWrite,
      'DELETE FROM public.construction_templates t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TConstructionTemplatesController.PutStages;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LStages: TJSONValue;
  LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LStages := LBody.GetValue('stages');
    if not (LStages is TJSONArray) or (TJSONArray(LStages).Count > 200) then
      raise ETramoHttp.Create(400, 'VAL-STAGES', Pt('stages deve ser uma lista de at\u00e9 200 etapas'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LItem: TJSONValue;
        LObj: TJSONObject;
        LName, LStageId, LDone, LScope, LKeep: string;
        LIndex, LOrder: Integer;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        if not GDb.QueryOne('SELECT 1 AS x FROM public.construction_templates t WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE,
          [Param('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Modelo de obra n\u00e3o encontrado'));
        LRow.Free;
        // validar tudo ANTES de apagar as etapas antigas: erro de digitacao nao pode deixar o modelo sem etapas
        for LItem in TJSONArray(LStages) do
          if not (LItem is TJSONObject) or (Trim(JsonStr(TJSONObject(LItem), 'name')) = '') or (Length(Trim(JsonStr(TJSONObject(LItem), 'name'))) > 200) then
            raise ETramoHttp.Create(400, 'VAL-STAGES', Pt('Cada etapa precisa de nome (at\u00e9 200 caracteres)'));
        LKeep := '';
        LIndex := 0;
        for LItem in TJSONArray(LStages) do
        begin
          LObj := TJSONObject(LItem);
          LName := Trim(JsonStr(LObj, 'name'));
          if not BodyInt(LObj, 'order_index', LOrder) then
            LOrder := LIndex;
          LStageId := JsonStr(LObj, 'id');
          LDone := Trim(JsonStr(LObj, 'concluido_quando'));
          LScope := Trim(JsonStr(LObj, 'vale_para'));
          if not (IsUuid(LStageId) and (GDb.Execute('UPDATE public.construction_template_stages s SET name = :n, order_index = CAST(:o AS integer), ' +
            'concluido_quando = NULLIF(:c, ''''), vale_para = NULLIF(:v, '''') WHERE s.id = CAST(:sid AS uuid) AND s.construction_template_id = CAST(:id AS uuid)',
            [Param('n', LName), Param('o', IntToStr(LOrder)), Param('c', LDone), Param('v', LScope), Param('sid', LStageId), Param('id', LId)], ATx) > 0)) then
          begin
            LRow := nil;
            if GDb.QueryOne('INSERT INTO public.construction_template_stages (construction_template_id, name, order_index, concluido_quando, vale_para) ' +
              'VALUES (CAST(:id AS uuid), :n, CAST(:o AS integer), NULLIF(:c, ''''), NULLIF(:v, '''')) RETURNING CAST(id AS text) AS sid',
              [Param('id', LId), Param('n', LName), Param('o', IntToStr(LOrder)), Param('c', LDone), Param('v', LScope)], LRow, ATx) then
              try
                LStageId := VarText(LRow['sid']);
              finally
                LRow.Free;
              end;
          end;
          LKeep := LKeep + ',' + LowerCase(LStageId);
          Inc(LIndex);
        end;
        GDb.Execute('DELETE FROM public.construction_template_stages s WHERE s.construction_template_id = CAST(:id AS uuid) ' +
          'AND (:keep = '''' OR NOT (s.id = ANY(CAST(string_to_array(:keep, '','') AS uuid[]))))', [Param('id', LId), Param('keep', Copy(LKeep, 2, MaxInt))], ATx);
        GDb.Execute('UPDATE public.construction_templates SET updated_at = now() WHERE id = CAST(:id AS uuid)', [Param('id', LId)], ATx);
        LResult := QueryJson(ATx, SqlList('SELECT s.* FROM public.construction_template_stages s WHERE s.construction_template_id = CAST(:id AS uuid)',
          'x.order_index, x.id'), [Param('id', LId)]);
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

procedure TConstructionTemplatesController.EnsureDefault;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''id'', public.ensure_office_construction_template()) AS text) AS j', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TConstructionTemplatesController.Duplicate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LName: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LName := Trim(JsonStr(LBody, 'name'));
    if (LName = '') or (Length(LName) > 200) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Informe o nome do roteiro (at\u00e9 200 caracteres)'));
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''id'', d.id) AS text) AS j FROM public.duplicate_construction_template(CAST(:id AS uuid), :n) AS d(id) ' +
      'WHERE d.id IS NOT NULL', [Param('id', PathUuid('id')), Param('n', LName)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

// ---------- ordem dos modelos ----------

procedure TTemplateOrderController.GetOrder;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_object_agg(CAST(o.template_id AS text), o.display_order), jsonb_build_object()) AS text) AS j ' +
      'FROM public.office_template_order o WHERE o.office_id = ' + MY_OFFICE, nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTemplateOrderController.PutOrder;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LOrders: TJSONValue;
  LSaved: Integer;
begin
  LBody := nil;
  LSaved := 0;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LOrders := LBody.GetValue('orders');
    if not (LOrders is TJSONArray) or (TJSONArray(LOrders).Count = 0) or (TJSONArray(LOrders).Count > MAX_BATCH) then
      raise ETramoHttp.Create(400, 'VAL-ORDERS', Format(Pt('Informe de 1 a %d modelos em orders'), [MAX_BATCH]));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LItem: TJSONValue;
        LObj: TJSONObject;
        LTemplate: string;
        LOrder: Integer;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        for LItem in TJSONArray(LOrders) do
        begin
          if not (LItem is TJSONObject) then
            raise ETramoHttp.Create(400, 'VAL-ORDERS', Pt('Cada item de orders precisa ser um objeto'));
          LObj := TJSONObject(LItem);
          LTemplate := LowerCase(Trim(JsonStr(LObj, 'template_id')));
          if not IsUuid(LTemplate) or not BodyInt(LObj, 'display_order', LOrder) then
            raise ETramoHttp.Create(400, 'VAL-ORDERS', Pt('Cada item precisa de template_id e display_order'));
          // o modelo tem que existir (FK: 23503 vira 409 se nao existir)
          GDb.Execute('INSERT INTO public.office_template_order (office_id, template_id, display_order, updated_at) VALUES (' + MY_OFFICE +
            ', CAST(:t AS uuid), CAST(:o AS integer), now()) ON CONFLICT (office_id, template_id) DO UPDATE SET display_order = EXCLUDED.display_order, ' +
            'updated_at = now()', [Param('t', LTemplate), Param('o', IntToStr(LOrder))], ATx);
          Inc(LSaved);
        end;
      end);
    RenderOk(TJSONObject.Create.AddPair('saved', TJSONNumber.Create(LSaved)));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

end.
