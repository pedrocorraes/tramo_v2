import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, Search } from 'lucide-react';
import { billingStatus, listSubscriptions } from '../lib/api';
import { CICLO, FORMA, SITUACAO_ASSINATURA, SITUACOES_PARA_FILTRAR } from '../lib/cobranca';
import { diaCivil, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { AssinaturaDeTeste } from '../components/AssinaturaDeTeste';
import { Chip } from '../components/Chip';
import { PassosResumidos } from '../components/PassosDaCobranca';
import { Paginador, usePaginas } from '../components/Paginas';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';

export default function Subscriptions() {
  useTitulo('Assinaturas');
  const [situacao, setSituacao] = useState('');
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');

  const estado = useAsync((s) => billingStatus(s).catch(() => null), 'cobranca-estado');
  const lista = useAsync((s) => listSubscriptions({ status: situacao, q: termo }, s), `assinaturas:${situacao}:${termo}`);
  const assinaturas = lista.data;
  const paginas = usePaginas('assinaturas', assinaturas ?? [], 10, `${situacao}:${termo}`);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <p className="rotulo">Cobrança</p>
          <h1 className="mt-2 text-[26px] leading-tight">Assinaturas</h1>
          <p className="mt-1 max-w-2xl text-paper-300">Quem contratou, em que plano, e se a cobrança está em dia. Quem ainda está no teste grátis aparece em <Link to="/uso#teste" className="text-tramo-300 underline underline-offset-2">Uso do sistema</Link>.</p>
        </div>
        {estado.data?.simulation && (
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/testes" className="botao-discreto">
              <BookOpen aria-hidden className="h-4 w-4" /> Roteiro de testes
            </Link>
            <AssinaturaDeTeste />
          </div>
        )}
      </header>

      {estado.data && (
        <p className="mt-3 text-sm text-paper-500">
          {estado.data.mercadopago_live
            ? 'Mercado Pago ligado de verdade (com o token de teste, não move dinheiro). Pague pelo link e use “Conferir pagamento”.'
            : 'Mercado Pago simulado: o pagamento se faz pelo botão “Simular pagamento”, sem sair do painel.'}
        </p>
      )}

      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setTermo(busca.trim());
        }}
      >
        <label className="block">
          <span className="sr-only">Situação</span>
          <select value={situacao} onChange={(e) => setSituacao(e.target.value)} className="campo min-w-48">
            {SITUACOES_PARA_FILTRAR.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.texto}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Escritório</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome do escritório" className="campo min-w-64" />
        </label>
        <button type="submit" className="botao-discreto">
          <Search aria-hidden className="h-4 w-4" /> Buscar
        </button>
      </form>

      <div className="mt-4">
        {lista.loading && !assinaturas ? (
          <div aria-busy="true" aria-label="Carregando as assinaturas" className="space-y-3">
            {[0, 1, 2].map((n) => (
              <Esqueleto key={n} className="h-16 w-full" />
            ))}
          </div>
        ) : lista.error ? (
          <ErroTela erro={lista.error} aoTentar={lista.recarregar} />
        ) : assinaturas && assinaturas.length === 0 ? (
          <Vazio titulo="Nenhuma assinatura por aqui.">
            {situacao || termo ? 'Nada bate com esse filtro.' : 'Quando um escritório contratar um plano, ele aparece nesta lista.'}
          </Vazio>
        ) : (
          assinaturas && (
            <>
            <ul className="cartao divide-y divide-ink-700">
              {paginas.visiveis.map((a) => {
                const s = SITUACAO_ASSINATURA[a.status];
                return (
                  <li key={a.id}>
                    <Link
                      to={`/assinaturas/${a.id}`}
                      className="group grid gap-x-6 gap-y-1 px-5 py-2.5 transition-colors hover:bg-ink-800 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,1.3fr)_160px_172px] md:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-paper-50">
                          {a.office_name} <span className="num ml-2 text-[13px] font-normal text-paper-500">nº {a.id}</span>
                        </p>
                      </div>
                      <p className="text-paper-100">
                        {a.plan_name} <span className="text-paper-500">· {CICLO[a.cycle].toLowerCase()}</span>
                      </p>
                      <p className="text-sm text-paper-300">
                        <span className="num text-paper-100">{reais(a.price_cents)}</span> · {FORMA[a.payment_method]}
                        {a.period_end ? ` · até ${diaCivil(a.period_end)}` : ''}
                      </p>
                      <div>{a.last_invoice && <PassosResumidos c={a.last_invoice} />}</div>
                      <div className="flex items-center gap-3 md:justify-end">
                        <Chip tom={s.tom}>{s.texto}</Chip>
                        <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-ink-600 transition-colors group-hover:text-tramo-400" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Paginador p={paginas} />
            </>
          )
        )}
      </div>
    </>
  );
}
