export interface DateChangeInfo {
  originalDate: string;
  newDate: string;
  originalDay: number;
  newDay: number;
  originalMonth: number;
  newMonth: number;
  originalYear: number;
  newYear: number;
  dayChanged: boolean;
  monthChanged: boolean;
  yearChanged: boolean;
  movedBackward: boolean;
  movedForward: boolean;
  onlyDayChanged: boolean;
}

export function parseDateString(dateStr: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

export function detectDateChange(originalDate: string, newDate: string): DateChangeInfo {
  const orig = parseDateString(originalDate);
  const newD = parseDateString(newDate);

  const originalMonthNum = orig.year * 12 + orig.month;
  const newMonthNum = newD.year * 12 + newD.month;

  const dayChanged = orig.day !== newD.day;
  const monthChanged = orig.month !== newD.month;
  const yearChanged = orig.year !== newD.year;

  const movedBackward = newMonthNum < originalMonthNum;
  const movedForward = newMonthNum > originalMonthNum;

  const onlyDayChanged = dayChanged && !monthChanged && !yearChanged;

  return {
    originalDate,
    newDate,
    originalDay: orig.day,
    newDay: newD.day,
    originalMonth: orig.month,
    newMonth: newD.month,
    originalYear: orig.year,
    newYear: newD.year,
    dayChanged,
    monthChanged,
    yearChanged,
    movedBackward,
    movedForward,
    onlyDayChanged
  };
}

export function calculateGapMonthsList(
  newDate: string,
  originalDate: string
): { month: number; year: number; label: string }[] {
  const newD = parseDateString(newDate);
  const orig = parseDateString(originalDate);

  const newMonthNum = newD.year * 12 + newD.month;
  const origMonthNum = orig.year * 12 + orig.month;

  if (newMonthNum >= origMonthNum) {
    return [];
  }

  const monthNames = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const gapMonths: { month: number; year: number; label: string }[] = [];

  let mesAtual = newD.month;
  let anoAtual = newD.year;

  while (anoAtual * 12 + mesAtual < origMonthNum) {
    gapMonths.push({
      month: mesAtual,
      year: anoAtual,
      label: `${monthNames[mesAtual]}/${anoAtual}`
    });

    mesAtual++;
    if (mesAtual > 12) {
      mesAtual = 1;
      anoAtual++;
    }
  }

  return gapMonths;
}

export function calculateMonthsToBeRemoved(
  originalDate: string,
  newDate: string
): { month: number; year: number; label: string }[] {
  const orig = parseDateString(originalDate);
  const newD = parseDateString(newDate);

  const origMonthNum = orig.year * 12 + orig.month;
  const newMonthNum = newD.year * 12 + newD.month;

  if (newMonthNum <= origMonthNum) {
    return [];
  }

  const monthNames = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const monthsToRemove: { month: number; year: number; label: string }[] = [];

  let mesAtual = orig.month;
  let anoAtual = orig.year;

  while (anoAtual * 12 + mesAtual < newMonthNum) {
    monthsToRemove.push({
      month: mesAtual,
      year: anoAtual,
      label: `${monthNames[mesAtual]}/${anoAtual}`
    });

    mesAtual++;
    if (mesAtual > 12) {
      mesAtual = 1;
      anoAtual++;
    }
  }

  return monthsToRemove;
}

export function formatDateBR(dateStr: string): string {
  const { year, month, day } = parseDateString(dateStr);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

export function getMonthYearLabel(dateStr: string): string {
  const monthNames = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const { year, month } = parseDateString(dateStr);
  return `${monthNames[month]} de ${year}`;
}
