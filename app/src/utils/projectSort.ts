// Item 197 — helper compartilhado de ordenação de projetos entre Projects.tsx
// e ProjectPipeline.tsx. Cada página calcula seus próprios campos (name/
// createdAt/status/priority/progress) do jeito que já calcula hoje — este
// helper só decide a comparação final, incluindo o desempate por nome.
export type ProjectSortOption = 'name' | 'date' | 'status' | 'priority' | 'progress';

export interface SortableProject {
  name: string;
  createdAt: string | null;
  // Etapa: número = posição no processo (Pipeline, ascendente — início
  // primeiro) ou texto = nome da etapa atual (Projetos, alfabético) — cada
  // página decide qual forma faz sentido pro próprio modelo de dados.
  status: string | number;
  priority?: number;
  progress?: number | null; // Item 266 (R3): NULL = sem progresso (sem tarefa fora da Geral)
}

export function sortProjectsBy<T>(
  items: T[],
  sortBy: ProjectSortOption,
  getFields: (item: T) => SortableProject
): T[] {
  return [...items].sort((a, b) => {
    const fa = getFields(a);
    const fb = getFields(b);
    let primary = 0;
    switch (sortBy) {
      case 'name':
        primary = fa.name.localeCompare(fb.name);
        break;
      case 'date':
        primary = new Date(fb.createdAt || 0).getTime() - new Date(fa.createdAt || 0).getTime();
        break;
      case 'status':
        if (typeof fa.status === 'number' && typeof fb.status === 'number') {
          primary = fa.status - fb.status;
        } else {
          // Item 266 (R6): sem etapa ('' — "—" na tela) fica por último, como o progresso sem valor
          const sa = String(fa.status);
          const sb = String(fb.status);
          primary = !sa || !sb ? (!sa ? (!sb ? 0 : 1) : -1) : sa.localeCompare(sb);
        }
        break;
      case 'priority':
        primary = (fb.priority || 0) - (fa.priority || 0);
        break;
      case 'progress':
        // Item 266 (R3): sem progresso (NULL) fica por último. Não há direção: "Progresso" é sempre decrescente e
        // nenhum chamador inverte a lista; se um dia houver crescente, inverter só a conta abaixo, nunca o array
        if (fa.progress == null || fb.progress == null) {
          primary = fa.progress == null ? (fb.progress == null ? 0 : 1) : -1;
        } else {
          primary = fb.progress - fa.progress;
        }
        break;
    }
    // Desempate por nome em qualquer opção — decisão do Pedro.
    return primary !== 0 ? primary : fa.name.localeCompare(fb.name);
  });
}
