unit TramoLancamentoControllerU;

// Lancamentos (receitas e despesas) e o resumo financeiro do projeto.
// Cobre lancamentoService e projectFinanceService. A leitura e o motor dos orcamentos (programacoes) estao em TramoBudgetControllerU.
//
// Quem pode: o banco ja restringe lancamentos e orcamentos a owner/admin (policies "Strict Finance"); o rlFinance devolve 403 em vez
// da lista vazia que a RLS entregaria a um manager. O resumo financeiro do projeto e a excecao: o convidado do portal tambem le as
// receitas do proprio projeto (policy "Guests can view project receipts"), entao ele fica so com a RLS.
//
// Diferencas para o front de hoje:
//  - nenhum limite de 1000 linhas (a lista de lancamentos/receitas e inteira);
//  - o que o lancamento referencia (categoria, cliente, fornecedor, projeto, programacao) tem de ser DO ESCRITORIO: as FKs do banco
//    so garantem que o registro existe; a categoria tem de ser do tipo do lancamento (a conferencia que a tela fazia antes de gravar);
//  - editar/apagar "este e os proximos" / "todos" de uma serie e uma transacao so (o front fazia um UPDATE por parcela e ignorava
//    as que falhavam), e quem manda e a linha do banco (a programacao e a data de referencia saem do lancamento, nao do corpo);
//  - a data do pagamento nunca fica no futuro, no fuso do escritorio.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/finance/transactions')]
  TTransactionsController = class(TTramoController)
  public
    // GET ?ano=&mes=&status=pago|pendente&tipo=receita|despesa -> lancamentos por data (mais novos primeiro), cada um com
    //   categoria {name,cor,icone}, cliente {id,name,email}, fornecedor {id,name} e projeto {id,title,nome_project,client_id,cliente}.
    //   Sem ano, todos; so ano, o ano todo; ano e mes, o mes.
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListTransactions;

    // GET ?date=AAAA-MM-DD&start=AAAA-MM-DD? -> { receitas, despesas }: soma dos PAGOS com categoria antes de `date` (e desde `start`)
    [MVCPath('/balance-before')]
    [MVCHTTPMethod([httpGET])]
    procedure BalanceBefore;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetTransaction;

    // POST { descricao, valor, tipo, data_transacao, categoria_id, cliente_id?, cliente_avulso?, fornecedor_id?, projeto_id?, projeto_avulso?,
    //        pago?, data_pagamento?, orcamento_origem_id?, observacao? } -> 201 o lancamento
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateTransaction;

    // PATCH { campos acima } -> o lancamento + updated_count.
    //   ?mode=current (padrao) | future | all : nos dois ultimos, e se o lancamento nasceu de uma programacao, vale para a serie (os que tem
    //   data igual ou depois deste, ou todos), numa transacao so. Nesses modos descricao, observacao e data NAO vao para os outros (cada parcela
    //   tem a sua; Item 298 do v1: o proprio recebe tudo menos a data, os outros so os nao pagos, ou com `include_paid: true` tambem os
    //   pagos, nunca pago/data do pagamento), a menos que `update_only_day: true` + data_transacao (so o DIA muda, ajustado ao fim de cada mes), e `descricao_rename:
    //   { nome_antigo, nome_novo }` troca o nome nas descricoes automaticas (igual ao nome antigo ou "Nome (Parcela X/Y)") e no item da programacao.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateTransaction;

    // DELETE ?mode=current (padrao) | future | all -> { deleted_count }. future/all numa serie: apaga os NAO pagos (os pagos ficam) e desativa a programacao.
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveTransaction;

    // POST -> inverte pago/recebido (o gatilho do banco cuida da data do pagamento) e devolve o lancamento
    [MVCPath('/($id)/toggle-paid')]
    [MVCHTTPMethod([httpPOST])]
    procedure TogglePaid;
  end;

  [MVCPath('/api/v1/finance/projects')]
  TProjectFinanceController = class(TTramoController)
  public
    // GET -> { project_id, project_name, total_contratado, total_recebido, total_a_receber, percentual_recebido, saldo_restante,
    //          parcelas: [{ id, data, valor, recebido, descricao, nota_fiscal }] }. Categorias fora da "saude do projeto" nao entram.
    //   Funciona para a equipe (owner/admin) e para o convidado do projeto: quem decide o que cada um ve e a RLS.
    [MVCPath('/($id)/summary')]
    [MVCHTTPMethod([httpGET])]
    procedure Summary;
  end;

implementation

uses
  System.SysUtils,
  System.DateUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoQueryU,
  TramoFinanceCoreU,
  TramoUtilU;

