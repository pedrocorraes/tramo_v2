import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import { confirmByTyping } from '../utils/systemDialogs.ts';
import React, { useState, useEffect, useRef } from 'react';
import {
  FileText, Plus, Search, Trash2, Eye, Edit, Calendar, User,
  Layout, Edit2, Save, ArrowLeft, LayoutTemplate, Check, Loader2, Copy, EyeOff, Lightbulb, X, Pencil
} from 'lucide-react';

import { briefingService, BriefingRecord } from '../services/briefingService';
import { projectService } from '../services/projectService.ts';
import { clientService } from '../services/clientService.ts';
import { currentUser } from '../lib/currentUser.ts';
import NewBriefingModal from '../components/projects/modals/NewBriefingModal';
import Notification, { NotificationType } from '../components/ui/Notification';
import BriefingForm from './settings/BriefingForm';
import { templateService, BriefingTemplate } from '../services/templateService';
import {
  learnedQuestionsService,
  normalizeQuestion,
  type LearnedQuestion,
} from '../services/learnedQuestionsService.ts';
import LearnedQuestionsPanel from '../components/briefing/LearnedQuestionsPanel.tsx';
import BriefingStatusBadge from '../components/briefing/BriefingStatusBadge.tsx';
import { normalizeTemplateDefaults } from '../utils/briefingTemplateData.ts';
import { kitFromTemplate, kitPadrao } from '../utils/kitBanheiro.ts';
import { useUserRole } from '../hooks/useUserRole.ts';
import { usePlan } from '../contexts/PlanContext.tsx';
import UpgradeNotice from '../components/plans/UpgradeNotice.tsx';
import { BriefingVisibility, DEFAULT_VISIBILITY } from '../types/briefingVisibility';

// Etapa 6 da migração de templates de briefing (ver tramo_db_changelog.md,
// Item 139) — rascunho do editor de modelo, usado só enquanto o usuário
// está criando/editando um template na tela (antes de "Salvar Modelo").
// `id` ausente = template novo (handleSaveTemplate chama createTemplate);
// `id` presente = edição de template existente (chama updateTemplate).
type TemplateDraft = Pick<BriefingTemplate, 'name' | 'description' | 'visibility'> & {
  id?: string;
  default_values?: any;
  is_default?: boolean;
  /** Item 264 (#36): rascunho de "Personalizar" — ao salvar, a cópia herda as perguntas aprendidas deste modelo. */
  sourceTemplateId?: string;
};

interface BriefingsProps {
  onStartBriefing: (templateId: string, projectId: string, templateName: string) => void;
  onViewBriefing?: (briefingId: string) => void;
  onEditBriefing?: (briefingId: string) => void;
  // Removidas props opcionais não usadas para limpar a interface se não vierem do pai
  projects?: any[];
  clients?: any[];
  onNewBriefing?: () => void;
  onDeleteBriefing?: () => void;
  onEditTemplate?: (id: string) => void;
  onCreateTemplate?: (type: string) => void;
}

