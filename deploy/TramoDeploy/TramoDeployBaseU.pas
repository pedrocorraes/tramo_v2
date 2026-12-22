unit TramoDeployBaseU;

{ Base das janelas do app (a principal e o assistente), montadas em codigo, sem .dfm:
  - o log embaixo, com o botao Cancelar;
  - Rodar: cada operacao numa thread, com a senha pedida antes e zerada no fim (nunca gravada);
  - a lista de passos (esperando, rodando, OK...) e os ajudantes de layout. }

interface

uses
  System.SysUtils, System.Classes, System.Types, Vcl.Forms, Vcl.Controls, Vcl.StdCtrls, Vcl.ExtCtrls, Vcl.ComCtrls,
  TramoDeployProcU, TramoDeployFluxosU;

type
  TFormBase = class(TForm)
  protected
    MemoLog: TMemo;
    btnCancelar: TButton;
    FRodape: TPanel;
    FDivisor: TSplitter;
    FBotoes: TArray<TControl>;
    FOcupado: Boolean;
    FCancelar: Boolean;
    { Layout }
    procedure MontarLog(const AAltura: Integer);
    function Rotulo(AParent: TWinControl; const ATexto: string; ALeft, ATop, ALargura: Integer): TLabel;
    function Texto(AParent: TWinControl; const ATexto: string; ALeft, ATop, ALargura, AAltura: Integer): TLabel;
    function Botao(AParent: TWinControl; const ATexto: string; ALeft, ATop, ALargura: Integer; AClick: TNotifyEvent): TButton;
    function Campo(AParent: TWinControl; const ARotulo: string; ATop: Integer; ALargura: Integer = 360;
      ALeftCampo: Integer = 210): TEdit;
    function Grupo(AParent: TWinControl; const ATitulo: string; AAltura: Integer): TGroupBox;
    function NovaListaPassos(AParent: TWinControl): TListView;
    procedure PrepararPassos(ALista: TListView; const ANomes: TArray<string>);
    function PassoNaLista(ALista: TListView): TPassoProc;
    { Operacoes }
    procedure Log(const ATexto: string);
    procedure LogT(const ATexto: string);
    function LinhaLog: TLinhaProc;
    function Cancelado: Boolean;
    function CancelFunc: TFunc<Boolean>;
    procedure SetOcupado(const AValor: Boolean); virtual;
    function DescricaoAlvo: string; virtual;
    function PedirSenha(const ARotulo: string; out ASenha: string): Boolean;
    function ConfirmarDigitando(const AAcao: string): Boolean;
    { Roda ATrabalho numa thread. Com ARotuloSenha <> '', pede a senha antes (Cancelar = nao roda) e a entrega ao
      trabalho; ela e zerada no fim. AoTerminar (opcional) roda na tela, com True se deu certo. }
    procedure Rodar(const ATitulo, ARotuloSenha: string; const ATrabalho: TProc<string>;
      const AoTerminar: TProc<Boolean> = nil);
    procedure CancelarClick(Sender: TObject);
    procedure FecharQuery(Sender: TObject; var CanClose: Boolean);
    procedure RodaDoMouse(Sender: TObject; Shift: TShiftState; WheelDelta: Integer; MousePos: TPoint;
      var Handled: Boolean);
  public
    constructor Create(AOwner: TComponent); override;
  end;

implementation

uses
  Winapi.Windows, Winapi.Messages, System.UITypes, Vcl.Dialogs, Vcl.Graphics, TramoDeployUtilU;

constructor TFormBase.Create(AOwner: TComponent);
begin
  inherited CreateNew(AOwner);
  Font.Name := 'Segoe UI';
  Font.Size := 9;
  OnCloseQuery := FecharQuery;
  OnMouseWheel := RodaDoMouse;
end;

{ ---------------------------------------------------------------- layout }

procedure TFormBase.MontarLog(const AAltura: Integer);
var
  CabLog: TPanel;
  L: TLabel;
