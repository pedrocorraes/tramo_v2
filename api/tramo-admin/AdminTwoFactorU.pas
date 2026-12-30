unit AdminTwoFactorU;

// Confirmacao em duas etapas do painel (migration 028): o codigo de 6 numeros do aplicativo autenticador (TOTP, RFC 6238:
// HMAC-SHA1, 30 segundos, 6 digitos, o que Google Authenticator, Microsoft Authenticator e Authy leem).
//
// Entrar: AdminLogin confere a senha e, para quem ligou a confirmacao, devolve um bilhete no lugar da sessao;
// LoginWithCode troca o bilhete e o codigo pela sessao. Aceita o intervalo atual, o anterior e o seguinte (relogio um
// pouco fora), e cada codigo uma vez so. 5 codigos por 15 minutos por usuario e 10 por 5 minutos por IP.
//
// Celular perdido: um dos 8 codigos de reserva (uso unico), outro usuario do painel (Usuarios) ou, no servidor,
// TramoAdmin --reset-two-factor nome.

interface

uses
  System.SysUtils,
  AdminAuthU;

type
  TCodeLoginResult = (clOk, clInvalid, clExpired, clThrottled);

{ O codigo de um intervalo, para um segredo em base32 (exposto para conferir com os exemplos da RFC). }
function TotpCode(const ASecretBase32: string; const AStep: Int64): string;

{ Segundo passo da entrada. }
function LoginWithCode(const ATicket, ACode, AIp: string; out AToken: string; out AUser: TAdminUser;
  out ARetryAfterS: Integer): TCodeLoginResult;

{ enabled, enabled_at, recovery_left, required (exigida de todos). Texto JSON. }
function TwoFactorStatusJson(const AUser: TAdminUser): string;

{ Confere a senha e gera o segredo, ainda sem ligar. 409 TWO-FACTOR-ON; 422 WRONG-PASSWORD; 503 CONFIG-NO-KEY. }
procedure BeginTwoFactor(const AUser: TAdminUser; const APassword, AIp: string; out ASecret, AUri: string);
{ O primeiro codigo certo liga a confirmacao, encerra as OUTRAS sessoes e devolve os codigos de reserva (so aqui). }
function ConfirmTwoFactor(const AUser: TAdminUser; const ACode, AIp, AKeepToken: string): TArray<string>;
{ Codigos de reserva novos; os antigos deixam de valer. }
function NewRecoveryCodes(const AUser: TAdminUser; const ACode, AIp: string): TArray<string>;
{ Desliga a propria confirmacao: senha e codigo. 422 TWO-FACTOR-POLICY se o painel exige de todos. }
procedure DisableTwoFactor(const AUser: TAdminUser; const APassword, ACode, AIp: string);

{ Outra pessoa do painel desliga a de quem perdeu o celular; derruba as sessoes. A propria nao (422 USER-SELF). }
procedure ResetPanelUserTwoFactor(const AId: Int64; const AActor: TAdminUser; const AIp: string);
{ Linha de comando. False com o motivo em AProblem. }
function ResetTwoFactorCli(const AUsername: string; out AProblem: string): Boolean;

{ Exigir de todos: required, updated_at, updated_by, users_without. So liga quem ja usa (422 TWO-FACTOR-FIRST). }
function TwoFactorPolicyJson: string;
procedure SetTwoFactorPolicy(const ARequired: Boolean; const AActor: TAdminUser; const AIp: string);

implementation

uses
  System.Hash,
  Fwk.Database,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminUtilU;

const
  B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  { sem 0/O e 1/I: o codigo de reserva e lido no papel e digitado }
  RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  RECOVERY_COUNT = 8;
  RECOVERY_LEN = 10;
  STEP_MS = 30000;
  CODE_MAX = 5;
  CODE_WINDOW_MS = 15 * 60 * 1000;
  CODE_IP_MAX = 10;
  CODE_IP_WINDOW_MS = 5 * 60 * 1000;

function HexToBytes(const AHex: string): TBytes;
var
  I: Integer;
begin
  SetLength(Result, Length(AHex) div 2);
  for I := 0 to High(Result) do
    Result[I] := StrToInt('$' + Copy(AHex, I * 2 + 1, 2));
end;

function Base32Encode(const AData: TBytes): string;
var
  LByte: Byte;
  LBuffer, LBits: Integer;
