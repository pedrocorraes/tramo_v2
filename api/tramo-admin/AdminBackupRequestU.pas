unit AdminBackupRequestU;

// Pedidos do painel ao servidor (migration 037): testar a conexao com um destino de backup e copiar um tipo de dado agora.
// Esta API nao tem acesso ao Docker nem ao disco do servidor, de proposito. Ela grava o pedido no banco e toca uma
// "campainha" (um arquivo vazio na pasta que divide com o servidor); o pedidos.sh ve a campainha, busca o pedido
// (--backup-request, unico lugar em que o segredo sai decifrado), executa e devolve o resultado (--backup-request-done).

interface

uses
  System.JSON,
  Fwk.Database;

type
  { O destino como chegou da tela, ja conferido. Secret e a senha que vale: a digitada ou, vazia na edicao, a guardada. }
  TBackupTarget = record
    Name, TypeName, Host, Username, Folder, Bucket, KeyId, Secret: string;
    { ftps: o certificado que a pessoa confirmou (migration 039); vazio = so certificado reconhecido }
    CertPin: string;
    Port: Int64;
    SecretTyped: Boolean;
  end;

{ O servidor atende pedidos? Falso sem a pasta da campainha: fora do servidor, ou numa publicacao antiga. }
function BackupHostReady: Boolean;

{ Registra o teste do destino e devolve o id do pedido (em json). 503 BACKUP-HOST-OFF. }
function RequestBackupTest(const ATarget: TBackupTarget; const AUser, AIp: string): string;

{ Registra a copia de um tipo agora. 422 VAL-BACKUP, 409 BACKUP-BUSY, 503 BACKUP-HOST-OFF. }
procedure RequestBackupRun(const AItem, AUser, AIp: string);

{ Situacao de um pedido: id, kind, item, status (pending, running, ok, failed), message, requested_at, started_at, finished_at e,
  no teste que parou no certificado, certificate (pin, sha256, name, until).
  404 BACKUP-REQUEST-NOT-FOUND. }
function BackupRequestJson(const AId: Int64): string;

{ SELECT que devolve, em json, o ultimo pedido de copia do tipo da linha "i" (nulo se nenhum nas ultimas 24 horas). }
function LastRunRequestSql: string;

{ Fecha os pedidos que o servidor nao atendeu, ou que ficaram pela metade. }
procedure ExpireBackupRequests;

{ 422 BACKUP-TEST-REQUIRED se este mesmo destino, com a mesma senha, nao passou no teste nos ultimos 30 minutos. }
procedure RequireBackupTested(const ATarget: TBackupTarget);

{ --backup-request: o proximo pedido, em linhas "REQ chave=valor", ja marcado como em andamento. Vazio se nao ha. }
function NextBackupRequestLines: TArray<string>;

{ --backup-request-done: o resultado, em linhas chave=valor (id, status, message e, se houver, cert_pin, cert_sha256,
  cert_name e cert_until). }
procedure FinishBackupRequest(const ALines: TArray<string>);

implementation

uses
  System.SysUtils,
  System.IOUtils,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminUtilU;

const
  TEST_VALID = '30 minutes';

function RequestsDir: string;
begin
  Result := Trim(GCfg.GetString('backup.requests_dir', ''));
end;

function BackupHostReady: Boolean;
begin
  Result := (RequestsDir <> '') and TDirectory.Exists(RequestsDir);
end;

