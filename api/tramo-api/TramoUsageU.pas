unit TramoUsageU;

// Metricas de uso e consumo por escritorio, e o limite de armazenamento (migrations 019 e 021, docs/METRICAS.md).
//
// - Cada requisicao so soma num contador na memoria; uma thread grava o lote a cada tramo.usage_flush_s (60 s). Nenhuma
//   requisicao espera o banco por causa disso.
// - "Acao" (o que conta como uso) e abrir uma tela do app ou gravar algo. Buscar dados nao conta: uma aba esquecida
//   aberta atualiza sozinha e faria o escritorio parecer ativo.
// - O tamanho de cada arquivo entra na lista quando e gravado e sai quando e apagado (ganchos do TramoStorageU); uma
//   conferencia diaria lista o que existe de verdade e corrige.
// - RequireStorageSpace tem que ser chamada FORA de transacao (abre a sua): o pool nao enfileira.

interface

uses
  System.SysUtils,
  System.JSON;

{ ARouted: a requisicao chegou a uma rota que existe (endereco inventado nao entra no detalhe por rota). }
procedure NoteRequest(const AUserId, AMethod, APath: string; const AStatus: Integer; const ARouted: Boolean);
procedure NoteScreen(const AUserId, AScreen: string);
{ A tela de cadastro foi aberta por um navegador sem conta. AVisitor e o codigo ao acaso dele: conta uma vez so (no
  banco). O IP so serve de teto contra quem inventa codigos, e nao e gravado. }
procedure NoteSignupView(const AIp, AVisitor: string);
{ Grava o que esta pendente (arquivos, uso e cadastro). }
procedure FlushUsage;
{ 409 STORAGE-FULL se o arquivo passaria do limite do plano mais a margem. AProjectId ('' se nao houver) so serve ao
  convidado de um projeto. }
procedure RequireStorageSpace(const AUserId, AProjectId: string; const ANewBytes: Int64);
{ used_bytes, limit_bytes (null = sem limite), margin_percent e state (none, ok, near, over, blocked). Quem chama libera. }
function StorageStateJson(const AUserId: string): TJSONObject;
{ GB usados (2 casas), para a tela da assinatura. }
function StorageGbUsed(const AUserId: string): Double;

procedure StartUsage;
procedure StopUsage;

implementation

uses
  System.Classes,
  System.SyncObjs,
  System.DateUtils,
  System.Math,
  System.Generics.Collections,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoStorageU,
  TramoS3U,
  TramoUtilU;

const
  MAX_SCREENS_PER_PERSON = 40;
  { por pessoa entre duas gravacoes; o que passar disso so entra no total }
  MAX_ROUTES_PER_PERSON = 120;
  GIB = 1073741824;
  SCAN_EVERY_S = 24 * 60 * 60;

type
  TRouteUse = record
    Requests, Errors: Integer;
  end;

  TPersonUse = class
    FirstMs, LastMs: Int64;
    ActFirstMs, ActLastMs: Int64;
    Requests, Errors, Actions: Integer;
    Screens: TDictionary<string, Integer>;
    Routes: TDictionary<string, TRouteUse>;
    constructor Create;
    destructor Destroy; override;
  end;

  TStorageOp = record
    Op, Key: string;
    Bytes: Int64;
  end;

  TUsageThread = class(TThread)
  private
    FWake: TEvent;
  protected
    procedure Execute; override;
  public
    constructor Create;
    destructor Destroy; override;
    procedure Stop;
  end;

var
  GLock: TCriticalSection;      // protege os acumuladores
  GWriteLock: TCriticalSection; // um grava por vez, para a ordem das operacoes de arquivo nao se perder
  GPeople: TObjectDictionary<string, TPersonUse>;
  GOps: TList<TStorageOp>;
  GScanOps: TList<TStorageOp>;  // o que aconteceu durante uma conferencia (reaplicado depois dela)
  GScanning: Boolean;
  GSignupIps: TDictionary<string, Integer>;  // codigos novos por IP no dia
  GSignupDay: string;
  GSignupVisitors: TDictionary<string, Boolean>;  // codigos a gravar
  GThread: TUsageThread;

