unit TramoConstructionControllerU;

// Obra: as etapas do roteiro, o diario (notas com fotos) e quem escreveu cada nota. Cobre projectConstructionTrackerService do front e a
// funcao project_guest_authors do banco. Tudo roda como a pessoa logada (RunAsUser): as policies e a guarda do banco continuam valendo.
//
// QUEM FAZ O QUE (herdado do banco, nada novo na API):
//  - Etapas: a equipe do escritorio le; criar, mudar, apagar e reordenar e de quem pode trabalhar no projeto (owner/admin/manager ou equipe do
//    projeto, can_work_on_project). O CONVIDADO ativo (cliente ou construtor) le e muda SO o status da etapa (guard_guest_stage_update): a API
//    recusa antes, com a mensagem, qualquer outro campo.
//  - Notas: o escritorio le; escreve quem pode trabalhar no projeto; o convidado ativo le e escreve em nome proprio; alterar e apagar e do autor ou
//    de owner/admin/manager (o convidado nao altera nem apaga).
//
// FOTOS (bucket construction_media, 10 MB, imagens): o Supabase deixava subir quem era do escritorio ou convidado ativo e so o DONO do arquivo
// apagar. Sem storage.objects aqui, a API faz o mesmo: o nome do arquivo leva o id de quem enviou (<projeto>/<usuario>/<hora>_<nome>), so quem pode
// trabalhar no projeto ou o convidado ativo envia, e so quem enviou (ou manager+) apaga uma foto solta. Uma nota so aceita fotos DESTE projeto,
// enviadas pela propria pessoa e que ainda nao estejam em outra nota (senao apagar a nota apagaria a foto de outra pessoa). Apagar ou editar a nota
// leva as fotos junto, DEPOIS de o banco aceitar (linha primeiro, arquivo depois).

interface

uses
  System.SysUtils,
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU,
  TramoFilesControllerU;

