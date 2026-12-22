unit TramoFinanceDashboardControllerU;

// O painel do Financeiro (DashboardFinanceiro): resumo do mes, alertas, grafico dos ultimos meses, pendencias, projecao de caixa e as
// maiores despesas. Cobre financeiroService do front.
//
// Hoje o front baixa TODOS os lancamentos pagos do escritorio (ate o corte de 1000 linhas do Supabase, que nao avisa) e soma no navegador, uma
// vez para cada bloco do painel. Aqui cada bloco e UMA consulta que soma no banco. As regras de conta sao as do front, uma a uma:
//  - so entram lancamentos COM categoria;
//  - o resumo e o grafico usam os PAGOS pela data do lancamento (data_transacao), nao pela data do pagamento; o saldo acumulado respeita a data
//    de inicio da configuracao financeira e parte do saldo inicial; os totais do mes nao respeitam a data de inicio;
//  - alertas = os NAO pagos ate 7 dias a frente (os atrasados entram), agrupados pela categoria principal;
//  - pendencias = os NAO pagos do mes atual; projecao = o saldo de hoje mais os NAO pagos dia a dia;
//  - "mes" e "hoje" sao os do fuso do escritorio (o front usava o do navegador).
// Nao foram portados getUltimasTransacoes e getAlertasFinanceiros (nenhuma tela os chama; o segundo ja nao funcionava: lia colunas que o
// orcamento nao tem).
// Quem pode: owner e admin (as policies do financeiro); manager recebe 403.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/finance/dashboard')]
  TFinanceDashboardController = class(TTramoController)
  public
    // GET -> { total_receitas, total_despesas (do mes atual), saldo (acumulado), comparativo_mes_anterior: { receitas, despesas } }
    [MVCPath('/summary')]
    [MVCHTTPMethod([httpGET])]
    procedure Summary;

    // GET -> { despesas: [{ categoria_id, categoria_nome, total, quantidade }], receitas: [...], total_despesas, total_receitas, qtd_despesas, qtd_receitas }:
    //   o que esta pendente ate 7 dias a frente (atrasados incluidos), por categoria principal, do maior para o menor
    [MVCPath('/alerts')]
    [MVCHTTPMethod([httpGET])]
    procedure Alerts;

    // GET ?months=6 -> [{ ano, mes, receitas, despesas }] dos ultimos N meses (o atual por ultimo), com os meses sem lancamento zerados
    [MVCPath('/chart')]
    [MVCHTTPMethod([httpGET])]
    procedure Chart;

    // GET -> { a_receber, a_pagar, qtd_a_receber, qtd_a_pagar } dos lancamentos NAO pagos do mes atual
    [MVCPath('/pending')]
    [MVCHTTPMethod([httpGET])]
    procedure Pending;

    // GET ?days=30 -> { projecao: [{ data, saldo_projetado, entradas, saidas }], saldo_atual, saldo_minimo, data_saldo_minimo }
    //   a projecao traz o dia 0, o ultimo, os multiplos de 5 e os dias com entrada ou saida
    [MVCPath('/cash-projection')]
    [MVCHTTPMethod([httpGET])]
    procedure CashProjection;

    // GET ?limit=5 -> [{ id, descricao, categoria_nome, valor, data_transacao }] as maiores despesas PAGAS do mes atual
    [MVCPath('/top-expenses')]
    [MVCHTTPMethod([httpGET])]
    procedure TopExpenses;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoPermissionsU,
  TramoQueryU,
  TramoFinanceCoreU,
  TramoUtilU;

