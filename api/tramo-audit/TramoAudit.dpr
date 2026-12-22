program TramoAudit;

{$APPTYPE CONSOLE}

{
  Painel de auditoria do Tramo (tramo-audit). Le o log JSON da API (volume tramo_api_logs, so leitura), guarda num
  SQLite proprio (/data/audit.db) e mostra erros, requisicoes, lentidao e eventos em /auditoria/ (login proprio).
  Nao fala com o Postgres nem com o Redis da API: funciona com eles fora do ar.

  Modos:
    TramoAudit                    servidor (porta server.port, padrao 9200); -daemon ou TRAMO_DAEMON=1 em container
    TramoAudit --hash-password    le uma senha da entrada padrao e escreve o hash bcrypt para AUDIT_USERS
}

uses
  System.SysUtils,
  Web.WebReq,
  Web.WebBroker,
  IdHTTPWebBrokerBridge,
  MVCFramework.Commons,
  TerminationU in '..\tramo-api\TerminationU.pas',
  AuditUtilU in 'AuditUtilU.pas',
  AuditGlobalsU in 'AuditGlobalsU.pas',
  AuditUsersU in 'AuditUsersU.pas',
  AuditParseU in 'AuditParseU.pas',
  AuditIngestU in 'AuditIngestU.pas',
  AuditMiddlewareU in 'AuditMiddlewareU.pas',
  AuditControllerU in 'AuditControllerU.pas',
  WebModuleU in 'WebModuleU.pas' {WebModule1: TWebModule};

{ --hash-password ou -hash-password (FindCmdLineSwitch so tira UM traco). }
function HasArg(const AName: string): Boolean;
var
  I: Integer;
begin
  for I := 1 to ParamCount do
    if SameText(ParamStr(I), '--' + AName) or SameText(ParamStr(I), '-' + AName) then
      Exit(True);
  Result := False;
end;

function IsDaemonMode: Boolean;
begin
  Result := FindCmdLineSwitch('daemon', True) or (GetEnvironmentVariable('TRAMO_DAEMON') = '1');
end;

procedure HashPasswordMode;
var
  LPassword: string;
begin
  Readln(LPassword);
  LPassword := Trim(LPassword);
  if Length(LPassword) < 12 then
  begin
    Writeln(ErrOutput, 'A senha precisa ter pelo menos 12 caracteres.');
    ExitCode := 1;
    Exit;
  end;
  Writeln(HashAuditPassword(LPassword));
end;

procedure RunServer(const APort: Integer; const ADaemon: Boolean);
var
  LServer: TIdHTTPWebBrokerBridge;
begin
  LServer := TIdHTTPWebBrokerBridge.Create(nil);
  try
    LServer.DefaultPort := APort;
    LServer.KeepAlive := True;
    LServer.OnParseAuthentication := TMVCParseAuthentication.OnParseAuthentication;
    LServer.Active := True;
    Writeln(Format('tramo-audit no ar na porta %d (/auditoria/)', [APort]));
    if ADaemon then
      WaitForShutdown
    else
    begin
      Writeln('Pressione ENTER para sair.');
      Readln;
    end;
    Writeln('Encerrando...');
  finally
    LServer.Free;
  end;
end;

var
  LDaemon: Boolean;
begin
  IsMultiThread := True;
  ExitCode := 0;
  if HasArg('hash-password') then
  begin
    HashPasswordMode;
    Exit;
  end;
  LDaemon := IsDaemonMode;
  try
    try
      EnsureAuditGlobals;
      LoadAuditPages('./www');
    except
      on E: Exception do
      begin
        Writeln('ERRO FATAL na inicializacao do painel: ', E.ClassName, ': ', E.Message);
        ExitCode := 1;
        Exit;
      end;
    end;
    if WebRequestHandler <> nil then
      WebRequestHandler.WebModuleClass := WebModuleClass;
    WebRequestHandlerProc.MaxConnections := 64;
    StartIngest;
    try
      RunServer(Round(GCfg.GetNumber('server.port', 9200)), LDaemon);
    finally
      StopIngest;
      ShutdownAuditGlobals;
    end;
  except
    on E: Exception do
    begin
      Writeln('Erro fatal: ', E.ClassName, ': ', E.Message);
      ExitCode := 1;
    end;
  end;
end.
