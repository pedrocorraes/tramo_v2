unit TramoStorageSyncU;

// Onde os arquivos ficam e a transferencia entre o disco do servidor e o armazenamento externo (S3). Uma thread pergunta a
// tramo-admin (rota assinada /integration/armazenamento, so dentro da rede do servidor), aplica a configuracao em
// TramoStorageU, conta o que ha em cada lugar, testa a conexao e faz a transferencia pedida no painel. A ultima
// configuracao fica em <storage_root>/.storage.json para valer tambem com a tramo-admin fora do ar (o backup deixa esse
// arquivo de fora, porque ele tem a chave do armazenamento).

interface

procedure StartStorageSync;
procedure StopStorageSync;

implementation

uses
  System.SysUtils,
  System.Classes,
  System.IOUtils,
  System.JSON,
  System.SyncObjs,
  System.DateUtils,
  System.Generics.Collections,
  {$IFDEF POSIX}
  Posix.SysStat,
  {$ENDIF}
  TramoGlobalsU,
  TramoBillingU,
  TramoStorageU,
  TramoS3U;

const
  ROUTE = '/integration/armazenamento';
  POLL_MS = 15000;
  USAGE_SECONDS = 600;
  REPORT_SECONDS = 4;
  MAX_FAILURES_IN_A_ROW = 10;

type
  TStorageSync = class(TThread)
  private
    FWake: TEvent;
    FRemote: TS3Config;      // a configuracao salva no painel, mesmo que ainda nao esteja em uso
    FExternal: Boolean;
    FInUse: Boolean;         // o externo tem (ou passa a ter) arquivos: ler e apagar la tambem
    FTransferId: Int64;      // a transferencia que o painel quer que rode (0 = nenhuma)
    FDirection: string;
    FCheckSeq: Int64;        // teste de conexao pedido pelo painel
    FCheckDone: Int64;
    FNextUsage: TDateTime;
    FDownWarned: Boolean;
    function StateFile: string;
    procedure LoadState;
    procedure SaveState(const AJson: string);
    procedure Apply(const AData: TJSONObject);
    function Exchange(const ABody: TJSONObject): Boolean;
    function UsageOf(const AFiles: TDictionary<string, Int64>): TJSONObject;
    procedure AddUsage(const ABody: TJSONObject);
    procedure RunCheck;
    procedure RunTransfer;
  protected
    procedure Execute; override;
    procedure TerminatedSet; override;
  public
    constructor Create;
    destructor Destroy; override;
  end;

var
  GSync: TStorageSync;

function JsonText(const AObject: TJSONObject; const AName: string): string;
var
  LValue: TJSONValue;
begin
  Result := '';
  LValue := AObject.GetValue(AName);
  if (LValue <> nil) and not (LValue is TJSONNull) then
    Result := LValue.Value;
end;

function JsonFlag(const AObject: TJSONObject; const AName: string): Boolean;
begin
  Result := AObject.GetValue(AName) is TJSONTrue;
end;

constructor TStorageSync.Create;
begin
  FWake := TEvent.Create(nil, False, False, '');
  { antes da porta abrir: os primeiros pedidos ja acham os arquivos no lugar certo }
  LoadState;
  inherited Create(False);
end;

destructor TStorageSync.Destroy;
begin
  inherited;
  FWake.Free;
end;

procedure TStorageSync.TerminatedSet;
begin
  inherited;
  FWake.SetEvent;
end;

function TStorageSync.StateFile: string;
begin
  Result := StorageRoot + '.storage.json';
end;

procedure TStorageSync.LoadState;
var
  LValue: TJSONValue;
begin
  try
    if not FileExists(StateFile) then
      Exit;
    LValue := TJSONObject.ParseJSONValue(TFile.ReadAllText(StateFile, TEncoding.UTF8));
    try
      if LValue is TJSONObject then
        Apply(TJSONObject(LValue));
    finally
      LValue.Free;
    end;
    { o que e pedido (teste e transferencia) vem sempre da tramo-admin }
    FTransferId := 0;
    FCheckSeq := 0;
  except
    on E: Exception do
      GLog.Warn('Armazenamento: nao foi possivel ler a configuracao guardada: ' + E.Message);
  end;
