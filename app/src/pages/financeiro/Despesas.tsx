import LoadErrorBanner from '../../components/ui/LoadErrorBanner.tsx';
import SemMetaNoMes from '../../components/finance/SemMetaNoMes.tsx';
import { joinWithE } from '../../utils/plural.ts'; // Item 274.25
import { fornecedorDaCategoria, despesaDoFornecedor, raizesDoFornecedor, despesaFornecedorPrevista } from '../../utils/despesaFornecedor.ts';
import React, { forwardRef, useEffect, useImperativeHandle, useState, useRef } from 'react';
import FloatingLayer from '../../components/ui/FloatingLayer.tsx';
import PageLink from '../../components/ui/PageLink.tsx';
import { Trash2, Loader2, Clock, ChevronDown, X, Truck, UserPlus } from 'lucide-react';
import NovoFornecedorModal from '../../components/finance/NovoFornecedorModal.tsx';
import { quoteSectorService } from '../../services/quoteSectorService.ts';
import { Protect } from '../../components/auth/Protect.tsx';
import MonthSelector from '../../components/finance/MonthSelector.tsx';
import { Categoria, categoryService } from '../../services/categoryService';
import { formatCurrency, formatDateBR } from '../../utils/currency';
import Notification, { NotificationType } from '../../components/ui/Notification';
import { useFinanceContext } from '../../contexts/FinanceContext';
import { Lancamento, editableLancamentoFields } from '../../services/lancamentoService.ts';
import { CLASSIFICATION_LOCKED_HINT, STORED_CATEGORY_GONE_HINT } from '../../utils/financeCategories.ts';
import { useNewSubcategoryConfirm, type DespesaNamesConfirm } from '../../hooks/useNewSubcategoryConfirm.tsx';
import { newRowsBatchNotice } from '../../utils/newRowsBatch.ts';
import QuickCategoryPicker from '../../components/finance/QuickCategoryPicker.tsx';
import { usePaymentDateChoice } from '../../hooks/usePaymentDateChoice.tsx';
import { notAfterToday, todayISO, type PaymentDateSource } from '../../utils/paymentDate.ts';
import AnexosManager from '../../components/finance/AnexosManager';
import { lancamentoPrevistoService } from '../../services/lancamentoPrevistoService';
import DeleteLancamentoModal, { type DeleteLancamentoResult } from '../../components/finance/DeleteLancamentoModal';
import { mensagemExclusao } from '../../utils/exclusaoLancamento.ts';
import ValorInput from '../../components/finance/ValorInput.tsx';
import { pagoEmOutroMes, dataDeCaixa } from '../../utils/dataDeCaixa.ts';
import { dayMonthBR } from '../../utils/paymentDate.ts';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { supplierService } from '../../services/supplierService';
import { clientService } from '../../services/clientService';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { projectService } from '../../services/projectService';

const MONTHS = [
  'JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN',
  'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'
];

const MINIMUM_EMPTY_ROWS = 5;
// Item 278.3-b: as linhas novas têm ids fixos (a tela fala com cada uma pela "alça" e as grava de cima para baixo)
const emptyRowIds = Array.from({ length: MINIMUM_EMPTY_ROWS }, (_, index) => `empty-${index}`);

// Interface compatível com Omit
interface Despesa extends Omit<Lancamento, 'cliente' | 'projeto'> {
  cliente?: { nome_completo: string; id: string; email?: string };
  projeto?: { nome_project: string; id: string; cliente_id?: string };
  projeto_avulso?: string | null;
}

interface DespesaCreate {
  data: string;
  despesa: string;
  item?: string;
  /** Item 298 (D7): fornecedor do cadastro (id) ou o nome digitado (confirma antes de criar) */
  fornecedor_id?: string;
  fornecedor_nome?: string;
  categoria_id: string;
  valor: number;
  pago: boolean;
  observacao?: string | null;
  projeto_id?: string;
  projeto_avulso?: string | null;
}

interface Project {
  id: string;
  nome_project: string;
  client_id?: string;
}

// Helper Functions
const getCategoryById = (categoriaId: string | undefined, allCategories: Categoria[]): Categoria | undefined => {
  if (!categoriaId) return undefined;
  return allCategories.find(c => c.id === categoriaId);
};

const getRootCategoryById = (categoriaId: string | undefined, allCategories: Categoria[]): Categoria | undefined => {
  const categoria = getCategoryById(categoriaId, allCategories);
  if (!categoria) return undefined;

  let current = categoria;
  while (current.parent_id) {
    const parent = allCategories.find(c => c.id === current.parent_id);
    if (!parent) break;
    current = parent;
  }
  return current;
};

const getParentCategoryById = (categoriaId: string | undefined, allCategories: Categoria[]): Categoria | undefined => {
  const categoria = getCategoryById(categoriaId, allCategories);
  if (!categoria || !categoria.parent_id) return undefined;
  return allCategories.find(c => c.id === categoria.parent_id);
};

const getGrandParentCategoryById = (categoriaId: string | undefined, allCategories: Categoria[]): Categoria | undefined => {
  const parent = getParentCategoryById(categoriaId, allCategories);
  if (!parent) return undefined;
  return getParentCategoryById(parent.id, allCategories);
};

// Item 272.22: a cadeia da categoria de uma despesa (principal → despesa → item), do mesmo jeito que a lista mostra
const despesaChainOf = (categoriaId: string | undefined | null, allCategories: Categoria[]) => {
  const current = getCategoryById(categoriaId || undefined, allCategories);
  if (!current) return { rootId: '', despesa: '', item: '' };
  const parent = getParentCategoryById(current.id, allCategories);
  const grandParent = getGrandParentCategoryById(current.id, allCategories);
  return {
    rootId: getRootCategoryById(current.id, allCategories)?.id || '',
    despesa: grandParent ? (parent?.name || '') : (current.name || ''),
    item: grandParent ? (current.name || '') : '',
  };
};

// Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): a Despesa pode ser um fornecedor do cadastro (a subcategoria
// ligada a ele — utils/despesaFornecedor.ts), com os itens debaixo. O lançamento de teste de antes, gravado direto na categoria
// principal com o fornecedor (o primeiro desenho da 5194), mostra o fornecedor na coluna Despesa e o texto na coluna Item.
const naPrincipalComFornecedor = (d: { categoria_id: string; fornecedor?: { name?: string } | null }, allCategories: Categoria[]) => {
  const atual = getCategoryById(d.categoria_id, allCategories);
  return !!atual && !atual.parent_id && !!d.fornecedor?.name;
};
const itemDoTexto = (d: { descricao?: string | null; fornecedor?: { name?: string } | null }) => {
  const texto = (d.descricao || '').trim();
  return texto && texto.toUpperCase() !== (d.fornecedor?.name || '').trim().toUpperCase() ? texto : '';
};

const extractParcelaInfo = (descricao: string): string | null => {
  const match = descricao.match(/\(Parcela (\d+)\/(\d+)\)/);
  if (match) {
    return `Parcela ${match[1]}/${match[2]}`;
  }
  return null;
};

const formatObservacao = (descricao: string, observacao?: string | null): string => {
  const parcelaInfo = extractParcelaInfo(descricao);

  if (parcelaInfo && observacao) {
    const parcelaPattern = /\(?Parcela \d+\/\d+\)?/i;
    if (parcelaPattern.test(observacao)) {
      return observacao;
    }
    return `${parcelaInfo} - ${observacao}`;
  }

  if (parcelaInfo) return parcelaInfo;
  if (observacao) return observacao;

  return '';
};

// --- FUNÇÃO DE SEGURANÇA PARA DATAS (Date Clamper) ---
const getSafeDate = (year: number, month: number, day: number) => {
  const maxDays = new Date(year, month, 0).getDate();
  const safeDay = Math.min(day, maxDays);

  return {
    dayStr: String(safeDay).padStart(2, '0'),
    fullDate: `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`
  };
};

