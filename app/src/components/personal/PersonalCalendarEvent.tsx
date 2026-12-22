import React from 'react';
import { Lock, Repeat } from 'lucide-react';
import { personalCalendarLabel, type PersonalCalendarKind } from '../../utils/personalKanban.ts';

// "Meu Kanban" (12/11/2026): o cartão pessoal no Calendário — só a própria pessoa o vê. Ajuste do Pedro (12/11, à noite):
// o MESMO desenho da tarefa (a cor e a borda vêm do estilo do evento, como o de uma tarefa da pessoa), só com o cadeado
// pequeno antes do título; na segunda linha, onde a tarefa diz o projeto, "Meu Kanban". A prévia de uma próxima repetição
// (não é cartão) leva o ícone de repetir no lugar do cadeado e fica esmaecida (no estilo do evento).
const PersonalCalendarEvent: React.FC<{ title: string; kind?: PersonalCalendarKind }> = ({ title, kind = 'card' }) => (
    <div className="h-full flex flex-col justify-center px-1 leading-tight overflow-hidden" title={`${title} — ${personalCalendarLabel(kind)}`}>
        <div className="font-bold text-xs truncate flex items-center gap-1">
            {kind === 'preview' ? <Repeat size={10} className="flex-shrink-0" aria-hidden="true" /> : <Lock size={10} className="flex-shrink-0" aria-label="Só você vê" />}
            <span className="truncate">{title}</span>
        </div>
        <div className="text-[10px] opacity-90 truncate">{personalCalendarLabel(kind)}</div>
    </div>
);

export default PersonalCalendarEvent;
