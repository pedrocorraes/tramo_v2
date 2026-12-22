unit TramoBudgetControllerU;

// O motor dos lancamentos previstos (orcamentos / programacoes): criar uma programacao (unica, parcelada ou recorrente) e gerar os
// lancamentos dela, abrir um mes e completar o que falta, mudar o dia de vencimento, empurrar as parcelas, estender ou encurtar o inicio de
// uma serie recorrente. Cobre lancamentoPrevistoService do front (e a leitura que o orcamentoService fazia).
//
// O front de hoje faz tudo isso em varias idas ao banco, sem transacao, e ignora as que falham no meio ("Parcela 3: data duplicada", e segue):
// aqui cada operacao e UMA transacao, o SQL e em lote (INSERT ... SELECT com generate_series), e duas telas abertas ao mesmo tempo nao geram
// o mesmo mes duas vezes (trava por programacao, e a conferencia de "ja existe" acontece DEPOIS da trava). A tela que abre o mes e quem
// dispara a geracao (generate-month); mover isso para um job agendado e uma decisao da Fase 5.
//
// Regras de calendario (as do front): o dia de vencimento vale ate o fim de cada mes (31 em fevereiro vira o ultimo dia); parcelada gera todas as
// parcelas de uma vez ("Nome (Parcela X/Y)") e encerra a programacao; recorrente gera 12 meses a frente; unica gera so o mes do inicio.
// "Hoje" e o do fuso do escritorio. Apagar a programacao NAO apaga os lancamentos (o banco zera a origem deles); quem manda apagar os
// nao pagos e o pedido (delete_generated).
//
// Quem pode: o banco ja restringe orcamentos e lancamentos a owner/admin; o rlFinance devolve 403 em vez de lista vazia.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/finance/budgets')]
  TBudgetsController = class(TTramoController)
  public
    // GET ?ano=&mes= -> orcamentos. Sem ano e mes: todos. Com os dois: os recorrentes ativos que ja comecaram + os do mes que nao sao
    //   recorrentes. Cada um com categoria, cliente, fornecedor e projeto (com o cliente do projeto).
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListBudgets;

    // GET ?tipo= -> TODAS as programacoes do tipo (ativas e encerradas), cada uma com pagos e pendentes (a contagem dos lancamentos
    //   ligados a ela). Item 299 (D5) do v1: a lista "Programacoes" do Orcamento; a ordem final (situacao) e da tela.
    [MVCPath('/overview')]
    [MVCHTTPMethod([httpGET])]
    procedure Overview;

    // GET ?tipo= -> as programacoes ATIVAS (mais novas primeiro)
    [MVCPath('/active')]
    [MVCHTTPMethod([httpGET])]
    procedure ListActive;

    // POST { ano, mes, tipo? } -> { generated, failed_items: [nome] }: abre o mes e gera o que falta de cada programacao ativa. Uma que falha
    //   nao derruba as outras (fica em failed_items).
    [MVCPath('/generate-month')]
    [MVCHTTPMethod([httpPOST])]
    procedure GenerateMonth;

    // POST { item, valor_previsto, categoria_id, tipo, dia_vencimento, data_inicio, recorrente?, parcelas?, cliente_id?, fornecedor_id?, projeto_id?,
    //        observacao? } -> 201 a programacao + `generated` (quantos lancamentos nasceram). Recorrente e parcelada juntas = 422.
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateBudget;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpGET])]
    procedure GetBudget;

    // PATCH { item?, valor_previsto?, categoria_id?, cliente_id?, fornecedor_id?, projeto_id?, recorrente?, parcelas?, dia_vencimento?, data_inicio?,
    //         observacao?, ativo? } -> a programacao. Nao mexe nos lancamentos ja gerados (ver future-transactions).
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateBudget;

    // DELETE ?delete_generated=true -> { resultado, pendentes_apagados, pagos_mantidos, paid_kept_count }: o "Excluir programacao"
    //   do v1 (Bloco 5, migration 011), numa transacao: encerra a programacao (ativo=false); com delete_generated apaga os
    //   lancamentos NAO pagos dela. Se ficou lancamento pago, a programacao fica ENCERRADA (resultado='encerrada': o banco nao
    //   deixa apagar programacao com pago); se nao, ela e apagada (resultado='excluida') e os lancamentos que sobram ficam soltos.
    //   paid_kept_count = pagos_mantidos (o nome antigo, para o front de 20/10).
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveBudget;

    // PATCH (os campos da programacao) -> { updated_count }: leva item, valor_previsto, categoria, cliente, projeto e observacao aos lancamentos
    //   NAO pagos dela de hoje em diante
    [MVCPath('/($id)/future-transactions')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateFuture;

    // DELETE ?from=AAAA-MM-DD -> { deleted_count }: apaga os lancamentos NAO pagos da programacao (desta data em diante, se informada)
    [MVCPath('/($id)/future-transactions')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveFuture;

    // GET -> { paid_count, unpaid_count }: as parcelas ("Nome (Parcela X/Y)") pagas e abertas
    [MVCPath('/($id)/installment-counts')]
    [MVCHTTPMethod([httpGET])]
    procedure InstallmentCounts;

    // GET -> { has_paid, paid_count }
    [MVCPath('/($id)/paid-count')]
    [MVCHTTPMethod([httpGET])]
    procedure PaidCount;

    // GET -> a data do lancamento mais antigo da programacao, ou null
    [MVCPath('/($id)/earliest-date')]
    [MVCHTTPMethod([httpGET])]
    procedure EarliestDate;

    // GET ?start=AAAA-MM-DD&end=AAAA-MM-DD -> { total, paid, unpaid } dos lancamentos com data de start (inclusive) ate end (exclusive)
    [MVCPath('/($id)/transactions-count')]
    [MVCHTTPMethod([httpGET])]
    procedure TransactionsCount;

    // GET ?new_start=&old_start= -> { count }: quantos lancamentos ja existem nos meses entre o inicio novo (inclusive) e o antigo (exclusive)
    [MVCPath('/($id)/gap-count')]
    [MVCHTTPMethod([httpGET])]
    procedure GapCount;

    // POST { dia, mode: current|future|all, lancamento_id?, nova_data?, incluir_pagas? } -> { updated_count, paid_count?, unpaid_count?, month_changed }
    //   Programacao PARCELADA: muda o dia de vencimento e, se a data nova cai em OUTRO mes, empurra as parcelas junto (o mesmo numero de meses).
    [MVCPath('/($id)/installments/change-date')]
    [MVCHTTPMethod([httpPOST])]
    procedure ChangeInstallmentDate;

    // POST { dia, mode: current|future } -> { regenerated_count }: programacao RECORRENTE; future apaga os nao pagos de hoje em diante e gera 12 meses de novo
    [MVCPath('/($id)/due-day')]
    [MVCHTTPMethod([httpPOST])]
    procedure ChangeDueDay;

    // POST { lancamento_id, dia, scope: current_only|current_and_future|all, include_paid? } -> { updated_count }
    [MVCPath('/($id)/due-day-scope')]
    [MVCHTTPMethod([httpPOST])]
    procedure ChangeDueDayScope;

    // POST { nova_data_inicio, marcar_como_pago?, delete_existing_in_gap? } -> { created_count, deleted_count, gap_months: ['Jan/2026'] }: recorrente: cria os meses que faltam entre o inicio novo
    //   (anterior) e o antigo
    [MVCPath('/($id)/extend-backward')]
    [MVCHTTPMethod([httpPOST])]
    procedure ExtendBackward;

    // POST { nova_data_inicio, delete_mode: keep_all|delete_unpaid, keep_lancamento_id? } -> { deleted_count }: recorrente: adianta o inicio e, se pedido, apaga os nao pagos anteriores
    [MVCPath('/($id)/shorten')]
    [MVCHTTPMethod([httpPOST])]
    procedure Shorten;
  end;

implementation

uses
  System.SysUtils,
  System.Classes,
  System.DateUtils,
  System.JSON,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoQueryU,
  TramoFinanceCoreU,
  TramoUtilU;

type
  TBudget = record
    Id, Item, Tipo, StartDate: string;
    Recurring, Active: Boolean;
    Installments, CurrentInstallment, DueDay: Integer;
  end;

const
  MONTH_NAMES: array[1..12] of string = ('Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez');
  INSERT_COLUMNS = 'user_id, office_id, descricao, valor, tipo, categoria_id, cliente_id, fornecedor_id, projeto_id, data_transacao, pago, orcamento_origem_id, observacao, entra_saude_projeto';
  // "(Parcela X/Y)" no fim ou no meio do texto (a regra do front: primeiro trecho que casa)
  PARCELA_NUMBER = '\(Parcela (\d+)/\d+\)';
  // a descricao de cada lancamento gerado (alias o = a programacao; g = 0 no primeiro mes; :cur so na parcela avulsa)
  DESC_PLAIN = 'o.item';
  DESC_BY_INDEX = 'o.item || '' (Parcela '' || (g + 1) || ''/'' || o.parcelas || '')''';
  DESC_CURRENT = 'o.item || '' (Parcela '' || CAST(:cur AS integer) || ''/'' || o.parcelas || '')''';

// ---------- calendario ----------

procedure ParseYearMonth(const ADate: string; out AYear, AMonth: Integer);
begin
  AYear := StrToIntDef(Copy(ADate, 1, 4), 0);
  AMonth := StrToIntDef(Copy(ADate, 6, 2), 0);
end;

function MonthKey(const ADate: string): Integer;
var
  LYear, LMonth: Integer;
begin
  ParseYearMonth(ADate, LYear, LMonth);
  Result := LYear * 12 + LMonth;
end;

// Primeiro dia do mes de uma data (date), sem passar por fuso horario.
function MonthStartSql(const AExpr: string): string;
begin
  Result := 'CAST(date_trunc(''month'', CAST(' + AExpr + ' AS timestamp)) AS date)';
end;

// Data (date) do dia ADay no mes de AMonth (date = qualquer dia do mes), ajustado ao ultimo dia do mes.
function DaySql(const AMonthFirst, ADay: string): string;
begin
  Result := '(' + AMonthFirst + ' + (least(' + ADay + ', CAST(extract(day FROM (' + AMonthFirst + ' + interval ''1 month'' - interval ''1 day'')) AS integer)) - 1))';
end;

function BoolTextOf(const AValue: Boolean): string;
begin
  if AValue then
    Result := 'true'
  else
    Result := 'false';
end;

function RequireDay(const ADay: Integer): Integer;
begin
  if (ADay < 1) or (ADay > 31) then
    raise ETramoHttp.Create(422, 'BUD-DAY', Pt('Dia inv\u00e1lido. Escolha um valor entre 1 e 31'));
  Result := ADay;
end;

function IntegerField(const ABody: TJSONObject; const AName: string; const AMin, AMax: Integer; const ARequired: Boolean; out AValue: Integer): Boolean;
var
  LValue: TJSONValue;
  LText: string;
begin
  AValue := 0;
  LValue := ABody.GetValue(AName);
  if (LValue = nil) or (LValue is TJSONNull) then
  begin
    if ARequired then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Format(Pt('O campo %s \u00e9 obrigat\u00f3rio'), [AName]));
    Exit(False);
  end;
  LText := '';
  if LValue is TJSONNumber then
    LText := TJSONNumber(LValue).ToString;
  if (LText = '') or (Pos('.', LText) > 0) or (Pos('e', LowerCase(LText)) > 0) then
    raise ETramoHttp.Create(400, 'VAL-TYPE', Format(Pt('O campo %s deve ser um n\u00famero inteiro'), [AName]));
  AValue := StrToIntDef(LText, MaxInt);
  if (AValue < AMin) or (AValue > AMax) then
    raise ETramoHttp.Create(400, 'VAL-RANGE', Format(Pt('O campo %s deve estar entre %d e %d'), [AName, AMin, AMax]));
  Result := True;
end;

// ---------- a programacao ----------

// A programacao do escritorio, ou 404. ALock trava a linha ate o fim da transacao (quem muda o dia e as datas).
function LoadBudget(const ATx: IFwkTransaction; const AId: string; const ALock: Boolean = False): TBudget;
var
  LRow: TFwkRow;
  LSql: string;
begin
  LSql := 'SELECT CAST(o.id AS text) AS id, coalesce(o.item, '''') AS item, o.tipo AS tipo, coalesce(CAST(o.data_inicio AS text), '''') AS ini, ' +
    'CAST(coalesce(o.recorrente, false) AS text) AS rec, CAST(coalesce(o.ativo, false) AS text) AS ativo, coalesce(o.parcelas, 0) AS parcelas, ' +
    'coalesce(o.parcela_atual, 1) AS pa, coalesce(o.dia_vencimento, 1) AS dia FROM public.orcamentos o WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE;
  if ALock then
    LSql := LSql + ' FOR UPDATE';
  if not GDb.QueryOne(LSql, [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Or\u00e7amento n\u00e3o encontrado'));
  try
    Result.Id := VarText(LRow['id']);
    Result.Item := VarText(LRow['item']);
    Result.Tipo := VarText(LRow['tipo']);
    Result.StartDate := VarText(LRow['ini']);
    Result.Recurring := SameText(VarText(LRow['rec']), 'true');
    Result.Active := SameText(VarText(LRow['ativo']), 'true');
    Result.Installments := StrToIntDef(VarText(LRow['parcelas']), 0);
    Result.CurrentInstallment := StrToIntDef(VarText(LRow['pa']), 1);
    Result.DueDay := StrToIntDef(VarText(LRow['dia']), 1);
  finally
    LRow.Free;
  end;
end;

function TodayText(const ATx: IFwkTransaction): string;
var
  LRow: TFwkRow;
begin
  Result := '';
  if GDb.QueryOne('SELECT CAST(' + SQL_TODAY + ' AS text) AS d', [TzParam], LRow, ATx) then
    try
      Result := VarText(LRow['d']);
    finally
      LRow.Free;
    end;
end;

// Cria os lancamentos da programacao nos AMonths meses a partir do mes de AStart, um por mes, no dia de vencimento (ajustado ao fim do mes).
// ADescSql e a descricao (alias o = a programacao, g = 0 para o primeiro mes); :cur so e usada na parcela avulsa. Pula o que ja existe com a
// mesma data e descricao. Devolve quantos nasceram. Dentro de RunAsUser; quem chama ja travou a programacao.
function InsertMonths(const ATx: IFwkTransaction; const AId, AStart: string; const AMonths: Integer; const ADescSql: string;
  const APaid: Boolean; const ACurrent: Integer): Integer;
var
  LDay: string;
  LParams: TArray<TFwkParam>;
begin
  LDay := DaySql('mm.m', 'coalesce(o.dia_vencimento, 1)');
  LParams := [TFwkParam.Create('paid', BoolTextOf(APaid)), TFwkParam.Create('n', AMonths), TFwkParam.Create('start', AStart), TFwkParam.Create('oid', AId)];
  if ADescSql = DESC_CURRENT then
  begin
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('cur', ACurrent);
  end;
  Result := GDb.Execute('INSERT INTO public.lancamentos (' + INSERT_COLUMNS + ') SELECT auth.uid(), o.office_id, d.descr, o.valor_previsto, o.tipo, o.categoria_id, ' +
    'o.cliente_id, o.fornecedor_id, o.projeto_id, d.dt, CAST(:paid AS boolean), o.id, o.observacao, o.entra_saude_projeto FROM public.orcamentos o ' +
    'CROSS JOIN generate_series(0, CAST(:n AS integer) - 1) g ' +
    'CROSS JOIN LATERAL (SELECT CAST(' + MonthStartSql('CAST(:start AS date)') + ' + g * interval ''1 month'' AS date) AS m) mm ' +
    'CROSS JOIN LATERAL (SELECT ' + LDay + ' AS dt, ' + ADescSql + ' AS descr) d ' +
    'WHERE o.id = CAST(:oid AS uuid) AND o.office_id = ' + MY_OFFICE + ' AND NOT EXISTS (SELECT 1 FROM public.lancamentos x ' +
    'WHERE x.orcamento_origem_id = o.id AND x.data_transacao = d.dt AND x.descricao = d.descr)', LParams, ATx);
end;

// Gera o lancamento do mes AMes/AAno da programacao, se ainda nao existe e se e a vez dela. Devolve 0 ou 1.
function GenerateForMonth(const ATx: IFwkTransaction; const AId: string; const AAno, AMes: Integer): Integer;
var
  LBudget: TBudget;
  LStartYear, LStartMonth, LSince: Integer;
  LFirst: string;
begin
  Result := 0;
  LBudget := LoadBudget(ATx, AId);
  if not LBudget.Active then
    Exit;
  ParseYearMonth(LBudget.StartDate, LStartYear, LStartMonth);
  if (AAno < LStartYear) or ((AAno = LStartYear) and (AMes < LStartMonth)) then
    Exit;
  LFirst := Format('%.4d-%.2d-01', [AAno, AMes]);
  if RowExists(ATx, 'SELECT 1 AS x FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:o AS uuid) AND l.office_id = ' + MY_OFFICE +
    ' AND l.data_transacao >= CAST(:f AS date) AND l.data_transacao < CAST(CAST(:f AS date) + interval ''1 month'' AS date) LIMIT 1',
    [TFwkParam.Create('o', AId), TFwkParam.Create('f', LFirst)]) then
    Exit;
  // Item 298 (R5-18) do v1: a geracao so completa PARA A FRENTE. Um mes apagado de proposito nao volta ao abrir a tela, porque ja
  // existe lancamento desta programacao num mes posterior (para recriar, a pessoa lanca a mao).
  if RowExists(ATx, 'SELECT 1 AS x FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:o AS uuid) AND l.office_id = ' + MY_OFFICE +
    ' AND l.data_transacao >= CAST(CAST(:f AS date) + interval ''1 month'' AS date) LIMIT 1',
    [TFwkParam.Create('o', AId), TFwkParam.Create('f', LFirst)]) then
    Exit;

  if LBudget.Recurring then
    Result := InsertMonths(ATx, AId, LFirst, 1, DESC_PLAIN, False, 0)
  else if LBudget.Installments <= 1 then
  begin
    // pagamento unico: so no mes do inicio, e a programacao se encerra
    if (AAno = LStartYear) and (AMes = LStartMonth) then
    begin
      Result := InsertMonths(ATx, AId, LFirst, 1, DESC_PLAIN, False, 0);
      if Result > 0 then
        GDb.Execute('UPDATE public.orcamentos o SET ativo = false WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', AId)], ATx);
    end;
  end
  else if LBudget.CurrentInstallment <= LBudget.Installments then
  begin
    // parcelada que ainda nao foi gerada por inteiro (legado): so a parcela da vez, no mes em que ela cai
    LSince := (AAno - LStartYear) * 12 + (AMes - LStartMonth);
    if LSince = LBudget.CurrentInstallment - 1 then
    begin
      Result := InsertMonths(ATx, AId, LFirst, 1, DESC_CURRENT, False, LBudget.CurrentInstallment);
      if Result > 0 then
        GDb.Execute('UPDATE public.orcamentos o SET parcela_atual = CAST(:next AS integer), ativo = (CAST(:next AS integer) <= o.parcelas) WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('next', LBudget.CurrentInstallment + 1), TFwkParam.Create('id', AId)], ATx);
    end;
  end;
end;

// Orcamento (com categoria, cliente, fornecedor e projeto) ou erro 500 inesperado; dentro da transacao.
function BudgetJson(const ATx: IFwkTransaction; const AId: string): TJSONValue;
begin
  Result := OrcamentoJson(ATx, AId);
end;

function BudgetFields: TArray<TPatchField>;
begin
  SetLength(Result, 13);
  Result[0] := PF('item', pkText);
  Result[1] := PF('valor_previsto', pkNumber);
  Result[2] := PF('categoria_id', pkUuid);
  Result[3] := PF('cliente_id', pkUuid);
  Result[4] := PF('fornecedor_id', pkUuid);
  Result[5] := PF('projeto_id', pkUuid);
  Result[6] := PF('recorrente', pkBool);
  Result[7] := PF('parcelas', pkNumber);
  Result[8] := PF('dia_vencimento', pkNumber);
  Result[9] := PF('data_inicio', pkDate);
  Result[10] := PF('observacao', pkText);
  Result[11] := PF('ativo', pkBool);
  // Bloco 48 do v1: a caixinha "Entra na saude do projeto?" (vai junto para os lancamentos gerados)
  Result[12] := PF('entra_saude_projeto', pkBool);
end;

const
  BUDGET_KEYS: array[0..12] of string = ('item', 'valor_previsto', 'categoria_id', 'cliente_id', 'fornecedor_id', 'projeto_id', 'recorrente',
    'parcelas', 'dia_vencimento', 'data_inicio', 'observacao', 'ativo', 'entra_saude_projeto');

// Valida e normaliza o corpo de criar/editar uma programacao (so o que veio). Recorrente + parcelada e 422.
procedure NormalizeBudget(const ABody: TJSONObject);
var
  LDay, LParcelas: Integer;
  LRecurring: Boolean;
  LValue: TJSONValue;
begin
  if ABody.GetValue('item') <> nil then
  begin
    if ABody.GetValue('item') is TJSONNull then
      raise ETramoHttp.Create(400, 'VAL-NULL', Pt('O campo item n\u00e3o pode ser nulo'));
    TrimRequired(ABody, 'item', 500);
  end;
  NullIfEmpty(ABody, 'observacao');
  if ABody.GetValue('valor_previsto') is TJSONNull then
    raise ETramoHttp.Create(400, 'VAL-NULL', Pt('O campo valor_previsto n\u00e3o pode ser nulo'));
  LValue := ABody.GetValue('valor_previsto');
  if (LValue is TJSONNumber) and (TJSONNumber(LValue).AsDouble < 0) then
    raise ETramoHttp.Create(400, 'VAL-RANGE', Pt('O valor previsto n\u00e3o pode ser negativo'));
  if IntegerField(ABody, 'dia_vencimento', 1, 31, False, LDay) then
    RequireDay(LDay);
  LParcelas := 0;
  IntegerField(ABody, 'parcelas', 1, 600, False, LParcelas);
  LRecurring := (ABody.GetValue('recorrente') is TJSONBool) and TJSONBool(ABody.GetValue('recorrente')).AsBoolean;
  if LRecurring and (LParcelas > 0) then
    raise ETramoHttp.Create(422, 'BUD-RECURRING-INSTALLMENTS', Pt('Item n\u00e3o pode ser recorrente e parcelado ao mesmo tempo'));
  if ABody.GetValue('data_inicio') is TJSONNull then
    raise ETramoHttp.Create(400, 'VAL-NULL', Pt('O campo data_inicio n\u00e3o pode ser nulo'));
  BodyDate(ABody, 'data_inicio');
end;

// categoria (do tipo da programacao), cliente, fornecedor e projeto do corpo tem de ser do escritorio
procedure CheckBudgetRefs(const ATx: IFwkTransaction; const ABody: TJSONObject; const ATipo: string);
var
  LCategory: string;
begin
  LCategory := BodyUuid(ABody, 'categoria_id');
  if LCategory <> '' then
    RequireCategoryType(ATx, LCategory, ATipo);
  RequireRef(ATx, rkClient, BodyUuid(ABody, 'cliente_id'));
  RequireRef(ATx, rkSupplier, BodyUuid(ABody, 'fornecedor_id'));
  RequireRef(ATx, rkProject, BodyUuid(ABody, 'projeto_id'));
end;

// ====================================================================================================================
// Leituras
// ====================================================================================================================

procedure TBudgetsController.ListBudgets;
var
  LCaller: TTramoCaller;
  LAno, LMes: Integer;
begin
  try
    LCaller := Authenticate;
    LAno := QueryInt('ano', 0, 0, 9999);
    LMes := QueryInt('mes', 0, 0, 12);
    // sem periodo completo, todos (como o front); com ano e mes: os recorrentes ativos que ja comecaram + os do mes que NAO sao recorrentes
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT ' + ORC_COLUMNS + ' FROM public.orcamentos o WHERE o.office_id = ' + MY_OFFICE + ' AND (CAST(:ano AS integer) = 0 OR CAST(:mes AS integer) = 0 OR ' +
      '(o.ativo = true AND o.recorrente = true AND (o.data_inicio IS NULL OR o.data_inicio <= make_date(greatest(CAST(:ano AS integer), 1), greatest(CAST(:mes AS integer), 1), 1))) OR ' +
      '(o.ano = CAST(:ano AS integer) AND o.mes = CAST(:mes AS integer) AND o.recorrente = false))',
      'x.ano DESC, x.mes DESC, x.created_at, x.id'),
      [TFwkParam.Create('ano', LAno), TFwkParam.Create('mes', LMes)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBudgetsController.Overview;
var
  LCaller: TTramoCaller;
  LTipo: string;
begin
  try
    LCaller := Authenticate;
    LTipo := LowerCase(Trim(Context.Request.QueryStringParam('tipo')));
    if (LTipo <> 'receita') and (LTipo <> 'despesa') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT ' + ORC_COLUMNS + ', coalesce(c.pagos, 0) AS pagos, coalesce(c.pendentes, 0) AS pendentes FROM public.orcamentos o ' +
      'LEFT JOIN LATERAL (SELECT count(*) FILTER (WHERE l.pago) AS pagos, count(*) FILTER (WHERE NOT coalesce(l.pago, false)) AS pendentes ' +
      'FROM public.lancamentos l WHERE l.orcamento_origem_id = o.id AND l.office_id = o.office_id) c ON true ' +
      'WHERE o.office_id = ' + MY_OFFICE + ' AND o.tipo = CAST(:tipo AS text)',
      'x.item, x.id'), [TFwkParam.Create('tipo', LTipo)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBudgetsController.ListActive;
var
  LCaller: TTramoCaller;
  LTipo: string;
begin
  try
    LCaller := Authenticate;
    LTipo := LowerCase(Trim(Context.Request.QueryStringParam('tipo')));
    if (LTipo <> '') and (LTipo <> 'receita') and (LTipo <> 'despesa') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT ' + ORC_COLUMNS + ' FROM public.orcamentos o WHERE o.office_id = ' + MY_OFFICE + ' AND o.ativo = true AND (CAST(:tipo AS text) = '''' OR o.tipo = CAST(:tipo AS text))',
      'x.data_inicio DESC, x.id'), [TFwkParam.Create('tipo', LTipo)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBudgetsController.GetBudget;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUserFound(LCaller.UserId, rlFinance, SqlOne('SELECT ' + ORC_COLUMNS + ' FROM public.orcamentos o WHERE o.id = CAST(:id AS uuid) ' +
      'AND o.office_id = ' + MY_OFFICE), [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBudgetsController.InstallmentCounts;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''paid_count'', count(*) FILTER (WHERE l.pago), ''unpaid_count'', count(*) FILTER (WHERE NOT coalesce(l.pago, false))) AS text) AS j ' +
      'FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE + ' AND l.descricao ~ ''' + PARCELA_NUMBER + '''',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBudgetsController.PaidCount;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''has_paid'', count(*) > 0, ''paid_count'', count(*)) AS text) AS j FROM public.lancamentos l ' +
      'WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE + ' AND l.pago', [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBudgetsController.EarliestDate;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(to_jsonb(min(l.data_transacao)) AS text) AS j FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// Data AAAA-MM-DD do parametro de consulta; 400 se faltar ou nao for uma data real.
function QueryDate(const AText, AName: string; const ARequired: Boolean): string;
var
  LDummy: TDateTime;
begin
  Result := Trim(AText);
  if (Result = '') and not ARequired then
    Exit;
  if (Length(Result) <> 10) or not TryISO8601ToDate(Result, LDummy) then
    raise ETramoHttp.Create(400, 'VAL-DATE', Format(Pt('Informe %s no formato AAAA-MM-DD'), [AName]));
end;

procedure TBudgetsController.TransactionsCount;
var
  LCaller: TTramoCaller;
  LStart, LEnd: string;
begin
  try
    LCaller := Authenticate;
    LStart := QueryDate(Context.Request.QueryStringParam('start'), 'start', True);
    LEnd := QueryDate(Context.Request.QueryStringParam('end'), 'end', True);
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''total'', count(*), ''paid'', count(*) FILTER (WHERE l.pago), ''unpaid'', count(*) FILTER (WHERE NOT coalesce(l.pago, false))) AS text) AS j ' +
      'FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE + ' AND l.data_transacao >= CAST(:s AS date) AND l.data_transacao < CAST(:e AS date)',
      [TFwkParam.Create('id', PathUuid('id')), TFwkParam.Create('s', LStart), TFwkParam.Create('e', LEnd)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TBudgetsController.GapCount;
var
  LCaller: TTramoCaller;
  LNew, LOld: string;
begin
  try
    LCaller := Authenticate;
    LNew := QueryDate(Context.Request.QueryStringParam('new_start'), 'new_start', True);
    LOld := QueryDate(Context.Request.QueryStringParam('old_start'), 'old_start', True);
    // do 1o dia do mes novo ate o 1o dia do mes de inicio antigo, EXCLUSIVE: o mes antigo nao entra
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''count'', count(*)) AS text) AS j FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE +
      ' AND l.data_transacao >= ' + MonthStartSql('CAST(:n AS date)') + ' AND l.data_transacao < ' + MonthStartSql('CAST(:o AS date)'),
      [TFwkParam.Create('id', PathUuid('id')), TFwkParam.Create('n', LNew), TFwkParam.Create('o', LOld)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// ====================================================================================================================
// Criar, editar e apagar a programacao
// ====================================================================================================================

procedure TBudgetsController.CreateBudget;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCols, LVals, LTipo, LStart: string;
  LParams: TArray<TFwkParam>;
  LParcelas, LDay: Integer;
  LRecurring: Boolean;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['item', 'valor_previsto', 'categoria_id', 'cliente_id', 'fornecedor_id', 'projeto_id', 'tipo', 'recorrente',
      'parcelas', 'dia_vencimento', 'data_inicio', 'observacao']);
    LTipo := LowerCase(Trim(JsonStr(LBody, 'tipo')));
    if (LTipo <> 'receita') and (LTipo <> 'despesa') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
    LBody.RemovePair('tipo').Free;
    NormalizeBudget(LBody);
    if not BodyHas(LBody, 'item') then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O campo item \u00e9 obrigat\u00f3rio'));
    if not (LBody.GetValue('valor_previsto') is TJSONNumber) then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O campo valor_previsto \u00e9 obrigat\u00f3rio'));
    if BodyUuid(LBody, 'categoria_id') = '' then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O campo categoria_id \u00e9 obrigat\u00f3rio'));
    IntegerField(LBody, 'dia_vencimento', 1, 31, True, LDay);
    LStart := BodyDate(LBody, 'data_inicio');
    if LStart = '' then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O campo data_inicio \u00e9 obrigat\u00f3rio'));
    LParcelas := 0;
    IntegerField(LBody, 'parcelas', 1, 600, False, LParcelas);
    LRecurring := (LBody.GetValue('recorrente') is TJSONBool) and TJSONBool(LBody.GetValue('recorrente')).AsBoolean;
    if LBody.GetValue('recorrente') = nil then
      LBody.AddPair('recorrente', TJSONBool.Create(False));
    BuildInsert(LBody, BudgetFields, LCols, LVals, LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('tp', LTipo);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('di', LStart);

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LId: string;
        LGenerated, LYear, LMonth: Integer;
      begin
        RequireRule(ATx, rlFinance);
        CheckBudgetRefs(ATx, LBody, LTipo);
        if not GDb.QueryOne('INSERT INTO public.orcamentos AS o (user_id, office_id, tipo, ano, mes, parcela_atual, ativo, ' + LCols + ') VALUES (auth.uid(), ' + MY_OFFICE +
          ', CAST(:tp AS text), CAST(extract(year FROM CAST(:di AS date)) AS integer), CAST(extract(month FROM CAST(:di AS date)) AS integer), 1, true, ' + LVals +
          ') RETURNING CAST(o.id AS text) AS id', LParams, LRow, ATx) then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        try
          LId := VarText(LRow['id']);
        finally
          LRow.Free;
        end;

        // Gera tudo na mesma transacao: se um passo falha, a programacao tambem nao nasce (o front deixava a programacao sem os lancamentos).
        ParseYearMonth(LStart, LYear, LMonth);
        if LParcelas > 1 then
        begin
          LGenerated := InsertMonths(ATx, LId, LStart, LParcelas, DESC_BY_INDEX, False, 0);
          GDb.Execute('UPDATE public.orcamentos o SET parcela_atual = o.parcelas + 1, ativo = false WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE,
            [TFwkParam.Create('id', LId)], ATx);
        end
        else if LRecurring then
          LGenerated := InsertMonths(ATx, LId, LStart, 12, DESC_PLAIN, False, 0)
        else
          LGenerated := GenerateForMonth(ATx, LId, LYear, LMonth);

        LResult := BudgetJson(ATx, LId);
        if LResult is TJSONObject then
          TJSONObject(LResult).AddPair('generated', TJSONNumber.Create(LGenerated));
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

procedure TBudgetsController.UpdateBudget;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LSet: string;
  LParams: TArray<TFwkParam>;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    NormalizeBudget(LBody);
    LSet := BuildPatch(LBody, BudgetFields, LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', LId);

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LBudget: TBudget;
      begin
        RequireRule(ATx, rlFinance);
        LBudget := LoadBudget(ATx, LId, True);
        CheckBudgetRefs(ATx, LBody, LBudget.Tipo);
        if GDb.Execute('UPDATE public.orcamentos o SET ' + LSet + ' WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE, LParams, ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        LResult := BudgetJson(ATx, LId);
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

procedure TBudgetsController.RemoveBudget;
var
  LCaller: TTramoCaller;
  LId, LPaths: string;
  LDeleteGenerated: Boolean;
  LResult: TJSONObject;
begin
  LResult := nil;
  LPaths := '';
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LDeleteGenerated := SameText(Trim(Context.Request.QueryStringParam('delete_generated')), 'true');
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LPaid, LDeleted: Integer;
      begin
        RequireRule(ATx, rlFinance);
        LoadBudget(ATx, LId, True);
        // trava a programacao: a geracao dos meses (AdvisoryLock por programacao) nao cria lancamento no meio
        AdvisoryLock(ATx, 'budget|' + LId);
        // 1) encerra: daqui em diante nenhum mes novo e gerado
        if GDb.Execute('UPDATE public.orcamentos o SET ativo = false WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        // 2) os pendentes saem (se pedido)
        LDeleted := 0;
        if LDeleteGenerated then
        begin
          LPaths := AnexoPaths(ATx, 'l.orcamento_origem_id = CAST(:id AS uuid) AND NOT coalesce(l.pago, false)', [TFwkParam.Create('id', LId)]);
          LDeleted := GDb.Execute('DELETE FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE +
            ' AND NOT coalesce(l.pago, false)', [TFwkParam.Create('id', LId)], ATx);
        end;
        LPaid := 0;
        if GDb.QueryOne('SELECT count(*) AS n FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE + ' AND l.pago',
          [TFwkParam.Create('id', LId)], LRow, ATx) then
          try
            LPaid := StrToIntDef(VarText(LRow['n']), 0);
          finally
            LRow.Free;
          end;
        // 3) sem pago, a programacao sai; os lancamentos que sobram ficam soltos (FK SET NULL). Com pago, fica encerrada.
        if LPaid = 0 then
        begin
          if GDb.Execute('DELETE FROM public.orcamentos o WHERE o.id = CAST(:id AS uuid) AND o.office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)], ATx) = 0 then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
          LResult.AddPair('resultado', 'excluida');
        end
        else
          LResult.AddPair('resultado', 'encerrada');
        LResult.AddPair('pendentes_apagados', TJSONNumber.Create(LDeleted));
        LResult.AddPair('pagos_mantidos', TJSONNumber.Create(LPaid));
        LResult.AddPair('paid_kept_count', TJSONNumber.Create(LPaid));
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

procedure TBudgetsController.UpdateFuture;
var
  LCaller: TTramoCaller;
  LBody, LMapped: TJSONObject;
  LId, LSet: string;
  LParams: TArray<TFwkParam>;
  LResult: TJSONObject;
  I: Integer;
  LValue: TJSONValue;
  LKey: string;
begin
  LBody := nil;
  LMapped := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, BUDGET_KEYS);
    NormalizeBudget(LBody);
    // so estes seis campos da programacao existem no lancamento (com outro nome); o resto da programacao nao e propagado
    LMapped := TJSONObject.Create;
    for I := 0 to 5 do
    begin
      case I of
        0: LKey := 'item';
        1: LKey := 'valor_previsto';
        2: LKey := 'categoria_id';
        3: LKey := 'cliente_id';
        4: LKey := 'projeto_id';
      else
        LKey := 'observacao';
      end;
      LValue := LBody.GetValue(LKey);
      if LValue = nil then
        Continue;
      if (I <= 2) and (LValue is TJSONNull) then
        raise ETramoHttp.Create(400, 'VAL-NULL', Format(Pt('O campo %s n\u00e3o pode ser nulo'), [LKey]));
      case I of
        0: LMapped.AddPair('descricao', TJSONValue(LValue.Clone));
        1: LMapped.AddPair('valor', TJSONValue(LValue.Clone));
      else
        LMapped.AddPair(LKey, TJSONValue(LValue.Clone));
      end;
    end;
    LResult := TJSONObject.Create;
    if LMapped.Count > 0 then
      LSet := BuildPatch(LMapped, [PF('descricao', pkText), PF('valor', pkNumber), PF('categoria_id', pkUuid), PF('cliente_id', pkUuid),
        PF('projeto_id', pkUuid), PF('observacao', pkText)], LParams)
    else
      LSet := '';

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LBudget: TBudget;
        LAll: TArray<TFwkParam>;
        LCount: Integer;
      begin
        RequireRule(ATx, rlFinance);
        LBudget := LoadBudget(ATx, LId);
        LCount := 0;
        if LSet <> '' then
        begin
          CheckBudgetRefs(ATx, LBody, LBudget.Tipo);
          LAll := LParams;
          SetLength(LAll, Length(LAll) + 2);
          LAll[High(LAll) - 1] := TFwkParam.Create('id', LId);
          LAll[High(LAll)] := TzParam;
          LCount := GDb.Execute('UPDATE public.lancamentos l SET ' + LSet + ' WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' + MY_OFFICE +
            ' AND NOT coalesce(l.pago, false) AND l.data_transacao >= ' + SQL_TODAY, LAll, ATx);
        end;
        LResult.AddPair('updated_count', TJSONNumber.Create(LCount));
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
  LMapped.Free;
  LBody.Free;
end;

procedure TBudgetsController.RemoveFuture;
var
  LCaller: TTramoCaller;
  LId, LFrom, LPaths: string;
  LResult: TJSONObject;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LFrom := QueryDate(Context.Request.QueryStringParam('from'), 'from', False);
    LResult := TJSONObject.Create;
    LPaths := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlFinance);
        LoadBudget(ATx, LId);
        // Item 299 (D7) do v1: os anexos saem junto
        LPaths := AnexoPaths(ATx, 'l.orcamento_origem_id = CAST(:id AS uuid) AND NOT coalesce(l.pago, false) AND (CAST(:f AS text) = '''' OR l.data_transacao >= CAST(NULLIF(:f, '''') AS date))',
          [TFwkParam.Create('id', LId), TFwkParam.Create('f', LFrom)]);
        LResult.AddPair('deleted_count', TJSONNumber.Create(GDb.Execute('DELETE FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' +
          MY_OFFICE + ' AND NOT coalesce(l.pago, false) AND (CAST(:f AS text) = '''' OR l.data_transacao >= CAST(NULLIF(:f, '''') AS date))',
          [TFwkParam.Create('id', LId), TFwkParam.Create('f', LFrom)], ATx)));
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

// ====================================================================================================================
// Abrir o mes
// ====================================================================================================================

procedure TBudgetsController.GenerateMonth;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LAno, LMes: Integer;
  LTipo: string;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['ano', 'mes', 'tipo']);
    IntegerField(LBody, 'ano', 2000, 2200, True, LAno);
    IntegerField(LBody, 'mes', 1, 12, True, LMes);
    LTipo := LowerCase(Trim(JsonStr(LBody, 'tipo')));
    if (LTipo <> '') and (LTipo <> 'receita') and (LTipo <> 'despesa') then
      raise ETramoHttp.Create(400, 'VAL-TIPO', Pt('tipo deve ser receita ou despesa'));
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRows: TFwkRowSet;
        LRow: TFwkRow;
        LIds, LItems: TStringList;
        LLast: string;
        LGenerated, LDiff, LLastYear, LLastMonth, K: Integer;
        LNext: TDateTime;
        LFailed: TJSONArray;
        LBudget: TBudget;
      begin
        RequireRule(ATx, rlFinance);
        LIds := TStringList.Create;
        LItems := TStringList.Create;
        LFailed := TJSONArray.Create;
        try
          LRows := GDb.Query('SELECT CAST(o.id AS text) AS id, coalesce(o.item, '''') AS item FROM public.orcamentos o WHERE o.office_id = ' + MY_OFFICE +
            ' AND o.ativo = true AND (CAST(:tipo AS text) = '''' OR o.tipo = CAST(:tipo AS text)) ORDER BY o.created_at, o.id', [TFwkParam.Create('tipo', LTipo)], ATx);
          try
            for LRow in LRows do
            begin
              LIds.Add(VarText(LRow['id']));
              LItems.Add(VarText(LRow['item']));
            end;
          finally
            LRows.Free;
          end;

          LGenerated := 0;
          for K := 0 to LIds.Count - 1 do
          begin
            // uma programacao que falha nao derruba as outras: volta so a ela e segue (o front devolvia a lista dos itens que falharam)
            GDb.Execute('SAVEPOINT gen_budget', nil, ATx);
            try
              AdvisoryLock(ATx, 'budget|' + LIds[K]);
              LBudget := LoadBudget(ATx, LIds[K]);
              if LBudget.Recurring then
              begin
                LLast := '';
                if GDb.QueryOne('SELECT coalesce(CAST(max(l.data_transacao) AS text), '''') AS d FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:id AS uuid) AND l.office_id = ' +
                  MY_OFFICE, [TFwkParam.Create('id', LIds[K])], LRow, ATx) then
                  try
                    LLast := VarText(LRow['d']);
                  finally
                    LRow.Free;
                  end;
                if LLast <> '' then
                begin
                  ParseYearMonth(LLast, LLastYear, LLastMonth);
                  LDiff := (LLastYear - LAno) * 12 + (LLastMonth - LMes);
                  // a janela esta acabando (ou acabou): estende 12 meses a partir do mes seguinte ao ultimo
                  if LDiff <= 3 then
                  begin
                    LNext := IncMonth(EncodeDate(LLastYear, LLastMonth, 1), 1);
                    Inc(LGenerated, InsertMonths(ATx, LIds[K], FormatDateTime('yyyy-mm-dd', LNext), 12, DESC_PLAIN, False, 0));
                  end;
                end;
              end;
              Inc(LGenerated, GenerateForMonth(ATx, LIds[K], LAno, LMes));
              GDb.Execute('RELEASE SAVEPOINT gen_budget', nil, ATx);
            except
              on E: Exception do
              begin
                GDb.Execute('ROLLBACK TO SAVEPOINT gen_budget', nil, ATx);
                GDb.Execute('RELEASE SAVEPOINT gen_budget', nil, ATx);
                if Trim(LItems[K]) = '' then
                  LFailed.Add(Pt('sem nome'))
                else
                  LFailed.Add(Trim(LItems[K]));
                if Assigned(GLog) then
                  GLog.Error('Geracao do mes falhou para a programacao ' + LIds[K] + ': ' + E.Message);
              end;
            end;
          end;
          LResult.AddPair('generated', TJSONNumber.Create(LGenerated));
          LResult.AddPair('failed_items', LFailed);
          LFailed := nil;
        finally
          LFailed.Free;
          LItems.Free;
          LIds.Free;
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
  LBody.Free;
end;

// ====================================================================================================================
// Mudar datas
// ====================================================================================================================

// As linhas da programacao que a mudanca atinge: mode current (so a linha ALancamento), future (a parcela deste numero em diante, so parceladas) ou
// all. Devolve o WHERE (alias l) e os parametros. APaidFilter: so os nao pagos.
function TargetWhere(const AMode: string; const AOnlyUnpaid: Boolean; out AParams: TArray<TFwkParam>; const AId, ALancamento: string;
  const ACurrentNumber: Integer): string;
begin
  Result := 'l.office_id = ' + MY_OFFICE + ' AND l.orcamento_origem_id = CAST(:oid AS uuid)';
  AParams := [TFwkParam.Create('oid', AId)];
  if AOnlyUnpaid then
    Result := Result + ' AND NOT coalesce(l.pago, false)';
  if AMode = 'future' then
  begin
    Result := Result + ' AND CAST(substring(l.descricao from ''' + PARCELA_NUMBER + ''') AS integer) >= CAST(:num AS integer)';
    SetLength(AParams, Length(AParams) + 1);
    AParams[High(AParams)] := TFwkParam.Create('num', ACurrentNumber);
  end
  else if AMode = 'current' then
  begin
    Result := Result + ' AND l.id = CAST(:lid AS uuid)';
    SetLength(AParams, Length(AParams) + 1);
    AParams[High(AParams)] := TFwkParam.Create('lid', ALancamento);
  end;
end;

// O numero da parcela ("Parcela X/Y") do lancamento; 422 se a descricao nao tem.
function InstallmentNumberOf(const ATx: IFwkTransaction; const AId, ALancamento: string): Integer;
var
  LRow: TFwkRow;
begin
  Result := 0;
  if not GDb.QueryOne('SELECT coalesce(CAST(substring(l.descricao from ''' + PARCELA_NUMBER + ''') AS integer), 0) AS n FROM public.lancamentos l ' +
    'WHERE l.id = CAST(:lid AS uuid) AND l.orcamento_origem_id = CAST(:oid AS uuid) AND l.office_id = ' + MY_OFFICE,
    [TFwkParam.Create('lid', ALancamento), TFwkParam.Create('oid', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Lan\u00e7amento n\u00e3o encontrado'));
  try
    Result := StrToIntDef(VarText(LRow['n']), 0);
  finally
    LRow.Free;
  end;
  if Result = 0 then
    raise ETramoHttp.Create(422, 'BUD-NO-INSTALLMENT', Pt('N\u00e3o foi poss\u00edvel identificar o n\u00famero da parcela'));
end;

// Conta os alvos (pagos e abertos) antes de mudar. Devolve (pagos, abertos).
procedure CountTargets(const ATx: IFwkTransaction; const AWhere: string; const AParams: TArray<TFwkParam>; out APaid, AUnpaid: Integer);
var
  LRow: TFwkRow;
begin
  APaid := 0;
  AUnpaid := 0;
  if GDb.QueryOne('SELECT count(*) FILTER (WHERE l.pago) AS p, count(*) FILTER (WHERE NOT coalesce(l.pago, false)) AS u FROM public.lancamentos l WHERE ' + AWhere,
    AParams, LRow, ATx) then
    try
      APaid := StrToIntDef(VarText(LRow['p']), 0);
      AUnpaid := StrToIntDef(VarText(LRow['u']), 0);
    finally
      LRow.Free;
    end;
end;

function ModeOf(const AText: string; const AAllowed: string): string;
begin
  Result := LowerCase(Trim(AText));
  if Pos(',' + Result + ',', AAllowed) = 0 then
    raise ETramoHttp.Create(400, 'VAL-MODE', Format(Pt('mode inv\u00e1lido (use %s)'), [Copy(StringReplace(AAllowed, ',', ' ', [rfReplaceAll]), 2, MaxInt)]));
end;

procedure TBudgetsController.ChangeInstallmentDate;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LMode, LLancamento, LNewDate: string;
  LDay: Integer;
  LIncludePaid: Boolean;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['dia', 'mode', 'lancamento_id', 'nova_data', 'incluir_pagas']);
    IntegerField(LBody, 'dia', 1, 31, True, LDay);
    RequireDay(LDay);
    LMode := ModeOf(JsonStr(LBody, 'mode', 'future'), ',current,future,all,');
    LLancamento := BodyUuid(LBody, 'lancamento_id');
    LNewDate := BodyDate(LBody, 'nova_data');
    LIncludePaid := (LBody.GetValue('incluir_pagas') is TJSONBool) and TJSONBool(LBody.GetValue('incluir_pagas')).AsBoolean;
    LResult := TJSONObject.Create;

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LBudget: TBudget;
        LRow: TFwkRow;
        LReference, LWhere: string;
        LParams, LAll: TArray<TFwkParam>;
        LOffset, LNumber, LPaid, LUnpaid, LChanged: Integer;
        LMonthChanged: Boolean;
      begin
        RequireRule(ATx, rlFinance);
        AdvisoryLock(ATx, 'budget|' + LId);
        LBudget := LoadBudget(ATx, LId, True);
        if LBudget.Installments <= 1 then
          raise ETramoHttp.Create(422, 'BUD-NOT-INSTALLMENT', Pt('Este or\u00e7amento n\u00e3o \u00e9 parcelado'));

        // a data de referencia: a do lancamento clicado, ou (modo "todos" sem lancamento) a do primeiro da serie
        if LLancamento <> '' then
        begin
          if not GDb.QueryOne('SELECT CAST(l.data_transacao AS text) AS d FROM public.lancamentos l WHERE l.id = CAST(:lid AS uuid) AND l.orcamento_origem_id = CAST(:oid AS uuid) AND l.office_id = ' +
            MY_OFFICE, [TFwkParam.Create('lid', LLancamento), TFwkParam.Create('oid', LId)], LRow, ATx) then
            raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Lan\u00e7amento n\u00e3o encontrado'));
          try
            LReference := VarText(LRow['d']);
          finally
            LRow.Free;
          end;
        end
        else
        begin
          if LMode <> 'all' then
            raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O lancamento_id \u00e9 necess\u00e1rio para este modo'));
          LReference := LBudget.StartDate;
          if GDb.QueryOne('SELECT coalesce(CAST(min(l.data_transacao) AS text), '''') AS d FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:oid AS uuid) AND l.office_id = ' + MY_OFFICE,
            [TFwkParam.Create('oid', LId)], LRow, ATx) then
            try
              if VarText(LRow['d']) <> '' then
                LReference := VarText(LRow['d']);
            finally
              LRow.Free;
            end;
        end;

        LMonthChanged := False;
        LChanged := 0;
        LPaid := 0;
        LUnpaid := 0;

        // so esta parcela, para uma data completa (qualquer mes)
        if (LMode = 'current') and (LNewDate <> '') and (LLancamento <> '') then
        begin
          LChanged := GDb.Execute('UPDATE public.lancamentos l SET data_transacao = CAST(:nd AS date) WHERE l.id = CAST(:lid AS uuid) AND l.office_id = ' + MY_OFFICE,
            [TFwkParam.Create('nd', LNewDate), TFwkParam.Create('lid', LLancamento)], ATx);
        end
        else
        begin
          LOffset := 0;
          if (LNewDate <> '') and (LMode <> 'current') then
            LOffset := MonthKey(LNewDate) - MonthKey(LReference);
          LMonthChanged := LOffset <> 0;

          LNumber := 0;
          if LMode = 'future' then
            LNumber := InstallmentNumberOf(ATx, LId, LLancamento);

          if LMonthChanged then
            // empurra: as parcelas (so as abertas, ou tambem as pagas se pedido) andam o mesmo numero de meses e vao para o dia novo
            LWhere := TargetWhere(LMode, not LIncludePaid, LParams, LId, LLancamento, LNumber)
          else
            // so o dia: nas parcelas "deste em diante" e "todas" nunca mexe nas pagas; "so esta" e uma escolha explicita sobre uma linha
            LWhere := TargetWhere(LMode, LMode <> 'current', LParams, LId, LLancamento, LNumber);

          CountTargets(ATx, LWhere, LParams, LPaid, LUnpaid);
          if LPaid + LUnpaid > 0 then
          begin
            LAll := LParams;
            SetLength(LAll, Length(LAll) + 2);
            LAll[High(LAll) - 1] := TFwkParam.Create('dia', LDay);
            LAll[High(LAll)] := TFwkParam.Create('off', LOffset);
            // cada parcela vai para o mes dela mais LOffset, no dia novo (ajustado ao fim do mes); so conta a que mudou de data
            LChanged := GDb.Execute('UPDATE public.lancamentos l SET data_transacao = n.dt FROM (SELECT t.id AS id, ' +
              DaySql('CAST(' + MonthStartSql('t.data_transacao') + ' + CAST(:off AS integer) * interval ''1 month'' AS date)', 'CAST(:dia AS integer)') +
              ' AS dt FROM public.lancamentos t WHERE t.id IN (SELECT l.id FROM public.lancamentos l WHERE ' + LWhere + ')) n WHERE l.id = n.id AND l.data_transacao <> n.dt',
              LAll, ATx);
            if LMode <> 'current' then
              GDb.Execute('UPDATE public.orcamentos o SET dia_vencimento = CAST(:dia AS integer) WHERE o.id = CAST(:oid AS uuid) AND o.office_id = ' + MY_OFFICE,
                [TFwkParam.Create('dia', LDay), TFwkParam.Create('oid', LId)], ATx);
          end;
        end;

        LResult.AddPair('updated_count', TJSONNumber.Create(LChanged));
        LResult.AddPair('paid_count', TJSONNumber.Create(LPaid));
        LResult.AddPair('unpaid_count', TJSONNumber.Create(LUnpaid));
        LResult.AddPair('month_changed', TJSONBool.Create(LMonthChanged));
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

procedure TBudgetsController.ChangeDueDay;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LMode: string;
  LDay: Integer;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['dia', 'mode']);
    IntegerField(LBody, 'dia', 1, 31, True, LDay);
    RequireDay(LDay);
    LMode := ModeOf(JsonStr(LBody, 'mode', 'future'), ',current,future,');
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LBudget: TBudget;
        LToday, LStart: string;
        LGenerated, LTodayKey: Integer;
      begin
        RequireRule(ATx, rlFinance);
        AdvisoryLock(ATx, 'budget|' + LId);
        LBudget := LoadBudget(ATx, LId, True);
        if not LBudget.Recurring then
          raise ETramoHttp.Create(422, 'BUD-NOT-RECURRING', Pt('Este or\u00e7amento n\u00e3o \u00e9 recorrente'));
        GDb.Execute('UPDATE public.orcamentos o SET dia_vencimento = CAST(:dia AS integer) WHERE o.id = CAST(:oid AS uuid) AND o.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('dia', LDay), TFwkParam.Create('oid', LId)], ATx);
        LGenerated := 0;
        if LMode = 'future' then
        begin
          LToday := TodayText(ATx);
          GDb.Execute('DELETE FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:oid AS uuid) AND l.office_id = ' + MY_OFFICE +
            ' AND NOT coalesce(l.pago, false) AND l.data_transacao >= CAST(:t AS date)', [TFwkParam.Create('oid', LId), TFwkParam.Create('t', LToday)], ATx);
          // volta a gerar 12 meses a partir de hoje (ou do inicio, se a programacao ainda nao comecou)
          LTodayKey := MonthKey(LToday);
          if LTodayKey < MonthKey(LBudget.StartDate) then
            LStart := LBudget.StartDate
          else
            LStart := Copy(LToday, 1, 7) + '-01';
          LGenerated := InsertMonths(ATx, LId, LStart, 12, DESC_PLAIN, False, 0);
        end;
        LResult.AddPair('regenerated_count', TJSONNumber.Create(LGenerated));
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

procedure TBudgetsController.ChangeDueDayScope;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LScope, LLancamento: string;
  LDay: Integer;
  LIncludePaid: Boolean;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['lancamento_id', 'dia', 'scope', 'include_paid']);
    IntegerField(LBody, 'dia', 1, 31, True, LDay);
    RequireDay(LDay);
    LScope := ModeOf(JsonStr(LBody, 'scope'), ',current_only,current_and_future,all,');
    LLancamento := BodyUuid(LBody, 'lancamento_id');
    if (LLancamento = '') and (LScope <> 'all') then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O lancamento_id \u00e9 necess\u00e1rio para este escopo'));
    LIncludePaid := (LBody.GetValue('include_paid') is TJSONBool) and TJSONBool(LBody.GetValue('include_paid')).AsBoolean;
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LCur, LWhere: string;
        LParams: TArray<TFwkParam>;
        LCount: Integer;
      begin
        RequireRule(ATx, rlFinance);
        AdvisoryLock(ATx, 'budget|' + LId);
        LoadBudget(ATx, LId, True);
        LCur := '';
        if LLancamento <> '' then
        begin
          if not GDb.QueryOne('SELECT CAST(l.data_transacao AS text) AS d FROM public.lancamentos l WHERE l.id = CAST(:lid AS uuid) AND l.orcamento_origem_id = CAST(:oid AS uuid) AND l.office_id = ' +
            MY_OFFICE, [TFwkParam.Create('lid', LLancamento), TFwkParam.Create('oid', LId)], LRow, ATx) then
            raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Lan\u00e7amento n\u00e3o encontrado'));
          try
            LCur := VarText(LRow['d']);
          finally
            LRow.Free;
          end;
        end;
        LWhere := 'l.office_id = ' + MY_OFFICE + ' AND l.orcamento_origem_id = CAST(:oid AS uuid)';
        LParams := [TFwkParam.Create('oid', LId), TFwkParam.Create('dia', LDay)];
        if LScope = 'current_only' then
        begin
          LWhere := LWhere + ' AND l.id = CAST(:lid AS uuid)';
          SetLength(LParams, Length(LParams) + 1);
          LParams[High(LParams)] := TFwkParam.Create('lid', LLancamento);
        end
        else
        begin
          if LScope = 'current_and_future' then
          begin
            LWhere := LWhere + ' AND l.data_transacao >= CAST(:cur AS date)';
            SetLength(LParams, Length(LParams) + 1);
            LParams[High(LParams)] := TFwkParam.Create('cur', LCur);
          end;
          // sem includePaid os pagos ficam; em "so este" a escolha e explicita
          if not LIncludePaid then
            LWhere := LWhere + ' AND NOT coalesce(l.pago, false)';
        end;
        LCount := GDb.Execute('UPDATE public.lancamentos l SET data_transacao = ' + DaySql(MonthStartSql('l.data_transacao'), 'CAST(:dia AS integer)') +
          ' WHERE ' + LWhere + ' AND l.data_transacao <> ' + DaySql(MonthStartSql('l.data_transacao'), 'CAST(:dia AS integer)'), LParams, ATx);
        // o dia novo vale tambem para os meses que ainda serao gerados
        if LScope <> 'current_only' then
          GDb.Execute('UPDATE public.orcamentos o SET dia_vencimento = CAST(:dia AS integer) WHERE o.id = CAST(:oid AS uuid) AND o.office_id = ' + MY_OFFICE,
            [TFwkParam.Create('dia', LDay), TFwkParam.Create('oid', LId)], ATx);
        LResult.AddPair('updated_count', TJSONNumber.Create(LCount));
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

procedure TBudgetsController.ExtendBackward;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LNewStart, LPaths: string;
  LPaid, LDeleteGap: Boolean;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['nova_data_inicio', 'marcar_como_pago', 'delete_existing_in_gap']);
    LPaths := '';
    // Item 298 (R5-15) do v1: "Excluir lancamentos existentes no periodo" -- os NAO pagos do buraco saem antes (com os anexos) e o mes e recriado
    LDeleteGap := (LBody.GetValue('delete_existing_in_gap') is TJSONBool) and TJSONBool(LBody.GetValue('delete_existing_in_gap')).AsBoolean;
    LNewStart := BodyDate(LBody, 'nova_data_inicio');
    if LNewStart = '' then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O campo nova_data_inicio \u00e9 obrigat\u00f3rio'));
    LPaid := (LBody.GetValue('marcar_como_pago') is TJSONBool) and TJSONBool(LBody.GetValue('marcar_como_pago')).AsBoolean;
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LBudget: TBudget;
        LRows: TFwkRowSet;
        LRow: TFwkRow;
        LNames: TJSONArray;
        LMonths, LYear, LMonth: Integer;
        LKeys: TStringList;
        LKey: string;
        K, LDeleted: Integer;
      begin
        RequireRule(ATx, rlFinance);
        AdvisoryLock(ATx, 'budget|' + LId);
        LBudget := LoadBudget(ATx, LId, True);
        if not LBudget.Recurring then
          raise ETramoHttp.Create(422, 'BUD-NOT-RECURRING', Pt('Este or\u00e7amento n\u00e3o \u00e9 recorrente'));
        LNames := TJSONArray.Create;
        LKeys := TStringList.Create;
        try
          LMonths := MonthKey(LBudget.StartDate) - MonthKey(LNewStart);
          LDeleted := 0;
          if (LMonths > 0) and LDeleteGap then
          begin
            LPaths := AnexoPaths(ATx, 'l.orcamento_origem_id = CAST(:oid AS uuid) AND NOT coalesce(l.pago, false) AND l.data_transacao >= ' +
              MonthStartSql('CAST(:ni AS date)') + ' AND l.data_transacao < ' + MonthStartSql('CAST(:oi AS date)'),
              [TFwkParam.Create('oid', LId), TFwkParam.Create('ni', LNewStart), TFwkParam.Create('oi', LBudget.StartDate)]);
            LDeleted := GDb.Execute('DELETE FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:oid AS uuid) AND l.office_id = ' + MY_OFFICE +
              ' AND NOT coalesce(l.pago, false) AND l.data_transacao >= ' + MonthStartSql('CAST(:ni AS date)') + ' AND l.data_transacao < ' + MonthStartSql('CAST(:oi AS date)'),
              [TFwkParam.Create('oid', LId), TFwkParam.Create('ni', LNewStart), TFwkParam.Create('oi', LBudget.StartDate)], ATx);
          end;
          if LMonths > 0 then
          begin
            // cria os meses do "buraco" que ainda nao tem lancamento (por mes, qualquer dia); o inicio da programacao passa a ser o novo
            LRows := GDb.Query('INSERT INTO public.lancamentos (' + INSERT_COLUMNS + ') SELECT auth.uid(), o.office_id, o.item, o.valor_previsto, o.tipo, o.categoria_id, ' +
              'o.cliente_id, o.fornecedor_id, o.projeto_id, ' + DaySql('mm.m', 'coalesce(o.dia_vencimento, 1)') + ', CAST(:paid AS boolean), o.id, o.observacao, o.entra_saude_projeto ' +
              'FROM public.orcamentos o CROSS JOIN generate_series(0, CAST(:n AS integer) - 1) g CROSS JOIN LATERAL (SELECT CAST(' + MonthStartSql('CAST(:start AS date)') + ' + ' +
              'g * interval ''1 month'' AS date) AS m) mm WHERE o.id = CAST(:oid AS uuid) AND o.office_id = ' + MY_OFFICE + ' AND NOT EXISTS (SELECT 1 FROM public.lancamentos x ' +
              'WHERE x.orcamento_origem_id = o.id AND ' + MonthStartSql('x.data_transacao') + ' = mm.m) RETURNING CAST(to_char(data_transacao, ''YYYY-MM'') AS text) AS ym',
              [TFwkParam.Create('paid', BoolTextOf(LPaid)), TFwkParam.Create('n', LMonths), TFwkParam.Create('start', LNewStart), TFwkParam.Create('oid', LId)], ATx);
            try
              for LRow in LRows do
                LKeys.Add(VarText(LRow['ym']));
            finally
              LRows.Free;
            end;
            LKeys.Sort;
            for K := 0 to LKeys.Count - 1 do
            begin
              LKey := LKeys[K];
              LYear := StrToIntDef(Copy(LKey, 1, 4), 0);
              LMonth := StrToIntDef(Copy(LKey, 6, 2), 1);
              LNames.Add(MONTH_NAMES[LMonth] + '/' + IntToStr(LYear));
            end;
            GDb.Execute('UPDATE public.orcamentos o SET data_inicio = CAST(:ni AS date) WHERE o.id = CAST(:oid AS uuid) AND o.office_id = ' + MY_OFFICE,
              [TFwkParam.Create('ni', LNewStart), TFwkParam.Create('oid', LId)], ATx);
          end;
          LResult.AddPair('created_count', TJSONNumber.Create(LKeys.Count));
          LResult.AddPair('deleted_count', TJSONNumber.Create(LDeleted));
          LResult.AddPair('gap_months', LNames);
          LNames := nil;
        finally
          LNames.Free;
          LKeys.Free;
        end;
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
  LBody.Free;
