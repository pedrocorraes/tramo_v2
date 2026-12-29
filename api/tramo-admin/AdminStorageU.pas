unit AdminStorageU;

// Arquivos dos clientes (migration 020): onde ficam (disco do servidor ou armazenamento externo compativel com S3), o teste
// da conexao e as transferencias. Aqui fica o que foi pedido no painel; quem faz e a tramo-api, que chama SyncStorage pela
// rota assinada /integration/armazenamento. A transferencia nunca apaga a origem: apagar a copia antiga e outro pedido, so
// depois de uma transferencia sem falha no sentido certo.

interface

uses
  System.SysUtils,
  System.JSON;

{ Situacao atual, configuracao (sem o segredo), ultimas transferencias e o que pode ser feito, para o painel. }
function StoragePageJson: string;

{ Grava a configuracao do armazenamento externo. 422 VAL-STORAGE. }
procedure SaveStorageConfig(const ABody: TJSONObject; const AUser, AIp: string);

{ Pede o teste de conexao. 422 VAL-STORAGE. }
procedure RequestStorageCheck(const AUser, AIp: string);

{ Pede uma transferencia (to_external, to_disk, delete_disk, delete_external). 422 VAL-STORAGE. }
procedure RequestTransfer(const ADirection, AUser, AIp: string);

{ Cancela a transferencia em andamento. 404 STORAGE-TRANSFER-NOT-FOUND. }
procedure CancelTransfer(const AId: Int64; const AUser, AIp: string);

{ O que a tramo-api informou (contagem, teste, andamento); devolve o que ela deve fazer. Contem o segredo do
  armazenamento: so pela rota interna assinada. }
function SyncStorage(const ABody: TJSONObject): string;

{ Linhas "CFG storage.*" para o backup.sh, quando ha arquivos so no externo (com o segredo). }
function StorageBackupLines: TArray<string>;

implementation

uses
  Fwk.Database,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminUtilU;

const
  { a tramo-api pergunta a cada 15 segundos }
  API_SILENT_SECONDS = 120;

procedure Fail(const AMessage: string);
begin
  raise EAdminHttp.Create(422, 'VAL-STORAGE', AMessage);
end;

procedure CheckPlain(const AValue, ALabel: string; const AMax: Integer);
var
  C: Char;
