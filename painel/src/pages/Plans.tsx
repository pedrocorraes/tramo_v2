import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, Minus, Plus } from 'lucide-react';
import { getVersion, listPlans, type Plan, type Version, type VersionResource } from '../lib/api';
import { data, numero, partirRotulo, reais, valorDoLimite } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { Preco, SelosDoPlano } from '../components/PlanoPartes';
import { Cota } from '../components/Cota';
import { BlingConexao } from '../components/BlingConexao';
import { EnviarCatalogo } from '../components/EnviarCatalogo';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';

interface Catalogo {
  planos: Plan[];
  pacotes: Plan[];
  /** A versão publicada de cada plano ou pacote que tem uma, pelo código. */
  versoes: Record<string, Version>;
}

async function carregar(signal: AbortSignal): Promise<Catalogo> {
  const todos = await listPlans(signal);
  const publicados = todos.filter((p) => p.published);
  const versoes: Record<string, Version> = {};
  await Promise.all(
    publicados.map(async (p) => {
      versoes[p.code] = await getVersion(p.code, p.published!.number, signal);
    }),
  );
  return {
    planos: todos.filter((p) => p.kind === 'plan'),
    pacotes: todos.filter((p) => p.kind === 'pack'),
    versoes,
  };
}

/** Plano criado e nunca publicado: o cadastro ficou no meio e se continua de onde parou. */
const emCadastro = (p: Plan) => p.published === null && p.draft !== null;

