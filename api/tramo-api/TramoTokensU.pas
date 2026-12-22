unit TramoTokensU;

// Tokens de uso unico (confirmar e-mail, recuperar senha) em auth.one_time_tokens.
// O token e gerado no Postgres (pgcrypto, aleatorio forte) e so o HASH SHA-256 fica gravado; o token em si so existe no
// e-mail. Consumir e atomico (UPDATE ... RETURNING): dois cliques ao mesmo tempo no link, um deles falha.
// Tudo recebe a transacao do chamador: criar o token junto do cadastro, ou consumir junto da troca de senha, e uma
// operacao so (se a troca falhar, o token nao e gasto).

interface

uses
  Fwk.Database;

const
  TOKEN_CONFIRMATION = 'confirmation';
  TOKEN_RECOVERY = 'recovery';

{ Cria um token novo e invalida os anteriores ainda abertos do mesmo tipo. Devolve False, sem criar, se este usuario
  pediu cedo demais (menos de 60 s desde o ultimo) ou demais (5 na ultima hora): protege contra enxurrada de e-mails. }
function IssueToken(const ATx: IFwkTransaction; const AUserId, AKind: string; const ATtlSeconds: Integer;
  out AToken: string): Boolean;

{ Gasta o token se ele existe, e do tipo certo, nao foi usado e nao venceu. Devolve o id do usuario. }
function ConsumeToken(const ATx: IFwkTransaction; const AToken, AKind: string; out AUserId: string): Boolean;

{ Link do convite de equipe (auth.invite_tokens, ligado ao perfil pendente). Criar invalida os links anteriores do mesmo
  convite. Sem limite por minuto: quem cria e quem convida, logado e com permissao. }
procedure IssueInviteToken(const ATx: IFwkTransaction; const AProfileId: string; const ATtlSeconds: Integer;
  out AToken: string);

{ O perfil do convite, se o link existe, nao foi usado e nao venceu. AConsume = True gasta o link (atomico). }
function FindInviteToken(const ATx: IFwkTransaction; const AToken: string; const AConsume: Boolean;
  out AProfileId: string): Boolean;

implementation

uses
  System.SysUtils,
  TramoGlobalsU,
  TramoDbU;

function IssueToken(const ATx: IFwkTransaction; const AUserId, AKind: string; const ATtlSeconds: Integer;
  out AToken: string): Boolean;
var
  LRow: TFwkRow;
  LRecent, LHour: Integer;
begin
  Result := False;
  AToken := '';
  if not GDb.QueryOne(
    'SELECT CAST(count(*) FILTER (WHERE created_at > now() - interval ''60 seconds'') AS text) AS recent, ' +
    'CAST(count(*) AS text) AS hour FROM auth.one_time_tokens ' +
    'WHERE user_id = CAST(:uid AS uuid) AND kind = :kind AND created_at > now() - interval ''1 hour''',
    [TFwkParam.Create('uid', AUserId), TFwkParam.Create('kind', AKind)], LRow, ATx) then
    Exit;
  try
    LRecent := StrToIntDef(VarText(LRow['recent']), 0);
    LHour := StrToIntDef(VarText(LRow['hour']), 0);
  finally
    LRow.Free;
  end;
  if (LRecent > 0) or (LHour >= 5) then
    Exit;

  GDb.Execute('UPDATE auth.one_time_tokens SET used_at = now() ' +
    'WHERE user_id = CAST(:uid AS uuid) AND kind = :kind AND used_at IS NULL',
    [TFwkParam.Create('uid', AUserId), TFwkParam.Create('kind', AKind)], ATx);

  if not GDb.QueryOne('SELECT encode(extensions.gen_random_bytes(32), ''hex'') AS token', nil, LRow, ATx) then
    Exit;
  try
    AToken := VarText(LRow['token']);
  finally
    LRow.Free;
  end;

  GDb.Execute(
    'INSERT INTO auth.one_time_tokens (user_id, kind, token_hash, expires_at) ' +
    'VALUES (CAST(:uid AS uuid), :kind, encode(extensions.digest(CAST(:token AS text), ''sha256''), ''hex''), ' +
    'now() + CAST(:ttl AS integer) * interval ''1 second'')',
    [TFwkParam.Create('uid', AUserId), TFwkParam.Create('kind', AKind), TFwkParam.Create('token', AToken),
     TFwkParam.CreateInt('ttl', ATtlSeconds)], ATx);
  Result := True;
