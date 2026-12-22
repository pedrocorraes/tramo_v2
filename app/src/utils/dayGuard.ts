// Cronômetro "longo" (Item 234/D): mais de 8h ligado OU ligado em dia anterior. ÚNICO lugar do limite —
// usado pelo DayGuard (cronômetro esquecido), pelo aviso ao parar do TaskDetailsModal (Item 228),
// pelo Play (outro cronômetro longo) e pelo Pausar do Header.
export const STALE_TIMER_MINUTES = 480;
export const DEFAULT_EXIT_WARNING_INTERVAL_MIN = 30;    // padrão do aviso de saída (configurável por pessoa, Item 231)

export const localDateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const isSameLocalDay = (a: Date, b: Date) => localDateKey(a) === localDateKey(b);

// Fim do expediente do dia de `day` (endHour = office_business_hours.end_hour; 24 = meia-noite seguinte)
export const endOfBusinessDay = (day: Date, endHour: number) => {
  const d = new Date(day);
  d.setHours(endHour, 0, 0, 0);
  return d;
};

export const isLongTimer = (startIso: string, now: Date = new Date()) => {
  const start = new Date(startIso);
  return (now.getTime() - start.getTime()) / 60000 > STALE_TIMER_MINUTES || !isSameLocalDay(start, now);
};

// Sugestão de duração para o aviso de cronômetro esquecido = até o fim do expediente do dia em que foi
// ligado (mesmo critério do auto-stop do Item 228), nunca maior que o tempo decorrido
export const suggestedStaleMinutes = (startIso: string, now: Date, endHour: number) => {
  const start = new Date(startIso);
  const elapsedMin = Math.round((now.getTime() - start.getTime()) / 60000);
  const untilEod = Math.round((endOfBusinessDay(start, endHour).getTime() - start.getTime()) / 60000);
  return { elapsedMin, suggestedMin: Math.max(1, Math.min(untilEod, elapsedMin)) };
};

// 80 → "1h20", 45 → "45min", 120 → "2h"
export const formatTimerMinutes = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h === 0 ? `${m}min` : `${h}h${m > 0 ? String(m).padStart(2, '0') : ''}`;
};

// HH:MM:SS (contadores ao vivo do Header, do widget e da lista "Equipe agora")
export const formatClock = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const greetingFor = (d: Date) => {
  const h = d.getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
};
