unit AdminTransferControllerU;

// Levar os planos e pacotes da homologacao para a producao (migration 024).
//
// Sao dois servidores e dois bancos. Quem recebe (producao) gera um codigo de uso unico, que vale 30 minutos; quem envia
// (homologacao) usa o codigo e fala de servidor a servidor. Nenhuma senha passa de um para o outro.
//
// O que chega NAO e publicado: preco, funcoes e limites entram no rascunho do plano. Nome, ordem, SKU e planos do pacote
// valem na hora. A previa e a propria importacao, desfeita no fim da transacao: o que ela mostra e o que vai acontecer.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/catalog')]
  TAdminTransferController = class(TAdminBaseController)
  public
    [MVCPath('/receive-code')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Planos', 'Gera o c'#$00F3'digo de uso '#$00FA'nico (30 minutos) para este servidor receber os planos de outro. O anterior deixa de valer. A homologa'#$00E7''#$00E3'o n'#$00E3'o recebe.', 'createReceiveCode')]
    [MVCSwagResponses(200, 'data: token, expires_at')]
    [MVCSwagResponses(409, 'Este servidor n'#$00E3'o recebe (TRANSFER-RECEIVER)', TAdminErrorResponse)]
    procedure CreateReceiveCode;

    [MVCPath('/receive')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Planos', 'Servidor a servidor: recebe os planos com o c'#$00F3'digo de uso '#$00FA'nico no corpo (token). apply=false s'#$00F3' mostra o que mudaria. Pre'#$00E7'os, fun'#$00E7''#$00F5'es e limites entram no rascunho; nada '#$00E9' publicado.', 'receiveCatalog')]
    [MVCSwagResponses(200, 'data: environment, applied, plans, texts')]
    [MVCSwagResponses(422, 'C'#$00F3'digo vencido ou j'#$00E1' usado (TRANSFER-CODE)', TAdminErrorResponse)]
    procedure Receive;

    [MVCPath('/transfer')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Planos', 'Envia os planos e pacotes deste servidor para o que gerou o c'#$00F3'digo: {code, plans?, texts?, apply}. Vai a vers'#$00E3'o publicada; sem ela, o rascunho.', 'transferCatalog')]
    [MVCSwagResponses(200, 'data: o que o destino respondeu')]
    [MVCSwagResponses(422, 'C'#$00F3'digo inv'#$00E1'lido ou recusado (TRANSFER-CODE, TRANSFER-REFUSED)', TAdminErrorResponse)]
    [MVCSwagResponses(502, 'O destino n'#$00E3'o respondeu (TRANSFER-UNREACHABLE)', TAdminErrorResponse)]
    procedure Transfer;
  end;

implementation

uses
  System.SysUtils,
  System.Classes,
  System.JSON,
  System.NetEncoding,
  System.Net.HttpClient,
  System.Net.URLClient,
  Fwk.Database,
  AdminAuthU,
  AdminBlingU,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminLicenseU,
  AdminUtilU;

type
  { a previa: desfaz a transacao depois de calcular tudo }
  EPreviewDone = class(Exception);

const
  { precos e recursos de uma versao num formato comparavel (funcao desligada = sem linha) }
  PRICES_SQL = 'COALESCE((SELECT jsonb_object_agg(x.cycle, x.amount_cents) FROM plan_version_prices x WHERE x.version_id = v.id), jsonb_build_object())';
  RESOURCES_SQL = 'COALESCE((SELECT jsonb_object_agg(x.resource_key, jsonb_build_object(''enabled'', x.enabled, ''limit_value'', x.limit_value)) ' +
    'FROM plan_version_resources x WHERE x.version_id = v.id AND x.enabled IS DISTINCT FROM false), jsonb_build_object())';

procedure TAdminTransferController.CreateReceiveCode;
var
  LUser: TAdminUser;
  LToken, LExpires: string;
begin
  try
    LUser := Authenticate;
    if ServerEnvironment = 'hml' then
      raise EAdminHttp.Create(409, 'TRANSFER-RECEIVER', Pt('A homologa\u00E7\u00E3o s\u00F3 envia. Gere o c\u00F3digo no painel da produ\u00E7\u00E3o.'));
    LToken := SecureRandomHex(24);
    RunTx(
      procedure(const ATx: IFwkTransaction)
      begin
        GDb.Execute('DELETE FROM catalog_receive_codes WHERE used_at IS NULL', [], ATx);
        LExpires := QueryScalar('INSERT INTO catalog_receive_codes (token_hash, created_by, expires_at) ' +
          'VALUES (:h, :u, now() + interval ''30 minutes'') RETURNING ' + SqlIso('expires_at') + ' AS v',
          [PTxt('h', Sha256Hex(LToken)), PTxt('u', LUser.Username)], ATx);
        AuditAdd(ATx, LUser.Username, 'catalog.receive_code', 'catalog', '', ClientIp, '');
      end);
    RenderDataText(200, '{"token":' + JsonQuote(LToken) + ',"expires_at":' + JsonQuote(LExpires) + '}');
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---- quem recebe ---- }

function BoolJson(const AValue: Boolean): string;
begin
  Result := LowerCase(BoolToStr(AValue, True));
end;

function ObjOf(const AObj: TJSONObject; const AName: string): TJSONObject;
begin
  Result := nil;
  if JVal(AObj, AName) is TJSONObject then
    Result := TJSONObject(JVal(AObj, AName));
end;

{ Um plano ou pacote do pedido. Devolve o que mudou, para a tela. }
function ReceivePlan(const ATx: IFwkTransaction; const AItem: TJSONObject; const AUser, AIp: string; var AAny: Boolean): TJSONObject;
var
  LRow: TFwkRow;
  LCode, LName, LKind, LPlanId, LAction, LCycle, LSku, LOwner, LContent, LDraftId, LPubId, LDraftNote, LNewId, LTarget, LTargetId, LBefore: string;
  LSort: Int64;
  LChanged, LWarn, LWanted: TJSONArray;
  LSkus, LSku1, LVersion: TJSONObject;
  LVal: TJSONValue;
  LSame, LFound: Boolean;
  LCount: Integer;

  procedure Warn(const AText: string);
  begin
    LWarn.Add(Pt(AText));
  end;

  function SameContent(const AVersionId: string): Boolean;
  begin
    Result := (AVersionId <> '') and (QueryScalar('SELECT CAST(jsonb_build_object(''prices'', ' + PRICES_SQL + ', ''resources'', ' + RESOURCES_SQL +
      ') = CAST(:c AS jsonb) AS text) AS v FROM plan_versions v WHERE v.id = CAST(:i AS bigint)', [PTxt('c', LContent), PTxt('i', AVersionId)], ATx) = 'true');
  end;

begin
  Result := TJSONObject.Create;
  try
    LCode := JStr(AItem, 'code');
    LName := CleanText(JStr(AItem, 'name'), 80);
    LKind := JStr(AItem, 'kind');
    if not JIntOf(JVal(AItem, 'sort'), LSort) then
      LSort := 0;
    if (not IsValidPlanCode(LCode)) or (LName = '') or ((LKind <> 'plan') and (LKind <> 'pack')) then
      raise EAdminHttp.Create(422, 'VAL-TRANSFER', Pt('Plano inv\u00E1lido no pedido.'));
    LChanged := TJSONArray.Create;
    LWarn := TJSONArray.Create;
    Result.AddPair('code', LCode).AddPair('name', LName).AddPair('kind', LKind).AddPair('changed', LChanged).AddPair('warnings', LWarn);

    LFound := GDb.QueryOne('SELECT id, name, kind, sort, is_trial_plan FROM plans WHERE code = :c FOR UPDATE', [PTxt('c', LCode)], LRow, ATx);
    if LFound then
      try
        LAction := 'same';
        LPlanId := VarText(LRow['id']);
        if VarText(LRow['kind']) <> LKind then
        begin
          Warn('O destino j\u00E1 usa este c\u00F3digo para outro tipo (plano ou pacote). N\u00E3o foi transferido.');
          Result.AddPair('action', 'skip');
          Exit;
        end;
        if VarText(LRow['name']) <> LName then
          LChanged.Add('name');
        if Integer(LRow['sort']) <> LSort then
          LChanged.Add('sort');
        if (JVal(AItem, 'is_trial_plan') is TJSONBool) and (TJSONBool(JVal(AItem, 'is_trial_plan')).AsBoolean <> Boolean(LRow['is_trial_plan'])) then
          Warn('O plano do teste gr\u00E1tis \u00E9 diferente no destino. Isso n\u00E3o \u00E9 transferido: escolha l\u00E1, nos ajustes do plano.');
      finally
        LRow.Free;
      end
    else
    begin
      LAction := 'create';
      LPlanId := QueryScalar('INSERT INTO plans (code, name, kind, sort, on_sale) VALUES (:c, :n, :k, CAST(:s AS integer), CAST(:o AS boolean)) RETURNING id AS v',
        [PTxt('c', LCode), PTxt('n', LName), PTxt('k', LKind), PNum('s', LSort),
         PTxt('o', BoolJson(not ((JVal(AItem, 'on_sale') is TJSONBool) and not TJSONBool(JVal(AItem, 'on_sale')).AsBoolean)))], ATx);
    end;
    if LChanged.Count > 0 then
      GDb.Execute('UPDATE plans SET name = :n, sort = CAST(:s AS integer) WHERE id = CAST(:i AS bigint)',
        [PTxt('n', LName), PNum('s', LSort), PTxt('i', LPlanId)], ATx);

    { SKU do Bling: a conta e a mesma nos dois servidores; o simulado (SIM-) nao serve para a de verdade }
    LSkus := ObjOf(AItem, 'skus');
    for LCycle in ['monthly', 'annual'] do
    begin
      LSku1 := ObjOf(LSkus, LCycle);
      if LSku1 = nil then
        Continue;
      LSku := Trim(JStr(LSku1, 'sku'));
      if (LSku = '') or (QueryScalar('SELECT sku AS v FROM plan_bling_skus WHERE plan_id = CAST(:i AS bigint) AND cycle = :y',
        [PTxt('i', LPlanId), PTxt('y', LCycle)], ATx) = LSku) then
        Continue;
      if (IsProductionEnv or BlingLookupReal) and SameText(Copy(LSku, 1, 4), 'SIM-') then
      begin
        LWarn.Add(Format(Pt('O SKU %s \u00E9 de simula\u00E7\u00E3o e n\u00E3o foi levado. Informe o SKU de verdade no destino.'), [LSku]));
        Continue;
      end;
      LOwner := QueryScalar('SELECT p.name AS v FROM plan_bling_skus k JOIN plans p ON p.id = k.plan_id WHERE lower(k.sku) = lower(:s) ' +
        'AND NOT (k.plan_id = CAST(:i AS bigint) AND k.cycle = :y)', [PTxt('s', LSku), PTxt('i', LPlanId), PTxt('y', LCycle)], ATx);
      if LOwner <> '' then
      begin
        LWarn.Add(Format(Pt('O SKU %s j\u00E1 est\u00E1 em uso no destino (%s) e n\u00E3o foi levado.'), [LSku, LOwner]));
        Continue;
      end;
      GDb.Execute('INSERT INTO plan_bling_skus (plan_id, cycle, sku, bling_id, bling_name, verified_at) VALUES (CAST(:i AS bigint), :y, :s, ' +
        'NULLIF(:b, ''''), :n, CAST(NULLIF(:v, '''') AS timestamptz)) ON CONFLICT (plan_id, cycle) DO UPDATE SET sku = EXCLUDED.sku, ' +
        'bling_id = EXCLUDED.bling_id, bling_name = EXCLUDED.bling_name, verified_at = EXCLUDED.verified_at',
        [PTxt('i', LPlanId), PTxt('y', LCycle), PTxt('s', LSku), PTxt('b', JStr(LSku1, 'bling_id')), PTxt('n', JStr(LSku1, 'name')),
         PTxt('v', JStr(LSku1, 'verified_at'))], ATx);
      LChanged.Add('sku_' + LCycle);
    end;

    { precos, funcoes e limites: vao para o rascunho }
    LVersion := ObjOf(AItem, 'version');
    LContent := '';
    if LVersion <> nil then
    begin
      if (ObjOf(LVersion, 'prices') = nil) or (ObjOf(LVersion, 'resources') = nil) then
        raise EAdminHttp.Create(422, 'VAL-TRANSFER', Pt('Plano inv\u00E1lido no pedido.'));
      LContent := '{"prices":' + ObjOf(LVersion, 'prices').ToJSON + ',"resources":' + ObjOf(LVersion, 'resources').ToJSON + '}';
      LPubId := QueryScalar('SELECT id AS v FROM plan_versions WHERE plan_id = CAST(:i AS bigint) AND status = ''published''', [PTxt('i', LPlanId)], ATx);
      LDraftId := QueryScalar('SELECT id AS v FROM plan_versions WHERE plan_id = CAST(:i AS bigint) AND status = ''draft''', [PTxt('i', LPlanId)], ATx);
      LSame := SameContent(LPubId) or SameContent(LDraftId);
      LBefore := LPubId;
      if LBefore = '' then
        LBefore := LDraftId;
      if LBefore <> '' then
        Result.AddPair('prices_before', TJSONObject.ParseJSONValue(QueryScalar('SELECT CAST(' + PRICES_SQL +
          ' AS text) AS v FROM plan_versions v WHERE v.id = CAST(:i AS bigint)', [PTxt('i', LBefore)], ATx)));
      Result.AddPair('prices', TJSONObject(ObjOf(LVersion, 'prices').Clone));
      if not LSame then
      begin
        if LDraftId <> '' then
        begin
          { rascunho vazio (o de um plano que acabou de nascer) nao e perda }
          if QueryScalar('SELECT CAST(' + PRICES_SQL + ' <> jsonb_build_object() OR ' + RESOURCES_SQL +
            ' <> jsonb_build_object() AS text) AS v FROM plan_versions v WHERE v.id = CAST(:i AS bigint)', [PTxt('i', LDraftId)], ATx) = 'true' then
            Warn('O destino tem um rascunho deste plano: ele ser\u00E1 substitu\u00EDdo.');
          GDb.Execute('DELETE FROM plan_versions WHERE id = CAST(:i AS bigint)', [PTxt('i', LDraftId)], ATx);
        end;
        LDraftNote := Copy('Transferido da ' + Pt('homologa\u00E7\u00E3o') + ' (' + JStr(LVersion, 'label') + ')', 1, 200);
        LNewId := QueryScalar('INSERT INTO plan_versions (plan_id, number, status, note, created_by) VALUES (CAST(:p AS bigint), ' +
          '(SELECT COALESCE(max(number), 0) + 1 FROM plan_versions WHERE plan_id = CAST(:p2 AS bigint)), ''draft'', :n, :u) RETURNING id AS v',
          [PTxt('p', LPlanId), PTxt('p2', LPlanId), PTxt('n', LDraftNote), PTxt('u', AUser)], ATx);
        GDb.Execute('INSERT INTO plan_version_prices (version_id, cycle, amount_cents) SELECT CAST(:v AS bigint), e.key, CAST(e.value AS bigint) ' +
          'FROM jsonb_each_text(CAST(:c AS jsonb) -> ''prices'') e', [PTxt('v', LNewId), PTxt('c', LContent)], ATx);
        GDb.Execute('INSERT INTO plan_version_resources (version_id, resource_key, enabled, limit_value) SELECT CAST(:v AS bigint), e.key, ' +
          'CAST(e.value ->> ''enabled'' AS boolean), CAST(e.value ->> ''limit_value'' AS integer) FROM jsonb_each(CAST(:c AS jsonb) -> ''resources'') e',
          [PTxt('v', LNewId), PTxt('c', LContent)], ATx);
        LChanged.Add('version');
      end;
    end;
    { plano novo sem versao nenhuma: nasce com um rascunho vazio, como no cadastro }
    if (LAction = 'create') and (LVersion = nil) then
      GDb.Execute('INSERT INTO plan_versions (plan_id, number, status, note, created_by) VALUES (CAST(:p AS bigint), 1, ''draft'', '''', :u)',
        [PTxt('p', LPlanId), PTxt('u', AUser)], ATx);

    { em que planos o pacote se compra }
    if (LKind = 'pack') and (JVal(AItem, 'targets') is TJSONArray) then
    begin
      LWanted := TJSONArray(JVal(AItem, 'targets'));
      LCount := 0;
      for LVal in LWanted do
      begin
        LTarget := LVal.Value;
        LTargetId := QueryScalar('SELECT id AS v FROM plans WHERE code = :c AND kind = ''plan''', [PTxt('c', LTarget)], ATx);
        if LTargetId = '' then
          LWarn.Add(Format(Pt('O plano "%s", em que este pacote se compra, n\u00E3o existe no destino. Marque tamb\u00E9m esse plano.'), [LTarget]))
        else
          Inc(LCount, GDb.Execute('INSERT INTO plan_pack_targets (pack_id, plan_id) VALUES (CAST(:a AS bigint), CAST(:b AS bigint)) ON CONFLICT DO NOTHING',
            [PTxt('a', LPlanId), PTxt('b', LTargetId)], ATx));
      end;
      Inc(LCount, GDb.Execute('DELETE FROM plan_pack_targets t USING plans p WHERE p.id = t.plan_id AND t.pack_id = CAST(:a AS bigint) ' +
        'AND p.code NOT IN (SELECT jsonb_array_elements_text(CAST(:l AS jsonb)))', [PTxt('a', LPlanId), PTxt('l', LWanted.ToJSON)], ATx));
      if LCount > 0 then
        LChanged.Add('targets');
    end;

    if (LAction = 'same') and (LChanged.Count > 0) then
      LAction := 'update';
    Result.AddPair('action', LAction);
    if LAction <> 'same' then
    begin
      AAny := True;
      AuditAdd(ATx, AUser, 'plan.transfer', 'plan', LCode, AIp, '{"action":' + JsonQuote(LAction) + ',"changed":' + LChanged.ToJSON + '}');
    end;
  except
    Result.Free;
    raise;
  end;
end;

procedure TAdminTransferController.Receive;
var
  LBody: TJSONObject;
  LResult: TJSONObject;
  LApply: Boolean;
  LHash, LIp: string;
begin
  LBody := nil;
  LResult := nil;
  try
    try
      Context.Data['admin_user'] := 'transferencia';
      if ServerEnvironment = 'hml' then
        raise EAdminHttp.Create(409, 'TRANSFER-RECEIVER', Pt('A homologa\u00E7\u00E3o s\u00F3 envia, n\u00E3o recebe planos.'));
      LBody := ReadBody;
      LHash := Sha256Hex(JStr(LBody, 'token'));
      LApply := (JVal(LBody, 'apply') is TJSONBool) and TJSONBool(JVal(LBody, 'apply')).AsBoolean;
      LIp := ClientIp;
      LResult := TJSONObject.Create;
      try
        RunTx(
          procedure(const ATx: IFwkTransaction)
          var
            LUser, LUnknown, LKind: string;
            LPlans: TJSONArray;
            LItem: TJSONValue;
            LOut: TJSONArray;
            LAny: Boolean;
            LTexts: Integer;
          begin
            LUser := QueryScalar('SELECT created_by AS v FROM catalog_receive_codes WHERE token_hash = :h AND used_at IS NULL AND expires_at > now() FOR UPDATE',
              [PTxt('h', LHash)], ATx);
            if LUser = '' then
              raise EAdminHttp.Create(422, 'TRANSFER-CODE', Pt('Este c\u00F3digo venceu ou j\u00E1 foi usado. Gere outro no painel da produ\u00E7\u00E3o.'));
            if not (JVal(LBody, 'plans') is TJSONArray) then
              raise EAdminHttp.Create(422, 'VAL-TRANSFER', Pt('Nenhum plano no pedido.'));
            LPlans := TJSONArray(JVal(LBody, 'plans'));
            LUnknown := QueryScalar('SELECT string_agg(DISTINCT k.key, '', '') AS v FROM jsonb_array_elements(CAST(:p AS jsonb)) e ' +
              'CROSS JOIN LATERAL jsonb_object_keys((e.value -> ''version'') -> ''resources'') AS k(key) ' +
              'WHERE NOT EXISTS (SELECT 1 FROM resources r WHERE r.key = k.key)', [PTxt('p', LPlans.ToJSON)], ATx);
            if LUnknown <> '' then
              raise EAdminHttp.Create(409, 'TRANSFER-VERSION', Pt('O destino est\u00E1 em outra vers\u00E3o do sistema e n\u00E3o conhece: ') + Copy(LUnknown, 1, 200) +
                Pt('. Publique a mesma vers\u00E3o nos dois servidores.'));
            LAny := False;
            LOut := TJSONArray.Create;
            LResult.AddPair('plans', LOut);
            { os planos antes dos pacotes, que apontam para eles }
            for LKind in ['plan', 'pack'] do
              for LItem in LPlans do
                if (LItem is TJSONObject) and (JStr(TJSONObject(LItem), 'kind') = LKind) then
                  LOut.AddElement(ReceivePlan(ATx, TJSONObject(LItem), LUser, LIp, LAny));

            LTexts := 0;
            if JVal(LBody, 'texts') is TJSONArray then
            begin
              LTexts := GDb.Execute('UPDATE resources r SET label = x.label, description = x.description FROM jsonb_to_recordset(CAST(:t AS jsonb)) ' +
                'AS x(key text, label text, description text) WHERE r.key = x.key AND r.kind = ''feature'' AND (r.label, r.description) IS DISTINCT FROM (x.label, x.description)',
                [PTxt('t', JVal(LBody, 'texts').ToJSON)], ATx);
              Inc(LTexts, GDb.Execute('UPDATE base_functions r SET label = x.label, description = x.description FROM jsonb_to_recordset(CAST(:t AS jsonb)) ' +
                'AS x(key text, label text, description text) WHERE r.key = x.key AND (r.label, r.description) IS DISTINCT FROM (x.label, x.description)',
                [PTxt('t', JVal(LBody, 'texts').ToJSON)], ATx));
              if LTexts > 0 then
                AuditAdd(ATx, LUser, 'resource.transfer', 'resource', '', LIp, '{"count":' + IntToStr(LTexts) + '}');
            end;
            LResult.AddPair('texts', TJSONNumber.Create(LTexts));
            LResult.AddPair('environment', ServerEnvironment);
            LResult.AddPair('applied', TJSONBool.Create(LApply));
            if not LApply then
              raise EPreviewDone.Create('');
            { nome e ordem de plano ja publicado aparecem no app: segue o catalogo }
            if LAny or (LTexts > 0) then
              QueueCatalogEvent(ATx, BillingNowUtc, False);
            GDb.Execute('UPDATE catalog_receive_codes SET used_at = now() WHERE token_hash = :h', [PTxt('h', LHash)], ATx);
          end);
      except
        on EPreviewDone do
          ;
      end;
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

{ ---- quem envia ---- }

{ codigo = base64url(endereco da API de destino) + '.' + token. O endereco vem junto para ninguem ter de digita-lo. }
procedure ReadCode(const ACode: string; out AUrl, AToken: string);
var
  LPos: Integer;
  LUri: TURI;
  LOk: Boolean;
  C: Char;
begin
  AUrl := '';
  AToken := '';
  LPos := Pos('.', ACode);
  LOk := (LPos > 1) and (Length(ACode) < 600);
  if LOk then
    try
      AToken := Copy(ACode, LPos + 1, MaxInt);
      AUrl := TNetEncoding.Base64URL.Decode(Copy(ACode, 1, LPos - 1));
      LUri := TURI.Create(AUrl);
      LOk := (Length(AToken) = 48) and AUrl.EndsWith('/admin-api/v1') and (LUri.Username = '') and (LUri.Query = '') and (LUri.Host <> '') and
        (SameText(LUri.Scheme, 'https') or ((ServerEnvironment = 'dev') and ((LUri.Host = '127.0.0.1') or (LUri.Host = 'localhost'))));
      for C in AToken do
        LOk := LOk and CharInSet(C, ['0'..'9', 'a'..'f']);
    except
      LOk := False;
    end;
  if not LOk then
    raise EAdminHttp.Create(422, 'TRANSFER-CODE', Pt('C\u00F3digo inv\u00E1lido. Copie de novo, inteiro, do painel da produ\u00E7\u00E3o.'));
end;

function PostTransfer(const AUrl, ABody: string; out AStatus: Integer): string;
var
  LClient: THTTPClient;
  LStream: TStringStream;
  LResp: IHTTPResponse;
begin
  LClient := THTTPClient.Create;
  LStream := TStringStream.Create(ABody, TEncoding.UTF8, False);
  try
    LClient.ConnectionTimeout := 10000;
    LClient.ResponseTimeout := 30000;
    LClient.HandleRedirects := False;
    try
      LResp := LClient.Post(AUrl, LStream, nil, [TNameValuePair.Create('Content-Type', 'application/json'), TNameValuePair.Create('Accept', 'application/json')]);
      AStatus := LResp.StatusCode;
      Result := LResp.ContentAsString(TEncoding.UTF8);
    except
      on E: Exception do
        raise EAdminHttp.Create(502, 'TRANSFER-UNREACHABLE', Pt('O servidor da produ\u00E7\u00E3o n\u00E3o respondeu. Confira se ele est\u00E1 no ar e tente de novo.'));
    end;
  finally
    LStream.Free;
    LClient.Free;
  end;
end;

procedure TAdminTransferController.Transfer;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LUrl, LToken, LPack, LList, LResp, LError: string;
  LApply, LTexts: Boolean;
  LStatus: Integer;
  LAnswer: TJSONValue;
begin
  LBody := nil;
  LAnswer := nil;
  try
    try
      LUser := Authenticate;
      if IsProductionEnv then
        raise EAdminHttp.Create(409, 'TRANSFER-SENDER', Pt('A produ\u00E7\u00E3o s\u00F3 recebe. Envie pelo painel da homologa\u00E7\u00E3o.'));
      LBody := ReadBody;
      ReadCode(Trim(JStr(LBody, 'code')), LUrl, LToken);
      LApply := (JVal(LBody, 'apply') is TJSONBool) and TJSONBool(JVal(LBody, 'apply')).AsBoolean;
      LTexts := not ((JVal(LBody, 'texts') is TJSONBool) and not TJSONBool(JVal(LBody, 'texts')).AsBoolean);
      LList := '';
      if JVal(LBody, 'plans') is TJSONArray then
        LList := JVal(LBody, 'plans').ToJSON;
      LPack := QueryJsonText('SELECT CAST(jsonb_build_object(''token'', CAST(:t AS text), ''apply'', CAST(:a AS boolean), ''plans'', COALESCE((SELECT jsonb_agg(jsonb_build_object(' +
        '''code'', p.code, ''name'', p.name, ''kind'', p.kind, ''sort'', p.sort, ''on_sale'', p.on_sale, ''is_trial_plan'', p.is_trial_plan, ' +
        '''skus'', COALESCE((SELECT jsonb_object_agg(k.cycle, jsonb_build_object(''sku'', k.sku, ''bling_id'', COALESCE(k.bling_id, ''''), ''name'', k.bling_name, ''verified_at'', COALESCE(' +
        SqlIso('k.verified_at') + ', ''''))) FROM plan_bling_skus k WHERE k.plan_id = p.id), jsonb_build_object()), ' +
        '''targets'', COALESCE((SELECT jsonb_agg(t.code) FROM plan_pack_targets pt JOIN plans t ON t.id = pt.plan_id WHERE pt.pack_id = p.id), CAST(''[]'' AS jsonb)), ' +
        '''version'', (SELECT jsonb_build_object(''label'', CASE WHEN v.status = ''draft'' THEN ''rascunho '' ELSE ''v'' END || v.number, ' +
        '''prices'', ' + PRICES_SQL + ', ''resources'', ' + RESOURCES_SQL + ') FROM plan_versions v WHERE v.plan_id = p.id AND v.status IN (''published'', ''draft'') ' +
        'ORDER BY (v.status = ''published'') DESC LIMIT 1)) ORDER BY p.kind DESC, p.sort, p.code) FROM plans p ' +
        'WHERE CAST(:l AS text) = '''' OR p.code IN (SELECT jsonb_array_elements_text(CAST(COALESCE(NULLIF(:l2, ''''), ''[]'') AS jsonb)))), CAST(''[]'' AS jsonb)), ' +
        '''texts'', CASE WHEN CAST(:x AS boolean) THEN (SELECT jsonb_agg(jsonb_build_object(''key'', key, ''label'', label, ''description'', description)) FROM ' +
        '(SELECT key, label, description FROM resources WHERE kind = ''feature'' UNION ALL SELECT key, label, description FROM base_functions) f) END) AS text) AS j',
        [PTxt('t', LToken), PTxt('a', BoolJson(LApply)), PTxt('l', LList), PTxt('l2', LList), PTxt('x', BoolJson(LTexts))]);

      LResp := PostTransfer(LUrl + '/catalog/receive', LPack, LStatus);
      try
        LAnswer := TJSONObject.ParseJSONValue(LResp);
      except
        LAnswer := nil;
      end;
      if (LStatus <> 200) or not (LAnswer is TJSONObject) or (ObjOf(TJSONObject(LAnswer), 'data') = nil) then
      begin
        LError := '';
        if (LAnswer is TJSONObject) and (LStatus <> 404) then
          LError := CleanText(JStr(TJSONObject(LAnswer), 'error'), 300);
        if LError = '' then
          LError := Pt('A produ\u00E7\u00E3o n\u00E3o aceitou o envio. Confira se ela est\u00E1 na mesma vers\u00E3o deste servidor.') + ' (HTTP ' + IntToStr(LStatus) + ')';
        raise EAdminHttp.Create(422, 'TRANSFER-REFUSED', LError);
      end;
      if LApply then
        AuditAdd(nil, LUser.Username, 'catalog.transfer', 'catalog', '', ClientIp, '{"to":' + JsonQuote(TURI.Create(LUrl).Host) + '}');
      RenderDataText(200, ObjOf(TJSONObject(LAnswer), 'data').ToJSON);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LAnswer.Free;
    LBody.Free;
  end;
end;

end.
