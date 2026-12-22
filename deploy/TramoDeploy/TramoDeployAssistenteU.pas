unit TramoDeployAssistenteU;

{ Assistente de instalacao: leva uma VPS nova (Ubuntu 24.04 recem-instalado) ate o ambiente no ar com https, um
  passo por pagina, na ordem. Cada passo tem a sua acao e, quando da, um "ja esta feito: conferir". O progresso fica
  no ambientes.ini (por ambiente e por host): fechar e abrir de novo continua de onde parou.
  Passos 2 e 3 (usuario do deploy e preparar a VPS) sao da maquina: na mesma VPS, o segundo ambiente ja os encontra
  feitos. }

interface

uses
  System.SysUtils, System.Classes, System.Types, Vcl.Forms, Vcl.Controls, Vcl.StdCtrls, Vcl.ExtCtrls, Vcl.ComCtrls,
  TramoDeployConfigU, TramoDeploySshU, TramoDeployBaseU;

const
  N_PASSOS = 9;
  P_CHECKLIST = 0;
  P_SERVIDOR = 1;
  P_USUARIO = 2;
  P_PREPARAR = 3;
  P_DOMINIO = 4;
  P_ENV = 5;
  P_DEPLOY = 6;
  P_HTTPS = 7;
  P_FINAL = 8;

type
  TItemChecagem = record
    Nome: string;
    Ok: Boolean;
    Obrigatorio: Boolean;
    Detalhe: string;
  end;

  TFormAssistente = class(TFormBase)
  private
    FAmb: TAmbiente;
    FCfg: TAmbienteCfg;
    FPasso: Integer;
    FFeito: array[0..N_PASSOS - 1] of Boolean;
    FAutoOk: Boolean;
    FCarregando: Boolean;
    { moldura }
    lbPassos: TListBox;
    Paginas: TPageControl;
    lblTitulo, lblDescricao, lblSituacao: TLabel;
    btnVoltar, btnProximo, btnFechar: TButton;
    { 0 checklist }
    rbHml, rbPrd: TRadioButton;
    lvAuto: TListView;
    chkManuais: TArray<TCheckBox>;
    chkSmtp: TCheckBox;
    { 1 servidor }
    edHost, edPorta, edChaves: TEdit;
    btnCopiarOutro: TButton;
    { 2 usuario }
    edUsuario: TEdit;
    { 4 dominio }
    edDominio, edWebPort, edMailpitPort, edEmail: TEdit;
    lblDns: TLabel;
    { 5 env }
    edSmtp, edFrom, edMailpitSenha: TEdit;
    lblSmtp, lblFrom, lblEnv, lblMailpit: TLabel;
    btnCorrigirDominio, btnCopiarMailpit: TButton;
    { 6 deploy }
    lblVersao: TLabel;
    edVersao: TEdit;
    cbVersao: TComboBox;
    btnDeploy: TButton;
    lvDeploy: TListView;
    { 7 https }
    lblHttps: TLabel;
    { 8 final }
    lblFinal: TLabel;
    btnAbrirMailpit: TButton;
    { moldura e navegacao }
    procedure MontarTela;
    function NovaPagina: TScrollBox;
    procedure IrPara(const APasso: Integer);
    procedure AtualizarNavegacao;
    function PrimeiroPendente: Integer;
    function SecaoDoPasso(const APasso: Integer; out AChave: string): string;
    procedure CarregarProgresso;
    procedure MarcarFeito(const APasso: Integer; const AFeito: Boolean = True);
    procedure DesenharPasso(Control: TWinControl; Index: Integer; Rect: TRect; State: TOwnerDrawState);
    procedure PassoClicado(Sender: TObject);
    procedure VoltarClick(Sender: TObject);
    procedure ProximoClick(Sender: TObject);
    procedure FecharClick(Sender: TObject);
    procedure AoMostrar(Sender: TObject);
    { estado }
    procedure TrocarAmbiente(const AAmb: TAmbiente);
    procedure CarregarCampos;
    function NovaSsh(const AUsuario, ASenha: string): TSsh;
    function RotuloSenha(const AUsuario: string): string;
    { 0 }
    procedure AmbienteClick(Sender: TObject);
    procedure VerificarPcClick(Sender: TObject);
    procedure ManualClick(Sender: TObject);
    procedure AvaliarChecklist;
    { 1 }
    procedure HostMudou(Sender: TObject);
    procedure LerChavesClick(Sender: TObject);
    procedure CopiarOutroClick(Sender: TObject);
    { 2 }
    procedure CriarUsuarioClick(Sender: TObject);
    procedure TestarUsuarioClick(Sender: TObject);
    { 3 }
    procedure PrepararClick(Sender: TObject);
    procedure VerificarVpsClick(Sender: TObject);
    { 4 }
    procedure SalvarDominioClick(Sender: TObject);
    procedure ConferirDnsClick(Sender: TObject);
    { 5 }
    procedure CriarEnvClick(Sender: TObject);
    procedure CorrigirDominioClick(Sender: TObject);
    procedure CopiarMailpitClick(Sender: TObject);
    { 6 }
    procedure DeployClick(Sender: TObject);
    procedure VerificarDeployClick(Sender: TObject);
    { 7 }
    procedure HttpsClick(Sender: TObject);
    procedure VerificarHttpsClick(Sender: TObject);
    { 8 }
    procedure ConferirFinalClick(Sender: TObject);
    procedure AbrirSistemaClick(Sender: TObject);
    procedure AbrirMailpitClick(Sender: TObject);
    procedure BloquearRootClick(Sender: TObject);
  protected
    procedure SetOcupado(const AValor: Boolean); override;
    function DescricaoAlvo: string; override;
  public
    constructor Create(AOwner: TComponent); override;
  end;

{ Abre o assistente (modal). Volta True se algum parametro pode ter mudado. }
procedure AbrirAssistente(AOwner: TComponent);

implementation

uses
  Winapi.Windows, Winapi.ShellAPI, System.UITypes, System.IOUtils, Vcl.Dialogs, Vcl.Graphics, Vcl.Clipbrd,
  TramoDeployUtilU, TramoDeployProcU, TramoDeployFluxosU;

const
  NOMES_AMB: array[TAmbiente] of string = ('Homologa\u00e7\u00e3o', 'Produ\u00e7\u00e3o');

  TITULOS: array[0..N_PASSOS - 1] of string = (
    'Checklist inicial',
    'Servidor e impress\u00e3o digital',
    'Usu\u00e1rio do deploy',
    'Preparar a VPS',
    'Dom\u00ednio e DNS',
    'Arquivo .env (segredos)',
    'Primeiro deploy',
    'nginx e certificado (https)',
    'Confer\u00eancia final e seguran\u00e7a');

  DESCRICOES: array[0..N_PASSOS - 1] of string = (
    'Escolha o ambiente que vai instalar e confira se tem tudo \u00e0 m\u00e3o. O assistente confere sozinho o que est\u00e1 neste PC; '
      + 'o resto, marque voc\u00ea.',
    'O IP da VPS aparece no painel do provedor. A impress\u00e3o digital identifica o servidor: a cada conex\u00e3o o app confere '
      + 'que \u00e9 a sua VPS (e n\u00e3o um intermedi\u00e1rio) antes de mandar a senha.',
    'O dia a dia n\u00e3o usa o root. O assistente entra uma \u00fanica vez como root e cria o usu\u00e1rio do deploy, com sudo. '
      + 'Depois disso o app sempre pede a senha deste usu\u00e1rio. Se o usu\u00e1rio j\u00e1 existe, s\u00f3 teste.',
    'Instala Docker, nginx, certbot, firewall (s\u00f3 22, 80 e 443), fail2ban e as atualiza\u00e7\u00f5es autom\u00e1ticas de seguran\u00e7a, '
      + 'e cria /opt/tramo/hml e /opt/tramo/prd. Uma vez por VPS; leva de 3 a 5 minutos.',
    'O endere\u00e7o deste ambiente (ex.: homolog.seudominio.com.br). No painel de DNS, um registro A com esse nome aponta '
      + 'para o IP da VPS. O assistente confere nos DNS p\u00fablicos do Google e da Cloudflare.',
    'O .env guarda as senhas do banco, do Redis e as chaves da API, geradas aqui com segredos fortes e gravadas na VPS '
      + 'com permiss\u00e3o 600. Um .env que j\u00e1 existe nunca \u00e9 sobrescrito.',
    'Homologa\u00e7\u00e3o: compila a API, faz o build do front, monta as imagens, envia e sobe. Produ\u00e7\u00e3o: promove o MESMO pacote '
      + 'que passou pela homologa\u00e7\u00e3o (sem recompilar).',
    'O nginx da VPS recebe os acessos (80/443) e repassa para o ambiente. O certificado \u00e9 gratuito (Let''s Encrypt) e se '
      + 'renova sozinho. O DNS do passo 5 precisa j\u00e1 apontar para a VPS.',
    'Confere o https de ponta a ponta e, por fim, fecha o login do root pelo SSH (o acesso passa a ser s\u00f3 pelo '
      + 'usu\u00e1rio do deploy).');