type
  TObraController = class(TFileController)
  protected
    // 42501 do banco -> 403 com a mensagem da tela (equipe) ou do convidado
    procedure RenderObraException(const E: Exception; const AGuest: Boolean);
  end;

  [MVCPath('/api/v1/construction')]
  TConstructionController = class(TObraController)
  public
    // GET ?project_id= -> etapas por order_index (a equipe do escritorio e o convidado ativo do projeto)
    [MVCPath('/stages')]
    [MVCHTTPMethod([httpGET])]
    procedure ListStages;

    // POST { project_id, template_id } -> as etapas do projeto. Idempotente: se o projeto ja tem etapas devolve as que existem (200) sem copiar de novo;
    // senao copia as do roteiro, todas "pending" (201)
    [MVCPath('/stages/instantiate')]
    [MVCHTTPMethod([httpPOST])]
    procedure Instantiate;

    // POST { project_id, ids: [todas as etapas do projeto, na ordem nova] } -> etapas. Tudo ou nada.
    [MVCPath('/stages/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure Reorder;

    // POST { project_id, name, order_index? } -> 201 + etapa; sem order_index entra depois da ultima
    [MVCPath('/stages')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddStage;

    // PATCH { name?, order_index?, status?, start_date?, end_date? } -> etapa. O convidado so manda status.
    [MVCPath('/stages/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateStage;

    [MVCPath('/stages/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveStage;

    // GET ?project_id=&stage_id= -> notas, mais novas primeiro, cada uma com author { full_name, avatar_url, kind: team | client | builder }
    [MVCPath('/notes')]
    [MVCHTTPMethod([httpGET])]
    procedure ListNotes;

    // POST { project_id, stage_id?, content, image_urls? } -> 201 + nota (com author)
    [MVCPath('/notes')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddNote;

    // PATCH { content?, stage_id?, image_urls? } -> nota. As fotos que saem da lista saem do disco depois.
    [MVCPath('/notes/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateNote;

    // DELETE -> apaga a nota e as fotos dela
    [MVCPath('/notes/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveNote;

    // GET ?project_id= -> [{ user_id, name, kind }] dos autores de nota (convidados ativos e equipe com nota); nunca devolve e-mail
    [MVCPath('/authors')]
    [MVCHTTPMethod([httpGET])]
    procedure Authors;
  end;

  [MVCPath('/api/v1/construction/images')]
  TConstructionImagesController = class(TObraController)
  public
    // POST ?project_id=&name= com a imagem no corpo -> 201 { bucket, path, url, size }. `path` e o que a nota guarda em image_urls.
    [MVCPath('/upload')]
    [MVCHTTPMethod([httpPOST])]
    procedure Upload;

    // DELETE ?path= -> { deleted }. So foto solta (que nenhuma nota usa): a que sobrou de uma nota que nao saiu. deleted=false se o caminho nao e nosso
    // ou o arquivo ja nao existia.
    [MVCPath]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveImage;
  end;

implementation

uses
  System.JSON,
  System.StrUtils,
  Fwk.Database,
  TramoDbU,
  TramoFinanceCoreU,
  TramoGlobalsU,
  TramoPermissionsU,
  TramoQueryU,
  TramoStorageU,
  TramoUsageU,
  TramoUtilU;

const
  OBRA_NO_PERMISSION = 'Sem permiss\u00e3o para editar a obra deste projeto \u2014 s\u00f3 quem est\u00e1 na equipe do projeto e owner, admin e manager editam.';
  NOTE_NO_PERMISSION = 'Sem permiss\u00e3o para mudar esta nota \u2014 s\u00f3 quem escreveu e owner, admin e manager mudam.';
  GUEST_STAGE_ONLY = 'Convidado s\u00f3 pode alterar o status da etapa.';
  GUEST_NO_PERMISSION = 'Sem permiss\u00e3o para alterar esta etapa.';
  GUEST_NO_ACCESS = 'Voc\u00ea n\u00e3o tem acesso ativo a este projeto.';
  STAGE_NOT_FOUND = 'Etapa n\u00e3o encontrada.';
  NOTE_NOT_FOUND = 'Nota n\u00e3o encontrada.';
  PROJECT_NOT_FOUND = 'Projeto n\u00e3o encontrado.';
  IMAGE_IN_USE = 'Esta foto ainda faz parte de uma nota. Edite ou apague a nota para remov\u00ea-la.';
  IMAGE_NOT_OWNER = 'S\u00f3 quem enviou a foto (ou owner, admin e manager) pode remov\u00ea-la.';
  IMAGE_NO_PERMISSION = 'Sem permiss\u00e3o para enviar fotos neste projeto.';

  MAX_NOTE_IMAGES = 20;
  MAX_NOTE_CHARS = 20000;

  STAGE_COLUMNS = 's.id, s.project_id, s.office_id, s.name, s.order_index, s.status, s.start_date, s.end_date, s.created_at, s.updated_at';
  STAGE_JSON = 'CAST(to_jsonb(s) AS text) AS j';

  // quem escreveu a nota: equipe (profiles) ou convidado, pela funcao DEFINER do banco (o convidado nao enxerga profiles). Uma consulta por tela.
  AUTHOR_JSON =
    'CASE WHEN au.user_id IS NULL THEN NULL ELSE jsonb_build_object(''full_name'', au.name, ''avatar_url'', pr.avatar_url, ''kind'', au.kind) END';

function StageFields: TArray<TPatchField>;
begin
  SetLength(Result, 5);
  Result[0] := PF('name', pkText);
  Result[1] := PF('order_index', pkNumber);
  Result[2] := PF('status', pkText);
  Result[3] := PF('start_date', pkTimestamp);
  Result[4] := PF('end_date', pkTimestamp);
end;

function IsStageStatus(const AText: string): Boolean;
begin
  Result := (AText = 'pending') or (AText = 'in_progress') or (AText = 'completed') or (AText = 'blocked');
end;

function StagesOf(const ATx: IFwkTransaction; const AProject: string): TJSONValue;
begin
  Result := QueryJson(ATx, SqlList('SELECT ' + STAGE_COLUMNS + ' FROM public.project_construction_stages s WHERE s.project_id = CAST(:p AS uuid)',
    'x.order_index, x.created_at, x.id'), [TFwkParam.Create('p', AProject)]);
end;

// A nota (com o autor) ou JSON null
function NoteOne(const ATx: IFwkTransaction; const AId: string): TJSONValue;
begin
  Result := QueryJson(ATx, 'SELECT CAST(to_jsonb(n) || jsonb_build_object(''author'', ' + AUTHOR_JSON + ') AS text) AS j ' +
    'FROM public.project_construction_notes n ' +
    'LEFT JOIN (SELECT a.user_id, a.name, a.kind FROM public.project_guest_authors((SELECT n2.project_id FROM public.project_construction_notes n2 ' +
    'WHERE n2.id = CAST(:id AS uuid))) a) au ON au.user_id = n.user_id LEFT JOIN public.profiles pr ON pr.id = n.user_id ' +
    'WHERE n.id = CAST(:id AS uuid)', [TFwkParam.Create('id', AId)]);
end;

// O texto de uma lista de fotos em JSON, para o ARRAY(SELECT jsonb_array_elements_text(...)) do image_urls (text[])
function ImagesJson(const APaths: TArray<string>): string;
var
  LArr: TJSONArray;
  LPath: string;
begin
  LArr := TJSONArray.Create;
  try
    for LPath in APaths do
      LArr.Add(LPath);
    Result := LArr.ToJSON;
  finally
    LArr.Free;
  end;
end;

function Contains(const AList: TArray<string>; const AValue: string): Boolean;
var
  LItem: string;
begin
  Result := False;
  for LItem in AList do
    if LItem = AValue then
      Exit(True);
end;

// Alguma OUTRA nota do projeto usa esta foto? (o caminho puro, ou a URL completa antiga do Supabase terminando nele)
function ImageReferenced(const ATx: IFwkTransaction; const AProject, APath, AExceptNote: string): Boolean;
var
  LSql: string;
  LParams: TArray<TFwkParam>;
begin
  LSql := 'SELECT 1 AS x FROM public.project_construction_notes n WHERE n.project_id = CAST(:p AS uuid) AND EXISTS (SELECT 1 FROM unnest(n.image_urls) u ' +
    'WHERE u = CAST(:path AS text) OR right(u, length(CAST(:path AS text)) + 1) = ''/'' || CAST(:path AS text))';
  if AExceptNote = '' then
    LParams := [TFwkParam.Create('p', AProject), TFwkParam.Create('path', APath)]
  else
  begin
    LSql := LSql + ' AND n.id <> CAST(:nid AS uuid)';
    LParams := [TFwkParam.Create('p', AProject), TFwkParam.Create('path', APath), TFwkParam.Create('nid', AExceptNote)];
  end;
  Result := RowExists(ATx, LSql, LParams);
end;

// O primeiro trecho do caminho e o projeto e o segundo, quem enviou
function SegmentOf(const APath: string; const AIndex: Integer): string;
var
  LSegs: TArray<string>;
begin
  LSegs := APath.Split(['/']);
  if AIndex < Length(LSegs) then
    Result := LSegs[AIndex]
  else
    Result := '';
end;

// Confere as fotos de uma nota e devolve os caminhos puros, sem repetir. AKeep = as que a nota ja tinha (valem como estao, mesmo as antigas).
// As NOVAS tem de ser deste projeto, enviadas por AUser, existir no disco e nao estar em outra nota.
function CheckNoteImages(const ATx: IFwkTransaction; const AProject, AUser, ANoteId: string; const AImages: TJSONArray;
  const AKeep: TArray<string>): TArray<string>;
var
  I: Integer;
  LItem: TJSONValue;
  LPath: string;
begin
  SetLength(Result, 0);
  if AImages = nil then
    Exit;
  if AImages.Count > MAX_NOTE_IMAGES then
    raise ETramoHttp.Create(400, 'VAL-IMAGES', Format(Pt('Uma nota aceita at\u00e9 %d fotos'), [MAX_NOTE_IMAGES]));
  for I := 0 to AImages.Count - 1 do
  begin
    LItem := AImages.Items[I];
    { TJSONNumber herda de TJSONString no Delphi: numero nao e caminho }
    if (not (LItem is TJSONString)) or (LItem is TJSONNumber) then
      raise ETramoHttp.Create(400, 'VAL-IMAGES', Pt('image_urls deve ser uma lista de caminhos de foto (texto)'));
    LPath := NormalizeStoredPath('construction_media', TJSONString(LItem).Value);
    if LPath = '' then
      raise ETramoHttp.Create(400, 'NOTE-IMAGE-INVALID', Pt('Uma das fotos tem um caminho inv\u00e1lido.'));
    if not StartsText(AProject + '/', LPath) then
      raise ETramoHttp.Create(422, 'NOTE-IMAGE-PROJECT', Pt('Uma das fotos n\u00e3o pertence a este projeto.'));
    if Contains(Result, LPath) then
      Continue;
    if not Contains(AKeep, LPath) then
    begin
      if not SameText(SegmentOf(LPath, 1), AUser) then
        raise ETramoHttp.Create(403, 'NOTE-IMAGE-OWNER', Pt('S\u00f3 \u00e9 poss\u00edvel anexar fotos que voc\u00ea mesmo enviou para este projeto.'));
      if not StorageExists('construction_media', LPath) then
        raise ETramoHttp.Create(422, 'NOTE-IMAGE-MISSING', Pt('Uma das fotos n\u00e3o foi encontrada: envie-a de novo.'));
      if ImageReferenced(ATx, AProject, LPath, ANoteId) then
        raise ETramoHttp.Create(409, 'NOTE-IMAGE-USED', Pt('Uma das fotos j\u00e1 est\u00e1 em outra nota.'));
    end;
    SetLength(Result, Length(Result) + 1);
    Result[High(Result)] := LPath;
  end;
end;

// As fotos de uma nota como caminhos puros (so as deste projeto: linha antiga pode trazer o que quiser, e apagar o arquivo dos outros nao pode)
function NoteImagesOf(const AJson: TJSONValue): TArray<string>;
var
  LItem: TJSONValue;
begin
  SetLength(Result, 0);
  if not (AJson is TJSONArray) then
    Exit;
  for LItem in TJSONArray(AJson) do
    if LItem is TJSONString then
    begin
      SetLength(Result, Length(Result) + 1);
      Result[High(Result)] := NormalizeStoredPath('construction_media', TJSONString(LItem).Value);
    end;
end;

// Das fotos que saem, as que podem ir do disco: do projeto e sem nenhuma outra nota usando
function Deletable(const ATx: IFwkTransaction; const AProject, ANoteId: string; const ARemoved: TArray<string>): TArray<string>;
var
  LPath: string;
begin
  SetLength(Result, 0);
  for LPath in ARemoved do
    if (LPath <> '') and StartsText(AProject + '/', LPath) and not ImageReferenced(ATx, AProject, LPath, ANoteId) then
    begin
      SetLength(Result, Length(Result) + 1);
      Result[High(Result)] := LPath;
    end;
end;

// Pode trabalhar no projeto (equipe) ou e convidado ativo dele
function CanUseProject(const ATx: IFwkTransaction; const AProject: string): Boolean;
begin
  Result := RowExists(ATx, 'SELECT 1 AS x WHERE public.can_work_on_project(CAST(:p AS uuid)) OR EXISTS (SELECT 1 FROM public.project_guests g ' +
    'WHERE g.project_id = CAST(:p AS uuid) AND g.user_id = auth.uid() AND g.status = ''active'')', [TFwkParam.Create('p', AProject)]);
end;

{ ---------- base ---------- }

procedure TObraController.RenderObraException(const E: Exception; const AGuest: Boolean);
var
  LMsg: string;
begin
  if PgSqlState(E) = '42501' then
  begin
    if AGuest then
    begin
      LMsg := PgMessage(E);
      if Pos('Convidado', LMsg) = 1 then
        RenderFail(403, 'GUEST-STAGE-STATUS-ONLY', LMsg)
      else
        RenderFail(403, 'GUEST-NO-PERMISSION', Pt(GUEST_NO_PERMISSION));
    end
    else
      RenderFail(403, 'OBRA-NO-PERMISSION', Pt(OBRA_NO_PERMISSION));
  end
  else
    RenderException(E);
end;

{ ---------- etapas ---------- }

procedure TConstructionController.ListStages;
var
  LCaller: TTramoCaller;
  LProject: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LProject := QueryUuid('project_id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        LResult := StagesOf(ATx, LProject);
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

procedure TConstructionController.Instantiate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject, LTemplate: string;
  LResult: TJSONValue;
  LCreated, LGuest: Boolean;
begin
  LBody := nil;
  LResult := nil;
  LCreated := False;
  LGuest := False;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['project_id', 'template_id']);
    LProject := BodyUuid(LBody, 'project_id');
    LTemplate := BodyUuid(LBody, 'template_id');
    if (LProject = '') or (LTemplate = '') then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Informe o projeto (project_id) e o roteiro de obra (template_id)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        LGuest := MyOfficeId(ATx) = '';
        { duas telas ao mesmo tempo nao copiam o roteiro duas vezes }
        AdvisoryLock(ATx, 'construction_stages:' + LProject);
        LResult := StagesOf(ATx, LProject);
        if (LResult is TJSONArray) and (TJSONArray(LResult).Count > 0) then
          Exit;
        FreeAndNil(LResult);
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.projects p WHERE p.id = CAST(:p AS uuid) AND p.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('p', LProject)]) then
          raise ETramoHttp.Create(404, 'PROJECT-NOT-FOUND', Pt(PROJECT_NOT_FOUND));
        { roteiro vazio nao pode virar um 201 para quem nem pode editar a obra }
        if not RowExists(ATx, 'SELECT 1 AS x WHERE public.can_work_on_project(CAST(:p AS uuid))', [TFwkParam.Create('p', LProject)]) then
          raise ETramoHttp.Create(403, 'OBRA-NO-PERMISSION', Pt(OBRA_NO_PERMISSION));
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.construction_templates t WHERE t.id = CAST(:t AS uuid)', [TFwkParam.Create('t', LTemplate)]) then
          raise ETramoHttp.Create(404, 'TEMPLATE-NOT-FOUND', Pt('Roteiro de obra n\u00e3o encontrado.'));
        GDb.Execute('INSERT INTO public.project_construction_stages (project_id, office_id, name, order_index, status) ' +
          'SELECT CAST(:p AS uuid), ' + MY_OFFICE + ', s.name, s.order_index, ''pending'' FROM public.construction_template_stages s ' +
          'WHERE s.construction_template_id = CAST(:t AS uuid) ORDER BY s.order_index, s.created_at, s.id',
          [TFwkParam.Create('p', LProject), TFwkParam.Create('t', LTemplate)], ATx);
        LResult := StagesOf(ATx, LProject);
        LCreated := True;
      end);
    if LCreated then
      RenderCreated(LResult)
    else
      RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderObraException(E, LGuest);
    end;
  end;
  LBody.Free;
end;

procedure TConstructionController.AddStage;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject, LName, LOrderSql: string;
  LOrder: Integer;
  LParams: TArray<TFwkParam>;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['project_id', 'name', 'order_index']);
    LProject := BodyUuid(LBody, 'project_id');
    if LProject = '' then
      raise ETramoHttp.Create(400, 'VAL-PROJECT', Pt('Informe o projeto da etapa (project_id)'));
    LName := Trim(JsonStr(LBody, 'name'));
    if (LName = '') or (Length(LName) > 200) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Informe o nome da etapa (at\u00e9 200 caracteres)'));
    if BodyHas(LBody, 'order_index') and not BodyInt(LBody, 'order_index', LOrder) then
      raise ETramoHttp.Create(400, 'VAL-ORDER', Pt('order_index deve ser um n\u00famero'));
    if BodyHas(LBody, 'order_index') then
    begin
      LOrderSql := 'CAST(:o AS integer)';
      LParams := [TFwkParam.Create('p', LProject), TFwkParam.Create('n', LName), TFwkParam.Create('o', IntToStr(LOrder))];
    end
    else
    begin
      { depois da ultima etapa, como o front }
      LOrderSql := '(SELECT coalesce(max(s2.order_index), -1) + 1 FROM public.project_construction_stages s2 WHERE s2.project_id = CAST(:p AS uuid))';
      LParams := [TFwkParam.Create('p', LProject), TFwkParam.Create('n', LName)];
    end;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        AdvisoryLock(ATx, 'construction_stages:' + LProject);
        LResult := QueryJson(ATx, 'INSERT INTO public.project_construction_stages AS s (project_id, office_id, name, order_index, status) ' +
          'VALUES (CAST(:p AS uuid), ' + MY_OFFICE + ', :n, ' + LOrderSql + ', ''pending'') RETURNING ' + STAGE_JSON, LParams);
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderObraException(E, False);
    end;
  end;
  LBody.Free;
end;

procedure TConstructionController.Reorder;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject: string;
  LIds: TJSONArray;
  LValue: TJSONValue;
  LItem: TJSONValue;
  LSeen: TArray<string>;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['project_id', 'ids']);
    LProject := BodyUuid(LBody, 'project_id');
    LValue := LBody.GetValue('ids');
    if (LProject = '') or not (LValue is TJSONArray) or (TJSONArray(LValue).Count = 0) then
      raise ETramoHttp.Create(400, 'VAL-IDS', Pt('Informe o projeto (project_id) e a lista de etapas na ordem nova (ids)'));
    LIds := TJSONArray(LValue);
    SetLength(LSeen, 0);
    for LItem in LIds do
    begin
      if not (LItem is TJSONString) or not IsUuid(TJSONString(LItem).Value) then
        raise ETramoHttp.Create(400, 'VAL-IDS', Pt('ids deve ser uma lista de identificadores de etapa'));
      if Contains(LSeen, LowerCase(TJSONString(LItem).Value)) then
        raise ETramoHttp.Create(422, 'STAGE-IDS', Pt('Cada etapa deve aparecer uma vez s\u00f3 na lista.'));
      SetLength(LSeen, Length(LSeen) + 1);
      LSeen[High(LSeen)] := LowerCase(TJSONString(LItem).Value);
    end;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LTotal, LChanged: Integer;
        LRow: TFwkRow;
        LIdsJson: string;
      begin
        AdvisoryLock(ATx, 'construction_stages:' + LProject);
        LTotal := 0;
        if GDb.QueryOne('SELECT CAST(count(*) AS text) AS n FROM public.project_construction_stages s WHERE s.project_id = CAST(:p AS uuid)',
          [TFwkParam.Create('p', LProject)], LRow, ATx) then
          try
            LTotal := StrToIntDef(VarText(LRow['n']), 0);
          finally
            LRow.Free;
          end;
        if not RowExists(ATx, 'SELECT 1 AS x WHERE public.can_work_on_project(CAST(:p AS uuid))', [TFwkParam.Create('p', LProject)]) then
          raise ETramoHttp.Create(403, 'OBRA-NO-PERMISSION', Pt(OBRA_NO_PERMISSION));
        if LTotal <> Length(LSeen) then
          raise ETramoHttp.Create(422, 'STAGE-IDS', Pt('Envie todas as etapas do projeto, cada uma uma vez, na ordem nova.'));
        LIdsJson := ImagesJson(LSeen);
        LChanged := GDb.Execute('UPDATE public.project_construction_stages s SET order_index = o.pos - 1, updated_at = now() ' +
          'FROM jsonb_array_elements_text(CAST(:ids AS jsonb)) WITH ORDINALITY AS o(id, pos) ' +
          'WHERE s.id = CAST(o.id AS uuid) AND s.project_id = CAST(:p AS uuid)', [TFwkParam.Create('ids', LIdsJson), TFwkParam.Create('p', LProject)], ATx);
        { uma id que nao e deste projeto (ou nao existe) deixa de fora uma etapa: nada e gravado }
        if LChanged <> LTotal then
          raise ETramoHttp.Create(422, 'STAGE-IDS', Pt('Alguma etapa da lista n\u00e3o \u00e9 deste projeto.'));
        LResult := StagesOf(ATx, LProject);
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderObraException(E, False);
    end;
  end;
  LBody.Free;
end;

procedure TConstructionController.UpdateStage;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LSet: string;
  LValue: TJSONValue;
  LParams: TArray<TFwkParam>;
  LResult: TJSONValue;
  LGuest: Boolean;
begin
  LBody := nil;
  LResult := nil;
  LGuest := False;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    TrimRequired(LBody, 'name', 200);
    LValue := LBody.GetValue('status');
    if (LValue <> nil) and (not (LValue is TJSONString) or not IsStageStatus(TJSONString(LValue).Value)) then
      raise ETramoHttp.Create(400, 'VAL-STATUS', Pt('Status inv\u00e1lido: use pending, in_progress, completed ou blocked'));
    LSet := BuildPatch(LBody, StageFields, LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', LId);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LPair: TJSONPair;
      begin
        LGuest := MyOfficeId(ATx) = '';
        { o convidado so muda o status: a guarda do banco recusaria o resto; aqui a recusa vem antes, com a mensagem }
        if LGuest then
          for LPair in LBody do
            if (LPair.JsonString.Value <> 'status') and not SameText(LPair.JsonString.Value, 'updated_at') then
              raise ETramoHttp.Create(403, 'GUEST-STAGE-STATUS-ONLY', Pt(GUEST_STAGE_ONLY));
        LResult := QueryJson(ATx, 'UPDATE public.project_construction_stages AS s SET ' + LSet + ', updated_at = now() WHERE s.id = CAST(:id AS uuid) ' +
          'RETURNING ' + STAGE_JSON, LParams);
        if LResult is TJSONNull then
        begin
          { a linha existe mas a policy nao deixou, ou nao existe (ou e de outro escritorio) }
          if RowExists(ATx, 'SELECT 1 AS x FROM public.project_construction_stages s WHERE s.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)]) then
          begin
            if LGuest then
              raise ETramoHttp.Create(403, 'GUEST-NO-PERMISSION', Pt(GUEST_NO_PERMISSION));
            raise ETramoHttp.Create(403, 'OBRA-NO-PERMISSION', Pt(OBRA_NO_PERMISSION));
          end;
          raise ETramoHttp.Create(404, 'STAGE-NOT-FOUND', Pt(STAGE_NOT_FOUND));
        end;
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderObraException(E, LGuest);
    end;
  end;
  LBody.Free;
end;

procedure TConstructionController.RemoveStage;
var
  LCaller: TTramoCaller;
  LId: string;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        { as notas da etapa ficam, sem etapa (ON DELETE SET NULL) }
        LResult := QueryJson(ATx, 'DELETE FROM public.project_construction_stages s WHERE s.id = CAST(:id AS uuid) ' +
          'RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
        begin
          if RowExists(ATx, 'SELECT 1 AS x FROM public.project_construction_stages s WHERE s.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)]) then
            raise ETramoHttp.Create(403, 'OBRA-NO-PERMISSION', Pt(OBRA_NO_PERMISSION));
          raise ETramoHttp.Create(404, 'STAGE-NOT-FOUND', Pt(STAGE_NOT_FOUND));
        end;
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderObraException(E, False);
    end;
  end;
end;

{ ---------- notas ---------- }

procedure TConstructionController.ListNotes;
var
  LCaller: TTramoCaller;
  LProject, LStage, LSql: string;
  LParams: TArray<TFwkParam>;
  LResult: TJSONValue;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LProject := QueryUuid('project_id');
    LStage := LowerCase(Trim(Context.Request.QueryStringParam('stage_id')));
    if (LStage <> '') and not IsUuid(LStage) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('stage_id inv\u00e1lido'));
    LSql := 'SELECT CAST(coalesce(jsonb_agg(to_jsonb(n) || jsonb_build_object(''author'', ' + AUTHOR_JSON + ') ORDER BY n.created_at DESC, n.id), ' +
      'CAST(''[]'' AS jsonb)) AS text) AS j FROM public.project_construction_notes n ' +
      'LEFT JOIN (SELECT a.user_id, a.name, a.kind FROM public.project_guest_authors(CAST(:p AS uuid)) a) au ON au.user_id = n.user_id ' +
      'LEFT JOIN public.profiles pr ON pr.id = n.user_id WHERE n.project_id = CAST(:p AS uuid)';
    LParams := [TFwkParam.Create('p', LProject)];
    if LStage <> '' then
    begin
      LSql := LSql + ' AND n.stage_id = CAST(:s AS uuid)';
      LParams := [TFwkParam.Create('p', LProject), TFwkParam.Create('s', LStage)];
    end;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        LResult := QueryJson(ATx, LSql, LParams);
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

procedure TConstructionController.AddNote;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject, LContent, LStage, LStageSql: string;
  LImagesValue: TJSONValue;
  LGuest: Boolean;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  LGuest := False;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['project_id', 'stage_id', 'content', 'image_urls']);
    LProject := BodyUuid(LBody, 'project_id');
    if LProject = '' then
      raise ETramoHttp.Create(400, 'VAL-PROJECT', Pt('Informe o projeto da nota (project_id)'));
    LContent := Trim(JsonStr(LBody, 'content'));
    if (LContent = '') or (Length(LContent) > MAX_NOTE_CHARS) then
      raise ETramoHttp.Create(400, 'VAL-CONTENT', Format(Pt('Escreva o texto da nota (at\u00e9 %d caracteres)'), [MAX_NOTE_CHARS]));
    LStage := BodyUuid(LBody, 'stage_id');
    LImagesValue := LBody.GetValue('image_urls');
    if (LImagesValue <> nil) and not (LImagesValue is TJSONNull) and not (LImagesValue is TJSONArray) then
      raise ETramoHttp.Create(400, 'VAL-IMAGES', Pt('image_urls deve ser uma lista de caminhos de foto (texto)'));
    if LStage = '' then
      LStageSql := 'NULL'
    else
      LStageSql := 'CAST(:s AS uuid)';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LImages: TArray<string>;
        LParams: TArray<TFwkParam>;
        LInserted: TJSONValue;
        LId: string;
      begin
        LGuest := MyOfficeId(ATx) = '';
        if (LStage <> '') and not RowExists(ATx, 'SELECT 1 AS x FROM public.project_construction_stages s WHERE s.id = CAST(:s AS uuid) ' +
          'AND s.project_id = CAST(:p AS uuid)', [TFwkParam.Create('s', LStage), TFwkParam.Create('p', LProject)]) then
          raise ETramoHttp.Create(422, 'REF-STAGE', Pt('A etapa escolhida n\u00e3o existe neste projeto.'));
        if LImagesValue is TJSONArray then
          LImages := CheckNoteImages(ATx, LProject, LCaller.UserId, '', TJSONArray(LImagesValue), nil)
        else
          SetLength(LImages, 0);
        LParams := [TFwkParam.Create('p', LProject), TFwkParam.Create('c', LContent), TFwkParam.Create('imgs', ImagesJson(LImages))];
        if LStage <> '' then
        begin
          SetLength(LParams, 4);
          LParams[3] := TFwkParam.Create('s', LStage);
        end;
        { escritorio: o de quem escreve (equipe) ou o do convite (convidado); a policy confere os dois }
        LInserted := QueryJson(ATx, 'INSERT INTO public.project_construction_notes AS n (project_id, office_id, stage_id, user_id, content, image_urls) ' +
          'VALUES (CAST(:p AS uuid), coalesce(' + MY_OFFICE + ', (SELECT g.office_id FROM public.project_guests g WHERE g.project_id = CAST(:p AS uuid) ' +
          'AND g.user_id = auth.uid() AND g.status = ''active'' LIMIT 1)), ' + LStageSql + ', auth.uid(), :c, ' +
          'ARRAY(SELECT jsonb_array_elements_text(CAST(:imgs AS jsonb)))) RETURNING CAST(jsonb_build_object(''id'', n.id) AS text) AS j', LParams);
        try
          LId := JsonStr(LInserted as TJSONObject, 'id');
        finally
          LInserted.Free;
        end;
        LResult := NoteOne(ATx, LId);
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if (PgSqlState(E) = '42501') and LGuest then
        RenderFail(403, 'GUEST-NO-PERMISSION', Pt(GUEST_NO_ACCESS))
      else
        RenderObraException(E, False);
    end;
  end;
  LBody.Free;
end;

procedure TConstructionController.UpdateNote;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LContent, LStage: string;
  LHasContent, LHasStage, LHasImages: Boolean;
  LImagesValue: TJSONValue;
  LResult: TJSONValue;
  LToDelete: TArray<string>;
  LPath: string;
begin
  LBody := nil;
  LResult := nil;
  SetLength(LToDelete, 0);
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['content', 'stage_id', 'image_urls']);
    LHasContent := LBody.GetValue('content') <> nil;
    LHasStage := LBody.GetValue('stage_id') <> nil;
    LImagesValue := LBody.GetValue('image_urls');
    LHasImages := LImagesValue <> nil;
    if not (LHasContent or LHasStage or LHasImages) then
      raise ETramoHttp.Create(400, 'VAL-EMPTY', Pt('Nenhum campo para alterar'));
    LContent := '';
    if LHasContent then
    begin
      LContent := Trim(JsonStr(LBody, 'content'));
      if (LContent = '') or (Length(LContent) > MAX_NOTE_CHARS) then
        raise ETramoHttp.Create(400, 'VAL-CONTENT', Format(Pt('Escreva o texto da nota (at\u00e9 %d caracteres)'), [MAX_NOTE_CHARS]));
    end;
    LStage := BodyUuid(LBody, 'stage_id');
    if LHasImages and not (LImagesValue is TJSONArray) then
      raise ETramoHttp.Create(400, 'VAL-IMAGES', Pt('image_urls deve ser uma lista de caminhos de foto (texto)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LProject, LSet, LOut: string;
        LCurrent: TJSONValue;
        LKeep, LNow, LRemoved: TArray<string>;
        LParams: TArray<TFwkParam>;
        LUpdated: TJSONValue;
      begin
        if not GDb.QueryOne('SELECT CAST(n.project_id AS text) AS project_id, CAST(to_jsonb(n.image_urls) AS text) AS imgs ' +
          'FROM public.project_construction_notes n WHERE n.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOTE-NOT-FOUND', Pt(NOTE_NOT_FOUND));
        try
          LProject := VarText(LRow['project_id']);
          LCurrent := TJSONObject.ParseJSONValue(VarText(LRow['imgs']));
        finally
          LRow.Free;
        end;
        try
          LKeep := NoteImagesOf(LCurrent);
        finally
          LCurrent.Free;
        end;
        if LHasStage and (LStage <> '') and not RowExists(ATx, 'SELECT 1 AS x FROM public.project_construction_stages s WHERE s.id = CAST(:s AS uuid) ' +
          'AND s.project_id = CAST(:p AS uuid)', [TFwkParam.Create('s', LStage), TFwkParam.Create('p', LProject)]) then
          raise ETramoHttp.Create(422, 'REF-STAGE', Pt('A etapa escolhida n\u00e3o existe neste projeto.'));
        LSet := 'updated_at = now()';
        LParams := [TFwkParam.Create('id', LId)];
        if LHasContent then
        begin
          LSet := LSet + ', content = :c';
          SetLength(LParams, Length(LParams) + 1);
          LParams[High(LParams)] := TFwkParam.Create('c', LContent);
        end;
        if LHasStage then
          if LStage = '' then
            LSet := LSet + ', stage_id = NULL'
          else
          begin
            LSet := LSet + ', stage_id = CAST(:s AS uuid)';
            SetLength(LParams, Length(LParams) + 1);
            LParams[High(LParams)] := TFwkParam.Create('s', LStage);
          end;
        SetLength(LNow, 0);
        if LHasImages then
        begin
          LNow := CheckNoteImages(ATx, LProject, LCaller.UserId, LId, TJSONArray(LImagesValue), LKeep);
          LSet := LSet + ', image_urls = ARRAY(SELECT jsonb_array_elements_text(CAST(:imgs AS jsonb)))';
          SetLength(LParams, Length(LParams) + 1);
          LParams[High(LParams)] := TFwkParam.Create('imgs', ImagesJson(LNow));
        end;
        LUpdated := QueryJson(ATx, 'UPDATE public.project_construction_notes AS n SET ' + LSet + ' WHERE n.id = CAST(:id AS uuid) ' +
          'RETURNING CAST(jsonb_build_object(''id'', n.id) AS text) AS j', LParams);
        try
          { visivel mas nao alteravel: so o autor e owner/admin/manager mudam }
          if LUpdated is TJSONNull then
            raise ETramoHttp.Create(403, 'NOTE-NO-PERMISSION', Pt(NOTE_NO_PERMISSION));
        finally
          LUpdated.Free;
        end;
        if LHasImages then
        begin
          SetLength(LRemoved, 0);
          for LOut in LKeep do
            if not Contains(LNow, LOut) then
            begin
              SetLength(LRemoved, Length(LRemoved) + 1);
              LRemoved[High(LRemoved)] := LOut;
            end;
          LToDelete := Deletable(ATx, LProject, LId, LRemoved);
        end;
        LResult := NoteOne(ATx, LId);
      end);
    { a nota ja foi gravada: agora as fotos que sairam dela }
    for LPath in LToDelete do
      StorageDelete('construction_media', LPath);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderObraException(E, False);
    end;
  end;
  LBody.Free;
end;

procedure TConstructionController.RemoveNote;
var
  LCaller: TTramoCaller;
  LId, LPath: string;
  LToDelete: TArray<string>;
begin
  SetLength(LToDelete, 0);
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LProject: string;
        LCurrent, LDeleted: TJSONValue;
        LImages: TArray<string>;
      begin
        if not GDb.QueryOne('SELECT CAST(n.project_id AS text) AS project_id, CAST(to_jsonb(n.image_urls) AS text) AS imgs ' +
          'FROM public.project_construction_notes n WHERE n.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOTE-NOT-FOUND', Pt(NOTE_NOT_FOUND));
        try
          LProject := VarText(LRow['project_id']);
          LCurrent := TJSONObject.ParseJSONValue(VarText(LRow['imgs']));
        finally
          LRow.Free;
        end;
        try
          LImages := NoteImagesOf(LCurrent);
        finally
          LCurrent.Free;
        end;
        { primeiro a linha: se o banco recusar (so o autor e manager+ apagam), as fotos ficam }
        LDeleted := QueryJson(ATx, 'DELETE FROM public.project_construction_notes n WHERE n.id = CAST(:id AS uuid) ' +
          'RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j', [TFwkParam.Create('id', LId)]);
        try
          if LDeleted is TJSONNull then
            raise ETramoHttp.Create(403, 'NOTE-NO-PERMISSION', Pt(NOTE_NO_PERMISSION));
        finally
          LDeleted.Free;
        end;
        LToDelete := Deletable(ATx, LProject, LId, LImages);
      end);
    for LPath in LToDelete do
      StorageDelete('construction_media', LPath);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderObraException(E, False);
  end;
end;

procedure TConstructionController.Authors;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList('SELECT a.user_id, a.name, a.kind FROM public.project_guest_authors(CAST(:p AS uuid)) a',
      'x.name, x.user_id'), [TFwkParam.Create('p', QueryUuid('project_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

{ ---------- fotos ---------- }

procedure TConstructionImagesController.Upload;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LProject, LName, LMime, LPath: string;
  LBytes: TBytes;
  LGuest: Boolean;
begin
  try
    LCaller := Authenticate;
    LProject := QueryUuid('project_id');
    LName := UploadName;
    LBytes := ReadUpload('construction_media', LBucket, LMime);
    RequireStorageSpace(LCaller.UserId, LProject, Length(LBytes));
    LGuest := False;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        LGuest := MyOfficeId(ATx) = '';
        if not CanUseProject(ATx, LProject) then
        begin
          if LGuest then
            raise ETramoHttp.Create(403, 'GUEST-NO-PERMISSION', Pt(GUEST_NO_ACCESS));
          raise ETramoHttp.Create(403, 'OBRA-NO-PERMISSION', Pt(IMAGE_NO_PERMISSION));
        end;
        // Bloco 10 do v1: o convidado so envia ao diario se o plano do escritorio tem "Obra no portal"
        if LGuest and not RowExists(ATx, 'SELECT 1 AS x WHERE public.guest_portal_allows_object(''construction_media'', CAST(:n AS text)) IS TRUE',
          [TFwkParam.Create('n', LProject + '/' + LCaller.UserId + '/x')]) then
          raise ETramoHttp.Create(403, 'GUEST-NO-PERMISSION', Pt(GUEST_NO_ACCESS));
      end);
    { o nome leva quem enviou: e o que deixa so ele (ou manager+) apagar a foto solta }
    LPath := LProject + '/' + LCaller.UserId + '/' + UploadStamp + '_' + SafeFileName(LName);
    StoragePut('construction_media', LPath, LBytes);
    RenderCreated(TJSONObject.Create.AddPair('bucket', 'construction_media').AddPair('path', LPath).AddPair('url', LPath)
      .AddPair('size', TJSONNumber.Create(Length(LBytes))));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TConstructionImagesController.RemoveImage;
var
  LCaller: TTramoCaller;
  LPath, LProject: string;
  LDelete, LExisted: Boolean;
begin
  try
    LCaller := Authenticate;
    LPath := NormalizeStoredPath('construction_media', Context.Request.QueryStringParam('path'));
    LProject := SegmentOf(LPath, 0);
    { nao e caminho nosso (ou nao tem projeto): nada a apagar, como o front espera }
    if (LPath = '') or (Pos('/', LPath) = 0) or not IsUuid(LProject) then
    begin
      RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(False)));
      Exit;
    end;
    LDelete := False;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        if not CanUseProject(ATx, LProject) then
          raise ETramoHttp.Create(403, 'OBRA-NO-PERMISSION', Pt(IMAGE_NO_PERMISSION));
        if ImageReferenced(ATx, LProject, LPath, '') then
          raise ETramoHttp.Create(409, 'IMAGE-IN-USE', Pt(IMAGE_IN_USE));
        { so quem enviou apaga; manager+ apaga qualquer uma (inclusive as antigas, sem dono no nome) }
        if not (SameText(SegmentOf(LPath, 1), LCaller.UserId) or HasRule(ATx, rlProjectsManage)) then
          raise ETramoHttp.Create(403, 'IMAGE-NOT-OWNER', Pt(IMAGE_NOT_OWNER));
        LDelete := True;
      end);
    LExisted := LDelete and StorageExists('construction_media', LPath);
    if LExisted then
      StorageDelete('construction_media', LPath);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(LExisted)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
