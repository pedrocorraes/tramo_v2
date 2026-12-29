import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CircleDashed, TriangleAlert } from 'lucide-react';
import { ambienteDasCredenciais, carregarAssistente, conferir, PASSOS_DO_ASSISTENTE, type Conferencia, type DadosDoAssistente, type PassoId, type Situacao } from '../lib/assistente';
import { reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { EmpresaBloco } from '../components/EmpresaBloco';
import { ErroTela, Esqueleto } from '../components/Estados';
import { PainelDaIntegracao } from '../components/PainelDaIntegracao';
import { ParcelamentoBloco } from '../components/ParcelamentoBloco';

const PALAVRA: Record<Situacao, { texto: string; tom: 'ok' | 'mudo' | 'aviso' }> = {
  pronto: { texto: 'Pronto', tom: 'ok' },
  teste: { texto: 'Simulado', tom: 'mudo' },
  falta: { texto: 'Falta', tom: 'aviso' },
};

function Marca({ situacao }: { situacao: Situacao }) {
  if (situacao === 'pronto') return <Check aria-hidden className="h-4 w-4 shrink-0 text-ok" />;
  if (situacao === 'teste') return <CircleDashed aria-hidden className="h-4 w-4 shrink-0 text-paper-500" />;
  return <TriangleAlert aria-hidden className="h-4 w-4 shrink-0 text-warn" />;
}

function ListaDePassos({ atual, conferencia, aoIr }: { atual: PassoId; conferencia: ReturnType<typeof conferir>; aoIr: (p: PassoId) => void }) {
  return (
    <nav aria-label="Passos da configuração">
      <ol className="flex flex-wrap gap-1.5 xl:flex-col">
        {PASSOS_DO_ASSISTENTE.map((p) => {
          const situacao = p.id === 'revisao' ? null : conferencia[p.id].situacao;
          const ativo = p.id === atual;
          return (
            <li key={p.id} aria-current={ativo ? 'step' : undefined}>
              <button
                type="button"
                onClick={() => aoIr(p.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${ativo ? 'border-tramo-400 bg-tramo-400/10 text-paper-50' : 'border-ink-700 text-paper-300 hover:bg-ink-850 hover:text-paper-50 xl:border-transparent'}`}
              >
                {situacao ? <Marca situacao={situacao} /> : <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-paper-500" />}
                <span className="font-medium">{p.nome}</span>
                {situacao && <span className="sr-only">: {PALAVRA[situacao].texto}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Planos({ d }: { d: DadosDoAssistente }) {
  const planos = d.planos.filter((p) => p.kind === 'plan');
  return (
    <div className="cartao p-5">
      {planos.length === 0 ? (
        <p className="text-paper-300">Ainda não há plano cadastrado.</p>
      ) : (
        <ul className="divide-y divide-ink-700">
          {planos.map((p) => (
            <li key={p.code} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0">
              <Link to={`/planos/${p.code}`} className="font-medium text-paper-50 underline-offset-4 hover:underline">
                {p.name}
              </Link>
              <span className="num text-sm text-paper-300">
                {p.published
                  ? [p.published.prices.monthly !== null && `${reais(p.published.prices.monthly)} por mês`, p.published.prices.annual !== null && `${reais(p.published.prices.annual)} por ano`].filter(Boolean).join(' · ')
                  : 'sem preço publicado'}
              </span>
              <span className="ml-auto flex flex-wrap gap-2">
                {!p.bling_skus.monthly && !p.bling_skus.annual && <Chip tom="aviso">Sem SKU</Chip>}
                <Chip tom={p.sellable ? 'ok' : 'mudo'}>{p.sellable ? 'À venda' : 'Fora de venda'}</Chip>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        <Link to="/planos" className="botao-discreto">
          Abrir os planos
        </Link>
        <Link to="/planos/novo" className="botao-discreto">
          Cadastrar um plano
        </Link>
      </div>
    </div>
  );
}

function Revisao({ d, conferencia, aoIr }: { d: DadosDoAssistente; conferencia: ReturnType<typeof conferir>; aoIr: (p: PassoId) => void }) {
  const producao = d.ambiente === 'prd';
  const faltam = Object.values(conferencia).filter((c) => c.situacao === 'falta' || (producao && c.situacao === 'teste')).length;
  const notaLigada = d.nfse.environment !== 'simulado';
  return (
    <>
      <p className={faltam === 0 ? 'text-ok' : 'text-warn'}>
        {faltam === 0 ? 'Este servidor está configurado.' : faltam === 1 ? 'Falta um passo para terminar.' : `Faltam ${faltam} passos para terminar.`}
      </p>
      <ul className="mt-3 grid gap-3 lg:grid-cols-2">
        {PASSOS_DO_ASSISTENTE.map((p) => {
          if (p.id === 'revisao') return null;
          const c: Conferencia = conferencia[p.id];
          return (
            <li key={p.id} className="cartao flex flex-wrap content-start items-center gap-x-3 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium text-paper-50">{p.nome}</p>
                <p className="text-sm text-paper-300">{c.frase}</p>
              </div>
              <Chip tom={PALAVRA[c.situacao].tom}>{PALAVRA[c.situacao].texto}</Chip>
              <button type="button" onClick={() => aoIr(p.id)} className="text-sm text-tramo-300 underline underline-offset-2 hover:text-paper-50">
                Abrir<span className="sr-only"> {p.nome}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="cartao mt-3 space-y-2 px-5 py-4 text-sm">
        <h3 className="text-lg">O que o assistente não liga</h3>
        <p className={notaLigada ? 'text-warn' : 'text-paper-300'}>
          <strong className="font-medium text-paper-100">Nota fiscal:</strong>{' '}
          {notaLigada ? 'está ligada. Se não era a intenção, volte para o simulado em ' : 'está no simulado, nenhuma nota sai. Só ligue depois da resposta do contador, em '}
          <Link to="/integracoes/nfse" className="text-tramo-300 underline underline-offset-2">
            Integrações, Nota fiscal
          </Link>
          .
        </p>
        {!d.cobranca.billing ? (
          <p className="text-warn">
            <strong className="font-medium">Cobrança:</strong> está desligada neste servidor. Deixar tudo configurado aqui não liga a venda: ela ainda precisa ser liberada no programa.
          </p>
        ) : (
          !producao && (
            <p className="text-paper-300">
              <strong className="font-medium text-paper-100">Próximo teste:</strong> uma assinatura completa, pelo{' '}
              <Link to="/testes" className="text-tramo-300 underline underline-offset-2">
                roteiro de testes
              </Link>
              .
            </p>
          )
        )}
      </div>
    </>
  );
}

const TEXTO: Record<PassoId, string> = {
  empresa: 'Quem cobra. Aparece nos e-mails e nos documentos enviados ao cliente.',
  mercadopago: 'Por onde o cliente paga. Preencha o Access Token, grave e depois escolha o ambiente.',
  bling: 'De onde vêm os SKUs e os preços. Preencha o aplicativo, escolha o ambiente, conecte e faça o pedido de teste.',
  email: 'Os avisos de cobrança que o cliente recebe.',
  planos: 'O que o cliente encontra para assinar. Um plano só aparece com preço publicado e marcado como à venda.',
  parcelamento: 'Em quantas vezes o plano anual pode ser pago no cartão.',
  backup: 'A cópia do banco de dados fora deste servidor.',
  revisao: 'A situação de cada passo, conferida agora no servidor.',
};

/**
 * Assistente de configuração: leva pelos mesmos cadastros das outras telas, na ordem em que um depende do outro, e diz o que
 * falta em cada servidor. Dá para sair e voltar: a situação vem do servidor, não do que a pessoa já clicou.
 */
export default function Assistant() {
  useTitulo('Assistente de configuração');
  const { data: d, error, recarregar } = useAsync(carregarAssistente, 'assistente');
  const [busca, setBusca] = useSearchParams();
  const titulo = useRef<HTMLHeadingElement>(null);
  const pedido = busca.get('passo');
  const conferencia = d ? conferir(d) : null;
  const primeiroQueFalta = conferencia ? PASSOS_DO_ASSISTENTE.find((p) => p.id === 'revisao' || conferencia[p.id].situacao !== 'pronto')!.id : null;
  const atual = PASSOS_DO_ASSISTENTE.find((p) => p.id === pedido)?.id ?? null;

  // sem ?passo=: abre no primeiro que ainda não está pronto, e fixa (gravar um passo não pode trocar a tela sozinho)
  useEffect(() => {
    if (!atual && primeiroQueFalta) setBusca({ passo: primeiroQueFalta }, { replace: true });
  }, [atual, primeiroQueFalta, setBusca]);

  const irPara = (p: PassoId) => {
    setBusca({ passo: p });
    window.scrollTo({ top: 0 });
    titulo.current?.focus({ preventScroll: true });
  };

  if (error && !d) return <ErroTela erro={error} aoTentar={recarregar} />;
  if (!d || !conferencia || !atual) {
    return (
      <div aria-busy="true" aria-label="Carregando o assistente" className="space-y-4">
        <Esqueleto className="h-9 w-72" />
        <Esqueleto className="h-64 w-full" />
      </div>
    );
  }

  const indice = PASSOS_DO_ASSISTENTE.findIndex((p) => p.id === atual);
  const anterior = PASSOS_DO_ASSISTENTE[indice - 1];
  const proximo = PASSOS_DO_ASSISTENTE[indice + 1];
  const situacao = atual === 'revisao' ? null : conferencia[atual];
  const integ = atual === 'mercadopago' ? d.mercadopago : atual === 'bling' ? d.bling : atual === 'email' ? d.email : null;

  return (
    <>
      <header>
        <p className="rotulo">Começar</p>
        <h1 className="mt-2 text-[26px] leading-tight">Assistente de configuração</h1>
        <p className="mt-1 text-sm text-paper-300">
          {d.ambiente === 'prd'
            ? 'Configura o servidor de produção, com as credenciais reais. O que foi feito na homologação não vem para cá.'
            : 'Configura este servidor de testes, com credenciais de teste. A produção tem o próprio painel e o próprio assistente.'}
        </p>
      </header>

      <div className="mt-5 grid gap-6 xl:grid-cols-[210px_minmax(0,1fr)]">
        <ListaDePassos atual={atual} conferencia={conferencia} aoIr={irPara} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 ref={titulo} tabIndex={-1} className="text-xl outline-none">
                {PASSOS_DO_ASSISTENTE[indice].nome}
              </h2>
              {situacao && <Chip tom={PALAVRA[situacao.situacao].tom}>{PALAVRA[situacao.situacao].texto}</Chip>}
            </div>
            <div className="flex flex-wrap gap-2">
              {anterior && (
                <button type="button" onClick={() => irPara(anterior.id)} className="botao-discreto px-3 !py-2 text-sm">
                  <ArrowLeft aria-hidden className="h-4 w-4" /> {anterior.nome}
                </button>
              )}
              {proximo && (
                <button type="button" onClick={() => irPara(proximo.id)} className="botao-primario px-3 !py-2 text-sm">
                  {proximo.nome} <ArrowRight aria-hidden className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <p className="mt-1 text-sm text-paper-300">{TEXTO[atual]}</p>
          {situacao && (
            <p role="status" className="text-sm text-paper-500">
              <span className="sr-only">{PALAVRA[situacao.situacao].texto}: </span>
              {situacao.frase}
            </p>
          )}

          <div className="mt-3">
            {atual === 'empresa' && <EmpresaBloco e={d.empresa} aoMudar={recarregar} />}
            {integ && <PainelDaIntegracao key={integ.provider} integ={integ} aoMudar={recarregar} somente={ambienteDasCredenciais(d)} />}
            {atual === 'planos' && <Planos d={d} />}
            {atual === 'parcelamento' && <ParcelamentoBloco p={d.parcelamento} aoMudar={recarregar} />}
            {atual === 'backup' && (
              <div className="cartao p-6">
                <p className="max-w-2xl text-paper-300">
                  Cadastre o destino (pasta na hospedagem ou Backblaze B2), ligue o backup do banco de dados e informe o e-mail que recebe o aviso de falha. A senha que protege os arquivos fica no servidor e é criada pelo TramoServices.
                </p>
                <Link to="/armazenamento#backup" className="botao-primario mt-5">
                  Configurar armazenamento e backup
                </Link>
              </div>
            )}
            {atual === 'revisao' && <Revisao d={d} conferencia={conferencia} aoIr={irPara} />}
          </div>
        </div>
      </div>
    </>
  );
}
