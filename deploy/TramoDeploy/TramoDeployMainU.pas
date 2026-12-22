unit TramoDeployMainU;

{ Janela principal do app de deploy do Tramo: o dia a dia (nova versao na homologacao, promover para a producao,
  logs, backup, voltar versao e os parametros). A primeira instalacao numa VPS fica no assistente
  (TramoDeployAssistenteU), aberto pelo botao do topo e sozinho quando nada esta configurado.
  A senha da VPS e pedida a cada operacao e nunca e gravada. }

interface

uses
  System.SysUtils, System.Classes, System.Types, Vcl.Forms, Vcl.Controls, Vcl.StdCtrls, Vcl.ExtCtrls, Vcl.ComCtrls,
  TramoDeployConfigU, TramoDeploySshU, TramoDeployBaseU;

type
  TFormPrincipal = class(TFormBase)
  private
    FAmbiente: TAmbiente;
    cbAmbiente: TComboBox;
    lblAlvo: TLabel;
    Abas: TPageControl;
    Barra: TStatusBar;
    { Deploy }
    lblVersaoServidor, lblVersao: TLabel;
    edVersao: TEdit;
    cbVersaoHml: TComboBox;
    btnDeploy: TButton;
    lvPassos: TListView;
    { Operacao }
    cbVersoesServidor: TComboBox;
    { Parametros }
    edHost, edPorta, edUsuario, edHostKeys, edPastaRemota, edDominio, edWebPort, edMailpitPort: TEdit;
    chkSudo: TCheckBox;
    edPastaTramo, edPastaPutty, edPastaPacotes, edEmailCertbot: TEdit;
    procedure MontarTela;
    function NovaAba(const ATitulo: string): TTabSheet;
    procedure AoMostrar(Sender: TObject);
    procedure AmbienteMudou(Sender: TObject);
    procedure CarregarParametros;
    function ParametrosDaTela: TAmbienteCfg;
    function GeralDaTela: TConfigGeral;
    procedure AtualizarModoDeploy;
    function NovaSsh(const ASenha: string): TSsh;
    function RotuloSenha: string;
    function ExigirConfigurado: Boolean;
    { acoes }
    procedure AssistenteClick(Sender: TObject);
    procedure ConsultarClick(Sender: TObject);
    procedure DeployClick(Sender: TObject);
    procedure LerChavesClick(Sender: TObject);
    procedure SalvarClick(Sender: TObject);
    procedure TestarClick(Sender: TObject);
    procedure LogsClick(Sender: TObject);
    procedure UsuariosAuditoriaClick(Sender: TObject);
    procedure BackupClick(Sender: TObject);
    procedure ConferirHttpsClick(Sender: TObject);
    procedure ListarClick(Sender: TObject);
    procedure VoltarClick(Sender: TObject);
  protected
    procedure CreateParams(var Params: TCreateParams); override;
    procedure SetOcupado(const AValor: Boolean); override;
    function DescricaoAlvo: string; override;
  public
    constructor Create(AOwner: TComponent); override;
  end;

var
  FormPrincipal: TFormPrincipal;

implementation

uses
  Winapi.Windows, System.IOUtils, System.UITypes, Vcl.Dialogs, Vcl.Graphics, Vcl.Clipbrd,
  TramoDeployUtilU, TramoDeployFluxosU, TramoDeployAssistenteU;

const
  NOMES_AMB: array[TAmbiente] of string = ('Homologa\u00e7\u00e3o', 'Produ\u00e7\u00e3o');

{ ---------------------------------------------------------------- montagem da tela }

constructor TFormPrincipal.Create(AOwner: TComponent);
begin
  inherited Create(AOwner);
  Caption := Tx('Tramo \u2014 Deploy na VPS');
  Width := 1000;
  { Cabe na area util da tela (sem passar por baixo da barra de tarefas) }
  Height := 760;
  if Height > Screen.WorkAreaHeight - 20 then Height := Screen.WorkAreaHeight - 20;
  Position := poScreenCenter;
  Constraints.MinWidth := 960;
  Constraints.MinHeight := 600;
  MontarTela;
  FAmbiente := ambHml;
  CarregarParametros;
  AtualizarModoDeploy;
  OnShow := AoMostrar;
end;