const
  // O mes atual (cur), o seguinte (nxt) e o anterior (prv) no fuso do escritorio, como datas (sempre o dia 1).
  SQL_MONTHS =
    '(SELECT CAST(date_trunc(''month'', CAST(' + SQL_TODAY + ' AS timestamp)) AS date) AS cur, ' +
    'CAST(date_trunc(''month'', CAST(' + SQL_TODAY + ' AS timestamp)) + interval ''1 month'' AS date) AS nxt, ' +
    'CAST(date_trunc(''month'', CAST(' + SQL_TODAY + ' AS timestamp)) - interval ''1 month'' AS date) AS prv) m';

  // A configuracao financeira do escritorio (uma linha; nenhuma = saldo 0 e sem data de inicio)
  SQL_CONFIG = 'LEFT JOIN LATERAL (SELECT f.saldo_inicial, f.data_inicio FROM public.configuracoes_financeiras f WHERE f.office_id = ' + MY_OFFICE +
    ' ORDER BY f.created_at, f.id LIMIT 1) c ON true';

function SumOf(const ATipo, AExtra: string): string;
begin
  Result := 'coalesce(sum(l.valor) FILTER (WHERE l.tipo = ''' + ATipo + '''' + AExtra + '), 0)';
end;

procedure TFinanceDashboardController.Summary;
var
  LCaller: TTramoCaller;
  LInMonth, LInPrev, LSince: string;
begin
  try
    LCaller := Authenticate;
    LInMonth := ' AND l.data_transacao >= m.cur AND l.data_transacao < m.nxt';
    LInPrev := ' AND l.data_transacao >= m.prv AND l.data_transacao < m.cur';
    LSince := ' AND (c.data_inicio IS NULL OR l.data_transacao >= c.data_inicio)';
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''total_receitas'', ' + SumOf('receita', LInMonth) + ', ''total_despesas'', ' + SumOf('despesa', LInMonth) + ', ' +
      '''saldo'', coalesce(c.saldo_inicial, 0) + ' + SumOf('receita', LSince) + ' - ' + SumOf('despesa', LSince) + ', ' +
      '''comparativo_mes_anterior'', jsonb_build_object(''receitas'', ' + SumOf('receita', LInPrev) + ', ''despesas'', ' + SumOf('despesa', LInPrev) + ')) AS text) AS j ' +
      'FROM ' + SQL_MONTHS + ' ' + SQL_CONFIG + ' LEFT JOIN public.lancamentos l ON l.office_id = ' + MY_OFFICE + ' AND l.pago AND l.categoria_id IS NOT NULL ' +
      'GROUP BY m.cur, m.nxt, m.prv, c.saldo_inicial, c.data_inicio', [TzParam]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceDashboardController.Alerts;
begin
  try
    RenderOk(JsonAsUser(Authenticate.UserId, rlFinance,
      // categoria principal de cada categoria (sobe a arvore ate a que nao tem mae)
      'WITH RECURSIVE tree(id, root_id, depth) AS (SELECT c.id, c.id, 0 FROM public.transaction_categories c WHERE c.office_id = ' + MY_OFFICE + ' AND c.parent_id IS NULL ' +
      'UNION ALL SELECT ch.id, t.root_id, t.depth + 1 FROM public.transaction_categories ch JOIN tree t ON ch.parent_id = t.id WHERE ch.office_id = ' + MY_OFFICE + ' AND t.depth < 10), ' +
      'grp AS (SELECT t.root_id AS root_id, r.name AS nome, l.tipo AS tipo, sum(l.valor) AS total, count(*) AS qtd FROM public.lancamentos l ' +
      'JOIN tree t ON t.id = l.categoria_id JOIN public.transaction_categories r ON r.id = t.root_id WHERE l.office_id = ' + MY_OFFICE + ' AND l.pago = false ' +
      'AND l.data_transacao <= ' + SQL_TODAY + ' + 7 AND l.tipo IN (''despesa'', ''receita'') GROUP BY t.root_id, r.name, l.tipo) ' +
      'SELECT CAST(jsonb_build_object(' +
      '''despesas'', coalesce((SELECT jsonb_agg(jsonb_build_object(''categoria_id'', g.root_id, ''categoria_nome'', g.nome, ''total'', g.total, ''quantidade'', g.qtd) ORDER BY g.total DESC, g.nome) FROM grp g WHERE g.tipo = ''despesa''), CAST(''[]'' AS jsonb)), ' +
      '''receitas'', coalesce((SELECT jsonb_agg(jsonb_build_object(''categoria_id'', g.root_id, ''categoria_nome'', g.nome, ''total'', g.total, ''quantidade'', g.qtd) ORDER BY g.total DESC, g.nome) FROM grp g WHERE g.tipo = ''receita''), CAST(''[]'' AS jsonb)), ' +
      '''total_despesas'', coalesce((SELECT sum(g.total) FROM grp g WHERE g.tipo = ''despesa''), 0), ''total_receitas'', coalesce((SELECT sum(g.total) FROM grp g WHERE g.tipo = ''receita''), 0), ' +
      '''qtd_despesas'', coalesce((SELECT sum(g.qtd) FROM grp g WHERE g.tipo = ''despesa''), 0), ''qtd_receitas'', coalesce((SELECT sum(g.qtd) FROM grp g WHERE g.tipo = ''receita''), 0)) AS text) AS j',
      [TzParam]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceDashboardController.Chart;
var
  LCaller: TTramoCaller;
  LMonths: Integer;
  LSum: string;
begin
  try
    LCaller := Authenticate;
    LMonths := QueryInt('months', 6, 1, 36);
    LSum := '(SELECT coalesce(sum(l.valor), 0) FROM public.lancamentos l WHERE l.office_id = ' + MY_OFFICE + ' AND l.pago AND l.categoria_id IS NOT NULL AND l.tipo = ''%s'' ' +
      'AND l.data_transacao >= ms.m AND l.data_transacao < CAST(ms.m + interval ''1 month'' AS date))';
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT CAST(extract(year FROM ms.m) AS integer) AS ano, CAST(extract(month FROM ms.m) AS integer) AS mes, ' + Format(LSum, ['receita']) + ' AS receitas, ' +
      Format(LSum, ['despesa']) + ' AS despesas FROM (SELECT CAST(date_trunc(''month'', CAST(' + SQL_TODAY + ' AS timestamp)) - (CAST(:n AS integer) - 1 - g) * ' +
      'interval ''1 month'' AS date) AS m FROM generate_series(0, CAST(:n AS integer) - 1) g) ms', 'x.ano, x.mes'),
      [TzParam, TFwkParam.Create('n', LMonths)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceDashboardController.Pending;
begin
  try
    RenderOk(JsonAsUser(Authenticate.UserId, rlFinance,
      'SELECT CAST(jsonb_build_object(''a_receber'', ' + SumOf('receita', '') + ', ''a_pagar'', ' + SumOf('despesa', '') + ', ' +
      '''qtd_a_receber'', count(*) FILTER (WHERE l.tipo = ''receita''), ''qtd_a_pagar'', count(*) FILTER (WHERE l.tipo = ''despesa'')) AS text) AS j ' +
      'FROM ' + SQL_MONTHS + ' LEFT JOIN public.lancamentos l ON l.office_id = ' + MY_OFFICE + ' AND l.pago = false AND l.categoria_id IS NOT NULL ' +
      'AND l.data_transacao >= m.cur AND l.data_transacao < m.nxt', [TzParam]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceDashboardController.CashProjection;