begin
  Result := '';
  LBuffer := 0;
  LBits := 0;
  for LByte in AData do
  begin
    LBuffer := ((LBuffer shl 8) or LByte) and $FFFF;
    Inc(LBits, 8);
    while LBits >= 5 do
    begin
      Dec(LBits, 5);
      Result := Result + B32[((LBuffer shr LBits) and 31) + 1];
    end;
  end;
  if LBits > 0 then
    Result := Result + B32[((LBuffer shl (5 - LBits)) and 31) + 1];
end;

function Base32Decode(const AText: string): TBytes;
var
  C: Char;
  LBuffer, LBits, LPos: Integer;
begin
  Result := nil;
  LBuffer := 0;
  LBits := 0;
  for C in AText do
  begin
    LPos := Pos(C, B32);
    if LPos = 0 then
      Continue;
    LBuffer := ((LBuffer shl 5) or (LPos - 1)) and $FFFF;
    Inc(LBits, 5);
    if LBits >= 8 then
    begin
      Dec(LBits, 8);
      Result := Result + [Byte((LBuffer shr LBits) and $FF)];
    end;
  end;
end;

function TotpCode(const ASecretBase32: string; const AStep: Int64): string;
var
  LMsg, LMac: TBytes;
  I, LOffset, LValue: Integer;
begin
  SetLength(LMsg, 8);
  for I := 0 to 7 do
    LMsg[I] := Byte((AStep shr (56 - I * 8)) and $FF);
  LMac := THashSHA1.GetHMACAsBytes(LMsg, Base32Decode(ASecretBase32));
  LOffset := LMac[High(LMac)] and $0F;
  LValue := ((LMac[LOffset] and $7F) shl 24) or (LMac[LOffset + 1] shl 16) or (LMac[LOffset + 2] shl 8) or LMac[LOffset + 3];
  Result := Format('%.6d', [LValue mod 1000000]);
end;

