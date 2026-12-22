unit TramoClientControllerU;

// Clientes do escritorio. A tela /clients e manager+; o banco deixa o team escrever (policy "Office Manage Clients"), entao a
// regra do servidor (rlClientsWrite) fecha essa diferenca e a API fica igual a UI. A leitura e de todo o escritorio (o nome do
// cliente aparece na lista de projetos de qualquer papel).
//
// O contrato usa as COLUNAS do banco (snake_case). O front de hoje converte nomeCompleto/endereco/dataNascimento dentro do
// service; essa conversao fica no adaptador da Fase 3, nao aqui. CPF, CNPJ, telefone e CEP chegam com ou sem mascara: o
// servidor guarda so os digitos.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/clients')]
  TClientsController = class(TTramoController)
  public
    // GET ?include_archived=true -> clientes do escritorio por nome, cada um com `projects` (quantos projetos tem)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListClients;

    // GET -> de cada projeto do escritorio com cliente: client_id, status, stage, archived, lost, proposta_aberta
    [MVCPath('/project-summaries')]
    [MVCHTTPMethod([httpGET])]
    procedure ProjectSummaries;

    // POST { ids?: [uuid] } -> [{ id, birth_day, birth_month, data_nascimento }]: o aniversario dos clientes (funcao
    //   client_birthdays, Bloco 51): dia e mes para quem le o cliente; a data completa so para a gestao
    [MVCPath('/birthdays')]
    [MVCHTTPMethod([httpPOST])]
    procedure Birthdays;

    // GET -> projetos nao arquivados e nao perdidos do cliente: { id, name, proposta }
    [MVCPath('/($id)/active-projects')]
    [MVCHTTPMethod([httpGET])]
    procedure ActiveProjects;

    // GET -> um cliente (todas as colunas); 404 se nao e do escritorio
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetClient;

    // POST { name, tipo_pessoa?, email?, phone?, cpf?, cnpj?, document?, rg?, ... } -> 201 + cliente
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateClient;

    // PATCH com qualquer campo acima (inclui archived e status) -> cliente
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateClient;

    // GET -> { projetos: [{ name, archived, lost }], lancamentos, previstos }: o que a exclusao do cliente alcanca (a janela
    //   "Excluir cliente" do v1). Com projeto, o banco recusa a exclusao (Bloco 4); os lancamentos e os previstos ficam, com o nome.
    [MVCPath('/($id)/delete-impact')]
    [MVCHTTPMethod([httpGET])]
    procedure DeleteImpact;

    // DELETE -> { deleted, lancamentos_soltos, previstos_soltos }. Cliente com projeto: 409 cliente_com_projeto (Bloco 4). Sem
    //   projeto, o banco guarda o nome em cliente_avulso e solta os lancamentos e os previstos (FK SET NULL).
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveClient;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoQueryU,
  TramoUtilU;

function ClientFields: TArray<TPatchField>;
begin
  SetLength(Result, 22);
  Result[0] := PF('name', pkText);
  Result[1] := PF('email', pkText);
  Result[2] := PF('phone', pkText);
  Result[3] := PF('tipo_pessoa', pkText);
  Result[4] := PF('document', pkText);
  Result[5] := PF('cpf', pkText);
  Result[6] := PF('cnpj', pkText);
  Result[7] := PF('rg', pkText);
  Result[8] := PF('inscricao_estadual', pkText);
  Result[9] := PF('ocupacao', pkText);
  Result[10] := PF('data_nascimento', pkDate);
  Result[11] := PF('status', pkText);
  Result[12] := PF('rua', pkText);
  Result[13] := PF('numero', pkText);
  Result[14] := PF('bairro', pkText);
  Result[15] := PF('cidade', pkText);
  Result[16] := PF('estado', pkText);
  Result[17] := PF('cep', pkText);
  Result[18] := PF('complemento', pkText);
  Result[19] := PF('observacoes', pkText);
  Result[20] := PF('archived', pkBool);
  Result[21] := PF('contato', pkText);
end;

{ Normaliza o corpo antes de gravar: nome aparado, so digitos onde chega mascara, tipo de pessoa valido. }
procedure NormalizeClientBody(const ABody: TJSONObject);
var
  LValue: TJSONValue;
  LType: string;
begin
  TrimRequired(ABody, 'name', 200);
  DigitsOnly(ABody, 'cpf');
  DigitsOnly(ABody, 'cnpj');
  DigitsOnly(ABody, 'document');
  DigitsOnly(ABody, 'phone');
  DigitsOnly(ABody, 'cep');
  LValue := ABody.GetValue('tipo_pessoa');
  if LValue is TJSONString then
  begin
    LType := TJSONString(LValue).Value;
    if (LType <> 'fisica') and (LType <> 'juridica') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo_pessoa deve ser fisica ou juridica'));
  end;
end;

