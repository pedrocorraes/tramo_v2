import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, RefreshCw, TriangleAlert } from 'lucide-react';
import { getUsoDoEscritorio, type DetalheDeUso, type TipoDeRegistro } from '../lib/api';
import { data as dia, dataHora, numero } from '../lib/format';
import { porArea, rotaEmPalavras } from '../lib/rotas';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { useUsoAtual } from '../lib/useUsoAtual';
import { ASSINATURA, duracao, FASE, haQuanto, INTERESSE, MOTIVO_DE_SAUDE, nomeDaPasta, nomeDaTela, PAROU, plural, REGISTRO, SAUDE, situacaoDoEspaco, tamanho, totalDeRegistros, ultimosDias, diasSemExpediente } from '../lib/uso';
import { Aba, Abas, useAbas } from '../components/Abas';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { ComoLer } from '../components/ComoLer';
import { BotaoFalar, Falar, Historico } from '../components/Falar';
import { Barra, ColunasPorDia } from '../components/Grafico';
import { Paginador, usePaginas } from '../components/Paginas';

function Fato({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div>
      <dt className="rotulo">{nome}</dt>
      <dd className="mt-1 text-paper-100">{children}</dd>
    </div>
  );
}

function UsoNoTempo({ d }: { d: DetalheDeUso }) {
  const dias = ultimosDias(30);
  const por = new Map(d.days.map((x) => [x.day, x]));
  const folgas = diasSemExpediente(d.off_days);
  const maisAbertas = Math.max(1, ...d.screens.map((s) => s.views));
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <section className="cartao space-y-5 px-4 py-4">
        <ColunasPorDia folgas={folgas} rotulo="Acessos por dia" dias={dias} valores={dias.map((x) => por.get(x)?.visits ?? 0)} unidade={['acesso', 'acessos']} />
        <ColunasPorDia folgas={folgas} rotulo="Requisições por dia" dias={dias} valores={dias.map((x) => por.get(x)?.requests ?? 0)} unidade={['requisição', 'requisições']} />
        <p className="text-[13px] text-paper-500">As faixas ao fundo são fins de semana e feriados.</p>
        <details className="text-sm">
          <summary className="cursor-pointer text-tramo-300">Ver em tabela</summary>
          <div className="mt-2 max-h-48 overflow-y-auto">
            <table className="num w-full text-left text-paper-300">
              <thead className="text-paper-500">
                <tr>
                  <th className="py-1 font-medium">Dia</th>
                  <th className="py-1 font-medium">Acessos</th>
                  <th className="py-1 font-medium">Requisições</th>
                  <th className="py-1 font-medium">Erros</th>
                </tr>
              </thead>
              <tbody>
                {[...d.days].reverse().map((x) => (
                  <tr key={x.day} className="border-t border-ink-700">
                    <td className="py-1">
                      {`${x.day.slice(8, 10)}/${x.day.slice(5, 7)}`}
                      {folgas.has(x.day) && <span className="text-paper-500"> · {folgas.get(x.day)}</span>}
                    </td>
                    <td>{numero(x.visits)}</td>
                    <td>{numero(x.requests)}</td>
                    <td>{numero(x.errors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <section className="cartao px-4 py-4">
        <h2 className="rotulo">Telas mais abertas nos últimos 30 dias</h2>
        {d.screens.length ? (
          <ul className="mt-3 space-y-2">
            {d.screens.slice(0, 10).map((s) => (
              <li key={s.screen} className="grid grid-cols-[minmax(0,1fr)_40px_90px] items-center gap-3 text-sm">
                <span className="truncate text-paper-300" title={s.screen}>
                  {nomeDaTela(s.screen)}
                </span>
                <span className="num text-right text-paper-100">{numero(s.views)}</span>
                <Barra fracao={s.views / maisAbertas} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-paper-500">Nenhuma tela aberta no período.</p>
        )}
      </section>
    </div>
  );
}

const GRADE_AREA = 'grid grid-cols-[minmax(0,1fr)_64px_70px_44px_64px_18px] items-center gap-x-3 px-4';

/** Quais requisições o escritório fez: à esquerda as partes do sistema; à direita as rotas da parte escolhida. */
function Requisicoes({ d }: { d: DetalheDeUso }) {
  const areas = porArea(d.routes);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const atual = areas.find((a) => a.nome === escolhida) ?? areas[0];
  const pagAreas = usePaginas('ficha-areas', areas, d.office.office_id);
  const pagRotas = usePaginas('ficha-rotas', atual?.rotas ?? [], `${d.office.office_id}:${atual?.nome}`);
  if (!atual) return <Vazio titulo="Nenhuma requisição detalhada ainda.">O detalhe por rota começa a ser contado quando esta versão da API do app é publicada. O total por dia está na aba Uso.</Vazio>;
  const maior = Math.max(1, ...atual.rotas.map((r) => r.requests));
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <section>
        <div className="cartao">
          <h2 className="border-b border-ink-700 px-4 py-2 text-sm text-paper-300">Por parte do sistema, nos últimos 30 dias</h2>
          <div aria-hidden className={`${GRADE_AREA} border-b border-ink-700 py-1.5`}>
            {['Parte', 'Consultas', 'Gravações', 'Erros', 'Total', ''].map((c, i) => (
              <span key={c} className={`rotulo ${i ? 'text-right' : ''}`}>
                {c}
              </span>
            ))}
          </div>
          <ul className="divide-y divide-ink-700">
            {pagAreas.visiveis.map((a) => (
              <li key={a.nome}>
                <button
                  type="button"
                  onClick={() => setEscolhida(a.nome)}
                  aria-pressed={a === atual}
                  aria-label={`${a.nome}: ${numero(a.consultas)} consultas, ${numero(a.gravacoes)} gravações, ${numero(a.erros)} erros`}
                  className={`${GRADE_AREA} w-full py-1.5 text-left text-sm transition-colors ${a === atual ? 'bg-ink-800' : 'hover:bg-ink-800/60'}`}
                >
                  <span className="truncate font-medium text-paper-50">{a.nome}</span>
                  <span className="num text-right text-paper-300">{numero(a.consultas)}</span>
                  <span className="num text-right text-paper-300">{numero(a.gravacoes)}</span>
                  <span className={`num text-right ${a.erros ? 'text-warn' : 'text-paper-500'}`}>{numero(a.erros)}</span>
                  <span className="num text-right text-paper-50">{numero(a.total)}</span>
                  <ChevronRight aria-hidden className={`h-4 w-4 ${a === atual ? 'text-tramo-400' : 'text-ink-600'}`} />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <Paginador p={pagAreas} />
      </section>
      <section>
        <div className="cartao">
          <h2 className="border-b border-ink-700 px-4 py-2 text-sm text-paper-300">
            <span className="font-medium text-paper-50">{atual.nome}</span>, requisição por requisição
          </h2>
          <ul className="divide-y divide-ink-700">
            {pagRotas.visiveis.map((r) => {
              const { verbo, endereco } = rotaEmPalavras(r.route);
              return (
                <li key={r.route} className="grid grid-cols-[62px_minmax(0,1fr)_56px_80px] items-center gap-x-3 px-4 py-1.5 text-sm">
                  <span className="text-paper-300">{verbo}</span>
                  <span className="num truncate text-[13px] text-paper-100" title={r.route}>
                    {endereco}
                    {r.errors > 0 && <span className="text-warn"> · {plural(r.errors, 'erro', 'erros')}</span>}
                  </span>
                  <span className="num text-right text-paper-50">{numero(r.requests)}</span>
                  <Barra fracao={r.requests / maior} />
                </li>
              );
            })}
          </ul>
        </div>
        <Paginador p={pagRotas} />
      </section>
    </div>
  );
}

function Registros({ d }: { d: DetalheDeUso }) {
  const e = d.office;
  const tipos = (Object.keys(REGISTRO) as TipoDeRegistro[]).filter((t) => e.record_counts?.[t]);
  return (
    <section className="cartao px-4 py-3">
      <h2 className="rotulo">Registros guardados</h2>
      {tipos.length ? (
        <table className="mt-1 w-full text-sm">
          <thead>
            <tr className="text-paper-500">
              <th className="py-1 text-left font-medium">Tipo</th>
              <th className="py-1 text-right font-medium">Total</th>
              <th className="py-1 text-right font-medium">Novos em 30 dias</th>
            </tr>
          </thead>
          <tbody>
            {tipos.map((t) => (
              <tr key={t} className="border-t border-ink-700">
                <td className="py-1 text-paper-300">{REGISTRO[t]}</td>
                <td className="num py-1 text-right text-paper-50">{numero(e.record_counts[t]!.total)}</td>
                <td className="num py-1 text-right text-paper-300">{numero(e.record_counts[t]!.recent)}</td>
              </tr>
            ))}
            <tr className="border-t border-ink-600 font-medium">
              <td className="py-1 text-paper-50">Soma</td>
              <td className="num py-1 text-right text-paper-50">{numero(totalDeRegistros(e))}</td>
              <td className="num py-1 text-right text-paper-50">{numero(tipos.reduce((n, t) => n + e.record_counts[t]!.recent, 0))}</td>
            </tr>
          </tbody>
        </table>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Fato nome="Projetos">{numero(e.projects)}</Fato>
          <Fato nome="Clientes">{numero(e.clients)}</Fato>
          <Fato nome="Tarefas">{numero(e.tasks)}</Fato>
          <Fato nome="Lançamentos">{numero(e.transactions)}</Fato>
        </dl>
      )}
    </section>
  );
}

function Dados({ d }: { d: DetalheDeUso }) {
  const e = d.office;
  const pastas = Object.entries(e.storage ?? {}).sort((a, b) => b[1] - a[1]);
  const espaco = situacaoDoEspaco(e.storage_bytes, e.storage_limit_bytes, 5);
  const maior = Math.max(1, ...pastas.map(([, b]) => b));
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <Registros d={d} />
      <div className="grid gap-3">
      <section className="cartao px-4 py-3">
        <h2 className="rotulo">Pessoas e arquivos</h2>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          <Fato nome="Arquivos">{numero(e.files)}</Fato>
          <Fato nome="Pessoas na equipe">{numero(e.team_size)}</Fato>
          <Fato nome="Usuários">
            {numero(e.users_total)}
            {e.users_max ? ` de ${numero(e.users_max)}` : ''}
          </Fato>
          <Fato nome="Usaram na semana">{numero(e.users_used_7d)}</Fato>
          <Fato nome="Erros em 30 dias">
            <span className={e.errors_30 ? 'text-warn' : ''}>{numero(e.errors_30)}</span>
            <span className="num text-sm text-paper-500"> de {numero(e.requests_30)}</span>
          </Fato>
        </dl>
      </section>
      <section className="cartao px-4 py-4">
        <h2 className="rotulo">Armazenamento</h2>
        <p className="num mt-2 text-lg text-paper-50">
          {tamanho(e.storage_bytes)}
          <span className="text-sm text-paper-500">{e.storage_limit_bytes === null ? ', plano sem limite' : ` de ${tamanho(e.storage_limit_bytes)}`}</span>
          {espaco.texto && <span className={`ml-3 text-sm ${espaco.tom === 'ruim' ? 'text-bad' : 'text-warn'}`}>{espaco.texto}</span>}
        </p>
        {pastas.length ? (
          <ul className="mt-3 space-y-2">
            {pastas.map(([pasta, bytes]) => (
              <li key={pasta} className="grid grid-cols-[minmax(0,1fr)_80px_90px] items-center gap-3 text-sm">
                <span className="truncate text-paper-300">{nomeDaPasta(pasta)}</span>
                <span className="num text-right text-paper-100">{tamanho(bytes)}</span>
                <Barra fracao={bytes / maior} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-paper-500">Nenhum arquivo enviado.</p>
        )}
      </section>
      </div>
    </div>
  );
}

export default function Escritorio() {
  const { id = '' } = useParams();
  const { data, error, recarregar } = useAsync((s) => getUsoDoEscritorio(id, s), `escritorio:${id}`);
  const { atualizando, erro: erroAoAtualizar, atualizar } = useUsoAtual(data?.settings, recarregar);
  const [falar, setFalar] = useState<string | null>(null);
  const [aba, setAba] = useAbas(['uso', 'requisicoes', 'dados', 'contatos']);
  const d = data;
  const e = d?.office;
  useTitulo(e?.name ?? 'Escritório');

  if (error && !d) return <ErroTela erro={error} aoTentar={recarregar} />;
  if (!d || !e) return <Esqueleto className="h-72" />;
  const fase = FASE[e.phase];
  const interesse = e.interest ? INTERESSE[e.interest] : null;
  const saude = e.health ? SAUDE[e.health] : null;
  const antesDeAssinar = e.phase === 'trial' || e.phase === 'not_converted';

  return (
    <div>
      <Link to="/uso" className="inline-flex items-center gap-1.5 text-sm text-tramo-300 underline-offset-4 hover:underline">
        <ArrowLeft aria-hidden className="h-4 w-4" /> Uso do sistema
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight">{e.name || 'Sem nome'}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-paper-300">
            <Chip tom={fase.tom}>{fase.texto}</Chip>
            {interesse && <Chip tom={interesse.tom}>{interesse.texto}</Chip>}
            {saude && <Chip tom={saude.tom}>{saude.texto}</Chip>}
            <span>
              {e.owner_name} · {e.owner_email}
            </span>
            <span className="text-sm text-paper-500">{atualizando ? 'Buscando os dados de agora…' : d.settings.synced_at ? `Dados de ${dataHora(d.settings.synced_at)}` : ''}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ComoLer tela="ficha" inicial={aba} />
          <button type="button" onClick={atualizar} disabled={atualizando} className="botao-discreto !px-3 !py-1.5 !text-sm">
            <RefreshCw aria-hidden className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} /> {atualizando ? 'Atualizando…' : 'Atualizar'}
          </button>
          <BotaoFalar nome={e.name} bloqueado={e.no_contact} aoAbrir={() => setFalar(e.office_id)} />
        </div>
      </div>
      {(erroAoAtualizar || d.settings.sync_error) && (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-warn">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {erroAoAtualizar ?? `Os números podem estar atrasados: ${d.settings.sync_error}`}
        </p>
      )}

      <dl className={`cartao mt-4 grid grid-cols-2 gap-x-6 gap-y-3 px-4 py-3 sm:grid-cols-3 ${antesDeAssinar ? 'lg:grid-cols-4 xl:grid-cols-7' : 'lg:grid-cols-6'}`}>
        <Fato nome="Cadastro">{dia(e.created_at)}</Fato>
        <Fato nome="Último uso">{haQuanto(e.last_seen_at)}</Fato>
        <Fato nome="Dias de uso">{numero(e.use_days)}</Fato>
        <Fato nome="Primeiros passos">{e.steps} de 5</Fato>
        <Fato nome="Plano">{e.plan || 'sem plano'}</Fato>
        {e.phase === 'trial' ? (
          <Fato nome="Teste termina em">{plural(e.days_left, 'dia', 'dias')}</Fato>
        ) : e.phase === 'not_converted' ? (
          <Fato nome="Parou em">{e.stopped_at ? PAROU[e.stopped_at] : '—'}</Fato>
        ) : e.phase === 'subscriber' ? (
          <Fato nome="Atenção a">{e.reasons.length ? e.reasons.map((r) => MOTIVO_DE_SAUDE[r]).join(', ') : 'nada'}</Fato>
        ) : (
          <Fato nome="Teste até">{dia(e.trial_end)}</Fato>
        )}
        {antesDeAssinar && (
          <Fato nome="Assinatura">
            {e.checkout ? ASSINATURA[e.checkout].texto : 'não abriu'}
            {e.checkout_visits > 0 && (
              <span className="block text-[13px] text-paper-500">
                <span className="block whitespace-nowrap">{plural(e.checkout_visits, 'visita', 'visitas')}</span>
                <span className="block whitespace-nowrap">maior: {duracao(e.checkout_seconds ?? 0)}</span>
              </span>
            )}
          </Fato>
        )}
      </dl>

      <Abas
        rotulo="Assuntos"
        className="mt-3"
        atual={aba}
        aoEscolher={setAba}
        itens={[
          { id: 'uso', nome: 'Uso' },
          { id: 'requisicoes', nome: 'Requisições' },
          { id: 'dados', nome: 'Registros e espaço' },
          { id: 'contatos', nome: `Contatos (${d.contacts.length})` },
        ]}
      />
      <Aba ativa={aba === 'uso'} className="mt-3">
        <UsoNoTempo d={d} />
      </Aba>
      <Aba ativa={aba === 'requisicoes'} className="mt-3">
        <Requisicoes d={d} />
      </Aba>
      <Aba ativa={aba === 'dados'} className="mt-3">
        <Dados d={d} />
      </Aba>
      <Aba ativa={aba === 'contatos'} className="mt-3">
        <section className="cartao px-4 py-4">
          <Historico d={d} aoGravar={recarregar} porPagina={3} />
        </section>
      </Aba>
      <Falar id={falar} aoFechar={() => setFalar(null)} aoMudar={recarregar} />
    </div>
  );
}