procedure AbrirAssistente(AOwner: TComponent);
var
  F: TFormAssistente;
begin
  F := TFormAssistente.Create(AOwner);
  try
    F.ShowModal;
  finally
    F.Free;
  end;
end;

{ ---------------------------------------------------------------- moldura }

constructor TFormAssistente.Create(AOwner: TComponent);
begin
  inherited Create(AOwner);
  Caption := Tx('Tramo \u2014 Assistente de instala\u00e7\u00e3o na VPS');
  Width := 1060;
  Height := 820;
  if Height > Screen.WorkAreaHeight - 20 then Height := Screen.WorkAreaHeight - 20;
  Position := poScreenCenter;
  Constraints.MinWidth := 980;
  Constraints.MinHeight := 600;
  MontarTela;
  OnShow := AoMostrar;
  FCarregando := True;
  try
    TrocarAmbiente(ambHml);
  finally
    FCarregando := False;
  end;
end;

function TFormAssistente.NovaPagina: TScrollBox;
var
  T: TTabSheet;
begin
  T := TTabSheet.Create(Self);
  T.PageControl := Paginas;
  T.TabVisible := False;
  Result := TScrollBox.Create(Self);
  Result.Parent := T;
  Result.Align := alClient;
  Result.BorderStyle := bsNone;
  Result.VertScrollBar.Tracking := True;
end;

procedure TFormAssistente.MontarTela;
var
  Corpo, Direita, Cabeca, Nav: TPanel;
  P: TScrollBox;
  L: TLabel;
  Y: Integer;

  procedure Manual(const ATexto: string);
  var
    C: TCheckBox;
  begin
    C := TCheckBox.Create(Self);
    C.Parent := P;
    C.SetBounds(20, Y, 700, 22);
    C.Caption := Tx(ATexto);
    C.OnClick := ManualClick;
    chkManuais := chkManuais + [C];
    Inc(Y, 26);
  end;

