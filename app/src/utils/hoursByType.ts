// Item 287 — comparativo de horas por tipo de tarefa. Cada registro de task_time_logs é classificado pela tarefa:
//   PROJETO    = a tarefa tem projeto (project_tasks.project_id)
//   ESCRITÓRIO = sem projeto, numa coluna de setor (project_tasks.column_id → project_columns.sector_id → office_sectors)
//   AVULSA     = o resto: sem projeto e sem coluna de setor — inclusive a tarefa cuja coluna de setor foi apagada (o banco
//                põe column_id nulo) e o registro cuja tarefa não se lê
//   Item 309 (decisão de 07/11/2026): o registro de uma tarefa de setor EXCLUÍDA continua ESCRITÓRIO — a tarefa não
//   existe mais (task_id nulo) e o registro guarda o setor (setor_id) e o nome da tarefa (tarefa_nome); colunas do
//   Bloco 15. Aparece no setor dele, como "nome (excluída)", sem abrir janela.
// Os minutos são os gravados no registro (duration_minutes), como no "Horas em tarefas" do desempenho — os totais batem.
// Função pura: a leitura está em services/hoursByTypeService.ts.
// Valor/hora por período (Bloco 34): o CUSTO por tipo e por pessoa também é registro a registro — cada registro pelo
// valor/hora da pessoa na data dele (utils/valorHoraPeriodo.ts); 0 ou vazio = sem valor/hora (aviso), nunca R$ 0,00.
import { diaDoRegistro } from './valorHoraPeriodo.ts';
import { PROJECT_UNAVAILABLE } from './projectLabel.ts';

export type HoursType = 'project' | 'office' | 'avulsa';

export const HOURS_TYPES: HoursType[] = ['project', 'office', 'avulsa'];

export const HOURS_TYPE_LABELS: Record<HoursType, string> = {
  project: 'Projetos',
  office: 'Escritório',
  avulsa: 'Avulsas',
};

/** Classe da cor de cada tipo (barra e bolinhas). As cores saem da cor do escritório (utils/hoursTypeColors.ts):
 *  Projetos = a cor do escritório, Escritório = um tom mais escuro dela, Avulsas = cinza. As classes .ht-* do
 *  index.css leem as variáveis que hooks/useHoursTypeColorVars.ts põe no elemento de cima (claro e escuro). */
export const HOURS_TYPE_COLORS: Record<HoursType, string> = {
  project: 'ht-project',
  office: 'ht-office',
  avulsa: 'ht-avulsa',
};

export interface TypedLog {
  id: string;
  user_id: string | null;
  task_id: string | null;
  start_time: string;
  duration_minutes: number | null;
  task: {
    id: string;
    content: string | null;
    project_id: string | null;
    column_id: string | null;
    project: { nome_project: string | null } | null;
    column: { sector_id: string | null; sector: { name: string | null; color?: string | null } | null } | null;
  } | null;
  /** Item 309: o setor e o nome da tarefa de setor já excluída (task_id nulo) — colunas do Bloco 15 */
  setor_id?: string | null;
  tarefa_nome?: string | null;
  setor?: { name: string | null; color?: string | null } | null;
}

/** Item 309: o registro ficou de uma tarefa de setor excluída (sem tarefa, com o setor guardado) */
export const isKeptSectorLog = (log: Pick<TypedLog, 'task_id' | 'setor_id'>): boolean => !log.task_id && !!log.setor_id;

/** Item 309: o nome da tarefa excluída, como aparece nos relatórios */
export const keptTaskTitle = (tarefaNome?: string | null): string => `${(tarefaNome || '').trim() || 'Tarefa sem nome'} (excluída)`;

export const classifyLog = (log: TypedLog): HoursType => {
  if (log.task?.project_id) return 'project';
  if (log.task?.column?.sector_id) return 'office';
  if (isKeptSectorLog(log)) return 'office';
  return 'avulsa';
};

export type TypeMinutes = Record<HoursType, number>;

export const emptyTypeMinutes = (): TypeMinutes => ({ project: 0, office: 0, avulsa: 0 });

export const totalTypeMinutes = (m: TypeMinutes): number => m.project + m.office + m.avulsa;

const logMinutes = (log: TypedLog): number => Math.max(0, log.duration_minutes || 0);