begin
  FRodape := TPanel.Create(Self);
  FRodape.Parent := Self;
  FRodape.Align := alBottom;
  FRodape.Height := AAltura;
  FRodape.BevelOuter := bvNone;
  CabLog := TPanel.Create(Self);
  CabLog.Parent := FRodape;
  CabLog.Align := alTop;
  CabLog.Height := 34;
  CabLog.BevelOuter := bvNone;
  L := Rotulo(CabLog, 'Log', 12, 9, 200);
  L.Font.Style := [fsBold];
  btnCancelar := TButton.Create(Self);
  btnCancelar.Parent := CabLog;
  btnCancelar.SetBounds(CabLog.Width - 122, 3, 110, 28);
  btnCancelar.Anchors := [akTop, akRight];
  btnCancelar.Caption := 'Cancelar';
  btnCancelar.Enabled := False;
  btnCancelar.OnClick := CancelarClick;
  MemoLog := TMemo.Create(Self);
  MemoLog.Parent := FRodape;
  MemoLog.Align := alClient;
  MemoLog.AlignWithMargins := True;
  MemoLog.Margins.SetBounds(10, 0, 10, 6);
  MemoLog.ReadOnly := True;
  MemoLog.ScrollBars := ssBoth;
  MemoLog.WordWrap := False;
  MemoLog.Font.Name := 'Consolas';
  MemoLog.Font.Size := 9;
  FDivisor := TSplitter.Create(Self);
  FDivisor.Parent := Self;
  FDivisor.Align := alBottom;
  FDivisor.Height := 5;
  FDivisor.MinSize := 80;
  FDivisor.Top := FRodape.Top - 1;
end;

function TFormBase.Rotulo(AParent: TWinControl; const ATexto: string; ALeft, ATop, ALargura: Integer): TLabel;
begin
  Result := TLabel.Create(Self);
  Result.Parent := AParent;
  Result.AutoSize := False;
  Result.SetBounds(ALeft, ATop, ALargura, 20);
  Result.Caption := Tx(ATexto);
end;

function TFormBase.Texto(AParent: TWinControl; const ATexto: string; ALeft, ATop, ALargura, AAltura: Integer): TLabel;
begin
  Result := Rotulo(AParent, ATexto, ALeft, ATop, ALargura);
  Result.WordWrap := True;
  Result.Height := AAltura;
end;

function TFormBase.Botao(AParent: TWinControl; const ATexto: string; ALeft, ATop, ALargura: Integer;
  AClick: TNotifyEvent): TButton;
begin
  Result := TButton.Create(Self);
  Result.Parent := AParent;
  Result.Caption := Tx(ATexto);
  Result.SetBounds(ALeft, ATop, ALargura, 30);
  Result.OnClick := AClick;
  FBotoes := FBotoes + [Result];
end;

function TFormBase.Campo(AParent: TWinControl; const ARotulo: string; ATop: Integer; ALargura: Integer;
  ALeftCampo: Integer): TEdit;
begin
  Rotulo(AParent, ARotulo, 16, ATop + 4, ALeftCampo - 20);
  Result := TEdit.Create(Self);
  Result.Parent := AParent;
  Result.SetBounds(ALeftCampo, ATop, ALargura, 24);
end;

function TFormBase.Grupo(AParent: TWinControl; const ATitulo: string; AAltura: Integer): TGroupBox;
begin
  Result := TGroupBox.Create(Self);
  Result.Parent := AParent;
  if ATitulo <> '' then Result.Caption := ' ' + Tx(ATitulo) + ' ' else Result.Caption := '';
  Result.Align := alTop;
  Result.AlignWithMargins := True;
  Result.Margins.SetBounds(10, 8, 10, 0);
  Result.Height := AAltura;
end;

function TFormBase.NovaListaPassos(AParent: TWinControl): TListView;
var
  Col: TListColumn;
begin
  Result := TListView.Create(Self);
  Result.Parent := AParent;
  Result.ViewStyle := vsReport;
  Result.ReadOnly := True;
  Result.RowSelect := True;
  Col := Result.Columns.Add;
  Col.Caption := 'Passo';
  Col.Width := 520;
  Col := Result.Columns.Add;
  Col.Caption := Tx('Situa\u00e7\u00e3o');
  Col.Width := 160;
end;

procedure TFormBase.PrepararPassos(ALista: TListView; const ANomes: TArray<string>);
begin
  ALista.Items.Clear;
  for var N in ANomes do
    with ALista.Items.Add do
    begin
      Caption := N;
      SubItems.Add('esperando');
    end;
end;

function TFormBase.PassoNaLista(ALista: TListView): TPassoProc;
begin
  Result :=
    procedure(const AIndice: Integer; const AEstado: TEstadoPasso)
    const
      TEXTOS: array[TEstadoPasso] of string = ('esperando', 'rodando...', 'OK', 'FALHOU', 'aviso');
    begin
      TThread.Queue(nil,
        procedure
        begin
          if (AIndice >= 0) and (AIndice < ALista.Items.Count) then
            ALista.Items[AIndice].SubItems[0] := TEXTOS[AEstado];
        end);
    end;
end;

procedure TFormBase.RodaDoMouse(Sender: TObject; Shift: TShiftState; WheelDelta: Integer; MousePos: TPoint;
  var Handled: Boolean);
var
  C: TWinControl;