procedure RequireHost;
begin
  if not BackupHostReady then
    raise EAdminHttp.Create(503, 'BACKUP-HOST-OFF', Pt('O servidor ainda n'#$00E3'o tem o programa que atende este pedido. ' +
      'Ele entra na pr'#$00F3'xima publica'#$00E7#$00E3'o do sistema.'));
end;

{ A campainha so avisa que ha pedido: nada do pedido vai no arquivo. }
procedure RingBell(const AId: string);
begin
  try
    TFile.WriteAllText(TPath.Combine(RequestsDir, 'pedido-' + AId), '');
  except
    on E: Exception do
    begin
      GLog.Error('campainha dos pedidos: ' + E.Message);
      GDb.Execute('UPDATE backup_requests SET status = ''failed'', finished_at = now(), secret_enc = NULL, message = :m ' +
        'WHERE id = CAST(:i AS bigint)', [PTxt('m', Pt('N'#$00E3'o consegui avisar o servidor.')), PTxt('i', AId)]);
      raise EAdminHttp.Create(503, 'BACKUP-HOST-OFF', Pt('N'#$00E3'o consegui avisar o servidor. Publique o sistema de novo.'));
    end;
  end;
end;

procedure ExpireBackupRequests;
begin
  GDb.Execute('UPDATE backup_requests SET status = ''failed'', finished_at = now(), secret_enc = NULL, ' +
    'message = CASE WHEN status = ''pending'' THEN :p ELSE :r END WHERE ' +
    '(status = ''pending'' AND requested_at < now() - interval ''3 minutes'') OR ' +
    '(status = ''running'' AND started_at < now() - CASE kind WHEN ''test'' THEN interval ''5 minutes'' ELSE interval ''6 hours'' END)',
    [PTxt('p', Pt('O servidor n'#$00E3'o atendeu o pedido. Tente de novo em um minuto.')),
     PTxt('r', Pt('O servidor come'#$00E7'ou, mas n'#$00E3'o informou o resultado.'))]);
  GDb.Execute('DELETE FROM backup_requests WHERE requested_at < now() - interval ''30 days''', nil);
end;

function TargetText(const ATarget: TBackupTarget): string;
var
  LArray: TJSONArray;
begin
  LArray := TJSONArray.Create;
  try
    LArray.Add(ATarget.TypeName);
    LArray.Add(ATarget.Host);
    LArray.Add(ATarget.Port);
    LArray.Add(ATarget.Username);
    LArray.Add(ATarget.Folder);
    LArray.Add(ATarget.Bucket);
    LArray.Add(ATarget.KeyId);
    LArray.Add(ATarget.Secret);
    LArray.Add(ATarget.CertPin);
    Result := LArray.ToJSON;
  finally
    LArray.Free;
  end;
end;

function Fingerprint(const ATarget: TBackupTarget): string;
begin
  Result := QueryScalar('SELECT encode(hmac(CAST(:t AS text), CAST(:k AS text), ''sha256''), ''hex'')',
    [PTxt('t', TargetText(ATarget)), PTxt('k', IntegrationSecretKey)]);
end;

function RequestBackupTest(const ATarget: TBackupTarget; const AUser, AIp: string): string;
var
  LId, LMark: string;
begin
  RequireHost;
  ExpireBackupRequests;
  LMark := Fingerprint(ATarget);
  LId := '';
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      LId := QueryScalar('INSERT INTO backup_requests (kind, type, host, port, username, folder, bucket, key_id, cert_pin, secret_enc, ' +
        'fingerprint, requested_by) VALUES (''test'', :t, :h, CAST(:p AS integer), :us, :f, :b, :k, :cp, ' +
        'pgp_sym_encrypt(CAST(:s AS text), CAST(:kk AS text)), :fp, :u) RETURNING CAST(id AS text)',
        [PTxt('t', ATarget.TypeName), PTxt('h', ATarget.Host), PNum('p', ATarget.Port), PTxt('us', ATarget.Username),
         PTxt('f', ATarget.Folder), PTxt('b', ATarget.Bucket), PTxt('k', ATarget.KeyId), PTxt('cp', ATarget.CertPin), PTxt('s', ATarget.Secret),
         PTxt('kk', IntegrationSecretKey), PTxt('fp', LMark), PTxt('u', AUser)], ATx);
      AuditAdd(ATx, AUser, 'backup.destination.test', 'backup_destinations', '', AIp, '{"name":' + JsonQuote(ATarget.Name) +
        ',"type":' + JsonQuote(ATarget.TypeName) + '}');
    end);
  RingBell(LId);
  Result := '{"id":' + LId + '}';
end;

procedure RequestBackupRun(const AItem, AUser, AIp: string);
var
  LId: string;
begin
  if (AItem <> 'database') and (AItem <> 'files') and (AItem <> 'redis') then
    raise EAdminHttp.Create(422, 'VAL-BACKUP', Pt('Tipo de dado desconhecido: use database, files ou redis.'));
  RequireHost;
  ExpireBackupRequests;
  LId := '';
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      LId := QueryScalar('INSERT INTO backup_requests (kind, item, requested_by) VALUES (''run'', :i, :u) ' +
        'ON CONFLICT (item) WHERE kind = ''run'' AND status IN (''pending'', ''running'') DO NOTHING ' +
        'RETURNING CAST(id AS text)', [PTxt('i', AItem), PTxt('u', AUser)], ATx);
      if LId = '' then
        raise EAdminHttp.Create(409, 'BACKUP-BUSY', Pt('Esta c'#$00F3'pia j'#$00E1' est'#$00E1' em andamento.'));
      AuditAdd(ATx, AUser, 'backup.run', 'backup_items', AItem, AIp, '{}');
    end);
  RingBell(LId);
end;

function RequestObject(const AAlias: string): string;
begin
  Result := Format('json_build_object(''id'', %0:s.id, ''kind'', %0:s.kind, ''item'', %0:s.item, ''status'', %0:s.status, ' +
    '''message'', %0:s.message, ''requested_by'', %0:s.requested_by, ''requested_at'', ', [AAlias]) + SqlIso(AAlias + '.requested_at') +
    ', ''started_at'', ' + SqlIso(AAlias + '.started_at') + ', ''finished_at'', ' + SqlIso(AAlias + '.finished_at') + ', ''certificate'', ' + AAlias + '.found_cert)';
end;

function LastRunRequestSql: string;
begin
  Result := '(SELECT ' + RequestObject('q') + ' FROM backup_requests q WHERE q.kind = ''run'' AND q.item = i.item ' +
    'AND q.requested_at > now() - interval ''24 hours'' ORDER BY q.id DESC LIMIT 1)';
end;

function BackupRequestJson(const AId: Int64): string;
begin
  ExpireBackupRequests;
  Result := QueryScalar('SELECT CAST(' + RequestObject('q') + ' AS text) FROM backup_requests q WHERE q.id = CAST(:i AS bigint)',
    [PNum('i', AId)]);
  if Result = '' then
    raise EAdminHttp.Create(404, 'BACKUP-REQUEST-NOT-FOUND', Pt('Esse pedido n'#$00E3'o existe.'));
end;

procedure RequireBackupTested(const ATarget: TBackupTarget);
begin
  if QueryScalar('SELECT ''1'' FROM backup_requests WHERE kind = ''test'' AND status = ''ok'' AND fingerprint = :f ' +
    'AND finished_at > now() - interval ''' + TEST_VALID + ''' LIMIT 1', [PTxt('f', Fingerprint(ATarget))]) = '' then
    raise EAdminHttp.Create(422, 'BACKUP-TEST-REQUIRED', Pt('Teste a conex'#$00E3'o antes de gravar. O teste vale por 30 minutos, ' +
      'para os mesmos dados que est'#$00E3'o na tela.'));
end;

function NextBackupRequestLines: TArray<string>;
var
  LLines: TArray<string>;

  procedure Add(const AKey, AValue: string);
  begin
    LLines := LLines + ['REQ ' + AKey + '=' + AValue];
  end;

var
  LId, LSecret: string;
  LRows: TFwkRowSet;
  LRow: TFwkRow;
begin
  LLines := nil;
  ExpireBackupRequests;
  LId := QueryScalar('UPDATE backup_requests SET status = ''running'', started_at = now() WHERE id = (SELECT id FROM backup_requests ' +
    'WHERE status = ''pending'' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING CAST(id AS text)', nil);
  if LId = '' then
    Exit(nil);
  LRows := GDb.Query('SELECT kind, item, type, host, port, username, folder, bucket, key_id, cert_pin FROM backup_requests ' +
    'WHERE id = CAST(:i AS bigint)', [PTxt('i', LId)]);
  try
    for LRow in LRows do
    begin
      Add('id', LId);
      Add('kind', VarText(LRow['kind']));
      Add('item', VarText(LRow['item']));
      if VarText(LRow['kind']) <> 'test' then
        Continue;
      LSecret := QueryScalar('SELECT pgp_sym_decrypt(secret_enc, CAST(:k AS text)) FROM backup_requests WHERE id = CAST(:i AS bigint)',
        [PTxt('k', IntegrationSecretKey), PTxt('i', LId)]);
      Add('type', VarText(LRow['type']));
      Add('host', VarText(LRow['host']));
      Add('port', VarText(LRow['port']));
      Add('username', VarText(LRow['username']));
      Add('folder', VarText(LRow['folder']));
      Add('bucket', VarText(LRow['bucket']));
      Add('key_id', VarText(LRow['key_id']));
      Add('cert_pin', VarText(LRow['cert_pin']));
      Add('secret', LSecret);
    end;
  finally
    LRows.Free;
  end;
  Result := LLines;
end;

procedure FinishBackupRequest(const ALines: TArray<string>);
var
  LLine, LKey, LId, LStatus, LMessage, LPin, LSha, LName, LUntil, LCert: string;
  P: Integer;
begin
  LId := '';
  LStatus := 'failed';
  LMessage := '';
  LPin := '';
  LSha := '';
  LName := '';
  LUntil := '';
  for LLine in ALines do
  begin
    P := Pos('=', LLine);
    if P = 0 then
      Continue;
    LKey := Copy(LLine, 1, P - 1);
    if LKey = 'id' then
      LId := Trim(Copy(LLine, P + 1, 20))
    else if (LKey = 'status') and (Trim(Copy(LLine, P + 1, 10)) = 'ok') then
      LStatus := 'ok'
    else if LKey = 'message' then
      LMessage := Trim(Copy(LLine, P + 1, 500))
    else if LKey = 'cert_pin' then
      LPin := Trim(Copy(LLine, P + 1, 60))
    else if LKey = 'cert_sha256' then
      LSha := Trim(Copy(LLine, P + 1, 100))
    else if LKey = 'cert_name' then
      LName := Trim(Copy(LLine, P + 1, 200))
    else if LKey = 'cert_until' then
      LUntil := Trim(Copy(LLine, P + 1, 10));
  end;
  if StrToInt64Def(LId, 0) <= 0 then
    Exit;
  LCert := '';
  if Length(LPin) = 44 then
    LCert := '{"pin":' + JsonQuote(LPin) + ',"sha256":' + JsonQuote(LSha) + ',"name":' + JsonQuote(LName) +
      ',"until":' + JsonQuote(LUntil) + '}';
  { Na copia, quem sabe o resultado e a execucao que o backup.sh informou (o script termina sem erro mesmo quando o envio
    falha, para nao parar uma publicacao). Sem execucao informada, a copia parou antes do fim. }
  GDb.Execute('UPDATE backup_requests q SET finished_at = now(), secret_enc = NULL, ' +
    'found_cert = CAST(NULLIF(:c, '''') AS jsonb), ' +
    'status = CASE WHEN q.kind = ''test'' THEN :s WHEN r.status IN (''ok'', ''local'') THEN ''ok'' ELSE ''failed'' END, ' +
    'message = CASE WHEN q.kind = ''test'' THEN :m ELSE COALESCE(r.error, NULLIF(:m2, ''''), :n) END ' +
    'FROM backup_requests b LEFT JOIN LATERAL (SELECT x.status, x.error FROM backup_runs x WHERE b.kind = ''run'' ' +
    'AND x.item = b.item AND x.started_at >= date_trunc(''second'', b.started_at) ORDER BY x.id DESC LIMIT 1) r ON true ' +
    'WHERE b.id = q.id AND q.id = CAST(:i AS bigint) AND q.status = ''running''',
    [PTxt('c', LCert), PTxt('s', LStatus), PTxt('m', LMessage), PTxt('m2', LMessage),
     PTxt('n', Pt('A c'#$00F3'pia parou antes de terminar. Veja backups/cron.log no servidor.')), PTxt('i', LId)]);
end;

end.