/** A % de cada tipo, somando 100 (maior resto). Sem minutos → null. */
export const typePercents = (m: TypeMinutes): Record<HoursType, number> | null => {
  const total = totalTypeMinutes(m);
  if (total <= 0) return null;
  const raw = HOURS_TYPES.map((t) => ({ t, exact: (m[t] / total) * 100 }));
  const out = { project: 0, office: 0, avulsa: 0 } as Record<HoursType, number>;
  raw.forEach((r) => { out[r.t] = Math.floor(r.exact); });
  let missing = 100 - HOURS_TYPES.reduce((s, t) => s + out[t], 0);
  raw
    .filter((r) => m[r.t] > 0)
    .sort((a, b) => (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)))
    .forEach((r) => { if (missing > 0) { out[r.t] += 1; missing -= 1; } });
  return out;
};

/** "12h 30m", como o desempenho */
export const formatTypeMinutes = (mins: number): string => {
  const total = Math.max(0, Math.round(mins));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return `${h}h${m > 0 ? ` ${m}m` : ''}`;
};

/** Uma tarefa dentro do detalhe, com quem lançou (pessoa → minutos) */
export interface TaskDetail {
  key: string;
  /** null = registro sem tarefa */
  taskId: string | null;
  title: string;
  minutes: number;
  records: number;
  people: { userId: string; minutes: number }[];
}

export interface DetailGroup {
  key: string;
  name: string;
  /** Item 311: a cor do setor (só nos grupos do Escritório) */
  color?: string | null;
  minutes: number;
  records: number;
  /** as tarefas do grupo, da que tem mais horas para a que tem menos */
  tasks: TaskDetail[];
}

export interface HoursByTypeSummary {
  minutes: TypeMinutes;
  /** por projeto (com as tarefas de cada um) */
  projects: DetailGroup[];
  /** por setor do Escritório (com as tarefas de cada um) */
  sectors: DetailGroup[];
  /** as tarefas avulsas */
  avulsas: TaskDetail[];
}

interface TaskAcc { detail: TaskDetail; people: Map<string, number> }
interface GroupAcc { key: string; name: string; color: string | null; minutes: number; records: number; tasks: Map<string, TaskAcc> }

const addTask = (tasks: Map<string, TaskAcc>, log: TypedLog, minutes: number) => {
  const taskId = log.task?.id ?? null;
  // Item 309: as horas de uma tarefa excluída juntam-se pelo nome dela (sem tarefa para abrir)
  const kept = !taskId && isKeptSectorLog(log);
  const key = taskId ?? (kept ? `excluida:${(log.tarefa_nome || '').trim()}` : 'sem-tarefa');
  const acc = tasks.get(key) ?? {
    detail: { key, taskId, title: taskId ? (log.task?.content || 'Tarefa sem nome') : kept ? keptTaskTitle(log.tarefa_nome) : 'Registro sem tarefa', minutes: 0, records: 0, people: [] },
    people: new Map<string, number>(),
  };
  acc.detail.minutes += minutes;
  acc.detail.records += 1;
  const who = log.user_id || '';
  acc.people.set(who, (acc.people.get(who) ?? 0) + minutes);
  tasks.set(key, acc);
};

const addTo = (map: Map<string, GroupAcc>, key: string, name: string, log: TypedLog, minutes: number, color: string | null = null) => {
  const g = map.get(key) ?? { key, name, color, minutes: 0, records: 0, tasks: new Map<string, TaskAcc>() };
  g.minutes += minutes;
  g.records += 1;
  addTask(g.tasks, log, minutes);
  map.set(key, g);
};

const byMinutes = <T extends { minutes: number }>(name: (x: T) => string) => (a: T, b: T) =>
  b.minutes - a.minutes || name(a).localeCompare(name(b), 'pt-BR');

const finishTasks = (tasks: Map<string, TaskAcc>): TaskDetail[] =>
  Array.from(tasks.values())
    .map(({ detail, people }) => ({
      ...detail,
      people: Array.from(people.entries()).map(([userId, minutes]) => ({ userId, minutes })).sort((a, b) => b.minutes - a.minutes),
    }))
    .sort(byMinutes<TaskDetail>((t) => t.title));

const finishGroups = (map: Map<string, GroupAcc>): DetailGroup[] =>
  Array.from(map.values())
    .map((g) => ({ key: g.key, name: g.name, color: g.color, minutes: g.minutes, records: g.records, tasks: finishTasks(g.tasks) }))
    .sort(byMinutes<DetailGroup>((g) => g.name));