var
  LCaller: TTramoCaller;
  LDays: Integer;
begin
  try
    LCaller := Authenticate;
    LDays := QueryInt('days', 30, 1, 365);
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance,
      // saldo de hoje = saldo inicial + o pago (com categoria) desde a data de inicio; depois soma os NAO pagos de cada dia
      'WITH cfg AS (SELECT coalesce(c.saldo_inicial, 0) AS saldo, c.data_inicio AS ini FROM (SELECT 1) one ' + SQL_CONFIG + '), ' +
      'cur AS (SELECT cfg.saldo + coalesce(sum(CASE WHEN l.tipo = ''receita'' THEN l.valor WHEN l.tipo = ''despesa'' THEN -l.valor ELSE 0 END), 0) AS saldo_atual ' +
      'FROM cfg LEFT JOIN public.lancamentos l ON l.office_id = ' + MY_OFFICE + ' AND l.pago AND l.categoria_id IS NOT NULL AND (cfg.ini IS NULL OR l.data_transacao >= cfg.ini) ' +
      'GROUP BY cfg.saldo), ' +
      'days AS (SELECT g AS i, CAST(' + SQL_TODAY + ' + g AS date) AS d FROM generate_series(0, CAST(:dias AS integer)) g), ' +
      'daily AS (SELECT days.i AS i, days.d AS d, coalesce(sum(l.valor) FILTER (WHERE l.tipo = ''receita''), 0) AS entradas, ' +
      'coalesce(sum(l.valor) FILTER (WHERE l.tipo = ''despesa''), 0) AS saidas FROM days LEFT JOIN public.lancamentos l ON l.office_id = ' + MY_OFFICE +
      ' AND l.pago = false AND l.categoria_id IS NOT NULL AND l.data_transacao = days.d GROUP BY days.i, days.d), ' +
      'run AS (SELECT daily.i AS i, daily.d AS d, daily.entradas AS entradas, daily.saidas AS saidas, cur.saldo_atual + sum(daily.entradas - daily.saidas) OVER (ORDER BY daily.i) AS saldo ' +
      'FROM daily CROSS JOIN cur), ' +
      // o saldo minimo: o primeiro valor estritamente menor (o de hoje antes da projecao conta como ponto de partida)
      'mn AS (SELECT q.s AS s, q.d AS d FROM (SELECT cur.saldo_atual AS s, CAST(' + SQL_TODAY + ' AS date) AS d, -1 AS i FROM cur UNION ALL SELECT run.saldo, run.d, run.i FROM run) q ' +
      'ORDER BY q.s, q.i LIMIT 1) ' +
      'SELECT CAST(jsonb_build_object(''projecao'', coalesce((SELECT jsonb_agg(jsonb_build_object(''data'', run.d, ''saldo_projetado'', run.saldo, ''entradas'', run.entradas, ' +
      '''saidas'', run.saidas) ORDER BY run.i) FROM run WHERE mod(run.i, 5) = 0 OR run.i = CAST(:dias AS integer) OR run.entradas > 0 OR run.saidas > 0), CAST(''[]'' AS jsonb)), ' +
      '''saldo_atual'', (SELECT saldo_atual FROM cur), ''saldo_minimo'', (SELECT s FROM mn), ''data_saldo_minimo'', (SELECT d FROM mn)) AS text) AS j',
      [TzParam, TFwkParam.Create('dias', LDays)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceDashboardController.TopExpenses;
var
  LCaller: TTramoCaller;
  LLimit: Integer;
begin
  try
    LCaller := Authenticate;
    LLimit := QueryInt('limit', 5, 1, 100);
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      // a descricao que o front mostra: a do lancamento; se vazia, o cliente avulso ou o projeto avulso
      'SELECT l.id AS id, coalesce(NULLIF(btrim(l.descricao), ''''), NULLIF(btrim(l.cliente_avulso), ''''), NULLIF(btrim(l.projeto_avulso), ''''), l.descricao) AS descricao, ' +
      'c.name AS categoria_nome, l.valor AS valor, l.data_transacao AS data_transacao FROM ' + SQL_MONTHS + ' JOIN public.lancamentos l ON l.office_id = ' + MY_OFFICE +
      ' AND l.pago AND l.tipo = ''despesa'' AND l.data_transacao >= m.cur AND l.data_transacao < m.nxt JOIN public.transaction_categories c ON c.id = l.categoria_id ' +
      'ORDER BY l.valor DESC, l.data_transacao DESC, l.id LIMIT CAST(:lim AS integer)', 'x.valor DESC, x.data_transacao DESC, x.id'),
      [TzParam, TFwkParam.Create('lim', LLimit)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
