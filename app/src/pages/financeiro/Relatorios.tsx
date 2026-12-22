import React, { useEffect, useState } from 'react';
import { Calendar, FileDown, Filter, Lock } from 'lucide-react';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { FeatureKey } from '../../config/plans.ts';
import UpgradeNotice from '../../components/plans/UpgradeNotice.tsx';

import FluxoDeCaixa from '../../components/finance/reports/FluxoDeCaixa';
import AReceberAPagar from '../../components/finance/reports/AReceberAPagar';
import OrcamentoGeral from '../../components/finance/reports/OrcamentoGeral';
import OrcamentoPorCategoria from '../../components/finance/reports/OrcamentoPorCategoria';
import ReceitaPorCategoria from '../../components/finance/reports/ReceitaPorCategoria';
import DespesaPorCategoria from '../../components/finance/reports/DespesaPorCategoria';
import ReceitaPorCliente from '../../components/finance/reports/ReceitaPorCliente';
import DespesaPorItens from '../../components/finance/reports/DespesaPorItens';
import DespesaPorProjeto from '../../components/finance/reports/DespesaPorProjeto';
import ReceitaPorProjeto from '../../components/finance/reports/ReceitaPorProjeto';
import ReceitaPorFornecedor from '../../components/finance/reports/ReceitaPorFornecedor';
import DespesaPorFornecedor from '../../components/finance/reports/DespesaPorFornecedor.tsx';
import DRE from '../../components/finance/reports/DRE.tsx';
import { PagoFilter, PAGO_FILTER_LABEL } from '../../services/reportService';
import { lancamentoService } from '../../services/lancamentoService';
import LoadErrorBanner from '../../components/ui/LoadErrorBanner.tsx';
import { useLancamentosAutomaticos } from '../../hooks/useLancamentosAutomaticos.ts';

type TabType = 'fluxo-caixa' | 'a-receber-pagar' | 'orcamento' | 'orcamento-categoria' | 'receita-categoria' | 'despesa-categoria' | 'receita-cliente' | 'despesa-itens' | 'despesa-projeto' | 'receita-projeto' | 'receita-fornecedor' | 'despesa-fornecedor' | 'dre';
// Props comuns aos 11 relatórios; pagoFilter é opcional (só as abas de TABS_COM_PAGO_FILTER o usam).
interface ReportComponentProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
  pagoFilter?: PagoFilter;
}

interface Tab {
  id: TabType;
  label: string;
  component: React.ComponentType<ReportComponentProps>;
  /** Item 276.3: função do plano que a aba exige (sem = todos os planos) */
  feature?: FeatureKey;
}

// Item 298 (D8, R5-31): o seletor único "Pagos / Pendentes / Todos" vale em todos os relatórios por categoria, cliente,
// projeto, item e fornecedor (padrão Pagos, pela data do pagamento). Fluxo de Caixa e DRE são só pagos por definição;
// A Receber & A Pagar só pendentes; Orçamento Geral e p/ Categoria têm a regra própria (meta/programado × pago).
const TABS_COM_PAGO_FILTER: TabType[] = ['receita-categoria', 'despesa-categoria', 'receita-cliente', 'receita-projeto', 'receita-fornecedor', 'despesa-itens', 'despesa-projeto', 'despesa-fornecedor'];

