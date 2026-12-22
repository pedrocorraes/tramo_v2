import React, { useState } from 'react';
import { X, Trash2, Lock, CalendarDays, Repeat } from 'lucide-react';
import PersonalDoneToggle from './PersonalDoneToggle.tsx';
import PersonalCardChecklist from './PersonalCardChecklist.tsx';
import type { PersonalCard, PersonalCardColor, PersonalCardFields, PersonalColumn, PersonalRepeat, PersonalRepeatEnd, PersonalRepeatFrequency, PersonalSeries } from '../../types/personalKanban.ts';
import { PERSONAL_CARD_COLORS, REPEAT_FREQUENCIES, hhmm, oneHourAfter, repeatSummary, sortColumns } from '../../utils/personalKanban.ts';
import { formatStoredDay, localISODate } from '../../utils/dateOnly.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';

// "Meu Kanban" (12/11/2026): a janela de um cartão pessoal. Só a pessoa vê. Ajustes do Pedro (12/11, 19h53):
// sem o campo "Coluna" (o cartão fica onde foi criado; muda arrastando); a etiqueta em bolinhas coloridas (12/11, à noite);
// o X para tirar a data; o horário opcional (12/11, à noite); a bolinha do concluído antes do título; o checklist; a
// repetição (a mesma das tarefas avulsas).
// O título, a nota, a data e o horário, a etiqueta e a repetição vão com o "Salvar" (fechar com mudanças pergunta antes); o
// checklist e a bolinha gravam na hora, como o checklist da tarefa.

// o ajuste fino de 13/11 (o Pedro testou com o Bloco 47): os campos com a mesma altura (h-9) e larguras proporcionais; a data e
// o horário numa linha só; as etiquetas em bolinhas pequenas; os espaços e as frases de ajuda curtos — no notebook (1280 px,
// zoom 100%) um cartão comum cabe sem rolar
const LABEL = 'mb-1 block text-[11px] font-bold uppercase tracking-wide text-gray-400';
const CAIXA = 'h-9 rounded-lg border border-gray-300 px-2.5 text-sm text-gray-900 outline-none focus:border-primary-500';
const FIELD = `${CAIXA} w-full`;
const DATE_FIELD = `${CAIXA} w-[9.75rem] shrink-0`;
const TIME_FIELD = `${CAIXA} w-[6.75rem] shrink-0`;

interface LabelDotsProps {
    value: PersonalCardColor | null;
    onChange: (v: PersonalCardColor | null) => void;
}

/**
 * A etiqueta (pedido do Pedro, 12/11/2026, à noite; ajuste fino de 13/11): bolinhas pequenas (18 px) lado a lado, para clicar — a
 * primeira, vazia e riscada, do mesmo tamanho, é "Sem etiqueta"; o nome da cor na dica ao passar o mouse (e para o leitor de
 * tela). A escolhida ganha um anel fino na cor do escritório (contorno com um vão, sem fundo branco — vale no escuro). O botão
 * tem uma folga em volta da bolinha, para o dedo no celular.
 */
const LabelDots: React.FC<LabelDotsProps> = ({ value, onChange }) => {
    const anel = (on: boolean) => (on ? 'outline outline-[1.5px] outline-offset-2 outline-primary-500' : '');
    return (
        <div role="radiogroup" aria-label="Etiqueta" className="flex flex-wrap items-center gap-1">
            <button type="button" role="radio" aria-checked={value === null} title="Sem etiqueta" aria-label="Sem etiqueta" onClick={() => onChange(null)} className="group rounded-full p-1">
                <span className={`relative block h-[18px] w-[18px] rounded-full border-[1.5px] border-gray-300 group-hover:border-gray-400 ${anel(value === null)}`}>
                    <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-[1.5px] w-3 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-gray-300" />
                </span>
            </button>
            {PERSONAL_CARD_COLORS.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={value === c.id} title={c.label} aria-label={c.label} onClick={() => onChange(c.id)} className="group rounded-full p-1">
                    <span style={{ backgroundColor: c.hex }} className={`block h-[18px] w-[18px] rounded-full group-hover:brightness-110 ${anel(value === c.id)}`} />
                </button>
            ))}
        </div>
    );
};

interface RepeatFieldsProps {
    value: PersonalRepeat | null;
    onChange: (v: PersonalRepeat | null) => void;
}

