unit TramoAuthFlowsU;

// Fluxos de e-mail e senha: confirmar e-mail, reenviar confirmacao, esquecer a senha, redefinir, trocar.
// Regras:
//  - "Esqueci a senha" e "reenviar confirmacao" respondem SEMPRE igual (existindo a conta ou nao) e o e-mail sai em
//    segundo plano: nem o texto nem o tempo de resposta revelam quem tem conta (anti-enumeracao).
//  - Token e de uso unico, tem validade e so o hash fica no banco. Pedir link novo invalida o anterior.
//  - Redefinir a senha derruba todas as sessoes da pessoa e confirma o e-mail (provou que le a caixa).
//  - Aceitar o convite de equipe pelo link do e-mail tambem prova a caixa: a conta nasce confirmada e ja entra, sem o
//    passo "confirme o seu e-mail".

interface

uses
  Fwk.Auth;

type
  { O que a tela do convite mostra antes do aceite. }
  TTramoInvitation = record
    Email: string;
    FullName: string;
    OfficeName: string;
    RoleLabel: string;
  end;

{ Se a conta existe e esta ativa, manda o link de redefinicao. Nunca falha para o chamador. }
procedure RequestPasswordReset(const AEmail: string);

{ Se a conta existe, nao esta confirmada e esta ativa, manda um link de confirmacao novo. Nunca falha para o chamador. }
procedure RequestConfirmationResend(const AEmail: string);

{ Confirma o e-mail pelo token e pela senha do cadastro. Devolve o e-mail confirmado. 400 AUTH-TOKEN-INVALID se o token
  e invalido, usado ou vencido; 400 AUTH-CONFIRM-PASSWORD sem senha e AUTH-WRONG-PASSWORD com senha errada. }
function VerifyEmailToken(const AToken, APassword: string): string;

{ Define a senha nova pelo token de recuperacao e derruba as sessoes. 400 se o token ou a senha nao servem. }
procedure ResetPasswordWithToken(const AToken, ANewPassword: string);

{ Troca a senha de quem esta logado (confere a atual). Derruba as outras sessoes e devolve uma sessao nova. }
function ChangePassword(const AUserId, ACurrentPassword, ANewPassword, AClientIp: string): TFwkTokenPair;

{ Convite de equipe pelo link (nao gasta o link). 400 AUTH-INVITE-INVALID se o link nao existe, foi usado ou venceu, ou
  se o convite nao esta mais pendente (excluido, arquivado ou ja aceito). }
function ReadTeamInvitation(const AToken: string): TTramoInvitation;

{ Aceita o convite: cria a conta com o e-mail do convite, ja confirmada (o link provou a caixa), o banco adota o perfil
  pendente e devolve a sessao. AName vazio mantem o nome do convite. Se a pessoa ja tinha se cadastrado com esse e-mail
  e nao confirmou, aquela conta recebe a senha nova e fica confirmada. }
function AcceptTeamInvitation(const AToken, AName, APassword, AClientIp: string): TFwkTokenPair;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoAccountU,
  TramoMailU,
  TramoTokensU,
  TramoUtilU;

function InvalidToken: ETramoHttp;
begin
  Result := ETramoHttp.Create(400, 'AUTH-TOKEN-INVALID', Pt('Link inv\u00e1lido ou expirado. Pe\u00e7a um novo.'));
end;

procedure RequestPasswordReset(const AEmail: string);
var
  LAccount: TTramoAccount;
  LToken: string;
begin
  LToken := '';
  try
    if (not FindAccountByEmail(AEmail, LAccount)) or LAccount.Banned or (not LAccount.Active) then
      Exit;
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      begin
        IssueToken(ATx, LAccount.Id, TOKEN_RECOVERY, Round(GCfg.GetNumber('tramo.reset_token_ttl_s', 3600)), LToken);
      end);
    if LToken <> '' then
      SendTokenMailAsync(mkRecovery, LAccount.Email, LToken);
  except
    on E: Exception do
      { Erro interno nunca vira resposta diferente: so vai para o log. }
      GLog.Error('Falha em esqueci-a-senha: ' + E.ClassName + ': ' + E.Message);
  end;
end;

procedure RequestConfirmationResend(const AEmail: string);
var
  LAccount: TTramoAccount;
  LToken: string;
