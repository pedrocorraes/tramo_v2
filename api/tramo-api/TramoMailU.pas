unit TramoMailU;

// Cliente do servico de e-mail (backend/sendmail, Node.js + nodemailer) e os modelos das mensagens.
// A API manda, a cada envio: a chave de acesso (X-Api-Key), a string de conexao SMTP, o HTML e o destinatario.
// Chave e string de conexao vem SEMPRE de variavel de ambiente (config [mail]); nunca vao para log.
// O envio normal e em SEGUNDO PLANO: a resposta HTTP nao espera o SMTP (uns 1,5 s) e o tempo de resposta
// nao revela se a conta existe (anti-enumeracao).

interface

uses
  System.SysUtils;

type
  TTramoMailKind = (mkConfirmation, mkRecovery);

{ True se mail.url, mail.api_key e mail.smtp estao preenchidos. }
function MailConfigured: Boolean;

{ Envia agora e devolve o resultado. AError traz o motivo (sem segredo) quando falha. }
function SendMailNow(const AToEmail, ASubject, AHtml: string; out AError: string): Boolean;

{ Monta e envia, em segundo plano, o e-mail de confirmacao ou de recuperacao com o link para o front. }
procedure SendTokenMailAsync(const AKind: TTramoMailKind; const AToEmail, AToken: string);

{ Os dois modelos, expostos para teste. O link e <tramo.app_url>/confirm-email?token=... ou /reset-password?token=... }
function BuildTokenMail(const AKind: TTramoMailKind; const AToken: string; out ASubject: string): string;

{ Nome padrao do papel (quando o escritorio nao deu um nome proprio em offices.role_labels). }
function DefaultRoleLabel(const ARole: string): string;

{ Convite de equipe: o botao leva a <tramo.app_url>/team-invite?token=..., onde a pessoa ve o e-mail do convite (sem
  poder trocar), cria a senha e ja entra (o link prova a caixa de e-mail). Nomes vindos do banco entram escapados em HTML. }
function BuildInviteMail(const AToEmail, AOfficeName, AInviterName, ARoleLabel, AToken: string;
  out ASubject: string): string;

{ Envia o convite em segundo plano. }
procedure SendInviteMailAsync(const AToEmail, AOfficeName, AInviterName, ARoleLabel, AToken: string);

{ Quem o escritorio tinha arquivado e foi convidado de novo pelo MESMO escritorio: o acesso volta (mesmo perfil, mesma
  senha). O botao leva a <tramo.app_url>/login. }
function BuildReactivatedMail(const AOfficeName, AInviterName, ARoleLabel: string; out ASubject: string): string;
procedure SendReactivatedMailAsync(const AToEmail, AOfficeName, AInviterName, ARoleLabel: string);

{ Transferencia da propriedade do escritorio: um aviso para quem recebeu (vira AOwnerLabel, o "Socio") e outro para quem
  transferiu (passa a ser AOldNewRoleLabel). AWhen = "03/11/2026 as 14:20, horario de Brasilia". }
function BuildOwnershipReceivedMail(const AOfficeName, AOldOwnerName, AOwnerLabel, AWhen: string;
  out ASubject: string): string;
function BuildOwnershipGivenMail(const AOfficeName, ANewOwnerName, AOwnerLabel, AOldNewRoleLabel, AWhen: string;
  out ASubject: string): string;

{ Aviso ao dono do escritorio: AActorName arquivou AMemberName (AMemberEmail) em AWhen. }
function BuildMemberArchivedMail(const AOfficeName, AMemberName, AMemberEmail, AActorName, AWhen: string;
  out ASubject: string): string;

{ Envia em segundo plano um e-mail ja montado (os avisos acima). ALabel vai para o log. }
procedure SendHtmlMailAsync(const AToEmail, ASubject, AHtml, ALabel: string);

{ Regra do bloqueio por excesso de tentativas, por nivel (1 = 15 min, 2 = 1 h, 3 = 24 h, dentro de 24 h), nos textos
  da tela e do e-mail. AUntilText vem como "\u00e0s 14:35" ou "em 03/11/2026 \u00e0s 14:35". }
function LockoutTierPhrase(const ATier: Integer): string;
function LockoutDurationText(const ATier: Integer): string;
function LockoutNextRule(const ATier: Integer): string;
{ Mensagem da tela (429 AUTH-004): qual bloqueio e e quando sera liberada. Nao fala do e-mail nem da regra do proximo
  bloqueio (isso vai so no aviso por e-mail). }
