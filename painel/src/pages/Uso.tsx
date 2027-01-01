import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EyeOff, MessagesSquare, RefreshCw, RotateCcw, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { ApiError, contarPagina, getUso, type EscritorioEmUso, type PaginaDeUso, type ParouEm } from '../lib/api';
import { data as dia, dataHora, diaCivil, numero, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { useUsoAtual } from '../lib/useUsoAtual';
import {
  CAUSA_DO_FIM,
  haQuanto,
  INTERESSE,
  MOTIVO_DE_SAUDE,
  MOTIVO_DO_CLIENTE,
  nomeDaTela,
  ORDEM_DE_PAROU,
  PAROU,
  plural,
  RESULTADO,
  SAUDE,
  variacao,
} from '../lib/uso';
import { Aba, Abas, useAbas } from '../components/Abas';
import { Chip } from '../components/Chip';
import { ComoLer } from '../components/ComoLer';
import { ListaDeContatos } from '../components/Contatos';
import { SeloDaAssinatura } from '../components/SeloDaAssinatura';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { BotaoFalar, Falar } from '../components/Falar';
import { Barra } from '../components/Grafico';
import { Paginador, usePaginas } from '../components/Paginas';
import { DialogoDePrazos } from '../components/PrazosDeUso';
import { Novidades, recebeNovidades } from '../components/Novidades';

const PERIODOS = [7, 30, 90, 365];

type AoFalar = (id: string) => void;

/** O nome do escritório (abre o detalhe) com o Titular e o último contato embaixo. */
function Nome({ e, abaixo }: { e: EscritorioEmUso; abaixo?: ReactNode }) {
  return (
    <span className="min-w-0">
      <Link to={`/escritorios/${e.office_id}`} className="block truncate font-medium text-paper-50 underline-offset-4 hover:underline">
        {e.name || 'Sem nome'}
      </Link>
      <span className="block truncate text-[13px] text-paper-500">{abaixo ?? e.owner_name}</span>
    </span>
  );
}

const contato = (e: EscritorioEmUso) => (e.no_contact ? 'não quer contato' : e.last_contact_at ? `contato ${haQuanto(e.last_contact_at)}` : 'sem contato ainda');

/** Uma lista em colunas: no celular cada linha vira um bloco, com o nome da coluna antes do valor. */
function Lista({ colunas, grade, children }: { colunas: string[]; grade: string; children: ReactNode }) {
  return (
    <div className="cartao">
      <div aria-hidden className={`hidden gap-x-4 border-b border-ink-700 px-4 py-2 md:grid ${grade}`}>
        {colunas.map((c) => (
          <span key={c} className="rotulo">
            {c}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-ink-700">{children}</ul>
    </div>
  );
}

const linha = 'grid gap-x-4 gap-y-1 px-4 py-2 md:items-center';

function Cel({ rotulo, children, className = '' }: { rotulo: string; children: ReactNode; className?: string }) {
  return (
    <span className={`text-sm text-paper-300 ${className}`}>
      <span className="font-sans text-paper-500 md:hidden">{rotulo}: </span>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ visão geral */

function Numero({ nome, valor, apoio, cor = 'text-paper-50' }: { nome: string; valor: string; apoio: string; cor?: string }) {
  return (
    <div className="cartao px-4 py-3">
      <p className="rotulo">{nome}</p>
      <p className={`num mt-1 text-[26px] leading-tight ${cor}`}>{valor}</p>
      <p className="text-sm text-paper-500">{apoio}</p>
    </div>
  );
}

const ETAPAS: { k: keyof PaginaDeUso['funnel']; nome: string }[] = [
  { k: 'signup_opened', nome: 'Abriu o cadastro' },
  { k: 'created', nome: 'Criou a conta' },
  { k: 'confirmed', nome: 'Confirmou o e-mail' },
  { k: 'used', nome: 'Usou o sistema' },
  { k: 'first_project', nome: 'Criou o 1º projeto' },
  { k: 'invited', nome: 'Convidou a equipe' },
  { k: 'saw_plans', nome: 'Viu os planos' },
  { k: 'subscribed', nome: 'Assinou' },
];

function VisaoGeral({ p, aoFalar }: { p: PaginaDeUso; aoFalar: AoFalar }) {
  const o = p.overview;
  const conversao = o.trials_ended ? `${Math.round((o.trials_converted / o.trials_ended) * 100)}%` : '—';
  const maior = Math.max(1, ...ETAPAS.map((e) => p.funnel[e.k]));
  const hoje = usePaginas('uso-hoje', p.today, '', 4);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero nome="Em teste" valor={numero(o.trial)} apoio={`${numero(o.trial_ending)} ${o.trial_ending === 1 ? 'acaba' : 'acabam'} em 7 dias`} />
        <Numero nome="Conversão" valor={conversao} apoio={`${numero(o.trials_converted)} de ${plural(o.trials_ended, 'teste encerrado', 'testes encerrados')}`} />
        <Numero nome="Assinantes" valor={numero(o.subscribers)} apoio={`${numero(o.subscribers_active)} ${o.subscribers_active === 1 ? 'ativo' : 'ativos'}`} />
        <Numero nome="Receita em risco" valor={reais(o.revenue_at_risk_cents)} apoio={`por mês, em ${plural(o.risk, 'escritório', 'escritórios')}`} cor={o.risk ? 'text-warn' : 'text-paper-50'} />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="cartao px-4 py-3">
          <h2 className="rotulo">Onde as pessoas desistem, nos cadastros do período</h2>
          <ul className="mt-3 space-y-2">
            {ETAPAS.map((e) => (
              <li key={e.k} className="grid grid-cols-[150px_44px_minmax(0,1fr)] items-center gap-3 text-sm">
                <span className="truncate text-paper-300">{e.nome}</span>
                <span className="num text-right text-paper-100">{numero(p.funnel[e.k])}</span>
                <Barra fracao={p.funnel[e.k] / maior} />
              </li>
            ))}
          </ul>
        </section>
        <section className="cartao flex flex-col px-4 py-3">
          <h2 className="rotulo">Falar hoje</h2>
          {p.today.length ? (
            <>
              <ul className="mt-2 divide-y divide-ink-700">
                {hoje.visiveis.map((t) => (
                  <li key={`${t.office_id}:${t.next_at}`} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1">
                      <Link to={`/escritorios/${t.office_id}`} className="block truncate text-paper-50 underline-offset-4 hover:underline">
                        {t.name}
                      </Link>
                      <span className="block truncate text-[13px] text-paper-500">
                        {diaCivil(t.next_at)} · {RESULTADO[t.result]}
                        {t.note && ` · ${t.note}`}
                      </span>
                    </span>
                    <BotaoFalar nome={t.name} aoAbrir={() => aoFalar(t.office_id)} />
                  </li>
                ))}
              </ul>
              <Paginador p={hoje} />
            </>
          ) : (
            <p className="mt-2 text-sm text-paper-500">Nenhum retorno marcado para hoje. Ao anotar um contato, informe em que dia falar de novo.</p>
          )}
          <p className="mt-auto pt-3 text-sm text-paper-300">
            {plural(o.accesses, 'acesso', 'acessos')} no período. {o.contacted ? `${numero(o.contacted)} ${o.contacted === 1 ? 'escritório procurado' : 'escritórios procurados'}; ${numero(o.contacted_returned)} ${o.contacted_returned === 1 ? 'voltou' : 'voltaram'} a usar em até 7 dias.` : 'Nenhum contato no período.'}
          </p>
          {o.courtesy > 0 && <p className="text-sm text-paper-500">{plural(o.courtesy, 'cortesia fica', 'cortesias ficam')} fora das contas.</p>}
        </section>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ em teste */

const GRADE_TESTE = 'md:grid-cols-[minmax(0,1.6fr)_80px_90px_60px_60px_96px_150px_96px]';

function EmTeste({ lista, aoFalar }: { lista: EscritorioEmUso[]; aoFalar: AoFalar }) {
  const pag = usePaginas('uso-teste', lista);
  if (!lista.length) return <Vazio titulo="Ninguém em teste agora.">Os cadastros novos aparecem aqui.</Vazio>;
  return (
    <>
      <Lista grade={GRADE_TESTE} colunas={['Escritório', 'Termina em', 'Último uso', 'Dias de uso', 'Passos', 'Interesse', 'Assinatura', '']}>
        {pag.visiveis.map((e) => {
          const i = e.interest ? INTERESSE[e.interest] : null;
          return (
            <li key={e.office_id} className={`${linha} ${GRADE_TESTE}`}>
              <Nome e={e} abaixo={`${e.owner_name} · ${contato(e)}`} />
              <Cel rotulo="Termina em" className="num">{plural(e.days_left, 'dia', 'dias')}</Cel>
              <Cel rotulo="Último uso">{haQuanto(e.last_seen_at)}</Cel>
              <Cel rotulo="Dias de uso" className="num">{numero(e.use_days)}</Cel>
              <Cel rotulo="Primeiros passos" className="num">{e.steps} de 5</Cel>
              <span>{i && <Chip tom={i.tom}>{i.texto}</Chip>}</span>
              <Cel rotulo="Assinatura"><SeloDaAssinatura e={e} /></Cel>
              <span className="md:text-right">
                <BotaoFalar nome={e.name} bloqueado={e.no_contact} aoAbrir={() => aoFalar(e.office_id)} />
              </span>
            </li>
          );
        })}
      </Lista>
      <Paginador p={pag} />
      <p className="mt-2 text-sm text-paper-500">Primeiros passos: criar um projeto, cadastrar um cliente, criar uma tarefa, convidar alguém da equipe e lançar algo no financeiro.</p>
    </>
  );
}

/* ------------------------------------------------------------------ não converteu */

const GRADE_NAO = 'md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_90px_70px_150px_96px]';

function NaoConverteu({ lista, aoFalar }: { lista: EscritorioEmUso[]; aoFalar: AoFalar }) {
  const [onde, setOnde] = useState<ParouEm>('');
  const filtrada = onde ? lista.filter((e) => e.stopped_at === onde) : lista;
  const pag = usePaginas('uso-nao', filtrada, onde);
  if (!lista.length) return <Vazio titulo="Ninguém ficou pelo caminho.">Quem terminar o teste sem assinar aparece aqui, com o ponto em que parou.</Vazio>;
  const opcoes = [{ id: '' as ParouEm, nome: 'Todos', n: lista.length }].concat(
    ORDEM_DE_PAROU.filter((k): k is Exclude<ParouEm, ''> => k !== '')
      .map((k) => ({ id: k as ParouEm, nome: PAROU[k], n: lista.filter((e) => e.stopped_at === k).length }))
      .filter((x) => x.n > 0),
  );
  return (
    <>
      <div role="group" aria-label="Onde parou" className="mb-3 flex flex-wrap gap-2">
        {opcoes.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={onde === x.id}
            onClick={() => setOnde(x.id)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${onde === x.id ? 'border-tramo-400 bg-ink-800 text-paper-50' : 'border-ink-700 text-paper-300 hover:border-ink-600 hover:text-paper-50'}`}
          >
            {x.nome} <span className="num ml-1 text-paper-500">{x.n}</span>
          </button>
        ))}
      </div>
      <Lista grade={GRADE_NAO} colunas={['Escritório', 'Parou em', 'Venceu há', 'Dias de uso', 'Assinatura', '']}>
        {pag.visiveis.map((e) => (
          <li key={e.office_id} className={`${linha} ${GRADE_NAO}`}>
            <Nome e={e} abaixo={`${e.owner_name} · ${contato(e)}`} />
            <Cel rotulo="Parou em" className="!text-paper-100">{e.stopped_at ? PAROU[e.stopped_at] : '—'}</Cel>
            <Cel rotulo="Venceu há" className="num">{e.days_since_end ? plural(e.days_since_end, 'dia', 'dias') : e.days_left ? 'no prazo' : 'hoje'}</Cel>
            <Cel rotulo="Dias de uso" className="num">{numero(e.use_days)}</Cel>
            <Cel rotulo="Assinatura"><SeloDaAssinatura e={e} /></Cel>
            <span className="md:text-right">
              <BotaoFalar nome={e.name} bloqueado={e.no_contact} aoAbrir={() => aoFalar(e.office_id)} />
            </span>
          </li>
        ))}
      </Lista>
      <Paginador p={pag} />
    </>
  );
}

/* ------------------------------------------------------------------ assinantes */

const GRADE_ASS = 'md:grid-cols-[minmax(0,1.3fr)_90px_80px_130px_minmax(0,1.2fr)_96px]';
const PESO = { risk: 0, attention: 1, healthy: 2, '': 3 } as const;

function Assinantes({ p, lista, aoFalar }: { p: PaginaDeUso; lista: EscritorioEmUso[]; aoFalar: AoFalar }) {
  const pag = usePaginas('uso-assinantes', lista);
  return (
    <>
      <dl className="cartao mb-3 flex flex-wrap items-baseline gap-x-8 gap-y-2 px-4 py-3">
        <dt className="rotulo">Continuam assinando depois de</dt>
        {p.retention.map((r) => (
          <dd key={r.months} className="text-sm text-paper-300">
            {plural(r.months, 'mês', 'meses')}: <span className="num text-paper-50">{r.base ? `${Math.round((r.kept / r.base) * 100)}%` : '—'}</span>
            {r.base > 0 && <span className="num text-paper-500"> ({r.kept} de {r.base})</span>}
          </dd>
        ))}
      </dl>
      {!lista.length ? (
        <Vazio titulo="Ainda não há assinantes.">Quem assinar aparece aqui, com a situação de cada um.</Vazio>
      ) : (
        <>
          <Lista grade={GRADE_ASS} colunas={['Escritório', 'Último uso', 'Uso no mês', 'Saúde', 'Motivo', '']}>
            {pag.visiveis.map((e) => {
              const s = e.health ? SAUDE[e.health] : null;
              const v = variacao(e);
              return (
                <li key={e.office_id} className={`${linha} ${GRADE_ASS}`}>
                  <Nome e={e} abaixo={`${e.plan || 'sem plano'} · ${contato(e)}`} />
                  <Cel rotulo="Último uso">{haQuanto(e.last_seen_at)}</Cel>
                  <Cel rotulo="Uso no mês" className={`num ${v !== null && v <= -50 ? '!text-warn' : ''}`}>{v === null ? '—' : `${v > 0 ? '+' : ''}${v}%`}</Cel>
                  <span>{s && <Chip tom={s.tom}>{s.texto}</Chip>}</span>
                  <Cel rotulo="Motivo">{e.reasons.length ? e.reasons.map((r) => MOTIVO_DE_SAUDE[r]).join(', ') : '—'}</Cel>
                  <span className="md:text-right">
                    <BotaoFalar nome={e.name} bloqueado={e.no_contact} aoAbrir={() => aoFalar(e.office_id)} />
                  </span>
                </li>
              );
            })}
          </Lista>
          <Paginador p={pag} />
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ cancelados */

const GRADE_CANC = 'md:grid-cols-[minmax(0,1.2fr)_110px_minmax(0,0.9fr)_minmax(0,1.4fr)_96px]';

function Cancelados({ p, aoFalar }: { p: PaginaDeUso; aoFalar: AoFalar }) {
  const pag = usePaginas('uso-cancelados', p.cancellations);
  if (!p.cancellations.length) return <Vazio titulo="Nenhum cancelamento no período.">Aumente o período para ver os mais antigos.</Vazio>;
  return (
    <>
      <Lista grade={GRADE_CANC} colunas={['Escritório', 'Quando', 'Como', 'Motivo informado', '']}>
        {pag.visiveis.map((c) => (
          <li key={`${c.office_id}:${c.canceled_at}`} className={`${linha} ${GRADE_CANC}`}>
            <Link to={`/escritorios/${c.office_id}`} className="truncate font-medium text-paper-50 underline-offset-4 hover:underline">
              {c.name}
            </Link>
            <Cel rotulo="Quando">{dia(c.canceled_at)}</Cel>
            <Cel rotulo="Como">{CAUSA_DO_FIM[c.cause] ?? c.cause}</Cel>
            <Cel rotulo="Motivo informado" className="min-w-0 break-words">
              {c.reason || c.note ? [MOTIVO_DO_CLIENTE[c.reason], c.note].filter(Boolean).join(': ') : 'não informado'}
            </Cel>
            <span className="md:text-right">
              <BotaoFalar nome={c.name} aoAbrir={() => aoFalar(c.office_id)} />
            </span>
          </li>
        ))}
      </Lista>
      <Paginador p={pag} />
    </>
  );
}

/* ------------------------------------------------------------------ páginas */

const GRADE_PAG = 'md:grid-cols-[minmax(0,1.6fr)_90px_90px_80px_110px_90px_136px]';

function PaginasMaisAbertas({ p, aoMudar }: { p: PaginaDeUso; aoMudar: () => void }) {
  const [fora, setFora] = useState(false);
  const [gravando, setGravando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const contadas = p.screens.filter((s) => !s.ignored);
  const naoContadas = p.screens.filter((s) => s.ignored);
  const lista = fora ? naoContadas : contadas;
  const pag = usePaginas('uso-telas', lista, String(fora));
  if (!p.screens.length) return <Vazio titulo="Nenhuma tela aberta no período.">As telas começam a ser contadas a partir da publicação desta versão do app.</Vazio>;

  async function marcar(tela: string, ignorar: boolean) {
    setGravando(tela);
    setErro(null);
    try {
      await contarPagina(tela, ignorar);
      aoMudar();
    } catch (e) {
      setErro(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível gravar.');
    }
    setGravando(null);
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Quais páginas mostrar" className="flex gap-2">
          {[
            { v: false, nome: 'Contabilizadas', n: contadas.length },
            { v: true, nome: 'Não contabilizadas', n: naoContadas.length },
          ].map((x) => (
            <button
              key={x.nome}
              type="button"
              aria-pressed={fora === x.v}
              onClick={() => setFora(x.v)}
              className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${fora === x.v ? 'border-tramo-400 bg-ink-800 text-paper-50' : 'border-ink-700 text-paper-300 hover:border-ink-600 hover:text-paper-50'}`}
            >
              {x.nome} <span className="num ml-1 text-paper-500">{x.n}</span>
            </button>
          ))}
        </div>
        <p className="text-sm text-paper-500">
          {fora ? 'Estas saem das listas de páginas. Os acessos e os dias de uso do escritório continuam contando.' : 'Use Não contar nas páginas que não interessam à análise.'}
        </p>
      </div>
      {erro && (
        <p role="alert" className="mb-2 text-sm text-bad">
          {erro}
        </p>
      )}
      {!lista.length ? (
        <Vazio titulo={fora ? 'Todas as páginas são contabilizadas.' : 'Nenhuma página contabilizada no período.'}>{fora ? 'As que você marcar com Não contar aparecem aqui.' : 'Abra Não contabilizadas para voltar a contar alguma.'}</Vazio>
      ) : (
      <Lista grade={GRADE_PAG} colunas={['Página', 'Aberturas', 'Escritórios', 'Em teste', 'Não converteu', 'Assinantes', '']}>
        {pag.visiveis.map((s) => (
          <li key={s.screen} className={`${linha} md:!py-1.5 ${GRADE_PAG}`}>
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 md:flex-nowrap" title={s.screen}>
              <span className="shrink-0 font-medium text-paper-50">{nomeDaTela(s.screen)}</span>
              {nomeDaTela(s.screen) !== s.screen && <span className="num min-w-0 truncate text-[12px] text-paper-500">{s.screen}</span>}
            </span>
            <Cel rotulo="Aberturas" className="num !text-paper-100">{numero(s.views)}</Cel>
            <Cel rotulo="Escritórios" className="num">{numero(s.offices)}</Cel>
            <Cel rotulo="Em teste" className="num">{numero(s.trial)}</Cel>
            <Cel rotulo="Não converteu" className="num">{numero(s.not_converted)}</Cel>
            <Cel rotulo="Assinantes" className="num">{numero(s.subscriber)}</Cel>
            <span className="md:text-right">
              <button
                type="button"
                onClick={() => void marcar(s.screen, !s.ignored)}
                disabled={gravando !== null}
                aria-label={`${s.ignored ? 'Contar de novo' : 'Não contar'} a página ${nomeDaTela(s.screen)}`}
                className="botao-discreto whitespace-nowrap !px-2.5 !py-0.5 !text-sm"
              >
                {s.ignored ? <RotateCcw aria-hidden className="h-3.5 w-3.5" /> : <EyeOff aria-hidden className="h-3.5 w-3.5" />}
                {gravando === s.screen ? 'Gravando…' : s.ignored ? 'Contar de novo' : 'Não contar'}
              </button>
            </span>
          </li>
        ))}
      </Lista>
      )}
      <Paginador p={pag} />
    </>
  );
}

/* ------------------------------------------------------------------ página */

export default function Uso() {
  useTitulo('Uso do sistema');
  const [periodo, setPeriodo] = useState(30);
  const { data: p, error, recarregar } = useAsync((s) => getUso(periodo, s), `uso:${periodo}`);
  const [falar, setFalar] = useState<string | null>(null);
  const [prazos, setPrazos] = useState(false);
  const { atualizando, erro, atualizar } = useUsoAtual(p?.settings, recarregar);
  const [aba, setAba] = useAbas(['visao', 'teste', 'nao-converteu', 'assinantes', 'cancelados', 'contatos', 'novidades', 'paginas']);

  const todos = p?.offices ?? [];
  const teste = todos.filter((e) => e.phase === 'trial').sort((a, b) => a.days_left - b.days_left);
  const nao = todos
    .filter((e) => e.phase === 'not_converted')
    .sort((a, b) => ORDEM_DE_PAROU.indexOf(a.stopped_at) - ORDEM_DE_PAROU.indexOf(b.stopped_at) || a.days_since_end - b.days_since_end);
  const assinantes = todos.filter((e) => e.phase === 'subscriber').sort((a, b) => PESO[a.health] - PESO[b.health] || b.monthly_cents - a.monthly_cents);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight">Uso do sistema</h1>
          <p className="mt-1 text-paper-300">
            Testes, não convertidos e assinantes.
            {p && <span className="text-paper-500"> {atualizando ? 'Buscando os dados de agora…' : p.settings.synced_at ? `Dados de ${dataHora(p.settings.synced_at)}.` : ''}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Período" value={periodo} onChange={(e) => setPeriodo(Number(e.target.value))} className="campo !w-auto !py-2">
            {PERIODOS.map((d) => (
              <option key={d} value={d}>
                Últimos {d} dias
              </option>
            ))}
          </select>
          <ComoLer inicial={aba} />
          <button type="button" onClick={() => setPrazos(true)} disabled={!p} className="botao-discreto !py-2">
            <SlidersHorizontal aria-hidden className="h-4 w-4" /> Prazos
          </button>
          <button type="button" onClick={atualizar} disabled={atualizando} className="botao-discreto !py-2">
            <RefreshCw aria-hidden className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} /> {atualizando ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </div>
      {(erro || p?.settings.sync_error) && (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-warn">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {erro ?? `Os números podem estar atrasados: ${p?.settings.sync_error}`}
        </p>
      )}

      {error && !p ? (
        <div className="mt-5">
          <ErroTela erro={error} aoTentar={recarregar} />
        </div>
      ) : !p ? (
        <Esqueleto className="mt-5 h-72" />
      ) : (
        <>
          <Abas
            rotulo="Grupos"
            className="mt-3"
            atual={aba}
            aoEscolher={setAba}
            itens={[
              { id: 'visao', nome: 'Visão geral', alerta: p.today.length },
              { id: 'teste', nome: `Em teste (${teste.length})` },
              { id: 'nao-converteu', nome: `Não converteu (${nao.length})` },
              { id: 'assinantes', nome: `Assinantes (${assinantes.length})`, alerta: p.overview.risk },
              { id: 'cancelados', nome: `Cancelamentos (${p.cancellations.length})` },
              { id: 'contatos', nome: `Contatos (${p.contacts.length})` },
              { id: 'novidades', nome: `Novidades (${todos.filter(recebeNovidades).length})` },
              { id: 'paginas', nome: 'Páginas' },
            ]}
          />
          <Aba ativa={aba === 'visao'} className="mt-3">
            <VisaoGeral p={p} aoFalar={setFalar} />
          </Aba>
          <Aba ativa={aba === 'teste'} className="mt-3">
            <EmTeste lista={teste} aoFalar={setFalar} />
          </Aba>
          <Aba ativa={aba === 'nao-converteu'} className="mt-3">
            <NaoConverteu lista={nao} aoFalar={setFalar} />
          </Aba>
          <Aba ativa={aba === 'assinantes'} className="mt-3">
            <Assinantes p={p} lista={assinantes} aoFalar={setFalar} />
          </Aba>
          <Aba ativa={aba === 'cancelados'} className="mt-3">
            <Cancelados p={p} aoFalar={setFalar} />
          </Aba>
          <Aba ativa={aba === 'contatos'} className="mt-3">
            <ListaDeContatos lista={p.contacts} aoMudar={recarregar} />
            <Link to="/comunicacoes" className="mt-3 inline-flex items-center gap-2 text-sm text-tramo-300 underline-offset-4 hover:underline">
              <MessagesSquare aria-hidden className="h-4 w-4" /> Ver todas as comunicações, com os e-mails do sistema e mais filtros
            </Link>
          </Aba>
          <Aba ativa={aba === 'novidades'} className="mt-3">
            <Novidades escritorios={todos} aoMudar={recarregar} />
          </Aba>
          <Aba ativa={aba === 'paginas'} className="mt-3">
            <PaginasMaisAbertas p={p} aoMudar={recarregar} />
          </Aba>
          <DialogoDePrazos aberto={prazos} atual={p.settings} aoFechar={() => setPrazos(false)} aoGravar={recarregar} />
        </>
      )}
      <Falar id={falar} aoFechar={() => setFalar(null)} aoMudar={recarregar} />
    </div>
  );
}
