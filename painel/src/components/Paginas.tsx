import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Listas longas em páginas, para a tela caber na altura de um notebook. A página de cada lista fica guardada enquanto o
 * painel está aberto: abrir um item e voltar cai na mesma página. Quando o filtro muda (`chave`), volta para a primeira.
 */
const lembradas = new Map<string, { chave: string; pagina: number }>();

// eslint-disable-next-line react-refresh/only-export-components
export function usePaginas<T>(lista: string, itens: readonly T[], porPagina: number, chave = '') {
  const [estado, setEstado] = useState(() => lembradas.get(lista) ?? { chave, pagina: 0 });
  const total = Math.max(1, Math.ceil(itens.length / porPagina));
  const pagina = Math.min(estado.chave === chave ? estado.pagina : 0, total - 1);
  const ir = (p: number) => {
    lembradas.set(lista, { chave, pagina: p });
    setEstado({ chave, pagina: p });
  };
  return { visiveis: itens.slice(pagina * porPagina, (pagina + 1) * porPagina), pagina, total, porPagina, quantos: itens.length, ir };
}

type Paginas = Omit<ReturnType<typeof usePaginas>, 'visiveis'>;

interface Props {
  p: Paginas;
  /** O servidor ainda tem mais itens além dos já carregados. */
  aindaHa?: boolean;
  aoBuscarMais?: () => Promise<void>;
  buscando?: boolean;
}

export function Paginador({ p, aindaHa = false, aoBuscarMais, buscando = false }: Props) {
  if (p.total <= 1 && !aindaHa) return null;
  const ultima = p.pagina >= p.total - 1;
  async function proxima() {
    if (ultima && aoBuscarMais) await aoBuscarMais();
    p.ir(p.pagina + 1);
  }
  return (
    <nav aria-label="Páginas da lista" className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="num text-sm text-paper-500" role="status">
        {p.pagina * p.porPagina + 1}–{Math.min((p.pagina + 1) * p.porPagina, p.quantos)} de {p.quantos}
        {aindaHa ? ' ou mais' : ''}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => p.ir(p.pagina - 1)} disabled={p.pagina === 0} className="botao-discreto px-3">
          <ChevronLeft aria-hidden className="h-4 w-4" /> Anterior
        </button>
        <button type="button" onClick={() => void proxima()} disabled={buscando || (ultima && !aindaHa)} className="botao-discreto px-3">
          {buscando ? 'Carregando…' : 'Próxima'} <ChevronRight aria-hidden className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
