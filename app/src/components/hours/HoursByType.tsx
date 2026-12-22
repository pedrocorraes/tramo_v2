import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  DetailGroup, HOURS_TYPE_COLORS, HOURS_TYPE_LABELS, HOURS_TYPES, HoursByTypeSummary, HoursType, TaskDetail, TypeMinutes,
  formatTypeMinutes, totalTypeMinutes, typePercents,
} from '../../utils/hoursByType.ts';
import SectorDot from '../ui/SectorDot.tsx';

// Item 287 — peças do comparativo de horas por tipo (projetos, escritório, avulsas): a barra, os valores de cada tipo e
// o detalhe (por projeto, por setor e a lista das avulsas). Só recebem dados; quem lê é o hook useHoursByType.
// Ajuste B (26/10/2026): o detalhe abre — projeto e setor mostram as tarefas com as horas de cada uma (e, na visão do
// escritório, quem lançou); tocar numa tarefa chama onOpenTask (a janela da tarefa, aba Tempo — TaskWindowLayer).

export const HOURS_TYPE_HINT =
  'Projetos = tarefas de projeto · Escritório = tarefas dos setores do Escritório · Avulsas = as outras (sem projeto e sem setor). Pelo início do registro; cronômetro ainda ligado conta quando for parado.';

export const formatBRL = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

export const HoursTypeBar: React.FC<{ minutes: TypeMinutes; className?: string }> = ({ minutes, className = '' }) => {
  const total = totalTypeMinutes(minutes);
  return (
    <div className={`flex h-2.5 w-full overflow-hidden rounded-full bg-gray-100 ${className}`} aria-hidden="true">
      {total > 0 && HOURS_TYPES.map((t) => (
        minutes[t] > 0 ? <div key={t} className={HOURS_TYPE_COLORS[t]} style={{ width: `${(minutes[t] / total) * 100}%` }} /> : null
      ))}
    </div>
  );
};

interface LegendProps {
  minutes: TypeMinutes;
  /** custo de cada tipo (só com a análise de horas no plano). Bloco 34: null num tipo = nenhum registro dele tinha
   *  valor/hora na data → "sem valor/hora" (nunca R$ 0,00 por falta de valor) */
  costs?: Record<HoursType, number | null> | null;
  compact?: boolean;
}

