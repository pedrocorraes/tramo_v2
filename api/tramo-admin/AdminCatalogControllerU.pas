unit AdminCatalogControllerU;

// Catalogo: recursos, planos e pacotes, versoes (rascunho, publicada, retirada), precos, impacto e publicacao.
// Regra central: uma versao PUBLICADA nunca muda (o banco recusa). Para corrigir ou reajustar: criar um rascunho a partir
// dela, editar e publicar outra versao. Publicar escolhe o que acontece com quem ja assina (renovacao ou manter).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1')]
  [MVCSwagAuthentication]
  TAdminCatalogController = class(TAdminBaseController)
  public
    [MVCPath('/resources')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Recursos', 'Lista os recursos que o Tramo sabe controlar (fun'#$00E7''#$00F5'es que ligam e desligam, e limites com n'#$00FA'mero). Um recurso novo entra depois de programado no Tramo. data: lista de {key, label, kind (feature|limit|fixed), unit, description, sort}. fixed = est'#$00E1' em todos os planos: s'#$00F3' o texto se edita.', 'listResources')]
    [MVCSwagResponses(200, 'Lista de recursos')]
    [MVCSwagResponses(401, 'Sem sess'#$00E3'o (SESSION)', TAdminErrorResponse)]
    procedure ListResources;

    [MVCPath('/resources/($key)')]
    [MVCHTTPMethod([httpPATCH])]
    [MVCSwagSummary('Recursos', 'Muda o nome e a descri'#$00E7''#$00E3'o de uma fun'#$00E7''#$00E3'o (s'#$00F3' o que for enviado muda). Vale para todos os planos e segue para o Tramo sem publicar de novo. A chave n'#$00E3'o muda: '#$00E9' ela que o app confere.', 'updateResource')]
    [MVCSwagParam(plPath, 'key', 'Chave da fun'#$00E7''#$00E3'o', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Os textos', TResourceTextBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'A fun'#$00E7''#$00E3'o como ficou')]
    [MVCSwagResponses(404, 'Fun'#$00E7''#$00E3'o desconhecida (RESOURCE-NOT-FOUND)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-RESOURCE)', TAdminErrorResponse)]
    procedure UpdateResource;

    [MVCPath('/plans')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Planos', 'Lista planos e pacotes. Cada item traz a vers'#$00E3'o publicada (n'#$00FA'mero e pre'#$00E7'os), o rascunho (n'#$00FA'mero) e se est'#$00E1' '#$00E0' venda. Filtro opcional: ?kind=plan ou ?kind=pack.', 'listPlans')]
    [MVCSwagParam(plQuery, 'kind', 'plan ou pack', ptString, False)]
    [MVCSwagResponses(200, 'Lista de planos')]
    [MVCSwagResponses(401, 'Sem sess'#$00E3'o (SESSION)', TAdminErrorResponse)]
    procedure ListPlans;

    [MVCPath('/plans')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Planos', 'Cria um plano ou um pacote. Nasce com um rascunho vazio (vers'#$00E3'o 1) e n'#$00E3'o '#$00E9' vendido at'#$00E9' ter pre'#$00E7'o e ser publicado.', 'createPlan')]
    [MVCSwagParam(plBody, 'body', 'Dados do plano', TCreatePlanBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'Plano criado')]
    [MVCSwagResponses(409, 'J'#$00E1' existe plano com esse c'#$00F3'digo (DUP-PLAN) ou com esse SKU do Bling (DUP-SKU)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-PLAN) ou SKU que n'#$00E3'o existe no Bling (BLING-SKU-NOT-FOUND, BLING-SKU-NOT-SERVICE)', TAdminErrorResponse)]
    [MVCSwagResponses(503, 'O Bling n'#$00E3'o respondeu (BLING-UNAVAILABLE)', TAdminErrorResponse)]
    procedure CreatePlan;

    [MVCPath('/plans/($code)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Planos', 'Um plano ou pacote, com a vers'#$00E3'o publicada e o rascunho.', 'getPlan')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagResponses(200, 'O plano')]
    [MVCSwagResponses(404, 'Plano n'#$00E3'o encontrado (PLAN-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetPlan;

    [MVCPath('/plans/($code)')]
    [MVCHTTPMethod([httpPATCH])]
    [MVCSwagSummary('Planos', 'Muda nome, ordem, "'#$00E0' venda", qual '#$00E9' o plano do teste gr'#$00E1'tis ou os SKUs do Bling (bling_skus: {monthly, annual}, usados na nota fiscal; null tira; o servidor consulta o Bling). O c'#$00F3'digo e o tipo n'#$00E3'o mudam. N'#$00E3'o mexe em pre'#$00E7'o nem em recurso: isso '#$00E9' vers'#$00E3'o.', 'patchPlan')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'S'#$00F3' o que for enviado muda', TPatchPlanBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Plano atualizado')]
    [MVCSwagResponses(404, 'Plano n'#$00E3'o encontrado (PLAN-NOT-FOUND)', TAdminErrorResponse)]
    [MVCSwagResponses(409, 'Outro plano ou pacote j'#$00E1' tem esse SKU do Bling (DUP-SKU)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-PLAN, TRIAL-REQUIRED, NOT-PLAN) ou SKU que n'#$00E3'o existe no Bling (BLING-SKU-NOT-FOUND, BLING-SKU-NOT-SERVICE)', TAdminErrorResponse)]
    [MVCSwagResponses(503, 'O Bling n'#$00E3'o respondeu (BLING-UNAVAILABLE)', TAdminErrorResponse)]
    procedure PatchPlan;

    [MVCPath('/bling/skus/check')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Planos', 'Consulta um SKU no cadastro do Bling (s'#$00F3' leitura, n'#$00E3'o grava nada) e diz se o servi'#$00E7'o existe l'#$00E1', se '#$00E9' servi'#$00E7'o (tipo S) e se algum plano ou pacote j'#$00E1' o usa. Serve para a tela do cadastro mostrar o resultado antes de avan'#$00E7'ar; quem grava (POST e PATCH /plans) consulta de novo. Com "plan", o SKU que o pr'#$00F3'prio plano j'#$00E1' tem n'#$00E3'o conta como ocupado. data: {sku, found, name, kind, service_list, taken_by ({plan, cycle} ou null), usable}.', 'checkBlingSku')]
    [MVCSwagParam(plBody, 'body', 'O SKU (e, opcional, o plano que o consulta)', TBlingSkuCheckBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Resultado da consulta')]
    [MVCSwagResponses(422, 'SKU em formato inv'#$00E1'lido (VAL-PLAN)', TAdminErrorResponse)]
    [MVCSwagResponses(503, 'O Bling n'#$00E3'o respondeu (BLING-UNAVAILABLE)', TAdminErrorResponse)]
    procedure CheckBlingSku;

    [MVCPath('/plans/($code)/targets')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Planos', 'Define em quais planos um pacote pode ser comprado (troca a lista inteira). S'#$00F3' para pacote.', 'setTargets')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do pacote', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'C'#$00F3'digos dos planos de destino', TTargetsBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Destinos gravados')]
    [MVCSwagResponses(422, 'N'#$00E3'o '#$00E9' pacote (NOT-PACK) ou plano de destino inexistente (TARGET-UNKNOWN)', TAdminErrorResponse)]
    procedure SetTargets;

    [MVCPath('/plans/($code)/versions')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Vers'#$00F5'es', 'Hist'#$00F3'rico de vers'#$00F5'es do plano (da mais nova para a mais antiga), com situa'#$00E7''#$00E3'o e pre'#$00E7'os.', 'listVersions')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagResponses(200, 'Lista de vers'#$00F5'es')]
    procedure ListVersions;

    [MVCPath('/plans/($code)/versions/($number)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Vers'#$00F5'es', 'Uma vers'#$00E3'o completa: pre'#$00E7'os e todos os recursos (para fun'#$00E7''#$00E3'o: enabled; para limite: value, unlimited, defined).', 'getVersion')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagParam(plPath, 'number', 'N'#$00FA'mero da vers'#$00E3'o', ptInteger, True)]
    [MVCSwagResponses(200, 'A vers'#$00E3'o')]
    [MVCSwagResponses(404, 'Vers'#$00E3'o n'#$00E3'o encontrada (VERSION-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetVersion;

    [MVCPath('/plans/($code)/draft')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Vers'#$00F5'es', 'O rascunho em edi'#$00E7''#$00E3'o (mesmo formato de uma vers'#$00E3'o).', 'getDraft')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagResponses(200, 'O rascunho')]
    [MVCSwagResponses(404, 'Sem rascunho (NO-DRAFT)', TAdminErrorResponse)]
    procedure GetDraft;

    [MVCPath('/plans/($code)/draft')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Vers'#$00F5'es', 'Abre um rascunho: c'#$00F3'pia da vers'#$00E3'o publicada (ou da vers'#$00E3'o indicada em "from"; vazio se o plano nunca foi publicado). S'#$00F3' pode haver um rascunho por plano. O corpo '#$00E9' opcional.', 'createDraft')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Opcional', TCreateDraftBody, ptNotDefined, False)]
    [MVCSwagResponses(201, 'Rascunho criado')]
    [MVCSwagResponses(409, 'O plano j'#$00E1' tem rascunho (DRAFT-EXISTS)', TAdminErrorResponse)]
    procedure CreateDraft;

    [MVCPath('/plans/($code)/draft')]
    [MVCHTTPMethod([httpPATCH])]
    [MVCSwagSummary('Vers'#$00F5'es', 'Edita o rascunho: anota'#$00E7''#$00E3'o, pre'#$00E7'os (centavos; null apaga) e recursos (s'#$00F3' o que for enviado muda). Fun'#$00E7''#$00E3'o: enabled true/false. Limite: value (0 ou mais) ou unlimited true. unset true tira a defini'#$00E7''#$00E3'o. Pacote: s'#$00F3' limites (o que ele soma ao plano).', 'patchDraft')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Mudan'#$00E7'as', TDraftPatchBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'O rascunho j'#$00E1' atualizado')]
    [MVCSwagResponses(404, 'Sem rascunho (NO-DRAFT)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Valor inv'#$00E1'lido (VAL-DRAFT)', TAdminErrorResponse)]
    procedure PatchDraft;

    [MVCPath('/plans/($code)/draft')]
    [MVCHTTPMethod([httpDELETE])]
    [MVCSwagSummary('Vers'#$00F5'es', 'Descarta o rascunho. Uma vers'#$00E3'o publicada nunca '#$00E9' apagada.', 'deleteDraft')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagResponses(200, 'Rascunho descartado')]
    [MVCSwagResponses(404, 'Sem rascunho (NO-DRAFT)', TAdminErrorResponse)]
    procedure DeleteDraft;

    [MVCPath('/plans/($code)/draft/impact')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Publica'#$00E7''#$00E3'o', 'O que muda se o rascunho for publicado, comparado com a vers'#$00E3'o publicada: cada mudan'#$00E7'a com o efeito para quem j'#$00E1' assina (immediately, renewal_after_notice, next_renewal, new_sales_only), avisos, impedimentos (blocking) e can_publish. affected_subscriptions traz quantas assinaturas vivas do plano seriam alcan'#$00E7'adas (subscriptions_tracked true).', 'draftImpact')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagResponses(200, 'O impacto')]
    [MVCSwagResponses(404, 'Sem rascunho (NO-DRAFT)', TAdminErrorResponse)]
    procedure DraftImpact;

    [MVCPath('/plans/($code)/draft/publish')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Publica'#$00E7''#$00E3'o', 'Publica o rascunho: a publicada anterior vira "retirada" (continua valendo s'#$00F3' para quem j'#$00E1' assina), o rascunho vira a publicada e a publica'#$00E7''#$00E3'o fica registrada com a pol'#$00ED'tica e o impacto. policy: renewal (quem assina chega '#$00E0' vers'#$00E3'o nova na renova'#$00E7''#$00E3'o, depois do aviso) ou keep_existing (quem assina fica como est'#$00E1'). notice_days: 15 a 365. Recusa se houver impedimentos (veja /draft/impact).', 'publishDraft')]
    [MVCSwagParam(plPath, 'code', 'C'#$00F3'digo do plano', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Pol'#$00ED'tica e aviso', TPublishBody, ptNotDefined, False)]
    [MVCSwagResponses(200, 'Publicado')]
    [MVCSwagResponses(404, 'Sem rascunho (NO-DRAFT)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Impedimento (PUBLISH-BLOCKED) ou dados inv'#$00E1'lidos (VAL-PUBLISH)', TAdminErrorResponse)]
    procedure PublishDraft;

    [MVCPath('/catalog/sync')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Cat'#$00E1'logo', 'Envia ao Tramo o cat'#$00E1'logo de planos de agora (evento catalog.published: nome, ordem, pre'#$00E7'os, fun'#$00E7''#$00F5'es, limites e o plano do teste gr'#$00E1'tis) e tenta entregar na hora. A publica'#$00E7''#$00E3'o e a mudan'#$00E7'a de um plano j'#$00E1' enfileiram o evento sozinhas; use esta rota para reenviar (evento que falhou, banco do Tramo restaurado) ou, em produ'#$00E7''#$00E3'o com a cobran'#$00E7'a desligada, onde o agendador n'#$00E3'o roda, para entregar. status: delivered, pending (o agendador repete) ou failed.', 'syncCatalog')]
    [MVCSwagResponses(200, 'Evento gravado (event_id) e situa'#$00E7''#$00E3'o da entrega (status)')]
    [MVCSwagResponses(422, 'Nenhum plano publicado (CATALOG-EMPTY)', TAdminErrorResponse)]
    procedure SyncCatalog;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  System.Generics.Collections,
  Fwk.Database,
  AdminAuthU,
  AdminCatalogU,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminLicenseU,
  AdminPlanChangeU,
  AdminProviderU,
  AdminSettingsU,
  AdminUtilU;

const
  MAX_PRICE_CENTS = 99999999;   { R$ 999.999,99 }
  MAX_LIMIT_VALUE = 1000000;
  BLING_SKU_MAX = 60;

  { Objeto JSON de um plano para lista e detalhe. }
  PLAN_JSON =
    'jsonb_build_object(''code'', p.code, ''name'', p.name, ''kind'', p.kind, ''sort'', p.sort, ' +
    '''on_sale'', p.on_sale, ''is_trial_plan'', p.is_trial_plan, ' +
    '''bling_skus'', jsonb_build_object(' +
    '  ''monthly'', (SELECT jsonb_build_object(''sku'', k.sku, ''bling_id'', k.bling_id, ''name'', k.bling_name, ''verified_at'', %VERAT%) ' +
    '    FROM plan_bling_skus k WHERE k.plan_id = p.id AND k.cycle = ''monthly''), ' +
    '  ''annual'', (SELECT jsonb_build_object(''sku'', k.sku, ''bling_id'', k.bling_id, ''name'', k.bling_name, ''verified_at'', %VERAT%) ' +
    '    FROM plan_bling_skus k WHERE k.plan_id = p.id AND k.cycle = ''annual'')), ' +
    '''targets'', (SELECT COALESCE(jsonb_agg(t.code ORDER BY t.sort, t.code), CAST(''[]'' AS jsonb)) ' +
    '  FROM plan_pack_targets pt JOIN plans t ON t.id = pt.plan_id WHERE pt.pack_id = p.id), ' +
    '''published'', (SELECT jsonb_build_object(''number'', v.number, ''published_at'', %PUBAT%, ' +
    '    ''prices'', jsonb_build_object(' +
    '      ''monthly'', (SELECT x.amount_cents FROM plan_version_prices x WHERE x.version_id = v.id AND x.cycle = ''monthly''), ' +
    '      ''annual'', (SELECT x.amount_cents FROM plan_version_prices x WHERE x.version_id = v.id AND x.cycle = ''annual''))) ' +
    '  FROM plan_versions v WHERE v.plan_id = p.id AND v.status = ''published''), ' +
    '''draft'', (SELECT jsonb_build_object(''number'', v.number, ''created_at'', %DRAFTAT%) ' +
    '  FROM plan_versions v WHERE v.plan_id = p.id AND v.status = ''draft''), ' +
    '''sellable'', (p.on_sale AND EXISTS (SELECT 1 FROM plan_versions v WHERE v.plan_id = p.id AND v.status = ''published'')))';

function PlanJsonSql: string;
begin
  Result := StringReplace(StringReplace(StringReplace(PLAN_JSON, '%PUBAT%', SqlIso('v.published_at'), []),
    '%DRAFTAT%', SqlIso('v.created_at'), []), '%VERAT%', SqlIso('k.verified_at'), [rfReplaceAll]);
end;

{ Objeto JSON de uma versao completa (precos e todos os recursos). Para pacote, so os limites. }
function VersionJsonSql: string;
begin
  Result :=
    'SELECT CAST(jsonb_build_object(' +
    '''plan'', jsonb_build_object(''code'', p.code, ''name'', p.name, ''kind'', p.kind), ' +
    '''number'', v.number, ''status'', v.status, ''note'', v.note, ''created_by'', v.created_by, ' +
    '''created_at'', ' + SqlIso('v.created_at') + ', ''published_by'', v.published_by, ' +
    '''published_at'', ' + SqlIso('v.published_at') + ', ''retired_at'', ' + SqlIso('v.retired_at') + ', ' +
    '''prices'', jsonb_build_object(' +
    '  ''monthly'', (SELECT x.amount_cents FROM plan_version_prices x WHERE x.version_id = v.id AND x.cycle = ''monthly''), ' +
    '  ''annual'', (SELECT x.amount_cents FROM plan_version_prices x WHERE x.version_id = v.id AND x.cycle = ''annual'')), ' +
    '''resources'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(' +
    '    ''key'', r.key, ''label'', r.label, ''description'', r.description, ''kind'', r.kind, ''unit'', r.unit, ' +
    '    ''defined'', (r.kind = ''feature'' OR x.resource_key IS NOT NULL), ' +
    '    ''enabled'', CASE WHEN r.kind = ''feature'' THEN COALESCE(x.enabled, false) ELSE NULL END, ' +
    '    ''value'', CASE WHEN r.kind = ''limit'' THEN x.limit_value ELSE NULL END, ' +
    '    ''unlimited'', CASE WHEN r.kind = ''limit'' THEN (x.resource_key IS NOT NULL AND x.limit_value IS NULL) ELSE NULL END) ' +
    '    ORDER BY r.sort, r.key), CAST(''[]'' AS jsonb)) ' +
    '  FROM resources r LEFT JOIN plan_version_resources x ON x.version_id = v.id AND x.resource_key = r.key ' +
    '  WHERE (p.kind = ''plan'' OR r.kind = ''limit''))) AS text) AS j ' +
    'FROM plan_versions v JOIN plans p ON p.id = v.plan_id ';
end;

function P(const AName, AValue: string): TFwkParam;
begin
  Result := TFwkParam.Create(AName, AValue);
end;

function PI(const AName: string; const AValue: Int64): TFwkParam;
begin
  Result := TFwkParam.Create(AName, IntToStr(AValue));
end;

{ O rascunho do plano como JSON. nil-safe: 404 NO-DRAFT se nao houver. }
function DraftJson(const ATx: IFwkTransaction; const ACode: string): string;
begin
  Result := QueryJsonText(VersionJsonSql + 'WHERE p.code = :c AND v.status = ''draft''', [P('c', ACode)], ATx);
  if Result = '' then
    raise EAdminHttp.Create(404, 'NO-DRAFT', Pt('Este plano n'#$00E3'o tem rascunho. Abra um com POST /plans/{code}/draft.'));
end;

function PlanJsonByCode(const ATx: IFwkTransaction; const ACode: string): string;
begin
  Result := QueryJsonText('SELECT CAST(' + PlanJsonSql + ' AS text) AS j FROM plans p WHERE p.code = :c', [P('c', ACode)], ATx);
  if Result = '' then
    raise EAdminHttp.Create(404, 'PLAN-NOT-FOUND', Pt('Plano n'#$00E3'o encontrado.'));
end;

function IntFromJson(const AVal: TJSONValue; const AField: string; const AMin, AMax: Int64): Int64;
begin
  if not JIntOf(AVal, Result) then
    raise EAdminHttp.Create(422, 'VAL-DRAFT', Format(Pt('%s precisa ser um n'#$00FA'mero inteiro.'), [AField]));
  if (Result < AMin) or (Result > AMax) then
    raise EAdminHttp.Create(422, 'VAL-DRAFT', Format(Pt('%s precisa estar entre %d e %d.'), [AField, AMin, AMax]));
end;

function TextField(const ABody: TJSONObject; const AName: string; const AMax: Integer; const ARequired: Boolean;
  const ACode: string): string;
var
  LVal: TJSONValue;
begin
  LVal := JVal(ABody, AName);
  if LVal = nil then
  begin
    if ARequired then
      raise EAdminHttp.Create(422, ACode, Format(Pt('Informe %s.'), [AName]));
    Exit('');
  end;
  if not (LVal is TJSONString) then
    raise EAdminHttp.Create(422, ACode, Format(Pt('%s precisa ser um texto.'), [AName]));
  Result := CleanText(TJSONString(LVal).Value, AMax + 1);
  if Length(Result) > AMax then
    raise EAdminHttp.Create(422, ACode, Format(Pt('%s aceita no m'#$00E1'ximo %d caracteres.'), [AName, AMax]));
  if ARequired and (Result = '') then
    raise EAdminHttp.Create(422, ACode, Format(Pt('Informe %s.'), [AName]));
end;

type
  { O que veio no pedido para um ciclo do bling_skus. }
  TSkuChange = record
    Present: Boolean;      { o ciclo veio no pedido (null ou vazio = tirar o SKU) }
    Sku: string;           { '' = tirar }
    Unchanged: Boolean;    { o plano ja tem exatamente isso: nada a consultar nem a gravar }
    Product: TBlingProduct; { o que o Bling respondeu, quando Sku <> '' }
  end;

  TSkuChanges = record
    Monthly: TSkuChange;
    Annual: TSkuChange;
  end;

procedure InitSkuChange(out AChange: TSkuChange);
begin
  AChange.Present := False;
  AChange.Sku := '';
  AChange.Unchanged := False;
  AChange.Product.Found := False;
  AChange.Product.Id := '';
  AChange.Product.Name := '';
  AChange.Product.Kind := '';
  AChange.Product.ServiceList := '';
end;

{ Um SKU do Bling (o "codigo" do servico cadastrado la, usado na nota fiscal). Vazio ou null = sem SKU.
  Letras sem acento, numeros, ponto, hifen, barra, sublinhado e espaco; comeca por letra ou numero; ate 60. }
function SkuText(const AVal: TJSONValue; const AField: string): string;
var
  I: Integer;
begin
  if JIsNull(AVal) then
    Exit('');
  { TJSONNumber descende de TJSONString: o numero precisa ser barrado a parte (um SKU e texto, mesmo que so tenha digitos) }
  if (AVal is TJSONNumber) or not (AVal is TJSONString) then
    raise EAdminHttp.Create(422, 'VAL-PLAN', Format(Pt('%s precisa ser um texto.'), [AField]));
  Result := Trim(TJSONString(AVal).Value);
  if Result = '' then
    Exit;
  if Length(Result) > BLING_SKU_MAX then
    raise EAdminHttp.Create(422, 'VAL-PLAN', Format(Pt('O SKU do Bling aceita no m'#$00E1'ximo %d caracteres.'), [BLING_SKU_MAX]));
  for I := 1 to Length(Result) do
    if not (CharInSet(Result[I], ['A'..'Z', 'a'..'z', '0'..'9']) or ((I > 1) and CharInSet(Result[I], ['.', '_', '/', '-', ' ']))) then
      raise EAdminHttp.Create(422, 'VAL-PLAN',
        Pt('O SKU do Bling usa letras sem acento, n'#$00FA'meros, ponto, h'#$00ED'fen, barra, sublinhado e espa'#$00E7'o, e come'#$00E7'a por letra ou n'#$00FA'mero.'));
end;

{ O bling_skus do pedido (monthly e annual). Ausente ou null = nada muda; cada ciclo ausente tambem nao muda. }
function SkuChangesField(const ABody: TJSONObject): TSkuChanges;
var
  LVal: TJSONValue;
  LObj: TJSONObject;
  LPair: TJSONPair;
begin
  InitSkuChange(Result.Monthly);
  InitSkuChange(Result.Annual);
  LVal := JVal(ABody, 'bling_skus');
  if JIsNull(LVal) then
    Exit;
  if not (LVal is TJSONObject) then
    raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('bling_skus precisa ser um objeto com monthly e annual.'));
  LObj := TJSONObject(LVal);
  for LPair in LObj do
    if (LPair.JsonString.Value <> 'monthly') and (LPair.JsonString.Value <> 'annual') then
      raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('bling_skus s'#$00F3' aceita monthly e annual.'));
  if JHas(LObj, 'monthly') then
  begin
    Result.Monthly.Present := True;
    Result.Monthly.Sku := SkuText(JVal(LObj, 'monthly'), 'bling_skus.monthly');
  end;
  if JHas(LObj, 'annual') then
  begin
    Result.Annual.Present := True;
    Result.Annual.Sku := SkuText(JVal(LObj, 'annual'), 'bling_skus.annual');
  end;
  if (Result.Monthly.Sku <> '') and SameText(Result.Monthly.Sku, Result.Annual.Sku) then
    raise EAdminHttp.Create(409, 'DUP-SKU', Pt('O mesmo SKU n'#$00E3'o pode ser usado nos dois ciclos: cada ciclo tem o seu servi'#$00E7'o no Bling.'));
end;

{ O SKU como valor JSON (null quando vazio), para o historico. }
function SkuJson(const ASku: string): string;
begin
  if ASku = '' then
    Result := 'null'
  else
    Result := JsonQuote(ASku);
end;

{ Pergunta ao Bling se o SKU existe e e um servico. A chamada ao provedor fica FORA de qualquer transacao. }
procedure ResolveSku(var AChange: TSkuChange);
var
  LProd: TBlingProduct;
begin
  if (not AChange.Present) or AChange.Unchanged or (AChange.Sku = '') then
    Exit;
  try
    LProd := BlingCatalog.LookupSku(AChange.Sku);
  except
    on E: EBlingNotConnected do
      raise EAdminHttp.Create(503, 'BLING-NOT-CONNECTED', E.Message);
    on E: EProviderError do
      raise EAdminHttp.Create(503, 'BLING-UNAVAILABLE',
        Pt('N'#$00E3'o foi poss'#$00ED'vel consultar o Bling agora. Tente de novo em instantes.'));
  end;
  if not LProd.Found then
    raise EAdminHttp.Create(422, 'BLING-SKU-NOT-FOUND', Format(Pt('O SKU "%s" n'#$00E3'o existe no Bling.'), [AChange.Sku]));
  if LProd.Inactive then
    raise EAdminHttp.Create(422, 'BLING-SKU-INACTIVE',
      Format(Pt('O SKU "%s" est'#$00E1' inativo no Bling. Reative o servi'#$00E7'o l'#$00E1' ou use outro c'#$00F3'digo.'), [AChange.Sku]));
  if LProd.Kind <> 'S' then
    raise EAdminHttp.Create(422, 'BLING-SKU-NOT-SERVICE',
      Format(Pt('O SKU "%s" existe no Bling, mas n'#$00E3'o '#$00E9' um servi'#$00E7'o; a nota de servi'#$00E7'o precisa de um servi'#$00E7'o.'), [AChange.Sku]));
  AChange.Product := LProd;
end;

{ Quem ja tem exatamente o SKU pedido (ou ja esta sem SKU e pediu para tirar) nao consulta o Bling nem grava de novo. }
procedure MarkUnchanged(const ACode, ACycle: string; var AChange: TSkuChange);
begin
  if not AChange.Present then
    Exit;
  AChange.Unchanged := QueryScalar('SELECT COALESCE((SELECT k.sku FROM plan_bling_skus k JOIN plans p ON p.id = k.plan_id ' +
    'WHERE p.code = :c AND k.cycle = :y), '''') AS v', [P('c', ACode), P('y', ACycle)]) = AChange.Sku;
end;

{ Grava o ciclo (dentro da transacao do pedido) e anota o que mudou. }
procedure ApplySkuChange(const ATx: IFwkTransaction; const APlanId: Int64; const ACycle: string; const AChange: TSkuChange;
  const AChanged: TJSONObject);
begin
  if (not AChange.Present) or AChange.Unchanged then
    Exit;
  if AChange.Sku = '' then
  begin
    GDb.Execute('DELETE FROM plan_bling_skus WHERE plan_id = CAST(:p AS bigint) AND cycle = :y',
      [PI('p', APlanId), P('y', ACycle)], ATx);
    if AChanged <> nil then
      AChanged.AddPair(ACycle, TJSONNull.Create);
    Exit;
  end;
  GDb.Execute('INSERT INTO plan_bling_skus (plan_id, cycle, sku, bling_id, bling_name, verified_at) ' +
    'VALUES (CAST(:p AS bigint), :y, :s, NULLIF(:i, ''''), :n, now()) ' +
    'ON CONFLICT (plan_id, cycle) DO UPDATE SET sku = EXCLUDED.sku, bling_id = EXCLUDED.bling_id, ' +
    'bling_name = EXCLUDED.bling_name, verified_at = EXCLUDED.verified_at',
    [PI('p', APlanId), P('y', ACycle), P('s', AChange.Sku), P('i', AChange.Product.Id), P('n', Copy(AChange.Product.Name, 1, 200))], ATx);
  if AChanged <> nil then
    AChanged.AddPair(ACycle, AChange.Sku);
end;

{ ---------------------------------------------------------------------------------------------------------------- }

const
  { funcoes e limites, mais o que esta em todos os planos (kind fixed: so tem texto, nenhum plano liga ou desliga) }
  ALL_RESOURCES = '(SELECT key, label, kind, unit, description, sort FROM resources UNION ALL ' +
    'SELECT key, label, ''fixed'', '''', description, sort FROM base_functions) r';

procedure TAdminCatalogController.ListResources;
begin
  try
    Authenticate;
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''key'', key, ''label'', label, ''kind'', kind, ''unit'', unit, ' +
      '''description'', description, ''sort'', sort) AS text) AS j FROM ' + ALL_RESOURCES + ' ORDER BY sort, key', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.UpdateResource;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LKey, LLabel, LDescription, LJson: string;
  LHasLabel, LHasDescription: Boolean;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LKey := Copy(Trim(Context.Request.Params['key']), 1, 60);
      LBody := ReadBody;
      LHasLabel := JVal(LBody, 'label') <> nil;
      LHasDescription := JVal(LBody, 'description') <> nil;
      if not (LHasLabel or LHasDescription) then
        raise EAdminHttp.Create(422, 'VAL-RESOURCE', Pt('Envie ao menos um campo: label ou description.'));
      if LHasLabel then
      begin
        LLabel := TextField(LBody, 'label', 80, False, 'VAL-RESOURCE');
        if LLabel = '' then
          raise EAdminHttp.Create(422, 'VAL-RESOURCE', Pt('Informe o nome da fun'#$00E7''#$00E3'o.'));
      end;
      LDescription := TextField(LBody, 'description', 240, False, 'VAL-RESOURCE');
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LOld: TFwkRowSet;
          LFrom, LOldLabel, LOldDescription: string;
          LAudit: TJSONObject;
        begin
          { so funcao: o nome e a unidade dos limites sao fixos }
          LFrom := 'resources WHERE kind = ''feature'' AND key = :k';
          if QueryScalar('SELECT key AS v FROM base_functions WHERE key = :k', [P('k', LKey)], ATx) <> '' then
            LFrom := 'base_functions WHERE key = :k';
          LOld := GDb.Query('SELECT label, description FROM ' + LFrom + ' FOR UPDATE', [P('k', LKey)], ATx);
          try
            if LOld.Count = 0 then
              raise EAdminHttp.Create(404, 'RESOURCE-NOT-FOUND', Pt('Esta fun'#$00E7''#$00E3'o n'#$00E3'o existe no cat'#$00E1'logo.'));
            LOldLabel := VarText(LOld[0]['label']);
            LOldDescription := VarText(LOld[0]['description']);
          finally
            LOld.Free;
          end;
          if not LHasLabel then
            LLabel := LOldLabel;
          if not LHasDescription then
            LDescription := LOldDescription;
          if (LLabel <> LOldLabel) or (LDescription <> LOldDescription) then
          begin
            GDb.Execute('UPDATE ' + StringReplace(LFrom, ' WHERE', ' SET label = :l, description = :d WHERE', []),
              [P('l', LLabel), P('d', LDescription), P('k', LKey)], ATx);
            LAudit := TJSONObject.Create;
            try
              LAudit.AddPair('label', TJSONObject.Create.AddPair('from', LOldLabel).AddPair('to', LLabel));
              LAudit.AddPair('description', TJSONObject.Create.AddPair('from', LOldDescription).AddPair('to', LDescription));
              AuditAdd(ATx, LUser.Username, 'resource.update', 'resource', LKey, ClientIp, LAudit.ToJSON);
            finally
              LAudit.Free;
            end;
            { os textos vao no catalogo do Tramo, na mesma transacao }
            QueueCatalogEvent(ATx, BillingNowUtc, False);
          end;
          LJson := QueryScalar('SELECT CAST(jsonb_build_object(''key'', key, ''label'', label, ''kind'', kind, ''unit'', unit, ' +
            '''description'', description, ''sort'', sort) AS text) AS v FROM ' + ALL_RESOURCES + ' WHERE key = :k', [P('k', LKey)], ATx);
        end);
      RenderDataText(200, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminCatalogController.ListPlans;
var
  LKind: string;
begin
  try
    Authenticate;
    LKind := Trim(Context.Request.QueryStringParam('kind'));
    if (LKind <> '') and (LKind <> 'plan') and (LKind <> 'pack') then
      raise EAdminHttp.Create(400, 'VAL-KIND', Pt('kind precisa ser plan ou pack.'));
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(' + PlanJsonSql + ' AS text) AS j FROM plans p WHERE (p.kind = :k OR :k2 = '''') ' +
      'ORDER BY p.kind, p.sort, p.code', [P('k', LKind), P('k2', LKind)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.CreatePlan;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LCode, LName, LKind, LJson: string;
  LSkus: TSkuChanges;
  LSortVal: TJSONValue;
  LSort: Int64;
  LTargets: TJSONValue;
  LArr: TJSONArray;
  LItem: TJSONValue;
  LTargetCodes: TList<string>;
  LTarget: string;
  LPlanId: Int64;
  LRows: TFwkRowSet;
  LNewId: string;
begin
  LBody := nil;
  LTargetCodes := TList<string>.Create;
  try
    try
      LUser := Authenticate;
      LBody := ReadBody;
      LCode := LowerCase(TextField(LBody, 'code', 40, True, 'VAL-PLAN'));
      if not IsValidPlanCode(LCode) then
        raise EAdminHttp.Create(422, 'VAL-PLAN',
          Pt('O c'#$00F3'digo usa letras min'#$00FA'sculas, n'#$00FA'meros, - e _, come'#$00E7'a por letra e tem de 2 a 40 caracteres.'));
      LName := TextField(LBody, 'name', 80, True, 'VAL-PLAN');
      LKind := TextField(LBody, 'kind', 10, False, 'VAL-PLAN');
      if LKind = '' then
        LKind := 'plan';
      if (LKind <> 'plan') and (LKind <> 'pack') then
        raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('kind precisa ser plan ou pack.'));
      LSkus := SkuChangesField(LBody);
      LSortVal := JVal(LBody, 'sort');
      LSort := -1;
      if not JIsNull(LSortVal) then
      begin
        if not JIntOf(LSortVal, LSort) or (LSort < 0) or (LSort > 9999) then
          raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('sort precisa ser um n'#$00FA'mero de 0 a 9999.'));
      end;
      LTargets := JVal(LBody, 'targets');
      if not JIsNull(LTargets) then
      begin
        if LKind <> 'pack' then
          raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('S'#$00F3' um pacote tem planos de destino (targets).'));
        if not (LTargets is TJSONArray) then
          raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('targets precisa ser uma lista de c'#$00F3'digos de plano.'));
        LArr := TJSONArray(LTargets);
        for LItem in LArr do
        begin
          if not (LItem is TJSONString) then
            raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('targets precisa ser uma lista de c'#$00F3'digos de plano.'));
          LTarget := LowerCase(Trim(TJSONString(LItem).Value));
          if not IsValidPlanCode(LTarget) then
            raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('C'#$00F3'digo de plano inv'#$00E1'lido em targets.'));
          if not LTargetCodes.Contains(LTarget) then
            LTargetCodes.Add(LTarget);
        end;
      end;

      { o Bling e consultado ANTES da transacao: chamada de rede nao segura trava do banco }
      ResolveSku(LSkus.Monthly);
      ResolveSku(LSkus.Annual);

      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LTc: string;
          LTpId: string;
        begin
          LRows := GDb.Query('INSERT INTO plans (code, name, kind, sort) VALUES (:c, :n, :k, ' +
            'COALESCE(NULLIF(CAST(:s AS integer), -1), (SELECT COALESCE(max(sort), 0) + 1 FROM plans WHERE kind = :k2))) ' +
            'RETURNING id', [P('c', LCode), P('n', LName), P('k', LKind), P('s', IntToStr(LSort)), P('k2', LKind)], ATx);
          try
            LNewId := VarText(LRows[0]['id']);
          finally
            LRows.Free;
          end;
          LPlanId := StrToInt64(LNewId);
          GDb.Execute('INSERT INTO plan_versions (plan_id, number, status, note, created_by) ' +
            'VALUES (CAST(:p AS bigint), 1, ''draft'', '''', :u)', [P('p', LNewId), P('u', LUser.Username)], ATx);
          ApplySkuChange(ATx, LPlanId, 'monthly', LSkus.Monthly, nil);
          ApplySkuChange(ATx, LPlanId, 'annual', LSkus.Annual, nil);
          for LTc in LTargetCodes do
          begin
            LTpId := QueryScalar('SELECT id AS v FROM plans WHERE code = :c', [P('c', LTc)], ATx);
            if LTpId = '' then
              raise EAdminHttp.Create(422, 'TARGET-UNKNOWN', Format(Pt('O plano de destino "%s" n'#$00E3'o existe.'), [LTc]));
            GDb.Execute('INSERT INTO plan_pack_targets (pack_id, plan_id) VALUES (CAST(:a AS bigint), CAST(:b AS bigint))',
              [P('a', LNewId), P('b', LTpId)], ATx);
          end;
          AuditAdd(ATx, LUser.Username, 'plan.create', 'plan', LCode, ClientIp,
            '{"kind":"' + LKind + '","name":' + JsonQuote(LName) + ',"bling_skus":{"monthly":' + SkuJson(LSkus.Monthly.Sku) +
            ',"annual":' + SkuJson(LSkus.Annual.Sku) + '}}');
          LJson := PlanJsonByCode(ATx, LCode);
        end);
      RenderDataText(201, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LTargetCodes.Free;
    LBody.Free;
  end;
end;

procedure TAdminCatalogController.GetPlan;
begin
  try
    Authenticate;
    RenderDataText(200, PlanJsonByCode(nil, PathCode));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.PatchPlan;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LCode, LJson: string;
  LChanged: TJSONObject;
  LSkus: TSkuChanges;
begin
  LBody := nil;
  LChanged := TJSONObject.Create;
  try
    try
      LUser := Authenticate;
      LCode := PathCode;
      LBody := ReadBody;
      { SKUs: valida o formato, ve o que mudou de verdade e consulta o Bling ANTES da transacao }
      LSkus := SkuChangesField(LBody);
      if LSkus.Monthly.Present or LSkus.Annual.Present then
      begin
        if QueryScalar('SELECT id AS v FROM plans WHERE code = :c', [P('c', LCode)]) = '' then
          raise EAdminHttp.Create(404, 'PLAN-NOT-FOUND', Pt('Plano n'#$00E3'o encontrado.'));
        MarkUnchanged(LCode, 'monthly', LSkus.Monthly);
        MarkUnchanged(LCode, 'annual', LSkus.Annual);
        ResolveSku(LSkus.Monthly);
        ResolveSku(LSkus.Annual);
      end;
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LPlan: TPlanRow;
          LVal: TJSONValue;
          LInt: Int64;
          LName: string;
          LRowCount: Integer;
          LSkuChanged: TJSONObject;
        begin
          LPlan := LoadPlan(ATx, LCode, True);
          LRowCount := 0;
          if JHas(LBody, 'name') then
          begin
            LName := TextField(LBody, 'name', 80, True, 'VAL-PLAN');
            GDb.Execute('UPDATE plans SET name = :n WHERE id = CAST(:p AS bigint)', [P('n', LName), PI('p', LPlan.Id)], ATx);
            LChanged.AddPair('name', LName);
            Inc(LRowCount);
          end;
          LVal := JVal(LBody, 'sort');
          if LVal <> nil then
          begin
            if not JIntOf(LVal, LInt) or (LInt < 0) or (LInt > 9999) then
              raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('sort precisa ser um n'#$00FA'mero de 0 a 9999.'));
            GDb.Execute('UPDATE plans SET sort = CAST(:s AS integer) WHERE id = CAST(:p AS bigint)',
              [PI('s', LInt), PI('p', LPlan.Id)], ATx);
            LChanged.AddPair('sort', TJSONNumber.Create(LInt));
            Inc(LRowCount);
          end;
          LVal := JVal(LBody, 'on_sale');
          if LVal <> nil then
          begin
            if not (LVal is TJSONBool) then
              raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('on_sale precisa ser verdadeiro ou falso.'));
            GDb.Execute('UPDATE plans SET on_sale = CAST(:v AS boolean) WHERE id = CAST(:p AS bigint)',
              [P('v', LowerCase(BoolToStr(TJSONBool(LVal).AsBoolean, True))), PI('p', LPlan.Id)], ATx);
            LChanged.AddPair('on_sale', TJSONBool.Create(TJSONBool(LVal).AsBoolean));
            Inc(LRowCount);
          end;
          LVal := JVal(LBody, 'is_trial_plan');
          if LVal <> nil then
          begin
            if not (LVal is TJSONBool) then
              raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('is_trial_plan precisa ser verdadeiro ou falso.'));
            if LPlan.Kind <> 'plan' then
              raise EAdminHttp.Create(422, 'NOT-PLAN', Pt('S'#$00F3' um plano (n'#$00E3'o um pacote) pode ser o do teste gr'#$00E1'tis.'));
            if TJSONBool(LVal).AsBoolean then
            begin
              GDb.Execute('UPDATE plans SET is_trial_plan = false WHERE is_trial_plan AND id <> CAST(:p AS bigint)',
                [PI('p', LPlan.Id)], ATx);
              GDb.Execute('UPDATE plans SET is_trial_plan = true WHERE id = CAST(:p AS bigint)', [PI('p', LPlan.Id)], ATx);
            end
            else if QueryScalar('SELECT CAST(is_trial_plan AS text) AS v FROM plans WHERE id = CAST(:p AS bigint)',
              [PI('p', LPlan.Id)], ATx) = 'true' then
              raise EAdminHttp.Create(422, 'TRIAL-REQUIRED',
                Pt('Este '#$00E9' o plano do teste gr'#$00E1'tis. Para trocar, marque outro plano como o do teste.'));
            LChanged.AddPair('is_trial_plan', TJSONBool.Create(TJSONBool(LVal).AsBoolean));
            Inc(LRowCount);
          end;
          if JHas(LBody, 'bling_skus') then
          begin
            LSkuChanged := TJSONObject.Create;
            ApplySkuChange(ATx, LPlan.Id, 'monthly', LSkus.Monthly, LSkuChanged);
            ApplySkuChange(ATx, LPlan.Id, 'annual', LSkus.Annual, LSkuChanged);
            if LSkuChanged.Count > 0 then
              LChanged.AddPair('bling_skus', LSkuChanged)   { LChanged passa a ser o dono }
            else
              LSkuChanged.Free;
            Inc(LRowCount);
          end;
          if LRowCount = 0 then
            raise EAdminHttp.Create(422, 'VAL-PLAN',
              Pt('Envie ao menos um campo: name, sort, on_sale, is_trial_plan ou bling_skus.'));
          if LChanged.Count > 0 then
            AuditAdd(ATx, LUser.Username, 'plan.update', 'plan', LCode, ClientIp, LChanged.ToJSON);
          { nome, ordem, "a venda" e plano do teste aparecem no catalogo do Tramo (sem mudanca de verdade, nada e enfileirado);
            o SKU do Bling e interno e nao vai para o Tramo }
          if LPlan.Kind = 'plan' then
            QueueCatalogEvent(ATx, BillingNowUtc, False);
          LJson := PlanJsonByCode(ATx, LCode);
        end);
      RenderDataText(200, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LChanged.Free;
    LBody.Free;
  end;
end;

{ Consulta de SKU para a tela do cadastro: so le, nao grava. }
procedure TAdminCatalogController.CheckBlingSku;
var
  LBody: TJSONObject;
  LSku, LPlan, LOwnerPlan, LOwnerCycle, LJson: string;
  LProd: TBlingProduct;
  LRow: TFwkRow;
  LTaken: Boolean;
begin
  LBody := nil;
  try
    try
      Authenticate;
      LBody := ReadBody;
      LSku := SkuText(JVal(LBody, 'sku'), 'sku');
      if LSku = '' then
        raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('Informe o SKU.'));
      LPlan := LowerCase(Trim(JStr(LBody, 'plan')));
      { quem ja usa o SKU (sem diferenca de caixa); o proprio plano que consulta nao conta }
      LTaken := False;
      LOwnerPlan := '';
      LOwnerCycle := '';
      if GDb.QueryOne('SELECT p.code AS pcode, k.cycle AS cycle FROM plan_bling_skus k JOIN plans p ON p.id = k.plan_id ' +
        'WHERE lower(k.sku) = lower(:s) AND p.code <> :pl', [P('s', LSku), P('pl', LPlan)], LRow) then
        try
          LTaken := True;
          LOwnerPlan := VarText(LRow['pcode']);
          LOwnerCycle := VarText(LRow['cycle']);
        finally
          LRow.Free;
        end;
      try
        LProd := BlingCatalog.LookupSku(LSku);
      except
        on E: EBlingNotConnected do
          raise EAdminHttp.Create(503, 'BLING-NOT-CONNECTED', E.Message);
        on E: EProviderError do
          raise EAdminHttp.Create(503, 'BLING-UNAVAILABLE',
            Pt('N'#$00E3'o foi poss'#$00ED'vel consultar o Bling agora. Tente de novo em instantes.'));
      end;
      LJson := '{"sku":' + JsonQuote(LSku) + ',"found":' + LowerCase(BoolToStr(LProd.Found, True)) +
        ',"name":' + JsonQuote(LProd.Name) + ',"kind":' + JsonQuote(LProd.Kind) +
        ',"service_list":' + JsonQuote(LProd.ServiceList) + ',"price_cents":' + IntToStr(LProd.PriceCents) + ',"inactive":' + LowerCase(BoolToStr(LProd.Inactive, True)) + ',"taken_by":';
      if LTaken then
        LJson := LJson + '{"plan":' + JsonQuote(LOwnerPlan) + ',"cycle":' + JsonQuote(LOwnerCycle) + '}'
      else
        LJson := LJson + 'null';
      LJson := LJson + ',"usable":' + LowerCase(BoolToStr(LProd.Found and (LProd.Kind = 'S') and (not LProd.Inactive) and (not LTaken), True)) + '}';
      RenderDataText(200, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminCatalogController.SetTargets;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LCode, LJson: string;
  LCodes: TList<string>;
  LVal: TJSONValue;
  LItem: TJSONValue;
  LTarget: string;
begin
  LBody := nil;
  LCodes := TList<string>.Create;
  try
    try
      LUser := Authenticate;
      LCode := PathCode;
      LBody := ReadBody;
      LVal := JVal(LBody, 'plans');
      if not (LVal is TJSONArray) then
        raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('Envie "plans": uma lista de c'#$00F3'digos de plano.'));
      for LItem in TJSONArray(LVal) do
      begin
        if not (LItem is TJSONString) then
          raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('"plans" precisa ser uma lista de c'#$00F3'digos de plano.'));
        LTarget := LowerCase(Trim(TJSONString(LItem).Value));
        if not IsValidPlanCode(LTarget) then
          raise EAdminHttp.Create(422, 'VAL-PLAN', Pt('C'#$00F3'digo de plano inv'#$00E1'lido na lista.'));
        if not LCodes.Contains(LTarget) then
          LCodes.Add(LTarget);
      end;
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LPlan: TPlanRow;
          LTc, LTpId: string;
        begin
          LPlan := LoadPlan(ATx, LCode, True);
          if LPlan.Kind <> 'pack' then
            raise EAdminHttp.Create(422, 'NOT-PACK', Pt('S'#$00F3' um pacote tem planos de destino.'));
          GDb.Execute('DELETE FROM plan_pack_targets WHERE pack_id = CAST(:p AS bigint)', [PI('p', LPlan.Id)], ATx);
          for LTc in LCodes do
          begin
            LTpId := QueryScalar('SELECT id AS v FROM plans WHERE code = :c', [P('c', LTc)], ATx);
            if LTpId = '' then
              raise EAdminHttp.Create(422, 'TARGET-UNKNOWN', Format(Pt('O plano de destino "%s" n'#$00E3'o existe.'), [LTc]));
            GDb.Execute('INSERT INTO plan_pack_targets (pack_id, plan_id) VALUES (CAST(:a AS bigint), CAST(:b AS bigint))',
              [PI('a', LPlan.Id), P('b', LTpId)], ATx);
          end;
          AuditAdd(ATx, LUser.Username, 'plan.targets', 'plan', LCode, ClientIp,
            '{"count":' + IntToStr(LCodes.Count) + '}');
          LJson := PlanJsonByCode(ATx, LCode);
        end);
      RenderDataText(200, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LCodes.Free;
    LBody.Free;
  end;
end;

procedure TAdminCatalogController.ListVersions;
var
  LCode: string;
begin
  try
    Authenticate;
    LCode := PathCode;
    LoadPlan(nil, LCode, False);
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''number'', v.number, ''status'', v.status, ''note'', v.note, ' +
      '''created_by'', v.created_by, ''created_at'', ' + SqlIso('v.created_at') + ', ' +
      '''published_by'', v.published_by, ''published_at'', ' + SqlIso('v.published_at') + ', ' +
      '''retired_at'', ' + SqlIso('v.retired_at') + ', ' +
      '''prices'', jsonb_build_object(' +
      '  ''monthly'', (SELECT x.amount_cents FROM plan_version_prices x WHERE x.version_id = v.id AND x.cycle = ''monthly''), ' +
      '  ''annual'', (SELECT x.amount_cents FROM plan_version_prices x WHERE x.version_id = v.id AND x.cycle = ''annual''))) ' +
      'AS text) AS j FROM plan_versions v JOIN plans p ON p.id = v.plan_id WHERE p.code = :c ORDER BY v.number DESC',
      [P('c', LCode)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.GetVersion;
var
  LCode, LJson: string;
  LNumber: Integer;
begin
  try
    Authenticate;
    LCode := PathCode;
    LNumber := PathNumber('number');
    LJson := QueryJsonText(VersionJsonSql + 'WHERE p.code = :c AND v.number = CAST(:n AS integer)',
      [P('c', LCode), PI('n', LNumber)]);
    if LJson = '' then
      raise EAdminHttp.Create(404, 'VERSION-NOT-FOUND', Pt('Vers'#$00E3'o n'#$00E3'o encontrada.'));
    RenderDataText(200, LJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.GetDraft;
begin
  try
    Authenticate;
    RenderDataText(200, DraftJson(nil, PathCode));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.CreateDraft;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LCode, LJson: string;
  LFrom: Int64;
  LVal: TJSONValue;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LCode := PathCode;
      LBody := ReadBodyOptional;
      LFrom := 0;
      LVal := JVal(LBody, 'from');
      if not JIsNull(LVal) then
        if not JIntOf(LVal, LFrom) or (LFrom < 1) then
          raise EAdminHttp.Create(422, 'VAL-DRAFT', Pt('from precisa ser o n'#$00FA'mero de uma vers'#$00E3'o do plano.'));
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LPlan: TPlanRow;
          LBaseId, LNewId: string;
          LNext, LCopied: Integer;
        begin
          LPlan := LoadPlan(ATx, LCode, True);
          if QueryScalar('SELECT id AS v FROM plan_versions WHERE plan_id = CAST(:p AS bigint) AND status = ''draft''',
            [PI('p', LPlan.Id)], ATx) <> '' then
            raise EAdminHttp.Create(409, 'DRAFT-EXISTS', Pt('Este plano j'#$00E1' tem um rascunho. Edite ou descarte o que existe.'));
          if LFrom > 0 then
          begin
            LBaseId := QueryScalar('SELECT id AS v FROM plan_versions WHERE plan_id = CAST(:p AS bigint) AND number = CAST(:n AS integer)',
              [PI('p', LPlan.Id), PI('n', LFrom)], ATx);
            if LBaseId = '' then
              raise EAdminHttp.Create(404, 'VERSION-NOT-FOUND', Pt('Vers'#$00E3'o n'#$00E3'o encontrada.'));
          end
          else
            LBaseId := QueryScalar('SELECT id AS v FROM plan_versions WHERE plan_id = CAST(:p AS bigint) AND status = ''published''',
              [PI('p', LPlan.Id)], ATx);
          LNext := StrToIntDef(QueryScalar('SELECT COALESCE(max(number), 0) + 1 AS v FROM plan_versions WHERE plan_id = CAST(:p AS bigint)',
            [PI('p', LPlan.Id)], ATx), 1);
          LNewId := QueryScalar('INSERT INTO plan_versions (plan_id, number, status, note, created_by) ' +
            'VALUES (CAST(:p AS bigint), CAST(:n AS integer), ''draft'', '''', :u) RETURNING id AS v',
            [PI('p', LPlan.Id), PI('n', LNext), P('u', LUser.Username)], ATx);
          if LBaseId <> '' then
          begin
            GDb.Execute('INSERT INTO plan_version_resources (version_id, resource_key, enabled, limit_value) ' +
              'SELECT CAST(:n AS bigint), resource_key, enabled, limit_value FROM plan_version_resources ' +
              'WHERE version_id = CAST(:b AS bigint)', [P('n', LNewId), P('b', LBaseId)], ATx);
            GDb.Execute('INSERT INTO plan_version_prices (version_id, cycle, amount_cents) ' +
              'SELECT CAST(:n AS bigint), cycle, amount_cents FROM plan_version_prices WHERE version_id = CAST(:b AS bigint)',
              [P('n', LNewId), P('b', LBaseId)], ATx);
          end;
          { Plano sem nenhuma versao (o unico rascunho foi descartado antes de publicar): nasce vazio, sem de onde copiar.
            Sem esta guarda, CAST('' AS bigint) derrubava o pedido com "Valor invalido". }
          LCopied := 0;
          if LBaseId <> '' then
            LCopied := StrToIntDef(QueryScalar('SELECT number AS v FROM plan_versions WHERE id = CAST(:b AS bigint)', [P('b', LBaseId)], ATx), 0);
          AuditAdd(ATx, LUser.Username, 'draft.create', 'plan', LCode, ClientIp,
            '{"number":' + IntToStr(LNext) + ',"copied_from":' + IntToStr(LCopied) + '}');
          LJson := DraftJson(ATx, LCode);
        end);
      RenderDataText(201, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminCatalogController.PatchDraft;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LCode, LJson: string;
  LTouched: TJSONObject;
begin
  LBody := nil;
  LTouched := TJSONObject.Create;
  try
    try
      LUser := Authenticate;
      LCode := PathCode;
      LBody := ReadBody;
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LPlan: TPlanRow;
          LVersionId, LCycle, LKey, LKind: string;
          LMeta: TList<TResMeta>;
          LKinds: TDictionary<string, string>;
          LM: TResMeta;
          LPrices, LRes, LPriceVal: TJSONValue;
          LPair: TJSONPair;
          LPriceObj: TJSONObject;
          LArr: TJSONArray;
          LEl: TJSONValue;
          LObj: TJSONObject;
          LAmount, LNum: Int64;
          LKeys: TJSONArray;
          LCycles: TJSONArray;
          LDone: Integer;
          LFlag: TJSONValue;
          LVal, LUnlim, LEnabled: TJSONValue;
          LUnlimited, LUnsetOn: Boolean;
        begin
          LPlan := LoadPlan(ATx, LCode, True);
          LVersionId := QueryScalar('SELECT id AS v FROM plan_versions WHERE plan_id = CAST(:p AS bigint) AND status = ''draft''',
            [PI('p', LPlan.Id)], ATx);
          if LVersionId = '' then
            raise EAdminHttp.Create(404, 'NO-DRAFT', Pt('Este plano n'#$00E3'o tem rascunho. Abra um com POST /plans/{code}/draft.'));
          LDone := 0;

          if JHas(LBody, 'note') then
          begin
            GDb.Execute('UPDATE plan_versions SET note = :n WHERE id = CAST(:v AS bigint)',
              [P('n', TextField(LBody, 'note', 500, False, 'VAL-DRAFT')), P('v', LVersionId)], ATx);
            LTouched.AddPair('note', TJSONBool.Create(True));
            Inc(LDone);
          end;

          LPrices := JVal(LBody, 'prices');
          if LPrices <> nil then
          begin
            if not (LPrices is TJSONObject) then
              raise EAdminHttp.Create(422, 'VAL-DRAFT', Pt('prices precisa ser um objeto com monthly e/ou annual.'));
            LPriceObj := TJSONObject(LPrices);
            LCycles := TJSONArray.Create;
            LTouched.AddPair('prices', LCycles);
            for LCycle in ['monthly', 'annual'] do
            begin
              LPriceVal := JVal(LPriceObj, LCycle);
              if LPriceVal = nil then
                Continue;
              if LPriceVal is TJSONNull then
                GDb.Execute('DELETE FROM plan_version_prices WHERE version_id = CAST(:v AS bigint) AND cycle = :c',
                  [P('v', LVersionId), P('c', LCycle)], ATx)
              else
              begin
                LAmount := IntFromJson(LPriceVal, 'prices.' + LCycle, 1, MAX_PRICE_CENTS);
                GDb.Execute('INSERT INTO plan_version_prices (version_id, cycle, amount_cents) ' +
                  'VALUES (CAST(:v AS bigint), :c, CAST(:a AS bigint)) ' +
                  'ON CONFLICT (version_id, cycle) DO UPDATE SET amount_cents = EXCLUDED.amount_cents',
                  [P('v', LVersionId), P('c', LCycle), PI('a', LAmount)], ATx);
              end;
              LCycles.Add(LCycle);
              Inc(LDone);
            end;
            for LPair in LPriceObj do
              if (LPair.JsonString.Value <> 'monthly') and (LPair.JsonString.Value <> 'annual') then
                raise EAdminHttp.Create(422, 'VAL-DRAFT', Pt('prices s'#$00F3' aceita monthly e annual.'));
          end;

          LRes := JVal(LBody, 'resources');
          if LRes <> nil then
          begin
            if not (LRes is TJSONArray) then
              raise EAdminHttp.Create(422, 'VAL-DRAFT', Pt('resources precisa ser uma lista de {key, ...}.'));
            LArr := TJSONArray(LRes);
            LMeta := LoadMeta(ATx);
            LKinds := TDictionary<string, string>.Create;
            try
              for LM in LMeta do
                LKinds.Add(LM.Key, LM.Kind);
              LKeys := TJSONArray.Create;
              LTouched.AddPair('resources', LKeys);
              for LEl in LArr do
              begin
                if not (LEl is TJSONObject) then
                  raise EAdminHttp.Create(422, 'VAL-DRAFT', Pt('Cada item de resources precisa ser um objeto com "key".'));
                LObj := TJSONObject(LEl);
                LKey := JStr(LObj, 'key');
                if not LKinds.TryGetValue(LKey, LKind) then
                  raise EAdminHttp.Create(422, 'VAL-DRAFT', Format(Pt('Recurso desconhecido: %s (veja GET /resources).'), [Copy(LKey, 1, 60)]));
                LUnsetOn := False;
                LFlag := JVal(LObj, 'unset');
                if LFlag <> nil then
                begin
                  if not (LFlag is TJSONBool) then
                    raise EAdminHttp.Create(422, 'VAL-DRAFT', Format(Pt('%s: unset precisa ser verdadeiro ou falso.'), [LKey]));
                  LUnsetOn := TJSONBool(LFlag).AsBoolean;
                end;
                if LUnsetOn then
                  GDb.Execute('DELETE FROM plan_version_resources WHERE version_id = CAST(:v AS bigint) AND resource_key = :k',
                    [P('v', LVersionId), P('k', LKey)], ATx)
                else if LKind = 'feature' then
                begin
                  if LPlan.Kind = 'pack' then
                    raise EAdminHttp.Create(422, 'PACK-ONLY-LIMITS', Format(Pt('Um pacote s'#$00F3' soma limites: "%s" '#$00E9' uma fun'#$00E7''#$00E3'o.'), [LKey]));
                  LEnabled := JVal(LObj, 'enabled');
                  if not (LEnabled is TJSONBool) then
                    raise EAdminHttp.Create(422, 'VAL-DRAFT', Format(Pt('%s '#$00E9' uma fun'#$00E7''#$00E3'o: envie "enabled": true ou false.'), [LKey]));
                  GDb.Execute('INSERT INTO plan_version_resources (version_id, resource_key, enabled, limit_value) ' +
                    'VALUES (CAST(:v AS bigint), :k, CAST(:e AS boolean), NULL) ' +
                    'ON CONFLICT (version_id, resource_key) DO UPDATE SET enabled = EXCLUDED.enabled, limit_value = NULL',
                    [P('v', LVersionId), P('k', LKey), P('e', LowerCase(BoolToStr(TJSONBool(LEnabled).AsBoolean, True)))], ATx);
                end
                else
                begin
                  LUnlim := JVal(LObj, 'unlimited');
                  LVal := JVal(LObj, 'value');
                  LUnlimited := (LUnlim is TJSONBool) and TJSONBool(LUnlim).AsBoolean;
                  if LUnlimited then
                  begin
                    if LPlan.Kind = 'pack' then
                      raise EAdminHttp.Create(422, 'PACK-NO-UNLIMITED', Format(Pt('Um pacote soma um n'#$00FA'mero: "%s" n'#$00E3'o pode ser sem limite.'), [LKey]));
                    GDb.Execute('INSERT INTO plan_version_resources (version_id, resource_key, enabled, limit_value) ' +
                      'VALUES (CAST(:v AS bigint), :k, NULL, NULL) ' +
                      'ON CONFLICT (version_id, resource_key) DO UPDATE SET enabled = NULL, limit_value = NULL',
                      [P('v', LVersionId), P('k', LKey)], ATx);
                  end
                  else
                  begin
                    if JIsNull(LVal) then
                      raise EAdminHttp.Create(422, 'VAL-DRAFT', Format(Pt('%s '#$00E9' um limite: envie "value" (n'#$00FA'mero) ou "unlimited": true.'), [LKey]));
                    LNum := IntFromJson(LVal, LKey + '.value', 0, MAX_LIMIT_VALUE);
                    GDb.Execute('INSERT INTO plan_version_resources (version_id, resource_key, enabled, limit_value) ' +
                      'VALUES (CAST(:v AS bigint), :k, NULL, CAST(:l AS integer)) ' +
                      'ON CONFLICT (version_id, resource_key) DO UPDATE SET enabled = NULL, limit_value = EXCLUDED.limit_value',
                      [P('v', LVersionId), P('k', LKey), PI('l', LNum)], ATx);
                  end;
                end;
                LKeys.Add(LKey);
                Inc(LDone);
              end;
            finally
              LKinds.Free;
              LMeta.Free;
            end;
          end;

          if LDone = 0 then
            raise EAdminHttp.Create(422, 'VAL-DRAFT', Pt('Envie ao menos um campo: note, prices ou resources.'));
          AuditAdd(ATx, LUser.Username, 'draft.update', 'plan', LCode, ClientIp, LTouched.ToJSON);
          LJson := DraftJson(ATx, LCode);
        end);
      RenderDataText(200, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LTouched.Free;
    LBody.Free;
  end;
end;

procedure TAdminCatalogController.DeleteDraft;
var
  LUser: TAdminUser;
  LCode: string;
  LData: TJSONObject;
begin
  try
    LUser := Authenticate;
    LCode := PathCode;
    RunTx(
      procedure(const ATx: IFwkTransaction)
      var
        LPlan: TPlanRow;
        LNumber: string;
      begin
        LPlan := LoadPlan(ATx, LCode, True);
        LNumber := QueryScalar('SELECT number AS v FROM plan_versions WHERE plan_id = CAST(:p AS bigint) AND status = ''draft''',
          [PI('p', LPlan.Id)], ATx);
        if LNumber = '' then
          raise EAdminHttp.Create(404, 'NO-DRAFT', Pt('Este plano n'#$00E3'o tem rascunho.'));
        GDb.Execute('DELETE FROM plan_versions WHERE plan_id = CAST(:p AS bigint) AND status = ''draft''',
          [PI('p', LPlan.Id)], ATx);
        AuditAdd(ATx, LUser.Username, 'draft.delete', 'plan', LCode, ClientIp, '{"number":' + LNumber + '}');
      end);
    LData := TJSONObject.Create;
    LData.AddPair('deleted', TJSONBool.Create(True));
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.DraftImpact;
var
  LCode: string;
  LPlan: TPlanRow;
  LDraft, LPub: TSnap;
  LMeta: TList<TResMeta>;
  LImpact: TImpact;
begin
  try
    Authenticate;
    LCode := PathCode;
    LPlan := LoadPlan(nil, LCode, False);
    LDraft := LoadSnapByStatus(nil, LPlan.Id, 'draft');
    if LDraft = nil then
      raise EAdminHttp.Create(404, 'NO-DRAFT', Pt('Este plano n'#$00E3'o tem rascunho.'));
    LPub := nil;
    LMeta := nil;
    try
      LPub := LoadSnapByStatus(nil, LPlan.Id, 'published');
      LMeta := LoadMeta(nil);
      LImpact := BuildImpact(nil, LPlan, LDraft, LPub, LMeta);
    finally
      LMeta.Free;
      LPub.Free;
      LDraft.Free;
    end;
    RenderOk(LImpact.Json);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminCatalogController.PublishDraft;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LCode: string;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    try
      LUser := Authenticate;
      LCode := PathCode;
      LBody := ReadBodyOptional;
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LPlan: TPlanRow;
          LDraft, LPub: TSnap;
          LMeta: TList<TResMeta>;
          LImpact: TImpact;
          LPolicy, LNote, LPublishedAt, LPubId, LPrevNum: string;
          LNotice: Int64;
          LVal: TJSONValue;
          LRows: TFwkRowSet;
          LPrevId: string;
        begin
          LPlan := LoadPlan(ATx, LCode, True);
          LDraft := LoadSnapByStatus(ATx, LPlan.Id, 'draft');
          if LDraft = nil then
            raise EAdminHttp.Create(404, 'NO-DRAFT', Pt('Este plano n'#$00E3'o tem rascunho.'));
          LPub := nil;
          LMeta := nil;
          LImpact.Json := nil;
          try
            LPub := LoadSnapByStatus(ATx, LPlan.Id, 'published');
            LMeta := LoadMeta(ATx);

            { escolhas da publicacao }
            LPolicy := TextField(LBody, 'policy', 20, False, 'VAL-PUBLISH');
            if LPolicy = '' then
              if SettingBool('keep_existing_default', ATx) then
                LPolicy := 'keep_existing'
              else
                LPolicy := 'renewal';
            if (LPolicy <> 'renewal') and (LPolicy <> 'keep_existing') then
              raise EAdminHttp.Create(422, 'VAL-PUBLISH', Pt('policy precisa ser renewal ou keep_existing.'));
            LVal := JVal(LBody, 'notice_days');
            if JIsNull(LVal) then
              LNotice := SettingInt('notice_days_default', ATx)
            else if not JIntOf(LVal, LNotice) then
              raise EAdminHttp.Create(422, 'VAL-PUBLISH', Pt('notice_days precisa ser um n'#$00FA'mero inteiro.'));
            if LNotice < LEGAL_MIN_NOTICE_DAYS then
              raise EAdminHttp.Create(422, 'VAL-PUBLISH',
                Format(Pt('O aviso m'#$00ED'nimo '#$00E9' de %d dias (Termos de Uso).'), [LEGAL_MIN_NOTICE_DAYS]));
            if LNotice > 365 then
              raise EAdminHttp.Create(422, 'VAL-PUBLISH', Pt('O aviso m'#$00E1'ximo '#$00E9' de 365 dias.'));
            LNote := TextField(LBody, 'note', 500, False, 'VAL-PUBLISH');

            LImpact := BuildImpact(ATx, LPlan, LDraft, LPub, LMeta);
            if not LImpact.CanPublish then
              raise EAdminHttp.Create(422, 'PUBLISH-BLOCKED', LImpact.FirstBlocking);

            LPrevId := '';
            LPrevNum := '';
            if LPub <> nil then
            begin
              LPrevId := IntToStr(LPub.VersionId);
              LPrevNum := IntToStr(LPub.Number);
              { A anterior sai primeiro: so pode haver uma publicada por plano. }
              GDb.Execute('UPDATE plan_versions SET status = ''retired'', retired_at = now() WHERE id = CAST(:v AS bigint)',
                [P('v', LPrevId)], ATx);
            end;
            GDb.Execute('UPDATE plan_versions SET status = ''published'', published_by = :u, published_at = now() ' +
              'WHERE id = CAST(:v AS bigint)', [P('u', LUser.Username), PI('v', LDraft.VersionId)], ATx);
            LRows := GDb.Query('INSERT INTO publications (plan_id, version_id, previous_version_id, policy, notice_days, note, ' +
              'impact, published_by) VALUES (CAST(:p AS bigint), CAST(:v AS bigint), CAST(NULLIF(:prev, '''') AS bigint), ' +
              ':pol, CAST(:nd AS integer), :note, CAST(:imp AS jsonb), :u) RETURNING id, ' + SqlIso('published_at') + ' AS pat',
              [PI('p', LPlan.Id), PI('v', LDraft.VersionId), P('prev', LPrevId), P('pol', LPolicy), PI('nd', LNotice),
               P('note', LNote), P('imp', LImpact.Json.ToJSON), P('u', LUser.Username)], ATx);
            try
              LPubId := VarText(LRows[0]['id']);
              LPublishedAt := VarText(LRows[0]['pat']);
            finally
              LRows.Free;
            end;
            AuditAdd(ATx, LUser.Username, 'plan.publish', 'plan', LCode, ClientIp,
              '{"number":' + IntToStr(LDraft.Number) + ',"policy":"' + LPolicy + '","notice_days":' + IntToStr(LNotice) +
              ',"requires_notice":' + LowerCase(BoolToStr(LImpact.RequiresNotice, True)) + '}');
            { quem ja assina o plano: a troca de versao entra na agenda de cada assinatura, na mesma transacao }
            SchedulePlanChanges(ATx, LPlan.Id, StrToInt64(LPubId), LDraft.VersionId, LPolicy, Integer(LNotice), BillingNowUtc);
            { o catalogo que o Tramo conhece muda junto, na mesma transacao (pacote nao entra no catalogo do Tramo) }
            if LPlan.Kind = 'plan' then
              QueueCatalogEvent(ATx, BillingNowUtc, False);

            LResult := TJSONObject.Create;
            LResult.AddPair('plan', LCode);
            LResult.AddPair('number', TJSONNumber.Create(LDraft.Number));
            LResult.AddPair('published_at', LPublishedAt);
            LResult.AddPair('publication_id', TJSONNumber.Create(StrToInt64(LPubId)));
            LResult.AddPair('policy', LPolicy);
            LResult.AddPair('notice_days', TJSONNumber.Create(LNotice));
            if LPrevNum = '' then
              LResult.AddPair('previous_number', TJSONNull.Create)
            else
              LResult.AddPair('previous_number', TJSONNumber.Create(StrToInt(LPrevNum)));
            LResult.AddPair('impact', LImpact.Json);
            LImpact.Json := nil;
          finally
            LImpact.Json.Free;
            LMeta.Free;
            LPub.Free;
            LDraft.Free;
          end;
        end);
      RenderOk(LResult);
      LResult := nil;
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LResult.Free;
    LBody.Free;
  end;
end;

procedure TAdminCatalogController.SyncCatalog;
var
  LUser: TAdminUser;
  LEventId, LStatus: string;
  LResult: TJSONObject;
begin
  LResult := nil;
  try
    try
      LUser := Authenticate;
      LEventId := '';
      RunTx(
        procedure(const ATx: IFwkTransaction)
        begin
          LEventId := QueueCatalogEvent(ATx, BillingNowUtc, True);
          if LEventId = '' then
            raise EAdminHttp.Create(422, 'CATALOG-EMPTY', Pt('Nenhum plano est'#$00E1' publicado ainda.'));
          AuditAdd(ATx, LUser.Username, 'catalog.sync', 'catalog', '', ClientIp, '{"event_id":"' + LEventId + '"}');
        end);
      try
        DeliverLicenseOutbox(BillingNowUtc);
      except
        on E: Exception do
          { entregar e uma tentativa: o evento ja esta na fila e o agendador repete }
          if GLog <> nil then
            GLog.Error('Falha ao entregar o catalogo ao Tramo', E);
      end;
      LStatus := QueryScalar('SELECT status FROM license_outbox WHERE event_id = CAST(:e AS uuid)', [P('e', LEventId)]);
      LResult := TJSONObject.Create;
      LResult.AddPair('event_id', LEventId);
      LResult.AddPair('status', LStatus);
      RenderOk(LResult);
      LResult := nil;
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LResult.Free;
  end;
end;

end.
