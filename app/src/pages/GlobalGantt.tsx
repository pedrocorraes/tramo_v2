import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { pluralize } from '../utils/plural.ts';
import { Loader2, Calendar, LayoutList, FolderOpen, MousePointerClick, Eye } from 'lucide-react';
import { projectTaskService, ProjectTask } from '../services/projectTaskService';
import { globalGanttService, GanttProject } from '../services/globalGanttService.ts';
import { scheduleService } from '../services/scheduleService.ts';
import TaskDetailsModal from '../components/projects/modals/TaskDetailsModal';
import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import ScheduleTimeline, { ScheduleLegend, ScheduleDateNav } from '../components/schedule/ScheduleTimeline.tsx';
import { buildRealizedByTask } from '../utils/realizedSegments.ts';
import { useViewMemory } from '../hooks/useViewMemory.ts';
import { buildTaskRow, rowStart, stepScheduleDate, type ScheduleRow, type ScheduleView } from '../utils/scheduleRows.ts';

// Item 300 (R4-20) — Cronograma Geral SÓ LEITURA (decisão do Pedro): o clique numa tarefa abre a janela dela, que é onde
// se edita. Só os projetos ativos (sem propostas, perdidos e arquivados) e só o período em volta da data vista.
// Item 301 (parte 4) — a linha do tempo própria (components/schedule/ScheduleTimeline): em cada tarefa o PLANEJADO (barra
// clara) e o REALIZADO pelas horas lançadas (barra cheia, em pedaços); os nomes não cortam na borda do período e a barra
// que começa antes dele entra pela borda. As horas são lidas só do período visível, em páginas de 1.000.

/** O período lido em volta da data vista, pela escala (o que cabe na tela e um pouco mais para os lados) */
const periodFor = (view: ScheduleView, anchor: Date): { from: Date; to: Date } => {
  const from = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const to = new Date(from);
  if (view === 'day') { from.setMonth(from.getMonth() - 1); to.setMonth(to.getMonth() + 2); }
  else if (view === 'week') { from.setMonth(from.getMonth() - 2); to.setMonth(to.getMonth() + 4); }
  else { from.setMonth(from.getMonth() - 6); to.setMonth(to.getMonth() + 12); }
  if (view === 'month') { from.setDate(1); to.setDate(1); }
  return { from, to };
};

