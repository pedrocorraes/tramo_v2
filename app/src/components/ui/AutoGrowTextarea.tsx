import React, { useCallback, useLayoutEffect, useRef } from 'react';

// Um campo de uma linha de texto que cresce com o conteúdo, sem cortar (pedido do Pedro, 14/11/2026 — o "Concluído quando" e
// o "Vale para" dos roteiros de obra). Quebra a linha sozinho; Enter não cria parágrafo (o texto é uma frase) e uma quebra
// colada vira espaço. A altura acompanha o texto e a largura do campo (a janela ou a coluna mudando de tamanho).
type AutoGrowTextareaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value' | 'rows'> & {
    value: string;
    onValueChange: (value: string) => void;
};

const AutoGrowTextarea: React.FC<AutoGrowTextareaProps> = ({ value, onValueChange, className = '', onKeyDown, ...rest }) => {
    const ref = useRef<HTMLTextAreaElement>(null);

    const ajustar = useCallback(() => {
        const el = ref.current;
        if (!el) return;
        el.style.height = 'auto';
        // scrollHeight não conta a borda; com box-sizing border-box, a altura tem de somá-la (senão corta 2 px)
        el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    }, []);

    useLayoutEffect(() => { ajustar(); }, [value, ajustar]);

    // a largura muda (a janela, o celular deitado, a coluna da grade): a quebra das linhas muda, a altura também
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        let largura = el.clientWidth;
        const ro = new ResizeObserver(() => {
            if (el.clientWidth === largura) return;
            largura = el.clientWidth;
            ajustar();
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [ajustar]);

    return (
        <textarea
            {...rest}
            ref={ref}
            rows={1}
            value={value}
            onChange={(e) => onValueChange(e.target.value.replace(/\s*[\r\n]+\s*/g, ' '))}
            onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
                onKeyDown?.(e);
            }}
            className={`resize-none overflow-hidden leading-snug ${className}`}
        />
    );
};

export default AutoGrowTextarea;
