import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getUsoDoEscritorio, type DetalheDeUso } from '../lib/api';
import { data as dia, numero } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { ASSINATURA, duracao, FASE, haQuanto, INTERESSE, MOTIVO_DE_SAUDE, nomeDaPasta, nomeDaTela, PAROU, plural, SAUDE, situacaoDoEspaco, tamanho, ultimosDias, diasSemExpediente } from '../lib/uso';
import { Aba, Abas, useAbas } from '../components/Abas';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto } from '../components/Estados';
import { ComoLer } from '../components/ComoLer';
import { BotaoFalar, Falar, Historico } from '../components/Falar';
import { Barra, ColunasPorDia } from '../components/Grafico';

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

function Dados({ d }: { d: DetalheDeUso }) {
  const e = d.office;
  const pastas = Object.entries(e.storage ?? {}).sort((a, b) => b[1] - a[1]);
  const espaco = situacaoDoEspaco(e.storage_bytes, e.storage_limit_bytes, 5);
  const maior = Math.max(1, ...pastas.map(([, b]) => b));
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <section className="cartao px-4 py-4">
        <h2 className="rotulo">Dados guardados</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <Fato nome="Projetos">{numero(e.projects)}</Fato>
          <Fato nome="Clientes">{numero(e.clients)}</Fato>
          <Fato nome="Tarefas">{numero(e.tasks)}</Fato>
          <Fato nome="Lançamentos">{numero(e.transactions)}</Fato>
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
  );
}

export default function Escritorio() {
  const { id = '' } = useParams();
  const { data, error, recarregar } = useAsync((s) => getUsoDoEscritorio(id, s), `escritorio:${id}`);
  const [falar, setFalar] = useState<string | null>(null);
  const [aba, setAba] = useAbas(['uso', 'dados', 'contatos']);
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
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ComoLer tela="ficha" inicial={aba} />
          <BotaoFalar nome={e.name} bloqueado={e.no_contact} aoAbrir={() => setFalar(e.office_id)} />
        </div>
      </div>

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
          { id: 'dados', nome: 'Dados e espaço' },
          { id: 'contatos', nome: `Contatos (${d.contacts.length})` },
        ]}
      />
      <Aba ativa={aba === 'uso'} className="mt-3">
        <UsoNoTempo d={d} />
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