begin
  { O TScrollBox da VCL nao rola com a roda do mouse: procura um sob o ponteiro e rola ele }
  C := FindVCLWindow(MousePos);
  while (C <> nil) and not (C is TScrollBox) do
    C := C.Parent;
  if (C = nil) or not TScrollBox(C).VertScrollBar.IsScrollBarVisible then Exit;
  TScrollBox(C).VertScrollBar.Position := TScrollBox(C).VertScrollBar.Position - (WheelDelta div WHEEL_DELTA) * 40;
  Handled := True;
end;

{ ---------------------------------------------------------------- operacoes }

procedure TFormBase.Log(const ATexto: string);
begin
  MemoLog.Lines.Add(ATexto);
  SendMessage(MemoLog.Handle, EM_SCROLLCARET, 0, 0);
end;

procedure TFormBase.LogT(const ATexto: string);
begin
  TThread.Queue(nil,
    procedure
    begin
      Log(ATexto);
    end);
end;

function TFormBase.LinhaLog: TLinhaProc;
begin
  Result :=
    procedure(const L: string)
    begin
      LogT('  ' + L);
    end;
end;

function TFormBase.Cancelado: Boolean;
begin
  Result := FCancelar;
end;

function TFormBase.CancelFunc: TFunc<Boolean>;
begin
  Result :=
    function: Boolean
    begin
      Result := FCancelar;
    end;
end;

procedure TFormBase.SetOcupado(const AValor: Boolean);
begin
  FOcupado := AValor;
  for var C in FBotoes do
    C.Enabled := not AValor;
  btnCancelar.Enabled := AValor;
  if AValor then Screen.Cursor := crAppStart else Screen.Cursor := crDefault;
end;

function TFormBase.DescricaoAlvo: string;
begin
  Result := '';
end;

procedure TFormBase.CancelarClick(Sender: TObject);
begin
  FCancelar := True;
  Log('Cancelando...');
end;

procedure TFormBase.FecharQuery(Sender: TObject; var CanClose: Boolean);
begin
  CanClose := not FOcupado or (MessageDlg(Tx('Uma opera\u00e7\u00e3o est\u00e1 em andamento. Fechar mesmo assim?'),
    mtWarning, [mbYes, mbNo], 0) = mrYes);
end;

function TFormBase.PedirSenha(const ARotulo: string; out ASenha: string): Boolean;
var
  Valores: array of string;
begin
  SetLength(Valores, 1);
  Valores[0] := '';
  { Rotulo comecando com #31: o InputQuery mascara o campo }
  Result := InputQuery(Tx('Senha'), [#31 + ARotulo], Valores) and (Valores[0] <> '');
  ASenha := Valores[0];
  ZerarTexto(Valores[0]);
end;

function TFormBase.ConfirmarDigitando(const AAcao: string): Boolean;
var
  Valores: array of string;
begin
  SetLength(Valores, 1);
  Valores[0] := '';
  Result := InputQuery(Tx('Confirmar na PRODU\u00c7\u00c3O'),
    [AAcao + sLineBreak + sLineBreak + Tx('Digite PRODUCAO para confirmar:')], Valores) and (Valores[0] = 'PRODUCAO');
  if not Result then Log(Tx('Opera\u00e7\u00e3o na produ\u00e7\u00e3o n\u00e3o confirmada.'));
end;

procedure TFormBase.Rodar(const ATitulo, ARotuloSenha: string; const ATrabalho: TProc<string>;
  const AoTerminar: TProc<Boolean>);
var
  Senha: string;
begin
  if FOcupado then Exit;
  Senha := '';
  if (ARotuloSenha <> '') and not PedirSenha(ARotuloSenha, Senha) then Exit;
  FCancelar := False;
  SetOcupado(True);
  Log('');
  Log('=== ' + FormatDateTime('hh:nn:ss', Now) + '  ' + ATitulo + '  ' + DescricaoAlvo);
  TThread.CreateAnonymousThread(
    procedure
    var
      Ok: Boolean;
    begin
      Ok := False;
      try
        try
          ATrabalho(Senha);
          Ok := True;
          LogT(Tx('=== conclu\u00eddo'));
        except
          on E: Exception do
          begin
            var Msg := E.Message;
            TThread.Queue(nil,
              procedure
              begin
                Log('=== ERRO: ' + Msg);
                MessageDlg(Msg, mtError, [mbOK], 0);
              end);
          end;
        end;
      finally
        { A senha so existe ate aqui: zerada pela propria thread (o Rodar ja voltou) }
        ZerarTexto(Senha);
        TThread.Queue(nil,
          procedure
          begin
            SetOcupado(False);
            if Assigned(AoTerminar) then AoTerminar(Ok);
          end);
      end;
    end).Start;
end;

end.