begin
  MontarLog(150);

  Corpo := TPanel.Create(Self);
  Corpo.Parent := Self;
  Corpo.Align := alClient;
  Corpo.BevelOuter := bvNone;

  lbPassos := TListBox.Create(Self);
  lbPassos.Parent := Corpo;
  lbPassos.Align := alLeft;
  lbPassos.AlignWithMargins := True;
  lbPassos.Margins.SetBounds(10, 10, 0, 10);
  lbPassos.Width := 250;
  lbPassos.Style := lbOwnerDrawFixed;
  lbPassos.ItemHeight := 34;
  lbPassos.OnDrawItem := DesenharPasso;
  lbPassos.OnClick := PassoClicado;
  for var I := 0 to N_PASSOS - 1 do
    lbPassos.Items.Add(Tx(TITULOS[I]));
  FBotoes := FBotoes + [lbPassos];

  Direita := TPanel.Create(Self);
  Direita.Parent := Corpo;
  Direita.Align := alClient;
  Direita.BevelOuter := bvNone;

  Cabeca := TPanel.Create(Self);
  Cabeca.Parent := Direita;
  Cabeca.Align := alTop;
  Cabeca.Height := 86;
  Cabeca.BevelOuter := bvNone;
  lblTitulo := Rotulo(Cabeca, '', 16, 12, 740);
  lblTitulo.Anchors := [akLeft, akTop, akRight];
  lblTitulo.Font.Size := 13;
  lblTitulo.Font.Style := [fsBold];
  lblTitulo.Height := 28;
  lblDescricao := Texto(Cabeca, '', 16, 42, 740, 42);
  lblDescricao.Anchors := [akLeft, akTop, akRight];

  Nav := TPanel.Create(Self);
  Nav.Parent := Direita;
  Nav.Align := alBottom;
  Nav.Height := 50;
  Nav.BevelOuter := bvNone;
  lblSituacao := Rotulo(Nav, '', 16, 16, 380);
  lblSituacao.Font.Style := [fsBold];
  btnVoltar := Botao(Nav, '< Voltar', 0, 10, 110, VoltarClick);
  btnProximo := Botao(Nav, 'Pr\u00f3ximo >', 0, 10, 130, ProximoClick);
  btnFechar := Botao(Nav, 'Fechar', 0, 10, 100, FecharClick);
  btnFechar.Left := Nav.Width - 112;
  btnProximo.Left := btnFechar.Left - 146;
  btnVoltar.Left := btnProximo.Left - 118;
  btnVoltar.Anchors := [akTop, akRight];
  btnProximo.Anchors := [akTop, akRight];
  btnFechar.Anchors := [akTop, akRight];
  btnProximo.Font.Style := [fsBold];
  btnProximo.Default := True;
  { Fechar nao entra em FBotoes: com uma operacao rodando, fechar pergunta antes (FecharQuery) }
  FBotoes := Copy(FBotoes, 0, Length(FBotoes) - 1);

  Paginas := TPageControl.Create(Self);
  Paginas.Parent := Direita;
  Paginas.Align := alClient;
  Paginas.AlignWithMargins := True;
  Paginas.Margins.SetBounds(10, 0, 10, 0);

  { ---- 0 checklist }
  P := NovaPagina;
  Rotulo(P, 'Ambiente a instalar:', 20, 14, 150);
  rbHml := TRadioButton.Create(Self);
  rbHml.Parent := P;
  rbHml.SetBounds(175, 13, 140, 22);
  rbHml.Caption := Tx('Homologa\u00e7\u00e3o');
  rbHml.OnClick := AmbienteClick;
  rbPrd := TRadioButton.Create(Self);
  rbPrd.Parent := P;
  rbPrd.SetBounds(325, 13, 140, 22);
  rbPrd.Caption := Tx('Produ\u00e7\u00e3o');
  rbPrd.OnClick := AmbienteClick;
  FBotoes := FBotoes + [rbHml, rbPrd];
  L := Rotulo(P, 'Neste PC (conferido pelo assistente):', 20, 48, 400);
  L.Font.Style := [fsBold];
  Botao(P, 'Conferir de novo', 560, 42, 160, VerificarPcClick);
  lvAuto := TListView.Create(Self);
  lvAuto.Parent := P;
  lvAuto.SetBounds(20, 78, 700, 148);
  lvAuto.ViewStyle := vsReport;
  lvAuto.ReadOnly := True;
  lvAuto.RowSelect := True;
  with lvAuto.Columns.Add do begin Caption := 'Item'; Width := 250; end;
  with lvAuto.Columns.Add do begin Caption := Tx('Situa\u00e7\u00e3o'); Width := 80; end;
  with lvAuto.Columns.Add do begin Caption := 'Detalhe'; Width := 345; end;
  L := Rotulo(P, 'Com voc\u00ea (marque):', 20, 238, 400);
  L.Font.Style := [fsBold];
  Y := 262;
  Manual('A VPS est\u00e1 criada com Ubuntu 24.04 LTS (m\u00ednimo: 2 vCPU, 4 GB de RAM, 40 GB de disco)');
  Manual('Tenho o IP da VPS e a senha do root (definida no painel do provedor)');
  Manual('Se a VPS j\u00e1 tinha outro sistema: sei que reinstalar o Ubuntu apaga tudo o que havia nela');
  Manual('Tenho acesso ao painel de DNS do dom\u00ednio (ex.: Locaweb, Registro.br, Cloudflare)');
  Manual('Criei no DNS o registro A do endere\u00e7o deste ambiente apontando para o IP da VPS');
  Manual('Tenho um e-mail para os avisos do certificado https (Let''s Encrypt)');
  Manual('Tenho os dados do SMTP real da produ\u00e7\u00e3o (servidor, porta, usu\u00e1rio e senha)');
  chkSmtp := chkManuais[High(chkManuais)];

  { ---- 1 servidor }
  P := NovaPagina;
  edHost := Campo(P, 'IP da VPS', 20, 220, 190);
  edHost.OnChange := HostMudou;
  edPorta := Campo(P, 'Porta SSH', 52, 80, 190);
  edPorta.OnChange := HostMudou;
  edChaves := Campo(P, 'Impress\u00e3o digital', 84, 470, 190);
  edChaves.ReadOnly := True;
  edChaves.Color := clBtnFace;
  Botao(P, 'Ler a impress\u00e3o digital', 190, 122, 220, LerChavesClick);
  btnCopiarOutro := Botao(P, '', 420, 122, 300, CopiarOutroClick);
  Texto(P, 'Para conferir a digital: no console da VPS (painel do provedor) ou pelo PuTTY, rode'
    + sLineBreak + '    ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'
    + sLineBreak + 'e compare o SHA256 com o que o assistente mostrar.', 20, 172, 700, 60);

  { ---- 2 usuario }
  P := NovaPagina;
  edUsuario := Campo(P, 'Usu\u00e1rio do deploy', 20, 160, 190);
  Botao(P, 'Criar o usu\u00e1rio (pede a senha do root)', 190, 60, 300, CriarUsuarioClick);
  Botao(P, 'O usu\u00e1rio j\u00e1 existe: testar', 500, 60, 220, TestarUsuarioClick);
  Texto(P, 'Ao criar, o assistente pede a senha do root (a do painel do provedor) e a senha nova do usu\u00e1rio, duas '
    + 'vezes. Use uma senha forte (12 caracteres ou mais) e guarde-a num gerenciador de senhas: \u00e9 ela que o app vai '
    + 'pedir a cada deploy. Nenhuma das duas \u00e9 gravada.', 20, 106, 700, 60);

  { ---- 3 preparar }
  P := NovaPagina;
  Botao(P, 'Preparar a VPS', 20, 20, 220, PrepararClick).Font.Style := [fsBold];
  Botao(P, 'J\u00e1 preparei: conferir', 250, 20, 220, VerificarVpsClick);
  Texto(P, 'Logo depois de instalar o Ubuntu, ele faz sozinho as atualiza\u00e7\u00f5es do sistema e prende o instalador de '
    + 'pacotes por alguns minutos. Se o log mostrar "Could not get lock", espere 5 minutos e clique de novo: o preparo '
    + 'pode rodar quantas vezes precisar.', 20, 66, 700, 60);

  { ---- 4 dominio }
  P := NovaPagina;
  edDominio := Campo(P, 'Dom\u00ednio do ambiente', 20, 320, 210);
  Rotulo(P, '(sem https://)', 540, 24, 150);
  edEmail := Campo(P, 'E-mail do certificado', 52, 320, 210);
  edWebPort := Campo(P, 'Porta interna do site', 84, 80, 210);
  Rotulo(P, '(s\u00f3 muda se houver conflito na VPS)', 300, 88, 300);
  edMailpitPort := Campo(P, 'Porta interna do Mailpit', 116, 80, 210);
  Botao(P, 'Salvar e conferir o DNS', 210, 156, 220, SalvarDominioClick).Font.Style := [fsBold];
  Botao(P, 'Conferir o DNS de novo', 440, 156, 200, ConferirDnsClick);
  lblDns := Texto(P, '', 20, 200, 700, 80);

  { ---- 5 env }
  P := NovaPagina;
  lblSmtp := Rotulo(P, 'SMTP real', 16, 24, 190);
  edSmtp := TEdit.Create(Self);
  edSmtp.Parent := P;
  edSmtp.SetBounds(210, 20, 480, 24);
  edSmtp.PasswordChar := '*';
  lblFrom := Rotulo(P, 'Remetente', 16, 56, 190);
  edFrom := TEdit.Create(Self);
  edFrom.Parent := P;
  edFrom.SetBounds(210, 52, 480, 24);
  Botao(P, 'Criar o .env', 210, 92, 200, CriarEnvClick).Font.Style := [fsBold];
  btnCorrigirDominio := Botao(P, 'Corrigir o dom\u00ednio no .env', 420, 92, 240, CorrigirDominioClick);
  btnCorrigirDominio.Visible := False;
  lblEnv := Texto(P, '', 20, 136, 700, 60);
  lblMailpit := Texto(P, '', 20, 200, 700, 40);
  lblMailpit.Font.Style := [fsBold];
  edMailpitSenha := TEdit.Create(Self);
  edMailpitSenha.Parent := P;
  edMailpitSenha.SetBounds(20, 244, 300, 24);
  edMailpitSenha.ReadOnly := True;
  btnCopiarMailpit := Botao(P, 'Copiar a senha', 330, 241, 150, CopiarMailpitClick);
  edMailpitSenha.Visible := False;
  btnCopiarMailpit.Visible := False;

  { ---- 6 deploy }
  P := NovaPagina;
  lblVersao := Rotulo(P, '', 16, 24, 190);
  edVersao := TEdit.Create(Self);
  edVersao.Parent := P;
  edVersao.SetBounds(210, 20, 200, 24);
  cbVersao := TComboBox.Create(Self);
  cbVersao.Parent := P;
  cbVersao.Style := csDropDownList;
  cbVersao.SetBounds(210, 20, 200, 24);
  btnDeploy := Botao(P, '', 420, 16, 300, DeployClick);
  btnDeploy.Font.Style := [fsBold];
  Botao(P, 'J\u00e1 h\u00e1 vers\u00e3o no ar: conferir', 420, 52, 300, VerificarDeployClick);
  lvDeploy := NovaListaPassos(P);
  lvDeploy.SetBounds(20, 92, 700, 230);

  { ---- 7 https }
  P := NovaPagina;
  lblHttps := Texto(P, '', 20, 16, 700, 44);
  Botao(P, 'Configurar o nginx e pedir o certificado', 20, 66, 320, HttpsClick).Font.Style := [fsBold];
  Botao(P, 'J\u00e1 est\u00e1 com https: conferir', 350, 66, 240, VerificarHttpsClick);
  Texto(P, 'Se o certificado for recusado logo depois de criar o registro no DNS, \u00e9 a propaga\u00e7\u00e3o: espere uns 15 minutos '
    + 'e clique de novo.', 20, 110, 700, 40);

  { ---- 8 final }
  P := NovaPagina;
  Botao(P, 'Conferir agora', 20, 16, 180, ConferirFinalClick).Font.Style := [fsBold];
  Botao(P, 'Abrir o sistema no navegador', 210, 16, 240, AbrirSistemaClick);
  btnAbrirMailpit := Botao(P, 'Abrir o Mailpit', 460, 16, 180, AbrirMailpitClick);
  lblFinal := Texto(P, '', 20, 58, 700, 60);
  L := Rotulo(P, 'Seguran\u00e7a (recomendado, depois de tudo funcionando):', 20, 130, 600);
  L.Font.Style := [fsBold];
  Botao(P, 'Bloquear o login do root pelo SSH', 20, 156, 300, BloquearRootClick);
  Texto(P, 'Depois disso, o root n\u00e3o entra mais pelo SSH (s\u00f3 pelo console do provedor). O app continua funcionando, '
    + 'porque usa o usu\u00e1rio do deploy.', 20, 196, 700, 40);
  Texto(P, 'Pr\u00f3ximo ambiente: abra o assistente de novo e escolha o outro ambiente. Na mesma VPS, os passos 3 e 4 j\u00e1 '
    + 'aparecem feitos.', 20, 246, 700, 40);
end;

procedure TFormAssistente.AoMostrar(Sender: TObject);
begin
  OnShow := nil;
  IrPara(PrimeiroPendente);
  VerificarPcClick(nil);
end;

procedure TFormAssistente.DesenharPasso(Control: TWinControl; Index: Integer; Rect: TRect; State: TOwnerDrawState);
var
  C: TCanvas;
  Marca: string;
  Liberado: Boolean;
