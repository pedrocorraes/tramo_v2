import LoadErrorBanner from '../../components/ui/LoadErrorBanner.tsx';
import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Settings,
  X,
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  AlertTriangle
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  ReferenceLine,
  Legend
} from 'recharts';
import {
  getResumoFinanceiro,
  getAlertasEstruturados,
  getGraficoReceitasDespesas,
  getPendenciasResumo,
  getProjecaoFluxoCaixa,
  getTopCategoriasDespesa,
  ResumoFinanceiro,
  AlertasEstruturados,
  GraficoMensal,
  PendenciasResumo,
  ProjecaoFluxoCaixa,
  TopDespesaItem
} from '../../services/financeiroService';
import AlertasPendentes from '../../components/finance/AlertasPendentes';
import { configuracaoService, ConfiguracaoFinanceira } from '../../services/configuracaoService';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { Protect } from '../../components/auth/Protect.tsx';
import ChartTooltip from '../../components/ui/ChartTooltip.tsx';
import { COR_RECEITA, COR_DESPESA, COR_NEUTRA } from '../../utils/financeChartColors.ts';
import { useChartInk } from '../../hooks/useChartInk.ts';
import { useSelectAllOnFocus } from '../../hooks/useSelectAllOnFocus.ts';
import { marginService, MarginMode } from '../../services/marginService';
import Notification, { NotificationType } from '../../components/ui/Notification';
import { formatCurrency, parseCurrency, formatDateBR } from '../../utils/currency';
import { useLancamentosAutomaticos } from '../../hooks/useLancamentosAutomaticos.ts';

