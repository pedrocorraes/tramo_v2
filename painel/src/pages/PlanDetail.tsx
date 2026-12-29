import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Minus, Pencil, X } from 'lucide-react';
import { ApiError, getPlan, getVersion, listVersions, type VersionSummary } from '../lib/api';
import { data, dataHora, numero, porMes, reais, valorDoLimite } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto } from '../components/Estados';
import { SelosDoPlano } from '../components/PlanoPartes';
import { Aba, Abas, useAbas } from '../components/Abas';
import { EnviarCatalogo } from '../components/EnviarCatalogo';
import { porModulo } from '../lib/modulos';

/** O que o editor manda para cá depois de publicar (vai em location.state). */
interface Publicado {
  numero: number;
  anterior: number | null;
  pacote: boolean;
}

const SITUACAO: Record<VersionSummary['status'], { texto: string; tom: 'ok' | 'aviso' | 'mudo' }> = {
  published: { texto: 'Publicada', tom: 'ok' },
  draft: { texto: 'Rascunho', tom: 'aviso' },
  retired: { texto: 'Retirada', tom: 'mudo' },
};

function Bloco({ titulo, texto, children }: { titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <h2 className="text-xl">{titulo}</h2>
      {texto && <p className="mt-1.5 text-paper-300">{texto}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default function PlanDetail() {
  const { code = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const local = useLocation();
  const navigate = useNavigate();
  const publicado = (local.state as { publicado?: Publicado } | null)?.publicado;

  const base = useAsync(
    async (signal) => {
      const [plano, versoes] = await Promise.all([getPlan(code, signal), listVersions(code, signal)]);
      return { plano, versoes };
    },
    `plano:${code}`,
  );

  const plano = base.data?.plano;
  const versoes = base.data?.versoes ?? [];
  const padrao = plano ? (plano.published?.number ?? plano.draft?.number ?? versoes[0]?.number) : undefined;
  const pedida = Number(params.get('versao'));
  const selecionada = versoes.some((v) => v.number === pedida) ? pedida : padrao;

  const detalhe = useAsync(async (signal) => (selecionada ? getVersion(code, selecionada, signal) : null), `versao:${code}:${selecionada ?? '-'}`);

  useTitulo(plano?.name ?? 'Plano');
  const [aba, setAba] = useAbas(['precos', 'funcoes']);

  if (base.error) {
    const naoExiste = base.error instanceof ApiError && base.error.code === 'PLAN-NOT-FOUND';
    return (
      <>
        <Link to="/planos" className="mb-3 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
          <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
        </Link>
        {naoExiste ? (
          <div>
            <h1 className="text-[26px] leading-tight">Este plano não existe.</h1>
            <p className="mt-2 text-paper-300">
              O código <span className="num text-paper-100">{code}</span> não está no catálogo.
            </p>
          </div>
        ) : (
          <ErroTela erro={base.error} aoTentar={base.recarregar} />
        )}
      </>
    );
  }

  if (!plano) {
    return (
      <div aria-busy="true" aria-label="Carregando o plano">
        <Esqueleto className="h-4 w-32" />
        <Esqueleto className="mt-5 h-9 w-72" />
        <Esqueleto className="mt-6 h-28 w-full" />
      </div>
    );
  }

  const v = detalhe.data;
  const ehPacote = plano.kind === 'pack';
  const funcoes = (v?.resources ?? []).filter((r) => r.kind === 'feature');
  // pacote só soma o que define (os outros limites não são dele); plano mostra todos, inclusive os indefinidos
  const limites = (v?.resources ?? []).filter((r) => r.kind === 'limit' && (!ehPacote || r.defined));
  const ligadas = funcoes.filter((f) => f.enabled).length;
  const mensal = v?.prices.monthly ?? null;
  const anual = v?.prices.annual ?? null;
  const economia = mensal && anual ? Math.round((1 - anual / (mensal * 12)) * 100) : 0;

  return (
    <>
      <Link to="/planos" className="mb-3 inline-flex items-center gap-2 text-paper-300 transition-colors hover:text-paper-50">
        <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div>
          <p className="rotulo">
            {ehPacote ? 'Pacote' : 'Plano'} <span className="num ml-2 text-[13px] font-normal normal-case tracking-normal">{plano.code}</span>
          </p>
          <h1 className="mt-2 text-[26px] leading-tight">{plano.name}</h1>
          <p className="mt-2 text-sm text-paper-500">
            SKU no Bling, mensal:{' '}
            {plano.bling_skus.monthly ? <span className="num text-paper-100">{plano.bling_skus.monthly.sku}</span> : <span>ainda não informado</span>}
            <span aria-hidden className="mx-2">·</span>
            anual:{' '}
            {plano.bling_skus.annual ? <span className="num text-paper-100">{plano.bling_skus.annual.sku}</span> : <span>ainda não informado</span>}
          </p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <SelosDoPlano plano={plano} />
          <Link to={`/planos/${encodeURIComponent(plano.code)}/editar`} className={plano.draft ? 'botao-primario' : 'botao-discreto'}>
            <Pencil aria-hidden className="h-4 w-4" />
            {plano.draft ? `Continuar o rascunho (versão ${plano.draft.number})` : 'Editar'}
          </Link>
        </div>
      </header>

      {publicado && (
        <div role="status" className="mt-5 flex items-start gap-4 rounded-xl border border-ok/35 bg-ok/10 p-5">
          <Check aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ok" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-paper-50">Versão {publicado.numero} publicada.</p>
            <p className="mt-1 text-paper-300">
              {publicado.anterior !== null ? `A versão ${publicado.anterior} foi retirada e continua valendo só para quem já assinou nela. ` : ''}
              {publicado.pacote
                ? 'Pacotes não entram no catálogo que o Tramo recebe.'
                : 'A mudança já entrou na fila de envio ao Tramo. Se ela não chegar sozinha, use o botão abaixo.'}
            </p>
            {!publicado.pacote && (
              <div className="mt-4">
                <EnviarCatalogo />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate(`${local.pathname}${local.search}`, { replace: true, state: null })}
            aria-label="Fechar este aviso"
            className="-mr-1 -mt-1 rounded-lg p-1.5 text-paper-500 transition-colors hover:bg-ink-800 hover:text-paper-50"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {detalhe.error ? (
            <ErroTela erro={detalhe.error} aoTentar={detalhe.recarregar} />
          ) : detalhe.loading || !v ? (
            <div aria-busy="true" aria-label="Carregando a versão">
              <Esqueleto className="h-28 w-full" />
              <Esqueleto className="mt-5 h-48 w-full" />
            </div>
          ) : (
            <>
              {v.status !== 'published' && (
                <p
                  role="status"
                  className={`mb-3 rounded-lg border px-4 py-3 text-[14px] ${
                    v.status === 'draft' ? 'border-warn/40 bg-warn/10 text-warn' : 'border-ink-600 bg-ink-850 text-paper-300'
                  }`}
                >
                  {v.status === 'draft'
                    ? `Você está vendo o rascunho (versão ${v.number}). Ele ainda não vale para ninguém: só vale depois de publicado.`
                    : `Você está vendo a versão ${v.number}, que foi retirada em ${data(v.retired_at)}. Quem assinou nela continua com ela.`}
                </p>
              )}

              {!ehPacote && <Abas rotulo="Partes da versão" className="mb-3" atual={aba} aoEscolher={setAba} itens={[{ id: 'precos', nome: 'Preço e limites' }, { id: 'funcoes', nome: `Funções (${ligadas} de ${funcoes.length})` }]} />}

              <Aba ativa={ehPacote || aba === 'precos'}>
              <Bloco titulo="Preço" texto={`Na versão ${v.number}.`}>
                <div className="cartao grid divide-y divide-ink-700 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <div className="px-5 py-4">
                    <p className="rotulo">Mensal</p>
                    <p className="num mt-3 text-[32px] font-medium leading-none text-paper-50">{mensal !== null ? reais(mensal) : <span className="text-[20px] text-paper-500">sem preço</span>}</p>
                    {mensal !== null && <p className="mt-2 text-sm text-paper-500">por mês</p>}
                  </div>
                  <div className="px-5 py-4">
                    <p className="rotulo">Anual</p>
                    <p className="num mt-3 text-[32px] font-medium leading-none text-paper-50">{anual !== null ? reais(anual) : <span className="text-[20px] text-paper-500">sem preço</span>}</p>
                    {anual !== null && (
                      <p className="mt-2 text-sm text-paper-500">
                        por ano, {reais(porMes(anual))} por mês{economia > 0 ? `, ${economia}% a menos que pagar mês a mês` : ''}
                      </p>
                    )}
                  </div>
                </div>
              </Bloco>

              <Bloco titulo={ehPacote ? 'O que o pacote soma' : 'Limites'} texto={ehPacote ? 'É somado ao limite do plano em que o pacote for comprado.' : undefined}>
                {limites.length === 0 ? (
                  <p className="text-paper-500">Esta versão do pacote ainda não soma nada.</p>
                ) : (
                <dl className="cartao grid xl:grid-cols-2 [&>*]:border-b [&>*]:border-ink-700">
                  {limites.map((l) => (
                    <div key={l.key} className="flex items-baseline justify-between gap-4 px-5 py-2.5">
                      <dt className="text-paper-100">{l.label}</dt>
                      <dd className={`num text-right ${l.defined ? 'text-paper-50' : 'text-paper-500'}`}>
                        {l.defined ? (ehPacote ? `+${numero(l.value ?? 0)} ${l.unit}` : valorDoLimite(l.value, l.unlimited, l.unit)) : 'indefinido'}
                      </dd>
                    </div>
                  ))}
                </dl>
                )}
              </Bloco>

              </Aba>

              {ehPacote ? (
                <Bloco titulo="Onde pode ser comprado">
                  {plano.targets.length > 0 ? (
                    <ul className="flex flex-wrap gap-2">
                      {plano.targets.map((t) => (
                        <li key={t}>
                          <Link to={`/planos/${t}`} className="inline-flex rounded-lg border border-ink-600 px-3 py-2 text-paper-100 transition-colors hover:border-tramo-400 hover:text-tramo-300">
                            {t}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-paper-500">Nenhum plano de destino: por enquanto este pacote não pode ser comprado em plano nenhum.</p>
                  )}
                </Bloco>
              ) : (
                <Aba ativa={aba === 'funcoes'}>
                  <div className="gap-3 xl:columns-2">
                    {porModulo(funcoes).filter((m) => m.funcoes.length).map((m) => (
                      <section key={m.nome} aria-label={m.nome} className="mb-2 break-inside-avoid rounded-lg border border-ink-700 bg-ink-850">
                        <h3 className="flex items-baseline justify-between gap-3 border-b border-ink-700 px-3 py-1">
                          <span className="rotulo">{m.nome}</span>
                          <span className="num text-[13px] text-paper-500">{m.funcoes.filter((f) => f.enabled).length} de {m.funcoes.length}</span>
                        </h3>
                        <ul className="py-0.5">
                          {m.funcoes.map((f) => (
                            <li key={f.key} title={f.description || undefined} className="flex items-center gap-3 px-3 py-[3px]">
                              {f.enabled ? <Check aria-hidden className="h-[18px] w-[18px] shrink-0 text-tramo-400" /> : <Minus aria-hidden className="mx-px h-4 w-4 shrink-0 text-ink-600" />}
                              <span className={`relative min-w-0 truncate ${f.enabled ? 'text-paper-100' : 'text-paper-500'}`}>
                                {f.label}
                                <span className="sr-only">{f.enabled ? ' — incluída' : ' — não incluída'}</span>
                                {f.description && <span className="ml-2 text-[13px] text-paper-500">{f.description}</span>}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                </Aba>
              )}
            </>
          )}
        </div>

        <aside aria-label="Histórico de versões" className="min-w-0">
          <h2 className="text-xl">Versões</h2>
          <p className="mt-1.5 text-paper-300">Só a publicada vale para quem assina agora.</p>
          <ol className="mt-5 space-y-2">
            {versoes.map((ver) => {
              const atual = ver.number === selecionada;
              const s = SITUACAO[ver.status];
              return (
                <li key={ver.number}>
                  <button
                    type="button"
                    aria-current={atual ? 'true' : undefined}
                    onClick={() => setParams(ver.number === padrao ? {} : { versao: String(ver.number) }, { replace: true })}
                    className={`block w-full rounded-xl border p-4 text-left transition-colors ${
                      atual ? 'border-tramo-400/60 bg-ink-800' : 'border-ink-700 bg-ink-850 hover:border-ink-600 hover:bg-ink-800'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-paper-50">Versão {ver.number}</span>
                      <Chip tom={s.tom}>{s.texto}</Chip>
                    </span>
                    <span className="mt-2 block text-sm text-paper-300">
                      {ver.status === 'draft' ? `Aberta em ${dataHora(ver.created_at)}` : `Publicada em ${dataHora(ver.published_at)}`}
                      {(ver.status === 'draft' ? ver.created_by : ver.published_by) && <> por {ver.status === 'draft' ? ver.created_by : ver.published_by}</>}
                    </span>
                    {ver.status === 'retired' && ver.retired_at && <span className="mt-0.5 block text-sm text-paper-500">Retirada em {data(ver.retired_at)}</span>}
                    {ver.note && <span className="mt-2 line-clamp-2 block text-sm text-paper-500">“{ver.note}”</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </>
  );
}
