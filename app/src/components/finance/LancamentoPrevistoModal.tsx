import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Calendar, DollarSign, Tag, User, FileText, Hash, ChevronDown, Truck } from 'lucide-react';
import { Categoria, categoryService } from '../../services/categoryService';
import { lancamentoPrevistoService } from '../../services/lancamentoPrevistoService';
import { supplierService } from '../../services/supplierService';
import { useNewSubcategoryConfirm } from '../../hooks/useNewSubcategoryConfirm.tsx';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { SUPPLIERS_MENU_PATH } from '../../utils/clientsMenuLabel.ts';
import { despesaDoFornecedor, despesaFornecedorPrevista } from '../../utils/despesaFornecedor.ts';
import { isAporteSociosCategory, APORTE_SEM_PROJETO_HINT, aportesRootIn } from '../../utils/financeCategories.ts';
import { SOCIO_LABEL } from '../../utils/roleLabels.ts';
import ValorInput from './ValorInput.tsx';
import { formatValorDigitado, parseValorDigitado } from '../../utils/valorDigitado.ts';

interface Client {
  id: string;
  name: string;
}

interface Supplier {
  id: string;
  name: string;
  suggestedCategoryId?: string;
  suggestedCategoryName?: string;
}

interface Project {
  id: string;
  title: string;
  client_id?: string;
  category_id?: string;
}

interface LancamentoPrevistoModalProps {
  isOpen: boolean;
  onClose: () => void;
  tipo: 'receita' | 'despesa';
  categorias: Categoria[];
  clientes?: Client[];
  fornecedores?: Supplier[];
  /** Revisão do 276: sem a função Fornecedores no plano, o campo é só "Cliente" e nenhum fornecedor é criado aqui */
  suppliersEnabled?: boolean;
  projetos?: Project[];
  /** Item 1 (Bloco 56): os sócios do escritório (com o nome), para o aporte na receita */
  socios?: { id: string; nome: string }[];
  /** Item 298 (R5-19): a programação foi criada; se a geração dos lançamentos falhou, o motivo vem junto */
  onSuccess: (generationError?: string) => void;
  initialYear?: number;
  initialMonth?: number;
}

