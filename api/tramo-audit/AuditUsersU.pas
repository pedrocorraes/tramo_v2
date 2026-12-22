unit AuditUsersU;

// Usuarios e sessoes do painel.
//
// Usuarios: audit.users = "nome:hash_bcrypt,nome2:hash2" (na VPS, AUDIT_USERS no .env). Senha em texto puro nao e
// aceita: so hash bcrypt de custo 12 ou mais (Framework SECURITY.md 3). Hash invalido = usuario recusado e aviso no log.
// Sem nenhum usuario valido o login fica desligado (403), mas a coleta do log continua.
//
// Sessao: token aleatorio de 32 bytes no cookie tramo_audit (HttpOnly, Secure, SameSite=Strict, Path=/auditoria/);
// no banco fica so o sha256. Expira por ociosidade (audit.session_idle_minutes) e por idade (audit.session_max_hours).
//
// Tentativas de login: 5 por 5 min por IP e 5 por 15 min por usuario (em memoria). Usuario inexistente compara com um
// hash falso, para o tempo de resposta nao revelar quem existe.
//
// Thread-safe: a lista de usuarios e so lida depois do boot; o contador de tentativas usa uma secao critica.

interface

uses
  System.SysUtils;

type
  TLoginResult = (lrOk, lrInvalid, lrThrottled, lrDisabled);
  TChangeResult = (crOk, crWrongCurrent, crWeak, crThrottled, crUnknownUser);

procedure LoadAuditUsers(const ASpec: string);
function AuditUsersCount: Integer;

{ Confere usuario e senha (com o limite de tentativas). Em lrOk, ASessionToken e o token novo (vai so no cookie). }
function AuditLogin(const AUser, APassword, AIp: string; out ASessionToken: string;
  out ARetryAfterS: Integer): TLoginResult;

{ Usuario da sessao do token ('' se invalida ou vencida). Renova o "visto por ultimo". }
function AuditSessionUser(const AToken: string): string;
procedure AuditLogout(const AToken: string);

{ Registro de quem entrou e o que abriu (tabela access_audit). }
procedure AuditRecord(const AUser, AAction, AIp, ADetail: string);

{ Hash bcrypt (custo 12) de uma senha: para o modo --hash-password. }
function HashAuditPassword(const APassword: string): string;

{ Senha forte? Vazio se sim; senao o motivo, ja escrito para a pessoa (com acento, via Pt). O
  controller devolve como esta. Regras: 12 a 128 caracteres, minuscula, maiuscula, numero e simbolo; nao contem o nome do
  usuario; sem 4 caracteres iguais seguidos; fora da lista de senhas comuns do Framework. }
function PasswordProblem(const AUser, APassword: string): string;

{ "Trocar senha" no painel: confere a senha atual (com limite de tentativas), exige senha forte, grava o hash novo em
  password_overrides e encerra as OUTRAS sessoes do usuario (a do token AKeepToken continua). }
function AuditChangePassword(const AUser, ACurrent, ANew, AIp, AKeepToken: string; out AReason: string;
  out ARetryAfterS: Integer): TChangeResult;

implementation

uses
  System.Classes,
  System.Variants,
  System.SyncObjs,
  System.Generics.Collections,
  Fwk.Database,
  Fwk.Auth.Crypto,
  AuditGlobalsU,
  AuditUtilU;

const
  COOKIE_TOKEN_BYTES = 32;
  IP_MAX = 5;
  IP_WINDOW_MS = 5 * 60 * 1000;
  USER_MAX = 5;
  USER_WINDOW_MS = 15 * 60 * 1000;

var
  GUsers: TDictionary<string, string>;
  GDummyHash: string;
  GThrottleLock: TCriticalSection;
  GAttempts: TObjectDictionary<string, TList<Int64>>;

