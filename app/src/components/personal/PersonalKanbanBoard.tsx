import React, { useCallback, useEffect, useState } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { Plus, MoreHorizontal, Pencil, ArrowLeft, ArrowRight, Trash2, AlignLeft, CalendarDays, Columns, CheckSquare, Repeat, CheckCheck, Loader2 } from 'lucide-react';
import ActionSheet from '../ui/ActionSheet.tsx';
import PersonalCardWindow from './PersonalCardWindow.tsx';
import PersonalDoneToggle from './PersonalDoneToggle.tsx';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { alternarConcluidoComAviso, personalBoard as store, recarregarQuadro, usePersonalBoardState } from '../../hooks/usePersonalKanban.ts';
import LoadErrorBanner from '../ui/LoadErrorBanner.tsx';
import type { PersonalCard, PersonalColumn, PersonalSeries } from '../../types/personalKanban.ts';
import { cardTimeLabel, cardsOfColumn, checklistProgress, currentCardOfSeries, personalColor, repeatSummary, sortColumns } from '../../utils/personalKanban.ts';
import { formatStoredDay, isStoredDayPast, localISODate } from '../../utils/dateOnly.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';

// ============================================================================
// "Meu Kanban" — o quadro pessoal (pedido do Pedro, 12/11/2026; Bloco 45 — grava no banco, só o dono lê e grava). Uma aba
// dentro de Minhas Tarefas; só a própria pessoa vê, nem a gestão. Colunas da pessoa (cria, ordena, renomeia, exclui);
// cartões com título, nota, data, etiqueta, checklist, o concluído (a bolinha) e a repetição; arrastar entre colunas (e as
// colunas, pelo título, no computador). Não é tarefa: sem cronômetro, sem horas, sem responsável, sem projeto nem setor;
// fora das Métricas e do valor/hora. O cartão com data aparece no Calendário só da própria pessoa. O arrastar é o mesmo do
// quadro do setor (@hello-pangea/dnd).
// ============================================================================

interface CardTileProps {
    card: PersonalCard;
    /** a série ativa, se este é o cartão atual de uma repetição (o ícone e o resumo) */
    series: PersonalSeries | null;
}

// O cartão no quadro (o desenho). Quem abre (clique ou Enter) é o envoltório do arrastar, no quadro; a bolinha fica ao
// lado, fora dele (um botão não pode ficar dentro de outro elemento de clicar) — o espaço dela é o recuo do título.
const CardTile: React.FC<CardTileProps> = ({ card, series }) => {
    const cor = personalColor(card.color);
    const done = !!card.done_at;
    const hoje = card.due_date === localISODate();
    const vencido = !done && !!card.due_date && !hoje && isStoredDayPast(card.due_date);
    const chk = checklistProgress(card);
    return (
        <div className={`block w-full text-left rounded-lg bg-white border border-gray-200 shadow-sm hover:border-primary-300 hover:shadow transition-colors overflow-hidden cursor-pointer ${done ? 'opacity-60' : ''}`}>
            {cor && <span className="block h-1.5" style={{ backgroundColor: cor.hex }} aria-label={`Etiqueta ${cor.label}`} />}
            <span className="block py-2.5 pl-9 pr-3">
                <span className={`block text-sm font-semibold break-words ${done ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{card.title}</span>
                {(card.due_date || card.note || chk.total > 0 || series) && (
                    <span className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                        {card.due_date && (
                            <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${done ? 'bg-gray-100 text-gray-500' : hoje ? 'bg-amber-100 text-amber-800' : vencido ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'}`}
                                title={card.start_time ? `${formatStoredDay(card.due_date)}, ${cardTimeLabel(card)}` : formatStoredDay(card.due_date)}>
                                <CalendarDays size={11} /> {hoje ? 'Hoje' : formatStoredDay(card.due_date).slice(0, 5)}{card.start_time ? ` · ${card.start_time}` : ''}
                            </span>
                        )}
                        {series && <span title={repeatSummary(series)} aria-label={repeatSummary(series)} className="inline-flex text-gray-400"><Repeat size={12} /></span>}
                        {chk.total > 0 && (
                            <span className={`inline-flex items-center gap-1 ${chk.done === chk.total ? 'text-green-700' : ''}`} aria-label={`Checklist: ${chk.done} de ${chk.total}`}>
                                <CheckSquare size={11} /> {chk.done}/{chk.total}
                            </span>
                        )}
                        {card.note && <AlignLeft size={12} className="text-gray-400" aria-label="Tem nota" />}
                    </span>
                )}
            </span>
        </div>
    );
};

interface ColumnHeaderProps {
    column: PersonalColumn;
    count: number;
    editing: boolean;
    onStartRename: () => void;
    onRename: (title: string) => void;
    onCancelRename: () => void;
    onMenu: () => void;
    dragHandleProps?: React.HTMLAttributes<HTMLDivElement> | null;
}

const ColumnHeader: React.FC<ColumnHeaderProps> = ({ column, count, editing, onStartRename, onRename, onCancelRename, onMenu, dragHandleProps }) => {
    const [titulo, setTitulo] = useState(column.title);
    useEffect(() => { if (editing) setTitulo(column.title); }, [editing, column.title]);
    return (
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-gray-200/70" {...(dragHandleProps || {})}>
            {editing ? (
                <input
                    autoFocus
                    onFocus={(e) => e.currentTarget.select()}
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); if (titulo.trim()) onRename(titulo); }
                        if (e.key === 'Escape') onCancelRename();
                    }}
                    onBlur={() => (titulo.trim() && titulo.trim() !== column.title ? onRename(titulo) : onCancelRename())}
                    maxLength={60}
                    className="min-w-0 flex-1 rounded border border-primary-300 px-2 py-1 text-sm font-semibold text-gray-900 outline-none"
                    aria-label="Nome da coluna"
                />
            ) : (
                // o título é por onde se arrasta a coluna (no computador); renomear pelo lápis ou pelo "⋯"
                <span className="group/t min-w-0 flex-1 flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-gray-800" onDoubleClick={onStartRename}>{column.title}</span>
                    <button type="button" onClick={onStartRename} title="Renomear" aria-label={`Renomear a coluna ${column.title}`} className="shrink-0 rounded p-0.5 text-gray-400 sm:opacity-0 sm:group-hover/t:opacity-100 hover:text-gray-700">
                        <Pencil size={11} />
                    </button>
                </span>
            )}
            <span className="shrink-0 rounded-full bg-white px-2 text-xs font-semibold text-gray-500">{count}</span>
            <button type="button" onClick={onMenu} aria-label={`Ações da coluna ${column.title}`} className="shrink-0 rounded p-1 text-gray-400 hover:bg-white hover:text-gray-700">
                <MoreHorizontal size={16} />
            </button>
        </div>
    );
};

interface AddInlineProps {
    label: string;
    placeholder: string;
    onAdd: (text: string) => void;
    className?: string;
}