begin
  C := lbPassos.Canvas;
  Liberado := Index <= PrimeiroPendente;
  if Index = FPasso then
    C.Brush.Color := clHighlight
  else
    C.Brush.Color := clWindow;
  C.FillRect(Rect);
  if FFeito[Index] then
    Marca := Tx('\u2713')
  else if Index = FPasso then
    Marca := Tx('\u2192')
  else
    Marca := Tx('\u25cb');
  C.Font.Style := [];
  if Index = FPasso then
    C.Font.Color := clHighlightText
  else if FFeito[Index] then
    C.Font.Color := TColor($00007A1F)
  else if Liberado then
    C.Font.Color := clWindowText
  else
    C.Font.Color := clGrayText;
  if Index = FPasso then C.Font.Style := [fsBold];
  C.TextOut(Rect.Left + 10, Rect.Top + 8, Marca);
  C.TextOut(Rect.Left + 32, Rect.Top + 8, IntToStr(Index + 1) + '. ' + lbPassos.Items[Index]);
end;

function TFormAssistente.PrimeiroPendente: Integer;
begin
  for var I := 0 to N_PASSOS - 1 do
    if not FFeito[I] then Exit(I);
  Result := N_PASSOS - 1;
end;

procedure TFormAssistente.PassoClicado(Sender: TObject);
begin
  if (lbPassos.ItemIndex >= 0) and (lbPassos.ItemIndex <= PrimeiroPendente) then
    IrPara(lbPassos.ItemIndex)
  else
    AtualizarNavegacao;
end;

procedure TFormAssistente.IrPara(const APasso: Integer);
begin
  FPasso := APasso;
  Paginas.ActivePageIndex := APasso;
  lblTitulo.Caption := Tx('Passo ') + IntToStr(APasso + 1) + Tx(' de ') + IntToStr(N_PASSOS) + Tx(' \u2014 ') + Tx(TITULOS[APasso]);
  lblDescricao.Caption := Tx(DESCRICOES[APasso]);
  CarregarCampos;
  AtualizarNavegacao;
end;

procedure TFormAssistente.AtualizarNavegacao;
begin
  lbPassos.ItemIndex := FPasso;
  lbPassos.Invalidate;
  if FPasso = N_PASSOS - 1 then btnProximo.Caption := 'Concluir' else btnProximo.Caption := Tx('Pr\u00f3ximo >');
  if FOcupado then Exit;
  btnVoltar.Enabled := FPasso > 0;
  btnProximo.Enabled := FFeito[FPasso];
  if FFeito[FPasso] then
  begin
    lblSituacao.Caption := Tx('\u2713 Passo conclu\u00eddo');
    lblSituacao.Font.Color := TColor($00007A1F);
  end
  else
  begin
    lblSituacao.Caption := Tx('Pendente: fa\u00e7a a a\u00e7\u00e3o desta p\u00e1gina');
    lblSituacao.Font.Color := clWindowText;
  end;
end;

procedure TFormAssistente.VoltarClick(Sender: TObject);
begin
  if FPasso > 0 then IrPara(FPasso - 1);
end;

procedure TFormAssistente.ProximoClick(Sender: TObject);
begin
  if not FFeito[FPasso] then Exit;
  if FPasso < N_PASSOS - 1 then
    IrPara(FPasso + 1)
  else
    Close;
end;

procedure TFormAssistente.FecharClick(Sender: TObject);
begin
  Close;
end;

procedure TFormAssistente.SetOcupado(const AValor: Boolean);
begin
  inherited;
  if not AValor then AtualizarNavegacao;
end;

function TFormAssistente.DescricaoAlvo: string;
begin
  Result := '[' + Tx(NOMES_AMB[FAmb]) + ']';
end;

{ ---------------------------------------------------------------- progresso }

function TFormAssistente.SecaoDoPasso(const APasso: Integer; out AChave: string): string;
begin
  case APasso of
    P_CHECKLIST:
      begin
        Result := AMB_SIGLA[FAmb];
        AChave := 'checklist';
      end;
    P_USUARIO, P_PREPARAR:
      begin
        Result := 'vps';
        AChave := FCfg.Host + '.' + IntToStr(APasso);
      end;
  else
    Result := AMB_SIGLA[FAmb];
    AChave := FCfg.Host + '.' + IntToStr(APasso);
  end;
end;

procedure TFormAssistente.CarregarProgresso;
var
  Chave, Secao: string;
  Chk: Boolean;
begin
  Chk := FFeito[P_CHECKLIST];
  for var I := 0 to N_PASSOS - 1 do
  begin
    if I = P_SERVIDOR then
      FFeito[I] := (FCfg.Host <> '') and (Length(FCfg.HostKeyLista) > 0)
    else if (I <> P_CHECKLIST) and (FCfg.Host = '') then
      FFeito[I] := False
    else
    begin
      Secao := SecaoDoPasso(I, Chave);
      FFeito[I] := PassoAssistenteFeito(Secao, Chave);
    end;
  end;
  { O checklist nao e gravado: vale so enquanto o assistente esta aberto (o PC pode ter mudado) }
  FFeito[P_CHECKLIST] := Chk;
end;

procedure TFormAssistente.MarcarFeito(const APasso: Integer; const AFeito: Boolean);
var
  Chave, Secao: string;
begin
  FFeito[APasso] := AFeito;
  if (APasso <> P_SERVIDOR) and ((FCfg.Host <> '') or (APasso = P_CHECKLIST)) then
  begin
    Secao := SecaoDoPasso(APasso, Chave);
    if APasso <> P_CHECKLIST then MarcarPassoAssistente(Secao, Chave, AFeito);
  end;
  AtualizarNavegacao;
end;

{ ---------------------------------------------------------------- estado }

procedure TFormAssistente.TrocarAmbiente(const AAmb: TAmbiente);
begin
  FAmb := AAmb;
  FCfg := LerAmbiente(AAmb);
  if FCfg.PastaRemota = '' then FCfg.PastaRemota := '/opt/tramo/' + AMB_SIGLA[AAmb];
  if FCfg.Usuario = '' then FCfg.Usuario := 'tramo';
  FCarregando := True;
  try
    rbHml.Checked := AAmb = ambHml;
    rbPrd.Checked := AAmb = ambPrd;
  finally
    FCarregando := False;
  end;
  chkSmtp.Visible := AAmb = ambPrd;
  CarregarProgresso;
  CarregarCampos;
end;

procedure TFormAssistente.CarregarCampos;
var
  G: TConfigGeral;
  Outro: TAmbiente;
  CfgOutro: TAmbienteCfg;
  Versoes: TArray<string>;