constructor TPersonUse.Create;
begin
  inherited;
  Screens := TDictionary<string, Integer>.Create;
  Routes := TDictionary<string, TRouteUse>.Create;
end;

destructor TPersonUse.Destroy;
begin
  Routes.Free;
  Screens.Free;
  inherited;
end;

function NowMs: Int64;
begin
  Result := DateTimeToUnix(TTimeZone.Local.ToUniversalTime(Now), True) * 1000 + MilliSecondOf(Now);
end;

// Com GLock.
function PersonOf(const AUserId: string; const ANow: Int64): TPersonUse;
begin
  if not GPeople.TryGetValue(AUserId, Result) then
  begin
    Result := TPersonUse.Create;
    Result.FirstMs := ANow;
    GPeople.Add(AUserId, Result);
  end;
  Result.LastMs := ANow;
end;

// Com GLock.
procedure CountAction(const APerson: TPersonUse; const ANow: Int64);
begin
  if APerson.Actions = 0 then
    APerson.ActFirstMs := ANow;
  APerson.ActLastMs := ANow;
  Inc(APerson.Actions);
end;

function IsActionRequest(const AMethod, APath: string; const AStatus: Integer): Boolean;
begin
  Result := (AStatus < 400) and (SameText(AMethod, 'POST') or SameText(AMethod, 'PUT') or SameText(AMethod, 'PATCH') or
    SameText(AMethod, 'DELETE'))
    { entrar, sair e renovar a sessao, e os links de arquivo que a tela renova sozinha, nao sao uso }
    and not APath.StartsWith('/api/v1/auth/') and not APath.StartsWith('/api/v1/files/sign')
    and not APath.StartsWith('/api/v1/integration/');
end;

// "GET /tasks/:id": o endereco sem o prefixo, com :id no lugar de tudo que nao for nome de rota (so letras minusculas e
// hifen). Assim nenhum id, codigo ou link de convite vai para a contagem.
function RouteName(const AMethod, APath: string): string;
const
  PREFIX = '/api/v1/';
var
  LPart: string;
  LFixed: Boolean;
  C: Char;
begin
  Result := '';
  for LPart in Copy(APath, Length(PREFIX) + 1, MaxInt).Split(['/'], TStringSplitOptions.ExcludeEmpty) do
  begin
    LFixed := Length(LPart) <= 30;
    for C in LPart do
      if not CharInSet(C, ['a'..'z', '-']) then
        LFixed := False;
    if LFixed then
      Result := Result + '/' + LPart
    else
      Result := Result + '/:id';
  end;
  if (Result = '') or (Length(Result) > 140) then
    Exit('');
  Result := UpperCase(AMethod) + ' ' + Result;
end;

procedure NoteRequest(const AUserId, AMethod, APath: string; const AStatus: Integer; const ARouted: Boolean);
var
  LPerson: TPersonUse;
  LNow: Int64;
  LRoute: string;
  LUse: TRouteUse;
begin
  if (AUserId = '') or (GPeople = nil) or APath.StartsWith('/api/v1/usage/') then
    Exit;
  LRoute := '';
  if ARouted and APath.StartsWith('/api/v1/') then
    LRoute := RouteName(AMethod, APath);
  LNow := NowMs;
  GLock.Enter;
  try
    LPerson := PersonOf(AUserId, LNow);
    Inc(LPerson.Requests);
    if AStatus >= 500 then
      Inc(LPerson.Errors);
    if LRoute <> '' then
    begin
      LUse := Default(TRouteUse);
      if LPerson.Routes.TryGetValue(LRoute, LUse) or (LPerson.Routes.Count < MAX_ROUTES_PER_PERSON) then
      begin
        Inc(LUse.Requests);
        if AStatus >= 500 then
          Inc(LUse.Errors);
        LPerson.Routes.AddOrSetValue(LRoute, LUse);
      end;
    end;
    if IsActionRequest(AMethod, APath, AStatus) then
      CountAction(LPerson, LNow);
  finally
    GLock.Leave;
  end;
