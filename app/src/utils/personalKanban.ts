// "Meu Kanban" (12/11/2026): as regras puras — as etiquetas, a ordem, o checklist e as datas da repetição.
import type { PersonalCard, PersonalCardColor, PersonalColumn, PersonalRepeat, PersonalRepeatFrequency, PersonalSeries } from '../types/personalKanban.ts';
import { formatStoredDay } from './dateOnly.ts';

/** As etiquetas dos cartões, na ordem do seletor: o nome que a tela mostra, a cor e o fundo claro (calendário). */
export const PERSONAL_CARD_COLORS: { id: PersonalCardColor; label: string; hex: string; soft: string }[] = [
    { id: 'cinza', label: 'Cinza', hex: '#6B7280', soft: '#F3F4F6' },
    { id: 'azul', label: 'Azul', hex: '#3B82F6', soft: '#EFF6FF' },
    { id: 'verde', label: 'Verde', hex: '#10B981', soft: '#ECFDF5' },
    { id: 'amarelo', label: 'Amarelo', hex: '#F59E0B', soft: '#FFFBEB' },
    { id: 'vermelho', label: 'Vermelho', hex: '#EF4444', soft: '#FEF2F2' },
    { id: 'roxo', label: 'Roxo', hex: '#8B5CF6', soft: '#F5F3FF' },
];

export const personalColor = (color: PersonalCardColor | null | undefined) =>
    PERSONAL_CARD_COLORS.find((c) => c.id === color) || null;

export const sortColumns = (columns: PersonalColumn[]): PersonalColumn[] => [...columns].sort((a, b) => a.position - b.position);

/** Os cartões de uma coluna, na ordem da tela: os pendentes pela posição e, no fim, os concluídos (decisão do Pedro de
 *  12/11/2026 — reabrir devolve o cartão ao lugar dele entre os pendentes, porque a posição não muda). */
export const cardsOfColumn = (cards: PersonalCard[], columnId: string): PersonalCard[] =>
    cards.filter((c) => c.column_id === columnId).sort((a, b) => (a.done_at ? 1 : 0) - (b.done_at ? 1 : 0) || a.position - b.position);

/** O checklist do cartão: quantos marcados de quantos (o contador "2/5" no cartão da coluna). */
export const checklistProgress = (card: PersonalCard): { done: number; total: number } => ({
    done: card.checklist.filter((i) => i.done).length,
    total: card.checklist.length,
});

// ---------------------------------------------------------------------------------------------------------------------
// A repetição. A mesma escolha das tarefas avulsas (diária, semanal, mensal; termina nunca, numa data ou depois de N
// vezes), mas um cartão de cada vez: a próxima nasce quando a pessoa conclui a atual. As contas são com o dia puro
// ('YYYY-MM-DD', em UTC só para somar dias), sem hora — o cartão não tem hora.
// ---------------------------------------------------------------------------------------------------------------------

export const REPEAT_FREQUENCIES: { id: PersonalRepeatFrequency; label: string; every: string }[] = [
    { id: 'daily', label: 'Diária', every: 'todo dia' },
    { id: 'weekly', label: 'Semanal', every: 'toda semana' },
    { id: 'monthly', label: 'Mensal', every: 'todo mês' },
];

const toUTC = (iso: string): Date => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
};
const fromUTC = (d: Date): string => d.toISOString().slice(0, 10);
const daysInMonthUTC = (year: number, month0: number) => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();

/** O dia seguinte da série: +1 dia, +7 dias ou o mês seguinte no dia da série (31 → 28/29 em fevereiro → 31 em março). */
export const stepRepeatDate = (iso: string, frequency: PersonalRepeatFrequency, anchorDay: number): string => {
    const d = toUTC(iso);
    if (frequency === 'daily') d.setUTCDate(d.getUTCDate() + 1);
    else if (frequency === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
    else {
        const y = d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0);
        const m = (d.getUTCMonth() + 1) % 12;
        return fromUTC(new Date(Date.UTC(y, m, Math.min(anchorDay, daysInMonthUTC(y, m)))));
    }
    return fromUTC(d);
};

/** A série ainda deixa nascer um cartão nesta data, sendo o (created + 1)º? */
const cabeNaSerie = (s: PersonalRepeat, iso: string, jaNascidos: number): boolean => {
    if (s.end_type === 'until_date' && s.end_date && iso > s.end_date) return false;
    if (s.end_type === 'after_count' && s.end_count != null && jaNascidos >= s.end_count) return false;
    return true;
};