begin
  G := LerGeral;
  FCarregando := True;
  try
    edHost.Text := FCfg.Host;
    edPorta.Text := IntToStr(FCfg.Porta);
    edChaves.Text := FCfg.HostKeys;
    if FAmb = ambHml then Outro := ambPrd else Outro := ambHml;
    CfgOutro := LerAmbiente(Outro);
    btnCopiarOutro.Caption := Tx('Usar o mesmo servidor da ') + Tx(NOMES_AMB[Outro]);
    btnCopiarOutro.Visible := (CfgOutro.Host <> '') and (Length(CfgOutro.HostKeyLista) > 0);
    edUsuario.Text := FCfg.Usuario;
    edDominio.Text := FCfg.Dominio;
    if FCfg.Dominio.Contains('exemplo.com.br') then edDominio.Text := '';
    edEmail.Text := G.EmailCertbot;
    edWebPort.Text := IntToStr(FCfg.WebPort);
    edMailpitPort.Text := IntToStr(FCfg.MailpitPort);
    edMailpitPort.Enabled := FAmb = ambHml;
    { .env }
    lblSmtp.Visible := FAmb = ambPrd;
    edSmtp.Visible := FAmb = ambPrd;
    lblFrom.Visible := FAmb = ambPrd;
    edFrom.Visible := FAmb = ambPrd;
    if (FAmb = ambPrd) and (edFrom.Text = '') then edFrom.Text := 'Tramo <nao-responda@' + FCfg.Dominio + '>';
    if FAmb = ambPrd then
      lblEnv.Caption := Tx('SMTP no formato smtps://usuario:senha@servidor:465 (caractere especial na senha vai codificado: ')
        + Tx('@ vira %40, # vira %23). O remetente precisa ser aceito por esse servidor de e-mail.')
    else
      lblEnv.Caption := Tx('Na homologa\u00e7\u00e3o os e-mails n\u00e3o saem de verdade: caem no Mailpit, uma caixa de e-mails de teste ')
        + Tx('em https://') + FCfg.Dominio + Tx('/mailpit/. A senha dele aparece aqui uma \u00fanica vez.');
    { deploy }
    lblVersao.Caption := '';
    if FAmb = ambHml then
    begin
      lblVersao.Caption := Tx('Vers\u00e3o nova:');
      edVersao.Visible := True;
      cbVersao.Visible := False;
      if not FOcupado then edVersao.Text := FormatDateTime('yyyymmdd-hhnn', Now);
      btnDeploy.Caption := Tx('Montar e enviar (Docker Desktop aberto)');
    end
    else
    begin
      lblVersao.Caption := Tx('Vers\u00e3o aprovada:');
      edVersao.Visible := False;
      cbVersao.Visible := True;
      Versoes := VersoesNoHistorico(ambHml);
      cbVersao.Items.Clear;
      for var V in Versoes do cbVersao.Items.Add(V);
      if cbVersao.Items.Count > 0 then cbVersao.ItemIndex := 0;
      btnDeploy.Caption := Tx('Promover para a PRODU\u00c7\u00c3O');
    end;
    if lvDeploy.Items.Count = 0 then PrepararPassos(lvDeploy, PassosDoDeploy(FAmb, FCfg.Dominio));
    { https e final }
    lblHttps.Caption := Tx('Endere\u00e7o: https://') + FCfg.Dominio + sLineBreak + Tx('E-mail do certificado: ') + G.EmailCertbot;
    btnAbrirMailpit.Visible := FAmb = ambHml;
  finally
    FCarregando := False;
  end;
end;

function TFormAssistente.RotuloSenha(const AUsuario: string): string;
begin
  Result := Tx('Senha de ') + AUsuario + '@' + FCfg.Host + ':';
end;

function TFormAssistente.NovaSsh(const AUsuario, ASenha: string): TSsh;
var
  C: TAmbienteCfg;
begin
  C := FCfg;
  C.Usuario := AUsuario;
  C.UsarSudo := not SameText(AUsuario, 'root');
  if not (DominioValido(C.Host) or EhIPv4(C.Host)) then raise Exception.Create(Tx('IP da VPS inv\u00e1lido (passo 2)'));
  if Length(C.HostKeyLista) = 0 then raise Exception.Create(Tx('Falta a impress\u00e3o digital do servidor (passo 2)'));
  if not UsuarioValido(AUsuario) then raise Exception.Create(Tx('Usu\u00e1rio inv\u00e1lido'));
  Result := TSsh.Create(C, LerGeral.PastaPutty, ASenha);
end;

{ ---------------------------------------------------------------- 0 checklist }

procedure TFormAssistente.AmbienteClick(Sender: TObject);
var
  Novo: TAmbiente;
begin
  if FCarregando then Exit;
  if rbPrd.Checked then Novo := ambPrd else Novo := ambHml;
  if Novo = FAmb then Exit;
  TrocarAmbiente(Novo);
  lvDeploy.Items.Clear;
  PrepararPassos(lvDeploy, PassosDoDeploy(FAmb, FCfg.Dominio));
  CarregarCampos;
  VerificarPcClick(nil);
end;

procedure TFormAssistente.ManualClick(Sender: TObject);
begin
  AvaliarChecklist;
end;

procedure TFormAssistente.AvaliarChecklist;
var
  Ok: Boolean;
begin
  Ok := FAutoOk;
  for var C in chkManuais do
    if C.Visible and not C.Checked then Ok := False;
  if Ok <> FFeito[P_CHECKLIST] then MarcarFeito(P_CHECKLIST, Ok) else AtualizarNavegacao;
end;

function ChecarPc(const G: TConfigGeral; const AAmb: TAmbiente): TArray<TItemChecagem>;
var
  Itens: TArray<TItemChecagem>;
  Sys, Bds, Saida: string;
  TemPacote: Boolean;

  procedure Item(const ANome: string; const AOk, AObrigatorio: Boolean; const ADetalhe: string);
  var
    I: TItemChecagem;
  begin
    I.Nome := Tx(ANome);
    I.Ok := AOk;
    I.Obrigatorio := AObrigatorio;
    I.Detalhe := Tx(ADetalhe);
    Itens := Itens + [I];
  end;

  function Roda(const ACmd: string; out ASaida: string): Boolean;
  var
    S: string;
  begin
    S := '';
    Result := RodarProcesso(ACmd, '', '',
      procedure(const L: string)
      begin
        if (S = '') and (L.Trim <> '') then S := L.Trim;
      end, nil, []) = 0;
    ASaida := S;
  end;

begin
  Itens := [];
  Sys := GetEnvironmentVariable('SystemRoot');
  Item('Pasta do tramo_v2', TFile.Exists(TPath.Combine(G.PastaTramo, 'deploy\servidor\aplicar.sh'))
    and TFile.Exists(TPath.Combine(G.PastaTramo, 'deploy\servidor\preparar-vps.sh')), True, G.PastaTramo);
  Item('PuTTY (plink e pscp)', TFile.Exists(TPath.Combine(G.PastaPutty, 'plink.exe'))
    and TFile.Exists(TPath.Combine(G.PastaPutty, 'pscp.exe')), True, G.PastaPutty);
  Item('Cliente OpenSSH do Windows', TFile.Exists(TPath.Combine(Sys, 'System32\OpenSSH\ssh.exe')), False,
    'l\u00ea a digital quando o PuTTY j\u00e1 conhece a VPS');
  Item('curl do Windows', TFile.Exists(TPath.Combine(Sys, 'System32\curl.exe')), True, 'confere o https');
  if AAmb = ambHml then
  begin
    if Roda('node --version', Saida) then Item('Node.js', True, True, Saida)
    else Item('Node.js', False, True, 'instale o Node.js LTS');
    if Roda('docker info --format "{{.ServerVersion}}"', Saida) then Item('Docker Desktop rodando', True, True, 'Docker ' + Saida)
    else Item('Docker Desktop rodando', False, True, 'abra o Docker Desktop e espere ele ficar verde');
    Bds := GetEnvironmentVariable('BDS_ROOT');
    if Bds = '' then Bds := 'C:\Program Files (x86)\Embarcadero\Studio\23.0';
    Item('RAD Studio 12 (Linux64)', TFile.Exists(TPath.Combine(Bds, 'bin\dcclinux64.exe')), True, Bds);
  end
  else
  begin
    TemPacote := False;
    Saida := '';
    for var V in VersoesNoHistorico(ambHml) do
      if TFile.Exists(TPath.Combine(TPath.Combine(G.PastaPacotes, V), 'tramo-' + V + '.tar.gz')) then
      begin
        TemPacote := True;
        Saida := V;
        Break;
      end;
    if TemPacote then Item('Vers\u00e3o aprovada na homologa\u00e7\u00e3o', True, True, Saida + ' (pacote neste PC)')
    else Item('Vers\u00e3o aprovada na homologa\u00e7\u00e3o', False, True, 'fa\u00e7a antes um deploy na homologa\u00e7\u00e3o a partir deste PC');
  end;
  Result := Itens;
end;

procedure TFormAssistente.VerificarPcClick(Sender: TObject);
var
  G: TConfigGeral;
  Amb: TAmbiente;
  Itens: TArray<TItemChecagem>;
begin
  G := LerGeral;
  Amb := FAmb;
  Itens := [];
  Rodar(Tx('Conferir este PC'), '',
    procedure(ASenha: string)
    begin
      Itens := ChecarPc(G, Amb);
    end,
    procedure(AOk: Boolean)
    begin
      lvAuto.Items.Clear;
      FAutoOk := AOk;
      for var I in Itens do
      begin
        with lvAuto.Items.Add do
        begin
          Caption := I.Nome;
          if I.Ok then SubItems.Add('OK')
          else if I.Obrigatorio then SubItems.Add('FALTA')
          else SubItems.Add('aviso');
          SubItems.Add(I.Detalhe);
        end;
        if I.Obrigatorio and not I.Ok then FAutoOk := False;
      end;
      AvaliarChecklist;
    end);
