import React, { useEffect } from 'react';
import PersonalCardModal from './PersonalCardModal.tsx';
import { alternarConcluidoComAviso, personalBoard as store, usePersonalBoardState } from '../../hooks/usePersonalKanban.ts';
import { currentCardOfSeries } from '../../utils/personalKanban.ts';

// "Meu Kanban": a janela de um cartão ligada ao quadro da pessoa (o mesmo estado e as mesmas ações) — no quadro (Minhas
// Tarefas › Meu Kanban) e no Calendário (pedido do Pedro, 12/11/2026, à noite: o clique no cartão pessoal do Calendário
// abre a janela ali mesmo, sem levar à página do Meu Kanban). Se o cartão sumir (excluído em outra aba), a janela fecha.

interface Props {
    userId: string;
    cardId: string;
    onClose: () => void;
}

const PersonalCardWindow: React.FC<Props> = ({ userId, cardId, onClose }) => {
    const { board, carregado } = usePersonalBoardState(userId);
    const card = board.cards.find((c) => c.id === cardId) || null;
    useEffect(() => {
        if (carregado && !card) onClose();
    }, [carregado, card, onClose]);
    if (!card) return null;
    const series = card.series_id ? board.series.find((s) => s.id === card.series_id) || null : null;
    const isCurrent = !!card.series_id && currentCardOfSeries(board.cards, card.series_id)?.id === card.id;
    return (
        <PersonalCardModal
            key={card.id}
            card={card}
            columns={board.columns}
            series={series}
            isCurrentOfSeries={isCurrent}
            onClose={onClose}
            onSave={(fields) => { void store.updateCard(userId, card.id, fields); onClose(); }}
            onDelete={() => { void store.deleteCard(userId, card.id); onClose(); }}
            onToggleDone={() => { void alternarConcluidoComAviso(userId, card); }}
            onChecklistAdd={(t) => store.addChecklistItem(userId, card.id, t)}
            onChecklistRename={(itemId, t) => store.renameChecklistItem(userId, card.id, itemId, t)}
            onChecklistToggle={(itemId) => store.toggleChecklistItem(userId, card.id, itemId)}
            onChecklistMove={(from, to) => store.moveChecklistItem(userId, card.id, from, to)}
            onChecklistDelete={(itemId) => store.deleteChecklistItem(userId, card.id, itemId)}
        />
    );
};

export default PersonalCardWindow;
