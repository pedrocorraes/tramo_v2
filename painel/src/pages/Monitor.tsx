import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Ban, BellOff, CircleAlert, CircleCheck, CircleHelp, RefreshCw, Send, TriangleAlert, type LucideIcon } from 'lucide-react';
import {
  ackMonitorAlert,
  ApiError,
  getMonitor,
  liberarEndereco,
  putMonitorSettings,
  runMonitor,
  testMonitorEmail,
  type AlertaDoMonitor,
  type AreaDoMonitor,
  type EnderecoBloqueado,
  type Gravidade,
  type ItemConferido,
  type PaginaDoMonitor,
  type RegrasDoMonitor,
} from '../lib/api';
import { dataHora } from '../lib/format';
import { prepararMedidor } from '../lib/medidor';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Aba, Abas, useAbas } from '../components/Abas';
import { Desempenho } from '../components/Desempenho';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { Interruptor } from '../components/Interruptor';
import { Paginador, usePaginas } from '../components/Paginas';
import { RedisMedido } from '../components/RedisMedido';

const AREAS: { id: AreaDoMonitor; nome: string }[] = [
  { id: 'services', nome: 'Programas' },
  { id: 'server', nome: 'Servidor' },
  { id: 'access', nome: 'Acesso e segurança' },
  { id: 'billing', nome: 'Cobrança e e-mails' },
];

const SITUACAO: Record<ItemConferido['status'], { nome: string; cor: string; icone: LucideIcon }> = {
  ok: { nome: 'Em ordem', cor: 'text-ok', icone: CircleCheck },
  warning: { nome: 'Atenção', cor: 'text-warn', icone: TriangleAlert },
  critical: { nome: 'Crítico', cor: 'text-bad', icone: CircleAlert },
  unknown: { nome: 'Não conferido', cor: 'text-paper-500', icone: CircleHelp },
};

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId && e.status >= 500 ? `${base} (código ${e.requestId})` : base;
};

