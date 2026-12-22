import { addDays, startOfDay } from 'date-fns';
import type { ProfileRecord } from '../services/teamService.ts';
import { scheduleSpan, scheduledHoursInRange } from '../services/taskEstimateService.ts';
import { expectedMinutesBetween } from './workShifts.ts';

// Item 288 — a carga de cada pessoa (Dashboard → "Monitoramento de Carga da Equipe" e a barra de cada pessoa na Central
// de Tarefas). Forma A da investigação (tramo_investigacao_carga_equipe.md), com as decisões do Pedro (26/10/2026):
//   Período      = hoje + os próximos dias da janela (1 semana = hoje e os 6 dias seguintes).
//   Ocupação     = só as horas AGENDADAS que caem DENTRO do período ("Tempo programado" dos agendamentos: o principal e
//                  os blocos, recortados no período, nos dias e na jornada do responsável). A carga NÃO usa a estimativa
//                  (2º ajuste, decisão do Pedro): a estimativa nasce no modelo e serve ao custo e à aba Horas do projeto.
//   Capacidade   = a do mesmo período: capacidade semanal ÷ dias de trabalho por semana × dias de trabalho da pessoa
//                  dentro do período (sem capacidade = 40 h; sem dias = segunda a sexta, como o padrão do perfil).
//   %            = ocupação ÷ capacidade; Tranquilo até 50%, Moderado acima de 50%, Cheio a partir de 85%.
//   A reagendar  = não concluída e o último agendamento terminou antes de hoje: FORA da %, só a QUANTIDADE (o que já
//                  passou não é carga do período), com o motivo ("agendamento terminou em 21/10"; "em Revisão 02 — sem
//                  agendamento para esta rodada").
//   Atrasada     = Prazo final já passado e não concluída (selo vermelho na lista) — atraso de verdade, à parte do agendamento.
//   Fora         = Concluída e Standby; tarefa cujo agendamento começa depois do período.
//   Pessoas      = o agendamento é da TAREFA (não há horas por pessoa no banco): o responsável principal e cada
//                  colaborador contam as horas inteiras, cada um na sua % (a parte de colaborador aparece à parte);
//                  quem está só num item de checklist não recebe horas nem conta tarefa ("N itens de checklist").
//   Tarefas ativas = as agendadas no período + as sem data (mostradas separadas); sem Standby, sem as a reagendar
//                  (coluna própria) e sem itens de checklist.
// Cada pessoa leva a lista das tarefas que entraram na conta (`entries`), com o motivo — a tela abre ao clicar.

export const LOAD_DEFAULT_WEEKLY_HOURS = 40;
export const LOAD_DEFAULT_WORK_DAYS = [1, 2, 3, 4, 5];
export const LOAD_TRANQUILO_MAX = 50;
export const LOAD_CHEIO_MIN = 85;

export type LoadLevel = 'tranquilo' | 'moderado' | 'cheio';
export const LOAD_LEVEL_LABELS: Record<LoadLevel, string> = { tranquilo: 'Tranquilo', moderado: 'Moderado', cheio: 'Cheio' };
export const loadLevel = (percent: number): LoadLevel =>
  percent >= LOAD_CHEIO_MIN ? 'cheio' : percent > LOAD_TRANQUILO_MAX ? 'moderado' : 'tranquilo';

export interface LoadTask {
  id: string;
  content?: string | null;
  status?: string | null;
  task_status?: string | null;
  completed?: boolean | null;
  assignee_id?: string | null;
  collaborator_ids?: string[] | null;
  start_date?: string | null;
  due_date?: string | null;
  /** Prazo final (data) */
  deadline_date?: string | null;
  /** rodada de revisão atual (0 = original) */
  revision_count?: number | null;
  project_id?: string | null;
  column_id?: string | null;
  project?: { nome_project?: string | null } | null;
  column?: { sector_id?: string | null; sector?: { name?: string | null } | null } | null;
  /** item de checklist mostrado como tarefa (Dashboard: is_checklist; Central de Tarefas: is_checklist_item) */
  is_checklist?: boolean;
  is_checklist_item?: boolean;
}