end;

procedure TStorageSync.SaveState(const AJson: string);
var
  LTmp: string;
begin
  try
    if FileExists(StateFile) and (TFile.ReadAllText(StateFile, TEncoding.UTF8) = AJson) then
      Exit;
    ForceDirectories(StorageRoot);
    LTmp := StateFile + '.tmp';
    TFile.WriteAllText(LTmp, '', TEncoding.ASCII);
    {$IFDEF POSIX}
    chmod(PAnsiChar(UTF8String(LTmp)), S_IRUSR or S_IWUSR);
    {$ENDIF}
    TFile.WriteAllText(LTmp, AJson, TEncoding.ASCII);
    if FileExists(StateFile) then
      DeleteFile(StateFile);
    RenameFile(LTmp, StateFile);
  except
    on E: Exception do
      GLog.Warn('Armazenamento: nao foi possivel guardar a configuracao: ' + E.Message);
  end;
end;

procedure TStorageSync.Apply(const AData: TJSONObject);
var
  LRemote, LTransfer: TJSONObject;
  LConfig: TS3Config;
begin
  LConfig := Default(TS3Config);
  if AData.GetValue('remote') is TJSONObject then
  begin
    LRemote := TJSONObject(AData.GetValue('remote'));
    LConfig.Endpoint := JsonText(LRemote, 'endpoint');
    LConfig.Region := JsonText(LRemote, 'region');
    LConfig.Bucket := JsonText(LRemote, 'bucket');
    LConfig.Prefix := JsonText(LRemote, 'prefix');
    LConfig.KeyId := JsonText(LRemote, 'key_id');
    LConfig.Secret := JsonText(LRemote, 'secret');
  end;
  if (LConfig.Endpoint <> FRemote.Endpoint) or (LConfig.Bucket <> FRemote.Bucket) or (LConfig.Prefix <> FRemote.Prefix) then
    FNextUsage := 0;
  FRemote := LConfig;
  FExternal := (JsonText(AData, 'mode') = 'external') and FRemote.Valid;
  FInUse := (FExternal or JsonFlag(AData, 'remote_in_use')) and FRemote.Valid;
  if FInUse then
    StorageConfigure(FExternal, FRemote)
  else
    StorageConfigure(False, Default(TS3Config));
  FTransferId := 0;
  FDirection := '';
  if AData.GetValue('transfer') is TJSONObject then
  begin
    LTransfer := TJSONObject(AData.GetValue('transfer'));
    FTransferId := StrToInt64Def(JsonText(LTransfer, 'id'), 0);
    FDirection := JsonText(LTransfer, 'direction');
  end;
  FCheckSeq := StrToInt64Def(JsonText(AData, 'check'), 0);
end;

{ Envia o que se sabe e aplica a resposta. ABody e liberado aqui. }
function TStorageSync.Exchange(const ABody: TJSONObject): Boolean;
var
  LReply: TAdminReply;
  LValue: TJSONValue;
  LData, LState: TJSONObject;
begin
  Result := False;
  try
    { cada pedido e unico: a tramo-admin recusa assinatura repetida }
    ABody.AddPair('seq', TGUID.NewGuid.ToString);
    LReply := AdminPost(ROUTE, ABody.ToJSON);
  finally
    ABody.Free;
  end;
  if LReply.Status <> 200 then
  begin
    if not FDownWarned then
      GLog.Warn('Armazenamento: a tramo-admin nao respondeu (status ' + IntToStr(LReply.Status) + '); vale a ultima configuracao');
    FDownWarned := True;
    Exit;
  end;
  FDownWarned := False;
  LValue := TJSONObject.ParseJSONValue(LReply.Body);
  try
    if not (LValue is TJSONObject) or not (TJSONObject(LValue).GetValue('data') is TJSONObject) then
      Exit;
    LData := TJSONObject(TJSONObject(LValue).GetValue('data'));
    Apply(LData);
    LState := TJSONObject(LData.Clone);
    try
      LState.RemovePair('transfer').Free;
      LState.RemovePair('check').Free;
      { nada a lembrar enquanto ninguem usou o externo }
      if FRemote.Valid or FileExists(StateFile) then
        SaveState(LState.ToJSON);
    finally
      LState.Free;
    end;
    Result := True;
  finally
    LValue.Free;
  end;