const
  NOT_NULL_KEYS: array[0..4] of string = ('descricao', 'valor', 'tipo', 'data_transacao', 'categoria_id');
  MODES = ',current,future,all,';

function TxFields: TArray<TPatchField>;
begin
  SetLength(Result, 15);
  Result[0] := PF('descricao', pkText);
  Result[1] := PF('valor', pkNumber);
  Result[2] := PF('tipo', pkText);
  Result[3] := PF('data_transacao', pkDate);
  Result[4] := PF('categoria_id', pkUuid);
  Result[5] := PF('cliente_id', pkUuid);
  Result[6] := PF('cliente_avulso', pkText);
  Result[7] := PF('fornecedor_id', pkUuid);
  Result[8] := PF('projeto_id', pkUuid);
  Result[9] := PF('projeto_avulso', pkText);
  Result[10] := PF('pago', pkBool);
  Result[11] := PF('data_pagamento', pkDate);
  Result[12] := PF('orcamento_origem_id', pkUuid);
  Result[13] := PF('observacao', pkText);
  // Bloco 48 do v1: a caixinha "Entra na saude do projeto?" (so nas receitas do projeto; padrao true)
  Result[14] := PF('entra_saude_projeto', pkBool);
end;

// Aparar, vazio vira null (o `|| null` do front) e o que nao pode ser nulo. Nao confere se os campos existem na lista (BuildInsert/BuildPatch conferem).
procedure NormalizeTx(const ABody: TJSONObject);
var
  I: Integer;
  LTipo: string;
begin
  for I := Low(NOT_NULL_KEYS) to High(NOT_NULL_KEYS) do
    if ABody.GetValue(NOT_NULL_KEYS[I]) is TJSONNull then
      raise ETramoHttp.Create(400, 'VAL-NULL', Format(Pt('O campo %s n\u00e3o pode ser nulo'), [NOT_NULL_KEYS[I]]));
  if ABody.GetValue('descricao') <> nil then
    TrimRequired(ABody, 'descricao', 500);
  NullIfEmpty(ABody, 'cliente_avulso');
  NullIfEmpty(ABody, 'projeto_avulso');
  NullIfEmpty(ABody, 'observacao');
  if ABody.GetValue('tipo') <> nil then
  begin
    LTipo := JsonStr(ABody, 'tipo');
    if (LTipo <> 'receita') and (LTipo <> 'despesa') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
  end;
end;

procedure RequireField(const ABody: TJSONObject; const AName: string);
begin
  if not BodyHas(ABody, AName) then
    raise ETramoHttp.Create(400, 'VAL-REQUIRED', Format(Pt('O campo %s \u00e9 obrigat\u00f3rio'), [AName]));
end;

// Confere, DENTRO da transacao, que categoria, cliente, fornecedor, projeto e programacao do corpo sao do escritorio e que a categoria e do tipo.
procedure CheckTxRefs(const ATx: IFwkTransaction; const ABody: TJSONObject; const ATipo, ACategoria: string; const ACheckCategoryType: Boolean);
begin
  if ACheckCategoryType then
    RequireCategoryType(ATx, ACategoria, ATipo)
  else
    RequireRef(ATx, rkCategory, BodyUuid(ABody, 'categoria_id'));
  RequireRef(ATx, rkClient, BodyUuid(ABody, 'cliente_id'));
  RequireRef(ATx, rkSupplier, BodyUuid(ABody, 'fornecedor_id'));
  RequireRef(ATx, rkProject, BodyUuid(ABody, 'projeto_id'));
  RequireRef(ATx, rkBudget, BodyUuid(ABody, 'orcamento_origem_id'));
end;

// A data do pagamento nunca fica no futuro (no fuso do escritorio). AWhere filtra as linhas (alias l, sempre do escritorio).
procedure ClampPaymentDate(const ATx: IFwkTransaction; const AWhere: string; const AParams: TArray<TFwkParam>);
var
  LParams: TArray<TFwkParam>;
begin
  LParams := AParams;
  SetLength(LParams, Length(LParams) + 1);
  LParams[High(LParams)] := TzParam;
  GDb.Execute('UPDATE public.lancamentos l SET data_pagamento = ' + SQL_TODAY + ' WHERE l.office_id = ' + MY_OFFICE +
    ' AND l.data_pagamento > ' + SQL_TODAY + ' AND ' + AWhere, LParams, ATx);
end;

function ModeParam(const AText: string): string;
begin
  Result := LowerCase(Trim(AText));
  if Result = '' then
    Result := 'current';
  if Pos(',' + Result + ',', MODES) = 0 then
    raise ETramoHttp.Create(400, 'VAL-MODE', Pt('mode deve ser current, future ou all'));
end;

