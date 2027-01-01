unit AdminDashboardControllerU;

// Dashboard e Comunicacoes do painel. As consultas ficam em AdminDashboardU e AdminCommsU.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1')]
  [MVCSwagAuthentication]
  TAdminDashboardController = class(TAdminBaseController)
  public
    [MVCPath('/dashboard')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Dashboard', 'Os n'#$00FA'meros do in'#$00ED'cio: traffic, finance, communications e monitor (null na parte que falhou).', 'getDashboard')]
    [MVCSwagResponses(200, 'traffic, finance, communications, monitor')]
    procedure GetDashboard;

    [MVCPath('/communications')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Comunica'#$00E7#$00F5'es', 'Contatos da equipe, e-mails autom'#$00E1'ticos e avisos internos, 10 por p'#$00E1'gina.', 'listCommunications')]
    [MVCSwagParam(plQuery, 'from', 'Primeiro dia (aaaa-mm-dd)', ptString, True)]
    [MVCSwagParam(plQuery, 'to', #$00DA'ltimo dia (aaaa-mm-dd)', ptString, True)]
    [MVCSwagParam(plQuery, 'source', 'contact, automatic ou internal', ptString, False)]
    [MVCSwagParam(plQuery, 'situation', 'waiting, replied, no_answer, other, sent, pending ou failed', ptString, False)]
    [MVCSwagParam(plQuery, 'channel', 'email, phone ou other', ptString, False)]
    [MVCSwagParam(plQuery, 'user', 'Quem registrou', ptString, False)]
    [MVCSwagParam(plQuery, 'q', 'Escrit'#$00F3'rio, assunto ou e-mail', ptString, False)]
    [MVCSwagParam(plQuery, 'page', 'P'#$00E1'gina, de 1 em diante', ptInteger, False)]
    [MVCSwagResponses(200, 'page, page_size, total, summary, users, items')]
    [MVCSwagResponses(422, 'Filtro inv'#$00E1'lido (VAL-COMMS)', TAdminErrorResponse)]
    procedure ListCommunications;

    [MVCPath('/communications/emails/($id)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Comunica'#$00E7#$00F5'es', 'O e-mail como saiu.', 'getCommunicationEmail')]
    [MVCSwagParam(plPath, 'id', 'O e-mail', ptInteger, True)]
    [MVCSwagResponses(200, 'id, subject, html, to_email, at, status')]
    [MVCSwagResponses(404, 'N'#$00E3'o encontrado', TAdminErrorResponse)]
    procedure GetEmail;
  end;

implementation

uses
  System.SysUtils,
  AdminCommsU,
  AdminDashboardU,
  AdminUtilU;

procedure TAdminDashboardController.GetDashboard;
begin
  try
    Authenticate;
    RenderDataText(200, DashboardJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminDashboardController.ListCommunications;
var
  LFilter: TCommsFilter;

  function Text(const AName: string; const AMax: Integer): string;
  begin
    Result := CleanText(Context.Request.QueryStringParam(AName), AMax);
  end;

begin
  try
    Authenticate;
    LFilter.FromDay := Text('from', 10);
    LFilter.ToDay := Text('to', 10);
    LFilter.Source := Text('source', 12);
    LFilter.Situation := Text('situation', 12);
    LFilter.Channel := Text('channel', 10);
    LFilter.ByUser := Text('user', 60);
    LFilter.Query := Text('q', 60);
    LFilter.Page := QueryInt('page', 1, 1, 100000);
    RenderDataText(200, CommunicationsJson(LFilter));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminDashboardController.GetEmail;
begin
  try
    Authenticate;
    RenderDataText(200, CommunicationEmailJson(PathId('id')));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