end;

{ Total e por bucket. Fora dos buckets do Tramo (ou oculto) nao conta. }
function TStorageSync.UsageOf(const AFiles: TDictionary<string, Int64>): TJSONObject;
var
  LBucket, LKey: string;
  LPerBucket, LOne: TJSONObject;
  LCount, LBytes, LTotalCount, LTotalBytes: Int64;
begin
  Result := TJSONObject.Create;
  LPerBucket := TJSONObject.Create;
  LTotalCount := 0;
  LTotalBytes := 0;
  for LBucket in STORAGE_BUCKETS do
  begin
    LCount := 0;
    LBytes := 0;
    for LKey in AFiles.Keys do
      if LKey.StartsWith(LBucket + '/') then
      begin
        Inc(LCount);
        Inc(LBytes, AFiles[LKey]);
      end;
    LOne := TJSONObject.Create;
    LOne.AddPair('files', TJSONNumber.Create(LCount));
    LOne.AddPair('bytes', TJSONNumber.Create(LBytes));
    LPerBucket.AddPair(LBucket, LOne);
    Inc(LTotalCount, LCount);
    Inc(LTotalBytes, LBytes);
  end;
  Result.AddPair('files', TJSONNumber.Create(LTotalCount));
  Result.AddPair('bytes', TJSONNumber.Create(LTotalBytes));
  Result.AddPair('buckets', LPerBucket);
end;

procedure TStorageSync.AddUsage(const ABody: TJSONObject);
var
  LFiles: TDictionary<string, Int64>;
  LError: TJSONObject;
begin
  LFiles := TDictionary<string, Int64>.Create;
  try
    StorageScanDisk(LFiles);
    ABody.AddPair('disk', UsageOf(LFiles));
    if not FRemote.Valid or not FInUse then
      Exit;
    LFiles.Clear;
    try
      S3List(FRemote, '', LFiles);
      ABody.AddPair('external', UsageOf(LFiles));
    except
      on E: Exception do
      begin
        LError := TJSONObject.Create;
        LError.AddPair('error', E.Message);
        ABody.AddPair('external', LError);
      end;
    end;
  finally
    LFiles.Free;
  end;
end;

// Grava, confere, le, lista e apaga um arquivo de teste.
procedure TStorageSync.RunCheck;
var
  LKey, LMessage: string;
  LSent: TBytes;
  LReceived: TBytesStream;
  LList: TDictionary<string, Int64>;
  LOk: Boolean;
  LCheck, LBody: TJSONObject;
  LSeq: Int64;
begin
  LSeq := FCheckSeq;
  LOk := False;
  LMessage := '';
  LKey := '.tramo-teste-' + IntToStr(DateTimeToUnix(Now));
  LSent := TEncoding.UTF8.GetBytes('tramo ' + LKey);
  try
    if not FRemote.Valid then
      raise Exception.Create('a configuracao do armazenamento externo esta incompleta');
    S3Put(FRemote, LKey, LSent);
    try
      if S3Size(FRemote, LKey) <> Length(LSent) then
        raise Exception.Create('o arquivo de teste nao foi gravado por inteiro');
      LReceived := TBytesStream.Create;
      try
        if not S3Get(FRemote, LKey, LReceived) or (LReceived.Size <> Length(LSent)) then
          raise Exception.Create('o arquivo de teste nao pode ser lido de volta');
      finally
        LReceived.Free;
      end;
      LList := TDictionary<string, Int64>.Create;
      try
        S3List(FRemote, '.tramo-teste-', LList);
        if not LList.ContainsKey(LKey) then
          raise Exception.Create('a chave nao permite listar os arquivos');
      finally
        LList.Free;
      end;
    finally
      S3Delete(FRemote, LKey);
    end;
    LOk := True;
  except
    on E: Exception do
      LMessage := E.Message;
  end;
  FCheckDone := LSeq;
  LCheck := TJSONObject.Create;
  LCheck.AddPair('seq', TJSONNumber.Create(LSeq));
  LCheck.AddPair('ok', TJSONBool.Create(LOk));
  LCheck.AddPair('message', LMessage);
  LBody := TJSONObject.Create;
  LBody.AddPair('check', LCheck);
  Exchange(LBody);
