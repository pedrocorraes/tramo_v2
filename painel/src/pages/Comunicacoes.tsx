// Tudo o que saiu para os escritórios: o que a equipe fez e anotou, os e-mails que o sistema mandou e a resposta de cada
// contato. Os filtros ficam no endereço da página, para voltar ao mesmo ponto ou passar o link a um colega.

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, TriangleAlert } from 'lucide-react';
import { getComunicacoes, getEmailEnviado, type Comunicacao, type FiltroDeComunicacoes, type OrigemDaComunicacao, type SituacaoDoEnvio } from '../lib/api';
import { dataHora, numero } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { CANAL } from '../lib/uso';
import { Chip } from '../components/Chip';
import { ComoLer } from '../components/ComoLer';
import { ItemDeContato } from '../components/Contatos';
import { Dialogo } from '../components/Dialogo';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { Paginador } from '../components/Paginas';

const PERIODOS = [7, 30, 90, 365];

const ORIGEM: Record<OrigemDaComunicacao, string> = { contact: 'Feita pela equipe', automatic: 'E-mail do sistema', internal: 'Aviso à equipe' };
const ENVIO: Record<SituacaoDoEnvio, { texto: string; tom: 'ok' | 'aviso' | 'mudo' }> = {
  sent: { texto: 'Enviado', tom: 'ok' },
  pending: { texto: 'Na fila', tom: 'mudo' },
  failed: { texto: 'Não saiu', tom: 'aviso' },
};
/** Como se escolhe a situação: as respostas valem para os contatos da equipe; o envio, para os e-mails. */
const SITUACOES: { grupo: string; itens: [string, string][] }[] = [
  { grupo: 'Resposta do cliente', itens: [['waiting', 'Aguardando resposta'], ['replied', 'Responderam'], ['no_answer', 'Sem resposta'], ['other', 'Outro']] },
  { grupo: 'Envio do e-mail', itens: [['sent', 'Enviado'], ['pending', 'Na fila'], ['failed', 'Não saiu']] },
];

const dia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function ultimos(dias: number) {
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - dias + 1);
  return { from: dia(inicio), to: dia(new Date()) };
}

function Email({ id, aoFechar }: { id: number | null; aoFechar: () => void }) {
  return (
    <Dialogo aberto={id !== null} aoFechar={aoFechar} titulo="O e-mail enviado" largo>
      {id !== null && <TextoDoEmail id={id} />}
    </Dialogo>
  );
}

function TextoDoEmail({ id }: { id: number }) {
  const { data, error, recarregar } = useAsync((s) => getEmailEnviado(id, s), `email:${id}`);
  if (error) return <ErroTela erro={error} aoTentar={recarregar} />;
  if (!data) return <Esqueleto className="h-80 w-full" />;
  return (
    <>
      <p className="font-medium text-paper-50">{data.subject}</p>
      <p className="mt-1 text-sm text-paper-500">
        Para {data.to_email} · <span className="num">{dataHora(data.at)}</span> · {ENVIO[data.status].texto}
      </p>
      {/* sandbox vazio: o HTML do e-mail não roda nada nem sai desta moldura */}
      <iframe title="O e-mail enviado" sandbox="" srcDoc={data.html} className="mt-3 h-[52vh] w-full rounded-lg border border-ink-600 bg-white" />
    </>
  );
}

function Item({ c, aoVer, aoMudar }: { c: Comunicacao; aoVer: (id: number) => void; aoMudar: () => void }) {
  return (
    <li className="grid gap-x-4 gap-y-1 px-4 py-1.5 md:grid-cols-[minmax(0,1fr)_minmax(0,3.6fr)_100px]">
      <span className="min-w-0">
        {c.office_id ? (
          <Link to={`/escritorios/${c.office_id}`} className="block truncate font-medium text-paper-50 underline-offset-4 hover:underline">
            {c.name || 'Sem nome'}
          </Link>
        ) : (
          <span className="block truncate font-medium text-paper-50">{c.source === 'internal' ? 'Equipe do Tramo' : c.name || 'Sem escritório'}</span>
        )}
        <span className="text-[13px] text-paper-500">{ORIGEM[c.source]}</span>
      </span>
      {c.source === 'contact' ? (
        <ItemDeContato c={c} aoGravar={aoMudar} />
      ) : (
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-paper-100">
            <Chip tom={ENVIO[c.status].tom}>{ENVIO[c.status].texto}</Chip>
            <span className="min-w-0 break-words">{c.subject}</span>
          </p>
          <p className="mt-0.5 break-words text-[13px] text-paper-500">
            <span className="num">{dataHora(c.at)}</span> · para {c.to_email}
          </p>
          {c.error && <p className="mt-0.5 break-words text-sm text-warn">{c.error}</p>}
        </div>
      )}
      <span className="md:text-right">
        {c.email_id !== null && (
          <button type="button" onClick={() => aoVer(c.email_id!)} className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-tramo-300 underline-offset-4 hover:underline">
            <Eye aria-hidden className="h-4 w-4" /> Ver e-mail
          </button>
        )}
      </span>
    </li>
  );
}