begin
  LToken := '';
  try
    if (not FindAccountByEmail(AEmail, LAccount)) or LAccount.Banned or (not LAccount.Active) or LAccount.Confirmed then
      Exit;
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      begin
        IssueToken(ATx, LAccount.Id, TOKEN_CONFIRMATION, Round(GCfg.GetNumber('tramo.confirm_token_ttl_s', 86400)), LToken);
      end);
    if LToken <> '' then
      SendTokenMailAsync(mkConfirmation, LAccount.Email, LToken);
  except
    on E: Exception do
      GLog.Error('Falha ao reenviar confirmacao: ' + E.ClassName + ': ' + E.Message);
  end;
end;

function VerifyEmailToken(const AToken, APassword: string): string;
var
  LEmail: string;
begin
  LEmail := '';
  RunAsAdmin(GDb,
    procedure(const ATx: IFwkTransaction)
    var
      LUserId, LHash: string;
      LRow: TFwkRow;
    begin
      if not ConsumeToken(ATx, AToken, TOKEN_CONFIRMATION, LUserId) then
        raise InvalidToken;
      { A caixa de e-mail prova o e-mail; a senha prova que quem confirma e quem se cadastrou. Sem isso, alguem que
        cadastrasse antes o e-mail de um convidado ficaria com a vaga quando o convidado clicasse no link.
        Senha errada desfaz a transacao: o token continua valendo. }
      LHash := '';
      if GDb.QueryOne('SELECT encrypted_password AS h FROM auth.users WHERE id = CAST(:id AS uuid)',
        [TFwkParam.Create('id', LUserId)], LRow, ATx) then
        try
          LHash := VarText(LRow['h']);
        finally
          LRow.Free;
        end;
      if APassword = '' then
        raise ETramoHttp.Create(400, 'AUTH-CONFIRM-PASSWORD', Pt('Digite a sua senha para confirmar o e-mail'));
      if (LHash = '') or (not GAuth.VerifyPassword(APassword, LHash)) then
        raise ETramoHttp.Create(400, 'AUTH-WRONG-PASSWORD',
          Pt('Senha incorreta. Se esta conta n\u00e3o foi criada por voc\u00ea, cadastre-se de novo com o mesmo e-mail.'));
      if GDb.QueryOne(
        'UPDATE auth.users SET email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() ' +
        'WHERE id = CAST(:id AS uuid) RETURNING email',
        [TFwkParam.Create('id', LUserId)], LRow, ATx) then
        try
          LEmail := VarText(LRow['email']);
        finally
          LRow.Free;
        end;
    end);
  Result := LEmail;
end;

procedure ResetPasswordWithToken(const AToken, ANewPassword: string);
var
  LUserId, LEmail: string;
begin
  { Antes de gastar o token: senha fraca nao queima o link. }
  ValidatePassword(ANewPassword);
  LUserId := '';
  LEmail := '';
  RunAsAdmin(GDb,
    procedure(const ATx: IFwkTransaction)
    var
      LHash: string;
      LRow: TFwkRow;
    begin
      if not ConsumeToken(ATx, AToken, TOKEN_RECOVERY, LUserId) then
        raise InvalidToken;
      LHash := GAuth.HashPassword(ANewPassword);
      if GDb.QueryOne(
        'UPDATE auth.users SET encrypted_password = :h, email_confirmed_at = coalesce(email_confirmed_at, now()), ' +
        'updated_at = now() WHERE id = CAST(:id AS uuid) RETURNING email',
        [TFwkParam.Create('h', LHash), TFwkParam.Create('id', LUserId)], LRow, ATx) then
        try
          LEmail := LowerCase(VarText(LRow['email']));
        finally
          LRow.Free;
        end;
      { Qualquer outro link aberto desta pessoa deixa de valer. }
      GDb.Execute('UPDATE auth.one_time_tokens SET used_at = now() WHERE user_id = CAST(:id AS uuid) AND used_at IS NULL',
        [TFwkParam.Create('id', LUserId)], ATx);
    end);
  { Depois do commit: quem tinha a senha antiga (ou um token roubado) perde o acesso na hora. }
  GAuth.LogoutAll(LUserId);
  { Quem foi trancado por excesso de tentativas (inclusive por um atacante) recupera o acesso ao provar a caixa de e-mail,
    e o escalonamento (15 min, 1 h, 24 h) recomeca do zero. }
  if LEmail <> '' then
    ClearLoginLockout(LEmail);