/** Agendamento adicional; revision_number < revision_count = agendamento de uma rodada anterior, guardado ao entrar em revisão */
export interface LoadBlock { start_time: string; end_time: string; revision_number?: number | null }

export interface LoadPeriod { from: Date; to: Date; days: number }

/** Hoje (desde a meia-noite) e os próximos dias, até completar `days` dias */
export const loadPeriod = (days: number, now: Date = new Date()): LoadPeriod => {
  const from = startOfDay(now);
  return { from, to: addDays(from, days), days };
};

export const isChecklistEntry = (t: LoadTask): boolean => !!(t.is_checklist || t.is_checklist_item);

/** O status que vale, como o Dashboard e a Central sempre leram (status e task_status andam juntos) */
export const normalizedTaskStatus = (t: LoadTask): string => {
  if (t.completed || t.task_status === 'done') return 'done';
  if (t.task_status) return t.task_status;
  if (t.status) return t.status;
  return 'standby';
};

/** Conta na carga: não concluída e fora do Standby */
export const isLoadOpen = (t: LoadTask): boolean => {
  const s = normalizedTaskStatus(t);
  return s !== 'done' && s !== 'standby';
};

/** Prazo final antes de hoje (a tarefa aberta está atrasada de verdade) */
export const isDeadlinePassed = (t: LoadTask, today: Date): boolean => {
  const raw = t.deadline_date;
  if (!raw) return false;
  const [y, m, d] = raw.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getTime() < startOfDay(today).getTime();
};

export type LoadEntryKind = 'period' | 'undated' | 'reschedule';

/** Uma tarefa na conta de uma pessoa, com o motivo */
export interface LoadEntry {
  taskId: string;
  title: string;
  /** "Projeto · nome", "Escritório · setor" ou "Avulsa" */
  where: string;
  kind: LoadEntryKind;
  role: 'responsavel' | 'colaborador';
  /** horas programadas dentro do período (0 nas sem data e nas a reagendar) */
  hours: number;
  /** começo e fim do agendamento inteiro (principal + blocos); null = sem data */
  scheduleStart: Date | null;
  scheduleEnd: Date | null;
  allDay: boolean;
  /** quantos agendamentos (principal + blocos) */
  scheduleCount: number;
  /** Prazo final já passou */
  deadlinePassed: boolean;
  deadline: string | null;
  /** rodada de revisão (≥ 1) sem nenhum agendamento dela — só nas a reagendar */
  revisionWithoutSchedule: number | null;
}

export interface PersonLoad {
  personId: string;
  /** agendadas no período + sem data (sem Standby, sem as a reagendar, sem itens de checklist) */
  activeTasks: number;
  scheduledTasks: number;
  undatedTasks: number;
  /** horas dentro do período (responsável + colaborador) */
  hours: number;
  /** a parte de `hours` que vem de tarefas em que a pessoa é colaboradora */
  collabHours: number;
  /** capacidade da pessoa no período */
  capacityHours: number;
  /** Item 300 (R4-26): a pessoa está sem capacidade configurada (vazia ou 0) — a conta usa 40 h por semana */
  capacityDefault: boolean;
  /** null quando não há capacidade no período */
  percent: number | null;
  level: LoadLevel | null;
  /** o último agendamento terminou antes de hoje (só a quantidade, sem horas) */
  rescheduleTasks: number;
  /** itens de checklist da pessoa em tarefas abertas (fora do Standby) — só indicação */
  checklistItems: number;
  /** as tarefas que entraram na conta (agendadas no período, sem data e a reagendar) */
  entries: LoadEntry[];
}

