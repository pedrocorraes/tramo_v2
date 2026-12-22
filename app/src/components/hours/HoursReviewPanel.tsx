import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Clock, Pencil, MessageCircle, Check, Undo2, Info } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useHoursReview } from '../../hooks/useHoursReview.ts';
import { HOURS_REVIEW } from '../../config/hoursReview.ts';
import { HoursReviewItem, formatReviewMinutes, spParts, weekdayName } from '../../utils/hoursReview.ts';
import type { HoursReviewPerson, HoursReviewTaskInfo } from '../../services/hoursReviewService.ts';
import { projectTaskService, ProjectTask } from '../../services/projectTaskService.ts';
import LoadErrorBanner from '../ui/LoadErrorBanner.tsx';
import TaskDetailsModal from '../projects/modals/TaskDetailsModal.tsx';

// Item 285 — a lista "Horas a conferir": registros que podem estar errados (cronômetro esquecido, lançamento longo,
// sobreposição…), com o motivo de cada um. Corrigir = a janela da tarefa, na aba Tempo, com a edição do lançamento aberta
// (as mesmas permissões de sempre: o próprio, ou qualquer um para owner/admin/manager). Avisar = WhatsApp (ou copiar a
// mensagem), sem sino. "Está certo" = some da lista de quem marcou.

interface HoursReviewPanelProps {
  open: boolean;
  onClose: () => void;
  /** uma pessoa; null = o escritório inteiro (só owner/admin/manager) */
  personId: string | null;
  title: string;
  /** camada (z-index): z-50 no Dashboard; dentro do desempenho (gaveta z-[9999]) a mesma camada dela — aberto depois,
   *  fica por cima; as janelas da guarda do dia (z-[10000]) continuam acima de tudo */
  layerClassName?: string;
}

const MANAGER_ROLES = ['owner', 'admin', 'manager'];

const firstName = (name?: string | null) => (name || '').trim().split(/\s+/)[0] || 'tudo bem';

/** Telefone para o link do WhatsApp: só dígitos, com o 55 do Brasil quando vier sem ele */
const whatsappNumber = (phone?: string | null): string | null => {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits;
  return null;
};

/** Item 309: o registro ficou de uma tarefa de setor excluída — o nome e o setor vêm do próprio registro */
const keptLabel = (item: HoursReviewItem): string | null =>
  !item.log.task_id && item.log.setor_id
    ? `${(item.log.tarefa_nome || '').trim() || 'Tarefa sem nome'} (excluída) · Escritório${item.log.setor?.name ? ` · ${item.log.setor.name}` : ''}`
    : null;

const buildMessage = (item: HoursReviewItem, person: HoursReviewPerson | undefined, task: HoursReviewTaskInfo | undefined): string => {
  const s = spParts(new Date(item.log.start_time));
  const kept = keptLabel(item);
  const where = task ? `na tarefa "${task.title}"${task.project_name ? ` (${task.project_name})` : ''}` : kept ? `na tarefa "${kept}"` : 'numa tarefa';
  const hello = `Oi, ${firstName(person?.full_name)}!`;
  if (!item.log.end_time) {
    return `${hello} No Tramo, o seu cronômetro ${where} está ligado desde ${s.date} às ${s.time} (${formatReviewMinutes(item.minutes)}). Se você já parou, pode encerrar e informar a hora em que parou? Obrigado!`;
  }
  return `${hello} No Tramo, o seu registro de horas de ${s.date} ${where} ficou com ${formatReviewMinutes(item.minutes)} — ${item.reasons[0]?.label.toLowerCase()}. Pode conferir e, se estiver errado, corrigir na tarefa (aba Tempo)? Obrigado!`;
};

