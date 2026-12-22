import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Loader, Users, UserCheck, FolderOpen, ArrowRight, AlertCircle, Package, BookOpen, Archive, Plus, History } from 'lucide-react';
import ClientsList, { Client } from '../components/clients/ClientsList';
import ClientForm from '../components/clients/ClientForm';
import ClientDetails from '../components/clients/ClientDetails';
import SuppliersList from '../components/clients/SuppliersList';
import SupplierForm, { SupplierFormData } from '../components/clients/SupplierForm';
import { clientService, ClientProjectSummary } from '../services/clientService.ts';
import { joinWithE } from '../utils/plural.ts';
import { confirmByTyping, systemDialogs } from '../utils/systemDialogs.ts';
import { supplierService, Supplier } from '../services/supplierService';
import { quoteSectorService } from '../services/quoteSectorService.ts';
import type { CotacaoSetor } from '../types/cotacoes.ts';
import { projectService } from '../services/projectService';
import { proposalService } from '../services/proposalService.ts';
import { templateService, BriefingTemplate } from '../services/templateService';
import { useAuth } from '../contexts/AuthContext';
import { useCrmFunnel } from '../contexts/CrmFunnelContext';
import { isOpenProposalProject } from '../utils/proposalAccess.ts';
import { usePlan } from '../contexts/PlanContext.tsx';
import UpgradeNotice from '../components/plans/UpgradeNotice.tsx';
import { Lock } from 'lucide-react';
import { TEXT_KEPT_MESSAGE, isNetworkError } from '../services/readFailure.ts';
import { useHeaderBack, useOpenFromHere } from '../hooks/useBackNavigation.ts';
import { useViewMemory } from '../hooks/useViewMemory.ts';
import { useCategoriasReceita } from '../hooks/useCategoriasReceita.ts';
import NovaCategoriaInline from '../components/finance/NovaCategoriaInline.tsx';
import type { Categoria } from '../services/categoryService.ts';
import FornecedorResumoModal from '../components/clients/FornecedorResumoModal.tsx';
import { lancamentoService, type ResumoFornecedorProjeto } from '../services/lancamentoService.ts';

// Item 266 (R7, BUG-32, Q-266.9): a aba de cada cliente, pelos projetos NÃO arquivados. Ativo = algum projeto em
// produção (Em Andamento ou Em Obra — "Acompanhamento"); senão, Lead = alguma proposta aberta e não perdida; senão,
// Antigo = tem projeto, mas só arquivados ou propostas perdidas. Cliente sem nenhum projeto continua Lead (cadastro novo).
// Perdida = lost, ou o status antigo 'perdida'. Proposta aberta = status 'Proposta', ou proposta sem closed_at em
// projeto que não está em produção — cobre a Proposta Rápida do front antigo, que ainda nasce 'Novo Projeto' até o
// repasse (ver o LEMBRETE do item), sem tirar da produção um projeto Em Andamento/Em Obra com proposta aberta (aditivo).
type ClientPhase = 'ativo' | 'lead' | 'antigo';
const PHASE_LABEL: Record<ClientPhase, string> = { ativo: 'Ativo', lead: 'Lead', antigo: 'Antigo' };

const isLostProject = (p: ClientProjectSummary) => p.lost || (p.status || '').trim().toLowerCase() === 'perdida';
// Item 271 rev2 (271.6): a mesma regra única de proposta aberta do Item 269 (Meus Projetos, Métricas, filtro de team/member)
const isOpenProposal = (p: ClientProjectSummary, crmStages: string[]) =>
  !isLostProject(p) && isOpenProposalProject({ status: p.status, stage: p.stage }, p.proposta_aberta ? { closed_at: null } : null, crmStages);

const classifyClient = (projects: ClientProjectSummary[] | undefined, crmStages: string[]): ClientPhase => {
  if (!projects || projects.length === 0) return 'lead';
  const vivos = projects.filter(p => !p.archived);
  if (vivos.some(p => !isLostProject(p) && !isOpenProposal(p, crmStages))) return 'ativo';
  if (vivos.some(p => isOpenProposal(p, crmStages))) return 'lead';
  return 'antigo';
};

// Item 266 (R7): o selo de cada projeto na página do cliente mostra a situação atual dele
// (antes: "CONCLUÍDO" do status antigo, ou o status cru). R5 (ajustes do Ralph, 09/11/2026): "Proposta recusada" (antes
// "perdida") — só o texto; o valor antigo 'perdida' do status continua sendo lido
const projectSeal = (p: any): string => {
  const st = (p.status || '').trim().toLowerCase();
  if (p.archived) return 'Arquivado';
  if (p.lost || st === 'perdida') return 'Proposta recusada';
  if (st === 'em obra') return 'Acompanhamento';
  return p.status || '—';
};

// ============================================================================
// TYPES
// ============================================================================
interface FastTrackForm {
  clientName: string;
  projectTitle: string;
  categoryId: string;
  briefingTemplateId: string;   // escolhido no Momento Zero
  briefingTemplateName: string; // nome do template (para gravar no banco)
}

// Item 304: a Proposta Rápida criou um cliente NOVO e o projeto não nasceu — apaga o cliente (para não ficar um Lead
// sem projeto) e devolve a mensagem da tela, sem o texto técnico do banco (que fica no console). O apagamento confere
// antes que o cliente não tem projeto (deleteClientSafely): se o projeto tiver nascido mesmo assim, o cliente fica.
const discardFastTrackClient = async (client: { id: string; name: string }): Promise<{ removed: boolean; message: string }> => {
  const res = await clientService.deleteClientSafely(client.id, client.name);
  if (res.success) {
    return { removed: true, message: `Não foi possível criar a proposta. O cliente "${client.name}" também não ficou cadastrado. Tente de novo.` };
  }
  console.error('❌ Proposta Rápida — o cliente novo não foi apagado:', res.error);
  return {
    removed: false,
    message: `Não foi possível criar a proposta. O cliente "${client.name}" ficou cadastrado sem projeto, em Clientes › Leads: use-o numa nova tentativa ou exclua-o.`,
  };
};

