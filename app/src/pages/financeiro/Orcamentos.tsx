import LoadErrorBanner from '../../components/ui/LoadErrorBanner.tsx';
import { joinWithE } from '../../utils/plural.ts'; // Item 274.25
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Target, Edit2, Copy, Plus, Clock, Trash2, Edit } from 'lucide-react';
import MonthSelector from '../../components/finance/MonthSelector.tsx';
import ValorInput from '../../components/finance/ValorInput.tsx';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { categoryService, Categoria } from '../../services/categoryService';
import { formatCurrency, formatDateBR } from '../../utils/currency';
import Notification, { NotificationType } from '../../components/ui/Notification';
import { useFinanceContext } from '../../contexts/FinanceContext';
import { metasService, MetaFinanceira } from '../../services/metasService';
import { calcularMetaDoMes, corDoAndamento } from '../../utils/metaDoMes.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { lancamentoPrevistoService, type ProgramacaoResumo } from '../../services/lancamentoPrevistoService';
import ProgramacoesList from '../../components/finance/ProgramacoesList.tsx';
import { situacaoProgramacao } from '../../utils/programacaoSituacao.ts';
import { clientService } from '../../services/clientService';
import { supplierService } from '../../services/supplierService';
import { projectService } from '../../services/projectService';
import LancamentoPrevistoModal from '../../components/finance/LancamentoPrevistoModal';
import { useSociosComNome } from '../../hooks/useSociosComNome.ts';
import EditLancamentoModalWithScope from '../../components/finance/EditLancamentoModalWithScope';
import DeleteLancamentoModal, { type DeleteLancamentoResult } from '../../components/finance/DeleteLancamentoModal';
import { mensagemExclusao } from '../../utils/exclusaoLancamento.ts';
import { Lancamento } from '../../services/lancamentoService';

const MONTHS = [
  'JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN',
  'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'
];

const MONTHS_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

type MainTab = 'receitas' | 'despesas';

// Helper: Get root category for grouping
const getRootCategory = (categoriaId: string, categorias: Categoria[]): Categoria | null => {
  if (!categoriaId) return null;

  let currentCat = categorias.find(c => c.id === categoriaId);
  if (!currentCat) return null;

  while (currentCat?.parent_id) {
    const parent = categorias.find(c => c.id === currentCat!.parent_id);
    if (!parent) break;
    currentCat = parent;
  }

  return currentCat;
};

