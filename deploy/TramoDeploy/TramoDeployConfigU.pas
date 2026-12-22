unit TramoDeployConfigU;

{ Parametros do app de deploy, em %APPDATA%\TramoDeploy\ambientes.ini. NUNCA guarda senha nem segredo do .env.
  O historico (que versao subiu em qual ambiente) fica em %APPDATA%\TramoDeploy\historico.ini: a producao so aceita
  versao que ja passou pela homologacao. }

interface

uses
  System.SysUtils, System.Classes;

type
  TAmbiente = (ambHml, ambPrd);

  TAmbienteCfg = record
    Host: string;
    Porta: Integer;
    Usuario: string;
    HostKeys: string;        { 'SHA256:...;SHA256:...' (as impressoes digitais aceitas) }
    PastaRemota: string;     { /opt/tramo/hml }
    Dominio: string;         { homolog.exemplo.com.br }
    WebPort: Integer;
    MailpitPort: Integer;
    UsarSudo: Boolean;
    function HostKeyLista: TArray<string>;
    function Validar: string; { '' = ok; senao, o problema }
  end;

  TConfigGeral = record
    PastaTramo: string;      { C:\GitdigitallTI\tramo_v2 }
    PastaPutty: string;      { C:\Program Files\PuTTY }
    PastaPacotes: string;    { %LOCALAPPDATA%\TramoDeploy\pacotes }
    EmailCertbot: string;
  end;

const
  AMB_SIGLA: array[TAmbiente] of string = ('hml', 'prd');

function PastaDados: string;
function LerAmbiente(const AAmb: TAmbiente): TAmbienteCfg;
procedure GravarAmbiente(const AAmb: TAmbiente; const ACfg: TAmbienteCfg);
function LerGeral: TConfigGeral;
procedure GravarGeral(const ACfg: TConfigGeral);

procedure RegistrarDeploy(const AAmb: TAmbiente; const AVersao: string);
function VersoesNoHistorico(const AAmb: TAmbiente): TArray<string>; { mais recente primeiro }

{ Progresso do assistente de instalacao: quais passos ja foram feitos, por secao (o ambiente ou a VPS) e chave
  (normalmente o host + o numero do passo). So datas, nada de segredo. }
function PassoAssistenteFeito(const ASecao, AChave: string): Boolean;
procedure MarcarPassoAssistente(const ASecao, AChave: string; const AFeito: Boolean);

implementation

uses
  System.IniFiles, System.IOUtils, System.DateUtils, System.Generics.Collections, System.Generics.Defaults,
  TramoDeployUtilU;

function PastaDados: string;
begin
  Result := TPath.Combine(TPath.GetHomePath, 'TramoDeploy');
  ForceDirectories(Result);
end;

function ArqAmbientes: string;
begin
  Result := TPath.Combine(PastaDados, 'ambientes.ini');
end;

function ArqHistorico: string;
begin
  Result := TPath.Combine(PastaDados, 'historico.ini');
end;

function TAmbienteCfg.HostKeyLista: TArray<string>;
begin
  Result := [];
  for var S in HostKeys.Split([';', ',', ' '], TStringSplitOptions.ExcludeEmpty) do
    Result := Result + [S.Trim];
end;

function TAmbienteCfg.Validar: string;
begin
  Result := '';
  if not DominioValido(Host) and not NomeSeguro(Host, '.-:') then Exit(Tx('Host inv\u00e1lido'));
  if (Porta < 1) or (Porta > 65535) then Exit(Tx('Porta SSH inv\u00e1lida'));
  if not UsuarioValido(Usuario) then Exit(Tx('Usu\u00e1rio inv\u00e1lido'));
  if Length(HostKeyLista) = 0 then Exit(Tx('Falta a impress\u00e3o digital do servidor (bot\u00e3o "Ler do servidor")'));
  for var K in HostKeyLista do
    if not HostKeyValida(K) then Exit(Tx('Impress\u00e3o digital inv\u00e1lida: ') + K);
  if not PastaRemotaValida(PastaRemota) then Exit(Tx('Pasta remota inv\u00e1lida (ex.: /opt/tramo/hml)'));
  if not DominioValido(Dominio) then Exit(Tx('Dom\u00ednio inv\u00e1lido (sem https://)'));
  if (WebPort < 1024) or (WebPort > 65535) then Exit(Tx('Porta web inv\u00e1lida'));
end;

function LerAmbiente(const AAmb: TAmbiente): TAmbienteCfg;
const
  DOMINIO_PADRAO: array[TAmbiente] of string = ('homolog.exemplo.com.br', 'app.exemplo.com.br');
  PORTA_PADRAO: array[TAmbiente] of Integer = (8081, 8082);
var
  Ini: TMemIniFile;
  S: string;
begin
  Ini := TMemIniFile.Create(ArqAmbientes, TEncoding.UTF8);
  try
    S := AMB_SIGLA[AAmb];
    Result.Host := Ini.ReadString(S, 'host', '');
    Result.Porta := Ini.ReadInteger(S, 'porta', 22);
    Result.Usuario := Ini.ReadString(S, 'usuario', '');
    Result.HostKeys := Ini.ReadString(S, 'hostkeys', '');
    Result.PastaRemota := Ini.ReadString(S, 'pasta_remota', '/opt/tramo/' + S);
    Result.Dominio := Ini.ReadString(S, 'dominio', DOMINIO_PADRAO[AAmb]);
    Result.WebPort := Ini.ReadInteger(S, 'web_port', PORTA_PADRAO[AAmb]);
    Result.MailpitPort := Ini.ReadInteger(S, 'mailpit_port', 8091);
    Result.UsarSudo := Ini.ReadBool(S, 'usar_sudo', True);
  finally
    Ini.Free;
  end;