end;

// Copia (ou apaga a copia antiga) um arquivo por vez. Recomecar e seguro: o que ja esta no destino com o mesmo tamanho
// nao e copiado de novo, e so se apaga o que existe, com o mesmo tamanho, no outro lugar.
procedure TStorageSync.RunTransfer;
var
  LId: Int64;
  LDirection, LError, LKey: string;
  LSource, LTarget: TDictionary<string, Int64>;
  LKeys: TList<string>;
  LTotalFiles, LTotalBytes, LDoneFiles, LDoneBytes, LFailed, LInARow: Int64;
  LLastReport: TDateTime;

  { Falso = o painel cancelou (ou a tramo-admin pediu outra coisa). }
  function Report(const AStatus: string): Boolean;
  var
    LTransfer, LBody: TJSONObject;
  begin
    LTransfer := TJSONObject.Create;
    LTransfer.AddPair('id', TJSONNumber.Create(LId));
    LTransfer.AddPair('status', AStatus);
    LTransfer.AddPair('total_files', TJSONNumber.Create(LTotalFiles));
    LTransfer.AddPair('total_bytes', TJSONNumber.Create(LTotalBytes));
    LTransfer.AddPair('done_files', TJSONNumber.Create(LDoneFiles));
    LTransfer.AddPair('done_bytes', TJSONNumber.Create(LDoneBytes));
    LTransfer.AddPair('failed_files', TJSONNumber.Create(LFailed));
    LTransfer.AddPair('error', LError);
    LBody := TJSONObject.Create;
    LBody.AddPair('transfer', LTransfer);
    if AStatus <> 'running' then
      AddUsage(LBody);
    LLastReport := Now;
    { sem resposta, segue o trabalho }
    Result := not Exchange(LBody) or (FTransferId = LId);
  end;

  procedure CopyOne(const AName: string);
  var
    LStream: TStream;
    LMemory: TMemoryStream;
    LBytes: TBytes;
    LSize: Int64;
  begin
    LSize := LSource[AName];
    if LDirection = 'to_external' then
    begin
      LStream := nil;
      try
        try
          LStream := TFileStream.Create(StorageDiskFile(AName), fmOpenRead or fmShareDenyNone);
        except
          { apagado pelo usuario enquanto a transferencia andava }
          on EFOpenError do
            if not FileExists(StorageDiskFile(AName)) then
              Exit
            else
              raise;
        end;
        SetLength(LBytes, LStream.Size);
        if LStream.Size > 0 then
          LStream.ReadBuffer(LBytes[0], LStream.Size);
      finally
        LStream.Free;
      end;
      S3Put(FRemote, AName, LBytes);
      if S3Size(FRemote, AName) <> Length(LBytes) then
        raise Exception.Create('o arquivo gravado no externo nao confere');
    end
    else
    begin
      LMemory := TMemoryStream.Create;
      try
        if not S3Get(FRemote, AName, LMemory) then
          Exit;
        if LMemory.Size <> LSize then
          raise Exception.Create('o arquivo lido do externo nao confere');
        StorageDiskWrite(AName, LMemory);
      finally
        LMemory.Free;
      end;
    end;
  end;

var
  LSize, LOther: Int64;
  LDelete, LCanceled: Boolean;