end;

procedure NoteScreen(const AUserId, AScreen: string);
var
  LPerson: TPersonUse;
  LNow: Int64;
  LCount: Integer;
begin
  if (AUserId = '') or (AScreen = '') or (GPeople = nil) then
    Exit;
  LNow := NowMs;
  GLock.Enter;
  try
    LPerson := PersonOf(AUserId, LNow);
    CountAction(LPerson, LNow);
    if LPerson.Screens.TryGetValue(AScreen, LCount) then
      LPerson.Screens[AScreen] := LCount + 1
    else if LPerson.Screens.Count < MAX_SCREENS_PER_PERSON then
      LPerson.Screens.Add(AScreen, 1);
  finally
    GLock.Leave;
  end;
end;

procedure NoteSignupView(const AIp, AVisitor: string);
const
  { um escritorio inteiro pode sair pelo mesmo IP }
  MAX_PER_IP = 30;
var
  LDay: string;
  LCount: Integer;
begin
  if GSignupIps = nil then
    Exit;
  LDay := FormatDateTime('yyyy-mm-dd', Now);
  GLock.Enter;
  try
    if LDay <> GSignupDay then
    begin
      GSignupDay := LDay;
      GSignupIps.Clear;
    end;
    if GSignupVisitors.ContainsKey(AVisitor) then
      Exit;
    LCount := 0;
    GSignupIps.TryGetValue(AIp, LCount);
    { tetos para os mapas nao crescerem sem fim numa varredura }
    if (LCount < MAX_PER_IP) and (GSignupIps.Count < 20000) and (GSignupVisitors.Count < 20000) then
    begin
      GSignupIps.AddOrSetValue(AIp, LCount + 1);
      GSignupVisitors.Add(AVisitor, True);
    end;
  finally
    GLock.Leave;
  end;
end;

procedure CallJson(const ASql, AJson: string);
begin
  RunAsAdmin(GDb,
    procedure(const ATx: IFwkTransaction)
    var
      LRow: TFwkRow;
    begin
      if GDb.QueryOne(ASql, [TFwkParam.Create('j', AJson)], LRow, ATx) then
        LRow.Free;
    end);
end;

function OpsJson(const AOps: TList<TStorageOp>): string;
var
  LArray: TJSONArray;
  LOp: TStorageOp;
begin
  LArray := TJSONArray.Create;
  try
    for LOp in AOps do
      LArray.AddElement(TJSONObject.Create.AddPair('op', LOp.Op).AddPair('key', LOp.Key)
        .AddPair('bytes', TJSONNumber.Create(LOp.Bytes)));
    Result := LArray.ToJSON;
  finally
    LArray.Free;
  end;
end;

function PeopleJson(const APeople: TObjectDictionary<string, TPersonUse>): string;
var
  LArray, LRoutes: TJSONArray;
  LItem, LScreens: TJSONObject;
  LPair: TPair<string, TPersonUse>;
  LScreen: TPair<string, Integer>;
  LRoute: TPair<string, TRouteUse>;
begin
  LArray := TJSONArray.Create;
  try
    for LPair in APeople do
    begin
      LScreens := TJSONObject.Create;
      for LScreen in LPair.Value.Screens do
        LScreens.AddPair(LScreen.Key, TJSONNumber.Create(LScreen.Value));
      LRoutes := TJSONArray.Create;
      for LRoute in LPair.Value.Routes do
        LRoutes.AddElement(TJSONObject.Create.AddPair('route', LRoute.Key)
          .AddPair('n', TJSONNumber.Create(LRoute.Value.Requests)).AddPair('e', TJSONNumber.Create(LRoute.Value.Errors)));
      LItem := TJSONObject.Create;
      LItem.AddPair('u', LPair.Key);
      LItem.AddPair('first_ms', TJSONNumber.Create(LPair.Value.FirstMs));
      LItem.AddPair('requests', TJSONNumber.Create(LPair.Value.Requests));
      LItem.AddPair('errors', TJSONNumber.Create(LPair.Value.Errors));
      LItem.AddPair('actions', TJSONNumber.Create(LPair.Value.Actions));
      LItem.AddPair('act_first_ms', TJSONNumber.Create(LPair.Value.ActFirstMs));
      LItem.AddPair('act_last_ms', TJSONNumber.Create(LPair.Value.ActLastMs));
      LItem.AddPair('screens', LScreens);
      LItem.AddPair('routes', LRoutes);
      LArray.AddElement(LItem);
    end;
    Result := LArray.ToJSON;
  finally
    LArray.Free;
  end;
