import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { getUso, type EscritorioEmUso } from '../lib/api';
import { dataHora, numero } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { useUsoAtual } from '../lib/useUsoAtual';
import { FASE, situacaoDoEspaco, quantosRegistros, tamanho, totalDeRegistros } from '../lib/uso';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { Barra } from '../components/Grafico';
import { Paginador, usePaginas } from '../components/Paginas';
import { DialogoDePrazos } from '../components/PrazosDeUso';

const ORDENS: { id: string; nome: string; de: (e: EscritorioEmUso) => number }[] = [
  { id: 'storage', nome: 'Armazenamento', de: (e) => e.storage_bytes },
  { id: 'requests', nome: 'Requisições por dia', de: (e) => e.requests_per_day },
  { id: 'records', nome: 'Registros', de: totalDeRegistros },
  { id: 'projects', nome: 'Projetos', de: (e) => e.projects },
  { id: 'tasks', nome: 'Tarefas', de: (e) => quantosRegistros(e, 'tasks') ?? 0 },
  { id: 'transactions', nome: 'Lançamentos', de: (e) => quantosRegistros(e, 'transactions') ?? 0 },
  { id: 'users', nome: 'Usuários', de: (e) => e.users_total },
];

const GRADE = 'md:grid-cols-[minmax(0,1.5fr)_70px_92px_66px_66px_92px_76px_minmax(0,1.2fr)_20px]';
const oTipo = (e: EscritorioEmUso, t: 'tasks' | 'transactions') => {
  const n = quantosRegistros(e, t);
  return n === null ? '—' : numero(n);
};
/** As colunas que são só um número, na ordem da tela. */
const NUMEROS: { nome: string; de: (e: EscritorioEmUso) => string }[] = [
  { nome: 'Usuários', de: (e) => `${numero(e.users_total)}${e.users_max ? ` de ${numero(e.users_max)}` : ''}` },
  { nome: 'Requisições por dia', de: (e) => numero(e.requests_per_day) },
  { nome: 'Projetos', de: (e) => numero(e.projects) },
  { nome: 'Tarefas', de: (e) => oTipo(e, 'tasks') },
  { nome: 'Lançamentos', de: (e) => oTipo(e, 'transactions') },
  { nome: 'Registros', de: (e) => numero(totalDeRegistros(e)) },
];

export default function Consumo() {
  useTitulo('Consumo por escritório');
  const { data: p, error, recarregar } = useAsync((s) => getUso(30, s), 'consumo');
  const { atualizando } = useUsoAtual(p?.settings, recarregar);
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState('storage');
  const [prazos, setPrazos] = useState(false);
  const de = (ORDENS.find((o) => o.id === ordem) ?? ORDENS[0]).de;
  const termo = busca.trim().toLowerCase();
  const lista = (p?.offices ?? [])
    .filter((e) => !termo || `${e.name} ${e.owner_name} ${e.owner_email}`.toLowerCase().includes(termo))
    .sort((a, b) => de(b) - de(a) || a.name.localeCompare(b.name, 'pt-BR'));
  const pag = usePaginas('consumo', lista, `${termo}:${ordem}`);
  const margem = p?.settings.storage_margin_percent ?? 5;
  const semLimite = (p?.offices ?? []).filter((e) => e.storage_limit_bytes === null).length;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-tight">Consumo por escritório</h1>
          <p className="mt-1 text-paper-300">
            Clique em um escritório para ver quais requisições ele faz e os registros de cada tipo.
            {p && <span className="text-paper-500"> {atualizando ? 'Buscando os dados de agora…' : p.settings.synced_at ? `Dados de ${dataHora(p.settings.synced_at)}.` : ''}</span>}
          </p>
        </div>
        <button type="button" onClick={() => setPrazos(true)} disabled={!p} className="botao-discreto !py-2">
          <SlidersHorizontal aria-hidden className="h-4 w-4" /> Margem do espaço: {margem}%
        </button>
      </div>
      {p?.settings.sync_error && (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-warn">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Os números podem estar atrasados: {p.settings.sync_error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input aria-label="Buscar escritório" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, Titular ou e-mail" className="campo !w-64" />
        <label className="flex items-center gap-2 text-sm text-paper-300">
          Ordenar por
          <select value={ordem} onChange={(e) => setOrdem(e.target.value)} className="campo !w-auto">
            {ORDENS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3">
        {error && !p ? (
          <ErroTela erro={error} aoTentar={recarregar} />
        ) : !p ? (
          <Esqueleto className="h-72" />
        ) : !lista.length ? (
          <Vazio titulo="Nenhum escritório por aqui.">{termo ? 'Nada bate com essa busca.' : 'Abra Uso do sistema e use Atualizar para buscar os dados na API do app.'}</Vazio>
        ) : (
          <>
            <div className="cartao">
              <div aria-hidden className={`hidden gap-x-4 border-b border-ink-700 px-4 py-2 md:grid ${GRADE}`}>
                {['Escritório', ...NUMEROS.map((n) => n.nome), 'Armazenamento'].map((c) => (
                  <span key={c} className="rotulo">
                    {c}
                  </span>
                ))}
              </div>
              <ul className="divide-y divide-ink-700">
                {pag.visiveis.map((e) => {
                  const s = situacaoDoEspaco(e.storage_bytes, e.storage_limit_bytes, margem);
                  return (
                    <li key={e.office_id}>
                      <Link to={`/escritorios/${e.office_id}`} className={`group grid gap-x-4 gap-y-1 px-4 py-1.5 transition-colors hover:bg-ink-800 md:items-center ${GRADE}`}>
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-paper-50">{e.name || 'Sem nome'}</span>
                          <span className="block truncate text-[13px] text-paper-500">
                            {e.owner_name} · {e.plan || 'sem plano'} · {FASE[e.phase].texto.toLowerCase()}
                          </span>
                        </span>
                        {NUMEROS.map((n) => (
                          <span key={n.nome} className="num text-sm text-paper-300">
                            <span className="font-sans text-paper-500 md:hidden">{n.nome}: </span>
                            {n.de(e)}
                          </span>
                        ))}
                        <span className="min-w-0">
                          <span className="num flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-paper-100">
                            <span>
                              {tamanho(e.storage_bytes)}
                              <span className="text-paper-500">{e.storage_limit_bytes === null ? ', sem limite' : ` de ${tamanho(e.storage_limit_bytes)}`}</span>
                            </span>
                            {s.texto && <span className={s.tom === 'ruim' ? 'text-bad' : 'text-warn'}>{s.texto}</span>}
                          </span>
                          {e.storage_limit_bytes !== null && (
                            <span className="mt-1 block">
                              <Barra fracao={e.storage_limit_bytes ? e.storage_bytes / e.storage_limit_bytes : 1} tom={s.tom} />
                            </span>
                          )}
                        </span>
                        <ArrowUpRight aria-hidden className="hidden h-5 w-5 text-ink-600 transition-colors group-hover:text-tramo-400 md:block" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Paginador p={pag} />
            {semLimite > 0 && (
              <p className="mt-2 text-sm text-paper-500">
                {semLimite === 1 ? '1 escritório está' : `${numero(semLimite)} escritórios estão`} em um plano sem limite de espaço cadastrado: o envio deles nunca é bloqueado.
              </p>
            )}
          </>
        )}
      </div>
      {p && <DialogoDePrazos aberto={prazos} atual={p.settings} aoFechar={() => setPrazos(false)} aoGravar={recarregar} />}
    </div>
  );
}
