import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, TriangleAlert } from 'lucide-react';
import {
  anotarContato,
  emailDeContato,
  getUsoDoEscritorio,
  listCoupons,
  marcarSemContato,
  type CanalDoContato,
  type DetalheDeUso,
  type ResultadoDoContato,
} from '../lib/api';
import { regraDoCupom } from '../lib/cupons';
import { data as dia } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { CANAL, haQuanto, modeloSugerido, primeiroNome, RESULTADO } from '../lib/uso';
import { ItemDeContato } from './Contatos';
import { Paginador, usePaginas } from './Paginas';
import { Aba, Abas, useAbas } from './Abas';
import { BotaoCopiar } from './BotaoCopiar';
import { Dialogo } from './Dialogo';
import { ErroTela, Esqueleto } from './Estados';
import { Interruptor } from './Interruptor';

const mensagem = (e: unknown, padrao: string) => (e instanceof Error ? e.message : padrao);

interface Props {
  /** O escritório com quem falar; null = fechado. */
  id: string | null;
  aoFechar: () => void;
  /** Chamado quando algo mudou (contato anotado, e-mail enviado, marca de não procurar), para a lista se atualizar. */
  aoMudar: () => void;
}

/** O atalho de contato com um escritório: e-mail pronto, anotação do que foi conversado e o histórico. */
export function Falar({ id, aoFechar, aoMudar }: Props) {
  return (
    <Dialogo aberto={id !== null} aoFechar={aoFechar} titulo="Falar com o cliente" largo>
      {id && <Conteudo key={id} id={id} aoMudar={aoMudar} />}
    </Dialogo>
  );
}

/** O botão que abre a janela, igual em todas as listas. */
export function BotaoFalar({ aoAbrir, bloqueado, nome }: { aoAbrir: () => void; bloqueado?: boolean; nome: string }) {
  return (
    <button type="button" onClick={aoAbrir} aria-label={`Falar com ${nome}`} title={bloqueado ? 'Pediu para não ser procurado' : undefined} className={`botao-discreto !px-3 !py-1.5 !text-sm ${bloqueado ? '!text-paper-500' : ''}`}>
      <MessageSquare aria-hidden className="h-4 w-4" /> Falar
    </button>
  );
}

/** O que o Titular respondeu nas caixinhas do cadastro. */
function respostaDoCadastro(e: DetalheDeUso['office']) {
  if (e.contact_consent === null) return 'Caixinhas do cadastro: não perguntadas';
  const quando = e.contact_consent_at ? ` em ${dia(e.contact_consent_at)}` : '';
  return `Permitiu e-mails${quando} · Novidades: ${e.news_stopped ? 'saiu da lista' : e.news_consent ? 'quer receber' : 'não marcou'}`;
}

function Conteudo({ id, aoMudar }: { id: string; aoMudar: () => void }) {
  const { data, error, recarregar } = useAsync((s) => getUsoDoEscritorio(id, s), `falar:${id}`);
  const [novo, setNovo] = useState<DetalheDeUso | null>(null);
  const d = novo ?? data;
  if (error && !d) return <ErroTela erro={error} aoTentar={recarregar} />;
  if (!d) return <Esqueleto className="h-64 w-full" />;
  const mudou = (n: DetalheDeUso) => {
    setNovo(n);
    aoMudar();
  };
  return <Corpo d={d} id={id} aoMudar={mudou} aoEnviar={() => getUsoDoEscritorio(id).then(mudou, () => aoMudar())} />;
}

function Corpo({ d, id, aoMudar, aoEnviar }: { d: DetalheDeUso; id: string; aoMudar: (n: DetalheDeUso) => void; aoEnviar: () => void }) {
  const e = d.office;
  const [aba, setAba] = useAbas(['email', 'anotar', 'historico'], { noEndereco: false });
  const [erro, setErro] = useState<string | null>(null);

  async function bloquear(v: boolean) {
    setErro(null);
    try {
      aoMudar(await marcarSemContato(id, v));
    } catch (err) {
      setErro(mensagem(err, 'Não foi possível gravar.'));
    }
  }

  return (
    <div className="-mt-2">
      <p className="font-medium text-paper-50">
        {primeiroNome(e.owner_name) || 'Titular'} <span className="font-normal text-paper-300">(Titular) · {e.name}</span>
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-paper-300">
        {e.owner_email && (
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="truncate">{e.owner_email}</span>
            <BotaoCopiar texto={e.owner_email} rotulo="o e-mail" />
          </span>
        )}
        {e.owner_phone && (
          <span className="inline-flex items-center gap-2">
            <span className="num">{e.owner_phone}</span>
            <BotaoCopiar texto={e.owner_phone} rotulo="o telefone" />
          </span>
        )}
      </p>
      <p className="mt-1 text-sm text-paper-500">Último contato: {haQuanto(e.last_contact_at)}</p>
      <p className="text-sm text-paper-500">{respostaDoCadastro(e)}</p>

      {e.no_contact && (
        <p className="mt-3 flex items-start gap-2 text-sm text-warn">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Este escritório pediu para não ser procurado. O envio de e-mail está desligado.
        </p>
      )}

      <Abas
        rotulo="Contato"
        className="mt-3"
        atual={aba}
        aoEscolher={setAba}
        itens={[
          { id: 'email', nome: 'E-mail' },
          { id: 'anotar', nome: 'Anotar' },
          { id: 'historico', nome: `Histórico (${d.contacts.length})` },
        ]}
      />
      <Aba ativa={aba === 'email'} className="mt-4">
        <Email d={d} id={id} aoEnviar={aoEnviar} />
      </Aba>
      <Aba ativa={aba === 'anotar'} className="mt-4">
        <Anotar id={id} aoMudar={aoMudar} aoGravar={() => setAba('historico')} />
      </Aba>
      <Aba ativa={aba === 'historico'} className="mt-4">
        <Historico d={d} aoGravar={aoMudar} porPagina={2} />
      </Aba>

      <div className="mt-4 border-t border-ink-700 pt-3 text-sm">
        <Interruptor marcado={e.no_contact} aoMudar={(v) => void bloquear(v)} apoio="Marque quando o cliente pedir. Ninguém envia e-mail a ele por aqui.">
          Não quer ser procurado
        </Interruptor>
        {erro && (
          <p role="alert" className="mt-2 text-bad">
            {erro}
          </p>
        )}
      </div>
    </div>
  );
}

const comMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Email({ d, id, aoEnviar }: { d: DetalheDeUso; id: string; aoEnviar: () => void }) {
  const sugerido = modeloSugerido(d.office);
  const [kind, setKind] = useState(() => (d.templates.some((t) => t.kind === sugerido) ? sugerido : (d.templates[0]?.kind ?? '')));
  const [cupom, setCupom] = useState('');
  const [recado, setRecado] = useState('');
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const pedeCupom = d.templates.some((t) => t.kind === kind && t.coupon);
  const falta = !kind || (pedeCupom && !cupom);

  async function enviar() {
    setEnviando(true);
    setAviso(null);
    try {
      const r = await emailDeContato(id, { kind, coupon: pedeCupom ? cupom : '', message: recado.trim(), note: nota.trim(), send: true });
      setRecado('');
      setNota('');
      setAviso({ ok: true, texto: d.email_real ? `E-mail enviado para ${r.to}.` : 'Envio simulado: neste ambiente nenhum e-mail sai de verdade. O contato ficou anotado.' });
      aoEnviar();
    } catch (err) {
      setAviso({ ok: false, texto: mensagem(err, 'O e-mail não foi enviado.') });
    }
    setEnviando(false);
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <label className="block">
          <span className="rotulo block">Modelo do e-mail</span>
          <select
            value={kind}
            onChange={(x) => {
              setKind(x.target.value);
              setAviso(null);
            }}
            className="campo mt-2 w-full"
          >
            {d.templates.map((t) => (
              <option key={t.kind} value={t.kind}>
                {comMaiuscula(t.label)}
              </option>
            ))}
          </select>
        </label>
        {pedeCupom && <EscolhaDoCupom valor={cupom} aoEscolher={setCupom} />}
        <label className="block">
          <span className="rotulo block">Seu recado (opcional)</span>
          <textarea
            value={recado}
            onChange={(x) => {
              setRecado(x.target.value);
              setAviso(null);
            }}
            maxLength={1000}
            rows={2}
            placeholder="Entra no meio do texto do modelo."
            className="campo mt-2 w-full resize-y"
          />
        </label>
        <label className="block">
          <span className="rotulo block">Observação (não vai ao cliente)</span>
          <input value={nota} onChange={(x) => setNota(x.target.value)} maxLength={1000} className="campo mt-2 w-full" />
        </label>
        <button type="button" onClick={() => void enviar()} disabled={enviando || falta || d.office.no_contact || !d.office.owner_email} className="botao-primario">
          <Send aria-hidden className="h-4 w-4" /> {enviando ? 'Enviando…' : 'Enviar e-mail'}
        </button>
        {!d.email_real && !aviso && <p className="text-sm text-warn">O envio de e-mail não está configurado neste ambiente: o envio é simulado.</p>}
        {aviso && (
          <p role={aviso.ok ? 'status' : 'alert'} className={`text-sm ${aviso.ok ? 'text-ok' : 'text-bad'}`}>
            {aviso.texto}
          </p>
        )}
      </div>
      <div className="min-w-0">
        <p className="rotulo">O que o cliente vai receber</p>
        {falta ? <p className="mt-2 text-sm text-paper-500">Escolha o cupom para ver o e-mail.</p> : <Previa id={id} kind={kind} cupom={pedeCupom ? cupom : ''} recado={recado.trim()} />}
        <p className="mt-2 text-sm text-paper-500">
          Os textos dos modelos se mudam em{' '}
          <Link to="/emails" className="text-tramo-300 underline-offset-4 hover:underline">
            E-mails
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

/** Só os cupons que valem hoje. O servidor confere de novo, inclusive se o escritório já usou o cupom. */
function EscolhaDoCupom({ valor, aoEscolher }: { valor: string; aoEscolher: (codigo: string) => void }) {
  const { data, error } = useAsync((s) => listCoupons(s), 'falar-cupons');
  const valendo = data?.filter((c) => c.state === 'active') ?? [];
  if (error) return <p className="text-sm text-bad">{mensagem(error, 'Não foi possível buscar os cupons.')}</p>;
  if (data && !valendo.length)
    return (
      <p className="text-sm text-warn">
        Nenhum cupom está valendo.{' '}
        <Link to="/cupons" className="underline underline-offset-4">
          Criar um cupom
        </Link>
      </p>
    );
  return (
    <label className="block">
      <span className="rotulo block">Cupom</span>
      <select value={valor} onChange={(x) => aoEscolher(x.target.value)} disabled={!data} className="campo mt-2 w-full">
        <option value="">{data ? 'Escolha o cupom' : 'Buscando…'}</option>
        {valendo.map((c) => (
          <option key={c.id} value={c.code}>
            {c.code} · {regraDoCupom(c)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** O e-mail pronto, montado pelo servidor. Acompanha o recado com meio segundo de folga, para não pedir a cada letra. */
function Previa({ id, kind, cupom, recado }: { id: string; kind: string; cupom: string; recado: string }) {
  const [texto, setTexto] = useState(recado);
  useEffect(() => {
    const t = setTimeout(() => setTexto(recado), 500);
    return () => clearTimeout(t);
  }, [recado]);
  const { data, error } = useAsync((s) => emailDeContato(id, { kind, coupon: cupom, message: texto, note: '', send: false }, s), `previa:${id}:${kind}:${cupom}:${texto}`);
  if (error)
    return (
      <p role="alert" className="mt-2 text-sm text-bad">
        {mensagem(error, 'Não foi possível montar a prévia.')}
      </p>
    );
  if (!data) return <Esqueleto className="mt-2 h-72 w-full" />;
  return (
    <>
      <p className="mt-2 text-sm text-paper-300">
        <span className="text-paper-500">Assunto:</span> {data.subject}
      </p>
      {/* sandbox vazio: o HTML do modelo não roda nada */}
      <iframe title="Prévia do e-mail" sandbox="" srcDoc={data.html} className="mt-2 h-72 w-full rounded-lg border border-ink-600 bg-white" />
    </>
  );
}

function Anotar({ id, aoMudar, aoGravar }: { id: string; aoMudar: (n: DetalheDeUso) => void; aoGravar: () => void }) {
  const [canal, setCanal] = useState<CanalDoContato>('phone');
  const [resultado, setResultado] = useState<ResultadoDoContato>('no_answer');
  const [quando, setQuando] = useState('');
  const [nota, setNota] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function gravar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro(null);
    try {
      aoMudar(await anotarContato(id, { channel: canal, result: resultado, next_at: quando, subject: '', note: nota.trim() }));
      setNota('');
      setQuando('');
      aoGravar();
    } catch (err) {
      setErro(mensagem(err, 'Não foi possível anotar.'));
    }
    setOcupado(false);
  }

  return (
    <form onSubmit={(e) => void gravar(e)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="rotulo block">Como foi</span>
          <select value={canal} onChange={(e) => setCanal(e.target.value as CanalDoContato)} className="campo mt-2 w-full">
            {Object.entries(CANAL).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">Resultado</span>
          <select value={resultado} onChange={(e) => setResultado(e.target.value as ResultadoDoContato)} className="campo mt-2 w-full">
            {Object.entries(RESULTADO).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">Falar de novo em</span>
          <input type="date" value={quando} onChange={(e) => setQuando(e.target.value)} className="campo mt-2 w-full" />
        </label>
      </div>
      <label className="block">
        <span className="rotulo block">Observação</span>
        <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={2} className="campo mt-2 w-full resize-y" />
      </label>
      <button type="submit" disabled={ocupado} className="botao-primario">
        {ocupado ? 'Gravando…' : 'Anotar'}
      </button>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
    </form>
  );
}

export function Historico({ d, aoGravar, porPagina }: { d: DetalheDeUso; aoGravar: (n: DetalheDeUso) => void; porPagina: number }) {
  const pag = usePaginas(`contatos-${d.office.office_id}`, d.contacts, '', porPagina);
  if (!d.contacts.length) return <p className="text-paper-500">Nenhum contato anotado.</p>;
  return (
    <>
      <ul className="space-y-3">
        {pag.visiveis.map((c) => (
          <li key={c.id} className="border-l-2 border-ink-600 pl-3">
            <ItemDeContato c={c} aoGravar={aoGravar} />
          </li>
        ))}
      </ul>
      <Paginador p={pag} />
    </>
  );
}
