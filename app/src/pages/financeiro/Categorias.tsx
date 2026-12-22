import LoadErrorBanner from '../../components/ui/LoadErrorBanner.tsx';
import React, { useEffect, useState, useMemo } from 'react';
import { Plus, Trash2, Edit2, ChevronDown, ChevronRight, Circle, Search, EyeOff, Truck } from 'lucide-react';
import { categoryService, Categoria, DISTRIBUICAO_LUCROS } from '../../services/categoryService';
import { DRE_GROUPS, dreGroupLabel, ehDesdeSempre, resolveDreGroup, type DrePeriodos } from '../../utils/dreGroups.ts';
import { drePeriodService } from '../../services/drePeriodService.ts';
import { Protect } from '../../components/auth/Protect.tsx';
import Notification, { NotificationType } from '../../components/ui/Notification';
import { useFinanceContext } from '../../contexts/FinanceContext';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { SUPPLIERS_MENU_PATH } from '../../utils/clientsMenuLabel.ts';
import { lancamentoService } from '../../services/lancamentoService';
import { useSocios } from '../../contexts/SociosContext.tsx';

// Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): o que a categoria só de fornecedores (o caminhão) faz, numa
// frase — na janela, ao marcar, e na dica do caminhão (onde o "+" da categoria principal some)
const fraseVinculada = (tipo: 'receita' | 'despesa') => tipo === 'despesa'
  ? `Só de fornecedores: as Despesas desta categoria são os fornecedores do cadastro (${SUPPLIERS_MENU_PATH}) — cada um aparece sozinho no primeiro lançamento, e os itens ficam debaixo dele. Nas outras categorias, o fornecedor também pode ser a Despesa, ao lado das Despesas comuns.`
  : `Cada lançamento desta categoria escolhe um fornecedor do cadastro (${SUPPLIERS_MENU_PATH}) e o projeto, se houver; os fornecedores e os projetos aparecem embaixo da categoria, só para consulta.`;

interface CategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Item 298 (R5-26): devolve se gravou — com erro ("Já existe…") a janela fica aberta */
  onSave: (nome: string, icone: string, cor: string, excludeFromProjectHealth: boolean, linkToSupplier: boolean, dreGroup: string | null) => Promise<boolean>;
  title: string;
  tipo: 'receita' | 'despesa';
  editingCategory?: Categoria | null;
  isSubcategory?: boolean;
  /** Item 298 (ajuste 2): a categoria-mãe (na criação, a escolhida; na edição, a de parent_id) — sob uma pessoa da Equipe
   *  o item escolhe só "Segue a pessoa" ou "Fora da DRE" */
  parentCategory?: Categoria | null;
  /** a linha da DRE efetiva da mãe ("Remuneração dos sócios"), para o texto da opção "Segue a pessoa" */
  parentDreLabel?: string;
  /** Bloco 60: o histórico da linha da DRE da categoria (a solta que era de uma pessoa); com histórico, a linha fica travada */
  historico?: HistoricoLinha[];
}

// Item 299 (parte 9): o nome da linha da DRE de uma pessoa da Equipe, igual nas duas janelas (pessoa e item)
const linhaDaPessoa = (dreGroup: string | null): string =>
  dreGroup === 'remuneracao_socios' ? 'Remuneração dos sócios' : dreGroup === 'custo_direto' ? 'Equipe — custo direto' : dreGroupLabel(dreGroup);

