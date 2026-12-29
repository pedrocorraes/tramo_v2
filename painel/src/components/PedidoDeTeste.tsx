import { useState } from 'react';
import { FlaskConical, Trash2 } from 'lucide-react';
import { ApiError, apagarPedidoDeTeste, criarPedidoDeTeste, getPedidoDeTeste, listPlans, type EstadoDoPedidoDeTeste } from '../lib/api';
import { dataHora, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { Chip } from './Chip';
import { Dialogo } from './Dialogo';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

/**
 * Cria no Bling um pedido de venda de teste e depois o apaga. Só o pedido: o servidor nunca chama as rotas de nota, contas
 * ou estoque. Um por vez, para um contato próprio sem CPF nem CNPJ.
 */
export function PedidoDeTeste() {
  const carga = useAsync(async (s) => {
    const [estado, planos] = await Promise.all([getPedidoDeTeste(s), listPlans(s)]);
    return { estado, planos };
  }, 'pedido-de-teste');
  const [local, setLocal] = useState<EstadoDoPedidoDeTeste | null>(null);
  const [escolha, setEscolha] = useState('');
  const [pergunta, setPergunta] = useState<'criar' | 'apagar' | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const estado = local ?? carga.data?.estado;
  if (carga.error) return <p role="alert" className="mt-4 text-sm text-bad">{mensagem(carga.error, 'Não consegui ler o pedido de teste.')}</p>;
  if (!estado || !carga.data) return null;

  const opcoes = carga.data.planos.flatMap((p) =>
    (['monthly', 'annual'] as const).flatMap((ciclo) => {
      const v = p.bling_skus[ciclo];
      return v ? [{ valor: `${p.code}|${ciclo}`, texto: `${p.name}, ${ciclo === 'monthly' ? 'mensal' : 'anual'} (${v.sku})` }] : [];
    }),
  );
  const valor = escolha || opcoes[0]?.valor || '';
  const pedido = estado.order;
  const aberto = pedido?.status === 'created' || pedido?.status === 'sending';
  const impedimento =
    estado.lookup === 'sim'
      ? 'O Bling está no simulado. Escolha o outro ambiente acima para testar o pedido.'
      : !estado.connected
        ? 'Conecte o Bling para testar o pedido.'
        : opcoes.length === 0
          ? 'Nenhum plano tem SKU do Bling. Informe o SKU no cadastro do plano.'
          : null;

  async function executar() {
    setEnviando(true);
    setErro(null);
    try {
      if (pergunta === 'apagar' && pedido) setLocal(await apagarPedidoDeTeste(pedido.id));
      else {
        const [plano, ciclo] = valor.split('|');
        setLocal(await criarPedidoDeTeste(plano, ciclo as 'monthly' | 'annual'));
      }
    } catch (e) {
      setErro(mensagem(e, 'Não consegui falar com o Bling.'));
      // o servidor guarda o que aconteceu (recusado, sem resposta): mostra isso também
      setLocal(await getPedidoDeTeste().catch(() => estado ?? null));
    } finally {
      setEnviando(false);
      setPergunta(null);
    }
  }

  return (
    <section className="cartao mt-6 p-6" aria-label="Pedido de teste">
      <h2 className="text-xl">Pedido de teste</h2>
      <p className="mt-1.5 max-w-3xl text-paper-300">
        Cria no Bling um pedido de venda com o serviço de um plano, para conferir se a ligação funciona. Só o pedido: não gera nota fiscal, não lança contas a receber e não mexe em estoque.
      </p>

      {pedido && (
        <div className="mt-5 rounded-lg border border-ink-700 bg-ink-950/40 p-4">
          <p className="flex flex-wrap items-center gap-3">
            {pedido.status === 'created' && <Chip tom="ok">Criado no Bling</Chip>}
            {pedido.status === 'sending' && <Chip tom="aviso">Enviando</Chip>}
            {pedido.status === 'failed' && <Chip tom="aviso">Recusado pelo Bling</Chip>}
            {pedido.status === 'unknown' && <Chip tom="aviso">Sem confirmação</Chip>}
            {pedido.status === 'deleted' && <Chip>Apagado do Bling</Chip>}
            {pedido.number && <span className="font-medium text-paper-50">Pedido nº {pedido.number}</span>}
            <span className="text-paper-300">
              {pedido.product_name || pedido.sku}, <span className="num">{reais(pedido.amount_cents)}</span>
            </span>
          </p>
          <p className="mt-2 text-sm text-paper-500">
            Criado por {pedido.created_by} em {dataHora(pedido.created_at)}.
            {pedido.deleted_at ? ` Apagado em ${dataHora(pedido.deleted_at)}.` : ''}
          </p>
          {pedido.status === 'created' && (
            <p className={`mt-2 text-sm ${pedido.has_invoice === false ? 'text-ok' : 'text-warn'}`}>
              {pedido.has_invoice === false
                ? 'Conferido no Bling logo depois de criar: sem nota fiscal.'
                : pedido.has_invoice
                  ? 'Atenção: o Bling mostra uma nota ligada a este pedido. O Tramo não a gerou; confira no Bling.'
                  : 'O pedido foi criado, mas não consegui conferir se há nota. Olhe o pedido no Bling.'}
            </p>
          )}
          {(pedido.status === 'failed' || pedido.status === 'unknown') && !erro && <p className="mt-2 text-sm text-warn">{pedido.error}</p>}
        </div>
      )}

      {erro && (
        <p role="alert" className="mt-4 text-sm text-bad">
          {erro}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-end gap-3">
        {aberto ? (
          <button type="button" onClick={() => { setErro(null); setPergunta('apagar'); }} disabled={enviando || pedido?.status !== 'created' || !estado.connected} className="botao-discreto">
            <Trash2 aria-hidden className="h-4 w-4" /> Apagar o pedido do Bling
          </button>
        ) : impedimento ? (
          <p className="text-sm text-warn">{impedimento}</p>
        ) : (
          <>
            <label className="block w-full max-w-md">
              <span className="rotulo block">Plano do pedido</span>
              <select value={valor} onChange={(e) => setEscolha(e.target.value)} disabled={enviando} className="campo mt-2 w-full">
                {opcoes.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.texto}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => { setErro(null); setPergunta('criar'); }} disabled={enviando} className="botao-primario">
              <FlaskConical aria-hidden className="h-4 w-4" /> Criar pedido de teste
            </button>
          </>
        )}
      </div>

      <Dialogo aberto={pergunta !== null} aoFechar={() => setPergunta(null)} titulo={pergunta === 'apagar' ? 'Apagar o pedido de teste?' : 'Criar o pedido no Bling?'} ocupado={enviando}>
        <div className="space-y-5">
          <p className="text-paper-300">
            {pergunta === 'apagar'
              ? `O pedido${pedido?.number ? ` nº ${pedido.number}` : ''} será apagado do Bling. O contato de teste continua lá.`
              : 'O pedido aparece na conta do Bling que está conectada, que é a de verdade. O cliente é o contato “TESTE TRAMO - NAO FATURAR”, sem CPF nem CNPJ, criado na primeira vez. Depois de conferir, apague o pedido por aqui.'}
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => setPergunta(null)} disabled={enviando} className="botao-discreto">
              Cancelar
            </button>
            <button type="button" onClick={() => void executar()} disabled={enviando} className="botao-primario">
              {pergunta === 'apagar' ? (enviando ? 'Apagando…' : 'Apagar o pedido') : enviando ? 'Criando…' : 'Criar o pedido'}
            </button>
          </div>
        </div>
      </Dialogo>
    </section>
  );
}
