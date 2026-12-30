import type { EscritorioEmUso } from '../lib/api';
import { ASSINATURA, duracao } from '../lib/uso';
import { Chip } from './Chip';

/** O ponto a que o escritório chegou na assinatura e quanto tempo durou a visita mais longa. */
export function SeloDaAssinatura({ e }: { e: EscritorioEmUso }) {
  if (!e.checkout) return <span className="text-sm text-paper-500">não abriu</span>;
  const a = ASSINATURA[e.checkout];
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Chip tom={a.tom}>{a.texto}</Chip>
      {e.checkout_seconds !== null && <span className="num text-[13px] text-paper-500">{duracao(e.checkout_seconds)}</span>}
    </span>
  );
}
