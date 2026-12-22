// Item 280 (Fase 3) — aniversários de hoje e dos próximos 7 dias, a partir das datas de nascimento que já existem
// (cliente: clients.data_nascimento; integrantes do projeto: projects.team_members[].dataNascimento). Só cálculo, sem banco.

export interface BirthdayPerson {
  key: string;
  name: string;
  birthDate: string;                 // como está guardada ("AAAA-MM-DD" ou "DD/MM/AAAA")
  kind: 'client' | 'member' | 'team';   // 'team' = pessoa da equipe (Item 281: só nome e dia, sem idade)
  link: string;                      // atalho para o cadastro ('' = sem atalho)
  context?: string;                  // "Residência Lemos · esposa" (integrante) ou vazio (cliente)
}

export interface UpcomingBirthday extends BirthdayPerson {
  day: number;
  month: number;
  daysUntil: number;                 // 0 = hoje
  age: number | null;                // idade que faz (null sem ano)
  label: string;                     // "Hoje", "Amanhã", "sexta, 24/10"
}

export const BIRTHDAY_WINDOW_DAYS = 7;

/** Dia e mês (e ano, se houver) de "AAAA-MM-DD", "DD/MM/AAAA" ou "DD/MM". */
export const parseBirthDate = (value?: string | null): { day: number; month: number; year: number | null } | null => {
  const v = (value || '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(v);
  if (m) return { day: Number(m[1]), month: Number(m[2]), year: m[3] ? Number(m[3]) : null };
  return null;
};

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // fevereiro com 29: o 29/02 é válido
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const atMidnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Próxima ocorrência do aniversário a partir de hoje (29/02 cai em 28/02 nos anos sem 29). */
const nextOccurrence = (day: number, month: number, today: Date): Date => {
  const make = (year: number) => {
    const d = day === 29 && month === 2 && !isLeap(year) ? 28 : day;
    return new Date(year, month - 1, d);
  };
  const thisYear = make(today.getFullYear());
  return thisYear >= today ? thisYear : make(today.getFullYear() + 1);
};

export const upcomingBirthdays = (people: BirthdayPerson[], now: Date = new Date(), windowDays: number = BIRTHDAY_WINDOW_DAYS): UpcomingBirthday[] => {
  const today = atMidnight(now);
  const out: UpcomingBirthday[] = [];
  for (const p of people) {
    const parsed = parseBirthDate(p.birthDate);
    if (!parsed || parsed.month < 1 || parsed.month > 12 || parsed.day < 1 || parsed.day > DAYS_IN_MONTH[parsed.month - 1]) continue;
    const next = nextOccurrence(parsed.day, parsed.month, today);
    const daysUntil = Math.round((next.getTime() - today.getTime()) / 86_400_000);
    if (daysUntil < 0 || daysUntil > windowDays) continue;
    // Item 281 (Q-PE.2): a idade de quem é da equipe não aparece. Bloco 36 (decisão do Pedro, 10/11/2026): o Dashboard
    // não mostra idade para NINGUÉM — nem cliente, nem integrante; o campo fica sempre nulo (o ano nem chega mais do banco
    // para os clientes e a equipe).
    const age = null;
    const label = daysUntil === 0 ? 'Hoje' : daysUntil === 1 ? 'Amanhã'
      : `${WEEKDAYS[next.getDay()]}, ${String(next.getDate()).padStart(2, '0')}/${String(next.getMonth() + 1).padStart(2, '0')}`;
    out.push({ ...p, day: parsed.day, month: parsed.month, daysUntil, age, label });
  }
  return out.sort((a, b) => a.daysUntil - b.daysUntil || a.name.localeCompare(b.name, 'pt-BR'));
};
