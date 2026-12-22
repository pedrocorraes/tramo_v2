// Item 234/C — "Em andamento" ganha função, em MÃO ÚNICA: dar PLAY leva a tarefa para "Em andamento";
// colocar "Em andamento" à mão NÃO liga o cronômetro.

export type PlayDecision =
  | { action: 'start'; nextStatus: 'in_progress' | null }          // null = mantém o status (ex.: Revisão)
  | { action: 'confirm-unblock'; nextStatus: 'in_progress' }       // Travada: pergunta antes
  | { action: 'refuse' };                                           // Concluída: sem Play

// Os dois campos paralelos (status/task_status) usam sinônimos: doing = in_progress, stuck = blocked
export const normalizeStatus = (s?: string | null) =>
  s === 'doing' ? 'in_progress' : s === 'stuck' ? 'blocked' : s || 'standby';

export const decidePlayStatus = (status?: string | null): PlayDecision => {
  switch (normalizeStatus(status)) {
    case 'done':
      return { action: 'refuse' };
    case 'blocked':
      return { action: 'confirm-unblock', nextStatus: 'in_progress' };
    case 'review':       // continua em Revisão: mudar faria o revision_count subir de novo ao voltar para Revisão
    case 'in_progress':
      return { action: 'start', nextStatus: null };
    default:             // todo, standby
      return { action: 'start', nextStatus: 'in_progress' };
  }
};

// Texto da opção pré-selecionada na escolha de status depois de uma pausa manual
export const keepStatusLabel = (status?: string | null) => {
  const s = normalizeStatus(status);
  if (s === 'review') return 'Continua em revisão';
  if (s === 'blocked') return 'Continua travada';
  return 'Continua em andamento';
};
