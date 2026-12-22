import React, { useEffect, useRef, useState } from 'react';
import { TIMER_NOTICE_EVENT, TIMER_STARTED_EVENT, TimerNoticeDetail } from '../../utils/dayStateEvents.ts';

const DEFAULT_VISIBLE_MS = 6000;

// Item 234 — aviso discreto (toast) de cronômetro/dia: "Tarefa X pausada (1h20). O dia continua contando.",
// "Dia retomado.", "Dia encerrado. [Desfazer]" etc. Disparado por showTimerNotice(); some sozinho.
// Com `actionLabel`/`onAction` mostra um botão (ex.: "Desfazer", visível ~8 s).
const TimerNotice: React.FC = () => {
  const [notice, setNotice] = useState<TimerNoticeDetail | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissOnTimerStartRef = useRef(false); // o aviso atual some se a pessoa ligar um cronômetro (Item 239)

  useEffect(() => {
    const onNotice = (e: Event) => {
      const detail = (e as CustomEvent<TimerNoticeDetail>).detail;
      if (!detail?.message) return;
      dismissOnTimerStartRef.current = !!detail.dismissOnTimerStart;
      setNotice(detail);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => setNotice(null), detail.durationMs ?? DEFAULT_VISIBLE_MS);
    };
    const onTimerStarted = () => {
      if (!dismissOnTimerStartRef.current) return;
      dismissOnTimerStartRef.current = false;
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setNotice(null);
    };
    window.addEventListener(TIMER_NOTICE_EVENT, onNotice);
    window.addEventListener(TIMER_STARTED_EVENT, onTimerStarted);
    return () => {
      window.removeEventListener(TIMER_NOTICE_EVENT, onNotice);
      window.removeEventListener(TIMER_STARTED_EVENT, onTimerStarted);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (!notice) return null;

  const handleAction = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    const action = notice.onAction;
    setNotice(null);
    action?.();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-24 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] flex items-center gap-3 px-4 py-2 rounded-lg bg-gray-900/90 text-white text-xs font-medium shadow-lg"
    >
      <span>{notice.message}</span>
      {notice.actionLabel && notice.onAction && (
        <button
          type="button"
          onClick={handleAction}
          className="shrink-0 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white font-bold underline-offset-2 transition-colors"
        >
          {notice.actionLabel}
        </button>
      )}
    </div>
  );
};

export default TimerNotice;