const DashboardFinanceiro: React.FC = () => {
  // Item 276.3: a análise de horas (margem) só conta com a função no plano
  const { has: planHas } = usePlan();
  const marginAnalysisEnabled = planHas('time_cost_analysis');
  const chartInk = useChartInk(); // Item 299 (parte 10): a linha do saldo projetado
  const [resumo, setResumo] = useState<ResumoFinanceiro | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
  const [reloadKey, setReloadKey] = useState(0); // Item 274.11: "tentar de novo" refaz a carga
  // 13/11/2026: ao abrir o Painel, os lançamentos automáticos do mês de hoje (a série recorrente cresce também aqui); gerou = relê
  const lancamentosAutomaticos = useLancamentosAutomaticos(() => setReloadKey(k => k + 1));
  const [alertasEstruturados, setAlertasEstruturados] = useState<AlertasEstruturados | null>(null);
  const [grafico, setGrafico] = useState<GraficoMensal[]>([]);
  const [pendencias, setPendencias] = useState<PendenciasResumo | null>(null);
  const [projecao, setProjecao] = useState<{
    projecao: ProjecaoFluxoCaixa[];
    saldoAtual: number;
    saldoMinimo: number;
    dataSaldoMinimo: string;
    vencidos: { entradas: number; saidas: number };
  } | null>(null);
  const [topDespesas, setTopDespesas] = useState<TopDespesaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [configuracao, setConfiguracao] = useState<ConfiguracaoFinanceira | null>(null);
  const [dataInicio, setDataInicio] = useState<string>('');
  const [saldoInicial, setSaldoInicial] = useState<string>('');
  const selecionarSaldo = useSelectAllOnFocus();
  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);

  // Margem de Lucro Esperada (Item 19) — independente do ano/saldo acima
  const [marginMode, setMarginMode] = useState<MarginMode>('geral');
  const [defaultMargin, setDefaultMargin] = useState<string>('');
  const [templateMargins, setTemplateMargins] = useState<{ id: string; name: string; is_system: boolean; value: string; orig: string }[]>([]);
  const [categoryMargins, setCategoryMargins] = useState<{ id: string; name: string; value: string }[]>([]);
  const [categoryMarginsOriginal, setCategoryMarginsOriginal] = useState<{ id: string; name: string; value: string }[]>([]);
  const [loadingMarginConfig, setLoadingMarginConfig] = useState(false);
  // Item 284 (acerto 3b): a janela relê a configuração e a margem ao abrir — se alguma leitura falhar, avisa e não deixa
  // salvar (antes abria com os campos vazios e "Salvar" gravava saldo, data e margem padrão por cima)
  const [configModalLoadFailed, setConfigModalLoadFailed] = useState(false);

  // Item 184 — modal de escolha ao mudar margem de categoria: aplicar aos
  // projetos já existentes dessa categoria, ou só aos criados dali pra frente
  const [pendingCategoryChanges, setPendingCategoryChanges] = useState<{ id: string; name: string; value: number | null }[]>([]);
  const [showApplyChoiceModal, setShowApplyChoiceModal] = useState(false);
  const [isApplyingToExisting, setIsApplyingToExisting] = useState(false);

  useEffect(() => {
    const carregarDados = async () => {
      try {
        const [
          resumoData,
          alertasData,
          graficoData,
          configData,
          pendenciasData,
          projecaoData,
          topDespesasData
        ] = await Promise.all([
          getResumoFinanceiro(),
          getAlertasEstruturados(),
          getGraficoReceitasDespesas(6),
          configuracaoService.getConfiguracao(),
          getPendenciasResumo(),
          getProjecaoFluxoCaixa(30),
          getTopCategoriasDespesa(5)
        ]);

        setResumo(resumoData);
        setAlertasEstruturados(alertasData);
        setGrafico(graficoData);
        setPendencias(pendenciasData);
        setProjecao(projecaoData);
        setTopDespesas(topDespesasData);
        setLoadError(null); // Item 274.11
        if (configData.success && configData.data) {
          setConfiguracao(configData.data);
        }
      } catch (error) {
        console.error('Erro ao carregar dados do dashboard:', error);
        setLoadError('o Dashboard Financeiro'); // Item 274.11
      } finally {
        setLoading(false);
      }
    };

    carregarDados();
  }, [reloadKey]);

  // Item 298 (D1): saldo inicial negativo é válido (o caixa pode começar no vermelho) — antes só o positivo voltava na janela
  const saldoInicialTexto = (cfg: ConfiguracaoFinanceira | null | undefined) =>
    cfg && Number(cfg.saldo_inicial) !== 0 ? formatCurrency(Number(cfg.saldo_inicial)) : '';

  const handleOpenConfigModal = () => {
    if (configuracao) {
      setDataInicio(configuracao.data_inicio || '');
      setSaldoInicial(saldoInicialTexto(configuracao));
    } else {
      setDataInicio('');
      setSaldoInicial('');
    }
    setShowConfigModal(true);
    void loadConfigModal();
  };

  const loadConfigModal = async () => {
    setLoadingMarginConfig(true);
    setConfigModalLoadFailed(false);
    try {
      const [configResult, marginConfigResult, templatesResult, categoriesResult] = await Promise.all([
        configuracaoService.getConfiguracao(),
        marginService.getMarginConfig(),
        marginService.getTemplatesWithMargin(),
        marginService.getRevenueCategoriesWithMargin()
      ]);

      // Item 284 (acerto 3b): saldo, data e modo de margem são gravados juntos no "Salvar" — sem os de verdade, não salva
      if (!configResult.success || !marginConfigResult.success || !marginConfigResult.data) {
        setConfigModalLoadFailed(true);
        return;
      }
      const cfg = configResult.data ?? null;
      setConfiguracao(cfg);
      setDataInicio(cfg?.data_inicio || '');
      setSaldoInicial(saldoInicialTexto(cfg));

      setMarginMode(marginConfigResult.data.margin_mode);
      setDefaultMargin(
        marginConfigResult.data.default_expected_margin != null
          ? String(marginConfigResult.data.default_expected_margin)
          : ''
      );

      if (templatesResult.success && templatesResult.data) {
        setTemplateMargins(templatesResult.data.map(t => ({
          id: t.id,
          name: t.name,
          is_system: t.is_system,
          value: t.expected_margin != null ? String(t.expected_margin) : '',
          orig: t.expected_margin != null ? String(t.expected_margin) : ''
        })));
      }

      if (categoriesResult.success && categoriesResult.data) {
        const mapped = categoriesResult.data.map(c => ({
          id: c.id,
          name: c.name,
          value: c.expected_margin != null ? String(c.expected_margin) : ''
        }));
        setCategoryMargins(mapped);
        setCategoryMarginsOriginal(mapped);
      }
    } catch (error) {
      console.error('Erro ao carregar configuração de margem:', error);
      setConfigModalLoadFailed(true);
    } finally {
      setLoadingMarginConfig(false);
    }
  };

  const handleSaveConfiguracao = async () => {
    if (configModalLoadFailed || loadingMarginConfig) return;
    const dataInicioValue = dataInicio.trim() === '' ? null : dataInicio;
    const saldoTexto = saldoInicial.trim();
    const saldo = saldoTexto === '' ? 0 : parseCurrency(saldoTexto);

    // Item 298: o texto precisa ser um valor em reais (negativo vale: "-R$ 500,00" ou "-500"); antes o parse nunca
    // falhava e "abc" virava 0 em silêncio
    if (saldoTexto !== '' && !isSaldoInicialValido(saldoTexto)) {
      setNotification({
        type: 'error',
        message: 'Saldo inicial inválido.'
      });
      return;
    }

    const parsedDefaultMargin = defaultMargin.trim() === '' ? null : parseFloat(defaultMargin.replace(',', '.'));
    if (marginMode === 'geral' && defaultMargin.trim() !== '' && isNaN(parsedDefaultMargin as number)) {
      setNotification({
        type: 'error',
        message: 'Margem de lucro esperada inválida.'
      });
      return;
    }
    // Item 271.23 (M-2): no modo "geral" a margem padrão é obrigatória (sem ela a aba Horas dos projetos fica sem meta)
    // Item 276.3: sem a análise de horas no plano a seção fica com cadeado — a obrigação não vale
    if (marginAnalysisEnabled && marginMode === 'geral' && defaultMargin.trim() === '') {
      setNotification({
        type: 'error',
        message: 'Informe a margem de lucro padrão (%). No modo "geral" ela é obrigatória — é a meta da aba Horas dos projetos.'
      });
      return;
    }

    setIsSaving(true);
    try {
      const result = await configuracaoService.salvarConfiguracao({
        data_inicio: dataInicioValue,
        saldo_inicial: saldo
      });

      if (!result.success || !result.data) {
        setNotification({
          type: 'error',
          message: result.error || 'Erro ao salvar configuração'
        });
        return;
      }

      setConfiguracao(result.data);

      // Margem de Lucro Esperada — independente do ano/saldo acima
      const marginErrors: string[] = [];

      const marginModeResult = await marginService.saveMarginConfig(
        marginMode,
        marginMode === 'geral' ? parsedDefaultMargin : null
      );
      if (!marginModeResult.success) {
        marginErrors.push(marginModeResult.error || 'Erro ao salvar modo de margem');
      }

      if (marginMode === 'template') {
        for (const t of templateMargins) {
          // o modelo do Tramo (sistema): a margem do escritório para ele, gravada só se mudou (13/11/2026; antes nem tentava)
          if (t.is_system && t.value.trim() === t.orig.trim()) continue;
          const value = t.value.trim() === '' ? null : parseFloat(t.value.replace(',', '.'));
          if (t.value.trim() !== '' && isNaN(value as number)) {
            marginErrors.push(`Margem inválida para o template "${t.name}"`);
            continue;
          }
          const r = await marginService.updateTemplateMargin(t.id, value, t.is_system);
          if (!r.success) marginErrors.push(r.error || `Erro ao salvar margem de "${t.name}"`);
        }
      }

      if (marginMode === 'categoria') {
        for (const c of categoryMargins) {
          const value = c.value.trim() === '' ? null : parseFloat(c.value.replace(',', '.'));
          if (c.value.trim() !== '' && isNaN(value as number)) {
            marginErrors.push(`Margem inválida para a categoria "${c.name}"`);
            continue;
          }
          const r = await marginService.updateCategoryMargin(c.id, value);
          if (!r.success) marginErrors.push(r.error || `Erro ao salvar margem de "${c.name}"`);
        }
      }

      if (marginErrors.length > 0) {
        setNotification({
          type: 'error',
          message: `Ano/saldo salvos, mas houve erro na margem: ${marginErrors[0]}`
        });
        return;
      }

      // Item 184 — se algum valor de margem por categoria mudou de verdade,
      // pergunta se aplica também aos projetos já existentes dessa categoria
      if (marginMode === 'categoria') {
        const parseMargin = (v: string) => v.trim() === '' ? null : parseFloat(v.replace(',', '.'));
        const changed = categoryMargins
          .filter(c => {
            const original = categoryMarginsOriginal.find(o => o.id === c.id);
            return parseMargin(c.value) !== parseMargin(original?.value ?? '');
          })
          .map(c => ({ id: c.id, name: c.name, value: parseMargin(c.value) }));

        if (changed.length > 0) {
          setPendingCategoryChanges(changed);
          setShowApplyChoiceModal(true);
          return;
        }
      }

      setShowConfigModal(false);
      // Item 271.23 (M-2): no modo "categoria", avisa (sem bloquear) as categorias de receita sem margem
      const semMargem = marginMode === 'categoria' ? categoryMargins.filter(c => c.value.trim() === '').map(c => c.name) : [];
      setNotification(semMargem.length > 0
        ? { type: 'warning', message: `Configurações salvas. Sem margem definida: ${semMargem.join(', ')} — os projetos dessas categorias ficam sem meta na aba Horas.` }
        : { type: 'success', message: 'Configurações salvas com sucesso!' });
    } catch (error) {
      console.error('Erro ao salvar configuração:', error);
      setNotification({
        type: 'error',
        message: 'Erro ao salvar configuração'
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Item 184 — escolha do modal: aplica a nova margem também aos projetos
  // já existentes dessa(s) categoria(s) (bulk update, escopado por office_id)
  const handleApplyToExistingProjects = async () => {
    setIsApplyingToExisting(true);
    try {
      let totalAtualizados = 0;
      for (const change of pendingCategoryChanges) {
        const r = await marginService.applyCategoryMarginToExistingProjects(change.id, change.value);
        if (r.success) totalAtualizados += r.count || 0;
      }
      setShowApplyChoiceModal(false);
      setShowConfigModal(false);
      setNotification({
        type: 'success',
        message: `Configurações salvas! Margem atualizada em ${totalAtualizados} projeto(s) existente(s).`
      });
    } finally {
      setIsApplyingToExisting(false);
      setPendingCategoryChanges([]);
    }
  };

  // Item 184 — escolha do modal: mantém projetos existentes com o valor
  // antigo, a mudança vale só para projetos criados a partir de agora
  const handleApplyToNewOnly = () => {
    setShowApplyChoiceModal(false);
    setShowConfigModal(false);
    setPendingCategoryChanges([]);
    setNotification({
      type: 'success',
      message: 'Configurações salvas com sucesso!'
    });
  };

  /** "R$ 1.234,56", "-R$ 500,00", "-500", "1234,5" valem; letras, dois sinais ou nenhum dígito não */
  const isSaldoInicialValido = (texto: string): boolean =>
    /^-?\s*(R\$)?\s*-?\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(texto.trim()) || /^-?\s*(R\$)?\s*-?\d+(,\d{1,2})?$/.test(texto.trim());

  const calcularVariacao = (atual: number, anterior: number): number => {
    if (anterior === 0) return atual > 0 ? 100 : 0;
    return ((atual - anterior) / anterior) * 100;
  };

  const formatarMoeda = (valor: number): string => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(valor);
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Carregando dashboard...</p>
        </div>
      </div>
    );
  }

  const variacaoReceitas = resumo
    ? calcularVariacao(resumo.totalReceitas, resumo.comparativoMesAnterior.receitas)
    : 0;

  const variacaoDespesas = resumo
    ? calcularVariacao(resumo.totalDespesas, resumo.comparativoMesAnterior.despesas)
    : 0;

  return (
    // CORREÇÃO LAYOUT: Adicionado p-6 para margem interna consistente
    <div className="p-6 space-y-6">
      {loadError && <LoadErrorBanner what={loadError} onRetry={() => setReloadKey(k => k + 1)} />}
      {lancamentosAutomaticos.issue && <LoadErrorBanner what={lancamentosAutomaticos.issue} action="gerar" onRetry={lancamentosAutomaticos.retry} />}
      {notification && (
        <Notification
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Financeiro</h1>
          <p className="text-gray-600 mt-1">Visão geral das suas finanças</p>
        </div>
        <button
          onClick={handleOpenConfigModal}
          className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          <Settings size={20} />
          Configuração Inicial
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Receitas do Mês</p>
              <p className="text-2xl font-bold text-green-600 mt-2">
                {formatarMoeda(resumo?.totalReceitas || 0)}
              </p>
            </div>
            <div className="bg-green-100 p-3 rounded-lg">
              <TrendingUp className="text-green-600" size={24} />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm">
            {variacaoReceitas >= 0 ? (
              <TrendingUp size={16} className="text-green-500 mr-1" />
            ) : (
              <TrendingDown size={16} className="text-red-500 mr-1" />
            )}
            <span className={variacaoReceitas >= 0 ? 'text-green-600' : 'text-red-600'}>
              {Math.abs(variacaoReceitas).toFixed(1)}%
            </span>
            <span className="text-gray-500 ml-1">vs mês anterior</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Despesas do Mês</p>
              <p className="text-2xl font-bold text-red-600 mt-2">
                {formatarMoeda(resumo?.totalDespesas || 0)}
              </p>
            </div>
            <div className="bg-red-100 p-3 rounded-lg">
              <TrendingDown className="text-red-600" size={24} />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm">
            {variacaoDespesas >= 0 ? (
              <TrendingUp size={16} className="text-red-500 mr-1" />
            ) : (
              <TrendingDown size={16} className="text-green-500 mr-1" />
            )}
            <span className={variacaoDespesas >= 0 ? 'text-red-600' : 'text-green-600'}>
              {Math.abs(variacaoDespesas).toFixed(1)}%
            </span>
            <span className="text-gray-500 ml-1">vs mês anterior</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Saldo Atual</p>
              <p
                className={`text-2xl font-bold mt-2 ${(resumo?.saldo || 0) >= 0 ? 'text-primary-600' : 'text-red-600'
                  }`}
              >
                {formatarMoeda(resumo?.saldo || 0)}
              </p>
            </div>
            <div className="bg-primary-100 p-3 rounded-lg">
              <Wallet className="text-primary-600" size={24} />
            </div>
          </div>
          <div className="mt-4 text-sm text-gray-500">
            {configuracao?.data_inicio
              ? 'Saldo inicial + o que foi pago de ' + formatDateBR(configuracao.data_inicio) + ' até hoje'
              : 'Saldo acumulado até hoje (sem data de início)'}
          </div>
        </div>
      </div>

      {/* Item 298 (ajuste do Painel): aportes, retiradas, empréstimos e transferências (Fora da DRE) não entram em
          Receitas/Despesas do Mês, no comparativo, no gráfico nem no Top Despesas — só no Saldo Atual e na Projeção */}
      {resumo && resumo.foraDreMes !== 0 && (
        <p className="text-sm text-gray-500 -mt-2">
          Aportes e retiradas do mês: <span className="font-medium text-gray-700">{formatarMoeda(resumo.foraDreMes)}</span>
          <span className="text-gray-400"> — fora da DRE; não contam nas Receitas e Despesas do Mês, só no Saldo Atual.</span>
        </p>
      )}

      {(pendencias?.aReceber || 0) > 0 || (pendencias?.aPagar || 0) > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-6">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">A Receber (Este Mês)</p>
                <p className="text-2xl font-bold text-emerald-600 mt-2">
                  {formatarMoeda(pendencias?.aReceber || 0)}
                </p>
              </div>
              <div className="bg-emerald-100 p-3 rounded-lg">
                <ArrowDownCircle className="text-emerald-600" size={24} />
              </div>
            </div>
            <div className="mt-4 text-sm text-gray-500">
              {pendencias?.qtdAReceber || 0} lançamento(s) pendente(s)
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">A Pagar (Este Mês)</p>
                <p className="text-2xl font-bold text-orange-600 mt-2">
                  {formatarMoeda(pendencias?.aPagar || 0)}
                </p>
              </div>
              <div className="bg-orange-100 p-3 rounded-lg">
                <ArrowUpCircle className="text-orange-600" size={24} />
              </div>
            </div>
            <div className="mt-4 text-sm text-gray-500">
              {pendencias?.qtdAPagar || 0} lançamento(s) pendente(s)
            </div>
          </div>
        </div>
      ) : null}

      {alertasEstruturados && (
        <AlertasPendentes
          despesas={alertasEstruturados.despesas}
          receitas={alertasEstruturados.receitas}
          totalDespesas={alertasEstruturados.totalDespesas}
          totalReceitas={alertasEstruturados.totalReceitas}
          qtdDespesas={alertasEstruturados.qtdDespesas}
          qtdReceitas={alertasEstruturados.qtdReceitas}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Receitas vs Despesas
            </h2>
            <BarChart3 className="text-gray-400" size={20} />
          </div>
          {grafico.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={grafico} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis
                  dataKey="mes"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                  tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  // CORREÇÃO: Tipagem 'any' para evitar conflito com definições estritas do Recharts
                  formatter={(value: any) => formatarMoeda(Number(value))}
                  content={<ChartTooltip />}
                />
                <Legend
                  wrapperStyle={{ paddingTop: '20px' }}
                  formatter={(value) => <span className="text-gray-600 text-sm">{value}</span>}
                />
                {/* Item 299 (parte 10): as cores únicas do Financeiro */}
                <Bar dataKey="receitas" name="Receitas" fill={COR_RECEITA} radius={[4, 4, 0, 0]} />
                <Bar dataKey="despesas" name="Despesas" fill={COR_DESPESA} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[280px] text-gray-500">
              <p>Nenhum dado disponível</p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Projeção de Fluxo de Caixa (30 dias)
            </h2>
            {projecao && projecao.saldoMinimo < 0 && (
              <div className="flex items-center text-red-600 text-sm">
                <AlertTriangle size={16} className="mr-1" />
                Saldo negativo previsto
              </div>
            )}
          </div>
          {projecao && projecao.projecao.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={projecao.projecao} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis
                    dataKey="data"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: '#6b7280' }}
                    tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    // CORREÇÃO: Tipagem 'any' para evitar conflito com definições estritas do Recharts
                    formatter={(value: any) => formatarMoeda(Number(value))}
                    content={<ChartTooltip />}
                  />
                  {/* Item 299 (parte 10): o saldo não é receita nem despesa — tinta neutra (antes azul); a linha do zero, cinza
                      (o "Saldo negativo previsto" continua no aviso vermelho do título) */}
                  <ReferenceLine y={0} stroke={COR_NEUTRA} strokeDasharray="3 3" />
                  <Line
                    type="monotone"
                    dataKey="saldoProjetado"
                    name="Saldo Projetado"
                    stroke={chartInk}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: chartInk }}
                  />
                </LineChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-gray-100">
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wide">Saldo Atual</p>
                  <p className={`text-lg font-semibold ${projecao.saldoAtual >= 0 ? 'text-primary-600' : 'text-red-600'}`}>
                    {formatarMoeda(projecao.saldoAtual)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wide" title="O ponto mais baixo da linha nos 30 dias">Saldo Mínimo Previsto</p>
                  <p className={`text-lg font-semibold ${projecao.saldoMinimo >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {formatarMoeda(projecao.saldoMinimo)}
                  </p>
                </div>
              </div>
              {/* Item 298 (ajuste 6): projeção prudente — a despesa vencida entra hoje; a receita vencida fica fora da linha */}
              {projecao.vencidos.saidas > 0 && (
                <p className="mt-3 text-xs text-gray-500">
                  Hoje inclui o que já venceu e não foi pago: a pagar <span className="font-medium text-gray-700">{formatarMoeda(projecao.vencidos.saidas)}</span>.
                </p>
              )}
              {projecao.vencidos.entradas > 0 && (
                <p className={`${projecao.vencidos.saidas > 0 ? 'mt-1' : 'mt-3'} text-xs text-gray-500`}>
                  A receber vencido: <span className="font-medium text-gray-700">{formatarMoeda(projecao.vencidos.entradas)}</span> — fora da projeção (não dá para contar com ele).
                </p>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-[280px] text-gray-500">
              <p>Nenhum dado disponível</p>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Top Despesas do Mês</h2>
          <TrendingDown className="text-gray-400" size={20} />
        </div>
        {topDespesas.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <BarChart3 size={48} className="mx-auto mb-2 opacity-30" />
            <p>Nenhuma despesa registrada</p>
          </div>
        ) : (
          <div className="space-y-3">
            {topDespesas.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {/* Item 299 (parte 10): despesa sempre no vermelho (antes vermelho, laranja, âmbar e cinza pela posição) */}
                  <div className="w-2 h-2 rounded-full flex-shrink-0 bg-red-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {item.descricao}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {item.categoria_nome}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-gray-900 flex-shrink-0 ml-2">
                  {formatarMoeda(item.valor)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {showConfigModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
                  <Settings size={20} className="text-primary-600" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900">Configuração Inicial</h3>
              </div>
              <button
                onClick={() => setShowConfigModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
                disabled={isSaving}
              >
                <X size={20} />
              </button>
            </div>

            {configModalLoadFailed && (
              <div className="mb-4">
                <LoadErrorBanner what="a configuração atual" onRetry={loadConfigModal} />
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Data de Início dos Lançamentos
                </label>
                <input
                  type="date"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  disabled={isSaving || loadingMarginConfig || configModalLoadFailed}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Qual o saldo inicial do seu caixa?
                </label>
                <input
                  type="text"
                  value={saldoInicial}
                  onChange={(e) => setSaldoInicial(e.target.value)}
                  onFocus={(e) => {
                    selecionarSaldo.onFocus(e); // Item 304: o valor todo selecionado — o que se digita substitui
                    const numericValue = parseCurrency(e.target.value);
                    if (!isNaN(numericValue) && numericValue === 0) {
                      setSaldoInicial('');
                    }
                  }}
                  onMouseUp={selecionarSaldo.onMouseUp}
                  onKeyDown={selecionarSaldo.onKeyDown}
                  onBlur={(e) => {
                    selecionarSaldo.onBlur();
                    const value = e.target.value.trim();
                    if (value === '') {
                      setSaldoInicial('');
                      return;
                    }
                    // Item 298: só formata o que é um valor; o texto inválido fica como digitado e o Salvar avisa
                    if (isSaldoInicialValido(value)) {
                      setSaldoInicial(formatCurrency(parseCurrency(value)));
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="R$ 0,00 (pode ser negativo)"
                  disabled={isSaving || loadingMarginConfig || configModalLoadFailed}
                />
              </div>

              {/* Item 276.3: a margem esperada é da análise de horas (Pro+) — fora do plano, o cadeado */}
              <Protect feature="time_cost_analysis" hintVariant="block" hintLabel="Margem de Lucro Esperada">
              <div className="border-t border-gray-200 pt-4 mt-2">
                <h4 className="text-sm font-semibold text-gray-900 mb-3">Margem de Lucro Esperada</h4>

                <div className="mb-3">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Modo de configuração
                  </label>
                  <select
                    value={marginMode}
                    onChange={(e) => setMarginMode(e.target.value as MarginMode)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    disabled={isSaving || loadingMarginConfig || configModalLoadFailed}
                  >
                    <option value="geral">Geral</option>
                    <option value="template">Por Template</option>
                    <option value="categoria">Por Categoria</option>
                  </select>
                </div>

                {marginMode === 'geral' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Margem esperada (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={defaultMargin}
                      onChange={(e) => setDefaultMargin(e.target.value)}
                      placeholder="Ex: 30"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                      disabled={isSaving || loadingMarginConfig || configModalLoadFailed}
                    />
                  </div>
                )}

                {marginMode === 'template' && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {loadingMarginConfig ? (
                      <p className="text-sm text-gray-400">Carregando templates...</p>
                    ) : templateMargins.length === 0 ? (
                      <p className="text-sm text-gray-400">Nenhum template encontrado.</p>
                    ) : templateMargins.map((t, idx) => (
                      <div key={t.id} className="flex items-center justify-between gap-3">
                        <span className="text-sm text-gray-700 truncate" title={t.is_system ? 'Modelo do Tramo: a margem vale para os projetos do seu escritório' : undefined}>
                          {t.name}{t.is_system ? <span className="text-gray-400"> (modelo do Tramo)</span> : null}
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          value={t.value}
                          onChange={(e) => {
                            const newValue = e.target.value;
                            setTemplateMargins(prev => prev.map((item, i) => i === idx ? { ...item, value: newValue } : item));
                          }}
                          placeholder="%"
                          className="w-24 px-2 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50"
                          disabled={isSaving}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {marginMode === 'categoria' && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {loadingMarginConfig ? (
                      <p className="text-sm text-gray-400">Carregando categorias...</p>
                    ) : categoryMargins.length === 0 ? (
                      <p className="text-sm text-gray-400">Nenhuma categoria de receita encontrada.</p>
                    ) : categoryMargins.map((c, idx) => (
                      <div key={c.id} className="flex items-center justify-between gap-3">
                        <span className="text-sm text-gray-700 truncate">{c.name}</span>
                        <input
                          type="number"
                          step="0.01"
                          value={c.value}
                          onChange={(e) => {
                            const newValue = e.target.value;
                            setCategoryMargins(prev => prev.map((item, i) => i === idx ? { ...item, value: newValue } : item));
                          }}
                          placeholder="%"
                          className="w-24 px-2 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                          disabled={isSaving}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </Protect>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowConfigModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                disabled={isSaving}
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveConfiguracao}
                className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isSaving || loadingMarginConfig || configModalLoadFailed}
              >
                {isSaving ? 'Salvando...' : 'Salvar Configuração'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showApplyChoiceModal && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-gray-900/50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-2">Aplicar nova margem aos projetos existentes?</h3>
            <p className="text-sm text-gray-600 mb-4">
              Você alterou a margem esperada de{' '}
              {pendingCategoryChanges.length === 1 ? 'uma categoria' : `${pendingCategoryChanges.length} categorias`}
              {' '}({pendingCategoryChanges.map(c => c.name).join(', ')}). Essa configuração já vale automaticamente
              para projetos novos. Quer aplicar também aos projetos já existentes nessa(s) categoria(s)?
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={handleApplyToExistingProjects}
                disabled={isApplyingToExisting}
                className="w-full px-4 py-2 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50"
              >
                {isApplyingToExisting ? 'Aplicando...' : 'Aplicar a todos os projetos existentes'}
              </button>
              <button
                onClick={handleApplyToNewOnly}
                disabled={isApplyingToExisting}
                className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Só para novos projetos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardFinanceiro;