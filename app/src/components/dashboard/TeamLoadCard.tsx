import React, { useState } from 'react';
import { Users } from 'lucide-react';
import { format } from 'date-fns';
import LoadErrorBanner from '../ui/LoadErrorBanner.tsx';
import { formatHoursShort } from '../../utils/estimateHours.ts';
import { LOAD_HOW_TEXT, LOAD_LEVEL_LABELS, LoadPeriod, PersonLoad } from '../../utils/teamLoad.ts';
import TeamLoadTasksPanel, { LoadPanelFocus } from './TeamLoadTasksPanel.tsx';

// Item 288 — "Monitoramento de Carga da Equipe" (Dashboard → Visão da Equipe). Só mostra; a conta está em
// utils/teamLoad.ts. Computador: a tabela; celular: uma pessoa por linha, com tudo visível (sem rolar de lado).
// Ajustes (26/10): "Tarefas ativas" com a divisão (agendadas no período · sem data); "A reagendar" (o agendamento já
// terminou) só com a quantidade; os números de ativas e a reagendar abrem a lista das tarefas da pessoa (TeamLoadTasksPanel).

export interface TeamLoadRow {
  id: string;
  name: string;
  avatar_url?: string | null;
  load: PersonLoad;
}

interface Props {
  rows: TeamLoadRow[];
  period: LoadPeriod;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  /** a janela de uma tarefa aberta pela lista foi fechada: reler sem a tela de carregando */
  onTaskClosed: () => void;
}

const STATUS_CLASS = { cheio: 'bg-red-100 text-red-700', moderado: 'bg-yellow-100 text-yellow-800', tranquilo: 'bg-green-100 text-green-700' } as const;

const Avatar: React.FC<{ row: TeamLoadRow }> = ({ row }) => (
  <div className="w-8 h-8 shrink-0 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-xs overflow-hidden">
    {row.avatar_url ? <img src={row.avatar_url} className="w-full h-full object-cover" alt="" /> : row.name.substring(0, 2).toUpperCase()}
  </div>
);