/** A gravidade em ícone, cor e palavra. */
function Selo({ s }: { s: ItemConferido['status'] }) {
  const { nome, cor, icone: Icone } = SITUACAO[s];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-sm font-medium ${cor}`}>
      <Icone aria-hidden className="h-4 w-4" />
      {nome}
    </span>
  );
}

/* ------------------------------------------------------------------ situação */

function AlertaAberto({ a, aoMudar }: { a: AlertaDoMonitor; aoMudar: (n: PaginaDoMonitor) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function ciente() {
    setEnviando(true);
    setErro(null);
    try {
      aoMudar(await ackMonitorAlert(a.id));
    } catch (e) {
      setErro(mensagem(e, 'Não foi possível marcar o alerta.'));
      setEnviando(false);
    }
  }

  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-72">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Selo s={a.severity} />
          <span className="font-medium text-paper-50">{a.title}</span>
        </p>
        <p className="mt-1 text-paper-300">{a.detail}</p>
        <p className="mt-1 text-sm text-paper-500">
          Desde {dataHora(a.opened_at)}
          {a.notified_at ? ` · avisado por e-mail em ${dataHora(a.notified_at)}` : ' · ainda sem aviso por e-mail'}
          {a.ack_at && ` · ciente: ${a.ack_by}, ${dataHora(a.ack_at)}`}
        </p>
        {erro && (
          <p role="alert" className="mt-1 text-sm text-bad">
            {erro}
          </p>
        )}
      </div>
      {!a.ack_at && (
        <button type="button" onClick={() => void ciente()} disabled={enviando} title="Para de enviar lembretes. O alerta fecha sozinho quando a situação se resolver." className="botao-discreto !px-4 !py-2">
          <BellOff aria-hidden className="h-4 w-4" /> Estou ciente
        </button>
      )}
    </li>
  );
}

/** Quem insistiu em errar a senha do painel e foi bloqueado sozinho, com o botão para liberar. */
function Bloqueados({ lista, aoMudar }: { lista: EnderecoBloqueado[]; aoMudar: (n: PaginaDoMonitor) => void }) {
  const [liberando, setLiberando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const { visiveis, ...paginas } = usePaginas('monitor-bloqueados', lista, '', 5);
  if (!lista.length) return null;

  async function liberar(ip: string) {
    setLiberando(ip);
    setErro(null);
    try {
      aoMudar(await liberarEndereco(ip));
    } catch (e) {
      setErro(mensagem(e, 'Não foi possível liberar o endereço.'));
    }
    setLiberando(null);
  }

  return (
    <section className="cartao mb-3 px-4 py-3">
      <h2 className="rotulo">Endereços bloqueados ({lista.length})</h2>
      <ul className="mt-2 space-y-2">
        {visiveis.map((b) => (
          <li key={b.ip} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="min-w-0 flex-1 basis-72 text-sm text-paper-300">
              <Ban aria-hidden className="mr-2 inline h-4 w-4 text-warn" />
              <span className="num break-all text-paper-50">{b.ip}</span> não entra no painel até {dataHora(b.until_at)}. Foram {b.attempts} tentativas recusadas em uma hora
              {b.hits > 0 && ` e mais ${b.hits} depois do bloqueio`}.
            </p>
            <button type="button" onClick={() => void liberar(b.ip)} disabled={liberando !== null} aria-label={`Liberar ${b.ip}`} className="botao-discreto !px-3 !py-1.5 !text-sm">
              {liberando === b.ip ? 'Liberando…' : 'Liberar'}
            </button>
          </li>
        ))}
      </ul>
      <Paginador p={paginas} />
      {erro && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {erro}
        </p>
      )}
    </section>
  );
}

/** O número que vale mostrar ao lado do nome quando está tudo em ordem. */
function medida(c: ItemConferido): string {
  if (c.key === 'server.disk' || c.key === 'server.memory') return c.value;
  return c.key === 'server.certificate' ? `${c.value} dias` : '';
}

/** Uma área: por extenso o que foge do normal; o que está em ordem, só o nome. O que já tem alerta aberto está acima. */
function Area({ nome, itens }: { nome: string; itens: ItemConferido[] }) {
  if (!itens.length) return null;
  const emOrdem = itens.filter((c) => c.status === 'ok');
  return (
    <section className="cartao px-4 py-3">
      <h2 className="rotulo">{nome}</h2>
      <ul className="mt-2 space-y-1.5 text-sm">
        {itens
          .filter((c) => c.status !== 'ok')
          .map((c) => {
            const { cor, icone: Icone, nome: situacao } = SITUACAO[c.status];
            return (
              <li key={c.key} className="flex items-start gap-2">
                <Icone aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${cor}`} />
                <p className="min-w-0">
                  <span className="sr-only">{situacao}: </span>
                  <span className="font-medium text-paper-100">{c.title}.</span> <span className={cor}>{c.message}</span>
                </p>
              </li>
            );
          })}
      </ul>
      {emOrdem.length > 0 && (
        <ul aria-label={`${nome}: em ordem`} className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {emOrdem.map((c) => (
            <li key={c.key} title={c.message} className="flex items-center gap-1.5 text-paper-300">
              <CircleCheck aria-hidden className="h-4 w-4 shrink-0 text-ok" />
              {c.title}
              {medida(c) && <span className="num text-paper-500">{medida(c)}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Situacao({ p, aoMudar }: { p: PaginaDoMonitor; aoMudar: (n: PaginaDoMonitor) => void }) {
  return (
    <>
      {p.open.length > 0 ? (
        <section aria-label="Alertas abertos" className="cartao mb-3">
          <ul className="divide-y divide-ink-700">
            {p.open.map((a) => (
              <AlertaAberto key={a.id} a={a} aoMudar={aoMudar} />
            ))}
          </ul>
        </section>
      ) : (
        <p role="status" className="cartao mb-3 flex items-center gap-3 px-4 py-3 text-paper-100">
          <CircleCheck aria-hidden className="h-5 w-5 shrink-0 text-ok" />
          Nenhum alerta aberto.
        </p>
      )}
      <Bloqueados lista={p.blocks} aoMudar={aoMudar} />
      <div className="grid gap-3 lg:grid-cols-2">
        {AREAS.map((area) => (
          <Area key={area.id} nome={area.nome} itens={p.checks.filter((c) => c.area === area.id && !p.open.some((a) => a.key === c.key))} />
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ histórico */

function Historico({ itens }: { itens: AlertaDoMonitor[] }) {
  const { visiveis, ...paginas } = usePaginas('monitor-historico', itens);
  if (!itens.length) return <Vazio titulo="Nada no histórico ainda">Aqui ficam os alertas que já se resolveram e as ações sensíveis feitas no painel, por 180 dias.</Vazio>;
  return (
    <>
      <ul className="cartao divide-y divide-ink-700">
        {visiveis.map((a) => (
          <li key={a.id} className="px-4 py-2.5">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Selo s={a.severity} />
              <span className="font-medium text-paper-50">{a.title}</span>
              <span className="num text-sm text-paper-500">
                {dataHora(a.opened_at)}
                {!a.event && a.closed_at && ` até ${dataHora(a.closed_at)}`}
              </span>
            </p>
            <p className="mt-0.5 text-sm text-paper-300">{a.detail}</p>
          </li>
        ))}
      </ul>
      <Paginador p={paginas} />
    </>
  );
}

/* ------------------------------------------------------------------ configuração */

function Campo({ rotulo, ajuda, ...extra }: { rotulo: string; ajuda: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="rotulo block">{rotulo}</span>
      <input className="campo mt-2 w-full" autoComplete="off" {...extra} />
      <span className="mt-1 block text-sm text-paper-500">{ajuda}</span>
    </label>
  );
}

function Configuracao({ p, aoMudar }: { p: PaginaDoMonitor; aoMudar: (n: PaginaDoMonitor) => void }) {
  const s = p.settings;
  const [regras, setRegras] = useState<RegrasDoMonitor>({
    enabled: s.enabled,
    alert_email: s.alert_email,
    min_severity: s.min_severity,
    repeat_hours: s.repeat_hours,
    notify_actions: s.notify_actions,
    disk_percent: s.disk_percent,
    cert_days: s.cert_days,
    login_failures: s.login_failures,
    login_block: s.login_block,
    login_block_after: s.login_block_after,
    login_block_hours: s.login_block_hours,
  });
  const [enviando, setEnviando] = useState<'gravar' | 'testar' | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const mudar = (parte: Partial<RegrasDoMonitor>) => {
    setAviso(null);
    setRegras((r) => ({ ...r, ...parte }));
  };
  const numero = (k: 'repeat_hours' | 'disk_percent' | 'cert_days' | 'login_failures' | 'login_block_after' | 'login_block_hours', min: number, max: number) => ({
    type: 'number' as const,
    min,
    max,
    required: true,
    value: regras[k] || '',
    onChange: (e: { target: { value: string } }) => mudar({ [k]: Number(e.target.value) }),
  });

  async function gravar(e: FormEvent) {
    e.preventDefault();
    setEnviando('gravar');
    setAviso(null);
    try {
      aoMudar(await putMonitorSettings({ ...regras, alert_email: regras.alert_email.trim() }));
      setAviso({ ok: true, texto: 'Configuração gravada.' });
    } catch (err) {
      setAviso({ ok: false, texto: mensagem(err, 'Não foi possível gravar.') });
    }
    setEnviando(null);
  }

  async function testar() {
    setEnviando('testar');
    setAviso(null);
    try {
      await testMonitorEmail();
      setAviso({ ok: true, texto: p.email_real ? `E-mail de teste enviado para ${s.alert_email}.` : 'Teste simulado: neste ambiente nenhum e-mail sai de verdade.' });
    } catch (err) {
      setAviso({ ok: false, texto: mensagem(err, 'O e-mail de teste não foi enviado.') });
    }
    setEnviando(null);
  }

  return (
    <form onSubmit={(e) => void gravar(e)} className="space-y-3">
      <fieldset className="cartao px-4 py-4">
        <legend className="sr-only">Avisos por e-mail</legend>
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Interruptor marcado={regras.enabled} aoMudar={(v) => mudar({ enabled: v })} apoio="Desligado, os alertas aparecem só nesta tela.">
            Enviar os alertas por e-mail
          </Interruptor>
          <div className="lg:col-span-2">
            <Interruptor marcado={regras.notify_actions} aoMudar={(v) => mudar({ notify_actions: v })} apoio="Usuário criado, senha redefinida, confirmação em duas etapas desligada, credencial exibida ou alterada, destino de backup trocado.">
              Avisar sobre ações sensíveis no painel
            </Interruptor>
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Campo rotulo="E-mail de aviso" type="email" value={regras.alert_email} onChange={(e) => mudar({ alert_email: e.target.value })} ajuda="Use um endereço que alguém lê todos os dias." />
          <label className="block">
            <span className="rotulo block">Quais alertas</span>
            <select value={regras.min_severity} onChange={(e) => mudar({ min_severity: e.target.value as Gravidade })} className="campo mt-2 w-full">
              <option value="warning">Todos</option>
              <option value="critical">Só os críticos</option>
            </select>
          </label>
          <Campo rotulo="Lembrar a cada (horas)" {...numero('repeat_hours', 1, 168)} ajuda="Enquanto um alerta crítico continuar aberto." />
        </div>
      </fieldset>
      <div className="cartao space-y-3 px-4 py-3">
        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="sr-only">Limites</legend>
          <Campo rotulo="Disco em uso (%)" {...numero('disk_percent', p.environment === 'prd' ? 50 : 1, 95)} ajuda={p.environment === 'prd' ? 'Com 10 pontos a mais, o alerta passa a crítico.' : 'Para testar, use um valor abaixo do uso atual.'} />
          <Campo rotulo="Certificado (dias)" {...numero('cert_days', 3, 60)} ajuda="Avisar quando faltar este prazo para vencer." />
          <Campo rotulo="Senhas erradas" {...numero('login_failures', 5, 500)} ajuda="No painel, em 15 minutos. No Tramo, o triplo." />
        </fieldset>
        <fieldset className="grid items-start gap-4 sm:grid-cols-3">
          <legend className="sr-only">Bloqueio automático</legend>
          <Interruptor marcado={regras.login_block} aoMudar={(v) => mudar({ login_block: v })} apoio="Um endereço de onde alguém entrou nos últimos 30 dias nunca é bloqueado.">
            Bloquear quem insiste na senha errada
          </Interruptor>
          <Campo rotulo="Bloquear depois de (erros)" {...numero('login_block_after', 5, 500)} ajuda="Do mesmo endereço, em uma hora." />
          <Campo rotulo="Bloquear por (horas)" {...numero('login_block_hours', 1, 720)} ajuda="Para liberar antes, vá em Situação." />
        </fieldset>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={enviando !== null} className="botao-primario">
          {enviando === 'gravar' ? 'Gravando…' : 'Gravar'}
        </button>
        <button type="button" onClick={() => void testar()} disabled={enviando !== null || !s.alert_email || s.alert_email !== regras.alert_email.trim()} title={s.alert_email === regras.alert_email.trim() ? undefined : 'Grave o e-mail antes de testar'} className="botao-discreto">
          <Send aria-hidden className="h-4 w-4" /> {enviando === 'testar' ? 'Enviando…' : 'Enviar um e-mail de teste'}
        </button>
        {aviso && (
          <p role={aviso.ok ? 'status' : 'alert'} className={`text-sm ${aviso.ok ? 'text-ok' : 'text-bad'}`}>
            {aviso.texto}
          </p>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ página */

/** Por que um alerta pode não chegar por e-mail. */
function semAviso(p: PaginaDoMonitor): string | null {
  const s = p.settings;
  if (!s.enabled) return 'Os avisos por e-mail estão desligados: um problema só aparece nesta tela.';
  if (!s.alert_email) return 'Informe o e-mail de aviso em Configuração. Sem ele, um problema só aparece nesta tela.';
  if (s.last_error) return `O último alerta não foi enviado: ${s.last_error}`;
  if (!p.email_real) return 'O envio de e-mail não está configurado neste ambiente: os alertas não chegam. Confira em Integrações, E-mail.';
  return null;
}

export default function Monitor() {
  useTitulo('Monitor e alertas');
  const { data, error, recarregar } = useAsync(getMonitor, 'monitor');
  const [novo, setNovo] = useState<PaginaDoMonitor | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useAbas(['situacao', 'desempenho', 'redis', 'historico', 'configuracao']);
  useEffect(prepararMedidor, []);
  const medindo = aba === 'desempenho' || aba === 'redis';
  const p = novo ?? data;
  const falta = p ? semAviso(p) : null;

  async function conferir() {
    setConferindo(true);
    setErro(null);
    try {
      setNovo(await runMonitor());
    } catch (e) {
      setErro(mensagem(e, 'Não foi possível conferir agora.'));
    }
    setConferindo(false);
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight">Monitor e alertas</h1>
          <p className="mt-1 text-paper-300">
            A saúde e a segurança do ambiente, conferidas o tempo todo.
            {p && (
              <span className="text-paper-500">
                {' '}
                Servidor: {p.settings.last_report_at ? dataHora(p.settings.last_report_at) : 'nenhuma leitura ainda'}. Painel: {p.settings.last_run_at ? dataHora(p.settings.last_run_at) : 'nenhuma leitura ainda'}.
              </span>
            )}
          </p>
        </div>
        <button type="button" onClick={() => void conferir()} disabled={conferindo || !p} className={`botao-discreto ${medindo ? 'invisible' : ''}`}>
          <RefreshCw aria-hidden className={`h-4 w-4 ${conferindo ? 'animate-spin' : ''}`} /> {conferindo ? 'Conferindo…' : 'Conferir agora'}
        </button>
      </div>
      {erro && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {erro}
        </p>
      )}

      <Abas
        rotulo="Assuntos"
        className="mt-3"
        atual={aba}
        aoEscolher={setAba}
        itens={[
          { id: 'situacao', nome: 'Situação', alerta: p?.open.length },
          { id: 'desempenho', nome: 'Desempenho' },
          { id: 'redis', nome: 'Redis' },
          { id: 'historico', nome: 'Histórico' },
          { id: 'configuracao', nome: 'Configuração', alerta: falta ? 1 : 0 },
        ]}
      />
      {/* fora do que depende da API do painel: se ela parar, estas duas continuam */}
      <Aba ativa={aba === 'desempenho'} className="mt-3">
        <Desempenho ativo={aba === 'desempenho'} />
      </Aba>
      <Aba ativa={aba === 'redis'} className="mt-3">
        <RedisMedido ativo={aba === 'redis'} />
      </Aba>

      <div hidden={medindo}>
        {error && !p ? (
          <div className="mt-3">
            <ErroTela erro={error} aoTentar={recarregar} />
          </div>
        ) : !p ? (
          <Esqueleto className="mt-3 h-72" />
        ) : (
          <>
            {falta && (
              <p className="mt-3 flex items-start gap-2 text-sm text-warn">
                <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                {falta}
              </p>
            )}
            <Aba ativa={aba === 'situacao'} className="mt-3">
              <Situacao p={p} aoMudar={setNovo} />
            </Aba>
            <Aba ativa={aba === 'historico'} className="mt-3">
              <Historico itens={p.history} />
            </Aba>
            <Aba ativa={aba === 'configuracao'} className="mt-3">
              <Configuracao p={p} aoMudar={setNovo} />
            </Aba>
          </>
        )}
      </div>
    </div>
  );
}