end;

function ChangePassword(const AUserId, ACurrentPassword, ANewPassword, AClientIp: string): TFwkTokenPair;
var
  LAccount: TTramoAccount;
  LHash: string;
begin
  ValidatePassword(ANewPassword);
  if not FindAccountById(AUserId, LAccount) then
    raise ETramoHttp.Create(401, 'AUTH-001', Pt('Sess\u00e3o inv\u00e1lida'));
  if (ACurrentPassword = '') or (LAccount.PasswordHash = '') or
    (not GAuth.VerifyPassword(ACurrentPassword, LAccount.PasswordHash)) then
    raise ETramoHttp.Create(400, 'AUTH-WRONG-PASSWORD', Pt('Senha atual incorreta'));
  LHash := GAuth.HashPassword(ANewPassword);
  GDb.Execute('UPDATE auth.users SET encrypted_password = :h, updated_at = now() WHERE id = CAST(:id AS uuid)',
    [TFwkParam.Create('h', LHash), TFwkParam.Create('id', LAccount.Id)]);
  GAuth.LogoutAll(LAccount.Id);
  Result := LoginWithPassword(LAccount.Email, ANewPassword, AClientIp);
end;

function InvalidInvite: ETramoHttp;
begin
  Result := ETramoHttp.Create(400, 'AUTH-INVITE-INVALID',
    Pt('Este convite n\u00e3o vale mais: ele j\u00e1 foi aceito, foi cancelado ou venceu. ' +
    'Pe\u00e7a um novo convite ao escrit\u00f3rio.'));
end;

{ O convite ainda pendente: perfil ativo de um escritorio, sem conta confirmada com o mesmo e-mail. AHasUser = a pessoa
  ja se cadastrou por /register (o gatilho adotou o perfil) e ainda nao confirmou. }
function ReadPendingInvite(const ATx: IFwkTransaction; const AProfileId: string; out AInvite: TTramoInvitation;
  out AHasUser: Boolean): Boolean;
var
  LRow: TFwkRow;
begin
  AInvite := Default(TTramoInvitation);
  AHasUser := False;
  { A consulta mora em app.pending_team_invite (013): sem identidade, o tramo_app nao le public.profiles nem offices.
    Outra conta com o mesmo e-mail so nao impede se o perfil dela esta arquivado (noutro escritorio): ela e desativada
    no aceite. Conta com perfil ativo, ou sem perfil, impede. }
  Result := GDb.QueryOne(
    'SELECT i.email, i.full_name, i.role, i.office_name, i.label, i.has_user ' +
    'FROM app.pending_team_invite(CAST(:id AS uuid)) i',
    [TFwkParam.Create('id', AProfileId)], LRow, ATx);
  if not Result then
    Exit;
  try
    AInvite.Email := LowerCase(VarText(LRow['email']));
    AInvite.FullName := VarText(LRow['full_name']);
    AInvite.OfficeName := VarText(LRow['office_name']);
    AInvite.RoleLabel := VarText(LRow['label']);
    if AInvite.RoleLabel = '' then
      AInvite.RoleLabel := DefaultRoleLabel(VarText(LRow['role']));
    AHasUser := SameText(VarText(LRow['has_user']), 'true');
  finally
    LRow.Free;
  end;
end;

function ReadTeamInvitation(const AToken: string): TTramoInvitation;
var
  LInvite: TTramoInvitation;
begin
  RunAsAdmin(GDb,
    procedure(const ATx: IFwkTransaction)
    var
      LProfileId: string;
      LHasUser: Boolean;
    begin
      if not FindInviteToken(ATx, AToken, False, LProfileId) then
        raise InvalidInvite;
      if not ReadPendingInvite(ATx, LProfileId, LInvite, LHasUser) then
        raise InvalidInvite;
    end);
  Result := LInvite;
end;

function AcceptTeamInvitation(const AToken, AName, APassword, AClientIp: string): TFwkTokenPair;
var
  LName, LEmail, LRetired: string;
