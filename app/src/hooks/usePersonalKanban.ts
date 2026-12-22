import { useEffect, useSyncExternalStore } from 'react';
import { personalBoardService as svc } from '../services/personalBoardService.ts';
import type { PersonalBoard, PersonalCard, PersonalCardFields, PersonalChecklistItem } from '../types/personalKanban.ts';
import { cardsOfColumn, currentCardOfSeries, sortColumns } from '../utils/personalKanban.ts';
import { showToast } from '../utils/toasts.ts';
import { formatStoredDay } from '../utils/dateOnly.ts';

// ============================================================================
// O Meu Kanban da pessoa logada (Bloco 45; decisões do Pedro de 12/11/2026): o quadro lido do banco e as ações que gravam
// (personalBoardService), um estado só — o mesmo em Minhas Tarefas › Meu Kanban e no Calendário (os cartões com data, só
// do dono). Arrastar, mover coluna e o checklist mudam a tela na hora e gravam em seguida (se o banco recusar, o quadro é
// lido de novo e o aviso diz o porquê); o resto grava e lê de novo. A leitura que falhou nunca vira "quadro vazio": fica o
// último quadro lido (ou nada, se nunca leu) e o aviso; o quadro só aparece depois da primeira leitura de verdade.
// ============================================================================

export interface PersonalBoardState {
    board: PersonalBoard;
    /** leu o quadro do banco pelo menos uma vez (sem isso, a tela não mostra o quadro nem deixa gravar) */
    carregado: boolean;
    carregando: boolean;
    erro: string | null;
}

const VAZIO: PersonalBoard = { columns: [], cards: [], series: [] };
const INICIAL: PersonalBoardState = { board: VAZIO, carregado: false, carregando: false, erro: null };
let atual: { userId: string | null; estado: PersonalBoardState } = { userId: null, estado: INICIAL };
const ouvintes = new Set<() => void>();
const subscribe = (fn: () => void) => { ouvintes.add(fn); return () => { ouvintes.delete(fn); }; };
const mudar = (userId: string, estado: PersonalBoardState) => {
    if (atual.userId !== userId) return;
    atual = { userId, estado };
    ouvintes.forEach((f) => f());
};

/** Lê o quadro de novo (do banco). */
export const recarregarQuadro = async (userId: string): Promise<void> => {
    if (atual.userId !== userId) atual = { userId, estado: INICIAL };
    mudar(userId, { ...atual.estado, carregando: true });
    try {
        const board = await svc.loadBoard();
        mudar(userId, { board, carregado: true, carregando: false, erro: null });
    } catch (e) {
        console.error('❌ Meu Kanban: a leitura falhou', e);
        mudar(userId, { ...atual.estado, carregando: false, erro: 'Não foi possível carregar o seu quadro. Tente de novo.' });
    }
};

/** O estado do quadro da pessoa (lê na primeira vez). */
export const usePersonalBoardState = (userId: string | null | undefined): PersonalBoardState => {
    const estado = useSyncExternalStore(subscribe, () => (userId && atual.userId === userId ? atual.estado : INICIAL));
    useEffect(() => {
        if (!userId) return;
        if (atual.userId !== userId || (!atual.estado.carregado && !atual.estado.carregando)) void recarregarQuadro(userId);
    }, [userId]);
    return estado;
};

/** Só o quadro (o Calendário lê daqui os cartões com data). */
export const usePersonalKanban = (userId: string | null | undefined): PersonalBoard => usePersonalBoardState(userId).board;

