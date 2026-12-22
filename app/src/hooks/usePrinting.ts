import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * true enquanto o navegador imprime (13/11/2026, o Fluxo de Caixa em branco/cortado na impressão): no "beforeprint" a tela é
 * redesenhada NA HORA (flushSync), antes de o navegador montar a folha — o gráfico, que mede a largura da tela, pode então ser
 * desenhado com a largura da folha; no "afterprint" volta ao normal.
 */
export function usePrinting(): boolean {
    const [imprimindo, setImprimindo] = useState(false);
    useEffect(() => {
        const antes = () => flushSync(() => setImprimindo(true));
        const depois = () => setImprimindo(false);
        window.addEventListener('beforeprint', antes);
        window.addEventListener('afterprint', depois);
        return () => {
            window.removeEventListener('beforeprint', antes);
            window.removeEventListener('afterprint', depois);
        };
    }, []);
    return imprimindo;
}
