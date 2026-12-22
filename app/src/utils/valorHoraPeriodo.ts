import { localISODate, parseTimestamp, storedDayISO } from './dateOnly.ts';
import { valorHoraNaoConfigurado } from './valorHora.ts';

// Valor/hora por período (Bloco 34) — a regra PURA (sem Supabase) de qual valor/hora vale em cada dia:
//   - a pessoa SEM nenhum período usa profiles.valor_hora (valorAtual), como hoje;
//   - com períodos, o registro de um dia usa o período mais recente com vale_a_partir_de <= dia;
//   - registro ANTERIOR ao primeiro período usa o primeiro (o valor mais antigo conhecido vale para trás — escolha
//     conservadora, anotada: assim nenhum custo some ao cadastrar o primeiro período com uma data recente);
//   - 0 ou vazio = "sem valor/hora" (null) em TODAS as telas de custo (a regra de utils/valorHora.ts).
// O dia de cada registro de horas é o dia de start_time no fuso local (São Paulo) — utils/dateOnly.ts.
// Quem lê o histórico é services/hourlyRateService.ts; aqui só a conta.

export interface HourlyRatePeriod {
  valor_hora: number | string | null;
  /** 'AAAA-MM-DD' (ou um timestamp desse dia — só o dia conta) */
  vale_a_partir_de: string;
}

export interface LogComDia {
  start_time: string;
  duration_minutes: number | null | undefined;
}

/** O dia ('AAAA-MM-DD', fuso local) de um registro de horas, pelo start_time. */
export const diaDoRegistro = (startTime: string): string => {
  const d = parseTimestamp(startTime);
  return isNaN(d.getTime()) ? '' : localISODate(d);
};

const comDia = (periodos: HourlyRatePeriod[] | null | undefined) =>
  (periodos ?? [])
    .map((p) => ({ dia: storedDayISO(p.vale_a_partir_de), valor: p.valor_hora }))
    .filter((p) => p.dia !== '')
    .sort((a, b) => a.dia.localeCompare(b.dia));

const valorOuNulo = (valor: unknown): number | null => (valorHoraNaoConfigurado(valor) ? null : Number(valor));

/** O valor/hora que vale no `dia` ('AAAA-MM-DD'); null = sem valor/hora nesse dia. */
export const valorHoraNaData = (
  periodos: HourlyRatePeriod[] | null | undefined,
  valorAtual: number | string | null | undefined,
  dia: string
): number | null => {
  const lista = comDia(periodos);
  if (lista.length === 0) return valorOuNulo(valorAtual);
  let escolhido = lista[0]; // antes do primeiro período: o primeiro
  for (const p of lista) {
    if (p.dia <= dia) escolhido = p;
    else break;
  }
  return valorOuNulo(escolhido.valor);
};

/** O período que vale hoje (o mais recente até hoje; antes do primeiro, o primeiro), ou null sem períodos. */
export const periodoVigente = <T extends HourlyRatePeriod>(periodos: T[] | null | undefined, hoje: string = localISODate()): T | null => {
  const lista = (periodos ?? []).filter((p) => storedDayISO(p.vale_a_partir_de) !== '')
    .slice()
    .sort((a, b) => storedDayISO(a.vale_a_partir_de).localeCompare(storedDayISO(b.vale_a_partir_de)));
  if (lista.length === 0) return null;
  let escolhido = lista[0];
  for (const p of lista) {
    if (storedDayISO(p.vale_a_partir_de) <= hoje) escolhido = p;
    else break;
  }
  return escolhido;
};

/** O custo de um registro (duração × valor/hora do dia dele); null = sem valor/hora na data. */
export const custoDoRegistro = (
  log: LogComDia,
  periodos: HourlyRatePeriod[] | null | undefined,
  valorAtual: number | string | null | undefined
): number | null => {
  const valor = valorHoraNaData(periodos, valorAtual, diaDoRegistro(log.start_time));
  if (valor === null) return null;
  return (Math.max(0, log.duration_minutes || 0) / 60) * valor;
};

export interface SomaCustos {
  /** a soma dos registros COM valor na data */
  custo: number;
  /** registros com minutos e SEM valor/hora na data (contam R$ 0,00) */
  semValor: number;
  /** registros com minutos e com valor na data */
  comValor: number;
}

/** Soma o custo de uma lista de registros, registro a registro, contando os que ficaram sem valor na data. */
export const somarCustoRegistros = (
  logs: LogComDia[],
  periodos: HourlyRatePeriod[] | null | undefined,
  valorAtual: number | string | null | undefined
): SomaCustos => {
  const out: SomaCustos = { custo: 0, semValor: 0, comValor: 0 };
  for (const log of logs) {
    const minutos = Math.max(0, log.duration_minutes || 0);
    if (minutos <= 0) continue;
    const c = custoDoRegistro(log, periodos, valorAtual);
    if (c === null) out.semValor += 1;
    else { out.custo += c; out.comValor += 1; }
  }
  return out;
};

/** "N registro(s) sem valor/hora na data" — o aviso das telas de custo. */
export const avisoSemValorNaData = (semValor: number): string =>
  semValor === 1 ? '1 registro sem valor/hora na data' : `${semValor} registros sem valor/hora na data`;
