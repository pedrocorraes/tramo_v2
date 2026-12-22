// Item 285 — "Horas a conferir": os limites que decidem quando um registro de horas (task_time_logs) merece uma conferida.
// Configuração ÚNICA — para mudar um limite, é só aqui (sem banco). Vale para o Dashboard (Meu Painel e Visão da Equipe)
// e para o atalho no desempenho de cada pessoa (Equipe e Meu Perfil). A regra que usa estes números: utils/hoursReview.ts.

export const HOURS_REVIEW = {
  /** (a) cronômetro já parado com mais de X horas */
  longTimerHours: 10,
  /** (c) cronômetro ainda aberto há mais de X horas */
  openTimerHours: 10,
  /** (e) lançamento manual com mais de X horas */
  longManualHours: 8,
  /** (d) sobreposição: só conta se os dois registros se cruzam por mais de X minutos (descarta arredondamentos) */
  overlapMinMinutes: 1,
  /** período padrão e as opções da lista, em dias (pela data de início do registro) */
  defaultPeriodDays: 30,
  periodOptions: [7, 30, 90] as const,
  /** fuso das datas: "atravessa a noite", fim de semana e dias de trabalho */
  timeZone: 'America/Sao_Paulo',
  /** quantos "Está certo" cada pessoa guarda nas preferências (os mais antigos saem) */
  maxDismissed: 400,
};