/** "+ Novo cartão" / "+ Nova coluna": abre um campo; Enter cria e o campo continua aberto para o próximo; Esc fecha. */
const AddInline: React.FC<AddInlineProps> = ({ label, placeholder, onAdd, className = '' }) => {
    const [aberto, setAberto] = useState(false);
    const [texto, setTexto] = useState('');
    if (!aberto) {
        return (
            <button type="button" onClick={() => setAberto(true)} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-gray-500 hover:bg-white/70 hover:text-gray-800 ${className}`}>
                <Plus size={14} /> {label}
            </button>
        );
    }
    return (
        <div className={`flex items-center gap-1.5 ${className}`}>
            <input
                autoFocus
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); if (texto.trim()) { onAdd(texto); setTexto(''); } }
                    if (e.key === 'Escape') { setTexto(''); setAberto(false); }
                }}
                onBlur={() => { if (!texto.trim()) setAberto(false); }}
                placeholder={placeholder}
                maxLength={200}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 outline-none focus:border-primary-500"
            />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { if (texto.trim()) { onAdd(texto); setTexto(''); } }} className="shrink-0 rounded-lg bg-primary-600 p-1.5 text-white hover:bg-primary-700" aria-label={label}>
                <Plus size={16} />
            </button>
        </div>
    );
};

interface Props {
    userId: string;
    /** abrir este cartão ao entrar (o clique no cartão pessoal do Calendário) */
    openCardId?: string | null;
    onOpenCardHandled?: () => void;
}

const PersonalKanbanBoard: React.FC<Props> = ({ userId, openCardId, onOpenCardHandled }) => {
    const { board, carregado, carregando, erro } = usePersonalBoardState(userId);
    const isMobile = useIsMobile();
    const columns = sortColumns(board.columns);
    const [cardAberto, setCardAberto] = useState<string | null>(null);
    const [renomeando, setRenomeando] = useState<string | null>(null);
    const [menuColuna, setMenuColuna] = useState<PersonalColumn | null>(null);

    useEffect(() => {
        if (!openCardId || !carregado) return;   // espera o quadro chegar do banco
        if (board.cards.some((c) => c.id === openCardId)) setCardAberto(openCardId);
        onOpenCardHandled?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openCardId, carregado]);

    const card = cardAberto ? board.cards.find((c) => c.id === cardAberto) || null : null;
    const serieDe = (c: PersonalCard) => (c.series_id ? board.series.find((s) => s.id === c.series_id) || null : null);
    const ehAtualDaSerie = (c: PersonalCard) => !!c.series_id && currentCardOfSeries(board.cards, c.series_id)?.id === c.id;
    /** a série ativa de que este é o cartão atual (o ícone de repetir no cartão) */
    const serieAtiva = (c: PersonalCard) => { const s = serieDe(c); return s?.active && ehAtualDaSerie(c) ? s : null; };

    // a bolinha: concluir o cartão atual de uma repetição faz nascer o próximo — o aviso diz a data (ou que acabou)
    const alternarConcluido = (c: PersonalCard) => alternarConcluidoComAviso(userId, c);
    const fecharCartao = useCallback(() => setCardAberto(null), []);

    const onDragEnd = (r: DropResult) => {
        if (!r.destination) return;
        if (r.type === 'COLUMN') {
            if (r.destination.index !== r.source.index) store.moveColumn(userId, r.draggableId.replace(/^col-/, ''), r.destination.index);
            return;
        }
        if (r.destination.droppableId === r.source.droppableId && r.destination.index === r.source.index) return;
        store.moveCard(userId, r.draggableId, r.destination.droppableId, r.destination.index);
    };

    const excluirColuna = async (col: PersonalColumn) => {
        const n = cardsOfColumn(board.cards, col.id).length;
        const msg = n ? `A coluna "${col.title}" tem ${n === 1 ? '1 cartão' : `${n} cartões`}. Excluir a coluna e os cartões dela?` : `Excluir a coluna "${col.title}"?`;
        if (!(await systemDialogs.confirm(msg, { title: 'Excluir coluna', danger: true, confirmLabel: 'Excluir' }))) return;
        store.deleteColumn(userId, col.id);
    };

    const excluirConcluidos = async (col: PersonalColumn) => {
        const n = cardsOfColumn(board.cards, col.id).filter((c) => c.done_at).length;
        if (!(await systemDialogs.confirm(`Excluir ${n === 1 ? 'o cartão concluído' : `os ${n} cartões concluídos`} da coluna "${col.title}"?`, { title: 'Excluir os concluídos', danger: true, confirmLabel: 'Excluir' }))) return;
        store.deleteDoneCards(userId, col.id);
    };

    // a leitura que falhou nunca vira "quadro vazio": antes da primeira leitura de verdade, só o aviso (ou o carregando)
    if (!carregado) {
        return (
            <div className="h-full p-3 sm:p-6">
                {erro
                    ? <LoadErrorBanner what="o seu quadro" onRetry={() => recarregarQuadro(userId)} />
                    : <div className="flex items-center justify-center h-40 text-gray-400"><Loader2 className="animate-spin" size={22} /></div>}
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col min-h-0">
            {erro && <div className="flex-shrink-0 px-3 sm:px-6 pt-3"><LoadErrorBanner what="o seu quadro" onRetry={() => recarregarQuadro(userId)} /></div>}
            <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden p-3 sm:p-6 snap-x snap-mandatory sm:snap-none">
                <DragDropContext onDragEnd={onDragEnd}>
                    <Droppable droppableId="meu-kanban-colunas" type="COLUMN" direction="horizontal">
                        {(colsProvided) => (
                            <div ref={colsProvided.innerRef} {...colsProvided.droppableProps} className="h-full flex gap-4 w-max">
                                {columns.map((col, i) => {
                                    const cards = cardsOfColumn(board.cards, col.id);
                                    return (
                                        <Draggable key={col.id} draggableId={`col-${col.id}`} index={i} isDragDisabled={isMobile || renomeando === col.id}>
                                            {(colDrag) => (
                                                <div ref={colDrag.innerRef} {...colDrag.draggableProps} className="w-[85vw] sm:w-72 h-full flex-shrink-0 snap-start flex flex-col rounded-xl bg-gray-100 border border-gray-200/70">
                                                    <ColumnHeader
                                                        column={col}
                                                        count={cards.length}
                                                        editing={renomeando === col.id}
                                                        onStartRename={() => setRenomeando(col.id)}
                                                        onRename={(t) => { store.renameColumn(userId, col.id, t); setRenomeando(null); }}
                                                        onCancelRename={() => setRenomeando(null)}
                                                        onMenu={() => setMenuColuna(col)}
                                                        dragHandleProps={colDrag.dragHandleProps}
                                                    />
                                                    <Droppable droppableId={col.id} type="CARD">
                                                        {(provided, snap) => (
                                                            <div ref={provided.innerRef} {...provided.droppableProps} className={`flex-1 min-h-[80px] overflow-y-auto p-2 space-y-2 transition-colors ${snap.isDraggingOver ? 'bg-primary-50/60' : ''}`}>
                                                                {cards.map((c, idx) => (
                                                                    <Draggable key={c.id} draggableId={c.id} index={idx}>
                                                                        {(drag) => (
                                                                            // um <div> (não <button>): o arrastar da biblioteca não começa num botão; Espaço arrasta, Enter abre.
                                                                            // A bolinha é irmã do envoltório do arrastar (por cima do recuo do título), não filha
                                                                            <div ref={drag.innerRef} {...drag.draggableProps} className="relative">
                                                                                <div
                                                                                    {...drag.dragHandleProps}
                                                                                    onClick={() => setCardAberto(c.id)}
                                                                                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setCardAberto(c.id); } }}
                                                                                    aria-label={`Cartão ${c.title}${c.done_at ? ' (concluído)' : ''}`}
                                                                                    data-cartao={c.id}
                                                                                >
                                                                                    <CardTile card={c} series={serieAtiva(c)} />
                                                                                </div>
                                                                                <PersonalDoneToggle done={!!c.done_at} title={c.title} onToggle={() => alternarConcluido(c)}
                                                                                    className="absolute left-3" style={{ top: c.color ? 18 : 12 }} />
                                                                            </div>
                                                                        )}
                                                                    </Draggable>
                                                                ))}
                                                                {provided.placeholder}
                                                            </div>
                                                        )}
                                                    </Droppable>
                                                    <div className="flex-shrink-0 p-2 border-t border-gray-200/70">
                                                        <AddInline label="Novo cartão" placeholder="Título do cartão" onAdd={(t) => store.createCard(userId, col.id, t)} className="w-full" />
                                                    </div>
                                                </div>
                                            )}
                                        </Draggable>
                                    );
                                })}
                                {colsProvided.placeholder}
                                <div className="w-[85vw] sm:w-72 flex-shrink-0 snap-start">
                                    {columns.length === 0 && (
                                        <div className="mb-3 space-y-2">
                                            <p className="flex items-center gap-1.5 text-sm text-gray-500"><Columns size={14} /> Crie a primeira coluna do seu quadro — ou comece com três.</p>
                                            <button type="button" disabled={carregando} onClick={() => void store.createStarterColumns(userId)}
                                                className="w-full rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
                                                Começar com A fazer, Fazendo e Feito
                                            </button>
                                        </div>
                                    )}
                                    <AddInline label="Nova coluna" placeholder="Nome da coluna" onAdd={(t) => store.createColumn(userId, t)} className="w-full rounded-xl border-2 border-dashed border-gray-200 bg-white/50 px-2 py-1" />
                                </div>
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
            </div>

            {menuColuna && (
                <ActionSheet
                    title={menuColuna.title}
                    subtitle="Coluna do Meu Kanban"
                    onClose={() => setMenuColuna(null)}
                    items={[
                        { label: 'Renomear', icon: Pencil, onSelect: () => { setRenomeando(menuColuna.id); setMenuColuna(null); } },
                        { label: 'Mover para a esquerda', icon: ArrowLeft, disabled: columns[0]?.id === menuColuna.id, onSelect: () => { store.moveColumn(userId, menuColuna.id, columns.findIndex((c) => c.id === menuColuna.id) - 1); setMenuColuna(null); } },
                        { label: 'Mover para a direita', icon: ArrowRight, disabled: columns[columns.length - 1]?.id === menuColuna.id, onSelect: () => { store.moveColumn(userId, menuColuna.id, columns.findIndex((c) => c.id === menuColuna.id) + 1); setMenuColuna(null); } },
                        { label: 'Excluir os concluídos', icon: CheckCheck, disabled: !board.cards.some((c) => c.column_id === menuColuna.id && c.done_at), onSelect: () => { const c = menuColuna; setMenuColuna(null); void excluirConcluidos(c); } },
                        { label: 'Excluir coluna', icon: Trash2, danger: true, onSelect: () => { const c = menuColuna; setMenuColuna(null); void excluirColuna(c); } },
                    ]}
                />
            )}

            {card && <PersonalCardWindow userId={userId} cardId={card.id} onClose={fecharCartao} />}
        </div>
    );
};

export default PersonalKanbanBoard;
