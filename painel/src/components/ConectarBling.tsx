import { useState } from 'react';
import { ExternalLink, Plug } from 'lucide-react';
import { ApiError, blingAutorizar, blingConectar } from '../lib/api';
import { Dialogo } from './Dialogo';

/**
 * Liga a tramo-admin ao Bling. Dois passos: abrir o Bling e
 * autorizar; depois colar aqui o endereço para onde o Bling devolveu a página. O código que vem nesse endereço vale
 * poucos segundos, então a conexão tem que ser concluída logo.
 */
export function ConectarBling({ aoConectar, rotulo = 'Conectar ao Bling' }: { aoConectar: () => void; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="botao-discreto">
        <Plug aria-hidden className="h-4 w-4" /> {rotulo}
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo="Conectar ao Bling">
        <Passos
          aoFechar={() => setAberto(false)}
          aoConectar={() => {
            setAberto(false);
            aoConectar();
          }}
        />
      </Dialogo>
    </>
  );
}

function Passos({ aoFechar, aoConectar }: { aoFechar: () => void; aoConectar: () => void }) {
  const [abrindo, setAbrindo] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [endereco, setEndereco] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function abrirBling() {
    setAbrindo(true);
    setErro(null);
    try {
      const r = await blingConectar();
      window.open(r.url, '_blank', 'noopener');
      setAberto(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui preparar a conexão.');
    } finally {
      setAbrindo(false);
    }
  }

  async function concluir() {
    setEnviando(true);
    setErro(null);
    try {
      await blingAutorizar(endereco.trim());
      aoConectar();
    } catch (e) {
      const base = e instanceof Error ? e.message : 'Não consegui concluir a conexão.';
      setErro(e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base);
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-paper-300">
        Conectar não cria nada no Bling: o painel usa a conexão para conferir os SKUs. Para o pedido de teste, o aplicativo no Bling precisa também dos escopos <strong className="font-medium text-paper-100">Contatos</strong> e <strong className="font-medium text-paper-100">Pedidos de Venda</strong>; se mudar os escopos, conecte de novo.
      </p>
      <ol className="space-y-5">
        <li>
          <p className="rotulo">1. Autorize no Bling</p>
          <p className="mt-2 text-sm text-paper-300">Abre o Bling em outra aba. Entre com a conta da empresa e autorize o aplicativo.</p>
          <button type="button" onClick={abrirBling} disabled={abrindo} className="botao-primario mt-3">
            <ExternalLink aria-hidden className="h-4 w-4" /> {abrindo ? 'Preparando…' : aberto ? 'Abrir o Bling de novo' : 'Abrir o Bling'}
          </button>
        </li>
        <li>
          <label htmlFor="bling-retorno" className="rotulo block">
            2. Cole aqui o endereço da aba que abriu depois de autorizar
          </label>
          <p className="mt-2 text-sm text-paper-300">
            Depois de autorizar, a página pode dar “não encontrada”: não tem problema. Copie o endereço inteiro da barra do navegador (tem <span className="num">code=</span> no meio) e cole aqui sem demora, porque ele vale poucos segundos.
          </p>
          <textarea
            id="bling-retorno"
            rows={3}
            value={endereco}
            onChange={(e) => setEndereco(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            placeholder="https://…?code=…&state=…"
            className="campo num mt-3 w-full resize-none"
          />
        </li>
      </ol>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={concluir} disabled={enviando || !endereco.includes('code=')} className="botao-primario">
          {enviando ? 'Conectando…' : 'Concluir conexão'}
        </button>
      </div>
    </div>
  );
}
