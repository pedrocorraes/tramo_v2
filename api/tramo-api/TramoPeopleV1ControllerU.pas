unit TramoPeopleV1ControllerU;

// Pessoas, as tabelas que o v1 ganhou em 09/11/2026 (migration 011):
//  - /api/v1/hourly-rates: o valor/hora por periodo (Bloco 34, profile_hourly_rates). Quem le e quem grava e o banco
//    (a propria pessoa le os dela; a gestao le e grava as do escritorio; data futura e valor negativo sao recusados com
//    o HINT data_futura / valor_invalido). O valor de hoje em profiles.valor_hora e o banco que acompanha.
//  - /api/v1/admin-keys: a chave do Socio Titular para cada Socio-administrador (Bloco 33, office_admin_keys). So o
//    Titular grava (42501 so_titular); a chave so vale para admin ativo (chave_sem_destino).

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/hourly-rates')]
  THourlyRatesController = class(TTramoController)
  public
    // GET ?profile_ids=a,b (ate 200) -> [{ id, office_id, profile_id, valor_hora, vale_a_partir_de, ... }] por pessoa e data.
    //   Sem profile_ids: a lista vazia (a tela so quer saber se a funcao existe).
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure List;

    // POST { profile_id, valor_hora, vale_a_partir_de } -> 201 + o periodo. Data repetida para a pessoa: 409.
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure Add;

    // PATCH { valor_hora?, vale_a_partir_de? } -> o periodo
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure Update;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure Remove;

    // GET -> { day }: o dia (no fuso do escritorio) do primeiro registro de horas da pessoa; null sem registro.
    //   E a data do PRIMEIRO valor dela (ajuste do Pedro de 10/11/2026).
    [MVCPath('/first-day/($profileId)')]
    [MVCHTTPMethod([httpGET])]
    procedure FirstDay;
  end;

  [MVCPath('/api/v1/admin-keys')]
  TAdminKeysController = class(TTramoController)
  public
    // GET -> [{ admin_id, office_id, ligada }] (o Titular le as do escritorio; o Socio-administrador, a propria)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure List;

    // PUT { ligada } -> { admin_id, ligada }: liga ou desliga a chave de um Socio-administrador (so o Titular)
    [MVCPath('/($adminId)')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetKey;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoPermissionsU,
  TramoQueryU,
  TramoUtilU;

function RateFields: TArray<TPatchField>;
begin
  SetLength(Result, 3);
  Result[0] := PF('profile_id', pkUuid);
  Result[1] := PF('valor_hora', pkNumber);
  Result[2] := PF('vale_a_partir_de', pkDate);
end;

function RatePatchFields: TArray<TPatchField>;
begin
  SetLength(Result, 2);
  Result[0] := PF('valor_hora', pkNumber);
  Result[1] := PF('vale_a_partir_de', pkDate);
end;

procedure THourlyRatesController.List;
var
  LCaller: TTramoCaller;
  LIds: string;
begin
  try
    LCaller := Authenticate;
    LIds := StringReplace(Trim(Context.Request.QueryStringParam('profile_ids')), ' ', '', [rfReplaceAll]);
    if LIds <> '' then
      UuidCsvToJson(LIds, 200, 'profile_ids'); // valida (400 se nao for lista de uuids ou passar de 200)
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT r.id, r.office_id, r.profile_id, r.valor_hora, r.vale_a_partir_de, r.created_at, r.updated_at, r.created_by, r.updated_by ' +
      'FROM public.profile_hourly_rates r WHERE r.office_id = public.get_my_office_id() ' +
      'AND :ids <> '''' AND r.profile_id = ANY(CAST(string_to_array(:ids, '','') AS uuid[]))',
      'x.profile_id, x.vale_a_partir_de'), [TFwkParam.Create('ids', LowerCase(LIds))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure THourlyRatesController.Add;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if (LBody.GetValue('profile_id') = nil) or (LBody.GetValue('valor_hora') = nil) or (LBody.GetValue('vale_a_partir_de') = nil) then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('Informe a pessoa, o valor e a data'));
    RenderCreated(InsertRow(LCaller.UserId, rlNone, 'profile_hourly_rates', RateFields, LBody,
      'office_id', 'public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THourlyRatesController.Update;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RenderOk(PatchRow(LCaller.UserId, rlNone, 'profile_hourly_rates', RatePatchFields, LBody, PathUuid('id'),
      'r.office_id = public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure THourlyRatesController.Remove;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(DeleteRow(LCaller.UserId, rlNone, 'profile_hourly_rates', PathUuid('id'), 'r.office_id = public.get_my_office_id()'));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure THourlyRatesController.FirstDay;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''day'', (SELECT CAST(CAST(l.start_time AT TIME ZONE CAST(:tz AS text) AS date) AS text) ' +
      'FROM public.task_time_logs l WHERE l.user_id = CAST(:p AS uuid) ORDER BY l.start_time LIMIT 1)) AS text) AS j',
      [TFwkParam.Create('tz', GCfg.Get('tramo.timezone', 'America/Sao_Paulo')), TFwkParam.Create('p', PathUuid('profileId'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminKeysController.List;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT k.admin_id, k.office_id, k.ligada FROM public.office_admin_keys k WHERE k.office_id = public.get_my_office_id()',
      'x.admin_id'), nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminKeysController.SetKey;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LValue: TJSONValue;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LValue := LBody.GetValue('ligada');
    if not (LValue is TJSONBool) then
      raise ETramoHttp.Create(400, 'VAL-LIGADA', Pt('ligada deve ser verdadeiro ou falso'));
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.office_admin_keys AS k (admin_id, office_id, ligada) VALUES (CAST(:a AS uuid), public.get_my_office_id(), CAST(:l AS boolean)) ' +
      'ON CONFLICT (admin_id) DO UPDATE SET ligada = EXCLUDED.ligada ' +
      'RETURNING CAST(jsonb_build_object(''admin_id'', k.admin_id, ''ligada'', k.ligada) AS text) AS j',
      [TFwkParam.Create('a', PathUuid('adminId')), TFwkParam.Create('l', LowerCase(BoolToStr(TJSONBool(LValue).AsBoolean, True)))], True));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

end.
