import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, HelpCircle, RefreshCw } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import { caixaDate } from '../../../services/reportService';
import type { Categoria } from '../../../services/categoryService';
import { linhaPropria, resolveDreGroup, type DreGroup, type DreOpcoes } from '../../../utils/dreGroups.ts';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { linhaRelatorio } from '../../../utils/reportRows.ts';

// Item 271.22 (#47-F): DRE v1 por CAIXA (Q-B.4) — só lançamentos pagos, no mês do pagamento (data_pagamento, Item 262,
// senão o vencimento). Linhas do B.5-bis: receita bruta − deduções = receita líquida − custos diretos = lucro bruto −
// remuneração dos sócios − despesas operacionais = resultado operacional ± financeiro = lucro líquido. "Fora da DRE"
// não entra; categorias sem grupo ficam numa linha à parte, com aviso.
// Item 298 (D1): o ANO também é o do pagamento — a leitura do ano (lancamentoService.getLancamentos) já traz o que foi
// pago no ano, e aqui só entra o que tem a data de caixa no ano. A DRE mostra o histórico inteiro, inclusive os meses
// anteriores à data de início do controle (o Fluxo de Caixa é que os deixa fora do caixa).
// Item 298 (ajuste 11): cada linha abre as categorias que a compõem (valores por mês — a categoria que DEFINE o grupo:
// a raiz, ou a subcategoria que sobrepõe, ex. "Equipe › Ana Beatriz Ferraz"); coluna "% da receita" (sobre a receita
// líquida); linhas "Margem bruta %" e "Margem líquida %"; negativos em vermelho; resultados destacados; a lista de grupos
// do topo virou um "?" com a explicação; botão "Atualizar" (relê os lançamentos e as categorias). Os números não mudaram.

interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
}

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const ZERO = () => Array.from({ length: 13 }, () => 0); // 12 meses + total

type Kind = 'entrada' | 'saida' | 'resultado' | 'aviso' | 'margem';
type Composicao = { key: string; label: string; valores: number[] };
type Linha = { key: string; label: string; valores: number[]; kind: Kind; composicao?: Composicao[] };

/** A categoria que define o grupo da DRE (a primeira com grupo próprio, da folha para a raiz) e o caminho até ela.
 *  Bloco 58: na data de caixa do lançamento (a pessoa que era da Equipe naquele mês aparece em "Equipe"; a sócia, nela mesma). */
const categoriaQueDefine = (categoriaId: string | null | undefined, categorias: Categoria[], opcoes?: DreOpcoes): { key: string; label: string } | null => {
  if (!categoriaId) return null;
  const byId = new Map(categorias.map((c) => [c.id, c]));
  const caminho: Categoria[] = [];
  let atual = byId.get(categoriaId);
  let guard = 0;
  while (atual && guard < 10) {
    caminho.unshift(atual);
    if (linhaPropria(atual, opcoes)) break;
    atual = atual.parent_id ? byId.get(atual.parent_id) : undefined;
    guard++;
  }
  const define = caminho.find((c) => linhaPropria(c, opcoes)) || caminho[0];
  if (!define) return null;
  // o caminho da raiz até a categoria que define ("Equipe › Ana Beatriz Ferraz")
  const raizAteDefine: string[] = [];
  let c: Categoria | undefined = define;
  guard = 0;
  while (c && guard < 10) {
    raizAteDefine.unshift(c.name);
    c = c.parent_id ? byId.get(c.parent_id) : undefined;
    guard++;
  }
  return { key: define.id, label: raizAteDefine.join(' › ') };
};

