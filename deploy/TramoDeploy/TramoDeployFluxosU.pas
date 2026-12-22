unit TramoDeployFluxosU;

{ Os fluxos do deploy sem tela. A janela principal, o assistente de instalacao e o teste chamam os mesmos.
  Tudo aqui roda fora da thread da tela: nada de VCL. Falha = excecao com a mensagem para o usuario. }

interface

uses
  System.SysUtils, TramoDeployConfigU, TramoDeploySshU, TramoDeployProcU;

type
  TEstadoPasso = (epEsperando, epRodando, epOk, epFalhou, epAviso);
  TPassoProc = reference to procedure(const AIndice: Integer; const AEstado: TEstadoPasso);

const
  ARQS_NGINX: array[0..2] of string = ('configurar-nginx.sh', 'nginx-host.conf.modelo', 'nginx-limites.conf');
  DNS_PUBLICOS: array[0..1] of string = ('8.8.8.8', '1.1.1.1');

{ Codigo <> 0 (ou cancelado) = excecao com a mensagem. }
procedure Exigir(const ACodigo: Integer; const ACancelado: TFunc<Boolean>; const AMensagem: string);

{ Envia um script ou conf com fim de linha LF (bash e nginx nao aceitam CRLF). }
function EnviarArquivoLF(ASsh: TSsh; const ALocal, ARemoto: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>): Integer;

{ ---- primeira instalacao ---- }

{ Entra como root (ARoot) e cria o usuario do deploy com sudo e a senha nova (pelo stdin do chpasswd; nunca na
  linha de comando). Se o usuario ja existe, so troca a senha e garante o sudo. }
procedure CriarUsuarioDeploy(ARoot: TSsh; const AUsuario, ANovaSenha: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);

{ Conecta com o usuario do deploy e confere que o sudo aceita a senha. }
procedure TestarUsuarioDeploy(ASsh: TSsh; const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);

{ Roda o deploy\servidor\preparar-vps.sh (Docker, nginx, certbot, firewall, fail2ban, /opt/tramo). }
procedure PrepararVps(ASsh: TSsh; const APastaTramo: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);

{ True se a VPS ja foi preparada (Docker acessivel ao usuario e as pastas /opt/tramo/hml e prd). }
function VpsPreparada(ASsh: TSsh; const AOnLinha: TLinhaProc): Boolean;

{ O .env do ambiente, com segredos novos (RNG do Windows). Fim de linha LF. }
function MontarConteudoEnv(const AAmb: TAmbiente; const ACfg: TAmbienteCfg; const ASmtp, AFrom, AMailpitSenha: string): string;

{ Le o DOMINIO do .env do servidor. AExiste = False se ainda nao ha .env. }
function LerDominioDoEnv(ASsh: TSsh; out AExiste: Boolean): string;

{ Cria o .env no servidor (permissao 600). Recusa se ja existir: segredos novos nao abrem o banco que ja existe. }
procedure InstalarEnv(ASsh: TSsh; const AAmb: TAmbiente; const ASmtp, AFrom, AMailpitSenha: string;
  const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);

{ Troca o DOMINIO (e o dominio do remetente) num .env que ja existe e, se o ambiente ja esta no ar, recria os
  containers para valer. Os segredos ficam como estao. }
procedure CorrigirDominioEnv(ASsh: TSsh; const ADominio: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);

{ Painel de auditoria (/auditoria/): uma senha nova para cada nome; o hash bcrypt (custo 12) e calculado NESTE PC e so
  ele vai para o servidor (linha AUDIT_USERS do .env, trocada ou acrescentada). Recria o container "audit" se o
  ambiente ja esta no ar. ASenhas: "nome: senha", uma por linha, para mostrar UMA vez (nada e gravado no PC). }
procedure InstalarUsuariosAuditoria(ASsh: TSsh; const ANomes: TArray<string>; out ASenhas: string;
  const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);

