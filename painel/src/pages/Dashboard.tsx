// A primeira tela: o que pede atenção agora, em um lugar só, e os números de cada assunto. Cada parte é buscada sozinha:
// se uma falhar, as outras aparecem. Cada alerta leva à tela onde se resolve.

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CircleAlert, CircleCheck, CircleDashed, RefreshCw, TriangleAlert, type LucideIcon } from 'lucide-react';
import { getBackup, getDashboard, type DadosDoDashboard, type PaginaDoBackup } from '../lib/api';
import { carregarAssistente, conferir, PASSOS_DO_ASSISTENTE, type Conferencia, type PassoId } from '../lib/assistente';
import { avisos, TIPOS } from '../lib/backup';
import { dataHora, numero, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { useUsoAtual } from '../lib/useUsoAtual';
import { diasSemExpediente, haQuanto, plural } from '../lib/uso';
import { Esqueleto } from '../components/Estados';
import { ColunasPorDia } from '../components/Grafico';
import { Paginador, usePaginas } from '../components/Paginas';

type Nivel = 'critico' | 'atencao' | 'lembrete';
interface Alerta {
  nivel: Nivel;
  area: string;
  texto: string;
  detalhe?: string;
  para: string;
}

const NIVEL: Record<Nivel, { nome: string; cor: string; icone: LucideIcon }> = {
  critico: { nome: 'Crítico', cor: 'text-bad', icone: CircleAlert },
  atencao: { nome: 'Atenção', cor: 'text-warn', icone: TriangleAlert },
  lembrete: { nome: 'Lembrete', cor: 'text-tramo-300', icone: Bell },
};
const ORDEM: Nivel[] = ['critico', 'atencao', 'lembrete'];

/** Onde se resolve cada alerta do monitor; os outros abrem o próprio monitor. */
const TELA_DO_ALERTA: Record<string, string> = {
  'panel.backup': '/armazenamento#backup',
  'panel.emails': '/comunicacoes?situacao=failed',
  'panel.licenses': '/pendencias-financeiras',
};

function alertasDoDashboard(d: DadosDoDashboard | null, b: PaginaDoBackup | null, faltam: number): Alerta[] {
  const l: Alerta[] = [];
  const junta = (n: number, nivel: Nivel, area: string, um: string, varios: string, para: string, detalhe?: string) => {
    if (n > 0) l.push({ nivel, area, texto: plural(n, um, varios), para, detalhe });
  };
  for (const a of d?.monitor?.open ?? []) {
    // a falha de backup já aparece, com mais detalhe, nos avisos do próprio backup
    if (b && a.key === 'panel.backup') continue;
    l.push({
      nivel: a.severity === 'critical' ? 'critico' : 'atencao',
      area: 'Monitor',
      texto: `${a.title}: ${a.detail}`,
      detalhe: a.acknowledged ? 'alguém já está ciente' : undefined,
      para: TELA_DO_ALERTA[a.key] ?? '/monitor',
    });
  }
  if (b) for (const a of avisos(b)) l.push({ nivel: a.tom === 'text-bad' ? 'critico' : 'atencao', area: 'Backup', texto: a.texto, para: '/armazenamento#backup' });
  const f = d?.finance;
  if (f) {
    junta(f.exceptions, 'atencao', 'Financeiro', 'pendência financeira aberta', 'pendências financeiras abertas', '/pendencias-financeiras');
    junta(f.overdue_count, 'atencao', 'Financeiro', 'cobrança vencida', 'cobranças vencidas', '/cobrancas', reais(f.overdue_cents));
    junta(f.notes_failed, 'atencao', 'Financeiro', 'nota fiscal com erro', 'notas fiscais com erro', '/notas');
    junta(f.notes_waiting, 'lembrete', 'Financeiro', 'nota fiscal aguarda o seu comando', 'notas fiscais aguardam o seu comando', '/notas');
  }
  const t = d?.traffic;
  if (t) {
    junta(t.risk, 'atencao', 'Clientes', 'assinante em risco', 'assinantes em risco', '/uso#assinantes', `${reais(t.revenue_at_risk_cents)} por mês`);
    junta(t.storage_full, 'atencao', 'Clientes', 'escritório acima do limite de espaço', 'escritórios acima do limite de espaço', '/consumo');
    junta(t.follow_ups, 'lembrete', 'Clientes', 'contato marcado para hoje', 'contatos marcados para hoje', '/uso#visao');
    junta(t.trial_ending, 'lembrete', 'Clientes', 'teste acaba em 7 dias', 'testes acabam em 7 dias', '/uso#teste');
  }
  const c = d?.communications;
  if (c) {
    // sem o monitor, a falha de envio não teria onde aparecer
    if (!d?.monitor?.open.some((a) => a.key === 'panel.emails')) junta(c.failed, 'atencao', 'Comunicações', 'e-mail não saiu em 7 dias', 'e-mails não saíram em 7 dias', '/comunicacoes?situacao=failed');
    junta(c.waiting, 'lembrete', 'Comunicações', 'contato aguarda resposta', 'contatos aguardam resposta', '/comunicacoes?situacao=waiting');
  }
  junta(faltam, 'atencao', 'Configuração', 'configuração pendente', 'configurações pendentes', '/assistente');
  return l.sort((x, y) => ORDEM.indexOf(x.nivel) - ORDEM.indexOf(y.nivel));
}

/** Um número do alto, que leva à tela dele. */
function Numero({ nome, valor, apoio, para }: { nome: string; valor: string; apoio: string; para: string }) {
  return (
    <Link to={para} className="cartao min-w-0 px-4 py-2.5 transition-colors hover:border-ink-600 hover:bg-ink-800">
      <span className="rotulo block truncate">{nome}</span>
      <span className="num block truncate text-[22px] leading-tight text-paper-50">{valor}</span>
      <span className="block truncate text-[13px] text-paper-500">{apoio}</span>
    </Link>
  );
}

function Quadro({ titulo, para, acao, children }: { titulo: string; para: string; acao: string; children: ReactNode }) {
  return (
    <section className="cartao min-w-0 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="rotulo">{titulo}</h2>
        <Link to={para} className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] text-tramo-300 underline-offset-4 hover:underline">
          {acao} <ArrowRight aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

const naoDeu = (oQue: string) => <p className="mt-2 text-sm text-paper-500">Não foi possível ler {oQue} agora.</p>;

function Linha({ icone: Icone, cor, nome, children }: { icone: LucideIcon; cor: string; nome: string; children: ReactNode }) {
  return (
    <li className="flex items-baseline gap-2 py-1 text-sm">
      <Icone aria-hidden className={`h-4 w-4 shrink-0 self-center ${cor}`} />
      <span className="shrink-0 text-paper-100">{nome}</span>
      <span className="ml-auto min-w-0 truncate text-right text-paper-500">{children}</span>
    </li>
  );
}

function Alertas({ lista, carregando }: { lista: Alerta[]; carregando: boolean }) {
  const pag = usePaginas('dashboard-alertas', lista, '', 6);
  const quantos = (n: Nivel) => lista.filter((a) => a.nivel === n).length;
  return (
    <section className="cartao flex min-w-0 flex-col px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="rotulo">Alertas</h2>
        <p className="flex flex-wrap gap-x-3 text-[13px] text-paper-500">
          {ORDEM.filter(quantos).map((n) => (
            <span key={n}>
              <span className="num text-paper-100">{quantos(n)}</span> {NIVEL[n].nome.toLowerCase()}
            </span>
          ))}
        </p>
      </div>
      {!lista.length ? (
        carregando ? (
          <Esqueleto className="mt-3 h-40" />
        ) : (
          <p className="mt-3 flex items-center gap-2 text-paper-100">
            <CircleCheck aria-hidden className="h-5 w-5 text-ok" /> Nada pede atenção agora.
          </p>
        )
      ) : (
        <>
          <ul className="mt-1 divide-y divide-ink-700">
            {pag.visiveis.map((a, i) => {
              const { nome, cor, icone: Icone } = NIVEL[a.nivel];
              return (
                <li key={`${a.area}:${a.texto}:${i}`}>
                  <Link to={a.para} className="group -mx-2 grid grid-cols-[88px_minmax(0,1fr)_16px] items-center gap-x-3 rounded px-2 py-1.5 hover:bg-ink-800 sm:grid-cols-[88px_minmax(0,1fr)_104px_16px]">
                    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${cor}`}>
                      <Icone aria-hidden className="h-4 w-4 shrink-0" /> {nome}
                    </span>
                    <span className="text-sm text-paper-50 sm:truncate" title={a.texto}>
                      {a.texto}
                      {a.detalhe && <span className="text-paper-500"> · {a.detalhe}</span>}
                    </span>
                    <span className="hidden truncate text-right text-[13px] text-paper-500 sm:block">{a.area}</span>
                    <ArrowRight aria-hidden className="h-4 w-4 text-ink-600 group-hover:text-tramo-400" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto">
            <Paginador p={pag} />
          </div>
        </>
      )}
    </section>
  );
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeDoMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const MARCA: Record<Conferencia['situacao'], { icone: LucideIcon; cor: string; nome: string }> = {
  falta: { icone: TriangleAlert, cor: 'text-warn', nome: 'falta' },
  teste: { icone: CircleDashed, cor: 'text-paper-500', nome: 'no simulado' },
  pronto: { icone: CircleCheck, cor: 'text-ok', nome: 'pronto' },
};

export default function Dashboard() {
  useTitulo('Dashboard');
  const geral = useAsync((s) => getDashboard(s), 'dashboard');
  const copia = useAsync((s) => getBackup(s), 'dashboard-backup');
  const config = useAsync(async (s) => conferir(await carregarAssistente(s)), 'dashboard-config');
  const d = geral.data;
  const t = d?.traffic;
  const f = d?.finance;
  const m = d?.monitor;
  const { atualizando, atualizar } = useUsoAtual(t ? { synced_at: t.synced_at } : undefined, geral.recarregar);

  // o passo do backup fica de fora: o que falta nele já está nos avisos do backup
  const passos = PASSOS_DO_ASSISTENTE.filter((p): p is { id: Exclude<PassoId, 'revisao' | 'backup'>; nome: string } => p.id !== 'revisao' && p.id !== 'backup');
  const c = config.data;
  const faltam = c ? passos.filter((p) => c[p.id].situacao === 'falta').length : 0;
  // primeiro o que falta, depois o que está só no simulado
  const pendentes = c ? passos.filter((p) => c[p.id].situacao !== 'pronto').sort((x, y) => c[x.id].situacao.localeCompare(c[y.id].situacao)) : [];
  const lista = alertasDoDashboard(d, copia.data, faltam);
  const semLer = [geral.error && 'os números gerais', copia.error && 'o backup', config.error && 'as configurações'].filter(Boolean);

  function tudoDeNovo() {
    atualizar();
    copia.recarregar();
    config.recarregar();
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight">Dashboard</h1>
          <p className="mt-1 text-paper-300">
            O que pede atenção e como o Tramo está indo.
            {t && <span className="text-paper-500"> {atualizando ? 'Buscando os dados de agora…' : t.synced_at ? `Uso de ${dataHora(t.synced_at)}.` : ''}</span>}
          </p>
        </div>
        <button type="button" onClick={tudoDeNovo} disabled={atualizando} className="botao-discreto !py-2">
          <RefreshCw aria-hidden className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} /> {atualizando ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>
      {(semLer.length > 0 || t?.sync_error) && (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-warn">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {semLer.length > 0 ? `Não foi possível ler ${semLer.join(' e ')}. O resto da tela está certo.` : `Os números de uso podem estar atrasados: ${t?.sync_error}`}
        </p>
      )}

      {!d && geral.loading ? (
        <Esqueleto className="mt-3 h-20" />
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {t && (
            <>
              <Numero nome="Acessos em 7 dias" valor={numero(t.visits_7)} apoio={`${numero(t.visits_prev_7)} nos 7 anteriores`} para="/uso" />
              <Numero nome="Escritórios ativos" valor={numero(t.active_7)} apoio={`de ${numero(t.offices)}, em 7 dias`} para="/consumo" />
              <Numero nome="Em teste" valor={numero(t.trial)} apoio={`${plural(t.new_7, 'novo', 'novos')} em 7 dias`} para="/uso#teste" />
            </>
          )}
          {f && (
            <>
              <Numero nome="Assinaturas" valor={numero(f.subscriptions)} apoio={`${reais(f.recurring_cents)} por mês`} para="/assinaturas" />
              <Numero nome="A receber" valor={reais(f.open_cents)} apoio={plural(f.open_count, 'cobrança aberta', 'cobranças abertas')} para="/cobrancas" />
            </>
          )}
          {d?.communications && (
            <Numero nome="Contatos em 30 dias" valor={numero(d.communications.contacts)} apoio={`${plural(d.communications.replied, 'respondeu', 'responderam')}`} para="/comunicacoes" />
          )}
        </div>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Alertas lista={lista} carregando={geral.loading || copia.loading || config.loading} />
        <div className="grid min-w-0 content-start gap-3">
          <section className="cartao min-w-0 px-4 py-3">
            {t ? (
              <ColunasPorDia rotulo="Acessos por dia" dias={t.days.map((x) => x.day)} valores={t.days.map((x) => x.visits)} unidade={['acesso', 'acessos']} folgas={diasSemExpediente(t.off_days)} altura="h-14" />
            ) : geral.loading ? (
              <Esqueleto className="h-32" />
            ) : (
              naoDeu('os acessos')
            )}
          </section>
          <section className="cartao min-w-0 px-4 py-3">
            {f ? (
              <ColunasPorDia rotulo="Recebido por mês" dias={f.months.map((x) => x.month)} valores={f.months.map((x) => x.received_cents)} unidade={['', '']} formato={reais} nomeDe={nomeDoMes} altura="h-14" />
            ) : geral.loading ? (
              <Esqueleto className="h-32" />
            ) : (
              naoDeu('o financeiro')
            )}
          </section>
        </div>
      </div>

      <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
        <Quadro titulo="Monitor" para="/monitor" acao="Abrir">
          {m ? (
            <ul className="mt-1">
              <Linha icone={m.open.length ? TriangleAlert : CircleCheck} cor={m.open.length ? 'text-warn' : 'text-ok'} nome="Itens em ordem">
                {numero(m.ok)} de {numero(m.checks)}
              </Linha>
              <Linha icone={CircleDashed} cor="text-paper-500" nome="Disco em uso">{m.disk ? `${m.disk}%` : 'sem leitura'}</Linha>
              <Linha icone={CircleDashed} cor="text-paper-500" nome="Memória em uso">{m.memory ? `${m.memory}%` : 'sem leitura'}</Linha>
              <Linha icone={CircleDashed} cor="text-paper-500" nome="Certificado vence em">{m.certificate_days ? plural(Number(m.certificate_days), 'dia', 'dias') : 'sem leitura'}</Linha>
            </ul>
          ) : geral.loading ? (
            <Esqueleto className="mt-2 h-24" />
          ) : (
            naoDeu('o monitor')
          )}
        </Quadro>
        <Quadro titulo="Backups" para="/armazenamento#execucoes" acao="Ver execuções">
          {copia.data ? (
            <ul className="mt-1">
              {copia.data.items.map((i) => {
                const falhou = i.last_run?.status === 'failed';
                return (
                  <Linha key={i.item} icone={!i.enabled ? CircleDashed : falhou ? CircleAlert : i.last_ok_at ? CircleCheck : CircleDashed} cor={!i.enabled ? 'text-paper-500' : falhou ? 'text-bad' : i.last_ok_at ? 'text-ok' : 'text-paper-500'} nome={TIPOS[i.item].nome}>
                    {!i.enabled ? 'desligado' : falhou ? 'a última falhou' : i.last_ok_at ? `feito ${haQuanto(i.last_ok_at)}` : 'ainda não rodou'}
                  </Linha>
                );
              })}
            </ul>
          ) : copia.loading ? (
            <Esqueleto className="mt-2 h-24" />
          ) : (
            naoDeu('o backup')
          )}
        </Quadro>
        <Quadro titulo="Configurações pendentes" para="/assistente" acao="Abrir o assistente">
          {c ? (
            !pendentes.length ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-paper-100">
                <CircleCheck aria-hidden className="h-4 w-4 text-ok" /> Tudo configurado neste servidor.
              </p>
            ) : (
              <ul className="mt-1">
                {pendentes.slice(0, pendentes.length > 4 ? 3 : 4).map((p) => {
                  const { icone: Icone, cor, nome } = MARCA[c[p.id].situacao];
                  return (
                    <li key={p.id}>
                      <Link to={`/assistente?passo=${p.id}`} title={c[p.id].frase} className="group flex items-baseline gap-2 py-1 text-sm">
                        <Icone aria-hidden className={`h-4 w-4 shrink-0 self-center ${cor}`} />
                        <span className="shrink-0 text-paper-100 underline-offset-4 group-hover:underline">{p.nome}</span>
                        <span className="ml-auto min-w-0 truncate text-right text-paper-500">{c[p.id].situacao === 'teste' ? nome : c[p.id].frase}</span>
                      </Link>
                    </li>
                  );
                })}
                {pendentes.length > 4 && (
                  <li className="py-1 text-sm text-paper-500">
                    e mais {pendentes.length - 3}: {pendentes.slice(3).map((p) => p.nome).join(', ')}
                  </li>
                )}
              </ul>
            )
          ) : config.loading ? (
            <Esqueleto className="mt-2 h-24" />
          ) : (
            naoDeu('as configurações')
          )}
        </Quadro>
      </div>
    </div>
  );
}
