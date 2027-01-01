unit AdminAuthU;

// Usuarios e sessoes do painel administrativo.
//
// Usuarios: tabela admin_users. O primeiro de um servidor nasce por comando (TramoAdmin --create-user nome, com a senha
// lida da entrada padrao: nunca em arquivo, em variavel de ambiente nem em historico de shell); os outros, pelo painel
// (Sistema > Usuarios, migration 016), com senha TEMPORARIA mostrada uma vez e troca obrigatoria no primeiro acesso.
// Hash bcrypt de custo 12.
//
// Sessao: token aleatorio de 32 bytes (64 hex), devolvido uma vez no login e mandado depois em "Authorization: Bearer".
// No banco fica so o sha256. Expira por ociosidade (admin.session_idle_minutes) e por idade (admin.session_max_hours).
//
// Tentativas de login: 5 por 5 min por IP e 5 por 15 min por usuario (em memoria). Usuario inexistente confere contra
// um hash falso, para o tempo de resposta nao revelar quem existe.
//
// Quem ligou a confirmacao em duas etapas (migration 028) nao recebe a sessao aqui: recebe um bilhete de 5 minutos, que
// AdminTwoFactorU troca pela sessao com o codigo do celular.

interface

uses
  System.SysUtils,
  System.JSON;

type
  TAdminUser = record
    Id: Int64;
    Username: string;
    DisplayName: string;
    { senha temporaria (dada pelo painel): ate trocar, so as rotas de trocar a senha, de quem sou eu e de sair }
    MustChangePassword: Boolean;
    { usa a confirmacao em duas etapas }
    TwoFactor: Boolean;
    { o painel exige a confirmacao de todos e esta pessoa ainda nao ligou: so as rotas de ligar }
    MustSetupTwoFactor: Boolean;
  end;

  TLoginResult = (lrOk, lrInvalid, lrThrottled, lrCode);
  TChangeResult = (crOk, crWrongCurrent, crWeak, crThrottled);

{ Confere usuario e senha (com o limite de tentativas). Em lrOk, AToken e o token novo; em lrCode (falta o codigo do
  celular), e o bilhete para AdminTwoFactorU.LoginWithCode. }
function AdminLogin(const AUser, APassword, AIp: string; out AToken: string; out AUserRec: TAdminUser;
  out ARetryAfterS: Integer): TLoginResult;

{ Abre a sessao de quem ja provou quem e e devolve o token. }
function OpenAdminSession(const AUser: TAdminUser; const AIp: string): string;

{ Limite de tentativas em memoria: conta uma na chave; False se passou (ARetryAfterS = quando libera). }
function AllowAttempt(const AKey: string; const AMax: Integer; const AWindowMs: Int64; out ARetryAfterS: Integer): Boolean;
procedure ClearAttempts(const AKey: string);
{ Tira a ultima tentativa contada na chave: quem acertou nao gasta o limite, e os erros anteriores continuam. }
procedure ForgiveAttempt(const AKey: string);

{ Confere a senha de quem ja esta dentro, no mesmo limite da entrada. 422 WRONG-PASSWORD; 429 THROTTLED. }
procedure RequireOwnPassword(const AUser: TAdminUser; const APassword, AIp: string);

{ Usuario da sessao do token (False se invalida, vencida ou de usuario desativado). Renova o "visto por ultimo". }
function AdminSessionUser(const AToken: string; out AUser: TAdminUser): Boolean;
procedure AdminLogout(const AToken: string);

{ Senha forte? Vazio se sim; senao o motivo, ja escrito para a pessoa. Regras: 12 a 128 caracteres, minuscula, maiuscula,
  numero e simbolo; nao contem o nome do usuario; sem 4 caracteres iguais seguidos; fora da lista de senhas comuns. }
function PasswordProblem(const AUser, APassword: string): string;

{ Troca da propria senha: confere a atual (com limite de tentativas), exige senha forte e encerra as OUTRAS sessoes. }
function AdminChangePassword(const AUser: TAdminUser; const ACurrent, ANew, AIp, AKeepToken: string;
  out AReason: string; out ARetryAfterS: Integer): TChangeResult;

{ Modos de linha de comando. False com o motivo em AProblem (senha fraca, usuario ja existe, nome invalido...). }
function CreateAdminUser(const AUsername, ADisplayName, APassword: string; out AProblem: string): Boolean;
function ResetAdminPassword(const AUsername, APassword: string; out AProblem: string): Boolean;