// ====================================================================================================================
// Lancamentos
// ====================================================================================================================

// Uma data AAAA-MM-DD da URL ('' se ausente); 400 se vier em outro formato.
function QueryDay(AController: TTramoController; const AValue, AName: string): string;
var
  LDate: TDateTime;
begin
  Result := Trim(AValue);
  if (Result <> '') and ((Length(Result) <> 10) or not TryISO8601ToDate(Result, LDate)) then
    raise ETramoHttp.Create(400, 'VAL-DATE', Format(Pt('%s deve ser uma data AAAA-MM-DD'), [AName]));
end;

procedure TTransactionsController.ListTransactions;
var
  LCaller: TTramoCaller;
  LAno, LMes: Integer;
  LStatus, LTipo, LPeriod, LCashFrom, LCashTo, LDueFrom, LDueTo, LSupplier, LBudget, LAfter: string;
begin
  try
    LCaller := Authenticate;
    LAno := QueryInt('ano', 0, 0, 9999);
    LMes := QueryInt('mes', 0, 0, 12);
    LStatus := LowerCase(Trim(Context.Request.QueryStringParam('status')));
    if (LStatus <> '') and (LStatus <> 'pago') and (LStatus <> 'pendente') then
      raise ETramoHttp.Create(400, 'VAL-STATUS', Pt('status deve ser pago ou pendente'));
    LTipo := LowerCase(Trim(Context.Request.QueryStringParam('tipo')));
    if (LTipo <> '') and (LTipo <> 'receita') and (LTipo <> 'despesa') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
    // Filtros do Financeiro do v1 (13/11/2026):
    //   period=both: com ano (e mes), o lancamento do periodo pelo vencimento OU o pago no periodo pelo pagamento;
    //   cash_from/cash_to: os pagos pela data de caixa (o pagamento; sem ela, o vencimento) no intervalo;
    //   due_from/due_to: os pendentes com o vencimento no intervalo;
    //   fornecedor_id; orcamento_id com after (vencimento depois de after): ha lancamento posterior na serie.
    LPeriod := LowerCase(Trim(Context.Request.QueryStringParam('period')));
    LCashFrom := QueryDay(Self, Context.Request.QueryStringParam('cash_from'), 'cash_from');
    LCashTo := QueryDay(Self, Context.Request.QueryStringParam('cash_to'), 'cash_to');
    LDueFrom := QueryDay(Self, Context.Request.QueryStringParam('due_from'), 'due_from');
    LDueTo := QueryDay(Self, Context.Request.QueryStringParam('due_to'), 'due_to');
    LAfter := QueryDay(Self, Context.Request.QueryStringParam('after'), 'after');
    LSupplier := LowerCase(Trim(Context.Request.QueryStringParam('fornecedor_id')));
    LBudget := LowerCase(Trim(Context.Request.QueryStringParam('orcamento_id')));
    if ((LSupplier <> '') and not IsUuid(LSupplier)) or ((LBudget <> '') and not IsUuid(LBudget)) then
      raise ETramoHttp.Create(400, 'VAL-ID', Pt('Identificador inv\u00e1lido na consulta'));
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT ' + LANC_COLUMNS + ' FROM public.lancamentos l ' +
      'CROSS JOIN LATERAL (SELECT make_date(greatest(CAST(:ano AS integer), 1), greatest(CAST(:mes AS integer), 1), 1) AS de) p0 ' +
      'CROSS JOIN LATERAL (SELECT CAST(p0.de + CASE WHEN CAST(:mes AS integer) > 0 THEN interval ''1 month'' ELSE interval ''1 year'' END AS date) AS ate) p1 ' +
      'WHERE l.office_id = ' + MY_OFFICE +
      ' AND (CAST(:ano AS integer) = 0 OR (l.data_transacao >= p0.de AND l.data_transacao < p1.ate) ' +
      'OR (CAST(:period AS text) = ''both'' AND l.pago AND l.data_pagamento >= p0.de AND l.data_pagamento < p1.ate)) ' +
      'AND (CAST(:status AS text) = '''' OR (CAST(:status AS text) = ''pago'' AND l.pago) OR (CAST(:status AS text) = ''pendente'' AND NOT l.pago)) ' +
      'AND (CAST(:tipo AS text) = '''' OR l.tipo = CAST(:tipo AS text)) ' +
      'AND (CAST(:cto AS text) = '''' OR (l.pago AND coalesce(l.data_pagamento, l.data_transacao) <= CAST(NULLIF(:cto, '''') AS date) ' +
      'AND (CAST(:cfrom AS text) = '''' OR coalesce(l.data_pagamento, l.data_transacao) >= CAST(NULLIF(:cfrom, '''') AS date)))) ' +
      'AND (CAST(:dto AS text) = '''' OR (NOT l.pago AND l.data_transacao <= CAST(NULLIF(:dto, '''') AS date) ' +
      'AND (CAST(:dfrom AS text) = '''' OR l.data_transacao >= CAST(NULLIF(:dfrom, '''') AS date)))) ' +
      'AND (CAST(:sup AS text) = '''' OR l.fornecedor_id = CAST(NULLIF(:sup, '''') AS uuid)) ' +
      'AND (CAST(:bud AS text) = '''' OR (l.orcamento_origem_id = CAST(NULLIF(:bud, '''') AS uuid) ' +
      'AND (CAST(:after AS text) = '''' OR l.data_transacao > CAST(NULLIF(:after, '''') AS date))))',
      'x.data_transacao DESC, x.created_at DESC, x.id'),
      [TFwkParam.Create('ano', LAno), TFwkParam.Create('mes', LMes), TFwkParam.Create('status', LStatus), TFwkParam.Create('tipo', LTipo),
       TFwkParam.Create('period', LPeriod), TFwkParam.Create('cfrom', LCashFrom), TFwkParam.Create('cto', LCashTo),
       TFwkParam.Create('dfrom', LDueFrom), TFwkParam.Create('dto', LDueTo), TFwkParam.Create('sup', LSupplier),
       TFwkParam.Create('bud', LBudget), TFwkParam.Create('after', LAfter)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTransactionsController.BalanceBefore;
var
  LCaller: TTramoCaller;
  LDate, LStart: string;
  LDummy: TDateTime;
begin
  try
    LCaller := Authenticate;
    LDate := Trim(Context.Request.QueryStringParam('date'));
    LStart := Trim(Context.Request.QueryStringParam('start'));
    if (Length(LDate) <> 10) or not TryISO8601ToDate(LDate, LDummy) then
      raise ETramoHttp.Create(400, 'VAL-DATE', Pt('Informe date=AAAA-MM-DD'));
    if (LStart <> '') and ((Length(LStart) <> 10) or not TryISO8601ToDate(LStart, LDummy)) then
      raise ETramoHttp.Create(400, 'VAL-DATE', Pt('start deve ser AAAA-MM-DD'));
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''receitas'', coalesce(sum(l.valor) FILTER (WHERE l.tipo = ''receita''), 0), ' +
      '''despesas'', coalesce(sum(l.valor) FILTER (WHERE l.tipo = ''despesa''), 0)) AS text) AS j FROM public.lancamentos l ' +
      'WHERE l.office_id = ' + MY_OFFICE + ' AND l.pago AND l.categoria_id IS NOT NULL AND l.data_transacao < CAST(:lim AS date) ' +
      'AND (CAST(NULLIF(:start, '''') AS date) IS NULL OR l.data_transacao >= CAST(NULLIF(:start, '''') AS date))',
      [TFwkParam.Create('lim', LDate), TFwkParam.Create('start', LStart)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTransactionsController.GetTransaction;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlFinance, SqlOne('SELECT ' + LANC_COLUMNS + ' FROM public.lancamentos l WHERE l.id = CAST(:id AS uuid) ' +
      'AND l.office_id = ' + MY_OFFICE), [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TTransactionsController.CreateTransaction;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCols, LVals, LTipo, LCategoria: string;
  LParams: TArray<TFwkParam>;
  LPago: Boolean;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    NormalizeTx(LBody);
    RequireField(LBody, 'descricao');
    RequireField(LBody, 'valor');
    RequireField(LBody, 'tipo');
    RequireField(LBody, 'data_transacao');
    RequireField(LBody, 'categoria_id');
    LTipo := JsonStr(LBody, 'tipo');
    LCategoria := BodyUuid(LBody, 'categoria_id');
    LPago := (LBody.GetValue('pago') is TJSONBool) and TJSONBool(LBody.GetValue('pago')).AsBoolean;
    // so um lancamento que ja nasce pago tem data de pagamento (o gatilho do banco decide quando ela nao vem)
    if not LPago then
      LBody.RemovePair('data_pagamento').Free;
    BuildInsert(LBody, TxFields, LCols, LVals, LParams);

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LId: string;
      begin
        RequireRule(ATx, rlFinance);
        CheckTxRefs(ATx, LBody, LTipo, LCategoria, True);
        if not GDb.QueryOne('INSERT INTO public.lancamentos AS l (user_id, office_id, ' + LCols + ') VALUES (auth.uid(), ' + MY_OFFICE + ', ' + LVals +
          ') RETURNING CAST(l.id AS text) AS id', LParams, LRow, ATx) then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        try
          LId := VarText(LRow['id']);
        finally
          LRow.Free;
        end;
        ClampPaymentDate(ATx, 'l.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)]);
        LResult := LancamentoJson(ATx, LId);
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

// "Este e os proximos" / "todos": o WHERE das linhas da serie. :o = programacao, :mode, :cur = data do lancamento de referencia.
const
  SERIES_WHERE = 'l.orcamento_origem_id = CAST(:o AS uuid) AND (CAST(:mode AS text) = ''all'' OR l.data_transacao >= CAST(:cur AS date))';
  // Item 298 do v1: os OUTROS da serie (o proprio ja foi gravado); sem include_paid, so os nao pagos. :self, :inc
  SERIES_OTHERS = SERIES_WHERE + ' AND l.id <> CAST(:self AS uuid) AND (CAST(:inc AS boolean) OR NOT coalesce(l.pago, false))';
  PARCELA_RE = '''\s*\(Parcela \d+/\d+\)\s*$''';

function SeriesParams(const AOrigin, AMode, ACur: string): TArray<TFwkParam>;
begin
  Result := [TFwkParam.Create('o', AOrigin), TFwkParam.Create('mode', AMode), TFwkParam.Create('cur', ACur)];
end;

function OthersParams(const AOrigin, AMode, ACur, ASelf: string; const AIncludePaid: Boolean): TArray<TFwkParam>;
begin
  Result := SeriesParams(AOrigin, AMode, ACur) + [TFwkParam.Create('self', ASelf), TFwkParam.Create('inc', AIncludePaid)];
end;

// Aplica o PATCH na serie da programacao. Devolve quantas linhas foram atualizadas. Dentro de RunAsUser.
// Item 298 do v1 (13/11/2026): o lancamento ABERTO recebe tudo o que foi digitado (menos a data), mesmo ja pago; os outros da serie
// recebem o resto menos data, pago e data do pagamento, e so os nao pagos (com AIncludePaid, os pagos tambem). A descricao digitada vai
// aos outros pela troca de nome (preserva o "(Parcela X/Y)" e nao mexe na digitada pela pessoa).
function ApplySeriesUpdate(const ATx: IFwkTransaction; const AId, AMode, AOrigin, ACur: string; const ABody: TJSONObject;
  const AOnlyDay, AIncludePaid: Boolean; const AOldName, ANewName: string): Integer;
var
  LSet, LDate, LOldName, LNewName, LSupplier: string;
  LParams: TArray<TFwkParam>;
  LHasSupplier, LHasPayDate, LOwnDesc: Boolean;
  LDay: Integer;
  LOwn: TJSONObject;
  LRow: TFwkRow;
begin
  Result := 0;
  LDate := JsonStr(ABody, 'data_transacao');

  // so o DIA muda: cada parcela mantem o mes e o dia vai para o novo, ajustado ao ultimo dia do mes
  if AOnlyDay and (LDate <> '') then
  begin
    LDay := StrToIntDef(Copy(LDate, 9, 2), 0);
    if (LDay < 1) or (LDay > 31) then
      raise ETramoHttp.Create(400, 'VAL-DATE', Pt('data_transacao inv\u00e1lida'));
    LParams := SeriesParams(AOrigin, AMode, ACur);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('day', LDay);
    Exit(GDb.Execute('UPDATE public.lancamentos l SET data_transacao = make_date(CAST(extract(year FROM l.data_transacao) AS integer), ' +
      'CAST(extract(month FROM l.data_transacao) AS integer), least(CAST(:day AS integer), CAST(extract(day FROM (date_trunc(''month'', ' +
      'l.data_transacao) + interval ''1 month'' - interval ''1 day'')) AS integer))) WHERE l.office_id = ' + MY_OFFICE + ' AND ' + SERIES_WHERE, LParams, ATx));
  end;

  ABody.RemovePair('data_transacao').Free;
  LHasSupplier := ABody.GetValue('fornecedor_id') <> nil;
  LSupplier := BodyUuid(ABody, 'fornecedor_id');
  LOldName := AOldName;
  LNewName := ANewName;
  LOwnDesc := ABody.GetValue('descricao') <> nil;

  // 1) o proprio
  if ABody.Count > 0 then
  begin
    LOwn := TJSONObject(ABody.Clone);
    try
      LHasPayDate := BodyHas(LOwn, 'data_pagamento');
      LSet := BuildPatch(LOwn, TxFields, LParams);
    finally
      LOwn.Free;
    end;
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', AId);
    if GDb.Execute('UPDATE public.lancamentos l SET ' + LSet + ' WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE, LParams, ATx) = 0 then
      raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
    if LHasPayDate then
      ClampPaymentDate(ATx, 'l.id = CAST(:id AS uuid)', [TFwkParam.Create('id', AId)]);
    Result := 1;
  end;

  // 2) os outros: pago e data do pagamento sao so do lancamento; a descricao vai pela troca de nome
  ABody.RemovePair('pago').Free;
  ABody.RemovePair('data_pagamento').Free;
  if ABody.GetValue('descricao') <> nil then
  begin
    if LOldName = '' then
      if GDb.QueryOne('SELECT btrim(regexp_replace(coalesce(l.descricao, ''''), ' + PARCELA_RE + ', '''')) AS a, ' +
        'btrim(regexp_replace(coalesce(CAST(:d AS text), ''''), ' + PARCELA_RE + ', '''')) AS b FROM public.lancamentos l ' +
        'WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE,
        [TFwkParam.Create('d', JsonStr(ABody, 'descricao')), TFwkParam.Create('id', AId)], LRow, ATx) then
        try
          if VarText(LRow['a']) <> VarText(LRow['b']) then
          begin
            LOldName := VarText(LRow['a']);
            LNewName := VarText(LRow['b']);
          end;
        finally
          LRow.Free;
        end;
    ABody.RemovePair('descricao').Free;
  end;
  if ABody.Count > 0 then
  begin
    LSet := BuildPatch(ABody, TxFields, LParams);
    LParams := LParams + OthersParams(AOrigin, AMode, ACur, AId, AIncludePaid);
    Result := Result + GDb.Execute('UPDATE public.lancamentos l SET ' + LSet + ' WHERE l.office_id = ' + MY_OFFICE + ' AND ' + SERIES_OTHERS, LParams, ATx);
  end;

  // o fornecedor tambem vale para os meses que ainda serao gerados: vai para a programacao (sem isso a janela futura nasceria com o antigo)
  if LHasSupplier then
    GDb.Execute('UPDATE public.orcamentos o SET fornecedor_id = CAST(NULLIF(:f, '''') AS uuid) WHERE o.id = CAST(:o AS uuid) AND o.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('f', LSupplier), TFwkParam.Create('o', AOrigin)], ATx);

  // descricao AUTOMATICA acompanha a troca de nome (igual ao nome antigo, ou "Nome (Parcela X/Y)"); a digitada pela pessoa fica
  if (LOldName <> '') and (LNewName <> '') then
  begin
    LParams := OthersParams(AOrigin, AMode, ACur, AId, AIncludePaid) + [TFwkParam.Create('old', LOldName), TFwkParam.Create('new', LNewName)];
    GDb.Execute('UPDATE public.lancamentos l SET descricao = CASE WHEN btrim(l.descricao) = CAST(:old AS text) THEN CAST(:new AS text) ' +
      'ELSE CAST(:new AS text) || substring(btrim(l.descricao) from ''\s*\(Parcela \d+/\d+\)$'') END WHERE l.office_id = ' + MY_OFFICE + ' AND ' + SERIES_OTHERS +
      ' AND (btrim(l.descricao) = CAST(:old AS text) OR (btrim(l.descricao) ~ ''\s*\(Parcela \d+/\d+\)$'' AND ' +
      'btrim(regexp_replace(btrim(l.descricao), ''\s*\(Parcela \d+/\d+\)$'', '''')) = CAST(:old AS text)))', LParams, ATx);
    { o proprio lancamento tambem troca de nome quando a descricao dele nao veio no corpo (so o descricao_rename) }
    if not LOwnDesc then
      GDb.Execute('UPDATE public.lancamentos l SET descricao = CASE WHEN btrim(l.descricao) = CAST(:old AS text) THEN CAST(:new AS text) ' +
        'ELSE CAST(:new AS text) || substring(btrim(l.descricao) from ''\s*\(Parcela \d+/\d+\)$'') END WHERE l.id = CAST(:self AS uuid) AND l.office_id = ' + MY_OFFICE +
        ' AND (btrim(l.descricao) = CAST(:old AS text) OR (btrim(l.descricao) ~ ''\s*\(Parcela \d+/\d+\)$'' AND ' +
        'btrim(regexp_replace(btrim(l.descricao), ''\s*\(Parcela \d+/\d+\)$'', '''')) = CAST(:old AS text)))',
        [TFwkParam.Create('self', AId), TFwkParam.Create('old', LOldName), TFwkParam.Create('new', LNewName)], ATx);
    GDb.Execute('UPDATE public.orcamentos o SET item = CAST(:new AS text) WHERE o.id = CAST(:o AS uuid) AND o.office_id = ' + MY_OFFICE +
      ' AND btrim(o.item) = CAST(:old AS text)', [TFwkParam.Create('new', LNewName), TFwkParam.Create('o', AOrigin), TFwkParam.Create('old', LOldName)], ATx);
  end;
end;

procedure TTransactionsController.UpdateTransaction;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LMode, LOldName, LNewName: string;
  LOnlyDay, LIncludePaid: Boolean;
  LRename: TJSONValue;
  LResult: TJSONValue;
  LTipoInBody, LCategoriaInBody: Boolean;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LMode := ModeParam(Context.Request.QueryStringParam('mode'));
    LBody := ReadBody;

    // as chaves de controle da edicao em serie saem do corpo antes da lista branca
    LOnlyDay := (LBody.GetValue('update_only_day') is TJSONBool) and TJSONBool(LBody.GetValue('update_only_day')).AsBoolean;
    LBody.RemovePair('update_only_day').Free;
    LIncludePaid := (LBody.GetValue('include_paid') is TJSONBool) and TJSONBool(LBody.GetValue('include_paid')).AsBoolean;
    LBody.RemovePair('include_paid').Free;
    LOldName := '';
    LNewName := '';
    LRename := LBody.GetValue('descricao_rename');
    if LRename is TJSONObject then
    begin
      LOldName := JsonStr(TJSONObject(LRename), 'nome_antigo');
      LNewName := Trim(JsonStr(TJSONObject(LRename), 'nome_novo'));
    end
    else if (LRename <> nil) and not (LRename is TJSONNull) then
      raise ETramoHttp.Create(400, 'VAL-RENAME', Pt('descricao_rename deve ser { nome_antigo, nome_novo }'));
    LBody.RemovePair('descricao_rename').Free;

    NormalizeTx(LBody);
    LTipoInBody := LBody.GetValue('tipo') <> nil;
    LCategoriaInBody := LBody.GetValue('categoria_id') <> nil;
    if (LBody.Count = 0) and (LOldName = '') then
      raise ETramoHttp.Create(400, 'VAL-EMPTY', Pt('Nenhum campo para alterar'));

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LCur, LOrigin, LCurTipo, LCurCategoria, LSet, LTipo, LCategoria: string;
        LParams: TArray<TFwkParam>;
        LCount: Integer;
        LHasPayDate: Boolean;
      begin
        RequireRule(ATx, rlFinance);
        if not GDb.QueryOne('SELECT CAST(l.data_transacao AS text) AS d, coalesce(CAST(l.orcamento_origem_id AS text), '''') AS o, l.tipo AS tipo, ' +
          'coalesce(CAST(l.categoria_id AS text), '''') AS c FROM public.lancamentos l WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Lan\u00e7amento n\u00e3o encontrado'));
        try
          LCur := VarText(LRow['d']);
          LOrigin := VarText(LRow['o']);
          LCurTipo := VarText(LRow['tipo']);
          LCurCategoria := VarText(LRow['c']);
        finally
          LRow.Free;
        end;

        // trocar a categoria ou o tipo: a categoria resultante tem de ser do tipo resultante
        LTipo := LCurTipo;
        if LTipoInBody then
          LTipo := JsonStr(LBody, 'tipo');
        LCategoria := LCurCategoria;
        if LCategoriaInBody then
          LCategoria := BodyUuid(LBody, 'categoria_id');
        CheckTxRefs(ATx, LBody, LTipo, LCategoria, LTipoInBody or LCategoriaInBody);

        if (LMode = 'current') or (LOrigin = '') then
        begin
          LHasPayDate := BodyHas(LBody, 'data_pagamento');
          LSet := BuildPatch(LBody, TxFields, LParams);
          SetLength(LParams, Length(LParams) + 1);
          LParams[High(LParams)] := TFwkParam.Create('id', LId);
          LCount := GDb.Execute('UPDATE public.lancamentos l SET ' + LSet + ' WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE, LParams, ATx);
          if LCount = 0 then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
          if LHasPayDate then
            ClampPaymentDate(ATx, 'l.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)]);
        end
        else
          LCount := ApplySeriesUpdate(ATx, LId, LMode, LOrigin, LCur, LBody, LOnlyDay, LIncludePaid, LOldName, LNewName);

        LResult := LancamentoJson(ATx, LId);
        if LResult is TJSONObject then
          TJSONObject(LResult).AddPair('updated_count', TJSONNumber.Create(LCount));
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
  LBody.Free;
end;

procedure TTransactionsController.RemoveTransaction;
var
  LCaller: TTramoCaller;
  LId, LMode, LPaths: string;
  LResult: TJSONObject;
begin
  LResult := nil;
  LPaths := '';
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LMode := ModeParam(Context.Request.QueryStringParam('mode'));
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LCur, LOrigin: string;
        LCount: Integer;
        LPaid: Boolean;
      begin
        RequireRule(ATx, rlFinance);
        if not GDb.QueryOne('SELECT CAST(l.data_transacao AS text) AS d, coalesce(CAST(l.orcamento_origem_id AS text), '''') AS o, CASE WHEN l.pago THEN ''1'' ELSE ''0'' END AS p FROM public.lancamentos l ' +
          'WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Lan\u00e7amento n\u00e3o encontrado'));
        try
          LCur := VarText(LRow['d']);
          LOrigin := VarText(LRow['o']);
          LPaid := VarText(LRow['p']) = '1';
        finally
          LRow.Free;
        end;
        if (LMode = 'current') or (LOrigin = '') then
        begin
          LPaths := AnexoPaths(ATx, 'l.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)]);
          LCount := GDb.Execute('DELETE FROM public.lancamentos l WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)], ATx);
          if LCount = 0 then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        end
        else
        begin
          // os pagos ficam (e o historico do caixa); a programacao para de gerar
          LPaths := AnexoPaths(ATx, 'NOT coalesce(l.pago, false) AND ' + SERIES_WHERE, SeriesParams(LOrigin, LMode, LCur));
          LCount := GDb.Execute('DELETE FROM public.lancamentos l WHERE l.office_id = ' + MY_OFFICE + ' AND NOT coalesce(l.pago, false) AND ' + SERIES_WHERE,
            SeriesParams(LOrigin, LMode, LCur), ATx);
          GDb.Execute('UPDATE public.orcamentos o SET ativo = false WHERE o.id = CAST(:o AS uuid) AND o.office_id = ' + MY_OFFICE,
            [TFwkParam.Create('o', LOrigin)], ATx);
        end;
        LResult.AddPair('deleted_count', TJSONNumber.Create(LCount));
        // em serie o proprio, se pago, fica (a tela avisa)
        LResult.AddPair('current_kept_paid', TJSONBool.Create(LPaid and (LMode <> 'current') and (LOrigin <> '')));
      end);
    DeleteAnexoFiles(LPaths);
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

procedure TTransactionsController.TogglePaid;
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
        RequireRule(ATx, rlFinance);
        // numa instrucao so: o front lia o valor e gravava o contrario (duas telas clicando juntas desfaziam uma a outra)
        if GDb.Execute('UPDATE public.lancamentos l SET pago = NOT coalesce(l.pago, false) WHERE l.id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Lan\u00e7amento n\u00e3o encontrado'));
        LResult := LancamentoJson(ATx, LId);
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

// ====================================================================================================================
// Resumo financeiro do projeto
// ====================================================================================================================

procedure TProjectFinanceController.Summary;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    // Nao existe "modo convidado" escolhido pelo cliente: o escritorio de quem esta logado e o do banco; quem nao tem escritorio (convidado)
    // so passa pela RLS. As categorias fora da saude do projeto saem pela funcao do banco (a mesma que o front chamava).
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone, SqlOne(
      'SELECT p.id AS project_id, coalesce(NULLIF(p.nome_project, ''''), p.title) AS project_name, coalesce(p.budget, 0) AS total_contratado, ' +
      'coalesce(r.recebido, 0) AS total_recebido, coalesce(r.a_receber, 0) AS total_a_receber, ' +
      'CASE WHEN coalesce(p.budget, 0) > 0 THEN coalesce(r.recebido, 0) / p.budget * 100 ELSE 0 END AS percentual_recebido, ' +
      'coalesce(p.budget, 0) - coalesce(r.recebido, 0) AS saldo_restante, coalesce(r.parcelas, CAST(''[]'' AS jsonb)) AS parcelas ' +
      'FROM public.projects p LEFT JOIN LATERAL (SELECT sum(l.valor) FILTER (WHERE l.pago) AS recebido, ' +
      'sum(l.valor) FILTER (WHERE NOT coalesce(l.pago, false)) AS a_receber, jsonb_agg(jsonb_build_object(''id'', l.id, ''data'', l.data_transacao, ' +
      '''valor'', l.valor, ''recebido'', l.pago, ''descricao'', coalesce(l.descricao, ''Receita''), ''nota_fiscal'', CAST(NULL AS text)) ' +
      'ORDER BY l.data_transacao, l.created_at, l.id) AS parcelas FROM public.lancamentos l WHERE l.projeto_id = p.id AND l.tipo = ''receita'' AND ' +
      '(l.categoria_id IS NULL OR l.categoria_id NOT IN (SELECT e.categoria_id FROM public.fn_project_excluded_categories(p.id) e))) r ON true ' +
      'WHERE p.id = CAST(:id AS uuid) AND (p.office_id = ' + MY_OFFICE + ' OR ' + MY_OFFICE + ' IS NULL)'),
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
