import { api } from '../lib/apiClient.ts';
import { managementLabels } from '../utils/roleLabels.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { TEXT_KEPT_MESSAGE } from './readFailure.ts';
import type { MeetingFields, MeetingMinute } from '../types/meetings.ts';

// ============================================================================
// sectorMeetingService.ts — as atas de reunião dos setores do Escritório (/api/v1/sector-meetings; office_sector_meetings,
// Bloco 44; decisão do Pedro de 12/11/2026). Só a gestão (Sócio Titular, Sócio-administrador, Gerente) lê e grava — o
// banco recusa os outros. O escritório e quem escreveu vêm do banco (o gatilho): a tela manda só o setor, o título, a
// data e o texto. Excluir o setor leva as atas junto (a janela de excluir diz quantas — countBySector).
// ============================================================================

const SEM_PERMISSAO = () => `Sem permissão — as atas dos setores são só da gestão (${managementLabels()}).`;
const NADA_ALTERADO = 'Nada foi alterado (a ata não existe mais, ou você não tem permissão).';

export const sectorMeetingService = {
    /** As atas de um setor, da mais recente para a mais antiga. */
    async listBySector(sectorId: string): Promise<{ success: boolean; data?: MeetingMinute[]; error?: string }> {
        const res = await api.get<MeetingMinute[]>('/api/v1/sector-meetings', { sector_id: sectorId });
        if (!res.success) {
            console.error('❌ sectorMeetingService.listBySector:', res.error);
            return { success: false, error: humanizeDbMessage(res.error) || 'Erro ao carregar as atas do setor.' };
        }
        return { success: true, data: (res.data || []).map((m) => ({ ...m, content: m.content || '' })) };
    },

    /** Cria (sem id) ou altera (com id) uma ata do setor; devolve o id. */
    async save(sectorId: string, meetingId: string | null, fields: MeetingFields): Promise<{ success: boolean; error?: string; id?: string }> {
        const payload = { title: fields.title, date: fields.date, content: fields.content };
        const res = meetingId
            ? await api.patch<{ id: string }>(`/api/v1/sector-meetings/${meetingId}`, payload)
            : await api.post<{ id: string }>('/api/v1/sector-meetings', { sector_id: sectorId, ...payload });
        if (res.success) return { success: true, id: res.data?.id ?? meetingId ?? undefined };
        console.error('❌ sectorMeetingService.save:', res.error);
        if (res.code === 'NETWORK') return { success: false, error: TEXT_KEPT_MESSAGE };
        if (res.status === 401) return { success: false, error: 'Sessão encerrada. Entre de novo — o texto foi mantido neste aparelho.' };
        if (res.status === 403) return { success: false, error: SEM_PERMISSAO() };
        if (res.status === 404) return { success: false, error: NADA_ALTERADO };
        return { success: false, error: humanizeDbMessage(res.error) || 'Erro ao salvar a ata.' };
    },

    async remove(meetingId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/sector-meetings/${meetingId}`);
        if (res.success) return { success: true };
        console.error('❌ sectorMeetingService.remove:', res.error);
        if (res.status === 404) return { success: false, error: NADA_ALTERADO };
        return { success: false, error: humanizeDbMessage(res.error) || 'Erro ao excluir a ata.' };
    },

    /** Quantas atas o setor tem (a janela de excluir o setor avisa que elas saem junto). Leitura que falhou: null. */
    async countBySector(sectorId: string): Promise<number | null> {
        const res = await api.get<{ count: number }>('/api/v1/sector-meetings/count', { sector_id: sectorId });
        if (!res.success) {
            console.error('❌ sectorMeetingService.countBySector:', res.error);
            return null;
        }
        return res.data?.count ?? 0;
    },
};