procedure TFormPrincipal.CreateParams(var Params: TCreateParams);
begin
  inherited;
  { A janela e criada antes de o Application marca-la como principal: sem isto ela nao ganha botao na barra de
    tarefas e, minimizada, nao ha como trazer de volta. }
  Params.ExStyle := Params.ExStyle or WS_EX_APPWINDOW;
  Params.WndParent := 0;
end;

function TFormPrincipal.NovaAba(const ATitulo: string): TTabSheet;
begin
  Result := TTabSheet.Create(Self);
  Result.PageControl := Abas;
  Result.Caption := Tx(ATitulo);
end;

procedure TFormPrincipal.MontarTela;
var
  Topo, PeParam: TPanel;
  Rolagem: TScrollBox;
  T: TTabSheet;
  G: TGroupBox;
  B: TButton;
begin
  { Ordem: barra de status embaixo de tudo, o log acima dela, as abas no meio }
  Barra := TStatusBar.Create(Self);
  Barra.Parent := Self;
  Barra.SimplePanel := True;
  Barra.SimpleText := 'Pronto';

  Topo := TPanel.Create(Self);
  Topo.Parent := Self;
  Topo.Align := alTop;
  Topo.Height := 52;
  Topo.BevelOuter := bvNone;
  Rotulo(Topo, 'Ambiente:', 16, 17, 70);
  cbAmbiente := TComboBox.Create(Self);
  cbAmbiente.Parent := Topo;
  cbAmbiente.Style := csDropDownList;
  cbAmbiente.SetBounds(90, 13, 180, 24);
  cbAmbiente.Items.Add(Tx(NOMES_AMB[ambHml]));
  cbAmbiente.Items.Add(Tx(NOMES_AMB[ambPrd]));
  cbAmbiente.ItemIndex := 0;
  cbAmbiente.OnChange := AmbienteMudou;
  FBotoes := FBotoes + [cbAmbiente];
  lblAlvo := Rotulo(Topo, '', 290, 17, 450);
  lblAlvo.Font.Style := [fsBold];
  lblAlvo.EllipsisPosition := epEndEllipsis;
  B := Botao(Topo, 'Assistente de instala\u00e7\u00e3o...', 0, 11, 220, AssistenteClick);
  B.Left := Topo.Width - 232;
  B.Anchors := [akTop, akRight];
  lblAlvo.Width := B.Left - 300;
  lblAlvo.Anchors := [akLeft, akTop, akRight];

  MontarLog(180);

  Abas := TPageControl.Create(Self);
  Abas.Parent := Self;
  Abas.Align := alClient;
  Abas.AlignWithMargins := True;
  Abas.Margins.SetBounds(10, 0, 10, 0);
  { O VCL ordena os alBottom pelo Top: a barra de status bem embaixo, o log acima dela e o divisor acima do log }
  Barra.Top := ClientHeight + 1000;
  FDivisor.Top := FRodape.Top - 1;

  { ---- Deploy }
  T := NovaAba('Deploy');
  G := Grupo(T, 'Vers\u00e3o', 108);
  lblVersaoServidor := Rotulo(G, 'Vers\u00e3o no servidor: (n\u00e3o consultada)', 16, 30, 520);
  Botao(G, 'Consultar o servidor', 560, 24, 200, ConsultarClick);
  lblVersao := Rotulo(G, '', 16, 70, 200);
  edVersao := TEdit.Create(Self);
  edVersao.Parent := G;
  edVersao.SetBounds(220, 66, 200, 24);
  cbVersaoHml := TComboBox.Create(Self);
  cbVersaoHml.Parent := G;
  cbVersaoHml.Style := csDropDownList;
  cbVersaoHml.SetBounds(220, 66, 200, 24);
  btnDeploy := Botao(G, '', 440, 62, 320, DeployClick);
  btnDeploy.Font.Style := [fsBold];
  lvPassos := NovaListaPassos(T);
  lvPassos.Align := alClient;
  lvPassos.AlignWithMargins := True;
  lvPassos.Margins.SetBounds(10, 8, 10, 10);

  { ---- Operacao }
  T := NovaAba('Opera\u00e7\u00e3o');
  G := Grupo(T, 'Acompanhar', 66);
  Botao(G, 'Ver logs da API', 16, 24, 210, LogsClick);
  Botao(G, 'Conferir o https', 236, 24, 210, ConferirHttpsClick);
  Botao(G, 'Backup agora', 456, 24, 210, BackupClick);
  G := Grupo(T, 'Painel de auditoria (https://<dom\u00ednio>/auditoria/)', 66);
  Botao(G, 'Usu\u00e1rios da auditoria', 16, 24, 210, UsuariosAuditoriaClick);
  Rotulo(G, '(senhas novas; aparecem uma vez s\u00f3)', 236, 30, 420);
  G := Grupo(T, 'Voltar vers\u00e3o (o banco n\u00e3o volta junto)', 66);
  Botao(G, 'Listar vers\u00f5es no servidor', 16, 24, 210, ListarClick);
  cbVersoesServidor := TComboBox.Create(Self);
  cbVersoesServidor.Parent := G;
  cbVersoesServidor.Style := csDropDownList;
  cbVersoesServidor.SetBounds(236, 27, 210, 24);
  Botao(G, 'Voltar para esta vers\u00e3o', 456, 24, 210, VoltarClick);
  G := Grupo(T, 'Instala\u00e7\u00e3o', 66);
  Botao(G, 'Abrir o assistente de instala\u00e7\u00e3o', 16, 24, 260, AssistenteClick);
  Rotulo(G, '(VPS nova, usu\u00e1rio, preparo, .env, nginx e certificado)', 290, 30, 420);

  { ---- Parametros }
  T := NovaAba('Par\u00e2metros');
  { Salvar e Testar ficam numa faixa fixa no pe da aba; os campos rolam se a janela for baixa }
  PeParam := TPanel.Create(Self);
  PeParam.Parent := T;
  PeParam.Align := alBottom;
  PeParam.Height := 46;
  PeParam.BevelOuter := bvNone;
  Botao(PeParam, 'Salvar', 20, 8, 120, SalvarClick);
  Botao(PeParam, 'Testar conex\u00e3o', 150, 8, 160, TestarClick);
  Rolagem := TScrollBox.Create(Self);
  Rolagem.Parent := T;
  Rolagem.Align := alClient;
  Rolagem.BorderStyle := bsNone;
  Rolagem.VertScrollBar.Tracking := True;
  G := Grupo(Rolagem, 'Conex\u00e3o e endere\u00e7o deste ambiente', 300);
  edHost := Campo(G, 'Servidor (IP ou nome)', 26);
  edPorta := Campo(G, 'Porta SSH', 56, 80);
  edUsuario := Campo(G, 'Usu\u00e1rio SSH', 86, 200);
  edHostKeys := Campo(G, 'Impress\u00f5es digitais', 116, 480);
  edHostKeys.ReadOnly := True;
  edHostKeys.Color := clBtnFace;
  Botao(G, 'Ler do servidor', 700, 113, 160, LerChavesClick);
  edPastaRemota := Campo(G, 'Pasta no servidor', 146, 260);
  edDominio := Campo(G, 'Dom\u00ednio (sem https://)', 176, 360);
  edWebPort := Campo(G, 'Porta web (127.0.0.1)', 206, 80);
  edMailpitPort := Campo(G, 'Porta do Mailpit (hml)', 236, 80);
  chkSudo := TCheckBox.Create(Self);
  chkSudo.Parent := G;
  chkSudo.SetBounds(210, 266, 560, 22);
  chkSudo.Caption := Tx('Usar sudo nos comandos de administrador (a mesma senha do SSH)');
  G := Grupo(Rolagem, 'Gerais (valem para os dois ambientes)', 160);
  edPastaTramo := Campo(G, 'Pasta do tramo_v2', 26, 480);
  edPastaPutty := Campo(G, 'Pasta do PuTTY', 56, 480);
  edPastaPacotes := Campo(G, 'Pasta dos pacotes', 86, 480);
  edEmailCertbot := Campo(G, 'E-mail do certificado (TLS)', 116, 300);