end;

{ ---------------------------------------------------------------- 1 servidor }

procedure TFormAssistente.HostMudou(Sender: TObject);
begin
  if FCarregando then Exit;
  if (Trim(edHost.Text) <> FCfg.Host) or (StrToIntDef(Trim(edPorta.Text), 0) <> FCfg.Porta) then
  begin
    FCarregando := True;
    try
      edChaves.Text := '';
    finally
      FCarregando := False;
    end;
    FFeito[P_SERVIDOR] := False;
    AtualizarNavegacao;
  end;
end;

procedure TFormAssistente.LerChavesClick(Sender: TObject);
var
  Erro, Host, Texto: string;
  Porta: Integer;
  Chaves, SoFp: TArray<string>;
begin
  Host := Trim(edHost.Text);
  Porta := StrToIntDef(Trim(edPorta.Text), 0);
  if not (EhIPv4(Host) or DominioValido(Host)) or (Porta < 1) or (Porta > 65535) then
  begin
    MessageDlg(Tx('Informe o IP da VPS e a porta SSH (normalmente 22).'), mtWarning, [mbOK], 0);
    Exit;
  end;
  Screen.Cursor := crHourGlass;
  try
    Chaves := LerImpressoesDigitais(LerGeral.PastaPutty, Host, Porta, Erro);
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
  if MessageDlg(Tx('A VPS ') + Host + Tx(' apresentou esta impress\u00e3o digital:') + sLineBreak + sLineBreak + Texto + sLineBreak
    + Tx('Se quiser conferir, rode no console da VPS: ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub') + sLineBreak + sLineBreak
    + Tx('Aceitar?'), mtConfirmation, [mbYes, mbNo], 0) <> mrYes then Exit;
  FCfg.Host := Host;
  FCfg.Porta := Porta;
  FCfg.HostKeys := string.Join(';', SoFp);
  GravarAmbiente(FAmb, FCfg);
  Log(Tx('Servidor ') + Host + Tx(' aceito e salvo (impress\u00e3o digital ') + FCfg.HostKeys + ').');
  CarregarProgresso;
  FFeito[P_SERVIDOR] := True;
  CarregarCampos;
  AtualizarNavegacao;
end;

procedure TFormAssistente.CopiarOutroClick(Sender: TObject);
var
  Outro: TAmbienteCfg;
begin
  if FAmb = ambHml then Outro := LerAmbiente(ambPrd) else Outro := LerAmbiente(ambHml);
  FCfg.Host := Outro.Host;
  FCfg.Porta := Outro.Porta;
  FCfg.HostKeys := Outro.HostKeys;
  FCfg.Usuario := Outro.Usuario;
  FCfg.UsarSudo := Outro.UsarSudo;
  if (FAmb = ambPrd) and (FCfg.WebPort = Outro.WebPort) then FCfg.WebPort := Outro.WebPort + 1;
  GravarAmbiente(FAmb, FCfg);
  Log(Tx('Mesmo servidor do outro ambiente: ') + FCfg.Usuario + '@' + FCfg.Host);
  CarregarProgresso;
  FFeito[P_SERVIDOR] := True;
  CarregarCampos;
  AtualizarNavegacao;
end;

{ ---------------------------------------------------------------- 2 usuario }

procedure TFormAssistente.CriarUsuarioClick(Sender: TObject);
var
  Usuario, Nova: string;
  Valores: array of string;
