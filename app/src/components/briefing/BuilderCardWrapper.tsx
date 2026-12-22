import React from 'react';
import { Eye, EyeOff, Settings2 } from 'lucide-react';

interface BuilderCardWrapperProps {
    children: React.ReactNode;
    isTemplateBuilder?: boolean;
    /** Q-FA3.2: chave ausente (undefined) = card VISÍVEL. Só `false` oculta. */
    isVisible?: boolean;
    label?: string;
    onToggle?: () => void;
    /** Classe do item na grade do setor (col-span por tamanho do card). */
    className?: string;
}

export const BuilderCardWrapper: React.FC<BuilderCardWrapperProps> = ({
    children,
    isTemplateBuilder,
    isVisible: isVisibleProp,
    label,
    onToggle,
    className,
}) => {
    const isVisible = isVisibleProp !== false;
    // MODO PREENCHIMENTO (NORMAL):
    if (!isTemplateBuilder) {
        if (!isVisible) return null;
        return className ? <div className={className}>{children}</div> : <>{children}</>;
    }

    // MODO EDITOR (VISUAL):
    return (
        <div
            className={`relative rounded-xl transition-all duration-300 ${!isVisible
                ? 'border-2 border-dashed border-red-200 bg-red-50/30'
                : 'border-2 border-transparent hover:border-primary-200'
                } ${className || ''}`}
        >

            {/* --- BARRA DE CONTROLE (Só aparece no modo editor) --- */}
            <div className="mb-1 flex items-center justify-between border-b border-gray-100/50 px-1 py-1.5">

                {/* Label do Card */}
                <div className="flex min-w-0 items-center gap-2">
                    <div className={`rounded-md p-1 ${isVisible ? 'bg-primary-100 text-primary-600' : 'bg-red-100 text-red-500'}`}>
                        <Settings2 size={12} />
                    </div>
                    <span className={`truncate text-[11px] font-bold uppercase tracking-wider ${isVisible ? 'text-gray-500' : 'text-red-400'}`}>
                        {label || 'Seção'} • {isVisible ? 'Visível' : 'Oculto'}
                    </span>
                </div>

                {/* Botão Toggle */}
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggle && onToggle();
                    }}
                    className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold shadow-sm transition-all ${isVisible
                        ? 'border border-gray-200 bg-white text-red-600 hover:border-red-200 hover:bg-red-50'
                        : 'bg-primary-600 text-white hover:bg-primary-700'
                        }`}
                >
                    {isVisible ? (
                        <>
                            <EyeOff size={12} /> Ocultar
                        </>
                    ) : (
                        <>
                            <Eye size={12} /> Ativar card
                        </>
                    )}
                </button>
            </div>

            {/* --- CONTEÚDO DO CARD --- */}
            <div className={`${!isVisible ? 'opacity-40 pointer-events-none grayscale blur-[1px]' : ''}`}>
                {children}
            </div>

        </div>
    );
};