/**
 * A data do próximo cartão da série, a partir da data do atual: o passo seguinte, pulando os dias que já passaram (quem
 * conclui atrasado não recebe uma fila de cartões vencidos — os dias pulados não contam nas "N vezes"). null = acabou.
 */
export const nextRepeatDate = (s: PersonalSeries, fromIso: string, todayIso: string): string | null => {
    let d = stepRepeatDate(fromIso, s.frequency, s.anchor_day);
    while (d < todayIso) d = stepRepeatDate(d, s.frequency, s.anchor_day);
    return cabeNaSerie(s, d, s.created_count) ? d : null;
};

/**
 * As datas que a série ainda vai ter depois do cartão atual (a prévia no Calendário), até `untilIso` e no máximo `max`.
 * Não nascem como cartões: aparecem só no Calendário da pessoa, em tom claro.
 */
export const previewRepeatDates = (s: PersonalSeries, currentIso: string, todayIso: string, untilIso: string, max = 400): string[] => {
    const out: string[] = [];
    let d = nextRepeatDate(s, currentIso, todayIso);
    let nascidos = s.created_count;
    while (d && d <= untilIso && out.length < max) {
        out.push(d);
        nascidos += 1;
        const seguinte = stepRepeatDate(d, s.frequency, s.anchor_day);
        d = cabeNaSerie(s, seguinte, nascidos) ? seguinte : null;
    }
    return out;
};

/** "Repete toda semana · até 20/12/2026" — o resumo da série no cartão e no Calendário. */
export const repeatSummary = (r: PersonalRepeat): string => {
    const every = REPEAT_FREQUENCIES.find((f) => f.id === r.frequency)?.every || '';
    const fim = r.end_type === 'until_date' && r.end_date ? ` · até ${formatStoredDay(r.end_date)}`
        : r.end_type === 'after_count' && r.end_count ? ` · ${r.end_count} ${r.end_count === 1 ? 'vez' : 'vezes'}` : '';
    return `Repete ${every}${fim}`;
};

/** O cartão atual de uma série: o de número mais alto (os anteriores já foram concluídos ou ficaram para trás). */
export const currentCardOfSeries = (cards: PersonalCard[], seriesId: string): PersonalCard | null =>
    cards.filter((c) => c.series_id === seriesId).sort((a, b) => (b.occurrence ?? 0) - (a.occurrence ?? 0))[0] || null;

// ---------------------------------------------------------------------------------------------------------------------
// O horário (pedido do Pedro, 12/11/2026, à noite; Bloco 47): opcional, como nas tarefas — sem horário o cartão fica no dia
// inteiro; com horário (o início e o fim, a hora do relógio), aparece no bloco da hora do Calendário. A janela sugere o fim
// uma hora depois do início (no máximo 23:59 — o horário é de um dia só).
// ---------------------------------------------------------------------------------------------------------------------

/** 'HH:MM' a partir do que o banco devolve ('HH:MM:SS') ou do campo da tela; null se vazio ou inválido. */
export const hhmm = (t: string | null | undefined): string | null => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
    if (!m) return null;
    const h = Number(m[1]), mi = Number(m[2]);
    return h <= 23 && mi <= 59 ? `${String(h).padStart(2, '0')}:${m[2]}` : null;
};

/** O fim sugerido: uma hora depois do início, no mesmo dia (no máximo 23:59). */
export const oneHourAfter = (start: string): string => {
    const [h, m] = start.split(':').map(Number);
    const total = Math.min(h * 60 + m + 60, 23 * 60 + 59);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** "09:00–10:00" (ou '' sem horário). */
export const cardTimeLabel = (c: { start_time: string | null; end_time: string | null }): string =>
    c.start_time && c.end_time ? `${c.start_time}–${c.end_time}` : '';

/** Como o cartão pessoal aparece no Calendário: o cartão, o concluído ou a prévia de uma próxima repetição. */
export type PersonalCalendarKind = 'card' | 'done' | 'preview';

/** A segunda linha do cartão pessoal no Calendário (onde a tarefa diz o projeto) — 12/11, à noite: sem o "só você vê". */
export const personalCalendarLabel = (kind: PersonalCalendarKind | undefined): string =>
    kind === 'preview' ? 'Meu Kanban · próxima repetição' : 'Meu Kanban';