function AdminUserCount: Integer;

{ ---- usuarios pelo painel (migration 016) ---- }

{ Lista: id, username, display_name, active, must_change_password, last_login_at, created_at, created_by, deactivated_at,
  password_changed_at, two_factor e is_me. Texto JSON. }
function PanelUsersJson(const AMeId: Int64): string;
function PanelUserJson(const AId, AMeId: Int64): string;
{ Cria com senha temporaria (devolvida uma vez em ATempPassword). 422 VAL-USER; 409 DUP-USER. }
function CreatePanelUser(const AUsername, ADisplayName: string; const AActor: TAdminUser; const AIp: string;
  out ATempPassword: string): Int64;
{ Senha temporaria nova (devolvida); derruba as sessoes da pessoa e pede troca no proximo acesso. A propria senha nao:
  422 USER-SELF (use a troca de senha). }
function ResetPanelUserPassword(const AId: Int64; const AActor: TAdminUser; const AIp: string): string;
{ Nome e ativo. Desativar derruba as sessoes; ninguem desativa a si mesmo (422 USER-SELF). }
procedure UpdatePanelUser(const AId: Int64; const ABody: TJSONObject; const AActor: TAdminUser; const AIp: string);

implementation

uses
  System.Classes,
  System.Variants,
  System.SyncObjs,
  System.Generics.Collections,
  Fwk.Database,
  Fwk.Auth.Crypto,
  AdminGlobalsU,
  AdminDbU,
  AdminLoginBlockU,
  AdminUtilU;

const
  TOKEN_BYTES = 32;
  IP_MAX = 5;
  IP_WINDOW_MS = 5 * 60 * 1000;
  USER_MAX = 5;
  USER_WINDOW_MS = 15 * 60 * 1000;

var
  GDummyHash: string;
  GThrottleLock: TCriticalSection;
  GAttempts: TObjectDictionary<string, TList<Int64>>;

{ A senha mudou: entrada pela metade (senha certa, falta o codigo) nao continua. }
procedure DropTickets(const AUserId: Int64);
begin
  GDb.Execute('DELETE FROM admin_login_tickets WHERE user_id = CAST(:id AS bigint)', [PNum('id', AUserId)]);
end;

function DummyHash: string;
begin
  GThrottleLock.Enter;
  try
    if GDummyHash = '' then
      GDummyHash := TFwkAuthCrypto.HashPassword(SecureRandomHex(16), 12);
    Result := GDummyHash;
  finally
    GThrottleLock.Leave;
  end;
end;

function AllowAttempt(const AKey: string; const AMax: Integer; const AWindowMs: Int64; out ARetryAfterS: Integer): Boolean;
var
  LList: TList<Int64>;
  LNow: Int64;
begin
  LNow := NowUtcMs;
  ARetryAfterS := 0;
  GThrottleLock.Enter;
  try
    { Teto de memoria: muitas chaves (varredura de IPs) zera o contador inteiro; o limite por usuario volta junto. }
    if GAttempts.Count > 5000 then
      GAttempts.Clear;
    if not GAttempts.TryGetValue(AKey, LList) then
    begin
      LList := TList<Int64>.Create;
      GAttempts.Add(AKey, LList);
    end;
    while (LList.Count > 0) and (LList[0] < LNow - AWindowMs) do
      LList.Delete(0);
    if LList.Count >= AMax then
    begin
      ARetryAfterS := Integer((LList[0] + AWindowMs - LNow) div 1000) + 1;
      Exit(False);
    end;
    LList.Add(LNow);
    Result := True;
  finally
    GThrottleLock.Leave;
  end;
end;

procedure ClearAttempts(const AKey: string);
begin
  GThrottleLock.Enter;
  try
    GAttempts.Remove(AKey);
  finally
    GThrottleLock.Leave;
  end;
end;

procedure ForgiveAttempt(const AKey: string);
var
  LList: TList<Int64>;
begin
  GThrottleLock.Enter;
  try
    if GAttempts.TryGetValue(AKey, LList) and (LList.Count > 0) then
      LList.Delete(LList.Count - 1);
  finally
    GThrottleLock.Leave;
  end;
end;

function AdminUserCount: Integer;
begin
  Result := StrToIntDef(QueryScalar('SELECT count(*) AS n FROM admin_users WHERE active', nil), 0);
end;

{ A lista do Framework nao pega a variacao "palavra comum + numeros + simbolo" (Password123! passava). Tirando numeros
  e simbolos, sobra uma palavra obvia ou quase nada? Entao e comum. }