begin
  if Length(AValue) > AMax then
    Fail(Format(Pt('%s: no m'#$00E1'ximo %d caracteres.'), [ALabel, AMax]));
  for C in AValue do
    if (C < ' ') or (Ord(C) > 126) then
      Fail(ALabel + Pt(': o texto tem um caractere que n'#$00E3'o vale (acento, quebra de linha ou tabula'#$00E7''#$00E3'o).'));
end;

function Flag(const ASql: string): Boolean;
begin
  Result := QueryScalar('SELECT CASE WHEN (' + ASql + ') THEN ''1'' ELSE ''0'' END FROM file_storage WHERE id = 1', nil) = '1';
end;

function Tested: Boolean;
begin
  Result := Flag('check_at IS NOT NULL AND check_done_seq = check_seq AND check_ok');
end;

function ActiveTransfer: string;
begin
  Result := QueryScalar('SELECT CAST(id AS text) FROM file_transfers WHERE status IN (''requested'', ''running'')', nil);
end;

{ "to_external:done:0" da ultima copia (as que apagam nao contam). }
function LastCopy: string;
begin
  Result := QueryScalar('SELECT direction || '':'' || status || '':'' || CAST(failed_files AS text) FROM file_transfers ' +
    'WHERE direction IN (''to_external'', ''to_disk'') ORDER BY id DESC LIMIT 1', nil);
end;

{ '' = pode; senao o motivo. }
function WhyNot(const ADirection: string): string;
var
  LMode: string;
begin
  Result := '';
  if ActiveTransfer <> '' then
    Exit(Pt('J'#$00E1' h'#$00E1' uma transfer'#$00EA'ncia em andamento.'));
  LMode := QueryScalar('SELECT mode FROM file_storage WHERE id = 1', nil);
  if ADirection = 'to_external' then
  begin
    if not Tested then
      Result := Pt('Primeiro use "Testar conex'#$00E3'o" e espere dar certo.');
  end
  else if ADirection = 'to_disk' then
  begin
    if not Flag('needs_return OR has_copy') then
      Result := Pt('N'#$00E3'o h'#$00E1' arquivos no armazenamento externo.');
  end
  else if ADirection = 'delete_disk' then
  begin
    if (LMode <> 'external') or (LastCopy <> 'to_external:done:0') then
      Result := Pt('S'#$00F3' d'#$00E1' para apagar a c'#$00F3'pia do disco depois de mover tudo para o externo sem nenhuma falha.');
  end
  else if ADirection = 'delete_external' then
  begin
    if (LMode <> 'disk') or (LastCopy <> 'to_disk:done:0') or not Flag('has_copy') then
      Result := Pt('S'#$00F3' d'#$00E1' para apagar a c'#$00F3'pia do externo depois de trazer tudo para o disco sem nenhuma falha.');
  end
  else
    Result := Pt('Transfer'#$00EA'ncia desconhecida.');
end;

function StoragePageJson: string;
var
  LData, LTransfers: string;
  function Can(const ADirection: string): string;
  begin
    if WhyNot(ADirection) = '' then
      Result := 'true'
    else
      Result := 'false';
  end;
begin
  LData := QueryJsonText('SELECT CAST(json_build_object(''mode'', mode, ''config'', json_build_object(''provider'', provider, ' +
    '''endpoint'', endpoint, ''region'', region, ''bucket'', bucket, ''prefix'', prefix, ''key_id'', key_id, ' +
    '''has_secret'', secret_enc IS NOT NULL, ''updated_at'', ' + SqlIso('updated_at') + ', ''updated_by'', updated_by), ' +
    '''locked'', mode = ''external'' OR needs_return, ' +
    '''check'', json_build_object(''pending'', check_done_seq < check_seq, ' +
    '''ok'', check_at IS NOT NULL AND check_done_seq = check_seq AND check_ok, ' +
    '''done'', check_at IS NOT NULL AND check_done_seq = check_seq, ''message'', check_message, ''at'', ' + SqlIso('check_at') + '), ' +
    '''usage'', json_build_object(''disk'', usage_disk, ' +
    '''external'', CASE WHEN mode = ''external'' OR needs_return OR has_copy THEN usage_external END, ' +
    '''at'', ' + SqlIso('usage_at') + '), ''api_seen_at'', ' + SqlIso('api_seen_at') + ', ' +
    '''api_online'', COALESCE(api_seen_at > now() - interval ''' + IntToStr(API_SILENT_SECONDS) + ' seconds'', false)' +
    ') AS text) AS j FROM file_storage WHERE id = 1', nil);
  LTransfers := QueryJsonRows('SELECT CAST(json_build_object(''id'', t.id, ''direction'', t.direction, ''status'', t.status, ' +
    '''total_files'', t.total_files, ''total_bytes'', t.total_bytes, ''done_files'', t.done_files, ' +
    '''done_bytes'', t.done_bytes, ''failed_files'', t.failed_files, ''error'', t.error, ' +
    '''requested_by'', t.requested_by, ''requested_at'', ' + SqlIso('t.requested_at') +
    ', ''finished_at'', ' + SqlIso('t.finished_at') + ') AS text) AS j FROM file_transfers t ORDER BY t.id DESC LIMIT 10', nil);
  Delete(LData, Length(LData), 1);
  Result := LData + ',"transfers":' + LTransfers + ',"can":{"to_external":' + Can('to_external') +
    ',"to_disk":' + Can('to_disk') + ',"delete_disk":' + Can('delete_disk') +
    ',"delete_external":' + Can('delete_external') + '},"key_available":' +
    LowerCase(BoolToStr(IntegrationSecretKey <> '', True)) + '}';
end;

{ https; http so para um endereco interno (nome sem ponto, como o de um container, ou a propria maquina). }
function NormalizeEndpoint(const AText: string): string;
var
  LHost: string;
  P: Integer;
  LSecure: Boolean;
begin
  Result := Trim(AText);
  while Result.EndsWith('/') do
    Delete(Result, Length(Result), 1);
  if Result = '' then
    Exit;
  if Pos('://', Result) = 0 then
    Result := 'https://' + Result;
  LSecure := Result.StartsWith('https://', True);
  if not LSecure and not Result.StartsWith('http://', True) then
    Fail(Pt('O endere'#$00E7'o precisa come'#$00E7'ar com https://.'));
  LHost := Copy(Result, Pos('://', Result) + 3, MaxInt);
  if (Pos('/', LHost) > 0) or (Pos('?', LHost) > 0) or (Pos('@', LHost) > 0) or (Pos(' ', LHost) > 0) then
    Fail(Pt('No endere'#$00E7'o vai s'#$00F3' o servidor, sem pasta nem bucket (o bucket tem o seu campo).'));
  P := Pos(':', LHost);
  if P > 0 then
    LHost := Copy(LHost, 1, P - 1);
  if not LSecure and (Pos('.', LHost) > 0) and (LHost <> '127.0.0.1') then
    Fail(Pt('Use https://: sem ele os arquivos dos clientes iriam abertos pela internet.'));
end;

procedure SaveStorageConfig(const ABody: TJSONObject; const AUser, AIp: string);
var
  LProvider, LEndpoint, LRegion, LBucket, LPrefix, LKeyId, LSecret, LKey: string;
  LMoved, LAccessChanged: Boolean;
  C: Char;
  P: Integer;
begin
  LProvider := LowerCase(Trim(JStr(ABody, 'provider')));
  LEndpoint := NormalizeEndpoint(JStr(ABody, 'endpoint'));
  LRegion := Trim(JStr(ABody, 'region'));
  LBucket := Trim(JStr(ABody, 'bucket'));
  LPrefix := Trim(JStr(ABody, 'prefix')).Replace('\', '/');
  LKeyId := Trim(JStr(ABody, 'key_id'));
  LSecret := Trim(JStr(ABody, 'secret'));
  if (LProvider <> 'r2') and (LProvider <> 'b2') and (LProvider <> 's3') then
    Fail(Pt('Escolha o servi'#$00E7'o: Cloudflare R2, Backblaze B2 ou outro compat'#$00ED'vel com S3.'));
  CheckPlain(LEndpoint, Pt('Endere'#$00E7'o'), 200);
  CheckPlain(LRegion, Pt('Regi'#$00E3'o'), 60);
  CheckPlain(LBucket, 'Bucket', 100);
  CheckPlain(LPrefix, 'Pasta', 200);
  CheckPlain(LKeyId, 'Key ID', 200);
  CheckPlain(LSecret, 'Chave secreta', 300);
  if (LEndpoint = '') or (LBucket = '') or (LKeyId = '') then
    Fail(Pt('Informe o endere'#$00E7'o, o bucket e o Key ID.'));
  for C in LBucket do
    if not CharInSet(C, ['a'..'z', 'A'..'Z', '0'..'9', '-', '.', '_']) then
      Fail(Pt('O nome do bucket tem um caractere que n'#$00E3'o vale.'));
  while LPrefix.StartsWith('/') do
    Delete(LPrefix, 1, 1);
  if LPrefix <> '' then
  begin
    if Pos('/../', '/' + LPrefix + '/') > 0 then
      Fail(Pt('A pasta n'#$00E3'o pode usar "..".'));
    if not LPrefix.EndsWith('/') then
      LPrefix := LPrefix + '/';
  end;
  if LRegion = '' then
  begin
    if LProvider = 'r2' then
      LRegion := 'auto'
    else if LProvider = 'b2' then
    begin
      { https://s3.<regiao>.backblazeb2.com }
      LRegion := Copy(LEndpoint, Pos('://s3.', LEndpoint) + 6, MaxInt);
      P := Pos('.', LRegion);
      if (Pos('://s3.', LEndpoint) = 0) or (P = 0) then
        Fail(Pt('No B2 o endere'#$00E7'o '#$00E9' como https://s3.us-west-004.backblazeb2.com (est'#$00E1' na p'#$00E1'gina do bucket).'));
      LRegion := Copy(LRegion, 1, P - 1);
    end
    else
      LRegion := 'us-east-1';
  end;

  LMoved := QueryScalar('SELECT CASE WHEN endpoint = :e AND bucket = :b AND prefix = :p THEN ''0'' ELSE ''1'' END ' +
    'FROM file_storage WHERE id = 1', [PTxt('e', LEndpoint), PTxt('b', LBucket), PTxt('p', LPrefix)]) = '1';
  if LMoved and Flag('mode = ''external'' OR needs_return') then
    Fail(Pt('H'#$00E1' arquivos guardados neste armazenamento. Traga-os para o disco antes de trocar de endere'#$00E7'o, bucket ou pasta.'));
  if ActiveTransfer <> '' then
    Fail(Pt('Espere a transfer'#$00EA'ncia terminar (ou cancele) antes de mudar a configura'#$00E7''#$00E3'o.'));
  if (LSecret = '') and not Flag('secret_enc IS NOT NULL') then
    Fail(Pt('Informe a chave secreta.'));
  LKey := IntegrationSecretKey;
  if (LSecret <> '') and (LKey = '') then
    Fail(Pt('O servidor n'#$00E3'o tem a chave que cifra os segredos (BLING_TOKEN_KEY no .env). Sem ela a chave n'#$00E3'o pode ser guardada.'));
  LAccessChanged := LMoved or (LSecret <> '') or (QueryScalar('SELECT CASE WHEN key_id = :k AND region = :r ' +
    'THEN ''0'' ELSE ''1'' END FROM file_storage WHERE id = 1', [PTxt('k', LKeyId), PTxt('r', LRegion)]) = '1');

  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      GDb.Execute('UPDATE file_storage SET provider = :pv, endpoint = :e, region = :r, bucket = :b, prefix = :p, key_id = :k, ' +
        'updated_at = now(), updated_by = :u WHERE id = 1',
        [PTxt('pv', LProvider), PTxt('e', LEndpoint), PTxt('r', LRegion), PTxt('b', LBucket), PTxt('p', LPrefix),
         PTxt('k', LKeyId), PTxt('u', AUser)], ATx);
      if LSecret <> '' then
        GDb.Execute('UPDATE file_storage SET secret_enc = pgp_sym_encrypt(CAST(:s AS text), CAST(:kk AS text)) WHERE id = 1',
          [PTxt('s', LSecret), PTxt('kk', LKey)], ATx);
      { o que mudou o acesso pede outro teste }
      if LAccessChanged then
        GDb.Execute('UPDATE file_storage SET check_ok = false, check_done_seq = check_seq, check_message = '''', ' +
          'check_at = NULL WHERE id = 1', [], ATx);
      if LMoved then
        GDb.Execute('UPDATE file_storage SET has_copy = false, usage_external = NULL WHERE id = 1', [], ATx);
      AuditAdd(ATx, AUser, 'storage.config', 'file_storage', '1', AIp, '{"provider":' + JsonQuote(LProvider) +
        ',"bucket":' + JsonQuote(LBucket) + ',"secret_changed":' + LowerCase(BoolToStr(LSecret <> '', True)) + '}');
    end);
end;

procedure RequestStorageCheck(const AUser, AIp: string);
begin
  if not Flag('secret_enc IS NOT NULL') then
    Fail(Pt('Grave a configura'#$00E7''#$00E3'o antes de testar.'));
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      GDb.Execute('UPDATE file_storage SET check_seq = check_seq + 1, check_message = '''', check_at = NULL WHERE id = 1', [], ATx);
      AuditAdd(ATx, AUser, 'storage.check', 'file_storage', '1', AIp, '');
    end);
end;

procedure RequestTransfer(const ADirection, AUser, AIp: string);
var
  LReason: string;
begin
  LReason := WhyNot(ADirection);
  if LReason <> '' then
    Fail(LReason);
  RunTx(
    procedure(const ATx: IFwkTransaction)
    var
      LId: string;
    begin
      LId := QueryScalar('INSERT INTO file_transfers (direction, requested_by) VALUES (:d, :u) RETURNING CAST(id AS text)',
        [PTxt('d', ADirection), PTxt('u', AUser)], ATx);
      { o lugar dos arquivos muda ja: o que chegar durante a copia vai para o destino }
      if ADirection = 'to_external' then
        GDb.Execute('UPDATE file_storage SET mode = ''external'', needs_return = true, has_copy = true WHERE id = 1', [], ATx)
      else if ADirection = 'to_disk' then
        GDb.Execute('UPDATE file_storage SET mode = ''disk'' WHERE id = 1', [], ATx);
      AuditAdd(ATx, AUser, 'storage.transfer', 'file_transfers', LId, AIp, '{"direction":' + JsonQuote(ADirection) + '}');
    end);
end;

procedure CancelTransfer(const AId: Int64; const AUser, AIp: string);
begin
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      if QueryScalar('UPDATE file_transfers SET status = ''canceled'', finished_at = now() WHERE id = CAST(:i AS bigint) ' +
        'AND status IN (''requested'', ''running'') RETURNING CAST(id AS text)', [PNum('i', AId)], ATx) = '' then
        raise EAdminHttp.Create(404, 'STORAGE-TRANSFER-NOT-FOUND', Pt('Essa transfer'#$00EA'ncia n'#$00E3'o est'#$00E1' em andamento.'));
      AuditAdd(ATx, AUser, 'storage.cancel', 'file_transfers', IntToStr(AId), AIp, '');
    end);
end;

function CountOf(const AObject: TJSONObject; const AName: string): Int64;
begin
  if not JIntOf(JVal(AObject, AName), Result) or (Result < 0) then
    Result := 0;
end;

procedure SaveTransferReport(const AReport: TJSONObject);
var
  LId: Int64;
  LStatus, LDirection: string;
begin
  LId := CountOf(AReport, 'id');
  LStatus := JStr(AReport, 'status');
  if (LStatus <> 'running') and (LStatus <> 'done') and (LStatus <> 'failed') then
    Exit;
  { cancelada ou ja encerrada nao muda mais }
  LDirection := QueryScalar('UPDATE file_transfers SET status = :s, total_files = CAST(:tf AS bigint), ' +
    'total_bytes = CAST(:tb AS bigint), done_files = CAST(:df AS bigint), done_bytes = CAST(:db AS bigint), ' +
    'failed_files = CAST(:ff AS bigint), error = :e, started_at = COALESCE(started_at, now()), ' +
    'finished_at = CASE WHEN :s2 = ''running'' THEN NULL ELSE now() END ' +
    'WHERE id = CAST(:i AS bigint) AND status IN (''requested'', ''running'') RETURNING direction',
    [PTxt('s', LStatus), PNum('tf', CountOf(AReport, 'total_files')), PNum('tb', CountOf(AReport, 'total_bytes')),
     PNum('df', CountOf(AReport, 'done_files')), PNum('db', CountOf(AReport, 'done_bytes')),
     PNum('ff', CountOf(AReport, 'failed_files')), PTxt('e', Copy(JStr(AReport, 'error'), 1, 300)), PTxt('s2', LStatus),
     PNum('i', LId)]);
  if LStatus <> 'done' then
    Exit;
  if LDirection = 'to_disk' then
    GDb.Execute('UPDATE file_storage SET needs_return = false WHERE id = 1', [])
  else if LDirection = 'delete_external' then
    GDb.Execute('UPDATE file_storage SET has_copy = false, usage_external = NULL WHERE id = 1', []);
end;

function SyncStorage(const ABody: TJSONObject): string;
var
  LCheck, LUsage: TJSONValue;
  LKey, LRemote, LTransfer: string;
begin
  GDb.Execute('UPDATE file_storage SET api_seen_at = now() WHERE id = 1', []);
  LUsage := JVal(ABody, 'disk');
  if LUsage is TJSONObject then
    GDb.Execute('UPDATE file_storage SET usage_disk = CAST(:u AS jsonb), usage_at = now() WHERE id = 1',
      [PTxt('u', LUsage.ToJSON)]);
  LUsage := JVal(ABody, 'external');
  if LUsage is TJSONObject then
    GDb.Execute('UPDATE file_storage SET usage_external = CAST(:u AS jsonb) WHERE id = 1', [PTxt('u', LUsage.ToJSON)]);
  LCheck := JVal(ABody, 'check');
  if LCheck is TJSONObject then
    { resultado de um teste antigo (a configuracao mudou depois) nao conta }
    GDb.Execute('UPDATE file_storage SET check_done_seq = check_seq, check_ok = CAST(:o AS boolean), check_message = :m, ' +
      'check_at = now() WHERE id = 1 AND check_seq = CAST(:q AS bigint) AND check_done_seq < check_seq',
      [PTxt('o', LowerCase(BoolToStr(TJSONObject(LCheck).GetValue('ok') is TJSONTrue, True))),
       PTxt('m', Copy(JStr(TJSONObject(LCheck), 'message'), 1, 300)), PNum('q', CountOf(TJSONObject(LCheck), 'seq'))]);
  if JVal(ABody, 'transfer') is TJSONObject then
    SaveTransferReport(TJSONObject(JVal(ABody, 'transfer')));

  LRemote := 'null';
  LKey := IntegrationSecretKey;
  if (LKey <> '') and Flag('secret_enc IS NOT NULL') then
    LRemote := QueryJsonText('SELECT CAST(json_build_object(''endpoint'', endpoint, ''region'', region, ''bucket'', bucket, ' +
      '''prefix'', prefix, ''key_id'', key_id, ''secret'', pgp_sym_decrypt(secret_enc, CAST(:k AS text))) AS text) AS j ' +
      'FROM file_storage WHERE id = 1', [PTxt('k', LKey)]);
  LTransfer := QueryJsonText('SELECT CAST(json_build_object(''id'', id, ''direction'', direction) AS text) AS j ' +
    'FROM file_transfers WHERE status IN (''requested'', ''running'')', nil);
  if LTransfer = '' then
    LTransfer := 'null';
  Result := QueryJsonText('SELECT CAST(json_build_object(''mode'', mode, ' +
    '''remote_in_use'', mode = ''external'' OR needs_return OR has_copy, ' +
    '''check'', CASE WHEN check_done_seq < check_seq THEN check_seq ELSE 0 END) AS text) AS j FROM file_storage WHERE id = 1', nil);
  Delete(Result, Length(Result), 1);
  Result := Result + ',"remote":' + LRemote + ',"transfer":' + LTransfer + '}';
end;

function StorageBackupLines: TArray<string>;
var
  LKey, LName: string;
begin
  Result := nil;
  if not Flag('mode = ''external'' OR needs_return') then
    Exit;
  Result := ['CFG storage.external=1'];
  for LName in TArray<string>.Create('endpoint', 'region', 'bucket', 'prefix', 'key_id') do
    Result := Result + ['CFG storage.' + LName + '=' + QueryScalar('SELECT ' + LName + ' FROM file_storage WHERE id = 1', nil)];
  LKey := IntegrationSecretKey;
  if LKey <> '' then
    Result := Result + ['CFG storage.secret=' + QueryScalar('SELECT pgp_sym_decrypt(secret_enc, CAST(:k AS text)) ' +
      'FROM file_storage WHERE id = 1', [PTxt('k', LKey)])];
end;

end.
