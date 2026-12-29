unit AdminEmailControllerU;

// Modelos dos e-mails de cobranca (assunto e HTML), editaveis no painel, com previa montada pelo mesmo codigo que monta o
// e-mail de verdade. A logica fica em AdminEmailU; os modelos de fabrica vem da migration 008.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/email-templates')]
  [MVCSwagAuthentication]
  TAdminEmailController = class(TAdminBaseController)
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('E-mails', 'Um modelo por tipo de e-mail da cobran'#$00E7'a: nome, quando '#$00E9' enviado, assunto, se ainda '#$00E9' o de f'#$00E1'brica (is_default) e as vari'#$00E1'veis que valem (variables). Sem o HTML: use GET /email-templates/{kind}.', 'listEmailTemplates')]
    [MVCSwagResponses(200, 'Lista de modelos')]
    procedure ListTemplates;

    [MVCPath('/($kind)')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('E-mails', 'O modelo inteiro de um tipo de e-mail: assunto, HTML, vari'#$00E1'veis e dados de exemplo.', 'getEmailTemplate')]
    [MVCSwagParam(plPath, 'kind', 'Tipo do e-mail (ex.: payment_confirmed)', ptString, True)]
    [MVCSwagResponses(200, 'O modelo')]
    [MVCSwagResponses(404, 'Esse tipo n'#$00E3'o existe (EMAIL-TEMPLATE-NOT-FOUND)', TAdminErrorResponse)]
    procedure GetTemplate;

    [MVCPath('/($kind)')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('E-mails', 'Grava o assunto e o HTML. Marcadores: {{nome}} e blocos {{#if nome}}...{{/if}}. S'#$00F3' valem os nomes de variables; script, iframe, formul'#$00E1'rio e eventos (onclick) s'#$00E3'o recusados.', 'putEmailTemplate')]
    [MVCSwagParam(plPath, 'kind', 'Tipo do e-mail', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Assunto e HTML', TEmailTemplateBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'O modelo gravado')]
    [MVCSwagResponses(422, 'Modelo inv'#$00E1'lido (VAL-EMAIL)', TAdminErrorResponse)]
    procedure PutTemplate;

    [MVCPath('/($kind)/reset')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('E-mails', 'Volta o modelo ao de f'#$00E1'brica (o que veio na instala'#$00E7''#$00E3'o).', 'resetEmailTemplate')]
    [MVCSwagParam(plPath, 'kind', 'Tipo do e-mail', ptString, True)]
    [MVCSwagResponses(200, 'O modelo restaurado')]
    procedure ResetTemplate;

    [MVCPath('/($kind)/preview')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('E-mails', 'Monta o e-mail com dados de exemplo, pelo mesmo c'#$00F3'digo do envio. Com subject e/ou html no corpo, mostra o que ainda se edita (sem gravar); sem eles, o que est'#$00E1' salvo. Devolve subject, html e, se o modelo tem problema, warning.', 'previewEmailTemplate')]
    [MVCSwagParam(plPath, 'kind', 'Tipo do e-mail', ptString, True)]
    [MVCSwagParam(plBody, 'body', 'Assunto e HTML em edi'#$00E7''#$00E3'o (opcionais)', TEmailTemplateBody, ptNotDefined, False)]
    [MVCSwagResponses(200, 'data: subject, html, warning')]
    procedure PreviewTemplate;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  System.RegularExpressions,
  Fwk.Database,
  AdminAuthU,
  AdminDbU,
  AdminEmailU,
  AdminGlobalsU,
  AdminUtilU;

const
  COLS =
    'jsonb_build_object(''kind'', t.kind, ''label'', t.label, ''sent_when'', t.sent_when, ''variables'', t.variables, ' +
    '''subject'', t.subject, ''is_default'', (t.subject = t.default_subject AND t.html = t.default_html), ''updated_by'', t.updated_by, ' +
    '''updated_at'', ';

function KindOf(const AContext: TWebContext): string;
begin
  Result := LowerCase(Trim(AContext.Request.Params['kind']));
  if not TRegEx.IsMatch(Result, '^[a-z][a-z_]{0,59}$') then
    raise EAdminHttp.Create(404, 'EMAIL-TEMPLATE-NOT-FOUND', Pt('Esse tipo de e-mail n'#$00E3'o existe.'));
end;

function OneJson(const AKind: string): string;
begin
  Result := QueryJsonText(
    'SELECT CAST(' + COLS + SqlIso('t.updated_at') + ', ''html'', t.html, ''sample'', t.sample) AS text) AS j ' +
    'FROM email_templates t WHERE t.kind = :k', [PTxt('k', AKind)]);
  if Result = '' then
    raise EAdminHttp.Create(404, 'EMAIL-TEMPLATE-NOT-FOUND', Pt('Esse tipo de e-mail n'#$00E3'o existe.'));
end;

procedure TAdminEmailController.ListTemplates;
begin
  try
    Authenticate;
    RenderDataText(200, QueryJsonRows(
      'SELECT CAST(' + COLS + SqlIso('t.updated_at') + ') AS text) AS j FROM email_templates t ' +
      { o aviso do cartao automatico nao sai mais: a renovacao e sempre por link }
      'WHERE t.kind <> ''renewal_auto_notice'' ORDER BY t.label', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminEmailController.GetTemplate;
begin
  try
    Authenticate;
    RenderDataText(200, OneJson(KindOf(Context)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminEmailController.PutTemplate;
var
  LUser: TAdminUser;
  LBody: TJSONObject;
  LKind, LSubject, LHtml: string;
begin
  LBody := nil;
  try
    try
      LUser := Authenticate;
      LKind := KindOf(Context);
      LBody := ReadBody;
      LSubject := Trim(JStr(LBody, 'subject'));
      LHtml := JStr(LBody, 'html');
      ValidateEmailTemplate(LKind, LSubject, LHtml);
      RunTx(
        procedure(const ATx: IFwkTransaction)
        begin
          GDb.Execute('UPDATE email_templates SET subject = :s, html = :h, updated_at = now(), updated_by = :u WHERE kind = :k',
            [PTxt('s', LSubject), PTxt('h', LHtml), PTxt('u', LUser.Username), PTxt('k', LKind)], ATx);
          AuditAdd(ATx, LUser.Username, 'email_template.update', 'email_template', LKind, ClientIp, '{}');
        end);
      RenderDataText(200, OneJson(LKind));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminEmailController.ResetTemplate;
var
  LUser: TAdminUser;
  LKind: string;
begin
  try
    LUser := Authenticate;
    LKind := KindOf(Context);
    OneJson(LKind);
    RunTx(
      procedure(const ATx: IFwkTransaction)
      begin
        GDb.Execute('UPDATE email_templates SET subject = default_subject, html = default_html, updated_at = now(), updated_by = :u ' +
          'WHERE kind = :k', [PTxt('u', LUser.Username), PTxt('k', LKind)], ATx);
        AuditAdd(ATx, LUser.Username, 'email_template.reset', 'email_template', LKind, ClientIp, '{}');
      end);
    RenderDataText(200, OneJson(LKind));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminEmailController.PreviewTemplate;
var
  LBody, LData: TJSONObject;
  LKind, LSubject, LHtml, LWarning, LOutSubject, LOutHtml: string;
  LSavedSubject, LSavedHtml: string;
begin
  LBody := nil;
  try
    try
      Authenticate;
      LKind := KindOf(Context);
      LBody := ReadBodyOptional;
      LSubject := JStr(LBody, 'subject');
      LHtml := JStr(LBody, 'html');
      LWarning := '';
      LSavedSubject := QueryScalar('SELECT subject FROM email_templates WHERE kind = :k', [PTxt('k', LKind)]);
      if LSavedSubject = '' then
        raise EAdminHttp.Create(404, 'EMAIL-TEMPLATE-NOT-FOUND', Pt('Esse tipo de e-mail n'#$00E3'o existe.'));
      LSavedHtml := QueryScalar('SELECT html FROM email_templates WHERE kind = :k', [PTxt('k', LKind)]);
      { o aviso e o mesmo que o PUT daria: a previa mostra o que sairia, e o problema, se houver }
      try
        if LSubject = '' then
          LSubject := LSavedSubject;
        if LHtml = '' then
          LHtml := LSavedHtml;
        ValidateEmailTemplate(LKind, LSubject, LHtml);
      except
        on E: EAdminHttp do
          LWarning := E.Message;
      end;
      if not RenderEmail(LKind, nil, 0, True, LSubject, LHtml, LOutSubject, LOutHtml) then
        raise EAdminHttp.Create(404, 'EMAIL-TEMPLATE-NOT-FOUND', Pt('Esse tipo de e-mail n'#$00E3'o existe.'));
      LData := TJSONObject.Create;
      LData.AddPair('subject', LOutSubject);
      LData.AddPair('html', LOutHtml);
      LData.AddPair('warning', LWarning);
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

end.