const HoursReviewPanel: React.FC<HoursReviewPanelProps> = ({ open, onClose, personId, title, layerClassName = 'z-50' }) => {
  const { user } = useAuth();
  const isManagerPlus = MANAGER_ROLES.includes(user?.role || '');
  const [periodDays, setPeriodDays] = useState<number>(HOURS_REVIEW.defaultPeriodDays);
  const [showLight, setShowLight] = useState(false);
  const [showDismissed, setShowDismissed] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [taskToOpen, setTaskToOpen] = useState<{ task: ProjectTask; logId: string } | null>(null);
  const review = useHoursReview({ personId, periodDays, enabled: open });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !taskToOpen) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, taskToOpen]);

  const visible = useMemo(() => {
    const base = showLight ? review.items : review.items.filter((i) => !i.light);
    return showDismissed ? [...base, ...review.dismissedItems] : base;
  }, [review.items, review.dismissedItems, showLight, showDismissed]);

  // por pessoa (no escritório inteiro): quem tem mais registros fortes primeiro
  const groups = useMemo(() => {
    const map = new Map<string, HoursReviewItem[]>();
    for (const item of visible) {
      const k = item.log.user_id || '';
      map.set(k, [...(map.get(k) || []), item]);
    }
    return Array.from(map.entries()).sort((a, b) =>
      b[1].filter((i) => !i.light).length - a[1].filter((i) => !i.light).length
      || (review.people.get(a[0])?.full_name || '').localeCompare(review.people.get(b[0])?.full_name || ''));
  }, [visible, review.people]);

  if (!open) return null;

  const dismissedKeys = new Set(review.dismissedItems.map((i) => i.key));

  const openTask = async (item: HoursReviewItem) => {
    if (!item.log.task_id) return;
    setNotice(null);
    const res = await projectTaskService.getTaskById(item.log.task_id);
    if (!res.success || !res.data) {
      setNotice('Não foi possível abrir a tarefa — tente de novo.');
      return;
    }
    setTaskToOpen({ task: res.data, logId: item.log.id });
  };

  const warn = async (item: HoursReviewItem) => {
    const person = item.log.user_id ? review.people.get(item.log.user_id) : undefined;
    const task = item.log.task_id ? review.tasks.get(item.log.task_id) : undefined;
    const message = buildMessage(item, person, task);
    const number = whatsappNumber(person?.phone);
    if (number) {
      window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
      setNotice(`Abrimos o WhatsApp com a mensagem para ${firstName(person?.full_name)}.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      setNotice(`${firstName(person?.full_name)} não tem telefone na Equipe — a mensagem foi copiada: cole numa conversa com a pessoa.`);
    } catch {
      setNotice(`Não deu para copiar. A mensagem: ${message}`);
    }
  };

  const toggleOk = async (item: HoursReviewItem) => {
    setNotice(null);
    const err = dismissedKeys.has(item.key) ? await review.undismiss(item) : await review.dismiss(item);
    if (err) setNotice(`Não foi possível guardar: ${err}`);
  };

  const closeTask = () => {
    setTaskToOpen(null);
    review.reload();
  };

  const renderItem = (item: HoursReviewItem) => {
    const s = spParts(new Date(item.log.start_time));
    const e = item.log.end_time ? spParts(new Date(item.log.end_time)) : null;
    const task = item.log.task_id ? review.tasks.get(item.log.task_id) : undefined;
    const person = item.log.user_id ? review.people.get(item.log.user_id) : undefined;
    const isMe = item.log.user_id === user?.id;
    const canEdit = isManagerPlus || isMe;
    const isDismissed = dismissedKeys.has(item.key);
    // Item 310 (Parte 1): o lançamento manual não tem horário (o início gravado é 12:00, inventado) — só o dia
    const range = item.log.is_manual
      ? null
      : e
        ? (e.dayKey === s.dayKey ? `${s.time}–${e.time}` : `${s.time} → ${e.date} ${e.time}`)
        : `${s.time} → aberto`;
    return (
      <li key={item.log.id} className={`py-3 ${isDismissed ? 'opacity-60' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-gray-800">
              <span className="font-semibold capitalize">{weekdayName(s.weekday).slice(0, 3)} {s.date}</span>
              {range && <span className="text-gray-500"> · {range}</span>}
              {item.log.is_manual && <span className="ml-1.5 text-[10px] font-bold uppercase text-amber-700 bg-amber-50 border border-amber-200 rounded px-1">manual</span>}
            </p>
            <p className="text-xs text-gray-500 truncate">
              {/* Item 309: a tarefa de setor foi excluída — o nome e o setor guardados no registro */}
              {keptLabel(item) ?? <>{task ? task.title : 'Tarefa'}{task?.project_name ? ` · ${task.project_name}` : task && !task.project_id ? ' · sem projeto' : ''}</>}
            </p>
          </div>
          <span className={`shrink-0 text-sm font-bold ${item.light ? 'text-gray-600' : 'text-amber-700'}`}>{formatReviewMinutes(item.minutes)}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {item.reasons.map((r) => (
            <span key={r.code} className={`text-[11px] rounded-full px-2 py-0.5 border ${r.light ? 'bg-gray-50 text-gray-600 border-gray-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>{r.label}</span>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {/* Item 309: sem a tarefa (excluída), não há janela para abrir — o registro fica, com "Está certo" e "Avisar" */}
          {canEdit && item.log.end_time && item.log.task_id && (
            <button type="button" onClick={() => openTask(item)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary-600 text-white hover:bg-primary-700">
              <Pencil size={13} /> Corrigir
            </button>
          )}
          {isMe && !item.log.end_time && item.log.task_id && (
            <button type="button" onClick={() => openTask(item)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary-600 text-white hover:bg-primary-700">
              <Clock size={13} /> Abrir a tarefa
            </button>
          )}
          {isManagerPlus && !isMe && (
            <button type="button" onClick={() => warn(item)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
              <MessageCircle size={13} /> Avisar {firstName(person?.full_name)}
            </button>
          )}
          <button type="button" onClick={() => toggleOk(item)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
            {isDismissed ? <><Undo2 size={13} /> Voltar a conferir</> : <><Check size={13} /> Está certo</>}
          </button>
        </div>
      </li>
    );
  };

  return createPortal(
    <>
      <div className={`fixed inset-0 ${layerClassName} flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4`} onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="bg-white w-full sm:max-w-2xl sm:rounded-2xl shadow-xl flex flex-col h-full sm:h-auto sm:max-h-[88vh]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-gray-100">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Clock size={18} className="text-amber-600 shrink-0" /> {title}</h2>
              <p className="text-xs text-gray-500 mt-0.5">Registros que podem estar errados — confira e, se precisar, corrija.</p>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg" aria-label="Fechar"><X size={20} /></button>
          </div>

          <div className="px-4 sm:px-6 py-3 border-b border-gray-100 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-600">
            <label className="flex items-center gap-2">
              Período:
              <select value={periodDays} onChange={(e) => setPeriodDays(Number(e.target.value))} className="border border-gray-200 rounded-lg px-2 py-1 bg-white text-gray-700">
                {HOURS_REVIEW.periodOptions.map((d) => <option key={d} value={d}>últimos {d} dias</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showLight} onChange={(e) => setShowLight(e.target.checked)} />
              Avisos leves ({review.lightCount})
            </label>
            {review.dismissedItems.length > 0 && (
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={showDismissed} onChange={(e) => setShowDismissed(e.target.checked)} />
                Marcados como certos ({review.dismissedItems.length})
              </label>
            )}
            <button type="button" onClick={() => setShowHow((v) => !v)} className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-700 sm:ml-auto">
              <Info size={13} /> Como é decidido
            </button>
          </div>

          {showHow && (
            <div className="px-4 sm:px-6 py-3 bg-gray-50 border-b border-gray-100 text-xs text-gray-600 space-y-1">
              <p>Entra na lista o registro que:</p>
              <ul className="list-disc pl-5 space-y-0.5">
                <li>é de cronômetro e passou de {HOURS_REVIEW.longTimerHours} h;</li>
                <li>é de cronômetro e atravessou a noite (começou num dia e terminou em outro);</li>
                <li>é um cronômetro ainda ligado há mais de {HOURS_REVIEW.openTimerHours} h;</li>
                <li>aconteceu ao mesmo tempo que outro cronômetro da mesma pessoa;</li>
                <li>é lançamento manual com mais de {HOURS_REVIEW.longManualHours} h.</li>
              </ul>
              <p><strong>Aviso leve:</strong> registro no sábado, domingo ou fora dos dias de trabalho da pessoa (Equipe → capacidade).</p>
              <p>"Está certo" tira o registro só da <strong>sua</strong> lista{isManagerPlus ? ' (a pessoa e os outros gestores continuam vendo)' : ''}. Se o registro for alterado depois, ele volta a ser conferido.</p>
            </div>
          )}

          {notice && <div className="px-4 sm:px-6 py-2 text-xs text-primary-800 bg-primary-50 border-b border-primary-100">{notice}</div>}

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-2">
            {review.error ? (
              <div className="py-4"><LoadErrorBanner what={review.error} onRetry={review.reload} /></div>
            ) : review.loading ? (
              <p className="py-10 text-center text-sm text-gray-400">Conferindo os registros…</p>
            ) : visible.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500">
                Nada a conferir nos últimos {periodDays} dias.
                {!showLight && review.lightCount > 0 ? ` (${review.lightCount} aviso${review.lightCount === 1 ? '' : 's'} leve${review.lightCount === 1 ? '' : 's'} — marque "Avisos leves" para ver.)` : ''}
              </p>
            ) : personId ? (
              <ul className="divide-y divide-gray-100">{visible.map(renderItem)}</ul>
            ) : (
              groups.map(([pid, list]) => {
                const person = review.people.get(pid);
                return (
                  <section key={pid} className="py-2">
                    <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                      {person?.full_name || 'Pessoa'}
                      {person && person.is_active === false && <span className="text-[10px] font-normal text-gray-400">(arquivada)</span>}
                      <span className="text-xs font-normal text-gray-400">· {list.length}</span>
                    </h3>
                    <ul className="divide-y divide-gray-100">{list.map(renderItem)}</ul>
                  </section>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* a janela da tarefa numa camada igual à da lista, aberta depois: fica por cima dela */}
      {taskToOpen && (
        <div className={`fixed inset-0 ${layerClassName}`}>
        <TaskDetailsModal
          isOpen
          onClose={closeTask}
          task={taskToOpen.task}
          hideDelete
          initialTab="time"
          initialEditLogId={taskToOpen.logId}
          onUpdate={(id, updates) => projectTaskService.updateTask(id, updates)}
          onDelete={async (id) => { const r = await projectTaskService.deleteTask(id); if (r.success) closeTask(); return r; }}
          onSave={closeTask}
        />
        </div>
      )}
    </>,
    document.body,
  );
};

export default HoursReviewPanel;