const Briefings: React.FC<BriefingsProps> = ({
  onStartBriefing,
  onViewBriefing,
  onEditBriefing,
}) => {
  const [briefingTemplates, setBriefingTemplates] = useState<BriefingTemplate[]>([]);
  // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
  const { confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
  const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
  const [savedBriefings, setSavedBriefings] = useState<BriefingRecord[]>([]);
  const [projectsMap, setProjectsMap] = useState<Map<string, string>>(new Map());
  const [clientsMap, setClientsMap] = useState<Map<string, string>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isEditingTemplate, setIsEditingTemplate] = useState(false);
  const [currentTemplate, setCurrentTemplate] = useState<TemplateDraft | null>(null);
  const [templateData, setTemplateData] = useState<any>({});
  // Item 300 (R4-33): o Voltar do construtor confirma quando há alteração não salva (nome, descrição, cards ocultos,
  // valores-padrão ou perguntas fixadas) — antes saía e perdia tudo
  const builderSnapshotRef = useRef('');
  const builderDataChangedRef = useRef(false);
  const draftMeta = (t: TemplateDraft | null) => JSON.stringify(t ? [t.name, t.description || '', t.visibility] : null);
  const openBuilder = (draft: TemplateDraft) => {
    builderSnapshotRef.current = draftMeta(draft);
    builderDataChangedRef.current = false;
    setCurrentTemplate(draft);
  };
  const [showSaveFeedback, setShowSaveFeedback] = useState(false);
  // Trava de reentrância — sem isso, cliques repetidos em "Salvar Modelo"
  // disparavam updateTemplate() sobrepostos, e o mais antigo podia gravar
  // no banco DEPOIS do mais novo, revertendo silenciosamente um toggle
  // recém-mudado (investigação desta sessão, sem alteração de banco).
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTemplateForModal, setSelectedTemplateForModal] = useState<{ id: string, name: string } | null>(null);
  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);
  // Item 264 (#36): ocultar/restaurar modelos de sistema e perguntas aprendidas por modelo
  // (owner/admin/manager — policies ohbt_insert_mgr/ohbt_delete_mgr e olq_delete_mgr)
  const role = useUserRole();
  const canManageTemplates = role === 'owner' || role === 'admin' || role === 'manager';
  // Item 276.3 / 276.4 (E6): modelos personalizados são Pro+ — fora do plano, "Novo Modelo" e "Personalizar" ficam com
  // cadeado e os modelos do escritório somem da lista (ficam guardados; os briefings feitos com eles continuam abrindo)
  const { has: planHas } = usePlan();
  const customTemplatesEnabled = planHas('briefing_custom_templates');
  const visibleTemplates = customTemplatesEnabled ? briefingTemplates : briefingTemplates.filter((t) => t.is_system_template);
  const [hiddenTemplates, setHiddenTemplates] = useState<{ template_id: string; name: string; hidden_at: string }[]>([]);
  const [showHiddenModal, setShowHiddenModal] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [learnedCounts, setLearnedCounts] = useState<Record<string, number>>({});
  // construtor: perguntas aprendidas do modelo do escritório em edição e as marcadas para "Fixar no modelo"
  const [builderLearned, setBuilderLearned] = useState<LearnedQuestion[]>([]);
  const [loadingBuilderLearned, setLoadingBuilderLearned] = useState(false);
  const [pendingFix, setPendingFix] = useState<LearnedQuestion[]>([]);
  // card do modelo de sistema: perguntas aprendidas dele (só Apagar — o modelo de sistema não se edita)
  const [systemLearned, setSystemLearned] = useState<{
    templateId: string;
    name: string;
    questions: LearnedQuestion[];
    loading: boolean;
  } | null>(null);

  useEffect(() => {
    loadAllData();
  }, []);

  // Etapa 6 — templates agora vêm do banco (briefing_templates), não mais de
  // localStorage. Extraído de loadAllData pra poder ser chamado de novo depois
  // de criar/editar/excluir um template, sem precisar re-buscar briefings/
  // projetos/clientes junto (ver handleSaveTemplate/handleDeleteTemplate).
  const loadTemplates = async () => {
    const result = await templateService.getTemplates();
    if (result.success && result.data) {
      setBriefingTemplates(result.data);
      // Item 264 (#36): quantas perguntas aprendidas cada modelo de sistema tem (botão no card)
      const systemIds = result.data.filter((t) => t.is_system_template).map((t) => t.id);
      const counts = await Promise.all(
        systemIds.map(async (id) => [id, (await learnedQuestionsService.list(id)).data?.length || 0] as const),
      );
      setLearnedCounts(Object.fromEntries(counts));
    } else if (!result.success) {
      console.error('Erro ao carregar templates:', result.error);
    }
    // Item 264 (#36): modelos de sistema ocultos pelo escritório ("Modelos ocultos")
    const hidden = await templateService.getHiddenTemplates();
    setHiddenTemplates(hidden.success ? hidden.data || [] : []);
  };

  const loadAllData = async () => {
    setIsLoading(true);
    setLoadError(null); // Item 274.11
    try {
      // 1. Templates — banco (briefing_templates), inclui os 2 templates
      // padrão já semeados (ver tramo_db_changelog.md, Item 139) e qualquer
      // template customizado do escritório.
      await loadTemplates();

      // 2. Autenticação e Office ID (o escritório e a pessoa vêm da sessão, nunca do navegador)
      if (!currentUser.require().officeId) throw new Error('Usuário sem escritório vinculado');

      // 3. Briefings, projetos e clientes do escritório
      const [briefingsRes, projectsRes, clientsRes] = await Promise.all([
        briefingService.getBriefingsByUser(),
        projectService.getProjectsByUser({ includeLost: true }),
        clientService.getClientsByUser(true),
      ]);

      if (briefingsRes.data) setSavedBriefings(briefingsRes.data as BriefingRecord[]);

      // 4. Mapeamento de Dados para Performance
      const pMap = new Map<string, string>();
      const cMap = new Map<string, string>();
      const clientNameById = new Map<string, string>();

      if (clientsRes.data) {
        clientsRes.data.forEach((c: any) => {
          // Fallback seguro para variações de nome de coluna
          const name = c.name || c.nome || c.nome_completo || 'Sem Nome';
          clientNameById.set(c.id, name);
        });
      }

      if (projectsRes.data) {
        projectsRes.data.forEach((p: any) => {
          const pId = p.id;
          const pName = p.nome_project || p.title || 'Projeto sem nome';
          const cId = p.client_id || p.cliente_id;

          pMap.set(pId, pName);

          if (cId && clientNameById.has(cId)) {
            cMap.set(pId, clientNameById.get(cId)!);
          }
        });
      }
      setProjectsMap(pMap);
      setClientsMap(cMap);

    } catch (error) {
      console.error('Erro ao carregar dados:', error);
      setNotification({ type: 'error', message: 'Erro ao carregar dados.' });
      setLoadError('os briefings'); // Item 274.11
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenNewBriefing = (templateId: string, templateName: string) => {
    setSelectedTemplateForModal({ id: templateId, name: templateName });
    setIsModalOpen(true);
  };

  const handleCreateSuccess = (projectId: string, templateId: string) => {
    const tName = selectedTemplateForModal?.name || 'Novo Briefing';
    onStartBriefing(templateId, projectId, tName);
  };

  // Item 299 (D7, resposta 11): briefing é conteúdo — janela vermelha com "excluir" digitado; a exclusão é conferida
  const handleDeleteBriefing = async (briefing: BriefingRecord) => {
    const projeto = projectsMap.get(briefing.project_id);
    const ok = await confirmByTyping(
      `Excluir o briefing${projeto ? ` do projeto "${projeto}"` : ''}? Todas as respostas dele saem e não dá para desfazer.`,
      { title: 'Excluir briefing' }
    );
    if (!ok) return;
    const res = await briefingService.deleteBriefing(briefing.id);
    if (res.success) {
      setSavedBriefings(prev => prev.filter(b => b.id !== briefing.id));
      setNotification({ type: 'success', message: 'Briefing excluído.' });
    } else {
      setNotification({ type: 'error', message: res.error || 'Erro ao excluir.' });
    }
  };

  const handleCreateNewTemplate = () => {
    // Reset explícito — sem isso, um `notification` de sucesso/erro deixado
    // "pendurado" de uma sessão de edição anterior (ver causa raiz completa
    // no comentário perto do render único do toast, mais abaixo) reaparecia
    // ao abrir o editor de novo, mesmo sem nenhuma ação nova ter acontecido.
    setNotification(null);

    // Item 302 (Parte 5, resposta 3): modelo NOVO nasce com o kit banheiro sugerido pelo Tramo
    const newTemplate: TemplateDraft = {
      name: 'Novo Modelo',
      description: '',
      visibility: JSON.parse(JSON.stringify(DEFAULT_VISIBILITY)),
      default_values: { kitBanheiro: kitPadrao() },
      is_default: false,
      // sem `id` — handleSaveTemplate reconhece isso como criação, chama createTemplate()
    };
    openBuilder(newTemplate);
    setTemplateData({ kitBanheiro: kitPadrao() });
    setBuilderLearned([]);
    setPendingFix([]);
    setIsEditingTemplate(true);
  };

  const handleEditTemplate = (template: BriefingTemplate) => {
    // Mesmo reset explícito de handleCreateNewTemplate — ver comentário lá.
    setNotification(null);

    // Item 302 (Parte 5, resposta 3): modelo do escritório que já existia sem a chave abre com o kit VAZIO (o botão
    // "Usar a lista sugerida" liga) — a chave fica explícita no construtor para gravar como está na tela
    const editDefaults = { ...(template.default_values || {}), kitBanheiro: kitFromTemplate(template.default_values, !!template.is_system_template) };
    openBuilder({
      id: template.id,
      name: template.name,
      description: template.description,
      visibility: JSON.parse(JSON.stringify(template.visibility)),
      default_values: editDefaults,
      is_default: template.is_default,
    });
    setTemplateData(editDefaults);
    setPendingFix([]);
    setBuilderLearned([]);
    setIsEditingTemplate(true);
    // Item 264 (#36): perguntas aprendidas deste modelo (painel do construtor — owner/admin/manager)
    if (canManageTemplates) {
      setLoadingBuilderLearned(true);
      learnedQuestionsService.list(template.id).then((res) => {
        setBuilderLearned(res.success ? res.data || [] : []);
        setLoadingBuilderLearned(false);
      });
    }
  };

  // Item 264 (#36, Q-264.1): "Personalizar" não grava nada no clique — abre o construtor em modo "novo modelo"
  // (sem id) com o conteúdo do modelo de sistema; a cópia só nasce em "Salvar Modelo" (createTemplate define
  // office_id, user_id, is_system_template = false). Regra 5: o rascunho não leva id, is_system_template,
  // office_id nem user_id do modelo de sistema. Ao salvar, a cópia herda as perguntas aprendidas (Q-264.4).
  const handlePersonalizeTemplate = (template: BriefingTemplate) => {
    setNotification(null);
    const defaults = template.default_values ? JSON.parse(JSON.stringify(template.default_values)) : {};
    // Item 302 (Parte 5): a cópia do modelo de sistema nasce com o kit dele (sem a chave = o sugerido pelo Tramo)
    defaults.kitBanheiro = kitFromTemplate(defaults, !!template.is_system_template);
    openBuilder({
      name: `${template.name || 'Modelo'} (cópia)`,
      description: template.description,
      visibility: JSON.parse(JSON.stringify(template.visibility)),
      default_values: defaults,
      is_default: false,
      sourceTemplateId: template.id,
    });
    setTemplateData(defaults);
    setBuilderLearned([]);
    setPendingFix([]);
    setIsEditingTemplate(true);
    // Item 271.17 (#52): o rascunho já mostra as perguntas aprendidas do modelo de origem (para fixar no 1º salvar)
    if (canManageTemplates) {
      setLoadingBuilderLearned(true);
      learnedQuestionsService.list(template.id).then((res) => {
        setBuilderLearned(res.success ? res.data || [] : []);
        setLoadingBuilderLearned(false);
      });
    }
  };

  // Item 264 (#36): apagar pergunta aprendida (construtor ou card do modelo de sistema) — owner/admin/manager
  const handleDeleteLearned = async (question: LearnedQuestion) => {
    if (!await systemConfirm(`Apagar "${question.pergunta}" das perguntas aprendidas deste modelo? Ela deixa de ser sugerida nos próximos briefings.`)) return;
    const res = await learnedQuestionsService.remove(question.id);
    if (!res.success) {
      setNotification({ type: 'error', message: res.error || 'Erro ao apagar a pergunta aprendida.' });
      return;
    }
    setBuilderLearned((prev) => prev.filter((q) => q.id !== question.id));
    setPendingFix((prev) => prev.filter((q) => q.id !== question.id));
    setSystemLearned((prev) => (prev ? { ...prev, questions: prev.questions.filter((q) => q.id !== question.id) } : prev));
    setLearnedCounts((prev) =>
      prev[question.template_id] ? { ...prev, [question.template_id]: prev[question.template_id] - 1 } : prev,
    );
  };

  // Item 264 (#36): "Fixar no modelo" — a pergunta entra nas perguntas do modelo (rascunho) e sai da lista
  // aprendida só DEPOIS de "Salvar Modelo" dar certo (sair sem salvar não perde a pergunta).
  const handleFixLearned = (question: LearnedQuestion) => {
    setTemplateData((prev: any) => {
      const perguntas: any[] = prev?.questionario?.perguntas || [];
      if (perguntas.some((p) => normalizeQuestion(p?.pergunta) === normalizeQuestion(question.pergunta))) return prev;
      return {
        ...prev,
        questionario: {
          ...(prev?.questionario || {}),
          perguntas: [...perguntas, { id: `fixa_${question.id}`, pergunta: question.pergunta, resposta: '' }],
        },
      };
    });
    setPendingFix((prev) => (prev.some((q) => q.id === question.id) ? prev : [...prev, question]));
  };

  // Item 264 (#36): perguntas aprendidas do modelo de sistema (o modelo não abre construtor — Q-264.5)
  const handleOpenSystemLearned = async (template: BriefingTemplate) => {
    setSystemLearned({ templateId: template.id, name: template.name || 'Modelo', questions: [], loading: true });
    const res = await learnedQuestionsService.list(template.id);
    setSystemLearned((prev) =>
      prev && prev.templateId === template.id
        ? { ...prev, questions: res.success ? res.data || [] : [], loading: false }
        : prev,
    );
  };

  // Item 264 (#36): ocultar/restaurar modelo de sistema da lista do escritório
  const handleHideTemplate = async (template: BriefingTemplate) => {
    if (!await systemConfirm(`Ocultar "${template.name}" da lista do escritório? Briefings já feitos com ele continuam abrindo; dá para restaurar em "Modelos ocultos".`)) return;
    const res = await templateService.hideTemplate(template.id);
    if (!res.success) {
      setNotification({ type: 'error', message: res.error || 'Erro ao ocultar o modelo.' });
      return;
    }
    await loadTemplates();
    setNotification({ type: 'success', message: 'Modelo ocultado.' });
  };

  const handleUnhideTemplate = async (templateId: string) => {
    setRestoringId(templateId);
    const res = await templateService.unhideTemplate(templateId);
    setRestoringId(null);
    if (!res.success) {
      setNotification({ type: 'error', message: res.error || 'Erro ao restaurar o modelo.' });
      return;
    }
    await loadTemplates();
  };

  const handleDeleteTemplate = async (id: string) => {
    const template = briefingTemplates.find(t => t.id === id);
    if (template?.is_default) {
      setNotification({ type: 'error', message: 'Não é possível excluir modelos padrão do sistema.' });
      return;
    }

    if (!await systemConfirm('Tem certeza que deseja excluir este modelo permanentemente?')) return;

    const result = await templateService.deleteTemplate(id);
    if (result.success) {
      setBriefingTemplates(prev => prev.filter(t => t.id !== id));
      setNotification({ type: 'success', message: 'Modelo excluído.' });
    } else {
      setNotification({ type: 'error', message: result.error || 'Erro ao excluir modelo.' });
    }
  };

  const handleSaveTemplate = async () => {
    if (!currentTemplate) return;
    // Trava de reentrância — ver comentário no state isSavingTemplate.
    // Item 264 (#36): também durante o "Salvo!" (1 s até o construtor fechar) — sem isso, um 2º clique num
    // rascunho de "Personalizar" (sem id) criava OUTRA cópia e copiava as perguntas aprendidas de novo.
    if (isSavingTemplate || showSaveFeedback) return;
    // Item 300 (R4-33): nome vazio não se grava (antes o modelo ficava sem nome na lista)
    const templateName = (currentTemplate.name || '').trim();
    if (!templateName) {
      setNotification({ type: 'error', message: 'Dê um nome ao modelo antes de salvar.' });
      return;
    }

    setIsSavingTemplate(true);
    try {
      const payload = {
        name: templateName,
        description: currentTemplate.description || '',
        visibility: currentTemplate.visibility,
        // Item 300 (R4-33): o dormitório-modelo antigo sai da lista de dormitórios (vira privativo.dormitorioModelo)
        default_values: normalizeTemplateDefaults(templateData),
      };

      // Sem `id` → template novo (createTemplate resolve office_id/user_id no
      // servidor e gera o id). Com `id` → edição de template existente.
      const result = currentTemplate.id
        ? await templateService.updateTemplate(currentTemplate.id, payload)
        : await templateService.createTemplate(payload);

      if (!result.success) {
        setNotification({ type: 'error', message: result.error || 'Erro ao salvar modelo.' });
        return;
      }

      // Item 264 (#36, Q-264.4): a cópia de "Personalizar" herda as perguntas aprendidas do original
      // Item 271.17 (#52): as fixadas no rascunho saem da lista da CÓPIA (casadas pelo texto), nunca da do original
      let fixTargets: LearnedQuestion[] = pendingFix;
      if (!currentTemplate.id && currentTemplate.sourceTemplateId && result.data?.id) {
        const copied = await learnedQuestionsService.copy(currentTemplate.sourceTemplateId, result.data.id);
        if (!copied.success) console.error('❌ Perguntas aprendidas não copiadas:', copied.error);
        if (pendingFix.length > 0) {
          const copiedList = await learnedQuestionsService.list(result.data.id);
          const byNorm = new Map((copiedList.data || []).map((q) => [normalizeQuestion(q.pergunta), q] as const));
          fixTargets = pendingFix
            .map((q) => byNorm.get(normalizeQuestion(q.pergunta)) || null)
            .filter((q): q is LearnedQuestion => !!q);
        }
      }
      // Item 264 (#36): "Fixar no modelo" — só sai da lista aprendida a pergunta que está de fato nas perguntas
      // do modelo SALVO (default_values devolvido pelo banco, comparado pelo texto normalizado)
      let fixWarning: string | null = null;
      if (pendingFix.length > 0) {
        const saved: any[] = (result.data as any)?.default_values?.questionario?.perguntas || [];
        const savedNorms = new Set(saved.map((p) => normalizeQuestion(p?.pergunta)));
        const confirmed = fixTargets.filter((q) => savedNorms.has(normalizeQuestion(q.pergunta)));
        const notSaved = pendingFix.length - confirmed.length;
        const removed = await Promise.all(confirmed.map((q) => learnedQuestionsService.remove(q.id)));
        const notRemoved = removed.filter((r) => !r.success).length;
        setPendingFix([]);
        if (notSaved > 0 || notRemoved > 0) {
          fixWarning = `Modelo salvo, mas ${notSaved + notRemoved} pergunta(s) fixada(s) não saíram da lista aprendida`
            + (notSaved > 0 ? ' (não estavam nas perguntas do modelo salvo)' : ' (sem permissão para apagar)')
            + '. Confira no painel do modelo.';
          console.warn('⚠️', fixWarning);
        }
      }

      await loadTemplates();

      setShowSaveFeedback(true);
      setTimeout(() => {
        setShowSaveFeedback(false);
        setIsEditingTemplate(false);
        setCurrentTemplate(null);
        setNotification(
          fixWarning
            ? { type: 'error', message: fixWarning }
            : { type: 'success', message: 'Modelo salvo com sucesso.' },
        );
      }, 1000);
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const toggleTemplateVisibility = (section: keyof BriefingVisibility, field: string) => {
    if (!currentTemplate) return;
    setCurrentTemplate(prev => {
      if (!prev) return null;
      const currentSection = prev.visibility[section];
      const currentValue = (currentSection as any)[field];
      return {
        ...prev,
        visibility: {
          ...prev.visibility,
          // Item 271.25 (sobra 3): chave ausente = visível (Q-FA3.2) → a primeira troca oculta; antes `!undefined` dava true (mostrava)
          [section]: { ...currentSection, [field]: currentValue === false }
        }
      };
    });
  };

  const handleTemplateDataChange = (newData: any) => {
    builderDataChangedRef.current = true;
    setTemplateData(newData);
  };

  // Item 300 (R4-33): sair do construtor — com alteração não salva, pergunta antes
  const handleLeaveBuilder = async () => {
    const dirty =
      builderDataChangedRef.current || pendingFix.length > 0 || draftMeta(currentTemplate) !== builderSnapshotRef.current;
    if (
      dirty &&
      !(await systemConfirm('Sair sem salvar? As alterações deste modelo serão perdidas.', {
        title: 'Alterações não salvas',
        confirmLabel: 'Sair sem salvar',
        cancelLabel: 'Continuar editando',
        danger: true,
      }))
    ) {
      return;
    }
    setIsEditingTemplate(false);
  };

  const filteredBriefings = savedBriefings.filter(briefing => {
    const projectName = projectsMap.get(briefing.project_id) || '';
    const clientName = clientsMap.get(briefing.project_id) || '';
    const search = searchTerm.toLowerCase();
    return projectName.toLowerCase().includes(search) ||
      clientName.toLowerCase().includes(search) ||
      (briefing.template_name || '').toLowerCase().includes(search);
  });


  const getTemplateDisplayName = (briefing: BriefingRecord) => {
    if (!briefing.template_name || briefing.template_name === 'Template') {
      const template = briefingTemplates.find(t => t.id === briefing.template_id);
      return template ? template.name : 'Briefing Personalizado';
    }
    return briefing.template_name;
  };

  // ==================================================================================
  // RENDER — Editor de template e Dashboard são visualizações alternativas
  // dentro do MESMO componente/árvore (ternária, não dois `return`
  // separados). `<Notification>` é renderizado uma ÚNICA vez, como irmão
  // comum das duas — fora do `if`/`else` — ver o porquê no comentário logo
  // acima do render dela, no fim deste bloco.
  // ==================================================================================
  return (<>{systemDialog}
    <>
      {loadError && !isEditingTemplate && <div className="px-6 pt-6"><LoadErrorBanner what={loadError} onRetry={loadAllData} /></div>}
      {isEditingTemplate && currentTemplate ? (
        // ================================================================
        // VISUALIZAÇÃO 1: EDITOR VISUAL
        // ================================================================
        <div className="flex flex-col h-[calc(100vh-6rem)] bg-gray-50 rounded-xl overflow-hidden border border-gray-200 shadow-sm">
          {/* Item 264 (R6): cabeçalho na cor do escritório (antes azul-marinho fixo); nome e descrição
              editáveis de forma explícita — a descrição é a que aparece no card do modelo */}
          <div className="shrink-0 z-30 flex flex-wrap items-center gap-x-6 gap-y-3 bg-primary-900 px-4 py-4 text-white shadow-md md:flex-nowrap md:px-8">
            <button
              onClick={() => void handleLeaveBuilder()}
              className="shrink-0 rounded-full p-2.5 text-primary-200 transition-colors hover:bg-primary-800 hover:text-white"
              title="Voltar"
            >
              <ArrowLeft size={24} />
            </button>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-primary-200">Construtor de modelo</div>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-primary-100">Nome do modelo</span>
                <span className="relative block">
                  <input
                    type="text"
                    value={currentTemplate.name}
                    onChange={(e) => setCurrentTemplate({ ...currentTemplate, name: e.target.value })}
                    className="w-full rounded-lg border border-white/25 bg-white/10 py-1.5 pl-3 pr-10 text-xl font-bold text-white transition-colors placeholder:text-white/50 focus:border-white/70 focus:bg-white/15 focus:outline-none focus:ring-0"
                    placeholder="Ex.: Residencial completo"
                  />
                  <Pencil
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-primary-200"
                  />
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-primary-100">
                  Descrição <span className="font-normal text-primary-200">(aparece no card do modelo)</span>
                </span>
                <input
                  type="text"
                  value={currentTemplate.description || ''}
                  onChange={(e) => setCurrentTemplate({ ...currentTemplate, description: e.target.value })}
                  className="w-full rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-sm text-white transition-colors placeholder:text-white/50 focus:border-white/70 focus:bg-white/15 focus:outline-none focus:ring-0"
                  placeholder="Ex.: Casa térrea, levantamento completo dos ambientes"
                />
              </label>
            </div>

            <div className="flex w-full shrink-0 justify-end md:w-auto">
              <button
                onClick={handleSaveTemplate}
                disabled={isSavingTemplate || showSaveFeedback}
                className={`flex items-center gap-3 px-8 py-3.5 rounded-lg font-bold shadow-lg transition-all active:scale-95 text-base whitespace-nowrap disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100 ${showSaveFeedback ? 'bg-green-600 text-white' : 'bg-white text-primary-800 hover:bg-primary-50'
                  }`}
              >
                {isSavingTemplate ? <Loader2 size={20} className="animate-spin" /> : (showSaveFeedback ? <Check size={20} /> : <Save size={20} />)}
                {isSavingTemplate ? 'Salvando...' : (showSaveFeedback ? 'Salvo!' : 'Salvar Modelo')}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto w-full px-6 bg-gray-50">
            <div className="pb-10 pt-6">
              {/* Item 264 (#36): perguntas aprendidas do modelo do escritório em edição (owner/admin/manager).
                  Item 300 (R4-33): também no "Personalizar" (rascunho sem id) — as do modelo de origem, como o Item
                  271.17 previa; ali só "Fixar no modelo" (apagar mexeria na lista do modelo de origem) */}
              {(currentTemplate.id || currentTemplate.sourceTemplateId) && canManageTemplates && (
                <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="mb-1 flex items-center gap-2">
                    <Lightbulb size={18} className="text-amber-500" />
                    <h3 className="text-sm font-bold text-gray-800">Perguntas aprendidas deste modelo</h3>
                  </div>
                  <p className="mb-3 text-xs text-gray-500">
                    {currentTemplate.id
                      ? 'Sugeridas nos próximos briefings deste modelo. "Fixar no modelo" passa a pergunta para as perguntas do modelo quando você salvar.'
                      : 'Aprendidas no modelo de origem — a cópia herda a lista ao salvar. "Fixar no modelo" passa a pergunta para as perguntas da cópia.'}
                  </p>
                  <LearnedQuestionsPanel
                    questions={builderLearned}
                    loading={loadingBuilderLearned}
                    pendingFixIds={new Set(pendingFix.map((q) => q.id))}
                    onDelete={currentTemplate.id ? handleDeleteLearned : undefined}
                    onFix={handleFixLearned}
                  />
                </div>
              )}
              <BriefingForm
                // Força o React a resetar o estado interno do BriefingForm
                // (formData/localVisibility/currentSection) ao trocar de
                // template sendo editado — sem isso, a mesma instância era
                // reaproveitada entre edições, podendo vazar dado de uma
                // edição anterior pra próxima (achado da investigação desta
                // sessão, sem relação com o bug de corrida do salvamento).
                key={currentTemplate?.id || 'new'}
                isTemplateBuilder={true}
                visibilityOverride={currentTemplate.visibility}
                onToggleVisibility={toggleTemplateVisibility}
                initialData={templateData}
                onDataChange={handleTemplateDataChange}
                onBack={() => void handleLeaveBuilder()}
              />
            </div>
          </div>
        </div>
      ) : (
        // ================================================================
        // VISUALIZAÇÃO 2: DASHBOARD
        // ================================================================
        <div className="p-6 space-y-8 pb-20">

          <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Briefings</h1>
          <p className="text-gray-500">Gerencie modelos e inicie novos questionários.</p>
        </div>
      </div>

      <section>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
              <Layout size={20} className="text-gray-500" /> Modelos Disponíveis
            </h2>
            {canManageTemplates && hiddenTemplates.length > 0 && (
              <button
                onClick={() => setShowHiddenModal(true)}
                className="text-xs font-semibold text-gray-400 hover:text-primary-600 underline decoration-dotted underline-offset-2 transition-colors"
              >
                Modelos ocultos ({hiddenTemplates.length})
              </button>
            )}
          </div>
          {customTemplatesEnabled ? (
            <button
              onClick={handleCreateNewTemplate}
              className="text-sm font-medium text-primary-600 hover:text-primary-700 hover:bg-primary-50 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1"
            >
              <Plus size={16} /> Novo Modelo
            </button>
          ) : (
            <UpgradeNotice feature="briefing_custom_templates" variant="inline" label="Novo Modelo" />
          )}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div></div>
        ) : visibleTemplates.length === 0 ? (
          // Item 264 (#36): nenhum modelo visível (o escritório ocultou todos ou não criou nenhum)
          <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 p-8 text-center text-sm text-gray-500">
            Nenhum modelo disponível. Crie um em <strong>Novo Modelo</strong>
            {hiddenTemplates.length > 0 && (canManageTemplates ? (
              <>
                {' '}ou restaure em{' '}
                <button
                  onClick={() => setShowHiddenModal(true)}
                  className="font-semibold text-primary-600 underline decoration-dotted underline-offset-2 hover:text-primary-700"
                >
                  Modelos ocultos ({hiddenTemplates.length})
                </button>
              </>
            ) : (
              <> ou peça a um gestor para restaurar os modelos ocultos</>
            ))}
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleTemplates.map(template => (
              <div key={template.id} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col h-full group relative">

                <div className="flex items-start justify-between mb-3">
                  <div className="p-2 bg-gray-100 rounded-lg text-gray-600 group-hover:bg-gray-200 transition-colors">
                    <LayoutTemplate size={24} />
                  </div>
                  {template.is_default && (
                    <span className="text-[10px] uppercase font-bold px-2 py-1 rounded bg-green-100 text-green-700">
                      Padrão
                    </span>
                  )}
                </div>

                <h3 className="font-bold text-gray-900 mb-1">{template.name || 'Sem Título'}</h3>
                <p className="text-sm text-gray-500 mb-6 line-clamp-2 flex-1">
                  {template.description || 'Modelo padrão para coleta de informações.'}
                </p>

                <div className="space-y-3 mt-auto">
                  <button
                    onClick={() => handleOpenNewBriefing(template.id, template.name || 'Modelo')}
                    className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Plus size={16} /> Usar Modelo
                  </button>

                  <div className="flex gap-2">
                    {/* Item 263 (#37, F6) / Item 264: modelo de sistema → "Personalizar" (abre o construtor; a cópia só nasce ao salvar); os demais → "Editar" */}
                    {template.is_system_template ? (
                      customTemplatesEnabled ? (
                      <button
                        onClick={() => handlePersonalizeTemplate(template)}
                        title="Abrir uma cópia deste modelo para o seu escritório (só é criada quando você salvar)"
                        className="flex-1 py-1.5 border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 hover:text-primary-600 transition-colors text-xs font-medium flex items-center justify-center gap-1"
                      >
                        <Copy size={14} /> Personalizar
                      </button>
                      ) : (
                        <UpgradeNotice feature="briefing_custom_templates" variant="chip" label="Personalizar" className="flex-1 justify-center border border-dashed border-gray-200 rounded-lg" />
                      )
                    ) : (
                      <button
                        onClick={() => handleEditTemplate(template)}
                        className="flex-1 py-1.5 border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 hover:text-primary-600 transition-colors text-xs font-medium flex items-center justify-center gap-1"
                      >
                        <Edit2 size={14} /> Editar
                      </button>
                    )}

                    {/* Item 264 (#36): ocultar o modelo de sistema da lista do escritório (owner/admin/manager) */}
                    {template.is_system_template && canManageTemplates && (
                      <button
                        onClick={() => handleHideTemplate(template)}
                        className="px-3 py-1.5 border border-gray-200 text-gray-400 rounded-lg hover:bg-gray-50 hover:text-gray-700 transition-colors"
                        title="Ocultar este modelo da lista do escritório"
                      >
                        <EyeOff size={14} />
                      </button>
                    )}

                    {!template.is_default && !template.is_system_template && (
                      <button
                        onClick={() => handleDeleteTemplate(template.id)}
                        className="px-3 py-1.5 border border-gray-200 text-gray-400 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition-colors"
                        title="Excluir Modelo"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  {/* Item 264 (#36, Q-264.5): perguntas aprendidas do modelo de sistema — só Apagar */}
                  {template.is_system_template && canManageTemplates && (
                    <button
                      onClick={() => handleOpenSystemLearned(template)}
                      className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-primary-600 transition-colors"
                    >
                      <Lightbulb size={13} /> Perguntas aprendidas ({learnedCounts[template.id] || 0})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 bg-gray-50 flex flex-col sm:flex-row gap-4 justify-between items-center">
          <h2 className="font-bold text-gray-800 flex items-center gap-2">
            <FileText size={18} className="text-gray-500" /> Briefings Recentes
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Buscar por cliente ou projeto..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider border-b border-gray-100">
                <th className="px-6 py-4 font-semibold">Projeto / Cliente</th>
                <th className="px-6 py-4 font-semibold">Modelo Utilizado</th>
                <th className="px-6 py-4 font-semibold text-center">Status</th>
                <th className="px-6 py-4 font-semibold">Data Criação</th>
                <th className="px-6 py-4 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredBriefings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-400">
                    Nenhum briefing encontrado.
                  </td>
                </tr>
              ) : (
                filteredBriefings.map(briefing => (
                  <tr key={briefing.id} className="hover:bg-gray-50/50 transition-colors group">
                    <td className="px-6 py-4 cursor-pointer" onClick={() => onViewBriefing && onViewBriefing(briefing.id)}>
                      <div className="flex flex-col group-hover:translate-x-1 transition-transform duration-200">
                        <span className="font-bold text-gray-900 text-sm group-hover:text-primary-600 transition-colors">
                          {projectsMap.get(briefing.project_id) || 'Projeto Desconhecido'}
                        </span>
                        <span className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                          <User size={10} />{clientsMap.get(briefing.project_id) || 'Cliente não identificado'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">{getTemplateDisplayName(briefing)}</td>
                    <td className="px-6 py-4 text-center">
                      <BriefingStatusBadge status={briefing.status} />
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      <div className="flex items-center gap-1.5"><Calendar size={14} />{new Date(briefing.created_at).toLocaleDateString('pt-BR')}</div>
                    </td>
                    <td className="px-6 py-4 text-right relative">
                      {/* Item 300 (R4-33): no toque (sem mouse) as ações ficam sempre visíveis — antes um toque "no vazio"
                          podia acionar um botão invisível */}
                      <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                        <button onClick={() => onViewBriefing && onViewBriefing(briefing.id)} className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg" title="Visualizar"><Eye size={18} /></button>
                        <button onClick={() => onEditBriefing && onEditBriefing(briefing.id)} className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg" title="Editar"><Edit size={18} /></button>
                        <button onClick={() => handleDeleteBriefing(briefing)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Excluir"><Trash2 size={18} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

          <NewBriefingModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            onSuccess={handleCreateSuccess}
            onOpenExisting={(briefingId) => {
              // Item 302 (Parte 1): o projeto já tem briefing — "Abrir" leva à leitura dele
              setIsModalOpen(false);
              if (onViewBriefing) onViewBriefing(briefingId);
            }}
            selectedTemplateId={selectedTemplateForModal?.id || ''}
            templateName={selectedTemplateForModal?.name || ''}
          />
        </div>
      )}

      {/* Causa raiz completa (2ª rodada de investigação desta sessão): antes,
          cada visualização (Editor/Dashboard) tinha sua PRÓPRIA renderização
          condicional de <Notification>, em posições diferentes da árvore
          JSX. Trocar de visualização (isEditingTemplate mudando) fazia o
          React desmontar a subárvore inteira de uma e montar a da outra —
          mesmo com <Notification> presente nas duas, cada troca criava uma
          instância NOVA (remonta, não atualiza), reiniciando o timer interno
          de 5s do zero. Como `notification` (o state) só zera quando o timer
          de UMA instância roda até o fim sem ser interrompido por uma troca
          de visualização, bastava trocar de tela dentro da janela de 5s pra
          o toast "renascer" indefinidamente, mesmo sem nenhum salvamento
          novo — foi exatamente o que aconteceu mesmo depois da 1ª correção
          desta sessão (renderizar nos dois lugares só tornou o sintoma mais
          visível, não resolveu a causa).
          Correção definitiva: <Notification> agora é um ÚNICO elemento,
          irmão comum das duas visualizações, fora do `if`/`else` — só
          monta/desmonta quando `notification` de fato vira null/não-null,
          nunca por causa da troca de tela em si. Combinado com o reset
          explícito em handleEditTemplate/handleCreateNewTemplate (garante
          que abrir o editor nunca herda notification de uma sessão
          anterior, mesmo que o timer dela ainda não tenha completado). */}
      {/* Item 264 (#36): modelos de sistema ocultos pelo escritório */}
      {showHiddenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowHiddenModal(false)}>
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Modelos ocultos</h2>
              <button onClick={() => setShowHiddenModal(false)} className="p-1 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100 transition-colors">
                <X size={20} />
              </button>
            </div>
            {hiddenTemplates.length === 0 ? (
              <p className="py-6 text-center text-sm italic text-gray-400">Nenhum modelo oculto.</p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {hiddenTemplates.map((h) => (
                  <div key={h.template_id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-800" title={h.name}>{h.name}</p>
                      <p className="text-xs text-gray-400">Ocultado em {new Date(h.hidden_at).toLocaleDateString('pt-BR')}</p>
                    </div>
                    <button
                      onClick={() => handleUnhideTemplate(h.template_id)}
                      disabled={restoringId === h.template_id}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-600 transition-colors hover:bg-primary-100 disabled:opacity-50"
                    >
                      {restoringId === h.template_id ? <Loader2 className="animate-spin" size={14} /> : <Eye size={14} />}
                      Restaurar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Item 264 (#36, Q-264.5): perguntas aprendidas de um modelo de sistema — só Apagar */}
      {systemLearned && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setSystemLearned(null)}>
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900">Perguntas aprendidas — {systemLearned.name}</h2>
              <button onClick={() => setSystemLearned(null)} className="p-1 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100 transition-colors">
                <X size={20} />
              </button>
            </div>
            <p className="mb-3 text-xs text-gray-500">
              Sugeridas nos briefings deste modelo no seu escritório. O modelo de sistema não se edita: para fixar perguntas, use "Personalizar".
            </p>
            <div className="max-h-80 overflow-y-auto">
              <LearnedQuestionsPanel
                questions={systemLearned.questions}
                loading={systemLearned.loading}
                onDelete={handleDeleteLearned}
              />
            </div>
          </div>
        </div>
      )}

      {notification && <Notification type={notification.type} message={notification.message} onClose={() => setNotification(null)} />}
    </>
  </>);
};

export default Briefings;