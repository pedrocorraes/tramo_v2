import { api } from '../lib/apiClient.ts';

// Item 234/E — "Equipe agora": quem está com o dia iniciado/em pausa/sem dia, em qual tarefa está o cronômetro e
// quais tarefas estão "Em andamento" com cada pessoa como responsável. Só owner/admin/manager devem chamar
// (a tela só mostra o bloco para eles). A RLS também segura: work_shifts_select só entrega turnos de outras
// pessoas a owner/admin/manager do mesmo escritório, e (bloco A2, Item 234) task_time_logs_select só entrega
// timers ABERTOS de outras pessoas à gestão.

export type PresenceDay = 'working' | 'paused' | 'ended' | 'not-started';

export interface PresenceTask {
    id: string;
    title: string;
    project_name: string | null; // null = tarefa do Escritório
}

export interface PresenceRow {
    user_id: string;
    name: string;
    avatar_url: string | null;
    role: string;
    day: PresenceDay;
    day_since: string | null; // working: início do turno aberto · paused/ended: fim do último turno de hoje
    timer: (PresenceTask & { start_time: string }) | null;
    in_progress: PresenceTask[];
}

const DAY_ORDER: Record<PresenceDay, number> = { working: 0, paused: 1, ended: 2, 'not-started': 3 };

// Com cronometro primeiro, depois dia em andamento -> pausa -> encerrado -> sem dia; empate por nome
const sortPresence = (rows: PresenceRow[]): PresenceRow[] => rows.sort((a, b) => {
    const timerDiff = Number(!!b.timer) - Number(!!a.timer);
    if (timerDiff !== 0) return timerDiff;
    const dayDiff = DAY_ORDER[a.day] - DAY_ORDER[b.day];
    return dayDiff !== 0 ? dayDiff : a.name.localeCompare(b.name, 'pt-BR');
});

export const teamPresenceService = {
    async getTeamPresence(_officeId: string): Promise<{ success: boolean; data?: PresenceRow[]; error?: string }> {
        // uma consulta no servidor (o "hoje" e o do fuso do escritorio); o servidor so responde a owner/admin/manager
        const res = await api.get<PresenceRow[]>('/api/v1/team/presence');
        return res.success ? { success: true, data: sortPresence(res.data || []) } : { success: false, error: res.error };
    }
};
