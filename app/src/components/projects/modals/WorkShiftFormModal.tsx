import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { addDays, format, parseISO } from 'date-fns';
import { localDateKey } from '../../../utils/dayGuard.ts';

// Item 237 — formulário de ponto manual (adicionar/editar um período de work_shifts). Componente "burro":
// só valida o formato e devolve datas; quem grava é o service e quem decide é o banco (RLS + trigger).
// Item 274.18: a caixa "Marcar como pausa" saiu — intervalo dentro de um período é pelo "Inserir intervalo" do histórico.

export interface WorkShiftFormValues {
  date: string;       // YYYY-MM-DD (dia do início)
  start: string;      // HH:mm
  end: string;        // HH:mm
  nextDay: boolean;   // o fim cai no dia seguinte (período que atravessa a meia-noite)
}

interface ShiftLike {
  started_at: string;
  ended_at: string | null;
}

export const shiftToFormValues = (shift: ShiftLike | null): WorkShiftFormValues => {
  if (!shift) return { date: localDateKey(new Date()), start: '', end: '', nextDay: false };
  const start = parseISO(shift.started_at);
  const end = shift.ended_at ? parseISO(shift.ended_at) : null;
  return {
    date: localDateKey(start),
    start: format(start, 'HH:mm'),
    end: end ? format(end, 'HH:mm') : '',
    nextDay: end ? localDateKey(end) !== localDateKey(start) : false
  };
};

interface WorkShiftFormModalProps {
  mode: 'add' | 'edit';
  memberName: string;
  initial: WorkShiftFormValues;
  busy: boolean;
  error: string | null;
  onSave: (startedAt: Date, endedAt: Date) => void;
  onClose: () => void;
}

const inputClass = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500';

const WorkShiftFormModal: React.FC<WorkShiftFormModalProps> = ({ mode, memberName, initial, busy, error, onSave, onClose }) => {
  const [date, setDate] = useState(initial.date);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [nextDay, setNextDay] = useState(initial.nextDay);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  const submit = () => {
    if (!date || !start || !end) {
      setLocalError('Informe a data, o início e o fim.');
      return;
    }
    const endDate = nextDay ? localDateKey(addDays(new Date(`${date}T00:00:00`), 1)) : date;
    const startedAt = new Date(`${date}T${start}:00`);
    const endedAt = new Date(`${endDate}T${end}:00`);
    if (isNaN(startedAt.getTime()) || isNaN(endedAt.getTime())) {
      setLocalError('Data ou horário inválido.');
      return;
    }
    if (endedAt.getTime() <= startedAt.getTime()) {
      setLocalError('O fim precisa ser depois do início.');
      return;
    }
    if (endedAt.getTime() > Date.now()) {
      setLocalError('O fim não pode estar no futuro.');
      return;
    }
    setLocalError(null);
    onSave(startedAt, endedAt);
  };

  return createPortal(
    <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-gray-900">{mode === 'add' ? 'Adicionar ponto' : 'Editar ponto'}</h2>
          <p className="text-xs text-gray-500">{memberName}</p>
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-bold text-gray-600">
            Data
            <input type="date" value={date} max={localDateKey(new Date())} onChange={(e) => setDate(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold text-gray-600">
              Início
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className="block text-xs font-bold text-gray-600">
              Fim
              <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={`${inputClass} mt-1`} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={nextDay} onChange={(e) => setNextDay(e.target.checked)} />
            O fim é no dia seguinte
          </label>
          <p className="text-xs text-gray-400">Para registrar um intervalo dentro de um período, use "Inserir intervalo" no histórico.</p>
        </div>

        {(localError || error) && <p className="text-xs text-red-600 font-medium">{localError || error}</p>}

        <div className="flex gap-2 justify-end">
          <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 text-sm font-medium border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50">Cancelar</button>
          <button type="button" disabled={busy} onClick={submit} className="px-4 py-2 text-sm font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">{busy ? 'Salvando...' : 'Salvar'}</button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default WorkShiftFormModal;
