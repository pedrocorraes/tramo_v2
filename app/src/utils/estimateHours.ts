// Meta/Estimativa em HORAS E MINUTOS (Item 240). O banco continua guardando horas decimais (`estimated_hours`,
// NUMERIC(5,2)); a tela mostra e edita horas + minutos. Mesma conversão que nasceu no TimeTrackerCard do
// TaskDetailsModal (Item 128), agora compartilhada com o editor de templates.

// decimal → horas + minutos, arredondando ao minuto mais próximo (1,5 → 1h30; 1,83 → 1h50; 0,33 → 0h20)
export const splitEstimate = (decimalHours: number | string | null | undefined): { hours: number; minutes: number } => {
  const decimal = typeof decimalHours === 'string' ? parseFloat(decimalHours) : decimalHours;
  const totalMinutes = Math.round((decimal || 0) * 60);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
};

// horas + minutos → decimal com 2 casas (é o que cabe no NUMERIC(5,2)); minutos limitados a 0–59, horas a ≥ 0.
// 1h50 → 1,83: o erro máximo gravado é de 12 s e a volta (splitEstimate) recupera o minuto exato.
export const joinEstimate = (hours: number, minutes: number): number => {
  const safeHours = Math.max(0, Math.floor(hours) || 0);
  const safeMinutes = Math.min(59, Math.max(0, Math.floor(minutes) || 0));
  return Math.round((safeHours + safeMinutes / 60) * 100) / 100;
};

// O que digitar no campo "h" / no campo "min" faz com o decimal atual (campo vazio ou inválido vale 0)
export const estimateAfterHoursInput = (currentDecimal: number, raw: string): number => {
  const newHours = parseInt(raw, 10);
  return joinEstimate(isNaN(newHours) ? 0 : newHours, splitEstimate(currentDecimal).minutes);
};

export const estimateAfterMinutesInput = (currentDecimal: number, raw: string): number => {
  const newMinutes = parseInt(raw, 10);
  return joinEstimate(splitEstimate(currentDecimal).hours, isNaN(newMinutes) ? 0 : newMinutes);
};

// Horas decimais para texto curto: 40 → "40h"; 37,5 → "37h30"; 149,32 → "149h19" (Item 241)
export const formatHoursShort = (decimalHours: number | string | null | undefined): string => {
  const { hours, minutes } = splitEstimate(decimalHours);
  return `${hours}h${minutes > 0 ? String(minutes).padStart(2, '0') : ''}`;
};
