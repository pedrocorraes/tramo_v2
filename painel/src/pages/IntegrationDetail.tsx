import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, PlugZap, Trash2 } from 'lucide-react';
import {
  ApiError,
  getIntegration,
  previewNfse,
  putIntegrationEnvironment,
  putIntegrationValues,
  revealIntegrationValue,
  testIntegration,
  type AmbienteDeIntegracao,
  type CampoDeIntegracao,
  type Integracao,
  type PreviaDaNota,
} from '../lib/api';
import { EXPLICA_AMBIENTE, NOME_DO_AMBIENTE } from '../lib/integracoes';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { BlingConexao } from '../components/BlingConexao';
import { BotaoCopiar } from '../components/BotaoCopiar';
import { Chip } from '../components/Chip';
import { Dialogo } from '../components/Dialogo';
import { ErroTela, Esqueleto } from '../components/Estados';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

type AmbienteComCredencial = 'homologacao' | 'producao';

/** As credenciais de UM ambiente: o que já está preenchido e o que se digita agora. Segredo nunca volta do servidor. */
function CartaoDeCredenciais({ integ, ambiente, aoMudar }: { integ: Integracao; ambiente: AmbienteComCredencial; aoMudar: (i: Integracao) => void }) {
  const [digitado, setDigitado] = useState<Record<string, string>>({});
  const [apagar, setApagar] = useState<Record<string, boolean>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const valores = integ.values[ambiente];
  const emUso = integ.environment === ambiente;
  const faltam = integ.missing[ambiente];
  /** Só os campos deste ambiente (os usuários de teste do Mercado Pago só existem em homologação). */
  const campos = integ.fields.filter((c) => !c.only_environment || c.only_environment === ambiente);

  const mudancas: Record<string, string | null> = {};
  for (const c of campos) {
    if (apagar[c.key]) mudancas[c.key] = null;
    else if (digitado[c.key] !== undefined && digitado[c.key] !== (c.secret ? '' : valores[c.key]?.value ?? '')) mudancas[c.key] = digitado[c.key].trim();
  }
  const total = Object.keys(mudancas).length;

  async function salvar() {
    setEnviando(true);
    setErro(null);
    setOk(false);
    try {
      aoMudar(await putIntegrationValues(integ.provider, ambiente, mudancas));
      setDigitado({});
      setApagar({});
      setOk(true);
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="cartao p-6" aria-label={`Credenciais de ${NOME_DO_AMBIENTE[ambiente]}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl">Credenciais de {NOME_DO_AMBIENTE[ambiente].toLowerCase()}</h2>
        {emUso && <Chip tom="marca">Em uso</Chip>}
      </div>
      {faltam.length > 0 && (
        <p className="mt-2 text-sm text-warn">
          Falta preencher: {faltam.map((k) => integ.fields.find((f) => f.key === k)?.label ?? k).join(', ')}.
        </p>
      )}
      <div className="mt-5 space-y-5">
        {campos.map((c, i) => (
          <div key={c.key}>
            {c.section && c.section !== campos[i - 1]?.section && (
              <h3 className={`mb-4 text-base font-medium text-paper-100 ${i > 0 ? 'mt-3 border-t border-ink-700 pt-6' : ''}`}>{c.section}</h3>
            )}
            <Campo key={`${c.key}:${valores[c.key]?.hint ?? ''}`} provider={integ.provider} c={c} atual={valores[c.key]} ambiente={ambiente} digitado={digitado[c.key]} apagando={!!apagar[c.key]} aoDigitar={(v) => setDigitado({ ...digitado, [c.key]: v })} aoApagar={(v) => setApagar({ ...apagar, [c.key]: v })} />
          </div>
        ))}
      </div>
      {erro && (
        <p role="alert" className="mt-4 text-sm text-bad">
          {erro}
        </p>
      )}
      {ok && total === 0 && (
        <p role="status" className="mt-4 text-sm text-ok">
          Gravado.
        </p>
      )}
      <div className="mt-5">
        <button type="button" onClick={() => void salvar()} disabled={enviando || total === 0} className="botao-primario">
          {enviando ? 'Gravando…' : total > 0 ? `Gravar (${total} ${total === 1 ? 'campo' : 'campos'})` : 'Gravar'}
        </button>
      </div>
    </section>
  );
}

/** Copia um texto para a área de transferência e diz "Copiado" por um instante. */
function Campo({
  provider,
  c,
  atual,
  ambiente,
  digitado,
  apagando,
  aoDigitar,
  aoApagar,
}: {
  provider: string;
  c: CampoDeIntegracao;
  atual: { set: boolean; value?: string; hint?: string } | undefined;
  ambiente: AmbienteComCredencial;
  digitado: string | undefined;
  apagando: boolean;
  aoDigitar: (v: string) => void;
  aoApagar: (v: boolean) => void;
}) {
  const id = `campo-${ambiente}-${c.key}`;
  const preenchido = !!atual?.set && !apagando;
  const [revelado, setRevelado] = useState<string | null>(null);
  const [revelando, setRevelando] = useState(false);
  const [erroRevelar, setErroRevelar] = useState<string | null>(null);
  // a cópia só aparece nos campos de apoio (usuários de teste); credenciais não têm atalho de cópia
  const copiavel = !!c.only_environment && !c.secret && !!atual?.value && digitado === undefined;

  async function revelar() {
    if (revelado !== null) {
      setRevelado(null);
      return;
    }
    setRevelando(true);
    setErroRevelar(null);
    try {
      setRevelado((await revealIntegrationValue(provider, ambiente, c.key)).value);
    } catch (e) {
      setErroRevelar(mensagem(e, 'Não consegui mostrar.'));
    } finally {
      setRevelando(false);
    }
  }

  return (
    <div>
      <label htmlFor={id} className="rotulo flex flex-wrap items-center gap-2">
        {c.label}
        {c.required && <span className="normal-case tracking-normal text-paper-500">· obrigatório</span>}
        {c.secret && preenchido && <span className="normal-case tracking-normal text-ok">· preenchido {atual?.hint}</span>}
        {apagando && <span className="normal-case tracking-normal text-warn">· será apagado ao gravar</span>}
      </label>
      {c.kind === 'bool' ? (
        <select id={id} value={digitado ?? (atual?.value || c.default || 'nao')} onChange={(e) => aoDigitar(e.target.value)} className="campo mt-2 w-full max-w-xs">
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </select>
      ) : (
        <input
          id={id}
          type={c.secret ? 'password' : 'text'}
          autoComplete="off"
          spellCheck={false}
          inputMode={c.kind === 'number' ? 'numeric' : c.kind === 'email' ? 'email' : undefined}
          value={digitado ?? (c.secret ? '' : atual?.value ?? '')}
          onChange={(e) => aoDigitar(e.target.value)}
          placeholder={c.secret ? (preenchido ? 'Digite para trocar' : 'Cole aqui') : c.default ? `Padrão: ${c.default}` : ''}
          className="campo num mt-2 w-full"
        />
      )}
      {revelado !== null && (
        <p className="mt-2 flex flex-wrap items-center gap-3">
          <code className="num rounded border border-ink-700 bg-ink-950/60 px-2 py-1 text-paper-50">{revelado}</code>
          <BotaoCopiar texto={revelado} rotulo={c.label} />
        </p>
      )}
      {erroRevelar && (
        <p role="alert" className="mt-1.5 text-sm text-bad">
          {erroRevelar}
        </p>
      )}
      <p className="mt-1.5 text-sm leading-relaxed text-paper-500">{c.help}</p>
      <div className="mt-1 flex flex-wrap items-center gap-4">
        {copiavel && <BotaoCopiar texto={atual!.value!} rotulo={c.label} />}
        {c.revealable && preenchido && (
          <button type="button" onClick={() => void revelar()} disabled={revelando} className="inline-flex items-center gap-1.5 text-sm text-paper-500 hover:text-paper-50">
            {revelado !== null ? <EyeOff aria-hidden className="h-3.5 w-3.5" /> : <Eye aria-hidden className="h-3.5 w-3.5" />}
            {revelando ? 'Abrindo…' : revelado !== null ? 'Esconder' : 'Mostrar'}
          </button>
        )}
        {atual?.set && (
          <button type="button" onClick={() => aoApagar(!apagando)} className="inline-flex items-center gap-1.5 text-sm text-paper-500 hover:text-bad">
            <Trash2 aria-hidden className="h-3.5 w-3.5" /> {apagando ? 'Não apagar' : 'Apagar este valor'}
          </button>
        )}
      </div>
    </div>
  );
}

/** O que seria enviado ao Bling para a nota mais recente (ou um exemplo), sem enviar nada: para o contador conferir. */
function PreviaDaNotaFiscal() {
  const [previa, setPrevia] = useState<PreviaDaNota | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  async function abrir() {
    setAbrindo(true);
    setErro(null);
    try {
      setPrevia(await previewNfse());
    } catch (e) {
      setErro(mensagem(e, 'Não consegui montar a prévia.'));
    } finally {
      setAbrindo(false);
    }
  }
  return (
    <section className="cartao mt-6 p-6" aria-label="Prévia da nota">
      <h2 className="text-xl">Antes da primeira nota</h2>
      <p className="mt-1.5 max-w-3xl text-paper-300">
        Mostra exatamente o que o Tramo mandaria ao Bling, sem mandar nada. Leve ao contador para conferir a descrição, o código do serviço e os valores. Em homologação só sai nota até o valor máximo; acima disso a nota fica travada e vira pendência.
      </p>
      <p className="mt-2 max-w-3xl text-sm text-warn">
        O formato do pedido ao Bling foi montado a partir das mensagens de validação do próprio Bling e só será confirmado na primeira emissão. O cancelamento da nota ainda é feito à mão no Bling (vira pendência).
      </p>
      <button type="button" onClick={() => void abrir()} disabled={abrindo} className="botao-discreto mt-4">
        {abrindo ? 'Montando…' : previa ? 'Montar de novo' : 'Ver o que seria enviado ao Bling'}
      </button>
      {erro && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}
      {previa && (
        <div className="mt-4">
          <p className="text-sm text-paper-300">
            {previa.source === 'sample' ? 'Ainda não há nota: este é um exemplo.' : 'A nota mais recente do sistema.'} Ambiente {previa.environment}
            {previa.max_cents ? `, máximo R$ ${(Number(previa.max_cents) / 100).toFixed(2).replace('.', ',')}` : ', sem máximo'}.{' '}
            {previa.blocked ? <strong className="font-medium text-warn">Esta nota passaria do máximo e NÃO sairia.</strong> : null}
          </p>
          <pre className="num mt-3 max-h-[420px] overflow-auto rounded-lg border border-ink-700 bg-ink-950/60 p-4 text-[12.5px] leading-relaxed text-paper-100">{JSON.stringify(previa.body, null, 2)}</pre>
        </div>
      )}
    </section>
  );
}

/** A página é recriada quando a integração muda (o que foi gravado numa não pode aparecer na outra). */
export default function IntegrationDetail() {
  const { provider = '' } = useParams();
  return <Detalhe key={provider} provider={provider} />;
}

function Detalhe({ provider }: { provider: string }) {
  const { data, error, recarregar } = useAsync((s) => getIntegration(provider, s), `integracao:${provider}`);
  const [local, setLocal] = useState<Integracao | null>(null);
  const integ = local ?? data;
  useTitulo(integ?.label ?? 'Integração');

  const [trocando, setTrocando] = useState<AmbienteDeIntegracao | null>(null);
  const [confirmacao, setConfirmacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [teste, setTeste] = useState<{ ok: boolean | null; message: string } | null>(null);
  const [testando, setTestando] = useState(false);

  const voltar = (
    <Link to="/integracoes" className="mb-8 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
      <ArrowLeft aria-hidden className="h-4 w-4" /> Integrações
    </Link>
  );
  if (error) {
    return (
      <>
        {voltar}
        {error instanceof ApiError && error.code === 'INTEGRATION-NOT-FOUND' ? <h1 className="text-[34px] leading-tight">Essa integração não existe.</h1> : <ErroTela erro={error} aoTentar={recarregar} />}
      </>
    );
  }
  if (!integ) {
    return (
      <>
        {voltar}
        <div aria-busy="true" aria-label="Carregando a integração" className="space-y-4">
          <Esqueleto className="h-9 w-72" />
          <Esqueleto className="h-40 w-full" />
        </div>
      </>
    );
  }

  async function trocar(novo: AmbienteDeIntegracao) {
    setSalvando(true);
    setErro(null);
    try {
      setLocal(await putIntegrationEnvironment(integ!.provider, novo, novo === 'producao'));
      setTrocando(null);
      setConfirmacao('');
      setTeste(null);
    } catch (e) {
      setErro(mensagem(e, 'Não consegui trocar o ambiente.'));
    } finally {
      setSalvando(false);
    }
  }

  async function testar() {
    setTestando(true);
    setTeste(null);
    try {
      setTeste(await testIntegration(integ!.provider));
    } catch (e) {
      setTeste({ ok: false, message: mensagem(e, 'Não consegui testar.') });
    } finally {
      setTestando(false);
    }
  }

  return (
    <>
      {voltar}
      <header>
        <p className="rotulo">Integração</p>
        <h1 className="mt-3 text-[34px] leading-tight">{integ.label}</h1>
        <p className="mt-2 max-w-2xl text-paper-300">{integ.description}</p>
      </header>

      <section className="cartao mt-8 p-6" aria-label="Ambiente em uso">
        <h2 className="text-xl">Ambiente em uso</h2>
        <p className="mt-1.5 text-paper-300">É o que o Tramo usa agora. Cada ambiente tem as próprias credenciais, abaixo.</p>
        <div role="radiogroup" aria-label="Ambiente em uso" className="mt-4 grid gap-3 sm:grid-cols-3">
          {integ.allowed_environments.map((a) => {
            const ativo = integ.environment === a;
            return (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={ativo}
                disabled={salvando}
                onClick={() => {
                  if (ativo) return;
                  setErro(null);
                  if (a === 'producao') setTrocando(a);
                  else void trocar(a);
                }}
                className={`rounded-lg border p-4 text-left transition-colors ${ativo ? 'border-tramo-400 bg-tramo-400/10' : 'border-ink-700 hover:border-ink-600 hover:bg-ink-800'}`}
              >
                <span className="flex items-center justify-between gap-2 font-medium text-paper-50">
                  {NOME_DO_AMBIENTE[a]}
                  {ativo && <Chip tom="marca">Em uso</Chip>}
                </span>
                <span className="mt-1.5 block text-sm leading-relaxed text-paper-300">{EXPLICA_AMBIENTE[a]}</span>
              </button>
            );
          })}
        </div>
        {integ.legacy && integ.environment !== 'simulado' && (
          <p className="mt-4 text-sm text-warn">Hoje esta integração usa as variáveis do servidor (.env). Ao gravar qualquer campo aqui, os valores passam a ficar guardados pelo painel, separados por ambiente.</p>
        )}
        {erro && (
          <p role="alert" className="mt-4 text-sm text-bad">
            {erro}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void testar()} disabled={testando} className="botao-discreto">
            <PlugZap aria-hidden className="h-4 w-4" /> {testando ? 'Testando…' : 'Testar o ambiente em uso'}
          </button>
          {teste && (
            <span role="status" className={`text-sm ${teste.ok === true ? 'text-ok' : teste.ok === false ? 'text-bad' : 'text-paper-300'}`}>
              {teste.message}
            </span>
          )}
        </div>
      </section>

      {integ.provider === 'nfse' && <PreviaDaNotaFiscal />}

      {integ.provider === 'bling' && (
        <div className="mt-6">
          <p className="mb-2 text-sm text-paper-500">A conexão (autorização no Bling) vale para o ambiente em uso: homologação e produção guardam cada uma o seu token.</p>
          <BlingConexao />
        </div>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <CartaoDeCredenciais integ={integ} ambiente="homologacao" aoMudar={setLocal} />
        <CartaoDeCredenciais integ={integ} ambiente="producao" aoMudar={setLocal} />
      </div>

      <Dialogo aberto={trocando === 'producao'} aoFechar={() => { setTrocando(null); setConfirmacao(''); }} titulo="Usar a produção?" ocupado={salvando}>
        <div className="space-y-4">
          <p className="text-paper-300">{EXPLICA_AMBIENTE.producao}</p>
          <label htmlFor="confirma-producao" className="rotulo block">
            Para confirmar, escreva PRODUCAO
          </label>
          <input id="confirma-producao" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="off" className="campo w-full" />
          {erro && (
            <p role="alert" className="text-sm text-bad">
              {erro}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => { setTrocando(null); setConfirmacao(''); }} disabled={salvando} className="botao-discreto">
              Cancelar
            </button>
            <button type="button" onClick={() => void trocar('producao')} disabled={salvando || confirmacao.trim().toUpperCase().replace('Ç', 'C').replace('Ã', 'A') !== 'PRODUCAO'} className="botao-primario">
              {salvando ? 'Trocando…' : 'Usar a produção'}
            </button>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
