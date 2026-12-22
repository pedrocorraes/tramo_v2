import React, { useEffect } from 'react';
import { X, FolderOpen, Plus, Lock } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import SectorDot from '../ui/SectorDot.tsx';
import { personalCalendarLabel, type PersonalCalendarKind } from '../../utils/personalKanban.ts';

// Item 280 — A-2b (20/10/2026): a lista das tarefas de um dia, numa gaveta que sobe de baixo (celular). Abre ao tocar
// num dia da vista Mês (que no celular mostra só barrinhas coloridas, sem texto). Tocar numa tarefa abre a janela dela.
// Componente "burro": recebe as tarefas já filtradas e a cor de cada uma.

export interface DaySheetEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  /** O "Meu Kanban" (12/11/2026): o cartão pessoal — só da própria pessoa; não é tarefa */
  personal?: { id: string } | null;
  personalKind?: PersonalCalendarKind;
  resource?: {
    completed?: boolean;
    is_checklist_item?: boolean;
    project?: { nome_project?: string } | null;
    column?: { sector?: { name?: string; color?: string | null } | null } | null;
  };
}

interface DayTasksSheetProps {
  date: Date;
  events: DaySheetEvent[];
  colorFor: (event: DaySheetEvent) => string;
  onSelect: (event: DaySheetEvent) => void;
  onClose: () => void;
  /** Item 283.1: "+ Nova tarefa neste dia" — só aparece para quem pode criar */
  onCreate?: () => void;
}

const firstUpper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const whereOf = (e: DaySheetEvent): string =>
  e.resource?.project?.nome_project || e.resource?.column?.sector?.name || 'Geral';

const DayTasksSheet: React.FC<DayTasksSheetProps> = ({ date, events, colorFor, onSelect, onClose, onCreate }) => {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sorted = [...events].sort((a, b) => {
    if (!!a.allDay !== !!b.allDay) return a.allDay ? -1 : 1;
    return a.start.getTime() - b.start.getTime();
  });

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Tarefas de ${format(date, "EEEE, d 'de' MMMM", { locale: ptBR })}`}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75dvh] flex-col rounded-t-2xl bg-white shadow-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-gray-900">{firstUpper(format(date, "EEEE, d 'de' MMM'.'", { locale: ptBR }))}</div>
            <div className="text-xs text-gray-500">{sorted.length === 0 ? 'Nenhuma tarefa' : sorted.length === 1 ? '1 tarefa' : `${sorted.length} tarefas`}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto">
          {sorted.length === 0 && <p className="px-4 py-8 text-center text-sm text-gray-400">Nenhuma tarefa neste dia.</p>}
          {sorted.map((e) => {
            const done = !!e.resource?.completed;
            return (
              <button
                key={`${e.id}-${e.start.getTime()}`}
                type="button"
                onClick={() => onSelect(e)}
                className="flex w-full items-stretch gap-3 border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50"
              >
                <span className="w-1.5 shrink-0 rounded-full" style={{ backgroundColor: colorFor(e) }} aria-hidden="true" />
                <span className="w-[5.5rem] shrink-0 pt-0.5 text-xs font-semibold text-gray-600">
                  {e.allDay ? 'Dia todo' : `${format(e.start, 'HH:mm')} – ${format(e.end, 'HH:mm')}`}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-semibold ${done ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{e.title}</span>
                  {e.personal ? (
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                      <Lock size={11} className="shrink-0" aria-label="Só você vê" /> <span className="truncate">{personalCalendarLabel(e.personalKind)}</span>
                    </span>
                  ) : (
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                    <FolderOpen size={11} className="shrink-0" />
                    {/* Item 311: a cor do setor (tarefa de setor) */}
                    {!e.resource?.project && <SectorDot color={e.resource?.column?.sector?.color} />}
                    <span className="truncate">{e.resource?.is_checklist_item ? `(Checklist) ${whereOf(e)}` : whereOf(e)}</span>
                  </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        {onCreate && (
          <div className="border-t border-gray-200 p-3">
            <button
              type="button"
              onClick={onCreate}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700"
            >
              <Plus size={16} /> Nova tarefa neste dia
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export default DayTasksSheet;
