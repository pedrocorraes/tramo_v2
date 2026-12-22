unit TerminationU;

{ Espera o pedido de encerramento do processo (SIGTERM, SIGINT, SIGQUIT em Linux; Ctrl+C no Windows).

  Por que existe: MVCFramework.Signal.WaitForTerminationSignal instala o handler so para SIGINT e SIGQUIT em Linux
  (InstallTerminationSignalHook), embora sua rotina de tratamento aceite SIGTERM. Como a API roda como PID 1 do
  container, o SIGTERM enviado pelo "docker stop" e ignorado e o Docker precisa matar o processo com SIGKILL apos
  10 s (codigo de saida 137), derrubando as requisicoes em andamento a cada deploy. }

interface

procedure WaitForShutdown;

implementation

uses
  System.SysUtils,
  System.SyncObjs
{$IF Defined(MSWINDOWS)}
  , Winapi.Windows
{$ENDIF}
{$IF Defined(LINUX)}
  , Posix.Signal
{$ENDIF}
  ;

var
  GShutdownEvent: TEvent = nil;

{$IF Defined(LINUX)}
procedure HandleSignal(ASignalNo: Integer); cdecl;
begin
  if GShutdownEvent <> nil then
    GShutdownEvent.SetEvent;
end;
{$ENDIF}

{$IF Defined(MSWINDOWS)}
function ConsoleCtrlHandler(ACtrlType: DWORD): BOOL; stdcall;
begin
  if GShutdownEvent <> nil then
    GShutdownEvent.SetEvent;
  Result := True;
end;
{$ENDIF}

procedure WaitForShutdown;
var
  LEvent: TEvent;
begin
  LEvent := TEvent.Create(nil, True, False, '');
  GShutdownEvent := LEvent;
  try
{$IF Defined(LINUX)}
    Signal(SIGINT, @HandleSignal);
    Signal(SIGQUIT, @HandleSignal);
    Signal(SIGTERM, @HandleSignal);
{$ENDIF}
{$IF Defined(MSWINDOWS)}
    SetConsoleCtrlHandler(@ConsoleCtrlHandler, True);
{$ENDIF}
    LEvent.WaitFor(INFINITE);
  finally
    GShutdownEvent := nil;
    LEvent.Free;
  end;
end;

end.