const Orcamento: React.FC = () => {
  const {
    receitas,
    despesas,
    pagosNoMesDeCaixa,
    selectedYear,
    selectedMonth,
    setSelectedPeriod,
    refreshData
  ,
    loadError,
    loadErrorParts
  } = useFinanceContext();

  const [mainTab, setMainTab] = useState<MainTab>('receitas');

  const [loadIssues, setLoadIssues] = useState<string[]>([]); // Item 274.11: listas que não carregaram
  const [generationIssue, setGenerationIssue] = useState<string | null>(null); // Item 275.3: lançamentos automáticos não gerados
  const noteLoad = (name: string, ok: boolean) => setLoadIssues(prev => ok ? prev.filter(n => n !== name) : (prev.includes(name) ? prev : [...prev, name]));
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [clientes, setClientes] = useState<any[]>([]);
  const [fornecedores, setFornecedores] = useState<any[]>([]);
  const [projetos, setProjetos] = useState<any[]>([]);
  const [meta, setMeta] = useState<MetaFinanceira | null>(null);
  // Item 284 (acerto 3b): a leitura da meta do mês falhou — "Definir/Editar" e "Copiar Mês Anterior" ficam desligados (a
  // janela abriria vazia e salvar trocaria a meta do mês e apagaria as metas por categoria)
  const [metaLoadFailed, setMetaLoadFailed] = useState(false);

  const lancamentosProgramados = useMemo(() => {
    const lancamentos = mainTab === 'receitas' ? receitas : despesas;
    return lancamentos.filter(l => l.orcamento_origem_id);
  }, [mainTab, receitas, despesas]);

  // Item 298 (D5): a conta única da meta do mês (utils/metaDoMes.ts); realizado = só os pagos, pela DATA DO PAGAMENTO
  // no mês (antes era pelo vencimento); com meta por categoria, só os pagos das categorias com meta (R5-21). A mesma
  // conta vale nos cartões de Receitas/Despesas. Ajuste 5: sem meta não há % — o programado é informação própria.
  const tipoAtual: 'receita' | 'despesa' = mainTab === 'receitas' ? 'receita' : 'despesa';
  const metaDoMes = useMemo(() => calcularMetaDoMes({
    tipo: tipoAtual,
    meta,
    lancamentosDoMes: mainTab === 'receitas' ? receitas : despesas,
    pagosNoMes: pagosNoMesDeCaixa,
    categorias,
  }), [tipoAtual, meta, mainTab, receitas, despesas, pagosNoMesDeCaixa, categorias]);
  const subtotalProgramado = metaDoMes.programado;
  const valorRealizadoPago = metaDoMes.realizado;
  const temMeta = metaDoMes.temMeta;
  const progressoCalculado = {
    valor_meta_total: metaDoMes.meta,
    valor_realizado: metaDoMes.realizado,
    percentual_atingido: metaDoMes.percentual,
    saldo: metaDoMes.saldo
  };
  // Item 298 (R5-21): cores pela natureza — receita quer chegar à meta; despesa quer ficar abaixo do limite
  const corAndamento = corDoAndamento(tipoAtual, metaDoMes.percentual, metaDoMes.meta > 0);
  const classeTextoAndamento = corAndamento === 'verde' ? 'text-emerald-700' : corAndamento === 'ambar' ? 'text-amber-700' : corAndamento === 'vermelho' ? 'text-red-700' : 'text-gray-500';
  const classeBarraAndamento = corAndamento === 'verde' ? 'bg-emerald-500' : corAndamento === 'ambar' ? 'bg-amber-500' : corAndamento === 'vermelho' ? 'bg-red-500' : 'bg-gray-300';

  const detalhamentoProgramado = useMemo(() => {
    if (!meta || meta.tipo_meta !== 'por_categoria' || !meta.metas_categorias) return null;
    const lancamentos = mainTab === 'receitas' ? receitas : despesas;
    const programados = lancamentos.filter(l => l.orcamento_origem_id);

    return meta.metas_categorias.map(mc => {
      const lancamentosCategoria = programados.filter(l => {
        const rootCat = getRootCategory(l.categoria_id, categorias);
        return rootCat?.id === mc.categoria_id;
      });
      const valorProgramado = lancamentosCategoria.reduce((sum, l) => sum + Number(l.valor), 0);
      const percentual = mc.valor_meta > 0 ? (valorProgramado / mc.valor_meta) * 100 : 0;
      return {
        categoria_id: mc.categoria_id,
        categoria_nome: mc.categoria?.name || '',
        categoria_cor: mc.categoria?.cor || '#3B82F6',
        valor_meta: mc.valor_meta,
        valor_programado: valorProgramado,
        percentual_atingido: percentual
      };
    });
  }, [meta, mainTab, receitas, despesas, categorias]);

  const detalhamentoRealizado = useMemo(() => {
    if (!meta || meta.tipo_meta !== 'por_categoria' || !meta.metas_categorias) return null;
    // Item 298 (D1): pagos no mês pela data do pagamento
    const pagos = pagosNoMesDeCaixa.filter(l => l.tipo === tipoAtual);

    return meta.metas_categorias.map(mc => {
      const lancamentosCategoria = pagos.filter(l => {
        const rootCat = getRootCategory(l.categoria_id, categorias);
        return rootCat?.id === mc.categoria_id;
      });
      const valorRealizado = lancamentosCategoria.reduce((sum, l) => sum + Number(l.valor), 0);
      const percentual = mc.valor_meta > 0 ? (valorRealizado / mc.valor_meta) * 100 : 0;
      return {
        categoria_id: mc.categoria_id,
        categoria_nome: mc.categoria?.name || '',
        categoria_cor: mc.categoria?.cor || '#3B82F6',
        valor_meta: mc.valor_meta,
        valor_realizado: valorRealizado,
        percentual_atingido: percentual
      };
    });
  }, [meta, tipoAtual, pagosNoMesDeCaixa, categorias]);

  const [showMetaModal, setShowMetaModal] = useState(false);
  // Item 1 (Bloco 56): os sócios, para o aporte nas programações de receita
  const socios = useSociosComNome();
  const [showPrevistoModal, setShowPrevistoModal] = useState(false);

  const [showEditLancamentoModal, setShowEditLancamentoModal] = useState(false);
  const [showDeleteLancamentoModal, setShowDeleteLancamentoModal] = useState(false);
  const [selectedLancamento, setSelectedLancamento] = useState<Lancamento | null>(null);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);
  // Item 299 (D5): a lista "Programações" (ativas e encerradas) do tipo da aba
  const [programacoes, setProgramacoes] = useState<ProgramacaoResumo[]>([]);
  const [programacoesFailed, setProgramacoesFailed] = useState(false);

  const loadProgramacoes = async () => {
    const result = await lancamentoPrevistoService.getProgramacoes(mainTab === 'receitas' ? 'receita' : 'despesa');
    setProgramacoesFailed(!result.success);
    if (result.success) setProgramacoes(result.data || []);
  };

  useEffect(() => {
    loadProgramacoes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainTab]);

  useEffect(() => {
    loadCategorias();
    loadMeta();
    loadClientes();
    loadProjetos();
    generateMissingLancamentos();
  }, [mainTab, selectedYear, selectedMonth]);

  // Fornecedores dependem de categorias já carregadas (pra calcular a
  // sugestão "única categoria link_to_supplier") — efeito separado, disparado
  // quando categorias muda de verdade, mesmo padrão já usado em Receitas.tsx.
  // Item 276.3: sem Fornecedores no plano, o seletor fica sem fornecedores (o nome já gravado continua aparecendo)
  const { has: planHas } = usePlan();
  const suppliersEnabled = planHas('suppliers');
  useEffect(() => {
    if (!suppliersEnabled) { setFornecedores([]); return; }
    // Item 298 (D7): a despesa prevista também tem o campo Fornecedor — a lista vale nas duas abas
    if (categorias.length > 0) {
      loadFornecedores();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainTab, categorias, suppliersEnabled]);

  const loadFornecedores = async () => {
    try {
      const [suppliersResult, lastCategoryResult] = await Promise.all([
        supplierService.getSuppliers(),
        supplierService.getLastCategoryPerSupplier()
      ]);
      noteLoad('os fornecedores', !!(suppliersResult.success && suppliersResult.data));
      if (suppliersResult.success && suppliersResult.data) {
        const lastCategoryMap = lastCategoryResult.success ? (lastCategoryResult.data || {}) : {};
        const supplierCategories = categorias.filter(c => !c.parent_id && c.link_to_supplier);
        const singleSupplierCategoryId = supplierCategories.length === 1 ? supplierCategories[0].id : undefined;

        const mappedFornecedores = suppliersResult.data.map((s: any) => {
          const suggestedCategoryId = lastCategoryMap[s.id] || singleSupplierCategoryId;
          const suggestedCategory = suggestedCategoryId ? categorias.find(c => c.id === suggestedCategoryId) : undefined;
          return { id: s.id, name: s.name, suggestedCategoryId, suggestedCategoryName: suggestedCategory?.name };
        });
        setFornecedores(mappedFornecedores);
      }
    } catch (error) {
      console.error('Error loading suppliers:', error);
      noteLoad('os fornecedores', false);
    }
  };

  const loadCategorias = async () => {
    try {
      const categoriasResult = await categoryService.getCategoriesByType(mainTab === 'receitas' ? 'receita' : 'despesa');
      noteLoad('as categorias', !!(categoriasResult.success && categoriasResult.data));
      if (categoriasResult.success && categoriasResult.data) {
        setCategorias(categoriasResult.data);
      }
    } catch (error) {
      console.error('Error loading categories:', error);
      noteLoad('as categorias', false);
    }
  };

  const loadClientes = async () => {
    try {
      const result = await clientService.getClientsByUser();
      noteLoad('os clientes', !!(result.success && result.data));
      if (result.success && result.data) {
        // Map to match LancamentoPrevistoModal interface (Client with 'name' property)
        const mappedClientes = result.data.map((client: any) => ({
          id: client.id,
          name: client.name || '',
          categoria_padrao_id: client.categoria_padrao_id
        }));
        setClientes(mappedClientes);
      }
    } catch (error) {
      console.error('Error loading clients:', error);
      noteLoad('os clientes', false);
    }
  };

  const loadProjetos = async () => {
    try {
      const result = await projectService.getProjectsByUser();
      noteLoad('os projetos', !!(result.success && result.data));
      if (result.success && result.data) {
        // Map to match LancamentoPrevistoModal interface (Project with 'title' property)
        const mappedProjetos = result.data.map((project: any) => ({
          id: project.id,
          title: project.nome_project || '',
          client_id: project.cliente_id || '',
          category_id: project.categoria_id || ''
        }));
        setProjetos(mappedProjetos);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
      noteLoad('os projetos', false);
    }
  };

  // 13/11/2026: a meta de um mês que chega depois de outra troca de mês não grava (a mesma guarda do FinanceContext)
  const metaSeq = useRef(0);
  const loadMeta = async () => {
    const seq = ++metaSeq.current;
    setLoading(true);
    try {
      const metaResult = await metasService.getMeta(
        selectedYear,
        selectedMonth,
        mainTab === 'receitas' ? 'receita' : 'despesa'
      );
      if (seq !== metaSeq.current) return;

      noteLoad('a meta', !!metaResult.success);
      setMetaLoadFailed(!metaResult.success);
      setMeta(metaResult.success && metaResult.data ? metaResult.data : null);
    } catch (error) {
      console.error('Error loading meta:', error);
      noteLoad('a meta', false);
      setMetaLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  // Item 275.3 (A18): a geração automática do mês avisa na faixa quando algum lançamento previsto não foi gerado
  const generateMissingLancamentos = async () => {
    try {
      const result = await lancamentoPrevistoService.generateLancamentosForMonth(
        selectedYear,
        selectedMonth,
        mainTab === 'receitas' ? 'receita' : 'despesa'
      );
      const failed = result.success ? (result.failedItems || []) : ['todos'];
      setGenerationIssue(failed.length === 0 ? null : failed[0] === 'todos' ? 'os lançamentos automáticos do mês' : `os lançamentos automáticos de ${joinWithE(failed)}`);
    } catch (error) {
      console.error('Error generating missing lancamentos:', error);
      setGenerationIssue('os lançamentos automáticos do mês');
    }
  };

  const handleCopiarMetaMesAnterior = async () => {
    // Item 298 (R5-20): com meta no mês, copiar substitui — pergunta antes
    if (meta) {
      const ok = await systemDialogs.confirm(
        `${MONTHS_FULL[selectedMonth - 1]}/${selectedYear} já tem meta de ${mainTab}. Substituir pela meta do mês anterior?`,
        { title: 'Copiar Mês Anterior', confirmLabel: 'Substituir', danger: true }
      );
      if (!ok) return;
    }
    try {
      const result = await metasService.copiarMetaMesAnterior(
        selectedYear,
        selectedMonth,
        mainTab === 'receitas' ? 'receita' : 'despesa'
      );

      if (result.success) {
        setNotification({
          type: 'success',
          message: 'Meta copiada do mês anterior com sucesso!'
        });
        await loadMeta();
      } else {
        setNotification({
          type: 'error',
          message: result.error || 'Erro ao copiar meta'
        });
      }
    } catch (error) {
      console.error('Error copying meta:', error);
      setNotification({
        type: 'error',
        message: 'Erro ao copiar meta do mês anterior'
      });
    }
  };

  // Item 298 (R5-20): excluir a meta do mês (o serviço existia, ninguém chamava)
  const handleExcluirMeta = async () => {
    if (!meta) return;
    const ok = await systemDialogs.confirm(
      `Excluir a meta de ${mainTab} de ${MONTHS_FULL[selectedMonth - 1]}/${selectedYear}? Os lançamentos não mudam.`,
      { title: 'Excluir meta', confirmLabel: 'Excluir', danger: true }
    );
    if (!ok) return;
    const result = await metasService.deleteMeta(meta.id);
    if (!result.success) {
      setNotification({ type: 'error', message: result.error || 'Não foi possível excluir a meta.' });
      return;
    }
    setNotification({ type: 'success', message: 'Meta excluída.' });
    await loadMeta();
  };

  const handlePrevistoSuccess = async (generationError?: string) => {
    await generateMissingLancamentos();
    await refreshData();
    loadProgramacoes(); // Item 299 (D5)
    await loadCategorias(); // Item 272.26: a despesa e o item criados entram na lista (a próxima confirmação não pergunta de novo)
    // Item 298 (R5-19): a programação foi criada, mas a geração dos lançamentos falhou — a tela avisa (antes ficava em silêncio)
    setNotification(generationError
      ? { type: 'warning', message: `Lançamento previsto criado, mas os lançamentos dos meses não foram gerados (${generationError}). Abra o mês para tentar de novo.` }
      : { type: 'success', message: 'Lançamento previsto criado com sucesso!' });
  };

  const handleEditLancamento = (lancamento: any) => {
    setSelectedLancamento(lancamento);
    setShowEditLancamentoModal(true);
  };

  const handleDeleteLancamento = (lancamento: any) => {
    setSelectedLancamento(lancamento);
    setShowDeleteLancamentoModal(true);
  };

  const handleEditLancamentoSuccess = async () => {
    await refreshData();
    loadProgramacoes(); // Item 299 (D5)
    setNotification({
      type: 'success',
      message: 'Lançamento atualizado com sucesso!'
    });
  };

  const handleDeleteLancamentoSuccess = async (result: DeleteLancamentoResult) => {
    await refreshData();
    loadProgramacoes(); // Item 299 (D5)
    setNotification({
      type: result.mode !== 'current' && result.deletedCount === 0 ? 'warning' : 'success',
      message: mensagemExclusao(result, mainTab === 'receitas' ? 'receita' : 'despesa')
    });
  };

  // Item 299 (D5, resposta 9): com lançamento pago/recebido a programação não sai — fica encerrada (para de gerar, os
  // pendentes saem com os anexos, os pagos continuam ligados a ela); sem nenhum pago, sai de vez
  const handleExcluirProgramacao = async (p: ProgramacaoResumo) => {
    const receita = mainTab === 'receitas';
    const pagoWord = (n: number) => (receita ? (n === 1 ? 'recebido' : 'recebidos') : n === 1 ? 'pago' : 'pagos');
    const pendentesTxt = p.pendentes === 1 ? '1 lançamento pendente' : `${p.pendentes} lançamentos pendentes`;
    // Item 301 (parte 2): pela situação — a parcelada fica com ativo = false logo depois de gerar as parcelas
    const situacao = situacaoProgramacao(p);
    if (p.pagos > 0 && situacao !== 'em_andamento' && p.pendentes === 0) {
      await systemDialogs.alert(
        `A programação "${p.item}" já está ${situacao === 'concluida' ? 'concluída' : 'encerrada'} e só tem lançamentos ${pagoWord(2)} (${p.pagos}). Ela fica, para os lançamentos continuarem ligados a ela.`,
        { title: situacao === 'concluida' ? 'Programação concluída' : 'Programação encerrada' }
      );
      return;
    }
    const ok = p.pagos > 0
      ? await systemDialogs.confirm(
        `A programação "${p.item}" tem ${p.pagos} ${p.pagos === 1 ? 'lançamento' : 'lançamentos'} ${pagoWord(p.pagos)} — ${p.pagos === 1 ? 'ele fica' : 'eles ficam'} no Financeiro, ${p.pagos === 1 ? 'ligado' : 'ligados'} a ela. Por isso ela não é apagada: fica encerrada (para de gerar)${p.pendentes > 0 ? ` e ${p.pendentes === 1 ? 'sai 1 lançamento pendente' : `saem ${p.pendentes} lançamentos pendentes`}, com os anexos` : ''}.

Encerrar a programação?`,
        { title: 'Excluir programação', confirmLabel: 'Encerrar', danger: true }
      )
      : await systemDialogs.confirm(
        `Excluir de vez a programação "${p.item}"? ${p.pendentes > 0 ? `${p.pendentes === 1 ? 'Sai' : 'Saem'} também ${p.pendentes === 1 ? 'o' : 'os'} ${pendentesTxt} dela, com os anexos (nenhum foi ${pagoWord(1)}).` : 'Ela não tem lançamentos.'} Não dá para desfazer.`,
        { title: 'Excluir programação', confirmLabel: 'Excluir', danger: true }
      );
    if (!ok) return;
    const result = await lancamentoPrevistoService.excluirProgramacao(p.id);
    await refreshData();
    await loadProgramacoes();
    if (!result.success) {
      setNotification({ type: 'error', message: result.error || 'Não foi possível excluir a programação.' });
      return;
    }
    const saiu = result.pendentesApagados ? ` ${result.pendentesApagados === 1 ? 'Saiu 1 lançamento pendente' : `Saíram ${result.pendentesApagados} lançamentos pendentes`}.` : '';
    setNotification({
      type: 'success',
      message: result.resultado === 'encerrada'
        ? `Programação "${p.item}" encerrada: ${result.pagosMantidos} ${pagoWord(result.pagosMantidos || 0)} ${result.pagosMantidos === 1 ? 'ficou' : 'ficaram'}.${saiu}`
        : `Programação "${p.item}" excluída.${saiu}`,
    });
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      {(loadError || loadIssues.length > 0) && (
        <LoadErrorBanner what={joinWithE([...loadErrorParts, ...loadIssues])} onRetry={() => { refreshData(); loadCategorias(); loadClientes(); loadProjetos(); loadMeta(); if (mainTab === 'receitas') loadFornecedores(); }} />
      )}
      {/* Item 298 (R5-19): a geração dos lançamentos automáticos é "gerar", não "carregar" */}
      {generationIssue && <LoadErrorBanner what={generationIssue} action="gerar" onRetry={generateMissingLancamentos} />}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Orçamentos e Metas</h1>
        <p className="text-gray-600 mt-1">Gerencie lançamentos previstos e defina metas financeiras</p>
      </div>

      <div className="flex items-center justify-between border-b border-gray-200">
        <div className="flex gap-4">
          <button
            onClick={() => setMainTab('receitas')}
            className={`px-6 py-3 font-medium border-b-2 transition-colors ${mainTab === 'receitas'
              ? 'border-green-500 text-green-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
          >
            Receitas
          </button>
          <button
            onClick={() => setMainTab('despesas')}
            className={`px-6 py-3 font-medium border-b-2 transition-colors ${mainTab === 'despesas'
              ? 'border-red-500 text-red-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
          >
            Despesas
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="flex items-center justify-between px-3 sm:px-6 py-3 border-b border-gray-200">
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium text-gray-700">Ano:</span>
            <input
              type="number"
              value={selectedYear}
              onChange={(e) => setSelectedPeriod(Number(e.target.value), selectedMonth)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 w-24"
            />
          </div>
          <button
            onClick={() => {
              const now = new Date();
              setSelectedPeriod(now.getFullYear(), now.getMonth() + 1);
            }}
            className="px-3 py-1.5 text-sm text-primary-600 hover:text-primary-700 font-medium"
          >
            Mês Atual
          </button>
        </div>
        {/* Item 283.9: no celular, o seletor de mês (as 12 colunas ficavam com as letras sobrepostas) */}
        <MonthSelector year={selectedYear} month={selectedMonth} onChange={setSelectedPeriod} tone="primary" className="sm:hidden" />
        <div className="hidden sm:grid grid-cols-12 gap-0">
          {MONTHS.map((month, idx) => (
            <button
              key={idx}
              onClick={() => setSelectedPeriod(selectedYear, idx + 1)}
              className={`py-3 text-sm font-medium border-b-2 transition-colors ${selectedMonth === idx + 1
                ? 'border-primary-500 bg-primary-50 text-primary-700'
                : 'border-transparent text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
            >
              {month}
            </button>
          ))}
        </div>
      </div>

      {/* Seção de Lançamentos Previstos — Item 283.10: no celular o título e o botão um embaixo do outro */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-0 mb-4 sm:mb-6">
          <div className="flex items-center gap-3">
            <Clock size={24} className={mainTab === 'receitas' ? 'text-green-600' : 'text-red-600'} />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Lançamentos Programados
              </h2>
              <p className="text-sm text-gray-600">
                Gerencie {mainTab} recorrentes e parceladas
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowPrevistoModal(true)}
            className={`flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-white font-medium ${mainTab === 'receitas' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
              }`}
          >
            <Plus size={16} />
            Novo Lançamento Previsto
          </button>
        </div>

        {(mainTab === 'receitas' ? receitas : despesas).filter(l => l.orcamento_origem_id).length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full bg-white rounded-lg overflow-hidden border border-gray-200">
              <thead>
                <tr className="bg-gray-100">
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Data</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Descrição</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Categoria</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Valor</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {(mainTab === 'receitas' ? receitas : despesas)
                  .filter(lancamento => lancamento.orcamento_origem_id)
                  .map((lancamento) => (
                    <tr key={lancamento.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {formatDateBR(lancamento.data_transacao)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-gray-900">{lancamento.descricao}</span>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-primary-100 text-primary-700">
                            <Clock className="w-3 h-3 mr-1" />
                            Auto
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {(() => {
                          const rootCat = getRootCategory(lancamento.categoria_id, categorias);
                          return (
                            <span
                              className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium"
                              style={{
                                backgroundColor: rootCat ? `${rootCat.cor}20` : '#f3f4f620',
                                color: rootCat ? rootCat.cor : '#6b7280'
                              }}
                            >
                              {rootCat ? rootCat.name : 'Sem categoria'}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                        {formatCurrency(lancamento.valor)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${lancamento.pago
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-yellow-100 text-yellow-800'
                          }`}>
                          {lancamento.pago ? 'Pago' : 'Pendente'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleEditLancamento(lancamento)}
                            className="p-1.5 text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                            title="Editar"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() => handleDeleteLancamento(lancamento)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Excluir"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12 bg-gray-50 rounded-lg">
            <Clock size={48} className="mx-auto mb-3 text-gray-300" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Nenhum lançamento programado</h3>
            <p className="text-gray-600 mb-4">
              Crie lançamentos recorrentes ou parcelados para gerá-los automaticamente todos os meses.
            </p>
            <button
              onClick={() => setShowPrevistoModal(true)}
              className={`inline-flex items-center gap-2 px-6 py-3 rounded-lg text-white font-medium ${mainTab === 'receitas' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                }`}
            >
              <Plus size={20} />
              Criar Primeiro Lançamento
            </button>
          </div>
        )}
      </div>

      {/* Item 299 (D5) */}
      <ProgramacoesList
        tipo={mainTab === 'receitas' ? 'receita' : 'despesa'}
        programacoes={programacoes}
        categorias={categorias}
        loadFailed={programacoesFailed}
        onExcluir={handleExcluirProgramacao}
      />

      {/* Seção de Metas (Mantida igual ao código original, apenas reinserida para garantir completude) */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
        {/* Item 283.10: no celular o título em cima e os botões embaixo, na largura toda — antes saíam do cartão */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-0 mb-4 sm:mb-6">
          <div className="flex items-center gap-3">
            <Target size={24} className={mainTab === 'receitas' ? 'text-green-600' : 'text-red-600'} />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Meta de {mainTab === 'receitas' ? 'Receitas' : 'Despesas'} - {MONTHS_FULL[selectedMonth - 1]}/{selectedYear}
              </h2>
              <p className="text-sm text-gray-600">
                Defina uma meta geral ou detalhada por categoria
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              onClick={handleCopiarMetaMesAnterior}
              disabled={metaLoadFailed}
              title={metaLoadFailed ? 'A meta deste mês não carregou — use "Tentar de novo" no aviso acima' : undefined}
              className="flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Copy size={16} />
              Copiar Mês Anterior
            </button>
            <button
              onClick={() => setShowMetaModal(true)}
              disabled={metaLoadFailed}
              title={metaLoadFailed ? 'A meta deste mês não carregou — use "Tentar de novo" no aviso acima' : undefined}
              className={`disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-white font-medium ${mainTab === 'receitas' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                }`}
            >
              <Edit2 size={16} />
              {meta ? 'Editar Meta' : 'Definir Meta'}
            </button>
            {meta && (
              <button
                onClick={handleExcluirMeta}
                className="flex items-center justify-center gap-2 px-4 py-2 border border-red-200 rounded-lg hover:bg-red-50 text-red-700 font-medium"
                title="Excluir a meta deste mês"
              >
                <Trash2 size={16} />
                Excluir meta
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
            <p className="text-gray-600 mt-4">Carregando meta...</p>
          </div>
        ) : temMeta ? (
          <div className="space-y-6">
            {/* Item 283.10: com 5 por linha (1280+) o valor em text-2xl passava da caixa a 1280 — o R$ não quebra linha; o número acompanha a tela */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              <div className="bg-gradient-to-br from-primary-50 to-primary-100 rounded-lg p-4">
                <div className="text-sm text-primary-700 mb-1 font-medium">Meta Definida</div>
                <div className={`text-2xl xl:text-[clamp(1.25rem,1.5vw,1.5rem)] font-bold ${mainTab === 'receitas' ? 'text-green-700' : 'text-red-700'}`}>
                  {formatCurrency(progressoCalculado.valor_meta_total)}
                </div>
                <p className="text-xs text-primary-600 mt-1">
                  {meta?.tipo_meta === 'geral' ? 'Meta geral' : 'Por categoria'}
                </p>
              </div>
              {/* Cards de KPIs (Mantidos) */}
              <div className="bg-gradient-to-br from-primary-50 to-primary-100 rounded-lg p-4">
                <div className="text-sm text-primary-700 mb-1 font-medium">Programado</div>
                <div className="text-2xl xl:text-[clamp(1.25rem,1.5vw,1.5rem)] font-bold text-primary-700">
                  {formatCurrency(subtotalProgramado)}
                </div>
                <p className="text-xs text-primary-600 mt-1">
                  {lancamentosProgramados.length} lançamento{lancamentosProgramados.length !== 1 ? 's' : ''} previsto{lancamentosProgramados.length !== 1 ? 's' : ''} — informação própria, não é meta
                </p>
              </div>
              <div className={`bg-gradient-to-br rounded-lg p-4 ${mainTab === 'receitas' ? 'from-emerald-50 to-emerald-100' : 'from-rose-50 to-rose-100'
                }`}>
                <div className={`text-sm mb-1 font-medium ${mainTab === 'receitas' ? 'text-emerald-700' : 'text-rose-700'}`}>
                  Realizado
                </div>
                <div className={`text-2xl xl:text-[clamp(1.25rem,1.5vw,1.5rem)] font-bold ${mainTab === 'receitas' ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {formatCurrency(valorRealizadoPago)}
                </div>
                <p className={`text-xs mt-1 ${mainTab === 'receitas' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {meta?.tipo_meta === 'por_categoria' ? 'Pagos no mês, só das categorias com meta' : 'Pagos no mês (pela data do pagamento)'}
                </p>
              </div>
              <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-lg p-4">
                <div className="text-sm text-amber-700 mb-1 font-medium">% Atingido</div>
                <div className={`text-2xl xl:text-[clamp(1.25rem,1.5vw,1.5rem)] font-bold ${classeTextoAndamento}`}>
                  {progressoCalculado.percentual_atingido.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                </div>
                {mainTab === 'despesas' && metaDoMes.meta > 0 && (
                  <p className="text-xs text-amber-700 mt-1">{corAndamento === 'vermelho' ? 'Passou do limite' : corAndamento === 'ambar' ? 'Perto do limite' : 'Dentro do limite'}</p>
                )}
              </div>
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-lg p-4">
                <div className="text-sm text-gray-700 mb-1 font-medium">Saldo</div>
                <div className={`text-2xl xl:text-[clamp(1.25rem,1.5vw,1.5rem)] font-bold ${progressoCalculado.saldo >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}>
                  {formatCurrency(Math.abs(progressoCalculado.saldo))}
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  {progressoCalculado.saldo >= 0
                    ? (mainTab === 'receitas' ? 'Acima da meta' : 'Abaixo do limite')
                    : (mainTab === 'receitas' ? 'Falta atingir' : 'Acima do limite')
                  }
                </p>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-700">Progresso Geral</span>
                <span className="text-sm font-bold text-gray-900">
                  {progressoCalculado.percentual_atingido.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-4 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${classeBarraAndamento}`}
                  style={{ width: `${Math.min(progressoCalculado.percentual_atingido, 100)}%` }}
                ></div>
              </div>
            </div>

            {meta && meta.tipo_meta === 'por_categoria' && detalhamentoProgramado && detalhamentoProgramado.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Detalhamento Programado */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-3 h-3 rounded-full bg-primary-500"></div>
                    <h3 className="text-md font-semibold text-gray-900">Cobertura do Programado</h3>
                  </div>
                  <p className="text-xs text-gray-500 mb-3">Lançamentos programados vs meta definida</p>
                  <div className="space-y-3">
                    {detalhamentoProgramado.map((cat) => (
                      <div key={cat.categoria_id} className="bg-white border border-gray-200 rounded-lg p-4">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: cat.categoria_cor }}
                            ></div>
                            <span className="font-medium text-gray-900">{cat.categoria_nome}</span>
                          </div>
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-1 text-sm">
                            <span className="text-gray-600">
                              Meta: <strong>{formatCurrency(cat.valor_meta)}</strong>
                            </span>
                            <span className="text-primary-700">
                              Prog: <strong>{formatCurrency(cat.valor_programado)}</strong>
                            </span>
                            <span className={`font-bold ${cat.percentual_atingido >= 100 ? 'text-primary-600' : 'text-gray-500'
                              }`}>
                              {cat.percentual_atingido.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                            </span>
                          </div>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${cat.percentual_atingido >= 100 ? 'bg-primary-500' : 'bg-primary-300'
                              }`}
                            style={{ width: `${Math.min(cat.percentual_atingido, 100)}%` }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Detalhamento Realizado */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={`w-3 h-3 rounded-full ${mainTab === 'receitas' ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
                    <h3 className="text-md font-semibold text-gray-900">Progresso Realizado</h3>
                  </div>
                  <p className="text-xs text-gray-500 mb-3">Lançamentos pagos vs meta definida</p>
                  <div className="space-y-3">
                    {detalhamentoRealizado && detalhamentoRealizado.map((cat) => (
                      <div key={cat.categoria_id} className="bg-white border border-gray-200 rounded-lg p-4">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: cat.categoria_cor }}
                            ></div>
                            <span className="font-medium text-gray-900">{cat.categoria_nome}</span>
                          </div>
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-1 text-sm">
                            <span className="text-gray-600">
                              Meta: <strong>{formatCurrency(cat.valor_meta)}</strong>
                            </span>
                            <span className={mainTab === 'receitas' ? 'text-emerald-700' : 'text-rose-700'}>
                              Real: <strong>{formatCurrency(cat.valor_realizado)}</strong>
                            </span>
                            <span className={`font-bold ${cat.percentual_atingido >= 100 ? 'text-emerald-600' : 'text-amber-600'
                              }`}>
                              {cat.percentual_atingido.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                            </span>
                          </div>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${cat.percentual_atingido >= 100
                              ? 'bg-emerald-500'
                              : mainTab === 'receitas' ? 'bg-amber-500' : 'bg-rose-400'
                              }`}
                            style={{ width: `${Math.min(cat.percentual_atingido, 100)}%` }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-12">
            <Target size={64} className="mx-auto mb-4 text-gray-300" />
            {/* Item 298 (ajuste 5): sem meta não há %; o programado do mês fica como informação própria, nunca como meta */}
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Sem meta neste mês</h3>
            <p className="text-gray-600 mb-2">
              Defina a meta de {mainTab} de {MONTHS_FULL[selectedMonth - 1]} para acompanhar o realizado (pagos pela data do pagamento).
            </p>
            {subtotalProgramado > 0 && (
              <p className="text-sm text-gray-500 mb-4">
                Programado neste mês: {formatCurrency(subtotalProgramado)} ({lancamentosProgramados.length} {lancamentosProgramados.length === 1 ? 'lançamento previsto' : 'lançamentos previstos'}) — informação própria, não é meta.
              </p>
            )}
            <button
              onClick={() => setShowMetaModal(true)}
              disabled={metaLoadFailed}
              title={metaLoadFailed ? 'A meta deste mês não carregou — use "Tentar de novo" no aviso acima' : undefined}
              className={`disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 px-6 py-3 rounded-lg text-white font-medium ${mainTab === 'receitas' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                }`}
            >
              <Target size={20} />
              Definir meta
            </button>
          </div>
        )}
      </div>

      {showMetaModal && (
        <MetaModal
          meta={meta}
          categorias={categorias}
          mainTab={mainTab}
          ano={selectedYear}
          mes={selectedMonth}
          onClose={() => setShowMetaModal(false)}
          onSave={async () => {
            setShowMetaModal(false);
            await loadMeta();
            setNotification({
              type: 'success',
              message: 'Meta salva com sucesso!'
            });
          }}
        />
      )}

      {showPrevistoModal && (
        <LancamentoPrevistoModal
          isOpen={showPrevistoModal}
          onClose={() => setShowPrevistoModal(false)}
          tipo={mainTab === 'receitas' ? 'receita' : 'despesa'}
          categorias={categorias}
          clientes={clientes}
          fornecedores={fornecedores}
          suppliersEnabled={suppliersEnabled}
          projetos={projetos}
          socios={socios}
          onSuccess={handlePrevistoSuccess}
          initialYear={selectedYear}
          initialMonth={selectedMonth}
        />
      )}

      {showEditLancamentoModal && selectedLancamento && (
        <EditLancamentoModalWithScope
          isOpen={showEditLancamentoModal}
          onClose={() => {
            setShowEditLancamentoModal(false);
            setSelectedLancamento(null);
          }}
          lancamento={selectedLancamento}
          categorias={categorias}
          clientes={clientes}
          fornecedores={fornecedores}
          projetos={projetos}
          onSuccess={handleEditLancamentoSuccess}
        />
      )}

      {showDeleteLancamentoModal && selectedLancamento && (
        <DeleteLancamentoModal
          isOpen={showDeleteLancamentoModal}
          onClose={() => {
            setShowDeleteLancamentoModal(false);
            setSelectedLancamento(null);
          }}
          lancamento={selectedLancamento}
          onSuccess={handleDeleteLancamentoSuccess}
        />
      )}

      {notification && (
        <Notification
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}
    </div>
  );
};

interface MetaModalProps {
  meta: MetaFinanceira | null;
  categorias: Categoria[];
  mainTab: MainTab;
  ano: number;
  mes: number;
  onClose: () => void;
  onSave: () => void;
}

const MetaModal: React.FC<MetaModalProps> = ({ meta, categorias, mainTab, ano, mes, onClose, onSave }) => {
  const [tipoMeta, setTipoMeta] = useState<'geral' | 'por_categoria'>(meta?.tipo_meta || 'geral');
  const [valorGeral, setValorGeral] = useState(meta?.valor_meta_geral?.toString() || '');
  const [metasCategorias, setMetasCategorias] = useState<{ [key: string]: string }>(() => {
    if (!meta || !meta.metas_categorias) return {};
    const initial: { [key: string]: string } = {};
    meta.metas_categorias.forEach(mc => {
      initial[mc.categoria_id] = mc.valor_meta.toString();
    });
    return initial;
  });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const params: any = {
      ano,
      mes,
      tipo: mainTab === 'receitas' ? 'receita' : 'despesa',
      tipo_meta: tipoMeta
    };

    if (tipoMeta === 'geral') {
      params.valor_meta_geral = parseFloat(valorGeral) || 0;
    } else {
      params.metas_categorias = Object.entries(metasCategorias)
        .filter(([_, valor]) => valor && parseFloat(valor) > 0)
        .map(([categoria_id, valor]) => ({
          categoria_id,
          valor_meta: parseFloat(valor)
        }));
    }

    setSalvando(true);
    setErro(null);
    const result = await metasService.createOrUpdateMeta(params);
    setSalvando(false);

    if (result.success) {
      onSave();
    } else {
      // Item 298 (R5-20): o erro aparece e a janela fica aberta (antes fechava em silêncio)
      setErro(result.error || 'Não foi possível salvar a meta. Tente de novo.');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
          <h2 className="text-xl font-bold text-gray-900">
            {meta ? 'Editar' : 'Definir'} Meta de {mainTab === 'receitas' ? 'Receitas' : 'Despesas'}
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            {MONTHS_FULL[mes - 1]}/{ano}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {erro && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {erro}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Tipo de Meta
            </label>
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setTipoMeta('geral')}
                className={`p-4 border-2 rounded-lg text-left transition-all ${tipoMeta === 'geral'
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 hover:border-gray-300'
                  }`}
              >
                <div className="font-semibold text-gray-900">Meta Geral</div>
                <div className="text-sm text-gray-600 mt-1">
                  Um valor único para o mês todo
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTipoMeta('por_categoria')}
                className={`p-4 border-2 rounded-lg text-left transition-all ${tipoMeta === 'por_categoria'
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 hover:border-gray-300'
                  }`}
              >
                <div className="font-semibold text-gray-900">Por Categoria</div>
                <div className="text-sm text-gray-600 mt-1">
                  Valores específicos por categoria
                </div>
              </button>
            </div>
          </div>

          {tipoMeta === 'geral' ? (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Valor da Meta *
              </label>
              {/* Item 304 (R6-4): o campo de valor do Financeiro — "1.234,56", "42000" e "1,5" do jeito brasileiro (antes
                  type="number": "1.234,56" virava 1,23 e a roda do mouse mudava o valor). O estado segue em texto "1234.56". */}
              <ValorInput
                required
                value={valorGeral.trim() === '' ? undefined : Number(valorGeral)}
                onChange={(n) => setValorGeral(n === undefined ? '' : String(n))}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-lg"
                placeholder="0,00"
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Valores por Categoria
              </label>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {categorias.filter(c => !c.parent_id).map((categoria) => (
                  <div key={categoria.id} className="flex items-center gap-3 bg-gray-50 p-3 rounded-lg">
                    <div
                      className="w-4 h-4 rounded-full flex-shrink-0"
                      style={{ backgroundColor: categoria.cor }}
                    ></div>
                    <div className="flex-1 font-medium text-gray-900">{categoria.name}</div>
                    {/* Item 304 (R6-4): o mesmo campo de valor do Financeiro */}
                    <ValorInput
                      value={metasCategorias[categoria.id] ? Number(metasCategorias[categoria.id]) : undefined}
                      onChange={(n) => setMetasCategorias((prev) => ({
                        ...prev,
                        [categoria.id]: n === undefined ? '' : String(n)
                      }))}
                      className="w-40 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="0,00"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className={`px-6 py-2 text-white rounded-lg font-medium disabled:opacity-60 ${mainTab === 'receitas' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                }`}
            >
              {salvando ? 'Salvando…' : 'Salvar Meta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Orcamento;