end;

procedure TFormPrincipal.AoMostrar(Sender: TObject);
begin
  OnShow := nil;
  { Nada configurado ainda: comeca pelo assistente }
  if (LerAmbiente(ambHml).Host = '') and (LerAmbiente(ambPrd).Host = '') then
    TThread.ForceQueue(nil,
      procedure
      begin
        AssistenteClick(nil);
      end);
end;

procedure TFormPrincipal.AssistenteClick(Sender: TObject);
begin
  if FOcupado then Exit;
  AbrirAssistente(Self);
  CarregarParametros;
  AtualizarModoDeploy;
end;

procedure TFormPrincipal.SetOcupado(const AValor: Boolean);
begin
  inherited;
  if AValor then Barra.SimpleText := 'Trabalhando...' else Barra.SimpleText := 'Pronto';
  if not AValor then AtualizarModoDeploy;
end;

function TFormPrincipal.DescricaoAlvo: string;
begin
  Result := '[' + Tx(NOMES_AMB[FAmbiente]) + ']';
end;

{ ---------------------------------------------------------------- parametros }

procedure TFormPrincipal.AmbienteMudou(Sender: TObject);
begin
  FAmbiente := TAmbiente(cbAmbiente.ItemIndex);
  CarregarParametros;
  AtualizarModoDeploy;
  cbVersoesServidor.Items.Clear;
  lblVersaoServidor.Caption := Tx('Vers\u00e3o no servidor: (n\u00e3o consultada)');
end;

procedure TFormPrincipal.CarregarParametros;
var
  A: TAmbienteCfg;
  G: TConfigGeral;
begin
  A := LerAmbiente(FAmbiente);
  G := LerGeral;
  edHost.Text := A.Host;
  edPorta.Text := IntToStr(A.Porta);
  edUsuario.Text := A.Usuario;
  edHostKeys.Text := A.HostKeys;
  edPastaRemota.Text := A.PastaRemota;
  edDominio.Text := A.Dominio;
  edWebPort.Text := IntToStr(A.WebPort);
  edMailpitPort.Text := IntToStr(A.MailpitPort);
  edMailpitPort.Enabled := FAmbiente = ambHml;
  chkSudo.Checked := A.UsarSudo;
  edPastaTramo.Text := G.PastaTramo;
  edPastaPutty.Text := G.PastaPutty;
  edPastaPacotes.Text := G.PastaPacotes;
  edEmailCertbot.Text := G.EmailCertbot;
  if A.Host = '' then
    lblAlvo.Caption := Tx(NOMES_AMB[FAmbiente]) + Tx(': ainda n\u00e3o instalado (use o assistente)')
  else
    lblAlvo.Caption := Tx(NOMES_AMB[FAmbiente]) + ':  ' + A.Usuario + '@' + A.Host + '  ->  https://' + A.Dominio;
  if FAmbiente = ambPrd then lblAlvo.Font.Color := clRed else lblAlvo.Font.Color := clWindowText;
end;

function TFormPrincipal.ParametrosDaTela: TAmbienteCfg;
begin
  Result.Host := Trim(edHost.Text);
  Result.Porta := StrToIntDef(Trim(edPorta.Text), 0);
  Result.Usuario := Trim(edUsuario.Text);
  Result.HostKeys := Trim(edHostKeys.Text);
  Result.PastaRemota := Trim(edPastaRemota.Text);
  Result.Dominio := LowerCase(Trim(edDominio.Text));
  Result.WebPort := StrToIntDef(Trim(edWebPort.Text), 0);
  Result.MailpitPort := StrToIntDef(Trim(edMailpitPort.Text), 8091);
  Result.UsarSudo := chkSudo.Checked and (Result.Usuario <> 'root');
end;

function TFormPrincipal.GeralDaTela: TConfigGeral;
begin
  Result.PastaTramo := ExcludeTrailingPathDelimiter(Trim(edPastaTramo.Text));
  Result.PastaPutty := ExcludeTrailingPathDelimiter(Trim(edPastaPutty.Text));
  Result.PastaPacotes := ExcludeTrailingPathDelimiter(Trim(edPastaPacotes.Text));
  Result.EmailCertbot := Trim(edEmailCertbot.Text);
end;

procedure TFormPrincipal.SalvarClick(Sender: TObject);
var
  A: TAmbienteCfg;
  Erro: string;
begin
  A := ParametrosDaTela;
  Erro := A.Validar;
  if Erro <> '' then
  begin
    MessageDlg(Erro, mtWarning, [mbOK], 0);
    Exit;
  end;
  if (GeralDaTela.EmailCertbot <> '') and not EmailValido(GeralDaTela.EmailCertbot) then
  begin
    MessageDlg(Tx('E-mail do certificado inv\u00e1lido'), mtWarning, [mbOK], 0);
    Exit;
  end;
  GravarAmbiente(FAmbiente, A);
  GravarGeral(GeralDaTela);
  CarregarParametros;
  Log(Tx('Par\u00e2metros salvos (sem senha) em ') + TPath.Combine(PastaDados, 'ambientes.ini'));