function BcryptCost(const AHash: string): Integer;
begin
  { $2a$12$..., $2b$12$..., $2y$12$... }
  Result := 0;
  if (Length(AHash) = 60) and (AHash[1] = '$') and (AHash[4] = '$') and (AHash[7] = '$') then
    Result := StrToIntDef(Copy(AHash, 5, 2), 0);
end;

procedure LoadAuditUsers(const ASpec: string);
var
  LItem, LName, LHash: string;
  LColon: Integer;
begin
  GUsers.Clear;
  for LItem in ASpec.Split([',']) do
  begin
    if Trim(LItem) = '' then
      Continue;
    LColon := Pos(':', LItem);
    LName := LowerCase(Trim(Copy(LItem, 1, LColon - 1)));
    LHash := Trim(Copy(LItem, LColon + 1, MaxInt));
    if (LColon < 2) or (LName = '') then
    begin
      GLog.Warn('audit.users: item sem "nome:hash" ignorado');
      Continue;
    end;
    if BcryptCost(LHash) < 12 then
    begin
      GLog.Warn('audit.users: o usuario "' + LName + '" foi recusado (precisa de hash bcrypt com custo 12 ou mais)');
      Continue;
    end;
    GUsers.AddOrSetValue(LName, LHash);
  end;
  { Hash falso para o usuario que nao existe: a conferencia custa o mesmo tempo. }
  GDummyHash := TFwkAuthCrypto.HashPassword(SecureRandomHex(16), 12);
  if GUsers.Count = 0 then
    GLog.Warn('Nenhum usuario valido em audit.users (AUDIT_USERS): o login do painel fica desligado. A coleta do log continua.')
  else
    GLog.Info(Format('Usuarios do painel: %d', [GUsers.Count]));
end;

function AuditUsersCount: Integer;
begin
  Result := GUsers.Count;
end;

function HashAuditPassword(const APassword: string): string;
begin
  Result := TFwkAuthCrypto.HashPassword(APassword, 12);
end;

{ Conta a tentativa na chave; True se ainda esta dentro do limite. ARetryAfterS = quando libera. }
function Allow(const AKey: string; const AMax: Integer; const AWindowMs: Int64; out ARetryAfterS: Integer): Boolean;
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

procedure AuditRecord(const AUser, AAction, AIp, ADetail: string);
begin
  try
    GDb.Execute('INSERT INTO access_audit (ts, username, action, ip, detail) VALUES (:ts, :u, :a, :ip, :d)',
      [TFwkParam.Create('ts', NowUtcMs), TFwkParam.Create('u', AUser), TFwkParam.Create('a', AAction),
       TFwkParam.Create('ip', Copy(AIp, 1, 64)), TFwkParam.Create('d', Copy(ADetail, 1, 300))]);
  except
    on E: Exception do
      GLog.Warn('Falha ao registrar acesso ao painel: ' + E.Message);
  end;
end;

{ O hash que vale para o usuario: o da troca feita no painel, se ela foi feita sobre o hash do .env atual; senao o do
  .env (o administrador gerou senhas novas pelo TramoDeploy depois da troca: a redefinicao vence). }
function EffectiveHash(const AName, AEnvHash: string): string;
var
  LRow: TFwkRow;
begin
  Result := AEnvHash;
  if GDb.QueryOne('SELECT hash, base_hash FROM password_overrides WHERE username = :u', [TFwkParam.Create('u', AName)], LRow) then
    try
      if string(LRow['base_hash']) = AEnvHash then
        Result := string(LRow['hash']);
    finally
      LRow.Free;
    end;
end;

{ A lista do Framework nao pega a variacao "palavra comum + numeros + simbolo" (medido: Password123! passava). Tirando
  numeros e simbolos, sobra uma palavra obvia ou quase nada? Entao e comum. }
