import { api, type ApiResult } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { ReadFailedError } from './readFailure.ts';
import type { PersonalBoard, PersonalCard, PersonalCardColor, PersonalChecklistItem, PersonalRepeat } from '../types/personalKanban.ts';
import { hhmm } from '../utils/personalKanban.ts';

// ============================================================================
// personalBoardService.ts — o Meu Kanban: o quadro pessoal de cada pessoa (/api/v1/personal-board; Blocos 45 e 47 do
// v1). Só o dono lê e grava (o banco filtra pela pessoa logada). O dono e o escritório são do servidor.
// Arrastar e reordenar são uma transação no servidor: tudo ou nada.
// ============================================================================

type Res<T = undefined> = { success: true; data: T } | { success: false; error: string };

const NADA = 'Nada foi alterado (o item não existe mais).';

const erro = (res: ApiResult, padrao: string): { success: false; error: string } =>
    res.status === 404 ? { success: false, error: NADA } : { success: false, error: humanizeDbMessage(res.error) || padrao };

const ok = (res: ApiResult, padrao: string): Res => (res.success ? { success: true, data: undefined } : erro(res, padrao));

/** O dia de hoje da pessoa ('YYYY-MM-DD', no fuso do aparelho) — a repetição pula os dias que já passaram até ele. */
const hojeLocal = (): string => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** O horário que vai para o banco: os dois ou nenhum, e só com a data (a regra do Bloco 47 — a tela já confere antes). */
const semHorarioSemData = (f: { due_date: string | null; start_time: string | null; end_time: string | null }) => {
    const ini = f.due_date ? hhmm(f.start_time) : null;
    const fim = f.due_date ? hhmm(f.end_time) : null;
    return ini && fim ? { start_time: ini, end_time: fim } : { start_time: null, end_time: null };
};