end;

procedure TFormPrincipal.LerChavesClick(Sender: TObject);
var
  Erro, Texto: string;
  Chaves, SoFp: TArray<string>;
begin
  Screen.Cursor := crHourGlass;
  try
    Chaves := LerImpressoesDigitais(GeralDaTela.PastaPutty, Trim(edHost.Text), StrToIntDef(edPorta.Text, 22), Erro);
  finally
    Screen.Cursor := crDefault;
  end;
  if Erro <> '' then
  begin
    MessageDlg(Erro, mtError, [mbOK], 0);
    Exit;
  end;
  Texto := '';
  SoFp := [];
  for var C in Chaves do
  begin
    Texto := Texto + C + sLineBreak;
    SoFp := SoFp + [C.Split([' '])[0]];
  end;
  if MessageDlg(Tx('O servidor apresentou estas impress\u00f5es digitais:') + sLineBreak + sLineBreak + Texto + sLineBreak
    + Tx('Confira com o console da VPS ("ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub"). S\u00e3o essas mesmo?'),
    mtConfirmation, [mbYes, mbNo], 0) = mrYes then
  begin
    edHostKeys.Text := string.Join(';', SoFp);
    Log(Tx('Impress\u00f5es digitais aceitas. Clique em Salvar.'));
  end;
end;

{ ---------------------------------------------------------------- infraestrutura }

function TFormPrincipal.RotuloSenha: string;
var
  A: TAmbienteCfg;
begin
  A := LerAmbiente(FAmbiente);
  Result := Tx('Senha de ') + A.Usuario + '@' + A.Host + ':';
end;

function TFormPrincipal.ExigirConfigurado: Boolean;
var
  Erro: string;
begin
  Erro := LerAmbiente(FAmbiente).Validar;
  Result := Erro = '';
  if not Result then
    MessageDlg(Tx(NOMES_AMB[FAmbiente]) + Tx(' ainda n\u00e3o est\u00e1 configurada: ') + Erro + sLineBreak + sLineBreak
      + Tx('Use o assistente de instala\u00e7\u00e3o (bot\u00e3o no topo) ou a aba Par\u00e2metros.'), mtWarning, [mbOK], 0);
end;

function TFormPrincipal.NovaSsh(const ASenha: string): TSsh;
var
  A: TAmbienteCfg;
  Erro: string;
begin
  A := LerAmbiente(FAmbiente);
  Erro := A.Validar;
  if Erro <> '' then
    raise Exception.Create(Tx('Par\u00e2metros do ambiente: ') + Erro + Tx(' (aba Par\u00e2metros, Salvar)'));
  Result := TSsh.Create(A, LerGeral.PastaPutty, ASenha);
end;

{ ---------------------------------------------------------------- deploy }

procedure TFormPrincipal.AtualizarModoDeploy;
var
  Versoes: TArray<string>;
begin
  if FAmbiente = ambHml then
  begin
    lblVersao.Caption := Tx('Vers\u00e3o nova:');
    edVersao.Visible := True;
    cbVersaoHml.Visible := False;
    if not FOcupado then edVersao.Text := FormatDateTime('yyyymmdd-hhnn', Now);
    btnDeploy.Caption := Tx('Montar e enviar para a Homologa\u00e7\u00e3o');
  end
  else
  begin
    lblVersao.Caption := Tx('Vers\u00e3o aprovada na homologa\u00e7\u00e3o:');
    edVersao.Visible := False;
    cbVersaoHml.Visible := True;
    Versoes := VersoesNoHistorico(ambHml);
    cbVersaoHml.Items.Clear;
    for var V in Versoes do cbVersaoHml.Items.Add(V);
    if cbVersaoHml.Items.Count > 0 then cbVersaoHml.ItemIndex := 0;
    btnDeploy.Caption := Tx('Promover para a PRODU\u00c7\u00c3O');
  end;
end;

procedure TFormPrincipal.ConsultarClick(Sender: TObject);
var
  Saida: string;
