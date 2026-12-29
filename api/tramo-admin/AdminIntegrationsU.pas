unit AdminIntegrationsU;

// Configuracao das integracoes pelo painel: para cada integracao (Mercado Pago, Bling, nota fiscal de servico, e-mail) UM
// ambiente em uso (simulado, homologacao ou producao) e as credenciais de cada ambiente, guardadas separadas
// (tabelas integration_*, migration 009). Segredos ficam cifrados (pgcrypto, mesma chave dos tokens do Bling).
//
// Regra de leitura (IntegrationValue):
//   - integracao SEM linha em integration_env = modo antigo: vale o que o servidor tem em GCfg (as variaveis do .env);
//   - ambiente "simulado": tambem GCfg (o simulador do Mercado Pago, por exemplo, assina os proprios avisos com o segredo do servidor);
//   - homologacao ou producao: SO o que foi salvo para aquele ambiente (ou o padrao do campo). Nunca cai no .env: assim a
//     credencial de homologacao jamais e usada por engano em producao.
// Uma copia em memoria (3 segundos) evita ir ao banco a cada chamada; salvar invalida na hora.

interface

const
  ENV_SIM = 'simulado';
  ENV_HML = 'homologacao';
  ENV_PRD = 'producao';

  { O e-mail nao tem ambiente para escolher: o servidor decide. }
  EMAIL_MAILPIT = 'mailpit';      // fora da producao, com MAIL_SMTP apontando para a caixa de testes
  EMAIL_PRODUCAO = 'producao';    // servidor de producao
  EMAIL_SIMULADO = 'simulado';    // desenvolvimento e baterias: nada sai

function EmailMode: string;
{ A conta de envio que o servidor ja tem no .env (usuario@servidor, sem a senha); '' se nao tem ou se e a caixa de testes. }
function EmailServerAccount: string;
{ Da para enviar agora? }
function EmailReady: Boolean;

{ As credenciais de producao so valem no servidor de producao (app.environment = prd). }
function IntegrationProductionAllowed: Boolean;
{ Esta gravado (ou veio do .env) 'producao', mas este servidor nao e o de producao: a integracao fica no simulado. }
function IntegrationProductionBlocked(const AProvider: string): Boolean;
{ O ambiente em uso da integracao ('simulado', 'homologacao' ou 'producao'). Fora do servidor de producao nunca devolve
  'producao', nem com ela gravada no banco (ex.: backup da producao restaurado na homologacao). }
function IntegrationEnv(const AProvider: string): string;
{ A integracao fala com o provedor de verdade (homologacao ou producao)? }
function IntegrationIsReal(const AProvider: string): Boolean;
{ A integracao ainda segue o jeito antigo (variaveis do servidor), sem linha propria? }
function IntegrationLegacy(const AProvider: string): Boolean;
{ O valor do campo no ambiente em uso (ver a regra acima). }
function IntegrationValue(const AProvider, AKey: string): string;
{ O que foi SALVO para um ambiente (sem padrao e sem .env); '' se nada. Segredos ja decifrados: so para uso interno. }
function IntegrationStored(const AProvider, AEnv, AKey: string): string;
{ O valor padrao de um campo ('' se nao tem). }
function IntegrationDefault(const AProvider, AKey: string): string;
{ A chave que cifra os segredos; vazia = o servidor nao tem (nao da para guardar segredo). }
function IntegrationSecretKey: string;

{ O ambiente que a integracao teria pelo jeito antigo (variaveis do servidor). }
function IntegrationLegacyEnv(const AProvider: string): string;
{ Na primeira gravacao pelo painel: copia o que o servidor tem em GCfg para a linha propria, no ambiente que ja estava valendo. }
procedure IntegrationAdoptLegacy(const AProvider, AUser: string);
{ Grava um campo de um ambiente. AClear = apagar. Segredo vai cifrado. }
procedure IntegrationSetValue(const AProvider, AEnv, AKey, AValue: string; const AClear: Boolean; const AUser: string);
procedure IntegrationSetEnv(const AProvider, AEnv, AUser: string);
procedure IntegrationInvalidate;