end;

// Com GWriteLock.
procedure WriteStorageOps;
var
  LOps: TList<TStorageOp>;
begin
  GLock.Enter;
  try
    if GOps.Count = 0 then
      Exit;
    LOps := GOps;
    GOps := TList<TStorageOp>.Create;
    if GScanning then
      GScanOps.AddRange(LOps);
  finally
    GLock.Leave;
  end;
  try
    try
      CallJson('SELECT CAST(app.record_storage(CAST(:j AS jsonb)) AS text) AS r', OpsJson(LOps));
    except
      { devolve para a frente da fila: a proxima gravacao tenta de novo, na mesma ordem }
      GLock.Enter;
      try
        GOps.InsertRange(0, LOps);
      finally
        GLock.Leave;
      end;
      raise;
    end;
  finally
    LOps.Free;
  end;
end;

procedure FlushUsage;
var
  LPeople: TObjectDictionary<string, TPersonUse>;
  LVisitors: string;
  LId: string;
begin
  if GPeople = nil then
    Exit;
  GWriteLock.Enter;
  try
    WriteStorageOps;
    GLock.Enter;
    try
      LPeople := GPeople;
      GPeople := TObjectDictionary<string, TPersonUse>.Create([doOwnsValues]);
      { ja validados como UUID na rota: podem ir direto para a lista }
      LVisitors := '';
      for LId in GSignupVisitors.Keys do
        LVisitors := LVisitors + ',"' + LId + '"';
      GSignupVisitors.Clear;
    finally
      GLock.Leave;
    end;
    try
      if LPeople.Count > 0 then
        CallJson('SELECT CAST(app.record_usage(CAST(:j AS jsonb)) AS text) AS r', PeopleJson(LPeople));
      if LVisitors <> '' then
        CallJson('SELECT CAST(app.note_signup_visitors(CAST(:j AS jsonb)) AS text) AS r', '[' + Copy(LVisitors, 2, MaxInt) + ']');
    finally
      LPeople.Free;
    end;
  finally
    GWriteLock.Leave;
  end;
end;

procedure QueueOp(const AOp, AKey: string; const ABytes: Int64);
var
  LItem: TStorageOp;
begin
  if GOps = nil then
    Exit;
  LItem.Op := AOp;
  LItem.Key := AKey;
  LItem.Bytes := ABytes;
  GLock.Enter;
  try
    GOps.Add(LItem);
  finally
    GLock.Leave;
  end;
end;

// A lista completa do disco e, se houver, do armazenamento externo. Se o externo nao responder, nada muda.
procedure ScanStorage;
var
  LFiles, LRemoteFiles: TDictionary<string, Int64>;
  LPair: TPair<string, Int64>;
  LExternal: Boolean;
  LRemote: TS3Config;
  LArray: TJSONArray;
  LJson: string;