procedure TClientsController.ListClients;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(x.j ORDER BY x.name), CAST(''[]'' AS jsonb)) AS text) AS j FROM (' +
      'SELECT c.name, ' + ClientJson('c') + ' || jsonb_build_object(''projects'', (SELECT count(*) FROM public.projects p ' +
      'WHERE p.client_id = c.id AND p.office_id = public.get_my_office_id())) AS j ' +
      'FROM public.clients c WHERE c.office_id = public.get_my_office_id() ' +
      'AND (:inc = ''true'' OR c.archived IS DISTINCT FROM true)) x',
      [TFwkParam.Create('inc', LowerCase(Trim(Context.Request.QueryStringParam('include_archived'))))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TClientsController.Birthdays;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LIds: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LIds := BodyIdList(LBody, 'ids', 200);
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT b.id, b.birth_day, b.birth_month, b.data_nascimento ' +
      'FROM public.client_birthdays(CASE WHEN :ids = '''' THEN NULL ELSE CAST(string_to_array(:ids, '','') AS uuid[]) END) b', 'x.id'),
      [TFwkParam.Create('ids', LIds)]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TClientsController.ProjectSummaries;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(coalesce(jsonb_agg(jsonb_build_object(''client_id'', p.client_id, ''status'', p.status, ' +
      '''stage'', p.stage, ''archived'', coalesce(p.archived, false), ''lost'', coalesce(p.lost, false), ' +
      '''proposta_aberta'', EXISTS (SELECT 1 FROM public.project_proposals pp WHERE pp.project_id = p.id ' +
      'AND pp.closed_at IS NULL))), CAST(''[]'' AS jsonb)) AS text) AS j FROM public.projects p ' +
      'WHERE p.office_id = public.get_my_office_id() AND p.client_id IS NOT NULL', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TClientsController.ActiveProjects;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { proposta = ainda nao esta em producao (status fora de Em Andamento e Em Obra), como o aviso de arquivar da tela. }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT p.id, coalesce(NULLIF(p.title, ''''), NULLIF(p.nome_project, ''''), CAST(:fallback AS text)) AS name, ' +
      'coalesce(p.status, '''') NOT IN (''Em Andamento'', ''Em Obra'') AS proposta FROM public.projects p ' +
      'WHERE p.client_id = CAST(:id AS uuid) AND p.office_id = public.get_my_office_id() ' +
      'AND p.archived IS DISTINCT FROM true AND p.lost IS DISTINCT FROM true', 'x.name'),
      [TFwkParam.Create('fallback', Pt('Projeto sem nome')), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TClientsController.GetClient;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'SELECT CAST(' + ClientJson('c') + ' AS text) AS j FROM public.clients c WHERE c.id = CAST(:id AS uuid) AND c.office_id = public.get_my_office_id()',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TClientsController.CreateClient;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCols, LVals: string;
  LParams: TArray<TFwkParam>;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if LBody.GetValue('name') = nil then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome do cliente \u00e9 obrigat\u00f3rio'));
    NormalizeClientBody(LBody);
    { Padroes da tela de hoje: status 'Ativo', nao arquivado, pessoa fisica. }
    if LBody.GetValue('status') = nil then
      LBody.AddPair('status', 'Ativo');
    if LBody.GetValue('archived') = nil then
      LBody.AddPair('archived', TJSONBool.Create(False));
    if LBody.GetValue('tipo_pessoa') = nil then
      LBody.AddPair('tipo_pessoa', 'fisica');
    BuildInsert(LBody, ClientFields, LCols, LVals, LParams);
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlClientsWrite,
      'INSERT INTO public.clients AS c (user_id, office_id, ' + LCols + ') VALUES (auth.uid(), ' +
      'public.get_my_office_id(), ' + LVals + ') RETURNING CAST(to_jsonb(c) AS text) AS j', LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TClientsController.UpdateClient;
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
    NormalizeClientBody(LBody);
    LSet := BuildPatch(LBody, ClientFields, LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', PathUuid('id'));
    { Sem linha = a RLS escondeu (outro escritorio) ou o papel nao pode: 404, sem dizer se existe. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlClientsWrite,
      'UPDATE public.clients AS c SET ' + LSet + ', updated_at = now() WHERE c.id = CAST(:id AS uuid) ' +
      'AND c.office_id = public.get_my_office_id() RETURNING CAST(to_jsonb(c) AS text) AS j', LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TClientsController.DeleteImpact;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlClientsWrite, SqlOne(
      'SELECT coalesce((SELECT jsonb_agg(jsonb_build_object(''name'', coalesce(NULLIF(p.title, ''''), NULLIF(p.nome_project, ''''), CAST(:fallback AS text)), ' +
      '''archived'', p.archived IS TRUE, ''lost'', p.lost IS TRUE) ORDER BY p.title) FROM public.projects p ' +
      'WHERE p.client_id = CAST(:id AS uuid) AND p.office_id = public.get_my_office_id()), CAST(''[]'' AS jsonb)) AS projetos, ' +
      '(SELECT count(*) FROM public.lancamentos l WHERE l.cliente_id = CAST(:id AS uuid) AND l.office_id = public.get_my_office_id()) AS lancamentos, ' +
      '(SELECT count(*) FROM public.orcamentos o WHERE o.cliente_id = CAST(:id AS uuid) AND o.office_id = public.get_my_office_id()) AS previstos'),
      [TFwkParam.Create('fallback', Pt('Projeto sem nome')), TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TClientsController.RemoveClient;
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
      var
        LCounts: TJSONValue;
      begin
        RequireRule(ATx, rlClientsWrite);
        // contados antes: depois da exclusao o banco ja os soltou (cliente_id nulo)
        LCounts := QueryJson(ATx, SqlOne(
          'SELECT (SELECT count(*) FROM public.lancamentos l WHERE l.cliente_id = CAST(:id AS uuid) AND l.office_id = public.get_my_office_id()) AS lancamentos_soltos, ' +
          '(SELECT count(*) FROM public.orcamentos o WHERE o.cliente_id = CAST(:id AS uuid) AND o.office_id = public.get_my_office_id()) AS previstos_soltos'),
          [TFwkParam.Create('id', LId)]);
        try
          if GDb.Execute('DELETE FROM public.clients c WHERE c.id = CAST(:id AS uuid) AND c.office_id = public.get_my_office_id()',
            [TFwkParam.Create('id', LId)], ATx) = 0 then
            raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Registro n\u00e3o encontrado ou sem permiss\u00e3o'));
          TJSONObject(LCounts).AddPair('deleted', TJSONBool.Create(True));
          LResult := LCounts;
          LCounts := nil;
        finally
          LCounts.Free;
        end;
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

end.