implementation

uses
  System.SysUtils,
  System.Classes,
  System.SyncObjs,
  System.Diagnostics,
  System.RegularExpressions,
  System.Generics.Collections,
  Fwk.Database,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminUtilU;

type
  TFieldDef = record
    Secret: Boolean;
    DefaultValue: string;
    LegacyCfg: string;
  end;

var
  GLock: TCriticalSection;
  GLoadedAt: UInt64;
  GReady: Boolean;
  GEnvs: TDictionary<string, string>;
  GVals: TDictionary<string, string>;
  GDefs: TDictionary<string, TFieldDef>;

{ Milissegundos de um relogio que so anda para a frente (serve no Windows e no Linux). }
function NowMs: UInt64;
begin
  Result := UInt64(TStopwatch.GetTimeStamp) * 1000 div UInt64(TStopwatch.Frequency);
end;

function IntegrationSecretKey: string;
begin
  Result := Trim(GCfg.Get('bling.token_key', ''));
end;

procedure IntegrationInvalidate;
begin
  GLock.Enter;
  try
    GReady := False;
  finally
    GLock.Leave;
  end;
end;

procedure Reload;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LDef: TFieldDef;
  LKey: string;
begin
  GEnvs.Clear;
  GVals.Clear;
  GDefs.Clear;
  LRows := GDb.Query('SELECT provider, key, secret, default_value, legacy_cfg FROM integration_fields', nil);
  try
    for LRow in LRows do
    begin
      LDef.Secret := SameText(VarText(LRow['secret']), 'true') or SameText(VarText(LRow['secret']), 't');
      LDef.DefaultValue := VarText(LRow['default_value']);
      LDef.LegacyCfg := VarText(LRow['legacy_cfg']);
      GDefs.AddOrSetValue(VarText(LRow['provider']) + '|' + VarText(LRow['key']), LDef);
    end;
  finally
    LRows.Free;
  end;
  LRows := GDb.Query('SELECT provider, environment FROM integration_env', nil);
  try
    for LRow in LRows do
      GEnvs.AddOrSetValue(VarText(LRow['provider']), VarText(LRow['environment']));
  finally
    LRows.Free;
  end;
  try
    LRows := GDb.Query('SELECT provider, environment, key, CASE WHEN secret_enc IS NOT NULL AND CAST(:k AS text) <> '''' ' +
      'THEN pgp_sym_decrypt(secret_enc, CAST(:k2 AS text)) ELSE value END AS val FROM integration_values',
      [PTxt('k', IntegrationSecretKey), PTxt('k2', IntegrationSecretKey)]);
  except
    { chave trocada: os segredos nao abrem; os campos comuns continuam valendo }
    LRows := GDb.Query('SELECT provider, environment, key, value AS val FROM integration_values WHERE secret_enc IS NULL', nil);
  end;
  try
    for LRow in LRows do
    begin
      LKey := VarText(LRow['provider']) + '|' + VarText(LRow['environment']) + '|' + VarText(LRow['key']);
      GVals.AddOrSetValue(LKey, VarText(LRow['val']));
    end;
  finally
    LRows.Free;
  end;
end;

procedure EnsureLoaded;
begin
  GLock.Enter;
  try
    if (not GReady) or (NowMs - GLoadedAt > 3000) then
    begin
      Reload;
      GReady := True;
      GLoadedAt := NowMs;
    end;
  finally
    GLock.Leave;
  end;
end;

function ServerSmtp: string;
begin
  Result := Trim(GCfg.Get('mail.smtp', ''));
end;

function IsMailpit(const ASmtp: string): Boolean;
begin
  Result := TRegEx.IsMatch(ASmtp, '^smtps?://(?:[^@/]*@)?mailpit(?::[0-9]+)?(?:[/?].*)?$', [roIgnoreCase]);
end;

function EmailMode: string;
begin
  if IsProductionEnv then
    Result := EMAIL_PRODUCAO
  else if IsMailpit(ServerSmtp) then
    Result := EMAIL_MAILPIT
  else
    Result := EMAIL_SIMULADO;
end;

function EmailServerAccount: string;
var
  LMatch: TMatch;
begin
  Result := '';
  if IsMailpit(ServerSmtp) then
    Exit;
  LMatch := TRegEx.Match(ServerSmtp, '^smtps?://([^:/]+):.*@([^@:/?]+)', [roIgnoreCase]);
  if LMatch.Success then
    Result := StringReplace(LMatch.Groups[1].Value, '%40', '@', [rfReplaceAll]) + ' em ' + LMatch.Groups[2].Value;
end;

{ Usuario e senha numa URL: tudo o que nao e letra, numero ou -._~ vira %XX (UTF-8). }
function UrlPart(const AText: string): string;
var
  LByte: Byte;
begin
  Result := '';
  for LByte in TEncoding.UTF8.GetBytes(AText) do
    if CharInSet(Char(LByte), ['A'..'Z', 'a'..'z', '0'..'9', '-', '.', '_', '~']) then
      Result := Result + Char(LByte)
    else
      Result := Result + '%' + IntToHex(LByte, 2);
end;

{ Os dados do e-mail que o sistema usa. O que o painel guarda vale na producao; sem isso, vale o que o servidor tem. }
function EmailValue(const AKey: string): string;
var
  LMode, LUser, LPassword, LHost, LPort, LScheme: string;
  LPanel: Boolean;
begin
  if AKey = 'sendmail_url' then
  begin
    Result := Trim(GCfg.Get('mail.url', ''));
    if Result = '' then
      Result := 'http://sendmail:8025';
    Exit;
  end;
  if AKey = 'sendmail_api_key' then
    Exit(Trim(GCfg.Get('mail.api_key', '')));
  Result := '';
  LMode := EmailMode;
  if LMode = EMAIL_SIMULADO then
    Exit;
  LUser := Trim(IntegrationStored('email', ENV_PRD, 'smtp_user'));
  LPanel := (LMode = EMAIL_PRODUCAO) and (LUser <> '');
  if AKey = 'smtp_url' then
  begin
    if not LPanel then
    begin
      // na producao a caixa de testes nunca vale: o e-mail sumiria sem ninguem perceber
      if (LMode <> EMAIL_PRODUCAO) or not IsMailpit(ServerSmtp) then
        Result := ServerSmtp;
      Exit;
    end;
    LPassword := IntegrationStored('email', ENV_PRD, 'smtp_password');
    if LPassword = '' then
      Exit;
    LHost := Trim(IntegrationStored('email', ENV_PRD, 'smtp_host'));
    if LHost = '' then
      LHost := IntegrationDefault('email', 'smtp_host');
    LPort := Trim(IntegrationStored('email', ENV_PRD, 'smtp_port'));
    if LPort = '' then
      LPort := IntegrationDefault('email', 'smtp_port');
    if LPort = '465' then
      LScheme := 'smtps'
    else
      LScheme := 'smtp';
    Result := LScheme + '://' + UrlPart(LUser) + ':' + UrlPart(LPassword) + '@' + LHost + ':' + LPort;
  end
  else if AKey = 'from_address' then
  begin
    if not LPanel then
      Exit(Trim(GCfg.Get('mail.from', '')));
    Result := Trim(IntegrationStored('email', ENV_PRD, 'from_address'));
    if Result = '' then
      Result := 'Tramo <' + LUser + '>';
  end;
end;

function EmailReady: Boolean;
begin
  Result := (EmailMode <> EMAIL_SIMULADO) and (EmailValue('sendmail_api_key') <> '') and (EmailValue('smtp_url') <> '') and
    (EmailValue('from_address') <> '');
end;

function IntegrationLegacyEnv(const AProvider: string): string;
begin
  Result := ENV_SIM;
  if AProvider = 'mercadopago' then
  begin
    if LowerCase(Trim(GCfg.Get('mercadopago.mode', 'sim'))) = 'real' then
    begin
      if Pos('TEST-', Trim(GCfg.Get('mercadopago.access_token', ''))) = 1 then
        Result := ENV_HML
      else
        Result := ENV_PRD;
    end;
  end
  else if AProvider = 'bling' then
  begin
    if LowerCase(Trim(GCfg.Get('bling.lookup', 'sim'))) = 'real' then
      Result := ENV_HML;
  end;
end;

function IntegrationLegacy(const AProvider: string): Boolean;
begin
  if AProvider = 'email' then
    Exit(False);
  EnsureLoaded;
  GLock.Enter;
  try
    Result := not GEnvs.ContainsKey(AProvider);
  finally
    GLock.Leave;
  end;
end;

function ChosenEnv(const AProvider: string): string;
begin
  if AProvider = 'email' then
  begin
    if EmailMode = EMAIL_PRODUCAO then
      Exit(ENV_PRD);
    if EmailMode = EMAIL_MAILPIT then
      Exit(ENV_HML);
    Exit(ENV_SIM);
  end;
  EnsureLoaded;
  GLock.Enter;
  try
    if not GEnvs.TryGetValue(AProvider, Result) then
      Result := '';
  finally
    GLock.Leave;
  end;
  if Result = '' then
    Result := IntegrationLegacyEnv(AProvider);
end;

function IntegrationProductionAllowed: Boolean;
begin
  Result := IsProductionEnv;
end;

function IntegrationProductionBlocked(const AProvider: string): Boolean;
begin
  Result := (not IntegrationProductionAllowed) and (ChosenEnv(AProvider) = ENV_PRD);
end;

function IntegrationEnv(const AProvider: string): string;
begin
  Result := ChosenEnv(AProvider);
  if (Result = ENV_PRD) and not IntegrationProductionAllowed then
    Result := ENV_SIM;
end;

function IntegrationIsReal(const AProvider: string): Boolean;
begin
  Result := IntegrationEnv(AProvider) <> ENV_SIM;
end;

function IntegrationStored(const AProvider, AEnv, AKey: string): string;
begin
  EnsureLoaded;
  GLock.Enter;
  try
    if not GVals.TryGetValue(AProvider + '|' + AEnv + '|' + AKey, Result) then
      Result := '';
  finally
    GLock.Leave;
  end;
end;

function FindDef(const AProvider, AKey: string; out ADef: TFieldDef): Boolean;
begin
  EnsureLoaded;
  GLock.Enter;
  try
    Result := GDefs.TryGetValue(AProvider + '|' + AKey, ADef);
  finally
    GLock.Leave;
  end;
  if not Result then
  begin
    ADef.Secret := False;
    ADef.DefaultValue := '';
    ADef.LegacyCfg := '';
  end;
end;

function IntegrationDefault(const AProvider, AKey: string): string;
var
  LDef: TFieldDef;
begin
  FindDef(AProvider, AKey, LDef);
  Result := LDef.DefaultValue;
end;

function IntegrationValue(const AProvider, AKey: string): string;
var
  LDef: TFieldDef;
  LEnv: string;
begin
  if AProvider = 'email' then
    Exit(EmailValue(AKey));
  FindDef(AProvider, AKey, LDef);
  LEnv := IntegrationEnv(AProvider);
  if (LEnv = ENV_SIM) or IntegrationLegacy(AProvider) then
  begin
    Result := '';
    if LDef.LegacyCfg <> '' then
      Result := Trim(GCfg.Get(LDef.LegacyCfg, ''));
    if (Result = '') and (LEnv <> ENV_SIM) then
      Result := LDef.DefaultValue;
    Exit;
  end;
  Result := Trim(IntegrationStored(AProvider, LEnv, AKey));
  if Result = '' then
    Result := LDef.DefaultValue;
end;

procedure IntegrationSetEnv(const AProvider, AEnv, AUser: string);
begin
  GDb.Execute('INSERT INTO integration_env (provider, environment, updated_at, updated_by) VALUES (:p, :e, now(), :u) ' +
    'ON CONFLICT (provider) DO UPDATE SET environment = EXCLUDED.environment, updated_at = now(), updated_by = EXCLUDED.updated_by',
    [PTxt('p', AProvider), PTxt('e', AEnv), PTxt('u', Copy(AUser, 1, 80))]);
  IntegrationInvalidate;
end;

procedure IntegrationSetValue(const AProvider, AEnv, AKey, AValue: string; const AClear: Boolean; const AUser: string);
var
  LDef: TFieldDef;
begin
  FindDef(AProvider, AKey, LDef);
  if AClear then
  begin
    GDb.Execute('DELETE FROM integration_values WHERE provider = :p AND environment = :e AND key = :k',
      [PTxt('p', AProvider), PTxt('e', AEnv), PTxt('k', AKey)]);
    IntegrationInvalidate;
    Exit;
  end;
  if LDef.Secret then
  begin
    if IntegrationSecretKey = '' then
      raise EAdminHttp.Create(503, 'CONFIG-NO-KEY',
        Pt('O servidor n\u00E3o tem a chave de cifra (ADMIN_TOKEN_KEY) e por isso n\u00E3o pode guardar segredos.'));
    GDb.Execute('INSERT INTO integration_values (provider, environment, key, value, secret_enc, updated_at, updated_by) ' +
      'VALUES (:p, :e, :k, '''', pgp_sym_encrypt(CAST(:v AS text), CAST(:kk AS text)), now(), :u) ' +
      'ON CONFLICT (provider, environment, key) DO UPDATE SET value = '''', secret_enc = EXCLUDED.secret_enc, ' +
      'updated_at = now(), updated_by = EXCLUDED.updated_by',
      [PTxt('p', AProvider), PTxt('e', AEnv), PTxt('k', AKey), PTxt('v', AValue), PTxt('kk', IntegrationSecretKey),
       PTxt('u', Copy(AUser, 1, 80))]);
  end
  else
    GDb.Execute('INSERT INTO integration_values (provider, environment, key, value, secret_enc, updated_at, updated_by) ' +
      'VALUES (:p, :e, :k, :v, NULL, now(), :u) ' +
      'ON CONFLICT (provider, environment, key) DO UPDATE SET value = EXCLUDED.value, secret_enc = NULL, ' +
      'updated_at = now(), updated_by = EXCLUDED.updated_by',
      [PTxt('p', AProvider), PTxt('e', AEnv), PTxt('k', AKey), PTxt('v', AValue), PTxt('u', Copy(AUser, 1, 80))]);
  IntegrationInvalidate;
end;

procedure IntegrationAdoptLegacy(const AProvider, AUser: string);
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LEnv, LCfg, LValue: string;
begin
  if not IntegrationLegacy(AProvider) then
    Exit;
  LEnv := IntegrationLegacyEnv(AProvider);
  IntegrationSetEnv(AProvider, LEnv, AUser);
  if LEnv = ENV_SIM then
    Exit;
  LRows := GDb.Query('SELECT key, legacy_cfg FROM integration_fields WHERE provider = :p AND legacy_cfg <> ''''',
    [PTxt('p', AProvider)]);
  try
    for LRow in LRows do
    begin
      LCfg := VarText(LRow['legacy_cfg']);
      LValue := Trim(GCfg.Get(LCfg, ''));
      if (LValue <> '') and (IntegrationStored(AProvider, LEnv, VarText(LRow['key'])) = '') then
        IntegrationSetValue(AProvider, LEnv, VarText(LRow['key']), LValue, False, AUser);
    end;
  finally
    LRows.Free;
  end;
end;

initialization
  GLock := TCriticalSection.Create;
  GEnvs := TDictionary<string, string>.Create;
  GVals := TDictionary<string, string>.Create;
  GDefs := TDictionary<string, TFieldDef>.Create;

finalization
  GDefs.Free;
  GVals.Free;
  GEnvs.Free;
  GLock.Free;

end.
