import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Undo2 } from 'lucide-react';
import { ApiError, listExceptions, refundException, resolveException, type Pendencia } from '../lib/api';
import { pendencia } from '../lib/cobranca';
import { dataHora, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { Dialogo } from '../components/Dialogo';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { Paginador, usePaginas } from '../components/Paginas';

type Filtro = 'open' | 'resolved' | 'all';
const FILTROS: Array<{ valor: Filtro; texto: string }> = [
  { valor: 'open', texto: 'Abertas' },
  { valor: 'resolved', texto: 'Resolvidas' },
  { valor: 'all', texto: 'Todas' },
];

const valorDe = (p: Pendencia): number | null => (typeof p.detail.amount_cents === 'number' ? p.detail.amount_cents : null);
const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

function Resolver({ p, aoFechar, aoMudar }: { p: Pendencia; aoFechar: () => void; aoMudar: () => void }) {
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function enviar() {
    setEnviando(true);
    setErro(null);
    try {
      await resolveException(p.id, nota.trim());
      aoFechar();
      aoMudar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui marcar como resolvida.'));
      setEnviando(false);
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-paper-300">
        Marca “{pendencia(p.kind).titulo}” como resolvida. Nada é estornado nem cobrado: só fica registrado quem resolveu e como.
      </p>
      <label htmlFor="nota-resolver" className="rotulo block">
        O que foi feito
      </label>
      <textarea
        id="nota-resolver"
        rows={3}
        value={nota}
        maxLength={500}
        onChange={(e) => setNota(e.target.value)}
        placeholder="Ex.: falei com o cliente; o pagamento a mais vira crédito na próxima renovação."
        className="campo w-full resize-none"
      />
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={() => void enviar()} disabled={enviando || nota.trim().length < 3} className="botao-primario">
          {enviando ? 'Salvando…' : 'Marcar como resolvida'}
        </button>
      </div>
    </div>
  );
}

function Estornar({ p, aoFechar, aoMudar }: { p: Pendencia; aoFechar: () => void; aoMudar: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const valor = valorDe(p);
  const repetir = p.kind === 'refund_failed';
  async function enviar() {
    setEnviando(true);
    setErro(null);
    try {
      const r = await refundException(p.id);
      if (r.refund_status === 'done') {
        aoFechar();
        aoMudar();
        return;
      }
      setErro('O Mercado Pago não confirmou o estorno. A pendência continua aberta; tente de novo mais tarde.');
      setEnviando(false);
      aoMudar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui pedir o estorno.'));
      setEnviando(false);
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-paper-300">
        {repetir ? 'Pede de novo ao Mercado Pago o mesmo estorno que falhou' : 'Devolve ao cliente, pelo Mercado Pago, o pagamento'}
        {valor != null ? (
          <>
            {' '}
            de <strong className="num font-medium text-paper-50">{reais(valor)}</strong>
          </>
        ) : null}
        {p.payment_id ? (
          <>
            {' '}
            (pagamento <span className="num">{p.payment_id}</span>)
          </>
        ) : null}
        . Se der certo, a pendência fecha sozinha. Isto não se desfaz.
      </p>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={() => void enviar()} disabled={enviando} className="botao-primario">
          {enviando ? 'Estornando…' : repetir ? 'Tentar o estorno de novo' : 'Estornar'}
        </button>
      </div>
    </div>
  );
}

function Cartao({ p, aoMudar }: { p: Pendencia; aoMudar: () => void }) {
  const [acao, setAcao] = useState<'resolver' | 'estornar' | null>(null);
  const info = pendencia(p.kind);
  const valor = valorDe(p);
  const aberta = p.status === 'open';
  return (
    <li className="px-5 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-paper-50">{info.titulo}</p>
          <p className="mt-0.5 text-sm text-paper-500">
            {p.office_name ?? 'Sem escritório'} · aberta em {dataHora(p.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-4">
          {valor != null && <span className="num text-lg text-paper-50">{reais(valor)}</span>}
          <Chip tom={aberta ? 'aviso' : 'mudo'}>{aberta ? 'Aberta' : 'Resolvida'}</Chip>
          {aberta && info.estorna && (
            <button type="button" onClick={() => setAcao('estornar')} className="botao-primario px-3 py-1.5 text-sm">
              <Undo2 aria-hidden className="h-4 w-4" /> {p.kind === 'refund_failed' ? 'Tentar o estorno de novo' : 'Estornar'}
            </button>
          )}
          {aberta && (
            <button type="button" onClick={() => setAcao('resolver')} className="botao-discreto px-3 py-1.5 text-sm">
              <CheckCheck aria-hidden className="h-4 w-4" /> Resolver
            </button>
          )}
        </div>
      </div>
      {info.explica && <p className="mt-1 text-sm text-paper-300">{info.explica}</p>}
      <p className="mt-1 text-sm text-paper-500">
        {p.subscription_id ? (
          <Link to={`/assinaturas/${p.subscription_id}`} className="text-tramo-300 underline-offset-4 hover:underline">
            Ver a assinatura {p.subscription_id}
          </Link>
        ) : null}
        {p.payment_id ? (
          <>
            {p.subscription_id ? ' · ' : ''}pagamento <span className="num">{p.payment_id}</span>
          </>
        ) : null}
      </p>
      {!aberta && (
        <p className="mt-1 text-sm text-paper-300">
          Resolvida por {p.resolved_by ?? '—'} em {dataHora(p.resolved_at)}
          {p.resolution ? `: ${p.resolution}` : '.'}
        </p>
      )}
      <Dialogo aberto={acao === 'resolver'} aoFechar={() => setAcao(null)} titulo="Resolver a pendência">
        <Resolver p={p} aoFechar={() => setAcao(null)} aoMudar={aoMudar} />
      </Dialogo>
      <Dialogo aberto={acao === 'estornar'} aoFechar={() => setAcao(null)} titulo={p.kind === 'refund_failed' ? 'Tentar o estorno de novo' : 'Estornar o pagamento'}>
        <Estornar p={p} aoFechar={() => setAcao(null)} aoMudar={aoMudar} />
      </Dialogo>
    </li>
  );
}

export default function Exceptions() {
  useTitulo('Pendências financeiras');
  const [filtro, setFiltro] = useState<Filtro>('open');
  const lista = useAsync((s) => listExceptions(filtro, s), `pendencias:${filtro}`);
  const itens = lista.data;
  const paginas = usePaginas('financeiro', itens ?? [], 4, filtro);

  return (
    <>
      <header>
        <p className="rotulo">Cobrança</p>
        <h1 className="mt-2 text-[26px] leading-tight">Pendências financeiras</h1>
        <p className="mt-1 max-w-3xl text-paper-300">
          O que a cobrança não resolve sozinha e pede uma pessoa: pagamento em duplicidade, valor diferente, estorno que falhou, nota que não saiu.
        </p>
      </header>

      <div role="tablist" aria-label="Situação" className="mt-4 inline-flex rounded-lg border border-ink-700 p-1">
        {FILTROS.map((f) => (
          <button
            key={f.valor}
            type="button"
            role="tab"
            aria-selected={filtro === f.valor}
            onClick={() => setFiltro(f.valor)}
            className={`rounded-md px-4 py-2 font-medium transition-colors ${filtro === f.valor ? 'bg-ink-800 text-paper-50' : 'text-paper-300 hover:text-paper-50'}`}
          >
            {f.texto}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {lista.loading && !itens ? (
          <div aria-busy="true" aria-label="Carregando as pendências" className="space-y-3">
            {[0, 1].map((n) => (
              <Esqueleto key={n} className="h-28 w-full" />
            ))}
          </div>
        ) : lista.error ? (
          <ErroTela erro={lista.error} aoTentar={lista.recarregar} />
        ) : itens && itens.length === 0 ? (
          <Vazio titulo={filtro === 'open' ? 'Nenhuma pendência aberta.' : 'Nada por aqui.'}>
            {filtro === 'open' ? 'Quando a cobrança encontrar algo que precisa de uma pessoa, aparece aqui.' : undefined}
          </Vazio>
        ) : (
          itens && (
            <>
            <ul className="cartao divide-y divide-ink-700">
              {paginas.visiveis.map((p) => (
                <Cartao key={p.id} p={p} aoMudar={lista.recarregar} />
              ))}
            </ul>
            <Paginador p={paginas} />
            </>
          )
        )}
      </div>
    </>
  );
}