export const personalBoardService = {
    /** O quadro inteiro de quem está logado: as colunas, os cartões e as repetições. Leitura que falhou: ReadFailedError. */
    async loadBoard(): Promise<PersonalBoard> {
        const res = await api.get<PersonalBoard>('/api/v1/personal-board');
        if (!res.success || !res.data) throw new ReadFailedError('o quadro pessoal', res);
        return {
            columns: res.data.columns || [],
            cards: ((res.data.cards || []) as any[]).map((c) => ({ ...c, note: c.note || '', start_time: hhmm(c.start_time), end_time: hhmm(c.end_time), checklist: Array.isArray(c.checklist) ? c.checklist : [] })) as PersonalCard[],
            series: res.data.series || [],
        };
    },

    async createColumn(title: string, position: number): Promise<Res> {
        return ok(await api.post('/api/v1/personal-board/columns', { title: title.trim(), position }), 'Não foi possível criar a coluna.');
    },

    async renameColumn(id: string, title: string): Promise<Res> {
        return ok(await api.patch(`/api/v1/personal-board/columns/${id}`, { title: title.trim() }), 'Não foi possível renomear a coluna.');
    },

    /** As posições das colunas (a ordem nova inteira). */
    async reorderColumns(ordem: { id: string; position: number }[]): Promise<Res> {
        if (ordem.length === 0) return { success: true, data: undefined };
        return ok(await api.post('/api/v1/personal-board/columns/reorder', { items: ordem }), 'Não foi possível mover a coluna.');
    },

    /** Exclui a coluna; os cartões dela saem junto (no banco, em cascata). */
    async deleteColumn(id: string): Promise<Res> {
        return ok(await api.del(`/api/v1/personal-board/columns/${id}`), 'Não foi possível excluir a coluna.');
    },

    async createCard(columnId: string, title: string, position: number): Promise<Res> {
        return ok(await api.post('/api/v1/personal-board/cards', { column_id: columnId, title: title.trim(), position }), 'Não foi possível criar o cartão.');
    },

    /** O que a janela do cartão grava com o "Salvar" (a repetição à parte). O horário vai junto com a data: os dois ou nenhum. */
    async updateCard(id: string, fields: { title: string; note: string; due_date: string | null; start_time: string | null; end_time: string | null; color: PersonalCardColor | null }): Promise<Res> {
        const horario = semHorarioSemData(fields);
        return ok(
            await api.patch(`/api/v1/personal-board/cards/${id}`, { title: fields.title.trim(), note: fields.note, due_date: fields.due_date, ...horario, color: fields.color }),
            'Não foi possível salvar o cartão.',
        );
    },

    /** O dia e o horário do cartão (o arrastar no Calendário): sem horário = o dia inteiro. */
    async scheduleCard(id: string, sched: { due_date: string; start_time: string | null; end_time: string | null }): Promise<Res> {
        return ok(await api.patch(`/api/v1/personal-board/cards/${id}`, { due_date: sched.due_date, ...semHorarioSemData(sched) }), 'Não foi possível mudar a data do cartão.');
    },

    async setChecklist(id: string, checklist: PersonalChecklistItem[]): Promise<Res> {
        return ok(await api.patch(`/api/v1/personal-board/cards/${id}`, { checklist }), 'Não foi possível gravar o checklist.');
    },

    /** Arrastar: a coluna e a posição dos cartões que mudaram. */
    async moveCards(moves: { id: string; column_id: string; position: number }[]): Promise<Res> {
        if (moves.length === 0) return { success: true, data: undefined };
        return ok(await api.post('/api/v1/personal-board/cards/move', { moves }), 'Não foi possível mover o cartão.');
    },

    /** Exclui o cartão; se era o atual de uma repetição, o banco para a repetição. */
    async deleteCard(id: string): Promise<Res> {
        return ok(await api.del(`/api/v1/personal-board/cards/${id}`), 'Não foi possível excluir o cartão.');
    },

    /** Exclui os cartões concluídos de uma coluna. */
    async deleteDoneCards(columnId: string): Promise<Res<number>> {
        const res = await api.del<{ deleted: number }>(`/api/v1/personal-board/columns/${columnId}/done-cards`);
        return res.success ? { success: true, data: res.data?.deleted ?? 0 } : erro(res, 'Não foi possível excluir os concluídos.');
    },

    /** A bolinha. Devolve a data do próximo cartão da repetição (se nasceu) e se a repetição acabou. */
    async setDone(id: string, done: boolean): Promise<Res<{ nextDate: string | null; ended: boolean }>> {
        const res = await api.post<{ next_date?: string; ended?: boolean }>(`/api/v1/personal-board/cards/${id}/done`, { done, today: hojeLocal() });
        if (!res.success) return erro(res, 'Não foi possível marcar o cartão.');
        const r = res.data || {};
        return { success: true, data: { nextDate: r.next_date ?? null, ended: !!r.ended } };
    },

    /** Liga a repetição num cartão: a série nova, com o cartão como o 1º (uma transação no servidor). */
    async startSeries(cardId: string, repeat: PersonalRepeat, anchorDay: number): Promise<Res> {
        return ok(
            await api.post('/api/v1/personal-board/series', {
                card_id: cardId, frequency: repeat.frequency, end_type: repeat.end_type, end_date: repeat.end_date, end_count: repeat.end_count, anchor_day: anchorDay,
            }),
            'Não foi possível ligar a repetição.',
        );
    },

    /** Muda a repetição (vale para os próximos cartões). */
    async updateSeries(seriesId: string, repeat: PersonalRepeat, anchorDay: number): Promise<Res> {
        return ok(
            await api.patch(`/api/v1/personal-board/series/${seriesId}`, {
                frequency: repeat.frequency, end_type: repeat.end_type, end_date: repeat.end_date, end_count: repeat.end_count, anchor_day: anchorDay,
            }),
            'Não foi possível mudar a repetição.',
        );
    },

    /** "Não repete": para a repetição (o cartão fica). */
    async stopSeries(seriesId: string): Promise<Res> {
        return ok(await api.patch(`/api/v1/personal-board/series/${seriesId}`, { active: false }), 'Não foi possível tirar a repetição.');
    },
};
