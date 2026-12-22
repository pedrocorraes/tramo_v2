// Item 300 (R4-21): o nome do status da tarefa como a janela da tarefa mostra (getStatusConfig do TaskDetailsModal) —
// para dicas e textos fora da janela (ex.: a bolinha do cartão no quadro do setor dizia "Status: todo").

const LABELS: Record<string, string> = {
  done: 'Concluído',
  stuck: 'Travado',
  blocked: 'Travado',
  doing: 'Em Andamento',
  in_progress: 'Em Andamento',
  review: 'Em Revisão',
  todo: 'A Fazer',
  standby: 'Standby',
};

export const taskStatusLabel = (status?: string | null): string => LABELS[status || 'standby'] || 'Standby';
