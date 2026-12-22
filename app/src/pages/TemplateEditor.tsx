import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { sessionService } from '../services/sessionService.ts';
import { ArrowLeft, Plus, X, Loader2, Save, ListChecks, Trash2, ChevronLeft, ChevronRight, GripVertical, Eye } from 'lucide-react';
import TemplateTaskModal from '../components/projects/modals/TemplateTaskModal';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { isReservedGeneralTitle, RESERVED_GENERAL_MESSAGE } from '../utils/generalColumn.ts';
import UnsavedChangesModal from '../components/ui/UnsavedChangesModal.tsx';
import { projectTemplateService } from '../services/projectTemplateService';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';

// --- Interfaces ---
export interface TemplateTask {
  id: string;
  content: string;
  order_index: number;
  template_column_id: string;
  checklist_count?: number;
  description?: string;
  estimated_hours?: number;
}

interface ColumnWithTasks {
  id: string;
  title: string;
  order_index: number;
  tasks: TemplateTask[];
}

// Interface auxiliar para a resposta do banco
interface DBColumn {
  id: string;
  title: string;
  order_index: number;
}

// Item 272.32: o que está gravado no banco — base para saber se há alteração não salva
interface SavedStructure {
  name: string;
  description: string;
  cols: { id: string; title: string }[];
}

// Item 272.32: as tarefas de uma etapa no formato da tela (carregamento completo e recarga só das tarefas)
const mapTemplateTasks = (tasksData: any[] | null | undefined, columnId: string): TemplateTask[] =>
  (tasksData || [])
    .filter((t: any) => t.template_column_id === columnId)
    .map((t: any) => ({
      id: t.id,
      content: t.content,
      order_index: t.order_index,
      template_column_id: t.template_column_id,
      checklist_count: t.project_template_task_checklists?.[0]?.count || 0,
      description: t.description,
      estimated_hours: t.estimated_hours
    }));

const TemplateEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // --- Estados ---
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  // Item 300 (R4-22): modelo do sistema abre SÓ PARA LEITURA ("Visualizar") — antes abria o editor completo: o Salvar era
  // recusado, mas "Nova Etapa" e "Adicionar Tarefa" gravavam uma etapa do escritório pendurada no modelo do sistema
  const [isSystemTemplate, setIsSystemTemplate] = useState(false);
  const [columns, setColumns] = useState<ColumnWithTasks[]>([]);

  const [loading, setLoading] = useState(true);
  // Item 284 (acerto 3b): sem o modelo lido de verdade, nada de editor — antes abria vazio (salvar gravava a descrição em
  // branco) e, se só as tarefas falhavam, as etapas apareciam vazias e dava para apagar uma achando que não tinha nada
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  // Item 272.32: estrutura gravada e o destino pendente quando a pessoa tenta sair com alterações não salvas
  const [saved, setSaved] = useState<SavedStructure>({ name: '', description: '', cols: [] });
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  // Item 274.10: avisos pela janela do sistema
  const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
  // Item 272.31: nenhuma etapa do modelo pode se chamar "Geral" (nome reservado da fase Geral do projeto)
  const hasReservedTitle = columns.some(c => isReservedGeneralTitle(c.title));

  // Controle do Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TemplateTask | undefined>(undefined);
  const [selectedColumnId, setSelectedColumnId] = useState<string>('');

  useEffect(() => {
    loadTemplate();
  }, [id]);

  const loadTemplate = async () => {
    if (!id) return;
    setLoading(true);

    try {
      // 1. Carregar Dados do Template
      const editorRes = await projectTemplateService.getEditorData(id);
      if (!editorRes.success || !editorRes.data) throw new Error(editorRes.error || 'Erro ao carregar o modelo');
      const templateData = editorRes.data.template;
      const columnsData = editorRes.data.columns;
      const tasksData = editorRes.data.tasks;
      if (templateData) {
        setName(templateData.name);
        setDescription(templateData.description || '');
        setIsSystemTemplate(!!templateData.is_system);
      }


      // 3. Carregar Tarefas + Contagem de Checklists
      let formattedColumns: ColumnWithTasks[] = [];

      if (columnsData && columnsData.length > 0) {
        // CORREÇÃO: Tipagem explícita para 'col' usando a interface DBColumn
        formattedColumns = columnsData.map((col: DBColumn) => ({
          id: col.id,
          title: col.title,
          order_index: col.order_index,
          tasks: mapTemplateTasks(tasksData, col.id)
        }));
      }

      setColumns(formattedColumns);
      setLoadFailed(false);
      // Item 272.32: o que está gravado
      setSaved({
        name: templateData?.name || '',
        description: templateData?.description || '',
        cols: formattedColumns.map(c => ({ id: c.id, title: c.title }))
      });

    } catch (error) {
      console.error('Error loading template:', error);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  // --- Manipulação de Colunas ---

  const handleAddColumn = () => {
    setColumns([...columns, {
      id: `temp-${Date.now()}`, // ID temporário visual
      title: 'Nova Etapa',
      order_index: columns.length,
      tasks: []
    }]);
  };

  const handleRemoveColumn = async (index: number) => {
    const colToDelete = columns[index];

    // Se for temporária, só remove da tela
    if (colToDelete.id.startsWith('temp-')) {
      setColumns(columns.filter((_, i) => i !== index));
      return;
    }

    // Se for real, apaga do banco — Item 300 (R4-22): a janela diz o nome da etapa e quantas tarefas saem (vermelha)
    const n = colToDelete.tasks.length;
    if (await systemConfirm(
      `Excluir a etapa "${colToDelete.title || 'sem nome'}" deste modelo?${n > 0 ? ` ${n === 1 ? 'A tarefa dela sai' : `As ${n} tarefas dela saem`} junto (só do modelo; os projetos já criados não mudam).` : ''}`,
      { title: 'Excluir etapa', confirmLabel: 'Excluir', danger: true }
    )) {
      try {
        const { error } = await projectTemplateService.deleteColumnRaw(colToDelete.id);
        if (error) throw error;
        setColumns(columns.filter((_, i) => i !== index));
        setSaved(prev => ({ ...prev, cols: prev.cols.filter(c => c.id !== colToDelete.id) })); // Item 272.32: já saiu do banco
      } catch (error: any) {
        await systemAlert("Erro ao excluir coluna: " + error.message);
      }
    }
  };

  // Funções de Mover Coluna (Esquerda/Direita)
  const handleMoveColumn = (index: number, direction: 'left' | 'right') => {
    if (direction === 'left' && index === 0) return;
    if (direction === 'right' && index === columns.length - 1) return;

    const newColumns = [...columns];
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    // Troca de posição
    [newColumns[index], newColumns[targetIndex]] = [newColumns[targetIndex], newColumns[index]];
    setColumns(newColumns);
  };

  const handleUpdateColumnName = (index: number, newName: string) => {
    const newCols = [...columns];
    newCols[index].title = newName;
    setColumns(newCols);
  };

  // Item 272.32: grava só esta etapa nova (para receber uma tarefa) e devolve o id real; as outras alterações continuam
  // na tela, sem salvar. A tarefa nunca fica solta: a etapa entra no banco antes dela.
  const persistTempColumn = async (columnId: string): Promise<string | null> => {
    const colData = columns.find(c => c.id === columnId);
    if (!colData) return null;
    if (isReservedGeneralTitle(colData.title)) {
      await systemAlert(RESERVED_GENERAL_MESSAGE); // Item 272.31
      return null;
    }
    try {
      setSaving(true);
      const userId = await sessionService.getUserId();
      if (!userId) throw new Error('Usuário não logado');

      // 1. Busca Office ID
      const officeId = await sessionService.getOfficeId(userId);
      if (!officeId) throw new Error('Usuário sem escritório');

      // order_index correto: não confiar no índice do array em memória — duas colunas temp-* criadas em seguida (nenhuma ainda
      // persistida) podem colidir. Pega o maior order_index já gravado para este modelo e soma 1 (no modo API o servidor põe no fim).
      const nextOrderIndex = await projectTemplateService.getNextColumnOrder(id as string);

      // Insere APENAS essa coluna no banco COM OFFICE_ID
      const { data: newCol, error } = await projectTemplateService.insertColumnRaw({
          template_id: id,
          title: colData.title,
          order_index: nextOrderIndex,
          user_id: userId,
          office_id: officeId // ✅ CORREÇÃO: Vincula ao escritório
        });

      if (error) throw error;

      // Atualiza o estado local com o ID REAL que veio do banco (sem mexer no resto da tela)
      setColumns(prev => prev.map(c => (c.id === columnId ? { ...c, id: newCol.id } : c)));
      // a etapa entrou no banco no fim da lista, com este nome
      setSaved(prev => ({ ...prev, cols: [...prev.cols, { id: newCol.id, title: colData.title }] }));
      return newCol.id as string;
    } catch (error: any) {
      console.error(error);
      await systemAlert("Erro ao preparar a coluna: " + error.message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  // --- Tarefas (Integração Híbrida / Auto-Save) ---

  const handleOpenAddTask = async (columnId: string) => {
    // FLUIDEZ: Se a coluna é nova (temp), salvamos ela AGORA para poder criar a tarefa
    let realColumnId = columnId;
    if (columnId.startsWith('temp-')) {
      const persisted = await persistTempColumn(columnId);
      if (!persisted) return;
      realColumnId = persisted;
    }
    setSelectedColumnId(realColumnId);
    setSelectedTask(undefined);
    setTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: TemplateTask) => {
    setSelectedColumnId(task.template_column_id);
    setSelectedTask(task);
    setTaskModalOpen(true);
  };

  // Item 272.32: depois de criar, editar ou apagar uma tarefa, recarrega só as tarefas — antes recarregava tudo do banco
  // e as etapas novas, os nomes, a ordem e o nome/descrição ainda não salvos sumiam
  const reloadTasks = async () => {
    if (!id) return;
    const editorRes = await projectTemplateService.getEditorData(id, { tasksOnly: true });
    if (!editorRes.success || !editorRes.data) {
      console.error('Erro ao recarregar as tarefas do template:', editorRes.error);
      return;
    }
    if (editorRes.data.columns.length === 0) return;
    const tasksData = editorRes.data.tasks;
    setColumns(prev => prev.map(col => (col.id.startsWith('temp-') ? col : { ...col, tasks: mapTemplateTasks(tasksData, col.id) })));
  };

  const handleTaskSaved = () => {
    void reloadTasks(); // Item 272.32: só as tarefas
  };

  const handleDeleteTask = async (e: React.MouseEvent, taskId: string) => {
    e.stopPropagation();
    if (!await systemConfirm("Tem certeza que deseja excluir esta tarefa?")) return;

    try {
      const { error } = await projectTemplateService.deleteTemplateTaskRaw(taskId);

      if (error) throw error;
      void reloadTasks(); // Item 272.32: só as tarefas
    } catch (error: any) {
      await systemAlert('Erro ao excluir: ' + error.message);
    }
  };

  // --- Drag & Drop de Tarefas do Template ---

  const handleTemplateDragEnd = async (result: DropResult) => {
    const { destination, source } = result;
    if (!destination || isSystemTemplate) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    // --- Caso 1: reordenação dentro da mesma coluna (lógica original, inalterada) ---
    if (source.droppableId === destination.droppableId) {
      const colIndex = columns.findIndex(c => c.id === destination.droppableId);
      if (colIndex === -1) return;

      const colTasks = [...columns[colIndex].tasks];
      const [moved] = colTasks.splice(source.index, 1);
      if (!moved) return; // Guarda: nunca gravar item incompleto no estado
      colTasks.splice(destination.index, 0, moved);

      // Reatribui order_index sequencial
      const reindexed = colTasks.map((t, idx) => ({ ...t, order_index: idx }));

      // Atualiza estado local imediatamente (otimista)
      const newColumns = [...columns];
      newColumns[colIndex] = { ...newColumns[colIndex], tasks: reindexed };
      setColumns(newColumns);

      // Persiste order_index de cada tarefa afetada
      try {
        await Promise.all(
          reindexed.map(t =>
            projectTemplateService.updateTemplateTaskRaw(t.id, { order_index: t.order_index })
          )
        );
      } catch (err) {
        console.error('Erro ao persistir reordenação de tarefas do template:', err);
      }
      return;
    }

    // --- Caso 2: drag entre colunas diferentes ---
    const sourceColIndex = columns.findIndex(c => c.id === source.droppableId);
    const destColIndex = columns.findIndex(c => c.id === destination.droppableId);
    if (sourceColIndex === -1 || destColIndex === -1) return;

    const sourceTasks = [...columns[sourceColIndex].tasks];
    const [moved] = sourceTasks.splice(source.index, 1);
    if (!moved) return; // Guarda: card de origem não encontrado, não altera estado

    // Item 272.32: etapa nova (ainda não salva) recebendo a tarefa — grava a etapa antes (antes o banco recusava o id
    // provisório e a tarefa voltava para a etapa de origem)
    let destColumnId = columns[destColIndex].id;
    if (destColumnId.startsWith('temp-')) {
      const persisted = await persistTempColumn(destColumnId);
      if (!persisted) return;
      destColumnId = persisted;
    }

    const destTasks = [...columns[destColIndex].tasks];
    const movedWithNewColumn = { ...moved, template_column_id: destColumnId };
    destTasks.splice(destination.index, 0, movedWithNewColumn);

    // Reatribui order_index sequencial em ambas as colunas afetadas
    const reindexedSource = sourceTasks.map((t, idx) => ({ ...t, order_index: idx }));
    const reindexedDest = destTasks.map((t, idx) => ({ ...t, order_index: idx }));

    // Atualiza estado local imediatamente (otimista)
    const newColumns = [...columns];
    newColumns[sourceColIndex] = { ...newColumns[sourceColIndex], tasks: reindexedSource };
    newColumns[destColIndex] = { ...newColumns[destColIndex], id: destColumnId, tasks: reindexedDest };
    setColumns(newColumns);

    // Persiste: order_index de todas as tarefas afetadas em ambas as colunas,
    // incluindo o novo template_column_id do card movido
    try {
      await Promise.all([
        ...reindexedSource.map(t =>
          projectTemplateService.updateTemplateTaskRaw(t.id, { order_index: t.order_index })
        ),
        ...reindexedDest.map(t =>
          projectTemplateService.updateTemplateTaskRaw(t.id, {
              order_index: t.order_index,
              template_column_id: t.template_column_id
            })
        )
      ]);
    } catch (err) {
      console.error('Erro ao persistir movimentação de tarefa entre colunas do template:', err);
    }
  };

  // --- Salvar Estrutura (CORREÇÃO DA LÓGICA DE ID NULL + MULTI-TENANT) ---
  // Item 272.32: devolve se gravou (o "Salvar e sair" só sai se gravou)
  const handleSaveStructure = async (): Promise<boolean> => {
    if (loadFailed) return false;
    if (!id || !name.trim() || columns.length === 0) {
      await systemAlert('Preencha o nome e mantenha pelo menos uma coluna.');
      return false;
    }
    // Item 272.31: o banco recusaria (H3) e o projeto ignoraria a fase — não salva
    if (columns.some(c => isReservedGeneralTitle(c.title))) {
      await systemAlert(RESERVED_GENERAL_MESSAGE);
      return false;
    }
    setSaving(true);

    try {
      const userId = await sessionService.getUserId();
      if (!userId) throw new Error('Usuário não logado');

      // 1. Busca Office ID
      const officeId = await sessionService.getOfficeId(userId);
      if (!officeId) throw new Error('Usuário sem escritório');

      // 2. Atualiza Metadados — Item 274.10: pelo serviço, lendo o resultado; recusa → para aqui, nada é dito como salvo
      const infoRes = await projectTemplateService.updateTemplateInfo(id, { name, description });
      if (!infoRes.success) throw new Error(infoRes.error || 'Não foi possível salvar o nome e a descrição do modelo.');

      // 3. SEPARAÇÃO DE OPERAÇÕES (O Segredo para não dar erro)

      // Prepara os dados brutos com o índice correto e OFFICE_ID
      const columnsPayload = columns.map((col, index) => ({
        id: col.id, // Mantém o ID original (temp ou real)
        template_id: id,
        title: col.title,
        order_index: index, // Salva a nova ordem visual
        user_id: userId,
        office_id: officeId // ✅ CORREÇÃO: Garante multi-tenancy em updates e inserts
      }));

      // Grupo A: Colunas que já existem (têm ID real) -> UPDATE
      const toUpdate = columnsPayload.filter(c => !c.id.startsWith('temp-'));

      // Grupo B: Colunas novas (têm ID temp) -> INSERT (sem enviar o ID)
      const toInsert = columnsPayload.filter(c => c.id.startsWith('temp-')).map(c => {
        const { id, ...rest } = c; // Remove a propriedade ID completamente
        return rest;
      });

      // Executa UPDATE em lote (Upsert é melhor aqui)
      if (toUpdate.length > 0) {
        const { error: updateError } = await projectTemplateService.upsertColumnsRaw(toUpdate);
        if (updateError) throw updateError;
      }

      // Executa INSERT em lote
      if (toInsert.length > 0) {
        const { error: insertError } = await projectTemplateService.insertColumnsRaw(toInsert);
        if (insertError) throw insertError;
      }

      loadTemplate(); // Recarrega tudo limpo do banco
      return true;

    } catch (error: any) {
      console.error('Error saving:', error);
      await systemAlert('Não foi possível salvar o modelo: ' + (error?.message || 'erro inesperado')); // Item 274.10
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Item 272.32: há alteração ainda não salva — etapas novas, nomes ou ordem das etapas, nome ou descrição do modelo?
  // (as tarefas e o apagar uma etapa já gravada vão para o banco na hora)
  const isDirty = useMemo(() => {
    if (loading) return false;
    if (name !== saved.name || description !== saved.description) return true;
    if (columns.length !== saved.cols.length) return true;
    return columns.some((c, i) => c.id !== saved.cols[i].id || c.title !== saved.cols[i].title);
  }, [loading, name, description, columns, saved]);

  // Item 272.32: sair com alteração não salva pergunta antes — Voltar, menu lateral e qualquer link interno abrem a
  // janela do sistema; fechar ou recarregar a aba mostra o aviso do próprio navegador (o texto é dele)
  useEffect(() => {
    if (!isDirty) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const to = url.pathname + url.search + url.hash;
      if (to === window.location.pathname + window.location.search + window.location.hash) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTarget(to);
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [isDirty]);

  const requestLeave = (to: string) => {
    if (isDirty) setLeaveTarget(to);
    else navigate(to);
  };

  const handleLeaveSave = async () => {
    const to = leaveTarget;
    const ok = await handleSaveStructure();
    if (!ok) return; // não gravou (o aviso já apareceu): continua na tela, com a janela aberta
    setLeaveTarget(null);
    if (to) navigate(to);
  };

  const handleLeaveDiscard = () => {
    const to = leaveTarget;
    setLeaveTarget(null);
    if (to) navigate(to);
  };

  if (loading) return <div className="flex justify-center items-center h-screen"><Loader2 className="animate-spin text-primary-600" /></div>;

  if (loadFailed) {
    return (
      <div className="p-3 md:p-6 space-y-4">
        <button onClick={() => navigate('/projects/templates')} className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 transition-colors">
          <ArrowLeft size={20} /> <span className="font-medium">Voltar</span>
        </button>
        <LoadErrorBanner what="o modelo" onRetry={loadTemplate} />
      </div>
    );
  }

  return (
    // Item 284.7: no celular a tela cabe na área visível (h-screen somava o cabeçalho e a barra de baixo: a página rolava
    // à toa e o "Salvar" saía da tela); no computador continua h-screen
    <div className="h-full md:h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-3 md:px-6 py-3 md:py-4">
        {/* Item 283.11: no celular o "Salvar Template" fica só com o ícone (encostava na borda) */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center space-x-3 md:space-x-4 min-w-0">
            <button onClick={() => requestLeave('/projects/templates')} className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 transition-colors">
              <ArrowLeft size={20} /> <span className="font-medium">Voltar</span>
            </button>
            <div className="h-6 w-px bg-gray-300" />
            <h1 className="text-xl font-bold text-gray-900">{isSystemTemplate ? 'Modelo do sistema' : 'Editor de Template'}</h1>
          </div>
          {isSystemTemplate ? (
            <span className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-500 bg-gray-100 rounded-lg shrink-0"><Eye size={16} /> Só leitura</span>
          ) : (
          <button
            onClick={handleSaveStructure}
            disabled={saving || hasReservedTitle}
            title={hasReservedTitle ? RESERVED_GENERAL_MESSAGE : 'Salvar Template'}
            className="flex items-center space-x-2 px-3 md:px-6 py-2.5 bg-primary-600 text-white font-bold rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors shadow-sm shrink-0"
          >
            {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
            <span className="hidden sm:inline">{saving ? 'Salvando...' : 'Salvar Template'}</span>
          </button>
          )}
        </div>
        {isSystemTemplate && (
          <p className="mb-3 rounded-lg border border-primary-100 bg-primary-50 px-3 py-2 text-sm text-primary-800">
            Modelo do sistema: só para ver. Para mudar etapas ou tarefas, use "Duplicar" na lista de Processos e Templates e edite a cópia.
          </p>
        )}
        {/* Item 307: os fundos de "só leitura" (nome do modelo) e de edição (nome da etapa) vêm dos tokens do tema —
            no claro, os mesmos de antes (gray-50 e branco); no escuro, a cor da página e a do cartão */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            readOnly={isSystemTemplate}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 w-full outline-none read-only:bg-[rgb(var(--app-bg))]"
            placeholder="Nome do Template"
          />
          <input
            value={description}
            readOnly={isSystemTemplate}
            onChange={e => setDescription(e.target.value)}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 w-full outline-none"
            placeholder="Descrição curta"
          />
        </div>
      </div>

      {/* Board Area */}
      {/* Item 284.7: no celular uma etapa por vez, na largura da tela, com encaixe (como o Escritório e Minhas Tarefas) */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-3 md:p-6 bg-gray-100 snap-x snap-mandatory md:snap-none">
        <DragDropContext onDragEnd={handleTemplateDragEnd}>
          <div className="flex space-x-3 md:space-x-4 h-full items-start">

            {/* Colunas */}
            {columns.map((column, colIndex) => (
              <div key={column.id || colIndex} className="flex-shrink-0 w-full max-w-[20rem] md:w-80 md:max-w-none snap-center bg-gray-200 rounded-lg flex flex-col max-h-full shadow-sm border border-gray-300">

                {/* Column Header */}
                <div className="p-2 border-b border-gray-300 bg-gray-50 rounded-t-lg">
                  {/* Controles de Movimento — Item 300: não aparecem no modelo do sistema */}
                  {!isSystemTemplate && (
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex space-x-1">
                      <button
                        onClick={() => handleMoveColumn(colIndex, 'left')}
                        disabled={colIndex === 0}
                        className="p-2 md:p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30 hover:bg-gray-200 rounded transition-colors"
                        title="Mover para esquerda"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        onClick={() => handleMoveColumn(colIndex, 'right')}
                        disabled={colIndex === columns.length - 1}
                        className="p-2 md:p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30 hover:bg-gray-200 rounded transition-colors"
                        title="Mover para direita"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                    <button
                      onClick={() => handleRemoveColumn(colIndex)}
                      className="text-gray-400 hover:text-red-500 p-1 rounded hover:bg-red-50 transition-colors"
                      title={`Excluir a etapa "${column.title || 'sem nome'}"`}
                      aria-label={`Excluir a etapa ${column.title || 'sem nome'}`}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  )}

                  {/* Título da Coluna */}
                  <input
                    value={column.title}
                    readOnly={isSystemTemplate}
                    onChange={(e) => handleUpdateColumnName(colIndex, e.target.value)}
                    className={`bg-transparent font-bold text-gray-800 outline-none w-full focus:bg-[rgb(var(--surface))] focus:px-1 rounded px-1 cursor-pointer hover:bg-black/5 ${isReservedGeneralTitle(column.title) ? 'ring-1 ring-red-400' : ''}`}
                  />
                  {/* Item 272.31: nome reservado */}
                  {isReservedGeneralTitle(column.title) && (
                    <p className="mt-1 px-1 text-xs text-red-600">{RESERVED_GENERAL_MESSAGE}</p>
                  )}
                </div>

                {/* Lista de Tarefas com DnD */}
                <Droppable droppableId={column.id}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`flex-1 p-2 overflow-y-auto space-y-2 min-h-[100px] scrollbar-thin scrollbar-thumb-gray-400 transition-colors ${
                        snapshot.isDraggingOver ? 'bg-primary-50/40' : ''
                      }`}
                    >
                      {column.tasks.length === 0 && !snapshot.isDraggingOver && (
                        <div className="text-center py-8 text-gray-400 text-xs italic">
                          Sem tarefas
                        </div>
                      )}

                      {column.tasks.map((task, taskIdx) => (
                        <Draggable key={task.id} draggableId={task.id} index={taskIdx} isDragDisabled={isSystemTemplate}>
                          {(dragProvided, dragSnapshot) => (
                            <div
                              ref={dragProvided.innerRef}
                              {...dragProvided.draggableProps}
                              className={`bg-white p-3 rounded shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer relative group ${
                                dragSnapshot.isDragging ? 'shadow-lg ring-2 ring-primary-400 opacity-95' : ''
                              }`}
                              onClick={() => { if (!isSystemTemplate) handleOpenEditTask(task); }}
                            >
                              <div className="flex justify-between items-start">
                                {/* Handle de Drag */}
                                <div
                                  {...dragProvided.dragHandleProps}
                                  className="mr-2 text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing mt-0.5 flex-shrink-0"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <GripVertical size={14} />
                                </div>

                                <div className="text-sm text-gray-700 font-medium mb-2 flex-1 pr-6">
                                  {task.content}
                                </div>
                                {!isSystemTemplate && (
                                <button
                                  onClick={(e) => handleDeleteTask(e, task.id)}
                                  className="absolute top-2 right-2 text-gray-300 hover:text-red-500 md:opacity-0 md:group-hover:opacity-100 transition-opacity p-1"
                                  title="Excluir Tarefa"
                                >
                                  <Trash2 size={14} />
                                </button>
                                )}
                              </div>

                              {/* Badge de Checklist */}
                              {task.checklist_count !== undefined && task.checklist_count > 0 && (
                                <div className="flex items-center gap-1 text-xs text-gray-500 mt-1 bg-gray-50 w-fit px-2 py-0.5 rounded border border-gray-100">
                                  <ListChecks size={12} />
                                  <span>{task.checklist_count} {task.checklist_count === 1 ? 'item' : 'itens'}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>

                {/* Botão Adicionar Tarefa — Item 300: não no modelo do sistema */}
                {!isSystemTemplate && (
                <button
                  onClick={() => handleOpenAddTask(column.id)}
                  className="p-3 text-gray-500 hover:bg-gray-300 hover:text-gray-800 text-sm font-medium flex items-center justify-center gap-2 transition-colors rounded-b-lg border-t border-gray-300"
                >
                  <Plus size={16} /> Adicionar Tarefa
                </button>
                )}
              </div>
            ))}

            {/* Botão Nova Coluna — Item 300: não no modelo do sistema */}
            {!isSystemTemplate && (
            <button
              onClick={handleAddColumn}
              className="flex-shrink-0 w-full max-w-[20rem] md:w-80 md:max-w-none snap-center h-16 bg-white/50 hover:bg-white border-2 border-dashed border-gray-300 hover:border-primary-400 rounded-lg flex items-center justify-center gap-2 text-gray-500 hover:text-primary-600 transition-all"
            >
              <Plus size={20} /> Nova Etapa
            </button>
            )}

          </div>
        </DragDropContext>
      </div>

      {systemDialog}
      {/* Item 272.32: sair com alteração não salva */}
      {leaveTarget && (
        <UnsavedChangesModal
          saving={saving}
          onSave={() => { void handleLeaveSave(); }}
          onDiscard={handleLeaveDiscard}
          onStay={() => setLeaveTarget(null)}
        />
      )}

      {/* MODAL DE TAREFA (Conectado ao Banco) */}
      {taskModalOpen && (
        <TemplateTaskModal
          isOpen={taskModalOpen}
          onClose={() => setTaskModalOpen(false)}
          task={selectedTask}
          columnId={selectedColumnId}
          onSave={handleTaskSaved}
        />
      )}
    </div>
  );
};

export default TemplateEditor;