export default function Comunicacoes() {
  useTitulo('Comunicações');
  const [busca, setBusca] = useSearchParams();
  const valor = (k: string) => busca.get(k) ?? '';
  const livre = busca.has('de') || busca.has('ate');
  const dias = PERIODOS.includes(Number(valor('dias'))) ? Number(valor('dias')) : 30;
  const pronto = ultimos(dias);
  const filtro: FiltroDeComunicacoes = {
    from: livre ? valor('de') || pronto.from : pronto.from,
    to: livre ? valor('ate') || pronto.to : pronto.to,
    source: valor('origem'),
    situation: valor('situacao'),
    channel: valor('canal'),
    user: valor('quem'),
    q: valor('q'),
    page: Math.max(1, Number(valor('pagina')) || 1),
  };
  const { data: p, error, loading, recarregar } = useAsync((s) => getComunicacoes(filtro, s), JSON.stringify(filtro));
  const [email, setEmail] = useState<number | null>(null);
  const [texto, setTexto] = useState(filtro.q);
  const filtrado = ['origem', 'situacao', 'canal', 'quem', 'q'].some((k) => busca.has(k));

  /** Troca filtros no endereço; qualquer um deles volta para a primeira página. */
  function mudar(novos: Record<string, string>, trocarPagina = false) {
    setBusca(
      (b) => {
        const n = new URLSearchParams(b);
        if (!trocarPagina) n.delete('pagina');
        for (const [k, v] of Object.entries(novos)) if (v) n.set(k, v);
          else n.delete(k);
        return n;
      },
      { replace: true },
    );
  }

  // a busca espera a pessoa parar de digitar
  useEffect(() => {
    if (texto.trim() === valor('q')) return;
    const t = setTimeout(() => mudar({ q: texto.trim() }), 350);
    return () => clearTimeout(t);
  });

  const s = p?.summary;
  const numeros: { nome: string; valor: number; apoio: string; filtro: Record<string, string>; cor?: string }[] = s
    ? [
        { nome: 'Feitas pela equipe', valor: s.contacts, apoio: s.offices === 1 ? 'para 1 escritório' : `para ${numero(s.offices)} escritórios`, filtro: { origem: 'contact', situacao: '' } },
        { nome: 'Responderam', valor: s.replied, apoio: `${numero(s.interested)} com interesse`, filtro: { origem: '', situacao: 'replied' } },
        { nome: 'Aguardando resposta', valor: s.waiting, apoio: `${numero(s.no_answer)} sem resposta`, filtro: { origem: '', situacao: 'waiting' } },
        { nome: 'E-mails do sistema', valor: s.automatic, apoio: s.pending === 1 ? '1 na fila' : `${numero(s.pending)} na fila`, filtro: { origem: 'automatic', situacao: '' } },
        { nome: 'Não saíram', valor: s.failed, apoio: 'e-mails com falha no envio', filtro: { origem: '', situacao: 'failed' }, cor: s.failed ? 'text-warn' : undefined },
      ]
    : [];

  const seletor = 'campo !w-auto !py-1.5 !pl-2.5 !text-sm';
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight">Comunicações</h1>
          <p className="mt-1 text-paper-300">O que foi enviado e anotado para cada escritório, e quem respondeu.</p>
        </div>
        <ComoLer tela="comunicacoes" inicial="comunicacoes" />
      </div>

      {s && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {numeros.map((n) => (
            <button key={n.nome} type="button" onClick={() => mudar({ canal: '', quem: '', ...n.filtro })} className="cartao px-4 py-2 text-left transition-colors hover:border-ink-600 hover:bg-ink-800">
              <span className="rotulo block">{n.nome}</span>
              <span className={`num block text-[22px] leading-tight ${n.cor ?? 'text-paper-50'}`}>{numero(n.valor)}</span>
              <span className="block truncate text-[13px] text-paper-500">{n.apoio}</span>
            </button>
          ))}
        </div>
      )}

      <div role="group" aria-label="Filtros" className="mt-3 flex flex-wrap items-center gap-2">
        <select
          aria-label="Período"
          value={livre ? 'datas' : String(dias)}
          onChange={(e) => (e.target.value === 'datas' ? mudar({ de: filtro.from, ate: filtro.to, dias: '' }) : mudar({ dias: e.target.value, de: '', ate: '' }))}
          className={seletor}
        >
          {PERIODOS.map((n) => (
            <option key={n} value={n}>
              Últimos {n} dias
            </option>
          ))}
          <option value="datas">Escolher as datas</option>
        </select>
        {livre && (
          <>
            <input aria-label="De" type="date" value={filtro.from} max={filtro.to} onChange={(e) => e.target.value && mudar({ de: e.target.value })} className={`${seletor} num`} />
            <input aria-label="Até" type="date" value={filtro.to} min={filtro.from} onChange={(e) => e.target.value && mudar({ ate: e.target.value })} className={`${seletor} num`} />
          </>
        )}
        <select aria-label="Origem" value={filtro.source} onChange={(e) => mudar({ origem: e.target.value })} className={seletor}>
          <option value="">Toda origem</option>
          {Object.entries(ORIGEM).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select aria-label="Situação" value={filtro.situation} onChange={(e) => mudar({ situacao: e.target.value })} className={seletor}>
          <option value="">Toda situação</option>
          {SITUACOES.map((g) => (
            <optgroup key={g.grupo} label={g.grupo}>
              {g.itens.map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select aria-label="Canal" value={filtro.channel} onChange={(e) => mudar({ canal: e.target.value })} className={seletor}>
          <option value="">Todo canal</option>
          {Object.entries(CANAL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select aria-label="Quem registrou" value={filtro.user} onChange={(e) => mudar({ quem: e.target.value })} className={seletor}>
          <option value="">Qualquer pessoa</option>
          {p?.users.map((u) => (
            <option key={u.username} value={u.username}>
              {u.name}
            </option>
          ))}
        </select>
        <input aria-label="Buscar" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escritório, assunto ou e-mail" className="campo !w-56 !py-1.5 !text-sm" />
        {filtrado && (
          <button
            type="button"
            onClick={() => {
              setTexto('');
              mudar({ origem: '', situacao: '', canal: '', quem: '', q: '' });
            }}
            className="text-sm text-paper-300 underline-offset-4 hover:underline"
          >
            Limpar
          </button>
        )}
      </div>

      <div className="mt-3" aria-busy={loading}>
        {error && !p ? (
          <ErroTela erro={error} aoTentar={recarregar} />
        ) : !p ? (
          <Esqueleto className="h-80" />
        ) : (
          <>
            {error && (
              <p role="alert" className="mb-2 flex items-start gap-2 text-sm text-bad">
                <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> {error.message}
              </p>
            )}
            {!p.items.length ? (
              <Vazio titulo="Nenhuma comunicação por aqui.">{filtrado ? 'Nada bate com esses filtros.' : 'Use o botão Falar em Uso do sistema. Cada e-mail e cada anotação aparecem aqui.'}</Vazio>
            ) : (
              <ul className={`cartao divide-y divide-ink-700 transition-opacity ${loading ? 'opacity-60' : ''}`}>
                {p.items.map((c) => (
                  <Item key={`${c.source}:${c.id}`} c={c} aoVer={setEmail} aoMudar={recarregar} />
                ))}
              </ul>
            )}
            <Paginador
              p={{ pagina: p.page - 1, total: Math.max(1, Math.ceil(p.total / p.page_size)), porPagina: p.page_size, quantos: p.total, ir: (n) => mudar({ pagina: n ? String(n + 1) : '' }, true) }}
            />
          </>
        )}
      </div>
      <Email id={email} aoFechar={() => setEmail(null)} />
    </div>
  );
}