function CartaoDoPlano({ plano, indice }: { plano: Plan; indice: number }) {
  const pub = plano.published;
  return (
    <Link
      to={emCadastro(plano) ? `/planos/${plano.code}/cadastro` : `/planos/${plano.code}`}
      className="cartao group flex animate-subir flex-col p-6 transition-colors hover:border-ink-600 hover:bg-ink-800"
      style={{ animationDelay: `${indice * 70}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="num text-[13px] text-paper-500">{plano.code}</span>
        {emCadastro(plano) ? <Chip tom="aviso">Continuar cadastro</Chip> : <SelosDoPlano plano={plano} />}
      </div>
      <div className="mt-4 flex items-start justify-between gap-3">
        <h3 className="text-2xl leading-tight">{plano.name}</h3>
        <ArrowUpRight aria-hidden className="mt-1 h-5 w-5 shrink-0 text-ink-600 transition-colors group-hover:text-tramo-400" />
      </div>
      <Preco mensal={pub?.prices.monthly ?? null} anual={pub?.prices.annual ?? null} />
      <div className="min-h-6 flex-1" />
      <dl className="mt-auto space-y-1.5 border-t border-ink-700 pt-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-paper-500">Publicado</dt>
          <dd className="text-right text-paper-100">{pub ? `versão ${pub.number}, ${data(pub.published_at)}` : 'ainda não'}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-paper-500">Rascunho</dt>
          <dd className="text-right text-paper-100">{plano.draft ? `versão ${plano.draft.number} em edição` : 'nenhum'}</dd>
        </div>
      </dl>
    </Link>
  );
}

function Secao({ titulo, children, texto }: { titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="text-xl">{titulo}</h2>
      {texto && <p className="mt-1.5 max-w-2xl text-paper-300">{texto}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/**
 * Os limites de todos os planos publicados, lado a lado, na mesma escala: o comprimento da linha é o valor.
 * "Sem limite" vai até o fim com uma seta; quando existe, os valores finitos usam até 70% da largura para que a
 * seta fique claramente mais longa que qualquer número.
 */
function LimitesLadoALado({ comparaveis, versoes }: { comparaveis: Plan[]; versoes: Record<string, Version> }) {
  const limites = versoes[comparaveis[0].code].resources.filter((r) => r.kind === 'limit');
  return (
    <div className="cartao divide-y divide-ink-700">
      {limites.map((lim, bloco) => {
        const linhas = comparaveis.map((p) => ({ plano: p, recurso: versoes[p.code].resources.find((r) => r.key === lim.key) as VersionResource }));
        const finitos = linhas.filter((l) => l.recurso.defined && !l.recurso.unlimited && l.recurso.value !== null).map((l) => l.recurso.value as number);
        const temSemLimite = linhas.some((l) => l.recurso.unlimited);
        const maximo = Math.max(0, ...finitos);
        const teto = temSemLimite ? 70 : 100;
        return (
          <div key={lim.key} className="grid gap-x-8 gap-y-3 p-6 md:grid-cols-[220px_1fr]">
            <div>
              <h3 className="text-base">{lim.label}</h3>
              <p className="mt-1 text-sm text-paper-500">{lim.unit}</p>
            </div>
            <ul className="space-y-1">
              {linhas.map((l, n) => {
                const r = l.recurso;
                return (
                  <li key={l.plano.code} className="grid grid-cols-[84px_1fr] items-end gap-3">
                    <span className="pb-2.5 font-label text-[15px] font-semibold uppercase tracking-[0.08em] text-paper-300">{l.plano.name}</span>
                    {!r.defined ? (
                      <span className="pb-2.5 text-paper-500">indefinido</span>
                    ) : (
                      <Cota
                        rotulo={valorDoLimite(r.value, r.unlimited, r.unit)}
                        aberta={!!r.unlimited}
                        pct={r.unlimited || maximo === 0 ? 0 : ((r.value ?? 0) / maximo) * teto}
                        atraso={bloco * 140 + n * 90}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function FuncoesPorPlano({ comparaveis, versoes }: { comparaveis: Plan[]; versoes: Record<string, Version> }) {
  const funcoes = versoes[comparaveis[0].code].resources.filter((r) => r.kind === 'feature');
  const incluida = (plano: Plan, chave: string) => versoes[plano.code].resources.find((r) => r.key === chave)?.enabled === true;
  return (
    <div className="cartao relative overflow-x-auto">
      <table className="w-full min-w-[340px] border-collapse text-left sm:min-w-[560px]">
        <thead>
          <tr className="border-b border-ink-700">
            <th scope="col" className="sticky left-0 bg-ink-850 px-4 py-4 font-medium text-paper-500 sm:px-6">
              {funcoes.length} funções
            </th>
            {comparaveis.map((p) => (
              <th key={p.code} scope="col" className="w-[72px] px-1 py-4 text-center font-label text-[13px] font-semibold uppercase tracking-[0.06em] text-paper-100 sm:w-28 sm:px-3 sm:text-[15px] sm:tracking-[0.08em]">
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {funcoes.map((f) => {
            const { titulo, detalhe } = partirRotulo(f.label);
            return (
              <tr key={f.key} className="border-b border-ink-700/70 transition-colors hover:bg-ink-800/60">
                <th scope="row" className="sticky left-0 bg-inherit px-4 py-3 text-left font-normal sm:px-6">
                  <span className="text-paper-100">{titulo}</span>
                  {detalhe && <span className="mt-0.5 block text-sm text-paper-500">{detalhe}</span>}
                </th>
                {comparaveis.map((p) => (
                  <td key={p.code} className="px-1 py-3 text-center sm:px-3">
                    {incluida(p, f.key) ? (
                      <>
                        <Check aria-hidden className="mx-auto h-[18px] w-[18px] text-tramo-400" />
                        <span className="sr-only">Incluída</span>
                      </>
                    ) : (
                      <>
                        <Minus aria-hidden className="mx-auto h-4 w-4 text-ink-600" />
                        <span className="sr-only">Não incluída</span>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sticky left-0 bg-ink-850 px-4 py-4 text-left font-medium text-paper-500 sm:px-6">
              Incluídas no plano
            </th>
            {comparaveis.map((p) => (
              <td key={p.code} className="num px-1 py-4 text-center text-[13px] text-paper-100 sm:px-3 sm:text-[15px]">
                {funcoes.filter((f) => incluida(p, f.key)).length}
                <span className="text-paper-500"> / {funcoes.length}</span>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Pacotes({ pacotes, planos, versoes }: { pacotes: Plan[]; planos: Plan[]; versoes: Record<string, Version> }) {
  const nomeDe = (code: string) => planos.find((p) => p.code === code)?.name ?? code;
  return (
    <ul className="cartao divide-y divide-ink-700">
      {pacotes.map((p) => {
        const soma = (versoes[p.code]?.resources ?? []).filter((r) => r.kind === 'limit' && r.defined && (r.value ?? 0) > 0);
        return (
          <li key={p.code}>
            <Link to={emCadastro(p) ? `/planos/${p.code}/cadastro` : `/planos/${p.code}`} className="grid gap-x-6 gap-y-2 p-5 transition-colors hover:bg-ink-800 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0">
                <p className="truncate font-medium text-paper-50">{p.name}</p>
                <p className="num truncate text-[13px] text-paper-500">{p.code}</p>
              </div>
              <p className="text-paper-100">
                {soma.length > 0 ? soma.map((r) => `+${numero(r.value ?? 0)} ${r.unit}`).join(', ') : <span className="text-paper-500">Sem versão publicada</span>}
              </p>
              <p className="text-sm text-paper-300">
                {p.targets.length > 0 ? `Para ${p.targets.map(nomeDe).join(' e ')}` : <span className="text-paper-500">Sem plano de destino</span>}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:justify-end">
                {p.published?.prices.monthly != null && <span className="num text-paper-100">{reais(p.published.prices.monthly)}/mês</span>}
                {emCadastro(p) ? <Chip tom="aviso">Continuar cadastro</Chip> : p.sellable ? <Chip tom="ok">À venda</Chip> : p.on_sale ? <Chip tom="aviso">Falta publicar</Chip> : <Chip>Fora de venda</Chip>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Carregando() {
  return (
    <div aria-busy="true" aria-label="Carregando os planos" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((n) => (
        <div key={n} className="cartao p-6">
          <Esqueleto className="h-4 w-24" />
          <Esqueleto className="mt-5 h-7 w-40" />
          <Esqueleto className="mt-6 h-9 w-48" />
          <Esqueleto className="mt-10 h-12 w-full" />
        </div>
      ))}
    </div>
  );
}

export default function Plans() {
  useTitulo('Planos e pacotes');
  const { data: cat, error, loading, recarregar } = useAsync(carregar, 'catalogo');

  const planos = cat?.planos ?? [];
  const pacotes = cat?.pacotes ?? [];
  const comparaveis = planos.filter((p) => cat?.versoes[p.code]);
  const semPublicar = planos.filter((p) => !cat?.versoes[p.code]);
  const trial = planos.find((p) => p.is_trial_plan);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <p className="rotulo">Catálogo</p>
          <h1 className="mt-3 text-[34px] leading-tight">Planos e pacotes</h1>
          <p className="mt-2 max-w-2xl text-paper-300">
            {cat
              ? `${planos.length} ${planos.length === 1 ? 'plano' : 'planos'} e ${pacotes.length} ${pacotes.length === 1 ? 'pacote' : 'pacotes'}. ${
                  trial ? `O teste grátis usa o plano ${trial.name}.` : 'Nenhum plano está marcado para o teste grátis.'
                }`
              : 'O que cada plano inclui, quanto custa e o que já está publicado.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {cat && cat.planos.some((p) => p.published) && <EnviarCatalogo />}
          <Link to="/planos/novo" className="botao-primario">
            <Plus aria-hidden className="h-4 w-4" /> Novo plano
          </Link>
        </div>
      </header>

      <div className="mt-6">
        <BlingConexao />
      </div>

      <div className="mt-8">
        {loading && !cat ? (
          <Carregando />
        ) : error ? (
          <ErroTela erro={error} aoTentar={recarregar} />
        ) : cat && planos.length === 0 && pacotes.length === 0 ? (
          <Vazio titulo="Ainda não há planos cadastrados.">Use “Novo plano” para cadastrar o primeiro. O cadastro começa pelo SKU do serviço no Bling.</Vazio>
        ) : (
          cat && (
            <>
              {planos.length > 0 && (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {planos.map((p, n) => (
                    <CartaoDoPlano key={p.code} plano={p} indice={n} />
                  ))}
                </div>
              )}

              {comparaveis.length > 0 && (
                <>
                  <Secao
                    titulo="Limites lado a lado"
                    texto="O comprimento de cada linha é proporcional ao valor, na mesma escala entre os planos."
                  >
                    <LimitesLadoALado comparaveis={comparaveis} versoes={cat.versoes} />
                  </Secao>
                  <Secao titulo="Funções de cada plano" texto="O que está ligado na versão publicada de cada plano.">
                    <FuncoesPorPlano comparaveis={comparaveis} versoes={cat.versoes} />
                  </Secao>
                  {semPublicar.length > 0 && (
                    <p className="mt-4 text-sm text-paper-500">
                      {semPublicar.map((p) => p.name).join(', ')} ainda não {semPublicar.length === 1 ? 'tem' : 'têm'} versão publicada, por isso{' '}
                      {semPublicar.length === 1 ? 'não aparece' : 'não aparecem'} nesta comparação.
                    </p>
                  )}
                </>
              )}
              {comparaveis.length === 0 && planos.length > 0 && (
                <p className="mt-8 text-paper-300">
                  Nenhum plano tem versão publicada ainda. A comparação de limites e funções aparece assim que o primeiro for publicado.
                </p>
              )}

              {pacotes.length > 0 && (
                <Secao titulo="Pacotes extras" texto="Comprados por cima de um plano: somam limites e não ligam funções.">
                  <Pacotes pacotes={pacotes} planos={planos} versoes={cat.versoes} />
                </Secao>
              )}
            </>
          )
        )}
      </div>
    </>
  );
}
