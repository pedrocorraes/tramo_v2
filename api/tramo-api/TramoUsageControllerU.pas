unit TramoUsageControllerU;

// Metricas de uso (migration 019, docs/METRICAS.md).
//
//  POST /api/v1/usage/screen       (logado) o app avisa qual tela abriu: {screen: "/projects/:id"}. So o nome da tela: ids
//                                  sao trocados por :id aqui tambem. 204.
//  POST /api/v1/usage/signup-view  (SEM login) a tela de cadastro foi aberta: {visitor} e um codigo ao acaso que o
//                                  navegador guarda (nenhum dado da pessoa); cada um conta uma vez so. 204.
//  GET  /api/v1/usage/storage      (logado) quanto o escritorio usa: {used_bytes, limit_bytes, margin_percent, state}.
//  GET  /api/v1/usage/plan         (Socio Titular) o que ja foi usado dos itens do plano: {projects_open, projects_total,
//                                  clients_total, client_guests, builder_guests}; cada *_guests = {total, projects,
//                                  max_in_project} (o limite do plano vale por projeto; o revogado nao conta).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/usage')]
  TUsageController = class(TTramoController)
  public
    [MVCPath('/screen')]
    [MVCHTTPMethod([httpPOST])]
    procedure Screen;

    [MVCPath('/signup-view')]
    [MVCHTTPMethod([httpPOST])]
    procedure SignupView;

    [MVCPath('/storage')]
    [MVCHTTPMethod([httpGET])]
    procedure Storage;

    [MVCPath('/plan')]
    [MVCHTTPMethod([httpGET])]
    procedure PlanUsage;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  TramoUsageU,
  TramoPermissionsU,
  TramoQueryU,
  TramoUtilU;

// 36 posicoes, hexadecimal com os quatro hifens no lugar (vai para uma lista JSON sem escape).
function IsUuid(const AText: string): Boolean;
var
  I: Integer;
begin
  Result := Length(AText) = 36;
  if Result then
    for I := 1 to 36 do
      if (I = 9) or (I = 14) or (I = 19) or (I = 24) then
        Result := Result and (AText[I] = '-')
      else
        Result := Result and CharInSet(AText[I], ['0'..'9', 'a'..'f']);
end;

// "/projects/<uuid>/board" -> "/projects/:id/board". Um trecho so passa se for palavra (letras e hifen); o resto e :id.
function CleanScreen(const AText: string): string;
var
  LParts: TArray<string>;
  LPart: string;
  C: Char;
  LWord: Boolean;
  LCount: Integer;
begin
  Result := '';
  if (AText = '') or (Length(AText) > 200) or (AText[1] <> '/') then
    Exit;
  LParts := AText.Split(['/']);
  LCount := 0;
  for LPart in LParts do
  begin
    if LPart = '' then
      Continue;
    Inc(LCount);
    if LCount > 4 then
      Break;
    LWord := Length(LPart) <= 30;
    for C in LPart do
      if not CharInSet(C, ['a'..'z', '-']) then
        LWord := False;
    if LWord then
      Result := Result + '/' + LPart
    else
      Result := Result + '/:id';
  end;
  if Result = '' then
    Result := '/';
end;

procedure TUsageController.Screen;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LScreen: string;
begin
  LBody := nil;
  try
    try
      LCaller := Authenticate;
      LBody := ReadBody;
      LScreen := CleanScreen(JsonStr(LBody, 'screen'));
      if LScreen = '' then
        raise ETramoHttp.Create(422, 'VAL-SCREEN', Pt('Informe a tela.'));
      NoteScreen(LCaller.UserId, LScreen);
      Render204NoContent;
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TUsageController.SignupView;
var
  LBody: TJSONObject;
  LVisitor: string;
begin
  LBody := nil;
  try
    try
      LBody := ReadBody;
      LVisitor := LowerCase(JsonStr(LBody, 'visitor'));
      if not IsUuid(LVisitor) then
        raise ETramoHttp.Create(422, 'VAL-VISITOR', Pt('Informe o visitante.'));
      NoteSignupView(Context.Request.ClientIp, LVisitor);
      Render204NoContent;
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

const
  MY_OFFICE = 'public.get_my_office_id()';

// Os convidados de um tipo, contados por projeto como a trava do banco conta (status diferente de revogado).
// O filtro pelo escritorio e explicito: o Titular tambem pode ser convidado de um projeto de outro escritorio.
function GuestUseSql(const ALevel: string): string;
begin
  Result := '(SELECT jsonb_build_object(''total'', coalesce(sum(g.n), 0), ''projects'', count(*), ' +
    '''max_in_project'', coalesce(max(g.n), 0)) FROM (SELECT pg.project_id, count(*) AS n FROM public.project_guests pg ' +
    'WHERE pg.office_id = ' + MY_OFFICE + ' AND pg.access_level = ''' + ALevel + ''' AND pg.status <> ''revoked'' ' +
    'GROUP BY pg.project_id) g)';
end;

procedure TUsageController.PlanUsage;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlOfficeOwner, SqlOne('SELECT ' +
      '(SELECT count(*) FROM public.projects p WHERE p.office_id = ' + MY_OFFICE +
      ' AND NOT coalesce(p.archived, false) AND NOT coalesce(p.lost, false)) AS projects_open, ' +
      '(SELECT count(*) FROM public.projects p WHERE p.office_id = ' + MY_OFFICE + ') AS projects_total, ' +
      '(SELECT count(*) FROM public.clients c WHERE c.office_id = ' + MY_OFFICE + ') AS clients_total, ' +
      GuestUseSql('client') + ' AS client_guests, ' +
      GuestUseSql('builder') + ' AS builder_guests'), []));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TUsageController.Storage;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(StorageStateJson(LCaller.UserId));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