function IsObviousBase(const APassword: string): Boolean;
const
  OBVIOUS: array[0..24] of string = ('password', 'passw', 'senha', 'admin', 'administrador', 'administrator', 'qwerty',
    'qwertyuiop', 'asdf', 'asdfgh', 'zxcvbn', 'abc', 'abcdef', 'tramo', 'auditoria', 'letmein', 'welcome', 'bemvindo',
    'mudar', 'trocar', 'teste', 'test', 'root', 'usuario', 'painel');
var
  C: Char;
  LLetters, LItem: string;
begin
  LLetters := '';
  for C in LowerCase(APassword) do
    if CharInSet(C, ['a'..'z']) then
      LLetters := LLetters + C;
  if Length(LLetters) <= 2 then
    Exit(True);
  for LItem in OBVIOUS do
    if (LLetters = LItem) or (LLetters = LItem + LItem) then
      Exit(True);
  Result := False;
end;

function PasswordProblem(const AUser, APassword: string): string;
var
  C: Char;
  LLower, LUpper, LDigit, LSymbol: Boolean;
  I, LRun: Integer;
begin
  if Length(APassword) < 12 then
    Exit(Pt('A senha precisa ter pelo menos 12 caracteres.'));
  if Length(APassword) > 128 then
    Exit(Pt('A senha pode ter no m'#$00E1'ximo 128 caracteres.'));
  LLower := False;
  LUpper := False;
  LDigit := False;
  LSymbol := False;
  for C in APassword do
    if CharInSet(C, ['a'..'z']) then LLower := True
    else if CharInSet(C, ['A'..'Z']) then LUpper := True
    else if CharInSet(C, ['0'..'9']) then LDigit := True
    else if C > ' ' then LSymbol := True;
  if not (LLower and LUpper and LDigit and LSymbol) then
    Exit(Pt('Use letra min'#$00FA'scula, letra mai'#$00FA'scula, n'#$00FA'mero e s'#$00ED'mbolo (ex.: ! @ # $ %).'));
  if (Length(AUser) >= 3) and (Pos(LowerCase(AUser), LowerCase(APassword)) > 0) then
    Exit(Pt('A senha n'#$00E3'o pode conter o nome do usu'#$00E1'rio.'));
  LRun := 1;
  for I := 2 to Length(APassword) do
  begin
    if APassword[I] = APassword[I - 1] then
      Inc(LRun)
    else
      LRun := 1;
    if LRun >= 4 then
      Exit(Pt('A senha n'#$00E3'o pode ter 4 caracteres iguais seguidos.'));
  end;
  if TFwkAuthCrypto.IsCommonPassword(APassword) or IsObviousBase(APassword) then
    Exit(Pt('Essa senha '#$00E9' comum demais. Escolha outra.'));
  Result := '';
end;

const
  { sessao de quem ainda precisa ligar a confirmacao exigida de todos }
  SQL_MUST_SETUP = '(u.totp_enabled_at IS NULL AND COALESCE((SELECT two_factor_required FROM admin_security WHERE id = 1), false))';

function OpenAdminSession(const AUser: TAdminUser; const AIp: string): string;
begin
  Result := SecureRandomHex(TOKEN_BYTES);
  GDb.Execute('INSERT INTO admin_sessions (token_hash, user_id, expires_at, ip) ' +
    'VALUES (:h, CAST(:uid AS bigint), now() + (CAST(:hours AS integer) * interval ''1 hour''), :ip)',
    [TFwkParam.Create('h', Sha256Hex(Result)), TFwkParam.Create('uid', IntToStr(AUser.Id)),
     TFwkParam.Create('hours', IntToStr(GSessionMaxHours)), TFwkParam.Create('ip', Copy(AIp, 1, 64))]);
  GDb.Execute('UPDATE admin_users SET last_login_at = now() WHERE id = CAST(:uid AS bigint)',
    [TFwkParam.Create('uid', IntToStr(AUser.Id))]);
  { Limpeza das sessoes e dos bilhetes vencidos (aproveita o login; e raro e barato). }
  GDb.Execute('DELETE FROM admin_sessions WHERE expires_at < now() ' +
    'OR last_seen < now() - (CAST(:idle AS integer) * interval ''1 minute'')',
    [TFwkParam.Create('idle', IntToStr(GSessionIdleMin))]);
  GDb.Execute('DELETE FROM admin_login_tickets WHERE expires_at < now()', nil);
  AuditAdd(nil, AUser.Username, 'login', 'session', '', AIp, '{}');
end;

function AdminLogin(const AUser, APassword, AIp: string; out AToken: string; out AUserRec: TAdminUser;
  out ARetryAfterS: Integer): TLoginResult;
var
  LName, LHash: string;
  LKnown, LOk: Boolean;
  LRow: TFwkRow;
  LRetryUser: Integer;
begin
  AToken := '';
  ARetryAfterS := 0;
  AUserRec := Default(TAdminUser);
  LName := LowerCase(Trim(Copy(AUser, 1, 60)));
  ARetryAfterS := LoginBlockedSeconds(AIp);
  if ARetryAfterS > 0 then
    Exit(lrThrottled);
  if not AllowAttempt('ip:' + AIp, IP_MAX, IP_WINDOW_MS, ARetryAfterS) then
  begin
    AuditAdd(nil, '-', 'login_throttled', 'session', '', AIp, '{"by":"ip"}');
    BlockIfInsisting(AIp);
    Exit(lrThrottled);
  end;
  if not AllowAttempt('user:' + LName, USER_MAX, USER_WINDOW_MS, LRetryUser) then
  begin
    ARetryAfterS := LRetryUser;
    AuditAdd(nil, '-', 'login_throttled', 'session', '', AIp, '{"by":"user"}');
    BlockIfInsisting(AIp);
    Exit(lrThrottled);
  end;
  LKnown := False;
  LHash := DummyHash;
  if GDb.QueryOne('SELECT u.id, u.username, u.display_name, u.password_hash, u.must_change_password, u.totp_enabled_at IS NOT NULL AS two_factor, ' +
    SQL_MUST_SETUP + ' AS must_setup FROM admin_users u WHERE u.username = :u AND u.active',
    [TFwkParam.Create('u', LName)], LRow) then
    try
      LKnown := True;
      AUserRec.Id := Int64(LRow['id']);
      AUserRec.Username := VarText(LRow['username']);
      AUserRec.DisplayName := VarText(LRow['display_name']);
      AUserRec.MustChangePassword := Boolean(LRow['must_change_password']);
      AUserRec.TwoFactor := Boolean(LRow['two_factor']);
      AUserRec.MustSetupTwoFactor := Boolean(LRow['must_setup']);
      LHash := VarText(LRow['password_hash']);
    finally
      LRow.Free;
    end;
  try
    LOk := TFwkAuthCrypto.VerifyPassword(APassword, LHash) and LKnown;
  except
    LOk := False;
  end;
  if not LOk then
  begin
    { O que foi digitado so vai para a auditoria se for um usuario que existe (o campo pode ter recebido uma senha). }
    if LKnown then
      AuditAdd(nil, LName, 'login_failed', 'session', '', AIp, '{}')
    else
      AuditAdd(nil, '-', 'login_failed', 'session', '', AIp, '{"user":"unknown"}');
    BlockIfInsisting(AIp);
    Exit(lrInvalid);
  end;
  { senha certa nao gasta o limite do computador; o do usuario recomeca do zero }
  ForgiveAttempt('ip:' + AIp);
  ClearAttempts('user:' + LName);
  if AUserRec.TwoFactor then
  begin
    AToken := SecureRandomHex(TOKEN_BYTES);
    GDb.Execute('INSERT INTO admin_login_tickets (token_hash, user_id, expires_at, ip) ' +
      'VALUES (:h, CAST(:uid AS bigint), now() + interval ''5 minutes'', :ip)',
      [PTxt('h', Sha256Hex(AToken)), PNum('uid', AUserRec.Id), PTxt('ip', Copy(AIp, 1, 64))]);
    Exit(lrCode);
  end;
  AToken := OpenAdminSession(AUserRec, AIp);
  Result := lrOk;
end;

function AdminSessionUser(const AToken: string; out AUser: TAdminUser): Boolean;
var
  LRow: TFwkRow;
  LHash: string;
begin
  Result := False;
  AUser := Default(TAdminUser);
  if Length(AToken) <> TOKEN_BYTES * 2 then
    Exit;
  LHash := Sha256Hex(AToken);
  if not GDb.QueryOne(
    'SELECT u.id, u.username, u.display_name, u.must_change_password, u.totp_enabled_at IS NOT NULL AS two_factor, ' +
    SQL_MUST_SETUP + ' AS must_setup FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id ' +
    'WHERE s.token_hash = :h AND u.active AND s.expires_at > now() ' +
    'AND s.last_seen > now() - (CAST(:idle AS integer) * interval ''1 minute'')',
    [TFwkParam.Create('h', LHash), TFwkParam.Create('idle', IntToStr(GSessionIdleMin))], LRow) then
    Exit;
  try
    AUser.Id := Int64(LRow['id']);
    AUser.Username := VarText(LRow['username']);
    AUser.DisplayName := VarText(LRow['display_name']);
    AUser.MustChangePassword := Boolean(LRow['must_change_password']);
    AUser.TwoFactor := Boolean(LRow['two_factor']);
    AUser.MustSetupTwoFactor := Boolean(LRow['must_setup']);
  finally
    LRow.Free;
  end;
  { Renova o "visto por ultimo" no maximo a cada minuto (evita uma gravacao por pedido). }
  GDb.Execute('UPDATE admin_sessions SET last_seen = now() WHERE token_hash = :h AND last_seen < now() - interval ''1 minute''',
    [TFwkParam.Create('h', LHash)]);
  Result := True;
end;

procedure AdminLogout(const AToken: string);
begin
  if AToken <> '' then
    GDb.Execute('DELETE FROM admin_sessions WHERE token_hash = :h', [TFwkParam.Create('h', Sha256Hex(AToken))]);
end;

{ crOk, crWrongCurrent ou crThrottled. Conta no mesmo limite do login (por usuario). }
function CheckOwnPassword(const AUser: TAdminUser; const ACurrent, AIp: string; out ARetryAfterS: Integer): TChangeResult;
var
  LHash: string;
  LOk: Boolean;
  LRow: TFwkRow;
begin
  if not AllowAttempt('user:' + AUser.Username, USER_MAX, USER_WINDOW_MS, ARetryAfterS) then
  begin
    AuditAdd(nil, AUser.Username, 'password_throttled', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    Exit(crThrottled);
  end;
  LHash := DummyHash;
  if GDb.QueryOne('SELECT password_hash FROM admin_users WHERE id = CAST(:id AS bigint) AND active',
    [TFwkParam.Create('id', IntToStr(AUser.Id))], LRow) then
    try
      LHash := VarText(LRow['password_hash']);
    finally
      LRow.Free;
    end;
  try
    LOk := TFwkAuthCrypto.VerifyPassword(ACurrent, LHash);
  except
    LOk := False;
  end;
  if not LOk then
  begin
    AuditAdd(nil, AUser.Username, 'password_wrong_current', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
    Exit(crWrongCurrent);
  end;
  ClearAttempts('user:' + AUser.Username);
  Result := crOk;
end;

procedure RequireOwnPassword(const AUser: TAdminUser; const APassword, AIp: string);
var
  LRetry: Integer;
begin
  case CheckOwnPassword(AUser, APassword, AIp, LRetry) of
    crWrongCurrent:
      raise EAdminHttp.Create(422, 'WRONG-PASSWORD', Pt('A senha n'#$00E3'o confere.'));
    crThrottled:
      raise EAdminHttp.Create(429, 'THROTTLED', Format(Pt('Tentativas demais. Tente de novo em %d segundos.'), [LRetry]));
  end;
end;

function AdminChangePassword(const AUser: TAdminUser; const ACurrent, ANew, AIp, AKeepToken: string;
  out AReason: string; out ARetryAfterS: Integer): TChangeResult;
begin
  AReason := '';
  Result := CheckOwnPassword(AUser, ACurrent, AIp, ARetryAfterS);
  if Result <> crOk then
    Exit;
  AReason := PasswordProblem(AUser.Username, ANew);
  if (AReason = '') and (ANew = ACurrent) then
    AReason := Pt('A senha nova precisa ser diferente da atual.');
  if AReason <> '' then
    Exit(crWeak);
  GDb.Execute('UPDATE admin_users SET password_hash = :h, must_change_password = false, password_changed_at = now() ' +
    'WHERE id = CAST(:id AS bigint)',
    [TFwkParam.Create('h', TFwkAuthCrypto.HashPassword(ANew, 12)), TFwkParam.Create('id', IntToStr(AUser.Id))]);
  { Quem estava logado com a senha antiga (outro computador) sai; esta sessao continua. }
  GDb.Execute('DELETE FROM admin_sessions WHERE user_id = CAST(:id AS bigint) AND token_hash <> :keep',
    [TFwkParam.Create('id', IntToStr(AUser.Id)), TFwkParam.Create('keep', Sha256Hex(AKeepToken))]);
  DropTickets(AUser.Id);
  AuditAdd(nil, AUser.Username, 'password_changed', 'admin_user', IntToStr(AUser.Id), AIp, '{}');
  Result := crOk;
end;

function ValidUsername(const AName: string): Boolean;
var
  C: Char;
begin
  Result := (Length(AName) >= 3) and (Length(AName) <= 60);
  if not Result then
    Exit;
  for C in AName do
    if not CharInSet(C, ['a'..'z', '0'..'9', '.', '_', '-']) then
      Exit(False);
end;

function CreateAdminUser(const AUsername, ADisplayName, APassword: string; out AProblem: string): Boolean;
var
  LName: string;
begin
  Result := False;
  LName := LowerCase(Trim(AUsername));
  if not ValidUsername(LName) then
  begin
    AProblem := Pt('Nome de usu'#$00E1'rio inv'#$00E1'lido: use de 3 a 60 caracteres entre letras min'#$00FA'sculas, n'#$00FA'meros, ponto, h'#$00ED'fen e sublinhado.');
    Exit;
  end;
  AProblem := PasswordProblem(LName, APassword);
  if AProblem <> '' then
    Exit;
  try
    GDb.Execute('INSERT INTO admin_users (username, display_name, password_hash) VALUES (:u, :d, :h)',
      [TFwkParam.Create('u', LName), TFwkParam.Create('d', CleanText(ADisplayName, 80)),
       TFwkParam.Create('h', TFwkAuthCrypto.HashPassword(APassword, 12))]);
  except
    on E: Exception do
    begin
      if PgSqlState(E) = '23505' then
      begin
        AProblem := Pt('Esse usu'#$00E1'rio j'#$00E1' existe.');
        Exit;
      end;
      raise;
    end;
  end;
  AuditAdd(nil, '-', 'user_created', 'admin_user', LName, 'cli', '{}');
  Result := True;
end;

function ResetAdminPassword(const AUsername, APassword: string; out AProblem: string): Boolean;
var
  LName: string;
begin
  Result := False;
  LName := LowerCase(Trim(AUsername));
  AProblem := PasswordProblem(LName, APassword);
  if AProblem <> '' then
    Exit;
  if GDb.Execute('UPDATE admin_users SET password_hash = :h, must_change_password = false, password_changed_at = now() WHERE username = :u',
    [TFwkParam.Create('h', TFwkAuthCrypto.HashPassword(APassword, 12)), TFwkParam.Create('u', LName)]) < 1 then
  begin
    AProblem := Pt('Usu'#$00E1'rio n'#$00E3'o encontrado.');
    Exit;
  end;
  { Senha redefinida: todas as sessoes dele caem. }
  GDb.Execute('DELETE FROM admin_login_tickets WHERE user_id IN (SELECT id FROM admin_users WHERE username = :u)',
    [TFwkParam.Create('u', LName)]);
  GDb.Execute('DELETE FROM admin_sessions WHERE user_id IN (SELECT id FROM admin_users WHERE username = :u)',
    [TFwkParam.Create('u', LName)]);
  AuditAdd(nil, '-', 'password_reset', 'admin_user', LName, 'cli', '{}');
  Result := True;
end;

{ ---- usuarios pelo painel ---- }

const
  { sem 0/O, 1/l/I: a senha temporaria e lida e digitada por gente }
  TEMP_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  TEMP_LOWER = 'abcdefghijkmnopqrstuvwxyz';
  TEMP_DIGIT = '23456789';
  TEMP_SYMBOL = '!@#%*-_+=?';
  USER_COLS =
    '''id'', u.id, ''username'', u.username, ''display_name'', u.display_name, ''active'', u.active, ' +
    '''must_change_password'', u.must_change_password, ''two_factor'', u.totp_enabled_at IS NOT NULL, ''created_by'', u.created_by, ';

{ 16 caracteres com maiuscula, minuscula, numero e simbolo, sorteados com o gerador seguro; passa na regra de senha forte. }
function TempPassword(const AUser: string): string;
var
  LHex, LAll: string;
  I, LByte: Integer;
  LSets: array [0 .. 3] of string;
begin
  LSets[0] := TEMP_UPPER;
  LSets[1] := TEMP_LOWER;
  LSets[2] := TEMP_DIGIT;
  LSets[3] := TEMP_SYMBOL;
  LAll := TEMP_UPPER + TEMP_LOWER + TEMP_DIGIT + TEMP_SYMBOL;
  repeat
    LHex := SecureRandomHex(16);
    Result := '';
    for I := 0 to 15 do
    begin
      LByte := StrToInt('$' + Copy(LHex, I * 2 + 1, 2));
      { os 4 primeiros garantem um de cada tipo; o resto vem de todos }
      if I < 4 then
        Result := Result + LSets[I][(LByte mod Length(LSets[I])) + 1]
      else
        Result := Result + LAll[(LByte mod Length(LAll)) + 1];
    end;
  until PasswordProblem(AUser, Result) = '';
end;

function PanelUsersJson(const AMeId: Int64): string;
begin
  Result := QueryJsonRows('SELECT CAST(jsonb_build_object(' + USER_COLS + '''created_at'', ' + SqlIso('u.created_at') + ', ' +
    '''last_login_at'', ' + SqlIso('u.last_login_at') + ', ''deactivated_at'', ' + SqlIso('u.deactivated_at') + ', ' +
    '''password_changed_at'', ' + SqlIso('u.password_changed_at') + ', ''is_me'', u.id = CAST(:me AS bigint)) AS text) AS j ' +
    'FROM admin_users u ORDER BY u.active DESC, lower(u.display_name), u.username', [PNum('me', AMeId)]);
end;

function PanelUserJson(const AId, AMeId: Int64): string;
begin
  Result := QueryJsonText('SELECT CAST(jsonb_build_object(' + USER_COLS + '''created_at'', ' + SqlIso('u.created_at') + ', ' +
    '''last_login_at'', ' + SqlIso('u.last_login_at') + ', ''deactivated_at'', ' + SqlIso('u.deactivated_at') + ', ' +
    '''password_changed_at'', ' + SqlIso('u.password_changed_at') + ', ''is_me'', u.id = CAST(:me AS bigint)) AS text) AS j ' +
    'FROM admin_users u WHERE u.id = CAST(:id AS bigint)', [PNum('me', AMeId), PNum('id', AId)]);
  if Result = '' then
    raise EAdminHttp.Create(404, 'USER-NOT-FOUND', Pt('Usu'#$00E1'rio n'#$00E3'o encontrado.'));
end;

function CreatePanelUser(const AUsername, ADisplayName: string; const AActor: TAdminUser; const AIp: string;
  out ATempPassword: string): Int64;
var
  LName, LDisplay: string;
  LRows: TFwkRowSet;
begin
  LName := LowerCase(Trim(AUsername));
  if not ValidUsername(LName) then
    raise EAdminHttp.Create(422, 'VAL-USER',
      Pt('O login precisa ter de 3 a 60 caracteres: letras min'#$00FA'sculas sem acento, n'#$00FA'meros, ponto, h'#$00ED'fen ou sublinhado.'));
  LDisplay := CleanText(ADisplayName, 80);
  if LDisplay = '' then
    raise EAdminHttp.Create(422, 'VAL-USER', Pt('Informe o nome da pessoa.'));
  if QueryScalar('SELECT CAST(id AS text) FROM admin_users WHERE username = :u', [PTxt('u', LName)]) <> '' then
    raise EAdminHttp.Create(409, 'DUP-USER', Pt('Esse login j'#$00E1' existe.'));
  ATempPassword := TempPassword(LName);
  LRows := GDb.Query('INSERT INTO admin_users (username, display_name, password_hash, must_change_password, created_by) ' +
    'VALUES (:u, :d, :h, true, :by) RETURNING id',
    [PTxt('u', LName), PTxt('d', LDisplay), PTxt('h', TFwkAuthCrypto.HashPassword(ATempPassword, 12)),
     PTxt('by', Copy(AActor.Username, 1, 80))]);
  try
    Result := Int64(LRows[0]['id']);
  finally
    LRows.Free;
  end;
  AuditAdd(nil, AActor.Username, 'user.create', 'admin_user', IntToStr(Result), AIp, '{"username":' + JsonQuote(LName) + '}');
end;

function ResetPanelUserPassword(const AId: Int64; const AActor: TAdminUser; const AIp: string): string;
var
  LName: string;
begin
  if AId = AActor.Id then
    raise EAdminHttp.Create(422, 'USER-SELF', Pt('Para trocar a sua pr'#$00F3'pria senha, use "Trocar senha" no seu nome, no canto da tela.'));
  LName := QueryScalar('SELECT username FROM admin_users WHERE id = CAST(:id AS bigint)', [PNum('id', AId)]);
  if LName = '' then
    raise EAdminHttp.Create(404, 'USER-NOT-FOUND', Pt('Usu'#$00E1'rio n'#$00E3'o encontrado.'));
  Result := TempPassword(LName);
  GDb.Execute('UPDATE admin_users SET password_hash = :h, must_change_password = true WHERE id = CAST(:id AS bigint)',
    [PTxt('h', TFwkAuthCrypto.HashPassword(Result, 12)), PNum('id', AId)]);
  GDb.Execute('DELETE FROM admin_sessions WHERE user_id = CAST(:id AS bigint)', [PNum('id', AId)]);
  DropTickets(AId);
  ClearAttempts('user:' + LName);
  AuditAdd(nil, AActor.Username, 'user.reset_password', 'admin_user', IntToStr(AId), AIp, '{"username":' + JsonQuote(LName) + '}');
end;

procedure UpdatePanelUser(const AId: Int64; const ABody: TJSONObject; const AActor: TAdminUser; const AIp: string);
var
  LName, LDisplay: string;
  LActive, LWasActive: Boolean;
  LVal: TJSONValue;
  LRow: TFwkRow;
begin
  if not GDb.QueryOne('SELECT username, display_name, active FROM admin_users WHERE id = CAST(:id AS bigint)', [PNum('id', AId)], LRow) then
    raise EAdminHttp.Create(404, 'USER-NOT-FOUND', Pt('Usu'#$00E1'rio n'#$00E3'o encontrado.'));
  try
    LName := VarText(LRow['username']);
    LDisplay := VarText(LRow['display_name']);
    LWasActive := Boolean(LRow['active']);
  finally
    LRow.Free;
  end;
  if JHas(ABody, 'username') then
    raise EAdminHttp.Create(422, 'VAL-USER', Pt('O login n'#$00E3'o muda. Para outro login, crie outro usu'#$00E1'rio e desative este.'));
  if JHas(ABody, 'display_name') then
  begin
    LDisplay := CleanText(JStr(ABody, 'display_name'), 80);
    if LDisplay = '' then
      raise EAdminHttp.Create(422, 'VAL-USER', Pt('Informe o nome da pessoa.'));
  end;
  LActive := LWasActive;
  LVal := JVal(ABody, 'active');
  if not JIsNull(LVal) then
  begin
    if not (LVal is TJSONBool) then
      raise EAdminHttp.Create(422, 'VAL-USER', Pt('active precisa ser true ou false.'));
    LActive := TJSONBool(LVal).AsBoolean;
  end;
  if (not LActive) and (AId = AActor.Id) then
    raise EAdminHttp.Create(422, 'USER-SELF', Pt('Voc'#$00EA' n'#$00E3'o pode desativar o seu pr'#$00F3'prio usu'#$00E1'rio.'));
  GDb.Execute('UPDATE admin_users SET display_name = :d, active = CAST(:a AS boolean), ' +
    'deactivated_at = CASE WHEN CAST(:a2 AS boolean) THEN NULL WHEN active THEN now() ELSE deactivated_at END ' +
    'WHERE id = CAST(:id AS bigint)',
    [PTxt('d', LDisplay), PTxt('a', BoolToStr(LActive, True)), PTxt('a2', BoolToStr(LActive, True)), PNum('id', AId)]);
  if LWasActive and not LActive then
  begin
    { desativado: sai na hora de onde estiver }
    GDb.Execute('DELETE FROM admin_sessions WHERE user_id = CAST(:id AS bigint)', [PNum('id', AId)]);
    AuditAdd(nil, AActor.Username, 'user.deactivate', 'admin_user', IntToStr(AId), AIp, '{"username":' + JsonQuote(LName) + '}');
  end
  else if LActive and not LWasActive then
    AuditAdd(nil, AActor.Username, 'user.reactivate', 'admin_user', IntToStr(AId), AIp, '{"username":' + JsonQuote(LName) + '}')
  else
    AuditAdd(nil, AActor.Username, 'user.update', 'admin_user', IntToStr(AId), AIp, '{"username":' + JsonQuote(LName) + '}');
end;

initialization
  GThrottleLock := TCriticalSection.Create;
  GAttempts := TObjectDictionary<string, TList<Int64>>.Create([doOwnsValues]);

finalization
  GAttempts.Free;
  GThrottleLock.Free;

end.