begin
  Usuario := Trim(edUsuario.Text);
  if not UsuarioValido(Usuario) or SameText(Usuario, 'root') then
  begin
    MessageDlg(Tx('Informe o nome do usu\u00e1rio do deploy (ex.: tramo). N\u00e3o use root.'), mtWarning, [mbOK], 0);
    Exit;
  end;
  SetLength(Valores, 2);
  Valores[0] := '';
  Valores[1] := '';
  if not InputQuery(Tx('Senha nova de ') + Usuario, [#31 + Tx('Senha nova (12 ou mais caracteres):'), #31 + Tx('Repita:')], Valores) then Exit;
  try
    if Valores[0] <> Valores[1] then
    begin
      MessageDlg(Tx('As duas senhas n\u00e3o conferem.'), mtWarning, [mbOK], 0);
      Exit;
    end;
    if (Length(Valores[0]) < 12) or (Valores[0].IndexOfAny([#10, #13, #0]) >= 0) then
    begin
      MessageDlg(Tx('A senha precisa ter 12 caracteres ou mais.'), mtWarning, [mbOK], 0);
      Exit;
    end;
    Nova := Valores[0];
  finally
    ZerarTexto(Valores[0]);
    ZerarTexto(Valores[1]);
  end;
  Rodar(Tx('Criar o usu\u00e1rio ') + Usuario, RotuloSenha('root'),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      try
        Ssh := NovaSsh('root', ASenha);
        try
          CriarUsuarioDeploy(Ssh, Usuario, Nova, LinhaLog(), CancelFunc());
        finally
          Ssh.Free;
        end;
        LogT(Tx('Testando a entrada como ') + Usuario + '...');
        Ssh := NovaSsh(Usuario, Nova);
        try
          TestarUsuarioDeploy(Ssh, LinhaLog(), CancelFunc());
        finally
          Ssh.Free;
        end;
      finally
        ZerarTexto(Nova);
      end;
    end,
    procedure(AOk: Boolean)
    begin
      if not AOk then Exit;
      FCfg.Usuario := Usuario;
      FCfg.UsarSudo := True;
      GravarAmbiente(FAmb, FCfg);
      MarcarFeito(P_USUARIO);
      Log(Tx('Usu\u00e1rio ') + Usuario + Tx(' pronto. Daqui em diante o app pede a senha dele.'));
    end);
end;

procedure TFormAssistente.TestarUsuarioClick(Sender: TObject);
var
  Usuario: string;
begin
  Usuario := Trim(edUsuario.Text);
  if not UsuarioValido(Usuario) then
  begin
    MessageDlg(Tx('Usu\u00e1rio inv\u00e1lido'), mtWarning, [mbOK], 0);
    Exit;
  end;
  Rodar(Tx('Testar o usu\u00e1rio ') + Usuario, RotuloSenha(Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(Usuario, ASenha);
      try
        TestarUsuarioDeploy(Ssh, LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
    end,
    procedure(AOk: Boolean)
    begin
      if not AOk then Exit;
      FCfg.Usuario := Usuario;
      FCfg.UsarSudo := not SameText(Usuario, 'root');
      GravarAmbiente(FAmb, FCfg);
      MarcarFeito(P_USUARIO);
    end);
end;

{ ---------------------------------------------------------------- 3 preparar }

procedure TFormAssistente.PrepararClick(Sender: TObject);
var
  Pasta: string;
begin
  Pasta := LerGeral.PastaTramo;
  Rodar(Tx('Preparar a VPS'), RotuloSenha(FCfg.Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(FCfg.Usuario, ASenha);
      try
        PrepararVps(Ssh, Pasta, LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
    end,
    procedure(AOk: Boolean)
    begin
      if AOk then MarcarFeito(P_PREPARAR);
    end);
end;

procedure TFormAssistente.VerificarVpsClick(Sender: TObject);
var
  Pronta: Boolean;
begin
  Pronta := False;
  Rodar(Tx('Conferir o preparo da VPS'), RotuloSenha(FCfg.Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(FCfg.Usuario, ASenha);
      try
        Pronta := VpsPreparada(Ssh, LinhaLog());
      finally
        Ssh.Free;
      end;
      if not Pronta then LogT(Tx('A VPS ainda n\u00e3o est\u00e1 preparada: clique em "Preparar a VPS".'));
    end,
    procedure(AOk: Boolean)
    begin
      if AOk and Pronta then MarcarFeito(P_PREPARAR);
    end);
end;

{ ---------------------------------------------------------------- 4 dominio }

procedure TFormAssistente.SalvarDominioClick(Sender: TObject);
var
  C: TAmbienteCfg;
  G: TConfigGeral;
  Mudou: Boolean;
  Outro: TAmbienteCfg;
begin
  C := FCfg;
  C.Dominio := LowerCase(Trim(edDominio.Text));
  C.WebPort := StrToIntDef(Trim(edWebPort.Text), 0);
  C.MailpitPort := StrToIntDef(Trim(edMailpitPort.Text), 8091);
  if not DominioValido(C.Dominio) or C.Dominio.Contains('exemplo.com.br') then
  begin
    MessageDlg(Tx('Informe o dom\u00ednio deste ambiente, sem https:// (ex.: homolog.seudominio.com.br).'), mtWarning, [mbOK], 0);
    Exit;
  end;
  if (C.WebPort < 1024) or (C.WebPort > 65535) then
  begin
    MessageDlg(Tx('Porta interna do site inv\u00e1lida (use 8081 na homologa\u00e7\u00e3o e 8082 na produ\u00e7\u00e3o).'), mtWarning, [mbOK], 0);
    Exit;
  end;
  if FAmb = ambHml then Outro := LerAmbiente(ambPrd) else Outro := LerAmbiente(ambHml);
  if (Outro.Host = C.Host) and (Outro.Host <> '') then
  begin
    if Outro.Dominio = C.Dominio then
    begin
      MessageDlg(Tx('Este dom\u00ednio j\u00e1 \u00e9 o do outro ambiente. Cada ambiente tem o seu endere\u00e7o.'), mtWarning, [mbOK], 0);
      Exit;
    end;
    if Outro.WebPort = C.WebPort then
    begin
      MessageDlg(Tx('O outro ambiente, na mesma VPS, j\u00e1 usa a porta ') + IntToStr(C.WebPort) + '.', mtWarning, [mbOK], 0);
      Exit;
    end;
  end;
  G := LerGeral;
  G.EmailCertbot := Trim(edEmail.Text);
  if not EmailValido(G.EmailCertbot) then
  begin
    MessageDlg(Tx('Informe um e-mail v\u00e1lido para os avisos do certificado.'), mtWarning, [mbOK], 0);
    Exit;
  end;
  Mudou := (C.Dominio <> FCfg.Dominio) and FFeito[P_DOMINIO];
  FCfg := C;
  GravarAmbiente(FAmb, FCfg);
  GravarGeral(G);
  Log(Tx('Dom\u00ednio salvo: ') + FCfg.Dominio);
  if Mudou then
  begin
    { O endereco mudou: .env (DOMINIO), certificado e conferencia final precisam ser refeitos }
    MarcarFeito(P_ENV, False);
    MarcarFeito(P_HTTPS, False);
    MarcarFeito(P_FINAL, False);
  end;
  PrepararPassos(lvDeploy, PassosDoDeploy(FAmb, FCfg.Dominio));
  MarcarFeito(P_DOMINIO);
  CarregarCampos;
  ConferirDnsClick(nil);
end;

procedure TFormAssistente.ConferirDnsClick(Sender: TObject);
var
  Dominio, Host, Resumo: string;
  Ok: Boolean;
begin
  Dominio := FCfg.Dominio;
  Host := FCfg.Host;
  Ok := False;
  lblDns.Caption := Tx('Consultando o DNS...');
  Rodar(Tx('Conferir o DNS de ') + Dominio, '',
    procedure(ASenha: string)
    begin
      Ok := ConferirDns(Dominio, Host, Resumo);
      LogT(Resumo);
    end,
    procedure(AOk: Boolean)
    begin
      if Ok then
        lblDns.Caption := Tx('\u2713 O DNS j\u00e1 aponta para a VPS.') + sLineBreak + Resumo
      else
        lblDns.Caption := Tx('O DNS ainda n\u00e3o aponta para a VPS. Pode seguir: s\u00f3 o passo 8 (certificado) depende dele.')
          + sLineBreak + Resumo;
    end);
end;

{ ---------------------------------------------------------------- 5 env }

procedure TFormAssistente.CriarEnvClick(Sender: TObject);
var
  Amb: TAmbiente;
  Smtp, From, MailpitSenha, Dominio, DominioNoEnv: string;
  Existe, Criou: Boolean;
begin
  Amb := FAmb;
  Dominio := FCfg.Dominio;
  MailpitSenha := '';
  if Amb = ambPrd then
  begin
    Smtp := Trim(edSmtp.Text);
    From := Trim(edFrom.Text);
    if not (Smtp.StartsWith('smtp://') or Smtp.StartsWith('smtps://')) then
    begin
      MessageDlg(Tx('Informe o SMTP real, come\u00e7ando com smtps:// (ou smtp://).'), mtWarning, [mbOK], 0);
      Exit;
    end;
    if (From = '') or (Pos('@', From) = 0) then
    begin
      MessageDlg(Tx('Informe o remetente (ex.: Tramo <nao-responda@seudominio.com.br>).'), mtWarning, [mbOK], 0);
      Exit;
    end;
    if not ConfirmarDigitando(Tx('Criar o .env da PRODU\u00c7\u00c3O com segredos novos.')) then Exit;
  end
  else
  begin
    Smtp := 'smtp://mailpit:1025?tls=none';
    From := 'Tramo Homologacao <nao-responda@' + Dominio + '>';
    MailpitSenha := SegredoAleatorio(16);
  end;
  Existe := False;
  Criou := False;
  DominioNoEnv := '';
  Rodar(Tx('Criar o .env'), RotuloSenha(FCfg.Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(FCfg.Usuario, ASenha);
      try
        DominioNoEnv := LerDominioDoEnv(Ssh, Existe);
        if Existe then
          LogT(Tx('J\u00e1 existe um .env neste ambiente (DOMINIO=') + DominioNoEnv + Tx('): ele fica como est\u00e1.'))
        else
        begin
          InstalarEnv(Ssh, Amb, Smtp, From, MailpitSenha, LinhaLog(), CancelFunc());
          Criou := True;
        end;
      finally
        Ssh.Free;
        ZerarTexto(Smtp);
      end;
    end,
    procedure(AOk: Boolean)
    begin
      edSmtp.Text := '';
      if not AOk then Exit;
      if Criou then
      begin
        if Amb = ambHml then
        begin
          lblMailpit.Caption := Tx('Senha do Mailpit (usu\u00e1rio: tramo). Guarde agora num gerenciador de senhas: ela s\u00f3 ')
            + Tx('fica no .env da VPS.');
          edMailpitSenha.Text := MailpitSenha;
          edMailpitSenha.Visible := True;
          btnCopiarMailpit.Visible := True;
        end;
        btnCorrigirDominio.Visible := False;
        MarcarFeito(P_ENV);
      end
      else if Existe and SameText(DominioNoEnv, Dominio) then
      begin
        btnCorrigirDominio.Visible := False;
        Log(Tx('O .env existente j\u00e1 est\u00e1 com o dom\u00ednio certo.'));
        MarcarFeito(P_ENV);
      end
      else if Existe then
      begin
        btnCorrigirDominio.Visible := True;
        MessageDlg(Tx('O .env que j\u00e1 est\u00e1 na VPS usa o dom\u00ednio ') + DominioNoEnv + Tx(', e este ambiente agora \u00e9 ') + Dominio
          + '.' + sLineBreak + sLineBreak + Tx('Clique em "Corrigir o dom\u00ednio no .env" (as senhas continuam as mesmas).'),
          mtWarning, [mbOK], 0);
      end;
    end);
end;

procedure TFormAssistente.CorrigirDominioClick(Sender: TObject);
var
  Dominio: string;
begin
  Dominio := FCfg.Dominio;
  Rodar(Tx('Corrigir o dom\u00ednio no .env'), RotuloSenha(FCfg.Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(FCfg.Usuario, ASenha);
      try
        CorrigirDominioEnv(Ssh, Dominio, LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
    end,
    procedure(AOk: Boolean)
    begin
      if not AOk then Exit;
      btnCorrigirDominio.Visible := False;
      MarcarFeito(P_ENV);
    end);
end;

procedure TFormAssistente.CopiarMailpitClick(Sender: TObject);
begin
  Clipboard.AsText := edMailpitSenha.Text;
  Log(Tx('Senha do Mailpit copiada. Cole no gerenciador de senhas.'));
end;

{ ---------------------------------------------------------------- 6 deploy }

procedure TFormAssistente.DeployClick(Sender: TObject);
var
  Versao: string;
  Amb: TAmbiente;
  Cfg: TAmbienteCfg;
  G: TConfigGeral;
begin
  Amb := FAmb;
  G := LerGeral;
  Cfg := FCfg;
  if Cfg.Validar <> '' then
  begin
    MessageDlg(Cfg.Validar, mtWarning, [mbOK], 0);
    Exit;
  end;
  if Amb = ambHml then
    Versao := Trim(edVersao.Text)
  else
  begin
    if cbVersao.ItemIndex < 0 then
    begin
      MessageDlg(Tx('Nenhuma vers\u00e3o passou pela homologa\u00e7\u00e3o ainda.'), mtWarning, [mbOK], 0);
      Exit;
    end;
    Versao := cbVersao.Text;
    if not ConfirmarDigitando(Tx('Promover a vers\u00e3o ') + Versao + Tx(' para a PRODU\u00c7\u00c3O (') + Cfg.Dominio + ').') then Exit;
  end;
  if not VersaoValida(Versao) then
  begin
    MessageDlg(Tx('Vers\u00e3o inv\u00e1lida (letras, d\u00edgitos, ponto, h\u00edfen)'), mtWarning, [mbOK], 0);
    Exit;
  end;
  PrepararPassos(lvDeploy, PassosDoDeploy(Amb, Cfg.Dominio));
  Rodar(Tx('Deploy da vers\u00e3o ') + Versao, RotuloSenha(Cfg.Usuario),
    procedure(ASenha: string)
    begin
      ExecutarDeploy(Amb, Cfg, G, Versao, ASenha, LinhaLog(), PassoNaLista(lvDeploy), CancelFunc());
    end,
    procedure(AOk: Boolean)
    begin
      if AOk then MarcarFeito(P_DEPLOY);
    end);
end;

procedure TFormAssistente.VerificarDeployClick(Sender: TObject);
var
  Saida: string;
begin
  Saida := '';
  Rodar(Tx('Conferir a vers\u00e3o no ar'), RotuloSenha(FCfg.Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(FCfg.Usuario, ASenha);
      try
        Ssh.Capturar('tail -n 1 ' + FCfg.PastaRemota + '/RELEASES 2>/dev/null || true', Saida);
      finally
        Ssh.Free;
      end;
      if Saida = '' then LogT(Tx('Nenhuma vers\u00e3o no ar neste ambiente ainda.'))
      else LogT(Tx('No ar: ') + Saida.Replace(#9, '  '));
    end,
    procedure(AOk: Boolean)
    begin
      if AOk and (Saida <> '') then MarcarFeito(P_DEPLOY);
    end);
end;

{ ---------------------------------------------------------------- 7 https }

procedure TFormAssistente.HttpsClick(Sender: TObject);
var
  G: TConfigGeral;
  Dominio, Host: string;
  Ok: Boolean;
begin
  G := LerGeral;
  if not EmailValido(G.EmailCertbot) then
  begin
    MessageDlg(Tx('Falta o e-mail do certificado (passo 5).'), mtWarning, [mbOK], 0);
    Exit;
  end;
  Dominio := FCfg.Dominio;
  Host := FCfg.Host;
  Ok := False;
  Rodar(Tx('Configurar o nginx e pedir o certificado'), RotuloSenha(FCfg.Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
      Resumo: string;
    begin
      LogT(Tx('Conferindo o DNS de ') + Dominio + '...');
      if not ConferirDns(Dominio, Host, Resumo) then
        raise Exception.Create(Tx('O DNS ainda n\u00e3o aponta para a VPS, e o Let''s Encrypt recusaria o certificado:')
          + sLineBreak + Resumo + sLineBreak + sLineBreak + Tx('Confira o registro A no painel de DNS e espere a propaga\u00e7\u00e3o.'));
      LogT(Resumo);
      Ssh := NovaSsh(FCfg.Usuario, ASenha);
      try
        ConfigurarNginx(Ssh, G.PastaTramo, G.EmailCertbot, LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
      Ok := ConferirHttps(Dominio, Host, Resumo);
      LogT(Resumo);
    end,
    procedure(AOk: Boolean)
    begin
      if AOk and Ok then MarcarFeito(P_HTTPS)
      else if AOk then
        MessageDlg(Tx('O nginx e o certificado foram configurados, mas o https ainda n\u00e3o respondeu 200 (veja o log). ')
          + Tx('O ambiente j\u00e1 tem vers\u00e3o no ar (passo 7)?'), mtWarning, [mbOK], 0);
    end);
end;

procedure TFormAssistente.VerificarHttpsClick(Sender: TObject);
var
  Dominio, Host, Resumo: string;
  Ok: Boolean;
begin
  Dominio := FCfg.Dominio;
  Host := FCfg.Host;
  Ok := False;
  Rodar(Tx('Conferir o https'), '',
    procedure(ASenha: string)
    begin
      Ok := ConferirHttps(Dominio, Host, Resumo);
      LogT(Resumo);
    end,
    procedure(AOk: Boolean)
    begin
      if Ok then MarcarFeito(P_HTTPS);
    end);
end;

{ ---------------------------------------------------------------- 8 final }

procedure TFormAssistente.ConferirFinalClick(Sender: TObject);
var
  Dominio, Host, Resumo, ResumoDns: string;
  Ok, OkDns: Boolean;
begin
  Dominio := FCfg.Dominio;
  Host := FCfg.Host;
  Ok := False;
  OkDns := False;
  Rodar(Tx('Confer\u00eancia final'), '',
    procedure(ASenha: string)
    begin
      OkDns := ConferirDns(Dominio, Host, ResumoDns);
      LogT(ResumoDns);
      Ok := ConferirHttps(Dominio, Host, Resumo);
      LogT(Resumo);
    end,
    procedure(AOk: Boolean)
    begin
      if Ok and OkDns then
      begin
        lblFinal.Caption := Tx('\u2713 ') + Tx(NOMES_AMB[FAmb]) + Tx(' no ar em https://') + Dominio + Tx(', com certificado v\u00e1lido.')
          + sLineBreak + Tx('Fa\u00e7a um teste de uso: entre no sistema');
        if FAmb = ambHml then
          lblFinal.Caption := lblFinal.Caption + Tx(', pe\u00e7a "esqueci minha senha" e veja o e-mail chegar no Mailpit.')
        else
          lblFinal.Caption := lblFinal.Caption + Tx(' e confira se um e-mail real chega.');
        MarcarFeito(P_FINAL);
      end
      else
        lblFinal.Caption := Tx('Ainda n\u00e3o: ') + Resumo;
    end);
end;

procedure TFormAssistente.AbrirSistemaClick(Sender: TObject);
begin
  if DominioValido(FCfg.Dominio) then
    ShellExecute(Handle, 'open', PChar('https://' + FCfg.Dominio + '/'), nil, nil, SW_SHOWNORMAL);
end;

procedure TFormAssistente.AbrirMailpitClick(Sender: TObject);
begin
  if DominioValido(FCfg.Dominio) then
    ShellExecute(Handle, 'open', PChar('https://' + FCfg.Dominio + '/mailpit/'), nil, nil, SW_SHOWNORMAL);
end;

procedure TFormAssistente.BloquearRootClick(Sender: TObject);
begin
  if SameText(FCfg.Usuario, 'root') then
  begin
    MessageDlg(Tx('Este ambiente usa o root. Crie o usu\u00e1rio do deploy (passo 3) antes.'), mtWarning, [mbOK], 0);
    Exit;
  end;
  if MessageDlg(Tx('Bloquear o login do root pelo SSH nesta VPS (') + FCfg.Host + Tx(')?') + sLineBreak + sLineBreak
    + Tx('O acesso passa a ser s\u00f3 pelo usu\u00e1rio ') + FCfg.Usuario + Tx(' (e pelo console do provedor). Confira antes que ')
    + Tx('voc\u00ea tem a senha dele guardada.'), mtConfirmation, [mbYes, mbNo], 0) <> mrYes then Exit;
  Rodar(Tx('Bloquear o login do root'), RotuloSenha(FCfg.Usuario),
    procedure(ASenha: string)
    var
      Ssh: TSsh;
    begin
      Ssh := NovaSsh(FCfg.Usuario, ASenha);
      try
        BloquearRootSsh(Ssh, LinhaLog(), CancelFunc());
      finally
        Ssh.Free;
      end;
    end);
end;

end.
