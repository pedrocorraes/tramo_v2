unit TramoDeploySshU;

{ Conexao SSH pelo PuTTY instalado (plink.exe e pscp.exe).
  - A senha vai por -pwfile: um arquivo temporario da pasta TEMP do usuario, zerado e apagado no Free. Ela nunca
    aparece na linha de comando (que outros programas conseguem ler) nem no log.
  - -batch + -hostkey: so conecta se o servidor apresentar uma das impressoes digitais guardadas nos parametros.
    Servidor diferente (ou um intermediario) = conexao recusada.
  - sudo: com UsarSudo, o comando roda com "sudo -S" e a senha vai pelo stdin (nao pela linha de comando). }

interface

uses
  System.SysUtils, TramoDeployConfigU, TramoDeployProcU;

type
  TSsh = class
  private
    FCfg: TAmbienteCfg;
    FPutty: string;
    FSenha: string;
    FArqSenha: string;
    function ArgsComuns(const AParaPscp: Boolean): string;
  public
    constructor Create(const ACfg: TAmbienteCfg; const APastaPutty, ASenha: string);
    destructor Destroy; override;
    { Roda um comando no servidor; devolve o codigo de saida dele. }
    function Executar(const AComando: string; const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>;
      const AComSudo: Boolean = False): Integer;
    { Roda um comando entregando AEntrada no stdin dele (ex.: o chpasswd). AOcultar: textos que nunca vao ao log. }
    function ExecutarComEntrada(const AComando, AEntrada: string; const AOnLinha: TLinhaProc;
      const ACancelado: TFunc<Boolean>; const AOcultar: TArray<string>): Integer;
    { Roda e devolve a saida inteira em ASaida. }
    function Capturar(const AComando: string; out ASaida: string): Integer;
    { Copia um arquivo (ou uma pasta, com ARecursivo) para o servidor. }
    function Enviar(const ALocal, ARemoto: string; const ARecursivo: Boolean; const AOnLinha: TLinhaProc;
      const ACancelado: TFunc<Boolean>): Integer;
    property Cfg: TAmbienteCfg read FCfg;
  end;

{ Le as impressoes digitais SHA256 do servidor: pelo plink (servidor ainda desconhecido do PuTTY) ou, se nao der,
  pelo ssh-keyscan + ssh-keygen do OpenSSH do Windows. Cada item: 'SHA256:... (tipo)'. }
function LerImpressoesDigitais(const APastaPutty, AHost: string; const APorta: Integer; out AErro: string): TArray<string>;

implementation

uses
  System.Classes, System.IOUtils, TramoDeployUtilU;

constructor TSsh.Create(const ACfg: TAmbienteCfg; const APastaPutty, ASenha: string);
var
  Pasta: string;
begin
  inherited Create;
  FCfg := ACfg;
  FPutty := APastaPutty;
  FSenha := ASenha;
  if not TFile.Exists(TPath.Combine(FPutty, 'plink.exe')) or not TFile.Exists(TPath.Combine(FPutty, 'pscp.exe')) then
    raise Exception.Create(Tx('plink.exe e pscp.exe n\u00e3o est\u00e3o em ') + FPutty + Tx(' (instale o PuTTY ou ajuste os par\u00e2metros)'));
  Pasta := TPath.Combine(TPath.GetTempPath, 'TramoDeploy');
  ForceDirectories(Pasta);
  FArqSenha := TPath.Combine(Pasta, TGUID.NewGuid.ToString.Replace('{', '').Replace('}', '') + '.tmp');
  { Sem quebra de linha no fim: o plink le a primeira linha }
  TFile.WriteAllText(FArqSenha, FSenha, TUTF8Encoding.Create(False));
end;

destructor TSsh.Destroy;
begin
  ApagarSeguro(FArqSenha);
  ZerarTexto(FSenha);
  inherited;
end;