// Bloco 58: o dia de um período ('AAAA-MM-DD') como dd/mm/aaaa
const diaBr = (dia: string): string => { const [a, m, d] = dia.slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
/** Bloco 58: uma linha do histórico da linha da DRE da pessoa ("desde 11/12/2026: Remuneração dos sócios"; "antes: …") */
interface HistoricoLinha { quando: string; linha: string }

// Item 298 (D6): categoria principal sempre classificada na DRE — o padrão por tipo
const dreGroupPadrao = (tipo: 'receita' | 'despesa'): string => (tipo === 'receita' ? 'receita_bruta' : 'despesa_operacional');

// Item 298 (P16): a linha da DRE da categoria de uma pessoa da equipe (o nome segue o cadastro; só a linha é editável)
// Item 4 (09/12/2026, Bloco 54): com o banco já seguindo o Sócio (travada), a linha é DEFINIDA NA EQUIPE — a janela só mostra;
// muda pela escolha Sócio / Administrador da pessoa. Sem o Bloco 54 no banco, a janela de antes.
interface DreLineModalProps {
  categoria: Categoria | null;
  onClose: () => void;
  onSave: (dreGroup: string | null) => Promise<void>;
  travada?: boolean;
  /** Bloco 58: o histórico da linha (o mais recente primeiro); vazio = nunca trocou */
  historico?: HistoricoLinha[];
}

const DreLineModal: React.FC<DreLineModalProps> = ({ categoria, onClose, onSave, travada = false, historico = [] }) => {
  const [valor, setValor] = useState<string>(categoria?.dre_group || '');
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setValor(categoria?.dre_group || ''); }, [categoria]);
  if (!categoria) return null;
  // Item 299 (parte 9): os textos dizem para quem é cada linha (pedido do Pedro — as duas janelas fazem coisas diferentes)
  const opcoes: { key: string; label: string; hint: string }[] = [
    { key: 'remuneracao_socios', label: 'Remuneração dos sócios (para quem é sócio)', hint: `Linha 5a da DRE, separada do custo da equipe. O item "${DISTRIBUICAO_LUCROS}" (Fora da DRE) fica pronto embaixo da pessoa.` },
    { key: '', label: 'Equipe — custo direto (para quem é funcionário)', hint: 'Linha 4 da DRE (Custos diretos), como a categoria Equipe.' },
  ];
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <h3 className="text-xl font-semibold text-gray-900 mb-1">Linha da DRE desta pessoa</h3>
        <p className="text-sm font-medium text-gray-800">{categoria.name}</p>
        <p className="text-sm text-gray-600 mb-4">Vale para tudo o que esta pessoa recebe (salário, 13º, férias…), salvo os itens marcados como Fora da DRE.</p>
        {travada && (
          <p className="mb-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600" data-dre-definida-na-equipe>
            <strong>Definido na Equipe.</strong> O Titular e os Sócios ficam em Remuneração dos sócios; as outras pessoas, na linha da Equipe. Para mudar, a escolha Sócio / Administrador da pessoa, na Equipe.
          </p>
        )}
        {historico.length > 0 && (
          <div className="mb-3 rounded-lg border border-gray-200 p-3 text-xs text-gray-700" data-dre-historico>
            <p className="font-semibold text-gray-800 mb-1">Histórico</p>
            <ul className="space-y-0.5">
              {historico.map(h => <li key={h.quando}><span className="text-gray-500">{h.quando}:</span> {h.linha}</li>)}
            </ul>
            <p className="mt-1 text-gray-500">Cada pagamento fica na linha que valia na data dele.</p>
          </div>
        )}
        <div className="space-y-2">
          {opcoes.map(o => (
            <label key={o.key} className={`flex items-start gap-3 p-3 border rounded-lg ${travada ? 'cursor-default' : 'cursor-pointer'} ${valor === o.key ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:bg-gray-50'}`}>
              <input type="radio" name="dreLine" checked={valor === o.key} onChange={() => setValor(o.key)} className="mt-1" disabled={travada} />
              <span>
                <span className="block text-sm font-medium text-gray-900">{o.label}</span>
                <span className="block text-xs text-gray-500">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="flex gap-3 mt-6">
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">{travada ? 'Fechar' : 'Cancelar'}</button>
          {!travada && <button
            type="button"
            disabled={salvando}
            onClick={async () => { setSalvando(true); try { await onSave(valor || null); } finally { setSalvando(false); } }}
            className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60"
          >
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>}
        </div>
      </div>
    </div>
  );
};

const CategoryModal: React.FC<CategoryModalProps> = ({
  isOpen,
  onClose,
  onSave,
  title,
  tipo,
  editingCategory,
  isSubcategory,
  parentCategory,
  parentDreLabel,
  historico = [],
}) => {
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('Circle');
  const [excludeFromProjectHealth, setExcludeFromProjectHealth] = useState(false);
  const [linkToSupplier, setLinkToSupplier] = useState(false);
  // Item 271.22 (#47-F): grupo na DRE ('' = herda a raiz / não classificada)
  const [dreGroup, setDreGroup] = useState('');

  // Decisão do Pedro (25/09/2026): sem personalização — receita é sempre verde,
  // despesa é sempre vermelha.
  const corPadrao = tipo === 'receita' ? '#10B981' : '#EF4444';

  // isSubcategory só reflete corretamente a CRIAÇÃO (via parentId); na edição,
  // a raiz de verdade vem de editingCategory.parent_id.
  const isRootCategory = editingCategory ? !editingCategory.parent_id : !isSubcategory;
  // Item 298 (ajuste 2): item de uma pessoa da Equipe (Equipe › Pessoa › Item) — segue a pessoa ou fica Fora da DRE
  const sobPessoa = !isRootCategory && !!parentCategory?.profile_id;

  useEffect(() => {
    // Item 298 (D6): categoria principal nasce (e fica) classificada — sem a opção "não classificada"; o padrão é por tipo
    const raiz = editingCategory ? !editingCategory.parent_id : !isSubcategory;
    if (editingCategory) {
      setNome(editingCategory.name);
      setIcone(editingCategory.icone || 'Circle');
      setExcludeFromProjectHealth(editingCategory.exclude_from_project_health || false);
      setLinkToSupplier(editingCategory.link_to_supplier || false);
      setDreGroup(editingCategory.dre_group || (raiz ? dreGroupPadrao(tipo) : ''));
    } else {
      setNome('');
      setIcone('Circle');
      setExcludeFromProjectHealth(false);
      setLinkToSupplier(false);
      setDreGroup(raiz ? dreGroupPadrao(tipo) : '');
    }
  }, [editingCategory, tipo, isSubcategory]);

  const [salvando, setSalvando] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || salvando) return;
    setSalvando(true);
    try {
      // Item 298 (R5-26): só limpa (e a janela só fecha) quando gravou
      const ok = await onSave(nome.trim(), icone, corPadrao, excludeFromProjectHealth, linkToSupplier, (isRootCategory ? (dreGroup || dreGroupPadrao(tipo)) : dreGroup) || null);
      if (ok) {
        setNome('');
        setIcone('Circle');
        setExcludeFromProjectHealth(false);
        setLinkToSupplier(false);
        setDreGroup('');
      }
    } finally {
      setSalvando(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <h3 className="text-xl font-semibold text-gray-900 mb-4">{title}</h3>
        <form onSubmit={handleSubmit}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nome da {isSubcategory ? 'Subcategoria' : 'Categoria'}
              </label>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-60"
                placeholder={`Ex: ${tipo === 'receita' ? 'Consultoria' : 'Salários'}`}
                disabled={!!editingCategory?.supplier_id}
                autoFocus
              />
              {/* Item 305 (Bloco 49): a Despesa que é um fornecedor tem o nome do cadastro */}
              {editingCategory?.supplier_id && (
                <p className="mt-1 text-xs text-gray-500">É um fornecedor do cadastro: o nome segue o cadastro ({SUPPLIERS_MENU_PATH}).</p>
              )}
            </div>
          </div>
          {isRootCategory && (
            <div className="space-y-2 pt-1">
              {tipo === 'receita' && (
              <label className="flex items-center gap-2 text-sm text-gray-700" title="Os valores desta categoria não entram no Total Recebido nem no Falta Receber do projeto, nem no portal do cliente. Entram em todos os relatórios (em Receita por Cliente, numa linha própria).">
                <input
                  type="checkbox"
                  checked={excludeFromProjectHealth}
                  onChange={(e) => setExcludeFromProjectHealth(e.target.checked)}
                  className="rounded border-gray-300"
                />
                Não entra na saúde do projeto
              </label>
              )}
              {/* Item 276.8: sem Fornecedores no plano a opção some (criação e edição); a categoria já vinculada continua
                  vinculada — o valor guardado vai igual no salvar */}
              <Protect feature="suppliers" upgradeHint={false}>
              <label className="flex items-center gap-2 text-sm text-gray-700" title={fraseVinculada(tipo)}>
                <input
                  type="checkbox"
                  checked={linkToSupplier}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    // Item 305 (Bloco 49): só de fornecedores só se as Despesas que ela já tem são fornecedores (a receita, sem
                    // nenhuma subcategoria) — o banco recusa do mesmo jeito
                    const filhas = editingCategory?.subcategorias || editingCategory?.children || [];
                    const comuns = tipo === 'despesa' ? filhas.filter(c => !c.supplier_id).length : filhas.length;
                    if (checked && comuns > 0) {
                      await systemDialogs.alert(tipo === 'despesa'
                        ? `Esta categoria tem ${comuns === 1 ? '1 Despesa que não é fornecedor' : `${comuns} Despesas que não são fornecedores`} do cadastro. Para ela ser só de fornecedores, mova ou exclua essas Despesas antes.`
                        : `Esta categoria tem ${comuns === 1 ? '1 subcategoria' : `${comuns} subcategorias`}. A receita vinculada a fornecedor não tem subcategoria (o fornecedor vai no lançamento): exclua-as antes.`);
                      return;
                    }
                    setLinkToSupplier(checked);
                  }}
                  className="rounded border-gray-300"
                />
                {tipo === 'receita' ? 'Vincular a fornecedor em vez de cliente' : 'Vincular a fornecedor'}
              </label>
              {/* Item 305 (g): ao marcar, o que muda nos lançamentos */}
              {linkToSupplier && <p className="ml-6 text-xs text-gray-500">{fraseVinculada(tipo)}</p>}
              </Protect>
            </div>
          )}

          {/* Item 271.22 (#47-F): grupo na DRE — raiz define, subcategoria pode sobrepor (vazio = herda) */}
          {/* Item 276.3: o campo só aparece com a DRE no plano (o valor gravado fica guardado) */}
          <Protect feature="finance_dre" upgradeHint={false}>
          <div className="pt-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Grupo na DRE</label>
            {/* Bloco 60: a categoria com histórico de linha na DRE (a solta que era de uma pessoa) mostra o histórico e não troca
                de linha aqui — o banco também recusa */}
            {historico.length > 0 && (
              <div className="mb-2 rounded-lg border border-gray-200 p-3 text-xs text-gray-700" data-dre-historico>
                <p className="font-semibold text-gray-800 mb-1">Histórico</p>
                <ul className="space-y-0.5">
                  {historico.map(h => <li key={h.quando}><span className="text-gray-500">{h.quando}:</span> {h.linha}</li>)}
                </ul>
                <p className="mt-1 text-gray-500" data-dre-linha-travada>Esta categoria tem histórico na DRE (era de uma pessoa da Equipe): a linha fica como está, para cada pagamento continuar na linha do seu período.</p>
              </div>
            )}
            <select
              value={dreGroup}
              onChange={(e) => setDreGroup(e.target.value)}
              disabled={historico.length > 0}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:opacity-60"
            >
              {/* Item 298 (D6): a principal é sempre classificada (obrigatório); a subcategoria pode herdar */}
              {/* Item 298 (ajuste 2): o item de uma pessoa da Equipe só segue a pessoa ou fica Fora da DRE (retirada do sócio) */}
              {sobPessoa ? (
                <>
                  {/* Item 299 (parte 9) */}
                  <option value="">Segue a pessoa{parentDreLabel ? ` (hoje: ${parentDreLabel})` : ''}</option>
                  <option value="fora_dre">Fora da DRE (retirada de lucro: não é despesa, só sai do caixa)</option>
                </>
              ) : (
                <>
                  {!isRootCategory && <option value="">Herda da categoria principal</option>}
                  {DRE_GROUPS.filter((g) => g.tipo === 'ambos' || g.tipo === tipo).map((g) => (
                    <option key={g.key} value={g.key}>{g.label}</option>
                  ))}
                </>
              )}
            </select>
            <p className="text-[11px] text-gray-400 mt-1">
              {sobPessoa
                ? 'Segue a pessoa: entra na linha da DRE dela (a da janela da pessoa). Fora da DRE: retirada de lucro — sai do caixa sem ser despesa.'
                : `${isRootCategory ? 'Obrigatório: ' : ''}define em que linha da DRE (Relatórios) os lançamentos desta categoria entram.`}
            </p>
          </div>
          </Protect>

          <div className="flex gap-3 mt-6">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className={`flex-1 px-4 py-2 text-white rounded-lg transition-colors disabled:opacity-60 ${tipo === 'receita'
                ? 'bg-green-600 hover:bg-green-700'
                : 'bg-red-600 hover:bg-red-700'
                }`}
            >
              {salvando ? 'Salvando…' : editingCategory ? 'Atualizar' : 'Criar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Categorias: React.FC = () => {
  // Item 272.18: depois de criar, editar ou excluir, a lista compartilhada (Receitas/Despesas) é atualizada — antes elas
  // continuavam oferecendo uma categoria já excluída até recarregar a página, e o banco recusava a receita (23503)
  const { refreshCategorias } = useFinanceContext();
  const [receitasCategorias, setReceitasCategorias] = useState<Categoria[]>([]);
  const [despesasCategorias, setDespesasCategorias] = useState<Categoria[]>([]);
  // Item 298 (ajuste 2): a lista plana (todos os níveis) — para achar a mãe de um item e a linha da DRE efetiva dela
  const [flatReceitas, setFlatReceitas] = useState<Categoria[]>([]);
  const [flatDespesas, setFlatDespesas] = useState<Categoria[]>([]);
  // Item 305 (e): os fornecedores usados nos lançamentos, por categoria — agrupados pela categoria principal (com os projetos)
  const [usosFornecedor, setUsosFornecedor] = useState<{ categoria_id: string; fornecedor_id: string; nome: string; lancamentos: number; projetos: string[] }[]>([]);
  useEffect(() => {
    lancamentoService.getFornecedoresUsadosPorCategoria().then(r => { if (r.success && r.data) setUsosFornecedor(r.data); });
  }, []);
  const fornecedoresUsados = useMemo(() => {
    const todas = [...flatReceitas, ...flatDespesas];
    const porId = new Map(todas.map(c => [c.id, c]));
    const raizDe = (id: string) => { let c = porId.get(id); while (c?.parent_id && porId.get(c.parent_id)) c = porId.get(c.parent_id); return c?.id; };
    const mapa = new Map<string, { nome: string; lancamentos: number; projetos: string[] }[]>();
    for (const u of usosFornecedor) {
      const raiz = raizDe(u.categoria_id);
      if (!raiz) continue;
      const lista = mapa.get(raiz) || [];
      const existente = lista.find(x => x.nome === u.nome);
      if (existente) {
        existente.lancamentos += u.lancamentos;
        u.projetos.forEach(p => { if (!existente.projetos.includes(p)) existente.projetos.push(p); });
      } else lista.push({ nome: u.nome, lancamentos: u.lancamentos, projetos: [...u.projetos] });
      mapa.set(raiz, lista);
    }
    mapa.forEach(lista => lista.forEach(f => f.projetos.sort((a, b) => a.localeCompare(b, 'pt-BR'))));
    mapa.forEach(lista => lista.sort((a, b) => b.lancamentos - a.lancamentos || a.nome.localeCompare(b.nome, 'pt-BR')));
    return mapa;
  }, [usosFornecedor, flatReceitas, flatDespesas]);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
  // Bloco 58: os períodos da linha da DRE das pessoas (vazio sem o bloco no banco); a leitura que falhou mantém o último estado
  const [drePeriodos, setDrePeriodos] = useState<DrePeriodos>(new Map());
  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);

  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    tipo: 'receita' | 'despesa';
    parentId?: string;
    editingCategory?: Categoria | null;
  }>({
    isOpen: false,
    tipo: 'receita',
    editingCategory: null
  });

  // REMOVIDO: Estados e funções de toggleSubcategory que não eram utilizados
  const [searchReceita, setSearchReceita] = useState('');
  const [searchDespesa, setSearchDespesa] = useState('');

  useEffect(() => {
    initializeCategories();
  }, []);

  const initializeCategories = async () => {
    await categoryService.seedDefaultCategories();
    await loadCategories();
  };

  const loadCategories = async () => {
    setLoading(true);
    try {
      const [receitasResult, despesasResult, periodosResult] = await Promise.all([
        categoryService.getCategoriesByType('receita'),
        categoryService.getCategoriesByType('despesa'),
        drePeriodService.listar() // Bloco 58
      ]);

      // Item 274.11 / Bloco 58: o que não carregou
      const falhou: string[] = [];
      if (!receitasResult.success || !despesasResult.success) falhou.push('as categorias');
      if (!periodosResult.success) falhou.push('o histórico da linha da DRE das pessoas');
      setLoadError(falhou.length ? falhou.join(' e ') : null);
      if (periodosResult.success) setDrePeriodos(periodosResult.data.periodos);
      if (receitasResult.success && receitasResult.data) {
        setFlatReceitas(receitasResult.data);
        const receitasTree = categoryService.buildCategoryTree(receitasResult.data);
        setReceitasCategorias(receitasTree);
      }

      if (despesasResult.success && despesasResult.data) {
        // Bloco 54: o "Distribuição de lucros" de cada sócio nasce no banco (a tela não cria mais)
        const despesas = despesasResult.data;
        setFlatDespesas(despesas);
        const despesasTree = categoryService.buildCategoryTree(despesas);
        setDespesasCategorias(despesasTree);
      }
    } catch (error) {
      console.error('Erro ao carregar categorias:', error);
      setLoadError('as categorias'); // Item 274.11
    } finally {
      setLoading(false);
    }
  };

  const toggleCategory = (categoryId: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryId)) {
      newExpanded.delete(categoryId);
    } else {
      newExpanded.add(categoryId);
    }
    setExpandedCategories(newExpanded);
  };

  const handleCreateCategory = (tipo: 'receita' | 'despesa') => {
    setModalState({
      isOpen: true,
      tipo,
      editingCategory: null
    });
  };

  const handleCreateSubcategory = (parentId: string, tipo: 'receita' | 'despesa') => {
    setModalState({
      isOpen: true,
      tipo,
      parentId,
      editingCategory: null
    });
  };

  const handleEditCategory = (category: Categoria) => {
    setModalState({
      isOpen: true,
      tipo: category.tipo,
      editingCategory: category
    });
  };

  // Item 298 (R5-26): devolve se gravou — a janela só fecha no sucesso; "Já existe…" é erro (vermelho)
  const handleSaveCategory = async (
    nome: string,
    icone: string,
    cor: string,
    excludeFromProjectHealth: boolean,
    linkToSupplier: boolean,
    dreGroup: string | null = null // Item 271.22
  ): Promise<boolean> => {
    try {
      if (modalState.editingCategory) {
        const result = await categoryService.updateCategory(
          modalState.editingCategory.id,
          nome,
          icone,
          cor,
          excludeFromProjectHealth,
          linkToSupplier,
          dreGroup
        );

        if (result.success) {
          // Item 272.27: o nome novo também vai para os lançamentos e orçamentos que guardavam o antigo
          setNotification(result.copiesError
            ? { type: 'warning', message: `Categoria atualizada, mas o nome não foi trocado em alguns lançamentos: ${result.copiesError}` }
            : {
              type: 'success',
              message: result.copiesUpdated
                ? `Categoria atualizada! O nome novo foi aplicado em ${result.copiesUpdated} ${result.copiesUpdated === 1 ? 'lançamento ou orçamento' : 'lançamentos e orçamentos'}.`
                : 'Categoria atualizada com sucesso!'
            });
          await loadCategories();
          void refreshCategorias(); // Item 272.18
        } else {
          setNotification({
            type: 'error',
            message: result.error || 'Erro ao atualizar categoria'
          });
          return false;
        }
      } else {
        const result = await categoryService.createCategory(
          nome,
          modalState.tipo,
          icone,
          cor,
          modalState.parentId || null,
          excludeFromProjectHealth,
          linkToSupplier,
          dreGroup
        );

        if (result.success && result.alreadyExisted) {
          setNotification({ type: 'error', message: `Já existe uma categoria com o nome "${nome}"${modalState.parentId ? ' nesta categoria' : ''}. Escolha outro nome.` });
          return false;
        }
        if (result.success) {
          setNotification({ type: 'success', message: modalState.parentId ? 'Subcategoria criada com sucesso!' : 'Categoria criada com sucesso!' });
          await loadCategories();
          void refreshCategorias(); // Item 272.18
          if (modalState.parentId) {
            setExpandedCategories(prev => new Set(prev).add(modalState.parentId!));
          }
        } else {
          setNotification({
            type: 'error',
            message: result.error || 'Erro ao criar categoria'
          });
          return false;
        }
      }

      setModalState({ isOpen: false, tipo: 'receita', editingCategory: null });
      return true;
    } catch (error) {
      setNotification({
        type: 'error',
        message: 'Erro ao salvar categoria'
      });
      return false;
    }
  };

  // Item 298 (R5-26): antes de excluir, conta o que a categoria E as subcategorias dela têm (lançamentos, orçamentos,
  // metas, projetos) — em uso, recusa com as contagens; vazia mas com subcategorias, lista e pede "excluir" por escrito;
  // apaga de baixo para cima (o banco não cascateia — antes mostrava o erro cru da FK)
  const handleDeleteCategory = async (categoryId: string) => {
    try {
      const impacto = await categoryService.getDeleteImpact(categoryId);
      if (!impacto.success || !impacto.data) {
        setNotification({ type: 'error', message: impacto.error || 'Não foi possível conferir a categoria. Tente de novo.' });
        return;
      }
      const { descendentes, lancamentos, orcamentos, metas, projetos } = impacto.data;
      const emUso: string[] = [];
      if (lancamentos > 0) emUso.push(`${lancamentos} ${lancamentos === 1 ? 'lançamento' : 'lançamentos'}`);
      if (orcamentos > 0) emUso.push(`${orcamentos} ${orcamentos === 1 ? 'lançamento previsto' : 'lançamentos previstos'}`);
      if (metas > 0) emUso.push(`${metas} ${metas === 1 ? 'meta' : 'metas'}`);
      if (projetos > 0) emUso.push(`${projetos} ${projetos === 1 ? 'projeto' : 'projetos'}`);
      if (emUso.length > 0) {
        await systemDialogs.alert(
          `Esta categoria${descendentes.length > 0 ? ' (ou uma subcategoria dela)' : ''} está em uso: ${emUso.join(', ')}. Para excluí-la, mova ou exclua antes o que a usa.`,
          { title: 'Não dá para excluir' }
        );
        return;
      }
      if (descendentes.length > 0) {
        const nomes = descendentes.slice(0, 8).map(c => c.name).join(', ') + (descendentes.length > 8 ? `, … (+${descendentes.length - 8})` : '');
        const digitado = await systemDialogs.prompt(
          `Esta categoria tem ${descendentes.length} ${descendentes.length === 1 ? 'subcategoria' : 'subcategorias'} (${nomes}), todas sem lançamentos. Todas serão excluídas junto. Digite "excluir" para confirmar.`,
          { title: 'Excluir categoria e subcategorias', confirmLabel: 'Excluir', danger: true, placeholder: 'excluir' }
        );
        if (digitado === null) return;
        if (digitado.trim().toLowerCase() !== 'excluir') {
          setNotification({ type: 'warning', message: 'Nada foi excluído — era preciso digitar "excluir".' });
          return;
        }
      } else if (!(await systemDialogs.confirm('Tem certeza que deseja excluir esta categoria? Esta ação não pode ser desfeita.', { danger: true, confirmLabel: 'Excluir' }))) {
        return;
      }

      const result = await categoryService.deleteCategoryTree(categoryId);

      if (result.success) {
        setNotification({
          type: 'success',
          message: result.deleted && result.deleted > 1 ? `Categoria e ${result.deleted - 1} ${result.deleted - 1 === 1 ? 'subcategoria excluídas' : 'subcategorias excluídas'}.` : 'Categoria excluída com sucesso!'
        });
        await loadCategories();
        void refreshCategorias(); // Item 272.18
      } else {
        setNotification({
          type: 'error',
          message: result.error || 'Erro ao excluir categoria'
        });
      }
    } catch (error) {
      setNotification({
        type: 'error',
        message: 'Erro ao excluir categoria'
      });
    }
  };

  // Item 298 (P16): o lápis da categoria de uma pessoa abre só a "Linha na DRE" (o gatilho do banco deixa mudar o grupo)
  const [dreLineCategory, setDreLineCategory] = useState<Categoria | null>(null);
  // Bloco 58: o histórico da linha da DRE da pessoa ("desde 11/12/2026: Remuneração dos sócios" … "antes: Equipe — custo direto")
  // e o "(desde …)" da linha de hoje; vazio para quem nunca trocou. Bloco 60: vale para qualquer categoria com períodos (também a
  // solta de um convite apagado)
  const historicoDaPessoa = (categoria: Categoria | null): HistoricoLinha[] => {
    const lista = categoria ? drePeriodos.get(categoria.id) : undefined;
    if (!categoria || !lista || !lista.some(p => !ehDesdeSempre(p.desde))) return [];
    const herdada = linhaDaPessoa(resolveDreGroup(categoria.parent_id, flatDespesas));
    return [...lista].reverse().map(p => ({
      quando: ehDesdeSempre(p.desde) ? 'antes' : `desde ${diaBr(p.desde)}`,
      linha: p.dre_group ? linhaDaPessoa(p.dre_group) : herdada,
    }));
  };
  // Item 4 (Bloco 54): com a lista dos sócios no banco, a linha da DRE da pessoa é definida na Equipe (só leitura aqui)
  const { available: linhaPeloSocio } = useSocios();
  const handleSaveDreLine = async (dreGroup: string | null) => {
    if (!dreLineCategory) return;
    const result = await categoryService.updateDreGroup(dreLineCategory.id, dreGroup);
    if (!result.success) {
      setNotification({ type: 'error', message: result.error || 'Não foi possível salvar a linha na DRE.' });
      return;
    }
    setNotification({ type: 'success', message: 'Linha na DRE atualizada.' });
    setDreLineCategory(null);
    await loadCategories();
    void refreshCategorias();
  };

  // Item 298 (ajuste 2): a mãe do item da janela (criação: a escolhida; edição: a de parent_id)
  const modalParent = useMemo(() => {
    const parentId = modalState.editingCategory ? modalState.editingCategory.parent_id : modalState.parentId;
    if (!parentId) return null;
    const lista = modalState.tipo === 'receita' ? flatReceitas : flatDespesas;
    return lista.find(c => c.id === parentId) || null;
  }, [modalState, flatReceitas, flatDespesas]);



  const filterCategories = (categorias: Categoria[], searchTerm: string): Categoria[] => {
    if (!searchTerm.trim()) return categorias;

    const term = searchTerm.toLowerCase();

    const filterRecursive = (cats: Categoria[]): Categoria[] => {
      return cats.reduce((acc: Categoria[], cat) => {
        const nameMatches = cat.name.toLowerCase().includes(term);
        const filteredChildren = cat.children ? filterRecursive(cat.children) : [];

        if (nameMatches || filteredChildren.length > 0) {
          acc.push({
            ...cat,
            children: filteredChildren
          });
        }

        return acc;
      }, []);
    };

    return filterRecursive(categorias);
  };

  const filteredReceitasCategorias = useMemo(
    () => filterCategories(receitasCategorias, searchReceita),
    [receitasCategorias, searchReceita]
  );

  const filteredDespesasCategorias = useMemo(
    () => filterCategories(despesasCategorias, searchDespesa),
    [despesasCategorias, searchDespesa]
  );

  const renderCategory = (categoria: Categoria, tipo: 'receita' | 'despesa', nivel: number = 0, searchTerm: string = '', rootLinkToSupplier: boolean = false) => {
    // Item 305 (o pedido do Pedro, 14/11/2026, 00h25): na receita vinculada a fornecedor, os fornecedores usados nos lançamentos
    // (e os projetos de cada um) aparecem em cascata, como as subcategorias — só para consulta; a categoria abre pela setinha
    const consultaFornecedores = nivel === 0 && tipo === 'receita' && categoria.link_to_supplier ? (fornecedoresUsados.get(categoria.id) || []) : [];
    const hasChildren = (categoria.children && categoria.children.length > 0) || consultaFornecedores.length > 0;
    // Item 298 (R5-26): com busca, os pais das encontradas ficam abertos (antes a subcategoria achada ficava escondida)
    const isExpanded = expandedCategories.has(categoria.id) || !!searchTerm.trim();
    // Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): a categoria só de fornecedores (o caminhão) não tem "+"
    // — na despesa, os filhos são os fornecedores do cadastro (aparecem sozinhos ao lançar) e cada um tem o "+" dos itens; na
    // receita, nada de subcategoria (os fornecedores e os projetos aparecem embaixo, só para consulta). isSupplierTree propaga.
    const isSupplierTree = nivel === 0 ? !!categoria.link_to_supplier : rootLinkToSupplier;
    const isSupplierRoot = nivel === 0 && !!categoria.link_to_supplier;
    // Item 1 (Bloco 56): na raiz "Aportes dos sócios" não há "+" (cada sócio aparece sozinho no primeiro aporte); Aportes › [sócio]
    // não tem itens nem se edita ou exclui aqui (o nome segue o cadastro da pessoa)
    const isAportesRoot = nivel === 0 && categoria.system_key === 'aportes_socios';
    const isSocioAporte = !!categoria.socio_profile_id;
    const canAddSubcategory = nivel < 2 && !isSupplierRoot && !(tipo === 'receita' && isSupplierTree) && !isAportesRoot && !isSocioAporte;
    // Item 299 (parte 11): no celular o recuo é menor (no nível 2 a linha ficava estreita)
    const indentClass = nivel === 0 ? '' : nivel === 1 ? 'ml-4 sm:ml-8' : nivel === 2 ? 'ml-8 sm:ml-16' : 'ml-12 sm:ml-24';
    // Item 299 (parte 11): botões menores e discretos — cinza, a cor só ao passar o mouse
    const actionClass = 'p-1.5 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors';

    return (
      <div key={categoria.id}>
        {/* Item 299 (parte 11): lista mais leve — sem o círculo grande (a faixa colorida da borda já diz receita ou
            despesa), linha mais baixa, o nome em destaque e as marcas pequenas ao lado dele */}
        <div
          className={`flex items-center justify-between gap-2 pl-1.5 pr-1 py-1 rounded-md border border-gray-200 border-l-4 bg-white hover:bg-gray-50 transition-colors mb-1 ${indentClass} ${tipo === 'receita' ? 'border-l-green-500' : 'border-l-red-500'}`}
        >
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            {hasChildren ? (
              <button
                onClick={() => toggleCategory(categoria.id)}
                className="p-0.5 rounded text-gray-500 hover:bg-gray-100 transition-colors flex-shrink-0"
                aria-label={isExpanded ? `Recolher ${categoria.name}` : `Abrir ${categoria.name}`}
              >
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            ) : (
              <span className="w-[18px] flex-shrink-0" aria-hidden="true" />
            )}
            <span className={`text-sm truncate ${nivel === 0 ? 'font-semibold text-gray-900' : 'font-medium text-gray-800'}`} title={categoria.name}>{categoria.name}</span>
            {tipo === 'receita' && !categoria.parent_id && categoria.exclude_from_project_health && (
              <span title="Não entra na saúde do projeto" className="flex-shrink-0">
                <EyeOff size={12} className="text-gray-400" />
              </span>
            )}
            {!categoria.parent_id && categoria.link_to_supplier && (
              <span title={`Vinculada a fornecedor. ${fraseVinculada(tipo)}`} className="flex-shrink-0">
                <Truck size={12} className="text-gray-400" />
              </span>
            )}
            {/* Bloco 58: a pessoa que trocou de linha na DRE — a linha de hoje e desde quando (o histórico no lápis). Bloco 60:
                também a categoria solta que ficou com histórico (de um convite apagado), não só a ligada a uma pessoa */}
            {(() => {
              const hist = historicoDaPessoa(categoria);
              return hist.length > 0 ? (
                <span className="flex-shrink-0 text-[10px] text-gray-500" title="A linha da DRE desta categoria mudou nesse dia; os pagamentos de antes continuam na linha de antes." data-dre-desde>
                  {hist[0].linha} ({hist[0].quando})
                </span>
              ) : null;
            })()}
            {/* Item 1 (Bloco 56): Aportes › [sócio] — a etiqueta SÓCIO, na cor do sistema */}
            {isSocioAporte && (
              <span className="flex-shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-px rounded-full bg-primary-600 text-white" title="Aporte do sócio — o nome segue o cadastro da pessoa em Equipe.">
                Sócio
              </span>
            )}
            {/* Item 305 (Bloco 49): a Despesa que é um fornecedor do cadastro */}
            {categoria.supplier_id && (
              <span title={`Fornecedor do cadastro — o nome segue o cadastro (${SUPPLIERS_MENU_PATH}).`} className="flex-shrink-0">
                <Truck size={12} className="text-gray-400" aria-label="fornecedor do cadastro" />
              </span>
            )}
            {/* Item 298 (ajuste 2): o que fica Fora da DRE (aporte, retirada, distribuição de lucros) vem marcado */}
            {categoria.dre_group === 'fora_dre' && (
              <span className="flex-shrink-0 text-[9px] font-medium uppercase tracking-wide px-1 py-px rounded bg-gray-100 text-gray-500" title="Entra só no caixa — não é receita nem despesa na DRE">
                Fora da DRE
              </span>
            )}
          </div>

          <div className="flex items-center flex-shrink-0">
            {canAddSubcategory && (
              <button
                onClick={() => handleCreateSubcategory(categoria.id, tipo)}
                className={actionClass}
                title="Adicionar Subcategoria"
              >
                <Plus size={14} />
              </button>
            )}
            {!canAddSubcategory && isSupplierTree && nivel < 2 && (
              <span
                title={tipo === 'despesa' ? `Os fornecedores aparecem sozinhos ao lançar. ${fraseVinculada(tipo)}` : `Sem subcategorias: vinculada a fornecedor. ${fraseVinculada(tipo)}`}
                className="p-1.5 text-gray-300 opacity-50 cursor-not-allowed"
              >
                <Truck size={14} />
              </span>
            )}
            {isAportesRoot && (
              <span title="Os sócios aparecem sozinhos no primeiro aporte de cada um (Entradas)." className="p-1.5 text-gray-300 opacity-50 cursor-not-allowed">
                <Plus size={14} />
              </span>
            )}
            {isSocioAporte ? (
              <span title="Vinculada a um sócio — o nome segue o cadastro da pessoa em Equipe." className="p-1.5 text-gray-300 opacity-50 cursor-not-allowed">
                <Edit2 size={14} />
              </span>
            ) : categoria.profile_id ? (
              <button
                onClick={() => setDreLineCategory(categoria)}
                className={actionClass}
                title={linhaPeloSocio ? 'O nome e a linha na DRE seguem a Equipe (Definido na Equipe: Sócio ou não).' : 'O nome segue o cadastro da pessoa em Equipe; aqui só a linha na DRE (Remuneração dos sócios ou Equipe).'}
              >
                <Edit2 size={14} />
              </button>
            ) : (
              <button
                onClick={() => handleEditCategory(categoria)}
                className={actionClass}
                title="Editar"
              >
                <Edit2 size={14} />
              </button>
            )}
            {(categoria.system_key || categoria.profile_id || isSocioAporte) ? (
              <span title={categoria.system_key ? 'Categoria do sistema — não pode ser excluída.' : isSocioAporte ? 'Vinculada a um sócio — não pode ser excluída.' : 'Vinculada a um membro da equipe — não pode ser excluída.'} className="p-1.5 text-gray-300 opacity-50 cursor-not-allowed">
                <Trash2 size={14} />
              </span>
            ) : (
              <button
                onClick={() => handleDeleteCategory(categoria.id)}
                className="p-1.5 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Excluir"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Item 305 (14/11/2026, 00h25): na receita vinculada a fornecedor, a cascata só para consulta — cada fornecedor usado nos
            lançamentos é uma linha como as subcategorias (com a setinha dos projetos, recolhida), e cada projeto uma linha do nível
            de baixo; sem "+", lápis nem lixeira. Sem nenhum fornecedor ainda, o aviso */}
        {nivel === 0 && categoria.link_to_supplier && tipo === 'receita' && consultaFornecedores.length === 0 && (
          <p className="-mt-0.5 mb-1.5 ml-7 text-[11px] text-gray-500">Nenhum fornecedor lançado ainda — aparecem aqui ao lançar.</p>
        )}
        {consultaFornecedores.length > 0 && isExpanded && (
          <div aria-label={`Fornecedores de ${categoria.name}, só para consulta`}>
            {consultaFornecedores.map(f => {
              const chave = `consulta:${categoria.id}:${f.nome}`;
              const aberto = expandedCategories.has(chave) || !!searchTerm.trim();
              return (
                <div key={chave}>
                  <div
                    className="flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-md border border-gray-200 border-l-4 border-l-green-500 bg-white hover:bg-gray-50 transition-colors mb-1 ml-4 sm:ml-8"
                    title="Só para consulta: o fornecedor vem do lançamento"
                  >
                    {f.projetos.length > 0 ? (
                      <button
                        onClick={() => toggleCategory(chave)}
                        className="p-0.5 rounded text-gray-500 hover:bg-gray-100 transition-colors flex-shrink-0"
                        aria-label={aberto ? `Recolher ${f.nome}` : `Abrir ${f.nome}`}
                      >
                        {aberto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    ) : (
                      <span className="w-[18px] flex-shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-sm font-medium text-gray-800 truncate">{f.nome}</span>
                    <Truck size={12} className="flex-shrink-0 text-gray-400" aria-label="fornecedor do cadastro" />
                    <span className="text-[11px] text-gray-400 flex-shrink-0">{f.lancamentos === 1 ? '1 lançamento' : `${f.lancamentos} lançamentos`}</span>
                  </div>
                  {aberto && f.projetos.map(projeto => (
                    <div
                      key={projeto}
                      className="flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-md border border-gray-200 border-l-4 border-l-green-500 bg-white hover:bg-gray-50 transition-colors mb-1 ml-8 sm:ml-16"
                      title="Só para consulta: o projeto vem do lançamento"
                    >
                      <span className="w-[18px] flex-shrink-0" aria-hidden="true" />
                      <span className="text-sm font-medium text-gray-800 truncate">{projeto}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
        {nivel === 0 && categoria.link_to_supplier && tipo === 'despesa' && !hasChildren && (
          <p className="-mt-0.5 mb-1.5 ml-7 text-[11px] text-gray-500">Nenhum fornecedor ainda — cada um aparece aqui no primeiro lançamento.</p>
        )}

        {!!categoria.children?.length && isExpanded && (
          <div>
            {categoria.children.map((child) => renderCategory(child, tipo, nivel + 1, searchTerm, isSupplierTree))}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Carregando categorias...</p>
        </div>
      </div>
    );
  }

  return (
    // CORREÇÃO: Adicionado p-6 e removido qualquer max-w se houvesse, mantendo consistente
    <div className="p-6 space-y-6">
      {loadError && <LoadErrorBanner what={loadError} onRetry={loadCategories} />}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Categorias Financeiras</h1>
        <p className="text-gray-600 mt-1">Organize suas receitas e despesas em categorias e subcategorias</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-green-700">Receitas</h2>
            <button
              onClick={() => handleCreateCategory('receita')}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              <Plus size={18} />
              Nova Categoria
            </button>
          </div>

          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Buscar receitas..."
                value={searchReceita}
                onChange={(e) => setSearchReceita(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
          </div>

          <div>
            {receitasCategorias.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Circle size={48} className="mx-auto mb-2 opacity-30" />
                <p>Nenhuma categoria de receita criada</p>
                <p className="text-sm mt-1">Clique em "Nova Categoria" para começar</p>
              </div>
            ) : filteredReceitasCategorias.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Search size={48} className="mx-auto mb-2 opacity-30" />
                <p>Nenhuma categoria encontrada</p>
                <p className="text-sm mt-1">Tente outro termo de busca</p>
              </div>
            ) : (
              filteredReceitasCategorias.map((cat) => renderCategory(cat, 'receita', 0, searchReceita))
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-red-700">Despesas</h2>
            <button
              onClick={() => handleCreateCategory('despesa')}
              className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              <Plus size={18} />
              Nova Categoria
            </button>
          </div>

          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Buscar despesas..."
                value={searchDespesa}
                onChange={(e) => setSearchDespesa(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
              />
            </div>
          </div>

          <div>
            {despesasCategorias.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Circle size={48} className="mx-auto mb-2 opacity-30" />
                <p>Nenhuma categoria de despesa criada</p>
                <p className="text-sm mt-1">Clique em "Nova Categoria" para começar</p>
              </div>
            ) : filteredDespesasCategorias.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Search size={48} className="mx-auto mb-2 opacity-30" />
                <p>Nenhuma categoria encontrada</p>
                <p className="text-sm mt-1">Tente outro termo de busca</p>
              </div>
            ) : (
              filteredDespesasCategorias.map((cat) => renderCategory(cat, 'despesa', 0, searchDespesa))
            )}
          </div>
        </div>
      </div>

      <CategoryModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState({ isOpen: false, tipo: 'receita', editingCategory: null })}
        onSave={handleSaveCategory}
        title={
          modalState.editingCategory
            ? `Editar ${modalState.editingCategory.parent_id ? 'Subcategoria' : 'Categoria'}`
            : modalState.parentId
              ? 'Nova Subcategoria'
              : 'Nova Categoria'
        }
        tipo={modalState.tipo}
        editingCategory={modalState.editingCategory}
        isSubcategory={!!modalState.parentId}
        parentCategory={modalParent}
        parentDreLabel={modalParent ? linhaDaPessoa(resolveDreGroup(modalParent.id, modalState.tipo === 'receita' ? flatReceitas : flatDespesas)) : undefined}
        historico={modalState.editingCategory ? historicoDaPessoa(modalState.editingCategory) : []}
      />

      <DreLineModal categoria={dreLineCategory} onClose={() => setDreLineCategory(null)} onSave={handleSaveDreLine} travada={linhaPeloSocio} historico={historicoDaPessoa(dreLineCategory)} />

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

export default Categorias;