begin
  LId := FTransferId;
  LDirection := FDirection;
  LError := '';
  LTotalFiles := 0;
  LTotalBytes := 0;
  LDoneFiles := 0;
  LDoneBytes := 0;
  LFailed := 0;
  LInARow := 0;
  LCanceled := False;
  LDelete := LDirection.StartsWith('delete_');
  LSource := TDictionary<string, Int64>.Create;
  LTarget := TDictionary<string, Int64>.Create;
  LKeys := TList<string>.Create;
  try
    GLog.Info(Format('Armazenamento: transferencia %d (%s) iniciada', [LId, LDirection]));
    try
      if not FRemote.Valid then
        raise Exception.Create('a configuracao do armazenamento externo esta incompleta');
      { nunca apagar o lugar que esta em uso }
      if ((LDirection = 'delete_disk') and not FExternal) or ((LDirection = 'delete_external') and FExternal) then
        raise Exception.Create('o lugar a apagar e o que esta em uso');
      if (LDirection = 'to_external') or (LDirection = 'delete_disk') then
      begin
        StorageScanDisk(LSource);
        S3List(FRemote, '', LTarget);
      end
      else
      begin
        S3List(FRemote, '', LSource);
        StorageScanDisk(LTarget);
      end;
      { de delete_disk a "origem" e o disco; de delete_external, o externo }
      for LKey in LSource.Keys do
        if StorageDiskFile(LKey) <> '' then
        begin
          LSize := LSource[LKey];
          if LDelete and not (LTarget.TryGetValue(LKey, LOther) and (LOther = LSize)) then
            Continue;
          LKeys.Add(LKey);
          Inc(LTotalFiles);
          Inc(LTotalBytes, LSize);
        end;
      LKeys.Sort;
      LCanceled := not Report('running');
      for LKey in LKeys do
      begin
        if LCanceled or Terminated then
          Break;
        LSize := LSource[LKey];
        try
          if LDirection = 'delete_disk' then
          begin
            if not DeleteFile(StorageDiskFile(LKey)) and FileExists(StorageDiskFile(LKey)) then
              raise Exception.Create('nao foi possivel apagar do disco');
          end
          else if LDirection = 'delete_external' then
            S3Delete(FRemote, LKey)
          else if not (LTarget.TryGetValue(LKey, LOther) and (LOther = LSize)) then
            CopyOne(LKey);
          Inc(LDoneFiles);
          Inc(LDoneBytes, LSize);
          LInARow := 0;
        except
          on E: Exception do
          begin
            Inc(LFailed);
            Inc(LInARow);
            LError := E.Message;
            GLog.Warn('Armazenamento: falhou um arquivo da transferencia: ' + E.Message);
            if LInARow >= MAX_FAILURES_IN_A_ROW then
              Break;
          end;
        end;
        if SecondsBetween(Now, LLastReport) >= REPORT_SECONDS then
          LCanceled := not Report('running');
      end;
    except
      on E: Exception do
      begin
        LError := E.Message;
        if LFailed = 0 then
          LFailed := 1;
      end;
    end;
    { a API encerrando: a transferencia continua pedida e recomeca na volta }
    if LCanceled or Terminated then
      Exit;
    if (LFailed = 0) and (LDoneFiles = LTotalFiles) then
      Report('done')
    else
      Report('failed');
    GLog.Info(Format('Armazenamento: transferencia %d terminou: %d de %d arquivos, %d falha(s)',
      [LId, LDoneFiles, LTotalFiles, LFailed]));
    FNextUsage := IncSecond(Now, USAGE_SECONDS);
  finally
    LKeys.Free;
    LTarget.Free;
    LSource.Free;
  end;
end;

procedure TStorageSync.Execute;
var
  LBody: TJSONObject;
  LLastTransfer: Int64;
begin
  LLastTransfer := 0;
  while not Terminated do
  begin
    try
      LBody := TJSONObject.Create;
      if Now >= FNextUsage then
      begin
        AddUsage(LBody);
        FNextUsage := IncSecond(Now, USAGE_SECONDS);
      end;
      if Exchange(LBody) then
      begin
        if (FCheckSeq > 0) and (FCheckSeq <> FCheckDone) then
          RunCheck;
        { a mesma transferencia so roda de novo na volta seguinte (se o resultado nao chegou) }
        if (FTransferId > 0) and (FTransferId <> LLastTransfer) and not Terminated then
        begin
          LLastTransfer := FTransferId;
          RunTransfer;
        end
        else
          LLastTransfer := 0;
      end;
    except
      on E: Exception do
        GLog.Warn('Armazenamento: ' + E.ClassName + ': ' + E.Message);
    end;
    FWake.WaitFor(POLL_MS);
  end;
end;

procedure StartStorageSync;
begin
  if (GSync = nil) and AdminConfigured then
    GSync := TStorageSync.Create;
end;

procedure StopStorageSync;
begin
  FreeAndNil(GSync);
end;

end.
