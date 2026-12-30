import { useState, type FormEvent } from 'react';
import { Eye, MessageSquare, Send, TriangleAlert } from 'lucide-react';
import {
  anotarContato,
  emailDeContato,
  getUsoDoEscritorio,
  marcarSemContato,
  type CanalDoContato,
  type DetalheDeUso,
  type ResultadoDoContato,
} from '../lib/api';
import { data as dia } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { assuntoSugerido, CANAL, haQuanto, primeiroNome, RESULTADO } from '../lib/uso';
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
    <Dialogo aberto={id !== null} aoFechar={aoFechar} titulo="Falar com o cliente">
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

      <div className="mt-5 border-t border-ink-700 pt-4 text-sm">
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

function Email({ d, id, aoEnviar }: { d: DetalheDeUso; id: string; aoEnviar: () => void }) {
  const sugerido = assuntoSugerido(d.office);
  const [kind, setKind] = useState(() => (d.templates.some((t) => t.kind === sugerido) ? sugerido : (d.templates[0]?.kind ?? '')));
  const [recado, setRecado] = useState('');
  const [nota, setNota] = useState('');
  const [previa, setPrevia] = useState<{ subject: string; html: string } | null>(null);
  const [ocupado, setOcupado] = useState<'previa' | 'envio' | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function pedir(send: boolean) {
    setOcupado(send ? 'envio' : 'previa');
    setAviso(null);
    try {
      const r = await emailDeContato(id, { kind, message: recado.trim(), note: nota.trim(), send });
      if (send) {
        setPrevia(null);
        setRecado('');
        setNota('');
        setAviso({ ok: true, texto: d.email_real ? `E-mail enviado para ${r.to}.` : 'Envio simulado: neste ambiente nenhum e-mail sai de verdade. O contato ficou anotado.' });
        aoEnviar();
      } else {
        setPrevia(r);
      }
    } catch (err) {
      setAviso({ ok: false, texto: mensagem(err, send ? 'O e-mail não foi enviado.' : 'Não foi possível montar a prévia.') });
    }
    setOcupado(null);
  }

  const limpar = () => {
    setPrevia(null);
    setAviso(null);
  };

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="rotulo block">Assunto</span>
        <select
          value={kind}
          onChange={(x) => {
            setKind(x.target.value);
            limpar();
          }}
          className="campo mt-2 w-full"
        >
          {d.templates.map((t) => (
            <option key={t.kind} value={t.kind}>
              {t.label.charAt(0).toUpperCase() + t.label.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="rotulo block">Seu recado (opcional)</span>
        <textarea
          value={recado}
          onChange={(x) => {
            setRecado(x.target.value);
            limpar();
          }}
          maxLength={1000}
          rows={2}
          placeholder="Entra no meio do texto pronto."
          className="campo mt-2 w-full resize-y"
        />
      </label>
      <label className="block">
        <span className="rotulo block">Observação (só no painel, não vai ao cliente)</span>
        <input value={nota} onChange={(x) => setNota(x.target.value)} maxLength={1000} className="campo mt-2 w-full" />
      </label>
      {previa && (
        <div>
          <p className="text-sm text-paper-300">
            <span className="text-paper-500">Assunto do e-mail:</span> {previa.subject}
          </p>
          {/* sandbox vazio: o HTML do modelo não roda nada */}
          <iframe title="Prévia do e-mail" sandbox="" srcDoc={previa.html} className="mt-2 h-56 w-full rounded-lg border border-ink-600 bg-white" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void pedir(false)} disabled={ocupado !== null || !kind} className="botao-discreto">
          <Eye aria-hidden className="h-4 w-4" /> {ocupado === 'previa' ? 'Montando…' : 'Ver antes'}
        </button>
        <button type="button" onClick={() => void pedir(true)} disabled={ocupado !== null || !kind || d.office.no_contact || !d.office.owner_email} className="botao-primario">
          <Send aria-hidden className="h-4 w-4" /> {ocupado === 'envio' ? 'Enviando…' : 'Enviar e-mail'}
        </button>
      </div>
      {!d.email_real && !aviso && <p className="text-sm text-warn">O envio de e-mail não está configurado neste ambiente: o envio é simulado.</p>}
      {aviso && (
        <p role={aviso.ok ? 'status' : 'alert'} className={`text-sm ${aviso.ok ? 'text-ok' : 'text-bad'}`}>
          {aviso.texto}
        </p>
      )}
    </div>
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
  const pag = usePaginas(`contatos-${d.office.office_id}`, d.contacts, porPagina);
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