const tabs: Tab[] = [
  { id: 'fluxo-caixa', label: 'Fluxo de Caixa', component: FluxoDeCaixa },
  { id: 'a-receber-pagar', label: 'A Receber & A Pagar', component: AReceberAPagar },
  // Item 276.3: no Basic só Fluxo de Caixa e A Receber & A Pagar; as demais são relatórios avançados (Pro+); DRE tem chave própria
  { id: 'orcamento', label: 'Orçamento Geral', component: OrcamentoGeral, feature: 'finance_reports_advanced' },
  { id: 'orcamento-categoria', label: 'Orçamento p/ Categoria', component: OrcamentoPorCategoria, feature: 'finance_reports_advanced' },
  { id: 'receita-categoria', label: 'Receita por Categoria', component: ReceitaPorCategoria, feature: 'finance_reports_advanced' },
  { id: 'despesa-categoria', label: 'Despesa por Categoria', component: DespesaPorCategoria, feature: 'finance_reports_advanced' },
  { id: 'receita-cliente', label: 'Receita por Cliente', component: ReceitaPorCliente, feature: 'finance_reports_advanced' },
  { id: 'receita-projeto', label: 'Receita por Projeto', component: ReceitaPorProjeto, feature: 'finance_reports_advanced' },
  { id: 'receita-fornecedor', label: 'Receita por Fornecedor', component: ReceitaPorFornecedor, feature: 'finance_reports_advanced' },
  { id: 'despesa-itens', label: 'Despesa por Item', component: DespesaPorItens, feature: 'finance_reports_advanced' }, // Item 298 (R5-31): o mesmo nome da aba e do título. Item 303: as abas de despesa no singular, como as de receita e os títulos
  { id: 'despesa-projeto', label: 'Despesa por Projeto', component: DespesaPorProjeto, feature: 'finance_reports_advanced' },
  { id: 'despesa-fornecedor', label: 'Despesa por Fornecedor', component: DespesaPorFornecedor, feature: 'finance_reports_advanced' }, // Item 298 (D7)
  { id: 'dre', label: 'DRE', component: DRE, feature: 'finance_dre' }, // Item 271.22 (#47-F)
];

