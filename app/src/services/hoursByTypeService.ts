import { api } from '../lib/apiClient.ts';
import type { TypedLog } from '../utils/hoursByType.ts';
import { taskProjectTitleService } from './taskProjectTitleService.ts';

/**
 * B2 (11/11/2026): o nome do projeto que a pessoa não lê (a proposta, depois do Bloco 37). Na API as leituras de horas
 * já vêm com o nome preenchido pela função do banco; aqui só completa o que ainda vier sem nome (nunca lança).
 */
interface LogWithTaskProject {
  task?: { id: string; project_id: string | null; project: { nome_project: unknown } | null } | null;
}

export const fillHiddenProjectNames = async <T extends LogWithTaskProject>(logs: T[]): Promise<T[]> => {
  const semNome = Array.from(new Set(logs.filter((l) => l.task?.project_id && l.task.project === null).map((l) => l.task!.id)));
  if (semNome.length === 0) return logs;
  const titles = await taskProjectTitleService.getTitlesMap(semNome);
  if (titles.size === 0) return logs;
  return logs.map((l) => {
    const t = l.task?.project_id && l.task.project === null ? titles.get(l.task.id) : undefined;
    return t ? ({ ...l, task: { ...l.task!, project: { nome_project: t.nome } } } as T) : l;
  });
};

type Result<T> = { success: true; data: T } | { success: false; error: string };

export const hoursByTypeService = {
  /** Registros que começaram entre `fromIso` e `toIso`. `userId` limita a uma pessoa; sem ele, o escritório inteiro. */
  async getLogs(_officeId: string, fromIso: string, toIso: string, userId?: string | null): Promise<Result<TypedLog[]>> {
    const res = await api.get<TypedLog[]>('/api/v1/hours/logs', { from: fromIso, to: toIso, user_id: userId || undefined });
    if (!res.success) return { success: false, error: res.error || 'Erro ao ler os registros de horas.' };
    return { success: true, data: await fillHiddenProjectNames(res.data || []) };
  },
};
