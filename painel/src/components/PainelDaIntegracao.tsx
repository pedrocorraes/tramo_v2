import { useState } from 'react';
import { Eye, EyeOff, PlugZap, Trash2 } from 'lucide-react';
import {
  ApiError,
  blingLinkDeRedirecionamento,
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
import { lerReais, paraCampo } from '../lib/format';
import { EXPLICA_AMBIENTE, NOME_DO_AMBIENTE } from '../lib/integracoes';
import { Aba, Abas, useAbas, type ItemDeAba } from './Abas';
import { BlingConexao } from './BlingConexao';
import { BotaoCopiar } from './BotaoCopiar';
import { Chip } from './Chip';
import { Dialogo } from './Dialogo';
import { PedidoDeTeste } from './PedidoDeTeste';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

type AmbienteComCredencial = 'homologacao' | 'producao';

/** O que está gravado, como se escreve no campo (dinheiro: de centavos para reais). */
const noCampo = (c: CampoDeIntegracao, valor: string | undefined) => (c.kind === 'money' && valor && /^\d+$/.test(valor) ? paraCampo(Number(valor)) : valor ?? '');

/** As credenciais de UM ambiente: o que já está preenchido e o que se digita agora. Segredo nunca volta do servidor. */
function CartaoDeCredenciais({ integ, ambiente, aoMudar, titulo, recolhidos = [] }: { integ: Integracao; ambiente: AmbienteComCredencial; aoMudar: (i: Integracao) => void; titulo?: string; /** campos que já vêm preenchidos: ficam fechados */ recolhidos?: string[] }) {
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
  const errados: string[] = [];
  for (const c of campos) {
    if (apagar[c.key]) mudancas[c.key] = null;
    else if (digitado[c.key] !== undefined && digitado[c.key] !== (c.secret ? '' : noCampo(c, valores[c.key]?.value))) {
      const centavos = c.kind === 'money' ? lerReais(digitado[c.key]) : null;
      if (centavos === undefined) errados.push(c.label);
      mudancas[c.key] = typeof centavos === 'number' ? String(centavos) : digitado[c.key].trim();
    }
  }
  const total = Object.keys(mudancas).length;

  async function salvar() {
    if (errados.length > 0) {
      setErro(`${errados[0]}: digite o valor em reais, por exemplo 5,00.`);
      return;
    }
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

  // as seções do provedor (no Mercado Pago: aplicação e usuários de teste) viram abas
  const secoes = [...new Set(campos.map((c) => c.section ?? ''))];
  const [secao, setSecao] = useAbas(secoes, { noEndereco: false });
  const visiveis = campos.filter((c) => !recolhidos.includes(c.key) && (c.section ?? '') === secao);
  // da segunda seção em diante, enche a primeira coluna antes da segunda (vendedor de um lado, comprador do outro)
  const emColunas = secoes.indexOf(secao) > 0;

  // função que desenha, não componente: assim o campo não perde o que se digita a cada tecla
  function campo(c: CampoDeIntegracao) {
    return (
      <div key={c.key} className="min-w-0">
        <Campo key={`${c.key}:${valores[c.key]?.hint ?? ''}`} provider={integ.provider} c={c} atual={valores[c.key]} ambiente={ambiente} digitado={digitado[c.key]} apagando={!!apagar[c.key]} aoDigitar={(v) => setDigitado({ ...digitado, [c.key]: v })} aoApagar={(v) => setApagar({ ...apagar, [c.key]: v })} />
      </div>
    );
  }

  return (
    <section className="cartao p-5" aria-label={titulo ?? `Credenciais de ${NOME_DO_AMBIENTE[ambiente]}`}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-lg">{titulo ?? `Credenciais de ${NOME_DO_AMBIENTE[ambiente].toLowerCase()}`}</h2>
        {emUso && !titulo && <Chip tom="marca">Em uso</Chip>}
        {faltam.length > 0 && <p className="text-sm text-warn">Falta preencher: {faltam.map((k) => integ.fields.find((f) => f.key === k)?.label ?? k).join(', ')}.</p>}
      </div>
      {secoes.length > 1 && <Abas rotulo="Grupos de campos" className="mt-2" itens={secoes.map((x) => ({ id: x, nome: x || 'Gerais' }))} atual={secao} aoEscolher={setSecao} />}
      <div className={`mt-4 grid items-start gap-x-6 gap-y-4 md:grid-cols-2 ${emColunas ? 'md:grid-flow-col' : ''}`} style={emColunas ? { gridTemplateRows: `repeat(${Math.ceil(visiveis.length / 2)}, auto)` } : undefined}>
        {visiveis.map(campo)}
      </div>
      {recolhidos.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-paper-300 hover:text-paper-50">Servidor de envio e remetente (já vêm preenchidos)</summary>
          <div className="mt-4 grid items-start gap-x-6 gap-y-4 md:grid-cols-2">{campos.filter((c) => recolhidos.includes(c.key)).map(campo)}</div>
        </details>
      )}
      {/* sempre à vista: não é preciso rolar até o fim para gravar */}
      <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 flex flex-wrap items-center gap-3 rounded-b-xl border-t border-ink-700 bg-ink-850 px-5 py-3">
        <button type="button" onClick={() => void salvar()} disabled={enviando || total === 0} className="botao-primario !py-2">
          {enviando ? 'Gravando…' : total > 0 ? `Gravar (${total} ${total === 1 ? 'campo' : 'campos'})` : 'Gravar'}
        </button>
        {erro && (
          <p role="alert" className="text-sm text-bad">
            {erro}
          </p>
        )}
        {ok && total === 0 && (
          <p role="status" className="text-sm text-ok">
            Gravado.
          </p>
        )}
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
          inputMode={c.kind === 'number' ? 'numeric' : c.kind === 'money' ? 'decimal' : c.kind === 'email' ? 'email' : undefined}
          value={digitado ?? (c.secret ? '' : noCampo(c, atual?.value))}
          onChange={(e) => aoDigitar(e.target.value)}
          placeholder={c.secret ? (preenchido ? 'Digite para trocar' : 'Cole aqui') : c.default ? `Padrão: ${noCampo(c, c.default)}` : ''}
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
      {/* a ajuda recolhida e os botões do campo dividem a mesma linha */}
      <div className="mt-1 flex flex-wrap items-start gap-x-4 gap-y-1">
      {(c.help?.length ?? 0) > 90 ? (
        <details className="open:basis-full">
          <summary className="cursor-pointer text-[13px] text-paper-500 hover:text-paper-100">Onde encontrar e para que serve</summary>
          <p className="mt-1 text-sm leading-relaxed text-paper-500">{c.help}</p>
        </details>
      ) : (
        c.help && <p className="basis-full text-[13px] text-paper-500">{c.help}</p>
      )}
        {copiavel && <BotaoCopiar texto={atual!.value!} rotulo={c.label} />}
        {c.revealable && preenchido && (
          <button type="button" onClick={() => void revelar()} disabled={revelando} className="inline-flex items-center gap-1.5 text-[13px] text-paper-500 hover:text-paper-50">
            {revelado !== null ? <EyeOff aria-hidden className="h-3.5 w-3.5" /> : <Eye aria-hidden className="h-3.5 w-3.5" />}
            {revelando ? 'Abrindo…' : revelado !== null ? 'Esconder' : 'Mostrar'}
          </button>
        )}
        {atual?.set && (
          <button type="button" onClick={() => aoApagar(!apagando)} className="inline-flex items-center gap-1.5 text-[13px] text-paper-500 hover:text-bad">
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
    <section className="cartao p-5" aria-label="Prévia da nota">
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

/**
 * O e-mail não tem ambiente para escolher: fora da produção vai tudo para a caixa de testes e nada se cadastra;
 * na produção pede a conta que envia. Depois de gravar, a senha é conferida sozinha.
 */
function PainelDoEmail({ integ, aoMudar }: { integ: Integracao; aoMudar: (i: Integracao) => void }) {
  const [teste, setTeste] = useState<{ ok: boolean | null; message: string } | null>(null);
  const [testando, setTestando] = useState(false);
  const modo = integ.email_mode;

  async function testar() {
    setTestando(true);
    setTeste(null);
    try {
      setTeste(await testIntegration(integ.provider));
    } catch (e) {
      setTeste({ ok: false, message: mensagem(e, 'Não consegui testar.') });
    } finally {
      setTestando(false);
    }
  }

  const botao = (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => void testar()} disabled={testando} className="botao-discreto">
        <PlugZap aria-hidden className="h-4 w-4" /> {testando ? 'Testando…' : 'Testar o envio'}
      </button>
      {teste && (
        <span role="status" className={`text-sm ${teste.ok === true ? 'text-ok' : teste.ok === false ? 'text-bad' : 'text-paper-300'}`}>
          {teste.message}
        </span>
      )}
    </div>
  );

  if (modo !== 'producao') {
    return (
      <section className="cartao p-6" aria-label="Envio de e-mail">
        <h2 className="text-xl">Nada a cadastrar</h2>
        <p className="mt-1.5 max-w-3xl text-paper-300">
          {modo === 'mailpit'
            ? 'Neste servidor os e-mails vão para a caixa de testes e não chegam a ninguém. A conta que envia de verdade é cadastrada no painel do servidor de produção.'
            : 'Desenvolvimento: o envio é simulado e nenhum e-mail sai.'}
        </p>
        {modo === 'mailpit' && (
          <a href="/mailpit/" target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-tramo-400 underline">
            Abrir a caixa de testes
          </a>
        )}
        {modo === 'mailpit' && botao}
      </section>
    );
  }

  return (
    <>
      <section className="cartao p-6" aria-label="Envio de e-mail">
        <h2 className="text-xl">{integ.email_ready ? 'Pronto para enviar' : 'Falta a conta que envia'}</h2>
        <p className="mt-1.5 max-w-3xl text-paper-300">
          {integ.server_account && !integ.values.producao.smtp_user?.set
            ? `O servidor já tem uma conta de envio (${integ.server_account}). Preencha abaixo só se quiser usar outra para os avisos de cobrança.`
            : 'Informe o e-mail que envia e a senha dele. O resto o sistema monta.'}
        </p>
        {botao}
      </section>
      <div className="mt-6">
        <CartaoDeCredenciais integ={integ} ambiente="producao" titulo="Conta que envia" recolhidos={['smtp_host', 'smtp_port', 'from_address']} aoMudar={(i) => { aoMudar(i); void testar(); }} />
      </div>
    </>
  );
}

/**
 * Tudo o que se configura numa integração: o ambiente em uso, as credenciais e, no Bling, a conexão e o pedido de teste.
 * Usado na página da integração e no assistente de configuração (que passa `somente` para mostrar só as credenciais do
 * ambiente daquele servidor).
 */
export function PainelDaIntegracao(props: PropsDoPainel) {
  return props.integ.provider === 'email' ? <PainelDoEmail integ={props.integ} aoMudar={props.aoMudar} /> : <PainelComAmbientes {...props} />;
}

type PropsDoPainel = { integ: Integracao; aoMudar: (i: Integracao) => void; somente?: AmbienteComCredencial };

function PainelComAmbientes({ integ, aoMudar, somente }: PropsDoPainel) {
  const [trocando, setTrocando] = useState<AmbienteDeIntegracao | null>(null);
  const [confirmacao, setConfirmacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [teste, setTeste] = useState<{ ok: boolean | null; message: string } | null>(null);
  const [testando, setTestando] = useState(false);
  const [conexoes, setConexoes] = useState(0);

  const producaoPermitida = integ.allowed_environments.includes('producao');
  // Fora da produção, o cartão de produção só aparece se já houver algo gravado, para poder apagar.
  const comHomologacao = somente !== 'producao';
  const comProducao = somente !== 'homologacao' && (producaoPermitida || Object.values(integ.values.producao).some((v) => v.set));
  const doisAmbientes = comHomologacao && comProducao;
  const bling = integ.provider === 'bling';
  const abas: ItemDeAba<string>[] = [
    ...(comHomologacao ? [{ id: 'homologacao', nome: doisAmbientes ? 'Credenciais de homologação' : 'Credenciais' }] : []),
    ...(comProducao ? [{ id: 'producao', nome: doisAmbientes ? 'Credenciais de produção' : 'Credenciais' }] : []),
    ...(bling ? [{ id: 'conexao', nome: 'Conexão' }, { id: 'pedido', nome: 'Pedido de teste' }] : []),
    ...(integ.provider === 'nfse' ? [{ id: 'previa', nome: 'Antes da primeira nota' }] : []),
  ];
  const emUso = integ.environment === 'producao' && comProducao ? 'producao' : abas[0]?.id;
  // no Bling com as credenciais já preenchidas, o que falta fazer é conectar
  const faltaNoEmUso = integ.environment === 'simulado' ? true : (integ.missing[integ.environment]?.length ?? 0) > 0;
  const [aba, setAba] = useAbas(abas.map((x) => x.id), { inicial: bling && !faltaNoEmUso ? 'conexao' : emUso });

  async function trocar(novo: AmbienteDeIntegracao) {
    setSalvando(true);
    setErro(null);
    try {
      aoMudar(await putIntegrationEnvironment(integ.provider, novo, novo === 'producao'));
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
      setTeste(await testIntegration(integ.provider));
    } catch (e) {
      setTeste({ ok: false, message: mensagem(e, 'Não consegui testar.') });
    } finally {
      setTestando(false);
    }
  }

  return (
    <>
      <section className="cartao flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3" aria-label="Ambiente em uso">
        <h2 className="text-base">Ambiente em uso</h2>
        <div role="radiogroup" aria-label="Ambiente em uso" className="flex gap-1 rounded-lg border border-ink-700 p-1">
          {integ.allowed_environments.map((a) => {
            const ativo = integ.environment === a && !integ.production_blocked;
            return (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={ativo}
                disabled={salvando}
                title={EXPLICA_AMBIENTE[a]}
                onClick={() => {
                  if (ativo) return;
                  setErro(null);
                  if (a === 'producao') setTrocando(a);
                  else void trocar(a);
                }}
                className={`rounded-md px-4 py-1.5 font-medium transition-colors ${ativo ? 'bg-tramo-400 text-ink-950' : 'text-paper-300 hover:bg-ink-800 hover:text-paper-50'}`}
              >
                {NOME_DO_AMBIENTE[a]}
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {teste && (
            <span role="status" className={`text-sm ${teste.ok === true ? 'text-ok' : teste.ok === false ? 'text-bad' : 'text-paper-300'}`}>
              {teste.message}
            </span>
          )}
          <button type="button" onClick={() => void testar()} disabled={testando} className="botao-discreto !py-2">
            <PlugZap aria-hidden className="h-4 w-4" /> {testando ? 'Testando…' : 'Testar o ambiente em uso'}
          </button>
        </div>
        <p className="w-full text-[13px] text-paper-500">
          {integ.environment === 'simulado' || integ.production_blocked ? EXPLICA_AMBIENTE.simulado : EXPLICA_AMBIENTE[integ.environment]}
          {!producaoPermitida && ' A produção se configura no painel do servidor de produção.'}
        </p>
        {integ.production_blocked && (
          <p role="alert" className="w-full text-sm text-warn">
            A produção estava escolhida para esta integração, mas este servidor não é o de produção. Por segurança ela está no simulado. Escolha Simulado ou Homologação para confirmar.
          </p>
        )}
        {integ.legacy && integ.environment !== 'simulado' && (
          <p className="w-full text-sm text-warn">Hoje esta integração usa as variáveis do servidor (.env). Ao gravar qualquer campo aqui, os valores passam a ficar guardados pelo painel, separados por ambiente.</p>
        )}
        {erro && (
          <p role="alert" className="w-full text-sm text-bad">
            {erro}
          </p>
        )}
      </section>

      {abas.length > 1 && <Abas rotulo="O que configurar" className="mt-3" itens={abas} atual={aba} aoEscolher={setAba} />}

      {comHomologacao && (
        <Aba ativa={aba === 'homologacao'} className="mt-3">
          <CartaoDeCredenciais integ={integ} ambiente="homologacao" aoMudar={aoMudar} />
        </Aba>
      )}
      {comProducao && (
        <Aba ativa={aba === 'producao'} className="mt-3">
          <CartaoDeCredenciais integ={integ} ambiente="producao" aoMudar={aoMudar} />
        </Aba>
      )}
      {integ.provider === 'nfse' && (
        <Aba ativa={aba === 'previa'} className="mt-3">
          <PreviaDaNotaFiscal />
        </Aba>
      )}
      {bling && (
        <>
          <Aba ativa={aba === 'conexao'} className="mt-3">
            <div className="cartao space-y-4 p-5">
              <div>
                <p className="rotulo">Link de redirecionamento</p>
                <p className="mt-1 text-sm text-paper-300">Cadastre no aplicativo do Bling, em Dados básicos. É fixo para este servidor e conclui a conexão sozinho.</p>
                <p className="mt-2 flex flex-wrap items-center gap-3">
                  <span className="num break-all text-sm text-paper-100">{blingLinkDeRedirecionamento()}</span>
                  <BotaoCopiar texto={blingLinkDeRedirecionamento()} rotulo="o link de redirecionamento" />
                </p>
              </div>
              <div className="border-t border-ink-700 pt-4">
                <BlingConexao key={integ.environment} aoMudar={() => { setConexoes((n) => n + 1); aoMudar(integ); }} />
                <p className="mt-3 text-[13px] text-paper-500">A autorização vale para o ambiente em uso: homologação e produção guardam cada uma o seu token.</p>
              </div>
            </div>
          </Aba>
          <Aba ativa={aba === 'pedido'}>
            <PedidoDeTeste key={`${integ.environment}:${conexoes}`} />
          </Aba>
        </>
      )}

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