const Relatorios: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('fluxo-caixa');
  // Item 276.3: aba fora do plano fica com cadeado e, aberta, mostra "Disponível no plano Pro"
  const { has } = usePlan();
  const isTabLocked = (tab: Tab) => !!tab.feature && !has(tab.feature);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  // Default 'recebido' = comportamento de hoje, pra quem nunca mexer no seletor.
  const [pagoFilter, setPagoFilter] = useState<PagoFilter>('recebido');

  // Mantivemos o estado apenas para compatibilidade com os componentes filhos,
  // mas não estamos usando para exportar no momento.
  const [, setCurrentExportData] = useState<any[]>([]);

  // Os anos do seletor (pedido do Pedro, 13/11/2026): do ano da configuração inicial do Financeiro (ou do primeiro lançamento,
  // se for antes) até 1 ano à frente ou o ano do último lançamento — o que for mais longe; nenhum lançamento fica fora. Até a
  // leitura chegar (ou se ela falhar), os 7 anos de antes — a leitura que falha não esvazia o seletor.
  const [periodo, setPeriodo] = useState<{ de: number; ate: number }>({ de: currentYear - 5, ate: currentYear + 1 });
  // 13/11/2026: ao abrir os Relatórios, os lançamentos automáticos do mês de hoje; gerou = o relatório aberto e os anos relidos
  const [releitura, setReleitura] = useState(0);
  const lancamentosAutomaticos = useLancamentosAutomaticos(() => setReleitura(n => n + 1));
  useEffect(() => {
    let cancelado = false;
    lancamentoService.getAnosDosRelatorios().then((r) => { if (!cancelado && r.success && r.data) setPeriodo(r.data); });
    return () => { cancelado = true; };
  }, [releitura]);
  const years = Array.from({ length: periodo.ate - periodo.de + 1 }, (_, i) => periodo.de + i).reverse();
  const activeTabDef = tabs.find(tab => tab.id === activeTab);
  const ActiveComponent: React.ComponentType<ReportComponentProps> = activeTabDef?.component || FluxoDeCaixa;
  const activeLocked = !!activeTabDef && isTabLocked(activeTabDef);

  return (
    // id="relatorio-area": a área que a impressão do navegador mostra (index.css, @media print — sem ela a folha saía em branco:
    // a regra esconde o layout inteiro e só mostra esta área; achado pelo Pedro em 13/11/2026)
    <div id="relatorio-area" className="p-3 sm:p-6 space-y-4 sm:space-y-6 print:p-0 print:space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 print:text-lg">Relatórios Financeiros</h1>
          <p className="text-gray-600 mt-1 print:hidden">Análises detalhadas de performance e fluxo.</p>
          {/* na folha impressa, as abas somem: o nome do relatório e o ano no lugar delas */}
          <p className="hidden print:block text-sm font-semibold text-gray-800">{activeTabDef?.label} · {selectedYear}</p>
        </div>

        {/* Item 283.8: os filtros quebram linha no celular */}
        {/* na impressão os filtros somem (num invólucro sem "flex": o index.css força display:flex na impressão) */}
        <div className="print:hidden">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {TABS_COM_PAGO_FILTER.includes(activeTab) && (
            <div
              className="flex rounded-lg overflow-hidden border border-gray-300 text-sm"
              title="Pagos: pela data do pagamento. Pendentes: pelo vencimento. Todos: os dois."
            >
              {(['recebido', 'a_receber', 'todos'] as PagoFilter[]).map(opt => (
                <button
                  key={opt}
                  onClick={() => setPagoFilter(opt)}
                  className={`px-3 py-2 font-medium transition-colors ${pagoFilter === opt ? 'bg-primary-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                >
                  {PAGO_FILTER_LABEL[opt]}
                </button>
              ))}
            </div>
          )}
          {/* "Exportar PDF" (13/11/2026): a folha A4 do Fluxo de Caixa, numa aba nova, com a marca do escritório */}
          {activeTab === 'fluxo-caixa' && (
            <button
              type="button"
              onClick={() => window.open(`/print/fluxo-de-caixa?ano=${selectedYear}`, '_blank', 'noopener')}
              title="Abre a folha do Fluxo de Caixa para imprimir ou salvar em PDF"
              className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:border-primary-300 hover:text-primary-700 shadow-sm"
            >
              <FileDown size={16} /> Exportar PDF
            </button>
          )}
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Calendar size={16} className="text-gray-400 group-hover:text-primary-600 transition-colors" />
            </div>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="pl-10 pr-8 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 hover:border-primary-300 transition-all shadow-sm appearance-none cursor-pointer"
            >
              {years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
            <div className="absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none">
              <Filter size={12} className="text-gray-400" />
            </div>
          </div>
        </div>
        </div>
      </div>

      {lancamentosAutomaticos.issue && (
        <div className="print:hidden"><LoadErrorBanner what={lancamentosAutomaticos.issue} action="gerar" onRetry={lancamentosAutomaticos.retry} /></div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[600px] flex flex-col print:min-h-0 print:border-0 print:shadow-none print:overflow-visible">
        <div className="border-b border-gray-200 overflow-x-auto scrollbar-hide">
          <nav className="flex min-w-max px-4">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setCurrentExportData([]); }}
                className={`
                  relative px-4 py-4 text-sm font-medium whitespace-nowrap transition-all duration-200 border-b-2
                  ${activeTab === tab.id
                    ? 'text-primary-600 border-primary-600 bg-primary-50/50'
                    : 'text-gray-500 border-transparent hover:text-gray-700 hover:bg-gray-50'
                  }
                `}
              >
                {isTabLocked(tab) && <Lock size={12} className="inline mr-1.5 -mt-0.5 text-gray-400" />}
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-3 sm:p-6 flex-1 bg-gray-50/30 print:p-0">
          {/* Item 298 (D8): a regra do seletor, por extenso */}
          {TABS_COM_PAGO_FILTER.includes(activeTab) && !activeLocked && (
            <p className="text-xs text-gray-500 mb-3">
              Mostrando: {pagoFilter === 'recebido' ? 'só os pagos, pela data do pagamento' : pagoFilter === 'a_receber' ? 'só os pendentes, pelo vencimento' : 'pagos (pela data do pagamento) e pendentes (pelo vencimento)'} em {selectedYear}.
            </p>
          )}
          {activeLocked && activeTabDef?.feature ? (
            <UpgradeNotice feature={activeTabDef.feature} variant="block" label={activeTabDef.label} />
          ) : (
            <ActiveComponent key={releitura} year={selectedYear} onDataUpdate={setCurrentExportData} pagoFilter={pagoFilter} />
          )}
        </div>
      </div>
    </div>
  );
};

export default Relatorios;