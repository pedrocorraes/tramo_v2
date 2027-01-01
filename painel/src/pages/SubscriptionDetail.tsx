import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, ExternalLink, RefreshCw, Wand2 } from 'lucide-react';
import {
  ApiError,
  billingStatus,
  getSubscription,
  newInvoiceCheckout,
  reconcileInvoice,
  simPayInvoice,
  type CobrancaDaAssinatura,
  type EstadoDaCobranca,
} from '../lib/api';
import { CICLO, EVENTO, FORMA, SITUACAO_ASSINATURA, SITUACAO_COBRANCA, SITUACAO_NOTA, TIPO_COBRANCA, resultadoDaConferencia } from '../lib/cobranca';
import { dataHora, diaCivil, reais } from '../lib/format';
import { regraDoCupom } from '../lib/cupons';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { PassosDaCobranca } from '../components/PassosDaCobranca';
import { ErroTela, Esqueleto } from '../components/Estados';
import { Aba, Abas, useAbas, type ItemDeAba } from '../components/Abas';
import { ListaEmPaginas } from '../components/Paginas';

function Bloco({ titulo, texto, children }: { titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <section className="mt-3">
      <h2 className="sr-only">{titulo}</h2>
      {texto && <p className="max-w-3xl text-sm text-paper-300">{texto}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Fato({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="rotulo">{rotulo}</dt>
      <dd className="mt-1.5 text-paper-100">{children}</dd>
    </div>
  );
}

interface Aviso {
  texto: string;
  bom: boolean;
}

function Cobranca({ c, estado, aoMudar }: { c: CobrancaDaAssinatura; estado: EstadoDaCobranca | null; aoMudar: () => void }) {
  const [ocupado, setOcupado] = useState<'conferir' | 'link' | 'simular' | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [copiado, setCopiado] = useState(false);
  const s = SITUACAO_COBRANCA[c.status] ?? { texto: c.status, tom: 'mudo' as const };
  const aberta = c.status === 'pending' || c.status === 'overdue';

  async function executar(qual: 'conferir' | 'link' | 'simular', fazer: () => Promise<void>) {
    setOcupado(qual);
    setAviso(null);
    try {
      await fazer();
    } catch (e) {
      const base = e instanceof Error ? e.message : 'Não consegui concluir.';
      setAviso({ texto: e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base, bom: false });
    } finally {
      setOcupado(null);
    }
  }

  const conferir = () =>
    executar('conferir', async () => {
      const r = await reconcileInvoice(c.id);
      if (r.payments === 0) {
        setAviso({ texto: 'O Mercado Pago ainda não tem nenhum pagamento para esta cobrança. Pague pelo link e confira de novo.', bom: false });
        return;
      }
      const lido = r.results.map((x) => resultadoDaConferencia(x.result));
      setAviso({ texto: lido.map((x) => x.texto).join(' '), bom: lido.some((x) => x.ok) });
      aoMudar();
    });

  const novoLink = () =>
    executar('link', async () => {
      await newInvoiceCheckout(c.id);
      setAviso({ texto: 'Link pronto.', bom: true });
      aoMudar();
    });

  const simular = () =>
    executar('simular', async () => {
      await simPayInvoice(c.id);
      setAviso({ texto: 'Pagamento simulado e aplicado.', bom: true });
      aoMudar();
    });

  async function copiar(url: string) {
    await navigator.clipboard.writeText(url);
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <li className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-paper-50">{TIPO_COBRANCA[c.kind] ?? c.kind}</p>
          <p className="mt-0.5 text-sm text-paper-500">
            Vence em {diaCivil(c.due_date)} · {FORMA[c.payment_method]}
            {c.installments > 1 ? ` em ${c.installments}x` : ''}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-right">
            <span className="num block text-lg text-paper-50">{reais(c.principal_cents)}</span>
            {c.discount_cents > 0 && (
              <span className="block text-[13px] text-paper-500">
                {reais(c.discount_cents)} de desconto{c.coupon_code ? <> · cupom <span className="num">{c.coupon_code}</span></> : null}
              </span>
            )}
          </span>
          <Chip tom={c.free ? 'mudo' : s.tom}>{c.free ? 'Sem cobrança' : s.texto}</Chip>
        </div>
      </div>

      <PassosDaCobranca c={c} />

      {c.free ? (
        <p className="mt-3 text-sm text-paper-300">
          O cupom cobriu o valor inteiro{c.period_end ? <>: vale até {diaCivil(c.period_end)}, quando vence a próxima cobrança</> : null}. Nada foi enviado ao Mercado Pago e não há nota fiscal.
        </p>
      ) : c.status === 'paid' || c.paid_cents ? (
        <p className="mt-3 text-sm text-paper-300">
          Paga em {dataHora(c.paid_at)}: <span className="num text-paper-100">{reais(c.paid_cents ?? 0)}</span>
          {c.financing_cents > 0 ? ` (inclui ${reais(c.financing_cents)} do parcelamento)` : ''}
          {c.refunded_cents > 0 ? `. Estornado: ${reais(c.refunded_cents)}` : ''}
          {c.mp_payment_id ? <span className="text-paper-500"> · pagamento <span className="num">{c.mp_payment_id}</span></span> : null}
        </p>
      ) : null}
      {(c.fee_cents > 0 || c.interest_cents > 0) && (
        <p className="mt-1 text-sm text-paper-500">
          Multa {reais(c.fee_cents)} e juros {reais(c.interest_cents)} de atraso.
        </p>
      )}

      {aberta && (
        <div className="mt-4 space-y-3">
          {c.pay_url && (
            <div className="rounded-lg border border-ink-700 bg-ink-950/40 p-4">
              <p className="rotulo">Página de pagamento do cliente</p>
              <p className="mt-2 break-all text-sm text-paper-300">{c.pay_url}</p>
              <p className="mt-1 text-sm text-paper-500">É o link do e-mail de renovação: o cliente escolhe a forma e o link do Mercado Pago é gerado na hora.</p>
              <button type="button" onClick={() => void copiar(c.pay_url!)} className="botao-discreto mt-3">
                <Copy aria-hidden className="h-4 w-4" /> {copiado ? 'Copiado' : 'Copiar endereço'}
              </button>
            </div>
          )}
          {c.pay_url ? null : c.checkout ? (
            <div className="rounded-lg border border-ink-700 bg-ink-950/40 p-4">
              <p className="rotulo">Link de pagamento</p>
              <p className="mt-2 break-all text-sm text-paper-300">{c.checkout.url}</p>
              <p className="mt-1 text-sm text-paper-500">
                Valor <span className="num">{reais(c.checkout.amount_cents)}</span>
                {c.checkout.expires_at ? ` · vale até ${dataHora(c.checkout.expires_at)}` : ''}
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <a href={c.checkout.url} target="_blank" rel="noopener noreferrer" className="botao-primario">
                  <ExternalLink aria-hidden className="h-4 w-4" /> Abrir para pagar
                </a>
                <button type="button" onClick={() => void copiar(c.checkout!.url)} className="botao-discreto">
                  <Copy aria-hidden className="h-4 w-4" /> {copiado ? 'Copiado' : 'Copiar link'}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-paper-500">Esta cobrança ainda não tem link de pagamento.</p>
          )}
          <div className="flex flex-wrap gap-3">
            {!c.pay_url && (
              <button type="button" onClick={() => void novoLink()} disabled={ocupado !== null} className="botao-discreto">
                <RefreshCw aria-hidden className="h-4 w-4" /> {ocupado === 'link' ? 'Gerando…' : c.checkout ? 'Gerar link novo' : 'Gerar link'}
              </button>
            )}
            {estado?.mercadopago_live && (
              <button type="button" onClick={() => void conferir()} disabled={ocupado !== null} className="botao-primario">
                {ocupado === 'conferir' ? 'Conferindo…' : 'Conferir pagamento'}
              </button>
            )}
            {estado?.simulation && !estado.mercadopago_live && (
              <button type="button" onClick={() => void simular()} disabled={ocupado !== null} className="botao-primario">
                <Wand2 aria-hidden className="h-4 w-4" /> {ocupado === 'simular' ? 'Simulando…' : 'Simular pagamento'}
              </button>
            )}
          </div>
          {estado?.mercadopago_live && (
            <p className="text-sm text-paper-500">Depois de pagar no Mercado Pago, toque em “Conferir pagamento”: sem um endereço público para os avisos, é assim que o Tramo fica sabendo.</p>
          )}
        </div>
      )}

      {!aberta && c.status !== 'paid' && estado?.mercadopago_live && (
        <div className="mt-4">
          <button type="button" onClick={() => void conferir()} disabled={ocupado !== null} className="botao-discreto">
            {ocupado === 'conferir' ? 'Conferindo…' : 'Conferir pagamento'}
          </button>
        </div>
      )}

      {aviso && (
        <p role="status" className={`mt-3 text-sm ${aviso.bom ? 'text-ok' : 'text-warn'}`}>
          {aviso.texto}
        </p>
      )}
    </li>
  );
}

export default function SubscriptionDetail() {
  const { id = '' } = useParams();
  const base = useAsync(async (signal) => {
    const [assinatura, estado] = await Promise.all([getSubscription(id, signal), billingStatus(signal).catch(() => null)]);
    return { assinatura, estado };
  }, `assinatura:${id}`);
  const a = base.data?.assinatura;
  const estado = base.data?.estado ?? null;
  useTitulo(a ? `Assinatura de ${a.customer.name}` : 'Assinatura');
  const [aba, setAba] = useAbas<string>(['cobrancas', 'cadastro', 'estornos', 'notas', 'historico']);

  const voltar = (
    <Link to="/assinaturas" className="mb-3 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
      <ArrowLeft aria-hidden className="h-4 w-4" /> Assinaturas
    </Link>
  );

  if (base.error) {
    const naoExiste = base.error instanceof ApiError && base.error.code === 'NOT-FOUND';
    return (
      <>
        {voltar}
        {naoExiste ? <h1 className="text-[26px] leading-tight">Esta assinatura não existe.</h1> : <ErroTela erro={base.error} aoTentar={base.recarregar} />}
      </>
    );
  }
  if (!a) {
    return (
      <>
        {voltar}
        <div aria-busy="true" aria-label="Carregando a assinatura" className="space-y-4">
          <Esqueleto className="h-9 w-72" />
          <Esqueleto className="h-24 w-full" />
          <Esqueleto className="h-40 w-full" />
        </div>
      </>
    );
  }

  const s = SITUACAO_ASSINATURA[a.status];
  return (
    <>
      {voltar}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="rotulo">Assinatura {a.id}</p>
          <h1 className="mt-2 text-[26px] leading-tight">{a.customer.name}</h1>
          <p className="mt-2 text-paper-300">
            Plano {a.plan.name}, versão {a.plan.version}, {CICLO[a.cycle].toLowerCase()}
          </p>
        </div>
        <Chip tom={s.tom}>{s.texto}</Chip>
      </header>

      <Abas
        rotulo="Partes da assinatura"
        className="mt-3"
        atual={aba}
        aoEscolher={setAba}
        itens={
          [
            { id: 'cobrancas', nome: 'Cobranças' },
            { id: 'cadastro', nome: 'Cadastro' },
            ...(a.refunds.length > 0 ? [{ id: 'estornos', nome: 'Estornos' }] : []),
            ...(a.tax_invoices.length > 0 ? [{ id: 'notas', nome: 'Notas fiscais' }] : []),
            { id: 'historico', nome: 'Histórico' },
          ] satisfies ItemDeAba<string>[]
        }
      />
      {a.cancel_at_period_end && <p className="mt-3 text-sm text-warn">Cancelamento pedido: vale até o fim do período.</p>}

      <Aba ativa={aba === 'cadastro'}>
      <dl className="cartao mt-3 grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fato rotulo="Valor">
          <span className="num">{reais(a.price_cents)}</span> · {CICLO[a.cycle].toLowerCase()}
        </Fato>
        <Fato rotulo="Pagamento">
          {FORMA[a.payment_method]}
          {a.installments > 1 ? ` em ${a.installments}x` : ''}
        </Fato>
        <Fato rotulo="Período atual">{a.period_start ? `${diaCivil(a.period_start)} a ${diaCivil(a.period_end)}` : 'ainda não começou'}</Fato>
        <Fato rotulo="Criada em">{dataHora(a.created_at)}</Fato>
        <Fato rotulo="Responsável">{a.customer.owner_name}</Fato>
        <Fato rotulo="E-mail">{a.customer.owner_email}</Fato>
        <Fato rotulo="Documento">
          <span className="num">{a.customer.document}</span>
        </Fato>
        <Fato rotulo="Cupom">
          {a.coupon ? (
            <>
              <Link to={`/cupons/${a.coupon.id}`} className="num text-tramo-300 underline-offset-4 hover:underline">
                {a.coupon.code}
              </Link>
              <span className="block text-sm text-paper-300">
                {regraDoCupom(a.coupon)}
                {a.coupon.charges_left === null ? '' : a.coupon.charges_left > 0 ? ` (faltam ${a.coupon.charges_left})` : ' (já usado)'}
              </span>
            </>
          ) : (
            <span className="text-paper-500">nenhum</span>
          )}
        </Fato>
        <Fato rotulo="Escritório no Tramo">
          <span className="num break-all text-[13px]">{a.customer.tramo_office_id}</span>
        </Fato>
      </dl>
      </Aba>

      <Aba ativa={aba === 'cobrancas'}>
      <Bloco titulo="Cobranças" texto="Da mais nova para a mais antiga. O link de pagamento fica na cobrança em aberto.">
        {a.invoices.length === 0 ? (
          <p className="text-paper-500">Nenhuma cobrança ainda.</p>
        ) : (
          <ListaEmPaginas nome={`assinatura-cobrancas:${a.id}`} itens={a.invoices}>
            {(c) => <Cobranca key={c.id} c={c} estado={estado} aoMudar={base.recarregar} />}
          </ListaEmPaginas>
        )}
      </Bloco>
      </Aba>

      {a.refunds.length > 0 && (
        <Aba ativa={aba === 'estornos'}>
        <Bloco titulo="Estornos">
          <ListaEmPaginas nome={`assinatura-estornos:${a.id}`} itens={a.refunds}>
            {(r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <span className="text-paper-100">
                  {reais(r.amount_cents)} · {dataHora(r.created_at)}
                </span>
                <Chip tom={r.status === 'done' ? 'ok' : r.status === 'failed' ? 'aviso' : 'mudo'}>{r.status === 'done' ? 'Feito' : r.status === 'failed' ? 'Falhou' : 'Pedido'}</Chip>
              </li>
            )}
          </ListaEmPaginas>
        </Bloco>
        </Aba>
      )}

      {a.tax_invoices.length > 0 && (
        <Aba ativa={aba === 'notas'}>
        <Bloco titulo="Notas fiscais" texto="Uma nota por pagamento. Para tentar de novo, conferir no Bling ou enviar à prefeitura, use Cobrança, Notas fiscais.">
          <ListaEmPaginas nome={`assinatura-notas:${a.id}`} itens={a.tax_invoices}>
            {(n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <span className="text-paper-100">
                  {n.number ? `Nota ${n.number}` : 'Nota sem número'} · <span className="num">{reais(n.amount_cents)}</span>
                  {n.simulated && <span className="text-paper-500"> · simulada, não existe no Bling</span>}
                </span>
                <Chip tom={n.status === 'issued' ? 'ok' : n.status === 'canceled' ? 'mudo' : 'aviso'}>{n.awaiting_command ? 'Aguardando emissão' : n.status === 'issued' && !n.sent_to_city ? 'Falta enviar à prefeitura' : (SITUACAO_NOTA[n.status] ?? n.status)}</Chip>
              </li>
            )}
          </ListaEmPaginas>
        </Bloco>
        </Aba>
      )}

      <Aba ativa={aba === 'historico'}>
      <Bloco titulo="Histórico">
        {a.events.length === 0 ? (
          <p className="text-paper-500">Nada registrado ainda.</p>
        ) : (
          <ListaEmPaginas nome={`assinatura-historico:${a.id}`} itens={a.events}>
            {(e, n) => (
              <li key={`${e.at}-${n}`} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <span className="text-paper-100">{EVENTO[e.kind] ?? e.kind}</span>
                <span className="text-paper-500">{dataHora(e.at)}</span>
              </li>
            )}
          </ListaEmPaginas>
        )}
      </Bloco>
      </Aba>
    </>
  );
}
