import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { format } from 'date-fns';
import { formatHoursShort } from '../../utils/estimateHours.ts';
import { LoadEntry, LoadPeriod, PersonLoad } from '../../utils/teamLoad.ts';
import TaskWindowLayer from '../hours/TaskWindowLayer.tsx';

// Item 288 — a lista das tarefas que entram na carga de uma pessoa: agendadas no período, sem data e a reagendar, cada
// uma com onde está (projeto, setor ou avulsa), o agendamento, as horas programadas no período e se a pessoa é
// responsável ou colaboradora; "a reagendar" com o motivo; selo "atrasada" só para Prazo final já passado. Tocar numa
// tarefa abre a janela da tarefa por cima da lista, pelo caminho da "Horas a conferir" (TaskWindowLayer →
// TaskDetailsModal, que aplica as regras de quem pode o quê); ao fechar, quem chamou relê os dados (onTaskClosed) e a
// lista acompanha. Abre do Dashboard (Monitoramento de Carga) e da barra de cada pessoa na Central de Tarefas.

export type LoadPanelFocus = 'active' | 'reschedule';

interface Props {
  personName: string;
  load: PersonLoad;
  focus: LoadPanelFocus;
  period: LoadPeriod;
  onClose: () => void;
  onTaskClosed: () => void;
}

const fmtDay = (d: Date) => format(d, 'dd/MM');
const fmtDayTime = (d: Date) => format(d, 'dd/MM HH:mm');
/** último dia do agendamento ("Dia Todo" termina à meia-noite do dia seguinte) */
const lastDayOf = (e: LoadEntry) => (e.scheduleEnd ? (e.allDay ? new Date(e.scheduleEnd.getTime() - 86400000) : e.scheduleEnd) : null);

const scheduleText = (e: LoadEntry): string => {
  if (!e.scheduleStart || !e.scheduleEnd) return 'Sem agendamento';
  const count = e.scheduleCount > 1 ? `${e.scheduleCount} agendamentos: ` : '';
  if (e.allDay) {
    const last = lastDayOf(e)!;
    return count + (fmtDay(e.scheduleStart) === fmtDay(last) ? `${fmtDay(e.scheduleStart)} (dia todo)` : `${fmtDay(e.scheduleStart)} → ${fmtDay(last)} (dia todo)`);
  }
  return `${count}${fmtDayTime(e.scheduleStart)} → ${fmtDayTime(e.scheduleEnd)}`;
};

const hoursText = (e: LoadEntry): string => {
  if (e.kind === 'undated') return 'sem data';
  if (e.kind === 'reschedule') return 'sem agendamento no período';
  return `${formatHoursShort(e.hours)} programadas no período`;
};

const fmtDeadline = (raw: string) => {
  const [y, m, d] = raw.slice(0, 10).split('-').map(Number);
  return format(new Date(y, m - 1, d), 'dd/MM');
};