function LockoutMessage(const ATier: Integer; const AUntilText: string): string;

{ Conta trancada por excesso de tentativas: qual bloqueio e, quando sera liberada, a regra do proximo e um link de
  redefinicao de senha (<tramo.app_url>/reset-password?token=...), que tambem destranca a conta. }
function BuildLockoutMail(const AToken: string; const ATier: Integer; const AUntilText: string;
  out ASubject: string): string;

{ Envia o aviso de bloqueio em segundo plano. }
procedure SendLockoutMailAsync(const AToEmail, AToken: string; const ATier: Integer; const AUntilText: string);

implementation

uses
  System.Classes,
  System.JSON,
  IdHTTP,
  TramoGlobalsU,
  TramoUtilU;

function MailConfigured: Boolean;
begin
  Result := (GCfg.Get('mail.url', '') <> '') and (GCfg.Get('mail.api_key', '') <> '')
    and (GCfg.Get('mail.smtp', '') <> '');
end;

{ Codigo de erro do servico de e-mail (campo error.code do JSON), para o log. }
function ErrorCodeOf(const ABody: string): string;
var
  LValue: TJSONValue;
begin
  Result := '';
  LValue := TJSONObject.ParseJSONValue(ABody);
  try
    if LValue is TJSONObject then
      Result := TJSONObject(LValue).GetValue<string>('error.code', '');
  finally
    LValue.Free;
  end;
end;

function SendMailNow(const AToEmail, ASubject, AHtml: string; out AError: string): Boolean;
var
  LHttp: TIdHTTP;
  LBody: TStringStream;
  LJson: TJSONObject;
  LText, LFrom: string;
begin
  Result := False;
  AError := '';
  if not MailConfigured then
  begin
    AError := 'envio de e-mail nao configurado (mail.url, mail.api_key, mail.smtp)';
    Exit;
  end;

  LJson := TJSONObject.Create;
  try
    LJson.AddPair('smtp', GCfg.Get('mail.smtp', ''));
    LJson.AddPair('to', AToEmail);
    LJson.AddPair('subject', ASubject);
    LJson.AddPair('html', AHtml);
    LFrom := GCfg.Get('mail.from', '');
    if LFrom <> '' then
      LJson.AddPair('from', LFrom);
    LText := LJson.ToJSON;
  finally
    LJson.Free;
  end;

  LHttp := TIdHTTP.Create(nil);
  LBody := TStringStream.Create(LText, TEncoding.UTF8);
  try
    LHttp.ConnectTimeout := 5000;
    LHttp.ReadTimeout := 45000;
    LHttp.HandleRedirects := False;
    LHttp.Request.ContentType := 'application/json';
    LHttp.Request.CharSet := 'utf-8';
    LHttp.Request.CustomHeaders.Values['X-Api-Key'] := GCfg.Get('mail.api_key', '');
    try
      LHttp.Post(GCfg.Get('mail.url', '') + '/v1/send', LBody);
      Result := True;
    except
      on E: EIdHTTPProtocolException do
        AError := Format('servico de e-mail respondeu HTTP %d (%s)', [E.ErrorCode, ErrorCodeOf(E.ErrorMessage)]);
      on E: Exception do
        AError := E.ClassName + ': ' + E.Message;
    end;
  finally
    LBody.Free;
    LHttp.Free;
  end;
end;

{ ---------- modelos ---------- }

function HtmlPage(const ATitle, AIntro, AButton, ALink, AFooter: string): string;
begin
  Result :=
    '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + ATitle + '</title></head>' +
    '<body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1f2933">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' +
    '<table role="presentation" width="560" cellpadding="0" cellspacing="0" ' +
    'style="max-width:560px;background:#ffffff;border-radius:8px;padding:32px">' +
    '<tr><td><h1 style="margin:0 0 16px;font-size:22px;color:#2C8EA9">Tramo</h1>' +
    '<h2 style="margin:0 0 16px;font-size:18px">' + ATitle + '</h2>' +
    '<p style="margin:0 0 24px;font-size:15px;line-height:1.5">' + AIntro + '</p>' +
    '<p style="margin:0 0 24px"><a href="' + ALink + '" style="display:inline-block;background:#2C8EA9;color:#ffffff;' +
    'text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px">' + AButton + '</a></p>' +
    '<p style="margin:0 0 8px;font-size:13px;color:#52606d">Se o bot&atilde;o n&atilde;o funcionar, copie este endere&ccedil;o ' +
    'e cole no navegador:</p>' +
    '<p style="margin:0 0 24px;font-size:13px;word-break:break-all"><a href="' + ALink + '" style="color:#2C8EA9">' +
    ALink + '</a></p>' +
    '<p style="margin:0;font-size:13px;color:#52606d">' + AFooter + '</p>' +
    '</td></tr></table></td></tr></table></body></html>';
