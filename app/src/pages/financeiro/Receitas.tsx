import LoadErrorBanner from '../../components/ui/LoadErrorBanner.tsx';
import SemMetaNoMes from '../../components/finance/SemMetaNoMes.tsx';
import QuickCategoryPicker from '../../components/finance/QuickCategoryPicker.tsx';
import { joinWithE } from '../../utils/plural.ts'; // Item 274.25
import React, { forwardRef, useEffect, useImperativeHandle, useState, useRef } from 'react';
import FloatingLayer from '../../components/ui/FloatingLayer.tsx';
import PageLink from '../../components/ui/PageLink.tsx';
import { useViewMemory } from '../../hooks/useViewMemory.ts';
import { Trash2, Loader2, Clock, ChevronDown, X } from 'lucide-react';
import { Protect } from '../../components/auth/Protect.tsx';
import MonthSelector from '../../components/finance/MonthSelector.tsx';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { Categoria, categoryService } from '../../services/categoryService';
import { rootCategoryIdIn, CLASSIFICATION_LOCKED_HINT, STORED_CATEGORY_GONE_HINT, isAporteSociosCategory, APORTE_SEM_PROJETO_HINT, aportesRootIn, socioDaCategoria } from '../../utils/financeCategories.ts';
import { useSociosComNome } from '../../hooks/useSociosComNome.ts';
import { SOCIO_LABEL } from '../../utils/roleLabels.ts';
import { lancamentoDescricao } from '../../utils/lancamentoLabel.ts';
import { useNewSubcategoryConfirm, type SubcategoryNameConfirm } from '../../hooks/useNewSubcategoryConfirm.tsx';
import { newRowsBatchNotice } from '../../utils/newRowsBatch.ts';
import { usePaymentDateChoice } from '../../hooks/usePaymentDateChoice.tsx';
import { notAfterToday, todayISO, type PaymentDateSource } from '../../utils/paymentDate.ts';
import { projectService } from '../../services/projectService';
import { clientService } from '../../services/clientService';
import { supplierService } from '../../services/supplierService';
import { formatCurrency, formatDateBR } from '../../utils/currency';
import Notification, { NotificationType } from '../../components/ui/Notification';
import { useFinanceContext } from '../../contexts/FinanceContext';
import { Lancamento, editableLancamentoFields } from '../../services/lancamentoService.ts';
import AnexosManager from '../../components/finance/AnexosManager';
import { lancamentoPrevistoService } from '../../services/lancamentoPrevistoService';
import DeleteLancamentoModal, { type DeleteLancamentoResult } from '../../components/finance/DeleteLancamentoModal';
import { mensagemExclusao } from '../../utils/exclusaoLancamento.ts';
import ValorInput from '../../components/finance/ValorInput.tsx';
import { pagoEmOutroMes, dataDeCaixa } from '../../utils/dataDeCaixa.ts';
import { dayMonthBR } from '../../utils/paymentDate.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';

const MONTHS = [
  'JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN',
  'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'
];

const MINIMUM_EMPTY_ROWS = 5;
// Item 278.3-b: as linhas novas têm ids fixos (a tela fala com cada uma pela "alça" e as grava de cima para baixo)
const emptyRowIds = Array.from({ length: MINIMUM_EMPTY_ROWS }, (_, index) => `empty-${index}`);

// Interface compatível com Omit
interface Receita extends Omit<Lancamento, 'cliente' | 'projeto'> {
  cliente?: { nome_completo: string; id: string; email?: string };
  fornecedor?: { id: string; name: string } | null;
  projeto?: { nome_project: string; id: string; cliente_id?: string };
  projeto_avulso?: string | null;
}

interface ReceitaCreate {
  data: string;
  cliente_id: string;
  fornecedor_id?: string;
  categoria_id: string;
  subcategoria_id?: string;
  total: number;
  recebido: boolean;
  item: string;
  observacao?: string | null;
  project_id?: string;
  project_avulso?: string | null;
  clientOrReceiptName?: string;
  /** Item 305, Bloco 48: a caixinha "Entra na saúde do projeto?" (só a desmarcada vai) */
  entra_saude_projeto?: boolean;
  /** Item 1 (Bloco 56): o aporte de um sócio — vai em Aportes dos sócios › [sócio], sem cliente e sem projeto */
  socio_profile_id?: string;
}

// Item 1 (Bloco 56): a etiqueta SÓCIO, na cor do sistema (a do cartão Sócios da Equipe)
const SocioTag: React.FC = () => (
  <span className="text-[10px] font-bold uppercase tracking-wide bg-primary-600 text-white px-1.5 py-0.5 rounded-full whitespace-nowrap" data-etiqueta-socio>{SOCIO_LABEL.singular}</span>
);

// Helper functions
const findCategoryInTree = (categoriaId: string, categories: Categoria[]): Categoria | undefined => {
  for (const cat of categories) {
    if (cat.id === categoriaId) return cat;
    if (cat.subcategorias && cat.subcategorias.length > 0) {
      const found = findCategoryInTree(categoriaId, cat.subcategorias);
      if (found) return found;
    }
  }
  return undefined;
};

const getCategoryById = (categoriaId: string | undefined, allCategories: Categoria[]): Categoria | undefined => {
  if (!categoriaId) return undefined;
  return findCategoryInTree(categoriaId, allCategories);
};