const EntryRow: React.FC<{ entry: LoadEntry; onOpen: () => void }> = ({ entry: e, onOpen }) => {
  const last = lastDayOf(e);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        title="Abrir a tarefa"
        className="w-full text-left rounded-lg border border-gray-200 bg-white px-3 py-2 transition-colors hover:bg-gray-50"
      >
        {/* celular: o nome inteiro e as horas embaixo; computador: as horas à direita */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0">
            {/* o selo fica fora do nome, para o nome cortado (computador) não esconder o selo */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:flex-nowrap">
              <p className="min-w-0 break-words text-sm font-medium text-gray-900 sm:truncate" title={e.title}>{e.title}</p>
              {e.deadlinePassed && e.deadline && (
                <span title={`Prazo final ${fmtDeadline(e.deadline)} já passou`} className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                  atrasada · prazo {fmtDeadline(e.deadline)}
                </span>
              )}
            </div>
            <p className="break-words text-xs text-gray-500 sm:truncate">
              {e.where} · {e.role === 'colaborador' ? <span className="font-semibold text-primary-700">como colaborador</span> : 'responsável'}
            </p>
            <p className="text-xs text-gray-500">{scheduleText(e)}</p>
            {e.kind === 'reschedule' && (
              <p className="text-xs font-medium text-amber-700">
                {last ? `Agendamento terminou em ${fmtDay(last)}` : 'Agendamento já terminou'}
                {e.revisionWithoutSchedule ? ` · em Revisão ${String(e.revisionWithoutSchedule).padStart(2, '0')} — sem agendamento para esta rodada` : ''}
              </p>
            )}
          </div>
          <p className={`shrink-0 text-xs sm:max-w-[40%] sm:text-right ${e.kind === 'period' ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
            {hoursText(e)}
          </p>
        </div>
      </button>
    </li>
  );
};

const Section: React.FC<{ title: string; note?: string; entries: LoadEntry[]; onOpenTask: (id: string) => void }> = ({ title, note, entries, onOpenTask }) => (
  <section>
    <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">
      {title} ({entries.length}){note ? <span className="ml-1 font-medium normal-case tracking-normal text-gray-400">{note}</span> : null}
    </h4>
    {entries.length === 0
      ? <p className="text-xs text-gray-400">Nenhuma.</p>
      : <ul className="space-y-1.5">{entries.map((e) => <EntryRow key={`${e.taskId}-${e.role}`} entry={e} onOpen={() => onOpenTask(e.taskId)} />)}</ul>}
  </section>
);

const TeamLoadTasksPanel: React.FC<Props> = ({ personName, load, focus, period, onClose, onTaskClosed }) => {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  useEffect(() => {
    if (openTaskId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openTaskId, onClose]);
  const onOpenTask = (taskId: string) => setOpenTaskId(taskId);
  const scheduled = load.entries.filter((e) => e.kind === 'period');
  const undated = load.entries.filter((e) => e.kind === 'undated');
  const reschedule = load.entries.filter((e) => e.kind === 'reschedule');
  const lastDay = fmtDay(new Date(period.to.getTime() - 86400000));
  const sections = [
    <Section key="p" title="Agendadas no período" note={`· ${formatHoursShort(load.hours)} programadas`} entries={scheduled} onOpenTask={onOpenTask} />,
    <Section key="u" title="Sem data" note="· não entram nas horas" entries={undated} onOpenTask={onOpenTask} />,
  ];
  const rescheduleSection = <Section key="r" title="A reagendar" note="· o agendamento já terminou; fora da %, sem horas" entries={reschedule} onOpenTask={onOpenTask} />;
  return createPortal(
    <>
      <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4" onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Tarefas na carga de ${personName}`}
          className="flex w-full flex-col bg-white shadow-2xl sm:max-h-[85vh] sm:max-w-2xl sm:rounded-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h3 className="truncate font-bold text-gray-800">{personName} — tarefas na carga</h3>
              <p className="mt-0.5 text-xs text-gray-500">
                Período: hoje até {lastDay} · {load.activeTasks} {load.activeTasks === 1 ? 'ativa' : 'ativas'} ({load.scheduledTasks} {load.scheduledTasks === 1 ? 'agendada' : 'agendadas'} no período · {load.undatedTasks} sem data) · {load.rescheduleTasks} a reagendar
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="shrink-0 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            {focus === 'reschedule' ? [rescheduleSection, ...sections] : [...sections, rescheduleSection]}
            <p className="text-[11px] text-gray-400">Clique (ou toque) numa tarefa para abrir. As horas são as agendadas ("Tempo programado") que caem no período. "Atrasada" = Prazo final já passou.</p>
          </div>
        </div>
      </div>
      <TaskWindowLayer
        taskId={openTaskId}
        layerClassName="z-[60]"
        initialTab={null}
        onClose={() => { setOpenTaskId(null); onTaskClosed(); }}
      />
    </>,
    document.body,
  );
};

export default TeamLoadTasksPanel;