function TSsh.ArgsComuns(const AParaPscp: Boolean): string;
begin
  Result := '-batch -noagent -P ' + IntToStr(FCfg.Porta) + ' -l ' + ArgWin(FCfg.Usuario) + ' -pwfile ' + ArgWin(FArqSenha);
  if not AParaPscp then Result := '-ssh ' + Result;
  for var K in FCfg.HostKeyLista do
    Result := Result + ' -hostkey ' + ArgWin(K);
end;

function TSsh.Executar(const AComando: string; const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>;
  const AComSudo: Boolean): Integer;
var
  Cmd, Stdin: string;
begin
  Cmd := AComando;
  Stdin := '';
  if AComSudo and FCfg.UsarSudo then
  begin
    Cmd := 'sudo -S -p '''' ' + Cmd;
    Stdin := FSenha + #10;
  end;
  try
    Result := ExecutarComEntrada(Cmd, Stdin, AOnLinha, ACancelado, []);
  finally
    ZerarTexto(Stdin);
  end;
end;

function TSsh.ExecutarComEntrada(const AComando, AEntrada: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>; const AOcultar: TArray<string>): Integer;
begin
  if AComando.Contains('"') then
    raise Exception.Create('Comando remoto com aspas duplas: use aspas simples');
  Result := RodarProcesso(ArgWin(TPath.Combine(FPutty, 'plink.exe')) + ' ' + ArgsComuns(False) + ' ' + ArgWin(FCfg.Host)
    + ' "' + AComando + '"', '', AEntrada, AOnLinha, ACancelado, [FSenha] + AOcultar);
end;

function TSsh.Capturar(const AComando: string; out ASaida: string): Integer;
var
  SB: TStringBuilder;
begin
  SB := TStringBuilder.Create;
  try
    Result := Executar(AComando,
      procedure(const L: string)
      begin
        SB.AppendLine(L);
      end, nil);
    ASaida := SB.ToString.Trim;
  finally
    SB.Free;
  end;
end;

function TSsh.Enviar(const ALocal, ARemoto: string; const ARecursivo: Boolean; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>): Integer;
var
  Rec: string;
begin
  if ARecursivo then Rec := ' -r' else Rec := '';
  Result := RodarProcesso(ArgWin(TPath.Combine(FPutty, 'pscp.exe')) + ' ' + ArgsComuns(True) + Rec + ' -q '
    + ArgWin(ALocal) + ' ' + ArgWin(FCfg.Host + ':' + ARemoto), '', '', AOnLinha, ACancelado, [FSenha]);
end;

function LerImpressoesDigitais(const APastaPutty, AHost: string; const APorta: Integer; out AErro: string): TArray<string>;
var
  Pasta, ArqChaves, Ssh, KeyGen, Plink, Alg: string;
  Lista: TArray<string>;
  Respondeu: Boolean;
begin
  Result := [];
  Lista := [];
  AErro := '';
  Respondeu := False;

  { 1) Pelo proprio plink: com -batch e servidor desconhecido ele mostra a digital da chave que vai usar e desiste
       (nao autentica nem grava nada). E a mesma chave que o plink negocia depois. }
  Plink := TPath.Combine(APastaPutty, 'plink.exe');
  if TFile.Exists(Plink) then
    RodarProcesso(ArgWin(Plink) + ' -ssh -batch -noagent -P ' + IntToStr(APorta) + ' -l tramo-deploy-sonda ' + ArgWin(AHost) + ' exit', '', '',
      procedure(const L: string)
      var
        Partes: TArray<string>;
      begin
        { "  ssh-ed25519 255 SHA256:abc..." }
        Partes := L.Trim.Split([' '], TStringSplitOptions.ExcludeEmpty);
        if (Length(Partes) = 3) and Partes[2].StartsWith('SHA256:') then
          Lista := Lista + [Partes[2] + ' (' + Partes[0] + ')'];
        if L.Contains('host key') or L.Contains('Access denied') or L.Contains('authenticat') or L.Contains('interactive prompts') then
          Respondeu := True;
      end, nil, []);
  if Length(Lista) > 0 then
    Exit(Lista);

  { 2) Pelo ssh do Windows (quando o PuTTY ja conhece o servidor e nao mostra a digital). O ssh-keyscan do Windows
       (OpenSSH 9.5) nao serve: propoe o KEX sntrup761 e se perde com servidores novos. O ssh aceita fixar o KEX;
       com um known_hosts temporario e vazio ele grava a chave do servidor e desiste no login (usuario sonda).
       Uma chamada por algoritmo de chave, para o plink achar a dele na lista. }
  Ssh := TPath.Combine(GetEnvironmentVariable('SystemRoot'), 'System32\OpenSSH\ssh.exe');
  KeyGen := TPath.Combine(GetEnvironmentVariable('SystemRoot'), 'System32\OpenSSH\ssh-keygen.exe');
  if not TFile.Exists(Ssh) or not TFile.Exists(KeyGen) then
  begin
    if Respondeu then
      AErro := Tx('O PuTTY j\u00e1 conhece este servidor e n\u00e3o mostrou a digital. Apague a chave dele no registro ')
        + Tx('(HKCU\Software\SimonTatham\PuTTY\SshHostKeys) ou instale o Cliente OpenSSH do Windows.')
    else
      AErro := Tx('O servidor n\u00e3o respondeu no SSH (host e porta est\u00e3o certos?)');
    Exit;
  end;
  Pasta := TPath.Combine(TPath.GetTempPath, 'TramoDeploy');
  ForceDirectories(Pasta);
  ArqChaves := TPath.Combine(Pasta, 'chaves-' + TGUID.NewGuid.ToString.Replace('{', '').Replace('}', '') + '.txt');
  try
    for Alg in ['ssh-ed25519', 'ecdsa-sha2-nistp256', 'rsa-sha2-512'] do
      RodarProcesso(ArgWin(Ssh) + ' -o KexAlgorithms=curve25519-sha256,ecdh-sha2-nistp256,diffie-hellman-group14-sha256'
        + ' -o HostKeyAlgorithms=' + Alg + ' -o BatchMode=yes -o StrictHostKeyChecking=accept-new'
        + ' -o UserKnownHostsFile=' + ArgWin(ArqChaves) + ' -o GlobalKnownHostsFile=NUL -o ConnectTimeout=10'
        + ' -p ' + IntToStr(APorta) + ' ' + ArgWin('tramo-deploy-sonda@' + AHost) + ' exit', '', '', nil, nil, []);
    if not TFile.Exists(ArqChaves) then
    begin
      if Respondeu then
        AErro := Tx('N\u00e3o consegui ler a digital: o PuTTY j\u00e1 conhece o servidor e o ssh do Windows n\u00e3o conversou com ele. ')
          + Tx('Apague a chave dele em HKCU\Software\SimonTatham\PuTTY\SshHostKeys e tente de novo.')
      else
        AErro := Tx('O servidor n\u00e3o respondeu no SSH (host e porta est\u00e3o certos?)');
      Exit;
    end;
    RodarProcesso(ArgWin(KeyGen) + ' -l -E sha256 -f ' + ArgWin(ArqChaves), '', '',
      procedure(const L: string)
      var
        Partes: TArray<string>;
      begin
        { 256 SHA256:abc... host (ED25519) }
        Partes := L.Split([' '], TStringSplitOptions.ExcludeEmpty);
        if (Length(Partes) >= 2) and Partes[1].StartsWith('SHA256:') then
          Lista := Lista + [Partes[1] + ' ' + Partes[High(Partes)]];
      end, nil, []);
    Result := Lista;
    if Length(Result) = 0 then AErro := Tx('N\u00e3o consegui ler as impress\u00f5es digitais');
  finally
    if TFile.Exists(ArqChaves) then TFile.Delete(ArqChaves);
    if TFile.Exists(ArqChaves + '.old') then TFile.Delete(ArqChaves + '.old');
  end;
end;

end.