const GlobalGantt: React.FC = () => {
  const [rows, setRows] = useState<ScheduleRow[]>([]);
  const [rawTasks, setRawTasks] = useState<Map<string, ProjectTask>>(new Map());
  const [activeProjects, setActiveProjects] = useState<GanttProject[]>([]);
  // Item 304: voltando de um projeto aberto pela janela da tarefa, o Cronograma Geral abre como estava
  const [view, setView] = useViewMemory<ScheduleView>('cronograma:visao', 'month');
  // Item 271.13 (Item 268): "◀ Hoje ▶" — a data vista
  const [viewDate, setViewDate] = useViewMemory<Date>('cronograma:data', () => new Date());
  const [scrollDate, setScrollDate] = useState<Date | null>(null);
  const loadCountRef = useRef(0);
  const stepViewDate = (direction: -1 | 1) => setViewDate(prev => stepScheduleDate(prev, view, direction));
  const [firstLoad, setFirstLoad] = useState(true);
  const [loadingPeriod, setLoadingPeriod] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useViewMemory<Set<string>>('cronograma:recolhidos', () => new Set());
  const [showOnlyProjects, setShowOnlyProjects] = useViewMemory('cronograma:soProjetos', false);
  const period = useMemo(() => periodFor(view, viewDate), [view, viewDate]);

  // Controle do Modal
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoadingPeriod(true);
    try {
      const projRes = await globalGanttService.getActiveProjects();
      if (!projRes.success) throw new Error(projRes.error);
      const projects = projRes.data;
      setActiveProjects(projects);
      const activeIds = new Set(projects.map(p => p.id));

      const { from, to } = period;
      const [taskRes, logRes] = await Promise.all([
        globalGanttService.getTasksInPeriod(projects.map(p => p.id), from.toISOString(), to.toISOString()),
        scheduleService.getOfficeLogsInPeriod(from.toISOString(), to.toISOString()),
      ]);
      if (!taskRes.success) throw new Error(taskRes.error);
      if (!logRes.success) throw new Error(logRes.error);
      const byId = new Map(taskRes.data.map(t => [t.id, t] as const));
      // Item 301 (parte 4b): tarefa com horas no período e agendamento fora dele também aparece (o realizado é o que houve)
      const faltam = Array.from(new Set(logRes.data.map(l => l.task_id).filter((id): id is string => !!id && !byId.has(id))));
      if (faltam.length) {
        const extra = await globalGanttService.getTasksByIds(faltam);
        if (!extra.success) throw new Error(extra.error);
        extra.data.filter(t => t.project_id && activeIds.has(t.project_id)).forEach(t => byId.set(t.id, t));
      }
      setRawTasks(byId);
      const realized = buildRealizedByTask(logRes.data);

      const next: ScheduleRow[] = [];
      projects.forEach(proj => {
        const taskRows = Array.from(byId.values())
          .filter(t => t.project_id === proj.id)
          .map(t => buildTaskRow(t, realized.get(t.id)))
          .sort((a, b) => rowStart(a) - rowStart(b));
        // Item 300: projeto sem tarefa no período não ocupa linha (o total de ativos fica no título)
        if (taskRows.length === 0) return;
        next.push({ kind: 'project', id: proj.id, name: proj.nome_project, progress: proj.progress ?? null });
        next.push(...taskRows);
      });
      setRows(next);
      setLoadError(null);
      // depois de trocar o período, rola de novo até a data vista
      loadCountRef.current += 1;
      setScrollDate(new Date(viewDate.getTime() + (loadCountRef.current % 2)));
    } catch (err: any) {
      console.error('❌ Cronograma Geral:', err);
      setLoadError('o cronograma');
    } finally {
      setLoadingPeriod(false);
      setFirstLoad(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleTaskClick = (taskId: string) => {
    const originalTask = rawTasks.get(taskId);
    if (originalTask) {
      setSelectedTask(originalTask);
      setIsModalOpen(true);
    }
  };

  const handleModalUpdate = async (taskId: string, updates: any) => {
    const result = await projectTaskService.updateTask(taskId, updates);
    loadData();
    return result; // Item 274.4: a janela avisa se o banco recusou
  };

  const handleModalDelete = async (taskId: string) => {
    // Item 274.4: só fecha e recarrega se apagou
    const result = await projectTaskService.deleteTask(taskId);
    if (result.success) {
      setIsModalOpen(false);
      loadData();
    }
    return result;
  };

  const handleModalSave = () => {
    loadData();
    setIsModalOpen(false);
  };

  const projectIds = useMemo(() => rows.filter(r => r.kind === 'project').map(r => r.id), [rows]);
  const toggleProject = (id: string) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleMacroView = () => {
    const newState = !showOnlyProjects;
    setShowOnlyProjects(newState);
    setCollapsed(newState ? new Set(projectIds) : new Set());
  };

  if (firstLoad) return <div className="flex items-center justify-center h-full"><Loader2 className="w-8 h-8 animate-spin text-primary-600" /></div>;

  const projectRows = projectIds.length;
  const scaleButton = (v: ScheduleView, label: string) => (
    <button onClick={() => setView(v)} className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${view === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>{label}</button>
  );

  return (
    <div className="p-3 md:p-6 h-full flex flex-col space-y-4 md:space-y-6">
      {loadError && <LoadErrorBanner what={loadError} onRetry={loadData} />}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2"><LayoutList className="text-primary-600" /> Cronograma de Portfólio</h1>
          <p className="text-gray-500">
            Visão macro de {pluralize(activeProjects.length, 'projeto ativo', 'projetos ativos')}
            {projectRows < activeProjects.length && ` · ${projectRows} com tarefas neste período`}
          </p>
        </div>
        {/* Item 283.11: no celular a barra quebra linha (antes a página rolava de lado) */}
        <div className="flex flex-wrap md:flex-nowrap justify-center items-center gap-2 md:gap-3 max-w-full bg-white p-1.5 rounded-xl border border-gray-200 shadow-sm">
          <div className="hidden lg:flex items-center gap-1 whitespace-nowrap text-[10px] text-gray-400 bg-gray-50 px-2 py-1 rounded border border-gray-100 mr-2" title="O Cronograma Geral é só para ver; as datas mudam na janela da tarefa.">
            <Eye size={12} /> <span>Só leitura</span>
            <MousePointerClick size={12} className="ml-1" /> <span>Clique numa tarefa para abrir</span>
          </div>
          <button onClick={toggleMacroView} className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${showOnlyProjects ? 'bg-primary-50 text-primary-700' : 'text-gray-600 hover:bg-gray-50'}`}>
            <FolderOpen size={16} /> {showOnlyProjects ? 'Expandir' : 'Recolher'}
          </button>
          <div className="h-6 w-px bg-gray-200 mx-1"></div>

          {/* Item 271.13 (Item 268): navegação pela data — um passo por escala (Dia 7 d, Semana 4 sem, Mês 3 meses) */}
          <ScheduleDateNav onStep={stepViewDate} onToday={() => setViewDate(new Date())} />
          <div className="flex bg-gray-100 p-1 rounded-lg">
            {scaleButton('day', 'Dia')}
            {scaleButton('week', 'Semana')}
            {scaleButton('month', 'Mês')}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-[320px] bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col relative">
        {loadingPeriod && (
          <div className="absolute top-2 right-3 z-40 flex items-center gap-1.5 text-xs text-gray-500 bg-white/90 px-2 py-1 rounded-md border border-gray-200">
            <Loader2 size={12} className="animate-spin" /> Carregando o período…
          </div>
        )}
        {rows.length > 0 ? (
          <ScheduleTimeline
            className="absolute inset-0"
            rows={rows}
            view={view}
            from={period.from}
            to={period.to}
            collapsed={collapsed}
            onToggleProject={toggleProject}
            onTaskClick={handleTaskClick}
            listTitle="Projeto / Tarefa"
            scrollToDate={scrollDate}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-96 text-gray-400">
            <Calendar size={48} className="mb-4 opacity-20" />
            <p>{activeProjects.length === 0 ? 'Nenhum projeto ativo.' : 'Nenhuma tarefa neste período — use ◀ ▶ para ver outro.'}</p>
          </div>
        )}
      </div>

      <div className="pb-4 border-t border-gray-100 pt-4">
        <ScheduleLegend />
      </div>

      {selectedTask && (
        <TaskDetailsModal
          isOpen={isModalOpen}
          task={selectedTask}
          onClose={() => { setIsModalOpen(false); setSelectedTask(null); }}
          onUpdate={handleModalUpdate}
          onDelete={handleModalDelete}
          onSave={handleModalSave}
        />
      )}
    </div>
  );
};

export default GlobalGantt;