begin
  { Antes de gastar o link: senha fraca ou nome grande demais nao queimam o convite. }
  ValidatePassword(APassword);
  LName := Trim(AName);
  if Length(LName) > 200 then
    raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Nome grande demais'));
  LEmail := '';
  LRetired := '';
  RunAsAdmin(GDb,
    procedure(const ATx: IFwkTransaction)
    var
      LProfileId, LUserId, LMeta: string;
      LInvite: TTramoInvitation;
      LHasUser: Boolean;
      LMetaObj: TJSONObject;
      LRow: TFwkRow;
    begin
      if not FindInviteToken(ATx, AToken, True, LProfileId) then
        raise InvalidInvite;
      if not ReadPendingInvite(ATx, LProfileId, LInvite, LHasUser) then
        raise InvalidInvite;
      if LName = '' then
        LName := LInvite.FullName;
      LMetaObj := TJSONObject.Create;
      try
        LMetaObj.AddPair('name', LName);
        LMeta := LMetaObj.ToJSON;
      finally
        LMetaObj.Free;
      end;
      if LHasUser then
      begin
        { Cadastro por /register ainda sem confirmar: o link prova a caixa, entao a senha passa a ser a do aceite (quem
          cadastrou o e-mail de outra pessoa perde a conta) e os links de confirmacao abertos deixam de valer. }
        LUserId := LProfileId;
        GDb.Execute('UPDATE auth.users SET encrypted_password = :h, email_confirmed_at = coalesce(email_confirmed_at, now()), ' +
          'raw_user_meta_data = CAST(:meta AS jsonb), updated_at = now() WHERE id = CAST(:id AS uuid)',
          [TFwkParam.Create('h', GAuth.HashPassword(APassword)), TFwkParam.Create('meta', LMeta),
           TFwkParam.Create('id', LUserId)], ATx);
        GDb.Execute('UPDATE auth.one_time_tokens SET used_at = now() WHERE user_id = CAST(:id AS uuid) AND used_at IS NULL',
          [TFwkParam.Create('id', LUserId)], ATx);
      end
      else
      begin
        { O e-mail estava arquivado noutro escritorio: aquela conta e desativada (deleted_at; o e-mail fica livre para a
          conta nova). O perfil arquivado de la continua com o id antigo e o historico dele; nada passa de um
          escritorio para o outro. }
        if GDb.QueryOne('SELECT r AS id FROM app.retire_archived_accounts(:e) AS r',
          [TFwkParam.Create('e', LInvite.Email)], LRow, ATx) then
          try
            LRetired := VarText(LRow['id']);
          finally
            LRow.Free;
          end;
        if LRetired <> '' then
          GDb.Execute('UPDATE auth.one_time_tokens SET used_at = now() WHERE user_id = CAST(:id AS uuid) AND used_at IS NULL',
            [TFwkParam.Create('id', LRetired)], ATx);
        { O gatilho handle_new_user adota o perfil pendente pelo e-mail (profiles.id passa a ser o id da conta). }
        LUserId := NewUuid;
        GDb.Execute(
          'INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data) ' +
          'VALUES (CAST(:id AS uuid), :email, :h, now(), CAST(:meta AS jsonb))',
          [TFwkParam.Create('id', LUserId), TFwkParam.Create('email', LInvite.Email),
           TFwkParam.Create('h', GAuth.HashPassword(APassword)), TFwkParam.Create('meta', LMeta)], ATx);
      end;
      { Confere a adocao (sem ela a pessoa entraria sem escritorio) e grava o nome: app.finish_team_invite (013), que so
        aceita o perfil cujo link foi gasto nesta transacao. }
      if not GDb.QueryOne('SELECT 1 AS x WHERE app.finish_team_invite(CAST(:id AS uuid), :name)',
        [TFwkParam.Create('id', LUserId), TFwkParam.Create('name', LName)], LRow, ATx) then
        raise InvalidInvite;
      LRow.Free;
      GDb.Execute('UPDATE auth.invite_tokens SET used_at = now() WHERE profile_id = CAST(:id AS uuid) AND used_at IS NULL',
        [TFwkParam.Create('id', LUserId)], ATx);
      LEmail := LInvite.Email;
    end);
  { A conta desativada perde qualquer sessao que ainda tivesse. }
  if LRetired <> '' then
    GAuth.LogoutAll(LRetired);
  Result := LoginWithPassword(LEmail, APassword, AClientIp);
end;

end.