const DRE: React.FC<ReportProps> = ({ year, onDataUpdate }) => {
  // Bloco 58: com os períodos da linha da DRE das pessoas — cada lançamento na linha que valia na data de caixa dele
  const { lancamentos, categoriasReceitas, categoriasDespesas, drePeriodos, error, refreshData } = useReportData(year, { drePeriodos: true });
  const categorias = useMemo(() => [...categoriasReceitas, ...categoriasDespesas], [categoriasReceitas, categoriasDespesas]);
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [ajuda, setAjuda] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { linhas, receitaLiquidaTotal } = useMemo((): { linhas: Linha[]; receitaLiquidaTotal: number } => {
    const porGrupo: Record<DreGroup, number[]> = {
      receita_bruta: ZERO(), deducao: ZERO(), custo_direto: ZERO(), remuneracao_socios: ZERO(),
      despesa_operacional: ZERO(), financeiro: ZERO(), fora_dre: ZERO(),
    };
    const composicao: Record<DreGroup | 'nao_classificadas', Map<string, Composicao>> = {
      receita_bruta: new Map(), deducao: new Map(), custo_direto: new Map(), remuneracao_socios: new Map(),
      despesa_operacional: new Map(), financeiro: new Map(), fora_dre: new Map(), nao_classificadas: new Map(),
    };
    const naoClassificadas = ZERO();
    const semGrupoNomes = new Set<string>();

    const somar = (mapa: Map<string, Composicao>, key: string, label: string, m: number, v: number) => {
      const atual = mapa.get(key) || { key, label, valores: ZERO() };
      atual.valores[m - 1] += v;
      atual.valores[12] += v;
      mapa.set(key, atual);
    };

    for (const l of lancamentos) {
      if (!l.pago) continue;
      const [y, m] = caixaDate(l).split('-').map(Number);
      if (y !== year || !m || m < 1 || m > 12) continue;
      const valor = parseFloat(String(l.valor)) || 0;
      const sinal = l.tipo === 'receita' ? 1 : -1;
      const naData: DreOpcoes = { data: caixaDate(l), periodos: drePeriodos };
      const grupo = resolveDreGroup(l.categoria_id, categorias, naData);
      if (!grupo) {
        naoClassificadas[m - 1] += sinal * valor;
        naoClassificadas[12] += sinal * valor;
        if (l.categoria?.name) semGrupoNomes.add(l.categoria.name);
        somar(composicao.nao_classificadas, l.categoria_id || 'sem-categoria', l.categoria?.name || 'Sem categoria', m, sinal * valor);
        continue;
      }
      // receitas somam, despesas subtraem — cada linha mostra o valor com o sinal da sua natureza
      const v = grupo === 'receita_bruta' || grupo === 'financeiro' || grupo === 'fora_dre' ? sinal * valor : valor;
      porGrupo[grupo][m - 1] += v;
      porGrupo[grupo][12] += v;
      const define = categoriaQueDefine(l.categoria_id, categorias, naData);
      somar(composicao[grupo], define?.key || 'sem-categoria', define?.label || l.categoria?.name || 'Sem categoria', m, v);
    }

    const sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
    const add = (a: number[], b: number[]) => a.map((x, i) => x + b[i]);
    const receitaLiquida = sub(porGrupo.receita_bruta, porGrupo.deducao);
    const lucroBruto = sub(receitaLiquida, porGrupo.custo_direto);
    const resultadoOperacional = sub(sub(lucroBruto, porGrupo.remuneracao_socios), porGrupo.despesa_operacional);
    const lucroLiquido = add(resultadoOperacional, porGrupo.financeiro);
    // margens: por mês e no total (— quando a receita líquida do mês é zero ou negativa)
    const margem = (num: number[]) => num.map((x, i) => (receitaLiquida[i] > 0 ? (x / receitaLiquida[i]) * 100 : NaN));
    const comp = (g: DreGroup | 'nao_classificadas') => Array.from(composicao[g].values()).sort((a, b) => Math.abs(b.valores[12]) - Math.abs(a.valores[12]));

    const out: Linha[] = [
      { key: 'receita_bruta', label: '1. Receita bruta', valores: porGrupo.receita_bruta, kind: 'entrada', composicao: comp('receita_bruta') },
      { key: 'deducao', label: '2. (−) Deduções e impostos sobre a receita', valores: porGrupo.deducao, kind: 'saida', composicao: comp('deducao') },
      { key: 'receita_liquida', label: '3. = Receita líquida', valores: receitaLiquida, kind: 'resultado' },
      { key: 'custo_direto', label: '4. (−) Custos diretos (dos projetos)', valores: porGrupo.custo_direto, kind: 'saida', composicao: comp('custo_direto') },
      { key: 'lucro_bruto', label: '5. = Lucro bruto', valores: lucroBruto, kind: 'resultado' },
      { key: 'margem_bruta', label: 'Margem bruta %', valores: margem(lucroBruto), kind: 'margem' },
      { key: 'remuneracao_socios', label: '5a. (−) Remuneração dos sócios', valores: porGrupo.remuneracao_socios, kind: 'saida', composicao: comp('remuneracao_socios') },
      { key: 'despesa_operacional', label: '6. (−) Despesas operacionais', valores: porGrupo.despesa_operacional, kind: 'saida', composicao: comp('despesa_operacional') },
      { key: 'resultado_operacional', label: '7. = Resultado operacional', valores: resultadoOperacional, kind: 'resultado' },
      { key: 'financeiro', label: '8. (±) Resultado financeiro', valores: porGrupo.financeiro, kind: 'entrada', composicao: comp('financeiro') },
      { key: 'lucro_liquido', label: '9. = Lucro líquido do período', valores: lucroLiquido, kind: 'resultado' },
      { key: 'margem_liquida', label: 'Margem líquida %', valores: margem(lucroLiquido), kind: 'margem' },
    ];
    if (naoClassificadas.some((v) => v !== 0)) {
      out.push({
        key: 'nao_classificadas',
        label: `Não classificadas (fora do resultado acima): ${Array.from(semGrupoNomes).join(', ') || '—'}`,
        valores: naoClassificadas,
        kind: 'aviso',
        composicao: comp('nao_classificadas'),
      });
    }
    if (porGrupo.fora_dre.some((v) => v !== 0)) {
      out.push({ key: 'fora_dre', label: 'Fora da DRE (só no caixa)', valores: porGrupo.fora_dre, kind: 'aviso', composicao: comp('fora_dre') });
    }
    return { linhas: out, receitaLiquidaTotal: receitaLiquida[12] };
  }, [lancamentos, categorias, drePeriodos, year]);

  const fmtPct = (v: number) => (Number.isNaN(v) ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
  /** "% da receita": a linha ÷ receita líquida do ano (as linhas de margem já são o %) */
  const pctDaReceita = (l: Linha) => (l.kind === 'margem' ? l.valores[12] : receitaLiquidaTotal > 0 ? (l.valores[12] / receitaLiquidaTotal) * 100 : NaN);

  const exportData = useMemo(
    () => linhas.map((l) => ({
      Linha: l.label,
      ...Object.fromEntries(MESES.map((m, i) => [m, l.kind === 'margem' ? fmtPct(l.valores[i]) : l.valores[i]])),
      Total: l.kind === 'margem' ? fmtPct(l.valores[12]) : l.valores[12],
      '% da receita': fmtPct(pctDaReceita(l)),
    })),
    [linhas, receitaLiquidaTotal], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => { if (onDataUpdate) onDataUpdate(exportData); }, [exportData, onDataUpdate]);

  const fmt = (v: number) => (v === 0 ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const numClass = (v: number) => (v < 0 ? 'text-red-600' : '');
  // 13/11/2026: as cores das linhas pelas classes dos Relatórios (sólidas no claro e no escuro — utils/reportRows.ts)
  const rowClass = (k: Kind, opcoes: { clicavel: boolean; aberta: boolean }) =>
    k === 'resultado' ? `${linhaRelatorio('resultado', opcoes)} font-bold text-gray-900`
      : k === 'margem' ? `${linhaRelatorio('margem', opcoes)} text-gray-600 italic`
        : k === 'aviso' ? `${linhaRelatorio('aviso', opcoes)} text-amber-800 italic`
          : `${linhaRelatorio('par', opcoes)} text-gray-700`;
  const toggle = (key: string) => setAbertas((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshData();
    setIsRefreshing(false);
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  return (
    <div className="space-y-4 print:space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-gray-800 flex items-center gap-2">
            DRE — Demonstração do Resultado ({year})
            <button
              type="button"
              onClick={() => setAjuda((v) => !v)}
              className={`print:hidden rounded-full p-0.5 ${ajuda ? 'text-primary-600' : 'text-gray-400 hover:text-gray-600'}`}
              title="Como ler a DRE"
              aria-label="Como ler a DRE"
            >
              <HelpCircle size={16} />
            </button>
          </h3>
          <p className="text-xs text-gray-500">
            Por caixa: só lançamentos pagos, no dia, mês e ano do pagamento (sem data de pagamento, o vencimento), inclusive antes da data de início do controle. Clique numa linha para ver as categorias que a compõem.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="print:hidden flex items-center gap-2 px-3 py-1.5 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
          title="Relê os lançamentos e as categorias (uma mudança de grupo feita em Categorias entra aqui)"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} /> Atualizar
        </button>
      </div>
      {ajuda && (
        <div className="rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-xs text-primary-900 space-y-1 print:hidden">
          <p><strong>Como ler:</strong> 1 Receita bruta (as categorias de receita) − 2 Deduções e impostos sobre a receita = <strong>3 Receita líquida</strong>; − 4 Custos diretos (dos projetos) = <strong>5 Lucro bruto</strong>; − 5a Remuneração dos sócios − 6 Despesas operacionais = <strong>7 Resultado operacional</strong>; ± 8 Resultado financeiro (juros, tarifas, rendimentos) = <strong>9 Lucro líquido do período</strong>.</p>
          <p><strong>Margem bruta %</strong> = lucro bruto ÷ receita líquida; <strong>Margem líquida %</strong> = lucro líquido ÷ receita líquida. <strong>% da receita</strong> = o total da linha ÷ a receita líquida do ano.</p>
          <p>O grupo de cada lançamento vem da categoria dele — a principal define, uma subcategoria pode sobrepor (ex.: Equipe › pessoa em "Remuneração dos sócios"; um item "Fora da DRE") — em <Link to="/financeiro/categorias" className="underline font-medium">Categorias → Grupo na DRE</Link>. "Fora da DRE" (aportes, retiradas, empréstimos, transferências) entra só no caixa. Categorias sem grupo ficam numa linha à parte, fora do resultado.</p>
          <p><strong>Quando uma pessoa vira ou deixa de ser Sócio,</strong> a linha dela muda só a partir do dia da troca: cada pagamento fica na linha que valia na data dele, e os meses anteriores continuam como estavam.</p>
        </div>
      )}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead className="bg-gray-100">
            <tr>
              <th className="px-3 py-2 text-left font-medium text-gray-700 sticky left-0 bg-gray-100">Linha</th>
              {MESES.map((m) => <th key={m} className="px-2 py-2 text-right font-medium text-gray-700">{m}</th>)}
              <th className="px-3 py-2 text-right font-bold text-gray-900">Total</th>
              <th className="px-3 py-2 text-right font-medium text-gray-700" title="O total da linha ÷ a receita líquida do ano">% da receita</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => {
              const temComposicao = !!l.composicao && l.composicao.length > 0;
              const aberta = abertas.has(l.key);
              return (
                <React.Fragment key={l.key}>
                  <tr
                    className={`border-t border-gray-100 ${rowClass(l.kind, { clicavel: temComposicao, aberta })}`}
                    onClick={temComposicao ? () => toggle(l.key) : undefined}
                  >
                    <td className="px-3 py-2 whitespace-nowrap sticky left-0 bg-inherit">
                      <span className="inline-flex items-center gap-1">
                        {temComposicao ? (aberta ? <ChevronDown size={12} className="text-gray-400" /> : <ChevronRight size={12} className="text-gray-400" />) : <span className="inline-block w-3" />}
                        {l.label}
                      </span>
                    </td>
                    {l.valores.slice(0, 12).map((v, i) => (
                      <td key={i} className={`px-2 py-2 text-right tabular-nums ${numClass(v)}`}>{l.kind === 'margem' ? fmtPct(v) : fmt(v)}</td>
                    ))}
                    <td className={`px-3 py-2 text-right tabular-nums font-semibold ${numClass(l.valores[12])}`}>{l.kind === 'margem' ? fmtPct(l.valores[12]) : fmt(l.valores[12])}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${numClass(pctDaReceita(l))}`}>{fmtPct(pctDaReceita(l))}</td>
                  </tr>
                  {aberta && l.composicao!.map((c) => (
                    <tr key={`${l.key}-${c.key}`} className={`${linhaRelatorio('sub')} border-t border-gray-50 text-[11px] text-gray-600`}>
                      <td className="px-3 py-1.5 whitespace-nowrap sticky left-0 bg-inherit pl-8">↳ {c.label}</td>
                      {c.valores.slice(0, 12).map((v, i) => <td key={i} className={`px-2 py-1.5 text-right tabular-nums ${numClass(v)}`}>{fmt(v)}</td>)}
                      <td className={`px-3 py-1.5 text-right tabular-nums font-medium ${numClass(c.valores[12])}`}>{fmt(c.valores[12])}</td>
                      <td className={`px-3 py-1.5 text-right tabular-nums ${numClass(c.valores[12])}`}>{fmtPct(receitaLiquidaTotal > 0 ? (c.valores[12] / receitaLiquidaTotal) * 100 : NaN)}</td>
                    </tr>
                  ))}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {linhas.some((l) => l.key === 'nao_classificadas') && (
        <p className="text-xs text-amber-700">
          {/* Item 298 (D6): o total do que está fora do resultado e o caminho para classificar */}
          {fmt(Math.abs(linhas.find((l) => l.key === 'nao_classificadas')!.valores[12]))} em lançamentos pagos de categorias sem grupo na DRE ficam fora do resultado acima.{' '}
          <Link to="/financeiro/categorias" className="underline font-medium">Classifique a categoria principal em Categorias</Link> para eles entrarem.
        </p>
      )}
    </div>
  );
};

export default DRE;