/**
 * Repetir: a frequência e quando termina (nunca, numa data ou depois de N vezes) — as opções das tarefas avulsas. Numa linha só
 * (13/11): Repetir · Termina · a data final ou as vezes; no celular, o terceiro campo desce para a linha de baixo.
 */
const RepeatFields: React.FC<RepeatFieldsProps> = ({ value, onChange }) => (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
        <div className="min-w-0">
            <label className={LABEL}>Repetir</label>
            <select
                value={value?.frequency || ''}
                onChange={(e) => {
                    const f = e.target.value as PersonalRepeatFrequency | '';
                    onChange(f ? { frequency: f, end_type: value?.end_type || 'never', end_date: value?.end_date || null, end_count: value?.end_count ?? null } : null);
                }}
                aria-label="Repetir"
                className={FIELD}
            >
                <option value="">Não repete</option>
                {REPEAT_FREQUENCIES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
        </div>
        {value && (
            <div className="min-w-0">
                <label className={LABEL}>Termina</label>
                <select value={value.end_type} onChange={(e) => onChange({ ...value, end_type: e.target.value as PersonalRepeatEnd })} aria-label="Termina" className={FIELD}>
                    <option value="never">Nunca</option>
                    <option value="until_date">Até uma data</option>
                    <option value="after_count">Depois de N vezes</option>
                </select>
            </div>
        )}
        {value?.end_type === 'until_date' && (
            <div className="min-w-0">
                <label className={LABEL}>Até</label>
                <input type="date" value={value.end_date || ''} onChange={(e) => onChange({ ...value, end_date: e.target.value || null })} aria-label="Data final da repetição" className={FIELD} />
            </div>
        )}
        {value?.end_type === 'after_count' && (
            <div className="min-w-0">
                <label className={LABEL}>Vezes (com este)</label>
                <input type="text" inputMode="numeric" value={value.end_count ?? ''} placeholder="10"
                    onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); onChange({ ...value, end_count: Number.isFinite(n) ? n : null }); }}
                    aria-label="Quantas vezes" className={FIELD} />
            </div>
        )}
    </div>
);

interface Props {
    card: PersonalCard;
    columns: PersonalColumn[];
    /** a série do cartão, se ele é uma repetição; isCurrent = é o cartão atual dela (onde a repetição se muda) */
    series: PersonalSeries | null;
    isCurrentOfSeries: boolean;
    onSave: (fields: PersonalCardFields) => void;
    onDelete: () => void;
    onClose: () => void;
    onToggleDone: () => void;
    onChecklistAdd: (text: string) => void;
    onChecklistRename: (itemId: string, text: string) => void;
    onChecklistToggle: (itemId: string) => void;
    onChecklistMove: (from: number, to: number) => void;
    onChecklistDelete: (itemId: string) => void;
}

const repeatOf = (s: PersonalSeries | null, isCurrent: boolean): PersonalRepeat | null =>
    s && s.active && isCurrent ? { frequency: s.frequency, end_type: s.end_type, end_date: s.end_date, end_count: s.end_count } : null;