// ============================================================================
// PAGE
// ============================================================================
const ClientsPage: React.FC = () => {
  const navigate = useNavigate();
  // Item 304: quem abre a ficha (ou o projeto) daqui leva a origem; o voltar do cabeçalho da ficha volta para quem a
  // abriu — a proposta, o projeto, a lista — e, aberta pelo menu, por endereço ou depois de um F5, para a lista
  const openFromHere = useOpenFromHere();
  const backToList = useHeaderBack('/clients');
  // Item 300 (R4-14): a ficha (/clients/:id) e o formulário (/clients/new) abrem pelo endereço — antes só por estado
  // interno (F5 voltava à lista; o atalho do cartão Aniversários caía na lista)
  const { id: routeClientId } = useParams<{ id: string }>();
  const location = useLocation();
  const isNewRoute = /\/clients\/new\/?$/.test(location.pathname);
  const { user } = useAuth();
  // Item 271 rev2 (271.6): etapas do funil para a regra única de proposta aberta
  const { stages: crmStages } = useCrmFunnel();
  const [viewMode, setViewMode] = useState<'list' | 'new' | 'details'>('list');
  // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
  const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
  const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [clientProjects, setClientProjects] = useState<any[]>([]);

  // Investigação 8, Etapa 3b — seletor de nível mais alto, acima das abas
  // ativos/leads (que continuam sendo só filtros DENTRO de "Clientes").
  const [entityView, setEntityView] = useViewMemory<'clientes' | 'fornecedores'>('clientes:entidade', 'clientes'); // Item 304: volta como estava
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  // Item 305, Bloco 43: a lista de setores das Cotações do escritório — também os tipos do fornecedor (múltipla escolha)
  const [setoresCotacao, setSetoresCotacao] = useState<CotacaoSetor[]>([]);
  // Item 312: "Ver Arquivados" dos fornecedores lembrado como o dos clientes (o voltar devolve a mesma vista)
  const [showArchivedSuppliers, setShowArchivedSuppliers] = useViewMemory('clientes:fornecedores-arquivados', false);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [supplierToEdit, setSupplierToEdit] = useState<Supplier | null>(null);
  // Mesmo critério da RLS de suppliers (has_role ARRAY['owner','admin','manager','team']).
  // Item 271.18 (#12): fornecedores só manager+ (a rota /clients já é manager+ — Item 269; 'team' aqui era inalcançável)
  const canManageSuppliers = ['owner', 'admin', 'manager'].includes(user?.role || '');
  // Item 305 (o fornecedor único, f): a ficha financeira do fornecedor — só o Titular e os Sócios-administradores (só eles
  // leem os lançamentos)
  const canVerFinanceiroDoFornecedor = ['owner', 'admin'].includes(user?.role || '');
  const [resumoFornecedor, setResumoFornecedor] = useState<{ nome: string; linhas: ResumoFornecedorProjeto[]; carregando: boolean; erro: string | null } | null>(null);
  const abrirResumoFornecedor = async (fornecedor: { id: string; name: string }) => {
    setResumoFornecedor({ nome: fornecedor.name, linhas: [], carregando: true, erro: null });
    const r = await lancamentoService.getResumoDoFornecedor(fornecedor.id);
    setResumoFornecedor(atual => (atual && atual.nome === fornecedor.name ? { ...atual, linhas: r.data || [], carregando: false, erro: r.success ? null : (r.error || 'Não foi possível ler os lançamentos.') } : atual));
  };
  // F-1 (V1-30, Bloco 13; decisão do Pedro de 06/11/2026): excluir cliente e fornecedor é da gestão, o Gerente incluído —
  // o banco protege os dados para qualquer papel (cliente com projeto e fornecedor em uso não saem; o nome do cliente fica
  // nos lançamentos pelo gatilho do Bloco 4). Antes (Item 299), só os sócios, por segurança
  const canDeleteRecords = ['owner', 'admin', 'manager'].includes(user?.role || '');
  // o Gerente não lê o Financeiro: a janela de excluir não sabe quantos lançamentos o cliente tem
  const canSeeFinance = ['owner', 'admin'].includes(user?.role || '');
  // Item 276.3: Proposta Rápida é Premium; Fornecedores é Pro+ — fora do plano, o cadeado
  const { has: planHas } = usePlan();
  const suppliersEnabled = planHas('suppliers');
  const funnelEnabled = planHas('crm_funnel');

  // Archived toggle
  const [showArchived, setShowArchived] = useViewMemory('clientes:arquivados', false);

  // Client tab: ativos (default), leads e antigos (Item 266, R7 — Q-266.9)
  const [clientTab, setClientTab] = useViewMemory<'ativos' | 'leads' | 'antigos'>('clientes:aba', 'ativos');

  // Projetos de cada cliente para separar as abas (Item 266, R7): clientId → resumo dos projetos
  const [projectsByClient, setProjectsByClient] = useState<Record<string, ClientProjectSummary[]>>({});

  // ── Fast Track form state ────────────────────────────────────
  // Item 271 rev2 (271.14): cliente com o mesmo nome encontrado na Proposta Rápida (janela do sistema)
  const [ftDuplicateClient, setFtDuplicateClient] = useState<Client | null>(null);
  const [ftForm, setFtForm] = useState<FastTrackForm>({
    clientName: '', projectTitle: '', categoryId: '',
    briefingTemplateId: '', briefingTemplateName: '',
  });
  const [ftSubmitting, setFtSubmitting] = useState(false);
  const [ftError, setFtError] = useState<string | null>(null);
  // R3 (ajustes do Ralph, 09/11/2026): as categorias de receita vêm do FinanceContext (regra única em useCategoriasReceita):
  // a lista espera a criação das padrão terminar e se atualiza sozinha — antes era lida direto na página, uma vez, e
  // podia vir pela metade (ou ficar velha até recarregar)
  const categoriasReceita = useCategoriasReceita({ ativo: true });
  const categories = categoriasReceita.principais;
  // R1 (ajustes do Ralph, 09/11/2026): "+ Nova categoria" na Proposta Rápida, como no Novo Projeto — só para quem o banco
  // deixa gravar categoria (owner e admin, pelo hook); a criada entra na lista já selecionada
  const [ftNovaCategoriaOpen, setFtNovaCategoriaOpen] = useState(false);
  const handleFtCategoriaCriada = async (categoria: Categoria) => {
    setFtForm(f => ({ ...f, categoryId: categoria.id }));
    setFtNovaCategoriaOpen(false);
    await categoriasReceita.registrarCriada(categoria);
  };
  // Etapa 8 da migração de templates de briefing (ver tramo_roadmap.md,
  // Item "6 (briefing_templates)", e tramo_db_changelog.md, Item 139) —
  // antes vinha de loadBriefingTemplates() (localStorage, síncrona);
  // agora vem do banco via templateService.getTemplates() (assíncrona),
  // por isso o estado de loading dedicado abaixo — a leitura deixou de
  // popular instantaneamente no mount.
  const [briefingTemplates, setBriefingTemplates] = useState<BriefingTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);

  // Carrega os templates de briefing do banco e auto-seleciona o primeiro
  // ao montar o componente. Erro aqui NUNCA deve travar o resto da tela —
  // "Momento Zero" com template é conveniência, não requisito: se a busca
  // falhar, o dropdown fica vazio/"Nenhum modelo disponível",
  // `briefingTemplateId` continua string vazia, e handleFastTrack já trata
  // isso certinho (`ftForm.briefingTemplateId || null` no insert).
  useEffect(() => {
    const loadBriefingTemplatesFromDb = async () => {
      setLoadingTemplates(true);
      try {
        const result = await templateService.getTemplates();
        if (result.success && result.data) {
          const templates = result.data;
          setBriefingTemplates(templates);
          if (templates.length > 0) {
            setFtForm(f => ({ ...f, briefingTemplateId: templates[0].id, briefingTemplateName: templates[0].name }));
          }
        } else {
          console.error('Erro ao carregar templates de briefing:', result.error);
        }
      } catch (error) {
        console.error('Erro ao carregar templates de briefing:', error);
      } finally {
        setLoadingTemplates(false);
      }
    };

    loadBriefingTemplatesFromDb();
  }, []);

  useEffect(() => {
    if (user) {
      loadClients();
    }
  }, [user, showArchived]);

  useEffect(() => {
    if (user && entityView === 'fornecedores') {
      loadSuppliers();
    }
  }, [user, entityView, showArchivedSuppliers]);

  const loadSuppliers = async () => {
    const [result, setores] = await Promise.all([supplierService.getSuppliers(showArchivedSuppliers), quoteSectorService.listSetores()]);
    if (setores.success && setores.data) setSetoresCotacao(setores.data);
    if (result.success && result.data) {
      // Item 312: com "Ver Arquivados", o serviço traz ativos e arquivados — a vista mostra só os arquivados, como a dos
      // clientes (antes, os ativos apareciam junto, com o ícone de arquivar, e a contagem somava os dois)
      setSuppliers(showArchivedSuppliers ? result.data.filter(s => s.archived === true) : result.data);
    }
  };

  const handleSaveSupplier = async (data: SupplierFormData) => {
    const result = supplierToEdit
      ? await supplierService.updateSupplier(supplierToEdit.id, data)
      : await supplierService.createSupplier(data);
    if (result.success) {
      await loadSuppliers();
    }
    return result;
  };

  const handleUnarchiveDuplicate = async (id: string) => {
    const result = await supplierService.setSupplierArchived(id, false);
    if (result.success) await loadSuppliers();
    return result;
  };

  const handleArchiveSupplier = async (supplier: Supplier) => {
    if (!await systemConfirm(`Arquivar "${supplier.name}"? Ele deixa de aparecer nas sugestões de lançamento, mas o histórico continua intacto.`)) return;
    const result = await supplierService.setSupplierArchived(supplier.id, true);
    if (result.success) await loadSuppliers();
    else await systemAlert(result.error || 'Erro ao arquivar fornecedor');
  };

  const handleUnarchiveSupplier = async (supplier: Supplier) => {
    const result = await supplierService.setSupplierArchived(supplier.id, false);
    if (result.success) await loadSuppliers();
    else await systemAlert(result.error || 'Erro ao desarquivar fornecedor');
  };

  // Item 298 (R5-29): em uso (lançamentos ou lançamentos previstos) — oferece arquivar com um clique
  const offerArchiveSupplier = async (supplier: Supplier, message?: string) => {
    if (!await systemConfirm(`${message || 'Este fornecedor está em uso.'} Arquivar "${supplier.name}" agora?`, { title: 'Fornecedor em uso', confirmLabel: 'Arquivar' })) return;
    const arq = await supplierService.setSupplierArchived(supplier.id, true);
    if (arq.success) await loadSuppliers();
    else await systemAlert(arq.error || 'Erro ao arquivar fornecedor');
  };

  const handleDeleteSupplier = async (supplier: Supplier) => {
    if (!canDeleteRecords) return; // F-1 (V1-30): a gestão
    // Item 303: confere o uso ANTES de perguntar — uma pergunta só ("Arquivar?" em uso, "Excluir?" livre). Antes a lixeira
    // perguntava "Excluir?" e, em uso, abria uma segunda janela
    const uso = await supplierService.getSupplierUse(supplier.id);
    if (!uso.success) { await systemAlert(`Não foi possível conferir se "${supplier.name}" está em uso. ${uso.error || ''}`.trim()); return; }
    if (uso.inUse) { await offerArchiveSupplier(supplier, uso.message); return; }
    // Item 305 (Bloco 49): sem lançamento, a Despesa dele no Financeiro (vazia) sai junto; com lançamento, o banco recusa
    if (!await systemConfirm(`Excluir "${supplier.name}" permanentemente? Se ele for uma Despesa no Financeiro sem nenhum lançamento, ela sai junto. Com lançamento, ele não se exclui — arquive.`, { title: 'Excluir fornecedor', danger: true, confirmLabel: 'Excluir' })) return;
    const result = await supplierService.deleteSupplier(supplier.id);
    if (result.success) { await loadSuppliers(); return; }
    if (result.inUse) { await offerArchiveSupplier(supplier, result.error); return; }
    await systemAlert(result.error || 'Erro ao excluir fornecedor');
  };

  const loadClients = async () => {
    setLoading(true);
    try {
      // Passa includeArchived para o service: na aba "Arquivados" traz todos; senão, filtra
      const { success, data, error } = await clientService.getClientsByUser(showArchived);

      if (success && data) {
        // Na aba "Arquivados", exibe apenas os que têm archived === true
        const toSet = showArchived ? data.filter((c: any) => c.archived === true) : data;
        setClients(toSet);
        setLoadError(null); // Item 274.11
      } else {
        console.error('Erro retornado pelo service:', error);
        setLoadError('os clientes'); // Item 274.11
      }

      // Projetos de cada cliente, para as abas (Item 266, R7: pelo serviço; arquivado, perdido e proposta aberta)
      const summaries = await clientService.getClientProjectSummaries();
      if (summaries.success && summaries.data) {
        const map: Record<string, ClientProjectSummary[]> = {};
        summaries.data.forEach(p => {
          if (!map[p.client_id]) map[p.client_id] = [];
          map[p.client_id].push(p);
        });
        setProjectsByClient(map);
      } else {
        console.error('Erro ao ler os projetos dos clientes:', summaries.error);
        setLoadError('os projetos dos clientes'); // Item 274.11
      }
      // R3: as categorias da Proposta Rápida saíram daqui — vêm do FinanceContext (useCategoriasReceita)
    } catch (error: any) {
      console.error('Erro crítico ao carregar clientes:', error);
      setLoadError('os clientes'); // Item 274.11
    } finally {
      setLoading(false);
    }
  };

  // ── Tab classification ───────────────────────────────────────────────────────
  const { leadsClients, ativosClients, antigosClients, phaseLabelById } = useMemo(() => {
    const visibleClients = showArchived
      ? clients
      : clients.filter(c => !c.archived);

    const leads: Client[] = [];
    const ativos: Client[] = [];
    const antigos: Client[] = [];
    const labels: Record<string, string> = {};

    // Item 266 (R7): a regra fica em classifyClient (ativo > lead > antigo), lida pelos projetos não arquivados
    visibleClients.forEach(c => {
      const phase = classifyClient(projectsByClient[c.id], crmStages);
      labels[c.id] = PHASE_LABEL[phase];
      const withLabel = { ...c, phaseLabel: PHASE_LABEL[phase] };
      if (phase === 'ativo') ativos.push(withLabel);
      else if (phase === 'lead') leads.push(withLabel);
      else antigos.push(withLabel);
    });

    return { leadsClients: leads, ativosClients: ativos, antigosClients: antigos, phaseLabelById: labels };
  }, [clients, projectsByClient, showArchived, crmStages]);

  // Item 300 (R4-16): em "Ver Arquivados" é uma lista só, sem as abas de fase (antes cada aba dizia "Nenhum cliente
  // arquivado." e os arquivados ficavam espalhados pelas abas)
  const displayedClients = showArchived
    ? [...ativosClients, ...leadsClients, ...antigosClients].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR'))
    : clientTab === 'leads' ? leadsClients : clientTab === 'antigos' ? antigosClients : ativosClients;
  // Item 266 (R7): o título da aba num lugar só — o da tela e o da lista (antes a aba "Antigos" mostrava "Leads e Prospectos")
  const listTitle = showArchived ? 'Clientes Arquivados' : clientTab === 'ativos' ? 'Clientes Ativos' : clientTab === 'antigos' ? 'Clientes Antigos' : 'Leads e Prospectos';

  // Item 266 (R7): a página do cliente mostra a mesma classificação (objeto estável — o formulário dela recarrega
  // quando o cliente muda)
  const selectedPhaseLabel = selectedClient ? phaseLabelById[selectedClient.id] : undefined;
  const selectedClientWithPhase = useMemo(
    () => (selectedClient ? { ...selectedClient, phaseLabel: selectedPhaseLabel } : selectedClient),
    [selectedClient, selectedPhaseLabel]
  );

  // ── Fast Track handler ─────────────────────────────────────────────────────
  const handleFastTrack = async () => {
    // Trava de reentrância — mesma correção aplicada hoje em Briefings.tsx
    // (handleSaveTemplate/isSavingTemplate). `disabled={ftSubmitting}` no
    // botão sozinho não basta: é um atributo derivado de state, só reflete
    // no DOM depois do próximo re-render, e essa função faz 3 chamadas de
    // rede sequenciais (createClient → createProject → insert em
    // project_proposals) antes de terminar — janela real pra um segundo
    // clique disparar handleFastTrack() de novo antes do botão desabilitar
    // de fato, criando cliente/projeto/proposta duplicados. Investigação
    // encontrou vários clientes de teste duplicados exatamente por isso.
    if (ftSubmitting) return;

    setFtError(null);
    // Item 304: a Categoria é obrigatória, como no "+ Novo Projeto" (mesma mensagem: só o que falta) — o Financeiro
    // monta a receita em Tipo › Cliente › Projeto e precisa do tipo. Sem ela, o projeto não nascia (a função do banco
    // não recebia a categoria) e o cliente novo ficava sem projeto.
    const missing = [
      !ftForm.clientName.trim() && 'Nome do Cliente',
      !ftForm.projectTitle.trim() && 'Nome do Projeto',
      !ftForm.categoryId && 'Categoria',
    ].filter(Boolean) as string[];
    if (missing.length > 0) { setFtError(`Por favor, preencha ${joinWithE(missing)}.`); return; }
    setFtSubmitting(true);
    try {
      // Item 271.14 (#56): nome de projeto repetido no escritório bloqueia; cliente com o mesmo nome → janela do
      // sistema (Item 271 rev2) com "Usar o cliente existente" / "Criar novo mesmo assim" / Cancelar
      const dup = await projectService.titleExists(ftForm.projectTitle.trim());
      if (!dup.success) throw new Error(dup.error || 'Erro ao conferir o nome do projeto.');
      if (dup.exists) { setFtError('Já existe um projeto com esse nome no escritório. Escolha outro nome.'); return; }
      const normalizeName = (v: string) => v.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      // Item 275.12: compara com todos os clientes do escritório, ativos e arquivados (a lista da tela é a da aba aberta);
      // o ativo tem preferência
      const allRes = await clientService.getClientsByUser(true);
      const pool: Client[] = allRes.success && allRes.data ? (allRes.data as unknown as Client[]) : clients;
      const sameName = (c: Client) => normalizeName(c.name || '') === normalizeName(ftForm.clientName);
      const existingClient = pool.find(c => sameName(c) && !c.archived) || pool.find(c => sameName(c));
      if (existingClient) { setFtDuplicateClient(existingClient); return; }
    } catch (e: any) {
      setFtError(e.message);
      return;
    } finally {
      setFtSubmitting(false);
    }
    await runFastTrack(null);
  };

  // Item 275.12: "Usar o cliente existente" — se ele estiver arquivado, reativa antes (o banco confere)
  const pickExistingFastTrackClient = async (client: Client) => {
    if (client.archived) {
      const res = await clientService.setArchived(client.id, false);
      if (!res.success) { setFtError(`Não foi possível reativar o cliente: ${res.error}`); return; }
    }
    await runFastTrack(client.id);
  };

  // Item 271 rev2 (271.14): cria o cliente (ou usa o existente), o projeto e a proposta — chamado pelo
  // handleFastTrack (sem cliente repetido) e pelos dois botões da janela "Cliente já cadastrado"
  const runFastTrack = async (existingClientId: string | null) => {
    setFtError(null);
    setFtSubmitting(true);
    try {
      let clientId: string;
      // Item 304: o cliente criado agora por esta proposta (não o existente nem o reativado) — apagado se o projeto não nascer
      let newClient: { id: string; name: string } | null = null;
      if (existingClientId) {
        clientId = existingClientId;
      } else {
        const clientRes = await clientService.createClient({ name: ftForm.clientName.trim() });
        if (!clientRes.success || !clientRes.data) throw new Error(clientRes.error || 'Erro ao criar cliente.');
        clientId = clientRes.data.id;
        newClient = { id: clientId, name: clientRes.data.name || ftForm.clientName.trim() };
      }

      const projectRes = await projectService.createProject({
        title: ftForm.projectTitle.trim(),
        clienteId: clientId,
        categoriaId: ftForm.categoryId,
        templateId: undefined,
        status: 'Proposta', // Item 266 (R1): a Proposta Rápida nasce como proposta (antes o serviço ignorava e gravava 'Novo Projeto')
      });
      if (!projectRes.success || !projectRes.data) {
        // Item 304: mensagem clara na tela; o texto técnico do banco fica no console
        console.error('❌ Proposta Rápida — o projeto não foi criado:', projectRes.error);
        if (newClient) {
          const discard = await discardFastTrackClient(newClient);
          setFtError(discard.message);
          if (!discard.removed) void loadClients();
        } else {
          setFtError('Não foi possível criar a proposta. Tente de novo.');
        }
        return;
      }

      // Grava o template de briefing escolhido no Momento Zero.
      // INSERT simples: projeto acabou de ser criado — não pode existir proposta conflitante.
      const { error: proposalError } = await proposalService.insertQuickProposalRaw({
        project_id: projectRes.data.id,
        briefing_template_id: ftForm.briefingTemplateId || null,
        briefing_template_name: ftForm.briefingTemplateName || null,
      });
      if (proposalError) {
        console.error('[FAST_TRACK] Erro ao gravar template na proposta:', proposalError);
      }

      openFromHere(`/projects/${projectRes.data.id}?tab=documentos`);
    } catch (e: any) {
      setFtError(e.message);
    } finally {
      setFtSubmitting(false);
    }
  };

  // ── Handlers ─────────────────────────────────────────────────────────────────
  // Item 300 (R4-14): abrir a ficha = ir para o endereço dela; o efeito abaixo carrega
  const handleViewClient = (clientId: string) => openFromHere(`/clients/${clientId}`);

  const showClientDetails = async (client: Client) => {
    if (!user) return;
    const clientId = client.id;

    const projects = await clientService.getProjectsOfClient(clientId, user.office_id ?? null);

    if (!projects) {
      setSelectedClient(client);
      setClientProjects([]);
      setViewMode('details');
      return;
    }

    const projectsPrepared = projects.map((p: any) => ({
      ...p,
      progress: p.progress ?? null, // Item 266 (R3): NULL = sem barra (não "0%")
      displayStatus: projectSeal(p), // Item 266 (R7): Arquivado, Proposta recusada, Acompanhamento ou o status
    }));

    setSelectedClient(client);
    setClientProjects(projectsPrepared);
    setViewMode('details');
  };

  // Item 300 (R4-14): o endereço manda na tela — lista, formulário novo ou a ficha do cliente
  useEffect(() => {
    if (isNewRoute) { setViewMode('new'); return; }
    if (!routeClientId) { setViewMode('list'); return; }
    if (viewMode === 'details' && selectedClient?.id === routeClientId) return;
    let cancelled = false;
    (async () => {
      let client: Client | undefined = clients.find(c => c.id === routeClientId);
      if (!client) {
        if (loading) return; // espera a lista
        const all = await clientService.getClientsByUser(true); // a ficha também abre cliente arquivado
        client = all.data?.find(c => c.id === routeClientId);
      }
      if (cancelled) return;
      if (!client) {
        await systemAlert('Cliente não encontrado.');
        navigate('/clients', { replace: true });
        return;
      }
      await showClientDetails(client);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeClientId, isNewRoute, clients, loading]);

  // Item 284.2: devolve se gravou (o formulário apaga o rascunho do aparelho só quando gravou)
  const handleSaveNew = async (data: any): Promise<boolean> => {
    setLoading(true);
    const { success, error } = await clientService.createClient(data);
    if (success) {
      await loadClients();
      navigate('/clients');
    } else {
      await systemAlert(isNetworkError(error) ? TEXT_KEPT_MESSAGE : 'Erro ao criar: ' + error);
    }
    setLoading(false);
    return !!success;
  };

  const handleUpdate = async (data: any) => {
    if (!selectedClient) return false;

    const { success, error, data: updatedClient } = await clientService.updateClient(selectedClient.id, data);

    if (success) {
      setSelectedClient((prev: any) => ({ ...prev, ...updatedClient, fullData: data }));
      await loadClients();
      return true;
    } else {
      await systemAlert('Erro ao atualizar: ' + error);
      return false;
    }
  };

  // Item 299 (D2, R4-15): excluir cliente pelas janelas do Tramo. Com projeto (qualquer, inclusive arquivado ou proposta
  // perdida) → não exclui, oferece Arquivar; sem projeto → "excluir" digitado, e os lançamentos e previstos ficam (soltos,
  // com o nome do cliente). Antes, um DELETE só — o banco levava em cascata projetos, horas, arquivos e o financeiro.
  const handleDelete = async (client: Client) => {
    if (!canDeleteRecords) return;
    const impacto = await clientService.getDeleteImpact(client.id);
    if (!impacto.success) {
      await systemAlert(`Não foi possível conferir o cliente (${impacto.error}). Nada foi excluído.`);
      return;
    }
    const { projetos, lancamentos, previstos } = impacto.data;
    if (projetos.length > 0) {
      const nomes = projetos.slice(0, 8).map(p => p.lost ? `${p.name} (proposta recusada)` : p.archived ? `${p.name} (arquivado)` : p.name);
      if (projetos.length > 8) nomes.push(`mais ${projetos.length - 8}`);
      const escolha = await systemDialogs.choose(
        `O cliente "${client.name}" tem ${projetos.length === 1 ? '1 projeto' : `${projetos.length} projetos`}: ${joinWithE(nomes)}. Excluir o cliente levaria os projetos junto (tarefas, horas, arquivos).\n\n${client.archived ? 'Ele já está arquivado.' : 'Você pode arquivar o cliente: ele sai das listas e nada é apagado.'}`,
        {
          title: 'Este cliente não pode ser excluído',
          danger: true,
          choices: client.archived ? [] : [{ value: 'arquivar', label: 'Arquivar o cliente', tone: 'primary' as const }],
        },
      );
      if (escolha === 'arquivar') await handleArchive(client);
      return;
    }
    const fin = !canSeeFinance
      ? 'Se houver lançamentos no Financeiro, eles ficam, com o nome do cliente.'
      : lancamentos + previstos > 0
        ? `Ficam no Financeiro, com o nome do cliente: ${lancamentos === 1 ? '1 lançamento' : `${lancamentos} lançamentos`}${previstos ? ` e ${previstos === 1 ? '1 lançamento previsto' : `${previstos} lançamentos previstos`}` : ''}.`
        : 'Ele não tem lançamentos no Financeiro.';
    if (!(await confirmByTyping(`Excluir o cliente "${client.name}" de vez?\n\n${fin}\n\nNão dá para desfazer.`, { title: 'Excluir cliente' }))) return;
    const result = await clientService.deleteClientSafely(client.id, client.name);
    if (!result.success) {
      await systemAlert('Não foi possível excluir: ' + (result.error || 'erro desconhecido'));
      return;
    }
    setClients(prev => prev.filter(c => c.id !== client.id));
    if (viewMode === 'details' && selectedClient?.id === client.id) {
      navigate('/clients');
    }
  };

  const handleArchive = async (client: Client) => {
    if (!user) return;
    const newStatus = !client.archived;
    const action = newStatus ? 'arquivar' : 'desarquivar';

    // Item 275.11: arquivar um cliente com projetos ativos (ou propostas abertas) pede confirmação com os nomes; os
    // projetos continuam normais. Sem projetos ativos — e ao desarquivar — a confirmação é a de sempre.
    let confirmed: boolean;
    if (newStatus) {
      const activeRes = await clientService.getActiveProjectsOfClient(client.id);
      if (!activeRes.success) {
        await systemAlert(`Não foi possível conferir os projetos deste cliente (${activeRes.error}). Nada foi arquivado — tente de novo.`);
        return;
      }
      const active = activeRes.data || [];
      if (active.length > 0) {
        const shown = active.slice(0, 8).map(p => p.proposta ? `${p.name} (proposta)` : p.name);
        if (active.length > 8) shown.push(`mais ${active.length - 8}`);
        const count = active.length === 1 ? '1 projeto ativo' : `${active.length} projetos ativos`;
        confirmed = await systemConfirm(
          `Este cliente tem ${count}: ${joinWithE(shown)}. Arquivar mesmo assim?`,
          { title: 'Arquivar cliente', confirmLabel: 'Arquivar', cancelLabel: 'Cancelar' }
        );
      } else {
        confirmed = await systemConfirm(`Deseja realmente ${action} o cliente ${client.name}?`);
      }
    } else {
      confirmed = await systemConfirm(`Deseja realmente ${action} o cliente ${client.name}?`);
    }
    if (!confirmed) return;

    const { error } = await clientService.setArchivedRaw(client.id, user.office_id ?? null, newStatus);

    if (error) {
      await systemAlert(`Erro ao ${action}: ` + error.message);
    } else {
      await loadClients();
    }
  };

  if (loading && viewMode === 'list') {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-2">
          <Loader className="animate-spin text-primary-600" size={32} />
          <p className="text-gray-500 font-medium">Carregando clientes...</p>
        </div>
      </div>
    );
  }

  return (<>{systemDialog}
    <div className="bg-gray-50 h-full min-h-screen">
      {loadError && <div className="px-6 pt-6"><LoadErrorBanner what={loadError} onRetry={loadClients} /></div>}
      {viewMode === 'list' && (
        <div className="p-3 md:p-6 space-y-4 md:space-y-5">

          {/* ── 0. SELETOR DE NÍVEL MAIS ALTO: Clientes | Fornecedores ───────── */}
          <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1 w-fit">
            <button
              onClick={() => setEntityView('clientes')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${entityView === 'clientes' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Clientes
            </button>
            <button
              onClick={() => setEntityView('fornecedores')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-1.5 ${entityView === 'fornecedores' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              {!suppliersEnabled && <Lock size={13} className="text-gray-400" />}
              Fornecedores
            </button>
          </div>

          {entityView === 'fornecedores' && !suppliersEnabled ? (
            <UpgradeNotice feature="suppliers" variant="block" />
          ) : entityView === 'fornecedores' ? (
            <>
              <SuppliersList
                suppliers={suppliers}
                canManage={canManageSuppliers}
                showArchived={showArchivedSuppliers}
                onToggleArchived={() => setShowArchivedSuppliers(!showArchivedSuppliers)}
                onNew={() => { setSupplierToEdit(null); setSupplierModalOpen(true); }}
                onEdit={(s) => { setSupplierToEdit(s); setSupplierModalOpen(true); }}
                onArchive={handleArchiveSupplier}
                onUnarchive={handleUnarchiveSupplier}
                onDelete={handleDeleteSupplier}
                canDelete={canDeleteRecords}
                setores={setoresCotacao}
                onResumo={canVerFinanceiroDoFornecedor ? (f) => { void abrirResumoFornecedor(f); } : undefined}
              />
              <FornecedorResumoModal
                isOpen={!!resumoFornecedor}
                fornecedorNome={resumoFornecedor?.nome || ''}
                linhas={resumoFornecedor?.linhas || []}
                carregando={!!resumoFornecedor?.carregando}
                erro={resumoFornecedor?.erro || null}
                onClose={() => setResumoFornecedor(null)}
              />
              {supplierModalOpen && (
                <SupplierForm
                  initialData={supplierToEdit}
                  setores={setoresCotacao}
                  onClose={() => setSupplierModalOpen(false)}
                  onSave={handleSaveSupplier}
                  onUnarchiveDuplicate={handleUnarchiveDuplicate}
                />
              )}
            </>
          ) : (
          <>
          {/* ── 1. HEADER UNIFICADO: Tabs (esq.) + Botões de ação (dir.) ─────── */}
          {/* Item 283.5: no celular as abas ficam numa linha (rolando dentro da própria barra, se precisar) e os botões
              embaixo — antes a linha toda tinha ~740 px de mínimo e a página inteira rolava de lado */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">

            {/* Esquerda: abas — filtram ativos/leads/antigos; em "Ver Arquivados" saem (Item 300) */}
            {showArchived ? (
              <h2 className="text-lg font-bold text-gray-700 flex items-center gap-2"><Archive size={18} className="text-gray-400" /> Clientes Arquivados</h2>
            ) : (
            <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1 max-w-full overflow-x-auto md:overflow-visible">
              <button
                onClick={() => setClientTab('ativos')}
                className={`flex items-center gap-2 px-3 md:px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 whitespace-nowrap ${clientTab === 'ativos'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                <UserCheck size={15} className="hidden md:block" />
                <span><span className="hidden md:inline">Clientes </span>Ativos</span>
                <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full font-bold ${clientTab === 'ativos'
                  ? 'bg-primary-100 text-primary-700'
                  : 'bg-gray-200 text-gray-500'
                  }`}>
                  {ativosClients.length}
                </span>
              </button>
              <button
                onClick={() => setClientTab('leads')}
                className={`flex items-center gap-2 px-3 md:px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 whitespace-nowrap ${clientTab === 'leads'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                <Users size={15} className="hidden md:block" />
                <span>Leads<span className="hidden md:inline"> / Prospectos</span></span>
                <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full font-bold ${clientTab === 'leads'
                  ? 'bg-primary-100 text-primary-700'
                  : 'bg-gray-200 text-gray-500'
                  }`}>
                  {leadsClients.length}
                </span>
              </button>
              {/* Item 266 (R7, Q-266.9): só projetos arquivados ou propostas perdidas, sem nada ativo nem em aberto */}
              <button
                onClick={() => setClientTab('antigos')}
                className={`flex items-center gap-2 px-3 md:px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 whitespace-nowrap ${clientTab === 'antigos'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                <History size={15} className="hidden md:block" />
                Antigos
                <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full font-bold ${clientTab === 'antigos'
                  ? 'bg-primary-100 text-primary-700'
                  : 'bg-gray-200 text-gray-500'
                  }`}>
                  {antigosClients.length}
                </span>
              </button>
            </div>
            )}

            {/* Direita: Ver Arquivados + Novo Cliente */}
            <div className="flex items-center gap-2 md:gap-3 md:ml-auto">
              <button
                onClick={() => setShowArchived(!showArchived)}
                className={`flex-1 md:flex-none justify-center px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border text-sm ${showArchived
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                  }`}
              >
                <Archive size={16} />
                {showArchived ? 'Voltar aos Ativos' : 'Ver Arquivados'}
              </button>
              {!showArchived && (
                <button
                  onClick={() => openFromHere('/clients/new')}
                  className="flex-1 md:flex-none justify-center flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors shadow-sm text-sm font-medium"
                >
                  <Plus size={16} /> Novo Cliente
                </button>
              )}
            </div>
          </div>

          {/* ── 2. CARD GLOBAL DE PROPOSTA (visível em Ativos e Leads) ───────── */}
          {/* Item 276.3: proposta rápida e funil são Premium — fora do plano, o cadeado no lugar do card */}
          {!showArchived && !funnelEnabled && <UpgradeNotice feature="crm_funnel" variant="block" label="Nova Proposta Rápida" />}
          {!showArchived && funnelEnabled && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 md:p-6">
              <h2 className="text-base font-semibold text-gray-900 mb-1">Nova Proposta Rápida</h2>
              <p className="text-xs text-gray-500 mb-5">
                Capture um lead em segundos. O projeto será criado e você será redirecionado automaticamente.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">
                    <Users size={12} className="inline mr-1" />Nome do Cliente *
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Família Silva"
                    value={ftForm.clientName}
                    onChange={e => setFtForm(f => ({ ...f, clientName: e.target.value }))}
                    className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-shadow"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">
                    <FolderOpen size={12} className="inline mr-1" />Nome do Projeto *
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Residência Alphaville"
                    value={ftForm.projectTitle}
                    onChange={e => setFtForm(f => ({ ...f, projectTitle: e.target.value }))}
                    className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-shadow"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-gray-600">
                      <Package size={12} className="inline mr-1" />Categoria *
                    </label>
                    {/* R1: "+ Nova categoria" ao lado do rótulo, só para quem pode criar */}
                    {categoriasReceita.podeCriar && !ftNovaCategoriaOpen && (
                      <button
                        type="button"
                        onClick={() => setFtNovaCategoriaOpen(true)}
                        className="text-xs font-semibold text-primary-700 hover:text-primary-800 flex items-center gap-1"
                      >
                        <Plus size={12} />
                        Nova categoria
                      </button>
                    )}
                  </div>
                  {/* R3: a lista do FinanceContext; enquanto as padrão nascem, "Carregando"; vazia, diz o que fazer */}
                  <select
                    value={ftForm.categoryId}
                    onChange={e => setFtForm(f => ({ ...f, categoryId: e.target.value }))}
                    disabled={!categoriasReceita.prontas}
                    className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-shadow bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {!categoriasReceita.prontas ? 'Carregando categorias...' : categories.length === 0 ? 'Nenhuma categoria de receita' : 'Selecionar categoria'}
                    </option>
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  {categoriasReceita.avisoVazio && (
                    <p className="mt-1.5 text-xs text-amber-700 flex flex-wrap items-center gap-x-2">
                      <span>{categoriasReceita.avisoVazio}</span>
                      {categoriasReceita.erroDeLeitura && (
                        <button type="button" onClick={() => void categoriasReceita.refreshCategorias()} className="font-semibold underline">
                          Tentar de novo
                        </button>
                      )}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">
                    <BookOpen size={12} className="inline mr-1" />Modelo de Briefing
                  </label>
                  <select
                    value={ftForm.briefingTemplateId}
                    onChange={e => {
                      const tpl = briefingTemplates.find(t => t.id === e.target.value);
                      setFtForm(f => ({
                        ...f,
                        // `e.target.value` é o `id` real vindo do banco (coluna
                        // `id` de `briefing_templates`, devolvido por
                        // templateService.getTemplates() sem nenhuma
                        // transformação) — para os 2 templates padrão, é o
                        // MESMO UUID fixo já preservado desde o seed do Item 139
                        // (00000000-0000-0000-0000-000000000001/...002).
                        // Confirmado: nenhuma mudança de comportamento aqui em
                        // relação ao que já era gravado em
                        // project_proposals.briefing_template_id antes desta
                        // migração (linha logo abaixo, em handleFastTrack).
                        briefingTemplateId: e.target.value,
                        briefingTemplateName: tpl?.name ?? '',
                      }));
                    }}
                    disabled={loadingTemplates}
                    className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-shadow bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loadingTemplates ? (
                      <option value="">Carregando modelos...</option>
                    ) : briefingTemplates.length === 0 ? (
                      <option value="">Nenhum modelo disponível</option>
                    ) : (
                      briefingTemplates.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))
                    )}
                  </select>
                  {/* Item 264 (#36): sem modelo visível — o escritório pode ter ocultado os modelos de sistema */}
                  {!loadingTemplates && briefingTemplates.length === 0 && (
                    <p className="mt-1.5 text-xs text-gray-500">
                      Se o escritório ocultou os modelos, restaure em Briefings → Modelos ocultos.
                    </p>
                  )}
                </div>
              </div>
              {/* R1: a caixinha da categoria nova, na largura do cartão (a coluna do campo é estreita) */}
              {ftNovaCategoriaOpen && (
                <div className="mb-4">
                  <NovaCategoriaInline
                    existentes={categories}
                    onCreated={handleFtCategoriaCriada}
                    onCancel={() => setFtNovaCategoriaOpen(false)}
                  />
                </div>
              )}
              {/* Item 304: o aviso como no "+ Novo Projeto" — caixa vermelha com o que falta (antes, texto ao lado do botão) */}
              {ftError && (
                <div className="flex items-center gap-2 p-3 mb-4 bg-red-50 text-red-700 rounded-lg text-sm border border-red-100">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{ftError}</span>
                </div>
              )}
              <div className="flex justify-end gap-4">
                <button
                  onClick={handleFastTrack}
                  disabled={ftSubmitting}
                  className="w-full md:w-auto justify-center flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors shadow-sm"
                >
                  {ftSubmitting
                    ? <><Loader size={16} className="animate-spin" /> Criando...</>
                    : <><ArrowRight size={16} /> Iniciar Proposta</>
                  }
                </button>
              </div>
            </div>
          )}

          {/* ── 3. TÍTULO DE CONTEXTO ─────────────────────────────────────────── */}
          {!showArchived && (
            <h2 className="text-xl font-bold text-gray-800">
              {listTitle}
            </h2>
          )}

          {/* ── 4+5. BARRA DE FERRAMENTAS + TABELA (via ClientsList) ─────────── */}
          <ClientsList
            clients={displayedClients}
            title={listTitle}
            subtitle={
              showArchived
                ? `${displayedClients.length} arquivado${displayedClients.length !== 1 ? 's' : ''}`
                : clientTab === 'ativos'
                ? `${ativosClients.length} cadastrado${ativosClients.length !== 1 ? 's' : ''}`
                : clientTab === 'antigos'
                  ? `${antigosClients.length} sem projeto ativo nem proposta aberta`
                  : `${leadsClients.length} em negociação`
            }
            emptyText={clientTab === 'leads' ? 'Nenhum lead em negociação.' : clientTab === 'antigos' ? 'Nenhum cliente antigo.' : 'Nenhum cliente ativo.'}
            onNewClient={() => openFromHere('/clients/new')}
            onViewClient={handleViewClient}
            onEditClient={handleViewClient}
            onDeleteClient={handleDelete}
            canDeleteClients={canDeleteRecords}
            showArchived={showArchived}
            onToggleArchived={() => setShowArchived(!showArchived)}
            onArchiveClient={handleArchive}
            hideHeader={true}
          />
          </>
          )}
        </div>
      )}

      {viewMode === 'new' && (
        <ClientForm onBack={backToList} onSave={handleSaveNew} />
      )}

      {viewMode === 'details' && selectedClient && (
        <ClientDetails
          client={selectedClientWithPhase}
          projects={clientProjects}
          onBack={backToList}
          onSave={handleUpdate}
        />
      )}

      {/* Item 271 rev2 (271.14): cliente já cadastrado — usar o existente ou criar novo mesmo assim */}
      {ftDuplicateClient && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4" onClick={() => setFtDuplicateClient(null)}>
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-6 py-4 border-b border-gray-100 bg-gray-50/50">
              <Users className="w-5 h-5 text-primary-600" />
              <h2 className="text-lg font-bold text-gray-800">Cliente já cadastrado</h2>
            </div>
            <div className="p-6 text-sm text-gray-600">
              {ftDuplicateClient.archived ? (
                <>
                  Já existe o cliente <strong className="text-gray-900">{ftDuplicateClient.name}</strong> no escritório, <strong>arquivado</strong>.
                  Reativar e ligar esta proposta a ele, ou criar um cadastro novo com o mesmo nome?
                </>
              ) : (
                <>
                  Já existe o cliente <strong className="text-gray-900">{ftDuplicateClient.name}</strong> no escritório.
                  Quer ligar esta proposta a ele ou criar um cadastro novo com o mesmo nome?
                </>
              )}
            </div>
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setFtDuplicateClient(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => { setFtDuplicateClient(null); void runFastTrack(null); }}
                className="px-4 py-2 border border-gray-300 text-gray-700 hover:bg-gray-100 rounded-lg text-sm font-medium"
              >
                Criar novo mesmo assim
              </button>
              <button
                type="button"
                onClick={() => { const dupe = ftDuplicateClient; setFtDuplicateClient(null); void pickExistingFastTrackClient(dupe); }}
                className="px-4 py-2 bg-primary-600 text-white hover:bg-primary-700 rounded-lg text-sm font-bold"
              >
                {ftDuplicateClient.archived ? 'Reativar e usar' : 'Usar o cliente existente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  </>);
};

export default ClientsPage;