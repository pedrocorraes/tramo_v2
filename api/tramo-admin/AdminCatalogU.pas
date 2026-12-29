unit AdminCatalogU;

// Regras do catalogo, sem HTTP: carregar o retrato de uma versao (precos e recursos), comparar rascunho com a publicada
// (impacto) e dizer se pode publicar. O controller usa isto no GET .../impact e no publish, que sao a mesma conta.
//
// Efeito de cada mudanca para quem JA assina (REGRAS-DE-NEGOCIO.md, secao 3):
//   immediately          ganho (funcao nova, limite maior): vale ja, sem mexer no preco;
//   renewal_after_notice perda (preco maior, funcao ou limite a menos): so na renovacao, depois do aviso;
//   next_renewal         preco menor: vale na proxima renovacao (nao precisa de aviso);
//   new_sales_only       preco de um ciclo que nao existia: so vende para quem contratar agora.

interface

uses
  System.SysUtils,
  System.JSON,
  System.Generics.Collections,
  Fwk.Database;

type
  TResMeta = record
    Key: string;
    LabelText: string;
    Description: string;
    Kind: string;       { feature | limit }
    UnitName: string;
  end;

  TResState = record
    Enabled: Boolean;   { funcao }
    Limit: Int64;       { limite; -1 = sem limite }
  end;

  { Retrato de uma versao: precos por ciclo (0 = sem preco) e o que esta definido de cada recurso. }
  TSnap = class
  public
    VersionId: Int64;
    Number: Integer;
    Status: string;
    Monthly: Int64;
    Annual: Int64;
    Res: TDictionary<string, TResState>;   { so as chaves com linha: sem linha = nao definido }
    constructor Create;
    destructor Destroy; override;
    function FeatureOn(const AKey: string): Boolean;
    { Valor numerico do limite para comparar: sem limite = High(Int64); nao definido = 0. }
    function LimitNum(const AKey: string): Int64;
    function IsDefined(const AKey: string): Boolean;
  end;

  TPlanRow = record
    Id: Int64;
    Code: string;
    Name: string;
    Kind: string;
    Sort: Integer;
  end;

  TImpact = record
    Json: TJSONObject;     { quem chama libera (ou entrega a um pai) }
    CanPublish: Boolean;
    Changed: Boolean;
    RequiresNotice: Boolean;
    FirstBlocking: string; { mensagem do primeiro impedimento }
  end;

{ Plano pelo codigo. 404 PLAN-NOT-FOUND se nao existir. ALock = FOR UPDATE (so dentro de transacao). }
function LoadPlan(const ATx: IFwkTransaction; const ACode: string; const ALock: Boolean): TPlanRow;

{ Todos os recursos, na ordem da lista. Quem chama libera. }
function LoadMeta(const ATx: IFwkTransaction): TList<TResMeta>;

{ O nome e o "o que e" de cada funcao, como as telas de planos mostram: as dos planos e as que estao em todos ([key, label,
  description]). Quem chama libera (ou entrega a um pai). }
function FeatureTextsJson(const ATx: IFwkTransaction): TJSONArray;

{ Retrato da versao do plano com a situacao ('draft' | 'published'); nil se nao houver. Quem chama libera. }
function LoadSnapByStatus(const ATx: IFwkTransaction; const APlanId: Int64; const AStatus: string): TSnap;
function LoadSnapById(const ATx: IFwkTransaction; const AVersionId: Int64): TSnap;

{ "R$ 1.299,00" }
function MoneyBr(const ACents: Int64): string;

{ Compara o rascunho com a publicada (nil = primeira publicacao) e monta o objeto de impacto. }
function BuildImpact(const ATx: IFwkTransaction; const APlan: TPlanRow; const ADraft, APub: TSnap;
  const AMeta: TList<TResMeta>): TImpact;

implementation

uses
  System.Variants,
  AdminDbU,
  AdminGlobalsU,
  AdminSettingsU,
  AdminUtilU;