/** Capacidade de uma pessoa no período (horas) */
export const capacityInPeriod = (person: Pick<ProfileRecord, 'work_capacity' | 'dias_trabalho'> | undefined, period: LoadPeriod): number => {
  const plan = {
    work_capacity: person?.work_capacity || LOAD_DEFAULT_WEEKLY_HOURS,
    dias_trabalho: person?.dias_trabalho && person.dias_trabalho.length > 0 ? person.dias_trabalho : LOAD_DEFAULT_WORK_DAYS,
  };
  return (expectedMinutesBetween(plan, period.from, addDays(period.to, -1)) ?? 0) / 60;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

const whereOf = (t: LoadTask): string => {
  if (t.project_id) return `Projeto · ${t.project?.nome_project || 'sem nome'}`;
  if (t.column?.sector_id || t.column_id) return t.column?.sector?.name ? `Escritório · ${t.column.sector.name}` : 'Escritório';
  return 'Avulsa';
};

interface TaskPlace {
  kind: LoadEntryKind | 'later';
  hours: number;
  scheduleStart: Date | null;
  scheduleEnd: Date | null;
  allDay: boolean;
  scheduleCount: number;
}

/** Onde a tarefa cai em relação ao período, e as horas programadas dentro dele */
const placeTask = (
  t: LoadTask,
  blocks: LoadBlock[],
  people: ProfileRecord[],
  period: LoadPeriod,
  businessHours: { start_hour: number; end_hour: number },
): TaskPlace => {
  const intervals: { start: string; end: string }[] = [];
  if (t.start_date && t.due_date) intervals.push({ start: t.start_date, end: t.due_date });
  blocks.forEach((b) => intervals.push({ start: b.start_time, end: b.end_time }));
  const spans = intervals
    .map((i) => scheduleSpan(i.start, i.end))
    .filter((sp) => !isNaN(sp.start.getTime()) && !isNaN(sp.end.getTime()));
  if (spans.length === 0) return { kind: 'undated', hours: 0, scheduleStart: null, scheduleEnd: null, allDay: false, scheduleCount: 0 };

  const scheduleStart = new Date(Math.min(...spans.map((sp) => sp.start.getTime())));
  const scheduleEnd = new Date(Math.max(...spans.map((sp) => sp.end.getTime())));
  const allDay = spans.every((sp) => sp.allDay);
  const common = { scheduleStart, scheduleEnd, allDay, scheduleCount: spans.length };

  if (scheduleEnd.getTime() <= period.from.getTime()) return { kind: 'reschedule', hours: 0, ...common };
  const touches = spans.some((sp) => sp.start.getTime() < period.to.getTime() && sp.end.getTime() > period.from.getTime());
  if (!touches) return { kind: 'later', hours: 0, ...common };

  const hours = intervals.reduce(
    (sum, i) => sum + scheduledHoursInRange(i.start, i.end, t.assignee_id ?? null, people, businessHours, period.from, period.to),
    0,
  );
  return { kind: 'period', hours, ...common };
};

/** Em revisão (rodada ≥ 1) e nenhum agendamento é desta rodada: o principal é zerado ao entrar em revisão e os blocos
 *  guardados ficam com a rodada anterior (revision_number < revision_count; sem número = criado antes disso, vale como atual) */
const revisionWithoutSchedule = (t: LoadTask, blocks: LoadBlock[]): number | null => {
  const round = t.revision_count ?? 0;
  if (round < 1) return null;
  if (t.start_date && t.due_date) return null;
  const hasThisRound = blocks.some((b) => b.revision_number == null || b.revision_number >= round);
  return hasThisRound ? null : round;
};

export const computeTeamLoad = (args: {
  tasks: LoadTask[];
  blocksByTask: Map<string, LoadBlock[]>;
  people: ProfileRecord[];
  period: LoadPeriod;
  businessHours: { start_hour: number; end_hour: number };
}): Map<string, PersonLoad> => {
  const { tasks, blocksByTask, people, period, businessHours } = args;
  const out = new Map<string, PersonLoad>();
  const get = (personId: string): PersonLoad => {
    let r = out.get(personId);
    if (!r) {
      r = {
        personId, activeTasks: 0, scheduledTasks: 0, undatedTasks: 0, hours: 0, collabHours: 0, capacityHours: 0, capacityDefault: false,
        percent: null, level: null, rescheduleTasks: 0, checklistItems: 0, entries: [],
      };
      out.set(personId, r);
    }
    return r;
  };

  for (const t of tasks) {
    if (isChecklistEntry(t) || !isLoadOpen(t)) continue;
    const blocks = blocksByTask.get(t.id) ?? [];
    const place = placeTask(t, blocks, people, period, businessHours);
    if (place.kind === 'later') continue;
    const kind: LoadEntryKind = place.kind;
    const deadlinePassed = isDeadlinePassed(t, period.from);
    const revisionGap = kind === 'reschedule' ? revisionWithoutSchedule(t, blocks) : null;
    const who = [t.assignee_id, ...(t.collaborator_ids ?? []).filter((c) => c && c !== t.assignee_id)].filter((x): x is string => !!x);
    who.forEach((personId) => {
      const r = get(personId);
      const asCollaborator = personId !== t.assignee_id;
      r.entries.push({
        taskId: t.id,
        title: t.content || 'Tarefa sem nome',
        where: whereOf(t),
        kind,
        role: asCollaborator ? 'colaborador' : 'responsavel',
        hours: round1(place.hours),
        scheduleStart: place.scheduleStart,
        scheduleEnd: place.scheduleEnd,
        allDay: place.allDay,
        scheduleCount: place.scheduleCount,
        deadlinePassed,
        deadline: t.deadline_date ?? null,
        revisionWithoutSchedule: revisionGap,
      });
      if (kind === 'reschedule') {
        r.rescheduleTasks += 1;
        return;
      }
      r.activeTasks += 1;
      if (kind === 'undated') {
        r.undatedTasks += 1;
        return;
      }
      r.scheduledTasks += 1;
      r.hours += place.hours;
      if (asCollaborator) r.collabHours += place.hours;
    });
  }

  // itens de checklist: só a indicação ("N itens de checklist"), sem horas e sem contar tarefa; a tarefa-mãe aberta
  for (const t of tasks) {
    if (!isChecklistEntry(t) || !t.assignee_id || !isLoadOpen(t)) continue;
    get(t.assignee_id).checklistItems += 1;
  }

  const byId = new Map(people.map((p) => [p.id, p]));
  const kindOrder: Record<LoadEntryKind, number> = { period: 0, undated: 1, reschedule: 2 };
  out.forEach((r) => {
    r.hours = round1(r.hours);
    r.collabHours = round1(r.collabHours);
    r.capacityHours = round1(capacityInPeriod(byId.get(r.personId), period));
    r.capacityDefault = !byId.get(r.personId)?.work_capacity;
    r.percent = r.capacityHours > 0 ? Math.round((r.hours / r.capacityHours) * 100) : null;
    r.level = r.percent === null ? null : loadLevel(r.percent);
    r.entries.sort((a, b) =>
      kindOrder[a.kind] - kindOrder[b.kind]
      || b.hours - a.hours
      || (a.scheduleEnd?.getTime() ?? 0) - (b.scheduleEnd?.getTime() ?? 0)
      || a.title.localeCompare(b.title, 'pt-BR'));
  });
  // quem não tem nada também tem capacidade (a tela mostra 0 h de X h)
  people.forEach((p) => {
    if (out.has(p.id)) return;
    const r = get(p.id);
    r.capacityHours = round1(capacityInPeriod(p, period));
    r.capacityDefault = !p.work_capacity;
    r.percent = r.capacityHours > 0 ? 0 : null;
    r.level = r.percent === null ? null : 'tranquilo';
  });
  return out;
};

/** "Como é calculado", em uma linha (a explicação longa) */
export const LOAD_HOW_TEXT =
  'Ocupação = as horas agendadas ("Tempo programado") que caem no período (hoje e os próximos dias da janela), contra a capacidade da pessoa nesses mesmos dias (capacidade semanal ÷ dias de trabalho × dias de trabalho no período; sem capacidade, 40 h por semana). Responsável e colaborador contam as horas inteiras. Não contam: Standby, concluídas e itens de checklist. A reagendar: o último agendamento terminou antes de hoje e a tarefa não foi concluída — fica fora da %, só a quantidade.';