end;

function ConsumeToken(const ATx: IFwkTransaction; const AToken, AKind: string; out AUserId: string): Boolean;
var
  LRow: TFwkRow;
begin
  AUserId := '';
  { Formato esperado: 64 caracteres hexa. Qualquer outra coisa nem vai ao banco. }
  if (Length(AToken) <> 64) or (Trim(AToken) <> AToken) then
    Exit(False);
  Result := GDb.QueryOne(
    'UPDATE auth.one_time_tokens SET used_at = now() ' +
    'WHERE token_hash = encode(extensions.digest(CAST(:token AS text), ''sha256''), ''hex'') ' +
    'AND kind = :kind AND used_at IS NULL AND expires_at > now() RETURNING CAST(user_id AS text) AS user_id',
    [TFwkParam.Create('token', AToken), TFwkParam.Create('kind', AKind)], LRow, ATx);
  if Result then
    try
      AUserId := VarText(LRow['user_id']);
    finally
      LRow.Free;
    end;
end;

procedure IssueInviteToken(const ATx: IFwkTransaction; const AProfileId: string; const ATtlSeconds: Integer;
  out AToken: string);
var
  LRow: TFwkRow;
begin
  AToken := '';
  GDb.Execute('UPDATE auth.invite_tokens SET used_at = now() WHERE profile_id = CAST(:pid AS uuid) AND used_at IS NULL',
    [TFwkParam.Create('pid', AProfileId)], ATx);
  if not GDb.QueryOne('SELECT encode(extensions.gen_random_bytes(32), ''hex'') AS token', nil, LRow, ATx) then
    Exit;
  try
    AToken := VarText(LRow['token']);
  finally
    LRow.Free;
  end;
  GDb.Execute(
    'INSERT INTO auth.invite_tokens (profile_id, token_hash, expires_at) ' +
    'VALUES (CAST(:pid AS uuid), encode(extensions.digest(CAST(:token AS text), ''sha256''), ''hex''), ' +
    'now() + CAST(:ttl AS integer) * interval ''1 second'')',
    [TFwkParam.Create('pid', AProfileId), TFwkParam.Create('token', AToken), TFwkParam.CreateInt('ttl', ATtlSeconds)],
    ATx);
end;

function FindInviteToken(const ATx: IFwkTransaction; const AToken: string; const AConsume: Boolean;
  out AProfileId: string): Boolean;
const
  MATCH = 'token_hash = encode(extensions.digest(CAST(:token AS text), ''sha256''), ''hex'') ' +
    'AND used_at IS NULL AND expires_at > now()';
var
  LRow: TFwkRow;
  LSql: string;
begin
  AProfileId := '';
  if (Length(AToken) <> 64) or (Trim(AToken) <> AToken) then
    Exit(False);
  if AConsume then
    LSql := 'UPDATE auth.invite_tokens SET used_at = now() WHERE ' + MATCH + ' RETURNING CAST(profile_id AS text) AS pid'
  else
    LSql := 'SELECT CAST(profile_id AS text) AS pid FROM auth.invite_tokens WHERE ' + MATCH;
  Result := GDb.QueryOne(LSql, [TFwkParam.Create('token', AToken)], LRow, ATx);
  if Result then
    try
      AProfileId := VarText(LRow['pid']);
    finally
      LRow.Free;
    end;
end;

end.
