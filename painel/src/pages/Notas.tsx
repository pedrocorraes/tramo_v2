import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { acaoDaNota, ApiError, listNotas, notaEmitidaNoBling, type EtapaDaNota, type NotaFiscal } from '../lib/api';
import { dataHora, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { Dialogo } from '../components/Dialogo';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { Paginador, usePaginas } from '../components/Paginas';

const ETAPAS: Array<{ id: EtapaDaNota; nome: string; chip: string; tom: 'ok' | 'aviso' | 'marca' | 'mudo' }> = [
  { id: 'waiting', nome: 'Aguardando emissão', chip: 'Aguardando', tom: 'aviso' },
  { id: 'to_send', nome: 'Falta enviar', chip: 'Falta enviar', tom: 'aviso' },
  { id: 'to_create', nome: 'Na fila do Bling', chip: 'Na fila', tom: 'marca' },
  { id: 'failed', nome: 'Falharam', chip: 'Falhou', tom: 'aviso' },
  { id: 'review', nome: 'Pedem conferência', chip: 'Conferir', tom: 'aviso' },
  { id: 'sent', nome: 'Enviadas', chip: 'Enviada', tom: 'ok' },
  { id: 'canceled', nome: 'Canceladas', chip: 'Cancelada', tom: 'mudo' },
];

/** O que aconteceu por último com a nota, numa linha. */
function situacao(n: NotaFiscal): string {
  switch (n.stage) {
    case 'waiting':
      return `Paga em ${dataHora(n.paid_at)}; emita daqui ou direto no Bling`;
    case 'to_create':
      return n.attempts > 0 ? `Tentativa ${n.attempts} falhou; a próxima é ${dataHora(n.next_attempt_at)}` : 'O sistema cria no Bling em até um minuto';
    case 'to_send':
      return n.checked_at ? `Conferida no Bling em ${dataHora(n.checked_at)}` : `Criada no Bling em ${dataHora(n.issued_at)}`;
    case 'sent':
      return n.city_sent_at ? `Enviada em ${dataHora(n.city_sent_at)}` : 'Enviada à prefeitura';
    case 'failed':
      return `Parou depois de ${n.attempts} ${n.attempts === 1 ? 'tentativa' : 'tentativas'}`;
    case 'review':
      return 'Houve estorno: confira com o contador se a nota precisa ser cancelada';
    default:
      return 'Nota cancelada';
  }
}

export default function Notas() {
  useTitulo('Notas fiscais');
  const [etapa, setEtapa] = useState<EtapaDaNota | ''>('');
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [ocupada, setOcupada] = useState<number | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; bom: boolean } | null>(null);
  const [enviar, setEnviar] = useState<NotaFiscal | null>(null);
  const [noBling, setNoBling] = useState<NotaFiscal | null>(null);
  const [numero, setNumero] = useState('');
  const { data, error, recarregar } = useAsync((s) => listNotas({ stage: etapa, q: termo }, s), `notas:${etapa}:${termo}`);
  const paginas = usePaginas('notas', data?.items ?? [], 8, `${etapa}:${termo}`);
  const total = Object.values(data?.counts ?? {}).reduce((s, n) => s + n, 0);

  async function fazer(n: NotaFiscal, acao: 'retry' | 'refresh' | 'send') {
    setOcupada(n.id);
    setAviso(null);
    try {
      const r = await acaoDaNota(n.id, acao);
      const texto =
        acao === 'retry'
          ? 'A nota entrou na fila. O sistema cria no Bling em até um minuto.'
          : acao === 'send'
            ? 'A nota foi enviada à prefeitura.'
            : r.last_error || (r.stage === n.stage ? 'Conferida: a situação no Bling é a mesma.' : 'Conferida: a situação mudou no Bling e foi atualizada aqui.');
      setAviso({ texto: `${n.office_name}: ${texto}`, bom: !(acao === 'refresh' && r.last_error) });
    } catch (e) {
      const base = e instanceof Error ? e.message : 'Não consegui concluir.';
      setAviso({ texto: e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base, bom: false });
    } finally {
      setOcupada(null);
      setEnviar(null);
      recarregar();
    }
  }

  async function registrar(n: NotaFiscal) {
    setOcupada(n.id);
    setAviso(null);
    try {
      await notaEmitidaNoBling(n.id, numero.trim());
      setAviso({ texto: `${n.office_name}: nota registrada como emitida no Bling.`, bom: true });
      setNoBling(null);
    } catch (e) {
      setAviso({ texto: e instanceof Error ? e.message : 'Não consegui concluir.', bom: false });
      setNoBling(null);
    } finally {
      setOcupada(null);
      recarregar();
    }
  }

  return (
    <>
      <header>
        <p className="rotulo">Cobrança</p>
        <h1 className="mt-2 text-[26px] leading-tight">Notas fiscais</h1>
        <p className="mt-1 max-w-3xl text-paper-300">Cada pagamento confirmado pede uma nota de serviço. Aqui se vê o que aguarda emissão, o que falta enviar à prefeitura e o que não saiu.</p>
      </header>

      {data && !data.real && <p className="mt-3 text-sm text-paper-500">O Bling é simulado neste servidor: nenhuma destas notas existe de verdade.</p>}
      {data && data.real && !data.can_send && (
        <p className="mt-3 max-w-3xl text-sm text-paper-300">
          O envio pelo painel está desligado: envie a nota no Bling e use “Conferir no Bling” (o sistema também confere uma vez por dia). Para enviar daqui, ligue em{' '}
          <Link to="/integracoes/nfse" className="text-tramo-300 underline-offset-4 hover:underline">
            Integrações, Nota fiscal
          </Link>
          , depois da resposta do contador.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Situação" className="flex flex-wrap gap-2">
          {[{ id: '' as const, nome: 'Todas', n: total }, ...ETAPAS.map((e) => ({ id: e.id, nome: e.nome, n: data?.counts[e.id] ?? 0 }))].map((e) => (
            <button
              key={e.id}
              type="button"
              aria-pressed={etapa === e.id}
              onClick={() => setEtapa(e.id)}
              className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${etapa === e.id ? 'border-tramo-400 bg-ink-800 text-paper-50' : 'border-ink-700 text-paper-300 hover:border-ink-600 hover:text-paper-50'}`}
            >
              {e.nome} <span className="num ml-1 text-paper-500">{e.n}</span>
            </button>
          ))}
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setTermo(busca.trim());
          }}
        >
          <input aria-label="Escritório" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome do escritório" className="campo w-56" />
          <button type="submit" className="botao-discreto">
            <Search aria-hidden className="h-4 w-4" /> Buscar
          </button>
        </form>
      </div>

      <p role="status" className={`mt-3 text-sm ${aviso?.bom ? 'text-ok' : 'text-warn'}`}>
        {aviso?.texto}
      </p>

      <div className="mt-2">
        {error ? (
          <ErroTela erro={error} aoTentar={recarregar} />
        ) : !data ? (
          <div aria-busy="true" aria-label="Carregando as notas" className="space-y-3">
            {[0, 1, 2].map((n) => (
              <Esqueleto key={n} className="h-16 w-full" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <Vazio titulo="Nenhuma nota por aqui.">{etapa || termo ? 'Nada bate com esse filtro.' : 'A primeira nota aparece quando um pagamento for confirmado.'}</Vazio>
        ) : (
          <>
            <ul className="cartao divide-y divide-ink-700">
              {paginas.visiveis.map((n) => {
                const e = ETAPAS.find((x) => x.id === n.stage)!;
                return (
                  <li key={n.id} className="grid gap-x-6 gap-y-2 px-5 py-2.5 md:grid-cols-[minmax(0,1fr)_100px_130px_330px] md:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-paper-50">
                        {n.subscription_id ? (
                          <Link to={`/assinaturas/${n.subscription_id}`} className="underline-offset-4 hover:underline">
                            {n.office_name}
                          </Link>
                        ) : (
                          n.office_name
                        )}
                        <span className="ml-2 text-[13px] font-normal text-paper-500">{n.number ? `nota nº ${n.number}` : 'sem número'}</span>
                      </p>
                      <p className="text-[13px] text-paper-500">{situacao(n)}</p>
                      {n.last_error && <p className="text-[13px] text-warn">{n.last_error}</p>}
                    </div>
                    <span className="num text-paper-100">{reais(n.amount_cents)}</span>
                    <span>
                      <Chip tom={e.tom}>{e.chip}</Chip>
                    </span>
                    <div className="flex flex-wrap gap-2 md:justify-end">
                      {n.stage === 'waiting' && (
                        <button type="button" disabled={ocupada !== null} onClick={() => void fazer(n, 'retry')} className="botao-primario">
                          Emitir nota
                        </button>
                      )}
                      {(n.stage === 'waiting' || (n.stage === 'failed' && !n.external_id)) && (
                        <button type="button" disabled={ocupada !== null} onClick={() => { setNumero(''); setNoBling(n); }} className="botao-discreto">
                          Já emiti no Bling
                        </button>
                      )}
                      {(n.stage === 'failed' || (n.stage === 'to_create' && n.attempts > 0)) && (
                        <button type="button" disabled={ocupada !== null} onClick={() => void fazer(n, 'retry')} className="botao-discreto">
                          Tentar de novo
                        </button>
                      )}
                      {n.external_id && n.external_id !== 'BLING-MANUAL' && (n.stage === 'to_send' || n.stage === 'sent' || n.stage === 'review') && (
                        <button type="button" disabled={ocupada !== null} onClick={() => void fazer(n, 'refresh')} className="botao-discreto">
                          {ocupada === n.id ? 'Aguarde…' : 'Conferir no Bling'}
                        </button>
                      )}
                      {n.stage === 'to_send' && data.can_send && (
                        <button type="button" disabled={ocupada !== null} onClick={() => setEnviar(n)} className="botao-primario">
                          Enviar à prefeitura
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <Paginador p={paginas} />
            {data.items.length === 200 && <p className="mt-2 text-sm text-paper-500">São mostradas as 200 mais novas. Use o filtro ou a busca para achar as outras.</p>}
          </>
        )}
      </div>

      <Dialogo aberto={noBling !== null} aoFechar={() => setNoBling(null)} titulo="Nota emitida no Bling" ocupado={ocupada !== null}>
        {noBling && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (numero.trim()) void registrar(noBling);
            }}
          >
            <p className="text-paper-300">
              Nota de <span className="num text-paper-50">{reais(noBling.amount_cents)}</span> para {noBling.office_name}. O sistema só registra o número; nada é enviado ao Bling.
            </p>
            <label className="block text-sm text-paper-300">
              Número da nota
              <input value={numero} onChange={(e) => setNumero(e.target.value)} className="campo mt-1 w-full" maxLength={40} />
            </label>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={ocupada !== null || !numero.trim()} className="botao-primario">
                Registrar
              </button>
              <button type="button" disabled={ocupada !== null} onClick={() => setNoBling(null)} className="botao-discreto">
                Voltar
              </button>
            </div>
          </form>
        )}
      </Dialogo>

      <Dialogo aberto={enviar !== null} aoFechar={() => setEnviar(null)} titulo="Enviar a nota à prefeitura" ocupado={ocupada !== null}>
        {enviar && (
          <div className="space-y-4">
            <p className="text-paper-300">
              Nota de <span className="num text-paper-50">{reais(enviar.amount_cents)}</span> para {enviar.office_name}.{' '}
              {data?.real ? 'É emissão de verdade, com imposto. Depois de enviada, só se desfaz cancelando a nota.' : 'O Bling é simulado: nada sai daqui.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={ocupada !== null} onClick={() => void fazer(enviar, 'send')} className="botao-primario">
                {ocupada !== null ? 'Enviando…' : 'Enviar à prefeitura'}
              </button>
              <button type="button" disabled={ocupada !== null} onClick={() => setEnviar(null)} className="botao-discreto">
                Voltar
              </button>
            </div>
          </div>
        )}
      </Dialogo>
    </>
  );
}
