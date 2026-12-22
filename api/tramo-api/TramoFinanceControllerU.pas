unit TramoFinanceControllerU;

// Cadastros do financeiro: categorias, fornecedores, configuracao (saldo inicial), margens esperadas e metas.
// Cobre categoryService, supplierService, configuracaoService, marginService e metasService do front.
//
// Quem pode: o banco ja restringe quase tudo (policies). Categorias: todo o escritorio le, owner/admin escrevem. Fornecedores: o
// escritorio le, team+ escreve no banco, mas a tela e manager+ (rlClientsWrite). Configuracao, metas e margens: owner/admin (as
// policies; o rlFinance devolve 403 em vez de uma lista vazia, que e o que a RLS entregaria a um manager).
//
// O que o front fazia em varias idas ao banco, sem transacao, aqui e UMA transacao: criar categoria sem duplicar (trava por
// chave), renomear levando o nome novo aos lancamentos e orcamentos que guardaram o antigo, gravar a meta com as categorias dela,
// semear as categorias padrao uma vez so.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/finance/categories')]
  TCategoriesController = class(TTramoController)
  public
    // GET ?tipo=receita|despesa&root_only=true -> categorias do escritorio por ordem e nome (todas as colunas, com office_id)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListCategories;

    // GET ?offset=0&limit=1000 -> [{ category_id, vale_a_partir_de, dre_group, motivo }]: os periodos da linha da DRE das
    //   categorias de pessoa do escritorio (Bloco 58, transaction_category_dre_periods), por categoria e data. So leitura: quem
    //   grava e o banco (socio_dre_acertar). vale_a_partir_de sai como TEXTO ('-infinity' = desde sempre), como o PostgREST.
    [MVCPath('/dre-periods')]
    [MVCHTTPMethod([httpGET])]
    procedure DrePeriods;

    // POST { root_id, profile_id } -> Aportes dos socios > [socio] (Bloco 56): a ja ligada, a antiga de mesmo nome (se uma so)
    //   ou uma nova, pela funcao ensure_socio_aporte do banco (que confere que a pessoa e socia). Devolve a categoria.
    [MVCPath('/socio-aporte')]
    [MVCHTTPMethod([httpPOST])]
    procedure EnsureSocioAporte;

    // POST -> cria as categorias padrao do escritorio UMA vez ({ seeded: true }; se ja foram, { seeded: false })
    [MVCPath('/seed-defaults')]
    [MVCHTTPMethod([httpPOST])]
    procedure SeedDefaults;

    // POST { name, tipo?, icone?, cor?, parent_id?, exclude_from_project_health?, link_to_supplier?, dre_group? } ->
    //   201 a categoria nova; 200 se ja existia uma com o mesmo nome no mesmo lugar (reaproveita, como o front). `already_existed` diz qual.
    //   Subcategoria herda tipo, icone e cor da categoria-mae. No maximo 3 niveis (422 CAT-DEPTH).
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateCategory;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetCategory;

    // GET ?tipo= -> { ok: true } ou { ok: false, error, code }: a categoria existe NESTE escritorio e e do tipo do lancamento?
    [MVCPath('/($id)/check')]
    [MVCHTTPMethod([httpGET])]
    procedure CheckCategory;

    // PATCH { name?, icone?, cor?, exclude_from_project_health?, link_to_supplier?, dre_group? } -> a categoria + copies_updated.
    // Renomear leva o nome novo aos lancamentos, projetos avulsos e orcamentos que guardaram o antigo, na mesma transacao.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateCategory;

    // DELETE ?tree=true -> { deleted, deleted_count }. Sem tree: so a categoria sem subcategorias (409 CAT-HAS-CHILDREN). Com tree (Item 298
    //   R5-26 do v1): ela e as subcategorias, de baixo para cima, numa transacao; recusa (409 CAT-IN-USE) se ela ou uma descendente esta em uso.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveCategory;

    // GET -> { descendentes: [categorias], lancamentos, orcamentos, metas, projetos }: o que a exclusao levaria junto e o que usa a
    //   categoria ou uma descendente (Item 298 R5-26 do v1)
    [MVCPath('/($id)/delete-impact')]
    [MVCHTTPMethod([httpGET])]
    procedure DeleteImpact;

    // POST { root_id, supplier_id } -> a Despesa-fornecedor da categoria principal (Item 305 / Bloco 49 do v1): a que ja existe ligada a
    //   ele, a Despesa de antes com o mesmo nome (passa a ser ligada) ou uma nova. O nome vem do cadastro (o gatilho do banco o poe).
    [MVCPath('/supplier-despesa')]
    [MVCHTTPMethod([httpPOST])]
    procedure EnsureSupplierDespesa;
  end;

  [MVCPath('/api/v1/suppliers')]
  TSuppliersController = class(TTramoController)
  public
    // GET ?include_archived=true -> fornecedores por nome
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListSuppliers;

    // GET -> { fornecedor_id: categoria_id } a ultima categoria usada em lancamento por cada fornecedor (financeiro)
    [MVCPath('/last-categories')]
    [MVCHTTPMethod([httpGET])]
    procedure LastCategories;

    // POST { name } -> "encontrar ou criar" por nome (sem maiusculas e espacos). 201 criado; 200 { already_existed: true }.
    //   Item 298 (R5-29) do v1: o ARQUIVADO nao volta sozinho -> 409 SUP-ARCHIVED com data { name } (a tela manda desarquivar no cadastro).
    [MVCPath('/find-or-create')]
    [MVCHTTPMethod([httpPOST])]
    procedure FindOrCreate;

    // POST { name, cnpj?, contato_nome?, contato_telefone?, contato_email?, tipo_produto?, observacoes? } -> 201.
    //   Nome repetido: 409 DUP-SUPPLIER, e se o repetido esta arquivado `data.duplicate_archived` traz ele (a tela oferece desarquivar).
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateSupplier;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateSupplier;

    // PUT { archived } -> fornecedor
    [MVCPath('/($id)/archived')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetArchived;

    // DELETE -> so se nenhum lancamento, orcamento ou cotacao usa (409 SUP-IN-USE ou, pelo banco, 409 fornecedor_em_uso: arquive em vez de excluir)
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveSupplier;

    // GET -> { in_use, message? }: o fornecedor esta em uso (lancamentos, lancamentos previstos ou cotacoes)? Item 303 do v1: a tela pergunta
    //   "Excluir?" ou "Arquivar?" de uma vez. Quem nao le o Financeiro (o Gerente) ve so o que a RLS deixa; o DELETE e quem decide.
    [MVCPath('/($id)/use')]
    [MVCHTTPMethod([httpGET])]
    procedure SupplierUse;
  end;

  [MVCPath('/api/v1/finance/config')]
  TFinanceConfigController = class(TTramoController)
  public
    // GET -> { id, saldo_inicial, data_inicio, ... } ou null se o escritorio ainda nao configurou
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure GetConfig;

    // PUT { saldo_inicial, data_inicio? } -> grava (cria ou atualiza a configuracao UNICA do escritorio)
    [MVCPath]
    [MVCHTTPMethod([httpPUT])]
    procedure SaveConfig;
  end;

  [MVCPath('/api/v1/finance/margins')]
  TFinanceMarginsController = class(TTramoController)
  public
    // GET -> { margin_mode: geral|template|categoria, default_expected_margin }
    [MVCPath('/config')]
    [MVCHTTPMethod([httpGET])]
    procedure GetConfig;

    // PUT { margin_mode, default_expected_margin? } (a margem padrao so vale no modo geral)
    [MVCPath('/config')]
    [MVCHTTPMethod([httpPUT])]
    procedure SaveConfig;

    // GET -> modelos de projeto (do sistema e do escritorio): { id, name, is_system, expected_margin }
    [MVCPath('/templates')]
    [MVCHTTPMethod([httpGET])]
    procedure ListTemplates;

    // PUT { expected_margin } -> so modelo do escritorio (422 MARGIN-TEMPLATE-LOCKED se de sistema ou de outro escritorio)
    [MVCPath('/templates/($id)')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetTemplateMargin;

    // GET -> categorias principais de receita: { id, name, expected_margin }
    [MVCPath('/categories')]
    [MVCHTTPMethod([httpGET])]
    procedure ListCategories;

    [MVCPath('/categories/($id)')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetCategoryMargin;

    // POST { expected_margin } -> { count }: leva a margem da categoria tambem aos projetos que ja existem dela
    [MVCPath('/categories/($id)/apply-to-projects')]
    [MVCHTTPMethod([httpPOST])]
    procedure ApplyCategoryToProjects;

    // PUT { expected_margin } -> a margem esperada de UM projeto (a tela do projeto; a regra e a do projeto: manager+)
    [MVCPath('/projects/($id)')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetProjectMargin;
  end;

  [MVCPath('/api/v1/finance/goals')]
  TFinanceGoalsController = class(TTramoController)
  public
    // GET ?ano= -> as metas do ano (cada uma com `metas_categorias` e a categoria de cada linha)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListByYear;

    // GET ?ano=&mes=&tipo= -> a meta do mes (ou null)
    [MVCPath('/one')]
    [MVCHTTPMethod([httpGET])]
    procedure GetOne;

    // PUT { ano, mes, tipo, tipo_meta: geral|por_categoria, valor_meta_geral?, metas_categorias?: [{ categoria_id, valor_meta }] }
    //   -> cria ou substitui a meta do mes, com as categorias, numa transacao so; devolve a meta
    [MVCPath]
    [MVCHTTPMethod([httpPUT])]
    procedure SaveGoal;

    // POST { ano, mes, tipo } -> copia a meta do mes anterior para este mes (404 GOAL-NOT-FOUND se nao houver)
    [MVCPath('/copy-previous')]
    [MVCHTTPMethod([httpPOST])]
    procedure CopyPrevious;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveGoal;
  end;

implementation

uses
  System.SysUtils,
  System.Classes,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoQueryU,
  TramoFinanceCoreU,
  TramoUtilU;

const
  DRE_GROUPS = ',receita_bruta,deducao,custo_direto,remuneracao_socios,despesa_operacional,financeiro,fora_dre,';
  MARGIN_MODES = ',geral,template,categoria,';
  PARCELA_SUFFIX = '\s*\(Parcela \d+/\d+\)\s*$';

  // A categoria e as que descendem dela (ate 2 niveis abaixo): onde o nome antigo pode ter sido copiado.
  SQL_CATEGORY_TREE =
    '(SELECT c.id FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE + ' AND (c.id = CAST(:cid AS uuid) OR ' +
    'c.parent_id = CAST(:cid AS uuid) OR c.parent_id IN (SELECT c2.id FROM public.transaction_categories c2 ' +
    'WHERE c2.parent_id = CAST(:cid AS uuid))))';

  OPTIONAL_SUPPLIER_TEXT: array[0..5] of string = ('cnpj', 'contato_nome', 'contato_telefone', 'contato_email', 'tipo_produto', 'observacoes');

function TipoParam(const ATipo: string): string;
begin
  Result := LowerCase(Trim(ATipo));
  if (Result <> '') and (Result <> 'receita') and (Result <> 'despesa') then
    raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
end;

// Valida dre_group do corpo: '' vira null; fora da lista = 400.
procedure NormalizeDreGroup(const ABody: TJSONObject);
var
  LValue: TJSONValue;
begin
  NullIfEmpty(ABody, 'dre_group');
  LValue := ABody.GetValue('dre_group');
  if LValue = nil then
    Exit;
  if LValue is TJSONNull then
    Exit;
  if not (LValue is TJSONString) or (Pos(',' + TJSONString(LValue).Value + ',', DRE_GROUPS) = 0) then
    raise ETramoHttp.Create(400, 'VAL-DRE', Pt('dre_group inv\u00e1lido'));
end;

// Booleano opcional do corpo; ADefault se ausente; 400 se nao for verdadeiro/falso.
function BodyFlag(const ABody: TJSONObject; const AName: string; const ADefault: Boolean): Boolean;
var
  LValue: TJSONValue;
begin
  Result := ADefault;
  LValue := ABody.GetValue(AName);
  if (LValue = nil) or (LValue is TJSONNull) then
    Exit;
  if not (LValue is TJSONBool) then
    raise ETramoHttp.Create(400, 'VAL-TYPE', Format(Pt('O campo %s deve ser verdadeiro ou falso'), [AName]));
  Result := TJSONBool(LValue).AsBoolean;
end;

function BoolText(const AValue: Boolean): string;
begin
  if AValue then
    Result := 'true'
  else
    Result := 'false';
end;

// Margem esperada do corpo: numero em texto, ou '' (= NULL). Cabe em numeric(5,2).
function MarginValue(const ABody: TJSONObject; const AName: string): string;
var
  LValue: TJSONValue;
  LNumber: Double;
begin
  Result := '';
  LValue := ABody.GetValue(AName);
  if LValue = nil then
    raise ETramoHttp.Create(400, 'VAL-MARGIN', Format(Pt('Informe %s (n\u00famero ou null)'), [AName]));
  if LValue is TJSONNull then
    Exit;
  if not (LValue is TJSONNumber) then
    raise ETramoHttp.Create(400, 'VAL-MARGIN', Format(Pt('O campo %s deve ser um n\u00famero'), [AName]));
  LNumber := TJSONNumber(LValue).AsDouble;
  if (LNumber <= -1000) or (LNumber >= 1000) then
    raise ETramoHttp.Create(400, 'VAL-MARGIN', Pt('A margem esperada deve estar entre -999,99 e 999,99'));
  Result := TJSONNumber(LValue).ToString;
end;

// ====================================================================================================================
// Categorias
// ====================================================================================================================

procedure TCategoriesController.ListCategories;
var
  LCaller: TTramoCaller;
  LTipo: string;
begin
  try
    LCaller := Authenticate;
    LTipo := TipoParam(Context.Request.QueryStringParam('tipo'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT c.* FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE +
      ' AND (CAST(:tipo AS text) = '''' OR c.tipo = CAST(:tipo AS text)) AND (CAST(:root AS text) <> ''true'' OR c.parent_id IS NULL)',
      'x.ordem, x.name, x.id'),
      [TFwkParam.Create('tipo', LTipo), TFwkParam.Create('root', LowerCase(Trim(Context.Request.QueryStringParam('root_only'))))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCategoriesController.DrePeriods;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { A policy transaction_category_dre_periods_select (Bloco 58) entrega as do escritorio; o filtro e por garantia. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(jsonb_build_object(''category_id'', x.category_id, ' +
      '''vale_a_partir_de'', CAST(x.vale_a_partir_de AS text), ''dre_group'', x.dre_group, ''motivo'', x.motivo) ' +
      'ORDER BY x.category_id, x.vale_a_partir_de), CAST(''[]'' AS jsonb)) AS text) AS j FROM (' +
      'SELECT d.category_id, d.vale_a_partir_de, d.dre_group, d.motivo FROM public.transaction_category_dre_periods d ' +
      'WHERE d.office_id = ' + MY_OFFICE + ' ORDER BY d.category_id, d.vale_a_partir_de ' +
      'OFFSET CAST(:o AS integer) LIMIT CAST(:l AS integer)) x',
      [TFwkParam.Create('o', QueryInt('offset', 0, 0, MaxInt)), TFwkParam.Create('l', QueryInt('limit', 1000, 1, 1000))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCategoriesController.EnsureSocioAporte;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LRoot, LProfile: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['root_id', 'profile_id']);
    LRoot := BodyUuid(LBody, 'root_id');
    LProfile := BodyUuid(LBody, 'profile_id');
    if (LRoot = '') or (LProfile = '') then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('Informe root_id e profile_id'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LId: string;
      begin
        RequireRule(ATx, rlFinance);
        // duas abas ao mesmo tempo: a segunda espera e acha a primeira
        AdvisoryLock(ATx, 'socio-aporte|' + LRoot + '|' + LProfile);
        { A funcao roda como quem chama (as regras do Financeiro valem) e recusa com o codigo no HINT (aporte_*). Duas
          consultas: a linha que a funcao cria nao aparece para o resto da MESMA consulta (o retrato e do inicio dela). }
        LId := '';
        if GDb.QueryOne('SELECT CAST(public.ensure_socio_aporte(CAST(:r AS uuid), CAST(:p AS uuid)) AS text) AS id',
          [TFwkParam.Create('r', LRoot), TFwkParam.Create('p', LProfile)], LRow, ATx) then
          try
            LId := VarText(LRow['id']);
          finally
            LRow.Free;
          end;
        if LId = '' then
          raise ETramoHttp.Create(422, 'RULE', Pt('N\u00e3o foi poss\u00edvel achar nem criar o aporte deste s\u00f3cio.'));
        LResult := QueryJson(ATx, 'SELECT CAST(to_jsonb(c) AS text) AS j FROM public.transaction_categories c WHERE c.id = CAST(:id AS uuid)',
          [TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(422, 'RULE', Pt('N\u00e3o foi poss\u00edvel achar nem criar o aporte deste s\u00f3cio.'));
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderRuleException(E);
    end;
  end;
  LBody.Free;
end;

procedure TCategoriesController.GetCategory;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, SqlOne(
      'SELECT c.* FROM public.transaction_categories c WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCategoriesController.CheckCategory;
var
  LCaller: TTramoCaller;
  LTipo, LId: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LTipo := TipoParam(Context.Request.QueryStringParam('tipo'));
    if LTipo = '' then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('Informe o tipo (receita ou despesa)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LObj: TJSONObject;
      begin
        LObj := TJSONObject.Create;
        try
          RequireCategoryType(ATx, LId, LTipo);
          LObj.AddPair('ok', TJSONBool.Create(True));
        except
          on E: ETramoHttp do
          begin
            LObj.AddPair('ok', TJSONBool.Create(False));
            LObj.AddPair('error', E.Message);
            LObj.AddPair('code', E.Code);
          end;
        end;
        LResult := LObj;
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

procedure TCategoriesController.CreateCategory;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LName, LTipo, LIcone, LCor, LParent, LDre: string;
  LExclude, LLink, LExisted: Boolean;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  LExisted := False;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['name', 'tipo', 'icone', 'cor', 'parent_id', 'exclude_from_project_health', 'link_to_supplier', 'dre_group']);
    if LBody.GetValue('name') = nil then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome da categoria \u00e9 obrigat\u00f3rio'));
    TrimRequired(LBody, 'name', 200);
    LName := JsonStr(LBody, 'name');
    LTipo := TipoParam(JsonStr(LBody, 'tipo'));
    LIcone := Trim(JsonStr(LBody, 'icone'));
    LCor := Trim(JsonStr(LBody, 'cor'));
    LParent := BodyUuid(LBody, 'parent_id');
    LExclude := BodyFlag(LBody, 'exclude_from_project_health', False);
    LLink := BodyFlag(LBody, 'link_to_supplier', False);
    NormalizeDreGroup(LBody);
    LDre := JsonStr(LBody, 'dre_group');
    if (LParent = '') and (LTipo = '') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('Informe o tipo (receita ou despesa)'));

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LLevel: Integer;
        LOffice, LTipoFinal, LIconeFinal, LCorFinal, LOrdem: string;
      begin
        RequireRule(ATx, rlFinance);
        LTipoFinal := LTipo;
        LIconeFinal := LIcone;
        LCorFinal := LCor;
        if LParent <> '' then
        begin
          if not GDb.QueryOne('SELECT p.tipo AS tipo, p.icone AS icone, p.cor AS cor, CASE WHEN p.parent_id IS NULL THEN 1 ' +
            'WHEN gp.parent_id IS NULL THEN 2 ELSE 3 END AS lvl FROM public.transaction_categories p ' +
            'LEFT JOIN public.transaction_categories gp ON gp.id = p.parent_id WHERE p.id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE,
            [TFwkParam.Create('id', LParent)], LRow, ATx) then
            raise ETramoHttp.Create(422, 'REF-CATEGORY', Pt('A categoria escolhida n\u00e3o existe mais neste escrit\u00f3rio (foi apagada ou trocada). Escolha a categoria de novo e salve.'));
          try
            LLevel := StrToIntDef(VarText(LRow['lvl']), 1);
            if (LTipoFinal <> '') and (LTipoFinal <> VarText(LRow['tipo'])) then
              raise ETramoHttp.Create(422, 'CAT-TYPE', Pt('A subcategoria deve ter o mesmo tipo da categoria principal.'));
            LTipoFinal := VarText(LRow['tipo']);
            if LIconeFinal = '' then
              LIconeFinal := VarText(LRow['icone']);
            if LCorFinal = '' then
              LCorFinal := VarText(LRow['cor']);
          finally
            LRow.Free;
          end;
          if LLevel >= 3 then
            raise ETramoHttp.Create(422, 'CAT-DEPTH', Pt('N\u00e3o \u00e9 poss\u00edvel criar mais n\u00edveis. Limite de 3 n\u00edveis atingido.'));
        end;
        if LIconeFinal = '' then
          LIconeFinal := 'Circle';
        if LCorFinal = '' then
          LCorFinal := '#3B82F6';

        // Duas telas criando a mesma categoria ao mesmo tempo: a segunda espera e acha a primeira (o front refazia a busca no erro 23505).
        LOffice := MyOfficeId(ATx);
        AdvisoryLock(ATx, 'category|' + LOffice + '|' + LTipoFinal + '|' + LParent);
        LResult := QueryJson(ATx, 'SELECT CAST(to_jsonb(c) || jsonb_build_object(''already_existed'', true) AS text) AS j ' +
          'FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE + ' AND c.tipo = :tipo AND c.parent_id IS NOT DISTINCT FROM ' +
          'CAST(NULLIF(:parent, '''') AS uuid) AND lower(btrim(c.name)) = lower(btrim(:name)) ORDER BY c.created_at, c.id LIMIT 1',
          [TFwkParam.Create('tipo', LTipoFinal), TFwkParam.Create('parent', LParent), TFwkParam.Create('name', LName)]);
        if not (LResult is TJSONNull) then
        begin
          LExisted := True;
          Exit;
        end;
        LResult.Free;
        LResult := nil;

        if GDb.QueryOne('SELECT CAST(coalesce(max(c.ordem), -1) + 1 AS text) AS n FROM public.transaction_categories c ' +
          'WHERE c.office_id = ' + MY_OFFICE + ' AND c.tipo = :tipo', [TFwkParam.Create('tipo', LTipoFinal)], LRow, ATx) then
          try
            LOrdem := VarText(LRow['n']);
          finally
            LRow.Free;
          end;

        LResult := QueryJson(ATx, 'INSERT INTO public.transaction_categories AS c (user_id, office_id, name, tipo, icone, cor, ordem, ' +
          'exclude_from_project_health, link_to_supplier, parent_id, dre_group) VALUES (auth.uid(), ' + MY_OFFICE + ', :name, :tipo, :icone, :cor, ' +
          'CAST(:ordem AS integer), CAST(:ex AS boolean), CAST(:ln AS boolean), CAST(NULLIF(:parent, '''') AS uuid), NULLIF(:dre, '''')) ' +
          'RETURNING CAST(to_jsonb(c) || jsonb_build_object(''already_existed'', false) AS text) AS j',
          [TFwkParam.Create('name', LName), TFwkParam.Create('tipo', LTipoFinal), TFwkParam.Create('icone', LIconeFinal),
           TFwkParam.Create('cor', LCorFinal), TFwkParam.Create('ordem', LOrdem), TFwkParam.Create('ex', BoolText(LExclude)),
           TFwkParam.Create('ln', BoolText(LLink)), TFwkParam.Create('parent', LParent), TFwkParam.Create('dre', LDre)]);
      end);
    if LExisted then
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

// Leva o nome novo da categoria (e das que descendem dela) para onde o antigo foi copiado: o nome do lancamento (mantendo o
// "(Parcela X/Y)"), o projeto avulso das receitas e a descricao do orcamento. So troca o que e igual ao nome antigo (sem diferenca de
// maiusculas e de espacos nas pontas); texto diferente fica como esta. Devolve quantas linhas mudaram.
function RenameCopies(const ATx: IFwkTransaction; const ACategoryId, AOldName, ANewName: string): Integer;
var
  LParams: TArray<TFwkParam>;
begin
  LParams := [TFwkParam.Create('cid', ACategoryId), TFwkParam.Create('old', AOldName), TFwkParam.Create('new', ANewName)];
  Result := GDb.Execute('UPDATE public.lancamentos l SET descricao = CAST(:new AS text) || coalesce(substring(l.descricao from ''' + PARCELA_SUFFIX +
    '''), '''') WHERE l.office_id = ' + MY_OFFICE + ' AND l.categoria_id IN ' + SQL_CATEGORY_TREE +
    ' AND lower(btrim(regexp_replace(l.descricao, ''' + PARCELA_SUFFIX + ''', ''''))) = lower(btrim(CAST(:old AS text)))', LParams, ATx);
  Result := Result + GDb.Execute('UPDATE public.lancamentos l SET projeto_avulso = CAST(:new AS text) WHERE l.office_id = ' + MY_OFFICE +
    ' AND l.categoria_id IN ' + SQL_CATEGORY_TREE + ' AND lower(btrim(l.projeto_avulso)) = lower(btrim(CAST(:old AS text)))', LParams, ATx);
  Result := Result + GDb.Execute('UPDATE public.orcamentos o SET item = CAST(:new AS text) WHERE o.office_id = ' + MY_OFFICE +
    ' AND o.categoria_id IN ' + SQL_CATEGORY_TREE + ' AND lower(btrim(o.item)) = lower(btrim(CAST(:old AS text)))', LParams, ATx);
end;

procedure TCategoriesController.UpdateCategory;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LNewName: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['name', 'icone', 'cor', 'exclude_from_project_health', 'link_to_supplier', 'dre_group']);
    // o front so troca icone e cor quando vem um valor (vazio nao apaga)
    if not BodyHas(LBody, 'icone') or (Trim(JsonStr(LBody, 'icone')) = '') then
      LBody.RemovePair('icone').Free;
    if not BodyHas(LBody, 'cor') or (Trim(JsonStr(LBody, 'cor')) = '') then
      LBody.RemovePair('cor').Free;
    if LBody.GetValue('name') <> nil then
      TrimRequired(LBody, 'name', 200);
    NormalizeDreGroup(LBody);
    LNewName := JsonStr(LBody, 'name');

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LOldName, LTipo, LParent, LSet: string;
        LParams: TArray<TFwkParam>;
        LRenamed: Boolean;
        LCopies: Integer;
        LClash: string;
      begin
        RequireRule(ATx, rlFinance);
        if not GDb.QueryOne('SELECT c.name AS name, c.tipo AS tipo, CAST(c.parent_id AS text) AS parent FROM public.transaction_categories c ' +
          'WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE + ' FOR UPDATE', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('A categoria escolhida n\u00e3o existe mais neste escrit\u00f3rio (foi apagada ou trocada). Escolha a categoria de novo e salve.'));
        try
          LOldName := Trim(VarText(LRow['name']));
          LTipo := VarText(LRow['tipo']);
          LParent := VarText(LRow['parent']);
        finally
          LRow.Free;
        end;

        // Renomear nao junta nada: um nome que ja existe no mesmo lugar (sem diferenca de maiusculas, acentos e espacos) e recusado.
        LRenamed := (LNewName <> '') and (LNewName <> LOldName);
        if LRenamed then
        begin
          if GDb.QueryOne('SELECT s.name AS name FROM public.transaction_categories s WHERE s.office_id = ' + MY_OFFICE + ' AND s.tipo = :tipo ' +
            'AND s.id <> CAST(:id AS uuid) AND s.parent_id IS NOT DISTINCT FROM CAST(NULLIF(:parent, '''') AS uuid) AND ' + NameKey('s.name') +
            ' = ' + NameKey('CAST(:new AS text)') + ' LIMIT 1',
            [TFwkParam.Create('tipo', LTipo), TFwkParam.Create('id', LId), TFwkParam.Create('parent', LParent), TFwkParam.Create('new', LNewName)],
            LRow, ATx) then
            try
              LClash := VarText(LRow['name']);
            finally
              LRow.Free;
            end;
          if LClash <> '' then
            raise ETramoHttp.Create(409, 'CAT-DUP', Format(Pt('J\u00e1 existe ''%s'' aqui.'), [LClash]));
        end;

        LSet := BuildPatch(LBody, [PF('name', pkText), PF('icone', pkText), PF('cor', pkText), PF('exclude_from_project_health', pkBool),
          PF('link_to_supplier', pkBool), PF('dre_group', pkText)], LParams);
        SetLength(LParams, Length(LParams) + 1);
        LParams[High(LParams)] := TFwkParam.Create('id', LId);
        LResult := QueryJson(ATx, 'UPDATE public.transaction_categories c SET ' + LSet + ' WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE +
          ' RETURNING CAST(to_jsonb(c) AS text) AS j', LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        LCopies := 0;
        if LRenamed and (LOldName <> '') then
          LCopies := RenameCopies(ATx, LId, LOldName, LNewName);
        TJSONObject(LResult).AddPair('copies_updated', TJSONNumber.Create(LCopies));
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

// Contagens do que usa a categoria :cid ou uma descendente (o mesmo escritorio).
const
  SQL_TREE_USE =
    'SELECT (SELECT count(*) FROM public.lancamentos l WHERE l.office_id = ' + MY_OFFICE + ' AND l.categoria_id IN ' + SQL_CATEGORY_TREE + ') AS lancamentos, ' +
    '(SELECT count(*) FROM public.orcamentos o WHERE o.office_id = ' + MY_OFFICE + ' AND o.categoria_id IN ' + SQL_CATEGORY_TREE + ') AS orcamentos, ' +
    '(SELECT count(*) FROM public.metas_categorias mc JOIN public.metas_financeiras m ON m.id = mc.meta_id WHERE m.office_id = ' + MY_OFFICE +
    ' AND mc.categoria_id IN ' + SQL_CATEGORY_TREE + ') AS metas, ' +
    '(SELECT count(*) FROM public.projects p WHERE p.office_id = ' + MY_OFFICE + ' AND p.category_id IN ' + SQL_CATEGORY_TREE + ') AS projetos';

procedure TCategoriesController.RemoveCategory;
var
  LCaller: TTramoCaller;
  LId: string;
  LTree: Boolean;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LTree := SameText(Trim(Context.Request.QueryStringParam('tree')), 'true');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LParams: TArray<TFwkParam>;
        LRow: TFwkRow;
        LUse, LDeleted, LStep: Integer;
      begin
        RequireRule(ATx, rlFinance);
        LParams := [TFwkParam.Create('id', LId)];
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.transaction_categories c WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE, LParams) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Categoria n\u00e3o encontrada'));
        if LTree then
        begin
          LUse := 0;
          if GDb.QueryOne('SELECT CAST(u.lancamentos + u.orcamentos + u.metas + u.projetos AS text) AS n FROM (' + SQL_TREE_USE + ') u',
            [TFwkParam.Create('cid', LId)], LRow, ATx) then
            try
              LUse := StrToIntDef(VarText(LRow['n']), 0);
            finally
              LRow.Free;
            end;
          if LUse > 0 then
            raise ETramoHttp.Create(409, 'CAT-IN-USE', Pt('A categoria (ou uma subcategoria dela) est\u00e1 em uso.'));
          // de baixo para cima: os netos, depois os filhos, depois ela (a FK de parent_id nao cascateia)
          LDeleted := 0;
          LStep := GDb.Execute('DELETE FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE + ' AND c.parent_id IN ' +
            '(SELECT c2.id FROM public.transaction_categories c2 WHERE c2.parent_id = CAST(:id AS uuid))', LParams, ATx);
          LDeleted := LDeleted + LStep;
          LStep := GDb.Execute('DELETE FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE + ' AND c.parent_id = CAST(:id AS uuid)', LParams, ATx);
          LDeleted := LDeleted + LStep;
          if RowExists(ATx, 'SELECT 1 AS x FROM public.transaction_categories c WHERE c.parent_id = CAST(:id AS uuid) LIMIT 1', LParams) then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
          if GDb.Execute('DELETE FROM public.transaction_categories c WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE, LParams, ATx) = 0 then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
          LResult := TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)).AddPair('deleted_count', TJSONNumber.Create(LDeleted + 1));
          Exit;
        end;
        if RowExists(ATx, 'SELECT 1 AS x FROM public.transaction_categories c WHERE c.parent_id = CAST(:id AS uuid) LIMIT 1', LParams) then
          raise ETramoHttp.Create(409, 'CAT-HAS-CHILDREN', Pt('Esta categoria n\u00e3o pode ser exclu\u00edda pois tem subcategorias.'));
        if RowExists(ATx, 'SELECT 1 AS x FROM public.lancamentos l WHERE l.categoria_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE + ' LIMIT 1', LParams) then
          raise ETramoHttp.Create(409, 'CAT-IN-USE', Pt('Esta categoria n\u00e3o pode ser exclu\u00edda pois est\u00e1 sendo usada por lan\u00e7amentos.'));
        if RowExists(ATx, 'SELECT 1 AS x FROM public.orcamentos o WHERE o.categoria_id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE + ' LIMIT 1', LParams) then
          raise ETramoHttp.Create(409, 'CAT-IN-USE', Pt('Esta categoria n\u00e3o pode ser exclu\u00edda pois est\u00e1 sendo usada por or\u00e7amentos.'));
        if RowExists(ATx, 'SELECT 1 AS x FROM public.projects p WHERE p.category_id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE + ' LIMIT 1', LParams) then
          raise ETramoHttp.Create(409, 'CAT-IN-USE', Pt('Esta categoria n\u00e3o pode ser exclu\u00edda pois est\u00e1 sendo usada por projetos.'));
        LResult := QueryJson(ATx, 'DELETE FROM public.transaction_categories c WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE +
          ' RETURNING CAST(jsonb_build_object(''deleted'', true, ''deleted_count'', 1) AS text) AS j', LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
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

procedure TCategoriesController.DeleteImpact;
var
  LCaller: TTramoCaller;
  LId: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RenderOk(JsonAsUserFound(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''descendentes'', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.name) FROM public.transaction_categories d ' +
      'WHERE d.id IN ' + SQL_CATEGORY_TREE + ' AND d.id <> CAST(:cid AS uuid)), CAST(''[]'' AS jsonb)), ' +
      '''lancamentos'', u.lancamentos, ''orcamentos'', u.orcamentos, ''metas'', u.metas, ''projetos'', u.projetos) AS text) AS j ' +
      'FROM (' + SQL_TREE_USE + ') u WHERE EXISTS (SELECT 1 FROM public.transaction_categories c WHERE c.id = CAST(:cid AS uuid) AND c.office_id = ' + MY_OFFICE + ')',
      [TFwkParam.Create('cid', LId)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TCategoriesController.EnsureSupplierDespesa;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LRoot, LSupplier: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['root_id', 'supplier_id']);
    LRoot := BodyUuid(LBody, 'root_id');
    LSupplier := BodyUuid(LBody, 'supplier_id');
    if (LRoot = '') or (LSupplier = '') then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('Informe root_id e supplier_id'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LParams: TArray<TFwkParam>;
      begin
        RequireRule(ATx, rlFinance);
        LParams := [TFwkParam.Create('r', LRoot), TFwkParam.Create('s', LSupplier)];
        { Cada conferencia recebe SO o parametro que usa: parametro a mais e erro no FireDAC ("Parameter 's' not found")
          e virava 500 em toda chamada (relato do Pedro, 05/12/2026; ACHADOS-DELPHI achado 14). }
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.transaction_categories c WHERE c.id = CAST(:r AS uuid) AND c.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('r', LRoot)]) then
          raise ETramoHttp.Create(422, 'REF-CATEGORY', Pt('A categoria escolhida n\u00e3o existe mais neste escrit\u00f3rio (foi apagada ou trocada). Escolha a categoria de novo e salve.'));
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.suppliers s WHERE s.id = CAST(:s AS uuid) AND s.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('s', LSupplier)]) then
          raise ETramoHttp.Create(422, 'REF-SUPPLIER', Pt('Este fornecedor n\u00e3o est\u00e1 no cadastro deste escrit\u00f3rio.'));
        // duas abas ao mesmo tempo: a segunda espera e acha a primeira
        AdvisoryLock(ATx, 'supplier-despesa|' + LRoot + '|' + LSupplier);
        // 1) a que ja existe
        LResult := QueryJson(ATx, 'SELECT CAST(to_jsonb(c) AS text) AS j FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE +
          ' AND c.parent_id = CAST(:r AS uuid) AND c.supplier_id = CAST(:s AS uuid) LIMIT 1', LParams);
        if not (LResult is TJSONNull) then
          Exit;
        { Free + nil: se a consulta seguinte falhar (ex.: o gatilho recusa), o except la fora chama LResult.Free; sem o nil
          era a liberacao dupla que derrubava a API inteira (EAccessViolation, achado 19). }
        FreeAndNil(LResult);
        // 2) a Despesa de antes com o mesmo nome passa a ser ligada (nao nasce uma copia)
        LResult := QueryJson(ATx, 'UPDATE public.transaction_categories c SET supplier_id = CAST(:s AS uuid) WHERE c.id = (SELECT d.id FROM ' +
          'public.transaction_categories d JOIN public.suppliers s ON s.id = CAST(:s AS uuid) WHERE d.office_id = ' + MY_OFFICE +
          ' AND d.parent_id = CAST(:r AS uuid) AND d.supplier_id IS NULL AND lower(btrim(d.name)) = lower(btrim(s.name)) ORDER BY d.created_at, d.id LIMIT 1) ' +
          'RETURNING CAST(to_jsonb(c) AS text) AS j', LParams);
        if not (LResult is TJSONNull) then
          Exit;
        FreeAndNil(LResult);
        // 3) uma nova, com o tipo, o icone e a cor da principal; o nome vem do cadastro
        LResult := QueryJson(ATx, 'INSERT INTO public.transaction_categories AS c (user_id, office_id, name, tipo, icone, cor, ordem, parent_id, supplier_id, ' +
          'exclude_from_project_health, link_to_supplier) SELECT auth.uid(), p.office_id, s.name, p.tipo, p.icone, p.cor, ' +
          '(SELECT coalesce(max(x.ordem), -1) + 1 FROM public.transaction_categories x WHERE x.office_id = p.office_id AND x.tipo = p.tipo), ' +
          'p.id, s.id, false, false FROM public.transaction_categories p JOIN public.suppliers s ON s.id = CAST(:s AS uuid) ' +
          'WHERE p.id = CAST(:r AS uuid) AND p.office_id = ' + MY_OFFICE + ' RETURNING CAST(to_jsonb(c) AS text) AS j', LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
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

type
  TSeed = record
    Name, Tipo, Icone, Cor, Dre, Key: string;
  end;

function Seed(const AName, ATipo, AIcone, ACor, ADre, AKey: string): TSeed;
begin
  Result.Name := AName;
  Result.Tipo := ATipo;
  Result.Icone := AIcone;
  Result.Cor := ACor;
  Result.Dre := ADre;
  Result.Key := AKey;
end;

procedure TCategoriesController.SeedDefaults;
var
  LCaller: TTramoCaller;
  LResult: TJSONObject;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LDone: Boolean;
        LSeeds: TArray<TSeed>;
        LSeed: TSeed;
      begin
        RequireRule(ATx, rlFinance);
        // Item 298 (D6) do v1: a raiz Equipe (o gatilho a cria sem grupo) entra na DRE como custo direto
        GDb.Execute('UPDATE public.transaction_categories c SET dre_group = ''custo_direto'' WHERE c.office_id = ' + MY_OFFICE +
          ' AND c.system_key = ''equipe'' AND c.parent_id IS NULL AND c.dre_group IS NULL', nil, ATx);
        // A linha do escritorio fica travada: duas telas abertas pela primeira vez ao mesmo tempo semeiam uma vez so.
        LDone := True;
        if GDb.QueryOne('SELECT CAST(o.default_categories_seeded_at IS NOT NULL AS text) AS done FROM public.offices o WHERE o.id = ' + MY_OFFICE +
          ' FOR UPDATE', nil, LRow, ATx) then
          try
            LDone := SameText(VarText(LRow['done']), 'true');
          finally
            LRow.Free;
          end;
        if LDone then
        begin
          LResult.AddPair('seeded', TJSONBool.Create(False));
          Exit;
        end;

        LSeeds := [
          Seed('Projeto de Arquitetura', 'receita', 'Building', '#10B981', 'receita_bruta', ''),
          Seed('Projeto de Interiores', 'receita', 'Home', '#34D399', 'receita_bruta', ''),
          Seed('Consultorias', 'receita', 'Users', '#6EE7B7', 'receita_bruta', ''),
          Seed(Pt('Administra\u00e7\u00e3o de Obras'), 'receita', 'HardHat', '#059669', 'receita_bruta', ''),
          Seed('Outros', 'receita', 'Circle', '#047857', 'receita_bruta', ''),
          // Item 298 (ajuste 3) do v1: entra no caixa, nao na receita. Bloco 56: a raiz e marcada (aportes_socios) e fica
          // fora da saude do projeto, como a do banco (fn_offices_seed_default_categories)
          Seed(Pt('Aportes dos s\u00f3cios'), 'receita', 'PiggyBank', '#A7F3D0', 'fora_dre', 'aportes_socios'),
          Seed('Equipe', 'despesa', 'Users', '#EF4444', 'custo_direto', 'equipe'),
          Seed('Operacionais e Administrativos', 'despesa', 'FileText', '#F87171', 'despesa_operacional', ''),
          Seed('Software e Tecnologia', 'despesa', 'Laptop', '#DC2626', 'despesa_operacional', ''),
          Seed('Marketing e Comercial', 'despesa', 'TrendingUp', '#B91C1C', 'despesa_operacional', ''),
          Seed(Pt('Impostos e Servi\u00e7os Fiscais'), 'despesa', 'DollarSign', '#991B1B', 'deducao', '')];

        for LSeed in LSeeds do
          // "Equipe" e achada pela chave do sistema (o gatilho do banco pode ja ter criado a raiz); as outras, pelo nome em qualquer
          // nivel; "Aportes dos socios", pela chave ou pelo nome (a antiga sem a marca nao ganha uma copia).
          GDb.Execute('INSERT INTO public.transaction_categories (user_id, office_id, name, tipo, icone, cor, ordem, dre_group, system_key, ' +
            'exclude_from_project_health, link_to_supplier) SELECT auth.uid(), ' + MY_OFFICE + ', CAST(:name AS text), CAST(:tipo AS text), ' +
            'CAST(:icone AS text), CAST(:cor AS text), (SELECT coalesce(max(c.ordem), -1) + 1 FROM public.transaction_categories c ' +
            'WHERE c.office_id = ' + MY_OFFICE + ' AND c.tipo = CAST(:tipo AS text)), CAST(:dre AS text), NULLIF(CAST(:key AS text), ''''), ' +
            'CAST(:key AS text) = ''aportes_socios'', false ' +
            'WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE + ' AND c.tipo = CAST(:tipo AS text) AND ' +
            '((CAST(:key AS text) <> '''' AND c.system_key = CAST(:key AS text)) OR ' +
            '(CAST(:key AS text) IN ('''', ''aportes_socios'') AND lower(c.name) = lower(CAST(:name AS text)))))',
            [TFwkParam.Create('name', LSeed.Name), TFwkParam.Create('tipo', LSeed.Tipo), TFwkParam.Create('icone', LSeed.Icone),
             TFwkParam.Create('cor', LSeed.Cor), TFwkParam.Create('dre', LSeed.Dre), TFwkParam.Create('key', LSeed.Key)], ATx);

        GDb.Execute('UPDATE public.offices SET default_categories_seeded_at = now() WHERE id = ' + MY_OFFICE, nil, ATx);
        LResult.AddPair('seeded', TJSONBool.Create(True));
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

// ====================================================================================================================
// Fornecedores
// ====================================================================================================================

function SupplierFields: TArray<TPatchField>;
begin
  SetLength(Result, 8);
  // Bloco 43 do v1: os tipos do fornecedor sao setores da lista das Cotacoes, pelo id (o banco preenche tipo_produto com os nomes)
  Result[7] := PF('quote_sector_ids', pkUuidArray);
  Result[0] := PF('name', pkText);
  Result[1] := PF('cnpj', pkText);
  Result[2] := PF('contato_nome', pkText);
  Result[3] := PF('contato_telefone', pkText);
  Result[4] := PF('contato_email', pkText);
  Result[5] := PF('tipo_produto', pkText);
  Result[6] := PF('observacoes', pkText);
end;

procedure TSuppliersController.ListSuppliers;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT s.* FROM public.suppliers s WHERE s.office_id = ' + MY_OFFICE + ' AND (CAST(:inc AS text) = ''true'' OR s.archived = false)',
      'x.name, x.id'),
      [TFwkParam.Create('inc', LowerCase(Trim(Context.Request.QueryStringParam('include_archived'))))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TSuppliersController.LastCategories;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(coalesce(jsonb_object_agg(CAST(t.fornecedor_id AS text), t.categoria_id), jsonb_build_object()) AS text) AS j FROM (' +
      'SELECT DISTINCT ON (l.fornecedor_id) l.fornecedor_id, l.categoria_id FROM public.lancamentos l WHERE l.office_id = ' + MY_OFFICE +
      ' AND l.fornecedor_id IS NOT NULL AND l.categoria_id IS NOT NULL ORDER BY l.fornecedor_id, l.data_transacao DESC, l.created_at DESC) t', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TSuppliersController.FindOrCreate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LName: string;
  LResult: TJSONValue;
  LCreated: Boolean;
begin
  LBody := nil;
  LResult := nil;
  LCreated := False;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['name']);
    LName := Trim(JsonStr(LBody, 'name'));
    if LName = '' then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Nome do fornecedor n\u00e3o pode ser vazio'));
    if Length(LName) > 200 then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome do fornecedor aceita at\u00e9 200 caracteres'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LId, LArchived: string;
      begin
        RequireRule(ATx, rlClientsWrite);
        AdvisoryLock(ATx, 'supplier|' + MyOfficeId(ATx) + '|' + LowerCase(LName));
        LId := '';
        LArchived := '';
        if GDb.QueryOne('SELECT CAST(s.id AS text) AS id, CAST(s.archived AS text) AS archived FROM public.suppliers s WHERE s.office_id = ' + MY_OFFICE +
          ' AND lower(btrim(s.name)) = lower(CAST(:name AS text)) ORDER BY s.created_at, s.id LIMIT 1', [TFwkParam.Create('name', LName)], LRow, ATx) then
          try
            LId := VarText(LRow['id']);
            LArchived := VarText(LRow['archived']);
          finally
            LRow.Free;
          end;
        if LId = '' then
        begin
          LResult := QueryJson(ATx, 'INSERT INTO public.suppliers AS s (office_id, user_id, name) VALUES (' + MY_OFFICE + ', auth.uid(), :name) ' +
            'RETURNING CAST(to_jsonb(s) AS text) AS j', [TFwkParam.Create('name', LName)]);
          LCreated := True;
        end
        else if SameText(LArchived, 'true') then
          raise ETramoHttp.CreateData(409, 'SUP-ARCHIVED', Pt('Este fornecedor est\u00e1 arquivado. Desarquive no cadastro de fornecedores para us\u00e1-lo de novo.'),
            TJSONObject.Create.AddPair('name', LName))
        else
          LResult := QueryJson(ATx, 'SELECT CAST(to_jsonb(s) || jsonb_build_object(''already_existed'', true) AS text) AS j FROM public.suppliers s ' +
            'WHERE s.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
      end);
    if LCreated then
      RenderCreated(LResult)
    else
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

procedure TSuppliersController.CreateSupplier;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCols, LVals, LName: string;
  LParams: TArray<TFwkParam>;
  LResult, LDuplicate: TJSONValue;
  LWrap: TJSONObject;
  I: Integer;
begin
  LBody := nil;
  LResult := nil;
  LDuplicate := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('name') = nil then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Nome \u00e9 obrigat\u00f3rio'));
    TrimRequired(LBody, 'name', 200);
    LName := JsonStr(LBody, 'name');
    for I := Low(OPTIONAL_SUPPLIER_TEXT) to High(OPTIONAL_SUPPLIER_TEXT) do
      NullIfEmpty(LBody, OPTIONAL_SUPPLIER_TEXT[I]);
    BuildInsert(LBody, SupplierFields, LCols, LVals, LParams);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlClientsWrite);
        AdvisoryLock(ATx, 'supplier|' + MyOfficeId(ATx) + '|' + LowerCase(LName));
        LDuplicate := QueryJson(ATx, SqlOne('SELECT s.* FROM public.suppliers s WHERE s.office_id = ' + MY_OFFICE +
          ' AND lower(btrim(s.name)) = lower(CAST(:name AS text)) ORDER BY s.created_at, s.id LIMIT 1'), [TFwkParam.Create('name', LName)]);
        if not (LDuplicate is TJSONNull) then
          Exit;
        LDuplicate.Free;
        LDuplicate := nil;
        LResult := QueryJson(ATx, 'INSERT INTO public.suppliers AS s (office_id, user_id, ' + LCols + ') VALUES (' + MY_OFFICE + ', auth.uid(), ' + LVals +
          ') RETURNING CAST(to_jsonb(s) AS text) AS j', LParams);
      end);
    if LDuplicate <> nil then
    begin
      if (TJSONObject(LDuplicate).GetValue('archived') is TJSONBool) and TJSONBool(TJSONObject(LDuplicate).GetValue('archived')).AsBoolean then
      begin
        // o repetido esta arquivado: a tela oferece desarquivar, entao ele vai junto
        LWrap := TJSONObject.Create;
        LWrap.AddPair('duplicate_archived', LDuplicate);
        LDuplicate := nil;
        RenderFailData(409, 'DUP-SUPPLIER', Pt('J\u00e1 existe um fornecedor com esse nome.'), LWrap);
      end
      else
      begin
        LDuplicate.Free;
        LDuplicate := nil;
        RenderFail(409, 'DUP-SUPPLIER', Pt('J\u00e1 existe um fornecedor com esse nome.'));
      end;
    end
    else
    begin
      RenderCreated(LResult);
      LResult := nil;
    end;
  except
    on E: Exception do
    begin
      LResult.Free;
      LDuplicate.Free;
      if PgSqlState(E) = '23505' then
        RenderFail(409, 'DUP-SUPPLIER', Pt('J\u00e1 existe um fornecedor com esse nome.'))
      else
        RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TSuppliersController.UpdateSupplier;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet, LName, LId: string;
  LResult: TJSONValue;
  I: Integer;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    if LBody.GetValue('name') <> nil then
      TrimRequired(LBody, 'name', 200);
    LName := JsonStr(LBody, 'name');
    for I := Low(OPTIONAL_SUPPLIER_TEXT) to High(OPTIONAL_SUPPLIER_TEXT) do
      NullIfEmpty(LBody, OPTIONAL_SUPPLIER_TEXT[I]);
    LSet := BuildPatch(LBody, SupplierFields, LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', LId);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlClientsWrite);
        if (LName <> '') and RowExists(ATx, 'SELECT 1 AS x FROM public.suppliers o WHERE o.office_id = ' + MY_OFFICE +
          ' AND o.id <> CAST(:id AS uuid) AND lower(btrim(o.name)) = lower(CAST(:name AS text))',
          [TFwkParam.Create('id', LId), TFwkParam.Create('name', LName)]) then
          raise ETramoHttp.Create(409, 'DUP-SUPPLIER', Pt('J\u00e1 existe um fornecedor com esse nome.'));
        LResult := QueryJson(ATx, 'UPDATE public.suppliers s SET ' + LSet + ', updated_at = now() WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' +
          MY_OFFICE + ' RETURNING CAST(to_jsonb(s) AS text) AS j', LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Registro n\u00e3o encontrado ou sem permiss\u00e3o'));
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if PgSqlState(E) = '23505' then
        RenderFail(409, 'DUP-SUPPLIER', Pt('J\u00e1 existe um fornecedor com esse nome.'))
      else
        RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TSuppliersController.SetArchived;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LArchived: Boolean;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['archived']);
    if not (LBody.GetValue('archived') is TJSONBool) then
      raise ETramoHttp.Create(400, 'VAL-TYPE', Pt('Informe archived (verdadeiro ou falso)'));
    LArchived := TJSONBool(LBody.GetValue('archived')).AsBoolean;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlClientsWrite,
      'UPDATE public.suppliers s SET archived = CAST(:a AS boolean), updated_at = now() WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(to_jsonb(s) AS text) AS j', [TFwkParam.Create('a', BoolText(LArchived)), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TSuppliersController.SupplierUse;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlClientsWrite,
      'SELECT CAST(CASE ' +
      'WHEN EXISTS (SELECT 1 FROM public.lancamentos l WHERE l.fornecedor_id = s.id AND l.office_id = s.office_id) THEN jsonb_build_object(''in_use'', true, ''message'', ' +
      'CAST(:m1 AS text)) ' +
      'WHEN EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.fornecedor_id = s.id AND o.office_id = s.office_id) THEN jsonb_build_object(''in_use'', true, ''message'', ' +
      'CAST(:m2 AS text)) ' +
      'WHEN EXISTS (SELECT 1 FROM public.project_quotes q WHERE q.supplier_id = s.id AND q.office_id = s.office_id) THEN jsonb_build_object(''in_use'', true, ''message'', ' +
      'CAST(:m3 AS text)) ' +
      'ELSE jsonb_build_object(''in_use'', false) END AS text) AS j FROM public.suppliers s WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('id', PathUuid('id')),
       TFwkParam.Create('m1', Pt('Este fornecedor n\u00e3o pode ser exclu\u00eddo pois est\u00e1 sendo usado por lan\u00e7amentos. Arquive-o em vez de excluir.')),
       TFwkParam.Create('m2', Pt('Este fornecedor n\u00e3o pode ser exclu\u00eddo pois est\u00e1 sendo usado por lan\u00e7amentos previstos (Or\u00e7amento). Arquive-o em vez de excluir.')),
       TFwkParam.Create('m3', Pt('Este fornecedor tem cota\u00e7\u00f5es num projeto e n\u00e3o pode ser exclu\u00eddo. Arquive-o em vez de excluir.'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TSuppliersController.RemoveSupplier;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlClientsWrite,
      'DELETE FROM public.suppliers s WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      // lancamentos e orcamentos apontam para o fornecedor sem cascata: o proprio banco recusa (e o gerente nem enxerga os lancamentos pela RLS)
      // com a dica do Bloco 2 (fornecedor_em_uso) vai a mensagem do banco; sem ela, a de sempre
      if (PgSqlState(E) = '23503') and (PgHint(E) = '') then
        RenderFail(409, 'SUP-IN-USE', Pt('Este fornecedor n\u00e3o pode ser exclu\u00eddo pois est\u00e1 sendo usado por lan\u00e7amentos. Arquive-o em vez de excluir.'))
      else
        RenderException(E);
  end;
end;

// ====================================================================================================================
// Configuracao financeira (saldo inicial)
// ====================================================================================================================

procedure TFinanceConfigController.GetConfig;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlOne(
      'SELECT f.* FROM public.configuracoes_financeiras f WHERE f.office_id = ' + MY_OFFICE + ' ORDER BY f.created_at, f.id LIMIT 1'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceConfigController.SaveConfig;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LSaldo, LDate: string;
  LValue: TJSONValue;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['saldo_inicial', 'data_inicio']);
    LValue := LBody.GetValue('saldo_inicial');
    if not (LValue is TJSONNumber) then
      raise ETramoHttp.Create(400, 'VAL-SALDO', Pt('Saldo inicial \u00e9 obrigat\u00f3rio'));
    LSaldo := TJSONNumber(LValue).ToString;
    LDate := BodyDate(LBody, 'data_inicio');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LId: string;
      begin
        RequireRule(ATx, rlFinance);
        // a configuracao e UMA por escritorio, mas o banco nao tem indice unico: a trava evita duas linhas se duas telas salvam juntas
        AdvisoryLock(ATx, 'finance-config|' + MyOfficeId(ATx));
        LId := '';
        if GDb.QueryOne('SELECT CAST(f.id AS text) AS id FROM public.configuracoes_financeiras f WHERE f.office_id = ' + MY_OFFICE +
          ' ORDER BY f.created_at, f.id LIMIT 1', nil, LRow, ATx) then
          try
            LId := VarText(LRow['id']);
          finally
            LRow.Free;
          end;
        if LId <> '' then
          LResult := QueryJson(ATx, 'UPDATE public.configuracoes_financeiras f SET data_inicio = CAST(NULLIF(:d, '''') AS date), ' +
            'saldo_inicial = CAST(:s AS numeric), updated_at = now() WHERE f.id = CAST(:id AS uuid) AND f.office_id = ' + MY_OFFICE +
            ' RETURNING CAST(to_jsonb(f) AS text) AS j',
            [TFwkParam.Create('d', LDate), TFwkParam.Create('s', LSaldo), TFwkParam.Create('id', LId)])
        else
          LResult := QueryJson(ATx, 'INSERT INTO public.configuracoes_financeiras AS f (user_id, office_id, data_inicio, saldo_inicial) VALUES (' +
            'auth.uid(), ' + MY_OFFICE + ', CAST(NULLIF(:d, '''') AS date), CAST(:s AS numeric)) RETURNING CAST(to_jsonb(f) AS text) AS j',
            [TFwkParam.Create('d', LDate), TFwkParam.Create('s', LSaldo)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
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

// ====================================================================================================================
// Margens esperadas
// ====================================================================================================================

procedure TFinanceMarginsController.GetConfig;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlFinance, SqlOne(
      'SELECT coalesce(o.margin_mode, ''geral'') AS margin_mode, o.default_expected_margin FROM public.offices o WHERE o.id = ' + MY_OFFICE), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceMarginsController.SaveConfig;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LMode, LMargin: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['margin_mode', 'default_expected_margin']);
    LMode := LowerCase(Trim(JsonStr(LBody, 'margin_mode')));
    if Pos(',' + LMode + ',', MARGIN_MODES) = 0 then
      raise ETramoHttp.Create(400, 'VAL-MODE', Pt('margin_mode deve ser geral, template ou categoria'));
    if LBody.GetValue('default_expected_margin') = nil then
      LBody.AddPair('default_expected_margin', TJSONNull.Create);
    LMargin := MarginValue(LBody, 'default_expected_margin');
    // a margem padrao so vale no modo geral; nos outros a margem vem do modelo ou da categoria
    RenderOk(JsonAsUserFound(LCaller.UserId, rlFinance,
      'UPDATE public.offices o SET margin_mode = CAST(:mode AS text), default_expected_margin = CASE WHEN CAST(:mode AS text) = ''geral'' THEN CAST(NULLIF(:m, '''') AS numeric) ELSE NULL END ' +
      'WHERE o.id = ' + MY_OFFICE + ' RETURNING CAST(jsonb_build_object(''margin_mode'', o.margin_mode, ''default_expected_margin'', o.default_expected_margin) AS text) AS j',
      [TFwkParam.Create('mode', LMode), TFwkParam.Create('m', LMargin)], True));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TFinanceMarginsController.ListTemplates;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    // Bloco 29 do v1: o modelo do Tramo (sistema) e de todos os escritorios; a margem de cada escritorio para ele fica em office_template_margins
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT t.id, t.name, coalesce(t.is_system, false) AS is_system, CASE WHEN coalesce(t.is_system, false) THEN ' +
      '(SELECT m.expected_margin FROM public.office_template_margins m WHERE m.office_id = ' + MY_OFFICE + ' AND m.template_id = t.id) ' +
      'ELSE t.expected_margin END AS expected_margin FROM public.project_templates t',
      'x.is_system DESC, x.name, x.id'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceMarginsController.SetTemplateMargin;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LMargin, LId: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['expected_margin']);
    LMargin := MarginValue(LBody, 'expected_margin');
    // modelo do escritorio: a margem fica nele; modelo do Tramo (sistema): na margem do escritorio para ele (Bloco 29 do v1)
    // Duas escritas na mesma transacao (o FireDAC abre "WITH x AS (INSERT/UPDATE ...)" como cursor e o Postgres recusa):
    // primeiro o modelo do escritorio; se nao for dele, a margem do escritorio para o modelo de sistema.
    LResult := nil;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlFinance);
        LResult := QueryJson(ATx, 'UPDATE public.project_templates t SET expected_margin = CAST(NULLIF(:m, '''') AS numeric) ' +
          'WHERE t.id = CAST(:id AS uuid) AND t.office_id = ' + MY_OFFICE + ' AND NOT coalesce(t.is_system, false) ' +
          'RETURNING CAST(jsonb_build_object(''id'', t.id, ''expected_margin'', t.expected_margin) AS text) AS j',
          [TFwkParam.Create('m', LMargin), TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
        begin
          FreeAndNil(LResult); { nil: se o INSERT falhar, o except la fora nao libera de novo (achado 19) }
          LResult := QueryJson(ATx, 'INSERT INTO public.office_template_margins AS m (office_id, template_id, expected_margin) SELECT ' +
            MY_OFFICE + ', t.id, CAST(NULLIF(:m, '''') AS numeric) FROM public.project_templates t ' +
            'WHERE t.id = CAST(:id AS uuid) AND coalesce(t.is_system, false) ' +
            'ON CONFLICT (office_id, template_id) DO UPDATE SET expected_margin = EXCLUDED.expected_margin ' +
            'RETURNING CAST(jsonb_build_object(''id'', m.template_id, ''expected_margin'', m.expected_margin) AS text) AS j',
            [TFwkParam.Create('m', LMargin), TFwkParam.Create('id', LId)]);
        end;
      end);
    if LResult is TJSONNull then
    begin
      LResult.Free;
      raise ETramoHttp.Create(422, 'MARGIN-TEMPLATE-LOCKED', Pt('Este modelo n\u00e3o pode ser alterado (modelo de sistema ou de outro escrit\u00f3rio).'));
    end;
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TFinanceMarginsController.ListCategories;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT c.id, c.name, c.expected_margin, c.ordem FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE +
      ' AND c.tipo = ''receita'' AND c.parent_id IS NULL', 'x.ordem, x.name, x.id'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceMarginsController.SetCategoryMargin;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['expected_margin']);
    RenderOk(JsonAsUserFound(LCaller.UserId, rlFinance,
      'UPDATE public.transaction_categories c SET expected_margin = CAST(NULLIF(:m, '''') AS numeric) WHERE c.id = CAST(:id AS uuid) AND c.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''id'', c.id, ''expected_margin'', c.expected_margin) AS text) AS j',
      [TFwkParam.Create('m', MarginValue(LBody, 'expected_margin')), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TFinanceMarginsController.ApplyCategoryToProjects;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCount: Integer;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['expected_margin']);
    LCount := ExecAsUser(LCaller.UserId, rlFinance,
      'UPDATE public.projects p SET expected_margin = CAST(NULLIF(:m, '''') AS numeric) WHERE p.category_id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('m', MarginValue(LBody, 'expected_margin')), TFwkParam.Create('id', PathUuid('id'))]);
    LResult := TJSONObject.Create;
    LResult.AddPair('count', TJSONNumber.Create(LCount));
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

procedure TFinanceMarginsController.SetProjectMargin;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['expected_margin']);
    RenderOk(JsonAsUserFound(LCaller.UserId, rlProjectsManage,
      'UPDATE public.projects p SET expected_margin = CAST(NULLIF(:m, '''') AS numeric) WHERE p.id = CAST(:id AS uuid) AND p.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''id'', p.id, ''expected_margin'', p.expected_margin) AS text) AS j',
      [TFwkParam.Create('m', MarginValue(LBody, 'expected_margin')), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

// ====================================================================================================================
// Metas
// ====================================================================================================================

const
  // A meta com as linhas por categoria e o nome/cor/icone de cada categoria, como o PostgREST entregava.
  GOAL_COLUMNS =
    'm.*, coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', mc.id, ''categoria_id'', mc.categoria_id, ''valor_meta'', mc.valor_meta, ' +
    '''created_at'', mc.created_at, ''categoria'', (SELECT jsonb_build_object(''name'', c.name, ''cor'', c.cor, ''icone'', c.icone) ' +
    'FROM public.transaction_categories c WHERE c.id = mc.categoria_id)) ORDER BY mc.created_at, mc.id) ' +
    'FROM public.metas_categorias mc WHERE mc.meta_id = m.id), CAST(''[]'' AS jsonb)) AS metas_categorias';

function GoalJson(const ATx: IFwkTransaction; const AId: string): TJSONValue;
begin
  Result := QueryJson(ATx, SqlOne('SELECT ' + GOAL_COLUMNS + ' FROM public.metas_financeiras m WHERE m.id = CAST(:id AS uuid) AND m.office_id = ' + MY_OFFICE),
    [TFwkParam.Create('id', AId)]);
end;

function GoalTipo(const AText: string): string;
begin
  Result := LowerCase(Trim(AText));
  if (Result <> 'receita') and (Result <> 'despesa') then
    raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
end;

// Cria ou substitui a meta do mes (e as linhas por categoria). Dentro de RunAsUser. Devolve o id da meta.
function UpsertGoal(const ATx: IFwkTransaction; const AAno, AMes: Integer; const ATipo, ATipoMeta, AValorGeral: string;
  const ACategories: TJSONArray): string;
var
  LRow: TFwkRow;
  LItem: TJSONValue;
  LIds, LId: string;
  LCount, LDistinct: Integer;
  LSeen: TStringList;
begin
  AdvisoryLock(ATx, Format('goal|%s|%d|%d|%s', [MyOfficeId(ATx), AAno, AMes, ATipo]));
  LId := '';
  if GDb.QueryOne('SELECT CAST(m.id AS text) AS id FROM public.metas_financeiras m WHERE m.office_id = ' + MY_OFFICE +
    ' AND m.ano = CAST(:ano AS integer) AND m.mes = CAST(:mes AS integer) AND m.tipo = :tipo ORDER BY m.created_at, m.id LIMIT 1',
    [TFwkParam.Create('ano', AAno), TFwkParam.Create('mes', AMes), TFwkParam.Create('tipo', ATipo)], LRow, ATx) then
    try
      LId := VarText(LRow['id']);
    finally
      LRow.Free;
    end;

  // as categorias da meta tem de ser deste escritorio (a FK so confere que existem)
  LIds := '';
  LCount := 0;
  if ACategories <> nil then
  begin
    LSeen := TStringList.Create;
    try
      LSeen.Sorted := True;
      LSeen.Duplicates := dupIgnore;
      for LItem in ACategories do
      begin
        Inc(LCount);
        if LIds <> '' then
          LIds := LIds + ',';
        LIds := LIds + LowerCase(JsonStr(TJSONObject(LItem), 'categoria_id'));
        LSeen.Add(LowerCase(JsonStr(TJSONObject(LItem), 'categoria_id')));
      end;
      LDistinct := LSeen.Count;
    finally
      LSeen.Free;
    end;
    if LDistinct <> LCount then
      raise ETramoHttp.Create(422, 'GOAL-DUP-CATEGORY', Pt('A mesma categoria aparece mais de uma vez na meta.'));
    if (LCount > 0) and (ATipoMeta = 'por_categoria') then
      if not GDb.QueryOne('SELECT 1 AS x FROM (SELECT count(*) AS n FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE +
        ' AND c.id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))) q WHERE q.n = CAST(:n AS bigint)',
        [TFwkParam.Create('ids', LIds), TFwkParam.Create('n', LCount)], LRow, ATx) then
        raise ETramoHttp.Create(422, 'REF-CATEGORY', Pt('A categoria escolhida n\u00e3o existe mais neste escrit\u00f3rio (foi apagada ou trocada). Escolha a categoria de novo e salve.'))
      else
        LRow.Free;
  end;

  if LId <> '' then
  begin
    GDb.Execute('UPDATE public.metas_financeiras m SET tipo_meta = :tm, valor_meta_geral = CAST(:vg AS numeric), updated_at = now() ' +
      'WHERE m.id = CAST(:id AS uuid) AND m.office_id = ' + MY_OFFICE, [TFwkParam.Create('tm', ATipoMeta), TFwkParam.Create('vg', AValorGeral),
      TFwkParam.Create('id', LId)], ATx);
    GDb.Execute('DELETE FROM public.metas_categorias WHERE meta_id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx);
  end
  else
  begin
    if not GDb.QueryOne('INSERT INTO public.metas_financeiras AS m (user_id, office_id, ano, mes, tipo, tipo_meta, valor_meta_geral) VALUES (auth.uid(), ' +
      MY_OFFICE + ', CAST(:ano AS integer), CAST(:mes AS integer), :tipo, :tm, CAST(:vg AS numeric)) RETURNING CAST(m.id AS text) AS id',
      [TFwkParam.Create('ano', AAno), TFwkParam.Create('mes', AMes), TFwkParam.Create('tipo', ATipo), TFwkParam.Create('tm', ATipoMeta),
       TFwkParam.Create('vg', AValorGeral)], LRow, ATx) then
      raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
    try
      LId := VarText(LRow['id']);
    finally
      LRow.Free;
    end;
  end;

  if (ATipoMeta = 'por_categoria') and (ACategories <> nil) and (ACategories.Count > 0) then
    GDb.Execute('INSERT INTO public.metas_categorias (meta_id, categoria_id, valor_meta) SELECT CAST(:id AS uuid), t.categoria_id, t.valor_meta ' +
      'FROM jsonb_to_recordset(CAST(:cats AS jsonb)) AS t(categoria_id uuid, valor_meta numeric)',
      [TFwkParam.Create('id', LId), TFwkParam.Create('cats', ACategories.ToJSON)], ATx);
  Result := LId;
end;

procedure TFinanceGoalsController.ListByYear;
var
  LCaller: TTramoCaller;
  LAno: Integer;
begin
  try
    LCaller := Authenticate;
    LAno := QueryInt('ano', 0, 0, 9999);
    if LAno < 2000 then
      raise ETramoHttp.Create(400, 'VAL-ANO', Pt('Informe o ano (ano=AAAA)'));
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT ' + GOAL_COLUMNS + ' FROM public.metas_financeiras m WHERE m.office_id = ' + MY_OFFICE + ' AND m.ano = CAST(:ano AS integer)',
      'x.mes, x.tipo, x.created_at, x.id'), [TFwkParam.Create('ano', LAno)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceGoalsController.GetOne;
var
  LCaller: TTramoCaller;
  LAno, LMes: Integer;
begin
  try
    LCaller := Authenticate;
    LAno := QueryInt('ano', 0, 0, 9999);
    LMes := QueryInt('mes', 0, 0, 99);
    if (LAno < 2000) or (LMes < 1) or (LMes > 12) then
      raise ETramoHttp.Create(400, 'VAL-PERIODO', Pt('Informe ano e m\u00eas (ano=AAAA&mes=1..12)'));
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlOne(
      'SELECT ' + GOAL_COLUMNS + ' FROM public.metas_financeiras m WHERE m.office_id = ' + MY_OFFICE +
      ' AND m.ano = CAST(:ano AS integer) AND m.mes = CAST(:mes AS integer) AND m.tipo = :tipo ORDER BY m.created_at, m.id LIMIT 1'),
      [TFwkParam.Create('ano', LAno), TFwkParam.Create('mes', LMes), TFwkParam.Create('tipo', GoalTipo(Context.Request.QueryStringParam('tipo')))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceGoalsController.SaveGoal;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LAno, LMes: Integer;
  LTipo, LTipoMeta, LValorGeral: string;
  LValue, LItem: TJSONValue;
  LCats: TJSONArray;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['ano', 'mes', 'tipo', 'tipo_meta', 'valor_meta_geral', 'metas_categorias']);
    if not BodyInt(LBody, 'ano', LAno) or (LAno < 2000) or (LAno > 2200) then
      raise ETramoHttp.Create(400, 'VAL-ANO', Pt('ano inv\u00e1lido'));
    if not BodyInt(LBody, 'mes', LMes) or (LMes < 1) or (LMes > 12) then
      raise ETramoHttp.Create(400, 'VAL-MES', Pt('mes deve ser de 1 a 12'));
    LTipo := GoalTipo(JsonStr(LBody, 'tipo'));
    LTipoMeta := LowerCase(Trim(JsonStr(LBody, 'tipo_meta')));
    if (LTipoMeta <> 'geral') and (LTipoMeta <> 'por_categoria') then
      raise ETramoHttp.Create(400, 'VAL-TIPO-META', Pt('tipo_meta deve ser geral ou por_categoria'));
    LValorGeral := '0';
    LValue := LBody.GetValue('valor_meta_geral');
    if (LValue <> nil) and not (LValue is TJSONNull) then
    begin
      // numeric(10,2): ate 99.999.999,99 e nao negativo
      if not (LValue is TJSONNumber) or (TJSONNumber(LValue).AsDouble < 0) or (TJSONNumber(LValue).AsDouble >= 100000000) then
        raise ETramoHttp.Create(400, 'VAL-META', Pt('valor_meta_geral deve ser um n\u00famero entre 0 e 99.999.999,99'));
      LValorGeral := TJSONNumber(LValue).ToString;
    end;
    LCats := nil;
    LValue := LBody.GetValue('metas_categorias');
    if (LValue <> nil) and not (LValue is TJSONNull) then
    begin
      if not (LValue is TJSONArray) or (TJSONArray(LValue).Count > 500) then
        raise ETramoHttp.Create(400, 'VAL-META', Pt('metas_categorias deve ser uma lista (at\u00e9 500 itens)'));
      LCats := TJSONArray(LValue);
      for LItem in LCats do
      begin
        if not (LItem is TJSONObject) or not IsUuid(JsonStr(TJSONObject(LItem), 'categoria_id'))
          or not (TJSONObject(LItem).GetValue('valor_meta') is TJSONNumber) or (TJSONNumber(TJSONObject(LItem).GetValue('valor_meta')).AsDouble < 0) then
          raise ETramoHttp.Create(400, 'VAL-META', Pt('Cada item de metas_categorias precisa de categoria_id e valor_meta (n\u00famero, zero ou mais)'));
        RejectUnknownKeys(TJSONObject(LItem), ['categoria_id', 'valor_meta']);
      end;
    end;

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlFinance);
        LResult := GoalJson(ATx, UpsertGoal(ATx, LAno, LMes, LTipo, LTipoMeta, LValorGeral, LCats));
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

procedure TFinanceGoalsController.CopyPrevious;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LAno, LMes, LAnoOrigem, LMesOrigem: Integer;
  LTipo: string;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['ano', 'mes', 'tipo']);
    if not BodyInt(LBody, 'ano', LAno) or (LAno < 2000) or (LAno > 2200) then
      raise ETramoHttp.Create(400, 'VAL-ANO', Pt('ano inv\u00e1lido'));
    if not BodyInt(LBody, 'mes', LMes) or (LMes < 1) or (LMes > 12) then
      raise ETramoHttp.Create(400, 'VAL-MES', Pt('mes deve ser de 1 a 12'));
    LTipo := GoalTipo(JsonStr(LBody, 'tipo'));
    LMesOrigem := LMes - 1;
    LAnoOrigem := LAno;
    if LMesOrigem < 1 then
    begin
      LMesOrigem := 12;
      Dec(LAnoOrigem);
    end;

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LSource: TJSONValue;
        LObj: TJSONObject;
        LCats: TJSONArray;
        LItem: TJSONValue;
        LNew: TJSONArray;
        LRow: TJSONObject;
        LTipoMeta, LValorGeral: string;
      begin
        RequireRule(ATx, rlFinance);
        LSource := QueryJson(ATx, SqlOne('SELECT ' + GOAL_COLUMNS + ' FROM public.metas_financeiras m WHERE m.office_id = ' + MY_OFFICE +
          ' AND m.ano = CAST(:ano AS integer) AND m.mes = CAST(:mes AS integer) AND m.tipo = :tipo ORDER BY m.created_at, m.id LIMIT 1'),
          [TFwkParam.Create('ano', LAnoOrigem), TFwkParam.Create('mes', LMesOrigem), TFwkParam.Create('tipo', LTipo)]);
        try
          if LSource is TJSONNull then
            raise ETramoHttp.Create(404, 'GOAL-NOT-FOUND', Pt('Meta do m\u00eas anterior n\u00e3o encontrada'));
          LObj := TJSONObject(LSource);
          LTipoMeta := JsonStr(LObj, 'tipo_meta');
          if LObj.GetValue('valor_meta_geral') is TJSONNumber then
            LValorGeral := TJSONNumber(LObj.GetValue('valor_meta_geral')).ToString
          else
            LValorGeral := '0';
          LNew := TJSONArray.Create;
          try
            if LObj.GetValue('metas_categorias') is TJSONArray then
            begin
              LCats := TJSONArray(LObj.GetValue('metas_categorias'));
              for LItem in LCats do
              begin
                LRow := TJSONObject.Create;
                LRow.AddPair('categoria_id', JsonStr(TJSONObject(LItem), 'categoria_id'));
                LRow.AddPair('valor_meta', TJSONNumber.Create(TJSONNumber(TJSONObject(LItem).GetValue('valor_meta')).AsDouble));
                LNew.AddElement(LRow);
              end;
            end;
            LResult := GoalJson(ATx, UpsertGoal(ATx, LAno, LMes, LTipo, LTipoMeta, LValorGeral, LNew));
          finally
            LNew.Free;
          end;
        finally
          LSource.Free;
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

procedure TFinanceGoalsController.RemoveGoal;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlFinance,
      'DELETE FROM public.metas_financeiras m WHERE m.id = CAST(:id AS uuid) AND m.office_id = ' + MY_OFFICE +
      ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
