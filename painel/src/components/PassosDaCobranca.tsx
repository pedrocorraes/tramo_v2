import { Check, Clock, Minus, TriangleAlert } from 'lucide-react';
import type { PassosDaCobranca as Cobranca } from '../lib/api';
import { dataHora } from '../lib/format';

/** feito; espera = é o que falta agora; problema = pede uma pessoa; depois = ainda não chegou a vez; nao = não vai acontecer. */
type Estado = 'feito' | 'espera' | 'problema' | 'depois' | 'nao';
interface Passo {
  nome: string;
  estado: Estado;
  texto: string;
}

const PAGA = ['paid', 'refunded', 'partially_refunded', 'chargeback'];

/** O caminho do dinheiro até a prefeitura, nesta ordem: Mercado Pago, pagamento, nota no Bling, NFS-e enviada. */
function passosDe(c: Cobranca): Passo[] {
  const paga = PAGA.includes(c.status) || c.paid_at !== null;
  const morta = c.status === 'canceled' && !paga;
  const n = c.tax;
  if (c.free) {
    return ['Enviada ao Mercado Pago', 'Pagamento recebido', 'Nota criada no Bling', 'NFS-e enviada'].map((nome, i) => ({ nome, estado: 'nao', texto: i < 2 ? 'Nada a cobrar' : 'Sem nota' }));
  }

  const envio: Passo = {
    nome: 'Enviada ao Mercado Pago',
    ...(c.checkout_sent_at ? { estado: 'feito', texto: dataHora(c.checkout_sent_at) } : morta ? { estado: 'nao', texto: 'Cobrança cancelada' } : { estado: 'espera', texto: 'O cliente ainda não escolheu como pagar' }),
  };
  const pagamento: Passo = {
    nome: 'Pagamento recebido',
    ...(paga
      ? { estado: 'feito', texto: c.status === 'refunded' ? 'Recebido e estornado' : c.status === 'chargeback' ? 'Recebido e contestado' : dataHora(c.paid_at) }
      : morta
        ? { estado: 'nao', texto: 'Cobrança cancelada' }
        : c.status === 'overdue'
          ? { estado: 'problema', texto: 'Vencida, sem pagamento' }
          : { estado: c.checkout_sent_at ? 'espera' : 'depois', texto: 'Aguardando o cliente' }),
  };
  const nota: Passo = { nome: 'Nota criada no Bling', estado: morta ? 'nao' : 'depois', texto: morta ? 'Sem nota' : 'Depois do pagamento' };
  const prefeitura: Passo = { nome: 'NFS-e enviada', estado: morta ? 'nao' : 'depois', texto: morta ? 'Sem nota' : 'Depois da nota' };

  if (paga && !n) Object.assign(nota, { estado: 'espera', texto: 'Na fila' });
  if (n) {
    if (n.status === 'issued' || (n.status === 'review' && n.issued_at)) {
      Object.assign(nota, { estado: n.status === 'review' ? 'problema' : 'feito', texto: n.status === 'review' ? 'Pede conferência' : n.number ? `Nº ${n.number}` : dataHora(n.issued_at) });
      Object.assign(prefeitura, n.sent_to_city ? { estado: 'feito', texto: n.city_sent_at ? dataHora(n.city_sent_at) : 'Enviada' } : { estado: 'espera', texto: 'Falta enviar' });
    } else if (n.status === 'pending' && n.awaiting_command) {
      Object.assign(nota, { nome: 'Nota fiscal', estado: 'espera', texto: 'Aguardando emissão' });
    } else if (n.status === 'pending') {
      Object.assign(nota, { estado: 'espera', texto: n.last_error ? 'Falhou, vai tentar de novo' : 'Na fila' });
    } else if (n.status === 'canceled') {
      Object.assign(nota, { estado: 'nao', texto: 'Nota cancelada' });
      Object.assign(prefeitura, { estado: 'nao', texto: 'Nota cancelada' });
    } else {
      Object.assign(nota, { estado: 'problema', texto: n.status === 'failed' ? 'Falhou' : 'Pede conferência' });
    }
    // no Bling simulado a nota não existe lá: não dizer que foi criada
    if (n.simulated) {
      nota.nome = 'Nota simulada';
      nota.texto = `${nota.texto} · não vai ao Bling`;
    }
  }
  return [envio, pagamento, nota, prefeitura];
}

