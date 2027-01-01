unit AdminIntegrationsControllerU;

// As integracoes configuradas pelo painel: ambiente em uso (simulado, homologacao, producao) e credenciais de cada ambiente.
// Segredos so entram (PUT) e nunca saem: a leitura mostra se esta preenchido e os 4 ultimos caracteres. A logica fica em
// AdminIntegrationsU; as tabelas sao da migration 009.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/integrations')]
  [MVCSwagAuthentication]
  TAdminIntegrationsController = class(TAdminBaseController)
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Integra'#$00E7#$00F5'es', 'As integra'#$00E7#$00F5'es (Mercado Pago, Bling, nota fiscal de servi'#$00E7'o e e-mail) com o ambiente em uso de cada uma e o que falta preencher.', 'listIntegrations')]
    [MVCSwagResponses(200, 'Lista de integra'#$00E7#$00F5'es')]
    procedure ListIntegrations;

    [MVCPath('/($provider)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Integra'#$00E7#$00F5'es', 'Uma integra'#$00E7#$00E3'o: o ambiente em uso, os campos e o que est'#$00E1' preenchido em cada ambiente. Segredo nunca volta: s'#$00F3' set e os 4 '#$00FA'ltimos caracteres (hint).', 'getIntegration')]
    [MVCSwagParam(plPath, 'provider', 'mercadopago, bling, nfse ou email', ptString, True)]
    [MVCSwagResponses(200, 'A integra'#$00E7#$00E3'o')]
    [MVCSwagResponses(404, 'N'#$00E3'o existe (INTEGRATION-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetIntegration;

    [MVCPath('/($provider)/values/($env)')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Integra'#$00E7#$00F5'es', 'Grava campos das credenciais de um ambiente (homologacao ou producao). S'#$00F3' os enviados mudam; null apaga; em segredo, texto vazio n'#$00E3'o muda (o painel nunca recebe o segredo de volta).', 'putIntegrationValues')]
    [MVCSwagParam(plPath, 'provider', 'A integra'#$00E7#$00E3'o', ptString, True)]
    [MVCSwagParam(plPath, 'env', 'homologacao ou producao', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'values: campo -> valor', TIntegrationValuesBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'A integra'#$00E7#$00E3'o j'#$00E1' atualizada')]
    [MVCSwagResponses(422, 'Valor inv'#$00E1'lido (VAL-INTEGRATION)', TAdminErrorResponse)]
    procedure PutValues;

    [MVCPath('/($provider)/values/($env)/($key)/reveal')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Integra'#$00E7#$00F5'es', 'Mostra o valor de um segredo que pode ser lido (s'#$00F3' as senhas dos usu'#$00E1'rios de teste do Mercado Pago, em homologa'#$00E7#$00E3'o). Registra na auditoria quem viu. Tokens e chaves nunca saem (FIELD-NOT-REVEALABLE).', 'revealIntegrationValue')]
    [MVCSwagParam(plPath, 'provider', 'A integra'#$00E7#$00E3'o', ptString, True)]
    [MVCSwagParam(plPath, 'env', 'homologacao', ptString, True)]
    [MVCSwagParam(plPath, 'key', 'O campo', ptString, True)]
    [MVCSwagResponses(200, 'data: key, value')]
    [MVCSwagResponses(403, 'Campo que n'#$00E3'o pode ser mostrado (FIELD-NOT-REVEALABLE)', TAdminErrorResponse)]
    procedure RevealValue;

    [MVCPath('/($provider)/environment')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Integra'#$00E7#$00F5'es', 'Troca o ambiente em uso. Simulado s'#$00F3' existe fora de produ'#$00E7''#$00E3'o. Para homologa'#$00E7''#$00E3'o ou produ'#$00E7''#$00E3'o os campos obrigat'#$00F3'rios daquele ambiente precisam estar preenchidos (CONFIG-INCOMPLETE). Produ'#$00E7''#$00E3'o pede confirm_production: true.', 'putIntegrationEnvironment')]
    [MVCSwagParam(plPath, 'provider', 'A integra'#$00E7#$00E3'o', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'O ambiente', TIntegrationEnvBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'A integra'#$00E7#$00E3'o j'#$00E1' atualizada')]
    [MVCSwagResponses(422, 'Ambiente n'#$00E3'o permitido ou configura'#$00E7#$00E3'o incompleta', TAdminErrorResponse)]
    procedure PutEnvironment;

    [MVCPath('/nfse/preview')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Integra'#$00E7#$00F5'es', 'Nota fiscal de servi'#$00E7'o: o corpo que seria enviado ao Bling para a nota mais recente (ou um exemplo), sem enviar nada. Para o contador conferir descri'#$00E7#$00E3'o, c'#$00F3'digo e valores antes da primeira emiss'#$00E3'o.', 'previewNfse')]
    [MVCSwagResponses(200, 'data: source, reference, body, environment, max_cents, blocked')]
    procedure PreviewNfse;

    [MVCPath('/($provider)/test')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Integra'#$00E7#$00F5'es', 'Confere as credenciais do ambiente em uso falando com o provedor (Mercado Pago: a conta; e-mail: o servi'#$00E7'o de envio). Devolve ok, message e detail. N'#$00E3'o cobra nem envia nada.', 'testIntegration')]
    [MVCSwagParam(plPath, 'provider', 'A integra'#$00E7#$00E3'o', ptString, True)]
    [MVCSwagResponses(200, 'data: ok (true, false ou null se n'#$00E3'o h'#$00E1' como testar), message')]
    procedure TestIntegration;
  end;

implementation

uses
  System.SysUtils,
  System.Classes,
  System.StrUtils,
  System.JSON,
  System.Net.HttpClient,
  System.Net.URLClient,
  System.RegularExpressions,
  System.Generics.Collections,
  Fwk.Database,
  AdminAuthU,
  AdminBlingU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminMercadoPagoU,
  AdminProviderU,
  AdminUtilU;

const
  WHERE_TEST_TOKEN = 'no Mercado Pago Developers, abra Suas integra\u00E7\u00F5es > a aplica\u00E7\u00E3o > Credenciais de teste ' +
    'e copie o Access Token (come\u00E7a com APP_USR-)';

{ Confere com o Mercado Pago de quem e o Access Token, antes de gravar ou de usar: homologacao so aceita usuario de teste
  (o vendedor de teste da aplicacao); producao so aceita conta real com credencial de producao. Falha fechada: sem resposta
  do Mercado Pago, nao grava. }
procedure CheckMpToken(const AEnv, AToken: string; out AAcc: TMpAccount);
var
  LStatus: Integer;
begin
  LStatus := MercadoPagoWhoAmI(AToken, AAcc);
  if (LStatus = 401) or (LStatus = 403) or (LStatus = 400) then
    raise EAdminHttp.Create(422, 'MP-TOKEN-INVALID', Pt('O Mercado Pago n\u00E3o reconheceu este Access Token. Copie de novo, inteiro (') +
      IfThen(AEnv = ENV_HML, Pt(WHERE_TEST_TOKEN), Pt('Credenciais de produ\u00E7\u00E3o da conta real')) + ').');
  if LStatus <> 200 then
    raise EAdminHttp.Create(503, 'MP-UNAVAILABLE', Pt('N\u00E3o consegui falar com o Mercado Pago para conferir o Access Token. Tente de novo em instantes.'));
  // TEST-: aplicacao do modelo antigo do Mercado Pago (credencial de teste da propria conta real, que recusa comprador de
  // teste); as aplicacoes novas ja vem com um vendedor de teste e credenciais de teste APP_USR-
  if (AEnv = ENV_HML) and not AAcc.IsTest and (Pos('TEST-', Trim(AToken)) = 1) then
    raise EAdminHttp.Create(422, 'MP-TOKEN-NOT-TEST', Format(Pt('Este Access Token (TEST-) \u00E9 de uma aplica\u00E7\u00E3o do modelo antigo ' +
      'do Mercado Pago e pertence \u00E0 conta real %s (n\u00FAmero %s): com ele o Mercado Pago recusa o comprador de teste. ' +
      'Crie uma aplica\u00E7\u00E3o nova no Mercado Pago Developers (Suas integra\u00E7\u00F5es > Criar aplica\u00E7\u00E3o, Checkout Pro); ' +
      'as Credenciais de teste dela come\u00E7am com APP_USR- e j\u00E1 v\u00EAm com vendedor e comprador de teste.'), [AAcc.Nickname, AAcc.Id]));
  if (AEnv = ENV_HML) and not AAcc.IsTest then
    raise EAdminHttp.Create(422, 'MP-TOKEN-NOT-TEST', Format(Pt('Este Access Token \u00E9 da conta real %s (n\u00FAmero %s): ' +
      'com ele o Mercado Pago recusa o comprador de teste. Para homologa\u00E7\u00E3o, ') + Pt(WHERE_TEST_TOKEN) + '.', [AAcc.Nickname, AAcc.Id]));
  if (AEnv = ENV_PRD) and (AAcc.IsTest or (Pos('TEST-', Trim(AToken)) = 1)) then
    raise EAdminHttp.Create(422, 'MP-TOKEN-IS-TEST', Format(Pt('Este Access Token \u00E9 de teste (conta %s). Em produ\u00E7\u00E3o use o das ' +
      'Credenciais de produ\u00E7\u00E3o da conta real da Tramo.'), [AAcc.Nickname]));
end;

function ProviderOf(const AContext: TWebContext): string;
begin
  Result := LowerCase(Trim(AContext.Request.Params['provider']));
  if (Result = '') or (QueryScalar('SELECT provider FROM integration_providers WHERE provider = :p', [PTxt('p', Result)]) = '') then
    raise EAdminHttp.Create(404, 'INTEGRATION-NOT-FOUND', Pt('Essa integra\u00E7\u00E3o n\u00E3o existe.'));
end;

function EnvOf(const AText: string): string;
begin
  Result := LowerCase(Trim(AText));
  if (Result <> ENV_HML) and (Result <> ENV_PRD) then
    raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Pt('O ambiente das credenciais precisa ser homologacao ou producao.'));
end;

function IsTrue(const AText: string): Boolean;
begin
  Result := SameText(AText, 'true') or SameText(AText, 't') or (AText = '1');
end;

function Hint(const AValue: string): string;
begin
  if Length(AValue) <= 4 then
    Result := #$2022#$2022#$2022#$2022
  else
    Result := #$2022#$2022#$2022#$2022 + Copy(AValue, Length(AValue) - 3, 4);
end;

{ O que esta preenchido de um campo em um ambiente: no jeito antigo, o que o servidor tem; senao o que foi salvo. }
function EffectiveStored(const AProvider, AEnv, AKey, ALegacyCfg: string): string;
begin
  if IntegrationLegacy(AProvider) then
  begin
    if (AEnv = IntegrationLegacyEnv(AProvider)) and (ALegacyCfg <> '') then
      Result := Trim(GCfg.Get(ALegacyCfg, ''))
    else
      Result := '';
  end
  else
    Result := Trim(IntegrationStored(AProvider, AEnv, AKey));
end;

function AllowedEnvs: TJSONArray;
begin
  Result := TJSONArray.Create;
  if SimulationAvailable then
    Result.Add(ENV_SIM);
  Result.Add(ENV_HML);
  if IntegrationProductionAllowed then
    Result.Add(ENV_PRD);
end;

function ProviderJson(const AProvider: string): TJSONObject;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LFields: TJSONArray;
  LValues, LEnvVals, LOne, LMiss, LField: TJSONObject;
  LEnvName, LKey, LLegacy, LStored, LOnly: string;
  LSecret, LRequired: Boolean;
  LEnvs: array[0..1] of string;
  I: Integer;
begin
  Result := TJSONObject.Create;
  try
    LRows := GDb.Query('SELECT label, description FROM integration_providers WHERE provider = :p', [PTxt('p', AProvider)]);
    try
      Result.AddPair('provider', AProvider);
      Result.AddPair('label', VarText(LRows[0]['label']));
      Result.AddPair('description', VarText(LRows[0]['description']));
    finally
      LRows.Free;
    end;
    Result.AddPair('environment', IntegrationEnv(AProvider));
    Result.AddPair('legacy', TJSONBool.Create(IntegrationLegacy(AProvider)));
    Result.AddPair('allowed_environments', AllowedEnvs);
    Result.AddPair('production_blocked', TJSONBool.Create(IntegrationProductionBlocked(AProvider)));
    LFields := TJSONArray.Create;
    LValues := TJSONObject.Create;
    LMiss := TJSONObject.Create;
    Result.AddPair('fields', LFields);
    Result.AddPair('values', LValues);
    Result.AddPair('missing', LMiss);
    if AProvider = 'email' then
    begin
      Result.AddPair('email_mode', EmailMode);
      Result.AddPair('email_ready', TJSONBool.Create(EmailReady));
      Result.AddPair('server_account', EmailServerAccount);
    end;
    LEnvs[0] := ENV_HML;
    LEnvs[1] := ENV_PRD;
    for I := 0 to 1 do
    begin
      LValues.AddPair(LEnvs[I], TJSONObject.Create);
      LMiss.AddPair(LEnvs[I], TJSONArray.Create);
    end;
    LRows := GDb.Query('SELECT key, label, help, kind, secret, required, default_value, legacy_cfg, ' +
      'COALESCE(only_env, '''') AS only_env, section, revealable FROM integration_fields ' +
      'WHERE provider = :p ORDER BY sort', [PTxt('p', AProvider)]);
    try
      for LRow in LRows do
      begin
        LKey := VarText(LRow['key']);
        LSecret := IsTrue(VarText(LRow['secret']));
        LRequired := IsTrue(VarText(LRow['required']));
        LLegacy := VarText(LRow['legacy_cfg']);
        LOnly := VarText(LRow['only_env']);
        LField := TJSONObject.Create;
        LField.AddPair('key', LKey);
        LField.AddPair('label', VarText(LRow['label']));
        LField.AddPair('help', VarText(LRow['help']));
        LField.AddPair('kind', VarText(LRow['kind']));
        LField.AddPair('secret', TJSONBool.Create(LSecret));
        LField.AddPair('required', TJSONBool.Create(LRequired));
        LField.AddPair('default', VarText(LRow['default_value']));
        if LOnly = '' then
          LField.AddPair('only_environment', TJSONNull.Create)
        else
          LField.AddPair('only_environment', LOnly);
        LField.AddPair('section', VarText(LRow['section']));
        LField.AddPair('revealable', TJSONBool.Create(IsTrue(VarText(LRow['revealable']))));
        LFields.AddElement(LField);
        for I := 0 to 1 do
        begin
          LEnvName := LEnvs[I];
          if (LOnly <> '') and (LOnly <> LEnvName) then
            Continue;     // campo de um ambiente so (ex.: usuarios de teste so em homologacao)
          LStored := EffectiveStored(AProvider, LEnvName, LKey, LLegacy);
          LEnvVals := TJSONObject(LValues.GetValue(LEnvName));
          LOne := TJSONObject.Create;
          LOne.AddPair('set', TJSONBool.Create(LStored <> ''));
          if LSecret then
          begin
            if LStored <> '' then
              // senha de gente nao mostra nem o final; chave e token mostram os 4 ultimos, para conferir qual e
              if LKey = 'smtp_password' then
                LOne.AddPair('hint', Hint(''))
              else
                LOne.AddPair('hint', Hint(LStored));
          end
          else
            LOne.AddPair('value', LStored);
          LEnvVals.AddPair(LKey, LOne);
          if LRequired and (LStored = '') and (VarText(LRow['default_value']) = '') then
            TJSONArray(LMiss.GetValue(LEnvName)).Add(LKey);
        end;
      end;
    finally
      LRows.Free;
    end;
    // e-mail: so falta algo na producao, e so enquanto nao der para enviar
    if (AProvider = 'email') and ((EmailMode <> EMAIL_PRODUCAO) or EmailReady) then
    begin
      LMiss.RemovePair(ENV_HML).Free;
      LMiss.RemovePair(ENV_PRD).Free;
      LMiss.AddPair(ENV_HML, TJSONArray.Create);
      LMiss.AddPair(ENV_PRD, TJSONArray.Create);
    end;
  except
    Result.Free;
    raise;
  end;
end;

procedure TAdminIntegrationsController.ListIntegrations;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LArr: TJSONArray;
  LItem, LDetail: TJSONObject;
  LMiss: TJSONArray;
begin
  try
    Authenticate;
    LArr := TJSONArray.Create;
    try
      LRows := GDb.Query('SELECT provider FROM integration_providers ORDER BY sort', nil);
      try
        for LRow in LRows do
        begin
          LDetail := ProviderJson(VarText(LRow['provider']));
          try
            LItem := TJSONObject.Create;
            LItem.AddPair('provider', VarText(LRow['provider']));
            LItem.AddPair('label', JStr(LDetail, 'label'));
            LItem.AddPair('description', JStr(LDetail, 'description'));
            LItem.AddPair('environment', JStr(LDetail, 'environment'));
            LItem.AddPair('legacy', TJSONBool.Create(TJSONBool(JVal(LDetail, 'legacy')).AsBoolean));
            if VarText(LRow['provider']) = 'email' then
              LItem.AddPair('email_mode', EmailMode);
            if JStr(LDetail, 'environment') = ENV_SIM then
              LItem.AddPair('missing', TJSONArray.Create)
            else
            begin
              LMiss := TJSONArray(TJSONObject(JVal(LDetail, 'missing')).GetValue(JStr(LDetail, 'environment')));
              LItem.AddPair('missing', TJSONObject.ParseJSONValue(LMiss.ToJSON));
            end;
            LArr.AddElement(LItem);
          finally
            LDetail.Free;
          end;
        end;
      finally
        LRows.Free;
      end;
    except
      LArr.Free;
      raise;
    end;
    RenderOk(LArr);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminIntegrationsController.GetIntegration;
begin
  try
    Authenticate;
    RenderOk(ProviderJson(ProviderOf(Context)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminIntegrationsController.PutValues;
var
  LUser: TAdminUser;
  LBody, LValues: TJSONObject;
  LProvider, LEnv, LKey, LKind, LText, LOnly: string;
  LPair: TJSONPair;
  LRows: TFwkRowSet;
  LSecret, LMpChecked: Boolean;
  LAcc: TMpAccount;
  LChanged: TJSONArray;
begin
  LBody := nil;
  LChanged := TJSONArray.Create;
  try
    try
      LUser := Authenticate;
      LProvider := ProviderOf(Context);
      LEnv := EnvOf(Context.Request.Params['env']);
      LBody := ReadBody;
      if not (JVal(LBody, 'values') is TJSONObject) then
        raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Pt('Envie "values" com os campos a gravar.'));
      LValues := TJSONObject(JVal(LBody, 'values'));
      if (LProvider = 'email') and ((EmailMode <> EMAIL_PRODUCAO) or (LEnv <> ENV_PRD)) then
        raise EAdminHttp.Create(422, 'ENV-AUTOMATIC', Pt('Neste servidor n\u00E3o se cadastra e-mail: fora da produ\u00E7\u00E3o ' +
          'as mensagens ficam na caixa de testes. A conta que envia \u00E9 cadastrada no painel do servidor de produ\u00E7\u00E3o.'));
      { confere tudo antes de gravar qualquer coisa }
      for LPair in LValues do
      begin
        LKey := LPair.JsonString.Value;
        LRows := GDb.Query('SELECT kind, secret, COALESCE(only_env, '''') AS only_env FROM integration_fields WHERE provider = :p AND key = :k',
          [PTxt('p', LProvider), PTxt('k', LKey)]);
        try
          if LRows.Count = 0 then
            raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('Campo desconhecido: %s.'), [Copy(LKey, 1, 60)]));
          LKind := VarText(LRows[0]['kind']);
          LSecret := IsTrue(VarText(LRows[0]['secret']));
          LOnly := VarText(LRows[0]['only_env']);
        finally
          LRows.Free;
        end;
        if (LOnly <> '') and (LOnly <> LEnv) then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s s\u00F3 existe em %s.'), [LKey, LOnly]));
        if LPair.JsonValue is TJSONNull then
          Continue;
        if not (LPair.JsonValue is TJSONString) then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s precisa ser um texto.'), [LKey]));
        LText := Trim(TJSONString(LPair.JsonValue).Value);
        if Length(LText) > 600 then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s aceita no m\u00E1ximo 600 caracteres.'), [LKey]));
        if (LText <> '') and LSecret and (IntegrationSecretKey = '') then
          raise EAdminHttp.Create(503, 'CONFIG-NO-KEY', Pt('O servidor n\u00E3o tem a chave de cifra (ADMIN_TOKEN_KEY) e por isso n\u00E3o pode guardar segredos.'));
        if (LText <> '') and (LKind = 'url') and not TRegEx.IsMatch(LText, '^https?://[^\s]+$') then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s precisa ser um endere\u00E7o que comece com http:// ou https://.'), [LKey]));
        { money chega em centavos: quem digita em reais e a tela }
        if (LText <> '') and ((LKind = 'number') or (LKind = 'money')) and not TRegEx.IsMatch(LText, '^\d{1,12}$') then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s precisa ser um n\u00FAmero inteiro.'), [LKey]));
        if (LText <> '') and (LKind = 'email') and not IsValidEmail(LText) then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s precisa ser um e-mail v\u00E1lido.'), [LKey]));
        if (LText <> '') and (LKind = 'bool') and (LText <> 'sim') and (LText <> 'nao') then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s precisa ser sim ou nao.'), [LKey]));
        if (LText <> '') and (not LSecret) and TRegEx.IsMatch(LText, '[\x00-\x1F]') then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Format(Pt('%s tem caracteres de controle.'), [LKey]));
        if (LText <> '') and (LKey = 'smtp_host') and
          (not TRegEx.IsMatch(LText, '^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$')) then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Pt('Informe s\u00F3 o nome do servidor de envio, por exemplo smtp.hostinger.com.'));
        if (LText <> '') and (LKey = 'smtp_port') and not TRegEx.IsMatch(LText, '^(25|465|587|2525)$') then
          raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Pt('A porta de envio \u00E9 465, 587, 25 ou 2525.'));
      end;
      // o Access Token do Mercado Pago: confere de quem e antes de gravar (e ultimo: so chama o Mercado Pago se o resto passou)
      LMpChecked := False;
      if (LProvider = 'mercadopago') and (LValues.GetValue('access_token') is TJSONString) and
        (Trim(TJSONString(LValues.GetValue('access_token')).Value) <> '') then
      begin
        CheckMpToken(LEnv, Trim(TJSONString(LValues.GetValue('access_token')).Value), LAcc);
        LMpChecked := True;
      end;
      IntegrationAdoptLegacy(LProvider, LUser.Username);
      for LPair in LValues do
      begin
        LKey := LPair.JsonString.Value;
        LRows := GDb.Query('SELECT secret FROM integration_fields WHERE provider = :p AND key = :k', [PTxt('p', LProvider), PTxt('k', LKey)]);
        try
          LSecret := IsTrue(VarText(LRows[0]['secret']));
        finally
          LRows.Free;
        end;
        if LPair.JsonValue is TJSONNull then
          IntegrationSetValue(LProvider, LEnv, LKey, '', True, LUser.Username)
        else
        begin
          LText := Trim(TJSONString(LPair.JsonValue).Value);
          if LText = '' then
          begin
            if LSecret then
              Continue;     { segredo vazio = nao muda }
            IntegrationSetValue(LProvider, LEnv, LKey, '', True, LUser.Username);
          end
          else
            IntegrationSetValue(LProvider, LEnv, LKey, LText, False, LUser.Username);
        end;
        LChanged.Add(LKey);
      end;
      // homologacao: o vendedor de teste e a conta dona do token; o Tramo preenche, o operador nao precisa digitar
      if LMpChecked and (LEnv = ENV_HML) then
      begin
        IntegrationSetValue(LProvider, LEnv, 'test_seller_user', LAcc.Nickname, LAcc.Nickname = '', LUser.Username);
        IntegrationSetValue(LProvider, LEnv, 'test_seller_id', LAcc.Id, False, LUser.Username);
        if IsValidEmail(LAcc.Email) then
          IntegrationSetValue(LProvider, LEnv, 'test_seller_email', LowerCase(LAcc.Email), False, LUser.Username);
        if Length(LAcc.Id) >= 6 then
          IntegrationSetValue(LProvider, LEnv, 'test_seller_code', Copy(LAcc.Id, Length(LAcc.Id) - 5, 6), False, LUser.Username);
        LChanged.Add('test_seller_user');
        LChanged.Add('test_seller_id');
      end;
      { so os NOMES dos campos vao para a auditoria, nunca os valores }
      AuditAdd(nil, LUser.Username, 'integration.values', 'integration', LProvider + ':' + LEnv, ClientIp,
        '{"fields":' + LChanged.ToJSON + '}');
      RenderOk(ProviderJson(LProvider));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LChanged.Free;
    LBody.Free;
  end;
end;

procedure TAdminIntegrationsController.RevealValue;
var
  LUser: TAdminUser;
  LProvider, LEnv, LKey: string;
  LRows: TFwkRowSet;
  LOk: Boolean;
  LData: TJSONObject;
begin
  try
    LUser := Authenticate;
    LProvider := ProviderOf(Context);
    LEnv := EnvOf(Context.Request.Params['env']);
    LKey := Trim(Context.Request.Params['key']);
    LRows := GDb.Query('SELECT 1 FROM integration_fields WHERE provider = :p AND key = :k AND revealable AND secret ' +
      'AND only_env = :e', [PTxt('p', LProvider), PTxt('k', LKey), PTxt('e', LEnv)]);
    try
      LOk := LRows.Count > 0;
    finally
      LRows.Free;
    end;
    if not LOk then
      raise EAdminHttp.Create(403, 'FIELD-NOT-REVEALABLE', Pt('Este campo n\u00E3o pode ser mostrado.'));
    LData := TJSONObject.Create;
    LData.AddPair('key', LKey);
    LData.AddPair('value', IntegrationStored(LProvider, LEnv, LKey));
    // so o NOME do campo vai para a auditoria
    AuditAdd(nil, LUser.Username, 'integration.reveal', 'integration', LProvider + ':' + LEnv, ClientIp,
      '{"field":' + JsonQuote(LKey) + '}');
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminIntegrationsController.PutEnvironment;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LProvider, LEnv, LMissing: string;
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LAcc: TMpAccount;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LProvider := ProviderOf(Context);
      LBody := ReadBody;
      LEnv := LowerCase(Trim(JStr(LBody, 'environment')));
      if (LEnv <> ENV_SIM) and (LEnv <> ENV_HML) and (LEnv <> ENV_PRD) then
        raise EAdminHttp.Create(422, 'VAL-INTEGRATION', Pt('O ambiente precisa ser simulado, homologacao ou producao.'));
      if (LEnv = ENV_SIM) and not SimulationAvailable then
        raise EAdminHttp.Create(422, 'ENV-NOT-ALLOWED', Pt('O ambiente simulado n\u00E3o existe em produ\u00E7\u00E3o.'));
      if (LEnv = ENV_PRD) and not IntegrationProductionAllowed then
        raise EAdminHttp.Create(422, 'ENV-NOT-ALLOWED', Pt('Este servidor n\u00E3o \u00E9 o de produ\u00E7\u00E3o, e por isso n\u00E3o ' +
          'usa credenciais de produ\u00E7\u00E3o. Use simulado ou homologa\u00E7\u00E3o; a produ\u00E7\u00E3o se liga no painel do servidor de produ\u00E7\u00E3o.'));
      if (LEnv = ENV_PRD) and not ((JVal(LBody, 'confirm_production') is TJSONBool) and TJSONBool(JVal(LBody, 'confirm_production')).AsBoolean) then
        raise EAdminHttp.Create(422, 'CONFIRM-REQUIRED', Pt('Produ\u00E7\u00E3o precisa de confirma\u00E7\u00E3o (confirm_production: true).'));
      if LProvider = 'email' then
        raise EAdminHttp.Create(422, 'ENV-AUTOMATIC', Pt('O e-mail n\u00E3o tem ambiente para escolher: o servidor decide.'));
      IntegrationAdoptLegacy(LProvider, LUser.Username);
      if LEnv <> ENV_SIM then
      begin
        LMissing := '';
        LRows := GDb.Query('SELECT key, label, default_value FROM integration_fields WHERE provider = :p AND required ORDER BY sort',
          [PTxt('p', LProvider)]);
        try
          for LRow in LRows do
            if (Trim(IntegrationStored(LProvider, LEnv, VarText(LRow['key']))) = '') and (VarText(LRow['default_value']) = '') then
            begin
              if LMissing <> '' then
                LMissing := LMissing + ', ';
              LMissing := LMissing + VarText(LRow['label']);
            end;
        finally
          LRows.Free;
        end;
        if LMissing <> '' then
          raise EAdminHttp.Create(422, 'CONFIG-INCOMPLETE', Format(Pt('Faltam campos obrigat\u00F3rios em %s: %s.'), [LEnv, LMissing]));
        // o token gravado precisa ser do tipo certo para o ambiente (ex.: o que veio do .env pode ser de conta real)
        if LProvider = 'mercadopago' then
          CheckMpToken(LEnv, Trim(IntegrationStored(LProvider, LEnv, 'access_token')), LAcc);
      end;
      IntegrationSetEnv(LProvider, LEnv, LUser.Username);
      AuditAdd(nil, LUser.Username, 'integration.environment', 'integration', LProvider, ClientIp, '{"environment":' + JsonQuote(LEnv) + '}');
      RenderOk(ProviderJson(LProvider));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminIntegrationsController.PreviewNfse;
var
  LRow: TFwkRow;
  LReq: TTaxRequest;
  LData, LBody: TJSONObject;
  LSource, LMax, LEnv: string;
  LComp: TDateTime;
begin
  try
    Authenticate;
    LSource := 'sample';
    LReq.Reference := '00000000-0000-0000-0000-000000000000';
    LReq.CustomerName := 'Est' + #$00FA + 'dio Exemplo Arquitetura Ltda';
    LReq.Document := '11222333000181';
    LReq.Email := 'financeiro@exemplo.com.br';
    LReq.AmountCents := 8900;
    LReq.Competence := Date;
    LReq.Description := 'Assinatura Tramo';
    LReq.Street := 'Rua Exemplo';
    LReq.Number := '100';
    LReq.Complement := '';
    LReq.District := 'Centro';
    LReq.City := 'S' + #$00E3 + 'o Paulo';
    LReq.State := 'SP';
    LReq.Zip := '01000000';
    LReq.Phone := '11999990000';
    if GDb.QueryOne('SELECT t.reference, t.amount_cents, CAST(t.competence AS text) AS competence, c.name, c.document, c.owner_email, ' +
      'c.phone, COALESCE(c.address ->> ''street'', '''') AS street, COALESCE(c.address ->> ''number'', '''') AS num, ' +
      'COALESCE(c.address ->> ''complement'', '''') AS compl, COALESCE(c.address ->> ''district'', '''') AS district, ' +
      'COALESCE(c.address ->> ''city'', '''') AS city, COALESCE(c.address ->> ''state'', '''') AS uf, ' +
      'COALESCE(c.address ->> ''zip'', '''') AS zip FROM tax_invoices t JOIN customers c ON c.id = t.customer_id ORDER BY t.id DESC LIMIT 1',
      nil, LRow) then
      try
        LSource := 'tax_invoice';
        LReq.Reference := VarText(LRow['reference']);
        LReq.AmountCents := Int64(LRow['amount_cents']);
        if ParseIsoDate(VarText(LRow['competence']), LComp) then
          LReq.Competence := LComp;
        LReq.CustomerName := VarText(LRow['name']);
        LReq.Document := VarText(LRow['document']);
        LReq.Email := VarText(LRow['owner_email']);
        LReq.Phone := VarText(LRow['phone']);
        LReq.Street := VarText(LRow['street']);
        LReq.Number := VarText(LRow['num']);
        LReq.Complement := VarText(LRow['compl']);
        LReq.District := VarText(LRow['district']);
        LReq.City := VarText(LRow['city']);
        LReq.State := VarText(LRow['uf']);
        LReq.Zip := VarText(LRow['zip']);
      finally
        LRow.Free;
      end;
    LEnv := IntegrationEnv('nfse');
    LMax := IntegrationValue('nfse', 'max_cents');
    if (LMax = '') and (LEnv = ENV_HML) then
      LMax := '500';
    LBody := BlingNfseBody(LReq);
    LData := TJSONObject.Create;
    LData.AddPair('source', LSource);
    LData.AddPair('reference', LReq.Reference);
    LData.AddPair('environment', LEnv);
    LData.AddPair('max_cents', LMax);
    LData.AddPair('amount_cents', TJSONNumber.Create(LReq.AmountCents));
    LData.AddPair('blocked', TJSONBool.Create((LMax <> '') and (LReq.AmountCents > StrToInt64Def(LMax, 0))));
    LData.AddPair('body', LBody);
    RenderOk(LData);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

function Reply(const AOk: Integer; const AMessage: string): TJSONObject; forward;

{ Confere servidor, usuario e senha no servico de envio (/v1/verify), sem enviar e-mail nenhum. }
function EmailCheck: TJSONObject;
var
  LClient: THttpClient;
  LBody: TJSONObject;
  LStream: TStringStream;
  LResp: IHTTPResponse;
  LJson, LError: TJSONValue;
  LCode, LUrl: string;
begin
  if not EmailReady then
    Exit(Reply(0, Pt('Informe o e-mail que envia e a senha dele.')));
  LUrl := IntegrationValue('email', 'sendmail_url');
  LClient := THttpClient.Create;
  LBody := TJSONObject.Create;
  LStream := nil;
  try
    LBody.AddPair('smtp', IntegrationValue('email', 'smtp_url'));
    LStream := TStringStream.Create(LBody.ToJSON, TEncoding.UTF8);
    LClient.ConnectionTimeout := 5000;
    LClient.ResponseTimeout := 30000;
    try
      LResp := LClient.Post(LUrl + '/v1/verify', LStream, nil,
        [TNetHeader.Create('X-Api-Key', IntegrationValue('email', 'sendmail_api_key')),
         TNetHeader.Create('Content-Type', 'application/json')]);
    except
      on E: Exception do
        Exit(Reply(0, Pt('N\u00E3o consegui falar com o servi\u00E7o de e-mail deste servidor.')));
    end;
    if LResp.StatusCode = 200 then
    begin
      if EmailMode = EMAIL_MAILPIT then
        Exit(Reply(1, Pt('A caixa de testes respondeu. Os e-mails ficam nela e n\u00E3o chegam a ningu\u00E9m.')));
      Exit(Reply(1, Pt('Servidor, e-mail e senha conferidos.')));
    end;
    { so o codigo do erro: a resposta pode citar o servidor e o usuario }
    LCode := '';
    LJson := TJSONObject.ParseJSONValue(LResp.ContentAsString(TEncoding.UTF8));
    try
      if LJson is TJSONObject then
      begin
        LError := TJSONObject(LJson).GetValue('error');
        if (LError is TJSONObject) and (TJSONObject(LError).GetValue('code') <> nil) then
          LCode := TJSONObject(LError).GetValue('code').Value;
      end;
    finally
      LJson.Free;
    end;
    if LCode = 'SMTP_AUTH' then
      Exit(Reply(0, Pt('O servidor de e-mail recusou o e-mail ou a senha.')));
    if (LCode = 'SMTP_DNS') or (LCode = 'SMTP_CONNECT') or (LCode = 'SMTP_TIMEOUT') or (LCode = 'SMTP_TLS') then
      Exit(Reply(0, Pt('N\u00E3o consegui conectar. Confira o servidor de envio e a porta.')));
    Result := Reply(0, Format(Pt('A conex\u00E3o n\u00E3o foi aceita (HTTP %d %s).'), [LResp.StatusCode, Copy(LCode, 1, 40)]));
  finally
    LStream.Free;
    LBody.Free;
    LClient.Free;
  end;
end;

function Reply(const AOk: Integer; const AMessage: string): TJSONObject;
begin
  Result := TJSONObject.Create;
  if AOk = 1 then
    Result.AddPair('ok', TJSONBool.Create(True))
  else if AOk = 0 then
    Result.AddPair('ok', TJSONBool.Create(False))
  else
    Result.AddPair('ok', TJSONNull.Create);
  Result.AddPair('message', AMessage);
end;

procedure TAdminIntegrationsController.TestIntegration;
var
  LProvider, LEnv, LToken, LUrl, LBody, LKind: string;
  LAcc: TMpAccount;
  LClient: THttpClient;
  LResp: IHTTPResponse;
  LJson: TJSONValue;
  LData: TJSONObject;
begin
  try
    Authenticate;
    LProvider := ProviderOf(Context);
    LEnv := IntegrationEnv(LProvider);
    if LEnv = ENV_SIM then
    begin
      RenderOk(Reply(-1, Pt('Ambiente simulado: n\u00E3o h\u00E1 provedor de verdade para conferir.')));
      Exit;
    end;
    if LProvider = 'mercadopago' then
    begin
      LToken := IntegrationValue('mercadopago', 'access_token');
      if LToken = '' then
        raise EAdminHttp.Create(422, 'CONFIG-INCOMPLETE', Pt('Falta o Access Token deste ambiente.'));
      // a mesma conferencia da gravacao: o tipo do token tem que servir para o ambiente em uso
      try
        CheckMpToken(LEnv, LToken, LAcc);
      except
        on E: EAdminHttp do
        begin
          RenderOk(Reply(0, E.Message));
          Exit;
        end;
      end;
      if LAcc.IsTest then
        LKind := Pt('Usu\u00E1rio de teste do Mercado Pago (vendedor de teste): n\u00E3o move dinheiro; pague com o comprador de teste')
      else
        LKind := Pt('Conta real com credencial de produ\u00E7\u00E3o: os pagamentos s\u00E3o de verdade');
      RenderOk(Reply(1, Format(Pt('Credencial aceita. Conta %s (n\u00FAmero %s). %s.'), [LAcc.Nickname, LAcc.Id, LKind])));
      Exit;
    end;
    if LProvider = 'email' then
    begin
      RenderOk(EmailCheck);
      Exit;
    end;
    if LProvider = 'bling' then
    begin
      LData := BlingStatusJson;
      try
        if TJSONBool(JVal(LData, 'connected')).AsBoolean then
          RenderOk(Reply(1, Pt('O Bling est\u00E1 conectado.')))
        else
          RenderOk(Reply(0, Pt('O Bling ainda n\u00E3o est\u00E1 conectado: use Conectar ao Bling.')));
      finally
        LData.Free;
      end;
      Exit;
    end;
    RenderOk(Reply(-1, Pt('Esta integra\u00E7\u00E3o s\u00F3 \u00E9 conferida na primeira nota.')));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