end;

procedure GravarAmbiente(const AAmb: TAmbiente; const ACfg: TAmbienteCfg);
var
  Ini: TMemIniFile;
  S: string;
begin
  Ini := TMemIniFile.Create(ArqAmbientes, TEncoding.UTF8);
  try
    S := AMB_SIGLA[AAmb];
    Ini.WriteString(S, 'host', ACfg.Host);
    Ini.WriteInteger(S, 'porta', ACfg.Porta);
    Ini.WriteString(S, 'usuario', ACfg.Usuario);
    Ini.WriteString(S, 'hostkeys', ACfg.HostKeys);
    Ini.WriteString(S, 'pasta_remota', ACfg.PastaRemota);
    Ini.WriteString(S, 'dominio', ACfg.Dominio);
    Ini.WriteInteger(S, 'web_port', ACfg.WebPort);
    Ini.WriteInteger(S, 'mailpit_port', ACfg.MailpitPort);
    Ini.WriteBool(S, 'usar_sudo', ACfg.UsarSudo);
    Ini.UpdateFile;
  finally
    Ini.Free;
  end;
end;

function RaizPadrao: string;
var
  P: string;
begin
  { O exe fica em deploy\TramoDeploy (ou numa subpasta dela): sobe ate achar a pasta com deploy\ e api\ }
  P := ExtractFilePath(ParamStr(0));
  for var I := 1 to 5 do
  begin
    P := ExcludeTrailingPathDelimiter(P);
    if TDirectory.Exists(TPath.Combine(P, 'api')) and TDirectory.Exists(TPath.Combine(P, 'deploy')) then
      Exit(P);
    P := ExtractFilePath(P);
    if P = '' then Break;
  end;
  Result := 'C:\GitdigitallTI\tramo_v2';
end;

function LerGeral: TConfigGeral;
var
  Ini: TMemIniFile;
begin
  Ini := TMemIniFile.Create(ArqAmbientes, TEncoding.UTF8);
  try
    Result.PastaTramo := Ini.ReadString('geral', 'pasta_tramo', RaizPadrao);
    Result.PastaPutty := Ini.ReadString('geral', 'pasta_putty', 'C:\Program Files\PuTTY');
    Result.PastaPacotes := Ini.ReadString('geral', 'pasta_pacotes',
      TPath.Combine(GetEnvironmentVariable('LOCALAPPDATA'), 'TramoDeploy\pacotes'));
    Result.EmailCertbot := Ini.ReadString('geral', 'email_certbot', '');
  finally
    Ini.Free;
  end;
end;

procedure GravarGeral(const ACfg: TConfigGeral);
var
  Ini: TMemIniFile;
begin
  Ini := TMemIniFile.Create(ArqAmbientes, TEncoding.UTF8);
  try
    Ini.WriteString('geral', 'pasta_tramo', ACfg.PastaTramo);
    Ini.WriteString('geral', 'pasta_putty', ACfg.PastaPutty);
    Ini.WriteString('geral', 'pasta_pacotes', ACfg.PastaPacotes);
    Ini.WriteString('geral', 'email_certbot', ACfg.EmailCertbot);
    Ini.UpdateFile;
  finally
    Ini.Free;
  end;
end;

procedure RegistrarDeploy(const AAmb: TAmbiente; const AVersao: string);
var
  Ini: TMemIniFile;
begin
  Ini := TMemIniFile.Create(ArqHistorico, TEncoding.UTF8);
  try
    Ini.WriteString(AMB_SIGLA[AAmb], AVersao, FormatDateTime('yyyy-mm-dd hh:nn:ss', Now));
    Ini.UpdateFile;
  finally
    Ini.Free;
  end;
end;

function PassoAssistenteFeito(const ASecao, AChave: string): Boolean;
var
  Ini: TMemIniFile;
begin
  Ini := TMemIniFile.Create(ArqAmbientes, TEncoding.UTF8);
  try
    Result := Ini.ReadString('assistente-' + ASecao, AChave, '') <> '';
  finally
    Ini.Free;
  end;
end;

procedure MarcarPassoAssistente(const ASecao, AChave: string; const AFeito: Boolean);
var
  Ini: TMemIniFile;
begin
  Ini := TMemIniFile.Create(ArqAmbientes, TEncoding.UTF8);
  try
    if AFeito then
      Ini.WriteString('assistente-' + ASecao, AChave, FormatDateTime('yyyy-mm-dd hh:nn', Now))
    else
      Ini.DeleteKey('assistente-' + ASecao, AChave);
    Ini.UpdateFile;
  finally
    Ini.Free;
  end;
end;

function VersoesNoHistorico(const AAmb: TAmbiente): TArray<string>;
var
  Ini: TMemIniFile;
  L: TStringList;
  Pares: TList<TPair<string, string>>;
begin
  Result := [];
  Ini := TMemIniFile.Create(ArqHistorico, TEncoding.UTF8);
  L := TStringList.Create;
  Pares := TList<TPair<string, string>>.Create;
  try
    Ini.ReadSectionValues(AMB_SIGLA[AAmb], L);
    for var I := 0 to L.Count - 1 do
      Pares.Add(TPair<string, string>.Create(L.Names[I], L.ValueFromIndex[I]));
    Pares.Sort(TComparer<TPair<string, string>>.Construct(
      function(const A, B: TPair<string, string>): Integer
      begin
        Result := CompareStr(B.Value, A.Value);
      end));
    for var P in Pares do
      Result := Result + [P.Key];
  finally
    Pares.Free;
    L.Free;
    Ini.Free;
  end;
end;

end.