const StatusBadge: React.FC<{ load: PersonLoad }> = ({ load }) => {
  if (load.percent === null) return <span className="text-xs text-gray-400">sem capacidade no período</span>;
  const level = load.level ?? 'tranquilo';
  return (
    <>
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS_CLASS[level]}`}>
        {LOAD_LEVEL_LABELS[level]} ({load.percent}%)
      </span>
      {load.percent > 100 && <span className="block mt-0.5 text-[11px] text-red-600">acima da capacidade</span>}
    </>
  );
};

const rescheduleText = (l: PersonLoad) => `${l.rescheduleTasks} ${l.rescheduleTasks === 1 ? 'tarefa' : 'tarefas'}`;
const RESCHEDULE_TITLE = 'O último agendamento terminou antes de hoje e a tarefa não foi concluída — fora da %, sem horas; precisa ser reagendada ou concluída';
const checklistText = (n: number) => `+ ${n} ${n === 1 ? 'item' : 'itens'} de checklist`;
const splitText = (l: PersonLoad) => `${l.scheduledTasks} ${l.scheduledTasks === 1 ? 'agendada' : 'agendadas'} no período · ${l.undatedTasks} sem data`;
const LINK_CLASS = 'rounded underline decoration-dotted underline-offset-2 hover:decoration-solid focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300';

const TeamLoadCard: React.FC<Props> = ({ rows, period, loading, failed, onRetry, onTaskClosed }) => {
  const lastDay = format(new Date(period.to.getTime() - 86400000), 'dd/MM');
  const [open, setOpen] = useState<{ id: string; focus: LoadPanelFocus } | null>(null);
  const openRow = open ? rows.find((r) => r.id === open.id) : undefined;
  return (
    <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200">
      <div className="mb-4">
        <h3 className="font-semibold text-gray-700 flex items-center gap-2">
          <Users className="text-primary-600 shrink-0" size={20} />
          Monitoramento de Carga da Equipe
        </h3>
        <p className="mt-1 text-xs text-gray-500" title={LOAD_HOW_TEXT}>
          Como é calculado: horas agendadas de hoje até {lastDay} ÷ a capacidade de cada pessoa nesses dias. Standby, concluídas e itens de checklist não contam; agendamentos que já terminaram ficam em "A reagendar". Clique nos números para ver as tarefas.
        </p>
      </div>

      {failed ? (
        <LoadErrorBanner what="a carga da equipe" onRetry={onRetry} />
      ) : loading ? (
        <p className="py-6 text-center text-sm text-gray-400">Carregando…</p>
      ) : (
        <>
          {/* computador */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left border-b border-gray-100">
                  <th className="pb-3 pl-2 text-xs font-semibold text-gray-500 uppercase">Colaborador</th>
                  <th className="pb-3 text-xs font-semibold text-gray-500 uppercase text-center">Tarefas Ativas</th>
                  <th className="pb-3 text-xs font-semibold text-gray-500 uppercase text-center">Ocupação no período</th>
                  <th className="pb-3 text-xs font-semibold text-gray-500 uppercase">Status Carga</th>
                  <th className="pb-3 text-xs font-semibold text-gray-500 uppercase">A reagendar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((row) => {
                  const l = row.load;
                  return (
                    <tr key={row.id} className="hover:bg-gray-50">
                      <td className="py-3 pl-2 text-sm font-medium text-gray-900">
                        <div className="flex items-center gap-2"><Avatar row={row} />{row.name}</div>
                      </td>
                      <td className="py-3 text-sm text-gray-600 text-center">
                        {l.activeTasks > 0 ? (
                          <button type="button" onClick={() => setOpen({ id: row.id, focus: 'active' })} title="Ver as tarefas" className={LINK_CLASS}>
                            <span className="font-semibold text-gray-900">{l.activeTasks}</span>
                            <span className="block text-[11px] text-gray-500">{splitText(l)}</span>
                          </button>
                        ) : '0'}
                        {l.checklistItems > 0 && <span className="block text-[11px] text-gray-400">{checklistText(l.checklistItems)}</span>}
                      </td>
                      <td className="py-3 text-sm text-gray-900 text-center">
                        <span className="font-bold">{formatHoursShort(l.hours)}</span>
                        <span className="text-gray-400 text-xs font-normal" title={l.capacityDefault ? 'Jornada não configurada: a conta usa 40 h por semana.' : undefined}> / {formatHoursShort(l.capacityHours)}{l.capacityDefault ? '*' : ''}</span>
                        {l.collabHours > 0 && <span className="block text-[11px] text-gray-500">inclui {formatHoursShort(l.collabHours)} como colaborador</span>}
                      </td>
                      <td className="py-3 text-sm"><StatusBadge load={l} /></td>
                      <td className="py-3 text-sm">
                        {l.rescheduleTasks > 0
                          ? <button type="button" onClick={() => setOpen({ id: row.id, focus: 'reschedule' })} title={`${RESCHEDULE_TITLE}. Clique para ver.`} className={`text-amber-700 ${LINK_CLASS}`}>{rescheduleText(l)}</button>
                          : <span className="text-gray-300">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* celular */}
          <ul className="md:hidden divide-y divide-gray-100">
            {rows.map((row) => {
              const l = row.load;
              return (
                <li key={row.id} className="py-3 flex items-start gap-3">
                  <Avatar row={row} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-gray-900">{row.name}</span>
                      <span className="shrink-0 text-right"><StatusBadge load={l} /></span>
                    </div>
                    <p className="mt-0.5 text-xs text-gray-600">
                      <span className="font-bold text-gray-900">{formatHoursShort(l.hours)}</span> / <span title={l.capacityDefault ? 'Jornada não configurada: a conta usa 40 h por semana.' : undefined}>{formatHoursShort(l.capacityHours)}{l.capacityDefault ? '*' : ''}</span>
                    </p>
                    {l.activeTasks > 0 ? (
                      <button type="button" onClick={() => setOpen({ id: row.id, focus: 'active' })} className={`block text-left text-xs text-gray-600 ${LINK_CLASS}`}>
                        {l.activeTasks} {l.activeTasks === 1 ? 'tarefa ativa' : 'tarefas ativas'} · {splitText(l)}
                      </button>
                    ) : <p className="text-xs text-gray-400">0 tarefas ativas</p>}
                    {l.collabHours > 0 && <p className="text-[11px] text-gray-500">inclui {formatHoursShort(l.collabHours)} como colaborador</p>}
                    {l.checklistItems > 0 && <p className="text-[11px] text-gray-400">{checklistText(l.checklistItems)}</p>}
                    {l.rescheduleTasks > 0 && (
                      <button type="button" onClick={() => setOpen({ id: row.id, focus: 'reschedule' })} title={RESCHEDULE_TITLE} className={`block text-left text-[11px] text-amber-700 ${LINK_CLASS}`}>
                        A reagendar: {rescheduleText(l)}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {open && openRow && (
        <TeamLoadTasksPanel
          personName={openRow.name}
          load={openRow.load}
          focus={open.focus}
          period={period}
          onClose={() => setOpen(null)}
          onTaskClosed={onTaskClosed}
        />
      )}
    </div>
  );
};

export default TeamLoadCard;
