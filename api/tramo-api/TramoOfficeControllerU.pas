unit TramoOfficeControllerU;

// Escritorio: dados e marca, horario de funcionamento, cor de cada pessoa no calendario e setores (com as colunas).
// O escritorio e SEMPRE o da pessoa logada (public.get_my_office_id()); id de escritorio no corpo ou na URL nao existe.
// Quem escreve o que e decidido pelas policies do banco (ex.: offices_update_owner_admin) e pela tabela
// TramoPermissionsU, que cobre o que a UI restringe e o banco nao (setores: owner/admin/manager).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/office')]
  TOfficeController = class(TTramoController)
  public
    // GET -> { id, name, cnpj, address, logo_url, primary_color, role_labels }
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure GetOffice;

    // PATCH { name?, cnpj?, address?, logo_url?, primary_color?, role_labels? } (owner/admin, pela policy)
    [MVCPath]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateOffice;

    // GET -> { stages: [...] } as etapas do funil de vendas (as padrao se o escritorio nunca salvou)
    [MVCPath('/crm-funnel')]
    [MVCHTTPMethod([httpGET])]
    procedure CrmFunnel;

    // PUT { stages: [...] } (owner/admin/manager, pela policy de office_crm_funnel); pelo menos uma etapa
    [MVCPath('/crm-funnel')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetCrmFunnel;

    // POST { from, to } -> { moved }: as propostas da etapa from (sem diferenciar maiusculas) passam para a etapa to (a
    //   etapa renomeada ou removida no editor do funil, v1). So a gestao, pela regra de projects.
    [MVCPath('/crm-funnel/move')]
    [MVCHTTPMethod([httpPOST])]
    procedure MoveCrmStage;

    // GET -> { start_hour, end_hour } (padrao 8 e 20)
    [MVCPath('/business-hours')]
    [MVCHTTPMethod([httpGET])]
    procedure BusinessHours;

    // PUT { start_hour, end_hour } (owner/admin/manager)
    [MVCPath('/business-hours')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetBusinessHours;

    // GET -> { "<profile_id>": hue }
    [MVCPath('/member-colors')]
    [MVCHTTPMethod([httpGET])]
    procedure MemberColors;

    // PUT { hue } (0 a 360, owner/admin/manager)
    [MVCPath('/member-colors/($profileId)')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetMemberColor;

    [MVCPath('/member-colors/($profileId)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure ResetMemberColor;

    [MVCPath('/sectors')]
    [MVCHTTPMethod([httpGET])]
    procedure Sectors;

    // POST { name, color? } -> 201 (owner/admin/manager)
    [MVCPath('/sectors')]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateSector;

    [MVCPath('/sectors/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure Sector;

    // PATCH { name?, color? }
    [MVCPath('/sectors/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateSector;

    // DELETE ?mode=keep_tasks|cascade (obrigatorio). Tudo numa transacao so: ou apaga tudo ou nao muda nada.
    [MVCPath('/sectors/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure DeleteSector;

    [MVCPath('/sectors/($id)/columns')]
    [MVCHTTPMethod([httpGET])]
    procedure SectorColumns;

    // POST { title, order_index? } -> 201
    [MVCPath('/sectors/($id)/columns')]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateSectorColumn;

    // PATCH { title } -> a coluna do setor (so coluna de setor)
    [MVCPath('/sector-columns/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateSectorColumn;

    // POST { items: [{ id, order_index }] } -> { updated }: a ordem nova das abas (setores), tudo ou nada
    [MVCPath('/sectors/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReorderSectors;

    // POST { items: [{ id, order_index }] } -> { updated }: a ordem nova das colunas de um setor, tudo ou nada
    [MVCPath('/sector-columns/reorder')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReorderSectorColumns;

    [MVCPath('/sector-columns/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure DeleteSectorColumn;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoBillingU,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoProjectCoreU,
  TramoQueryU,
  TramoUtilU;

const
  OFFICE_FIELDS: array[0..6] of string = ('id', 'name', 'cnpj', 'address', 'logo_url', 'primary_color', 'role_labels');
  SECTOR_FIELDS: array[0..6] of string = ('id', 'office_id', 'name', 'color', 'order_index', 'created_by', 'created_at');
  COLUMN_FIELDS: array[0..3] of string = ('id', 'title', 'order_index', 'sector_id');
  MY_OFFICE = 'public.get_my_office_id()';

  // Colunas (project_columns) do setor que vao ser tratadas no apagar; tarefas ligadas a elas pelo column_id.
  SECTOR_COLUMN_IDS = '(SELECT id FROM public.project_columns WHERE sector_id = CAST(:id AS uuid) ' +
    'AND office_id = public.get_my_office_id())';

function IsHexColor(const AText: string): Boolean;
var
  I: Integer;
begin
  Result := (Length(AText) = 7) and (AText[1] = '#');
  if Result then
    for I := 2 to 7 do
      if not CharInSet(AText[I], ['0'..'9', 'a'..'f', 'A'..'F']) then
        Exit(False);
end;

procedure TOfficeController.GetOffice;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      SqlOne('SELECT ' + ColumnList('o', OFFICE_FIELDS) + ' FROM public.offices o WHERE o.id = ' + MY_OFFICE), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.UpdateOffice;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet: string;
  LValue, LSaved: TJSONValue;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    TrimRequired(LBody, 'name', 200);
    LValue := LBody.GetValue('primary_color');
    if (LValue is TJSONString) and not IsHexColor(TJSONString(LValue).Value) then
      raise ETramoHttp.Create(400, 'VAL-COLOR', Pt('A cor deve estar no formato #RRGGBB'));
    LValue := LBody.GetValue('logo_url');
    if (LValue is TJSONString) and (Length(TJSONString(LValue).Value) > 2048) then
      raise ETramoHttp.Create(400, 'VAL-LOGO', Pt('Endere\u00e7o da logo grande demais'));
    LSet := BuildPatch(LBody, [PF('name', pkText), PF('cnpj', pkText), PF('address', pkText),
      PF('logo_url', pkText), PF('primary_color', pkText), PF('role_labels', pkJson)], LParams);
    { A policy offices_update_owner_admin esconde a linha de quem nao pode: sem linha = sem permissao. }
    LSaved := JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.offices AS o SET ' + LSet + ' WHERE o.id = ' + MY_OFFICE + ' RETURNING ' +
      ReturningJson('o', OFFICE_FIELDS), LParams, True);
    { o nome novo aparece na cobranca (assinaturas, cobrancas e nota) }
    if LBody.GetValue('name') <> nil then
      NotifyOfficeName(JsonStr(TJSONObject(LSaved), 'id'), JsonStr(TJSONObject(LSaved), 'name'));
    RenderOk(LSaved);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.CrmFunnel;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''stages'', coalesce(NULLIF(f.stages, CAST(''[]'' AS jsonb)), CAST(:def AS jsonb))) ' +
      'AS text) AS j FROM (SELECT 1) d LEFT JOIN public.office_crm_funnel f ON f.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('def', DefaultCrmStages)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.MoveCrmStage;
var
  LCaller: TTramoCaller;
  LBody, LResult: TJSONObject;
  LFrom, LTo: string;
  LCount: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LFrom := Trim(JsonStr(LBody, 'from'));
    LTo := Trim(JsonStr(LBody, 'to'));
    if (LFrom = '') or (LTo = '') or (Length(LTo) > 80) then
      raise ETramoHttp.Create(400, 'VAL-STAGES', Pt('Informe a etapa de origem e a de destino'));
    LCount := ExecAsUser(LCaller.UserId, rlProjectsManage,
      'UPDATE public.projects p SET stage = :t WHERE p.office_id = public.get_my_office_id() AND lower(p.stage) = lower(:f)',
      [TFwkParam.Create('t', LTo), TFwkParam.Create('f', LFrom)]);
    LResult := TJSONObject.Create;
    LResult.AddPair('moved', TJSONNumber.Create(LCount));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.SetCrmFunnel;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LIn, LOut: TJSONArray;
  LItem: TJSONValue;
  LText: string;
begin
  LBody := nil;
  LOut := TJSONArray.Create;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if not (LBody.GetValue('stages') is TJSONArray) then
      raise ETramoHttp.Create(400, 'VAL-STAGES', Pt('Informe stages: uma lista de etapas'));
    LIn := TJSONArray(LBody.GetValue('stages'));
    for LItem in LIn do
    begin
      if not (LItem is TJSONString) then
        raise ETramoHttp.Create(400, 'VAL-STAGES', Pt('Cada etapa deve ser um texto'));
      LText := Trim(TJSONString(LItem).Value);
      if LText = '' then
        Continue;
      if Length(LText) > 80 then
        raise ETramoHttp.Create(400, 'VAL-STAGES', Pt('Etapa com mais de 80 caracteres'));
      LOut.Add(LText);
    end;
    if (LOut.Count = 0) or (LOut.Count > 30) then
      raise ETramoHttp.Create(400, 'VAL-STAGES', Pt('O funil precisa de 1 a 30 etapas'));
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.office_crm_funnel AS f (office_id, stages, updated_by, updated_at) VALUES (' + MY_OFFICE +
      ', CAST(:s AS jsonb), auth.uid(), now()) ON CONFLICT (office_id) DO UPDATE SET stages = EXCLUDED.stages, ' +
      'updated_by = EXCLUDED.updated_by, updated_at = now() ' +
      'RETURNING CAST(jsonb_build_object(''stages'', f.stages) AS text) AS j', [TFwkParam.Create('s', LOut.ToJSON)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LOut.Free;
  LBody.Free;
end;

procedure TOfficeController.BusinessHours;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''start_hour'', coalesce(b.start_hour, 8), ''end_hour'', coalesce(b.end_hour, 20)) ' +
      'AS text) AS j FROM (SELECT 1) d LEFT JOIN public.office_business_hours b ON b.office_id = ' + MY_OFFICE, nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.SetBusinessHours;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LStart, LEnd: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if not (BodyInt(LBody, 'start_hour', LStart) and BodyInt(LBody, 'end_hour', LEnd))
      or (LStart < 0) or (LEnd > 24) or (LStart >= LEnd) then
      raise ETramoHttp.Create(400, 'VAL-HOURS', Pt('Hor\u00e1rio inv\u00e1lido: informe start_hour e end_hour, de 0 a 24, com o in\u00edcio antes do fim'));
    RenderOk(JsonAsUser(LCaller.UserId, rlOfficeConfig,
      'INSERT INTO public.office_business_hours (office_id, start_hour, end_hour, updated_at) ' +
      'VALUES (' + MY_OFFICE + ', CAST(:s AS smallint), CAST(:e AS smallint), now()) ' +
      'ON CONFLICT (office_id) DO UPDATE SET start_hour = EXCLUDED.start_hour, end_hour = EXCLUDED.end_hour, ' +
      'updated_at = now() RETURNING CAST(jsonb_build_object(''start_hour'', start_hour, ''end_hour'', end_hour) AS text) AS j',
      [TFwkParam.Create('s', LStart), TFwkParam.Create('e', LEnd)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.MemberColors;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_object_agg(CAST(c.profile_id AS text), c.hue), jsonb_build_object()) AS text) AS j ' +
      'FROM public.office_member_colors c WHERE c.office_id = ' + MY_OFFICE, nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.SetMemberColor;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LHue: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if not BodyInt(LBody, 'hue', LHue) or (LHue < 0) or (LHue > 360) then
      raise ETramoHttp.Create(400, 'VAL-HUE', Pt('A cor (hue) deve ser um n\u00famero de 0 a 360'));
    { So pessoa do proprio escritorio: o SELECT em profiles ja passa pela RLS e pelo filtro do escritorio. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlOfficeConfig,
      'INSERT INTO public.office_member_colors (office_id, profile_id, hue, updated_at) ' +
      'SELECT p.office_id, p.id, CAST(:h AS smallint), now() FROM public.profiles p ' +
      'WHERE p.id = CAST(:pid AS uuid) AND p.office_id = ' + MY_OFFICE + ' ' +
      'ON CONFLICT (office_id, profile_id) DO UPDATE SET hue = EXCLUDED.hue, updated_at = now() ' +
      'RETURNING CAST(jsonb_build_object(''profile_id'', profile_id, ''hue'', hue) AS text) AS j',
      [TFwkParam.Create('h', LHue), TFwkParam.Create('pid', PathUuid('profileId'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.ResetMemberColor;
var
  LCaller: TTramoCaller;
  LDeleted: Integer;
begin
  try
    LCaller := Authenticate;
    LDeleted := ExecAsUser(LCaller.UserId, rlOfficeConfig,
      'DELETE FROM public.office_member_colors WHERE office_id = ' + MY_OFFICE + ' AND profile_id = CAST(:pid AS uuid)',
      [TFwkParam.Create('pid', PathUuid('profileId'))]);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONNumber.Create(LDeleted)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.Sectors;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + ColumnList('s', SECTOR_FIELDS) + ' FROM public.office_sectors s WHERE s.office_id = ' + MY_OFFICE,
      'x.order_index ASC'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.Sector;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { task_count: quantas tarefas ha nas colunas do setor (a pagina do Escritorio contava no navegador) }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, SqlOne(
      'SELECT ' + ColumnList('s', SECTOR_FIELDS) + ', (SELECT count(*) FROM public.project_tasks t WHERE t.office_id = ' + MY_OFFICE +
      ' AND t.column_id IN (SELECT c.id FROM public.project_columns c WHERE c.sector_id = s.id)) AS task_count ' +
      'FROM public.office_sectors s WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.CreateSector;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LName, LColor: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LName := Trim(JsonStr(LBody, 'name'));
    LColor := Trim(JsonStr(LBody, 'color'));
    if (LName = '') or (Length(LName) > 100) then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome do setor \u00e9 obrigat\u00f3rio (at\u00e9 100 caracteres)'));
    if Length(LColor) > 32 then
      raise ETramoHttp.Create(400, 'VAL-COLOR', Pt('Cor inv\u00e1lida'));
    { O proximo order_index e calculado na mesma instrucao do INSERT. }
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlSectorsWrite,
      'INSERT INTO public.office_sectors AS s (office_id, name, color, order_index, created_by) ' +
      'SELECT ' + MY_OFFICE + ', CAST(:name AS text), NULLIF(CAST(:color AS text), ''''), coalesce((SELECT max(z.order_index) + 1 ' +
      'FROM public.office_sectors z WHERE z.office_id = ' + MY_OFFICE + '), 0), auth.uid() ' +
      'RETURNING ' + ReturningJson('s', SECTOR_FIELDS),
      [TFwkParam.Create('name', LName), TFwkParam.Create('color', LColor)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.UpdateSector;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LParams: TArray<TFwkParam>;
  LSet: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    TrimRequired(LBody, 'name', 100);
    LSet := BuildPatch(LBody, [PF('name', pkText), PF('color', pkText)], LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', PathUuid('id'));
    RenderOk(JsonAsUserFound(LCaller.UserId, rlSectorsWrite,
      'UPDATE public.office_sectors AS s SET ' + LSet + ' WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' +
      MY_OFFICE + ' RETURNING ' + ReturningJson('s', SECTOR_FIELDS), LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.DeleteSector;
var
  LCaller: TTramoCaller;
  LId, LMode: string;
  LDeleted: Integer;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LMode := Trim(Context.Request.QueryStringParam('mode'));
    if (LMode <> 'keep_tasks') and (LMode <> 'cascade') then
      raise ETramoHttp.Create(400, 'VAL-MODE', Pt('Informe mode=keep_tasks ou mode=cascade'));
    LDeleted := 0;
    { Uma transacao so (o front de hoje faz em varias idas ao banco e pode parar no meio):
        keep_tasks  as tarefas das colunas do setor viram avulsas (perdem projeto e coluna, ficam com o responsavel)
        cascade     apaga checklists, tarefas, colunas e o setor, nessa ordem }
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlSectorsWrite);
        if LMode = 'keep_tasks' then
          GDb.Execute('UPDATE public.project_tasks SET project_id = NULL, column_id = NULL WHERE column_id IN ' +
            SECTOR_COLUMN_IDS + ' AND office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)], ATx)
        else
        begin
          GDb.Execute('DELETE FROM public.task_checklists WHERE task_id IN (SELECT t.id FROM public.project_tasks t ' +
            'WHERE t.column_id IN ' + SECTOR_COLUMN_IDS + ' AND t.office_id = ' + MY_OFFICE + ')',
            [TFwkParam.Create('id', LId)], ATx);
          GDb.Execute('DELETE FROM public.project_tasks WHERE column_id IN ' + SECTOR_COLUMN_IDS +
            ' AND office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)], ATx);
        end;
        GDb.Execute('DELETE FROM public.project_columns WHERE sector_id = CAST(:id AS uuid) AND office_id = ' + MY_OFFICE,
          [TFwkParam.Create('id', LId)], ATx);
        LDeleted := GDb.Execute('DELETE FROM public.office_sectors WHERE id = CAST(:id AS uuid) AND office_id = ' + MY_OFFICE,
          [TFwkParam.Create('id', LId)], ATx);
        if LDeleted = 0 then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Setor n\u00e3o encontrado ou sem permiss\u00e3o'));
      end);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.SectorColumns;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT ' + ColumnList('c', COLUMN_FIELDS) + ' FROM public.project_columns c WHERE c.sector_id = CAST(:id AS uuid) ' +
      'AND c.office_id = ' + MY_OFFICE, 'x.order_index ASC'), [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TOfficeController.CreateSectorColumn;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LTitle: string;
  LOrder: Integer;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LTitle := Trim(JsonStr(LBody, 'title'));
    if (LTitle = '') or (Length(LTitle) > 100) then
      raise ETramoHttp.Create(400, 'VAL-TITLE', Pt('O t\u00edtulo da coluna \u00e9 obrigat\u00f3rio (at\u00e9 100 caracteres)'));
    if not BodyInt(LBody, 'order_index', LOrder) then
      LOrder := 0;
    { O setor tem que ser do escritorio: o INSERT sai de um SELECT no setor. }
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlSectorsWrite,
      'INSERT INTO public.project_columns AS c (sector_id, title, order_index, office_id, user_id) ' +
      'SELECT s.id, CAST(:title AS text), CAST(:ord AS integer), s.office_id, auth.uid() FROM public.office_sectors s ' +
      'WHERE s.id = CAST(:id AS uuid) AND s.office_id = ' + MY_OFFICE + ' RETURNING ' + ReturningJson('c', COLUMN_FIELDS),
      [TFwkParam.Create('title', LTitle), TFwkParam.Create('ord', LOrder), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.UpdateSectorColumn;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LTitle: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LTitle := Trim(JsonStr(LBody, 'title'));
    if (LTitle = '') or (Length(LTitle) > 120) then
      raise ETramoHttp.Create(400, 'VAL-TITLE', Pt('O nome da coluna n\u00e3o pode ficar vazio (at\u00e9 120 caracteres)'));
    RenderOk(JsonAsUserFound(LCaller.UserId, rlSectorsWrite,
      'UPDATE public.project_columns c SET title = :t WHERE c.id = CAST(:id AS uuid) AND c.sector_id IS NOT NULL ' +
      'AND c.office_id = ' + MY_OFFICE + ' RETURNING CAST(jsonb_build_object(''id'', c.id, ''title'', c.title, ''order_index'', c.order_index, ' +
      '''sector_id'', c.sector_id) AS text) AS j', [TFwkParam.Create('t', LTitle), TFwkParam.Create('id', PathUuid('id'))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

// Grava order_index de cada item, numa transacao (tudo ou nada); 403 se algum nao foi gravado.
function ReorderRows(const AUserId, ATable, AExtra: string; const ABody: TJSONObject): TJSONObject;
var
  LList: TJSONValue;
  LCount: Integer;
begin
  LList := ABody.GetValue('items');
  if not (LList is TJSONArray) or (TJSONArray(LList).Count > 500) then
    raise ETramoHttp.Create(400, 'VAL-LIST', Pt('items deve ser uma lista (at\u00e9 500 itens)'));
  LCount := 0;
  RunAsUser(GDb, AUserId,
    procedure(const ATx: IFwkTransaction)
    var
      LItem: TJSONValue;
      LOrder: Integer;
    begin
      RequireRule(ATx, rlSectorsWrite);
      for LItem in TJSONArray(LList) do
      begin
        if not (LItem is TJSONObject) or not IsUuid(JsonStr(TJSONObject(LItem), 'id')) or not BodyInt(TJSONObject(LItem), 'order_index', LOrder) then
          raise ETramoHttp.Create(400, 'VAL-LIST', Pt('Cada item precisa de id e order_index'));
        if GDb.Execute('UPDATE public.' + ATable + ' r SET order_index = CAST(:o AS integer) WHERE r.id = CAST(:id AS uuid) ' +
          'AND r.office_id = ' + MY_OFFICE + AExtra, [TFwkParam.Create('o', IntToStr(LOrder)), TFwkParam.Create('id', JsonStr(TJSONObject(LItem), 'id'))], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para mudar a ordem.'));
        Inc(LCount);
      end;
    end);
  Result := TJSONObject.Create;
  Result.AddPair('updated', TJSONNumber.Create(LCount));
end;

procedure TOfficeController.ReorderSectors;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(ReorderRows(LCaller.UserId, 'office_sectors', '', LBody));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.ReorderSectorColumns;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(ReorderRows(LCaller.UserId, 'project_columns', ' AND r.sector_id IS NOT NULL', LBody));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TOfficeController.DeleteSectorColumn;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { So coluna de setor (sector_id preenchido): as colunas de projeto ficam com a rota de projetos. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlSectorsWrite,
      'DELETE FROM public.project_columns WHERE id = CAST(:id AS uuid) AND sector_id IS NOT NULL ' +
      'AND office_id = ' + MY_OFFICE + ' RETURNING CAST(jsonb_build_object(''deleted'', true) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
