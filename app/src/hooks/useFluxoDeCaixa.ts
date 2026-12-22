import { useEffect, useMemo, useState } from 'react';
import { useReportData } from './useReportData';
import reportService from '../services/reportService';
import { lancamentoService } from '../services/lancamentoService';
import { configuracaoService } from '../services/configuracaoService';

// ============================================================================
// O Fluxo de Caixa de um ano — a conta única, usada pelo relatório (Financeiro › Relatórios) e pela folha de impressão
// (/print/fluxo-de-caixa, o "Exportar PDF", 13/11/2026). Item 298 (D1): por caixa — só lançamentos pagos, no mês do
// pagamento; nada pago antes da data de início do controle entra; os meses anteriores a ela ficam "antes do início" e fora do
// acumulado; o grupo "Fora da DRE" à parte. Item 271.7 → 298: o caixa inicial = o saldo inicial da configuração + (receitas −
// despesas) com a data de caixa entre a data de início e 31/12 do ano anterior. A leitura que falha vira erro (nunca um caixa
// zerado por cima dos números).
// ============================================================================

export function useFluxoDeCaixa(year: number) {
    const { receitas, despesas, categoriasReceitas, categoriasDespesas, error, refreshData, loading } = useReportData(year);
    const categorias = useMemo(() => [...categoriasReceitas, ...categoriasDespesas], [categoriasReceitas, categoriasDespesas]);

    const [caixaInicial, setCaixaInicial] = useState(0);
    const [dataInicio, setDataInicio] = useState<string | null>(null);
    const [cfgError, setCfgError] = useState<string | null>(null);
    const [cfgCarregado, setCfgCarregado] = useState(false);
    const [cfgTick, setCfgTick] = useState(0);
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            const cfg = await configuracaoService.getConfiguracao();
            if (!cfg.success) { if (!cancelled) setCfgError('a configuração do caixa'); return; }
            const saldoInicial = Number(cfg.data?.saldo_inicial) || 0;
            const inicio = cfg.data?.data_inicio || null;
            const anterior = await lancamentoService.getSaldoPagoPorCaixa(`${year - 1}-12-31`, inicio);
            if (cancelled) return;
            if (!anterior.success || !anterior.data) { setCfgError('o caixa inicial'); return; }
            setCfgError(null);
            setDataInicio(inicio);
            setCaixaInicial(saldoInicial + anterior.data.receitas - anterior.data.despesas);
            setCfgCarregado(true);
        };
        load();
        return () => { cancelled = true; };
    }, [year, cfgTick]);

    const fluxoData = useMemo(
        () => reportService.calcularFluxoCaixa(receitas as any[], despesas as any[], year, caixaInicial, categorias, dataInicio),
        [receitas, despesas, year, caixaInicial, categorias, dataInicio],
    );

    // os totais (os meses "antes do início" ficam fora)
    const totais = useMemo(() => {
        const meses = fluxoData.filter((m) => !m.antesDoInicio);
        const totalReceitas = meses.reduce((sum, mes) => sum + mes.receitas, 0);
        const totalDespesas = meses.reduce((sum, mes) => sum + mes.despesas, 0);
        const totalForaDre = meses.reduce((sum, mes) => sum + mes.foraDre, 0);
        const resultado = totalReceitas - totalDespesas;
        const caixaFinal = fluxoData[fluxoData.length - 1]?.saldoAcumulado ?? caixaInicial;
        return { caixaInicial, totalReceitas, totalDespesas, totalForaDre, resultado, caixaFinal };
    }, [fluxoData, caixaInicial]);

    const temForaDre = useMemo(() => fluxoData.some((m) => m.foraDre !== 0), [fluxoData]);
    const temAntesDoInicio = useMemo(() => fluxoData.some((m) => m.antesDoInicio), [fluxoData]);
    // o gráfico: os meses antes do início sem barras e sem a linha do caixa
    const chartData = useMemo(
        () => fluxoData.map((m) => (m.antesDoInicio ? { ...m, receitas: 0, despesas: 0, saldoAcumulado: null } : m)),
        [fluxoData],
    );

    const retry = async () => { setCfgTick((t) => t + 1); await refreshData(); };
    /** leu tudo (os lançamentos e o caixa inicial) sem erro: a folha de impressão espera por isto antes de imprimir */
    const pronto = !loading && cfgCarregado && !error && !cfgError;

    return { fluxoData, totais, temForaDre, temAntesDoInicio, chartData, dataInicio, error, cfgError, retry, pronto };
}