function IsObviousBase(const APassword: string): Boolean;
const
  OBVIOUS: array[0..23] of string = ('password', 'passw', 'senha', 'admin', 'administrador', 'administrator', 'qwerty',
    'qwertyuiop', 'asdf', 'asdfgh', 'zxcvbn', 'abc', 'abcdef', 'tramo', 'auditoria', 'letmein', 'welcome', 'bemvindo',
    'mudar', 'trocar', 'teste', 'test', 'root', 'usuario');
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
    Exit(Pt('A senha pode ter no m\u00e1ximo 128 caracteres.'));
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
    Exit(Pt('Use letra min\u00fascula, letra mai\u00fascula, n\u00famero e s\u00edmbolo (ex.: ! @ # $ %).'));
  if (Length(AUser) >= 3) and (Pos(LowerCase(AUser), LowerCase(APassword)) > 0) then
    Exit(Pt('A senha n\u00e3o pode conter o nome do usu\u00e1rio.'));
  LRun := 1;
  for I := 2 to Length(APassword) do
  begin
    if APassword[I] = APassword[I - 1] then
      Inc(LRun)
    else
      LRun := 1;
    if LRun >= 4 then
      Exit(Pt('A senha n\u00e3o pode ter 4 caracteres iguais seguidos.'));
  end;
  if TFwkAuthCrypto.IsCommonPassword(APassword) or IsObviousBase(APassword) then
    Exit(Pt('Essa senha \u00e9 comum demais. Escolha outra.'));
  Result := '';
end;

function AuditChangePassword(const AUser, ACurrent, ANew, AIp, AKeepToken: string; out AReason: string;
  out ARetryAfterS: Integer): TChangeResult;
var
  LName, LEnvHash, LHash: string;
  LOk: Boolean;
begin
  AReason := '';
  ARetryAfterS := 0;
  LName := LowerCase(AUser);
  if not GUsers.TryGetValue(LName, LEnvHash) then
    Exit(crUnknownUser);
  { a conferencia da senha atual conta no mesmo limite do login (por usuario) }
  if not Allow('user:' + LName, USER_MAX, USER_WINDOW_MS, ARetryAfterS) then
  begin
    AuditRecord(LName, 'password_throttled', AIp, '');
    Exit(crThrottled);
  end;
  LHash := EffectiveHash(LName, LEnvHash);
  try
    LOk := TFwkAuthCrypto.VerifyPassword(ACurrent, LHash);
  except
    LOk := False;
  end;
  if not LOk then
  begin
    AuditRecord(LName, 'password_wrong_current', AIp, '');
    Exit(crWrongCurrent);
  end;
  ClearAttempts('user:' + LName);
  AReason := PasswordProblem(LName, ANew);
  if (AReason = '') and (ANew = ACurrent) then
    AReason := Pt('A senha nova precisa ser diferente da atual.');
  if AReason <> '' then
    Exit(crWeak);
  GDb.Execute('INSERT INTO password_overrides (username, hash, base_hash, changed_at, changed_ip) VALUES (:u, :h, :b, :t, :ip) ' +
    'ON CONFLICT(username) DO UPDATE SET hash = excluded.hash, base_hash = excluded.base_hash, ' +
    'changed_at = excluded.changed_at, changed_ip = excluded.changed_ip',
    [TFwkParam.Create('u', LName), TFwkParam.Create('h', TFwkAuthCrypto.HashPassword(ANew, 12)),
     TFwkParam.Create('b', LEnvHash), TFwkParam.Create('t', NowUtcMs), TFwkParam.Create('ip', Copy(AIp, 1, 64))]);
  { Quem estava logado com a senha antiga (outro computador) sai; esta sessao continua. }
  GDb.Execute('DELETE FROM sessions WHERE username = :u AND token_hash <> :keep',
    [TFwkParam.Create('u', LName), TFwkParam.Create('keep', Sha256Hex(AKeepToken))]);
  AuditRecord(LName, 'password_changed', AIp, '');
  Result := crOk;
end;

function AuditLogin(const AUser, APassword, AIp: string; out ASessionToken: string;
  out ARetryAfterS: Integer): TLoginResult;
