// Evento que avisa o DayGuard que timer/turno mudou (start/stop/delete de timer, clockIn/clockOut)
export const DAY_STATE_EVENT = 'tramo:day-state-changed';

// Item 234 — aviso discreto (toast) mostrado pelo TimerNotice. detail: TimerNoticeDetail
export const TIMER_NOTICE_EVENT = 'tramo:timer-notice';
// Item 234 — pede ao DayGuard o modal de ajuste de um cronômetro "longo". detail: OpenTimer
export const REVIEW_LONG_TIMER_EVENT = 'tramo:review-long-timer';

// Item 239 — um cronômetro de tarefa foi ligado (fecha o aviso "Continuar tarefa", se ainda estiver na tela).
// Item 278.8: também responde a pergunta "Voltar para a tarefa X?" do cabeçalho.
export const TIMER_STARTED_EVENT = 'tramo:timer-started';

// Item 278.8 (f) — pede ao cabeçalho a janela de pausa (status da tarefa). detail: PauseChoiceRequest
export const PAUSE_CHOICE_EVENT = 'tramo:pause-choice';

export interface PauseChoiceRequest {
  taskId: string;
  title: string;
  status?: string | null;
  minutes: number;
  endedShiftId?: string; // o dia foi encerrado junto: a janela traz o "Desfazer encerramento"
}

export const requestPauseChoice = (detail: PauseChoiceRequest) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PAUSE_CHOICE_EVENT, { detail }));
};

export const notifyDayStateChanged = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DAY_STATE_EVENT));
};

export const notifyTimerStarted = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(TIMER_STARTED_EVENT));
};

export interface TimerNoticeDetail {
  message: string;
  actionLabel?: string;        // botão opcional do aviso (ex.: "Desfazer")
  onAction?: () => void;
  durationMs?: number;         // padrão: 6 s
  dismissOnTimerStart?: boolean; // some se a pessoa ligar um cronômetro (Item 239)
}

export const showTimerNotice = (message: string, options?: Omit<TimerNoticeDetail, 'message'>) => {
  const detail: TimerNoticeDetail = { message, ...options };
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TIMER_NOTICE_EVENT, { detail }));
};

export const requestLongTimerReview = (timer: unknown) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(REVIEW_LONG_TIMER_EVENT, { detail: timer }));
};
