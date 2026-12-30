// O registro dos contatos: o que foi feito, por quem, se houve resposta e as observações. O mesmo item aparece na janela
// Falar, na ficha do escritório e na aba Contatos (docs/METRICAS.md).

import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Reply } from 'lucide-react';
import { registrarResposta, type ContatoFeito, type ContatoNaLista, type DetalheDeUso, type RespostaDoContato } from '../lib/api';
import { dataHora, diaCivil } from '../lib/format';
import { CANAL, FASE, RESPOSTA, RESULTADO, situacaoDoContato, type SituacaoDoContato } from '../lib/uso';
import { Chip } from './Chip';
import { Vazio } from './Estados';
import { Paginador, usePaginas } from './Paginas';

/** Hoje no formato dos campos de data, pelo relógio do computador. */
const hoje = () => new Date().toLocaleDateString('en-CA');

function FormDeResposta({ c, aoGravar, aoFechar }: { c: ContatoFeito; aoGravar: (n: DetalheDeUso) => void; aoFechar: () => void }) {
  const [resposta, setResposta] = useState<RespostaDoContato>(c.reply || 'answered');
  const [quando, setQuando] = useState(() => c.reply_on ?? hoje());
  const [nota, setNota] = useState(c.reply_note);
  const [retorno, setRetorno] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function gravar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro(null);
    try {
      const n = await registrarResposta(c.office_id, c.id, { reply: resposta, on: quando, note: nota.trim(), next_at: retorno });
      aoFechar();
      aoGravar(n);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível gravar.');
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={(e) => void gravar(e)} className="mt-2 space-y-2 rounded-lg border border-ink-700 bg-ink-900 p-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="block">
          <span className="rotulo block">Resposta</span>
          <select value={resposta} onChange={(e) => setResposta(e.target.value as RespostaDoContato)} className="campo mt-1 w-full !py-2 !text-sm">
            {Object.entries(RESPOSTA).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">Em que dia</span>
          <input type="date" required max={hoje()} value={quando} onChange={(e) => setQuando(e.target.value)} className="campo num mt-1 w-full !py-2 !text-sm" />
        </label>
        <label className="block">
          <span className="rotulo block">Falar de novo em</span>
          <input type="date" value={retorno} onChange={(e) => setRetorno(e.target.value)} className="campo num mt-1 w-full !py-2 !text-sm" />
        </label>
      </div>
      <label className="block">
        <span className="rotulo block">Observação</span>
        <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={2} className="campo mt-1 w-full resize-y !text-sm" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={ocupado} className="botao-primario !px-4 !py-2 !text-sm">
          {ocupado ? 'Gravando…' : 'Gravar resposta'}
        </button>
        <button type="button" onClick={aoFechar} className="botao-discreto !px-4 !py-2 !text-sm">
          Cancelar
        </button>
        {erro && (
          <p role="alert" className="text-sm text-bad">
            {erro}
          </p>
        )}
      </div>
    </form>
  );
}

/** Um contato, com a situação da resposta e o botão para registrá-la. */
export function ItemDeContato({ c, aoGravar }: { c: ContatoFeito; aoGravar: (n: DetalheDeUso) => void }) {
  const [aberto, setAberto] = useState(false);
  const s = situacaoDoContato(c);
  // quando o resultado do próprio contato já foi a resposta, não há o que registrar depois
  const podeResponder = !!c.reply || ['sent', 'no_answer', 'other'].includes(c.result);
  return (
    <div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-paper-100">
        {s && <Chip tom={s.tom}>{s.texto}</Chip>}
        <span>
          {CANAL[c.channel]}
          {c.subject && ` · ${c.subject}`}
          {c.result === 'other' && ` · ${RESULTADO[c.result]}`}
        </span>
      </p>
      <p className="mt-0.5 text-[13px] text-paper-500">
        <span className="num">{dataHora(c.at)}</span> · por {c.by_name}
        {c.next_at && !c.next_done && <> · falar de novo em <span className="num">{diaCivil(c.next_at)}</span></>}
        {podeResponder && !aberto && (
          <button type="button" onClick={() => setAberto(true)} className="ml-3 inline-flex items-center gap-1.5 text-sm text-tramo-300 underline-offset-4 hover:underline">
            <Reply aria-hidden className="h-3.5 w-3.5" /> {c.reply ? 'Corrigir resposta' : 'Registrar resposta'}
          </button>
        )}
      </p>
      {(c.message || c.note) && (
        <p className="mt-0.5 flex flex-wrap gap-x-4 break-words text-sm text-paper-300">
          {c.message && <span className="min-w-0"><span className="text-paper-500">Recado enviado:</span> {c.message}</span>}
          {c.note && <span className="min-w-0"><span className="text-paper-500">Observação:</span> {c.note}</span>}
        </p>
      )}
      {c.reply && (
        <p className="mt-1 break-words border-l-2 border-ok/40 pl-2 text-[13px] text-paper-500">
          {RESPOSTA[c.reply]} em <span className="num">{c.reply_on && diaCivil(c.reply_on)}</span> · registrado por {c.reply_by_name}
          {c.reply_note && <span className="text-sm text-paper-300"> · {c.reply_note}</span>}
        </p>
      )}
      {aberto && <FormDeResposta c={c} aoGravar={aoGravar} aoFechar={() => setAberto(false)} />}
    </div>
  );
}

const FILTROS: { id: string; nome: string; entra: SituacaoDoContato[] | null }[] = [
  { id: '', nome: 'Todos', entra: null },
  { id: 'aguardando', nome: 'Aguardando resposta', entra: ['waiting'] },
  { id: 'responderam', nome: 'Responderam', entra: ['answered', 'interested', 'not_interested'] },
  { id: 'sem', nome: 'Sem resposta', entra: ['no_answer'] },
];

/** A aba Contatos: tudo o que foi feito no período, para acompanhar quem respondeu. */
export function ListaDeContatos({ lista, aoMudar }: { lista: ContatoNaLista[]; aoMudar: () => void }) {
  const [filtro, setFiltro] = useState('');
  const [quem, setQuem] = useState('');
  const deQuem = quem ? lista.filter((c) => c.by_user === quem) : lista;
  const entra = (c: ContatoNaLista, ids: SituacaoDoContato[] | null) => !ids || ids.includes(situacaoDoContato(c)?.id ?? '');
  const filtrada = deQuem.filter((c) => entra(c, FILTROS.find((f) => f.id === filtro)?.entra ?? null));
  const pag = usePaginas('uso-contatos', filtrada, 4, `${filtro}:${quem}`);
  const usuarios = [...new Map(lista.map((c) => [c.by_user, c.by_name])).entries()];
  if (!lista.length) return <Vazio titulo="Nenhum contato no período.">Use o botão Falar em qualquer lista. Cada e-mail e cada anotação aparecem aqui, com quem registrou.</Vazio>;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Situação da resposta" className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtro === f.id}
              onClick={() => setFiltro(f.id)}
              className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${filtro === f.id ? 'border-tramo-400 bg-ink-800 text-paper-50' : 'border-ink-700 text-paper-300 hover:border-ink-600 hover:text-paper-50'}`}
            >
              {f.nome} <span className="num ml-1 text-paper-500">{deQuem.filter((c) => entra(c, f.entra)).length}</span>
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm text-paper-500">
          Registrado por
          <select value={quem} onChange={(e) => setQuem(e.target.value)} className="campo !w-auto !py-1.5 !text-sm">
            <option value="">todos</option>
            {usuarios.map(([u, nome]) => (
              <option key={u} value={u}>
                {nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!filtrada.length ? (
        <Vazio titulo="Nenhum contato com esse filtro.">Escolha outra situação ou outra pessoa.</Vazio>
      ) : (
        <ul className="cartao divide-y divide-ink-700">
          {pag.visiveis.map((c) => (
            <li key={c.id} className="grid gap-x-4 gap-y-1 px-4 py-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,2.6fr)]">
              <span className="min-w-0">
                <Link to={`/escritorios/${c.office_id}`} className="block truncate font-medium text-paper-50 underline-offset-4 hover:underline">
                  {c.name || 'Sem nome'}
                </Link>
                <span className="text-[13px] text-paper-500">{FASE[c.phase].texto}</span>
              </span>
              <ItemDeContato c={c} aoGravar={aoMudar} />
            </li>
          ))}
        </ul>
      )}
      <Paginador p={pag} />
    </>
  );
}
