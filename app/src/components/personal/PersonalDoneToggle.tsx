import React from 'react';
import { Check } from 'lucide-react';

// "Meu Kanban" (ajustes do Pedro, 12/11/2026): a bolinha antes do título — marca o cartão como concluído (fica na mesma
// coluna, riscado e esmaecido); de novo, reabre. No cartão da coluna e na janela do cartão.

interface Props {
    done: boolean;
    title: string;
    onToggle: () => void;
    size?: number;
    className?: string;
    style?: React.CSSProperties;
}

const PersonalDoneToggle: React.FC<Props> = ({ done, title, onToggle, size = 18, className = '', style }) => (
    <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        aria-pressed={done}
        aria-label={done ? `Reabrir o cartão ${title}` : `Concluir o cartão ${title}`}
        title={done ? 'Concluído — clique para reabrir' : 'Marcar como concluído'}
        style={{ width: size, height: size, ...style }}
        className={`group/done shrink-0 rounded-full border-2 flex items-center justify-center transition-colors ${done
            ? 'border-green-500 bg-green-500 text-white'
            : 'border-gray-300 bg-white text-transparent hover:border-green-500 hover:text-green-500'} ${className}`}
    >
        <Check size={Math.round(size * 0.62)} strokeWidth={3} />
    </button>
);

export default PersonalDoneToggle;