const VISUAL: Record<Estado, { icone: typeof Check; bola: string; texto: string; leitura: string }> = {
  feito: { icone: Check, bola: 'border-ok/50 bg-ok/15 text-ok', texto: 'text-paper-300', leitura: 'feito' },
  espera: { icone: Clock, bola: 'border-warn/50 bg-warn/10 text-warn', texto: 'text-warn', leitura: 'aguardando' },
  problema: { icone: TriangleAlert, bola: 'border-bad/50 bg-bad/10 text-bad', texto: 'text-bad', leitura: 'com problema' },
  depois: { icone: Minus, bola: 'border-ink-600 text-paper-500', texto: 'text-paper-500', leitura: 'ainda não' },
  nao: { icone: Minus, bola: 'border-ink-600 text-paper-500', texto: 'text-paper-500', leitura: 'não se aplica' },
};

function textoDoPedido(o: NonNullable<Cobranca['order']>): string {
  if (o.status === 'created') return o.number ? `nº ${o.number} criado` : 'criado';
  if (o.status === 'failed') return `não foi criado. ${o.error}`;
  if (o.status === 'unknown') return o.error;
  return o.error ? `na fila, vai tentar de novo. ${o.error}` : 'na fila, sai em até um minuto';
}

/** Os quatro passos por extenso, na cobrança. */
export function PassosDaCobranca({ c }: { c: Cobranca }) {
  return (
    <>
    <ol aria-label="Passos da cobrança" className="mt-3 grid gap-x-4 gap-y-2 rounded-lg border border-ink-700 bg-ink-950/40 px-4 py-3 sm:grid-cols-2 xl:grid-cols-4">
      {passosDe(c).map((p) => {
        const v = VISUAL[p.estado];
        const Icone = v.icone;
        return (
          <li key={p.nome} className="flex items-start gap-2.5">
            <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border ${v.bola}`}>
              <Icone aria-hidden className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 text-sm leading-snug">
              <span className="block text-paper-100">{p.nome}</span>
              <span className={`block text-[13px] ${v.texto}`}>
                <span className="sr-only">{v.leitura}: </span>
                {p.texto}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
    {c.order && (
      <p className={`mt-2 text-[13px] ${c.order.status === 'failed' || c.order.status === 'unknown' ? 'text-bad' : 'text-paper-300'}`}>
        Pedido de teste no Bling: {textoDoPedido(c.order)}
      </p>
    )}
    </>
  );
}

/** O passo parado dito curto, na ordem dos passos: [esperando, com problema]. */
const RESUMO = [
  ['Aguardando o cliente escolher', 'Aguardando o cliente escolher'],
  ['Aguardando pagamento', 'Vencida, sem pagamento'],
  ['Nota a emitir', 'Nota pede atenção'],
  ['Falta enviar a NFS-e', 'Nota pede atenção'],
];

/** Na lista: quatro marcas e, por escrito, só o passo em que a cobrança está. */
export function PassosResumidos({ c }: { c: Cobranca }) {
  if (c.free) return <span className="block text-[13px] leading-tight text-paper-500">Sem cobrança: o cupom cobriu o valor</span>;
  const passos = passosDe(c);
  const atual = passos.find((p) => p.estado === 'problema') ?? passos.find((p) => p.estado === 'espera');
  const resumo = atual ? RESUMO[passos.indexOf(atual)][atual.estado === 'problema' ? 1 : 0] : passos.every((p) => p.estado === 'feito') ? 'Tudo concluído' : passos.find((p) => p.estado === 'nao')?.texto ?? '';
  return (
    <span className="block" title={passos.map((p) => `${p.nome}: ${p.texto}`).join('\n')}>
      <span aria-hidden className="flex gap-1">
        {passos.map((p) => (
          <span key={p.nome} className={`h-1.5 w-7 rounded-full ${p.estado === 'feito' ? 'bg-ok' : p.estado === 'espera' ? 'bg-warn' : p.estado === 'problema' ? 'bg-bad' : 'bg-ink-600'}`} />
        ))}
      </span>
      <span className={`mt-1 block text-[13px] leading-tight ${atual ? VISUAL[atual.estado].texto : 'text-paper-500'}`}>{resumo}</span>
    </span>
  );
}