procedure RequireKey;
begin
  if IntegrationSecretKey = '' then
    raise EAdminHttp.Create(503, 'CONFIG-NO-KEY',
      Pt('O servidor n'#$00E3'o tem a chave de cifra (ADMIN_TOKEN_KEY) e por isso n'#$00E3'o pode guardar segredos.'));
end;

{ O segredo em claro (coluna totp_secret_enc ou totp_pending_enc); vazio se nao ha. Chave trocada: 503 com a saida. }
function ReadSecret(const AColumn: string; const AUserId: Int64): string;
begin
  RequireKey;
  try
    Result := QueryScalar('SELECT pgp_sym_decrypt(' + AColumn + ', CAST(:k AS text)) FROM admin_users ' +
      'WHERE id = CAST(:id AS bigint) AND ' + AColumn + ' IS NOT NULL', [PTxt('k', IntegrationSecretKey), PNum('id', AUserId)]);
  except
    on E: Exception do
    begin
      { 39000 e o que o pgcrypto levanta com chave errada; o resto (banco fora) segue como erro comum }
      if PgSqlState(E) <> '39000' then
        raise;
      raise EAdminHttp.Create(503, 'TWO-FACTOR-KEY',
        Pt('A chave de cifra do servidor mudou e o c'#$00F3'digo n'#$00E3'o pode ser conferido. Quem cuida do servidor resolve com --reset-two-factor.'));
    end;
  end;
end;

{ Digitos de "123 456"; vazio se nao forem 6 numeros. }
function CleanCode(const ACode: string): string;
begin
  Result := StringReplace(StringReplace(Trim(ACode), ' ', '', [rfReplaceAll]), '-', '', [rfReplaceAll]);
end;

function IsSixDigits(const ACode: string): Boolean;
var
  C: Char;
begin
  Result := Length(ACode) = 6;
  for C in ACode do
    if not CharInSet(C, ['0'..'9']) then
      Exit(False);
end;

{ O intervalo em que o codigo vale (anterior, atual ou seguinte), ou 0. }
function MatchStep(const ASecret, ACode: string): Int64;
var
  LNow: Int64;
  I: Integer;
begin
  Result := 0;
  if (ASecret = '') or not IsSixDigits(ACode) then
    Exit;
  LNow := NowUtcMs div STEP_MS;
  for I := -1 to 1 do
    if SameSecret(TotpCode(ASecret, LNow + I), ACode) then
      Result := LNow + I;
end;

function RecoveryHash(const AUserId: Int64; const ACode: string): string;
begin
  Result := HmacSha256Hex(IntegrationSecretKey, 'recovery:' + IntToStr(AUserId) + ':' + UpperCase(ACode));
end;

{ Gasta o codigo: o do aplicativo (uma vez por intervalo) ou, se AAllowRecovery, um de reserva. }
function SpendCode(const AUserId: Int64; const ACode: string; const AAllowRecovery: Boolean; out ARecovery: Boolean): Boolean;
var
  LCode: string;
  LStep: Int64;
  LRows: Integer;
begin
  Result := False;
  ARecovery := False;
  LCode := CleanCode(ACode);
  if IsSixDigits(LCode) then
  begin
    LStep := MatchStep(ReadSecret('totp_secret_enc', AUserId), LCode);
    if LStep > 0 then
    begin
      LRows := GDb.Execute('UPDATE admin_users SET totp_last_step = CAST(:s AS bigint) WHERE id = CAST(:id AS bigint) ' +
        'AND totp_last_step < CAST(:s2 AS bigint)', [PNum('s', LStep), PNum('id', AUserId), PNum('s2', LStep)]);
      Result := LRows = 1;
    end;
    Exit;
  end;
  if AAllowRecovery and (Length(LCode) = RECOVERY_LEN) then
  begin
    RequireKey;
    LRows := GDb.Execute('UPDATE admin_recovery_codes SET used_at = now() WHERE user_id = CAST(:id AS bigint) ' +
      'AND code_hash = :h AND used_at IS NULL', [PNum('id', AUserId), PTxt('h', RecoveryHash(AUserId, LCode))]);
    Result := LRows = 1;
    ARecovery := Result;
  end;
end;

{ Confere o codigo de quem ja esta dentro, no mesmo limite da entrada. }
procedure RequireCode(const AUser: TAdminUser; const ACode, AIp: string);
var
  LRetry: Integer;
  LRecovery: Boolean;
begin
  if not AllowAttempt('2fa:' + AUser.Username, CODE_MAX, CODE_WINDOW_MS, LRetry) then
    raise EAdminHttp.Create(429, 'THROTTLED', Format(Pt('Tentativas demais. Tente de novo em %d segundos.'), [LRetry]));
  if not SpendCode(AUser.Id, ACode, True, LRecovery) then
  begin
    AuditAdd(nil, AUser.Username, 'two_factor_failed', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    raise EAdminHttp.Create(422, 'WRONG-CODE', Pt('O c'#$00F3'digo n'#$00E3'o confere. Espere o pr'#$00F3'ximo aparecer no aplicativo e tente de novo.'));
  end;
  ClearAttempts('2fa:' + AUser.Username);
  if LRecovery then
    AuditAdd(nil, AUser.Username, 'two_factor.recovery_used', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
end;

function LoginWithCode(const ATicket, ACode, AIp: string; out AToken: string; out AUser: TAdminUser;
  out ARetryAfterS: Integer): TCodeLoginResult;
var
  LRow: TFwkRow;
  LHash: string;
  LRecovery: Boolean;
begin
  AToken := '';
  AUser := Default(TAdminUser);
  if not AllowAttempt('2fa-ip:' + AIp, CODE_IP_MAX, CODE_IP_WINDOW_MS, ARetryAfterS) then
    Exit(clThrottled);
  if Length(ATicket) <> 64 then
    Exit(clExpired);
  LHash := Sha256Hex(ATicket);
  if not GDb.QueryOne('SELECT u.id, u.username, u.display_name, u.must_change_password FROM admin_login_tickets t ' +
    'JOIN admin_users u ON u.id = t.user_id WHERE t.token_hash = :h AND t.expires_at > now() AND u.active ' +
    'AND u.totp_enabled_at IS NOT NULL', [PTxt('h', LHash)], LRow) then
    Exit(clExpired);
  try
    AUser.Id := Int64(LRow['id']);
    AUser.Username := VarText(LRow['username']);
    AUser.DisplayName := VarText(LRow['display_name']);
    AUser.MustChangePassword := Boolean(LRow['must_change_password']);
    AUser.TwoFactor := True;
  finally
    LRow.Free;
  end;
  if not AllowAttempt('2fa:' + AUser.Username, CODE_MAX, CODE_WINDOW_MS, ARetryAfterS) then
  begin
    { quem chega aqui acertou a senha: o monitor avisa }
    AuditAdd(nil, AUser.Username, 'two_factor_throttled', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    Exit(clThrottled);
  end;
  if not SpendCode(AUser.Id, ACode, True, LRecovery) then
  begin
    AuditAdd(nil, AUser.Username, 'two_factor_failed', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    Exit(clInvalid);
  end;
  { dois pedidos com o mesmo bilhete: so um leva a sessao }
  if GDb.Execute('DELETE FROM admin_login_tickets WHERE token_hash = :h', [PTxt('h', LHash)]) <> 1 then
    Exit(clExpired);
  ForgiveAttempt('2fa-ip:' + AIp);
  ClearAttempts('2fa:' + AUser.Username);
  if LRecovery then
    AuditAdd(nil, AUser.Username, 'two_factor.recovery_used', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
  AToken := OpenAdminSession(AUser, AIp);
  Result := clOk;
end;

function TwoFactorStatusJson(const AUser: TAdminUser): string;
begin
  Result := QueryJsonText('SELECT CAST(jsonb_build_object(''enabled'', u.totp_enabled_at IS NOT NULL, ''enabled_at'', ' +
    SqlIso('u.totp_enabled_at') + ', ''recovery_left'', (SELECT count(*) FROM admin_recovery_codes c WHERE c.user_id = u.id ' +
    'AND c.used_at IS NULL), ''required'', (SELECT two_factor_required FROM admin_security WHERE id = 1)) AS text) AS j ' +
    'FROM admin_users u WHERE u.id = CAST(:id AS bigint)', [PNum('id', AUser.Id)]);
end;

function IsEnabled(const AUserId: Int64): Boolean;
begin
  Result := QueryScalar('SELECT ''1'' FROM admin_users WHERE id = CAST(:id AS bigint) AND totp_enabled_at IS NOT NULL',
    [PNum('id', AUserId)]) = '1';
end;

function IsRequired: Boolean;
begin
  Result := QueryScalar('SELECT ''1'' FROM admin_security WHERE two_factor_required', nil) = '1';
end;

procedure RequireEnabled(const AUserId: Int64);
begin
  if not IsEnabled(AUserId) then
    raise EAdminHttp.Create(409, 'TWO-FACTOR-OFF', Pt('A confirma'#$00E7#$00E3'o em duas etapas n'#$00E3'o est'#$00E1' ligada.'));
end;

procedure BeginTwoFactor(const AUser: TAdminUser; const APassword, AIp: string; out ASecret, AUri: string);
var
  LIssuer: string;
begin
  RequireKey;
  if IsEnabled(AUser.Id) then
    raise EAdminHttp.Create(409, 'TWO-FACTOR-ON', Pt('A confirma'#$00E7#$00E3'o em duas etapas j'#$00E1' est'#$00E1' ligada. Para trocar de celular, desligue e ligue de novo.'));
  RequireOwnPassword(AUser, APassword, AIp);
  ASecret := Base32Encode(HexToBytes(SecureRandomHex(20)));
  GDb.Execute('UPDATE admin_users SET totp_pending_enc = pgp_sym_encrypt(CAST(:s AS text), CAST(:k AS text)), totp_pending_at = now() ' +
    'WHERE id = CAST(:id AS bigint) AND totp_enabled_at IS NULL',
    [PTxt('s', ASecret), PTxt('k', IntegrationSecretKey), PNum('id', AUser.Id)]);
  { o nome que aparece no aplicativo separa os dois paineis }
  LIssuer := 'Tramo%20Painel';
  if ServerEnvironment = 'hml' then
    LIssuer := LIssuer + '%20Homologacao'
  else if ServerEnvironment <> 'prd' then
    LIssuer := LIssuer + '%20Dev';
  AUri := 'otpauth://totp/' + LIssuer + ':' + AUser.Username + '?secret=' + ASecret + '&issuer=' + LIssuer +
    '&algorithm=SHA1&digits=6&period=30';
end;

{ Codigos novos no lugar dos antigos, dentro da transacao. Devolve em claro, com o hifen no meio. }
function ReplaceRecoveryCodes(const AUserId: Int64; const ATx: IFwkTransaction): TArray<string>;
var
  I, J: Integer;
  LBytes: TBytes;
  LCode: string;
begin
  Result := nil;
  GDb.Execute('DELETE FROM admin_recovery_codes WHERE user_id = CAST(:id AS bigint)', [PNum('id', AUserId)], ATx);
  for I := 1 to RECOVERY_COUNT do
  begin
    LBytes := HexToBytes(SecureRandomHex(RECOVERY_LEN));
    LCode := '';
    for J := 0 to RECOVERY_LEN - 1 do
      LCode := LCode + RECOVERY_ALPHABET[(LBytes[J] and 31) + 1];
    GDb.Execute('INSERT INTO admin_recovery_codes (user_id, code_hash) VALUES (CAST(:id AS bigint), :h)',
      [PNum('id', AUserId), PTxt('h', RecoveryHash(AUserId, LCode))], ATx);
    Result := Result + [Copy(LCode, 1, 5) + '-' + Copy(LCode, 6, 5)];
  end;
end;

function ConfirmTwoFactor(const AUser: TAdminUser; const ACode, AIp, AKeepToken: string): TArray<string>;
var
  LRetry: Integer;
  LStep: Int64;
  LCodes: TArray<string>;
begin
  if IsEnabled(AUser.Id) then
    raise EAdminHttp.Create(409, 'TWO-FACTOR-ON', Pt('A confirma'#$00E7#$00E3'o em duas etapas j'#$00E1' est'#$00E1' ligada.'));
  if QueryScalar('SELECT ''1'' FROM admin_users WHERE id = CAST(:id AS bigint) AND totp_pending_at > now() - interval ''15 minutes''',
    [PNum('id', AUser.Id)]) <> '1' then
    raise EAdminHttp.Create(422, 'TWO-FACTOR-SETUP-EXPIRED', Pt('O c'#$00F3'digo QR venceu. Comece de novo para gerar outro.'));
  if not AllowAttempt('2fa:' + AUser.Username, CODE_MAX, CODE_WINDOW_MS, LRetry) then
    raise EAdminHttp.Create(429, 'THROTTLED', Format(Pt('Tentativas demais. Tente de novo em %d segundos.'), [LRetry]));
  LStep := MatchStep(ReadSecret('totp_pending_enc', AUser.Id), CleanCode(ACode));
  if LStep = 0 then
    raise EAdminHttp.Create(422, 'WRONG-CODE',
      Pt('O c'#$00F3'digo n'#$00E3'o confere. Verifique se a hora do celular est'#$00E1' no ajuste autom'#$00E1'tico e digite o c'#$00F3'digo que est'#$00E1' na tela agora.'));
  ClearAttempts('2fa:' + AUser.Username);
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      if GDb.Execute('UPDATE admin_users SET totp_secret_enc = totp_pending_enc, totp_enabled_at = now(), totp_last_step = CAST(:s AS bigint), ' +
        'totp_pending_enc = NULL, totp_pending_at = NULL WHERE id = CAST(:id AS bigint) AND totp_enabled_at IS NULL ' +
        'AND totp_pending_enc IS NOT NULL', [PNum('s', LStep), PNum('id', AUser.Id)], ATx) <> 1 then
        raise EAdminHttp.Create(409, 'TWO-FACTOR-ON', Pt('A confirma'#$00E7#$00E3'o em duas etapas j'#$00E1' est'#$00E1' ligada.'));
      LCodes := ReplaceRecoveryCodes(AUser.Id, ATx);
      { uma sessao aberta em outro lugar so com a senha nao continua valendo }
      GDb.Execute('DELETE FROM admin_sessions WHERE user_id = CAST(:id AS bigint) AND token_hash <> :keep',
        [PNum('id', AUser.Id), PTxt('keep', Sha256Hex(AKeepToken))], ATx);
      AuditAdd(ATx, AUser.Username, 'two_factor.enable', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    end);
  Result := LCodes;
end;

function NewRecoveryCodes(const AUser: TAdminUser; const ACode, AIp: string): TArray<string>;
var
  LCodes: TArray<string>;
begin
  RequireEnabled(AUser.Id);
  RequireCode(AUser, ACode, AIp);
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      LCodes := ReplaceRecoveryCodes(AUser.Id, ATx);
      AuditAdd(ATx, AUser.Username, 'two_factor.recovery_codes', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    end);
  Result := LCodes;
end;

{ Apaga tudo da confirmacao de uma pessoa. }
procedure ClearTwoFactor(const AUserId: Int64; const ATx: IFwkTransaction);
begin
  GDb.Execute('UPDATE admin_users SET totp_enabled_at = NULL, totp_secret_enc = NULL, totp_pending_enc = NULL, totp_pending_at = NULL, ' +
    'totp_last_step = 0 WHERE id = CAST(:id AS bigint)', [PNum('id', AUserId)], ATx);
  GDb.Execute('DELETE FROM admin_recovery_codes WHERE user_id = CAST(:id AS bigint)', [PNum('id', AUserId)], ATx);
  GDb.Execute('DELETE FROM admin_login_tickets WHERE user_id = CAST(:id AS bigint)', [PNum('id', AUserId)], ATx);
end;

procedure DisableTwoFactor(const AUser: TAdminUser; const APassword, ACode, AIp: string);
begin
  RequireEnabled(AUser.Id);
  if IsRequired then
    raise EAdminHttp.Create(422, 'TWO-FACTOR-POLICY',
      Pt('O painel exige a confirma'#$00E7#$00E3'o em duas etapas de todos. Para trocar de celular, pe'#$00E7'a a outra pessoa que redefina a sua em Usu'#$00E1'rios.'));
  RequireOwnPassword(AUser, APassword, AIp);
  RequireCode(AUser, ACode, AIp);
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      ClearTwoFactor(AUser.Id, ATx);
      AuditAdd(ATx, AUser.Username, 'two_factor.disable', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    end);
end;

procedure ResetPanelUserTwoFactor(const AId: Int64; const AActor: TAdminUser; const AIp: string);
var
  LName: string;
begin
  if AId = AActor.Id then
    raise EAdminHttp.Create(422, 'USER-SELF', Pt('A sua pr'#$00F3'pria confirma'#$00E7#$00E3'o se desliga em "Confirma'#$00E7#$00E3'o em duas etapas", no seu nome.'));
  LName := QueryScalar('SELECT username FROM admin_users WHERE id = CAST(:id AS bigint)', [PNum('id', AId)]);
  if LName = '' then
    raise EAdminHttp.Create(404, 'USER-NOT-FOUND', Pt('Usu'#$00E1'rio n'#$00E3'o encontrado.'));
  RequireEnabled(AId);
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      ClearTwoFactor(AId, ATx);
      GDb.Execute('DELETE FROM admin_sessions WHERE user_id = CAST(:id AS bigint)', [PNum('id', AId)], ATx);
      AuditAdd(ATx, AActor.Username, 'user.reset_two_factor', 'admin_user', IntToStr(AId), AIp, '{"username":' + JsonQuote(LName) + '}');
    end);
  ClearAttempts('2fa:' + LName);
end;

function ResetTwoFactorCli(const AUsername: string; out AProblem: string): Boolean;
var
  LName, LId: string;
begin
  AProblem := '';
  LName := LowerCase(Trim(AUsername));
  LId := QueryScalar('SELECT CAST(id AS text) FROM admin_users WHERE username = :u', [PTxt('u', LName)]);
  if LId = '' then
    AProblem := Pt('Usu'#$00E1'rio n'#$00E3'o encontrado.')
  else if not IsEnabled(StrToInt64(LId)) then
    AProblem := Pt('Esse usu'#$00E1'rio n'#$00E3'o usa a confirma'#$00E7#$00E3'o em duas etapas.');
  Result := AProblem = '';
  if not Result then
    Exit;
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      ClearTwoFactor(StrToInt64(LId), ATx);
      GDb.Execute('DELETE FROM admin_sessions WHERE user_id = CAST(:id AS bigint)', [PTxt('id', LId)], ATx);
      AuditAdd(ATx, '-', 'user.reset_two_factor', 'admin_user', LId, 'cli', '{"username":' + JsonQuote(LName) + '}');
    end);
end;

function TwoFactorPolicyJson: string;
begin
  Result := QueryJsonText('SELECT CAST(jsonb_build_object(''required'', s.two_factor_required, ''updated_at'', ' + SqlIso('s.updated_at') +
    ', ''updated_by'', s.updated_by, ''users_without'', (SELECT count(*) FROM admin_users u WHERE u.active AND u.totp_enabled_at IS NULL)) ' +
    'AS text) AS j FROM admin_security s WHERE s.id = 1', nil);
end;

procedure SetTwoFactorPolicy(const ARequired: Boolean; const AActor: TAdminUser; const AIp: string);
begin
  if ARequired and not IsEnabled(AActor.Id) then
    raise EAdminHttp.Create(422, 'TWO-FACTOR-FIRST', Pt('Ligue primeiro a sua confirma'#$00E7#$00E3'o em duas etapas; depois exija de todos.'));
  if ARequired = IsRequired then
    Exit;
  GDb.Execute('UPDATE admin_security SET two_factor_required = CAST(:r AS boolean), updated_at = now(), updated_by = :u WHERE id = 1',
    [PTxt('r', BoolToStr(ARequired, True)), PTxt('u', Copy(AActor.Username, 1, 80))]);
  AuditAdd(nil, AActor.Username, 'two_factor.policy', 'security', '', AIp, '{"required":' + LowerCase(BoolToStr(ARequired, True)) + '}');
end;

end.