const Despesas: React.FC = () => {
  const {
    despesas,
    selectedYear,
    selectedMonth,
    loading,
    addLancamento,
    appendLancamentos,
    updateLancamento,
    setSelectedPeriod,
    getDespesaStats,
    getMetaDoMes,
    refreshData,
    refreshCategorias,
    loadError,
    loadErrorParts
  } = useFinanceContext();

  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);

  const [loadIssues, setLoadIssues] = useState<string[]>([]); // Item 274.11: listas que não carregaram
  const [generationIssue, setGenerationIssue] = useState<string | null>(null); // Item 275.3: lançamentos automáticos não gerados
  const noteLoad = (name: string, ok: boolean) => setLoadIssues(prev => ok ? prev.filter(n => n !== name) : (prev.includes(name) ? prev : [...prev, name]));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [despesaToDelete, setDespesaToDelete] = useState<Lancamento | null>(null);
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [projetos, setProjetos] = useState<any[]>([]);
  // Item 298 (D7): fornecedores (do cadastro) para o campo opcional da linha; nomes de clientes só para recusar o cruzamento
  const [fornecedores, setFornecedores] = useState<{ id: string; name: string }[]>([]);
  const [clienteNomes, setClienteNomes] = useState<string[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  // Item 272.26: pergunta antes de criar uma despesa ou um item novo pelo lançamento
  const { confirmDespesaNames, startDespesaBatch, dialog: newSubcategoryDialog } = useNewSubcategoryConfirm();
  // Item 272.30: a data do pagamento ao marcar pago (comum = a data do lançamento; programado = pergunta)
  const { choosePaymentDate, dialog: paymentDateDialog } = usePaymentDateChoice();

  useEffect(() => {
    loadCategorias();
    loadProjetos();
  }, []);

  // Item 275.3 (A18): a geração automática do mês avisa na faixa quando algum lançamento previsto não foi gerado;
  // "Tentar de novo" refaz também a geração
  const generateMissingLancamentos = async () => {
    try {
      const result = await lancamentoPrevistoService.generateLancamentosForMonth(
        selectedYear,
        selectedMonth,
        'despesa'
      );
      const failed = result.success ? (result.failedItems || []) : ['todos'];
      setGenerationIssue(failed.length === 0 ? null : failed[0] === 'todos' ? 'os lançamentos automáticos do mês' : `os lançamentos automáticos de ${joinWithE(failed)}`);
      // Item 298 (R5-12): os lançamentos gerados agora entram na lista na hora (antes só apareciam ao recarregar)
      if (result.success && (result.generated || 0) > 0) await refreshData();
    } catch (error) {
      console.error('Error generating missing lancamentos:', error);
      setGenerationIssue('os lançamentos automáticos do mês');
    }
  };

  useEffect(() => {
    generateMissingLancamentos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, selectedMonth]);

  const loadCategorias = async () => {
    try {
      const categoriasResult = await categoryService.getCategoriesByType('despesa');
      noteLoad('as categorias', !!(categoriasResult.success && categoriasResult.data));
      if (categoriasResult.success && categoriasResult.data) {
        setCategorias(categoriasResult.data);
      }
    } catch (error) {
      console.error('Error loading categories:', error);
      noteLoad('as categorias', false);
    }
  };

  // Item 272.25: depois de salvar na linha (criação e edição), recarrega a lista de categorias da tela e a do
  // Financeiro — sem isso, uma subcategoria nova ficava fora da lista e a linha mostrava "-" até o F5 (L2-DES-2)
  const reloadCategoryLists = async () => {
    await Promise.all([loadCategorias(), refreshCategorias()]);
  };

  const loadProjetos = async () => {
    try {
      const result = await projectService.getProjectsByUser();
      noteLoad('os projetos', !!(result.success && result.data));
      if (result.success && result.data) {
        const mappedProjetos = result.data.map((project: any) => ({
          id: project.id,
          title: project.nome_project || '',
          nome_project: project.nome_project || '',
          client_id: project.cliente_id || ''
        }));
        setProjetos(mappedProjetos);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
      noteLoad('os projetos', false);
    }
  };

  // Item 278.3-b: conferir (campos, categoria do escritório, nomes novos — com a pergunta) e gravar ficam separados, para
  // o "um Enter grava todas as linhas" fazer todas as perguntas antes de gravar qualquer linha
  // Item 305 (Bloco 49): a Despesa-fornecedor — o fornecedor do cadastro (supplierId) ou o nome novo confirmado na categoria
  // só de fornecedores (newSupplierName); sem os dois, a Despesa comum
  type DespesaPlan = { rootId: string; despesa: string; item: string; newSupplierName?: string | null; supplierId?: string | null };
  type DespesaPrepared = ({ ok: true } & DespesaPlan) | { ok: false; back: true } | { ok: false; back?: false; message: string };

  const prepareDespesa = async (data: DespesaCreate, confirmNames: DespesaNamesConfirm): Promise<DespesaPrepared> => {
    if (!data.data || !data.despesa || !data.valor) return { ok: false, message: 'Preencha todos os campos obrigatórios' };
    if (!data.categoria_id) return { ok: false, message: 'Selecione uma categoria ou digite uma despesa existente' };

    // Item 272.18: só grava categoria financeira que existe NESTE escritório e é de despesa
    const categoryCheck = await categoryService.checkLancamentoCategory(data.categoria_id, 'despesa');
    if (!categoryCheck.ok) {
      await refreshCategorias();
      return { ok: false, message: categoryCheck.error || 'Escolha a categoria.' };
    }

    // Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): a Despesa é um fornecedor do cadastro (ligada a ele,
    // não uma cópia digitada) ou um nome comum, na mesma categoria; o Item continua subcategoria da Despesa. O fornecedor vem
    // da lista (o caminhão) ou do nome igual ao de um fornecedor — a tela oferece usar o do cadastro; na categoria só de
    // fornecedores, um nome novo vira fornecedor só depois de confirmar e um nome de cliente é recusado.
    const raiz = getRootCategoryById(data.categoria_id, categorias);
    const nomeDespesa = data.despesa.trim();
    const mesmoNome = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
    const soDeFornecedores = suppliersEnabled && !!raiz?.link_to_supplier;
    let fornecedor = suppliersEnabled && data.fornecedor_id ? fornecedores.find(f => f.id === data.fornecedor_id) : undefined;
    let newSupplierName: string | null = null;
    if (!fornecedor && suppliersEnabled) {
      const igual = fornecedores.find(f => mesmoNome(f.name, nomeDespesa));
      if (igual) {
        const jaLigada = raiz ? despesaDoFornecedor(categorias, raiz.id, igual.id) : undefined;
        if (!soDeFornecedores && !jaLigada) {
          const usar = await systemDialogs.confirm(
            `"${igual.name}" é um fornecedor do cadastro. Lançar no fornecedor (a Despesa fica ligada ao cadastro, sem criar uma cópia)?`,
            { title: 'Fornecedor do cadastro', confirmLabel: 'Usar o do cadastro', cancelLabel: 'Voltar e corrigir' }
          );
          if (!usar) return { ok: false, back: true };
        }
        fornecedor = igual;
      }
    }
    if (!fornecedor && soDeFornecedores && raiz) {
      if (clienteNomes.includes(nomeDespesa.toUpperCase())) {
        return { ok: false, message: `"${nomeDespesa}" é um cliente cadastrado. A categoria ${raiz.name} é só de fornecedores — escolha um fornecedor da lista ou cadastre um novo.` };
      }
      const criar = await systemDialogs.confirm(
        `"${nomeDespesa}" não está no cadastro de fornecedores. A categoria ${raiz.name} é só de fornecedores: criar o fornecedor e lançar a despesa nele?`,
        { title: 'Fornecedor novo', confirmLabel: 'Criar fornecedor', cancelLabel: 'Voltar e corrigir' }
      );
      if (!criar) return { ok: false, back: true };
      newSupplierName = nomeDespesa;
    }
    const nomeDaDespesa = fornecedor ? fornecedor.name : nomeDespesa;

    // Item 272.26: se a despesa ou o item ainda não existem nessa categoria, pergunta antes de criar (e oferece o nome
    // parecido que já existe); "Voltar e corrigir" não salva e a linha continua preenchida. A Despesa-fornecedor que ainda
    // não existe nesta categoria conta como existente (o fornecedor é do cadastro): a pergunta fica para o item novo
    const previstas = raiz && (fornecedor || newSupplierName) && !(fornecedor && despesaDoFornecedor(categorias, raiz.id, fornecedor.id))
      ? [despesaFornecedorPrevista(raiz.id, { id: fornecedor?.id || `novo-${nomeDaDespesa}`, name: nomeDaDespesa })]
      : [];
    const names = await confirmNames([...categorias, ...previstas], data.categoria_id, nomeDaDespesa, data.item || '');
    if (!names) return { ok: false, back: true };
    // Item 272.33: "Usar o existente" pode levar o lançamento para a categoria onde a Despesa ou o Item já estão
    if (names.rootId !== data.categoria_id) {
      const movedCheck = await categoryService.checkLancamentoCategory(names.rootId, 'despesa');
      if (!movedCheck.ok) {
        await refreshCategorias();
        return { ok: false, message: movedCheck.error || 'Escolha a categoria.' };
      }
    }
    // "Usar o existente" numa Despesa de outro nome: o lançamento vai para ela (deixa de ser o fornecedor)
    const noFornecedor = mesmoNome(names.despesa, nomeDaDespesa);
    return {
      ok: true, rootId: names.rootId, despesa: names.despesa, item: names.item,
      supplierId: noFornecedor ? fornecedor?.id || null : null,
      newSupplierName: noFornecedor ? newSupplierName : null,
    };
  };

  const persistDespesa = async (data: DespesaCreate, names: DespesaPlan): Promise<{ ok: true; lancamento?: Lancamento } | { ok: false; message: string }> => {
    try {
      let finalCategoryId = names.rootId;
      // Item 305 (Bloco 49): a Despesa-fornecedor — a que já existe nesta categoria, a de antes com o mesmo nome (passa a ser
      // ligada) ou uma nova; o fornecedor novo só nasce depois da confirmação feita na conferência. Sem fornecedor, a comum
      let fornecedorId: string | null = names.supplierId || null;
      if (fornecedorId || names.newSupplierName) {
        let nomeFornecedor = names.despesa;
        if (!fornecedorId && names.newSupplierName) {
          const supplierResult = await supplierService.findOrCreateSupplier(names.newSupplierName);
          if (!supplierResult.success || !supplierResult.data) return { ok: false, message: supplierResult.error || 'Erro ao registrar fornecedor' };
          fornecedorId = supplierResult.data.id;
          nomeFornecedor = supplierResult.data.name;
          await reloadFornecedores();
        }
        const despesaResult = await categoryService.ensureSupplierDespesa(finalCategoryId, fornecedorId as string, nomeFornecedor);
        if (!despesaResult.success || !despesaResult.data) throw new Error(despesaResult.error || 'Erro ao ligar a Despesa ao fornecedor.');
        finalCategoryId = despesaResult.data.id;
      } else {
        const despesaResult = await categoryService.createSubcategory(names.despesa, finalCategoryId);
        if (despesaResult.success && despesaResult.data) {
          finalCategoryId = despesaResult.data.id;
        } else {
          throw new Error(despesaResult.error || 'Erro ao criar subcategoria para despesa.');
        }
      }

      if (names.item) {
        const itemResult = await categoryService.createSubcategory(names.item, finalCategoryId);
        if (itemResult.success && itemResult.data) {
          finalCategoryId = itemResult.data.id;
        } else {
          throw new Error(itemResult.error || 'Erro ao criar subcategoria para item.');
        }
      }

      // Se for Projeto Avulso, não faz nada extra de categoria aqui (já tratado na lógica de visualização),
      // mas salva o texto no banco.

      // Item 278.3-c: grava sem pôr na lista — a tela põe depois, junto com a limpeza da linha (um redesenho só)
      const result = await addLancamento({
        tipo: 'despesa',
        descricao: names.item || names.despesa, // Item vai para Descrição
        observacao: data.observacao || null,  // Observação vai para Observação
        valor: data.valor,
        data_transacao: data.data,
        categoria_id: finalCategoryId,
        pago: data.pago || false,
        data_pagamento: data.pago ? data.data : null, // Item 272.30: lançamento comum pago = a data do próprio lançamento
        cliente_id: null,
        fornecedor_id: fornecedorId, // Item 305 (Bloco 49): o fornecedor da Despesa (o banco também o põe a partir dela)
        projeto_id: data.projeto_id || null,
        projeto_avulso: data.projeto_avulso || null
      }, { deferListUpdate: true });
      return result.success ? { ok: true, lancamento: result.data } : { ok: false, message: result.error || 'Erro ao salvar despesa' };
    } catch (err: any) {
      return { ok: false, message: err.message || 'Erro ao criar despesa' };
    }
  };

  // Item 278.3-b: as linhas novas (a tela fala com cada uma pela "alça") e a trava única do lote
  const newRowRefs = useRef<Record<string, NewDespesaRowHandle | null>>({});
  const batchRef = useRef(false);

  // Item 298 (R5-3): "Orçamento atualizado." só quando o mês tem meta ou programado e o plano tem Orçamento
  const { has: planHas } = usePlan();
  const suppliersEnabled = planHas('suppliers');
  // Item 305 (o fornecedor único, 13/11/2026): o atalho "+ Novo fornecedor" da Despesa — a janela com o formulário curto das
  // Cotações (os tipos são os setores do escritório); a linha espera o fornecedor criado (ou null, se fechar)
  const [novoFornecedor, setNovoFornecedor] = useState<{ nome: string; resolver: (f: { id: string; name: string } | null) => void } | null>(null);
  const [setoresNomes, setSetoresNomes] = useState<string[]>([]);
  const abrirNovoFornecedor = (nome: string) => new Promise<{ id: string; name: string } | null>((resolver) => {
    setNovoFornecedor({ nome, resolver });
    if (setoresNomes.length === 0) quoteSectorService.listSetores().then(r => { if (r.success && r.data) setSetoresNomes(r.data.map(x => x.name)); });
  });
  const fecharNovoFornecedor = (f: { id: string; name: string } | null) => {
    novoFornecedor?.resolver(f);
    setNovoFornecedor(null);
  };
  const criarNovoFornecedor = async (dados: { name: string; tipos: string[]; telefone: string | null }): Promise<boolean> => {
    const r = await supplierService.createSupplier({ name: dados.name, tipos: dados.tipos, contato_telefone: dados.telefone || undefined });
    if (!r.success || !r.data) { setNotification({ type: 'error', message: r.error || 'Não foi possível criar o fornecedor.' }); return false; }
    await reloadFornecedores();
    setNotification({ type: 'success', message: `Fornecedor "${r.data.name}" criado no cadastro.` });
    fecharNovoFornecedor({ id: r.data.id, name: r.data.name });
    return true;
  };

  const reloadFornecedores = async () => {
    const r = await supplierService.getSuppliers();
    noteLoad('os fornecedores', !!(r.success && r.data));
    if (r.success && r.data) setFornecedores(r.data.map((x: any) => ({ id: x.id, name: x.name })));
  };
  useEffect(() => {
    if (!suppliersEnabled) { setFornecedores([]); return; }
    void reloadFornecedores();
    clientService.getClientsByUser().then(r => { if (r.success && r.data) setClienteNomes(r.data.map((c: any) => String(c.nome || c.nome_completo || '').trim().toUpperCase()).filter(Boolean)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suppliersEnabled]);
  const temOrcamentoNoMes = planHas('finance_budget') && getMetaDoMes('despesa').meta > 0;
  const savedMessage = temOrcamentoNoMes ? 'Despesa salva! Orçamento atualizado.' : 'Despesa salva!';

  // Item 272.18: devolve se gravou — a linha nova só é limpa quando a despesa foi salva. É o ✓ de uma linha: grava só ela.
  const handleCreateDespesa = async (data: DespesaCreate): Promise<boolean> => {
    if (batchRef.current) return false; // o lote está gravando esta e as outras linhas
    const prepared = await prepareDespesa(data, confirmDespesaNames);
    if (!prepared.ok) {
      if (!prepared.back) setNotification({ type: 'error', message: prepared.message });
      return false;
    }
    const saved = await persistDespesa(data, prepared);
    if (saved.ok) {
      // Item 278.3-c: primeiro as categorias (o nome novo já aparece na linha da lista), depois a lista e a limpeza da
      // linha no mesmo redesenho — sem a "piscada" (a lista com a despesa gravada e a linha ainda preenchida embaixo)
      await reloadCategoryLists(); // Item 272.25: a despesa e o item podem ter sido criados
      if (saved.lancamento) appendLancamentos([saved.lancamento]);
      setNotification({ type: 'success', message: savedMessage });
      return true;
    }
    setNotification({ type: 'error', message: saved.message });
    await reloadCategoryLists(); // Item 272.25: a despesa e o item podem ter sido criados mesmo se o lançamento falhou
    return false;
  };

  // Item 278.3-b — Enter em qualquer linha nova grava TODAS as preenchidas: de cima para baixo, uma de cada vez; linha em
  // branco é ignorada; incompleta fica na tela com o campo que falta em vermelho; as perguntas de nome novo vêm todas antes
  // de gravar (uma por nome); erro do banco numa linha não para as outras. Item 278.3-c: as linhas gravadas entram na lista
  // e ficam vazias juntas, num redesenho só no fim (um Enter de novo só tenta as que sobraram). Um aviso só e o cursor no
  // dia da primeira linha que sobrou.
  const handleSaveAllNewRows = async () => {
    if (batchRef.current) return;
    batchRef.current = true;
    const savedIds: string[] = [];
    const savedItems: Lancamento[] = [];
    let notice: ReturnType<typeof newRowsBatchNotice> = null;
    let focusId: string | undefined;
    try {
      const ids = emptyRowIds;
      const ready: { id: string; payload: DespesaCreate }[] = [];
      const incomplete: { id: string; label: string; message: string }[] = [];
      for (const id of ids) {
        const row = newRowRefs.current[id];
        if (!row) continue;
        const collected = row.collect();
        if (collected.kind === 'blank') { row.markMissing(null); continue; }
        if (collected.kind === 'incomplete') {
          row.markMissing(collected.field);
          incomplete.push({ id, label: collected.label, message: collected.message });
          continue;
        }
        row.markMissing(null);
        ready.push({ id, payload: collected.payload });
      }
      if (ready.length === 0 && incomplete.length === 0) return; // nada preenchido

      // 1) as conferências e as perguntas, antes de gravar qualquer linha
      const confirmInBatch = startDespesaBatch(categorias);
      const planned: { id: string; payload: DespesaCreate; names: DespesaPlan }[] = [];
      const backIds: string[] = [];
      const failed: { id: string; message: string }[] = [];
      for (const r of ready) {
        const prepared = await prepareDespesa(r.payload, confirmInBatch);
        if (prepared.ok) planned.push({ id: r.id, payload: r.payload, names: prepared });
        else if (prepared.back) backIds.push(r.id);
        else failed.push({ id: r.id, message: prepared.message });
      }

      // 2) grava uma de cada vez. Item 278.3-c: a lista e a limpeza das linhas gravadas ficam para o fim, num redesenho só
      // (antes cada linha gravada redesenhava a lista e empurrava as de baixo — a "piscada" com várias linhas)
      for (const p of planned) {
        const result = await persistDespesa(p.payload, p.names);
        if (result.ok) {
          savedIds.push(p.id);
          if (result.lancamento) savedItems.push(result.lancamento);
        } else {
          failed.push({ id: p.id, message: result.message });
        }
      }
      if (savedIds.length > 0) await reloadCategoryLists(); // Item 272.25 — uma vez só, antes de mostrar as linhas na lista

      // 3) um aviso só
      notice = newRowsBatchNotice({
        filledRows: ready.length + incomplete.length,
        saved: savedIds.length,
        incomplete,
        back: backIds.length,
        failed,
        savedMessage,
        budgetNote: temOrcamentoNoMes,
      });

      // 4) o cursor vai para o dia da primeira linha que sobrou (ou da primeira linha, se todas gravaram)
      const left = new Set([...incomplete.map(i => i.id), ...backIds, ...failed.map(f => f.id)]);
      focusId = ids.find(id => left.has(id)) || ids[0];
    } finally {
      // Item 278.3-c: um redesenho só — as linhas gravadas entram na lista e as linhas novas delas ficam vazias juntas.
      // Fica no finally: o que gravou nunca continua preenchido (um Enter de novo não grava duas vezes)
      appendLancamentos(savedItems);
      savedIds.forEach(id => newRowRefs.current[id]?.clear());
      if (notice) setNotification(notice);
      if (focusId) {
        const target = focusId;
        requestAnimationFrame(() => newRowRefs.current[target]?.focusDay());
      }
      batchRef.current = false;
    }
  };

  // Item 272.24: depois de salvo, a classificação (Categoria, Despesa, Item e Projeto) não se edita — a edição manda só
  // data, valor, pago (com a data do pagamento) e observação. Antes a edição refazia a cadeia de categorias e podia
  // criar o mesmo galho em outra categoria (L2-DES-2)
  const handleUpdateDespesa = async (id: string, updates: DespesaRowEdit) => {
    if (savingIds.has(id)) return;

    setSavingIds(prev => new Set(prev).add(id));

    try {
      const result = await updateLancamento(id, editableLancamentoFields({
        observacao: updates.observacao,
        valor: updates.valor,
        data_transacao: updates.data || undefined,
        pago: updates.pago,
        data_pagamento: updates.pago ? updates.data_pagamento : undefined
      }));

      if (result.success) {
        await reloadCategoryLists(); // Item 272.25
        setNotification({ type: 'success', message: 'Despesa atualizada!' });
      } else {
        setNotification({ type: 'error', message: result.error || 'Erro ao atualizar despesa' });
      }
    } catch (error: any) {
      setNotification({ type: 'error', message: error.message || 'Erro ao atualizar despesa' });
    } finally {
      setSavingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(id);
        return newSet;
      });
    }
  };

  // Item 272.30: a caixinha Pago da lista grava a data do pagamento pela regra nova
  const handleTogglePagoDespesa = async (despesa: Lancamento, checked: boolean) => {
    if (!checked) {
      await handleUpdateDespesa(despesa.id, { pago: false });
      return;
    }
    const dataPagamento = await choosePaymentDate({ tipo: 'despesa', data_transacao: despesa.data_transacao, orcamento_origem_id: despesa.orcamento_origem_id });
    if (dataPagamento === null) return;
    await handleUpdateDespesa(despesa.id, { pago: true, data_pagamento: dataPagamento });
  };

  const handleEditDespesa = (id: string) => {
    const despesa = despesas.find(d => d.id === id);
    if (!despesa) return;
    setEditingId(id);
  };

  const handleDeleteDespesa = (id: string) => {
    const despesa = despesas.find(d => d.id === id);
    if (!despesa) return;
    setDespesaToDelete(despesa);
    setDeleteModalOpen(true);
  };

  const handleDeleteSuccess = (result: DeleteLancamentoResult) => {
    setNotification({ type: result.mode !== 'current' && result.deletedCount === 0 ? 'warning' : 'success', message: mensagemExclusao(result, 'despesa') });
    refreshData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Carregando despesas...</p>
        </div>
      </div>
    );
  }

  // Item 298 (D1, resposta 10): "Pagas" = pagas no mês pela data do pagamento (pode incluir uma despesa de outro mês
  // paga neste — a lista continua pelo vencimento e marca "pago em dd/mm")
  const stats = getDespesaStats();
  // Item 298 (D5 / ajuste 5): a mesma conta da página Orçamento (só a meta definida; realizado pelos pagos no mês)
  const metaMes = getMetaDoMes('despesa');

  const emptyRows = emptyRowIds.map(id => ({ id, isEmpty: true }));
  const nomeDoMes = new Date(selectedYear, selectedMonth - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      {(loadError || loadIssues.length > 0) && (
        <LoadErrorBanner what={joinWithE([...loadErrorParts, ...loadIssues])} onRetry={() => { refreshData(); loadCategorias(); loadProjetos(); }} />
      )}
      {/* Item 298 (R5-19): a geração dos lançamentos automáticos é "gerar", não "carregar" */}
      {generationIssue && <LoadErrorBanner what={generationIssue} action="gerar" onRetry={generateMissingLancamentos} />}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 border-b border-gray-200">
          <div className="p-3 sm:p-6 border-r border-gray-200 min-w-0" title="Pagas neste mês, pela data do pagamento, sem as categorias Fora da DRE (retiradas, empréstimos) — a mesma conta do Painel. Pode incluir uma despesa de outro mês paga agora (ela aparece na lista do mês dela, com “pago em”)">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">Despesas Pagas</div>
            <div className="text-[clamp(1rem,1.5vw,1.5rem)] font-bold text-gray-900 whitespace-nowrap">{formatCurrency(stats.totalRecebido)}</div>
            {/* Item 298 (ajuste 1): o Fora da DRE (retiradas, aportes) fica numa nota, fora do cartão */}
            {stats.foraDre > 0 && <div className="text-xs text-gray-500 mt-1 whitespace-nowrap" title="Pago no mês em categorias Fora da DRE — sai do caixa, não é despesa">+ {formatCurrency(stats.foraDre)} fora da DRE</div>}
          </div>
          <div className="p-3 sm:p-6 border-r border-gray-200 min-w-0" title="Pendentes com vencimento neste mês">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">Despesas a Pagar</div>
            <div className="text-[clamp(1rem,1.5vw,1.5rem)] font-bold text-gray-900 whitespace-nowrap">{formatCurrency(stats.totalAReceber)}</div>
          </div>
          <div className="p-3 sm:p-6 border-r border-gray-200 min-w-0" title="Pagas no mês (sem Fora da DRE) + pendentes do mês">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">Total Despesas</div>
            <div className="text-[clamp(1rem,1.5vw,1.5rem)] font-bold text-gray-900 whitespace-nowrap">{formatCurrency(stats.total)}</div>
          </div>
          {/* Item 276.3: os dois cards de Orçamento só com a função no plano; fora dele, um card com o cadeado */}
          <Protect
            feature="finance_budget"
            fallback={<div className="p-3 sm:p-6 col-span-2" />}
            hintVariant="inline"
            hintLabel="Meta e % da Meta"
          >
          {/* Item 298 (ajuste 5): sem meta não há % nem "Orçamento" — o programado nunca faz as vezes da meta */}
          <div className="p-3 sm:p-6 border-r border-gray-200 min-w-0" title="A meta do mês, definida em Orçamento">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">Meta</div>
            {metaMes.temMeta ? (
              <div className="text-[clamp(1rem,1.5vw,1.5rem)] font-bold text-gray-900 whitespace-nowrap">{formatCurrency(metaMes.meta)}</div>
            ) : (
              <SemMetaNoMes />
            )}
          </div>
          <div className="p-3 sm:p-6 min-w-0" title="Pagas no mês (pela data do pagamento) ÷ meta do mês — a mesma conta da página Orçamento">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">% da Meta</div>
            {metaMes.temMeta ? (
              <div className="text-[clamp(1rem,1.5vw,1.5rem)] font-bold text-gray-900 whitespace-nowrap">
                {metaMes.meta > 0 ? `${metaMes.percentual.toFixed(0)}%` : '-'}
              </div>
            ) : (
              <SemMetaNoMes />
            )}
          </div>
          </Protect>
        </div>

        <div className="p-3 sm:p-6 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Ano:</label>
            <input
              type="number"
              value={selectedYear}
              onChange={(e) => setSelectedPeriod(Number(e.target.value), selectedMonth)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 w-24"
            />
          </div>
        </div>

        {/* Item 283.9: no celular, o seletor de mês (a faixa JAN…DEZ ficava espremida e vazava em 360) */}
        <MonthSelector year={selectedYear} month={selectedMonth} onChange={setSelectedPeriod} tone="red" className="md:hidden border-b border-gray-200" />
        <div className="hidden md:flex border-b border-gray-200">
          {MONTHS.map((month, index) => (
            <button
              key={month}
              onClick={() => setSelectedPeriod(selectedYear, index + 1)}
              className={`flex-1 py-3 text-sm font-medium transition-colors ${selectedMonth === index + 1
                ? 'bg-red-600 text-white'
                : 'text-gray-600 hover:bg-gray-50'
                }`}
            >
              {month}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-32">Data</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300">Despesa</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300">Categoria</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300">Item</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300">Projeto</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-28">Valor</th>
                <th className="px-3 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-24">Pago</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300">Observação</th>
                <th className="px-3 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-20">Anexos</th>
                <th className="hidden md:table-cell px-3 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-20">Ações</th>
              </tr>
            </thead>
            <tbody>
              {/* Item 298 (R5-9): o mês sem despesas diz isso, em vez de só as linhas em branco */}
              {despesas.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-3 py-4 text-sm text-gray-500 border border-gray-300 text-center">
                    Nenhuma despesa em {nomeDoMes} de {selectedYear}.
                  </td>
                </tr>
              )}
              {despesas.map((despesa) => (
                editingId === despesa.id ? (
                  <EditableDespesaRow
                    key={despesa.id}
                    despesa={despesa as Despesa}
                    categorias={categorias}
                    choosePaymentDate={choosePaymentDate}
                    onSave={(updates) => {
                      handleUpdateDespesa(despesa.id, updates);
                      setEditingId(null);
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <tr key={despesa.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-sm text-gray-900 border border-gray-300">
                      {formatDateBR(despesa.data_transacao)}
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-900 border border-gray-300 uppercase font-medium">
                      <div className="flex items-center gap-2">
                        <span>
                          {(() => {
                            // Item 305: o lançamento de teste de antes, na categoria principal com o fornecedor
                            if (naPrincipalComFornecedor(despesa, categorias)) return despesa.fornecedor?.name || '—';
                            const currentCat = getCategoryById(despesa.categoria_id, categorias);
                            const grandParent = getGrandParentCategoryById(despesa.categoria_id, categorias);
                            if (grandParent) {
                              const parent = getParentCategoryById(despesa.categoria_id, categorias);
                              return parent?.name || '-';
                            }
                            // Item 298 (R5-8): lançada direto na categoria principal, a coluna Despesa fica vazia
                            return currentCat?.parent_id ? (currentCat.name || '—') : '—';
                          })()}
                        </span>
                        {/* Item 305 (Bloco 49): a Despesa que é um fornecedor do cadastro leva o caminhão */}
                        {(fornecedorDaCategoria(categorias, despesa.categoria_id) || naPrincipalComFornecedor(despesa, categorias)) && (
                          <Truck size={12} className="flex-shrink-0 text-gray-400" aria-label="fornecedor do cadastro" />
                        )}
                        {despesa.orcamento_origem_id && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-primary-100 text-primary-700" title="Lançamento gerado automaticamente">
                            <Clock className="w-3 h-3 mr-1" />
                            Auto
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-sm border border-gray-300 uppercase text-gray-600">
                      {getRootCategoryById(despesa.categoria_id, categorias)?.name || '-'}
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-900 border border-gray-300 uppercase font-medium">
                      {(() => {
                        // Item 305: o lançamento de teste de antes, na categoria principal com o fornecedor: o texto
                        if (naPrincipalComFornecedor(despesa, categorias)) return itemDoTexto(despesa) || '-';
                        const currentCat = getCategoryById(despesa.categoria_id, categorias);
                        const grandParent = getGrandParentCategoryById(despesa.categoria_id, categorias);
                        return grandParent ? (currentCat?.name || '-') : '-';
                      })()}
                    </td>
                    {/* LEITURA CORRETA DO PROJETO AVULSO */}
                    <td className="px-3 py-2 text-sm text-gray-600 border border-gray-300">
                      {/* Item 304: o projeto cadastrado abre a página dele (o nome digitado ou de projeto excluído — id 'avulso' — fica texto) */}
                      {(despesa as Despesa).projeto?.id && (despesa as Despesa).projeto!.id !== 'avulso'
                        ? <PageLink to={`/projects/${(despesa as Despesa).projeto!.id}`} title="Abrir o projeto">{(despesa as Despesa).projeto!.nome_project}</PageLink>
                        : ((despesa as Despesa).projeto_avulso || '-')}
                    </td>
                    <td className="px-3 py-2 text-sm font-medium text-gray-900 border border-gray-300">
                      {formatCurrency(Number(despesa.valor) || 0)}
                    </td>
                    <td className="px-3 py-2 text-center border border-gray-300">
                      <div className="flex items-center justify-center gap-2">
                        <input
                          type="checkbox"
                          checked={despesa.pago}
                          title={despesa.pago && despesa.data_pagamento ? `Pago em ${new Date(despesa.data_pagamento + 'T00:00:00').toLocaleDateString('pt-BR')}` : undefined}
                          onChange={(e) => { void handleTogglePagoDespesa(despesa, e.target.checked); }}
                          disabled={savingIds.has(despesa.id)}
                          className={`w-4 h-4 text-red-600 rounded focus:ring-2 focus:ring-red-500 ${savingIds.has(despesa.id) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                        />
                        {savingIds.has(despesa.id) && (
                          <Loader2 className="w-4 h-4 text-red-600 animate-spin" />
                        )}
                      </div>
                      {/* Item 298 (resposta 10): paga em outro mês — conta nos cartões do mês do pagamento */}
                      {pagoEmOutroMes(despesa) && (
                        <div className="text-[10px] leading-tight text-gray-500 mt-0.5">pago em {dayMonthBR(dataDeCaixa(despesa))}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-600 border border-gray-300 uppercase">
                      {formatObservacao(despesa.descricao, despesa.observacao)}
                    </td>
                    <td className="px-3 py-2 text-center border border-gray-300">
                      <AnexosManager lancamentoId={despesa.id} onAnexosChange={refreshData} />
                    </td>
                    <td className="hidden md:table-cell px-3 py-2 text-center border border-gray-300">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => handleEditDespesa(despesa.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          title="Editar"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDeleteDespesa(despesa.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          title="Excluir"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              ))}

              {emptyRows.map((emptyRow) => (
                <EmptyDespesaRow
                  key={emptyRow.id}
                  ref={(el) => { newRowRefs.current[emptyRow.id] = el; }}
                  categorias={categorias}
                  projetos={projetos}
                  fornecedores={fornecedores}
                  suppliersEnabled={suppliersEnabled}
                  onNovoFornecedor={abrirNovoFornecedor}
                  onSave={handleCreateDespesa}
                  onEnterAll={handleSaveAllNewRows}
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  onError={(message) => setNotification({ type: 'error', message })}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {notification && (
        <Notification
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {newSubcategoryDialog}
      {paymentDateDialog}
      <NovoFornecedorModal
        isOpen={!!novoFornecedor}
        nomeInicial={novoFornecedor?.nome || ''}
        sugestoes={setoresNomes}
        onCriar={criarNovoFornecedor}
        onFechar={() => fecharNovoFornecedor(null)}
      />

      <DeleteLancamentoModal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDespesaToDelete(null);
        }}
        lancamento={despesaToDelete}
        onSuccess={handleDeleteSuccess}
      />
    </div>
  );
};

// Item 272.24: o que a edição de uma despesa salva pode mudar (a classificação fica travada)
interface DespesaRowEdit {
  data?: string;
  valor?: number;
  pago?: boolean;
  data_pagamento?: string | null;
  observacao?: string;
}

interface EditableDespesaRowProps {
  despesa: Despesa;
  categorias: Categoria[];
  choosePaymentDate: (l: PaymentDateSource) => Promise<string | null>; // Item 272.30
  onSave: (updates: DespesaRowEdit) => void;
  onCancel: () => void;
}

const EditableDespesaRow: React.FC<EditableDespesaRowProps> = ({
  despesa,
  categorias,
  choosePaymentDate,
  onSave,
  onCancel
}) => {
  // Item 272.24: depois de salvo, Despesa, Categoria, Item e Projeto ficam só para leitura (como na lista); editáveis:
  // data, valor, pago (com a data do pagamento), observação e anexos
  // Item 305: o lançamento de teste de antes, na categoria principal com o fornecedor: o fornecedor e o texto
  const chain = naPrincipalComFornecedor(despesa, categorias)
    ? { ...despesaChainOf(despesa.categoria_id, categorias), despesa: despesa.fornecedor?.name || '', item: itemDoTexto(despesa) }
    : despesaChainOf(despesa.categoria_id, categorias);
  const rootName = getRootCategoryById(despesa.categoria_id, categorias)?.name || '';
  const categoryGone = !!despesa.categoria_id && !chain.rootId;
  const projectName = despesa.projeto?.nome_project || despesa.projeto_avulso || '';

  const [rowData, setRowData] = useState<DespesaRowEdit>({
    data: despesa.data_transacao,
    valor: despesa.valor,
    pago: despesa.pago,
    data_pagamento: despesa.data_pagamento || (despesa.pago ? notAfterToday(despesa.data_transacao) : ''), // Item 272.30: pago sem data (antigo) = a data do lançamento
    observacao: despesa.observacao || ''
  });

  const [dayInput, setDayInput] = useState(() => {
    if (despesa.data_transacao) {
      const [, , day] = despesa.data_transacao.split('-');
      return String(parseInt(day));
    }
    return '';
  });

  const dateInputRef = useRef<HTMLInputElement>(null);

  const handleSave = () => {
    if (!rowData.data || !rowData.valor) return;
    onSave({
      data: rowData.data,
      valor: rowData.valor,
      pago: rowData.pago,
      data_pagamento: rowData.pago ? (rowData.data_pagamento || rowData.data) : undefined, // Item 272.30
      observacao: rowData.observacao
    });
  };

  const lockedCell = 'px-3 py-2 text-sm border border-gray-300 bg-gray-100 text-gray-500 cursor-not-allowed';

  return (
    <>
    <tr className="hover:bg-gray-50 bg-red-50">
      <td className="px-3 py-2 border border-gray-300">
        <div className="relative flex items-center">
          <input
            type="text"
            value={dayInput}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '');
              if (value === '' || (parseInt(value) >= 1 && parseInt(value) <= 31)) {

                // DATA CLAMPER: Edição
                let currentYear = new Date().getFullYear();
                let currentMonth = new Date().getMonth() + 1;

                if (rowData.data) {
                  const [y, m] = rowData.data.split('-');
                  currentYear = parseInt(y);
                  currentMonth = parseInt(m);
                }

                const { dayStr, fullDate } = getSafeDate(currentYear, currentMonth, parseInt(value));

                setDayInput(value);

                if (value && value.length <= 2) {
                  setRowData({ ...rowData, data: fullDate });
                  if (parseInt(value) > parseInt(dayStr)) {
                    setDayInput(dayStr);
                  }
                }
              }
            }}
            placeholder="DD"
            className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 pr-7"
          />
          <input
            ref={dateInputRef}
            type="date"
            value={rowData.data || ''}
            onChange={(e) => {
              setRowData({ ...rowData, data: e.target.value });
              if (e.target.value) {
                const day = e.target.value.split('-')[2];
                setDayInput(String(parseInt(day)));
              }
            }}
            className="absolute right-2 opacity-0 w-6 h-6 cursor-pointer"
            style={{ colorScheme: 'light' }}
          />
          <svg className="absolute right-2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
      </td>
      <td className={`${lockedCell} uppercase font-medium`} title={CLASSIFICATION_LOCKED_HINT}>
        {chain.despesa || '-'}
      </td>
      <td className={`${lockedCell} uppercase`} title={CLASSIFICATION_LOCKED_HINT}>
        {rootName || '-'}
        {categoryGone && <p className="mt-1 text-[10px] leading-tight text-red-600 normal-case">{STORED_CATEGORY_GONE_HINT}</p>}
      </td>
      <td className={`${lockedCell} uppercase font-medium`} title={CLASSIFICATION_LOCKED_HINT}>
        {chain.item || '-'}
      </td>
      <td className={lockedCell} title={CLASSIFICATION_LOCKED_HINT}>
        {projectName || '-'}
      </td>
      <td className="px-3 py-2 border border-gray-300">
        {/* Item 298 (R5-2): valor do jeito brasileiro — "1,5" é um real e cinquenta, "1.234,56" vale inteiro */}
        <ValorInput
          value={rowData.valor}
          onChange={(valor) => setRowData(prev => ({ ...prev, valor }))}
          className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500"
        />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <input
          type="checkbox"
          checked={rowData.pago || false}
          onChange={async (e) => {
            const checked = e.target.checked;
            if (!checked) {
              setRowData(prev => ({ ...prev, pago: false }));
              return;
            }
            // Item 272.30: comum = a data do lançamento; programado = pergunta "hoje ou na data prevista"
            const dataPagamento = await choosePaymentDate({ tipo: 'despesa', data_transacao: rowData.data || despesa.data_transacao, orcamento_origem_id: despesa.orcamento_origem_id });
            if (dataPagamento === null) return;
            setRowData(prev => ({ ...prev, pago: true, data_pagamento: dataPagamento }));
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="w-4 h-4 text-red-600 rounded focus:ring-1 focus:ring-red-500 cursor-pointer"
        />
      </td>
      <td className="px-3 py-2 border border-gray-300">
        <input
          type="text"
          value={rowData.observacao || ''}
          onChange={(e) => setRowData({ ...rowData, observacao: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            }
          }}
          className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 uppercase"
        />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <AnexosManager lancamentoId={despesa.id} />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <div className="flex items-center justify-center gap-1">
          <button
            onClick={handleSave}
            className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
            title="Salvar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </button>
          <button
            onClick={onCancel}
            className="p-1 text-gray-600 hover:bg-gray-100 rounded transition-colors"
            title="Cancelar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </td>
    </tr>
    <tr className="bg-red-50">
      <td colSpan={10} className="px-3 py-1.5 border border-gray-300">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          {rowData.pago && (
            <label className="flex items-center gap-2 text-xs text-gray-600">
              Data do pagamento
              <input
                type="date"
                value={rowData.data_pagamento || ''}
                max={todayISO()}
                onChange={(e) => setRowData({ ...rowData, data_pagamento: e.target.value })}
                className="px-2 py-0.5 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-red-500"
                style={{ colorScheme: 'light' }}
              />
            </label>
          )}
          <span className="text-[11px] text-gray-500">{CLASSIFICATION_LOCKED_HINT}</span>
        </div>
      </td>
    </tr>
    </>
  );
};

interface EmptyDespesaRowProps {
  categorias: Categoria[];
  projetos: Project[];
  fornecedores: { id: string; name: string }[]; // Item 305: a Despesa da categoria vinculada a fornecedor
  suppliersEnabled: boolean;
  /** Item 305: o atalho "+ Novo fornecedor" — a tela abre a janela e devolve o fornecedor criado (ou null) */
  onNovoFornecedor: (nome: string) => Promise<{ id: string; name: string } | null>;
  onSave: (despesa: DespesaCreate) => Promise<boolean> | boolean | void; // Item 272.18: false = não gravou
  onEnterAll?: () => void; // Item 278.3-b: Enter grava todas as linhas novas preenchidas
  selectedYear: number;
  selectedMonth: number;
  onError: (message: string) => void;
}

// Item 278.3-b: o campo obrigatório que falta (fica em vermelho)
type DespesaRowField = 'data' | 'despesa' | 'valor' | 'categoria';
type DespesaRowCollect =
  | { kind: 'blank' }
  | { kind: 'incomplete'; field: DespesaRowField; label: string; message: string }
  | { kind: 'ready'; payload: DespesaCreate };

/** Item 278.3-b: o que a tela faz com cada linha nova no "um Enter grava todas". */
interface NewDespesaRowHandle {
  collect: () => DespesaRowCollect;
  markMissing: (field: DespesaRowField | null) => void;
  clear: () => void;
  focusDay: () => void;
}

const MISSING_FIELD_CLASS = 'bg-red-50 ring-1 ring-inset ring-red-500';

const EmptyDespesaRow = forwardRef<NewDespesaRowHandle, EmptyDespesaRowProps>(({
  categorias,
  projetos,
  fornecedores,
  suppliersEnabled,
  onNovoFornecedor,
  onSave,
  onEnterAll,
  selectedYear,
  selectedMonth,
  onError
}, ref) => {
  const [rowData, setRowData] = useState<Partial<DespesaCreate>>({
    pago: false
  });
  const [dayInput, setDayInput] = useState('');
  const [displayDate, setDisplayDate] = useState('');
  const dateInputRef = useRef<HTMLInputElement>(null);
  // Item 278.3 (M-7): Enter em qualquer campo salva a linha; depois de salvar, a linha volta vazia e o cursor vai para o
  // dia (ajuste do Pedro: sem copiar nada da linha anterior)
  const savingRef = useRef(false);
  const dayInputRef = useRef<HTMLInputElement>(null);
  // Item 278.3-b: campo que faltou no último Enter (vermelho até a linha mudar)
  const [missingField, setMissingField] = useState<DespesaRowField | null>(null);

  // Autocomplete for Despesa
  const [showDespesaSuggestions, setShowDespesaSuggestions] = useState(false);
  const [despesaSearch, setDespesaSearch] = useState('');
  const despesaInputRef = useRef<HTMLInputElement>(null);

  // Autocomplete for Item
  const [showItemSuggestions, setShowItemSuggestions] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const itemInputRef = useRef<HTMLInputElement>(null);

  // Autocomplete for Projeto
  const [showProjectSuggestions, setShowProjectSuggestions] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const projectInputRef = useRef<HTMLInputElement>(null);

  // Item 298 (R5-7): as sugestões de Despesa são as subcategorias de 2º nível (com ou sem Item) — da Categoria escolhida,
  // quando há uma; os Itens, só os da Despesa digitada dentro dessa Categoria (antes vinham de qualquer categoria)
  const raizDe = (c: Categoria): Categoria | undefined => getRootCategoryById(c.id, categorias);
  const daCategoriaEscolhida = (c: Categoria) => !rowData.categoria_id || raizDe(c)?.id === rowData.categoria_id;

  // Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): a coluna Despesa oferece as duas coisas juntas — as
  // Despesas comuns que já existem e os fornecedores do cadastro (com o caminhão; escolher um cria ou reusa a Despesa ligada a
  // ele) — e o atalho "Novo fornecedor"; na categoria só de fornecedores, só os fornecedores. O fornecedor arquivado não é
  // oferecido. Sem categoria escolhida, o fornecedor que já é Despesa numa categoria só (ou a única só de fornecedores) a traz.
  const raizEscolhida = rowData.categoria_id ? getRootCategoryById(rowData.categoria_id, categorias) : undefined;
  const soDeFornecedores = suppliersEnabled && !!raizEscolhida?.link_to_supplier;
  const vinculadasDespesa = suppliersEnabled ? categorias.filter(c => !c.parent_id && c.link_to_supplier) : [];
  const busca = despesaSearch.trim().toLowerCase();
  const nomesComuns = soDeFornecedores ? [] : Array.from(new Map(
    categorias
      .filter(c => c.parent_id && !c.supplier_id && !categorias.find(p => p.id === c.parent_id)?.parent_id && daCategoriaEscolhida(c))
      .map(c => [c.name.trim().toUpperCase(), c.name])
  ).values());
  const opcoesDespesa: { nome: string; fornecedorId?: string }[] = [
    ...nomesComuns.filter(d => d.toLowerCase().includes(busca)).map(nome => ({ nome })),
    ...(suppliersEnabled ? fornecedores.filter(f => f.name.toLowerCase().includes(busca)).map(f => ({ nome: f.name, fornecedorId: f.id })) : []),
  ].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const podeCriarFornecedor = suppliersEnabled && (soDeFornecedores || !!busca) && !fornecedores.some(f => f.name.trim().toLowerCase() === busca);
  const categoriaDoFornecedor = (fornecedorId: string, atual: string | undefined) => {
    if (atual) return atual;
    const raizes = raizesDoFornecedor(categorias, fornecedorId);
    if (raizes.length === 1) return raizes[0];
    if (raizes.length === 0 && vinculadasDespesa.length === 1) return vinculadasDespesa[0].id;
    return atual;
  };
  const escolherDespesa = (o: { nome: string; fornecedorId?: string }) => {
    setDespesaSearch(o.nome);
    setRowData(prev => ({
      ...prev,
      despesa: o.nome,
      fornecedor_id: o.fornecedorId,
      categoria_id: o.fornecedorId ? categoriaDoFornecedor(o.fornecedorId, prev.categoria_id) : prev.categoria_id,
    }));
    setShowDespesaSuggestions(false);
  };
  const criarFornecedor = async () => {
    setShowDespesaSuggestions(false);
    const novo = await onNovoFornecedor(despesaSearch.trim());
    if (novo) escolherDespesa({ nome: novo.name, fornecedorId: novo.id });
  };

  const availableItems = despesaSearch
    ? Array.from(
      new Map(
        categorias
          .filter(c => {
            const parent = categorias.find(p => p.id === c.parent_id);
            return parent && parent.parent_id && parent.name.trim().toUpperCase() === despesaSearch.trim().toUpperCase() && daCategoriaEscolhida(c);
          })
          .map(c => [c.name.trim().toUpperCase(), c.name])
      ).values()
    ).sort()
    : [];

  const searchFilteredProjects = projectSearch
    ? projetos.filter(p =>
      (p.nome_project || '').toLowerCase().includes(projectSearch.toLowerCase())
    )
    : projetos;

  // Item 278.3-b: as conferências da linha num lugar só — o ✓ desta linha e o "um Enter grava todas" usam as mesmas
  const collect = (): DespesaRowCollect => {
    // Use search values if rowData doesn't have them
    const despesaValue = rowData.despesa || despesaSearch.trim();
    const itemValue = rowData.item || itemSearch.trim();
    // Item 278.3: o dia digitado conta mesmo sem sair do campo (Enter direto no dia)
    const dataValue = rowData.data || (dayInput ? getSafeDate(selectedYear, selectedMonth, parseInt(dayInput)).fullDate : undefined);

    // Em branco: nada digitado (marcar só o "pago" não conta)
    const blank = !dataValue && !despesaValue && !itemValue && !rowData.categoria_id && !rowData.projeto_id
      && !projectSearch.trim() && rowData.valor === undefined && !(rowData.observacao || '').trim();
    if (blank) return { kind: 'blank' };

    if (!dataValue) return { kind: 'incomplete', field: 'data', label: 'o dia', message: 'Por favor, preencha a data' };
    if (!despesaValue) return { kind: 'incomplete', field: 'despesa', label: 'a despesa', message: 'Por favor, preencha a despesa' };
    if (!rowData.valor) return { kind: 'incomplete', field: 'valor', label: 'o valor', message: 'Por favor, preencha o valor' };

    let finalCategoriaId = rowData.categoria_id;

    // If no category selected, try to detect it from despesa name
    if (!finalCategoriaId && despesaValue) {
      const despesaName = despesaValue.toUpperCase();
      const matchingSubcategory = categorias.find(
        c => c.parent_id && c.name.toUpperCase() === despesaName
      );

      if (matchingSubcategory) {
        const rootCategory = getRootCategoryById(matchingSubcategory.id, categorias);
        if (rootCategory) {
          finalCategoriaId = rootCategory.id;
        }
      }
    }

    // If still no category, cannot proceed
    if (!finalCategoriaId) return { kind: 'incomplete', field: 'categoria', label: 'a categoria', message: 'Por favor, selecione uma categoria' };

    return {
      kind: 'ready',
      payload: {
        ...rowData,
        data: dataValue,
        valor: parseFloat(rowData.valor.toFixed(2)),
        despesa: despesaValue,
        item: itemValue || undefined,
        categoria_id: finalCategoriaId,
        projeto_avulso: rowData.projeto_id ? null : projectSearch, // Envia avulso
        fornecedor_id: rowData.fornecedor_id || undefined // Item 305: o fornecedor escolhido na Despesa (categoria vinculada)
      } as DespesaCreate
    };
  };

  // O ✓ desta linha: grava só ela
  const handleSave = async () => {
    // Item 278.3: Enter duas vezes rápido não grava duas linhas
    if (savingRef.current) return;
    const collected = collect();
    if (collected.kind !== 'ready') {
      // Item 298 (R5-9): o ✓ marca o campo que falta, como o Enter
      if (collected.kind === 'incomplete') setMissingField(collected.field);
      onError(collected.kind === 'blank' ? 'Por favor, preencha a data' : collected.message);
      return;
    }

    savingRef.current = true;
    try {
      const saved = await onSave(collected.payload);

      // Reset — Item 272.18: só se gravou (se o banco ou a conferência recusar, a linha fica preenchida)
      // Item 278.3: linha vazia e o cursor no dia, para o próximo lançamento
      if (saved !== false) {
        handleClear();
        requestAnimationFrame(() => dayInputRef.current?.focus());
      }
    } finally {
      savingRef.current = false;
    }
  };

  // Item 278.3-b: a "alça" que a tela usa no "um Enter grava todas"
  useImperativeHandle(ref, () => ({
    collect,
    markMissing: setMissingField,
    clear: handleClear,
    focusDay: () => dayInputRef.current?.focus(),
  }));

  // o vermelho sai assim que a linha muda
  useEffect(() => {
    setMissingField(null);
  }, [dayInput, rowData.data, rowData.despesa, despesaSearch, rowData.categoria_id, rowData.valor]);

  const handleClear = () => {
    setRowData({ pago: false, projeto_id: undefined, projeto_avulso: undefined, observacao: '' });
    setDayInput('');
    setDisplayDate('');
    setDespesaSearch('');
    setItemSearch('');
    setProjectSearch('');
    setMissingField(null);
  };

  // Item 278.3: Enter em qualquer campo salva (com a lista de sugestões aberta, o campo escolhe a sugestão antes e o
  // Enter não chega aqui). Item 278.3-b: grava todas as linhas novas preenchidas, não só esta
  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.nativeEvent.isComposing) return;
    if ((e.target as HTMLElement).tagName === 'BUTTON') return;
    e.preventDefault();
    if (onEnterAll) onEnterAll();
    else void handleSave();
  };

  /** Enter com a lista de sugestões aberta: escolhe a igual ao texto, ou a primeira. */
  const pickSuggestionOnEnter = (e: React.KeyboardEvent<HTMLInputElement>, open: boolean, options: string[], text: string, pick: (value: string) => void) => {
    if (e.key !== 'Enter' || !open || options.length === 0) return;
    e.preventDefault();
    const exact = options.find(o => o.toLowerCase() === text.trim().toLowerCase());
    pick(exact || options[0]);
  };

  const handleDespesaBlur = () => {
    // Item 305 (Bloco 49): o nome igual ao de um fornecedor do cadastro vale como escolha quando não há dúvida — na categoria
    // só de fornecedores, onde ele já é Despesa, ou sem categoria (ela vem junto, se for uma só); nos outros casos a tela
    // pergunta ao salvar se é o do cadastro
    const texto = (rowData.despesa || '').trim();
    const fornecedor = texto && suppliersEnabled && !rowData.fornecedor_id ? fornecedores.find(f => f.name.trim().toUpperCase() === texto.toUpperCase()) : undefined;
    if (fornecedor && (soDeFornecedores || (raizEscolhida && despesaDoFornecedor(categorias, raizEscolhida.id, fornecedor.id)) || !rowData.categoria_id)) {
      setRowData(prev => ({ ...prev, fornecedor_id: fornecedor.id, categoria_id: categoriaDoFornecedor(fornecedor.id, prev.categoria_id) }));
      return;
    }
    if (rowData.despesa && !rowData.categoria_id) {
      const despesaName = rowData.despesa.toUpperCase();
      const matchingSubcategory = categorias.find(
        c => c.parent_id && c.name.toUpperCase() === despesaName
      );

      if (matchingSubcategory && matchingSubcategory.parent_id) {
        const rootCategory = getRootCategoryById(matchingSubcategory.id, categorias);
        if (rootCategory) {
          setRowData({ ...rowData, categoria_id: rootCategory.id });
        }
      }
    }
  };

  return (
    // Item 283.9: no celular o Financeiro é consulta — as linhas de cadastro rápido ficam só no computador (Item 298,
    // R5-11: abaixo de 768 px, a mesma régua do aviso)
    <tr className="hidden md:table-row hover:bg-gray-50" onKeyDown={handleRowKeyDown}>
      <td className="px-3 py-2 border border-gray-300">
        <div className="relative flex items-center">
          <input
            ref={dayInputRef}
            type="text"
            value={displayDate || dayInput}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '');
              if (value === '' || (parseInt(value) >= 1 && parseInt(value) <= 31)) {

                // DATA CLAMPER: Criação
                const { dayStr } = getSafeDate(selectedYear, selectedMonth, parseInt(value));

                setDayInput(value);
                setDisplayDate('');
                // Item 278.3: o dia novo vale mesmo sem sair do campo (o Enter usa o dia digitado)
                setRowData(prev => ({ ...prev, data: undefined }));

                if (parseInt(value) > parseInt(dayStr)) {
                  setDayInput(dayStr);
                }
              }
            }}
            onBlur={() => {
              if (dayInput && !displayDate) {
                const { dayStr, fullDate } = getSafeDate(selectedYear, selectedMonth, parseInt(dayInput));

                setRowData({ ...rowData, data: fullDate });
                setDisplayDate(`${dayStr}/${String(selectedMonth).padStart(2, '0')}/${selectedYear}`);
              }
            }}
            className={`w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 pr-7 ${missingField === 'data' ? MISSING_FIELD_CLASS : ''}`}
          />
          <input
            ref={dateInputRef}
            type="date"
            value={rowData.data || ''}
            onChange={(e) => {
              setRowData({ ...rowData, data: e.target.value });
              if (e.target.value) {
                const [year, month, day] = e.target.value.split('-');
                setDayInput(String(parseInt(day)));
                setDisplayDate(`${day}/${month}/${year}`);
              }
            }}
            className="absolute right-2 opacity-0 w-6 h-6 cursor-pointer"
            style={{ colorScheme: 'light' }}
          />
          <svg className="absolute right-2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
      </td>
      <td className="px-3 py-2 border border-gray-300 relative">
        <input
          ref={despesaInputRef}
          type="text"
          value={despesaSearch}
          onChange={(e) => {
            setDespesaSearch(e.target.value);
            setRowData(prev => ({ ...prev, despesa: e.target.value, fornecedor_id: undefined }));
            setShowDespesaSuggestions(true);
          }}
          onKeyDown={(e) => pickSuggestionOnEnter(e, showDespesaSuggestions, opcoesDespesa.map(o => o.nome), despesaSearch,
            (nome) => { const o = opcoesDespesa.find(x => x.nome === nome); if (o) escolherDespesa(o); })}
          onFocus={() => setShowDespesaSuggestions(true)}
          onBlur={() => {
            setTimeout(() => {
              setShowDespesaSuggestions(false);
              handleDespesaBlur();
            }, 300);
          }}
          placeholder={soDeFornecedores ? 'fornecedor' : undefined}
          title={soDeFornecedores ? `A categoria ${raizEscolhida?.name} é só de fornecedores: a Despesa é um fornecedor do cadastro` : (rowData.fornecedor_id ? 'Fornecedor do cadastro' : undefined)}
          className={`w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 uppercase font-medium placeholder:normal-case placeholder:font-normal ${rowData.fornecedor_id ? 'pr-6' : ''} ${missingField === 'despesa' ? MISSING_FIELD_CLASS : ''}`}
        />
        {rowData.fornecedor_id && (
          <Truck size={13} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" aria-label="fornecedor do cadastro" />
        )}
        {showDespesaSuggestions && (opcoesDespesa.length > 0 || podeCriarFornecedor) && (
          <FloatingLayer anchor={despesaInputRef.current} align="stretch" minWidth={260} className="bg-white border border-gray-300 rounded-lg shadow-lg max-h-56 overflow-y-auto">
            {opcoesDespesa.map((o) => (
              <button
                key={`${o.fornecedorId || 'despesa'}-${o.nome}`}
                type="button"
                onMouseDown={(e) => { e.preventDefault(); escolherDespesa(o); }}
                className="w-full px-3 py-2 text-left hover:bg-red-50 text-sm font-medium flex items-start gap-2 whitespace-normal break-words"
              >
                {o.fornecedorId && <Truck size={13} className="mt-0.5 flex-shrink-0 text-gray-400" aria-label="fornecedor do cadastro" />}
                <span>{o.nome}</span>
              </button>
            ))}
            {podeCriarFornecedor && (
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); void criarFornecedor(); }}
                className="w-full px-3 py-2 text-left hover:bg-red-50 text-sm text-primary-700 border-t border-gray-100 flex items-start gap-2 whitespace-normal break-words"
              >
                <UserPlus size={13} className="mt-0.5 flex-shrink-0" />
                <span>{despesaSearch.trim() ? `Novo fornecedor "${despesaSearch.trim()}"…` : 'Novo fornecedor…'}</span>
              </button>
            )}
          </FloatingLayer>
        )}
      </td>
      <td className="px-3 py-2 border border-gray-300">
        {/* Item 298 (ajuste 7): a categoria com o mesmo visual e uso dos outros campos (texto, sugestões, Enter, "×") */}
        <QuickCategoryPicker
          categorias={categorias}
          value={rowData.categoria_id || undefined}
          onChange={(id) => setRowData(prev => ({ ...prev, categoria_id: id }))}
          tone="red"
          missing={missingField === 'categoria'}
          missingClass={MISSING_FIELD_CLASS}
        />
      </td>
      <td className="px-3 py-2 border border-gray-300 relative">
        <input
          ref={itemInputRef}
          type="text"
          value={itemSearch}
          onChange={(e) => {
            setItemSearch(e.target.value);
            setRowData({ ...rowData, item: e.target.value });
            setShowItemSuggestions(true);
          }}
          onKeyDown={(e) => pickSuggestionOnEnter(e, showItemSuggestions,
            availableItems.filter(item => item.toLowerCase().includes(itemSearch.toLowerCase())), itemSearch,
            (item) => { setItemSearch(item); setRowData({ ...rowData, item }); setShowItemSuggestions(false); })}
          onFocus={() => setShowItemSuggestions(true)}
          onBlur={() => {
            setTimeout(() => {
              setShowItemSuggestions(false);
            }, 300);
          }}
          className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 uppercase font-medium placeholder:normal-case placeholder:font-normal"
        />
        {showItemSuggestions && availableItems.filter(item =>
          item.toLowerCase().includes(itemSearch.toLowerCase())
        ).length > 0 && (
            <FloatingLayer anchor={itemInputRef.current} align="stretch" minWidth={260} className="bg-white border border-gray-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
              {availableItems.filter(item =>
                item.toLowerCase().includes(itemSearch.toLowerCase())
              ).map((item) => (
                <button
                  key={item}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setItemSearch(item);
                    setRowData({ ...rowData, item });
                    setShowItemSuggestions(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-red-50 text-sm font-medium"
                >
                  {item}
                </button>
              ))}
            </FloatingLayer>
          )}
      </td>
      <td className="px-3 py-2 border border-gray-300">
        <div className="relative w-full">
          <div className="relative flex items-center">
            <input
              ref={projectInputRef}
              type="text"
              value={projectSearch}
              onChange={(e) => {
                setProjectSearch(e.target.value);
                setShowProjectSuggestions(true);
                // SE DIGITAR ALGO NOVO, LIMPA O ID (VIRA AVULSO)
                if (rowData.projeto_id) {
                  setRowData(prev => ({ ...prev, projeto_id: undefined }));
                }
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !showProjectSuggestions || searchFilteredProjects.length === 0) return;
                e.preventDefault();
                const exact = searchFilteredProjects.find(p => (p.nome_project || '').toLowerCase() === projectSearch.trim().toLowerCase());
                const project = exact || searchFilteredProjects[0];
                setProjectSearch(project.nome_project || '');
                setRowData(prev => ({ ...prev, projeto_id: project.id }));
                setShowProjectSuggestions(false);
              }}
              onFocus={() => setShowProjectSuggestions(true)}
              onBlur={() => {
                setTimeout(() => setShowProjectSuggestions(false), 300);
              }}
              placeholder=""
              className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 pr-6"
            />

            <ChevronDown
              size={14}
              className="absolute right-1 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />

            {projectSearch && (
              <button
                type="button"
                onClick={() => {
                  setProjectSearch('');
                  setRowData(prev => ({ ...prev, projeto_id: undefined, projeto_avulso: undefined }));
                }}
                className="absolute right-5 p-0.5 text-gray-400 hover:text-gray-600 rounded"
                title="Limpar projeto"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {showProjectSuggestions && (searchFilteredProjects.length > 0) && (
            <FloatingLayer anchor={projectInputRef.current} align="stretch" minWidth={260} className="bg-white border border-gray-300 rounded-lg shadow-xl max-h-48 overflow-y-auto"><ul>
              {searchFilteredProjects.map((project) => (
                <li
                  key={project.id}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setProjectSearch(project.nome_project || '');
                    setRowData(prev => ({ ...prev, projeto_id: project.id }));
                    setShowProjectSuggestions(false);
                  }}
                  className="px-3 py-2 hover:bg-red-50 cursor-pointer text-sm border-b last:border-0 border-gray-100"
                >
                  <div className="font-medium text-gray-900">{project.nome_project || '-'}</div>
                </li>
              ))}
            </ul></FloatingLayer>
          )}
        </div>
      </td>
      <td className="px-3 py-2 border border-gray-300">
        {/* Item 298 (R5-2): valor do jeito brasileiro — "1,5" é um real e cinquenta, "1.234,56" vale inteiro */}
        <ValorInput
          value={rowData.valor}
          onChange={(valor) => setRowData(prev => ({ ...prev, valor }))}
          className={`w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 ${missingField === 'valor' ? MISSING_FIELD_CLASS : ''}`}
        />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <input
          type="checkbox"
          checked={rowData.pago || false}
          onChange={(e) => {
            setRowData({ ...rowData, pago: e.target.checked });
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="w-4 h-4 text-red-600 rounded focus:ring-1 focus:ring-red-500 cursor-pointer"
        />
      </td>
      <td className="px-3 py-2 border border-gray-300">
        <input
          type="text"
          value={rowData.observacao || ''}
          onChange={(e) => setRowData({ ...rowData, observacao: e.target.value })}
          className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 uppercase"
        />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <div className="flex items-center justify-center gap-1">
          <button
            onClick={handleSave}
            className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
            title="Salvar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </button>
          <button
            onClick={handleClear}
            className="p-1 text-gray-400 hover:text-gray-600 rounded transition-colors"
            title="Limpar campos"
          >
            <X size={20} />
          </button>
        </div>
      </td>
    </tr>
  );
});
EmptyDespesaRow.displayName = 'EmptyDespesaRow';

export default Despesas;