export const summarizeHoursByType = (logs: TypedLog[]): HoursByTypeSummary => {
  const minutes = emptyTypeMinutes();
  const projects = new Map<string, GroupAcc>();
  const sectors = new Map<string, GroupAcc>();
  const avulsas = new Map<string, TaskAcc>();
  for (const log of logs) {
    const mins = logMinutes(log);
    const type = classifyLog(log);
    minutes[type] += mins;
    const task = log.task;
    if (type === 'project' && task?.project_id) {
      // Bloco 37 (V1-12): projeto que não se lê (embed nulo) = "Projeto indisponível"
      addTo(projects, task.project_id, task.project ? (task.project.nome_project || 'Projeto sem nome') : PROJECT_UNAVAILABLE, log, mins);
    } else if (type === 'office' && task?.column?.sector_id) {
      addTo(sectors, task.column.sector_id, task.column.sector?.name || 'Setor sem nome', log, mins, task.column.sector?.color ?? null);
    } else if (type === 'office' && log.setor_id) {
      // Item 309: a tarefa de setor foi excluída — as horas continuam no setor dela
      addTo(sectors, log.setor_id, log.setor?.name || 'Setor sem nome', log, mins, log.setor?.color ?? null);
    } else {
      addTask(avulsas, log, mins);
    }
  }
  return { minutes, projects: finishGroups(projects), sectors: finishGroups(sectors), avulsas: finishTasks(avulsas) };
};

/** Minutos de cada tipo por pessoa (registro sem pessoa → chave '') */
export const minutesByPerson = (logs: TypedLog[]): Map<string, TypeMinutes> => {
  const out = new Map<string, TypeMinutes>();
  for (const log of logs) {
    const key = log.user_id || '';
    const m = out.get(key) ?? emptyTypeMinutes();
    m[classifyLog(log)] += logMinutes(log);
    out.set(key, m);
  }
  return out;
};

// ── Custo por tipo (Bloco 34) ─────────────────────────────────────────────────────────────────────────────────────────

/** O valor/hora de uma pessoa num dia ('AAAA-MM-DD'); null = sem valor/hora nesse dia (utils/valorHoraPeriodo.ts). */
export type ValorNaData = (userId: string, dia: string) => number | null;

export interface TypeCosts {
  /** o custo de cada tipo; null = nenhum registro desse tipo tinha valor/hora na data (a tela mostra "sem valor/hora") */
  costs: Record<HoursType, number | null>;
  /** registros com minutos e SEM valor/hora na data (contam R$ 0,00) */
  semValor: number;
  /** registros com minutos e com valor/hora na data */
  comValor: number;
}

export const emptyTypeCosts = (): TypeCosts => ({ costs: { project: null, office: null, avulsa: null }, semValor: 0, comValor: 0 });

const addCost = (acc: TypeCosts, log: TypedLog, valorNaData: ValorNaData) => {
  const minutes = logMinutes(log);
  if (minutes <= 0) return;
  const valor = valorNaData(log.user_id || '', diaDoRegistro(log.start_time));
  if (valor === null) { acc.semValor += 1; return; }
  const type = classifyLog(log);
  acc.costs[type] = (acc.costs[type] ?? 0) + (minutes / 60) * valor;
  acc.comValor += 1;
};

/** O custo de cada tipo, registro a registro, pelo valor/hora da pessoa na data de cada um. */
export const costsByType = (logs: TypedLog[], valorNaData: ValorNaData): TypeCosts => {
  const acc = emptyTypeCosts();
  for (const log of logs) addCost(acc, log, valorNaData);
  return acc;
};

/** O custo por tipo de cada pessoa (registro sem pessoa → chave '') */
export const costsByPerson = (logs: TypedLog[], valorNaData: ValorNaData): Map<string, TypeCosts> => {
  const out = new Map<string, TypeCosts>();
  for (const log of logs) {
    const key = log.user_id || '';
    const acc = out.get(key) ?? emptyTypeCosts();
    addCost(acc, log, valorNaData);
    out.set(key, acc);
  }
  return out;
};

/** A soma dos tipos; null quando nenhum registro tinha valor/hora (= "sem valor/hora", não R$ 0,00). */
export const totalTypeCosts = (c: TypeCosts): number | null =>
  c.comValor > 0 ? HOURS_TYPES.reduce((s, t) => s + (c.costs[t] ?? 0), 0) : null;