// ---------------------------------------------------------------------------------------------------------------------
const quadroDe = (userId: string): PersonalBoard => (atual.userId === userId ? atual.estado.board : VAZIO);
/** Muda a tela na hora (antes de gravar). */
const naTela = (userId: string, board: PersonalBoard) => mudar(userId, { ...atual.estado, board });
/** Grava e lê de novo; o erro vira aviso. */
const gravar = async <T,>(userId: string, fn: () => Promise<{ success: true; data: T } | { success: false; error: string }>): Promise<T | null> => {
    const r = await fn();
    if (!r.success) showToast(r.error, 'error');
    await recarregarQuadro(userId);
    return r.success ? r.data : null;
};
/** Muda a tela na hora e grava; se o banco recusar, lê de novo e avisa. */
const gravarJa = async (userId: string, board: PersonalBoard, fn: () => Promise<{ success: boolean; error?: string }>) => {
    naTela(userId, board);
    const r = await fn();
    if (!r.success) { showToast(r.error || 'Não foi possível gravar.', 'error'); await recarregarQuadro(userId); }
};
const proxPosicao = (posicoes: number[]) => posicoes.reduce((m, p) => Math.max(m, p), -1) + 1;
const comChecklist = (board: PersonalBoard, cardId: string, f: (l: PersonalChecklistItem[]) => PersonalChecklistItem[]) => {
    const card = board.cards.find((c) => c.id === cardId);
    if (!card) return null;
    const checklist = f(card.checklist);
    return { checklist, board: { ...board, cards: board.cards.map((c) => (c.id === cardId ? { ...c, checklist } : c)) } };
};
const novoItemId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `i-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

/** A bolinha com o aviso (o quadro e a janela do cartão, também no Calendário): concluir o cartão atual de uma repetição faz
 *  nascer o próximo — o aviso diz a data (ou que era a última). */
export const alternarConcluidoComAviso = async (userId: string, card: PersonalCard): Promise<void> => {
    const r = await personalBoard.setDone(userId, card.id, !card.done_at);
    if (r.nextDate) showToast(`A próxima repetição nasceu para ${formatStoredDay(r.nextDate)}.`, 'success');
    else if (r.ended) showToast('Era a última repetição deste cartão.', 'info');
};

/** As ações do Meu Kanban (o primeiro argumento é sempre a pessoa logada). */
export const personalBoard = {
    async createColumn(userId: string, title: string) {
        await gravar(userId, () => svc.createColumn(title, proxPosicao(quadroDe(userId).columns.map((c) => c.position))));
    },
    /** As três colunas de partida (A fazer, Fazendo, Feito), para o quadro vazio. */
    async createStarterColumns(userId: string) {
        for (const [i, t] of ['A fazer', 'Fazendo', 'Feito'].entries()) {
            const r = await svc.createColumn(t, i);
            if (!r.success) { showToast(r.error, 'error'); break; }
        }
        await recarregarQuadro(userId);
    },
    async renameColumn(userId: string, columnId: string, title: string) {
        await gravar(userId, () => svc.renameColumn(columnId, title));
    },
    async moveColumn(userId: string, columnId: string, toIndex: number) {
        const q = quadroDe(userId);
        const ordem = sortColumns(q.columns);
        const de = ordem.findIndex((c) => c.id === columnId);
        if (de < 0) return;
        const [col] = ordem.splice(de, 1);
        ordem.splice(Math.max(0, Math.min(toIndex, ordem.length)), 0, col);
        const columns = ordem.map((c, i) => ({ ...c, position: i }));
        await gravarJa(userId, { ...q, columns }, () => svc.reorderColumns(columns.map((c) => ({ id: c.id, position: c.position }))));
    },
    async deleteColumn(userId: string, columnId: string) {
        await gravar(userId, () => svc.deleteColumn(columnId));
    },
    async deleteDoneCards(userId: string, columnId: string) {
        await gravar(userId, () => svc.deleteDoneCards(columnId));
    },
    async createCard(userId: string, columnId: string, title: string) {
        await gravar(userId, () => svc.createCard(columnId, title, proxPosicao(quadroDe(userId).cards.filter((c) => c.column_id === columnId).map((c) => c.position))));
    },
    /**
     * O "Salvar" da janela do cartão: o título, a nota, a data e a etiqueta; e a repetição — ligar num cartão sem repetição
     * (ou com ela parada) começa uma nova, com este cartão como o 1º; mudar no cartão atual muda a repetição (vale para os
     * próximos); "Não repete" no cartão atual a para (o cartão fica). Num cartão antigo da série, a repetição não se mexe.
     */
    async updateCard(userId: string, cardId: string, fields: PersonalCardFields) {
        const q = quadroDe(userId);
        const card = q.cards.find((c) => c.id === cardId);
        if (!card) return;
        const r = await svc.updateCard(cardId, fields);
        if (!r.success) { showToast(r.error, 'error'); await recarregarQuadro(userId); return; }
        const serie = card.series_id ? q.series.find((s) => s.id === card.series_id) || null : null;
        const ehAtual = !!serie && currentCardOfSeries(q.cards, serie.id)?.id === card.id;
        let rs: { success: boolean; error?: string } = { success: true };
        if (fields.repeat && fields.due_date) {
            const anchor = Number(fields.due_date.slice(8, 10));
            if (serie && serie.active && ehAtual) rs = await svc.updateSeries(serie.id, fields.repeat, anchor);
            else if (!serie || !serie.active) rs = await svc.startSeries(cardId, fields.repeat, anchor);
        } else if (!fields.repeat && serie && serie.active && ehAtual) {
            rs = await svc.stopSeries(serie.id);
        }
        if (!rs.success) showToast(rs.error || 'Não foi possível gravar a repetição.', 'error');
        await recarregarQuadro(userId);
    },
    /** A bolinha. Devolve a data do próximo cartão da repetição (se nasceu) e se a repetição acabou. */
    async setDone(userId: string, cardId: string, done: boolean): Promise<{ nextDate: string | null; ended: boolean }> {
        const q = quadroDe(userId);
        // na tela, na hora (o concluído desce para o fim da coluna; reabrir o devolve ao lugar entre os pendentes)
        naTela(userId, { ...q, cards: q.cards.map((c) => (c.id === cardId ? { ...c, done_at: done ? new Date().toISOString() : null } : c)) });
        const r = await gravar(userId, () => svc.setDone(cardId, done));
        return r ?? { nextDate: null, ended: false };
    },
    async addChecklistItem(userId: string, cardId: string, text: string) {
        const x = comChecklist(quadroDe(userId), cardId, (l) => [...l, { id: novoItemId(), text: text.trim(), done: false }]);
        if (x) await gravarJa(userId, x.board, () => svc.setChecklist(cardId, x.checklist));
    },
    async renameChecklistItem(userId: string, cardId: string, itemId: string, text: string) {
        const x = comChecklist(quadroDe(userId), cardId, (l) => l.map((i) => (i.id === itemId ? { ...i, text: text.trim() } : i)));
        if (x) await gravarJa(userId, x.board, () => svc.setChecklist(cardId, x.checklist));
    },
    async toggleChecklistItem(userId: string, cardId: string, itemId: string) {
        const x = comChecklist(quadroDe(userId), cardId, (l) => l.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)));
        if (x) await gravarJa(userId, x.board, () => svc.setChecklist(cardId, x.checklist));
    },
    async moveChecklistItem(userId: string, cardId: string, from: number, to: number) {
        const x = comChecklist(quadroDe(userId), cardId, (l) => {
            const nova = [...l];
            const [m] = nova.splice(from, 1);
            if (!m) return l;
            nova.splice(Math.max(0, Math.min(to, nova.length)), 0, m);
            return nova;
        });
        if (x) await gravarJa(userId, x.board, () => svc.setChecklist(cardId, x.checklist));
    },
    async deleteChecklistItem(userId: string, cardId: string, itemId: string) {
        const x = comChecklist(quadroDe(userId), cardId, (l) => l.filter((i) => i.id !== itemId));
        if (x) await gravarJa(userId, x.board, () => svc.setChecklist(cardId, x.checklist));
    },
    /**
     * Arrastar: o cartão vai para a coluna e a posição de destino (contadas na ordem da tela — os pendentes, depois os
     * concluídos). As posições das colunas mexidas são renumeradas; grava só os cartões que mudaram.
     */
    async moveCard(userId: string, cardId: string, toColumnId: string, toIndex: number) {
        const q = quadroDe(userId);
        const card = q.cards.find((c) => c.id === cardId);
        if (!card) return;
        const outros = q.cards.filter((c) => c.id !== cardId);
        const destino = cardsOfColumn(outros, toColumnId);
        destino.splice(Math.max(0, Math.min(toIndex, destino.length)), 0, { ...card, column_id: toColumnId });
        const mexidos = new Map<string, PersonalCard>();
        destino.forEach((c, i) => mexidos.set(c.id, { ...c, column_id: toColumnId, position: i }));
        if (card.column_id !== toColumnId) cardsOfColumn(outros, card.column_id).forEach((c, i) => mexidos.set(c.id, { ...c, position: i }));
        const cards = q.cards.map((c) => mexidos.get(c.id) || c);
        const moves = [...mexidos.values()]
            .filter((m) => { const antes = q.cards.find((c) => c.id === m.id); return !antes || antes.column_id !== m.column_id || antes.position !== m.position; })
            .map((m) => ({ id: m.id, column_id: m.column_id, position: m.position }));
        if (!moves.length) return;
        await gravarJa(userId, { ...q, cards }, () => svc.moveCards(moves));
    },
    /** O dia e o horário do cartão (o arrastar no Calendário): muda na tela na hora e grava; sem horário = o dia inteiro. */
    async scheduleCard(userId: string, cardId: string, sched: { due_date: string; start_time: string | null; end_time: string | null }) {
        const q = quadroDe(userId);
        if (!q.cards.some((c) => c.id === cardId)) return;
        const cards = q.cards.map((c) => (c.id === cardId ? { ...c, ...sched } : c));
        await gravarJa(userId, { ...q, cards }, () => svc.scheduleCard(cardId, sched));
    },
    async deleteCard(userId: string, cardId: string) {
        await gravar(userId, () => svc.deleteCard(cardId));
    },
};
