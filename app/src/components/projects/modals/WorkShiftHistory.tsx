import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Coffee, History, LogIn, LogOut, Pencil, Plus, Trash2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { WorkShift } from '../../../services/workShiftService.ts';
import { formatShiftMinutes, groupShiftsByDay, shiftMinutes } from '../../../utils/workShifts.ts';

// Item 237 — aba "Histórico de Ponto" do painel do colaborador: um cartão por dia (com o total do dia) e, ao abrir,
// cada período (com "Pausa", "manual" e "editado por"). Componente "burro": quem busca e grava é o painel.

interface WorkShiftHistoryProps {
  shifts: WorkShift[];
  authorNames: Record<string, string>;     // id → nome de quem lançou/editou
  canManage: boolean;                      // hierarquia (só a tela; o banco decide de verdade)
  busy: boolean;
  error: string | null;
  expandedDays: string[];
  onToggleDay: (dayKey: string) => void;
  onAdd: () => void;
  onEdit: (shift: WorkShift) => void;
  onDelete: (shift: WorkShift) => void;
  onInsertBreak: (shift: WorkShift) => void; // Item 274.18: só períodos encerrados
}

const WorkShiftHistory: React.FC<WorkShiftHistoryProps> = ({
  shifts, authorNames, canManage, busy, error, expandedDays, onToggleDay, onAdd, onEdit, onDelete, onInsertBreak
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const days = useMemo(() => groupShiftsByDay(shifts), [shifts]);

  const nameOf = (id: string | null | undefined) => (id && authorNames[id]) || 'outra pessoa';

  return (
    <div className="space-y-3">
      {canManage && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onAdd}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            <Plus size={14} /> Adicionar ponto
          </button>
        </div>
      )}

      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

      {days.length === 0 ? (
        <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-200">
          <History size={28} className="mx-auto text-gray-300 mb-2" />
          <p className="text-gray-500 text-sm">Nenhum registro de ponto encontrado neste período.</p>
        </div>
      ) : (
        days.map(day => {
          const isExpanded = expandedDays.includes(day.key);
          return (
            <div key={day.key} className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => onToggleDay(day.key)}
                className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="flex flex-col items-center justify-center w-11 h-11 bg-white border border-gray-200 rounded-lg text-gray-500 font-bold">
                    <span className="text-[9px] uppercase">{format(day.date, 'MMM', { locale: ptBR })}</span>
                    <span className="text-base leading-none">{format(day.date, 'dd')}</span>
                  </div>
                  <div className="text-left">
                    <h3 className="text-sm font-bold text-gray-800 capitalize">{format(day.date, 'EEEE', { locale: ptBR })}</h3>
                    <p className="text-xs text-gray-500">
                      {day.shifts.length} {day.shifts.length === 1 ? 'período' : 'períodos'}{day.hasOpen ? ' · em andamento' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="block text-lg font-bold text-gray-800">{formatShiftMinutes(day.totalMin)}</span>
                    <span className="text-[10px] font-bold text-gray-400 uppercase">Total</span>
                  </div>
                  {isExpanded ? <ChevronDown size={16} className="text-gray-400" /> : <ChevronRight size={16} className="text-gray-400" />}
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-gray-200 divide-y divide-gray-100">
                  {day.shifts.map(shift => {
                    const start = parseISO(shift.started_at);
                    const end = shift.ended_at ? parseISO(shift.ended_at) : null;
                    const confirming = confirmDeleteId === shift.id;
                    return (
                      <div key={shift.id} className="p-4 flex items-center justify-between gap-3 hover:bg-gray-50 transition-colors">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1 text-sm text-gray-600 bg-green-50 px-2 py-0.5 rounded border border-green-100">
                              <LogIn size={11} className="text-green-600" /> {format(start, 'HH:mm')}
                            </span>
                            <span className="text-gray-300 text-xs">→</span>
                            <span className={`flex items-center gap-1 text-sm px-2 py-0.5 rounded border ${end ? 'text-gray-600 bg-red-50 border-red-100' : 'text-primary-600 bg-primary-50 border-primary-100 animate-pulse'}`}>
                              <LogOut size={11} className={end ? 'text-red-600' : 'text-primary-600'} />
                              {end ? format(end, 'HH:mm') : 'Trabalhando...'}
                            </span>
                            {end && shift.ended_reason === 'pause' && (
                              <span className="text-[10px] font-bold uppercase text-amber-600">Pausa</span>
                            )}
                            {shift.is_manual && (
                              <span
                                title={`Adicionado por ${nameOf(shift.created_by)}`}
                                className="text-[9px] bg-primary-50 text-primary-700 px-1 rounded border border-primary-100"
                              >
                                manual
                              </span>
                            )}
                          </div>
                          {shift.updated_by && (
                            <p className="mt-1 text-[11px] text-gray-400">editado por {nameOf(shift.updated_by)}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-bold text-gray-800">{end ? formatShiftMinutes(shiftMinutes(shift)) : '--'}</span>
                          {canManage && (confirming ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-red-700 font-medium">Apagar? Não dá para desfazer.</span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => { setConfirmDeleteId(null); onDelete(shift); }}
                                className="px-2 py-1 text-xs font-medium border border-red-200 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50"
                              >
                                Sim, apagar
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs font-medium border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                              >
                                Voltar
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              {end && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => onInsertBreak(shift)}
                                  title="Inserir intervalo neste período"
                                  aria-label="Inserir intervalo neste período"
                                  className="p-1.5 text-gray-400 hover:bg-amber-50 hover:text-amber-600 rounded-lg transition-colors disabled:opacity-50"
                                >
                                  <Coffee size={14} />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onEdit(shift)}
                                title="Editar este período"
                                aria-label="Editar este período"
                                className="p-1.5 text-gray-400 hover:bg-gray-100 hover:text-primary-600 rounded-lg transition-colors disabled:opacity-50"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteId(shift.id)}
                                title="Apagar este período"
                                aria-label="Apagar este período"
                                className="p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors disabled:opacity-50"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};

export default WorkShiftHistory;
