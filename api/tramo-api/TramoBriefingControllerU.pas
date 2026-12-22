unit TramoBriefingControllerU;

// Briefings e os modelos de briefing: briefingService, templateService e learnedQuestionsService do front.
//
// O que a API acrescenta ao que o front faz hoje: criar o briefing confere que o projeto e DO escritorio e, para o team, que ele esta na
// equipe do projeto (a mesma regra do botao "Criar briefing" da tela); duplicar um modelo de briefing copia tambem as perguntas aprendidas
// numa transacao so; registrar perguntas aprendidas e uma chamada so (a funcao do banco).
//
// QUEM PODE O QUE. O banco impoe quase tudo: briefing so manager+ e team gravam (policies "Gestao Total" e "Team Edita"), o member so le,
// o cliente do portal le o do proprio projeto; modelo de SISTEMA so leitura (policies); ocultar modelo de sistema so manager+; as
// perguntas aprendidas, grava quem e owner/admin/manager/team e apaga manager+. O banco NAO impoe e a tela sim: gravar modelos de briefing
// (a lista de Briefings e manager+, o formulario so le) e apagar briefing (a lista de Briefings). Isso sao as regras rlTemplatesWrite e
// rlBriefingsManage do servidor. Ler vale para todos os papeis que a policy deixa ler.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/briefing-templates')]
  TBriefingTemplatesController = class(TTramoController)
  public
    // GET -> modelos de sistema + do escritorio, menos os que o escritorio ocultou; sistema primeiro, depois os mais novos
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListTemplates;

    // POST { name, description?, visibility?, default_values?, is_default? } -> 201 o modelo do escritorio (nunca de sistema)
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateTemplate;

    // GET -> [{ template_id, name, hidden_at }] modelos ocultos pelo escritorio
    [MVCPath('/hidden')]
    [MVCHTTPMethod([httpGET])]
    procedure HiddenList;

    // GET -> o modelo, ocultou ou nao (briefing e proposta que ja o usam continuam abrindo)
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetTemplate;

    // PATCH { name?, description?, visibility?, default_values?, is_default? } -> 403 se for modelo de sistema
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateTemplate;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTemplate;

    // POST { name } -> 201 a copia (com as perguntas aprendidas do original), numa transacao so; learned_copied = quantas perguntas
    [MVCPath('/($id)/duplicate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Duplicate;

    // PUT -> oculta o modelo (de sistema) para o escritorio, idempotente \u00b7 DELETE -> restaura
    [MVCPath('/($id)/hidden')]
    [MVCHTTPMethod([httpPUT])]
    procedure Hide;

    [MVCPath('/($id)/hidden')]
    [MVCHTTPMethod([httpDELETE])]
    procedure Unhide;
  end;

  [MVCPath('/api/v1/briefings')]
  TBriefingsController = class(TTramoController)
  public
    // GET ?project_id= (opcional) -> briefings do escritorio, mais novos primeiro, com project: { nome_project, client_id }
    //   (o cliente: "Copiar o briefing de outro projeto deste cliente", Item 3 do v1)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListBriefings;

    // POST { project_id, template_id?, template_name?, visibility?, data, status?: em_andamento (padrao), finalizado ou rascunho,
    //   title? } -> 201. title: o titulo do briefing de origem, na copia (Item 3 do v1). A API nunca acrescenta data.itensProjeto
    //   (Item 5 do v1: o briefing novo nasce sem o mapa, e os itens so vem pelo "Importar itens do briefing").
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateBriefing;

    // POST { source_briefing_id, target_project_id } -> 201 { id }: a continuacao do briefing (Bloco 57) num projeto do MESMO
    //   cliente, pela funcao continue_briefing do banco (copia exata, sem data.itensProjeto, em andamento, com a ligacao). As
    //   conferencias (papel, escritorio, mesmo cliente, projeto sem briefing) estao na funcao, que roda como quem chama.
    [MVCPath('/continue')]
    [MVCHTTPMethod([httpPOST])]
    procedure ContinueBriefing;

    // GET -> { origem: { projectId, nome, status } | null, continuacoes: [{ projectId, nome, status }] }: de onde o briefing veio
    //   (o projeto de origem, se quem le o alcanca; senao so o nome guardado) e onde continua (Bloco 57, as duas faixas da leitura)
    [MVCPath('/($id)/links')]
    [MVCHTTPMethod([httpGET])]
    procedure BriefingLinks;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetBriefing;

    // GET -> { briefing, project, client, office: { name, logo_url, primary_color } } (a impressao); a RLS decide, como no front
    [MVCPath('/($id)/print-context')]
    [MVCHTTPMethod([httpGET])]
    procedure PrintContext;

    // PATCH { data } -> o briefing com os dados novos
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateBriefing;

    // POST -> status finalizado
    [MVCPath('/($id)/finalize')]
    [MVCHTTPMethod([httpPOST])]
    procedure Finalize;

    // POST -> 201 a copia (status rascunho, "(Copia)" no nome do modelo, dono = quem duplicou)
    [MVCPath('/($id)/duplicate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Duplicate;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveBriefing;
  end;

  [MVCPath('/api/v1/learned-questions')]
  TLearnedQuestionsController = class(TTramoController)
  public
    // GET ?template_id= -> perguntas aprendidas do escritorio nesse modelo, das mais usadas para as menos
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListQuestions;

    // POST { template_id, perguntas: [texto], briefing_id? } -> { count }: nova = insere; existente = uses_count + 1
    [MVCPath('/record')]
    [MVCHTTPMethod([httpPOST])]
    procedure RecordQuestions;

    // POST { source_template_id, target_template_id } -> { count }: copia para um modelo do escritorio
    [MVCPath('/copy')]
    [MVCHTTPMethod([httpPOST])]
    procedure CopyQuestions;

    // DELETE -> 403 se a policy nao deixa (so manager+ apaga)
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveQuestion;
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
  MAX_DATA = 1048576;        // 1 MB de JSON por briefing
  BRIEFING_STATUSES = ',em_andamento,finalizado,rascunho,';
  MAX_QUESTIONS = 200;

  TEMPLATE_FIELDS: array[0..4] of string = ('name', 'description', 'visibility', 'default_values', 'is_default');

function Param(const AName, AValue: string): TFwkParam;
begin
  Result := TFwkParam.Create(AName, AValue);
end;

// O modelo de briefing existe (a RLS mostra sistema e do escritorio) e pode ser alterado: 404 se nao ve, 403 se e de sistema.
procedure RequireOwnTemplate(const ATx: IFwkTransaction; const AId, AVerbText: string);
var
  LRow: TFwkRow;
  LSystem: string;
begin
  if not GDb.QueryOne('SELECT CAST(coalesce(t.is_system_template, false) AS text) AS s FROM public.briefing_templates t WHERE t.id = CAST(:id AS uuid)',
    [Param('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Modelo n\u00e3o encontrado'));
  try
    LSystem := VarText(LRow['s']);
  finally
    LRow.Free;
  end;
  if SameText(LSystem, 'true') then
    raise ETramoHttp.Create(403, 'FORBIDDEN', Format(Pt('Modelos do sistema n\u00e3o podem ser %s.'), [AVerbText]));
end;

// Chave de primeiro nivel fora da lista = 400 (pega erro de digitacao e tentativa de gravar office_id, user_id, ...)
procedure RejectUnknownKeys(const ABody: TJSONObject; const AAllowed: array of string);
var
  LPair: TJSONPair;
  LKey: string;
  LOk: Boolean;
  I: Integer;
begin
  for LPair in ABody do
  begin
    LKey := LPair.JsonString.Value;
    LOk := False;
    for I := Low(AAllowed) to High(AAllowed) do
      if SameText(LKey, AAllowed[I]) then
        LOk := True;
    if not LOk then
      raise ETramoHttp.Create(400, 'VAL-FIELD', Format(Pt('O campo %s n\u00e3o pode ser enviado aqui'), [LKey]));
  end;
end;

// ---------- modelos de briefing ----------

procedure TBriefingTemplatesController.ListTemplates;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    // Item 264: modelos de sistema ocultos pelo escritorio nao entram na lista nem nos seletores
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT t.* FROM public.briefing_templates t WHERE (t.is_system_template = true OR t.office_id = ' + MY_OFFICE + ') AND NOT EXISTS ' +
      '(SELECT 1 FROM public.office_hidden_briefing_templates h WHERE h.office_id = ' + MY_OFFICE + ' AND h.template_id = t.id)',
      'x.is_system_template DESC NULLS LAST, x.created_at DESC, x.id'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingTemplatesController.CreateTemplate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LColumns, LValues, LName: string;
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
    BuildInsert(LBody, [PF('name', pkText), PF('description', pkText), PF('visibility', pkJson), PF('default_values', pkJson), PF('is_default', pkBool)],
      LColumns, LValues, LParams);
    RenderCreated(JsonAsUser(LCaller.UserId, rlTemplatesWrite,
      'INSERT INTO public.briefing_templates AS t (' + LColumns + ', user_id, office_id, is_system_template) VALUES (' + LValues + ', auth.uid(), ' + MY_OFFICE +
      ', false) RETURNING CAST(to_jsonb(t) AS text) AS j', LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TBriefingTemplatesController.HiddenList;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT h.template_id, coalesce(t.name, ''Modelo removido'') AS name, h.hidden_at FROM public.office_hidden_briefing_templates h ' +
      'LEFT JOIN public.briefing_templates t ON t.id = h.template_id WHERE h.office_id = ' + MY_OFFICE, 'x.hidden_at DESC'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingTemplatesController.GetTemplate;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(t) AS text) AS j FROM public.briefing_templates t WHERE t.id = CAST(:id AS uuid)', [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingTemplatesController.UpdateTemplate;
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
    LSet := BuildPatch(LBody, [PF('name', pkText), PF('description', pkText), PF('visibility', pkJson), PF('default_values', pkJson), PF('is_default', pkBool)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := Param('id', LId);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlTemplatesWrite);
        RequireOwnTemplate(ATx, LId, Pt('editados'));
        LResult := QueryJson(ATx, 'UPDATE public.briefing_templates AS t SET ' + LSet + ', updated_at = now() WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' +
          MY_OFFICE + ' AND NOT coalesce(t.is_system_template, false) RETURNING CAST(to_jsonb(t) AS text) AS j', LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para alterar este modelo.'));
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

procedure TBriefingTemplatesController.RemoveTemplate;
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
        RequireOwnTemplate(ATx, LId, Pt('exclu\u00eddos'));
        if GDb.Execute('DELETE FROM public.briefing_templates WHERE id = CAST(:id AS uuid) AND office_id = ' + MY_OFFICE + ' AND NOT coalesce(is_system_template, false)',
          [Param('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para excluir este modelo.'));
      end);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingTemplatesController.Duplicate;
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
        LNew, LCopied: TJSONValue;
        LNewId: string;
      begin
        RequireRule(ATx, rlTemplatesWrite);
        // a origem pode ser de sistema ou do escritorio; a copia e sempre do escritorio, nunca de sistema e nunca "padrao"
        LResult := QueryJson(ATx, 'INSERT INTO public.briefing_templates AS t (name, description, visibility, default_values, user_id, office_id, ' +
          'is_system_template, is_default) SELECT :n, o.description, o.visibility, o.default_values, auth.uid(), ' + MY_OFFICE + ', false, false ' +
          'FROM public.briefing_templates o WHERE o.id = CAST(:id AS uuid) RETURNING CAST(to_jsonb(t) AS text) AS j', [Param('n', LName), Param('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Modelo n\u00e3o encontrado'));
        LNewId := JsonStr(TJSONObject(LResult), 'id');
        // Item 264 (Q-264.4): a copia herda as perguntas aprendidas do original (no escritorio de quem copiou)
        LCopied := QueryJson(ATx, 'SELECT CAST(jsonb_build_object(''n'', public.copy_learned_questions(CAST(:s AS uuid), CAST(:t AS uuid))) AS text) AS j',
          [Param('s', LId), Param('t', LNewId)]);
        try
          LNew := TJSONObject(LCopied).GetValue('n');
          if LNew is TJSONNumber then
            TJSONObject(LResult).AddPair('learned_copied', TJSONNumber.Create(TJSONNumber(LNew).AsInt))
          else
            TJSONObject(LResult).AddPair('learned_copied', TJSONNumber.Create(0));
        finally
          LCopied.Free;
        end;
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

procedure TBriefingTemplatesController.Hide;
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
        if not GDb.QueryOne('SELECT 1 AS x FROM public.briefing_templates t WHERE t.id = CAST(:id AS uuid)', [Param('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Modelo n\u00e3o encontrado'));
        LRow.Free;
        // ON CONFLICT DO NOTHING: clique duplo nao e erro e nao exige policy de UPDATE
        GDb.Execute('INSERT INTO public.office_hidden_briefing_templates (office_id, template_id, hidden_by) VALUES (' + MY_OFFICE + ', CAST(:id AS uuid), auth.uid()) ' +
          'ON CONFLICT (office_id, template_id) DO NOTHING', [Param('id', LId)], ATx);
      end);
    RenderOk(TJSONObject.Create.AddPair('hidden', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingTemplatesController.Unhide;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    ExecAsUser(LCaller.UserId, rlTemplatesWrite, 'DELETE FROM public.office_hidden_briefing_templates WHERE office_id = ' + MY_OFFICE +
      ' AND template_id = CAST(:id AS uuid)', [Param('id', PathUuid('id'))]);
    RenderOk(TJSONObject.Create.AddPair('hidden', TJSONBool.Create(False)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// ---------- briefings ----------

procedure TBriefingsController.ListBriefings;
var
  LCaller: TTramoCaller;
  LProject: string;
begin
  try
    LCaller := Authenticate;
    LProject := LowerCase(Trim(Context.Request.QueryStringParam('project_id')));
    if (LProject <> '') and not IsUuid(LProject) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('project_id inv\u00e1lido'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT b.*, (SELECT jsonb_build_object(''nome_project'', p.nome_project, ''client_id'', p.client_id) FROM public.projects p WHERE p.id = b.project_id) AS project ' +
      'FROM public.briefings b WHERE b.office_id = ' + MY_OFFICE + ' AND (CAST(:p AS text) = '''' OR b.project_id = CAST(NULLIF(:p, '''') AS uuid))',
      'x.created_at DESC, x.id'), [Param('p', LProject)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingsController.CreateBriefing;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject, LTemplate, LName, LStatus, LVisibility, LData, LTitle: string;
  LVisValue, LDataValue: TJSONValue;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['project_id', 'template_id', 'template_name', 'visibility', 'data', 'status', 'title']);
    LTitle := Trim(JsonStr(LBody, 'title'));
    if Length(LTitle) > 300 then
      raise ETramoHttp.Create(400, 'VAL-TITLE', Pt('O t\u00edtulo do briefing passa de 300 caracteres'));
    LProject := LowerCase(Trim(JsonStr(LBody, 'project_id')));
    if not IsUuid(LProject) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('O projeto \u00e9 obrigat\u00f3rio'));
    // o modelo pode ser local (nao-uuid) no front: vira nulo, como hoje
    LTemplate := LowerCase(Trim(JsonStr(LBody, 'template_id')));
    if not IsUuid(LTemplate) then
      LTemplate := '';
    LName := Trim(JsonStr(LBody, 'template_name'));
    if Length(LName) > 200 then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome do modelo aceita at\u00e9 200 caracteres'));
    LStatus := LowerCase(Trim(JsonStr(LBody, 'status', 'em_andamento')));
    if Pos(',' + LStatus + ',', BRIEFING_STATUSES) = 0 then
      raise ETramoHttp.Create(400, 'VAL-STATUS', Pt('status deve ser em_andamento, finalizado ou rascunho'));
    LDataValue := LBody.GetValue('data');
    if not (LDataValue is TJSONObject) then
      raise ETramoHttp.Create(400, 'VAL-DATA', Pt('Os dados do briefing s\u00e3o obrigat\u00f3rios'));
    LData := LDataValue.ToJSON;
    if Length(LData) > MAX_DATA then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Os dados do briefing passam de 1 MB'));
    LVisValue := LBody.GetValue('visibility');
    LVisibility := '';
    if (LVisValue is TJSONObject) then
      LVisibility := LVisValue.ToJSON
    else if (LVisValue <> nil) and not (LVisValue is TJSONNull) then
      raise ETramoHttp.Create(400, 'VAL-VISIBILITY', Pt('visibility deve ser um objeto ou nulo'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LAllowed: Boolean;
      begin
        if not GDb.QueryOne('SELECT 1 AS x FROM public.projects p WHERE p.id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE, [Param('id', LProject)], LRow, ATx) then
          raise ETramoHttp.Create(422, 'REF-PROJECT', Pt('O projeto escolhido n\u00e3o existe mais.'));
        LRow.Free;
        // manager+ cria sempre; team so no projeto em que esta na equipe (o member nem chega aqui: a policy recusa)
        LAllowed := False;
        if GDb.QueryOne('SELECT CAST(public.has_role(ARRAY[''owner'', ''admin'', ''manager'']) OR public.is_project_team_member(CAST(:id AS uuid)) AS text) AS ok',
          [Param('id', LProject)], LRow, ATx) then
          try
            LAllowed := SameText(VarText(LRow['ok']), 'true');
          finally
            LRow.Free;
          end;
        if not LAllowed then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Somente quem est\u00e1 na equipe do projeto cria o briefing.'));
        LResult := QueryJson(ATx, 'INSERT INTO public.briefings AS b (project_id, office_id, template_id, template_name, visibility, data, status, user_id, title) VALUES ' +
          '(CAST(:p AS uuid), ' + MY_OFFICE + ', CAST(NULLIF(:t, '''') AS uuid), :tn, CAST(NULLIF(:v, '''') AS jsonb), CAST(:d AS jsonb), :s, auth.uid(), NULLIF(:ti, '''')) ' +
          'RETURNING CAST(to_jsonb(b) AS text) AS j', [Param('p', LProject), Param('t', LTemplate), Param('tn', LName), Param('v', LVisibility),
          Param('d', LData), Param('s', LStatus), Param('ti', LTitle)]);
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

procedure TBriefingsController.ContinueBriefing;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LSource, LTarget: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['source_briefing_id', 'target_project_id']);
    LSource := LowerCase(Trim(JsonStr(LBody, 'source_briefing_id')));
    LTarget := LowerCase(Trim(JsonStr(LBody, 'target_project_id')));
    if not IsUuid(LSource) or not IsUuid(LTarget) then
      raise ETramoHttp.Create(400, 'VAL-ID', 'Informe source_briefing_id e target_project_id');
    { A funcao escreve as recusas para a pessoa; o projeto que ja tem briefing sai como 23505 (o indice de um por projeto). }
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''id'', public.continue_briefing(CAST(:s AS uuid), CAST(:t AS uuid))) AS text) AS j',
      [Param('s', LSource), Param('t', LTarget)]));
  except
    on E: Exception do
      RenderRuleException(E);
  end;
  LBody.Free;
end;

const
  { Bloco 57: a origem (o projeto do briefing de origem, se a RLS deixa ler; senao o nome guardado na copia) e as
    continuacoes (os briefings copiados deste). }
  SQL_BRIEFING_LINKS =
    'SELECT CAST(jsonb_build_object(' +
    '''origem'', CASE WHEN b.continued_from IS NULL AND b.continued_from_project_name IS NULL THEN NULL ELSE coalesce(' +
    '(SELECT jsonb_build_object(''projectId'', o.project_id, ''nome'', coalesce(pr.nome_project, b.continued_from_project_name, ''outro projeto''), ' +
    '''status'', pr.status) FROM public.briefings o LEFT JOIN public.projects pr ON pr.id = o.project_id ' +
    'WHERE o.id = b.continued_from AND o.project_id IS NOT NULL), ' +
    'jsonb_build_object(''projectId'', CAST(NULL AS uuid), ''nome'', coalesce(b.continued_from_project_name, ''outro projeto''), ' +
    '''status'', CAST(NULL AS text))) END, ' +
    '''continuacoes'', coalesce((SELECT jsonb_agg(jsonb_build_object(''projectId'', f.project_id, ' +
    '''nome'', coalesce(pr.nome_project, ''outro projeto''), ''status'', pr.status) ORDER BY f.created_at, f.id) ' +
    'FROM public.briefings f LEFT JOIN public.projects pr ON pr.id = f.project_id ' +
    'WHERE f.continued_from = b.id AND f.project_id IS NOT NULL), CAST(''[]'' AS jsonb))' +
    ') AS text) AS j FROM public.briefings b WHERE b.id = CAST(:id AS uuid) AND b.office_id = ' + MY_OFFICE;

procedure TBriefingsController.BriefingLinks;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, SQL_BRIEFING_LINKS, [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingsController.GetBriefing;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(b) AS text) AS j FROM public.briefings b WHERE b.id = CAST(:id AS uuid) AND b.office_id = ' + MY_OFFICE, [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingsController.PrintContext;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    // sem filtro de escritorio no briefing: a RLS decide (o cliente do portal le o do proprio projeto), como o front fazia
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''briefing'', to_jsonb(b), ''project'', to_jsonb(p), ''client'', ' + ClientJson('c') + ', ''office'', (SELECT jsonb_build_object(' +
      '''name'', o.name, ''logo_url'', o.logo_url, ''primary_color'', o.primary_color) FROM public.offices o WHERE o.id = b.office_id)) AS text) AS j ' +
      'FROM public.briefings b LEFT JOIN public.projects p ON p.id = b.project_id LEFT JOIN public.clients c ON c.id = coalesce(p.client_id, p.cliente_id) ' +
      'WHERE b.id = CAST(:id AS uuid)', [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingsController.UpdateBriefing;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LDataValue: TJSONValue;
  LData: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LDataValue := LBody.GetValue('data');
    if not (LDataValue is TJSONObject) then
      raise ETramoHttp.Create(400, 'VAL-DATA', Pt('Os dados do briefing s\u00e3o obrigat\u00f3rios'));
    LData := LDataValue.ToJSON;
    if Length(LData) > MAX_DATA then
      raise ETramoHttp.Create(400, 'VAL-SIZE', Pt('Os dados do briefing passam de 1 MB'));
    // if_updated_at (opcional, v1): so grava se o briefing nao mudou desde a leitura (a sincronizacao dos itens do Item 302
    //   le, muda e grava). Mudou: 404, e a tela le de novo.
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.briefings AS b SET data = CAST(:d AS jsonb), updated_at = now() WHERE b.id = CAST(:id AS uuid) AND b.office_id = ' + MY_OFFICE +
      ' AND (:u = '''' OR b.updated_at = CAST(NULLIF(:u, '''') AS timestamptz)) RETURNING CAST(to_jsonb(b) AS text) AS j',
      [Param('d', LData), Param('id', PathUuid('id')), Param('u', JsonStr(LBody, 'if_updated_at'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TBriefingsController.Finalize;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.briefings AS b SET status = ''finalizado'' WHERE b.id = CAST(:id AS uuid) AND b.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(to_jsonb(b) AS text) AS j', [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingsController.Duplicate;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.briefings AS b (project_id, office_id, template_id, template_name, visibility, data, status, user_id) SELECT o.project_id, ' + MY_OFFICE +
      ', o.template_id, coalesce(o.template_name, '''') || :suffix, o.visibility, o.data, ''rascunho'', auth.uid() FROM public.briefings o ' +
      'WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE + ' RETURNING CAST(to_jsonb(b) AS text) AS j',
      [Param('suffix', Pt(' (C\u00f3pia)')), Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBriefingsController.RemoveBriefing;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlBriefingsManage,
      'DELETE FROM public.briefings b WHERE b.id = CAST(:id AS uuid) AND b.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [Param('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// ---------- perguntas aprendidas ----------

procedure TLearnedQuestionsController.ListQuestions;
var
  LCaller: TTramoCaller;
  LTemplate: string;
begin
  try
    LCaller := Authenticate;
    LTemplate := LowerCase(Trim(Context.Request.QueryStringParam('template_id')));
    if not IsUuid(LTemplate) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe template_id'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT q.id, q.template_id, q.pergunta, q.uses_count, q.last_used_at FROM public.office_learned_questions q WHERE q.office_id = ' + MY_OFFICE +
      ' AND q.template_id = CAST(:t AS uuid)', 'x.uses_count DESC, x.last_used_at DESC, x.id'), [Param('t', LTemplate)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TLearnedQuestionsController.RecordQuestions;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LTemplate, LBriefing, LList: string;
  LValue, LItem: TJSONValue;
  LItems: TJSONArray;
  LText: string;
begin
  LBody := nil;
  LItems := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LTemplate := LowerCase(Trim(JsonStr(LBody, 'template_id')));
    if not IsUuid(LTemplate) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe template_id'));
    LBriefing := LowerCase(Trim(JsonStr(LBody, 'briefing_id')));
    if (LBriefing <> '') and not IsUuid(LBriefing) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('briefing_id inv\u00e1lido'));
    LValue := LBody.GetValue('perguntas');
    if not (LValue is TJSONArray) or (TJSONArray(LValue).Count > MAX_QUESTIONS) then
      raise ETramoHttp.Create(400, 'VAL-QUESTIONS', Format(Pt('perguntas deve ser uma lista de at\u00e9 %d textos'), [MAX_QUESTIONS]));
    if TJSONArray(LValue).Count = 0 then
      RenderOk(TJSONObject.Create.AddPair('count', TJSONNumber.Create(0)))
    else
    begin
      LItems := TJSONArray.Create;
      for LItem in TJSONArray(LValue) do
      begin
        if not (LItem is TJSONString) then
          raise ETramoHttp.Create(400, 'VAL-QUESTIONS', Pt('Cada pergunta precisa ser um texto'));
        LText := Trim(TJSONString(LItem).Value);
        if Length(LText) > 1000 then
          raise ETramoHttp.Create(400, 'VAL-QUESTIONS', Pt('Uma pergunta passa de 1000 caracteres'));
        LItems.Add(LText);
      end;
      LList := LItems.ToJSON;
      // a funcao do banco (INVOKER) decide: nova = insere; existente = uses_count + 1; as policies olq_* dizem quem pode (member: 403)
      RenderOk(JsonAsUser(LCaller.UserId, rlNone,
        'SELECT CAST(jsonb_build_object(''count'', public.record_learned_questions(CAST(:t AS uuid), ARRAY(SELECT jsonb_array_elements_text(CAST(:p AS jsonb))), ' +
        'CAST(NULLIF(:b, '''') AS uuid))) AS text) AS j', [Param('t', LTemplate), Param('p', LList), Param('b', LBriefing)]));
    end;
  except
    on E: Exception do
      RenderException(E);
  end;
  LItems.Free;
  LBody.Free;
end;

procedure TLearnedQuestionsController.CopyQuestions;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LSource, LTarget: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LSource := LowerCase(Trim(JsonStr(LBody, 'source_template_id')));
    LTarget := LowerCase(Trim(JsonStr(LBody, 'target_template_id')));
    if not IsUuid(LSource) or not IsUuid(LTarget) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe source_template_id e target_template_id'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''count'', public.copy_learned_questions(CAST(:s AS uuid), CAST(:t AS uuid))) AS text) AS j',
      [Param('s', LSource), Param('t', LTarget)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TLearnedQuestionsController.RemoveQuestion;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    // a policy olq_delete_mgr deixa so owner/admin/manager; sem linha apagada = sem permissao
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'DELETE FROM public.office_learned_questions q WHERE q.id = CAST(:id AS uuid) AND q.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [Param('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
