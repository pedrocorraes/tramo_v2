import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';

/**
 * Abas para as telas longas, para cada assunto caber na altura de um notebook. Com `noEndereco` a aba escolhida vai no
 * "#" do endereço: um link como /configuracoes#parcelamento abre direto nela. O conteúdo das outras abas continua
 * montado, só escondido, para não perder o que foi digitado.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useAbas<T extends string>(ids: readonly T[], { noEndereco = true, inicial }: { noEndereco?: boolean; inicial?: T } = {}): [T, (v: T) => void] {
  const doEndereco = () => {
    // guarda mesmo que a aba ainda não exista (os dados podem não ter chegado); quem decide é a lista, abaixo
    return noEndereco ? ((window.location.hash.slice(1) as T) || null) : null;
  };
  const [escolhida, setEscolhida] = useState<T | null>(doEndereco);
  useEffect(() => {
    if (!noEndereco) return;
    const ler = () => {
      const h = window.location.hash.slice(1) as T;
      if (h) setEscolhida(h);
    };
    window.addEventListener('hashchange', ler);
    window.addEventListener('popstate', ler);
    return () => {
      window.removeEventListener('hashchange', ler);
      window.removeEventListener('popstate', ler);
    };
  }, [noEndereco]);

  const atual = escolhida && ids.includes(escolhida) ? escolhida : inicial && ids.includes(inicial) ? inicial : ids[0];
  const escolher = (v: T) => {
    setEscolhida(v);
    // troca o "#" sem criar um passo no histórico: o "voltar" do navegador continua saindo da tela
    if (noEndereco) window.history.replaceState(window.history.state, '', `#${v}`);
  };
  return [atual, escolher];
}

export interface ItemDeAba<T extends string> {
  id: T;
  nome: string;
  /** Quantos problemas há dentro: aparece ao lado do nome, para não ficarem escondidos. */
  alerta?: number;
}

export function Abas<T extends string>({ rotulo, itens, atual, aoEscolher, className = '' }: { rotulo: string; itens: ItemDeAba<T>[]; atual: T; aoEscolher: (v: T) => void; className?: string }) {
  function teclado(e: KeyboardEvent<HTMLDivElement>) {
    const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const i = (itens.findIndex((x) => x.id === atual) + passo + itens.length) % itens.length;
    aoEscolher(itens[i].id);
    (e.currentTarget.children[i] as HTMLElement | undefined)?.focus();
  }
  return (
    <div role="tablist" aria-label={rotulo} onKeyDown={teclado} className={`flex overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_theme(colors.ink.700)] ${className}`}>
      {itens.map((x) => (
        <button
          key={x.id}
          type="button"
          role="tab"
          aria-selected={x.id === atual}
          tabIndex={x.id === atual ? 0 : -1}
          onClick={() => aoEscolher(x.id)}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 font-medium transition-colors ${x.id === atual ? 'border-tramo-400 text-paper-50' : 'border-transparent text-paper-500 hover:text-paper-100'}`}
        >
          {x.nome}
          {!!x.alerta && <span className="num rounded-full bg-warn/15 px-1.5 text-xs text-warn">{x.alerta}</span>}
        </button>
      ))}
    </div>
  );
}

export function Aba({ ativa, children, className }: { ativa: boolean; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" hidden={!ativa} className={className}>
      {children}
    </div>
  );
}