begin
  GWriteLock.Enter;
  try
    WriteStorageOps;
    GLock.Enter;
    try
      GScanning := True;
      GScanOps.Clear;
    finally
      GLock.Leave;
    end;
  finally
    GWriteLock.Leave;
  end;
  try
    LFiles := TDictionary<string, Int64>.Create;
    try
      StorageScanDisk(LFiles);
      StorageCurrent(LExternal, LRemote);
      if LRemote.Valid then
      begin
        LRemoteFiles := TDictionary<string, Int64>.Create;
        try
          S3List(LRemote, '', LRemoteFiles);
          for LPair in LRemoteFiles do
            if Pos('.tramo-teste-', LPair.Key) = 0 then
              LFiles.AddOrSetValue(LPair.Key, LPair.Value);
        finally
          LRemoteFiles.Free;
        end;
      end;
      LArray := TJSONArray.Create;
      try
        for LPair in LFiles do
          LArray.AddElement(TJSONObject.Create.AddPair('key', LPair.Key).AddPair('bytes', TJSONNumber.Create(LPair.Value)));
        LJson := LArray.ToJSON;
      finally
        LArray.Free;
      end;
    finally
      LFiles.Free;
    end;
    GWriteLock.Enter;
    try
      CallJson('SELECT CAST(app.replace_storage(CAST(:j AS jsonb)) AS text) AS r', LJson);
      { o que entrou ou saiu enquanto a lista era montada }
      if GScanOps.Count > 0 then
        CallJson('SELECT CAST(app.record_storage(CAST(:j AS jsonb)) AS text) AS r', OpsJson(GScanOps));
    finally
      GWriteLock.Leave;
    end;
  finally
    GLock.Enter;
    try
      GScanning := False;
      GScanOps.Clear;
    finally
      GLock.Leave;
    end;
  end;
end;

function ReadState(const AUserId, AProjectId: string; out AUsed, ALimit: Int64; out AMargin: Integer): Boolean;
var
  LText: string;
  LValue: TJSONValue;
