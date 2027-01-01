unit AdminBackupU;

// Backup por tipo de dado (banco, arquivos, Redis; migrations 018 e 019): cada tipo tem a sua regra (ligado, frequencia,
// destino, retencao) e os destinos sao cadastrados a parte. O backup.sh, no servidor, pede a configuracao
// (--backup-config, unico lugar em que o segredo sai decifrado) e informa o resultado de cada tipo (--backup-report).
// Sem a senha da copia no servidor nada sai dele.

interface

uses
  System.SysUtils,
  System.JSON;

{ Regras por tipo, destinos (sem o segredo), ultimas execucoes e situacao, para a pagina do painel. }
function BackupPageJson: string;

{ Grava as regras por tipo (items) e o e-mail de aviso. 422 VAL-BACKUP. }
procedure SaveBackupRules(const ABody: TJSONObject; const AUser, AIp: string);

{ Cria (AId = 0) ou altera um destino. So grava o que passou no teste de conexao (ou se so o nome mudou).
  422 VAL-BACKUP e BACKUP-TEST-REQUIRED, 404 BACKUP-DESTINATION-NOT-FOUND. }
procedure SaveBackupDestination(const AId: Int64; const ABody: TJSONObject; const AUser, AIp: string);

{ Pede ao servidor que teste o destino como esta na tela (id, se for a edicao de um ja gravado). Devolve o id do pedido. }
function RequestDestinationTest(const ABody: TJSONObject; const AUser, AIp: string): string;

{ Apaga um destino que nenhum tipo usa. }
procedure DeleteBackupDestination(const AId: Int64; const AUser, AIp: string);

{ Linhas "CFG chave=valor" para o backup.sh. Contem o segredo: so pela linha de comando, nunca por HTTP. }
function BackupConfigLines: TArray<string>;

{ Registra o resultado informado pelo backup.sh (linhas chave=valor) e avisa por e-mail quando falhou. }
procedure RegisterBackupRun(const ALines: TArray<string>);

implementation

uses
  System.DateUtils,
  System.RegularExpressions,
  Fwk.Database,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminEmailU,
  AdminProviderU,
  AdminBackupRequestU,
  AdminStorageU,
  AdminUtilU;

procedure Fail(const AMessage: string);
begin
  raise EAdminHttp.Create(422, 'VAL-BACKUP', AMessage);
end;

{ Sem quebra de linha nem outro controle: o valor vai para o script e para o rclone, uma linha cada. }
procedure CheckPlain(const AValue, ALabel: string; const AMax: Integer);
var
  C: Char;