end;

function BuildTokenMail(const AKind: TTramoMailKind; const AToken: string; out ASubject: string): string;
var
  LBase, LLink: string;
begin
  LBase := GCfg.Get('tramo.app_url', 'http://localhost:5173');
  while LBase.EndsWith('/') do
    LBase := Copy(LBase, 1, Length(LBase) - 1);
  case AKind of
    mkConfirmation:
      begin
        ASubject := Pt('Confirme seu e-mail no Tramo');
        LLink := LBase + '/confirm-email?token=' + AToken;
        Result := HtmlPage(Pt('Confirme seu e-mail'),
          Pt('Recebemos um pedido de cadastro no Tramo com este e-mail. Para ativar sua conta, confirme o endere\u00e7o clicando no bot\u00e3o abaixo. O link vale por 24 horas.'),
          Pt('Confirmar meu e-mail'), LLink,
          Pt('Se voc\u00ea n\u00e3o criou uma conta no Tramo, pode ignorar esta mensagem: nada ser\u00e1 feito.'));
      end;
  else
    ASubject := Pt('Redefinir sua senha do Tramo');
    LLink := LBase + '/reset-password?token=' + AToken;
    Result := HtmlPage(Pt('Redefinir sua senha'),
      Pt('Recebemos um pedido para redefinir a senha da sua conta no Tramo. Clique no bot\u00e3o abaixo para escolher uma nova senha. O link vale por 1 hora e s\u00f3 pode ser usado uma vez.'),
      Pt('Escolher nova senha'), LLink,
      Pt('Se voc\u00ea n\u00e3o pediu a redefini\u00e7\u00e3o, pode ignorar esta mensagem: sua senha continua a mesma.'));
  end;
end;

function HtmlEscape(const AText: string): string;
begin
  Result := AText.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;');
end;

