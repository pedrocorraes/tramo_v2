import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Search } from 'lucide-react';
import { listCobrancas, type GrupoDeCobranca } from '../lib/api';
import { FORMA, SITUACAO_COBRANCA, TIPO_COBRANCA } from '../lib/cobranca';
import { diaCivil, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { Paginador, usePaginas } from '../components/Paginas';
import { PassosResumidos } from '../components/PassosDaCobranca';

const GRUPOS: Array<{ id: GrupoDeCobranca; nome: string }> = [
  { id: 'open', nome: 'Em aberto' },
  { id: 'overdue', nome: 'Vencidas' },
  { id: 'paid', nome: 'Pagas' },
  { id: 'refunded', nome: 'Estornadas ou contestadas' },
  { id: 'canceled', nome: 'Canceladas' },
];

/** Todas as cobranças, de todos os escritórios. O que se faz com uma delas (link, conferir) continua na assinatura. */
export default function Cobrancas() {
  useTitulo('Cobranças');
  const [grupo, setGrupo] = useState<GrupoDeCobranca | ''>('');
  const [mes, setMes] = useState('');
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const chave = `${grupo}:${mes}:${termo}`;
  const { data, error, recarregar } = useAsync((s) => listCobrancas({ group: grupo, q: termo, month: mes }, s), `cobrancas:${chave}`);
  const paginas = usePaginas('cobrancas', data?.items ?? [], 8, chave);
  const total = Object.values(data?.counts ?? {}).reduce((s, n) => s + n, 0);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="rotulo">Cobrança</p>
          <h1 className="mt-2 text-[26px] leading-tight">Cobranças</h1>
          <p className="mt-1 max-w-xl text-paper-300">O que cada escritório pagou ou tem a pagar. Abra uma cobrança para ver o link de pagamento na assinatura.</p>
        </div>
        {data && (
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            {(
              [
                ['Recebido', data.totals.received_cents, 'text-ok'],
                ['A vencer', data.totals.open_cents, 'text-paper-50'],
                ['Vencido', data.totals.overdue_cents, data.totals.overdue_cents > 0 ? 'text-warn' : 'text-paper-50'],
              ] as const
            ).map(([nome, valor, cor]) => (
              <div key={nome}>
                <dt className="rotulo">{nome}</dt>
                <dd className={`num mt-1 text-lg ${cor}`}>{reais(valor)}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      <form
        className="mt-4 flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setTermo(busca.trim());
        }}
      >
        <label className="flex items-center gap-2 text-sm text-paper-300">
          Vencimento em
          <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="campo w-48" />
        </label>
        {mes && (
          <button type="button" onClick={() => setMes('')} className="text-sm text-tramo-300 underline-offset-4 hover:underline">
            Todos os meses
          </button>
        )}
        <input aria-label="Escritório" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome do escritório" className="campo w-56" />
        <button type="submit" className="botao-discreto">
          <Search aria-hidden className="h-4 w-4" /> Buscar
        </button>
      </form>

      <div role="group" aria-label="Situação" className="mt-3 flex flex-wrap gap-2">
        {[{ id: '' as const, nome: 'Todas', n: total }, ...GRUPOS.map((g) => ({ ...g, n: data?.counts[g.id] ?? 0 }))].map((g) => (
          <button
            key={g.id}
            type="button"
            aria-pressed={grupo === g.id}
            onClick={() => setGrupo(g.id)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${grupo === g.id ? 'border-tramo-400 bg-ink-800 text-paper-50' : 'border-ink-700 text-paper-300 hover:border-ink-600 hover:text-paper-50'}`}
          >
            {g.nome} <span className="num ml-1 text-paper-500">{g.n}</span>
          </button>
        ))}
      </div>

      <div className="mt-3">
        {error ? (
          <ErroTela erro={error} aoTentar={recarregar} />
        ) : !data ? (
          <div aria-busy="true" aria-label="Carregando as cobranças" className="space-y-3">
            {[0, 1, 2].map((n) => (
              <Esqueleto key={n} className="h-14 w-full" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <Vazio titulo="Nenhuma cobrança por aqui.">{grupo || mes || termo ? 'Nada bate com esse filtro.' : 'A primeira aparece quando um escritório contratar um plano.'}</Vazio>
        ) : (
          <>
            <ul className="cartao divide-y divide-ink-700">
              {paginas.visiveis.map((c) => {
                const s = SITUACAO_COBRANCA[c.status] ?? { texto: c.status, tom: 'mudo' as const };
                return (
                  <li key={c.id}>
                    <Link
                      to={`/assinaturas/${c.subscription_id}`}
                      className="group grid gap-x-6 gap-y-1 px-5 py-2 transition-colors hover:bg-ink-800 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_110px_170px_190px] md:items-center"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-paper-50">{c.office_name}</span>
                        <span className="block truncate text-[13px] text-paper-500">
                          {c.plan_name} · {(TIPO_COBRANCA[c.kind] ?? c.kind).toLowerCase()}
                        </span>
                      </span>
                      <span className="text-sm text-paper-300">
                        Vence em {diaCivil(c.due_date)} · {FORMA[c.payment_method]}
                      </span>
                      <span className="num text-paper-100">{reais(c.paid_cents ?? c.principal_cents)}</span>
                      <PassosResumidos c={c} />
                      <span className="flex items-center gap-3 md:justify-end">
                        <Chip tom={s.tom}>{s.texto}</Chip>
                        <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-ink-600 transition-colors group-hover:text-tramo-400" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Paginador p={paginas} />
            {data.items.length === 200 && <p className="mt-2 text-sm text-paper-500">São mostradas as 200 de vencimento mais novo. Use os filtros para achar as outras; os totais contam todas.</p>}
          </>
        )}
      </div>
    </>
  );
}