end;

procedure TBudgetsController.Shorten;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LNewStart, LMode, LKeep, LPaths: string;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['nova_data_inicio', 'delete_mode', 'keep_lancamento_id']);
    // Item 298 (R5-14) do v1: o lancamento que esta sendo editado (vai para o novo inicio) nunca e apagado por aqui
    LKeep := BodyUuid(LBody, 'keep_lancamento_id');
    LPaths := '';
    LNewStart := BodyDate(LBody, 'nova_data_inicio');
    if LNewStart = '' then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O campo nova_data_inicio \u00e9 obrigat\u00f3rio'));
    LMode := ModeOf(JsonStr(LBody, 'delete_mode'), ',keep_all,delete_unpaid,');
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LBudget: TBudget;
        LDeleted: Integer;
      begin
        RequireRule(ATx, rlFinance);
        AdvisoryLock(ATx, 'budget|' + LId);
        LBudget := LoadBudget(ATx, LId, True);
        if not LBudget.Recurring then
          raise ETramoHttp.Create(422, 'BUD-NOT-RECURRING', Pt('Este or\u00e7amento n\u00e3o \u00e9 recorrente'));
        LDeleted := 0;
        // os ja pagos/recebidos nunca saem daqui (decisao do Pedro, 10/10/2026)
        if LMode = 'delete_unpaid' then
        begin
          LPaths := AnexoPaths(ATx, 'l.orcamento_origem_id = CAST(:oid AS uuid) AND NOT coalesce(l.pago, false) AND l.data_transacao < ' +
            MonthStartSql('CAST(:ni AS date)') + ' AND (CAST(:k AS text) = '''' OR l.id <> CAST(NULLIF(:k, '''') AS uuid))',
            [TFwkParam.Create('oid', LId), TFwkParam.Create('ni', LNewStart), TFwkParam.Create('k', LKeep)]);
          LDeleted := GDb.Execute('DELETE FROM public.lancamentos l WHERE l.orcamento_origem_id = CAST(:oid AS uuid) AND l.office_id = ' + MY_OFFICE +
            ' AND NOT coalesce(l.pago, false) AND l.data_transacao < ' + MonthStartSql('CAST(:ni AS date)') +
            ' AND (CAST(:k AS text) = '''' OR l.id <> CAST(NULLIF(:k, '''') AS uuid))',
            [TFwkParam.Create('oid', LId), TFwkParam.Create('ni', LNewStart), TFwkParam.Create('k', LKeep)], ATx);
        end;
        GDb.Execute('UPDATE public.orcamentos o SET data_inicio = CAST(:ni AS date) WHERE o.id = CAST(:oid AS uuid) AND o.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('ni', LNewStart), TFwkParam.Create('oid', LId)], ATx);
        LResult.AddPair('deleted_count', TJSONNumber.Create(LDeleted));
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
  LBody.Free;
end;

end.