begin
  AUsed := 0;
  ALimit := -1;
  AMargin := 5;
  GWriteLock.Enter;
  try
    WriteStorageOps;
  finally
    GWriteLock.Leave;
  end;
  LText := '';
  RunAsAdmin(GDb,
    procedure(const ATx: IFwkTransaction)
    var
      LRow: TFwkRow;
    begin
      if GDb.QueryOne('SELECT CAST(app.storage_state(CAST(:u AS uuid), CAST(NULLIF(:p, '''') AS uuid)) AS text) AS r',
        [TFwkParam.Create('u', AUserId), TFwkParam.Create('p', AProjectId)], LRow, ATx) then
        try
          LText := VarText(LRow['r']);
        finally
          LRow.Free;
        end;
    end);
  LValue := TJSONObject.ParseJSONValue(LText);
  try
    Result := LValue is TJSONObject;
    if not Result then
      Exit;
    AUsed := TJSONObject(LValue).GetValue<Int64>('used_bytes', 0);
    if (TJSONObject(LValue).GetValue('limit_bytes') <> nil) and not (TJSONObject(LValue).GetValue('limit_bytes') is TJSONNull) then
      ALimit := TJSONObject(LValue).GetValue<Int64>('limit_bytes', -1);
    AMargin := TJSONObject(LValue).GetValue<Integer>('margin_percent', 5);
  finally
    LValue.Free;
  end;
end;

function GbText(const ABytes: Int64): string;
begin
  Result := StringReplace(FormatFloat('0.0', ABytes / GIB, TFormatSettings.Invariant), '.', ',', []);
end;

procedure RequireStorageSpace(const AUserId, AProjectId: string; const ANewBytes: Int64);
var
  LUsed, LLimit: Int64;
  LMargin: Integer;
begin
  try
    if not ReadState(AUserId, AProjectId, LUsed, LLimit, LMargin) then
      Exit;
  except
    { a conferencia do espaco nunca impede o envio por falha propria: avisa no log }
    on E: Exception do
    begin
      if GLog <> nil then
        GLog.Warn('espaco: nao foi possivel conferir: ' + E.Message);
      Exit;
    end;
  end;
  if (LLimit < 0) or (LUsed + ANewBytes <= LLimit + (LLimit * LMargin) div 100) then
    Exit;
  raise ETramoHttp.Create(409, 'STORAGE-FULL', Format(Pt('O espa\u00e7o de armazenamento do escrit\u00f3rio acabou (%s de %s GB usados). ' +
    'Apague arquivos que n\u00e3o usa mais ou pe\u00e7a ao Titular para ampliar o plano.'), [GbText(LUsed), GbText(LLimit)]));
end;

function StorageStateJson(const AUserId: string): TJSONObject;
var
  LUsed, LLimit: Int64;
  LMargin: Integer;
  LState: string;
begin
  ReadState(AUserId, '', LUsed, LLimit, LMargin);
  if LLimit < 0 then
    LState := 'none'
  else if LUsed > LLimit + (LLimit * LMargin) div 100 then
    LState := 'blocked'
  else if LUsed > LLimit then
    LState := 'over'
  else if LUsed >= (LLimit * 80) div 100 then
    LState := 'near'
  else
    LState := 'ok';
  Result := TJSONObject.Create;
  Result.AddPair('used_bytes', TJSONNumber.Create(LUsed));
  if LLimit < 0 then
    Result.AddPair('limit_bytes', TJSONNull.Create)
  else
    Result.AddPair('limit_bytes', TJSONNumber.Create(LLimit));
  Result.AddPair('margin_percent', TJSONNumber.Create(LMargin));
  Result.AddPair('state', LState);
end;

function StorageGbUsed(const AUserId: string): Double;
var
  LUsed, LLimit: Int64;
  LMargin: Integer;
begin
  ReadState(AUserId, '', LUsed, LLimit, LMargin);
  Result := RoundTo(LUsed / GIB, -2);
end;

{ TUsageThread }

constructor TUsageThread.Create;
begin
  FWake := TEvent.Create(nil, True, False, '');
  inherited Create(False);
end;

destructor TUsageThread.Destroy;
begin
  FWake.Free;
  inherited;
end;

procedure TUsageThread.Stop;
begin
  Terminate;
  FWake.SetEvent;
  WaitFor;
end;

procedure TUsageThread.Execute;
var
  LFlushS, LElapsed, LNextScan: Integer;
begin
  LFlushS := Max(1, Round(GCfg.GetNumber('tramo.usage_flush_s', 60)));
  LNextScan := Max(1, Round(GCfg.GetNumber('tramo.storage_scan_first_s', 20)));
  LElapsed := 0;
  while not Terminated do
  begin
    FWake.WaitFor(1000);
    if Terminated then
      Break;
    Inc(LElapsed);
    Dec(LNextScan);
    try
      if LElapsed >= LFlushS then
      begin
        LElapsed := 0;
        FlushUsage;
      end;
      if LNextScan <= 0 then
      begin
        LNextScan := SCAN_EVERY_S;
        ScanStorage;
      end;
    except
      on E: Exception do
        if GLog <> nil then
          GLog.Warn('uso: falha ao gravar: ' + E.Message);
    end;
  end;
end;

procedure StartUsage;
begin
  if GThread <> nil then
    Exit;
  OnStoragePut :=
    procedure(AKey: string; ABytes: Int64)
    begin
      QueueOp('put', AKey, ABytes);
    end;
  OnStorageRemoved :=
    procedure(AKey: string; APrefix: Boolean)
    begin
      if APrefix then
        QueueOp('prefix', AKey, 0)
      else
        QueueOp('del', AKey, 0);
    end;
  GThread := TUsageThread.Create;
end;

procedure StopUsage;
begin
  if GThread = nil then
    Exit;
  GThread.Stop;
  FreeAndNil(GThread);
  try
    FlushUsage;
  except
    { encerrando: o que nao couber agora se perde (a conferencia do armazenamento refaz a lista) }
  end;
end;

initialization
  GLock := TCriticalSection.Create;
  GWriteLock := TCriticalSection.Create;
  GPeople := TObjectDictionary<string, TPersonUse>.Create([doOwnsValues]);
  GOps := TList<TStorageOp>.Create;
  GScanOps := TList<TStorageOp>.Create;
  GSignupIps := TDictionary<string, Integer>.Create;
  GSignupVisitors := TDictionary<string, Boolean>.Create;

finalization
  StopUsage;
  FreeAndNil(GSignupIps);
  FreeAndNil(GSignupVisitors);
  FreeAndNil(GScanOps);
  FreeAndNil(GOps);
  FreeAndNil(GPeople);
  FreeAndNil(GWriteLock);
  FreeAndNil(GLock);

end.