begin
  if not ExigirConfigurado then Exit;
  Saida := '';
  Rodar(Tx('Consultar o servidor'), RotuloSenha,
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(ASenha);
      try
        Ssh.Capturar('tail -n 1 ' + Ssh.Cfg.PastaRemota + '/RELEASES 2>/dev/null || true', Saida);
      finally
        Ssh.Free;
      end;
      if Saida = '' then Saida := Tx('nenhuma (ambiente ainda n\u00e3o instalado)');
      LogT(Tx('No servidor: ') + Saida);
    end,
    procedure(AOk: Boolean)
    begin
      if AOk then lblVersaoServidor.Caption := Tx('Vers\u00e3o no servidor: ') + Saida.Replace(#9, '  ');
    end);
end;

procedure TFormPrincipal.DeployClick(Sender: TObject);
var
  Versao: string;
  G: TConfigGeral;
  Amb: TAmbiente;
  Cfg: TAmbienteCfg;
begin
  if not ExigirConfigurado then Exit;
  G := LerGeral;
  Amb := FAmbiente;
  Cfg := LerAmbiente(Amb);
  if Amb = ambHml then
    Versao := Trim(edVersao.Text)
  else
  begin
    if cbVersaoHml.ItemIndex < 0 then
    begin
      MessageDlg(Tx('Nenhuma vers\u00e3o passou pela homologa\u00e7\u00e3o ainda.'), mtWarning, [mbOK], 0);
      Exit;
    end;
    Versao := cbVersaoHml.Text;
    if not ConfirmarDigitando(Tx('Promover a vers\u00e3o ') + Versao + Tx(' para a PRODU\u00c7\u00c3O (') + Cfg.Dominio + ').') then
      Exit;
  end;
  if not VersaoValida(Versao) then
  begin
    MessageDlg(Tx('Vers\u00e3o inv\u00e1lida (letras, d\u00edgitos, ponto, h\u00edfen)'), mtWarning, [mbOK], 0);
    Exit;
  end;
  PrepararPassos(lvPassos, PassosDoDeploy(Amb, Cfg.Dominio));
  Rodar(Tx('Deploy da vers\u00e3o ') + Versao, RotuloSenha,
    procedure(ASenha: string)
    begin
      ExecutarDeploy(Amb, Cfg, G, Versao, ASenha, LinhaLog(), PassoNaLista(lvPassos), CancelFunc());
      LogT(Tx('Vers\u00e3o ') + Versao + Tx(' no ar em ') + Tx(NOMES_AMB[Amb]) + '.');
    end);
end;

{ ---------------------------------------------------------------- operacao }

procedure TFormPrincipal.TestarClick(Sender: TObject);
begin
  SalvarClick(nil);
  if LerAmbiente(FAmbiente).Validar <> '' then Exit;
  Rodar(Tx('Testar a conex\u00e3o'), RotuloSenha,
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(ASenha);
      try
        TestarUsuarioDeploy(Ssh, LinhaLog(), CancelFunc());
        Ssh.Executar('(docker --version && docker compose version) 2>&1 || echo sem docker ainda', LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
    end);
end;

procedure TFormPrincipal.LogsClick(Sender: TObject);
begin
  if not ExigirConfigurado then Exit;
  Rodar(Tx('Logs da API'), RotuloSenha,
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(ASenha);
      try
        Ssh.Executar('cd ' + Ssh.Cfg.PastaRemota + ' && docker compose -f compose.yml --env-file .env ps && docker compose -f compose.yml --env-file .env logs --tail 200 api web',
          LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
    end);
end;

procedure TFormPrincipal.UsuariosAuditoriaClick(Sender: TObject);
var
  Nomes: string;
  Lista: TArray<string>;
  Senhas: string;
begin
  if not ExigirConfigurado then Exit;
  Nomes := 'ralph,pedro';
  if not InputQuery(Tx('Usu\u00e1rios da auditoria'),
    Tx('Nomes separados por v\u00edrgula (substitui TODOS os usu\u00e1rios atuais do painel):'), Nomes) then Exit;
  Lista := LowerCase(Nomes.Replace(' ', '')).Split([','], TStringSplitOptions.ExcludeEmpty);
  Senhas := '';
  Rodar(Tx('Usu\u00e1rios da auditoria'), RotuloSenha,
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(ASenha);
      try
        InstalarUsuariosAuditoria(Ssh, Lista, Senhas, LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
    end,
    procedure(AOk: Boolean)
    begin
      if AOk and (Senhas <> '') then
      begin
        Clipboard.AsText := Senhas;
        MessageDlg(Tx('Senhas do painel de auditoria (copiadas para a \u00e1rea de transfer\u00eancia). ') +
          Tx('Elas n\u00e3o ficam guardadas em lugar nenhum: guarde num cofre de senhas agora.') + sLineBreak + sLineBreak +
          Senhas, mtInformation, [mbOK], 0);
        ZerarTexto(Senhas);
      end;
    end);
end;

procedure TFormPrincipal.ConferirHttpsClick(Sender: TObject);
var
  Cfg: TAmbienteCfg;
begin
  if not ExigirConfigurado then Exit;
  Cfg := LerAmbiente(FAmbiente);
  Rodar(Tx('Conferir o https'), '',
    procedure(ASenha: string)
    var
      Resumo: string;
    begin
      ConferirDns(Cfg.Dominio, Cfg.Host, Resumo);
      LogT(Resumo);
      ConferirHttps(Cfg.Dominio, Cfg.Host, Resumo);
      LogT(Resumo);
    end);
end;

procedure TFormPrincipal.BackupClick(Sender: TObject);
begin
  if not ExigirConfigurado then Exit;
  Rodar(Tx('Backup'), RotuloSenha,
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(ASenha);
      try
        Exigir(Ssh.Executar(Ssh.Cfg.PastaRemota + '/backup.sh', LinhaLog(), CancelFunc()), CancelFunc(), 'O backup falhou');
      finally
        Ssh.Free;
      end;
    end);
end;

procedure TFormPrincipal.ListarClick(Sender: TObject);
var
  Versoes: TArray<string>;
begin
  if not ExigirConfigurado then Exit;
  Versoes := [];
  Rodar(Tx('Vers\u00f5es no servidor'), RotuloSenha,
    procedure(ASenha: string)
    var
      Ssh: TSsh;
      Saida: string;
    begin
      Ssh := NovaSsh(ASenha);
      try
        Ssh.Capturar('tac ' + Ssh.Cfg.PastaRemota + '/RELEASES 2>/dev/null | head -n 20', Saida);
      finally
        Ssh.Free;
      end;
      for var L in Saida.Split([#10], TStringSplitOptions.ExcludeEmpty) do
      begin
        LogT('  ' + L.Trim.Replace(#9, '  '));
        var Partes := L.Trim.Split([#9]);
        if Length(Partes) = 2 then Versoes := Versoes + [Partes[1]];
      end;
    end,
    procedure(AOk: Boolean)
    begin
      cbVersoesServidor.Items.Clear;
      for var V in Versoes do
        if cbVersoesServidor.Items.IndexOf(V) < 0 then cbVersoesServidor.Items.Add(V);
      if cbVersoesServidor.Items.Count > 1 then cbVersoesServidor.ItemIndex := 1
      else if cbVersoesServidor.Items.Count > 0 then cbVersoesServidor.ItemIndex := 0;
    end);
end;

procedure TFormPrincipal.VoltarClick(Sender: TObject);
var
  Versao: string;
begin
  if cbVersoesServidor.ItemIndex < 0 then
  begin
    MessageDlg(Tx('Liste as vers\u00f5es do servidor e escolha uma.'), mtWarning, [mbOK], 0);
    Exit;
  end;
  Versao := cbVersoesServidor.Text;
  if not VersaoValida(Versao) then Exit;
  if MessageDlg(Tx('Voltar para a vers\u00e3o ') + Versao + Tx('? O c\u00f3digo volta; o banco N\u00c3O (migrations n\u00e3o se desfazem). ')
    + Tx('Se a vers\u00e3o atual aplicou migration, restaure tamb\u00e9m o backup.'), mtWarning, [mbYes, mbNo], 0) <> mrYes then Exit;
  if (FAmbiente = ambPrd) and not ConfirmarDigitando(Tx('Voltar a PRODU\u00c7\u00c3O para a vers\u00e3o ') + Versao + '.') then Exit;
  Rodar(Tx('Voltar para a vers\u00e3o ') + Versao, RotuloSenha,
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(ASenha);
      try
        Exigir(Ssh.Executar(Ssh.Cfg.PastaRemota + '/aplicar.sh ' + Versao + ' --voltar', LinhaLog(), CancelFunc()),
          CancelFunc(), 'A volta falhou (veja o log)');
      finally
        Ssh.Free;
      end;
    end);
end;

end.
