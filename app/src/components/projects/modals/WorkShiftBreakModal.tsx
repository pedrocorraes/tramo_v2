import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { addDays, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { localDateKey } from '../../../utils/dayGuard.ts';
import type { WorkShift } from '../../../services/workShiftService.ts';

// Item 274.18 — "Inserir intervalo: das HH:MM às HH:MM" dentro de um período de ponto já encerrado. Componente "burro":
// valida que o intervalo cabe no período e devolve as duas horas; quem grava é o service (o período vira dois: entrada →
// início do intervalo, com motivo "pausa", e fim do intervalo → saída, com o motivo que o período tinha).

interface WorkShiftBreakModalProps {
  memberName: string;
  shift: WorkShift;
  busy: boolean;
  error: string | null;
  onSave: (breakStart: Date, breakEnd: Date) => void;
  onClose: () => void;
}

const inputClass = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500';

const WorkShiftBreakModal: React.FC<WorkShiftBreakModalProps> = ({ memberName, shift, busy, error, onSave, onClose }) => {
  const start = parseISO(shift.started_at);
  const end = shift.ended_at ? parseISO(shift.ended_at) : null;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  // Hora digitada no dia do início do período; se cair antes do início (período que atravessa a meia-noite), é no dia seguinte
  const toDate = (hhmm: string): Date | null => {
    if (!hhmm) return null;
    let d = new Date(`${localDateKey(start)}T${hhmm}:00`);
    if (isNaN(d.getTime())) return null;
    if (d < start) d = addDays(d, 1);
    return d;
  };

  const submit = () => {
    if (!end) { setLocalError('Só dá para inserir intervalo num período já encerrado.'); return; }
    const breakStart = toDate(from);
    const breakEnd = toDate(to);
    if (!breakStart || !breakEnd) { setLocalError('Informe o início e o fim do intervalo.'); return; }
    if (breakEnd <= breakStart) { setLocalError('O fim do intervalo precisa ser depois do início.'); return; }
    if (breakStart <= start || breakEnd >= end) {
      setLocalError(`O intervalo precisa ficar dentro do período (${format(start, 'HH:mm')} – ${format(end, 'HH:mm')}).`);
      return;
    }
    setLocalError(null);
    onSave(breakStart, breakEnd);
  };

  return createPortal(
    <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-gray-900">Inserir intervalo</h2>
          <p className="text-xs text-gray-500">{memberName}</p>
        </div>

        <p className="text-sm text-gray-700">
          Período: <span className="font-semibold capitalize">{format(start, "EEEE, dd/MM", { locale: ptBR })}</span>
          {' · '}{format(start, 'HH:mm')} → {end ? format(end, 'HH:mm') : '…'}
        </p>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-gray-600">
            Das
            <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputClass} mt-1`} autoFocus />
          </label>
          <label className="block text-xs font-bold text-gray-600">
            Às
            <input type="time" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
        </div>

        <p className="text-xs text-gray-400">
          O período vira dois: até o início do intervalo e do fim do intervalo até a saída. O intervalo não conta como hora de ponto.
        </p>

        {(localError || error) && <p className="text-xs text-red-600 font-medium">{localError || error}</p>}

        <div className="flex gap-2 justify-end">
          <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 text-sm font-medium border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50">
            Cancelar
          </button>
          <button type="button" disabled={busy} onClick={submit} className="px-4 py-2 text-sm font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
            {busy ? 'Inserindo…' : 'Inserir'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default WorkShiftBreakModal;