var
  LName, LHash: string;
  LKnown, LOk: Boolean;
  LNow: Int64;
  LRetryUser: Integer;
begin
  ASessionToken := '';
  ARetryAfterS := 0;
  if GUsers.Count = 0 then
    Exit(lrDisabled);
  LName := LowerCase(Trim(Copy(AUser, 1, 60)));
  if not Allow('ip:' + AIp, IP_MAX, IP_WINDOW_MS, ARetryAfterS) then
  begin
    AuditRecord(LName, 'login_throttled', AIp, 'ip');
    Exit(lrThrottled);
  end;
  if not Allow('user:' + LName, USER_MAX, USER_WINDOW_MS, LRetryUser) then
  begin
    ARetryAfterS := LRetryUser;
    AuditRecord(LName, 'login_throttled', AIp, 'user');
    Exit(lrThrottled);
  end;
  LKnown := GUsers.TryGetValue(LName, LHash);
  if LKnown then
    LHash := EffectiveHash(LName, LHash)
  else
    LHash := GDummyHash;
  try
    LOk := TFwkAuthCrypto.VerifyPassword(APassword, LHash) and LKnown;
  except
    LOk := False;
  end;
  if not LOk then
  begin
    AuditRecord(LName, 'login_failed', AIp, '');
    Exit(lrInvalid);
  end;
  ClearAttempts('user:' + LName);
  ASessionToken := SecureRandomHex(COOKIE_TOKEN_BYTES);
  LNow := NowUtcMs;
  GDb.Execute('INSERT INTO sessions (token_hash, username, created_at, last_seen, expires_at, ip) ' +
    'VALUES (:h, :u, :now, :now2, :exp, :ip)',
    [TFwkParam.Create('h', Sha256Hex(ASessionToken)), TFwkParam.Create('u', LName),
     TFwkParam.Create('now', LNow), TFwkParam.Create('now2', LNow), TFwkParam.Create('exp', LNow + GSessionMaxMs),
     TFwkParam.Create('ip', Copy(AIp, 1, 64))]);
  AuditRecord(LName, 'login', AIp, '');
  Result := lrOk;
end;

function AuditSessionUser(const AToken: string): string;
var
  LRow: TFwkRow;
  LNow: Int64;
  LHash: string;
begin
  Result := '';
  if (Length(AToken) <> COOKIE_TOKEN_BYTES * 2) then
    Exit;
  LHash := Sha256Hex(AToken);
  LNow := NowUtcMs;
  if not GDb.QueryOne('SELECT username, last_seen, expires_at FROM sessions WHERE token_hash = :h',
    [TFwkParam.Create('h', LHash)], LRow) then
    Exit;
  try
    if (LNow > Int64(LRow['expires_at'])) or (LNow - Int64(LRow['last_seen']) > GSessionIdleMs) then
    begin
      GDb.Execute('DELETE FROM sessions WHERE token_hash = :h', [TFwkParam.Create('h', LHash)]);
      Exit;
    end;
    Result := string(LRow['username']);
  finally
    LRow.Free;
  end;
  { Renova o "visto por ultimo" no maximo a cada minuto (evita uma gravacao por pedido). }
  GDb.Execute('UPDATE sessions SET last_seen = :now WHERE token_hash = :h AND last_seen < :lim',
    [TFwkParam.Create('now', LNow), TFwkParam.Create('h', LHash), TFwkParam.Create('lim', LNow - 60000)]);
end;

procedure AuditLogout(const AToken: string);
begin
  if AToken <> '' then
    GDb.Execute('DELETE FROM sessions WHERE token_hash = :h', [TFwkParam.Create('h', Sha256Hex(AToken))]);
end;

initialization
  GUsers := TDictionary<string, string>.Create;
  GThrottleLock := TCriticalSection.Create;
  GAttempts := TObjectDictionary<string, TList<Int64>>.Create([doOwnsValues]);

finalization
  GAttempts.Free;
  GThrottleLock.Free;
  GUsers.Free;

end.
