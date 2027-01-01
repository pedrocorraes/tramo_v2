unit AdminConfigControllerU;

// Regras de cobranca que o administrador ajusta sem programar (parcelamento e configuracoes), dados da empresa,
// historico de publicacoes e auditoria. Valor de cada configuracao: AdminSettingsU.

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
  TAdminConfigController = class(TAdminBaseController)
  public
    [MVCPath('/installment-rules')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Parcelamento', 'Regras de parcelamento: a que vale agora (current) e o hist'#$00F3'rico (rules, da mais nova para a mais antiga). Sem nenhuma regra, s'#$00F3' se oferece 1 parcela.', 'listInstallmentRules')]
    [MVCSwagResponses(200, 'data: { current, rules }')]
    procedure ListInstallmentRules;

    [MVCPath('/installment-rules')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Parcelamento', 'Cadastra uma regra nova: m'#$00E1'ximo de parcelas (1 a 12) e valor m'#$00ED'nimo de cada parcela, valendo a partir de uma data (padr'#$00E3'o: agora; nunca no passado). O n'#$00FA'mero de parcelas oferecido '#$00E9' o menor entre o m'#$00E1'ximo e o total dividido pela parcela m'#$00ED'nima, nunca menos que 1.', 'createInstallmentRule')]
    [MVCSwagParam(plBody, 'body', 'A regra nova', TInstallmentRuleBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'Regra cadastrada (data: { current, rules })')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-INSTALLMENT)', TAdminErrorResponse)]
    procedure CreateInstallmentRule;

    [MVCPath('/settings')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Configura'#$00E7''#$00F5'es', 'Configura'#$00E7''#$00F5'es de cobran'#$00E7'a, cada uma com valor, padr'#$00E3'o, limites, unidade e quem mudou por '#$00FA'ltimo. Os valores em bps s'#$00E3'o cent'#$00E9'simos de por cento (200 = 2%).', 'listSettings')]
    [MVCSwagResponses(200, 'Lista de configura'#$00E7''#$00F5'es')]
    procedure ListSettings;

    [MVCPath('/settings')]
    [MVCHTTPMethod([httpPATCH])]
    [MVCSwagSummary('Configura'#$00E7''#$00F5'es', 'Muda uma ou mais configura'#$00E7''#$00F5'es (s'#$00F3' as enviadas). null volta ao padr'#$00E3'o. Nada '#$00E9' gravado se alguma for inv'#$00E1'lida. O aviso nunca fica abaixo de 15 dias.', 'patchSettings')]
    [MVCSwagParam(plBody, 'body', 'Chave e valor de cada configura'#$00E7''#$00E3'o a mudar', TSettingsPatchBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'A lista de configura'#$00E7''#$00F5'es j'#$00E1' atualizada')]
    [MVCSwagResponses(422, 'Valor inv'#$00E1'lido (VAL-CONFIG)', TAdminErrorResponse)]
    procedure PatchSettings;

    [MVCPath('/company')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Empresa', 'Dados da empresa que cobra (usados nos documentos e nos e-mails). Traz complete e a lista missing com o que ainda est'#$00E1' em branco.', 'getCompany')]
    [MVCSwagResponses(200, 'Dados da empresa')]
    procedure GetCompany;

    [MVCPath('/company')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Empresa', 'Grava os dados da empresa. S'#$00F3' os campos enviados mudam (envie "" para limpar um campo). O CNPJ tem os d'#$00ED'gitos verificadores conferidos.', 'putCompany')]
    [MVCSwagParam(plBody, 'body', 'Campos a gravar', TCompanyBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'Dados j'#$00E1' atualizados')]
    [MVCSwagResponses(422, 'Valor inv'#$00E1'lido (VAL-COMPANY)', TAdminErrorResponse)]
    procedure PutCompany;

    [MVCPath('/publications')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Publica'#$00E7''#$00E3'o', 'Hist'#$00F3'rico de publica'#$00E7''#$00F5'es (mais recente primeiro): vers'#$00E3'o, pol'#$00ED'tica escolhida, dias de aviso, anota'#$00E7''#$00E3'o e o impacto que o painel mostrou na hora. Filtros: ?plan=codigo&limit=1..200.', 'listPublications')]
    [MVCSwagParam(plQuery, 'plan', 'C'#$00F3'digo do plano', ptString, False)]
    [MVCSwagParam(plQuery, 'limit', 'Quantas (padr'#$00E3'o 50, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de publica'#$00E7''#$00F5'es')]
    procedure ListPublications;

    [MVCPath('/audit')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Auditoria', 'Quem fez o qu'#$00EA' e quando (mais recente primeiro). Filtros: ?username= &action= &entity= &entity_id= &from= &to= (dias AAAA-MM-DD, hor'#$00E1'rio de Bras'#$00ED'lia, os dois inclu'#$00ED'dos) &limit=1..200 &before_id= (para a p'#$00E1'gina seguinte, use o menor id recebido).', 'listAudit')]
    [MVCSwagParam(plQuery, 'username', 'Usu'#$00E1'rio', ptString, False)]
    [MVCSwagParam(plQuery, 'action', 'A'#$00E7''#$00E3'o (ex.: plan.publish)', ptString, False)]
    [MVCSwagParam(plQuery, 'entity', 'Tipo (ex.: plan)', ptString, False)]
    [MVCSwagParam(plQuery, 'entity_id', 'Identificador (ex.: o c'#$00F3'digo do plano)', ptString, False)]
    [MVCSwagParam(plQuery, 'limit', 'Quantas (padr'#$00E3'o 50, m'#$00E1'ximo 200)', ptInteger, False)]
    [MVCSwagParam(plQuery, 'before_id', 'S'#$00F3' registros com id menor que este', ptInteger, False)]
    [MVCSwagResponses(200, 'Lista de registros')]
    procedure ListAudit;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  System.RegularExpressions,
  System.Generics.Collections,
  Fwk.Database,
  AdminAuthU,
  AdminDbU,
  AdminGlobalsU,
  AdminSettingsU,
  AdminUtilU;

const
  RULE_COLS =
    'jsonb_build_object(''id'', r.id, ''max_installments'', r.max_installments, ' +
    '''min_installment_cents'', r.min_installment_cents, ';

function InstallmentsJson(const ATx: IFwkTransaction): string;
begin
  Result := QueryJsonText(
    'SELECT CAST(jsonb_build_object(' +
    '''current'', (SELECT ' + RULE_COLS + '''valid_from'', ' + SqlIso('r.valid_from') + ') FROM installment_rules r ' +
    '   WHERE r.valid_from <= now() ORDER BY r.valid_from DESC, r.id DESC LIMIT 1), ' +
    '''rules'', (SELECT COALESCE(jsonb_agg(' + RULE_COLS + '''valid_from'', ' + SqlIso('r.valid_from') + ', ' +
    '   ''created_by'', r.created_by, ''created_at'', ' + SqlIso('r.created_at') + ', ' +
    '   ''in_force'', COALESCE(r.id = (SELECT r2.id FROM installment_rules r2 WHERE r2.valid_from <= now() ' +
    '      ORDER BY r2.valid_from DESC, r2.id DESC LIMIT 1), false)) ORDER BY r.valid_from DESC, r.id DESC), CAST(''[]'' AS jsonb)) ' +
    '   FROM installment_rules r)) AS text) AS j', nil, ATx);
end;

function SettingsJsonText(const ATx: IFwkTransaction): string;
var
  LArr: TJSONArray;
begin
  LArr := SettingsToJson(ATx);
  try
    Result := LArr.ToJSON;
  finally
    LArr.Free;
  end;
end;

{ Texto de um campo do corpo; ARequired ou nao. }
function BodyText(const ABody: TJSONObject; const AName: string; const AMax: Integer; const ACode: string): string;
var
  LVal: TJSONValue;
begin
  LVal := JVal(ABody, AName);
  if not (LVal is TJSONString) then
    raise EAdminHttp.Create(422, ACode, Format(Pt('%s precisa ser um texto.'), [AName]));
  Result := CleanText(TJSONString(LVal).Value, AMax + 1);
  if Length(Result) > AMax then
    raise EAdminHttp.Create(422, ACode, Format(Pt('%s aceita no m'#$00E1'ximo %d caracteres.'), [AName, AMax]));
end;

{ ---------------------------------------------------------------------------------------------------------------- }

procedure TAdminConfigController.ListInstallmentRules;
begin
  try
    Authenticate;
    RenderDataText(200, InstallmentsJson(nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminConfigController.CreateInstallmentRule;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LMax, LMin: Int64;
  LFrom, LJson, LFromExpr: string;
  LVal: TJSONValue;
  LDate: TDateTime;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LBody := ReadBody;
      if not JIntOf(JVal(LBody, 'max_installments'), LMax) or (LMax < 1) or (LMax > 12) then
        raise EAdminHttp.Create(422, 'VAL-INSTALLMENT', Pt('max_installments precisa ser um n'#$00FA'mero de 1 a 12.'));
      if not JIntOf(JVal(LBody, 'min_installment_cents'), LMin) or (LMin < 0) or (LMin > 100000000) then
        raise EAdminHttp.Create(422, 'VAL-INSTALLMENT', Pt('min_installment_cents precisa ser um n'#$00FA'mero em centavos (0 ou mais).'));
      LFrom := '';
      LVal := JVal(LBody, 'valid_from');
      if not JIsNull(LVal) then
      begin
        if not (LVal is TJSONString) then
          raise EAdminHttp.Create(422, 'VAL-INSTALLMENT', Pt('valid_from precisa ser um texto (AAAA-MM-DD ou data e hora com fuso).'));
        LFrom := Trim(TJSONString(LVal).Value);
      end;
      if LFrom = '' then
        LFromExpr := 'now()'
      else if TRegEx.IsMatch(LFrom, '^\d{4}-\d{2}-\d{2}$') then
      begin
        if not ParseIsoDate(LFrom, LDate) then
          raise EAdminHttp.Create(422, 'VAL-INSTALLMENT', Pt('valid_from n'#$00E3'o '#$00E9' uma data v'#$00E1'lida.'));
        { so a data: meia-noite de Brasilia }
        LFromExpr := '(CAST(:vf AS timestamp) AT TIME ZONE ''America/Sao_Paulo'')';
      end
      else if TRegEx.IsMatch(LFrom, '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$') then
        LFromExpr := 'CAST(:vf AS timestamptz)'
      else
        raise EAdminHttp.Create(422, 'VAL-INSTALLMENT',
          Pt('valid_from: use AAAA-MM-DD ou AAAA-MM-DDTHH:MM:SSZ (com Z ou fuso).'));
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LId, LPast: string;
          LArgs: TList<TFwkParam>;
        begin
          { So vai o parametro que o SQL usa (o Framework recusa parametro sobrando). }
          LArgs := TList<TFwkParam>.Create;
          try
            LArgs.Add(PNum('mx', LMax));
            LArgs.Add(PNum('mn', LMin));
            if LFrom <> '' then
              LArgs.Add(PTxt('vf', LFrom));
            LArgs.Add(PTxt('u', LUser.Username));
            LId := QueryScalar('INSERT INTO installment_rules (max_installments, min_installment_cents, valid_from, created_by) ' +
              'VALUES (CAST(:mx AS integer), CAST(:mn AS bigint), ' + LFromExpr + ', :u) RETURNING id AS v',
              LArgs.ToArray, ATx);
          finally
            LArgs.Free;
          end;
          LPast := QueryScalar('SELECT CAST(valid_from < now() - interval ''5 minutes'' AS text) AS v FROM installment_rules ' +
            'WHERE id = CAST(:i AS bigint)', [PTxt('i', LId)], ATx);
          if LPast = 'true' then
            raise EAdminHttp.Create(422, 'VAL-INSTALLMENT', Pt('A regra nova n'#$00E3'o pode valer a partir do passado.'));
          AuditAdd(ATx, LUser.Username, 'installments.create', 'installment_rule', LId, ClientIp,
            '{"max_installments":' + IntToStr(LMax) + ',"min_installment_cents":' + IntToStr(LMin) + '}');
          LJson := InstallmentsJson(ATx);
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

procedure TAdminConfigController.ListSettings;
begin
  try
    Authenticate;
    RenderDataText(200, SettingsJsonText(nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminConfigController.PatchSettings;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LJson: string;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LBody := ReadBody;
      RunTx(
        procedure(const ATx: IFwkTransaction)
        var
          LChanges: TJSONObject;
        begin
          LChanges := ApplySettingsPatch(ATx, LUser.Username, LBody);
          try
            AuditAdd(ATx, LUser.Username, 'settings.update', 'settings', '', ClientIp, LChanges.ToJSON);
          finally
            LChanges.Free;
          end;
          LJson := SettingsJsonText(ATx);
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

function CompanyJson(const ATx: IFwkTransaction): string;
begin
  Result := QueryJsonText(
    'SELECT CAST(jsonb_build_object(''legal_name'', legal_name, ''trade_name'', trade_name, ''cnpj'', cnpj, ' +
    '''email_contact'', email_contact, ''email_support'', email_support, ''email_privacy'', email_privacy, ' +
    '''dpo_name'', dpo_name, ''phone'', phone, ''address_street'', address_street, ''address_city'', address_city, ' +
    '''address_state'', address_state, ''address_zip'', address_zip, ' +
    '''updated_at'', ' + SqlIso('updated_at') + ', ''updated_by'', updated_by, ' +
    '''missing'', (SELECT COALESCE(jsonb_agg(t.k ORDER BY t.o), CAST(''[]'' AS jsonb)) FROM (VALUES ' +
    '  (1, ''legal_name'', legal_name), (2, ''cnpj'', cnpj), (3, ''email_contact'', email_contact), ' +
    '  (4, ''email_support'', email_support), (5, ''email_privacy'', email_privacy), (6, ''dpo_name'', dpo_name), ' +
    '  (7, ''address_street'', address_street), (8, ''address_city'', address_city), ' +
    '  (9, ''address_state'', address_state), (10, ''address_zip'', address_zip)) AS t (o, k, v) WHERE btrim(t.v) = ''''), ' +
    '''complete'', NOT EXISTS (SELECT 1 FROM (VALUES (legal_name), (cnpj), (email_contact), (email_support), (email_privacy), ' +
    '  (dpo_name), (address_street), (address_city), (address_state), (address_zip)) AS c (v) WHERE btrim(c.v) = '''')) ' +
    'AS text) AS j FROM company WHERE id = 1', nil, ATx);
end;

procedure TAdminConfigController.GetCompany;
begin
  try
    Authenticate;
    RenderDataText(200, CompanyJson(nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminConfigController.PutCompany;
const
  FIELDS: array[0..11] of string = ('legal_name', 'trade_name', 'cnpj', 'email_contact', 'email_support',
    'email_privacy', 'dpo_name', 'phone', 'address_street', 'address_city', 'address_state', 'address_zip');
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LJson, LName, LValue, LSet: string;
  LParams: TList<TFwkParam>;
  LChanged: TJSONArray;
  LPair: TJSONPair;
  LKnown, LFound: Boolean;
  I: Integer;
begin
  LBody := nil;
  LParams := TList<TFwkParam>.Create;
  LChanged := TJSONArray.Create;
  try
    try
      LUser := Authenticate;
      LBody := ReadBody;
      LSet := '';
      for LPair in LBody do
      begin
        LName := LPair.JsonString.Value;
        LKnown := False;
        for I := Low(FIELDS) to High(FIELDS) do
          if FIELDS[I] = LName then
            LKnown := True;
        if not LKnown then
          raise EAdminHttp.Create(422, 'VAL-COMPANY', Pt('Campo desconhecido: ') + Copy(LName, 1, 60));
        if LPair.JsonValue is TJSONNull then
          LValue := ''
        else
          LValue := BodyText(LBody, LName, 160, 'VAL-COMPANY');
        if (LName = 'legal_name') or (LName = 'trade_name') or (LName = 'dpo_name') or (LName = 'address_street')
          or (LName = 'address_city') then
          { texto livre }
        else if LName = 'phone' then
        begin
          if Length(LValue) > 30 then
            raise EAdminHttp.Create(422, 'VAL-COMPANY', Pt('phone aceita no m'#$00E1'ximo 30 caracteres.'));
        end
        else if LName = 'cnpj' then
        begin
          if LValue <> '' then
          begin
            if not IsValidCnpj(LValue) then
              raise EAdminHttp.Create(422, 'VAL-COMPANY', Pt('CNPJ inv'#$00E1'lido (confira os d'#$00ED'gitos).'));
            LValue := FormatCnpj(LValue);
          end;
        end
        else if (LName = 'email_contact') or (LName = 'email_support') or (LName = 'email_privacy') then
        begin
          if (LValue <> '') and not IsValidEmail(LValue) then
            raise EAdminHttp.Create(422, 'VAL-COMPANY', Format(Pt('%s n'#$00E3'o '#$00E9' um e-mail v'#$00E1'lido.'), [LName]));
          LValue := LowerCase(LValue);
        end
        else if LName = 'address_state' then
        begin
          LValue := UpperCase(LValue);
          if (LValue <> '') and not TRegEx.IsMatch(LValue, '^[A-Z]{2}$') then
            raise EAdminHttp.Create(422, 'VAL-COMPANY', Pt('address_state precisa ter 2 letras (UF).'));
        end
        else if LName = 'address_zip' then
        begin
          if LValue <> '' then
          begin
            LValue := OnlyDigits(LValue);
            if Length(LValue) <> 8 then
              raise EAdminHttp.Create(422, 'VAL-COMPANY', Pt('address_zip precisa ter 8 d'#$00ED'gitos.'));
            LValue := Copy(LValue, 1, 5) + '-' + Copy(LValue, 6, 3);
          end;
        end;
        if LSet <> '' then
          LSet := LSet + ', ';
        LSet := LSet + LName + ' = :' + LName;
        LParams.Add(PTxt(LName, LValue));
        LChanged.Add(LName);
      end;
      LFound := LParams.Count > 0;
      if not LFound then
        raise EAdminHttp.Create(422, 'VAL-COMPANY', Pt('Envie ao menos um campo da empresa.'));
      LParams.Add(PTxt('u', LUser.Username));
      RunTx(
        procedure(const ATx: IFwkTransaction)
        begin
          GDb.Execute('UPDATE company SET ' + LSet + ', updated_at = now(), updated_by = :u WHERE id = 1', LParams.ToArray, ATx);
          AuditAdd(ATx, LUser.Username, 'company.update', 'company', '1', ClientIp, '{"fields":' + LChanged.ToJSON + '}');
          LJson := CompanyJson(ATx);
        end);
      RenderDataText(200, LJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LChanged.Free;
    LParams.Free;
    LBody.Free;
  end;
end;

procedure TAdminConfigController.ListPublications;
var
  LPlan: string;
begin
  try
    Authenticate;
    LPlan := LowerCase(Trim(Context.Request.QueryStringParam('plan')));
    if (LPlan <> '') and not IsValidPlanCode(LPlan) then
      raise EAdminHttp.Create(400, 'VAL-CODE', Pt('C'#$00F3'digo de plano inv'#$00E1'lido.'));
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', b.id, ''plan'', jsonb_build_object(''code'', p.code, ''name'', p.name), ' +
      '''number'', v.number, ''previous_number'', pv.number, ''policy'', b.policy, ''notice_days'', b.notice_days, ' +
      '''note'', b.note, ''impact'', b.impact, ''published_by'', b.published_by, ''published_at'', ' +
      SqlIso('b.published_at') + ') AS text) AS j FROM publications b JOIN plans p ON p.id = b.plan_id ' +
      'JOIN plan_versions v ON v.id = b.version_id LEFT JOIN plan_versions pv ON pv.id = b.previous_version_id ' +
      'WHERE (p.code = :c OR :c2 = '''') ORDER BY b.id DESC LIMIT CAST(:lim AS integer)',
      [PTxt('c', LPlan), PTxt('c2', LPlan), PNum('lim', QueryInt('limit', 50, 1, 200))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ Filtro de texto da query: so letras, digitos e . _ - / : @ (o valor vai por parametro; isto so mantem a entrada curta e limpa). }
function CleanFilter(const AText: string): string;
var
  C: Char;
begin
  Result := '';
  for C in Copy(Trim(AText), 1, 80) do
    if CharInSet(C, ['A'..'Z', 'a'..'z', '0'..'9', '-', '_', '.', '/', ':', '@']) then
      Result := Result + C;
end;

procedure TAdminConfigController.ListAudit;
var
  LUserF, LAction, LEntity, LEntityId, LFrom, LTo: string;
  LBefore: Int64;

  function Day(const AName: string): string;
  var
    LDate: TDateTime;
  begin
    Result := Trim(Context.Request.QueryStringParam(AName));
    if (Result <> '') and not ParseIsoDate(Result, LDate) then
      raise EAdminHttp.Create(422, 'VAL-PERIOD', 'Informe as datas do per'#$00ED'odo no formato AAAA-MM-DD.');
  end;

begin
  try
    Authenticate;
    LUserF := LowerCase(CleanFilter(Context.Request.QueryStringParam('username')));
    LAction := CleanFilter(Context.Request.QueryStringParam('action'));
    LEntity := CleanFilter(Context.Request.QueryStringParam('entity'));
    LEntityId := CleanFilter(Context.Request.QueryStringParam('entity_id'));
    LFrom := Day('from');
    LTo := Day('to');
    { AAAA-MM-DD: a ordem do texto e a ordem das datas }
    if (LFrom <> '') and (LTo <> '') and (LFrom > LTo) then
      raise EAdminHttp.Create(422, 'VAL-PERIOD', 'A data inicial '#$00E9' depois da final.');
    LBefore := StrToInt64Def(Trim(Context.Request.QueryStringParam('before_id')), 0);
    if LBefore < 0 then
      LBefore := 0;
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(jsonb_build_object(''id'', a.id, ''at'', ' + SqlIso('a.at') + ', ''username'', a.username, ' +
      '''action'', a.action, ''entity'', a.entity, ''entity_id'', a.entity_id, ''ip'', a.ip, ''detail'', a.detail) AS text) AS j ' +
      'FROM admin_audit a WHERE (a.username = :u OR :u2 = '''') AND (a.action = :a OR :a2 = '''') ' +
      'AND (a.entity = :e OR :e2 = '''') AND (a.entity_id = :i OR :i2 = '''') ' +
      'AND (:f = '''' OR a.at >= CAST(NULLIF(:f2, '''') AS timestamp) AT TIME ZONE ''America/Sao_Paulo'') ' +
      'AND (:t = '''' OR a.at < (CAST(NULLIF(:t2, '''') AS timestamp) + interval ''1 day'') AT TIME ZONE ''America/Sao_Paulo'') ' +
      'AND (CAST(:b AS bigint) = 0 OR a.id < CAST(:b2 AS bigint)) ORDER BY a.id DESC LIMIT CAST(:lim AS integer)',
      [PTxt('u', LUserF), PTxt('u2', LUserF), PTxt('a', LAction), PTxt('a2', LAction), PTxt('e', LEntity),
       PTxt('e2', LEntity), PTxt('i', LEntityId), PTxt('i2', LEntityId),
       PTxt('f', LFrom), PTxt('f2', LFrom), PTxt('t', LTo), PTxt('t2', LTo), PNum('b', LBefore), PNum('b2', LBefore),
       PNum('lim', QueryInt('limit', 50, 1, 200))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
