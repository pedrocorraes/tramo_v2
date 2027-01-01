unit AdminUsageControllerU;

// Paginas "Uso do sistema" e "Consumo" do painel (migration 029, docs/METRICAS.md). A regra fica em AdminUsageU.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/usage')]
  [MVCSwagAuthentication]
  TAdminUsageController = class(TAdminBaseController)
  private
    function OfficeId: string;
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Uso', 'settings, funnel, overview, retention, cancellations, offices (um por escrit'#$00F3'rio, com fase, interesse, ' +
      'sa'#$00FA'de e consumo), today (retornos marcados), screens e email_real.', 'getUsage')]
    [MVCSwagParam(plQuery, 'period', 'Dias do per'#$00ED'odo (7 a 365)', ptInteger, False)]
    [MVCSwagResponses(200, 'period, settings, funnel, overview, retention, cancellations, offices, today, screens, email_real')]
    procedure GetUsage;

    [MVCPath('/offices/($id)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Uso', 'Um escrit'#$00F3'rio: office (com records), days (60), screens e routes (30), contacts e templates.', 'getUsageOffice')]
    [MVCSwagParam(plPath, 'id', 'Identificador do escrit'#$00F3'rio no app', ptString, True)]
    [MVCSwagResponses(200, 'office, days, screens, contacts, templates, email_real')]
    [MVCSwagResponses(404, 'N'#$00E3'o encontrado (USAGE-OFFICE-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetOffice;

    [MVCPath('/offices/($id)/contacts')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Uso', 'Anota um contato: channel (email|phone|other), result (sent|no_answer|answered|interested|not_interested|other), ' +
      'next_at (aaaa-mm-dd), subject e note.', 'addUsageContact')]
    [MVCSwagParam(plPath, 'id', 'Identificador do escrit'#$00F3'rio no app', ptString, True)]
    [MVCSwagResponses(200, 'O mesmo do GET do escrit'#$00F3'rio')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-CONTACT)', TAdminErrorResponse)]
    procedure AddOfficeContact;

    [MVCPath('/offices/($id)/contacts/($contact)/reply')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Uso', 'O que se soube depois de um contato: reply (answered|interested|not_interested|no_answer), on (aaaa-mm-dd), ' +
      'note e next_at. Regravar corrige.', 'setUsageContactReply')]
    [MVCSwagParam(plPath, 'id', 'Identificador do escrit'#$00F3'rio no app', ptString, True)]
    [MVCSwagParam(plPath, 'contact', 'Identificador do contato', ptInteger, True)]
    [MVCSwagResponses(200, 'O mesmo do GET do escrit'#$00F3'rio')]
    [MVCSwagResponses(404, 'Contato n'#$00E3'o encontrado (USAGE-CONTACT-NOT-FOUND)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-CONTACT)', TAdminErrorResponse)]
    procedure ReplyContact;

    [MVCPath('/offices/($id)/email')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Uso', 'Pr'#$00E9'via (send=false) ou envio de um texto de contato: kind, message (recado, opcional) e send.', 'usageContactEmail')]
    [MVCSwagParam(plPath, 'id', 'Identificador do escrit'#$00F3'rio no app', ptString, True)]
    [MVCSwagResponses(200, 'subject, html, to, sent')]
    [MVCSwagResponses(409, 'Pediu para n'#$00E3'o ser procurado (CONTACT-BLOCKED)', TAdminErrorResponse)]
    [MVCSwagResponses(502, 'O e-mail n'#$00E3'o saiu (CONTACT-EMAIL)', TAdminErrorResponse)]
    procedure ContactEmail;

    [MVCPath('/offices/($id)/no-contact')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Uso', 'blocked=true: o escrit'#$00F3'rio pediu para n'#$00E3'o ser procurado.', 'setUsageNoContact')]
    [MVCSwagParam(plPath, 'id', 'Identificador do escrit'#$00F3'rio no app', ptString, True)]
    [MVCSwagResponses(200, 'O mesmo do GET do escrit'#$00F3'rio')]
    procedure NoContact;

    [MVCPath('/offices/($id)/news')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Uso', 'stopped=true: sai da lista de novidades; os e-mails sobre a conta continuam.', 'setUsageNewsStop')]
    [MVCSwagParam(plPath, 'id', 'Identificador do escrit'#$00F3'rio no app', ptString, True)]
    [MVCSwagResponses(200, 'O mesmo do GET do escrit'#$00F3'rio')]
    procedure NewsStop;

    [MVCPath('/screens')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Uso', 'ignored=true: a p'#$00E1'gina (screen) sai das listas de mais abertas; a contagem segue guardada.', 'setUsageScreen')]
    [MVCSwagResponses(200, 'screen, ignored')]
    [MVCSwagResponses(422, 'P'#$00E1'gina desconhecida (VAL-USAGE)', TAdminErrorResponse)]
    procedure SetScreen;

    [MVCPath('/settings')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Uso', 'Prazos, margem, espa'#$00E7'o do teste, peso de fim de semana e feriado e a lista de feriados.', 'getUsageSettings')]
    [MVCSwagResponses(200, 'inactive_days, risk_days, storage_margin_percent, trial_storage_gb, offday_weight_percent, holidays')]
    procedure GetSettings;

    [MVCPath('/settings')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Uso', 'Grava os cinco n'#$00FA'meros (e holidays, se vier) e busca de novo (margem e espa'#$00E7'o do teste v'#$00E3'o para a API do app).', 'saveUsageSettings')]
    [MVCSwagResponses(200, 'synced (false se a API do app n'#$00E3'o respondeu)')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-USAGE)', TAdminErrorResponse)]
    procedure SaveSettings;

    [MVCPath('/sync')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Uso', 'Busca agora o retrato na API do app.', 'syncUsage')]
    [MVCSwagResponses(200, 'synced')]
    [MVCSwagResponses(502, 'A API do app n'#$00E3'o respondeu (USAGE-UNREACHABLE)', TAdminErrorResponse)]
    [MVCSwagResponses(503, 'Sem liga'#$00E7#$00E3'o configurada (USAGE-OFF)', TAdminErrorResponse)]
    procedure Sync;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminAuthU,
  AdminUsageU,
  AdminUtilU;

function TAdminUsageController.OfficeId: string;
begin
  Result := NormalizeUuid(Context.Request.Params['id']);
  if Result = '' then
    raise EAdminHttp.Create(404, 'USAGE-OFFICE-NOT-FOUND', Pt('Escrit'#$00F3'rio n'#$00E3'o encontrado.'));
end;

procedure TAdminUsageController.GetUsage;
begin
  try
    Authenticate;
    RenderDataText(200, UsagePageJson(QueryInt('period', 30, 7, 365)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminUsageController.GetOffice;
begin
  try
    Authenticate;
    RenderDataText(200, UsageOfficeJson(OfficeId));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminUsageController.AddOfficeContact;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LId: string;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LId := OfficeId;
      LBody := ReadBody;
      AddContact(LId, LBody, LMe.Username, ClientIp);
      RenderDataText(200, UsageOfficeJson(LId));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsageController.ReplyContact;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LId: string;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LId := OfficeId;
      LBody := ReadBody;
      SetContactReply(LId, Context.Request.Params['contact'], LBody, LMe.Username, ClientIp);
      RenderDataText(200, UsageOfficeJson(LId));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsageController.ContactEmail;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LId: string;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LId := OfficeId;
      LBody := ReadBody;
      RenderDataText(200, ContactEmailJson(LId, LBody, LMe.Username, ClientIp));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsageController.NoContact;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LFlag: TJSONValue;
  LId: string;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LId := OfficeId;
      LBody := ReadBody;
      LFlag := LBody.GetValue('blocked');
      if not (LFlag is TJSONBool) then
        raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Informe se o escrit'#$00F3'rio pode ser procurado.'));
      SetContactBlock(LId, TJSONBool(LFlag).AsBoolean, LMe.Username, ClientIp);
      RenderDataText(200, UsageOfficeJson(LId));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsageController.NewsStop;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LFlag: TJSONValue;
  LId: string;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LId := OfficeId;
      LBody := ReadBody;
      LFlag := LBody.GetValue('stopped');
      if not (LFlag is TJSONBool) then
        raise EAdminHttp.Create(422, 'VAL-CONTACT', Pt('Informe se o escrit'#$00F3'rio sai da lista de novidades.'));
      SetNewsStop(LId, TJSONBool(LFlag).AsBoolean, LMe.Username, ClientIp);
      RenderDataText(200, UsageOfficeJson(LId));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsageController.SetScreen;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      if not (LBody.GetValue('ignored') is TJSONBool) then
        raise EAdminHttp.Create(422, 'VAL-USAGE', Pt('Informe se a p'#$00E1'gina entra na conta.'));
      SetScreenIgnored(JStr(LBody, 'screen'), TJSONBool(LBody.GetValue('ignored')).AsBoolean, LMe.Username, ClientIp);
      RenderOk(TJSONObject.Create.AddPair('screen', JStr(LBody, 'screen'))
        .AddPair('ignored', TJSONBool.Create(TJSONBool(LBody.GetValue('ignored')).AsBoolean)));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsageController.GetSettings;
begin
  try
    Authenticate;
    RenderOk(TJSONObject.ParseJSONValue(UsageSettingsJson));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminUsageController.SaveSettings;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LSynced: Boolean;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      SaveUsageSettings(LBody, LMe.Username, ClientIp);
      { a margem e os prazos valem ja; se a API do app nao responder agora, a proxima busca leva }
      LSynced := True;
      try
        SyncUsage;
      except
        on E: EAdminHttp do
          LSynced := False;
      end;
      RenderOk(TJSONObject.Create.AddPair('synced', TJSONBool.Create(LSynced)));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsageController.Sync;
begin
  try
    Authenticate;
    SyncUsage;
    RenderOk(TJSONObject.Create.AddPair('synced', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