export const HoursTypeLegend: React.FC<LegendProps> = ({ minutes, costs, compact = false }) => {
  const pct = typePercents(minutes);
  return (
    <div className={`grid grid-cols-3 gap-2 ${compact ? 'text-[11px]' : 'text-xs'}`}>
      {HOURS_TYPES.map((t) => (
        <div key={t} className="min-w-0">
          <p className="flex items-center gap-1.5 text-gray-500 truncate">
            <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${HOURS_TYPE_COLORS[t]}`} />
            {HOURS_TYPE_LABELS[t]}
          </p>
          <p className={`font-bold text-gray-900 ${compact ? 'text-xs' : 'text-sm'}`}>
            {minutes[t] > 0 ? formatTypeMinutes(minutes[t]) : '—'}
            {pct && minutes[t] > 0 && <span className="ml-1 font-medium text-gray-500">{pct[t]}%</span>}
          </p>
          {costs && minutes[t] > 0 && (
            costs[t] === null
              ? <p className="text-amber-700 truncate" data-valor-hora-aviso>sem valor/hora</p>
              : <p className="text-gray-500 truncate">{formatBRL(costs[t])}</p>
          )}
        </div>
      ))}
    </div>
  );
};

const VISIBLE_ROWS = 6;

const pct = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)}%` : '');

interface DetailActions {
  /** abre a janela da tarefa; sem ele, as tarefas não são clicáveis */
  onOpenTask?: (taskId: string) => void;
  /** nome de quem lançou — só na visão do escritório (mostra quem lançou em cada tarefa) */
  personName?: (userId: string) => string;
}

/** Uma tarefa do detalhe: nome, horas, % do mês e (escritório) quem lançou. Clicável se houver tarefa e onOpenTask. */
const TaskRow: React.FC<{ task: TaskDetail; total: number } & DetailActions> = ({ task, total, onOpenTask, personName }) => {
  const people = personName
    ? task.people.map((p) => `${p.userId ? personName(p.userId) : 'Pessoa não encontrada'} ${formatTypeMinutes(p.minutes)}`).join(' · ')
    : '';
  const body = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-gray-700" title={task.title}>{task.title}</span>
        <span className="shrink-0 font-semibold text-gray-800">
          {formatTypeMinutes(task.minutes)}
          <span className="ml-1 font-normal text-gray-400">{pct(task.minutes, total)}</span>
        </span>
      </span>
      {people && <span className="mt-0.5 block truncate text-[11px] text-gray-500" title={people}>{people}</span>}
    </>
  );
  return task.taskId && onOpenTask ? (
    <li>
      <button
        type="button"
        onClick={() => onOpenTask(task.taskId!)}
        title="Abrir a tarefa (aba Tempo)"
        className="block w-full rounded-lg bg-gray-50 px-3 py-1.5 text-left text-xs transition-colors hover:bg-gray-100"
      >
        {body}
      </button>
    </li>
  ) : (
    <li className="rounded-lg bg-gray-50 px-3 py-1.5 text-xs">{body}</li>
  );
};

/** Um projeto ou setor: a linha abre as tarefas dele */
const GroupRow: React.FC<{ group: DetailGroup; total: number } & DetailActions> = ({ group, total, ...actions }) => {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-1.5 text-left text-xs transition-colors hover:bg-gray-100"
      >
        <span className="flex min-w-0 items-center gap-1.5 text-gray-700">
          {open ? <ChevronDown size={13} className="shrink-0 text-gray-400" /> : <ChevronRight size={13} className="shrink-0 text-gray-400" />}
          {/* Item 311: a cor do setor (os grupos de projeto não têm) */}
          <SectorDot color={group.color} />
          <span className="truncate" title={group.name}>{group.name}</span>
        </span>
        <span className="shrink-0 font-semibold text-gray-800">
          {formatTypeMinutes(group.minutes)}
          <span className="ml-1 font-normal text-gray-400">{pct(group.minutes, total)}</span>
        </span>
      </button>
      {open && (
        <ul className="mt-1 space-y-1 border-l-2 border-gray-100 pl-3">
          {group.tasks.map((t) => <TaskRow key={t.key} task={t} total={total} {...actions} />)}
        </ul>
      )}
    </li>
  );
};

const ListHeader: React.FC<{ type: HoursType; title: string; count: number }> = ({ type, title, count }) => (
  <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">
    <span className={`inline-block h-2 w-2 rounded-full ${HOURS_TYPE_COLORS[type]}`} />
    {title} {count > 0 && <span className="font-medium">({count})</span>}
  </p>
);

const ShowAll: React.FC<{ count: number; showAll: boolean; onToggle: () => void }> = ({ count, showAll, onToggle }) =>
  count > VISIBLE_ROWS ? (
    <button type="button" onClick={onToggle} className="mt-1 text-xs font-medium text-primary-700 hover:underline">
      {showAll ? 'Mostrar menos' : `Ver todos (${count})`}
    </button>
  ) : null;

const GroupList: React.FC<{ type: HoursType; title: string; empty: string; groups: DetailGroup[]; total: number } & DetailActions> = ({ type, title, empty, groups, total, ...actions }) => {
  const [showAll, setShowAll] = useState(false);
  return (
    <div className="min-w-0">
      <ListHeader type={type} title={title} count={groups.length} />
      {groups.length === 0 ? (
        <p className="text-xs text-gray-400">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {(showAll ? groups : groups.slice(0, VISIBLE_ROWS)).map((g) => <GroupRow key={g.key} group={g} total={total} {...actions} />)}
        </ul>
      )}
      <ShowAll count={groups.length} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />
    </div>
  );
};

const TaskList: React.FC<{ type: HoursType; title: string; empty: string; tasks: TaskDetail[]; total: number } & DetailActions> = ({ type, title, empty, tasks, total, ...actions }) => {
  const [showAll, setShowAll] = useState(false);
  return (
    <div className="min-w-0">
      <ListHeader type={type} title={title} count={tasks.length} />
      {tasks.length === 0 ? (
        <p className="text-xs text-gray-400">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {(showAll ? tasks : tasks.slice(0, VISIBLE_ROWS)).map((t) => <TaskRow key={t.key} task={t} total={total} {...actions} />)}
        </ul>
      )}
      <ShowAll count={tasks.length} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />
    </div>
  );
};

/** O detalhe: por projeto e por setor (cada um abre as tarefas) e as avulsas; % = do total de horas do período.
 *  columns: 3 lado a lado em tela larga (aba da Equipe); 1 = uma embaixo da outra (desempenho, cartão de uma pessoa). */
export const HoursByTypeDetail: React.FC<{ summary: HoursByTypeSummary; columns?: 1 | 3 } & DetailActions> = ({ summary, columns = 3, ...actions }) => {
  const total = totalTypeMinutes(summary.minutes);
  return (
    <div className={columns === 3 ? 'grid grid-cols-1 gap-4 md:grid-cols-3' : 'space-y-4'}>
      <GroupList type="project" title="Por projeto" empty="Nenhuma hora em projetos." groups={summary.projects} total={total} {...actions} />
      <GroupList type="office" title="Por setor" empty="Nenhuma hora em tarefas do Escritório." groups={summary.sectors} total={total} {...actions} />
      <TaskList type="avulsa" title="Avulsas" empty="Nenhuma hora em tarefas avulsas." tasks={summary.avulsas} total={total} {...actions} />
    </div>
  );
};