constructor TSnap.Create;
begin
  inherited Create;
  Res := TDictionary<string, TResState>.Create;
end;

destructor TSnap.Destroy;
begin
  Res.Free;
  inherited Destroy;
end;

function TSnap.FeatureOn(const AKey: string): Boolean;
var
  LState: TResState;
begin
  Result := Res.TryGetValue(AKey, LState) and LState.Enabled;
end;

function TSnap.LimitNum(const AKey: string): Int64;
var
  LState: TResState;
begin
  if not Res.TryGetValue(AKey, LState) then
    Exit(0);
  if LState.Limit < 0 then
    Result := High(Int64)
  else
    Result := LState.Limit;
end;

function TSnap.IsDefined(const AKey: string): Boolean;
begin
  Result := Res.ContainsKey(AKey);
end;

function LoadPlan(const ATx: IFwkTransaction; const ACode: string; const ALock: Boolean): TPlanRow;
var
  LRow: TFwkRow;
  LSql: string;
begin
  LSql := 'SELECT id, code, name, kind, sort FROM plans WHERE code = :c';
  if ALock then
    LSql := LSql + ' FOR UPDATE';
  if not GDb.QueryOne(LSql, [TFwkParam.Create('c', ACode)], LRow, ATx) then
    raise EAdminHttp.Create(404, 'PLAN-NOT-FOUND', Pt('Plano n'#$00E3'o encontrado.'));
  try
    Result.Id := Int64(LRow['id']);
    Result.Code := VarText(LRow['code']);
    Result.Name := VarText(LRow['name']);
    Result.Kind := VarText(LRow['kind']);
    Result.Sort := Integer(LRow['sort']);
  finally
    LRow.Free;
  end;
end;

function LoadMeta(const ATx: IFwkTransaction): TList<TResMeta>;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LItem: TResMeta;
begin
  Result := TList<TResMeta>.Create;
  LRows := GDb.Query('SELECT key, label, description, kind, unit FROM resources ORDER BY sort, key', nil, ATx);
  try
    for LRow in LRows do
    begin
      LItem.Key := VarText(LRow['key']);
      LItem.LabelText := VarText(LRow['label']);
      LItem.Description := VarText(LRow['description']);
      LItem.Kind := VarText(LRow['kind']);
      LItem.UnitName := VarText(LRow['unit']);
      Result.Add(LItem);
    end;
  finally
    LRows.Free;
  end;
end;

function FeatureTextsJson(const ATx: IFwkTransaction): TJSONArray;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
begin
  Result := TJSONArray.Create;
  try
    LRows := GDb.Query('SELECT key, label, description FROM (SELECT 1 AS g, sort, key, label, description FROM resources ' +
      'WHERE kind = ''feature'' UNION ALL SELECT 2, sort, key, label, description FROM base_functions) t ORDER BY g, sort, key', nil, ATx);
    try
      for LRow in LRows do
        Result.AddElement(TJSONObject.Create.AddPair('key', VarText(LRow['key'])).AddPair('label', VarText(LRow['label']))
          .AddPair('description', VarText(LRow['description'])));
    finally
      LRows.Free;
    end;
  except
    Result.Free;
    raise;
  end;
end;

function LoadSnapById(const ATx: IFwkTransaction; const AVersionId: Int64): TSnap;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LState: TResState;
  LCycle: string;
begin
  Result := TSnap.Create;
  try
    Result.VersionId := AVersionId;
    LRows := GDb.Query('SELECT cycle, amount_cents FROM plan_version_prices WHERE version_id = CAST(:v AS bigint)',
      [TFwkParam.Create('v', IntToStr(AVersionId))], ATx);
    try
      for LRow in LRows do
      begin
        LCycle := VarText(LRow['cycle']);
        if LCycle = 'monthly' then
          Result.Monthly := Int64(LRow['amount_cents'])
        else if LCycle = 'annual' then
          Result.Annual := Int64(LRow['amount_cents']);
      end;
    finally
      LRows.Free;
    end;
    LRows := GDb.Query('SELECT resource_key, enabled, limit_value FROM plan_version_resources ' +
      'WHERE version_id = CAST(:v AS bigint)', [TFwkParam.Create('v', IntToStr(AVersionId))], ATx);
    try
      for LRow in LRows do
      begin
        LState.Enabled := (not VarIsNull(LRow['enabled'])) and Boolean(LRow['enabled']);
        if VarIsNull(LRow['limit_value']) then
          LState.Limit := -1
        else
          LState.Limit := Int64(LRow['limit_value']);
        Result.Res.AddOrSetValue(VarText(LRow['resource_key']), LState);
      end;
    finally
      LRows.Free;
    end;
  except
    Result.Free;
    raise;
  end;
end;

function LoadSnapByStatus(const ATx: IFwkTransaction; const APlanId: Int64; const AStatus: string): TSnap;
var
  LRow: TFwkRow;
  LId: Int64;
  LNumber: Integer;
begin
  Result := nil;
  if not GDb.QueryOne('SELECT id, number FROM plan_versions WHERE plan_id = CAST(:p AS bigint) AND status = :s',
    [TFwkParam.Create('p', IntToStr(APlanId)), TFwkParam.Create('s', AStatus)], LRow, ATx) then
    Exit;
  try
    LId := Int64(LRow['id']);
    LNumber := Integer(LRow['number']);
  finally
    LRow.Free;
  end;
  Result := LoadSnapById(ATx, LId);
  Result.Number := LNumber;
  Result.Status := AStatus;
end;

function MoneyBr(const ACents: Int64): string;
var
  LReais: Int64;
  LText: string;
  I: Integer;
begin
  LReais := ACents div 100;
  LText := IntToStr(LReais);
  Result := '';
  for I := Length(LText) downto 1 do
  begin
    Result := LText[I] + Result;
    if ((Length(LText) - I + 1) mod 3 = 0) and (I > 1) then
      Result := '.' + Result;
  end;
  Result := 'R$ ' + Result + ',' + Format('%.2d', [ACents mod 100]);
end;

function BuildImpact(const ATx: IFwkTransaction; const APlan: TPlanRow; const ADraft, APub: TSnap;
  const AMeta: TList<TResMeta>): TImpact;
var
  LRoot, LPlanJson, LSummary, LNotice, LItem: TJSONObject;
  LChanges, LWarnings, LBlocking: TJSONArray;
  LCountRenewal, LCountNext, LCountNow, LCountNew, LAffected: Integer;
  LMeta: TResMeta;
  LFirst: Boolean;
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LOther: TSnap;
  LKeys: TJSONArray;
  LKeyText: string;
  LUndefined: TJSONArray;
  LUndefinedText: string;
  LHasLimit: Boolean;
  LTargets: Integer;

  procedure CountEffect(const AEffect: string);
  begin
    if AEffect = 'renewal_after_notice' then
      Inc(LCountRenewal)
    else if AEffect = 'next_renewal' then
      Inc(LCountNext)
    else if AEffect = 'immediately' then
      Inc(LCountNow)
    else
      Inc(LCountNew);
  end;

  function NewChange(const AType, AKey, AEffect, AMessage: string): TJSONObject;
  begin
    Result := TJSONObject.Create;
    LChanges.AddElement(Result);
    Result.AddPair('type', AType);
    Result.AddPair('key', AKey);
    Result.AddPair('effect', AEffect);
    Result.AddPair('message', AMessage);
    CountEffect(AEffect);
  end;

  function NumOrNull(const AValue: Int64): TJSONValue;
  begin
    if AValue = High(Int64) then
      Result := TJSONNull.Create
    else
      Result := TJSONNumber.Create(AValue);
  end;

  function LimitText(const AValue: Int64): string;
  begin
    if AValue = High(Int64) then
      Result := Pt('sem limite')
    else
      Result := IntToStr(AValue);
  end;

  // A unidade vem depois dos dois numeros ("de 2 para 1 (usuarios)"), assim nao precisa de plural.
  function UnitSuffix(const AUnit: string): string;
  begin
    if AUnit <> '' then
      Result := ' (' + AUnit + ')'
    else
      Result := '';
  end;

  procedure ComparePrice(const ACycle, ACycleName: string; const AFrom, ATo: Int64);
  var
    LChange: TJSONObject;
    LEffect, LMsg: string;
  begin
    if AFrom = ATo then
      Exit;
    if AFrom = 0 then
    begin
      LEffect := 'new_sales_only';
      LMsg := Format(Pt('Passa a existir o pre'#$00E7'o %s: %s. S'#$00F3' vale para quem contratar agora.'), [ACycleName, MoneyBr(ATo)]);
    end
    else if ATo = 0 then
    begin
      LEffect := 'renewal_after_notice';
      LMsg := Format(Pt('O pre'#$00E7'o %s (%s) deixa de existir: quem assina nesse ciclo ter'#$00E1' que mudar na renova'#$00E7''#$00E3'o.'),
        [ACycleName, MoneyBr(AFrom)]);
    end
    else if ATo > AFrom then
    begin
      LEffect := 'renewal_after_notice';
      LMsg := Format(Pt('Pre'#$00E7'o %s sobe de %s para %s: vale na renova'#$00E7''#$00E3'o, depois do aviso.'),
        [ACycleName, MoneyBr(AFrom), MoneyBr(ATo)]);
    end
    else
    begin
      LEffect := 'next_renewal';
      LMsg := Format(Pt('Pre'#$00E7'o %s cai de %s para %s: vale na pr'#$00F3'xima renova'#$00E7''#$00E3'o.'),
        [ACycleName, MoneyBr(AFrom), MoneyBr(ATo)]);
    end;
    LChange := NewChange('price', ACycle, LEffect, LMsg);
    if AFrom = 0 then
      LChange.AddPair('from', TJSONNull.Create)
    else
      LChange.AddPair('from', TJSONNumber.Create(AFrom));
    if ATo = 0 then
      LChange.AddPair('to', TJSONNull.Create)
    else
      LChange.AddPair('to', TJSONNumber.Create(ATo));
    if ATo = 0 then
      LWarnings.AddElement(TJSONObject.Create
        .AddPair('code', 'CYCLE_REMOVED')
        .AddPair('message', Format(Pt('O pre'#$00E7'o %s foi retirado. Confira se quer mesmo parar de vender esse ciclo.'), [ACycleName])));
  end;

  procedure AddBlocking(const ACode, AMessage: string; const AKeys: TJSONArray);
  var
    LObj: TJSONObject;
  begin
    LObj := TJSONObject.Create;
    LObj.AddPair('code', ACode);
    LObj.AddPair('message', AMessage);
    if AKeys <> nil then
      LObj.AddPair('resources', AKeys);
    LBlocking.AddElement(LObj);
    if Result.FirstBlocking = '' then
      Result.FirstBlocking := AMessage;
  end;

begin
  Result.CanPublish := False;
  Result.Changed := False;
  Result.RequiresNotice := False;
  Result.FirstBlocking := '';
  LCountRenewal := 0;
  LCountNext := 0;
  LCountNow := 0;
  LCountNew := 0;
  LFirst := APub = nil;

  LRoot := TJSONObject.Create;
  Result.Json := LRoot;
  try
    LPlanJson := TJSONObject.Create;
    LPlanJson.AddPair('code', APlan.Code);
    LPlanJson.AddPair('name', APlan.Name);
    LPlanJson.AddPair('kind', APlan.Kind);
    LRoot.AddPair('plan', LPlanJson);
    LRoot.AddPair('draft_number', TJSONNumber.Create(ADraft.Number));
    if LFirst then
      LRoot.AddPair('published_number', TJSONNull.Create)
    else
      LRoot.AddPair('published_number', TJSONNumber.Create(APub.Number));
    LRoot.AddPair('first_publication', TJSONBool.Create(LFirst));

    LChanges := TJSONArray.Create;
    LWarnings := TJSONArray.Create;
    LBlocking := TJSONArray.Create;
    LRoot.AddPair('changes', LChanges);

    { ---- mudancas em relacao a versao publicada ---- }
    if not LFirst then
    begin
      ComparePrice('monthly', Pt('mensal'), APub.Monthly, ADraft.Monthly);
      ComparePrice('annual', Pt('anual'), APub.Annual, ADraft.Annual);
      for LMeta in AMeta do
      begin
        if (APlan.Kind = 'pack') and (LMeta.Kind <> 'limit') then
          Continue;
        if LMeta.Kind = 'feature' then
        begin
          if APub.FeatureOn(LMeta.Key) = ADraft.FeatureOn(LMeta.Key) then
            Continue;
          if ADraft.FeatureOn(LMeta.Key) then
          begin
            LItem := NewChange('feature', LMeta.Key, 'immediately',
              Format(Pt('A fun'#$00E7''#$00E3'o "%s" passa a fazer parte do plano: vale j'#$00E1' para quem assina.'), [LMeta.LabelText]));
            LItem.AddPair('from', TJSONBool.Create(False));
            LItem.AddPair('to', TJSONBool.Create(True));
          end
          else
          begin
            LItem := NewChange('feature', LMeta.Key, 'renewal_after_notice',
              Format(Pt('A fun'#$00E7''#$00E3'o "%s" sai do plano: vale na renova'#$00E7''#$00E3'o, depois do aviso.'), [LMeta.LabelText]));
            LItem.AddPair('from', TJSONBool.Create(True));
            LItem.AddPair('to', TJSONBool.Create(False));
          end;
          LItem.AddPair('label', LMeta.LabelText);
        end
        else
        begin
          if APub.LimitNum(LMeta.Key) = ADraft.LimitNum(LMeta.Key) then
            Continue;
          if ADraft.LimitNum(LMeta.Key) > APub.LimitNum(LMeta.Key) then
            LItem := NewChange('limit', LMeta.Key, 'immediately',
              Format(Pt('O limite "%s" sobe de %s para %s%s: vale j'#$00E1' para quem assina.'),
                [LMeta.LabelText, LimitText(APub.LimitNum(LMeta.Key)),
                 LimitText(ADraft.LimitNum(LMeta.Key)), UnitSuffix(LMeta.UnitName)]))
          else
            LItem := NewChange('limit', LMeta.Key, 'renewal_after_notice',
              Format(Pt('O limite "%s" cai de %s para %s%s: vale na renova'#$00E7''#$00E3'o, depois do aviso.'),
                [LMeta.LabelText, LimitText(APub.LimitNum(LMeta.Key)),
                 LimitText(ADraft.LimitNum(LMeta.Key)), UnitSuffix(LMeta.UnitName)]));
          LItem.AddPair('from', NumOrNull(APub.LimitNum(LMeta.Key)));
          LItem.AddPair('to', NumOrNull(ADraft.LimitNum(LMeta.Key)));
          LItem.AddPair('label', LMeta.LabelText);
        end;
      end;
    end;
    Result.Changed := LChanges.Count > 0;
    Result.RequiresNotice := LCountRenewal > 0;

    LSummary := TJSONObject.Create;
    LSummary.AddPair('immediately', TJSONNumber.Create(LCountNow));
    LSummary.AddPair('renewal_after_notice', TJSONNumber.Create(LCountRenewal));
    LSummary.AddPair('next_renewal', TJSONNumber.Create(LCountNext));
    LSummary.AddPair('new_sales_only', TJSONNumber.Create(LCountNew));
    LRoot.AddPair('summary', LSummary);
    LRoot.AddPair('requires_notice', TJSONBool.Create(Result.RequiresNotice));

    LNotice := TJSONObject.Create;
    LNotice.AddPair('minimum', TJSONNumber.Create(LEGAL_MIN_NOTICE_DAYS));
    LNotice.AddPair('default', TJSONNumber.Create(SettingInt('notice_days_default', ATx)));
    LNotice.AddPair('keep_existing_default', TJSONBool.Create(SettingBool('keep_existing_default', ATx)));
    LRoot.AddPair('notice_days', LNotice);

    { Quantas assinaturas vivas do plano seriam afetadas (so conta se alguma mudanca alcanca quem ja assina). }
    LAffected := 0;
    if (APub <> nil) and (LCountRenewal + LCountNext + LCountNow > 0) then
      LAffected := StrToIntDef(QueryScalar('SELECT CAST(count(*) AS text) FROM subscriptions WHERE plan_id = CAST(:p AS bigint) ' +
        'AND status IN (''active'', ''past_due'', ''suspended'')', [PNum('p', APlan.Id)], ATx), 0);
    LRoot.AddPair('affected_subscriptions', TJSONNumber.Create(LAffected));
    LRoot.AddPair('subscriptions_tracked', TJSONBool.Create(True));

    { ---- avisos (nao impedem) ---- }
    if (ADraft.Monthly > 0) and (ADraft.Annual > ADraft.Monthly * 12) then
      LWarnings.AddElement(TJSONObject.Create
        .AddPair('code', 'ANNUAL_ABOVE_12_MONTHS')
        .AddPair('message', Format(Pt('O pre'#$00E7'o anual (%s) '#$00E9' maior que 12 meses no mensal (%s). Confira.'),
          [MoneyBr(ADraft.Annual), MoneyBr(ADraft.Monthly * 12)])));

    { Ciclo com preco e sem SKU do Bling: a nota desse ciclo nao tem servico para sair. So aviso (nao impede a venda). }
    if (ADraft.Monthly > 0) and (QueryScalar('SELECT CAST(count(*) AS text) FROM plan_bling_skus WHERE plan_id = CAST(:p AS bigint) ' +
      'AND cycle = ''monthly''', [PNum('p', APlan.Id)], ATx) = '0') then
      LWarnings.AddElement(TJSONObject.Create
        .AddPair('code', 'BLING_SKU_MISSING')
        .AddPair('cycle', 'monthly')
        .AddPair('message', Pt('O ciclo mensal tem pre'#$00E7'o mas n'#$00E3'o tem SKU do Bling: a nota fiscal desse ciclo n'#$00E3'o poder'#$00E1' ser emitida.')));
    if (ADraft.Annual > 0) and (QueryScalar('SELECT CAST(count(*) AS text) FROM plan_bling_skus WHERE plan_id = CAST(:p AS bigint) ' +
      'AND cycle = ''annual''', [PNum('p', APlan.Id)], ATx) = '0') then
      LWarnings.AddElement(TJSONObject.Create
        .AddPair('code', 'BLING_SKU_MISSING')
        .AddPair('cycle', 'annual')
        .AddPair('message', Pt('O ciclo anual tem pre'#$00E7'o mas n'#$00E3'o tem SKU do Bling: a nota fiscal desse ciclo n'#$00E3'o poder'#$00E1' ser emitida.')));

    if APlan.Kind = 'plan' then
    begin
      { Um plano mais alto que tenha menos do que um plano mais baixo costuma ser engano. }
      LRows := GDb.Query('SELECT v.id AS vid, p.code AS pcode, p.name AS pname FROM plan_versions v ' +
        'JOIN plans p ON p.id = v.plan_id WHERE v.status = ''published'' AND p.kind = ''plan'' ' +
        'AND p.sort < CAST(:sort AS integer) AND p.id <> CAST(:pid AS bigint) ORDER BY p.sort',
        [TFwkParam.Create('sort', IntToStr(APlan.Sort)), TFwkParam.Create('pid', IntToStr(APlan.Id))], ATx);
      try
        for LRow in LRows do
        begin
          LOther := LoadSnapById(ATx, Int64(LRow['vid']));
          try
            LKeys := TJSONArray.Create;
            LKeyText := '';
            for LMeta in AMeta do
              if ((LMeta.Kind = 'feature') and LOther.FeatureOn(LMeta.Key) and (not ADraft.FeatureOn(LMeta.Key)))
                or ((LMeta.Kind = 'limit') and LOther.IsDefined(LMeta.Key) and ADraft.IsDefined(LMeta.Key)
                  and (ADraft.LimitNum(LMeta.Key) < LOther.LimitNum(LMeta.Key))) then
              begin
                LKeys.Add(LMeta.Key);
                if LKeyText <> '' then
                  LKeyText := LKeyText + ', ';
                LKeyText := LKeyText + LMeta.LabelText;
              end;
            if LKeys.Count > 0 then
              LWarnings.AddElement(TJSONObject.Create
                .AddPair('code', 'LOWER_PLAN_HAS')
                .AddPair('plan', VarText(LRow['pcode']))
                .AddPair('resources', LKeys)
                .AddPair('message', Format(Pt('O plano %s (mais baixo) tem mais do que este em: %s.'),
                  [VarText(LRow['pname']), LKeyText])))
            else
              LKeys.Free;
          finally
            LOther.Free;
          end;
        end;
      finally
        LRows.Free;
      end;
    end;
    LRoot.AddPair('warnings', LWarnings);

    { ---- impedimentos ---- }
    if (ADraft.Monthly = 0) and (ADraft.Annual = 0) then
      AddBlocking('NO_PRICE', Pt('Cadastre ao menos um pre'#$00E7'o (mensal ou anual) antes de publicar.'), nil);
    if APlan.Kind = 'plan' then
    begin
      LUndefined := TJSONArray.Create;
      LUndefinedText := '';
      for LMeta in AMeta do
        if (LMeta.Kind = 'limit') and (not ADraft.IsDefined(LMeta.Key)) then
        begin
          LUndefined.Add(LMeta.Key);
          if LUndefinedText <> '' then
            LUndefinedText := LUndefinedText + ', ';
          LUndefinedText := LUndefinedText + LMeta.LabelText;
        end;
      if LUndefined.Count > 0 then
        AddBlocking('LIMIT_UNDEFINED', Pt('Defina o limite (um n'#$00FA'mero ou "sem limite") de: ') + LUndefinedText + '.', LUndefined)
      else
        LUndefined.Free;
    end
    else
    begin
      LHasLimit := False;
      for LMeta in AMeta do
        if (LMeta.Kind = 'limit') and (ADraft.LimitNum(LMeta.Key) > 0) then
          LHasLimit := True;
      if not LHasLimit then
        AddBlocking('PACK_EMPTY', Pt('O pacote precisa somar alguma coisa: defina um limite maior que zero.'), nil);
      LTargets := StrToIntDef(QueryScalar('SELECT count(*) AS n FROM plan_pack_targets WHERE pack_id = CAST(:p AS bigint)',
        [TFwkParam.Create('p', IntToStr(APlan.Id))], ATx), 0);
      if LTargets = 0 then
        AddBlocking('PACK_NO_TARGETS', Pt('Escolha em quais planos o pacote pode ser comprado (PUT /plans/{code}/targets).'), nil);
    end;
    if (not LFirst) and (not Result.Changed) then
      AddBlocking('NO_CHANGES', Pt('O rascunho n'#$00E3'o muda nada em rela'#$00E7''#$00E3'o '#$00E0' vers'#$00E3'o publicada.'), nil);
    LRoot.AddPair('blocking', LBlocking);
    Result.CanPublish := LBlocking.Count = 0;
    LRoot.AddPair('can_publish', TJSONBool.Create(Result.CanPublish));
  except
    FreeAndNil(Result.Json);
    raise;
  end;
end;

end.