{ Cabecalho de e-mail nao pode ter quebra de linha: o texto vem do banco (nome do escritorio digitado por alguem). }
function OneLine(const AText: string): string;
begin
  Result := Trim(AText.Replace(#13, ' ').Replace(#10, ' '));
end;

function DefaultRoleLabel(const ARole: string): string;
begin
  { Os padroes do front (utils/roleLabels.ts). 'socio' nao e papel do banco: e o Administrador com a chave do Titular
    (Bloco 54), o destino do Titular antigo na transferencia; o nome e fixo (o escritorio nao renomeia). }
  if ARole = 'owner' then
    Result := Pt('S\u00f3cio Titular')
  else if ARole = 'socio' then
    Result := Pt('S\u00f3cio')
  else if ARole = 'admin' then
    Result := 'Administrador'
  else if ARole = 'manager' then
    Result := 'Gerente'
  else if ARole = 'team' then
    Result := 'Coordenador'
  else if ARole = 'member' then
    Result := 'Colaborador'
  else
    Result := 'Cliente';
end;

function BuildInviteMail(const AToEmail, AOfficeName, AInviterName, ARoleLabel, AToken: string;
  out ASubject: string): string;
var
  LBase, LOffice, LInviter, LRole: string;
begin
  LBase := GCfg.Get('tramo.app_url', 'http://localhost:5173');
  while LBase.EndsWith('/') do
    LBase := Copy(LBase, 1, Length(LBase) - 1);
  LOffice := HtmlEscape(OneLine(AOfficeName));
  LInviter := HtmlEscape(OneLine(AInviterName));
  LRole := HtmlEscape(OneLine(ARoleLabel));
  if LInviter = '' then
    LInviter := Pt('Uma pessoa da equipe');
  ASubject := Pt('Voc\u00ea foi convidado para o ') + OneLine(AOfficeName) + ' no Tramo';
  Result := HtmlPage(Pt('Voc\u00ea foi convidado'),
    LInviter + Pt(' convidou voc\u00ea para participar do escrit\u00f3rio <strong>') + LOffice +
    Pt('</strong> no Tramo, como <strong>') + LRole + '</strong>.<br><br>' +
    Pt('Para aceitar, clique no bot\u00e3o abaixo, confira o seu nome e crie a sua senha: a conta fica pronta ' +
    'na hora, com este e-mail (') + HtmlEscape(AToEmail) + Pt('), e voc\u00ea j\u00e1 entra no Tramo. ' +
    'O link vale por 7 dias e s\u00f3 pode ser usado uma vez.'),
    Pt('Aceitar convite'), LBase + '/team-invite?token=' + AToken,
    Pt('Se voc\u00ea n\u00e3o esperava este convite, pode ignorar esta mensagem: nada ser\u00e1 feito.'));
end;

function BuildReactivatedMail(const AOfficeName, AInviterName, ARoleLabel: string; out ASubject: string): string;
var
  LBase, LInviter: string;
begin
  LBase := GCfg.Get('tramo.app_url', 'http://localhost:5173');
  while LBase.EndsWith('/') do
    LBase := Copy(LBase, 1, Length(LBase) - 1);
  LInviter := HtmlEscape(OneLine(AInviterName));
  if LInviter = '' then
    LInviter := Pt('Uma pessoa da equipe');
  ASubject := Pt('Seu acesso ao ') + OneLine(AOfficeName) + Pt(' no Tramo foi liberado');
  Result := HtmlPage(Pt('Seu acesso foi liberado'),
    LInviter + Pt(' liberou de novo o seu acesso ao escrit\u00f3rio <strong>') + HtmlEscape(OneLine(AOfficeName)) +
    Pt('</strong> no Tramo, como <strong>') + HtmlEscape(OneLine(ARoleLabel)) + '</strong>.<br><br>' +
    Pt('Entre com o seu e-mail e a senha de sempre. Se n\u00e3o lembrar a senha, use "Esqueci a senha" na tela de entrada.'),
    Pt('Entrar no Tramo'), LBase + '/login',
    Pt('Se voc\u00ea n\u00e3o esperava esta mensagem, pode ignor\u00e1-la.'));
end;

function AppBase: string;
begin
  Result := GCfg.Get('tramo.app_url', 'http://localhost:5173');
  while Result.EndsWith('/') do
    Result := Copy(Result, 1, Length(Result) - 1);
end;

function NameOr(const AName, AFallback: string): string;
begin
  Result := HtmlEscape(OneLine(AName));
  if Result = '' then
    Result := AFallback;
end;

function BuildOwnershipReceivedMail(const AOfficeName, AOldOwnerName, AOwnerLabel, AWhen: string;
  out ASubject: string): string;
begin
  ASubject := Pt('Voc\u00ea agora \u00e9 ') + OneLine(AOwnerLabel) + Pt(' do ') + OneLine(AOfficeName) + ' no Tramo';
  Result := HtmlPage(Pt('A propriedade do escrit\u00f3rio foi transferida para voc\u00ea'),
    NameOr(AOldOwnerName, Pt('O dono anterior')) + Pt(' transferiu para voc\u00ea a propriedade do escrit\u00f3rio <strong>') +
    HtmlEscape(OneLine(AOfficeName)) + Pt('</strong> no Tramo, em ') + HtmlEscape(AWhen) + '.<br><br>' +
    Pt('Agora voc\u00ea \u00e9 <strong>') + HtmlEscape(OneLine(AOwnerLabel)) +
    Pt('</strong>: tem acesso total ao escrit\u00f3rio, inclusive ao plano, \u00e0 assinatura e \u00e0 cobran\u00e7a, ' +
    'e pode alterar o papel de qualquer pessoa da equipe.'),
    Pt('Entrar no Tramo'), AppBase + '/login',
    Pt('Se voc\u00ea n\u00e3o esperava esta transfer\u00eancia, fale com quem a fez.'));
end;

function BuildOwnershipGivenMail(const AOfficeName, ANewOwnerName, AOwnerLabel, AOldNewRoleLabel, AWhen: string;
  out ASubject: string): string;
begin
  ASubject := Pt('Voc\u00ea transferiu a propriedade do ') + OneLine(AOfficeName) + ' no Tramo';
  Result := HtmlPage(Pt('Propriedade do escrit\u00f3rio transferida'),
    Pt('A propriedade do escrit\u00f3rio <strong>') + HtmlEscape(OneLine(AOfficeName)) +
    Pt('</strong> foi transferida por voc\u00ea para <strong>') + NameOr(ANewOwnerName, Pt('outra pessoa da equipe')) +
    Pt('</strong>, em ') + HtmlEscape(AWhen) + '.<br><br>' +
    Pt('Agora quem \u00e9 <strong>') + HtmlEscape(OneLine(AOwnerLabel)) + Pt('</strong> \u00e9 essa pessoa, e o seu papel ' +
    'passou a ser <strong>') + HtmlEscape(OneLine(AOldNewRoleLabel)) +
    Pt('</strong>. O plano, a assinatura e a cobran\u00e7a passam a ser dela.'),
    Pt('Entrar no Tramo'), AppBase + '/login',
    Pt('Se n\u00e3o foi voc\u00ea, troque a sua senha agora e fale com quem agora responde pelo escrit\u00f3rio.'));
end;

function BuildMemberArchivedMail(const AOfficeName, AMemberName, AMemberEmail, AActorName, AWhen: string;
  out ASubject: string): string;
var
  LMember: string;
begin
  LMember := NameOr(AMemberName, HtmlEscape(AMemberEmail));
  ASubject := OneLine(AMemberName) + Pt(' foi arquivado(a) no ') + OneLine(AOfficeName);
  if OneLine(AMemberName) = '' then
    ASubject := AMemberEmail + Pt(' foi arquivado(a) no ') + OneLine(AOfficeName);
  Result := HtmlPage(Pt('Uma pessoa da equipe foi arquivada'),
    NameOr(AActorName, Pt('Uma pessoa da equipe')) + Pt(' arquivou <strong>') + LMember + '</strong> (' +
    HtmlEscape(AMemberEmail) + Pt(') no escrit\u00f3rio <strong>') + HtmlEscape(OneLine(AOfficeName)) +
    Pt('</strong>, em ') + HtmlEscape(AWhen) + '.<br><br>' +
    Pt('A pessoa perdeu o acesso ao Tramo na hora. O hist\u00f3rico dela (tarefas, horas, atas) continua no escrit\u00f3rio. ' +
    'Para desfazer, use <strong>Reativar</strong> em Equipe, na lista de arquivados.'),
    Pt('Abrir a Equipe'), AppBase + '/team',
    Pt('Voc\u00ea recebe este aviso porque \u00e9 o respons\u00e1vel pelo escrit\u00f3rio.'));
end;

function LockoutTierPhrase(const ATier: Integer): string;
begin
  case ATier of
    1: Result := Pt('pela 1\u00aa vez');
    2: Result := Pt('pela 2\u00aa vez nas \u00faltimas 24 horas');
  else
    Result := Pt('pela 3\u00aa vez (ou mais) nas \u00faltimas 24 horas');
  end;
end;

function LockoutDurationText(const ATier: Integer): string;
begin
  case ATier of
    1: Result := '15 minutos';
    2: Result := '1 hora';
  else
    Result := '24 horas';
  end;
end;

function LockoutNextRule(const ATier: Integer): string;
begin
  case ATier of
    1: Result := Pt('Se houver um novo bloqueio nas pr\u00f3ximas 24 horas, ele durar\u00e1 1 hora.');
    2: Result := Pt('Se houver um novo bloqueio nas pr\u00f3ximas 24 horas, ele durar\u00e1 24 horas.');
  else
    Result := Pt('Novos bloqueios nas pr\u00f3ximas 24 horas tamb\u00e9m durar\u00e3o 24 horas.');
  end;
end;

function LockoutMessage(const ATier: Integer; const AUntilText: string): string;
var
  LWhen: string;
begin
  { Curta de proposito: a duracao e a regra do proximo bloqueio vao so no e-mail. }
  if AUntilText <> '' then
    LWhen := AUntilText
  else
    LWhen := Pt('ao fim do bloqueio de ') + LockoutDurationText(ATier);
  Result := Pt('Por seguran\u00e7a, sua conta foi bloqueada ') + LockoutTierPhrase(ATier) +
    Pt(' por excesso de tentativas e ser\u00e1 liberada ') + LWhen + '.';
end;

function BuildLockoutMail(const AToken: string; const ATier: Integer; const AUntilText: string;
  out ASubject: string): string;
var
  LBase: string;
begin
  LBase := GCfg.Get('tramo.app_url', 'http://localhost:5173');
  while LBase.EndsWith('/') do
    LBase := Copy(LBase, 1, Length(LBase) - 1);
  ASubject := Pt('Sua conta do Tramo foi bloqueada (') + IntToStr(ATier) + Pt('\u00ba bloqueio)');
  Result := HtmlPage(Pt('Conta bloqueada temporariamente'),
    Pt('Para a sua prote\u00e7\u00e3o, o acesso \u00e0 sua conta no Tramo foi bloqueado <strong>') +
    LockoutTierPhrase(ATier) +
    Pt('</strong> por excesso de tentativas de entrar com a senha errada. A conta ser\u00e1 liberada <strong>') +
    HtmlEscape(AUntilText + ', ' + GCfg.Get('tramo.timezone_label', Pt('hor\u00e1rio de Bras\u00edlia'))) +
    '</strong> (bloqueio de ' + LockoutDurationText(ATier) + ').<br><br>' +
    LockoutNextRule(ATier) + '<br><br>' +
    Pt('Para entrar antes disso, redefina a senha pelo bot\u00e3o abaixo: <strong>ao redefinir, a conta \u00e9 ' +
    'desbloqueada na hora e a contagem de bloqueios recome\u00e7a do zero</strong>. O link vale por 1 hora e s\u00f3 ' +
    'pode ser usado uma vez; depois disso, use "Esqueci a senha" na tela de entrada.'),
    Pt('Redefinir a senha e desbloquear'), LBase + '/reset-password?token=' + AToken,
    Pt('Se foi voc\u00ea e lembra a senha, basta esperar o hor\u00e1rio acima. Se n\u00e3o foi voc\u00ea, ' +
    'recomendamos redefinir a senha mesmo assim.'));
end;

{ Segundo plano: o chamador (a requisicao HTTP) nao espera o SMTP. Falha vai para o log, sem token e sem senha. }
procedure SendInBackground(const AToEmail, ASubject, AHtml, ALabel: string);
begin
  TThread.CreateAnonymousThread(
    procedure
    var
      LError: string;
    begin
      try
        if SendMailNow(AToEmail, ASubject, AHtml, LError) then
          GLog.Info('E-mail enviado (' + ALabel + ')')
        else
          GLog.Error('Falha ao enviar e-mail: ' + LError);
      except
        on E: Exception do
          GLog.Error('Falha ao enviar e-mail: ' + E.ClassName + ': ' + E.Message);
      end;
    end).Start;
end;

procedure SendTokenMailAsync(const AKind: TTramoMailKind; const AToEmail, AToken: string);
var
  LSubject, LHtml: string;
begin
  LHtml := BuildTokenMail(AKind, AToken, LSubject);
  SendInBackground(AToEmail, LSubject, LHtml, IntToStr(Ord(AKind)));
end;

procedure SendInviteMailAsync(const AToEmail, AOfficeName, AInviterName, ARoleLabel, AToken: string);
var
  LSubject, LHtml: string;
begin
  LHtml := BuildInviteMail(AToEmail, AOfficeName, AInviterName, ARoleLabel, AToken, LSubject);
  SendInBackground(AToEmail, LSubject, LHtml, 'invite');
end;

procedure SendReactivatedMailAsync(const AToEmail, AOfficeName, AInviterName, ARoleLabel: string);
var
  LSubject, LHtml: string;
begin
  LHtml := BuildReactivatedMail(AOfficeName, AInviterName, ARoleLabel, LSubject);
  SendInBackground(AToEmail, LSubject, LHtml, 'reactivated');
end;

procedure SendHtmlMailAsync(const AToEmail, ASubject, AHtml, ALabel: string);
begin
  SendInBackground(AToEmail, ASubject, AHtml, ALabel);
end;

procedure SendLockoutMailAsync(const AToEmail, AToken: string; const ATier: Integer; const AUntilText: string);
var
  LSubject, LHtml: string;
begin
  LHtml := BuildLockoutMail(AToken, ATier, AUntilText, LSubject);
  SendInBackground(AToEmail, LSubject, LHtml, 'lockout');
end;

end.