{ nginx do host para o ambiente; com AEmail, pede tambem o certificado (Let's Encrypt). }
procedure ConfigurarNginx(ASsh: TSsh; const APastaTramo, AEmail: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);

{ PermitRootLogin no (arquivo proprio em sshd_config.d) e recarrega o sshd. Rode so depois de o usuario do deploy
  estar funcionando. }
procedure BloquearRootSsh(ASsh: TSsh; const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);

{ ---- conferencias ---- }

{ IPs (A) de um nome, perguntando a um DNS publico (nao ao cache do Windows). }
function ConsultarDns(const ANome, AServidorDns: string): TArray<string>;

{ True se o dominio aponta para o IP da VPS nos DNS publicos. AResumo: uma linha por DNS consultado. }
function ConferirDns(const ADominio, AHost: string; out AResumo: string): Boolean;

{ GET https://<dominio>/api/health com o certificado conferido. Quando o host e um IP, a conexao vai direto a ele
  (nao depende do DNS deste PC ja ter atualizado). }
function ConferirHttps(const ADominio, AHost: string; out AResumo: string): Boolean;

{ ---- deploy ---- }

function PassosDoDeploy(const AAmb: TAmbiente; const ADominio: string): TArray<string>;

{ Homologacao: monta o pacote (compila, build, imagens), envia, aplica e confere. Producao: reaproveita o pacote
  que passou pela homologacao. AOnPasso recebe o indice dos itens de PassosDoDeploy. }
procedure ExecutarDeploy(const AAmb: TAmbiente; const ACfg: TAmbienteCfg; const AGeral: TConfigGeral;
  const AVersao, ASenha: string; const AOnLinha: TLinhaProc; const AOnPasso: TPassoProc;
  const ACancelado: TFunc<Boolean>);

{ Envia <pacote>\servidor\* e tramo-<versao>.tar.gz para a pasta do ambiente e confere o sha256 do MANIFESTO.
  Exige o .env ja criado no servidor. Levanta excecao em qualquer falha. }
procedure EnviarPacote(ASsh: TSsh; const APastaPacote, AVersao: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);

implementation

uses
  System.Classes, System.IOUtils, BCrypt, TramoDeployUtilU;

procedure Avisar(const AOnLinha: TLinhaProc; const ATexto: string);
begin
  if Assigned(AOnLinha) then AOnLinha(ATexto);
end;

procedure Exigir(const ACodigo: Integer; const ACancelado: TFunc<Boolean>; const AMensagem: string);
begin
  if Assigned(ACancelado) and ACancelado() then raise Exception.Create('Cancelado');
  if ACodigo <> 0 then raise Exception.Create(Tx(AMensagem) + Tx(' (c\u00f3digo ') + IntToStr(ACodigo) + ')');
end;

function EnviarArquivoLF(ASsh: TSsh; const ALocal, ARemoto: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>): Integer;
var
  Tmp: string;
begin
  if not TFile.Exists(ALocal) then raise Exception.Create(Tx('Arquivo n\u00e3o encontrado: ') + ALocal);
  Tmp := TPath.Combine(TPath.GetTempPath, 'TramoDeploy');
  ForceDirectories(Tmp);
  Tmp := TPath.Combine(Tmp, ExtractFileName(ALocal));
  GravarLF(Tmp, TFile.ReadAllText(ALocal, TEncoding.UTF8));
  try
    Result := ASsh.Enviar(Tmp, ARemoto, False, AOnLinha, ACancelado);
  finally
    TFile.Delete(Tmp);
  end;
end;

{ ---------------------------------------------------------------- primeira instalacao }

procedure CriarUsuarioDeploy(ARoot: TSsh; const AUsuario, ANovaSenha: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);
var
  Entrada: string;
begin
  if not UsuarioValido(AUsuario) or SameText(AUsuario, 'root') then
    raise Exception.Create(Tx('Usu\u00e1rio inv\u00e1lido para o deploy (use, por exemplo, tramo)'));
  if (ANovaSenha = '') or (ANovaSenha.IndexOfAny([#10, #13, #0]) >= 0) then
    raise Exception.Create(Tx('Senha inv\u00e1lida'));
  Entrada := AUsuario + ':' + ANovaSenha + #10;
  try
    Exigir(ARoot.ExecutarComEntrada(
      '(id -u ' + AUsuario + ' >/dev/null 2>&1 || adduser --disabled-password --gecos '''' ' + AUsuario + ') && '
      + 'usermod -aG sudo ' + AUsuario + ' && chpasswd && echo usuario ' + AUsuario + ' pronto, no grupo sudo',
      Entrada, AOnLinha, ACancelado, [ANovaSenha]), ACancelado,
      'N\u00e3o consegui criar o usu\u00e1rio (a senha do root est\u00e1 certa? o login do root pelo SSH est\u00e1 liberado?)');
  finally
    ZerarTexto(Entrada);
  end;
end;

procedure TestarUsuarioDeploy(ASsh: TSsh; const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);
begin
  Exigir(ASsh.Executar('echo conectado como $(id -un) em $(hostname); . /etc/os-release; echo $PRETTY_NAME',
    AOnLinha, ACancelado), ACancelado, 'Falha na conex\u00e3o (usu\u00e1rio ou senha?)');
  if ASsh.Cfg.UsarSudo then
    Exigir(ASsh.Executar('echo sudo ok', AOnLinha, ACancelado, True), ACancelado,
      'O usu\u00e1rio conectou, mas o sudo recusou (ele est\u00e1 no grupo sudo?)');
end;

procedure PrepararVps(ASsh: TSsh; const APastaTramo: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);
var
  Script: string;
begin
  Script := TPath.Combine(APastaTramo, 'deploy\servidor\preparar-vps.sh');
  Exigir(EnviarArquivoLF(ASsh, Script, '/tmp/tramo-preparar-vps.sh', AOnLinha, ACancelado), ACancelado,
    'Falha ao enviar o script');
  try
    Exigir(ASsh.Executar('bash /tmp/tramo-preparar-vps.sh ' + ASsh.Cfg.Usuario, AOnLinha, ACancelado, True), ACancelado,
      'O preparo falhou (veja o log; se for "Could not get lock", o Ubuntu ainda est\u00e1 se atualizando: espere 5 minutos e repita)');
  finally
    ASsh.Executar('rm -f /tmp/tramo-preparar-vps.sh', nil, nil);
  end;
end;

function VpsPreparada(ASsh: TSsh; const AOnLinha: TLinhaProc): Boolean;
var
  Saida: string;
begin
  ASsh.Capturar('docker version --format ''docker {{.Server.Version}}'' 2>&1; docker compose version 2>&1; '
    + 'systemctl is-active nginx 2>&1; test -d /opt/tramo/hml && test -d /opt/tramo/prd && echo pastas-ok', Saida);
  for var L in Saida.Split([#10]) do
    Avisar(AOnLinha, '  ' + L.Trim);
  Result := Saida.Contains('docker ') and Saida.Contains('Docker Compose') and Saida.Contains('pastas-ok')
    and not Saida.Contains('permission denied');
end;

function MontarConteudoEnv(const AAmb: TAmbiente; const ACfg: TAmbienteCfg; const ASmtp, AFrom, AMailpitSenha: string): string;
var
  SB: TStringBuilder;

  procedure L(const AChave, AValor: string);
  begin
    SB.Append(AChave).Append('=').Append(AValor).Append(#10);
  end;

begin
  SB := TStringBuilder.Create;
  try
    SB.Append('# Gerado pelo TramoDeploy em ').Append(FormatDateTime('yyyy-mm-dd hh:nn', Now))
      .Append('. Guarde uma copia num cofre de senhas.').Append(#10);
    L('AMBIENTE', AMB_SIGLA[AAmb]);
    L('COMPOSE_PROJECT_NAME', 'tramo-' + AMB_SIGLA[AAmb]);
    if AAmb = ambHml then L('COMPOSE_PROFILES', 'mailpit') else L('COMPOSE_PROFILES', '');
    L('DOMINIO', ACfg.Dominio);
    L('WEB_PORT', IntToStr(ACfg.WebPort));
    L('MAILPIT_PORT', IntToStr(ACfg.MailpitPort));
    L('VERSAO', '');
    if AAmb = ambHml then L('SEED_INICIAL', '1') else L('SEED_INICIAL', '0');
    L('BACKUP_MANTER_DIAS', '14');
    L('POSTGRES_USER', 'tramo');
    L('POSTGRES_DB', 'tramo');
    L('POSTGRES_PASSWORD', SegredoAleatorio(40));
    L('DB_APP_PASSWORD', SegredoAleatorio(40));
    L('JWT_SECRET', SegredoAleatorio(64));
    L('REDIS_PASSWORD', SegredoAleatorio(40));
    L('SENDMAIL_API_KEY', SegredoAleatorio(48));
    L('STORAGE_SECRET', SegredoAleatorio(48));
    L('MAIL_SMTP', ASmtp);
    L('MAIL_FROM', AFrom);
    if AAmb = ambHml then
    begin
      L('SENDMAIL_ALLOW_PRIVATE_SMTP', 'true');
      L('SENDMAIL_ALLOW_INSECURE_SMTP', 'true');
      L('SENDMAIL_ALLOWED_SMTP_PORTS', '1025');
      L('MAILPIT_UI_AUTH', 'tramo:' + AMailpitSenha);
    end
    else
    begin
      L('SENDMAIL_ALLOW_PRIVATE_SMTP', 'false');
      L('SENDMAIL_ALLOW_INSECURE_SMTP', 'false');
      L('SENDMAIL_ALLOWED_SMTP_PORTS', '25,465,587,2525');
      L('MAILPIT_UI_AUTH', '');
    end;
    L('SENDMAIL_EHLO_NAME', '');
    L('AUTH_IP_LIMIT', '30');
    L('DB_POOL_MAX', '20');
    { Painel de auditoria: os usuarios entram depois, em Operacao > "Usuarios da auditoria". }
    L('AUDIT_USERS', '''''');
    L('AUDIT_RETENTION_DAYS', '30');
    L('AUDIT_RETENTION_OK_DAYS', '7');
    { API administrativa: o aplicar.sh cria o papel e o banco com esta senha; Swagger so na homologacao; o CORS fica
      vazio ate haver o front do painel (origens com https://, separadas por virgula). }
    L('ADMIN_DB_PASSWORD', SegredoAleatorio(40));
    if AAmb = ambHml then L('ADMIN_SWAGGER_ENABLED', 'true') else L('ADMIN_SWAGGER_ENABLED', 'false');
    L('ADMIN_CORS_ORIGINS', '');
    { Cobranca (Etapa 3, simulada): chaves fixas e segredos aleatorios da integracao com a API do Tramo; o resto fica vazio
      ate as Etapas 4 (licenca, tela de gestao) e 5 (Mercado Pago). Em producao a cobranca fica desligada. }
    L('INTEGRATION_APP_KEY', 'tramo-api');
    L('INTEGRATION_SECRET', SegredoAleatorio(40));
    L('LICENSE_WEBHOOK_URL', '');
    L('LICENSE_WEBHOOK_APP_KEY', 'tramo-admin');
    L('LICENSE_WEBHOOK_SECRET', SegredoAleatorio(40));
    { Na homologacao o simulador assina os proprios avisos e precisa de um segredo; na Etapa 5 ele e trocado pelo do Mercado Pago. }
    if AAmb = ambHml then L('MP_WEBHOOK_SECRET', SegredoAleatorio(40)) else L('MP_WEBHOOK_SECRET', '');
    L('MANAGEMENT_FRONT_URL', '');
    { Mercado Pago de verdade (Etapa 5) e consulta de SKU no Bling: tudo comeca simulado; token e Client ID/Secret entram
      a mao no .env. Os enderecos do Mercado Pago o aplicar.sh preenche com o DOMINIO. A chave que cifra os tokens do
      Bling no banco e gerada aqui, uma vez so. }
    L('MP_MODE', 'sim');
    L('MP_ACCESS_TOKEN', '');
    L('MP_NOTIFICATION_URL', '');
    L('MP_RETURN_URL', '');
    L('BLING_LOOKUP', 'sim');
    L('BLING_CLIENT_ID', '');
    L('BLING_CLIENT_SECRET', '');
    L('BLING_TOKEN_KEY', SegredoAleatorio(48));
    Result := SB.ToString;
  finally
    SB.Free;
  end;
end;

function LerDominioDoEnv(ASsh: TSsh; out AExiste: Boolean): string;
var
  Dir, Saida: string;
begin
  Dir := ASsh.Cfg.PastaRemota;
  Exigir(ASsh.Capturar('test -f ' + Dir + '/.env && { printf ''env:''; grep -m1 ^DOMINIO= ' + Dir
    + '/.env | cut -d= -f2-; } || echo sem-env', Saida), nil, 'Falha ao ler o .env do servidor');
  Saida := Saida.Trim;
  AExiste := Saida.StartsWith('env:');
  if AExiste then Result := Copy(Saida, 5, MaxInt).Trim else Result := '';
end;

procedure InstalarEnv(ASsh: TSsh; const AAmb: TAmbiente; const ASmtp, AFrom, AMailpitSenha: string;
  const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);
var
  Dir, Tmp, Conteudo: string;
begin
  Dir := ASsh.Cfg.PastaRemota;
  if ASsh.Executar('mkdir -p ' + Dir + ' && test ! -e ' + Dir + '/.env', AOnLinha, ACancelado) <> 0 then
    raise Exception.Create(Tx('J\u00e1 existe ') + Dir + Tx('/.env (ou a pasta n\u00e3o p\u00f4de ser criada). Para trocar, apague-o no servidor ')
      + Tx('de prop\u00f3sito: os segredos novos n\u00e3o abrem o banco que j\u00e1 existe.'));
  Conteudo := MontarConteudoEnv(AAmb, ASsh.Cfg, ASmtp, AFrom, AMailpitSenha);
  Tmp := TPath.Combine(TPath.GetTempPath, 'TramoDeploy');
  ForceDirectories(Tmp);
  Tmp := TPath.Combine(Tmp, TGUID.NewGuid.ToString.Replace('{', '').Replace('}', '') + '.env');
  try
    TFile.WriteAllText(Tmp, Conteudo, TUTF8Encoding.Create(False));
    ZerarTexto(Conteudo);
    Exigir(ASsh.Enviar(Tmp, Dir + '/.env.novo', False, AOnLinha, ACancelado), ACancelado, 'Falha ao enviar o .env');
  finally
    ApagarSeguro(Tmp);
  end;
  Exigir(ASsh.Executar('chmod 600 ' + Dir + '/.env.novo && mv -n ' + Dir + '/.env.novo ' + Dir + '/.env && test ! -e ' + Dir + '/.env.novo',
    AOnLinha, ACancelado), ACancelado, 'Falha ao instalar o .env');
  Avisar(AOnLinha, Tx('.env criado em ') + Dir + Tx(' (permiss\u00e3o 600). Guarde uma c\u00f3pia num cofre de senhas.'));
end;

procedure InstalarUsuariosAuditoria(ASsh: TSsh; const ANomes: TArray<string>; out ASenhas: string;
  const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);
var
  Dir, Tmp, Linha, Nome, Senha: string;
  SB: TStringBuilder;
begin
  ASenhas := '';
  if Length(ANomes) = 0 then
    raise Exception.Create(Tx('Informe pelo menos um nome'));
  for Nome in ANomes do
    if not NomeSeguro(Nome, 'abcdefghijklmnopqrstuvwxyz0123456789._-') or (Length(Nome) < 2) or (Length(Nome) > 30) then
      raise Exception.Create(Tx('Nome inv\u00e1lido: ') + Nome + Tx(' (use letras min\u00fasculas, d\u00edgitos, ponto, h\u00edfen)'));
  Dir := ASsh.Cfg.PastaRemota;
  SB := TStringBuilder.Create;
  try
    Linha := '';
    for Nome in ANomes do
    begin
      Senha := SegredoAleatorio(20);
      Avisar(AOnLinha, Tx('calculando o hash de ') + Nome + '...');
      if Linha <> '' then
        Linha := Linha + ',';
      Linha := Linha + Nome + ':' + TBCrypt.GenerateHash(Senha, 12);
      SB.Append(Nome).Append(': ').Append(Senha).Append(sLineBreak);
      ZerarTexto(Senha);
    end;
    ASenhas := SB.ToString;
  finally
    SB.Free;
  end;
  { Aspas simples: o compose nao interpreta o "$" do hash dentro delas. }
  Linha := 'AUDIT_USERS=''' + Linha + '''' + #10;
  Tmp := TPath.Combine(TPath.GetTempPath, 'TramoDeploy');
  ForceDirectories(Tmp);
  Tmp := TPath.Combine(Tmp, TGUID.NewGuid.ToString.Replace('{', '').Replace('}', '') + '.audit');
  try
    TFile.WriteAllText(Tmp, Linha, TUTF8Encoding.Create(False));
    Exigir(ASsh.Enviar(Tmp, Dir + '/.audit_users.novo', False, AOnLinha, ACancelado), ACancelado,
      'Falha ao enviar os usuarios do painel');
  finally
    ApagarSeguro(Tmp);
  end;
  Exigir(ASsh.Executar('cd ' + Dir + ' && test -f .env && umask 077 && { grep -v ''^AUDIT_USERS='' .env; cat .audit_users.novo; } > .env.novo '
    + '&& chmod 600 .env.novo && mv .env.novo .env && rm -f .audit_users.novo && echo usuarios-ok',
    AOnLinha, ACancelado), ACancelado, 'Falha ao gravar AUDIT_USERS no .env (o .env existe?)');
  { Ambiente ja no ar: recria so o painel para ler os usuarios novos. Antes do primeiro deploy, nada a fazer. }
  { So aspas simples: o comando inteiro vai entre aspas duplas para o plink (TSsh recusa aspas duplas dentro). }
  ASsh.Executar('cd ' + Dir + ' && if [ -f compose.yml ] && grep -q ''^VERSAO=.'' .env && docker image inspect tramo-audit:$(grep ''^VERSAO='' .env | cut -d= -f2) > /dev/null 2>&1; '
    + 'then docker compose -f compose.yml --env-file .env up -d audit && echo painel-reiniciado; else echo o painel sobe no proximo deploy; fi',
    AOnLinha, ACancelado);
  Avisar(AOnLinha, Tx('Usu\u00e1rios do painel gravados. As senhas aparecem uma vez s\u00f3: guarde num cofre de senhas.'));
end;

procedure CorrigirDominioEnv(ASsh: TSsh; const ADominio: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);
var
  Dir: string;
begin
  if not DominioValido(ADominio) then raise Exception.Create(Tx('Dom\u00ednio inv\u00e1lido'));
  Dir := ASsh.Cfg.PastaRemota;
  Exigir(ASsh.Executar('cd ' + Dir + ' && test -f .env && sed -i -e ''s/^DOMINIO=.*/DOMINIO=' + ADominio + '/'' '
    + '-e ''s/^\(MAIL_FROM=.*@\)[A-Za-z0-9.-]*>/\1' + ADominio + '>/'' .env && grep -E ''^(DOMINIO|MAIL_FROM)='' .env',
    AOnLinha, ACancelado), ACancelado, 'Falha ao corrigir o .env');
  { Ja no ar (VERSAO preenchida): recria os containers para a API ler o endereco novo. Os dados ficam. }
  Exigir(ASsh.Executar('cd ' + Dir + ' && if grep -q ''^VERSAO=.'' .env; then docker compose -f compose.yml --env-file .env up -d; '
    + 'else echo ambiente ainda sem versao no ar; fi', AOnLinha, ACancelado), ACancelado, 'Falha ao reiniciar o ambiente');
end;

procedure ConfigurarNginx(ASsh: TSsh; const APastaTramo, AEmail: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);
var
  Dir, Raiz: string;
begin
  if (AEmail <> '') and not EmailValido(AEmail) then raise Exception.Create(Tx('E-mail do certificado inv\u00e1lido'));
  Dir := ASsh.Cfg.PastaRemota;
  Raiz := TPath.Combine(APastaTramo, 'deploy\servidor');
  for var F in ARQS_NGINX do
    Exigir(EnviarArquivoLF(ASsh, TPath.Combine(Raiz, F), Dir + '/' + F, AOnLinha, ACancelado), ACancelado, 'Falha ao enviar ' + F);
  Exigir(ASsh.Executar('bash ' + Dir + '/configurar-nginx.sh ' + AEmail, AOnLinha, ACancelado, True), ACancelado,
    'O nginx n\u00e3o foi configurado (veja o log)');
end;

procedure BloquearRootSsh(ASsh: TSsh; const AOnLinha: TLinhaProc; const ACancelado: TFunc<Boolean>);
begin
  if SameText(ASsh.Cfg.Usuario, 'root') then
    raise Exception.Create(Tx('Conectado como root: crie o usu\u00e1rio do deploy antes de bloquear o root.'));
  { sshd_config.d: o primeiro valor lido vale, e 10- vem antes do 50-cloud-init.conf das imagens de nuvem }
  Exigir(ASsh.Executar('sh -c ''echo PermitRootLogin no > /etc/ssh/sshd_config.d/10-tramo.conf && sshd -t && '
    + '(systemctl reload ssh || systemctl restart ssh) && sshd -T | grep -i ^permitrootlogin''',
    AOnLinha, ACancelado, True), ACancelado, 'N\u00e3o consegui bloquear o root (veja o log)');
end;

{ ---------------------------------------------------------------- conferencias }

function ConsultarDns(const ANome, AServidorDns: string): TArray<string>;
var
  Lista: TArray<string>;
begin
  Lista := [];
  if not (DominioValido(ANome) and EhIPv4(AServidorDns)) then Exit(Lista);
  RodarProcesso('powershell.exe -NoProfile -NonInteractive -Command "(Resolve-DnsName -Name ''' + ANome
    + ''' -Type A -Server ' + AServidorDns + ' -DnsOnly -QuickTimeout -ErrorAction SilentlyContinue'
    + ' | Where-Object { $_.Type -eq ''A'' }).IPAddress"', '', '',
    procedure(const L: string)
    begin
      if EhIPv4(L.Trim) then Lista := Lista + [L.Trim];
    end, nil, []);
  Result := Lista;
end;

function ConferirDns(const ADominio, AHost: string; out AResumo: string): Boolean;
var
  IpAlvo: string;
  Ips: TArray<string>;
  Achou: Boolean;
begin
  Result := False;
  AResumo := '';
  if EhIPv4(AHost) then
    IpAlvo := AHost
  else
  begin
    Ips := ConsultarDns(AHost, DNS_PUBLICOS[0]);
    if Length(Ips) = 0 then
    begin
      AResumo := Tx('N\u00e3o consegui descobrir o IP de ') + AHost;
      Exit;
    end;
    IpAlvo := Ips[0];
  end;
  Result := True;
  for var Dns in DNS_PUBLICOS do
  begin
    Ips := ConsultarDns(ADominio, Dns);
    Achou := False;
    for var Ip in Ips do
      if Ip = IpAlvo then Achou := True;
    if Length(Ips) = 0 then
      AResumo := AResumo + Dns + Tx(': ainda n\u00e3o conhece ') + ADominio + sLineBreak
    else if Achou then
      AResumo := AResumo + Dns + ': ' + string.Join(', ', Ips) + ' (OK)' + sLineBreak
    else
      AResumo := AResumo + Dns + ': ' + string.Join(', ', Ips) + Tx(' (a VPS \u00e9 ') + IpAlvo + ')' + sLineBreak;
    Result := Result and Achou;
  end;
  AResumo := AResumo.TrimRight;
end;

function ConferirHttps(const ADominio, AHost: string; out AResumo: string): Boolean;
var
  Curl, Cmd, Codigo: string;
  Saida: Integer;
begin
  Result := False;
  if not DominioValido(ADominio) then
  begin
    AResumo := Tx('Dom\u00ednio inv\u00e1lido');
    Exit;
  end;
  Curl := TPath.Combine(GetEnvironmentVariable('SystemRoot'), 'System32\curl.exe');
  if not TFile.Exists(Curl) then
  begin
    AResumo := Tx('curl.exe n\u00e3o encontrado (Windows 10 1803 ou mais novo traz o curl)');
    Exit;
  end;
  Cmd := ArgWin(Curl) + ' -s -o NUL -w "%{http_code}" --max-time 20 --ssl-revoke-best-effort';
  if EhIPv4(AHost) then Cmd := Cmd + ' --resolve ' + ADominio + ':443:' + AHost;
  Cmd := Cmd + ' https://' + ADominio + '/api/health';
  Codigo := '';
  Saida := RodarProcesso(Cmd, '', '',
    procedure(const L: string)
    begin
      if L.Trim <> '' then Codigo := L.Trim;
    end, nil, []);
  Result := (Saida = 0) and (Codigo = '200');
  if Result then
    AResumo := 'https://' + ADominio + Tx('/api/health respondeu 200, com certificado v\u00e1lido')
  else
    case Saida of
      0: AResumo := 'https://' + ADominio + '/api/health respondeu ' + Codigo;
      6: AResumo := Tx('o nome ') + ADominio + Tx(' n\u00e3o resolve (DNS)');
      7: AResumo := Tx('a VPS recusou a conex\u00e3o na porta 443 (nginx ou certificado ainda n\u00e3o configurados?)');
      28: AResumo := Tx('tempo esgotado (firewall, ou a VPS est\u00e1 fora do ar?)');
      35, 51, 58, 60: AResumo := Tx('o certificado https n\u00e3o \u00e9 v\u00e1lido para ') + ADominio + Tx(' (ainda n\u00e3o pedido?)');
    else
      AResumo := Tx('falha na conex\u00e3o https (c\u00f3digo do curl ') + IntToStr(Saida) + ')';
    end;
end;

{ ---------------------------------------------------------------- deploy }

function PassosDoDeploy(const AAmb: TAmbiente; const ADominio: string): TArray<string>;
begin
  if AAmb = ambHml then
    Result := ['1/7 Confer\u00eancias (lint das migrations)', '2/7 Compilar a API (Linux64)', '3/7 Build do front',
      '4/7 CSP do index.html', '5/7 Imagens Docker', '6/7 Pacote das imagens', '7/7 Arquivos do servidor',
      'Enviar ao servidor', 'Aplicar na VPS (backup, subir, sa\u00fade)', 'Conferir https://' + ADominio]
  else
    Result := ['Conferir o pacote local', 'Enviar ao servidor', 'Aplicar na VPS (backup, subir, sa\u00fade)',
      'Conferir https://' + ADominio];
  for var I := 0 to High(Result) do
    Result[I] := Tx(Result[I]);
end;

procedure ExecutarDeploy(const AAmb: TAmbiente; const ACfg: TAmbienteCfg; const AGeral: TConfigGeral;
  const AVersao, ASenha: string; const AOnLinha: TLinhaProc; const AOnPasso: TPassoProc;
  const ACancelado: TFunc<Boolean>);
var
  Ssh: TSsh;
  PastaPacote, Ps, Resumo: string;
  PassoAtual, Base, Cod: Integer;
  Aprovada: Boolean;

  procedure Passo(const AIndice: Integer; const AEstado: TEstadoPasso);
  begin
    if Assigned(AOnPasso) then AOnPasso(AIndice, AEstado);
  end;

begin
  if not VersaoValida(AVersao) then
    raise Exception.Create(Tx('Vers\u00e3o inv\u00e1lida (letras, d\u00edgitos, ponto, h\u00edfen)'));
  if ACfg.Validar <> '' then raise Exception.Create(ACfg.Validar);
  PastaPacote := TPath.Combine(AGeral.PastaPacotes, AVersao);

  if AAmb = ambHml then
  begin
    Ps := TPath.Combine(AGeral.PastaTramo, 'deploy\local\montar-pacote.ps1');
    if not TFile.Exists(Ps) then
      raise Exception.Create(Tx('N\u00e3o achei ') + Ps + Tx(' (confira a pasta do tramo_v2 nos par\u00e2metros)'));
    { 1-7: o script local; cada "### PASSO n/7" avanca a lista }
    PassoAtual := 0;
    Passo(0, epRodando);
    Cod := RodarProcesso('powershell.exe -NoProfile -ExecutionPolicy Bypass -File ' + ArgWin(Ps) + ' -Versao ' + AVersao
      + ' -Saida ' + ArgWin(AGeral.PastaPacotes), AGeral.PastaTramo, '',
      procedure(const L: string)
      var
        N: Integer;
      begin
        { (metodo anonimo nao enxerga a rotina local Passo: chama o AOnPasso direto) }
        if Assigned(AOnLinha) then AOnLinha(L);
        if L.StartsWith('### PASSO ') and TryStrToInt(Copy(L, 11, 1), N) and (N >= 1) and (N <= 7) and Assigned(AOnPasso) then
        begin
          for var I := PassoAtual to N - 2 do AOnPasso(I, epOk);
          PassoAtual := N - 1;
          AOnPasso(PassoAtual, epRodando);
        end;
      end, ACancelado, []);
    if Cod <> 0 then
    begin
      Passo(PassoAtual, epFalhou);
      Exigir(Cod, ACancelado, 'Montar o pacote falhou (veja o log)');
    end;
    Passo(6, epOk);
    Base := 7;
  end
  else
  begin
    Passo(0, epRodando);
    Aprovada := False;
    for var V in VersoesNoHistorico(ambHml) do
      if V = AVersao then Aprovada := True;
    if not Aprovada then
    begin
      Passo(0, epFalhou);
      raise Exception.Create(Tx('A vers\u00e3o ') + AVersao + Tx(' n\u00e3o passou pela homologa\u00e7\u00e3o.'));
    end;
    if not TFile.Exists(TPath.Combine(PastaPacote, 'tramo-' + AVersao + '.tar.gz')) then
    begin
      Passo(0, epFalhou);
      raise Exception.Create(Tx('O pacote ') + AVersao + Tx(' n\u00e3o est\u00e1 mais em ') + AGeral.PastaPacotes
        + Tx('. A produ\u00e7\u00e3o recebe o MESMO pacote que passou pela homologa\u00e7\u00e3o: monte uma vers\u00e3o nova e passe pela homologa\u00e7\u00e3o.'));
    end;
    Passo(0, epOk);
    Base := 1;
  end;

  Ssh := TSsh.Create(ACfg, AGeral.PastaPutty, ASenha);
  try
    Passo(Base, epRodando);
    try
      EnviarPacote(Ssh, PastaPacote, AVersao, AOnLinha, ACancelado);
    except
      Passo(Base, epFalhou);
      raise;
    end;
    Passo(Base, epOk);

    Passo(Base + 1, epRodando);
    Cod := Ssh.Executar(ACfg.PastaRemota + '/aplicar.sh ' + AVersao, AOnLinha, ACancelado);
    if Cod <> 0 then
    begin
      Passo(Base + 1, epFalhou);
      Exigir(Cod, ACancelado, 'A VPS n\u00e3o aplicou a vers\u00e3o (veja o log; se voltou sozinha, a anterior segue no ar)');
    end;
    Passo(Base + 1, epOk);
    RegistrarDeploy(AAmb, AVersao);
  finally
    Ssh.Free;
  end;

  Passo(Base + 2, epRodando);
  if ConferirHttps(ACfg.Dominio, ACfg.Host, Resumo) then
    Passo(Base + 2, epOk)
  else
  begin
    Passo(Base + 2, epAviso);
    Resumo := Tx('AVISO: ') + Resumo + Tx(' (normal antes de configurar o nginx e o certificado)');
  end;
  Avisar(AOnLinha, Resumo);
end;

procedure EnviarPacote(ASsh: TSsh; const APastaPacote, AVersao: string; const AOnLinha: TLinhaProc;
  const ACancelado: TFunc<Boolean>);
var
  Dir, ShaLocal, ShaRemoto, Pacote: string;
  Manifesto: TStringList;
begin
  if not VersaoValida(AVersao) then raise Exception.Create(Tx('Vers\u00e3o inv\u00e1lida'));
  Dir := ASsh.Cfg.PastaRemota;
  Pacote := TPath.Combine(APastaPacote, 'tramo-' + AVersao + '.tar.gz');
  if not TFile.Exists(Pacote) then raise Exception.Create(Tx('Pacote n\u00e3o encontrado: ') + Pacote);
  Manifesto := TStringList.Create;
  try
    Manifesto.LoadFromFile(TPath.Combine(APastaPacote, 'MANIFESTO.txt'), TEncoding.UTF8);
    ShaLocal := Manifesto.Values['sha256'];
  finally
    Manifesto.Free;
  end;
  if Length(ShaLocal) <> 64 then raise Exception.Create('MANIFESTO.txt sem sha256');

  Exigir(ASsh.Executar('test -f ' + Dir + '/.env || { echo ' + QuotedStr('falta o .env: crie-o antes (assistente, passo .env)') + '; exit 3; }; '
    + 'mkdir -p ' + Dir + '/pacotes && rm -rf ' + Dir + '/_novo && mkdir ' + Dir + '/_novo', AOnLinha, ACancelado), ACancelado, 'O servidor recusou');
  Avisar(AOnLinha, 'enviando os arquivos do servidor...');
  Exigir(ASsh.Enviar(TPath.Combine(APastaPacote, 'servidor'), Dir + '/_novo', True, AOnLinha, ACancelado), ACancelado,
    'Falha ao enviar os arquivos do servidor');
  { O pscp -r copia a pasta "servidor" para dentro de _novo }
  Exigir(ASsh.Executar('cp -r ' + Dir + '/_novo/servidor/. ' + Dir + '/ && rm -rf ' + Dir + '/_novo && chmod 750 ' + Dir + '/*.sh',
    AOnLinha, ACancelado), ACancelado, 'Falha ao instalar os arquivos do servidor');
  Avisar(AOnLinha, 'enviando o pacote das imagens (pode demorar)...');
  Exigir(ASsh.Enviar(Pacote, Dir + '/pacotes/tramo-' + AVersao + '.tar.gz', False, AOnLinha, ACancelado), ACancelado,
    'Falha ao enviar o pacote');
  ASsh.Capturar('sha256sum ' + Dir + '/pacotes/tramo-' + AVersao + '.tar.gz', ShaRemoto);
  if not ShaRemoto.StartsWith(ShaLocal) then
    raise Exception.Create(Tx('O pacote chegou diferente no servidor (sha256 n\u00e3o confere). Envie de novo.'));
  Avisar(AOnLinha, 'sha256 confere: ' + ShaLocal);
end;

end.
