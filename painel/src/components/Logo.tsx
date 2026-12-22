// BASE_URL: "/" no desenvolvimento, "/painel/" na VPS
const marca = (arquivo: string) => `${import.meta.env.BASE_URL}brand/${arquivo}`;

/** A logo do Tramo na versão para fundo escuro (o texto em cinza-claro; o símbolo, nas cores da marca). */
export function Logo({ className = 'h-8' }: { className?: string }) {
  return <img src={marca('tramo-logo-dark-background.svg')} alt="Tramo" className={className} />;
}

export function Simbolo({ className = 'h-8 w-8' }: { className?: string }) {
  return <img src={marca('tramo-icon.svg')} alt="Tramo" className={className} />;
}