begin
  if Length(AValue) > AMax then
    Fail(Format(Pt('%s: no m'#$00E1'ximo %d caracteres.'), [ALabel, AMax]));
  for C in AValue do
    if C < ' ' then
      Fail(ALabel + Pt(': o texto tem um caractere que n'#$00E3'o vale (quebra de linha ou tabula'#$00E7#$00E3'o).'));
end;

function ItemLabel(const AItem: string): string;
begin
  if AItem = 'database' then
    Result := 'Banco de dados'
  else if AItem = 'files' then
    Result := 'Arquivos dos clientes'
  else if AItem = 'redis' then
    Result := 'Redis'
  else
    Result := 'Backup';
end;

function BackupPageJson: string;
var
  LItems, LDestinations, LRuns, LProtected, LEmail: string;
  LRun: string;
begin
  ExpireBackupRequests;
  LRun := 'json_build_object(''id'', r.id, ''item'', r.item, ''started_at'', ' + SqlIso('r.started_at') +
    ', ''status'', r.status, ''file_name'', r.file_name, ''size_bytes'', r.size_bytes, ''sent'', r.sent, ' +
    '''protected'', r.protected, ''error'', r.error)';
  LItems := QueryJsonRows('SELECT CAST(json_build_object(''item'', i.item, ''enabled'', i.enabled, ' +
    '''destination_id'', i.destination_id, ''frequency'', i.frequency, ''keep_local_days'', i.keep_local_days, ' +
    '''keep_remote_days'', i.keep_remote_days, ' +
    '''request'', ' + LastRunRequestSql + ', ' +
    '''last_run'', (SELECT ' + LRun + ' FROM backup_runs r WHERE r.item = i.item ORDER BY r.started_at DESC, r.id DESC LIMIT 1), ' +
    '''last_ok_at'', (SELECT ' + SqlIso('max(r.started_at)') + ' FROM backup_runs r WHERE r.item = i.item AND r.status <> ''failed'')' +
    ') AS text) AS j FROM backup_items i ORDER BY CASE i.item WHEN ''database'' THEN 1 WHEN ''files'' THEN 2 ELSE 3 END', nil);
  LDestinations := QueryJsonRows('SELECT CAST(json_build_object(''id'', d.id, ''name'', d.name, ''type'', d.type, ' +
    '''host'', d.host, ''port'', d.port, ''username'', d.username, ''folder'', d.folder, ''bucket'', d.bucket, ' +
    '''key_id'', d.key_id, ''cert_pin'', d.cert_pin, ''updated_at'', ' + SqlIso('d.updated_at') + ', ''updated_by'', d.updated_by) AS text) AS j ' +
    'FROM backup_destinations d ORDER BY lower(d.name)', nil);
  LRuns := QueryJsonRows('SELECT CAST(' + LRun + ' AS text) AS j FROM backup_runs r ORDER BY r.started_at DESC, r.id DESC LIMIT 200', nil);
  LProtected := QueryScalar('SELECT CASE WHEN protected THEN ''true'' ELSE ''false'' END FROM backup_runs ' +
    'ORDER BY started_at DESC, id DESC LIMIT 1', nil);
  if LProtected = '' then
    LProtected := 'null';
  LEmail := QueryScalar('SELECT alert_email FROM backup_settings WHERE id = 1', nil);
  Result := '{"items":' + LItems + ',"destinations":' + LDestinations + ',"runs":' + LRuns +
    ',"alert_email":' + JsonQuote(LEmail) + ',"password_on_server":' + LProtected +
    ',"host_ready":' + LowerCase(BoolToStr(BackupHostReady, True)) +
    ',"email_real":' + LowerCase(BoolToStr(EmailReady, True)) + '}';
end;

function ReadInt(const ABody: TJSONObject; const AName, ALabel: string; const AMin, AMax, ADefault: Int64): Int64;
begin
  Result := ADefault;
  if not JHas(ABody, AName) or JIsNull(JVal(ABody, AName)) then
    Exit;
  if not JIntOf(JVal(ABody, AName), Result) or (Result < AMin) or (Result > AMax) then
    Fail(Format(Pt('%s: informe um n'#$00FA'mero de %d a %d.'), [ALabel, AMin, AMax]));
end;

procedure SaveBackupRules(const ABody: TJSONObject; const AUser, AIp: string);
var
  LEmail: string;
  LItems: TJSONValue;
begin
  LEmail := Trim(JStr(ABody, 'alert_email'));
  if (LEmail <> '') and not IsValidEmail(LEmail) then
    Fail(Pt('O e-mail de aviso n'#$00E3'o parece um e-mail.'));
  LItems := JVal(ABody, 'items');
  if not (LItems is TJSONArray) then
    Fail(Pt('Informe as regras de cada tipo (items).'));

  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LValue: TJSONValue;
      LObj: TJSONObject;
      LItem, LFrequency, LDestination, LEnabled: string;
      LDestId, LLocal, LRemote, LMin: Int64;
    begin
      for LValue in TJSONArray(LItems) do
      begin
        if not (LValue is TJSONObject) then
          Fail(Pt('Regra em formato inesperado.'));
        LObj := TJSONObject(LValue);
        LItem := JStr(LObj, 'item');
        if (LItem <> 'database') and (LItem <> 'files') and (LItem <> 'redis') then
          Fail(Pt('Tipo de dado desconhecido: use database, files ou redis.'));
        if not (JVal(LObj, 'enabled') is TJSONBool) then
          Fail(ItemLabel(LItem) + Pt(': informe se o backup est'#$00E1' ligado.'));
        LEnabled := LowerCase(BoolToStr(TJSONBool(JVal(LObj, 'enabled')).AsBoolean, True));
        LFrequency := JStr(LObj, 'frequency', 'daily');
        LMin := 1;
        if LFrequency = 'weekly' then
          LMin := 8
        else if LFrequency = 'monthly' then
          LMin := 32
        else if LFrequency <> 'daily' then
          Fail(ItemLabel(LItem) + Pt(': a frequ'#$00EA'ncia '#$00E9' di'#$00E1'ria, semanal ou mensal.'));
        LLocal := ReadInt(LObj, 'keep_local_days', ItemLabel(LItem) + Pt(', dias no servidor'), 1, 365, 14);
        LRemote := ReadInt(LObj, 'keep_remote_days', ItemLabel(LItem) + Pt(', dias no destino'), 1, 3650, 30);
        LDestId := ReadInt(LObj, 'destination_id', ItemLabel(LItem) + ', destino', 1, High(Integer), 0);
        LDestination := '';
        if LDestId > 0 then
        begin
          LDestination := IntToStr(LDestId);
          if QueryScalar('SELECT CAST(id AS text) FROM backup_destinations WHERE id = CAST(:i AS bigint)',
            [PNum('i', LDestId)], ATx) = '' then
            Fail(ItemLabel(LItem) + Pt(': o destino escolhido n'#$00E3'o existe mais.'));
        end;
        { guardar menos tempo que o intervalo apagaria a unica copia antes de existir a seguinte }
        if (LEnabled = 'true') and ((LLocal < LMin) or ((LDestId > 0) and (LRemote < LMin))) then
          Fail(Format(Pt('%s: com essa frequ'#$00EA'ncia, guarde por pelo menos %d dias.'), [ItemLabel(LItem), LMin]));
        GDb.Execute('UPDATE backup_items SET enabled = CAST(:e AS boolean), frequency = :f, ' +
          'destination_id = CAST(NULLIF(:d, '''') AS bigint), keep_local_days = CAST(:kl AS integer), ' +
          'keep_remote_days = CAST(:kr AS integer) WHERE item = :i',
          [PTxt('e', LEnabled), PTxt('f', LFrequency), PTxt('d', LDestination), PNum('kl', LLocal), PNum('kr', LRemote),
           PTxt('i', LItem)], ATx);
      end;
      GDb.Execute('UPDATE backup_settings SET alert_email = :e, updated_at = now(), updated_by = :u WHERE id = 1',
        [PTxt('e', LEmail), PTxt('u', AUser)], ATx);
      AuditAdd(ATx, AUser, 'backup.rules', 'backup_items', '', AIp, LItems.ToJSON.Insert(0, '{"items":') + '}');
    end);
end;

procedure RequireDestination(const AId: Int64);
begin
  if QueryScalar('SELECT CAST(id AS text) FROM backup_destinations WHERE id = CAST(:i AS bigint)', [PNum('i', AId)]) = '' then
    raise EAdminHttp.Create(404, 'BACKUP-DESTINATION-NOT-FOUND', Pt('Esse destino n'#$00E3'o existe.'));
end;

{ A senha guardada, decifrada; vazia se a chave do servidor mudou e ela nao abre mais. }
function StoredSecret(const AId: Int64): string;
begin
  try
    Result := QueryScalar('SELECT pgp_sym_decrypt(secret_enc, CAST(:k AS text)) FROM backup_destinations ' +
      'WHERE id = CAST(:i AS bigint)', [PTxt('k', IntegrationSecretKey), PNum('i', AId)]);
  except
    Result := '';
  end;
end;

{ Confere o destino que veio da tela. Serve ao teste e a gravacao, entao o que passa num passa no outro. }
function ReadTarget(const AId: Int64; const ABody: TJSONObject): TBackupTarget;
var
  LStoredType: string;
begin
  if AId > 0 then
    RequireDestination(AId);
  Result.Name := Trim(JStr(ABody, 'name'));
  Result.TypeName := LowerCase(Trim(JStr(ABody, 'type')));
  Result.Host := Trim(JStr(ABody, 'host'));
  Result.Username := Trim(JStr(ABody, 'username'));
  Result.Folder := Trim(JStr(ABody, 'folder')).Replace('\', '/');
  Result.Bucket := Trim(JStr(ABody, 'bucket'));
  Result.KeyId := Trim(JStr(ABody, 'key_id'));
  Result.Secret := JStr(ABody, 'secret');
  Result.SecretTyped := Result.Secret <> '';
  Result.CertPin := '';
  Result.Port := ReadInt(ABody, 'port', 'Porta', 0, 65535, 0);
  if (Result.TypeName <> 'sftp') and (Result.TypeName <> 'ftps') and (Result.TypeName <> 'b2') then
    Fail(Pt('Escolha o tipo: SFTP, FTPS ou Backblaze B2.'));

  CheckPlain(Result.Name, 'Nome', 60);
  CheckPlain(Result.Host, Pt('Endere'#$00E7'o'), 200);
  CheckPlain(Result.Username, Pt('Usu'#$00E1'rio'), 120);
  CheckPlain(Result.Folder, 'Pasta', 300);
  CheckPlain(Result.Bucket, 'Bucket', 100);
  CheckPlain(Result.KeyId, 'Key ID', 120);
  CheckPlain(Result.Secret, Pt('Senha ou chave'), 300);
  if Pos('public_html', LowerCase(Result.Folder)) > 0 then
    Fail(Pt('A pasta n'#$00E3'o pode ficar dentro de public_html: o que est'#$00E1' l'#$00E1' pode ser baixado pela internet.'));
  if Pos('/../', '/' + Result.Folder + '/') > 0 then
    Fail(Pt('A pasta n'#$00E3'o pode usar "..".'));
  if Result.TypeName <> 'b2' then
  begin
    if (Result.Host = '') or (Result.Username = '') or (Result.Folder = '') then
      Fail(Pt('Informe o endere'#$00E7'o, o usu'#$00E1'rio e a pasta.'));
    if (Pos(' ', Result.Host) > 0) or (Pos('/', Result.Host) > 0) then
      Fail(Pt('No endere'#$00E7'o v'#$00E1' s'#$00F3' o nome do servidor, sem "ftp://" nem pasta.'));
    { um endereco comecado por "-" seria lido como opcao pelo ssh-keyscan }
    if Result.Host.StartsWith('-') then
      Fail(Pt('O endere'#$00E7'o do servidor n'#$00E3'o vale.'));
    { SFTP e FTP sao protocolos diferentes: na porta do outro, a conexao so ficaria esperando }
    if (Result.TypeName = 'sftp') and (Result.Port = 21) then
      Fail(Pt('A porta 21 '#$00E9' de FTP, e n'#$00E3'o de SFTP. Escolha o tipo FTP com TLS (FTPS).'));
    if (Result.TypeName = 'ftps') and ((Result.Port = 22) or (Result.Port = 65002)) then
      Fail(Pt('Essa porta '#$00E9' de SFTP, e n'#$00E3'o de FTP. Escolha o tipo SFTP.'));
    if Result.TypeName = 'ftps' then
      Result.CertPin := Trim(JStr(ABody, 'cert_pin'));
    if (Result.CertPin <> '') and not TRegEx.IsMatch(Result.CertPin, '^[A-Za-z0-9+/]{43}=$') then
      Fail(Pt('O certificado confirmado n'#$00E3'o vale. Teste a conex'#$00E3'o de novo.'));
    Result.Bucket := '';
    Result.KeyId := '';
  end
  else
  begin
    if (Result.Bucket = '') or (Result.KeyId = '') then
      Fail(Pt('Informe o bucket e o Key ID do Backblaze B2.'));
    Result.Host := '';
    Result.Username := '';
    Result.Port := 0;
  end;

  if IntegrationSecretKey = '' then
    Fail(Pt('O servidor n'#$00E3'o tem a chave que cifra os segredos (BLING_TOKEN_KEY no .env). Sem ela a senha n'#$00E3'o pode ser guardada.'));
  if Result.SecretTyped then
    Exit;
  LStoredType := '';
  if AId > 0 then
    LStoredType := QueryScalar('SELECT type FROM backup_destinations WHERE id = CAST(:i AS bigint)', [PNum('i', AId)]);
  { senha de um tipo de destino nao serve para outro }
  if Result.TypeName <> LStoredType then
    Fail(Pt('Informe a senha (ou a chave) deste destino.'));
  Result.Secret := StoredSecret(AId);
  if Result.Secret = '' then
    Fail(Pt('A senha guardada n'#$00E3'o abre mais: a chave do servidor mudou. Digite-a de novo.'));
end;

function RequestDestinationTest(const ABody: TJSONObject; const AUser, AIp: string): string;
begin
  Result := RequestBackupTest(ReadTarget(ReadInt(ABody, 'id', 'Destino', 1, High(Integer), 0), ABody), AUser, AIp);
end;

{ So o nome mudou? Entao o destino continua o que ja foi testado. }
function SameTarget(const AId: Int64; const ATarget: TBackupTarget): Boolean;
begin
  Result := (AId > 0) and not ATarget.SecretTyped and (QueryScalar('SELECT ''1'' FROM backup_destinations WHERE id = CAST(:i AS bigint) ' +
    'AND type = :t AND host = :h AND port = CAST(:p AS integer) AND username = :us AND folder = :f AND bucket = :b AND key_id = :k ' +
    'AND cert_pin = :cp',
    [PNum('i', AId), PTxt('t', ATarget.TypeName), PTxt('h', ATarget.Host), PNum('p', ATarget.Port), PTxt('us', ATarget.Username),
     PTxt('f', ATarget.Folder), PTxt('b', ATarget.Bucket), PTxt('k', ATarget.KeyId), PTxt('cp', ATarget.CertPin)]) = '1');
end;

procedure SaveBackupDestination(const AId: Int64; const ABody: TJSONObject; const AUser, AIp: string);
var
  LTarget: TBackupTarget;
  LKey: string;
begin
  LTarget := ReadTarget(AId, ABody);
  if LTarget.Name = '' then
    Fail(Pt('D'#$00EA' um nome ao destino.'));
  if QueryScalar('SELECT CAST(id AS text) FROM backup_destinations WHERE lower(name) = lower(:n) AND id <> CAST(:i AS bigint)',
    [PTxt('n', LTarget.Name), PNum('i', AId)]) <> '' then
    Fail(Pt('J'#$00E1' existe um destino com esse nome.'));
  if not SameTarget(AId, LTarget) then
    RequireBackupTested(LTarget);
  LKey := IntegrationSecretKey;

  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LId: string;
    begin
      if AId = 0 then
        LId := QueryScalar('INSERT INTO backup_destinations (name, type, host, port, username, folder, bucket, key_id, cert_pin, ' +
          'secret_enc, updated_by) VALUES (:n, :t, :h, CAST(:p AS integer), :us, :f, :b, :k, :cp, ' +
          'pgp_sym_encrypt(CAST(:s AS text), CAST(:kk AS text)), :u) RETURNING CAST(id AS text)',
          [PTxt('n', LTarget.Name), PTxt('t', LTarget.TypeName), PTxt('h', LTarget.Host), PNum('p', LTarget.Port), PTxt('us', LTarget.Username),
           PTxt('f', LTarget.Folder), PTxt('b', LTarget.Bucket), PTxt('k', LTarget.KeyId), PTxt('cp', LTarget.CertPin), PTxt('s', LTarget.Secret), PTxt('kk', LKey),
           PTxt('u', AUser)], ATx)
      else
      begin
        LId := IntToStr(AId);
        GDb.Execute('UPDATE backup_destinations SET name = :n, type = :t, host = :h, port = CAST(:p AS integer), ' +
          'username = :us, folder = :f, bucket = :b, key_id = :k, cert_pin = :cp, updated_at = now(), updated_by = :u ' +
          'WHERE id = CAST(:i AS bigint)',
          [PTxt('n', LTarget.Name), PTxt('t', LTarget.TypeName), PTxt('h', LTarget.Host), PNum('p', LTarget.Port), PTxt('us', LTarget.Username),
           PTxt('f', LTarget.Folder), PTxt('b', LTarget.Bucket), PTxt('k', LTarget.KeyId), PTxt('cp', LTarget.CertPin), PTxt('u', AUser), PNum('i', AId)], ATx);
        if LTarget.SecretTyped then
          GDb.Execute('UPDATE backup_destinations SET secret_enc = pgp_sym_encrypt(CAST(:s AS text), CAST(:kk AS text)) ' +
            'WHERE id = CAST(:i AS bigint)', [PTxt('s', LTarget.Secret), PTxt('kk', LKey), PNum('i', AId)], ATx);
      end;
      AuditAdd(ATx, AUser, 'backup.destination', 'backup_destinations', LId, AIp, '{"name":' + JsonQuote(LTarget.Name) +
        ',"type":' + JsonQuote(LTarget.TypeName) + ',"secret_changed":' + LowerCase(BoolToStr(LTarget.SecretTyped, True)) + ',"own_certificate":' + LowerCase(BoolToStr(LTarget.CertPin <> '', True)) + '}');
    end);
end;

procedure DeleteBackupDestination(const AId: Int64; const AUser, AIp: string);
var
  LUsing: string;
begin
  RequireDestination(AId);
  LUsing := QueryScalar('SELECT string_agg(item, '','') FROM backup_items WHERE destination_id = CAST(:i AS bigint)',
    [PNum('i', AId)]);
  if LUsing <> '' then
    Fail(Pt('Este destino est'#$00E1' em uso. Troque o destino de: ') +
      LUsing.Replace('database', ItemLabel('database')).Replace('files', ItemLabel('files')).Replace('redis', ItemLabel('redis'))
      .Replace(',', ', ') + '.');
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      GDb.Execute('DELETE FROM backup_destinations WHERE id = CAST(:i AS bigint)', [PNum('i', AId)], ATx);
      AuditAdd(ATx, AUser, 'backup.destination.delete', 'backup_destinations', IntToStr(AId), AIp, '{}');
    end);
end;

function BackupConfigLines: TArray<string>;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LSecret, LPrefix: string;
  LLines: TArray<string>;

  procedure Add(const AKey, AValue: string);
  begin
    LLines := LLines + ['CFG ' + AKey + '=' + AValue];
  end;

begin
  LLines := nil;
  Add('configured', '1');
  { "due": a frequencia pede uma copia agora. So conta o que deu certo, entao o que falhou e tentado no dia seguinte. }
  LRows := GDb.Query('SELECT i.item, CASE WHEN i.enabled THEN ''1'' ELSE ''0'' END AS enabled, ' +
    'CASE WHEN i.frequency = ''daily'' OR NOT EXISTS (SELECT 1 FROM backup_runs r WHERE r.item = i.item ' +
    'AND r.status <> ''failed'' AND r.started_at > now() - CASE i.frequency WHEN ''weekly'' THEN interval ''156 hours'' ' +
    'ELSE interval ''660 hours'' END) THEN ''1'' ELSE ''0'' END AS due, ' +
    'COALESCE(CAST(i.destination_id AS text), '''') AS destination, i.keep_local_days, i.keep_remote_days ' +
    'FROM backup_items i ORDER BY i.item', nil);
  try
    for LRow in LRows do
    begin
      LPrefix := 'item.' + VarText(LRow['item']) + '.';
      Add(LPrefix + 'enabled', VarText(LRow['enabled']));
      Add(LPrefix + 'due', VarText(LRow['due']));
      Add(LPrefix + 'destination', VarText(LRow['destination']));
      Add(LPrefix + 'keep_local_days', VarText(LRow['keep_local_days']));
      Add(LPrefix + 'keep_remote_days', VarText(LRow['keep_remote_days']));
    end;
  finally
    LRows.Free;
  end;
  LRows := GDb.Query('SELECT id, type, host, port, username, folder, bucket, key_id, cert_pin FROM backup_destinations ORDER BY id', nil);
  try
    for LRow in LRows do
    begin
      { vazia, o script avisa que falta a senha }
      LSecret := StoredSecret(Int64(LRow['id']));
      LPrefix := 'dest.' + VarText(LRow['id']) + '.';
      Add(LPrefix + 'type', VarText(LRow['type']));
      Add(LPrefix + 'host', VarText(LRow['host']));
      Add(LPrefix + 'port', VarText(LRow['port']));
      Add(LPrefix + 'username', VarText(LRow['username']));
      Add(LPrefix + 'folder', VarText(LRow['folder']));
      Add(LPrefix + 'bucket', VarText(LRow['bucket']));
      Add(LPrefix + 'key_id', VarText(LRow['key_id']));
      Add(LPrefix + 'cert_pin', VarText(LRow['cert_pin']));
      Add(LPrefix + 'secret', LSecret);
    end;
  finally
    LRows.Free;
  end;
  { arquivos no armazenamento externo: o backup.sh precisa busca-los la }
  Result := LLines + StorageBackupLines;
end;

{ O aviso sai daqui mesmo, e nao pela fila: com a cobranca desligada o agendador nao roda, e este aviso nao pode esperar.
  Fica registrado em email_outbox como enviado ou falho. }
procedure SendFailureAlert(const AStartedAt: TDateTime; const AReason: string);
var
  LTo, LSubject, LHtml, LError: string;
  LData: TJSONObject;
begin
  LTo := QueryScalar('SELECT alert_email FROM backup_settings WHERE id = 1', nil);
  if LTo = '' then
    Exit;
  LData := TJSONObject.Create;
  try
    LData.AddPair('when', FormatDateTime('yyyy-mm-dd hh:nn', AStartedAt));
    LData.AddPair('reason', AReason);
    if not RenderEmail('backup_failed', LData, 0, False, '', '', LSubject, LHtml) then
      Exit;
    LError := '';
    try
      Mailer.Send('backup_failed', LTo, LSubject, LHtml);
    except
      on E: Exception do
        LError := Copy(E.Message, 1, 300);
    end;
    GDb.Execute('INSERT INTO email_outbox (kind, to_email, data, status, attempts, last_error, created_at, sent_at, subject, html) ' +
      'VALUES (''backup_failed'', :t, CAST(:d AS jsonb), CASE WHEN :er = '''' THEN ''sent'' ELSE ''failed'' END, 1, :er2, now(), ' +
      'CASE WHEN :er3 = '''' THEN now() END, :s, :h)',
      [PTxt('t', LTo), PTxt('d', LData.ToJSON), PTxt('er', LError), PTxt('er2', LError), PTxt('er3', LError),
       PTxt('s', LSubject), PTxt('h', LHtml)]);
  finally
    LData.Free;
  end;
end;

procedure RegisterBackupRun(const ALines: TArray<string>);
var
  LLine, LKey, LValue, LFile, LError, LItem, LDest, LStatus: string;
  LStarted: TDateTime;
  LSize: Int64;
  LSent, LProtected, LFailed: Boolean;
  P: Integer;
begin
  LFile := '';
  LItem := '';
  LError := '';
  LSize := 0;
  LSent := False;
  LProtected := False;
  LFailed := True;
  LStarted := TTimeZone.Local.ToUniversalTime(Now);
  for LLine in ALines do
  begin
    P := Pos('=', LLine);
    if P = 0 then
      Continue;
    LKey := Copy(LLine, 1, P - 1);
    LValue := Trim(Copy(LLine, P + 1, MaxInt));
    if LKey = 'item' then
      LItem := LValue
    else if LKey = 'status' then
      LFailed := LValue <> 'ok'
    else if LKey = 'started_at' then
      TryISO8601ToDate(LValue, LStarted, True)
    else if LKey = 'file_name' then
      LFile := Copy(LValue, 1, 200)
    else if LKey = 'size_bytes' then
      LSize := StrToInt64Def(LValue, 0)
    else if LKey = 'sent' then
      LSent := LValue = '1'
    else if LKey = 'protected' then
      LProtected := LValue = '1'
    else if LKey = 'error' then
      LError := Copy(LValue, 1, 500);
  end;
  if (LItem <> 'database') and (LItem <> 'files') and (LItem <> 'redis') then
    LItem := '';
  LDest := QueryScalar('SELECT COALESCE(d.type, ''none'') FROM backup_items i LEFT JOIN backup_destinations d ' +
    'ON d.id = i.destination_id WHERE i.item = :i', [PTxt('i', LItem)]);
  if LDest = '' then
    LDest := 'none';
  { com destino escolhido, backup que nao saiu do servidor e falha }
  if LFailed or ((LDest <> 'none') and not LSent) then
    LStatus := 'failed'
  else if LSent then
    LStatus := 'ok'
  else
    LStatus := 'local';
  if (LStatus = 'failed') and (LError = '') then
    LError := Pt('A c'#$00F3'pia n'#$00E3'o foi enviada ao destino.');
  GDb.Execute('INSERT INTO backup_runs (item, started_at, status, destination, file_name, size_bytes, sent, protected, error) ' +
    'VALUES (:it, CAST(:s AS timestamptz), :st, :d, :f, CAST(:sz AS bigint), CAST(:se AS boolean), CAST(:pr AS boolean), :e)',
    [PTxt('it', LItem), PTxt('s', FormatDateTime('yyyy-mm-dd"T"hh:nn:ss"Z"', LStarted)), PTxt('st', LStatus), PTxt('d', LDest),
     PTxt('f', LFile), PNum('sz', LSize), PTxt('se', LowerCase(BoolToStr(LSent, True))),
     PTxt('pr', LowerCase(BoolToStr(LProtected, True))), PTxt('e', LError)]);
  if LStatus = 'failed' then
    SendFailureAlert(LStarted, ItemLabel(LItem) + ': ' + LError);
end;

end.
