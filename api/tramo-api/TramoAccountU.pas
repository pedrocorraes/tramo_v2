unit TramoAccountU;

// Contas de acesso (auth.users): busca, cadastro e login. A API e dona de auth.users (decisao do projeto): o
// INSERT do cadastro dispara handle_new_user, que cria o escritorio e o perfil owner. Senhas bcrypt do Supabase
// ($2a$06$ e $2a$10$) verificam sem reset; novos hashes saem $2a$12$.
// Com tramo.require_email_confirmation (padrao), o cadastro nasce NAO confirmado, manda um link por e-mail e o login so
// entra depois de confirmar. E isso que torna seguro o gatilho adotar convite de equipe pelo e-mail.

interface

uses
  System.SysUtils,
  Fwk.Auth,
  TramoUtilU;

type
  TTramoAccount = record
    Id: string;
    Email: string;
    PasswordHash: string;
    Banned: Boolean;
    { profiles.is_active; quem nao tem perfil (convidado do portal) conta como ativo }
    Active: Boolean;
    { auth.users.email_confirmed_at preenchido }
    Confirmed: Boolean;
  end;

  TTramoRegistration = record
    UserId: string;
    ConfirmationRequired: Boolean;
  end;

{ tramo.require_email_confirmation (padrao true). }
function RequireEmailConfirmation: Boolean;

function FindAccountByEmail(const AEmail: string; out AAccount: TTramoAccount): Boolean;
function FindAccountById(const AId: string; out AAccount: TTramoAccount): Boolean;

{ Politica de senha: minimo auth.password.min_length e no maximo 72 (o bcrypt ignora o resto). 400 se nao cumprir. }
procedure ValidatePassword(const APassword: string);

{ Cadastro. Valida e-mail/senha; recusa e-mail ja cadastrado (409). Com confirmacao exigida, cria o token e manda o
  e-mail em segundo plano; sem ela, a conta ja nasce confirmada. }
{ As duas caixinhas do cadastro, cada uma 'true', 'false' ou '' (a tela nao perguntou: convite, versao antiga do app).
  AContactConsent (e-mails sobre o uso da conta) e obrigatoria: 'false' recusa o cadastro. ANewsConsent (novidades) e
  opcional. Ficam na conta, com a data e a versao do texto mostrado (LGPD: provar o que foi aceito e quando). }
function RegisterAccount(const AEmail, APassword, AName, AContactConsent, ANewsConsent, AOfficeName: string): TTramoRegistration;

{ Login por e-mail e senha. Conta arquivada ou bloqueada falha com a mesma mensagem de senha errada. Conta ainda nao
  confirmada falha com 403 AUTH-EMAIL-NOT-CONFIRMED, mas so DEPOIS de a senha estar certa (nao revela a conta). }
function LoginWithPassword(const AEmail, APassword, AClientIp: string): TFwkTokenPair;

{ Tira o bloqueio de login da conta e zera a contagem de erros e o escalonamento (15 min, 1 h, 24 h). Chamado ao
  redefinir a senha: quem prova a caixa de e-mail recupera o acesso na hora. }
procedure ClearLoginLockout(const AEmail: string);

