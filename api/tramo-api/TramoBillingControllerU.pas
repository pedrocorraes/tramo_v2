unit TramoBillingControllerU;

// Cobranca (Etapa 4): as duas rotas que ligam o Tramo a plataforma de cobranca (tramo-admin).
//
//  POST /api/v1/integration/license         (SEM login; so a tramo-admin, assinada) recebe o evento de licenca e o aplica pela
//                                           funcao app.apply_license_event (migration 015): valida, descarta repetido e antigo,
//                                           ignora licenca manual. Responde 200 {result: applied|duplicate|stale|ignored_manual},
//                                           400 evento mal formado, 401 assinatura, 404 escritorio inexistente, 503 sem chave.
//  POST /api/v1/integration/catalog         (SEM login; so a tramo-admin, assinada do mesmo jeito) recebe o catalogo de planos
//                                           (evento catalog.published) e o aplica por app.apply_catalog_event (migration 016).
//                                           Mesmas respostas da rota da licenca, com result applied|duplicate|stale.
//  GET  /api/v1/plans                       (logado) o catalogo de planos que o Tramo conhece: nome, ordem, a venda, versao,
//                                           precos, funcoes e limites, e qual e o plano do teste gratis.
//  POST /api/v1/subscription/management-link (so o Titular do escritorio) cadastra o escritorio na tramo-admin (cria ou atualiza)
//                                           e pede o link de uso unico da tela de gestao. Devolve {url, expires_at}. A API
//                                           guarda as chaves: o navegador nunca fala com a tramo-admin.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1')]
  TBillingController = class(TTramoController)
  public
    // POST (corpo cru, JSON do evento) -> 200 {result}. Cabecalhos X-App-Key, X-Timestamp e X-Signature.
    [MVCPath('/integration/license')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReceiveLicense;

    // POST (corpo cru, JSON do evento catalog.published) -> 200 {result}. Mesma assinatura da rota da licenca.
    [MVCPath('/integration/catalog')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReceiveCatalog;

    // POST {since: "aaaa-mm-dd", storage_margin_percent, trial_storage_gb} -> 200 o retrato de uso de todos os escritorios (app.metrics_export,
    // migration 019). SEM login: so a tramo-admin, assinada do mesmo jeito das outras.
    [MVCPath('/integration/metrics')]
    [MVCHTTPMethod([httpPOST])]
    procedure ExportMetrics;

    // GET -> {trial_plan, plans: [{plan, name, sort, on_sale, version, monthly_cents, annual_cents, published_at, features, limits}]}
    [MVCPath('/plans')]
    [MVCHTTPMethod([httpGET])]
    procedure ListPlans;

    // POST {document?} -> 200 {url, expires_at}. So o Titular (owner). 409 LICENSE-MANUAL se a licenca e dada a mao;
    // 422 OFFICE-DOCUMENT se o escritorio nao tem CNPJ ou CPF valido (a tela pergunta e manda em document, que fica gravado); 502/503 se a cobranca nao responde.
    [MVCPath('/subscription/management-link')]
    [MVCHTTPMethod([httpPOST])]
    procedure ManagementLink;
  private
    // A parte comum das duas rotas assinadas: confere a assinatura, entrega o corpo cru a funcao do banco (AFunction e SEMPRE
    // uma constante deste arquivo, nunca vem do pedido) e traduz os erros.
    procedure ReceiveEvent(const AFunction: string);
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoBillingU,
  TramoUsageU,
  TramoUtilU;

function OnlyDigits(const AText: string): string;
var
  I: Integer;
begin
  Result := '';
  for I := 1 to Length(AText) do
    if CharInSet(AText[I], ['0'..'9']) then
      Result := Result + AText[I];
end;

// Texto de erro de uma resposta da tramo-admin (campo error); '' se nao der para ler.
function AdminErrorText(const ABody: string): string;
var
  LJson: TJSONValue;
begin
  Result := '';
  LJson := TJSONObject.ParseJSONValue(ABody);
  try
    if LJson is TJSONObject then
      Result := JsonStr(TJSONObject(LJson), 'error');
  finally
    LJson.Free;
  end;
end;

{ A tramo-admin recusou ou nao respondeu: traduz para o que a tela mostra. 422 volta como 422 (a mensagem e para a pessoa);
  o resto (chave errada, cobranca desligada, fora do ar) vira 503 ou 502, sem detalhe tecnico. }
procedure RaiseAdminFailure(const AReply: TAdminReply; const AWhat: string);
var
  LMsg: string;
begin
  if AReply.Status = 0 then
    raise ETramoHttp.Create(502, 'BILLING-UNREACHABLE',
      Pt('N\u00e3o foi poss\u00edvel falar com a cobran\u00e7a agora. Tente novamente em instantes.'));
  if AReply.Status = 422 then
  begin
    LMsg := AdminErrorText(AReply.Body);
    if LMsg = '' then
      LMsg := Pt('A cobran\u00e7a recusou os dados do escrit\u00f3rio.');
    raise ETramoHttp.Create(422, 'BILLING-REJECTED', LMsg);
  end;
  if AReply.Status = 503 then
    raise ETramoHttp.Create(503, 'BILLING-OFF', Pt('A assinatura ainda n\u00e3o est\u00e1 dispon\u00edvel neste ambiente.'));
  raise ETramoHttp.Create(502, 'BILLING-ERROR',
    Format(Pt('A cobran\u00e7a n\u00e3o conseguiu concluir (%s). Tente novamente em instantes.'), [AWhat]));
end;

procedure TBillingController.ReceiveLicense;
begin
  ReceiveEvent('apply_license_event');
end;

procedure TBillingController.ReceiveCatalog;
begin
  ReceiveEvent('apply_catalog_event');
end;

procedure TBillingController.ExportMetrics;
var
  LBody, LSince, LResultText: string;
  LJson, LOut: TJSONValue;
  LMargin, LTrialGb: Integer;
begin
  LOut := nil;
  try
    LBody := Context.Request.Body;
    VerifyLicenseWebhook(Trim(Context.Request.Headers['X-App-Key']), Trim(Context.Request.Headers['X-Timestamp']),
      LowerCase(Trim(Context.Request.Headers['X-Signature'])), LBody);
    LSince := '';
    LMargin := -1;
    LTrialGb := -1;
    LJson := TJSONObject.ParseJSONValue(LBody);
    try
      if LJson is TJSONObject then
      begin
        LSince := JsonStr(TJSONObject(LJson), 'since');
        LMargin := TJSONObject(LJson).GetValue<Integer>('storage_margin_percent', -1);
        LTrialGb := TJSONObject(LJson).GetValue<Integer>('trial_storage_gb', -1);
      end;
    finally
      LJson.Free;
    end;
    if (Length(LSince) <> 10) or (LSince[5] <> '-') or (LSince[8] <> '-') then
      raise ETramoHttp.Create(400, 'VAL-BODY', Pt('Informe since no formato aaaa-mm-dd.'));
    { o que esta na memoria entra no retrato }
    FlushUsage;
    LResultText := '';
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        { o que o painel nao mandou (ou veio fora da faixa) vai vazio e mantem o que ha }
        if (LMargin > 100) then
          LMargin := -1;
        if (LTrialGb > 1000) then
          LTrialGb := -1;
        if GDb.QueryOne('SELECT CAST(app.set_storage_rules(CAST(NULLIF(:m, ''-1'') AS integer), ' +
          'CAST(NULLIF(:t, ''-1'') AS integer)) AS text) AS r',
          [TFwkParam.Create('m', IntToStr(LMargin)), TFwkParam.Create('t', IntToStr(LTrialGb))], LRow, ATx) then
          LRow.Free;
        if GDb.QueryOne('SELECT CAST(app.metrics_export(CAST(:s AS date)) AS text) AS r',
          [TFwkParam.Create('s', LSince)], LRow, ATx) then
          try
            LResultText := VarText(LRow['r']);
          finally
            LRow.Free;
          end;
      end);
    LOut := TJSONObject.ParseJSONValue(LResultText);
    RenderOk(LOut);
    LOut := nil;
  except
    on E: Exception do
    begin
      LOut.Free;
      RenderException(E);
    end;
  end;
end;

procedure TBillingController.ListPlans;
var
  LCaller: TTramoCaller;
  LText: string;
  LOut: TJSONValue;
begin
  LOut := nil;
  try
    LCaller := Authenticate;
    LText := '';
    { o catalogo e igual para todos (nada de RLS): a funcao do banco devolve tudo e roda como administrador de sessao }
    RunAsAdmin(GDb,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if GDb.QueryOne('SELECT CAST(app.list_plan_catalog() AS text) AS r', nil, LRow, ATx) then
          try
            LText := VarText(LRow['r']);
          finally
            LRow.Free;
          end;
      end);
    LOut := TJSONObject.ParseJSONValue(LText);
    RenderOk(LOut);
    LOut := nil;
  except
    on E: Exception do
    begin
      LOut.Free;
      RenderException(E);
    end;
  end;
end;

procedure TBillingController.ReceiveEvent(const AFunction: string);
var
  LBody, LResultText: string;
  LEvent, LOut: TJSONValue;
  LState: string;
begin
  LOut := nil;
  try
    try
      LBody := Context.Request.Body;
      VerifyLicenseWebhook(Trim(Context.Request.Headers['X-App-Key']), Trim(Context.Request.Headers['X-Timestamp']),
        LowerCase(Trim(Context.Request.Headers['X-Signature'])), LBody);
      LEvent := TJSONObject.ParseJSONValue(LBody);
      try
        if not (LEvent is TJSONObject) then
          raise ETramoHttp.Create(400, 'VAL-BODY', Pt('O corpo precisa ser o JSON do evento.'));
      finally
        LEvent.Free;
      end;
      LResultText := '';
      { A funcao do banco valida tudo e grava a licenca e o registro do evento na mesma transacao. O texto cru vai como
        parametro (nunca montado no SQL). }
      RunAsAdmin(GDb,
        procedure(const ATx: IFwkTransaction)
        var
          LRow: TFwkRow;
        begin
          if GDb.QueryOne('SELECT CAST(app.' + AFunction + '(CAST(:e AS jsonb)) AS text) AS r',
            [TFwkParam.Create('e', LBody)], LRow, ATx) then
            try
              LResultText := VarText(LRow['r']);
            finally
              LRow.Free;
            end;
        end);
      LOut := TJSONObject.ParseJSONValue(LResultText);
      RenderOk(LOut);
      LOut := nil;
    except
      on E: Exception do
      begin
        LOut.Free;
        LOut := nil;
        LState := PgSqlState(E);
        if LState = '22023' then
          RenderFail(400, 'VAL-EVENT', PgMessage(E))
        else if LState = 'P0002' then
          RenderFail(404, 'OFFICE-NOT-FOUND', PgMessage(E))
        else
          RenderException(E);
      end;
    end;
  finally
    LOut.Free;
  end;
end;

procedure TBillingController.ManagementLink;
var
  LCaller: TTramoCaller;
  LOfficeId, LOfficeName, LDocument, LRole, LName, LEmail, LPlanText, LTrialFromDb: string;
  LActiveUsers: Integer;
  LPlan: TJSONObject;
  LCustomer, LLink, LOut: TJSONObject;
  LReply: TAdminReply;
  LReplyJson, LData: TJSONValue;
  LManagedBy, LSource, LTrialIso, LUrl, LExpires, LNewDocument: string;
  LSaved: Boolean;
  LBody: TJSONObject;
begin
  LBody := nil;
  LPlan := nil;
  LCustomer := nil;
  LLink := nil;
  LReplyJson := nil;
  try
    LCaller := Authenticate;
    LNewDocument := '';
    LSaved := False;
    if Trim(Context.Request.Body) <> '' then
    begin
      LBody := ReadBody;
      LNewDocument := OnlyDigits(JsonStr(LBody, 'document'));
    end;
    if not AdminConfigured then
      raise ETramoHttp.Create(503, 'BILLING-OFF', Pt('A assinatura ainda n\u00e3o est\u00e1 dispon\u00edvel neste ambiente.'));

    LOfficeId := '';
    LOfficeName := '';
    LDocument := '';
    LRole := '';
    LName := '';
    LEmail := '';
    LPlanText := '';
    LTrialFromDb := '';
    LActiveUsers := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if not GDb.QueryOne(
          'SELECT CAST(p.office_id AS text) AS office_id, p.role AS role, p.full_name AS full_name, p.email AS email, ' +
          'o.name AS office_name, o.cnpj AS cnpj, ' +
          '(SELECT count(*) FROM public.profiles x WHERE x.office_id = p.office_id AND x.role IS DISTINCT FROM ''client'' ' +
          'AND x.is_active IS NOT FALSE) AS active_users, ' +
          'CAST(public.get_office_plan(p.office_id) AS text) AS plan, ' +
          'to_char(CAST(public.get_office_plan(p.office_id) ->> ''trial_ends_at'' AS timestamptz) AT TIME ZONE ''UTC'', ' +
          '''YYYY-MM-DD"T"HH24:MI:SS"Z"'') AS trial_iso ' +
          'FROM public.profiles p JOIN public.offices o ON o.id = p.office_id WHERE p.id = auth.uid()', nil, LRow, ATx) then
          Exit;
        try
          LOfficeId := VarText(LRow['office_id']);
          LRole := VarText(LRow['role']);
          LName := VarText(LRow['full_name']);
          LEmail := VarText(LRow['email']);
          LOfficeName := VarText(LRow['office_name']);
          LDocument := OnlyDigits(VarText(LRow['cnpj']));
          LActiveUsers := StrToIntDef(VarText(LRow['active_users']), 0);
          LPlanText := VarText(LRow['plan']);
          LTrialFromDb := VarText(LRow['trial_iso']);
        finally
          LRow.Free;
        end;
      end);

    { so o Titular gerencia a assinatura (o Socio configura a equipe, menos a assinatura e a titularidade: PERMISSOES.md) }
    if LRole <> 'owner' then
      raise ETramoHttp.Create(403, 'FORBIDDEN',
        Pt('Somente o Titular do escrit\u00f3rio gerencia a assinatura.'));

    LManagedBy := '';
    LSource := '';
    LTrialIso := '';
    if LPlanText <> '' then
    begin
      LPlan := TJSONObject.ParseJSONValue(LPlanText) as TJSONObject;
      if LPlan <> nil then
      begin
        LManagedBy := JsonStr(LPlan, 'managed_by');
        LSource := JsonStr(LPlan, 'source');
        LTrialIso := LTrialFromDb;
      end;
    end;
    { licenca dada a mao (as permanentes e as de teste): a cobranca nao mexe nela }
    if LManagedBy = 'manual' then
      raise ETramoHttp.Create(409, 'LICENSE-MANUAL',
        Pt('A licen\u00e7a deste escrit\u00f3rio \u00e9 gerenciada pelo suporte do Tramo e n\u00e3o tem assinatura online.'));
    if LNewDocument <> '' then
      LDocument := LNewDocument;
    if LDocument = '' then
      raise ETramoHttp.Create(422, 'OFFICE-DOCUMENT',
        Pt('Informe o CNPJ ou o CPF do escrit\u00f3rio em Configura\u00e7\u00f5es antes de assinar.'));
    if not IsValidDocument(LDocument) then
      raise ETramoHttp.Create(422, 'OFFICE-DOCUMENT',
        Pt('O CNPJ ou CPF do escrit\u00f3rio n\u00e3o \u00e9 v\u00e1lido. Confira os n\u00fameros.'));
    { Gravado pela funcao da migration 018, e nao como a pessoa: com o teste vencido o escritorio esta em somente leitura, e e
      justamente ai que ele precisa assinar. }
    if LNewDocument <> '' then
      RunAsAdmin(GDb,
        procedure(const ATx: IFwkTransaction)
        var
          LRow: TFwkRow;
        begin
          if GDb.QueryOne('SELECT app.set_office_document(CAST(:u AS uuid), CAST(:o AS uuid), CAST(:d AS text)) AS saved',
            [TFwkParam.Create('u', LCaller.UserId), TFwkParam.Create('o', LOfficeId), TFwkParam.Create('d', LNewDocument)], LRow, ATx) then
            try
              LSaved := Boolean(LRow['saved']);
            finally
              LRow.Free;
            end;
        end);
    if (LNewDocument <> '') and not LSaved then
      raise Exception.Create('o documento do escritorio nao foi gravado');

    { 1) cria ou atualiza o escritorio na cobranca }
    LCustomer := TJSONObject.Create;
    LCustomer.AddPair('tramo_office_id', LOfficeId);
    LCustomer.AddPair('office_name', LOfficeName);
    LCustomer.AddPair('owner_name', LName);
    LCustomer.AddPair('owner_email', LEmail);
    LCustomer.AddPair('document', LDocument);
    if (LSource = 'trial') and (LTrialIso <> '') then
      LCustomer.AddPair('trial_ends_at', LTrialIso);
    LReply := AdminPost('/clientes', LCustomer.ToJSON);
    if (LReply.Status <> 200) and (LReply.Status <> 201) then
      RaiseAdminFailure(LReply, 'clientes ' + IntToStr(LReply.Status));

    { 2) link de uso unico da tela de gestao }
    LLink := TJSONObject.Create;
    LLink.AddPair('tramo_office_id', LOfficeId);
    LLink.AddPair('user_name', LName);
    LLink.AddPair('user_email', LEmail);
    LLink.AddPair('active_users', TJSONNumber.Create(LActiveUsers));
    LLink.AddPair('storage_gb_used', TJSONNumber.Create(StorageGbUsed(LCaller.UserId)));
    LReply := AdminPost('/sessoes-gestao', LLink.ToJSON);
    if (LReply.Status <> 200) and (LReply.Status <> 201) then
      RaiseAdminFailure(LReply, 'sessoes-gestao ' + IntToStr(LReply.Status));

    LReplyJson := TJSONObject.ParseJSONValue(LReply.Body);
    LUrl := '';
    LExpires := '';
    if LReplyJson is TJSONObject then
    begin
      LData := TJSONObject(LReplyJson).GetValue('data');
      if LData is TJSONObject then
      begin
        LUrl := JsonStr(TJSONObject(LData), 'url');
        LExpires := JsonStr(TJSONObject(LData), 'expires_at');
      end;
    end;
    if LUrl = '' then
      raise ETramoHttp.Create(503, 'BILLING-OFF', Pt('A tela de assinatura ainda n\u00e3o est\u00e1 dispon\u00edvel neste ambiente.'));

    LOut := TJSONObject.Create;
    LOut.AddPair('url', LUrl);
    LOut.AddPair('expires_at', LExpires);
    RenderOk(LOut);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
  LReplyJson.Free;
  LLink.Free;
  LCustomer.Free;
  LPlan.Free;
end;

end.
