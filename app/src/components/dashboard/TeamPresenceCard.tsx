import React, { useEffect, useState } from 'react';
import { Pause, RefreshCw, Users } from 'lucide-react';
import { format } from 'date-fns';
import type { PresenceDay, PresenceRow, PresenceTask } from '../../services/teamPresenceService.ts';
import { formatClock, isSameLocalDay } from '../../utils/dayGuard.ts';

interface TeamPresenceCardProps {
  rows: PresenceRow[];
  loading: boolean;
  error: string | null;
  updatedAt: Date | null;
  reload: () => void;
}

// Relógio de 1 s só enquanto alguém tem cronômetro/dia em andamento (tempo ao vivo da lista)
const useNowMs = (active: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
};

const DAY_LABEL: Record<PresenceDay, string> = {
  working: 'Dia em andamento',
  paused: 'Dia em pausa',
  ended: 'Dia encerrado',
  'not-started': 'Sem dia iniciado'
};

const DAY_STYLE: Record<PresenceDay, string> = {
  working: 'text-green-700',
  paused: 'text-amber-700',
  ended: 'text-gray-500',
  'not-started': 'text-gray-400'
};

const DayDot: React.FC<{ day: PresenceDay }> = ({ day }) => {
  if (day === 'paused') return <Pause size={12} className="text-amber-600 shrink-0" />;
  const color = day === 'working' ? 'bg-green-500' : day === 'ended' ? 'bg-gray-400' : 'bg-gray-300';
  return <span className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${color}`} />;
};

const dayDetail = (row: PresenceRow) => {
  if (!row.day_since) return '';
  const d = new Date(row.day_since);
  if (row.day === 'working') {
    // Turno aberto de dia anterior = dia esquecido (o DayGuard cobra quando a pessoa abrir o app)
    return isSameLocalDay(d, new Date()) ? `desde ${format(d, 'HH:mm')}` : `desde ${format(d, 'dd/MM HH:mm')} (sem encerrar)`;
  }
  return row.day === 'ended' ? `às ${format(d, 'HH:mm')}` : `desde ${format(d, 'HH:mm')}`;
};

const TaskLine: React.FC<{ task: PresenceTask }> = ({ task }) => (
  <span className="block text-sm text-gray-700 truncate" title={`${task.title} · ${task.project_name || 'Escritório'}`}>
    {task.title} <span className="text-xs text-gray-400">· {task.project_name || 'Escritório'}</span>
  </span>
);

const Avatar: React.FC<{ row: PresenceRow }> = ({ row }) => (
  <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-xs overflow-hidden shrink-0">
    {row.avatar_url ? <img src={row.avatar_url} className="w-full h-full object-cover" alt="" /> : row.name.substring(0, 2).toUpperCase()}
  </div>
);

const TimerCell: React.FC<{ row: PresenceRow; now: number }> = ({ row, now }) => {
  if (!row.timer) return <span className="text-gray-300">—</span>;
  const seconds = (now - new Date(row.timer.start_time).getTime()) / 1000;
  return (
    <div className="min-w-0">
      <span className="block text-sm font-medium text-primary-700 truncate" title={row.timer.title}>
        ▶ {row.timer.title} <span className="text-xs font-normal text-primary-500">· {row.timer.project_name || 'Escritório'}</span>
      </span>
      <span className="block font-mono tabular-nums text-sm font-bold text-primary-700">{formatClock(seconds)}</span>
    </div>
  );
};

const InProgressCell: React.FC<{ tasks: PresenceTask[] }> = ({ tasks }) => {
  if (tasks.length === 0) return <span className="text-gray-300">—</span>;
  return (
    <div className="min-w-0">
      {tasks.slice(0, 3).map(t => <TaskLine key={t.id} task={t} />)}
      {tasks.length > 3 && <span className="text-xs text-gray-400">+{tasks.length - 3} em andamento</span>}
    </div>
  );
};

// Item 234/E — "Equipe agora" (Dashboard, aba "Visão da Equipe", só owner/admin/manager). Só renderiza: a busca e
// o polling ficam em useTeamPresence/Dashboard.
const TeamPresenceCard: React.FC<TeamPresenceCardProps> = ({ rows, loading, error, updatedAt, reload }) => {
  const live = rows.some(r => r.timer || r.day === 'working');
  const now = useNowMs(live);

  const working = rows.filter(r => r.day === 'working').length;
  const paused = rows.filter(r => r.day === 'paused').length;
  const notStarted = rows.filter(r => r.day === 'not-started').length;

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
        <h3 className="font-semibold text-gray-700 flex items-center gap-2">
          <Users className="text-primary-600" size={20} />
          Equipe agora
        </h3>
        <div className="flex items-center gap-3 text-xs text-gray-500 flex-wrap">
          <span><span className="inline-block h-2 w-2 rounded-full bg-green-500 mr-1" />{working} com dia em andamento</span>
          <span><Pause size={11} className="inline text-amber-600 mr-1" />{paused} em pausa</span>
          <span><span className="inline-block h-2 w-2 rounded-full bg-gray-300 mr-1" />{notStarted} sem dia iniciado</span>
          <button
            type="button"
            onClick={reload}
            title="Atualizar agora"
            className="flex items-center gap-1 text-gray-400 hover:text-gray-600"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            {updatedAt ? `atualizado ${format(updatedAt, 'HH:mm')}` : 'atualizar'}
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-red-600 mb-3">{error}</p>}

      {rows.length === 0 && !loading && !error && (
        <p className="text-sm text-gray-400 text-center py-6">Nenhuma pessoa encontrada.</p>
      )}

      {rows.length > 0 && (
        <>
          {/* Desktop/tablet: tabela */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left border-b border-gray-100">
                  <th className="pb-3 pl-2 text-xs font-semibold text-gray-500 uppercase">Pessoa</th>
                  <th className="pb-3 text-xs font-semibold text-gray-500 uppercase">Dia</th>
                  <th className="pb-3 text-xs font-semibold text-gray-500 uppercase">Tarefa no cronômetro</th>
                  <th className="pb-3 text-xs font-semibold text-gray-500 uppercase">Em andamento (responsável)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map(row => (
                  <tr key={row.user_id} className="hover:bg-gray-50 align-top">
                    <td className="py-3 pl-2">
                      <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                        <Avatar row={row} />
                        <span className="truncate">{row.name}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className={`flex items-center gap-1.5 text-sm font-medium ${DAY_STYLE[row.day]}`}>
                        <DayDot day={row.day} /> {DAY_LABEL[row.day]}
                      </span>
                      <span className="block text-xs text-gray-400 pl-4">{dayDetail(row)}</span>
                    </td>
                    <td className="py-3 pr-4 max-w-[18rem]"><TimerCell row={row} now={now} /></td>
                    <td className="py-3 max-w-[20rem]"><InProgressCell tasks={row.in_progress} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: um cartão por pessoa */}
          <div className="md:hidden space-y-3">
            {rows.map(row => (
              <div key={row.user_id} className="border border-gray-100 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-900 min-w-0">
                    <Avatar row={row} />
                    <span className="truncate">{row.name}</span>
                  </div>
                  <span className={`flex items-center gap-1.5 text-xs font-medium shrink-0 ${DAY_STYLE[row.day]}`}>
                    <DayDot day={row.day} /> {DAY_LABEL[row.day]}
                  </span>
                </div>
                {dayDetail(row) && <p className="text-xs text-gray-400">{dayDetail(row)}</p>}
                {row.timer && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-gray-400">Tarefa no cronômetro</p>
                    <TimerCell row={row} now={now} />
                  </div>
                )}
                {row.in_progress.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-gray-400">Em andamento</p>
                    <InProgressCell tasks={row.in_progress} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default TeamPresenceCard;