const getRootCategoryById = (categoriaId: string | undefined, allCategories: Categoria[]): Categoria | undefined => {
  const categoria = getCategoryById(categoriaId, allCategories);
  if (!categoria) return undefined;
  if (!categoria.parent_id) return categoria;
  const parent = getCategoryById(categoria.parent_id, allCategories);
  if (!parent) return categoria;
  if (!parent.parent_id) return parent;
  return getCategoryById(parent.parent_id, allCategories) || parent;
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

// --- FUNÇÃO DE SEGURANÇA PARA DATAS ---
// Garante que o dia não exceda o máximo do mês (ex: 30/02 -> 28/02)
const getSafeDate = (year: number, month: number, day: number) => {
  const maxDays = new Date(year, month, 0).getDate(); // Dia 0 do próximo mês = ultimo dia do mês atual
  const safeDay = Math.min(day, maxDays);

  return {
    dayStr: String(safeDay).padStart(2, '0'),
    fullDate: `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`
  };
};

const Receitas: React.FC = () => {
  const {
    receitas,
    categoriasReceitas,
    selectedYear,
    selectedMonth,
    loading,
    addLancamento,
    appendLancamentos,
    updateLancamento,
    setSelectedPeriod,
    getReceitaStats,
    getMetaDoMes,
    refreshData,
    refreshCategorias,
    loadError,
    loadErrorParts
  } = useFinanceContext();

  const [projetos, setProjetos] = useState<any[]>([]);

  const [loadIssues, setLoadIssues] = useState<string[]>([]); // Item 274.11: listas que não carregaram
  const [generationIssue, setGenerationIssue] = useState<string | null>(null); // Item 275.3: lançamentos automáticos não gerados
  const noteLoad = (name: string, ok: boolean) => setLoadIssues(prev => ok ? prev.filter(n => n !== name) : (prev.includes(name) ? prev : [...prev, name]));
  const [clientes, setClientes] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  // Item 1 (Bloco 56): os sócios do escritório (office_socios) com os nomes, para a coluna Cliente / Fornecedor
  const socios = useSociosComNome();
  // Item 304: o filtro de projeto continua ao voltar do projeto ou da ficha do cliente abertos pela lista
  const [selectedProject, setSelectedProject] = useViewMemory<string>('receitas:projeto', '');
  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [receitaToDelete, setReceitaToDelete] = useState<Lancamento | null>(null);
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  // Item 272.26: pergunta antes de criar a subcategoria de um projeto avulso digitado
  const { confirmSubcategoryName, startSubcategoryBatch, dialog: newSubcategoryDialog } = useNewSubcategoryConfirm();
  // Item 272.30: a data do recebimento ao marcar recebido (comum = a data do lançamento; programado = pergunta)
  const { choosePaymentDate, dialog: paymentDateDialog } = usePaymentDateChoice();

  useEffect(() => {
    loadProjects();
    loadClients();
  }, []);

  // Item 276.3: sem Fornecedores no plano, o seletor fica sem fornecedores (o nome já gravado nos lançamentos continua).
  // Revisão do 276 (resposta 3 do Pedro): o campo vira só "Cliente" e a categoria ligada a fornecedor grava o nome
  // digitado como cliente — nenhum fornecedor é criado pelo lançamento fora do plano
  const { has: planHas } = usePlan();
  const suppliersEnabled = planHas('suppliers');
  useEffect(() => {
    if (!suppliersEnabled) { setSuppliers([]); return; }
    if (categoriasReceitas.length > 0) {
      loadSuppliers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoriasReceitas, suppliersEnabled]);

  // Item 275.3 (A18): a geração automática do mês avisa na faixa quando algum lançamento previsto não foi gerado;
  // "Tentar de novo" refaz também a geração
  const generateMissingLancamentos = async () => {
    try {
      const result = await lancamentoPrevistoService.generateLancamentosForMonth(
        selectedYear,
        selectedMonth,
        'receita'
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

  const loadProjects = async () => {
    try {
      const result = await projectService.getProjectsByUser();
      noteLoad('os projetos', !!(result.success && result.data));
      if (result.success && result.data) {
        // Item 298 (ajuste 7): o cliente do projeto está em client_id (cliente_id é a coluna antiga — vários projetos só
        // têm a nova); arquivado entra na lista, mas não conta como "único projeto ativo"
        const mappedProjetos = result.data.map((project: any) => ({
          id: project.id,
          title: project.nome_project || '',
          nome_project: project.nome_project || '',
          client_id: project.client_id || project.cliente_id || '',
          cliente_id: project.client_id || project.cliente_id || '',
          category_id: project.categoria_id || '',
          archived: !!project.archived
        }));
        setProjetos(mappedProjetos);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
      noteLoad('os projetos', false);
    }
  };

  const loadClients = async () => {
    try {
      const result = await clientService.getClientsByUser();
      noteLoad('os clientes', !!(result.success && result.data));
      if (result.success && result.data) {
        const mappedClientes = result.data.map((client: any) => ({
          id: client.id,
          name: client.nome_completo || client.nome || '',
          nome_completo: client.nome_completo || client.nome || '',
          email: client.email
        }));
        setClientes(mappedClientes);
      }
    } catch (error) {
      console.error('Error loading clients:', error);
      noteLoad('os clientes', false);
    }
  };

  const loadSuppliers = async () => {
    try {
      const [suppliersResult, lastCategoryResult] = await Promise.all([
        supplierService.getSuppliers(),
        supplierService.getLastCategoryPerSupplier()
      ]);
      noteLoad('os fornecedores', !!(suppliersResult.success && suppliersResult.data));
      if (suppliersResult.success && suppliersResult.data) {
        const lastCategoryMap = lastCategoryResult.success ? (lastCategoryResult.data || {}) : {};
        // Prioridade 2 (só se nunca usado): existe exatamente 1 categoria com a opção.
        const supplierCategories = categoriasReceitas.filter(c => !c.parent_id && c.link_to_supplier);
        const singleSupplierCategoryId = supplierCategories.length === 1 ? supplierCategories[0].id : undefined;

        const mappedSuppliers = suppliersResult.data.map((s: any) => {
          // Item 272.18: só sugere categoria que existe na lista (subcategoria → a principal, que é o que o seletor mostra)
          const suggestedCategoryId = rootCategoryIdIn(lastCategoryMap[s.id], categoriasReceitas) || singleSupplierCategoryId;
          const suggestedCategory = suggestedCategoryId ? categoriasReceitas.find(c => c.id === suggestedCategoryId) : undefined;
          return { id: s.id, name: s.name, suggestedCategoryId, suggestedCategoryName: suggestedCategory?.name };
        });
        setSuppliers(mappedSuppliers);
      }
    } catch (error) {
      console.error('Error loading suppliers:', error);
      noteLoad('os fornecedores', false);
    }
  };

  // Item 278.3-b: conferir (campos, categoria do escritório, nome novo do projeto avulso — com a pergunta) e gravar ficam
  // separados, para o "um Enter grava todas as linhas" fazer todas as perguntas antes de gravar qualquer linha
  type ReceitaPrepared = { ok: true; avulsoName: string | null; newSupplierName?: string | null; supplierId?: string } | { ok: false; back: true } | { ok: false; back?: false; message: string };
  const hasRequiredReceita = (receitaData: any) =>
    !!(receitaData.data && receitaData.categoria_id && receitaData.total && receitaData.clientOrReceiptName);

  const prepareReceita = async (receitaData: any, confirmName: SubcategoryNameConfirm): Promise<ReceitaPrepared> => {
    if (!hasRequiredReceita(receitaData)) return { ok: false, message: 'Preencha todos os campos obrigatórios' };

    // Item 272.18: só grava categoria financeira que existe NESTE escritório e é de receita (o banco recusava com 23503)
    const categoryCheck = await categoryService.checkLancamentoCategory(receitaData.categoria_id, 'receita');
    if (!categoryCheck.ok) {
      await refreshCategorias();
      return { ok: false, message: categoryCheck.error || 'Escolha a categoria.' };
    }

    // Item 1 (Bloco 56): o aporte do sócio vai em Aportes › [sócio] (ao gravar), sem cliente e sem projeto
    if (receitaData.socio_profile_id) return { ok: true, avulsoName: null };
    const selectedCategory = getCategoryById(receitaData.categoria_id, categoriasReceitas);
    const isRootCategory = selectedCategory && !selectedCategory.parent_id;
    const isSupplierCategory = suppliersEnabled && !!selectedCategory?.link_to_supplier;
    // Item 298 (R5-1): o filtro "Projeto" do alto da tela é só filtro — o projeto da receita é o da linha
    const projectId = receitaData.project_id;
    const nomeDigitado = String(receitaData.clientOrReceiptName || '').trim();

    // Item 298 (R5-6, resposta 3): categoria vinculada a fornecedor — o campo é o FORNECEDOR do cadastro. Um nome de
    // cliente cadastrado é recusado; um nome novo cria o fornecedor só depois de confirmar (antes criava em silêncio,
    // inclusive com o nome de um cliente)
    if (isSupplierCategory && !receitaData.fornecedor_id) {
      // Item 303: o nome inteiro de um fornecedor do cadastro, gravado antes de a linha reconhecer (Enter logo depois de
      // digitar), é esse fornecedor — antes perguntava se era para criar um fornecedor que já existe
      const fornecedorComEsseNome = suppliers.find((s: any) => (s.name || '').trim().toUpperCase() === nomeDigitado.toUpperCase());
      if (fornecedorComEsseNome) return { ok: true, avulsoName: null, supplierId: fornecedorComEsseNome.id };
      const clienteComEsseNome = clientes.find(c => (c.nome_completo || '').trim().toUpperCase() === nomeDigitado.toUpperCase());
      if (clienteComEsseNome) {
        return { ok: false, message: `"${nomeDigitado}" é um cliente cadastrado. Na categoria ${selectedCategory?.name} o campo é o fornecedor — escolha um fornecedor da lista ou digite um nome novo.` };
      }
      const criar = await systemDialogs.confirm(
        `"${nomeDigitado}" não está no cadastro de fornecedores. Criar o fornecedor e lançar a receita nele?`,
        { title: 'Fornecedor novo', confirmLabel: 'Criar fornecedor', cancelLabel: 'Voltar e corrigir' }
      );
      if (!criar) return { ok: false, back: true };
      return { ok: true, avulsoName: null, newSupplierName: nomeDigitado };
    }
    // categoria comum com um fornecedor escolhido na lista: não se cruzam (antes virava "cliente avulso" com o nome dele)
    if (!isSupplierCategory && receitaData.fornecedor_id) {
      const vinculadas = categoriasReceitas.filter(c => !c.parent_id && c.link_to_supplier).map(c => c.name);
      return { ok: false, message: `"${nomeDigitado}" é um fornecedor. Receita de fornecedor entra numa categoria vinculada a fornecedor${vinculadas.length ? ` (${vinculadas.join(', ')})` : ''}; para um cliente, escolha o cliente.` };
    }
    // Item 272.26: o projeto avulso digitado vira subcategoria — se ainda não existe, pergunta antes de criar (e oferece o
    // nome parecido); "Voltar e corrigir" não salva e a linha continua preenchida
    if (!isSupplierCategory && isRootCategory && !(projectId && receitaData.cliente_id) && receitaData.project_avulso) {
      const avulsoName = await confirmName(categoriasReceitas, receitaData.categoria_id, receitaData.project_avulso);
      if (avulsoName === null) return { ok: false, back: true };
      return { ok: true, avulsoName };
    }
    return { ok: true, avulsoName: null };
  };

  const persistReceita = async (receitaData: any, prepared: { avulsoName: string | null; newSupplierName?: string | null; supplierId?: string }): Promise<{ ok: true; lancamento?: Lancamento } | { ok: false; message: string }> => {
    let finalCategoryId = receitaData.categoria_id;
    let fornecedorId: string | null = receitaData.fornecedor_id || prepared.supplierId || null;
    let projetoAvulsoFinal: string | null = receitaData.project_avulso || null;

    try {
      const selectedCategory = getCategoryById(receitaData.categoria_id, categoriasReceitas);
      const isRootCategory = selectedCategory && !selectedCategory.parent_id;
      const isSupplierCategory = suppliersEnabled && !!selectedCategory?.link_to_supplier;
      // Item 1 (Bloco 56): o aporte do sócio — Aportes dos sócios › [sócio] (acha, adota ou cria pelo banco)
      const socioId: string | null = receitaData.socio_profile_id || null;

      if (socioId) {
        const raiz = aportesRootIn(categoriasReceitas);
        if (!raiz) return { ok: false, message: 'A categoria "Aportes dos sócios" não foi encontrada.' };
        const sub = await categoryService.ensureSocioAporte(raiz.id, socioId);
        if (!sub.success || !sub.data) return { ok: false, message: sub.error || 'Não foi possível preparar o aporte do sócio.' };
        finalCategoryId = sub.data.id;
        projetoAvulsoFinal = null;
      } else if (isSupplierCategory) {
        // Investigação 8, Etapa 3 — fornecedor é CADASTRO, não subcategoria. Item 298: o fornecedor novo só nasce depois
        // da confirmação feita na conferência (prepareReceita); nunca cria subcategoria aqui.
        if (!fornecedorId) {
          if (!prepared.newSupplierName) return { ok: false, message: 'Escolha o fornecedor.' };
          const supplierResult = await supplierService.findOrCreateSupplier(prepared.newSupplierName);
          if (supplierResult.success && supplierResult.data) {
            fornecedorId = supplierResult.data.id;
          } else {
            return { ok: false, message: supplierResult.error || 'Erro ao registrar fornecedor' };
          }
        }
      } else if (isRootCategory) {
        // Comportamento de hoje, intocado — só entra pra categorias SEM link_to_supplier.
        const projectId = receitaData.project_id; // Item 298 (R5-1): nunca o filtro do alto da tela

        if (projectId && receitaData.cliente_id) {
          // Item 298 (R5-27): a receita do projeto cadastrado vai para Tipo › Cliente › PROJETO (a estrutura do Novo
          // Projeto); antes criava um segundo galho Tipo › PROJETO e gravava nele
          const project = projetos.find(p => p.id === projectId);
          const client = clientes.find(c => c.id === receitaData.cliente_id);
          if (project && client) {
            const branch = await categoryService.ensureProjectBranch(finalCategoryId, client.nome_completo || client.name || '', project.nome_project || '');
            if (branch.success && branch.data) {
              finalCategoryId = branch.data.id;
            }
          }
        }
        else if (prepared.avulsoName) {
          // o nome já foi confirmado na conferência (Item 272.26)
          projetoAvulsoFinal = prepared.avulsoName;
          const avulsoSubResult = await categoryService.createSubcategory(prepared.avulsoName, finalCategoryId);
          if (avulsoSubResult.success && avulsoSubResult.data) {
            finalCategoryId = avulsoSubResult.data.id;
          }
        }
      }

      const lancamentoData = {
        // Item 271.8 (BUG-26): sem "item", a descrição recebe o nome do recibo/cliente digitado (antes ficava vazia)
        descricao: receitaData.item || receitaData.clientOrReceiptName || '',
        valor: receitaData.total || 0,
        tipo: 'receita' as const,
        data_transacao: receitaData.data,
        categoria_id: finalCategoryId,
        pago: receitaData.recebido || false,
        data_pagamento: receitaData.recebido ? receitaData.data : null, // Item 272.30: lançamento comum recebido = a data do próprio lançamento
        fornecedor_id: isSupplierCategory && !socioId ? fornecedorId : null,
        cliente_id: isSupplierCategory || socioId ? null : (receitaData.cliente_id || null),
        // Item 1 (Bloco 56): no aporte, o nome do sócio fica como texto (o sócio é o da categoria)
        cliente_avulso: isSupplierCategory && !socioId ? null : (receitaData.cliente_id && !socioId ? null : (receitaData.clientOrReceiptName || null)),
        projeto_id: socioId ? null : (receitaData.project_id || null), // Item 298 (R5-1): o filtro "Projeto" nunca entra na gravação
        projeto_avulso: projetoAvulsoFinal,
        observacao: receitaData.observacao || null,
        // Item 305, Bloco 48: a receita do projeto desmarcada em "Entra na saúde do projeto?" (só a desmarcada vai)
        ...(!socioId && receitaData.entra_saude_projeto === false && (receitaData.project_id || projetoAvulsoFinal) ? { entra_saude_projeto: false } : {})
      };

      // Item 278.3-c: grava sem pôr na lista — a tela põe depois, junto com a limpeza da linha (um redesenho só)
      const result = await addLancamento(lancamentoData, { deferListUpdate: true });
      return result.success ? { ok: true, lancamento: result.data } : { ok: false, message: result.error || 'Erro ao criar receita' };
    } catch (error: any) {
      return { ok: false, message: error.message || 'Erro ao criar receita' };
    }
  };

  // Item 278.3-b: as linhas novas (a tela fala com cada uma pela "alça") e a trava única do lote
  const newRowRefs = useRef<Record<string, NewReceitaRowHandle | null>>({});
  const batchRef = useRef(false);

  // Item 298 (R5-3): "Orçamento atualizado." só quando o mês tem meta ou programado e o plano tem Orçamento
  const temOrcamentoNoMes = planHas('finance_budget') && getMetaDoMes('receita').meta > 0;
  const savedMessage = temOrcamentoNoMes ? 'Receita salva! Orçamento atualizado.' : 'Receita salva!';

  // Item 272.18: devolve se gravou — a linha nova só é limpa quando a receita foi salva. É o ✓ de uma linha: grava só ela.
  const handleCreateReceita = async (receitaData: any): Promise<boolean> => {
    if (batchRef.current) return false; // o lote está gravando esta e as outras linhas
    if (!hasRequiredReceita(receitaData)) return false;
    const prepared = await prepareReceita(receitaData, confirmSubcategoryName);
    if (!prepared.ok) {
      if (!prepared.back) setNotification({ type: 'error', message: prepared.message });
      return false;
    }
    const saved = await persistReceita(receitaData, prepared);
    if (saved.ok) {
      // Item 278.3-c: primeiro as categorias, depois a lista e a limpeza da linha no mesmo redesenho (sem a "piscada")
      await refreshCategorias(); // Item 272.25: a subcategoria do projeto pode ter sido criada
      if (saved.lancamento) appendLancamentos([saved.lancamento]);
      setNotification({ type: 'success', message: savedMessage });
      return true;
    }
    setNotification({ type: 'error', message: saved.message });
    await refreshCategorias(); // Item 272.25: a subcategoria pode ter sido criada mesmo se o lançamento falhou
    return false;
  };

  // Item 278.3-b — Enter em qualquer linha nova grava TODAS as preenchidas (as mesmas regras de Despesas): de cima para
  // baixo, uma de cada vez; em branco é ignorada; incompleta fica com o campo em vermelho; as perguntas de nome novo vêm
  // antes de gravar; erro numa linha não para as outras. Item 278.3-c: as gravadas entram na lista e ficam vazias juntas,
  // num redesenho só no fim. Um aviso só.
  const handleSaveAllNewRows = async () => {
    if (batchRef.current) return;
    batchRef.current = true;
    const savedIds: string[] = [];
    const savedItems: Lancamento[] = [];
    let notice: ReturnType<typeof newRowsBatchNotice> = null;
    let focusId: string | undefined;
    try {
      const ids = emptyRowIds;
      const ready: { id: string; payload: ReceitaCreate }[] = [];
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
      const confirmInBatch = startSubcategoryBatch(categoriasReceitas);
      const planned: { id: string; payload: ReceitaCreate; prepared: { avulsoName: string | null; newSupplierName?: string | null; supplierId?: string } }[] = [];
      const backIds: string[] = [];
      const failed: { id: string; message: string }[] = [];
      for (const r of ready) {
        const prepared = await prepareReceita(r.payload, confirmInBatch);
        if (prepared.ok) planned.push({ id: r.id, payload: r.payload, prepared });
        else if (prepared.back) backIds.push(r.id);
        else failed.push({ id: r.id, message: prepared.message });
      }

      // 2) grava uma de cada vez. Item 278.3-c: a lista e a limpeza das linhas gravadas ficam para o fim, num redesenho só
      // (antes cada linha gravada redesenhava a lista e empurrava as de baixo — a "piscada" com várias linhas)
      for (const p of planned) {
        const result = await persistReceita(p.payload, p.prepared);
        if (result.ok) {
          savedIds.push(p.id);
          if (result.lancamento) savedItems.push(result.lancamento);
        } else {
          failed.push({ id: p.id, message: result.message });
        }
      }
      if (savedIds.length > 0) await refreshCategorias(); // Item 272.25 — uma vez só, antes de mostrar as linhas na lista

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

  // Item 272.24: depois de salvo, a classificação (Categoria, Projeto e Cliente/Fornecedor) não se edita — a edição
  // manda só o nome do lançamento, data, valor, recebido (com a data do recebimento) e observação
  const handleUpdateReceita = async (id: string, updates: ReceitaRowEdit) => {
    if (savingIds.has(id)) return;
    setSavingIds(prev => new Set(prev).add(id));

    try {
      const result = await updateLancamento(id, editableLancamentoFields({
        descricao: updates.descricao,
        observacao: updates.observacao,
        valor: updates.valor,
        data_transacao: updates.data || undefined,
        pago: updates.pago,
        data_pagamento: updates.pago ? updates.data_pagamento : undefined,
        entra_saude_projeto: updates.entra_saude_projeto // Item 305, Bloco 48 (só quando mudou)
      }));

      if (result.success) {
        await refreshCategorias(); // Item 272.25: recarrega a lista de categorias depois de salvar na linha
        setNotification({ type: 'success', message: 'Receita atualizada!' });
      } else {
        setNotification({ type: 'error', message: result.error || 'Erro ao atualizar receita' });
      }
    } catch (error: any) {
      setNotification({ type: 'error', message: error.message || 'Erro ao atualizar receita' });
    } finally {
      setSavingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(id);
        return newSet;
      });
    }
  };

  // Item 272.30: a caixinha Recebido da lista grava a data do recebimento pela regra nova
  const handleTogglePagoReceita = async (receita: Lancamento, checked: boolean) => {
    if (!checked) {
      await handleUpdateReceita(receita.id, { pago: false });
      return;
    }
    const dataPagamento = await choosePaymentDate({ tipo: 'receita', data_transacao: receita.data_transacao, orcamento_origem_id: receita.orcamento_origem_id });
    if (dataPagamento === null) return;
    await handleUpdateReceita(receita.id, { pago: true, data_pagamento: dataPagamento });
  };

  const handleEditReceita = (id: string) => {
    const receita = receitas.find(r => r.id === id);
    if (!receita) return;
    setEditingId(id);
  };

  const handleDeleteReceita = (id: string) => {
    const receita = receitas.find(r => r.id === id);
    if (!receita) return;
    setReceitaToDelete(receita);
    setDeleteModalOpen(true);
  };

  const handleDeleteSuccess = (result: DeleteLancamentoResult) => {
    setNotification({ type: result.mode !== 'current' && result.deletedCount === 0 ? 'warning' : 'success', message: mensagemExclusao(result, 'receita') });
    refreshData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Carregando receitas...</p>
        </div>
      </div>
    );
  }

  // Item 298 (R5-1, resposta 2): com um projeto escolhido, a lista E os cartões mostram só aquele projeto
  const doProjeto = (l: { projeto_id?: string | null }) => !selectedProject || l.projeto_id === selectedProject;
  const projetoFiltrado = selectedProject ? projetos.find(p => p.id === selectedProject) : null;
  const receitasVisiveis = receitas.filter(doProjeto);
  // Item 298 (D1, resposta 10): "Recebidas" = recebidas no mês pela data do recebimento (pode incluir uma receita de
  // outro mês recebida neste — a lista continua pelo vencimento e marca "recebido em dd/mm")
  const stats = getReceitaStats(doProjeto);
  // Item 298 (D5 / ajuste 5): a mesma conta da página Orçamento (só a meta definida; realizado pelos pagos no mês)
  const metaMes = getMetaDoMes('receita');
  const emptyRows = emptyRowIds.map(id => ({ id, isEmpty: true }));
  const nomeDoMes = new Date(selectedYear, selectedMonth - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      {(loadError || loadIssues.length > 0) && (
        <LoadErrorBanner what={joinWithE([...loadErrorParts, ...loadIssues])} onRetry={() => { refreshData(); loadProjects(); loadClients(); loadSuppliers(); }} />
      )}
      {/* Item 298 (R5-19): a geração dos lançamentos automáticos é "gerar", não "carregar" */}
      {generationIssue && <LoadErrorBanner what={generationIssue} action="gerar" onRetry={generateMissingLancamentos} />}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 border-b border-gray-200">
          <div className="p-3 sm:p-6 border-r border-gray-200 min-w-0" title="Recebidas neste mês, pela data do recebimento, sem as categorias Fora da DRE (aportes, empréstimos) — a mesma conta do Painel. Pode incluir uma receita de outro mês recebida agora (ela aparece na lista do mês dela, com “recebido em”)">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">Receitas Recebidas</div>
            <div className="text-[clamp(1rem,1.5vw,1.5rem)] font-bold text-gray-900 whitespace-nowrap">{formatCurrency(stats.totalRecebido)}</div>
            {/* Item 298 (ajuste 1): o Fora da DRE (aportes) fica numa nota, fora do cartão */}
            {stats.foraDre > 0 && <div className="text-xs text-gray-500 mt-1 whitespace-nowrap" title="Recebido no mês em categorias Fora da DRE — entra no caixa, não na receita">+ {formatCurrency(stats.foraDre)} fora da DRE</div>}
          </div>
          <div className="p-3 sm:p-6 border-r border-gray-200 min-w-0" title="Pendentes com vencimento neste mês">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">Receitas a Receber</div>
            <div className="text-[clamp(1rem,1.5vw,1.5rem)] font-bold text-gray-900 whitespace-nowrap">{formatCurrency(stats.totalAReceber)}</div>
          </div>
          <div className="p-3 sm:p-6 border-r border-gray-200 min-w-0" title="Recebidas no mês (sem Fora da DRE) + pendentes do mês">
            <div className="text-xs sm:text-sm text-gray-600 mb-1">Total Receitas</div>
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
          <div className="p-3 sm:p-6 min-w-0" title="Recebidas no mês (pela data do recebimento) ÷ meta do mês — a mesma conta da página Orçamento">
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700">Ano:</label>
              <input
                type="number"
                value={selectedYear}
                onChange={(e) => setSelectedPeriod(Number(e.target.value), selectedMonth)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 w-24"
              />
            </div>
            <div className="flex items-center gap-2 flex-1 min-w-0 max-w-md">
              <label className="text-sm font-medium text-gray-700">Projeto:</label>
              <select
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="">Todos os Projetos</option>
                {projetos.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.nome_project}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {/* Item 298 (R5-1, resposta 2): o filtro é só filtro — lista e cartões do projeto; a receita nova fica com o projeto da linha */}
          {projetoFiltrado && (
            <p className="mt-2 text-xs text-gray-600">
              Mostrando: <span className="font-medium text-gray-900">{projetoFiltrado.nome_project}</span> — só as receitas deste projeto (lista e cartões). As receitas novas ficam com o projeto escolhido na linha.
            </p>
          )}
        </div>

        {/* Item 283.9: no celular, o seletor de mês (a faixa JAN…DEZ ficava espremida e vazava em 360). Item 298 (R5-11): a
            mesma régua do aviso do celular (abaixo de 768 px) */}
        <MonthSelector year={selectedYear} month={selectedMonth} onChange={setSelectedPeriod} tone="green" className="md:hidden border-b border-gray-200" />
        <div className="hidden md:flex border-b border-gray-200">
          {MONTHS.map((month, index) => (
            <button
              key={month}
              onClick={() => setSelectedPeriod(selectedYear, index + 1)}
              className={`flex-1 py-3 text-sm font-medium transition-colors ${selectedMonth === index + 1
                ? 'bg-green-600 text-white'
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
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-48">{suppliersEnabled ? 'Cliente / Fornecedor' : 'Cliente'}</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-44">Projeto</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300">Categoria</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-28">Valor</th>
                <th className="px-3 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-24">Recebido</th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300">Observação</th>
                <th className="px-3 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-20">Anexos</th>
                <th className="hidden md:table-cell px-3 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider border border-gray-300 w-20">Ações</th>
              </tr>
            </thead>
            <tbody>
              {/* Item 298 (R5-9): o mês sem receitas diz isso, em vez de só as linhas em branco */}
              {receitasVisiveis.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-4 text-sm text-gray-500 border border-gray-300 text-center">
                    Nenhuma receita em {nomeDoMes} de {selectedYear}{projetoFiltrado ? ` para ${projetoFiltrado.nome_project}` : ''}.
                  </td>
                </tr>
              )}
              {receitasVisiveis.map((receita) => (
                editingId === receita.id ? (
                  <EditableReceitaRow
                    key={receita.id}
                    receita={receita as Receita}
                    categorias={categoriasReceitas}
                    choosePaymentDate={choosePaymentDate}
                    onSave={(updates) => {
                      handleUpdateReceita(receita.id, updates);
                      setEditingId(null);
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <tr key={receita.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-sm text-gray-900 border border-gray-300">
                      {formatDateBR(receita.data_transacao)}
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-900 border border-gray-300 uppercase">
                      <div className="flex items-center gap-2">
                        {/* Item 298 (R5-8): sem cliente nem fornecedor, "—" (antes repetia o nome da categoria) */}
                        {/* Item 304: o cliente cadastrado abre a ficha dele (o fornecedor e o nome digitado ficam texto) */}
                        {!(receita as Receita).fornecedor && (receita as Receita).cliente?.id
                          ? <PageLink to={`/clients/${(receita as Receita).cliente!.id}`} title="Abrir a ficha do cliente">{(receita as Receita).cliente!.nome_completo}</PageLink>
                          : <span>{(receita as Receita).fornecedor?.name || (receita as Receita).cliente?.nome_completo || (receita as Receita).cliente_avulso || '—'}</span>}
                        {socioDaCategoria(receita.categoria_id, categoriasReceitas) && <SocioTag />}
                        {receita.orcamento_origem_id && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-primary-100 text-primary-700" title="Lançamento gerado automaticamente">
                            <Clock className="w-3 h-3 mr-1" />
                            Auto
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-600 border border-gray-300">
                      {/* Item 304: o projeto cadastrado abre a página dele (o nome digitado ou de projeto excluído — id 'avulso' — fica texto) */}
                      {(receita as Receita).projeto?.id && (receita as Receita).projeto!.id !== 'avulso'
                        ? <PageLink to={`/projects/${(receita as Receita).projeto!.id}`} title="Abrir o projeto">{(receita as Receita).projeto!.nome_project}</PageLink>
                        : ((receita as Receita).projeto_avulso || '-')}
                      {/* Item 305, Bloco 48: a receita do projeto desmarcada em "Entra na saúde do projeto?" */}
                      {receita.entra_saude_projeto === false && (receita.projeto_id || receita.projeto_avulso) && (
                        <span className="ml-1.5 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 align-middle" title="Não entra na saúde do projeto (o recebido e o % do contrato; o portal do cliente)">fora da saúde</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-sm border border-gray-300 uppercase">
                      {getRootCategoryById(receita.categoria_id, categoriasReceitas)?.name || '-'}
                    </td>
                    <td className="px-3 py-2 text-sm font-medium text-gray-900 border border-gray-300">
                      {formatCurrency(Number(receita.valor) || 0)}
                    </td>
                    <td className="px-3 py-2 text-center border border-gray-300">
                      <div className="flex items-center justify-center gap-2">
                        <input
                          type="checkbox"
                          checked={receita.pago}
                          title={receita.pago && receita.data_pagamento ? `Recebido em ${new Date(receita.data_pagamento + 'T00:00:00').toLocaleDateString('pt-BR')}` : undefined}
                          onChange={(e) => { void handleTogglePagoReceita(receita, e.target.checked); }}
                          disabled={savingIds.has(receita.id)}
                          className={`w-4 h-4 text-green-600 rounded focus:ring-2 focus:ring-green-500 ${savingIds.has(receita.id) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                        />
                        {savingIds.has(receita.id) && (
                          <Loader2 className="w-4 h-4 text-green-600 animate-spin" />
                        )}
                      </div>
                      {/* Item 298 (resposta 10): recebido em outro mês — conta nos cartões do mês do recebimento */}
                      {pagoEmOutroMes(receita) && (
                        <div className="text-[10px] leading-tight text-gray-500 mt-0.5">recebido em {dayMonthBR(dataDeCaixa(receita))}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-600 border border-gray-300 uppercase">
                      {/* Item 271 rev2 (271.8): sem descrição mostra "—" (o cliente já está na coluna ao lado) */}
                      {formatObservacao((receita.descricao || '').trim() || '\u2014', receita.observacao)}
                    </td>
                    <td className="px-3 py-2 text-center border border-gray-300">
                      <AnexosManager lancamentoId={receita.id} onAnexosChange={refreshData} />
                    </td>
                    <td className="hidden md:table-cell px-3 py-2 text-center border border-gray-300">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => handleEditReceita(receita.id)}
                          className="p-1 text-green-600 hover:bg-green-50 rounded"
                          title="Editar"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDeleteReceita(receita.id)}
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
                <EmptyReceitaRow
                  key={emptyRow.id}
                  ref={(el) => { newRowRefs.current[emptyRow.id] = el; }}
                  onEnterAll={handleSaveAllNewRows}
                  categorias={categoriasReceitas}
                  projects={projetos}
                  clients={clientes}
                  suppliers={suppliers}
                  suppliersEnabled={suppliersEnabled}
                  socios={socios}
                  onSave={handleCreateReceita}
                  onError={(message) => setNotification({ type: 'error', message })}
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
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

      <DeleteLancamentoModal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setReceitaToDelete(null);
        }}
        lancamento={receitaToDelete}
        onSuccess={handleDeleteSuccess}
      />
    </div>
  );
};

// Item 272.24: o que a edição de uma receita salva pode mudar (a classificação fica travada)
interface ReceitaRowEdit {
  data?: string;
  valor?: number;
  pago?: boolean;
  data_pagamento?: string | null;
  observacao?: string;
  descricao?: string;
  entra_saude_projeto?: boolean;
}

interface EditableReceitaRowProps {
  receita: Receita;
  categorias: Categoria[];
  choosePaymentDate: (l: PaymentDateSource) => Promise<string | null>; // Item 272.30
  onSave: (updates: ReceitaRowEdit) => void;
  onCancel: () => void;
}

const EditableReceitaRow: React.FC<EditableReceitaRowProps> = ({
  receita,
  categorias,
  choosePaymentDate,
  onSave,
  onCancel
}) => {
  // Item 272.24: depois de salvo, Cliente/Fornecedor, Projeto e Categoria ficam só para leitura (como na lista);
  // editáveis: data, valor, recebido (com a data do recebimento), observação e anexos. Item 272.28: o "Nome do
  // lançamento" saiu da tela (nasceu do engano da janela que nunca abre); o preenchimento automático continua por baixo
  const rootName = getRootCategoryById(receita.categoria_id, categorias)?.name || '';
  const categoryGone = !!receita.categoria_id && !rootCategoryIdIn(receita.categoria_id, categorias);
  const originName = receita.fornecedor?.name || receita.cliente?.nome_completo || receita.cliente_avulso || '';
  const projectName = receita.projeto?.nome_project || receita.projeto_avulso || '';
  const originalNome = (receita.descricao || '').trim();
  // Item 305, Bloco 48: a caixinha "Entra na saúde do projeto?" — só com projeto e numa categoria que entra na saúde
  const temProjeto = !!(receita.projeto_id || receita.projeto_avulso);
  const categoriaForaDaSaude = !!getRootCategoryById(receita.categoria_id, categorias)?.exclude_from_project_health;
  const [entraSaude, setEntraSaude] = useState(receita.entra_saude_projeto !== false);

  const [rowData, setRowData] = useState<ReceitaRowEdit>({
    data: receita.data_transacao,
    valor: receita.valor,
    pago: receita.pago,
    data_pagamento: receita.data_pagamento || (receita.pago ? notAfterToday(receita.data_transacao) : ''), // Item 272.30: recebido sem data (antigo) = a data do lançamento
    observacao: receita.observacao || ''
  });

  const [dayInput, setDayInput] = useState(() => {
    if (receita.data_transacao) {
      const [, , day] = receita.data_transacao.split('-');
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
      observacao: rowData.observacao,
      entra_saude_projeto: temProjeto && entraSaude !== (receita.entra_saude_projeto !== false) ? entraSaude : undefined,
      // Item 272.28: sem campo na tela — receita sem nome ganha o de Cliente/Fornecedor (regra do 271.8) ou, sem eles,
      // o da categoria, para os alertas de vencimento; receita com nome fica como está
      descricao: originalNome
        ? undefined
        : (lancamentoDescricao({
          descricao: '',
          fornecedor: receita.fornecedor ?? null,
          cliente: receita.cliente ?? null,
          cliente_avulso: receita.cliente_avulso,
          projeto_avulso: receita.projeto_avulso
        }) || rootName || undefined)
    });
  };

  const lockedCell = 'px-3 py-2 text-sm border border-gray-300 bg-gray-100 text-gray-500 cursor-not-allowed';

  return (
    <>
    <tr className="hover:bg-gray-50 bg-green-50">
      <td className="px-3 py-2 border border-gray-300 relative">
        <div className="relative">
          <input
            type="text"
            value={dayInput}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '');
              if (value === '' || (parseInt(value) >= 1 && parseInt(value) <= 31)) {

                // DATA CLAMPER: Corrige a data na edição
                // Como estamos editando, usamos a data original para pegar o ano/mês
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

                  // Se estourou (ex: 30), corrige visualmente (ex: 28)
                  if (parseInt(value) > parseInt(dayStr)) {
                    setDayInput(dayStr);
                  }
                }
              }
            }}
            placeholder="DD"
            className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 pr-7"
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
      <td className={`${lockedCell} uppercase`} title={CLASSIFICATION_LOCKED_HINT}>
        {originName || rootName || '-'}
        {socioDaCategoria(receita.categoria_id, categorias) && <span className="ml-1.5 align-middle"><SocioTag /></span>}
      </td>
      <td className={lockedCell} title={CLASSIFICATION_LOCKED_HINT}>
        {projectName || '-'}
      </td>
      <td className={`${lockedCell} uppercase`} title={CLASSIFICATION_LOCKED_HINT}>
        {rootName || '-'}
        {categoryGone && <p className="mt-1 text-[10px] leading-tight text-red-600 normal-case">{STORED_CATEGORY_GONE_HINT}</p>}
      </td>
      <td className="px-3 py-2 border border-gray-300">
        {/* Item 298 (R5-2): valor do jeito brasileiro — "1,5" é um real e cinquenta, "1.234,56" vale inteiro */}
        <ValorInput
          value={rowData.valor}
          onChange={(valor) => setRowData(prev => ({ ...prev, valor }))}
          className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500"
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
            const dataPagamento = await choosePaymentDate({ tipo: 'receita', data_transacao: rowData.data || receita.data_transacao, orcamento_origem_id: receita.orcamento_origem_id });
            if (dataPagamento === null) return;
            setRowData(prev => ({ ...prev, pago: true, data_pagamento: dataPagamento }));
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="w-4 h-4 text-green-600 rounded focus:ring-1 focus:ring-green-500 cursor-pointer"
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
          className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 uppercase"
        />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <AnexosManager lancamentoId={receita.id} />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <div className="flex items-center justify-center gap-1">
          <button
            onClick={handleSave}
            className="p-1 text-green-600 hover:bg-green-50 rounded transition-colors"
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
    <tr className="bg-green-50">
      <td colSpan={9} className="px-3 py-1.5 border border-gray-300">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          {rowData.pago && (
            <label className="flex items-center gap-2 text-xs text-gray-600">
              Data do recebimento
              <input
                type="date"
                value={rowData.data_pagamento || ''}
                max={todayISO()}
                onChange={(e) => setRowData({ ...rowData, data_pagamento: e.target.value })}
                className="px-2 py-0.5 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-green-500"
                style={{ colorScheme: 'light' }}
              />
            </label>
          )}
          {temProjeto && (
            <label className="flex items-center gap-2 text-xs text-gray-600" title={categoriaForaDaSaude ? 'A categoria inteira não entra na saúde do projeto (Financeiro › Categorias)' : 'Entra na saúde do projeto: o recebido e o % do contrato (no botão Financeiro do projeto e no portal do cliente). Desmarque, por exemplo, num reembolso de despesa.'}>
              <input
                type="checkbox"
                checked={!categoriaForaDaSaude && entraSaude}
                disabled={categoriaForaDaSaude}
                onChange={(e) => setEntraSaude(e.target.checked)}
                className="w-3.5 h-3.5 text-green-600 rounded focus:ring-1 focus:ring-green-500 disabled:opacity-50"
              />
              Entra na saúde do projeto
            </label>
          )}
          <span className="text-[11px] text-gray-500">{CLASSIFICATION_LOCKED_HINT}</span>
        </div>
      </td>
    </tr>
    </>
  );
};

interface EmptyReceitaRowProps {
  categorias: Categoria[];
  projects: any[];
  clients: any[];
  suppliers: any[];
  suppliersEnabled: boolean; // Item 303: com Fornecedores no plano, a categoria vinculada a fornecedor muda o campo
  socios: { id: string; nome: string }[]; // Item 1 (Bloco 56): os sócios do escritório, com a etiqueta SÓCIO
  onSave: (receita: ReceitaCreate) => Promise<boolean> | boolean | void; // Item 272.18: false = não gravou
  onEnterAll?: () => void; // Item 278.3-b: Enter grava todas as linhas novas preenchidas
  onError: (message: string) => void; // Item 298 (R5-9): o ✓ com a linha incompleta avisa, como o Enter
  selectedYear: number;
  selectedMonth: number;
}

// Item 278.3-b: o campo obrigatório que falta (fica em vermelho)
type ReceitaRowField = 'data' | 'nome' | 'categoria' | 'valor';
type ReceitaRowCollect =
  | { kind: 'blank' }
  | { kind: 'incomplete'; field: ReceitaRowField; label: string; message: string }
  | { kind: 'ready'; payload: ReceitaCreate };

/** Item 278.3-b: o que a tela faz com cada linha nova no "um Enter grava todas". */
interface NewReceitaRowHandle {
  collect: () => ReceitaRowCollect;
  markMissing: (field: ReceitaRowField | null) => void;
  clear: () => void;
  focusDay: () => void;
}

const MISSING_FIELD_CLASS = 'bg-red-50 ring-1 ring-inset ring-red-500';

const EmptyReceitaRow = forwardRef<NewReceitaRowHandle, EmptyReceitaRowProps>(({
  categorias,
  projects,
  clients,
  suppliers,
  suppliersEnabled,
  socios,
  onSave,
  onEnterAll,
  onError,
  selectedYear,
  selectedMonth
}, ref) => {
  const [rowData, setRowData] = useState<Partial<ReceitaCreate>>({
    recebido: false,
    project_id: undefined
  });
  // Item 305, Bloco 48: a categoria que não entra na saúde do projeto (as comissões) deixa a caixinha desmarcada e travada
  const categoriaForaDaSaude = !!(rowData.categoria_id && getRootCategoryById(rowData.categoria_id, categorias)?.exclude_from_project_health);
  // Item 1 (decisões do Pedro, 08 e 09/12/2026; Bloco 56): o "modo sócio" — existe se, e só se, há um sócio escolhido ou a
  // categoria é a "Aportes dos sócios" (pela marca). Nele: a coluna mostra só os sócios (com a categoria escolhida antes), o
  // Projeto fica desligado e vazio, a caixinha da saúde some, a linha não grava sem o sócio e vai sem projeto e sem cliente.
  // Sai pelo "×", escolhendo um cliente ou um fornecedor, ou trocando de categoria. A saída do campo e o Enter nunca trocam o
  // sócio escolhido por um cliente de mesmo nome.
  const categoriaDeAporte = isAporteSociosCategory(rowData.categoria_id, categorias);
  const aportesRoot = aportesRootIn(categorias);
  const modoSocio = categoriaDeAporte || !!rowData.socio_profile_id;
  const semModoSocio = (prev: Partial<ReceitaCreate>) => ({
    socio_profile_id: undefined as string | undefined,
    ...(isAporteSociosCategory(prev.categoria_id, categorias) ? { categoria_id: undefined as string | undefined } : {}),
  });

  const [isFilled, setIsFilled] = useState(false);
  // Item 272.18: a categoria do projeto escolhido não está entre as categorias de receita (não preenche — avisa)
  const [categoryHint, setCategoryHint] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [dayInput, setDayInput] = useState('');
  const [displayDate, setDisplayDate] = useState('');
  const dateInputRef = useRef<HTMLInputElement>(null);
  // Item 278.3 (M-7): Enter em qualquer campo salva a linha; depois de salvar, a linha volta vazia e o cursor vai para o
  // dia (ajuste do Pedro: sem copiar nada da linha anterior)
  const savingRef = useRef(false);
  const dayInputRef = useRef<HTMLInputElement>(null);
  // Item 278.3-b: campo que faltou no último Enter (vermelho até a linha mudar)
  const [missingField, setMissingField] = useState<ReceitaRowField | null>(null);
  const [showClientSuggestions, setShowClientSuggestions] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const clientInputRef = useRef<HTMLInputElement>(null);

  const [showProjectSuggestions, setShowProjectSuggestions] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const projectInputRef = useRef<HTMLInputElement>(null);
  // Item 303: a linha de agora, para a saída do campo Cliente (que roda 300 ms depois do blur — antes lia a linha daquele
  // momento e desfazia o que fora escolhido nesse meio-tempo)
  const atualRef = useRef({ rowData, clientSearch });
  atualRef.current = { rowData, clientSearch };

  // Item 303: na categoria vinculada a fornecedor (ex.: Comissões de fornecedores) o campo da linha é o FORNECEDOR — a
  // lista só mostra fornecedores e o campo nunca vira cliente. Com um fornecedor escolhido (ou nessa categoria), o projeto
  // entra JUNTO: uma comissão é paga por um fornecedor e ligada a um projeto. Nas categorias comuns, a regra do Item 298
  // (cliente ↔ projeto) continua.
  const isSupplierCategoryId = (categoriaId: string | undefined) =>
    suppliersEnabled && !!getRootCategoryById(categoriaId, categorias)?.link_to_supplier;
  const categoriaDeFornecedor = isSupplierCategoryId(rowData.categoria_id);
  const isSupplierMode = (d: Partial<ReceitaCreate>) => isSupplierCategoryId(d.categoria_id) || !!d.fornecedor_id;
  // Item 303: escolher um fornecedor numa categoria comum (ex.: a do projeto, que entrou sozinha) leva a linha para a
  // categoria sugerida do fornecedor — receita de fornecedor só entra em categoria vinculada a fornecedor
  const categoriaParaFornecedor = (atual: string | undefined, supplier: { suggestedCategoryId?: string }) =>
    isSupplierCategoryId(atual) ? atual : (supplier.suggestedCategoryId || atual || undefined);

  const filteredProjects = rowData.cliente_id
    ? projects.filter(p => p.cliente_id === rowData.cliente_id)
    : projects;

  // Item 298 (ajuste 7): com cliente escolhido a lista mostra os projetos dele; o texto digitado que não bate com nenhum
  // deles procura em todos — escolher um projeto de outro cliente troca o cliente
  const searchFilteredProjects = (() => {
    if (!projectSearch) return filteredProjects;
    const bate = (p: typeof projects[number]) => (p.nome_project || p.title || '').toLowerCase().includes(projectSearch.toLowerCase());
    const doCliente = filteredProjects.filter(bate);
    return doCliente.length > 0 ? doCliente : projects.filter(bate);
  })();

  // Item 278.3-b: as conferências da linha num lugar só — o ✓ desta linha e o "um Enter grava todas" usam as mesmas
  const collect = (): ReceitaRowCollect => {
    // Item 278.3: o dia digitado conta mesmo sem sair do campo (Enter direto no dia)
    const dataValue = rowData.data || (dayInput ? getSafeDate(selectedYear, selectedMonth, parseInt(dayInput)).fullDate : undefined);

    // Em branco: nada digitado (marcar só o "recebido" não conta)
    const blank = !dataValue && !clientSearch.trim() && !rowData.categoria_id && !rowData.project_id && !projectSearch.trim()
      && rowData.total === undefined && !(rowData.observacao || '').trim();
    if (blank) return { kind: 'blank' };

    if (!dataValue) return { kind: 'incomplete', field: 'data', label: 'o dia', message: 'Por favor, preencha a data' };
    if (!clientSearch.trim()) return { kind: 'incomplete', field: 'nome', label: 'o nome', message: 'Por favor, preencha o nome' };
    if (!rowData.categoria_id) return { kind: 'incomplete', field: 'categoria', label: 'a categoria', message: 'Por favor, selecione uma categoria' };
    if (!rowData.total) return { kind: 'incomplete', field: 'valor', label: 'o valor', message: 'Por favor, preencha o valor' };
    // Item 1 (Bloco 56): no modo sócio, a linha não grava sem o sócio escolhido
    if (modoSocio && !rowData.socio_profile_id) return { kind: 'incomplete', field: 'nome', label: 'o sócio', message: 'Escolha o sócio' };

    // Reconciliação síncrona texto→cliente no momento do save — não depende do
    // timer do blur (300ms). Fornecedor já é resolvido pelo texto no save
    // (findOrCreateSupplier) — não precisa da mesma reconciliação aqui.
    let resolvedClienteId = modoSocio ? undefined : rowData.cliente_id;
    if (!resolvedClienteId && !modoSocio) {
      const normalizedSearch = clientSearch.trim().toUpperCase();
      const matchedClient = clients.find(c => c.nome_completo?.toUpperCase() === normalizedSearch);
      if (matchedClient) resolvedClienteId = matchedClient.id;
    }

    return {
      kind: 'ready',
      payload: {
        ...rowData,
        data: dataValue,
        total: parseFloat(rowData.total.toFixed(2)),
        cliente_id: resolvedClienteId,
        clientOrReceiptName: clientSearch,
        project_avulso: rowData.project_id ? null : projectSearch,
        // Item 305, Bloco 48: só a desmarcada vai, com projeto e numa categoria que entra na saúde
        entra_saude_projeto: (rowData.project_id || projectSearch.trim()) && !categoriaForaDaSaude && rowData.entra_saude_projeto === false ? false : undefined,
        // Item 1 (Bloco 56): o aporte do sócio vai sem projeto (nem cadastrado, nem avulso), sem cliente e sem fornecedor
        ...(modoSocio ? { project_id: undefined, project_avulso: null, entra_saude_projeto: undefined, cliente_id: undefined, fornecedor_id: undefined, categoria_id: aportesRoot?.id || rowData.categoria_id } : {})
      } as ReceitaCreate
    };
  };

  // O ✓ desta linha: grava só ela (incompleta: não grava, como antes)
  const handleSave = async () => {
    // Item 278.3: Enter duas vezes rápido não grava duas linhas (o estado isSaving só muda no próximo render)
    if (isSaving || savingRef.current) return;
    const collected = collect();
    if (collected.kind !== 'ready') {
      // Item 298 (R5-9): o ✓ avisa o que falta e marca o campo, como o Enter (antes ficava mudo)
      if (collected.kind === 'incomplete') {
        setMissingField(collected.field);
        onError(collected.message);
      } else {
        onError('Preencha a linha antes de salvar.');
      }
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    try {
      const saved = await onSave(collected.payload);
      // Reset completo só depois de salvar — Item 272.18: se o banco (ou a conferência) recusar, a linha fica preenchida
      // Item 278.3: linha vazia e o cursor no dia, para o próximo lançamento
      if (saved !== false) {
        handleClear();
        requestAnimationFrame(() => dayInputRef.current?.focus());
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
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
  }, [dayInput, rowData.data, clientSearch, rowData.categoria_id, rowData.total]);

  // Item 278.3: Enter em qualquer campo salva a linha (com a lista de sugestões aberta, o campo escolhe a sugestão
  // antes e o Enter não chega aqui)
  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.nativeEvent.isComposing) return;
    if ((e.target as HTMLElement).tagName === 'BUTTON') return;
    e.preventDefault();
    // Item 278.3-b: grava todas as linhas novas preenchidas, não só esta
    if (onEnterAll) onEnterAll();
    else void handleSave();
  };

  const handleClear = () => {
    setIsFilled(false);
    setCategoryHint(null);
    setRowData({ recebido: false, project_id: undefined, project_avulso: undefined, observacao: '' });
    setClientSearch('');
    setProjectSearch('');
    setDayInput('');
    setDisplayDate('');
    setMissingField(null);
  };

  // Item 278.3: escolher um projeto da lista — o mesmo pelo clique e pelo Enter
  const selectProject = (project: typeof searchFilteredProjects[number]) => {
    setProjectSearch(project.nome_project || project.title || '');
    setRowData(prev => ({ ...prev, project_id: project.id, project_avulso: undefined }));

    // Item 303: comissão — o projeto fica junto do fornecedor. O cliente do projeto não toma o lugar do fornecedor (antes
    // o campo virava o cliente e o fornecedor sumia), e a categoria do projeto (a receita do cliente) não entra
    if (isSupplierMode(atualRef.current.rowData)) {
      setCategoryHint(null);
      setShowProjectSuggestions(false);
      return;
    }

    // Item 298 (ajuste 7): escolher o projeto preenche o cliente; trocar o projeto troca o cliente (a regra do
    // meio-termo da Investigação 8, que só completava o texto vazio ou prefixo, saiu)
    if (project.cliente_id) {
      const projectClient = clients.find(c => c.id === project.cliente_id);
      if (projectClient) {
        setClientSearch(projectClient.nome_completo || '');
        setRowData(prev => ({ ...prev, cliente_id: projectClient.id, fornecedor_id: undefined }));
      }
    }
    // CORREÇÃO: Aqui usamos project.category_id que mapeamos lá em cima
    // Categoria: só preenche se estiver vazia. Item 272.18: só uma categoria de receita que existe na
    // lista (subcategoria → a principal, que é o que o seletor mostra); id desconhecido não entra —
    // antes ia escondido para o banco e dava 23503
    const projectCategoryId = rootCategoryIdIn(project.category_id, categorias);
    if (projectCategoryId) {
      setRowData(prev => ({ ...prev, categoria_id: prev.categoria_id || projectCategoryId }));
      setCategoryHint(null);
    } else if (project.category_id) {
      setCategoryHint('A categoria deste projeto não está entre as categorias de receita. Escolha a categoria.');
    }
    setShowProjectSuggestions(false);
  };

  // Item 298 (ajuste 7): escolher o cliente — o projeto só fica se for dele (R5-5); com um único projeto ativo (não
  // arquivado) cadastrado para ele, o projeto já entra (e a categoria do projeto, se a linha não tem uma)
  const applyClient = (client: { id: string; nome_completo?: string }) => {
    const cur = atualRef.current.rowData; // Item 303: a linha de agora (também quando vem da saída do campo)
    setClientSearch(client.nome_completo || '');
    const projetoAtual = cur.project_id ? projects.find(p => p.id === cur.project_id) : undefined;
    // Item 303: o projeto que está sendo digitado agora no campo Projeto (ainda sem escolha) não é apagado — a saída do
    // campo Cliente chega 300 ms depois e apagava o texto
    const digitandoProjeto = !cur.project_id && document.activeElement === projectInputRef.current && !!projectInputRef.current?.value.trim();
    const mantemProjeto = (!!projetoAtual && projetoAtual.cliente_id === client.id) || digitandoProjeto;
    const trocouCliente = !!cur.cliente_id && cur.cliente_id !== client.id;
    setRowData(prev => ({
      ...prev,
      cliente_id: client.id,
      fornecedor_id: undefined,
      ...(trocouCliente ? { categoria_id: undefined } : {}),
      ...semModoSocio(prev), // Item 1 (Bloco 56): escolher um cliente sai do modo sócio
      ...(mantemProjeto ? {} : { project_id: undefined, project_avulso: undefined }),
    }));
    if (!mantemProjeto) setProjectSearch('');
    setShowClientSuggestions(false);
    if (!mantemProjeto) {
      const ativos = projects.filter(p => p.cliente_id === client.id && !p.archived);
      if (ativos.length === 1) selectProject(ativos[0]);
    }
  };

  // Item 1 (Bloco 56): escolher o sócio — a categoria vira "Aportes dos sócios" e o projeto sai
  const chooseSocio = (socio: { id: string; nome: string }) => {
    setClientSearch(socio.nome);
    setRowData(prev => ({ ...prev, socio_profile_id: socio.id, cliente_id: undefined, fornecedor_id: undefined, categoria_id: aportesRoot?.id ?? prev.categoria_id, project_id: undefined, project_avulso: undefined, entra_saude_projeto: undefined }));
    setProjectSearch('');
    setShowProjectSuggestions(false);
    setShowClientSuggestions(false);
    setCategoryHint(null);
  };

  // Item 298 (ajuste 7): "×" do cliente limpa o cliente E o projeto (o projeto é do cliente)
  const clearClient = () => {
    setClientSearch('');
    setProjectSearch('');
    setRowData(prev => ({ ...prev, cliente_id: undefined, fornecedor_id: undefined, project_id: undefined, project_avulso: undefined }));
  };

  const handleClientBlur = () => {
    const { rowData: cur, clientSearch: texto } = atualRef.current; // Item 303: a linha de agora, não a do blur
    if (!texto.trim()) return;

    const normalizedSearch = texto.toUpperCase().trim();
    // Item 1 (Bloco 56): o sócio escolhido nunca vira o cliente de mesmo nome; na categoria de aporte, o nome inteiro de um
    // sócio é ele (e nunca um cliente)
    if (cur.socio_profile_id) return;
    if (isAporteSociosCategory(cur.categoria_id, categorias)) {
      const socio = socios.find(sc => sc.nome.toUpperCase() === normalizedSearch);
      if (socio) chooseSocio(socio);
      return;
    }
    const existingClient = clients.find(c =>
      c.nome_completo?.toUpperCase() === normalizedSearch
    );
    const existingSupplier = suppliers.find((s: any) => s.name?.toUpperCase() === normalizedSearch);

    // Item 303 (achado 9): o cliente ou o fornecedor já escolhido (pela lista ou pelo Enter) não é escolhido de novo —
    // antes a saída do campo refazia a escolha 300 ms depois e apagava o projeto digitado nesse meio-tempo (o Enter no
    // Projeto pegava então o primeiro projeto do cliente)
    if ((existingSupplier && cur.fornecedor_id === existingSupplier.id) || (existingClient && cur.cliente_id === existingClient.id)) return;

    // Item 298 (R5-5): ao trocar o cliente, o projeto escolhido só fica se for desse cliente; senão o campo Projeto é
    // limpo por inteiro (antes o id sumia e o texto ficava — a receita ia como projeto avulso, em silêncio)
    const projetoAtual = cur.project_id ? projects.find(p => p.id === cur.project_id) : undefined;
    const limparProjeto = () => { setProjectSearch(''); return { project_id: undefined as string | undefined, project_avulso: undefined as string | null | undefined }; };

    if (existingSupplier) {
      // Item 303: o fornecedor fica com o projeto já escolhido (comissão ligada a um projeto) — antes o projeto saía
      setRowData(prev => ({ ...prev, ...semModoSocio(prev), fornecedor_id: existingSupplier.id, cliente_id: undefined, categoria_id: categoriaParaFornecedor(isAporteSociosCategory(prev.categoria_id, categorias) ? undefined : prev.categoria_id, existingSupplier) }));
    } else if (isSupplierCategoryId(cur.categoria_id)) {
      // Item 303: na categoria vinculada a fornecedor o campo nunca vira cliente — um nome novo é o fornecedor que nasce
      // ao gravar (com a pergunta); o nome de um cliente é recusado ao gravar. O projeto fica
      setRowData(prev => ({ ...prev, cliente_id: undefined, fornecedor_id: undefined }));
    } else if (existingClient) {
      applyClient(existingClient); // Item 298 (ajuste 7)
    } else {
      // nome livre: um projeto cadastrado pertence a outro cliente — sai inteiro
      setRowData(prev => ({ ...prev, cliente_id: undefined, fornecedor_id: undefined, ...(projetoAtual ? limparProjeto() : {}) }));
    }
  };

  if (isFilled) {
    return null;
  }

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

                // DATA CLAMPER: Corrige a data na criação
                const { dayStr } = getSafeDate(selectedYear, selectedMonth, parseInt(value));

                setDayInput(value);
                setDisplayDate('');
                // Item 278.3: o dia novo vale mesmo sem sair do campo (o Enter usa o dia digitado)
                setRowData(prev => ({ ...prev, data: undefined }));

                // Se o usuário estourar o limite do mês (ex: 30 em Fev), corrige visualmente
                if (parseInt(value) > parseInt(dayStr)) {
                  setDayInput(dayStr);
                }
              }
            }}
            onBlur={() => {
              if (dayInput && !displayDate) {
                // Garante a data válida ao sair do campo
                const { dayStr, fullDate } = getSafeDate(selectedYear, selectedMonth, parseInt(dayInput));

                setRowData({ ...rowData, data: fullDate });
                setDisplayDate(`${dayStr}/${String(selectedMonth).padStart(2, '0')}/${selectedYear}`);
              }
            }}
            className={`w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 pr-7 ${missingField === 'data' ? MISSING_FIELD_CLASS : ''}`}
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
        <div className="relative">
          <input
            ref={clientInputRef}
            type="text"
            value={clientSearch}
            onChange={(e) => {
              setClientSearch(e.target.value);
              setShowClientSuggestions(true);
              // Limpa o id na hora de digitar — o blur (que reconcilia de verdade)
              // só roda 300ms depois; sem isso, um Salvar mais rápido que isso
              // gravaria o fornecedor/cliente ANTIGO com o texto novo.
              if (rowData.cliente_id || rowData.fornecedor_id || rowData.socio_profile_id) {
                setRowData(prev => ({ ...prev, cliente_id: undefined, fornecedor_id: undefined, socio_profile_id: undefined }));
              }
            }}
            onKeyDown={(e) => {
              // Item 278.3: Enter com a lista aberta escolhe o cliente (o igual ao texto, ou o primeiro); sem cliente, o fornecedor
              if (e.key !== 'Enter' || !showClientSuggestions) return;
              const text = clientSearch.trim().toLowerCase();
              // Item 303: na categoria vinculada a fornecedor, só fornecedores. Item 1 (Bloco 56): na categoria de aporte, só
              // sócios; fora dela os sócios entram por último (o igual ao texto antes do primeiro da lista)
              const matchClients = categoriaDeFornecedor || categoriaDeAporte ? [] : clients.filter(c => c.nome_completo?.toLowerCase().includes(clientSearch.toLowerCase()));
              const matchSuppliers = categoriaDeAporte ? [] : suppliers.filter((sp: any) => sp.name?.toLowerCase().includes(clientSearch.toLowerCase()));
              const matchSocios = categoriaDeFornecedor ? [] : socios.filter(sc => sc.nome.toLowerCase().includes(clientSearch.toLowerCase()));
              if (matchClients.length === 0 && matchSuppliers.length === 0 && matchSocios.length === 0) return;
              e.preventDefault();
              const socioIgual = matchSocios.find(sc => sc.nome.toLowerCase() === text);
              const clienteIgual = matchClients.find(c => c.nome_completo?.toLowerCase() === text);
              const fornecedorIgual = matchSuppliers.some((sp: any) => sp.name?.toLowerCase() === text);
              if ((socioIgual && !clienteIgual && !fornecedorIgual) || (matchClients.length === 0 && matchSuppliers.length === 0)) {
                chooseSocio(socioIgual || matchSocios[0]);
                return;
              }
              const client = clienteIgual || (fornecedorIgual ? undefined : matchClients[0]);
              if (client) {
                applyClient(client); // Item 298 (ajuste 7)
              } else if (matchSuppliers.length > 0) {
                const supplier: any = matchSuppliers.find((sp: any) => sp.name?.toLowerCase() === text) || matchSuppliers[0];
                setClientSearch(supplier.name);
                setRowData(prev => ({ ...prev, ...semModoSocio(prev), fornecedor_id: supplier.id, cliente_id: undefined, categoria_id: categoriaParaFornecedor(isAporteSociosCategory(prev.categoria_id, categorias) ? undefined : prev.categoria_id, supplier) }));
              }
              setShowClientSuggestions(false);
            }}
            onFocus={() => setShowClientSuggestions(true)}
            onBlur={() => {
              setTimeout(() => {
                setShowClientSuggestions(false);
                handleClientBlur();
              }, 300);
            }}
            placeholder={categoriaDeFornecedor ? 'Fornecedor' : categoriaDeAporte ? 'Sócio' : undefined}
            className={`w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 uppercase pr-6 ${missingField === 'nome' ? MISSING_FIELD_CLASS : ''}`}
          />
          {/* Item 298 (ajuste 7): "×" limpa o cliente e o projeto. Item 303: o fornecedor sai sozinho — o projeto fica */}
          {clientSearch && (
            <button
              type="button"
              onClick={() => {
                if (modoSocio) {
                  // Item 1 (Bloco 56): o "×" sai do modo sócio (o sócio e a categoria de aporte saem)
                  setClientSearch('');
                  setRowData(prev => ({ ...prev, cliente_id: undefined, fornecedor_id: undefined, ...semModoSocio(prev) }));
                } else if (isSupplierMode(rowData)) {
                  setClientSearch('');
                  setRowData(prev => ({ ...prev, cliente_id: undefined, fornecedor_id: undefined }));
                } else {
                  clearClient();
                }
              }}
              className="absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 rounded"
              title={modoSocio ? 'Limpar sócio' : isSupplierMode(rowData) ? 'Limpar fornecedor' : 'Limpar cliente'}
            >
              <X size={12} />
            </button>
          )}
          {showClientSuggestions && (
            (!categoriaDeFornecedor && !categoriaDeAporte && clients.filter(c => c.nome_completo?.toLowerCase().includes(clientSearch.toLowerCase())).length > 0) ||
            (!categoriaDeAporte && suppliers.filter((s: any) => s.name?.toLowerCase().includes(clientSearch.toLowerCase())).length > 0) ||
            (!categoriaDeFornecedor && socios.filter(sc => sc.nome.toLowerCase().includes(clientSearch.toLowerCase())).length > 0)
          ) && (
              <FloatingLayer anchor={clientInputRef.current} align="stretch" minWidth={260} className="bg-white border border-gray-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                {/* Item 303: na categoria vinculada a fornecedor, a lista só tem fornecedores */}
                {(categoriaDeFornecedor || categoriaDeAporte ? [] : clients).filter(c =>
                  c.nome_completo?.toLowerCase().includes(clientSearch.toLowerCase())
                ).map((client) => (
                  <button
                    key={`c-${client.id}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyClient(client); // Item 298 (ajuste 7)
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-green-50 text-sm"
                  >
                    <div className="font-medium text-gray-900">{client.nome_completo || '-'}</div>
                    {client.email && (
                      <div className="text-xs text-gray-500">{client.email}</div>
                    )}
                  </button>
                ))}
                {(categoriaDeAporte ? [] : suppliers).filter((s: any) =>
                  s.name?.toLowerCase().includes(clientSearch.toLowerCase())
                ).map((supplier: any) => (
                  <button
                    key={`f-${supplier.id}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setClientSearch(supplier.name);
                      setRowData(prev => ({
                        ...prev,
                        ...semModoSocio(prev),
                        fornecedor_id: supplier.id,
                        cliente_id: undefined,
                        categoria_id: categoriaParaFornecedor(isAporteSociosCategory(prev.categoria_id, categorias) ? undefined : prev.categoria_id, supplier)
                      }));
                      setShowClientSuggestions(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-amber-50 text-sm"
                  >
                    <div className="font-medium text-gray-900 flex items-center gap-1.5">
                      {supplier.name}
                      <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full">Fornecedor</span>
                    </div>
                    {supplier.suggestedCategoryName && (
                      <div className="text-xs text-gray-500">{supplier.suggestedCategoryName}</div>
                    )}
                  </button>
                ))}
                {/* Item 1 (Bloco 56): os sócios, com a etiqueta SÓCIO (na categoria de aporte, só eles) */}
                {(categoriaDeFornecedor ? [] : socios).filter(sc => sc.nome.toLowerCase().includes(clientSearch.toLowerCase())).map(sc => (
                  <button
                    key={`s-${sc.id}`}
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); chooseSocio(sc); }}
                    className="w-full px-3 py-2 text-left hover:bg-primary-50 text-sm"
                  >
                    <div className="font-medium text-gray-900 flex items-center gap-1.5">{sc.nome}<SocioTag /></div>
                    <div className="text-xs text-gray-500">Aporte do sócio</div>
                  </button>
                ))}
              </FloatingLayer>
            )}
        </div>
      </td>

      <td className="px-3 py-2 border border-gray-300">
        <div className="relative w-full">
          <div className="relative flex items-center">
            <input
              ref={projectInputRef}
              type="text"
              value={projectSearch}
              disabled={modoSocio}
              title={modoSocio ? APORTE_SEM_PROJETO_HINT : undefined}
              onChange={(e) => {
                setProjectSearch(e.target.value);
                setShowProjectSuggestions(true);
                // SE DIGITAR ALGO NOVO, LIMPA O ID (VIRA AVULSO)
                if (rowData.project_id) {
                  setRowData(prev => ({ ...prev, project_id: undefined }));
                }
              }}
              onKeyDown={(e) => {
                // Item 278.3: Enter com a lista aberta escolhe o projeto, como o clique. Item 303 (achado 9): o que bate com o
                // texto — o igual, depois o que começa com ele, e só então o primeiro da lista
                if (e.key !== 'Enter' || !showProjectSuggestions || searchFilteredProjects.length === 0) return;
                e.preventDefault();
                const text = projectSearch.trim().toLowerCase();
                const nomeDe = (p: typeof searchFilteredProjects[number]) => (p.nome_project || p.title || '').toLowerCase();
                const project = searchFilteredProjects.find(p => nomeDe(p) === text)
                  || searchFilteredProjects.find(p => nomeDe(p).startsWith(text))
                  || searchFilteredProjects[0];
                selectProject(project);
              }}
              onFocus={() => setShowProjectSuggestions(true)}
              onBlur={() => {
                setTimeout(() => setShowProjectSuggestions(false), 300);
              }}
              placeholder=""
              className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 pr-6 disabled:cursor-not-allowed disabled:opacity-50"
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
                  setRowData(prev => ({ ...prev, project_id: undefined, project_avulso: undefined }));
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

          {showProjectSuggestions && !modoSocio && (searchFilteredProjects.length > 0) && (
            <FloatingLayer anchor={projectInputRef.current} align="stretch" minWidth={260} className="bg-white border border-gray-300 rounded-lg shadow-xl max-h-48 overflow-y-auto"><ul>
              {searchFilteredProjects.map((project) => {
                const client = clients.find(c => c.id === project.cliente_id);
                return (
                  <li
                    key={project.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectProject(project);
                    }}
                    className="px-3 py-2 hover:bg-green-50 cursor-pointer text-sm border-b last:border-0 border-gray-100"
                  >
                    <div className="font-medium text-gray-900">{project.nome_project || project.title || '-'}</div>
                    {client && (
                      <div className="text-xs text-gray-500">{client.nome_completo}</div>
                    )}
                  </li>
                );
              })}
            </ul></FloatingLayer>
          )}
        </div>
        {/* Item 305, Bloco 48: a caixinha "Entra na saúde do projeto?" — com projeto; marcada por padrão; a categoria que não
            entra na saúde (as comissões) a deixa desmarcada e travada */}
        {modoSocio && <p className="mt-1 text-[10px] leading-tight text-gray-500 normal-case">{APORTE_SEM_PROJETO_HINT}</p>}
        {!modoSocio && (rowData.project_id || projectSearch.trim()) && (
          <label className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-500" title={categoriaForaDaSaude ? 'A categoria inteira não entra na saúde do projeto (Financeiro › Categorias)' : 'Entra na saúde do projeto: o recebido e o % do contrato (no botão Financeiro do projeto e no portal do cliente). Desmarque, por exemplo, num reembolso de despesa.'}>
            <input
              type="checkbox"
              checked={!categoriaForaDaSaude && rowData.entra_saude_projeto !== false}
              disabled={categoriaForaDaSaude}
              onChange={(e) => setRowData(prev => ({ ...prev, entra_saude_projeto: e.target.checked }))}
              onMouseDown={(e) => e.preventDefault()}
              className="w-3.5 h-3.5 text-green-600 rounded focus:ring-1 focus:ring-green-500 disabled:opacity-50"
            />
            entra na saúde do projeto
          </label>
        )}
      </td>

      <td className="px-3 py-2 border border-gray-300">
        {/* Item 298 (ajuste 7): a categoria com o mesmo visual e uso dos outros campos (texto, sugestões, Enter, "×") */}
        <QuickCategoryPicker
          categorias={categorias}
          value={rowData.categoria_id || undefined}
          onChange={(id) => {
            // Item 1 (Bloco 56): escolher "Aportes dos sócios" entra no modo sócio — o projeto sai e o cliente ou fornecedor
            // escolhido também (a coluna passa a ser o sócio); outra categoria sai do modo (o sócio escolhido sai)
            const aporte = isAporteSociosCategory(id, categorias);
            const tinhaClienteOuFornecedor = !!(rowData.cliente_id || rowData.fornecedor_id);
            const tinhaSocio = !!rowData.socio_profile_id;
            setRowData(prev => ({
              ...prev, categoria_id: id, subcategoria_id: undefined,
              ...(aporte ? { project_id: undefined, project_avulso: undefined, entra_saude_projeto: undefined, cliente_id: undefined, fornecedor_id: undefined } : { socio_profile_id: undefined }),
            }));
            if (aporte) { setProjectSearch(''); setShowProjectSuggestions(false); if (tinhaClienteOuFornecedor) setClientSearch(''); }
            else if (tinhaSocio) setClientSearch('');
            setCategoryHint(null);
          }}
          tone="green"
          missing={missingField === 'categoria'}
          missingClass={MISSING_FIELD_CLASS}
        />
        {categoryHint && <p className="mt-1 text-[10px] leading-tight text-red-600 normal-case">{categoryHint}</p>}
      </td>
      <td className="px-3 py-2 border border-gray-300">
        {/* Item 298 (R5-2): valor do jeito brasileiro — "1,5" é um real e cinquenta, "1.234,56" vale inteiro */}
        <ValorInput
          value={rowData.total}
          onChange={(total) => setRowData(prev => ({ ...prev, total }))}
          className={`w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 ${missingField === 'valor' ? MISSING_FIELD_CLASS : ''}`}
        />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <input
          type="checkbox"
          checked={rowData.recebido || false}
          onChange={(e) => {
            setRowData({ ...rowData, recebido: e.target.checked });
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="w-4 h-4 text-green-600 rounded focus:ring-1 focus:ring-green-500 cursor-pointer"
        />
      </td>
      <td className="px-3 py-2 border border-gray-300">
        <input
          type="text"
          value={rowData.observacao || ''}
          onChange={(e) => setRowData({ ...rowData, observacao: e.target.value })}
          className="w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 uppercase"
        />
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
      </td>
      <td className="px-3 py-2 text-center border border-gray-300">
        <div className="flex items-center justify-center gap-1">
          <button
            onClick={handleSave}
            className="p-1 text-green-600 hover:bg-green-50 rounded transition-colors"
            title="Salvar receita"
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
EmptyReceitaRow.displayName = 'EmptyReceitaRow';

export default Receitas;