const PersonalCardModal: React.FC<Props> = ({ card, columns, series, isCurrentOfSeries, onSave, onDelete, onClose, onToggleDone, onChecklistAdd, onChecklistRename, onChecklistToggle, onChecklistMove, onChecklistDelete }) => {
    const inicial: PersonalCardFields = { title: card.title, note: card.note, due_date: card.due_date, start_time: card.start_time, end_time: card.end_time, color: card.color, repeat: repeatOf(series, isCurrentOfSeries) };
    const [f, setF] = useState<PersonalCardFields>(inicial);
    const set = <K extends keyof PersonalCardFields>(k: K, v: PersonalCardFields[K]) => setF((prev) => ({ ...prev, [k]: v }));
    // o horário (12/11, à noite; Bloco 47): opcional; sem data não há horário (tirar a data tira o horário junto); escolher
    // o início sugere o fim uma hora depois (também quando o fim ficaria antes do início); apagar o início tira o horário
    const mudarData = (d: string | null) => setF((prev) => (d ? { ...prev, due_date: d } : { ...prev, due_date: null, start_time: null, end_time: null }));
    const mudarInicio = (v: string) => setF((prev) => {
        const ini = hhmm(v);
        if (!ini) return { ...prev, start_time: null, end_time: null };
        return { ...prev, start_time: ini, end_time: prev.end_time && prev.end_time > ini ? prev.end_time : oneHourAfter(ini) };
    });
    const mudarFim = (v: string) => set('end_time', hhmm(v));
    const done = !!card.done_at;
    // um cartão antigo de uma série (já nasceu o seguinte — também ao concluir este com a janela aberta): a repetição
    // continua no cartão atual, não se edita aqui nem conta como mudança
    const repeticaoAntiga = !!series && !isCurrentOfSeries;
    const comparavel = (x: PersonalCardFields) => JSON.stringify(repeticaoAntiga ? { ...x, repeat: null } : x);
    const mudou = comparavel(f) !== comparavel(inicial);
    // o próximo cartão da repetição nasce na PRIMEIRA coluna do quadro (decisão do Pedro de 12/11/2026)
    const colunaDaSerie = sortColumns(columns)[0] || null;

    const fechar = async () => {
        if (mudou && !(await systemDialogs.confirm('Este cartão tem mudanças que ainda não foram salvas. Sair sem salvar?', { title: 'Mudanças não salvas', confirmLabel: 'Sair sem salvar', cancelLabel: 'Continuar editando' }))) return;
        onClose();
    };
    const salvar = () => {
        if (!f.title.trim()) return void systemDialogs.alert('Dê um título para o cartão.');
        if (!!f.start_time !== !!f.end_time) return void systemDialogs.alert('Informe o início e o fim do horário, ou deixe os dois vazios (o dia inteiro).');
        if (f.start_time && f.end_time && f.end_time <= f.start_time) return void systemDialogs.alert('O fim do horário precisa ser depois do início, no mesmo dia.');
        if (f.start_time && !f.due_date) return void systemDialogs.alert('Para ter horário, escolha a data do cartão.');
        const r = repeticaoAntiga ? null : f.repeat;
        if (r) {
            if (!f.due_date) return void systemDialogs.alert('Para repetir, escolha a data do cartão — ela é a primeira repetição.');
            if (r.end_type === 'until_date' && !r.end_date) return void systemDialogs.alert('Escolha até quando o cartão se repete.');
            if (r.end_type === 'until_date' && r.end_date && r.end_date < f.due_date) return void systemDialogs.alert('A data final da repetição precisa ser no dia do cartão ou depois.');
            if (r.end_type === 'after_count' && (!r.end_count || r.end_count < 1)) return void systemDialogs.alert('Diga quantas vezes o cartão se repete.');
            const jaNasceram = series?.active && isCurrentOfSeries ? series.created_count : 1;
            if (r.end_type === 'after_count' && r.end_count && r.end_count < jaNasceram) return void systemDialogs.alert(`Esta repetição já teve ${jaNasceram} cartões: escolha ${jaNasceram} vezes ou mais.`);
        }
        onSave({ ...f, repeat: r ? { ...r, end_date: r.end_type === 'until_date' ? r.end_date : null, end_count: r.end_type === 'after_count' ? r.end_count : null } : null });
    };
    const excluir = async () => {
        const paraSerie = !!series?.active && isCurrentOfSeries;
        const msg = paraSerie ? `Excluir o cartão "${card.title}"? Ele se repete: excluindo, a repetição para (os cartões que já nasceram ficam).` : `Excluir o cartão "${card.title}"?`;
        if (!(await systemDialogs.confirm(msg, { danger: true, confirmLabel: 'Excluir' }))) return;
        onDelete();
    };

    // a ajuda de uma linha embaixo da data: sem data, onde o cartão aparece; com data e sem horário, que é o dia inteiro
    const ajudaData = !f.due_date ? 'Com data, aparece no seu Calendário (só você vê).' : !f.start_time ? 'Sem horário = dia inteiro.' : '';
    const ordinalSerie = series?.active && isCurrentOfSeries && series.created_count > 1 ? ` · ${series.created_count}º cartão` : '';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4" role="dialog" aria-modal="true" aria-label="Cartão do Meu Kanban">
            <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
                <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
                        <Lock size={13} className="text-gray-500" /> Cartão pessoal
                        <span className="font-normal text-xs text-gray-500">· só você vê</span>
                    </div>
                    <button type="button" onClick={fechar} aria-label="Fechar" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-200"><X size={17} /></button>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <PersonalDoneToggle done={done} title={card.title} onToggle={onToggleDone} size={22} />
                            <input type="text" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={200} aria-label="Título" placeholder="Título do cartão"
                                className={`${FIELD} h-10 text-base font-semibold ${done ? 'line-through text-gray-500' : ''}`} />
                        </div>
                        {card.done_at && <p className="mt-1 pl-8 text-[11px] font-medium text-green-700">Concluído em {formatStoredDay(localISODate(new Date(card.done_at)))} — a bolinha reabre.</p>}
                    </div>
                    <div>
                        <label className={LABEL}>Data</label>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
                            <input type="date" value={f.due_date || ''} onChange={(e) => mudarData(e.target.value || null)} aria-label="Data" className={DATE_FIELD} />
                            <div className="flex items-center gap-1.5 text-sm text-gray-500">
                                <span>das</span>
                                <input type="time" value={f.start_time || ''} onChange={(e) => mudarInicio(e.target.value)} aria-label="Início do horário" disabled={!f.due_date}
                                    title={f.due_date ? undefined : 'Escolha a data primeiro'} className={`${TIME_FIELD} disabled:opacity-50`} />
                                <span>às</span>
                                <input type="time" value={f.end_time || ''} onChange={(e) => mudarFim(e.target.value)} aria-label="Fim do horário" disabled={!f.due_date}
                                    title={f.due_date ? undefined : 'Escolha a data primeiro'} className={`${TIME_FIELD} disabled:opacity-50`} />
                                {(f.due_date || f.start_time || f.end_time) && (
                                    <button type="button" onClick={() => mudarData(null)} title="Limpar a data e o horário" aria-label="Limpar a data e o horário"
                                        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                                        <X size={16} />
                                    </button>
                                )}
                            </div>
                        </div>
                        {ajudaData && <p className="mt-1 flex items-center gap-1 text-[11px] text-gray-400"><CalendarDays size={11} className="shrink-0" /> {ajudaData}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Etiqueta</span>
                        <LabelDots value={f.color} onChange={(v) => set('color', v)} />
                    </div>
                    {repeticaoAntiga ? (
                        <p className="flex items-center gap-1.5 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
                            <Repeat size={12} /> Este foi o {card.occurrence}º cartão de uma repetição — {series?.active ? 'ela continua no cartão mais novo' : 'ela já terminou'}.
                        </p>
                    ) : (
                        <div>
                            <RepeatFields value={f.repeat} onChange={(v) => set('repeat', v)} />
                            {f.repeat && (
                                <p className="mt-1 truncate text-[11px] text-gray-500" title={`${repeatSummary(f.repeat)}. O próximo nasce quando você concluir este${colunaDaSerie ? `, em ${colunaDaSerie.title}` : ''}${f.start_time ? ', com o mesmo horário' : ''}.`}>
                                    {repeatSummary(f.repeat)}. Ao concluir, nasce o próximo{colunaDaSerie ? <> em <strong>{colunaDaSerie.title}</strong></> : null}{f.start_time ? ', mesmo horário' : ''}{ordinalSerie}.
                                </p>
                            )}
                        </div>
                    )}
                    <div>
                        <label className={LABEL}>Nota</label>
                        <textarea value={f.note} onChange={(e) => set('note', e.target.value)} rows={3} placeholder="Anotações, lembretes, links…" aria-label="Nota"
                            className="block w-full resize-y rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-gray-900 outline-none focus:border-primary-500" />
                    </div>
                    <PersonalCardChecklist
                        items={card.checklist}
                        onAdd={onChecklistAdd}
                        onRename={onChecklistRename}
                        onToggle={onChecklistToggle}
                        onMove={onChecklistMove}
                        onDelete={onChecklistDelete}
                    />
                </div>
                <div className="flex items-center gap-2 border-t border-gray-100 bg-gray-50 px-4 py-2.5">
                    <button type="button" onClick={excluir} className="mr-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"><Trash2 size={14} /> Excluir</button>
                    <button type="button" onClick={fechar} className="hidden sm:inline-flex rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200">Cancelar</button>
                    <button type="button" onClick={salvar} className="rounded-lg bg-primary-600 px-5 py-2 text-sm font-bold text-white hover:bg-primary-700">Salvar</button>
                </div>
            </div>
        </div>
    );
};

export default PersonalCardModal;