const LancamentoPrevistoModal: React.FC<LancamentoPrevistoModalProps> = ({
  isOpen,
  onClose,
  tipo,
  categorias,
  clientes = [],
  fornecedores = [],
  suppliersEnabled = true,
  projetos = [],
  onSuccess,
  initialYear,
  initialMonth,
  socios = []
}) => {
  const [formData, setFormData] = useState({
    item: '',
    despesa: '',
    valor_previsto: '',
    categoria_id: '',
    cliente_id: '',
    fornecedor_id: '',
    socio_profile_id: '', // Item 1 (Bloco 56)
    projeto_id: '',
    recorrente: false,
    parcelas: '',
    dia_vencimento: '1',
    data_inicio: '',
    observacao: '',
    entra_saude_projeto: true // Item 305, Bloco 48
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectSearch, setProjectSearch] = useState('');
  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const [despesaSearch, setDespesaSearch] = useState('');
  const [isDespesaDropdownOpen, setIsDespesaDropdownOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [isItemDropdownOpen, setIsItemDropdownOpen] = useState(false);

  const projectInputRef = useRef<HTMLInputElement>(null);
  const projectDropdownRef = useRef<HTMLDivElement>(null);
  const clientInputRef = useRef<HTMLInputElement>(null);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const despesaInputRef = useRef<HTMLInputElement>(null);
  const despesaDropdownRef = useRef<HTMLDivElement>(null);
  const itemInputRef = useRef<HTMLInputElement>(null);
  const itemDropdownRef = useRef<HTMLDivElement>(null);
  // Item 272.26: pergunta antes de criar uma despesa ou um item novo pelo lançamento programado
  const { confirmDespesaNames, dialog: newSubcategoryDialog } = useNewSubcategoryConfirm();
  // Item 303: categoria de receita vinculada a fornecedor (com Fornecedores no plano) — o campo é o fornecedor
  const isSupplierCategoryId = (categoriaId: string) =>
    suppliersEnabled && tipo === 'receita' && !!categorias.find(c => c.id === categoriaId)?.link_to_supplier;

  useEffect(() => {
    if (isOpen) {
      const today = new Date();
      const year = initialYear ?? today.getFullYear();
      const month = String(initialMonth ?? (today.getMonth() + 1)).padStart(2, '0');
      setFormData({
        item: '',
        despesa: '',
        valor_previsto: '',
        categoria_id: '',
        cliente_id: '',
        fornecedor_id: '',
        socio_profile_id: '',
        projeto_id: '',
        recorrente: false,
        parcelas: '',
        dia_vencimento: '1',
        data_inicio: `${year}-${month}`,
        observacao: '',
        entra_saude_projeto: true
      });
      setProjectSearch('');
      setIsProjectDropdownOpen(false);
      setClientSearch('');
      setIsClientDropdownOpen(false);
      setDespesaSearch('');
      setIsDespesaDropdownOpen(false);
      setItemSearch('');
      setIsItemDropdownOpen(false);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (formData.projeto_id) {
      const projeto = projetos.find(p => p.id === formData.projeto_id);
      if (projeto) {
        setProjectSearch(projeto.title);

        // Categoria: só preenche se estiver vazia.
        const newCategoryId = formData.categoria_id || projeto.category_id || formData.categoria_id;

        const cliente = clientes.find(c => c.id === projeto.client_id);
        // Item 303: com um fornecedor no campo, ou numa categoria vinculada a fornecedor, o projeto entra junto (comissão
        // ligada a um projeto) — o cliente do projeto não toma o lugar do fornecedor e a categoria do projeto não entra
        const modoFornecedor = tipo === 'receita' && (!!formData.fornecedor_id || isSupplierCategoryId(formData.categoria_id));

        if (modoFornecedor) {
          // nada além do projeto
        } else if (tipo === 'receita' && cliente) {
          const clientName = cliente.name || '';
          const currentText = itemSearch.trim();
          const strip = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
          // Regra do meio-termo (Investigação 8): só preenche vazio, ou
          // completa se o texto for prefixo do nome do cliente do projeto —
          // mantém qualquer outro texto (fornecedor, outro cliente) intacto.
          if (!currentText || strip(clientName).startsWith(strip(currentText))) {
            setFormData(prev => ({
              ...prev,
              cliente_id: projeto.client_id || '',
              fornecedor_id: '',
              categoria_id: newCategoryId,
              item: clientName
            }));
            setClientSearch(clientName);
            setItemSearch(clientName);
          } else {
            setFormData(prev => ({ ...prev, categoria_id: newCategoryId }));
          }
        } else {
          // Despesa: nunca toca item/cliente_id (mesmo padrão de
          // Despesas.tsx) — inalcançável hoje (sem campo Projeto na UI de
          // despesa deste modal), mas seguro caso isso mude no futuro.
          setFormData(prev => ({ ...prev, categoria_id: newCategoryId }));
        }
      }
    } else {
      setProjectSearch('');
    }
  }, [formData.projeto_id, projetos, clientes, tipo]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        projectDropdownRef.current &&
        !projectDropdownRef.current.contains(event.target as Node) &&
        projectInputRef.current &&
        !projectInputRef.current.contains(event.target as Node)
      ) {
        setIsProjectDropdownOpen(false);
      }
      if (
        clientDropdownRef.current &&
        !clientDropdownRef.current.contains(event.target as Node) &&
        clientInputRef.current &&
        !clientInputRef.current.contains(event.target as Node)
      ) {
        setIsClientDropdownOpen(false);
      }
      if (
        despesaDropdownRef.current &&
        !despesaDropdownRef.current.contains(event.target as Node) &&
        despesaInputRef.current &&
        !despesaInputRef.current.contains(event.target as Node)
      ) {
        setIsDespesaDropdownOpen(false);
      }
      if (
        itemDropdownRef.current &&
        !itemDropdownRef.current.contains(event.target as Node) &&
        itemInputRef.current &&
        !itemInputRef.current.contains(event.target as Node)
      ) {
        setIsItemDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validação diferente para receita e despesa
    if (tipo === 'receita') {
      if (!formData.item.trim()) {
        setError('O nome do cliente/item é obrigatório');
        return;
      }
      if (!formData.categoria_id) {
        setError('A categoria é obrigatória');
        return;
      }
      // Item 1 (Bloco 56): no aporte, o sócio é obrigatório
      if (modoSocio && !formData.socio_profile_id) {
        setError('Escolha o sócio');
        return;
      }
    } else {
      // Para despesas, validar despesa e categoria
      if (!formData.despesa.trim()) {
        setError('A despesa é obrigatória');
        return;
      }
      if (!formData.categoria_id) {
        setError('A categoria é obrigatória');
        return;
      }
    }

    const valor = parseValorDigitado(formData.valor_previsto) ?? NaN; // Item 304 (R6-4): a mesma leitura do campo de valor do Financeiro
    if (isNaN(valor) || valor <= 0) {
      setError('Valor inválido');
      return;
    }

    if (!formData.data_inicio) {
      setError('A data de início é obrigatória');
      return;
    }

    if (!formData.recorrente && formData.parcelas) {
      const parcelas = parseInt(formData.parcelas);
      if (isNaN(parcelas) || parcelas < 1 || parcelas > 120) {
        setError('Número de parcelas deve ser entre 1 e 120');
        return;
      }
    }

    // Item 272.26: se a despesa ou o item ainda não existem nessa categoria, pergunta antes de criar (e oferece o nome
    // parecido que já existe); "Voltar e corrigir" volta para a janela sem salvar
    let despesaNames = { rootId: formData.categoria_id, despesa: formData.despesa.trim(), item: formData.item.trim() };
    // Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): a Despesa é um fornecedor do cadastro (ligada a ele) ou
    // um nome comum; o Item continua subcategoria dela. O nome igual ao de um fornecedor: a janela oferece usar o do cadastro;
    // na categoria só de fornecedores, o nome novo vira fornecedor depois de confirmar e o nome de um cliente é recusado.
    let fornecedorDaDespesa: Supplier | null = null;
    let novoFornecedorDaDespesa: string | null = null;
    if (tipo === 'despesa') {
      const nome = formData.despesa.trim();
      const mesmoNome = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
      const igual = suppliersEnabled
        ? (formData.fornecedor_id ? fornecedores.find(f => f.id === formData.fornecedor_id) : fornecedores.find(f => mesmoNome(f.name, nome)))
        : undefined;
      if (igual) {
        if (!formData.fornecedor_id && !despesaVinculada && !despesaDoFornecedor(categorias, formData.categoria_id, igual.id)) {
          const usar = await systemDialogs.confirm(
            `"${igual.name}" é um fornecedor do cadastro. Programar no fornecedor (a Despesa fica ligada ao cadastro, sem criar uma cópia)?`,
            { title: 'Fornecedor do cadastro', confirmLabel: 'Usar o do cadastro', cancelLabel: 'Voltar e corrigir' }
          );
          if (!usar) return;
        }
        fornecedorDaDespesa = igual;
      } else if (despesaVinculada) {
        if (clientes.some(c => (c.name || '').trim().toUpperCase() === nome.toUpperCase())) {
          setError(`"${nome}" é um cliente cadastrado. Esta categoria é só de fornecedores — escolha um fornecedor da lista ou digite um nome novo.`);
          return;
        }
        const criar = await systemDialogs.confirm(
          `"${nome}" não está no cadastro de fornecedores. Criar o fornecedor e programar a despesa nele?`,
          { title: 'Fornecedor novo', confirmLabel: 'Criar fornecedor', cancelLabel: 'Voltar e corrigir' }
        );
        if (!criar) return;
        novoFornecedorDaDespesa = nome;
      }
      const nomeDaDespesa = fornecedorDaDespesa ? fornecedorDaDespesa.name : nome;
      // a Despesa-fornecedor que ainda não existe nesta categoria conta como existente: a pergunta fica para o item novo
      const previstas = (fornecedorDaDespesa || novoFornecedorDaDespesa) && !(fornecedorDaDespesa && despesaDoFornecedor(categorias, formData.categoria_id, fornecedorDaDespesa.id))
        ? [despesaFornecedorPrevista(formData.categoria_id, { id: fornecedorDaDespesa?.id || `novo-${nomeDaDespesa}`, name: nomeDaDespesa })]
        : [];
      const confirmed = await confirmDespesaNames([...categorias, ...previstas], formData.categoria_id, nomeDaDespesa, formData.item);
      if (!confirmed) return;
      despesaNames = confirmed;
      // "Usar o existente" numa Despesa de outro nome: a programação vai para ela (deixa de ser o fornecedor)
      if (!mesmoNome(confirmed.despesa, nomeDaDespesa)) { fornecedorDaDespesa = null; novoFornecedorDaDespesa = null; }
    }

    setLoading(true);

    try {
      const [year, month] = formData.data_inicio.split('-');
      const dataInicio = `${year}-${month}-01`;

      const numeroParcelas = formData.recorrente ? null : (formData.parcelas ? parseInt(formData.parcelas) : 1);
      const valorPorParcela = numeroParcelas && numeroParcelas > 1 ? valor / numeroParcelas : valor;

      // Item 272.33: na despesa, "Usar o existente" pode ter levado o lançamento para outra categoria
      let finalCategoryId = tipo === 'despesa' ? (despesaNames.rootId || formData.categoria_id) : formData.categoria_id;
      let resolvedClienteId = formData.cliente_id;
      let fornecedorId: string | null = formData.fornecedor_id || null;
      const selectedCategory = categorias.find(c => c.id === finalCategoryId);
      const isSupplierCategory = suppliersEnabled && tipo === 'receita' && !!selectedCategory?.link_to_supplier;

      // Reconciliação texto→id no save — este modal não tem blur-matching (ao
      // contrário de Receitas.tsx), então casa o texto digitado contra
      // clientes/fornecedores aqui, de forma síncrona, antes de decidir.
      const socioId = tipo === 'receita' && modoSocio ? formData.socio_profile_id || null : null; // Item 1 (Bloco 56)
      if (tipo === 'receita' && !resolvedClienteId && !fornecedorId && !socioId) {
        const normalizedSearch = clientSearch.trim().toUpperCase();
        const matchedSupplier = suppliersEnabled ? fornecedores.find(f => f.name.toUpperCase() === normalizedSearch) : undefined;
        const matchedClient = clientes.find(c => c.name.toUpperCase() === normalizedSearch);
        if (matchedSupplier) fornecedorId = matchedSupplier.id;
        else if (matchedClient) resolvedClienteId = matchedClient.id;
      }

      // Item 303 (a regra da linha rápida, Item 298 R5-6): na categoria vinculada a fornecedor o campo é o FORNECEDOR —
      // o nome de um cliente é recusado e um nome novo só cria o fornecedor depois de confirmar (antes criava em silêncio,
      // inclusive com o nome do cliente que o projeto tinha preenchido). Na categoria comum, um fornecedor é recusado
      // (antes a receita saía sem ele, em silêncio).
      const nomeDigitado = formData.item.trim();
      if (isSupplierCategory && !fornecedorId) {
        if (resolvedClienteId || clientes.some(c => c.name.trim().toUpperCase() === nomeDigitado.toUpperCase())) {
          setError(`"${nomeDigitado}" é um cliente cadastrado. Na categoria ${selectedCategory?.name} o campo é o fornecedor — escolha um fornecedor da lista ou digite um nome novo.`);
          setLoading(false);
          return;
        }
        const criar = await systemDialogs.confirm(
          `"${nomeDigitado}" não está no cadastro de fornecedores. Criar o fornecedor e programar a receita nele?`,
          { title: 'Fornecedor novo', confirmLabel: 'Criar fornecedor', cancelLabel: 'Voltar e corrigir' }
        );
        if (!criar) {
          setLoading(false);
          return;
        }
      }
      if (tipo === 'receita' && !isSupplierCategory && fornecedorId) {
        const vinculadas = categorias.filter(c => !c.parent_id && c.tipo === 'receita' && c.link_to_supplier).map(c => c.name);
        setError(`"${nomeDigitado}" é um fornecedor. Receita de fornecedor entra numa categoria vinculada a fornecedor${vinculadas.length ? ` (${vinculadas.join(', ')})` : ''}; para um cliente, escolha o cliente.`);
        setLoading(false);
        return;
      }

      if (isSupplierCategory && !fornecedorId) {
        const supplierResult = await supplierService.findOrCreateSupplier(formData.item.trim());
        if (!supplierResult.success) {
          setError(supplierResult.error || 'Erro ao registrar fornecedor');
          setLoading(false);
          return;
        }
        fornecedorId = supplierResult.data!.id;
      }

      // Item 298 (R5-27): receita prevista de um projeto cadastrado vai para Tipo › Cliente › PROJETO (antes gravava na raiz)
      if (tipo === 'receita' && !isSupplierCategory && !categoriaDeAporte && formData.projeto_id && selectedCategory && !selectedCategory.parent_id) {
        const projeto = projetos.find(p => p.id === formData.projeto_id);
        const cliente = clientes.find(c => c.id === (resolvedClienteId || projeto?.client_id));
        if (projeto && cliente) {
          const branch = await categoryService.ensureProjectBranch(finalCategoryId, cliente.name, projeto.title);
          if (branch.success && branch.data) finalCategoryId = branch.data.id;
        }
      }

      // Para despesas, criar hierarquia de categorias. Item 305 (Bloco 49): a Despesa-fornecedor — a que já existe nesta
      // categoria, a de antes com o mesmo nome (passa a ser ligada) ou uma nova; o fornecedor novo nasce agora, depois da
      // confirmação. Sem fornecedor, a Despesa comum
      let fornecedorDespesaId: string | null = fornecedorDaDespesa?.id || null;
      if (tipo === 'despesa') {
        if (fornecedorDespesaId || novoFornecedorDaDespesa) {
          let nomeFornecedor = fornecedorDaDespesa?.name || '';
          if (!fornecedorDespesaId && novoFornecedorDaDespesa) {
            const supplierResult = await supplierService.findOrCreateSupplier(novoFornecedorDaDespesa);
            if (!supplierResult.success || !supplierResult.data) throw new Error(supplierResult.error || 'Erro ao registrar fornecedor');
            fornecedorDespesaId = supplierResult.data.id;
            nomeFornecedor = supplierResult.data.name;
          }
          const despesaResult = await categoryService.ensureSupplierDespesa(finalCategoryId, fornecedorDespesaId as string, nomeFornecedor);
          if (!despesaResult.success || !despesaResult.data) throw new Error(despesaResult.error || 'Erro ao ligar a Despesa ao fornecedor.');
          finalCategoryId = despesaResult.data.id;
        } else {
          // CORREÇÃO: Removemos o .toUpperCase() forçado
          const despesaName = despesaNames.despesa;
          const despesaResult = await categoryService.createSubcategory(despesaName, finalCategoryId);
          if (despesaResult.success && despesaResult.data) {
            finalCategoryId = despesaResult.data.id;
          } else {
            throw new Error(despesaResult.error || 'Erro ao criar subcategoria para despesa.');
          }
        }

        // Criar item se fornecido (nível 3)
        if (despesaNames.item) {
          // CORREÇÃO: Removemos o .toUpperCase() forçado
          const itemName = despesaNames.item;
          const itemResult = await categoryService.createSubcategory(itemName, finalCategoryId);
          if (itemResult.success && itemResult.data) {
            finalCategoryId = itemResult.data.id;
          } else {
            throw new Error(itemResult.error || 'Erro ao criar subcategoria para item.');
          }
        }
      }

      // Item 1 (Bloco 56): o aporte do sócio — Aportes dos sócios › [sócio] (acha, adota ou cria pelo banco)
      if (socioId) {
        const raiz = aportesRootIn(categorias);
        if (!raiz) throw new Error('A categoria "Aportes dos sócios" não foi encontrada.');
        const sub = await categoryService.ensureSocioAporte(raiz.id, socioId);
        if (!sub.success || !sub.data) throw new Error(sub.error || 'Não foi possível preparar o aporte do sócio.');
        finalCategoryId = sub.data.id;
        resolvedClienteId = '';
      }

      const result = await lancamentoPrevistoService.createLancamentoPrevisto({
        item: tipo === 'receita' ? formData.item.trim() : despesaNames.despesa,
        valor_previsto: valorPorParcela,
        categoria_id: finalCategoryId,
        cliente_id: isSupplierCategory || socioId ? null : (resolvedClienteId || null),
        // Item 305: o fornecedor da receita vinculada ou da Despesa-fornecedor (o banco também o põe a partir dela)
        fornecedor_id: isSupplierCategory ? fornecedorId : (tipo === 'despesa' ? fornecedorDespesaId : null),
        // Item 1 (Bloco 56): o aporte do sócio vai sem projeto e sem cliente
        projeto_id: modoSocio ? null : (formData.projeto_id || null),
        tipo,
        recorrente: formData.recorrente,
        parcelas: numeroParcelas,
        dia_vencimento: parseInt(formData.dia_vencimento),
        data_inicio: dataInicio,
        observacao: formData.observacao.trim() || null,
        // Item 305, Bloco 48: a receita do projeto desmarcada em "Entra na saúde do projeto?" (só a desmarcada vai)
        entra_saude_projeto: tipo === 'receita' && formData.projeto_id && !modoSocio && !categoriaForaDaSaude && !formData.entra_saude_projeto ? false : undefined
      });

      if (result.success) {
        onSuccess(result.generationError);
        onClose();
      } else {
        setError(result.error || 'Erro ao criar lançamento previsto');
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao criar lançamento previsto');
    } finally {
      setLoading(false);
    }
  };

  const filteredProjects = projetos.filter(projeto =>
    projeto.title.toLowerCase().includes(projectSearch.toLowerCase())
  );

  // Item 303: na categoria vinculada a fornecedor, a lista só tem fornecedores
  const filteredClients = isSupplierCategoryId(formData.categoria_id) ? [] : clientes.filter(cliente =>
    cliente.name.toLowerCase().includes(clientSearch.toLowerCase())
  );

  const handleProjectSelect = (projeto: Project) => {
    setFormData({ ...formData, projeto_id: projeto.id });
    setProjectSearch(projeto.title);
    setIsProjectDropdownOpen(false);
  };

  const handleProjectInputChange = (value: string) => {
    setProjectSearch(value);
    setIsProjectDropdownOpen(true);
    if (!value) {
      setFormData({ ...formData, projeto_id: '' });
    }
  };

  const handleClientSelect = (cliente: Client) => {
    // Item 1 (Bloco 56): escolher um cliente sai do modo sócio (a categoria de aporte sai)
    const newCategoryId = (cliente as any).categoria_padrao_id || (categoriaDeAporte ? '' : formData.categoria_id);

    setFormData({
      ...formData,
      cliente_id: cliente.id,
      fornecedor_id: '',
      socio_profile_id: '',
      item: cliente.name,
      categoria_id: newCategoryId
    });
    setClientSearch(cliente.name);
    setItemSearch(cliente.name);
    setIsClientDropdownOpen(false);
  };

  const handleSupplierSelect = (fornecedor: Supplier) => {
    setFormData(prev => ({
      ...prev,
      fornecedor_id: fornecedor.id,
      cliente_id: '',
      socio_profile_id: '', // Item 1 (Bloco 56): escolher um fornecedor sai do modo sócio
      item: fornecedor.name,
      // Item 303: numa categoria comum, a categoria sugerida do fornecedor (receita de fornecedor só entra em categoria vinculada)
      categoria_id: isSupplierCategoryId(prev.categoria_id) ? prev.categoria_id : (fornecedor.suggestedCategoryId || (isAporteSociosCategory(prev.categoria_id, categorias) ? '' : prev.categoria_id))
    }));
    setClientSearch(fornecedor.name);
    setItemSearch(fornecedor.name);
    setIsClientDropdownOpen(false);
  };

  const handleClientInputChange = (value: string) => {
    setClientSearch(value);
    setIsClientDropdownOpen(true);

    if (!value) {
      setFormData({ ...formData, cliente_id: '', fornecedor_id: '', socio_profile_id: '', item: '' });
    } else {
      setFormData({ ...formData, cliente_id: '', fornecedor_id: '', socio_profile_id: '', item: value });
    }
  };

  const filteredFornecedores = fornecedores.filter(f =>
    f.name.toLowerCase().includes(clientSearch.toLowerCase())
  );

  // Obter despesas únicas (nível 2 da hierarquia)
  const uniqueDespesas = useMemo(() => {
    if (!formData.categoria_id) {
      return Array.from(
        new Set(
          categorias
            .filter(c => c.parent_id && !c.supplier_id && categorias.some(sub => sub.parent_id === c.id)) // Item 305: a Despesa-fornecedor vem pelo fornecedor
            .map(c => c.name)
        )
      ).sort();
    }

    return Array.from(
      new Set(
        categorias
          .filter(c =>
            c.parent_id === formData.categoria_id && !c.supplier_id &&
            categorias.some(sub => sub.parent_id === c.id)
          )
          .map(c => c.name)
      )
    ).sort();
  }, [formData.categoria_id, categorias]);

  // CORREÇÃO CRÍTICA: Obter itens baseados na despesa selecionada (nível 3) com case-insensitive
  const availableItems = useMemo(() => {
    if (!despesaSearch) return [];

    // Buscar a categoria da despesa ignorando maiúsculas/minúsculas
    const despesaCategoria = formData.categoria_id
      ? categorias.find(c =>
        c.name.toLowerCase() === despesaSearch.toLowerCase() &&
        c.parent_id === formData.categoria_id
      )
      : categorias.find(c =>
        c.name.toLowerCase() === despesaSearch.toLowerCase() &&
        c.parent_id &&
        categorias.some(sub => sub.parent_id === c.id)
      );

    if (!despesaCategoria) return [];

    // Retornar itens filhos dessa despesa específica
    return Array.from(
      new Set(
        categorias
          .filter(c => c.parent_id === despesaCategoria.id)
          .map(c => c.name)
      )
    ).sort();
  }, [despesaSearch, formData.categoria_id, categorias]);

  const handleDespesaSelect = (despesaNome: string) => {
    setDespesaSearch(despesaNome);

    // Buscar a categoria da despesa com case-insensitive
    const despesaCategoria = categorias.find(c =>
      c.name.toLowerCase() === despesaNome.toLowerCase() &&
      c.parent_id &&
      categorias.some(sub => sub.parent_id === c.id)
    );

    if (despesaCategoria && despesaCategoria.parent_id) {
      const rootCategoryId = formData.categoria_id || despesaCategoria.parent_id;
      setFormData({
        ...formData,
        despesa: despesaNome,
        categoria_id: rootCategoryId
      });
    } else {
      setFormData({ ...formData, despesa: despesaNome });
    }

    setIsDespesaDropdownOpen(false);
  };

  const handleItemSelect = (itemNome: string) => {
    setItemSearch(itemNome);
    setFormData({ ...formData, item: itemNome });
    setIsItemDropdownOpen(false);
  };

  const calculateParcelaPreview = () => {
    const valor = parseValorDigitado(formData.valor_previsto) ?? NaN;
    const parcelas = parseInt(formData.parcelas);
    if (!isNaN(valor) && !isNaN(parcelas) && parcelas > 0) {
      return (valor / parcelas).toFixed(2).replace('.', ',');
    }
    return null;
  };

  const rootCategorias = categorias.filter(c => !c.parent_id && c.tipo === tipo);
  // Item 305 (Bloco 49): a categoria só de fornecedores (a marca do caminhão) — a Despesa é só fornecedor do cadastro; nas
  // outras, a lista traz as Despesas comuns e os fornecedores (com o caminhão) juntos
  const despesaVinculada = tipo === 'despesa' && suppliersEnabled && !!categorias.find(c => c.id === formData.categoria_id)?.link_to_supplier;
  const buscaDespesa = despesaSearch.trim().toLowerCase();
  const opcoesDespesa: { nome: string; fornecedorId?: string }[] = tipo !== 'despesa' ? [] : [
    ...(despesaVinculada ? [] : uniqueDespesas.filter(d => d.toLowerCase().includes(buscaDespesa)).map(nome => ({ nome }))),
    ...(suppliersEnabled ? fornecedores.filter(f => f.name.toLowerCase().includes(buscaDespesa)).map(f => ({ nome: f.name, fornecedorId: f.id })) : []),
  ].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  // Item 305, Bloco 48: a categoria que não entra na saúde do projeto deixa a caixinha desmarcada e travada
  const categoriaForaDaSaude = !!categorias.find(c => c.id === formData.categoria_id)?.exclude_from_project_health;
  // Item 1 (decisões do Pedro, 08 e 09/12/2026; Bloco 56): o "modo sócio" — a categoria "Aportes dos sócios" (pela marca) ou um
  // sócio escolhido: o campo é o sócio (com a categoria escolhida antes, só os sócios), a programação vai sem projeto e sem
  // cliente, em Aportes › [sócio]; sai pelo "×", escolhendo um cliente ou um fornecedor, ou trocando de categoria
  const categoriaDeAporte = tipo === 'receita' && isAporteSociosCategory(formData.categoria_id, categorias);
  const modoSocio = categoriaDeAporte || (tipo === 'receita' && !!formData.socio_profile_id);
  const sociosFiltrados = isSupplierCategoryId(formData.categoria_id) ? [] : socios.filter(sc => sc.nome.toLowerCase().includes(clientSearch.toLowerCase()));
  const handleSocioSelect = (socio: { id: string; nome: string }) => {
    setFormData(prev => ({ ...prev, socio_profile_id: socio.id, cliente_id: '', fornecedor_id: '', item: socio.nome, categoria_id: aportesRootIn(categorias)?.id ?? prev.categoria_id, projeto_id: '', entra_saude_projeto: true }));
    setClientSearch(socio.nome);
    setItemSearch(socio.nome);
    setProjectSearch('');
    setIsProjectDropdownOpen(false);
    setIsClientDropdownOpen(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className={`flex items-center justify-between p-6 border-b ${tipo === 'receita' ? 'bg-green-50' : 'bg-red-50'}`}>
          <h2 className="text-2xl font-bold text-gray-900">
            Novo Lançamento Previsto - {tipo === 'receita' ? 'Receita' : 'Despesa'}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          {tipo === 'receita' && (
            <div className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <FileText className="inline w-4 h-4 mr-2" />
                Projeto (opcional)
              </label>
              <div className="relative">
                <input
                  ref={projectInputRef}
                  type="text"
                  value={projectSearch}
                  onChange={(e) => handleProjectInputChange(e.target.value)}
                  onFocus={() => setIsProjectDropdownOpen(true)}
                  className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder={modoSocio ? '' : projetos.length > 0 ? "Buscar projeto..." : "Nenhum projeto disponível"}
                  disabled={projetos.length === 0 || modoSocio}
                  title={modoSocio ? APORTE_SEM_PROJETO_HINT : undefined}
                />
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
                  {formData.projeto_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormData({ ...formData, projeto_id: '' });
                        setProjectSearch('');
                      }}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                </div>
              </div>

              {isProjectDropdownOpen && !modoSocio && filteredProjects.length > 0 && (
                <div
                  ref={projectDropdownRef}
                  className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto"
                >
                  {filteredProjects.map((projeto) => (
                    <button
                      key={projeto.id}
                      type="button"
                      onClick={() => handleProjectSelect(projeto)}
                      className={`w-full text-left px-4 py-2 hover:bg-primary-50 transition-colors ${formData.projeto_id === projeto.id ? 'bg-primary-100' : ''
                        }`}
                    >
                      <div className="font-medium text-gray-900">{projeto.title}</div>
                    </button>
                  ))}
                </div>
              )}
              {modoSocio && <p className="mt-1 text-xs text-gray-500">{APORTE_SEM_PROJETO_HINT}</p>}
              {!modoSocio && projetos.length === 0 && (
                <p className="mt-1 text-xs text-gray-500">
                  Crie um projeto primeiro para vinculá-lo à receita
                </p>
              )}
              {/* Item 305, Bloco 48: a caixinha "Entra na saúde do projeto?" — passa para os lançamentos gerados */}
              {formData.projeto_id && !modoSocio && (
                <label className="mt-2 flex items-center gap-2 text-sm text-gray-700" title={categoriaForaDaSaude ? 'A categoria inteira não entra na saúde do projeto (Financeiro › Categorias)' : 'O recebido e o % do contrato (no botão Financeiro do projeto e no portal do cliente). Desmarque, por exemplo, num reembolso.'}>
                  <input
                    type="checkbox"
                    checked={!categoriaForaDaSaude && formData.entra_saude_projeto}
                    disabled={categoriaForaDaSaude}
                    onChange={(e) => setFormData({ ...formData, entra_saude_projeto: e.target.checked })}
                    className="w-4 h-4 text-green-600 rounded focus:ring-green-500 disabled:opacity-50"
                  />
                  Entra na saúde do projeto
                </label>
              )}
            </div>
          )}

          {tipo === 'receita' ? (
            <div className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <User className="inline w-4 h-4 mr-2" />
                {suppliersEnabled ? 'Cliente / Fornecedor *' : 'Cliente *'}
              </label>
              <div className="relative">
                <input
                  ref={clientInputRef}
                  type="text"
                  value={clientSearch}
                  onChange={(e) => handleClientInputChange(e.target.value)}
                  onFocus={() => setIsClientDropdownOpen(true)}
                  className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder={suppliersEnabled ? 'Buscar cliente/fornecedor ou digitar nome da receita...' : 'Buscar cliente ou digitar nome da receita...'}
                  required
                />
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
                  {(formData.cliente_id || formData.fornecedor_id || formData.socio_profile_id) && (
                    <button
                      type="button"
                      onClick={() => {
                        // Item 1 (Bloco 56): o "×" também sai do modo sócio (o sócio e a categoria de aporte saem)
                        setFormData({ ...formData, cliente_id: '', fornecedor_id: '', socio_profile_id: '', item: '', ...(categoriaDeAporte ? { categoria_id: '' } : {}) });
                        setClientSearch('');
                      }}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                </div>
              </div>

              {isClientDropdownOpen && ((!categoriaDeAporte && (filteredClients.length > 0 || filteredFornecedores.length > 0)) || sociosFiltrados.length > 0) && (
                <div
                  ref={clientDropdownRef}
                  className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto"
                >
                  {(categoriaDeAporte ? [] : filteredClients).map((cliente) => (
                    <button
                      key={`c-${cliente.id}`}
                      type="button"
                      onClick={() => handleClientSelect(cliente)}
                      className={`w-full text-left px-4 py-2 hover:bg-green-50 transition-colors ${formData.cliente_id === cliente.id ? 'bg-green-100' : ''
                        }`}
                    >
                      <div className="font-medium text-gray-900">{cliente.name}</div>
                    </button>
                  ))}
                  {(categoriaDeAporte ? [] : filteredFornecedores).map((fornecedor) => (
                    <button
                      key={`f-${fornecedor.id}`}
                      type="button"
                      onClick={() => handleSupplierSelect(fornecedor)}
                      className={`w-full text-left px-4 py-2 hover:bg-amber-50 transition-colors ${formData.fornecedor_id === fornecedor.id ? 'bg-amber-100' : ''
                        }`}
                    >
                      <div className="font-medium text-gray-900 flex items-center gap-1.5">
                        {fornecedor.name}
                        <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full">Fornecedor</span>
                      </div>
                      {fornecedor.suggestedCategoryName && (
                        <div className="text-xs text-gray-500">{fornecedor.suggestedCategoryName}</div>
                      )}
                    </button>
                  ))}
                  {/* Item 1 (Bloco 56): os sócios, com a etiqueta SÓCIO (na categoria de aporte, só eles) */}
                  {sociosFiltrados.map(sc => (
                    <button
                      key={`s-${sc.id}`}
                      type="button"
                      onClick={() => handleSocioSelect(sc)}
                      className={`w-full text-left px-4 py-2 hover:bg-primary-50 transition-colors ${formData.socio_profile_id === sc.id ? 'bg-primary-100' : ''}`}
                    >
                      <div className="font-medium text-gray-900 flex items-center gap-1.5">
                        {sc.nome}
                        <span className="text-[10px] font-bold uppercase tracking-wide bg-primary-600 text-white px-1.5 py-0.5 rounded-full">{SOCIO_LABEL.singular}</span>
                      </div>
                      <div className="text-xs text-gray-500">Aporte do sócio</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Tag className="inline w-4 h-4 mr-2" />
                  Categoria *
                </label>
                <select
                  value={formData.categoria_id}
                  onChange={(e) => setFormData({ ...formData, categoria_id: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent uppercase"
                  required
                >
                  <option value="">Selecione uma categoria</option>
                  {categorias.filter(c => !c.parent_id && c.tipo === tipo).map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Tag className="inline w-4 h-4 mr-2" />
                  {despesaVinculada ? 'Despesa (fornecedor do cadastro) *' : 'Despesa *'}
                </label>
                <input
                  ref={despesaInputRef}
                  type="text"
                  value={despesaSearch}
                  onChange={(e) => {
                    setDespesaSearch(e.target.value);
                    setFormData({ ...formData, despesa: e.target.value, fornecedor_id: '' });
                    setIsDespesaDropdownOpen(true);
                  }}
                  onFocus={() => setIsDespesaDropdownOpen(true)}
                  onBlur={() => {
                    setTimeout(() => {
                      setIsDespesaDropdownOpen(false);
                    }, 300);
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent uppercase font-medium"
                  placeholder={despesaVinculada ? 'Escolha o fornecedor ou digite um nome novo...' : 'Digite ou selecione a despesa...'}
                  required
                />
                {/* Item 305 (Bloco 49): as Despesas comuns e os fornecedores do cadastro juntos (na só de fornecedores, só eles) */}
                {isDespesaDropdownOpen && opcoesDespesa.length > 0 && (
                  <div
                    ref={despesaDropdownRef}
                    className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-48 overflow-y-auto"
                  >
                    {opcoesDespesa.map((o) => (
                      <button
                        key={`${o.fornecedorId || 'despesa'}-${o.nome}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          if (o.fornecedorId) {
                            setDespesaSearch(o.nome);
                            setFormData({ ...formData, despesa: o.nome, fornecedor_id: o.fornecedorId });
                            setIsDespesaDropdownOpen(false);
                          } else {
                            handleDespesaSelect(o.nome);
                          }
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-red-50 text-sm font-medium uppercase flex items-center gap-2"
                      >
                        {o.fornecedorId && <Truck size={13} className="flex-shrink-0 text-gray-400" aria-label="fornecedor do cadastro" />}
                        <span>{o.nome}</span>
                      </button>
                    ))}
                  </div>
                )}
                {despesaVinculada && (
                  <p className="text-[11px] text-gray-400 mt-1">Esta categoria é só de fornecedores: a Despesa é um fornecedor do cadastro ({SUPPLIERS_MENU_PATH}). Um nome novo vira fornecedor depois de confirmar.</p>
                )}
              </div>

              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Tag className="inline w-4 h-4 mr-2" />
                  Item (opcional)
                </label>
                <input
                  ref={itemInputRef}
                  type="text"
                  value={itemSearch}
                  onChange={(e) => {
                    setItemSearch(e.target.value);
                    setFormData({ ...formData, item: e.target.value });
                    setIsItemDropdownOpen(true);
                  }}
                  onFocus={() => setIsItemDropdownOpen(true)}
                  onBlur={() => {
                    setTimeout(() => {
                      setIsItemDropdownOpen(false);
                    }, 300);
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent uppercase font-medium"
                  placeholder="Digite ou selecione o item..."
                />
                {isItemDropdownOpen && availableItems.filter(item =>
                  item.toLowerCase().includes(itemSearch.toLowerCase())
                ).length > 0 && (
                    <div
                      ref={itemDropdownRef}
                      className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-48 overflow-y-auto"
                    >
                      {availableItems.filter(item =>
                        item.toLowerCase().includes(itemSearch.toLowerCase())
                      ).map((item) => (
                        <button
                          key={item}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleItemSelect(item);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-red-50 text-sm font-medium uppercase"
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  )}
              </div>

            </>
          )}

          {tipo === 'receita' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Tag className="inline w-4 h-4 mr-2" />
                Categoria *
              </label>
              <select
                value={formData.categoria_id}
                onChange={(e) => {
                  // Item 1 (Bloco 56): escolher "Aportes dos sócios" entra no modo sócio (o projeto e o cliente ou fornecedor saem);
                  // outra categoria sai dele (o sócio escolhido sai)
                  const aporte = isAporteSociosCategory(e.target.value, categorias);
                  const tinhaClienteOuFornecedor = !!(formData.cliente_id || formData.fornecedor_id);
                  const tinhaSocio = !!formData.socio_profile_id;
                  setFormData({ ...formData, categoria_id: e.target.value, ...(aporte ? { projeto_id: '', entra_saude_projeto: true, cliente_id: '', fornecedor_id: '', ...(tinhaClienteOuFornecedor ? { item: '' } : {}) } : { socio_profile_id: '', ...(tinhaSocio ? { item: '' } : {}) }) });
                  if (aporte) { setProjectSearch(''); setIsProjectDropdownOpen(false); }
                  if ((aporte && tinhaClienteOuFornecedor) || (!aporte && tinhaSocio)) setClientSearch('');
                }}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              >
                <option value="">Selecione uma categoria</option>
                {rootCategorias.map(cat => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <DollarSign className="inline w-4 h-4 mr-2" />
              {/* Item 298 (R5-19): no recorrente é o valor de cada mês, não um total */}
              {formData.recorrente ? 'Valor de cada mês *' : 'Valor Total *'}
            </label>
            {/* Item 304 (R6-4): o campo de valor do Financeiro (antes os pontos sumiam ao digitar: "49.90" virava 4.990,00) */}
            <ValorInput
              value={parseValorDigitado(formData.valor_previsto)}
              onChange={(n) => setFormData((prev) => ({ ...prev, valor_previsto: formatValorDigitado(n) }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="0,00"
              required
            />
          </div>

          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="recorrente"
              checked={formData.recorrente}
              onChange={(e) => setFormData({ ...formData, recorrente: e.target.checked, parcelas: '' })}
              className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
            />
            <label htmlFor="recorrente" className="text-sm font-medium text-gray-700 cursor-pointer">
              É recorrente (aparece todos os meses)
            </label>
          </div>

          {!formData.recorrente && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Hash className="inline w-4 h-4 mr-2" />
                Número de Parcelas (opcional)
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={formData.parcelas}
                onChange={(e) => setFormData({ ...formData, parcelas: e.target.value })}
                onWheel={(e) => e.currentTarget.blur()}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                placeholder="Deixe vazio para lançamento único"
              />
              <p className="mt-1 text-sm text-gray-500">
                Deixe vazio para lançamento único ou informe entre 1 e 120 parcelas
              </p>
              {calculateParcelaPreview() && (
                <div className="mt-2 p-3 bg-primary-50 border border-primary-200 rounded-lg">
                  <p className="text-sm text-primary-800">
                    <strong>Valor de cada parcela:</strong> R$ {calculateParcelaPreview()}
                  </p>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="inline w-4 h-4 mr-2" />
              Data de Início *
            </label>
            <input
              type="date"
              value={formData.data_inicio && formData.dia_vencimento ? `${formData.data_inicio}-${formData.dia_vencimento.padStart(2, '0')}` : ''}
              onChange={(e) => {
                const [year, month, day] = e.target.value.split('-');
                setFormData({ ...formData, data_inicio: `${year}-${month}`, dia_vencimento: String(parseInt(day, 10)) });
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              required
            />
            {(formData.recorrente || (formData.parcelas && parseInt(formData.parcelas) > 1)) && (
              <p className="text-xs text-gray-500 mt-1">O dia escolhido se repete em cada ocorrência futura.</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Observação (opcional)
            </label>
            <textarea
              value={formData.observacao}
              onChange={(e) => setFormData({ ...formData, observacao: e.target.value })}
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
              placeholder="Adicione observações sobre este lançamento previsto..."
            />
          </div>

          <div className="flex justify-end space-x-3 pt-4 border-t">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`px-6 py-2 rounded-lg text-white transition-colors ${tipo === 'receita'
                ? 'bg-green-600 hover:bg-green-700'
                : 'bg-red-600 hover:bg-red-700'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              disabled={loading}
            >
              {loading ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
      {newSubcategoryDialog}
    </div>
  );
};

export default LancamentoPrevistoModal;