{ O erro do bloqueio da conta (o mesmo 429 AUTH-004, com o data), ou nil se a conta nao esta bloqueada; o chamador
  libera. Usado pelo limite por IP do login: com a conta bloqueada, a pessoa ve quando sera liberada, e nao so "tente de
  novo em N segundos". }
function LoginLockError(const AEmail: string): ETramoHttp;

implementation

uses
  System.JSON,
  System.Rtti,
  System.Math,
  System.DateUtils,
  Fwk.Auth.Errors,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoMailU,
  TramoTokensU;

const
  SQL_ACCOUNT =
    'SELECT CAST(u.id AS text) AS id, u.email AS email, coalesce(u.encrypted_password, '''') AS password_hash, ' +
    'CAST((u.banned_until IS NOT NULL AND u.banned_until > now()) AS text) AS banned, ' +
    { is_active vem de app.profile_active (013): a consulta roda sem identidade e o tramo_app nao le public.profiles. }
    'CAST(coalesce(app.profile_active(u.id), true) AS text) AS active, ' +
    'CAST(u.email_confirmed_at IS NOT NULL AS text) AS confirmed ' +
    'FROM auth.users u ';

function RequireEmailConfirmation: Boolean;
begin
  Result := GCfg.GetBoolean('tramo.require_email_confirmation', True);
end;

function ReadAccount(const AWhere: string; const AParams: TArray<TFwkParam>; out AAccount: TTramoAccount): Boolean;
var
  LRow: TFwkRow;
begin
  AAccount := Default(TTramoAccount);
  Result := GDb.QueryOne(SQL_ACCOUNT + AWhere, AParams, LRow);
  if not Result then
    Exit;
  try
    AAccount.Id := VarText(LRow['id']);
    AAccount.Email := VarText(LRow['email']);
    AAccount.PasswordHash := VarText(LRow['password_hash']);
    AAccount.Banned := SameText(VarText(LRow['banned']), 'true');
    AAccount.Active := SameText(VarText(LRow['active']), 'true');
    AAccount.Confirmed := SameText(VarText(LRow['confirmed']), 'true');
  finally
    LRow.Free;
  end;
end;

function FindAccountByEmail(const AEmail: string; out AAccount: TTramoAccount): Boolean;
begin
  Result := ReadAccount('WHERE lower(u.email) = :e AND u.deleted_at IS NULL',
    [TFwkParam.Create('e', LowerCase(Trim(AEmail)))], AAccount);
end;

function FindAccountById(const AId: string; out AAccount: TTramoAccount): Boolean;
begin
  if not IsUuid(AId) then
  begin
    AAccount := Default(TTramoAccount);
    Exit(False);
  end;
  Result := ReadAccount('WHERE u.id = CAST(:id AS uuid) AND u.deleted_at IS NULL',
    [TFwkParam.Create('id', AId)], AAccount);
end;

function InvalidCredentials: ETramoHttp;
begin
  Result := ETramoHttp.Create(401, 'AUTH-003', Pt('Credenciais inv\u00e1lidas'));
end;

procedure ValidatePassword(const APassword: string);
var
  LMinLen: Integer;
begin
  LMinLen := Round(GCfg.GetNumber('auth.password.min_length', 8));
  if Length(APassword) < LMinLen then
    raise ETramoHttp.Create(400, 'VAL-001', Format(Pt('A senha precisa ter pelo menos %d caracteres'), [LMinLen]));
  if Length(APassword) > 72 then
    { bcrypt ignora tudo depois de 72 bytes: recusa em vez de aceitar uma senha que nao vale por inteiro }
    raise ETramoHttp.Create(400, 'VAL-002', Pt('A senha pode ter no m\u00e1ximo 72 caracteres'));
end;

{ ---------- bloqueio por excesso de tentativas ---------- }

{ Regra (Fwk.Auth): 10 senhas erradas em 60 s trancam a conta. Dentro de 24 h, o 1o bloqueio dura 15 min, o 2o 1 h e
  do 3o em diante 24 h. Redefinir a senha destranca e zera a contagem (ClearLoginLockout). A tela e o e-mail dizem
  qual bloqueio e, quando a conta sera liberada e quanto duraria o proximo. }

const
  { Chaves que o Framework grava no cache (Redis) para a chave de bloqueio 'login:' + e-mail: Fwk.RateLimiter.Block
    guarda em 'rl:block:...' o FIM do bloqueio (relogio do servidor); Fwk.Auth conta os erros e o escalonamento. A
    interface do limitador so diz SE esta bloqueado, por isso o horario e lido daqui. }
  LOCK_BLOCK_KEY = 'rl:block:login:';
  LOCK_FAIL_KEY = 'auth:loginfail:login:';
  LOCK_TIER_KEY = 'auth:lockouttier:login:';
  { Nivel do bloqueio em curso (1, 2 ou 3), gravado na tentativa que tranca, com a validade do bloqueio. Tambem marca
    "aviso ja enviado": um e-mail por bloqueio, nao um por tentativa. }
  LOCK_INFO_KEY = 'tramo:lock:';

{ Segundos que faltam no bloqueio (0 = livre ou desconhecido). }
function LockoutSecondsLeft(const AKey: string): Integer;
var
  LVal: TValue;
begin
  Result := 0;
  try
    if GCache.TryGet(LOCK_BLOCK_KEY + AKey, LVal) then
      Result := Max(1, SecondsBetween(Now, LVal.AsType<TDateTime>));
  except
    on E: Exception do
      GLog.Error('Falha ao ler o bloqueio de login: ' + E.ClassName + ': ' + E.Message);
  end;
end;

{ Nivel pela duracao do bloqueio: ate 15 min = 1, ate 1 h = 2, mais = 3 (folga de 1 min para o relogio). }
function LockoutTierOf(const ASeconds: Integer): Integer;
begin
  if ASeconds <= 16 * 60 then
    Result := 1
  else if ASeconds <= 61 * 60 then
    Result := 2
  else
    Result := 3;
end;

{ Nivel do bloqueio em curso: o gravado na tentativa que trancou; sem ele (bloqueio de antes desta versao), pelo tempo
  que falta. }
function LockoutTier(const AKey: string; const ASecondsLeft: Integer): Integer;
var
  LVal: TValue;
begin
  Result := LockoutTierOf(ASecondsLeft);
  try
    if GCache.TryGet(LOCK_INFO_KEY + AKey, LVal) then
      Result := EnsureRange(Integer(LVal.AsType<Int64>), 1, 3);
  except
    on E: Exception do
      GLog.Error('Falha ao ler o nivel do bloqueio: ' + E.ClassName + ': ' + E.Message);
  end;
end;

{ Fim do bloqueio daqui a ASeconds. AUntilText = "as 14:35" (hoje) ou "em 03/11/2026 as 14:35" no fuso configurado
  (tramo.timezone): texto do e-mail e reserva da tela. AUntilUtc = o mesmo instante em ISO UTC, que a tela mostra no
  fuso do aparelho da pessoa. }
procedure LockoutTimes(const ASeconds: Integer; out AUntilText, AUntilUtc: string);
var
  LRow: TFwkRow;
begin
  AUntilText := '';
  AUntilUtc := '';
  if not GDb.QueryOne(
    'SELECT to_char(x.t, ''HH24:MI'') AS h, to_char(x.t, ''DD/MM/YYYY'') AS d, ' +
    'CAST(CAST(x.t AS date) = CAST(timezone(CAST(:tz AS text), now()) AS date) AS text) AS hoje, ' +
    'to_char(x.u, ''YYYY-MM-DD"T"HH24:MI:SS"Z"'') AS utc ' +
    'FROM (SELECT timezone(CAST(:tz AS text), y.f) AS t, timezone(''UTC'', y.f) AS u ' +
    'FROM (SELECT now() + make_interval(secs => CAST(:s AS double precision)) AS f) y) x',
    [TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo')), TFwkParam.Create('s', ASeconds)], LRow) then
    Exit;
  try
    if SameText(VarText(LRow['hoje']), 'true') then
      AUntilText := Pt('\u00e0s ') + VarText(LRow['h'])
    else
      AUntilText := 'em ' + VarText(LRow['d']) + Pt(' \u00e0s ') + VarText(LRow['h']);
    AUntilUtc := VarText(LRow['utc']);
  finally
    LRow.Free;
  end;
end;

{ 429 com o nivel, o horario da liberacao e a regra do proximo bloqueio. O link de redefinicao vai so no e-mail de
  aviso. O texto e o mesmo exista a conta ou nao (o Framework tranca tambem e-mail desconhecido): nao revela quem tem
  conta. }
function AccountLocked(const AKey: string): ETramoHttp;
var
  LLeft, LTier: Integer;
  LUntil, LUtc: string;
  LData: TJSONObject;
begin
  LUntil := '';
  LUtc := '';
  LLeft := LockoutSecondsLeft(AKey);
  LTier := LockoutTier(AKey, LLeft);
  if LLeft > 0 then
    try
      LockoutTimes(LLeft, LUntil, LUtc);
    except
      on E: Exception do
        GLog.Error('Falha ao formatar o fim do bloqueio: ' + E.ClassName + ': ' + E.Message);
    end;
  { data: o nivel e o fim em UTC, para a tela mostrar no fuso do aparelho (o texto fica no fuso configurado). }
  LData := TJSONObject.Create;
  LData.AddPair('tier', TJSONNumber.Create(LTier));
  if LUtc <> '' then
    LData.AddPair('locked_until', LUtc)
  else
    LData.AddPair('locked_until', TJSONNull.Create);
  Result := ETramoHttp.CreateData(429, cErrAUTH004, LockoutMessage(LTier, LUntil), LData);
end;

function LoginLockError(const AEmail: string): ETramoHttp;
var
  LKey: string;
begin
  Result := nil;
  LKey := LowerCase(Trim(AEmail));
  if (LKey = '') or not GRateLimiter.IsBlocked('login:' + LKey) then
    Exit;
  Result := AccountLocked(LKey);
end;

{ Avisa a dona da conta: qual bloqueio e, quando sera liberada, a regra do proximo e um link de redefinicao (que
  destranca). Nunca falha para o chamador; o e-mail sai em segundo plano. }
procedure NotifyLockout(const AAccount: TTramoAccount; const ATier, ASecondsLeft: Integer);
var
  LToken, LUntil, LUtc: string;
begin
  try
    LToken := '';
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      begin
        IssueToken(ATx, AAccount.Id, TOKEN_RECOVERY, Round(GCfg.GetNumber('tramo.reset_token_ttl_s', 3600)), LToken);
      end);
    if LToken <> '' then
    begin
      LockoutTimes(ASecondsLeft, LUntil, LUtc);
      SendLockoutMailAsync(AAccount.Email, LToken, ATier, LUntil);
    end;
  except
    on E: Exception do
      GLog.Error('Falha ao avisar o bloqueio da conta: ' + E.ClassName + ': ' + E.Message);
  end;
end;

{ A tentativa errada acabou de trancar a conta: grava o nivel deste bloqueio e avisa por e-mail quem tem conta. Registro
  com o MESMO nivel = outra tentativa simultanea ja avisou deste bloqueio (nao repete o e-mail); com outro nivel = sobra
  de um bloqueio anterior (substitui). }
procedure RegisterNewLockout(const AKey: string; const AAccount: TTramoAccount; const AHasAccount: Boolean);
var
  LLeft, LTier: Integer;
  LVal: TValue;
begin
  try
    LLeft := LockoutSecondsLeft(AKey);
    if LLeft <= 0 then
      Exit;
    LTier := LockoutTierOf(LLeft);
    if GCache.TryGet(LOCK_INFO_KEY + AKey, LVal) and (LVal.AsType<Int64> = LTier) then
      Exit;
    GCache.Store(LOCK_INFO_KEY + AKey, TValue.From<Int64>(LTier), LLeft);
    if AHasAccount then
      NotifyLockout(AAccount, LTier, LLeft);
  except
    on E: Exception do
      GLog.Error('Falha ao registrar o bloqueio da conta: ' + E.ClassName + ': ' + E.Message);
  end;
end;

procedure ClearLoginLockout(const AEmail: string);
var
  LKey: string;
begin
  LKey := LowerCase(Trim(AEmail));
  GRateLimiter.Unblock('login:' + LKey);
  GCache.DeleteMany([LOCK_FAIL_KEY + LKey, LOCK_TIER_KEY + LKey, LOCK_INFO_KEY + LKey]);
end;

{ GAuth.Login com o bloqueio traduzido: conta ja trancada (AUTH-004) ou trancada AGORA por esta tentativa errada
  (o Framework responde AUTH-003 e grava o bloqueio) viram 429 com o horario; no segundo caso sai o e-mail de aviso. }
function GuardedLogin(const AUsername, APassword, AKey: string; const AAccount: TTramoAccount;
  const AHasAccount: Boolean): TFwkTokenPair;
begin
  try
    Result := GAuth.Login(TFwkCredentials.Create(AUsername, APassword, AKey));
  except
    on E: EFwkAuthModuleError do
    begin
      if SameText(E.Code, cErrAUTH004) then
        raise AccountLocked(AKey);
      if SameText(E.Code, cErrAUTH003) and GRateLimiter.IsBlocked('login:' + AKey) then
      begin
        RegisterNewLockout(AKey, AAccount, AHasAccount);
        raise AccountLocked(AKey);
      end;
      raise;
    end;
  end;
end;

function LoginWithPassword(const AEmail, APassword, AClientIp: string): TFwkTokenPair;
var
  LAccount: TTramoAccount;
  LEmail, LockoutKey: string;
begin
  LEmail := LowerCase(Trim(AEmail));
  { O Auth do Framework limita tentativas por ClientIp quando ele e informado (10 erros em 60 s = bloqueio de 15 min,
    depois 1 h, depois 24 h). Atras do nginx todo mundo chega com o mesmo IP: um IP so bloquearia o login de TODOS.
    Por isso a chave e a conta (o e-mail), nao o IP. O limite por IP fica no TramoMiddlewareU (tramo.auth_ip_limit). }
  LockoutKey := LEmail;
  if FindAccountByEmail(LEmail, LAccount) then
  begin
    { Bloqueada/arquivada: nao chama o Auth do Framework. Ele guarda o cadastro em memoria e aceitaria quem ja fez
      login antes de ser arquivado. }
    if LAccount.Banned or (not LAccount.Active) or (LAccount.PasswordHash = '') then
      raise InvalidCredentials;
    { O hash vem do SQL (fonte da verdade) e e carregado no modulo antes de cada login: troca de senha vale na hora. }
    GAuth.RegisterUser(LAccount.Id, LAccount.Email, LAccount.PasswordHash);
    Result := GuardedLogin(LAccount.Email, APassword, LockoutKey, LAccount, True);
    if RequireEmailConfirmation and (not LAccount.Confirmed) then
    begin
      { Senha certa, e-mail nao confirmado: desfaz a sessao que acabou de nascer. }
      GAuth.Logout(Result.AccessToken);
      GAuth.Logout(Result.RefreshToken);
      raise ETramoHttp.Create(403, 'AUTH-EMAIL-NOT-CONFIRMED',
        Pt('Confirme seu e-mail para entrar. Enviamos um link para a sua caixa de entrada.'));
    end;
    GDb.Execute('UPDATE auth.users SET last_sign_in_at = now() WHERE id = CAST(:id AS uuid)',
      [TFwkParam.Create('id', LAccount.Id)]);
    { Hash migrado com custo menor que o atual ($2a$06$... vindo do Supabase, SEGURANCA.md S6): com a senha certa em maos,
      grava de novo no custo configurado. So troca se o hash ainda e o mesmo (outra troca de senha no meio vence). }
    if StrToIntDef(Copy(LAccount.PasswordHash, 5, 2), 0) < Round(GCfg.GetNumber('auth.password.bcrypt_cost', 12)) then
      GDb.Execute('UPDATE auth.users SET encrypted_password = :h WHERE id = CAST(:id AS uuid) AND encrypted_password = :old',
        [TFwkParam.Create('h', GAuth.HashPassword(APassword)), TFwkParam.Create('id', LAccount.Id),
         TFwkParam.Create('old', LAccount.PasswordHash)]);
  end
  else
    { E-mail desconhecido: passa pelo mesmo caminho (mesmo erro, mesmo limite de tentativas). }
    Result := GuardedLogin(LEmail, APassword, LockoutKey, LAccount, False);
end;

function RegisterAccount(const AEmail, APassword, AName, AContactConsent, ANewsConsent, AOfficeName: string): TTramoRegistration;
var
  LId, LHash, LMeta, LConfirm, LEmail, LToken: string;
  LMetaObj: TJSONObject;
  LRequire, LAllowAdoption: Boolean;
begin
  LEmail := LowerCase(Trim(AEmail));
  if not IsEmail(LEmail) then
    raise ETramoHttp.Create(400, 'VAL-EMAIL', Pt('E-mail inv\u00e1lido'));
  ValidatePassword(APassword);
  if AContactConsent = 'false' then
    raise ETramoHttp.Create(422, 'VAL-CONSENT', Pt('Para criar a conta, \u00e9 preciso permitir os e-mails sobre o uso do Tramo'));
  if Length(Trim(AOfficeName)) > 200 then
    raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Nome grande demais'));

  LRequire := RequireEmailConfirmation;
  { Adotar convite de pessoa que so digitou o e-mail so e seguro se a conta nao entra antes de provar a caixa de e-mail. }
  LAllowAdoption := GCfg.GetBoolean('tramo.allow_invite_adoption', True) and LRequire;

  LId := NewUuid;
  LHash := GAuth.HashPassword(APassword);
  LMetaObj := TJSONObject.Create;
  try
    LMetaObj.AddPair('name', Trim(AName));
    { opcional: o gatilho name_new_office (020) usa no escritorio que nasce com a conta }
    if Trim(AOfficeName) <> '' then
      LMetaObj.AddPair('office_name', Trim(AOfficeName));
    if AContactConsent <> '' then
      LMetaObj.AddPair('contact_consent', TJSONBool.Create(AContactConsent = 'true'));
    if ANewsConsent <> '' then
      LMetaObj.AddPair('news_consent', TJSONBool.Create(ANewsConsent = 'true'));
    if (AContactConsent <> '') or (ANewsConsent <> '') then
    begin
      LMetaObj.AddPair('contact_consent_at', DateToISO8601(Now, False));
      { mudar junto com o texto das caixinhas em app/src/pages/Register.tsx }
      LMetaObj.AddPair('contact_consent_version', 'contato-2026-12');
    end;
    LMeta := LMetaObj.ToJSON;
  finally
    LMetaObj.Free;
  end;
  if LRequire then
    LConfirm := 'false'
  else
    LConfirm := 'true';
  LToken := '';

  try
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        { Primeiro: e-mail que ja tem conta e "ja cadastrado" (e o erro certo a mostrar). }
        if GDb.QueryOne('SELECT CAST(id AS text) AS id, CAST(email_confirmed_at IS NOT NULL AS text) AS confirmed ' +
          'FROM auth.users WHERE lower(email) = :e AND deleted_at IS NULL',
          [TFwkParam.Create('e', LEmail)], LRow, ATx) then
        begin
          try
            if (not LRequire) or (VarText(LRow['confirmed']) = 'true') then
              raise ETramoHttp.Create(409, 'AUTH-EMAIL-EXISTS', Pt('Este e-mail j\u00e1 est\u00e1 cadastrado'));
            LId := VarText(LRow['id']);
          finally
            LRow.Free;
          end;
          { Conta ainda sem confirmar: quem se cadastra de novo troca a senha e recebe um link novo (o anterior deixa de
            valer). Como a confirmacao exige a senha, quem cadastrou o e-mail de outra pessoa nao consegue mais entrar. }
          GDb.Execute('UPDATE auth.users SET encrypted_password = :hash, raw_user_meta_data = CAST(:meta AS jsonb), ' +
            'updated_at = now() WHERE id = CAST(:id AS uuid)',
            [TFwkParam.Create('hash', LHash), TFwkParam.Create('meta', LMeta), TFwkParam.Create('id', LId)], ATx);
          IssueToken(ATx, LId, TOKEN_CONFIRMATION, Round(GCfg.GetNumber('tramo.confirm_token_ttl_s', 86400)), LToken);
          Exit;
        end;
        { Convite de equipe = perfil com escritorio e SEM login em auth.users. O gatilho handle_new_user adota esse
          perfil pelo e-mail de quem se cadastra. }
        if not LAllowAdoption then
          if GDb.QueryOne('SELECT 1 AS x WHERE app.pending_invite_for_email(:e)',
            [TFwkParam.Create('e', LEmail)], LRow, ATx) then
          begin
            LRow.Free;
            raise ETramoHttp.Create(409, 'AUTH-INVITE-VERIFY',
              Pt('Este e-mail tem um convite pendente. O aceite de convite exige confirma\u00e7\u00e3o de e-mail, ' +
                 'que est\u00e1 desligada nesta instala\u00e7\u00e3o'));
          end;
        GDb.Execute(
          'INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data) ' +
          'VALUES (CAST(:id AS uuid), :email, :hash, CASE WHEN :confirm = ''true'' THEN now() ELSE NULL END, ' +
          'CAST(:meta AS jsonb))',
          [TFwkParam.Create('id', LId), TFwkParam.Create('email', LEmail), TFwkParam.Create('hash', LHash),
           TFwkParam.Create('confirm', LConfirm), TFwkParam.Create('meta', LMeta)], ATx);
        if LRequire then
          IssueToken(ATx, LId, TOKEN_CONFIRMATION, Round(GCfg.GetNumber('tramo.confirm_token_ttl_s', 86400)), LToken);
      end);
  except
    on E: ETramoHttp do
      raise;
    on E: Exception do
      if PgSqlState(E) = '23505' then
        raise ETramoHttp.Create(409, 'AUTH-EMAIL-EXISTS', Pt('Este e-mail j\u00e1 est\u00e1 cadastrado'))
      else
        raise;
  end;

  { Depois do commit: a conta ja existe. Se o e-mail falhar, a pessoa pede o reenvio. }
  if LToken <> '' then
    SendTokenMailAsync(mkConfirmation, LEmail, LToken);
  Result.UserId := LId;
  Result.ConfirmationRequired := LRequire;
end;

end.
