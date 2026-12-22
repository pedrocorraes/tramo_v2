unit TramoDeployProcU;

{ Roda um programa sem janela, le a saida (stdout + stderr juntos) linha a linha e entrega a quem chamou.
  Opcional: um texto para o stdin (a senha do sudo, por exemplo) e textos a esconder em cada linha do log. }

interface

uses
  System.SysUtils;

type
  TLinhaProc = reference to procedure(const ALinha: string);

function RodarProcesso(const ALinhaDeComando, APasta, AStdin: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>; const AOcultar: TArray<string>): Integer;

implementation

uses
  Winapi.Windows, System.Classes;

function Mascarar(const ALinha: string; const AOcultar: TArray<string>): string;
begin
  Result := ALinha;
  for var S in AOcultar do
    if Length(S) >= 4 then
      Result := StringReplace(Result, S, '********', [rfReplaceAll]);
end;

function RodarProcesso(const ALinhaDeComando, APasta, AStdin: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>; const AOcultar: TArray<string>): Integer;
var
  SA: TSecurityAttributes;
  OutRead, OutWrite, InRead, InWrite: THandle;
  SI: TStartupInfo;
  PI: TProcessInformation;
  Cmd: string;
  Buf: array[0..8191] of Byte;
  Pendente: TBytes;
  Lidos, Disponivel, Escritos: DWORD;
  StdinBytes: TBytes;
  Terminou: Boolean;
  Codigo: DWORD;
  PPasta: PChar;

  procedure Entregar(const AFinal: Boolean);
  var
    I, Ini: Integer;
    Linha: string;
  begin
    Ini := 0;
    for I := 0 to Length(Pendente) - 1 do
      if Pendente[I] = 10 then
      begin
        Linha := TEncoding.UTF8.GetString(Pendente, Ini, I - Ini).TrimRight([#13]);
        if Assigned(AOnLinha) then AOnLinha(Mascarar(Linha, AOcultar));
        Ini := I + 1;
      end;
    if AFinal and (Ini < Length(Pendente)) then
    begin
      Linha := TEncoding.UTF8.GetString(Pendente, Ini, Length(Pendente) - Ini).TrimRight([#13]);
      if Assigned(AOnLinha) and (Linha <> '') then AOnLinha(Mascarar(Linha, AOcultar));
      Ini := Length(Pendente);
    end;
    Pendente := Copy(Pendente, Ini, MaxInt);
  end;

  procedure LerTudo;
  begin
    while PeekNamedPipe(OutRead, nil, 0, nil, @Disponivel, nil) and (Disponivel > 0) do
    begin
      if not ReadFile(OutRead, Buf, SizeOf(Buf), Lidos, nil) or (Lidos = 0) then Break;
      var P := Length(Pendente);
      SetLength(Pendente, P + Integer(Lidos));
      Move(Buf[0], Pendente[P], Lidos);
    end;
    Entregar(False);
  end;

begin
  SA.nLength := SizeOf(SA);
  SA.bInheritHandle := True;
  SA.lpSecurityDescriptor := nil;
  if not CreatePipe(OutRead, OutWrite, @SA, 0) then RaiseLastOSError;
  if not CreatePipe(InRead, InWrite, @SA, 0) then RaiseLastOSError;
  SetHandleInformation(OutRead, HANDLE_FLAG_INHERIT, 0);
  SetHandleInformation(InWrite, HANDLE_FLAG_INHERIT, 0);

  FillChar(SI, SizeOf(SI), 0);
  SI.cb := SizeOf(SI);
  SI.dwFlags := STARTF_USESTDHANDLES or STARTF_USESHOWWINDOW;
  SI.wShowWindow := SW_HIDE;
  SI.hStdInput := InRead;
  SI.hStdOutput := OutWrite;
  SI.hStdError := OutWrite;
  Cmd := ALinhaDeComando;
  UniqueString(Cmd);
  FillChar(PI, SizeOf(PI), 0);

  { Pasta vazia = a do processo atual (nil; um texto vazio o Windows recusa) }
  if APasta = '' then PPasta := nil else PPasta := PChar(APasta);
  if not CreateProcess(nil, PChar(Cmd), nil, nil, True, CREATE_NO_WINDOW, nil, PPasta, SI, PI) then
  begin
    var Erro := GetLastError;
    CloseHandle(OutRead); CloseHandle(OutWrite); CloseHandle(InRead); CloseHandle(InWrite);
    raise Exception.CreateFmt('Nao foi possivel iniciar: %s (%s)', [ALinhaDeComando.Split([' '])[0], SysErrorMessage(Erro)]);
  end;
  CloseHandle(OutWrite);
  CloseHandle(InRead);
  try
    if AStdin <> '' then
    begin
      StdinBytes := TEncoding.UTF8.GetBytes(AStdin);
      WriteFile(InWrite, StdinBytes[0], Length(StdinBytes), Escritos, nil);
      FillChar(StdinBytes[0], Length(StdinBytes), 0);
    end;
    CloseHandle(InWrite);
    InWrite := 0;

    repeat
      LerTudo;
      if Assigned(ACancelado) and ACancelado() then
      begin
        TerminateProcess(PI.hProcess, 1);
        if Assigned(AOnLinha) then AOnLinha('(cancelado)');
      end;
      Terminou := WaitForSingleObject(PI.hProcess, 60) = WAIT_OBJECT_0;
    until Terminou;
    { O que sobrou no cano depois do fim }
    LerTudo;
    Entregar(True);
    GetExitCodeProcess(PI.hProcess, Codigo);
    Result := Integer(Codigo);
  finally
    if InWrite <> 0 then CloseHandle(InWrite);
    CloseHandle(OutRead);
    CloseHandle(PI.hThread);
    CloseHandle(PI.hProcess);
  end;
end;

end.
