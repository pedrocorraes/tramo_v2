import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  ApiError,
  getDraft,
  getImpact,
  getPlan,
  listPlans,
  patchDraft,
  patchPlan,
  publishDraft,
  setTargets,
  type Impact,
  type Plan,
  type PlanPatch,
  type PublishBody,
  type Version,
} from '../lib/api';
import { lerReais, porMes, reais } from '../lib/format';
import { PASSOS } from '../lib/passos';
import { formDoRascunho, montarPedido, validar, type Form } from '../lib/rascunho';
import { useAsync } from '../lib/useAsync';
import { skuPodeGravar, useSku } from '../lib/useSku';
import { useTitulo } from '../lib/titulo';
import { ErroTela, Esqueleto } from '../components/Estados';
import { CampoPreco, LinhaFuncao, LinhaLimite } from '../components/editor/Campos';
import { CampoSku } from '../components/editor/CampoSku';
import { Avisos, ListaDeMudancas } from '../components/editor/Impacto';
import { Passos } from '../components/editor/Passos';
import { PublicarDialogo } from '../components/editor/PublicarDialogo';

/** O botão "Editar" de uma linha da revisão: leva ao passo em que aquilo se corrige. */
function Editar({ aoClicar, oque }: { aoClicar: () => void; oque: string }) {
  return (
    <button type="button" onClick={aoClicar} className="justify-self-start text-sm text-tramo-300 underline underline-offset-2 hover:text-tramo-200 sm:justify-self-end">
      Editar<span className="sr-only"> {oque}</span>
    </button>
  );
}

function Mensagem({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-[14px] text-bad">
      {children}
    </p>
  );
}

/**
 * Passos 2 a 4 do cadastro de um plano novo: preço, limites e funções, revisar e publicar. O plano e o rascunho já existem
 * (nasceram no passo 1); cada "Avançar" salva o rascunho. Sair no meio não perde nada: o cartão do plano tem "Continuar
 * cadastro" e volta para cá.
 */
export default function PlanSetup() {
  const { code = '' } = useParams();
  const [busca, setBusca] = useSearchParams();
  const navigate = useNavigate();

  const carga = useAsync(async (signal) => {
    const plano = await getPlan(code, signal);
    const [rascunho, todos] = await Promise.all([
      plano.draft ? getDraft(code, signal) : Promise.resolve<Version | null>(null),
      plano.kind === 'pack' ? listPlans(signal) : Promise.resolve<Plan[]>([]),
    ]);
    return { plano, rascunho, todos };
  }, `cadastro:${code}`);

  const [plano, setPlano] = useState<Plan | null>(null);
  const [rascunho, setRascunho] = useState<Version | null>(null);
  const [planosDestino, setPlanosDestino] = useState<Plan[]>([]);
  const [base, setBase] = useState<Form | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [destinos, setDestinos] = useState<string[]>([]);
  const [destinosBase, setDestinosBase] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [impacto, setImpacto] = useState<Impact | null>(null);
  const [impactoErro, setImpactoErro] = useState<Error | null>(null);
  const [publicarAberto, setPublicarAberto] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [erroPublicar, setErroPublicar] = useState<string | null>(null);
  // passo 1: o que se pode rever e corrigir (nome e os SKUs dos ciclos que já existem)
  const [nome, setNome] = useState('');
  const [skuM, setSkuM] = useState('');
  const [skuA, setSkuA] = useState('');
  const [estM, tentarM] = useSku(skuM, code, plano?.bling_skus.monthly ?? null);
  const [estA, tentarA] = useSku(skuA, code, plano?.bling_skus.annual ?? null);

  useEffect(() => {
    const d = carga.data;
    if (!d) return;
    setPlano(d.plano);
    setNome(d.plano.name);
    setSkuM(d.plano.bling_skus.monthly?.sku ?? '');
    setSkuA(d.plano.bling_skus.annual?.sku ?? '');
    setRascunho(d.rascunho);
    setPlanosDestino(d.todos.filter((p) => p.kind === 'plan'));
    const f = d.rascunho ? formDoRascunho(d.rascunho) : null;
    setBase(f);
    setForm(f);
    setDestinos([...d.plano.targets].sort());
    setDestinosBase([...d.plano.targets].sort());
  }, [carga.data]);

  const ehPacote = plano?.kind === 'pack';
  useTitulo(plano ? `Cadastro de ${plano.name}` : 'Cadastro de plano');

  // os ciclos que este item vende: os que têm SKU no Bling (escolhidos no passo 1)
  const vendeMensal = !!plano && (plano.bling_skus.monthly !== null || plano.bling_skus.annual === null);
  const vendeAnual = !!plano && (plano.bling_skus.annual !== null || plano.bling_skus.monthly === null);

  const passoPedido = Number(busca.get('passo'));
  const erros = useMemo(() => (form ? validar(form) : null), [form]);

  const recursos = rascunho?.resources ?? [];
  const funcoes = recursos.filter((r) => r.kind === 'feature');
  const limites = recursos.filter((r) => r.kind === 'limit');

  // sem ?passo= (ou com um inválido): o primeiro passo que ainda falta
  const passoInicial = (() => {
    if (!form) return 2;
    const semPreco = (vendeMensal && !(typeof lerReais(form.mensal) === 'number')) || (vendeAnual && !(typeof lerReais(form.anual) === 'number'));
    if (semPreco) return 2;
    const faltaLimite = limites.some((l) => !form.limites[l.key] || (!form.limites[l.key].semLimite && form.limites[l.key].texto.trim() === ''));
    if (!ehPacote && faltaLimite) return 3;
    return 4;
  })();
  const passo = passoPedido >= 1 && passoPedido <= 4 ? passoPedido : passoInicial;
  useEffect(() => {
    if (form && !(passoPedido >= 1 && passoPedido <= 4)) setBusca({ passo: String(passoInicial) }, { replace: true });
  }, [form, passoPedido, passoInicial, setBusca]);

  // o impacto só se pede na hora de revisar (depois de tudo salvo)
  useEffect(() => {
    if (passo !== 4 || !rascunho) return;
    let vivo = true;
    setImpacto(null);
    setImpactoErro(null);
    getImpact(code)
      .then((i) => vivo && setImpacto(i))
      .catch((e: unknown) => vivo && setImpactoErro(e instanceof Error ? e : new Error(String(e))));
    return () => {
      vivo = false;
    };
  }, [passo, rascunho?.number, code, rascunho]);

  const irPara = (n: number) => setBusca({ passo: String(n) });

  /** Salva o que mudou no rascunho (e nos destinos, no pacote). Devolve se deu certo. */
  async function salvarRascunho(): Promise<boolean> {
    if (!form || !base || !rascunho || !erros || erros.total > 0) return false;
    setSalvando(true);
    setErro(null);
    try {
      const pedido = montarPedido(base, form, rascunho.resources);
      if (pedido) {
        const novo = await patchDraft(code, pedido);
        setRascunho(novo);
        const f = formDoRascunho(novo);
        setBase(f);
        setForm(f);
      }
      if (ehPacote && JSON.stringify(destinos) !== JSON.stringify(destinosBase)) {
        const atual = await setTargets(code, destinos);
        setPlano(atual);
        setDestinosBase([...atual.targets].sort());
      }
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function avancar(para: number) {
    if (await salvarRascunho()) irPara(para);
  }

  async function publicar(corpo: PublishBody) {
    setPublicando(true);
    setErroPublicar(null);
    try {
      const r = await publishDraft(code, corpo);
      navigate(`/planos/${encodeURIComponent(code)}`, { state: { publicado: { numero: r.number, anterior: r.previous_number, pacote: ehPacote } } });
    } catch (e) {
      setErroPublicar(e instanceof ApiError && e.requestId ? `${e.message} (código ${e.requestId})` : e instanceof Error ? e.message : 'Não consegui publicar.');
      setPublicando(false);
    }
  }

  if (carga.error) {
    const naoExiste = carga.error instanceof ApiError && carga.error.code === 'PLAN-NOT-FOUND';
    return (
      <>
        <Link to="/planos" className="mb-8 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
          <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
        </Link>
        {naoExiste ? <h1 className="text-[34px] leading-tight">Este plano não existe.</h1> : <ErroTela erro={carga.error} aoTentar={carga.recarregar} />}
      </>
    );
  }
  if (!plano || !form || !base || !erros) {
    if (plano && !rascunho && carga.data) {
      return (
        <>
          <Link to="/planos" className="mb-8 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
            <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
          </Link>
          <h1 className="text-[34px] leading-tight">{plano.name}</h1>
          <p className="mt-3 max-w-xl text-paper-300">
            {plano.published
              ? `O cadastro deste ${ehPacote ? 'pacote' : 'plano'} já terminou: a versão ${plano.published.number} está publicada. Para mudar alguma coisa, use o editor.`
              : `Este ${ehPacote ? 'pacote' : 'plano'} não tem rascunho aberto. Abra o editor para continuar.`}
          </p>
          <Link to={`/planos/${encodeURIComponent(code)}/editar`} className="botao-primario mt-6">
            Abrir o editor
          </Link>
        </>
      );
    }
    return (
      <div aria-busy="true" aria-label="Carregando o cadastro">
        <Esqueleto className="h-4 w-32" />
        <Esqueleto className="mt-8 h-9 w-72" />
        <Esqueleto className="mt-10 h-40 w-full" />
      </div>
    );
  }

  if (plano.published) {
    return (
      <>
        <Link to="/planos" className="mb-8 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
          <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
        </Link>
        <h1 className="text-[34px] leading-tight">{plano.name}</h1>
        <p className="mt-3 max-w-xl text-paper-300">O cadastro deste {ehPacote ? 'pacote' : 'plano'} já terminou: a versão {plano.published.number} está publicada. Para mudar alguma coisa, use o editor.</p>
        <Link to={`/planos/${encodeURIComponent(code)}/editar`} className="botao-primario mt-6">
          Abrir o editor
        </Link>
      </>
    );
  }

  const rotulo = ehPacote ? 'pacote' : 'plano';
  const mensal = lerReais(form.mensal);
  const anual = lerReais(form.anual);
  let ajudaAnual: string | undefined;
  if (typeof anual === 'number' && anual > 0) {
    ajudaAnual = `${reais(porMes(anual))} por mês`;
    if (typeof mensal === 'number' && mensal > 0) {
      const economia = Math.round((1 - anual / (mensal * 12)) * 100);
      ajudaAnual += economia > 0 ? `, ${economia}% a menos que pagar mês a mês.` : economia < 0 ? '. Atenção: fica mais caro que 12 meses no mensal.' : '. Igual a 12 meses no mensal.';
    }
  }
  // cada ciclo vendido precisa de preço; o que não se vende fica sem preço
  const precoFalta = (vendeMensal && !(typeof mensal === 'number' && mensal > 0)) || (vendeAnual && !(typeof anual === 'number' && anual > 0));
  const limiteFalta = limites.some((l) => {
    const v = form.limites[l.key];
    return !v || (!v.semLimite && v.texto.trim() === '');
  });
  const pacoteVazio = ehPacote && !limites.some((l) => Number(form.limites[l.key]?.texto.trim() || 0) > 0);
  const semDestino = ehPacote && destinos.length === 0;
  const sujoPreco = JSON.stringify([form.mensal, form.anual]) !== JSON.stringify([base.mensal, base.anual]);

  const passos = PASSOS;

  // ---- passo 1: rever e corrigir o nome e os SKUs ----
  const nomeErro = nome.trim() === '' ? 'Dê um nome.' : nome.trim().length > 80 ? 'O nome pode ter até 80 caracteres.' : undefined;
  const skuMSalvo = plano.bling_skus.monthly?.sku ?? '';
  const skuASalvo = plano.bling_skus.annual?.sku ?? '';
  const skuMErro = plano.bling_skus.monthly && skuM.trim() === '' ? 'O ciclo mensal precisa de um SKU. Para deixar de vender nele, use o editor completo.' : undefined;
  const skuAErro =
    plano.bling_skus.annual && skuA.trim() === ''
      ? 'O ciclo anual precisa de um SKU. Para deixar de vender nele, use o editor completo.'
      : skuM.trim() !== '' && skuM.trim().toLowerCase() === skuA.trim().toLowerCase()
        ? 'É o mesmo SKU do ciclo mensal. Cada ciclo tem o seu serviço no Bling.'
        : undefined;
  const sujoId = nome.trim() !== plano.name || skuM.trim() !== skuMSalvo || skuA.trim() !== skuASalvo;
  const idOk = !nomeErro && !skuMErro && !skuAErro && skuPodeGravar(estM) && skuPodeGravar(estA);

  async function salvarIdentificacao(): Promise<boolean> {
    if (!plano || !idOk) return false;
    const corpo: PlanPatch = {};
    if (nome.trim() !== plano.name) corpo.name = nome.trim();
    const skus: NonNullable<PlanPatch['bling_skus']> = {};
    if (skuM.trim() !== skuMSalvo) skus.monthly = skuM.trim();
    if (skuA.trim() !== skuASalvo) skus.annual = skuA.trim();
    if (Object.keys(skus).length > 0) corpo.bling_skus = skus;
    if (Object.keys(corpo).length === 0) return true;
    setSalvando(true);
    setErro(null);
    try {
      const atual = await patchPlan(code, corpo);
      setPlano(atual);
      setNome(atual.name);
      setSkuM(atual.bling_skus.monthly?.sku ?? '');
      setSkuA(atual.bling_skus.annual?.sku ?? '');
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
      return false;
    } finally {
      setSalvando(false);
    }
  }

  const sujoRascunho =
    !!rascunho && (!!montarPedido(base, form, rascunho.resources) || (ehPacote && JSON.stringify(destinos) !== JSON.stringify(destinosBase)));

  /** Vai para outro passo (pelos passos do alto, pelos botões de voltar e pelo "Editar" da revisão), salvando antes o que mudou. */
  async function ir(n: number) {
    if (n === passo || salvando) return;
    setErro(null);
    if (passo === 1) {
      if (sujoId && !(await salvarIdentificacao())) return;
    } else if (sujoRascunho) {
      if ((erros?.total ?? 0) > 0) {
        setErro('Corrija os campos em vermelho antes de sair deste passo.');
        return;
      }
      if (!(await salvarRascunho())) return;
    }
    irPara(n);
  }

  return (
    <>
      <Link to="/planos" className="mb-8 inline-flex items-center gap-2 text-paper-300 transition-colors hover:text-paper-50">
        <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
      </Link>

      <header>
        <p className="rotulo">
          Cadastro, passo {passo} de 4 <span className="num ml-2 text-[13px] font-normal normal-case tracking-normal">{plano.code}</span>
        </p>
        <h1 className="mt-3 text-[34px] leading-tight">{plano.name}</h1>
        <div className="mt-6">
          <Passos passos={passos} atual={passo} aoIr={(n) => void ir(n)} />
        </div>
      </header>

      <div className="mt-10 max-w-3xl space-y-8 pb-10">
        {erro && <Mensagem>{erro}</Mensagem>}

        {passo === 1 && (
          <section>
            <h2 className="text-xl">Identificação e Bling</h2>
            <p className="mt-1.5 max-w-2xl text-paper-300">
              O que foi informado ao criar. O código e o tipo não mudam. O nome e os SKUs podem ser corrigidos aqui; cada SKU é conferido no Bling de novo.
            </p>
            <div className="cartao mt-5 space-y-6 p-6">
              <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                <div>
                  <dt className="rotulo">Tipo</dt>
                  <dd className="mt-1.5 text-paper-100">{ehPacote ? 'Pacote extra' : 'Plano'}</dd>
                </div>
                <div>
                  <dt className="rotulo">Código</dt>
                  <dd className="num mt-1.5 text-paper-100">{plano.code}</dd>
                </div>
              </dl>
              <div>
                <label htmlFor="setup-nome" className="rotulo block">
                  Nome que o cliente vê
                </label>
                <input
                  id="setup-nome"
                  type="text"
                  maxLength={90}
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  aria-invalid={nomeErro ? true : undefined}
                  className={`campo mt-3 max-w-md ${nomeErro ? 'border-bad hover:border-bad focus:border-bad' : ''}`}
                />
                {nomeErro && (
                  <p role="alert" className="mt-2 text-sm text-bad">
                    {nomeErro}
                  </p>
                )}
              </div>
              <div className="grid gap-6 border-t border-ink-700 pt-6 sm:grid-cols-2">
                <CampoSku id="setup-sku-mensal" rotulo="SKU mensal" valor={skuM} aoMudar={setSkuM} estado={estM} aoTentar={tentarM} erro={skuMErro} apoio="Sem SKU, o plano não vende no ciclo mensal." />
                <CampoSku id="setup-sku-anual" rotulo="SKU anual" valor={skuA} aoMudar={setSkuA} estado={estA} aoTentar={tentarA} erro={skuAErro} apoio="Sem SKU, o plano não vende no ciclo anual." />
              </div>
              <p className="text-sm text-paper-500">
                {!plano.bling_skus.monthly && !plano.bling_skus.annual
                  ? 'Este item ainda não tem SKU (veio do cadastro inicial). Informe o do ciclo que vende; se não preencher nenhum, os dois ciclos aparecem no preço e a publicação avisa que falta o SKU.'
                  : 'Um ciclo que já tem SKU não pode ficar em branco aqui; para parar de vender nele, use o editor completo.'}
              </p>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => void ir(2)}
                disabled={salvando || !idOk}
                className="botao-primario"
              >
                {salvando ? 'Salvando…' : sujoId ? 'Salvar e seguir' : 'Seguir para o preço'}
                {!salvando && <ArrowRight aria-hidden className="h-4 w-4" />}
              </button>
              {sujoId && idOk && <span className="text-sm text-warn">As mudanças serão salvas ao seguir.</span>}
            </div>
          </section>
        )}

        {passo === 2 && (
          <section>
            <h2 className="text-xl">Preço</h2>
            <p className="mt-1.5 max-w-2xl text-paper-300">Em reais, só dos ciclos que o {rotulo} vende. A nota sai pelo que o cliente pagar, que pode ser mais que isto se parcelar com taxa.</p>
            <div className={`cartao mt-5 grid divide-y divide-ink-700 ${vendeMensal && vendeAnual ? 'sm:grid-cols-2 sm:divide-x sm:divide-y-0' : ''}`}>
              {vendeMensal && <CampoPreco id="preco-mensal" doBling={{ sku: plano.bling_skus.monthly?.sku, plano: plano.code, preencher: true }} rotulo="Mensal" valor={form.mensal} aoMudar={(v) => setForm({ ...form, mensal: v })} erro={erros.mensal} ajuda={typeof mensal === 'number' && mensal > 0 ? 'por mês' : undefined} />}
              {vendeAnual && <CampoPreco id="preco-anual" doBling={{ sku: plano.bling_skus.annual?.sku, plano: plano.code, preencher: true }} rotulo="Anual" valor={form.anual} aoMudar={(v) => setForm({ ...form, anual: v })} erro={erros.anual} ajuda={ajudaAnual ?? (typeof anual === 'number' && anual > 0 ? 'por ano' : undefined)} />}
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => void ir(1)} disabled={salvando} className="botao-discreto">
                <ArrowLeft aria-hidden className="h-4 w-4" /> Identificação e Bling
              </button>
              <button type="button" onClick={() => void avancar(3)} disabled={salvando || precoFalta || erros.total > 0} className="botao-primario">
                {salvando ? 'Salvando…' : 'Salvar e seguir'}
                {!salvando && <ArrowRight aria-hidden className="h-4 w-4" />}
              </button>
              {precoFalta && <span className="text-sm text-paper-500">Informe o preço de cada ciclo que o {rotulo} vende.</span>}
              {!precoFalta && sujoPreco && <span className="text-sm text-warn">O preço será salvo ao seguir.</span>}
            </div>
          </section>
        )}

        {passo === 3 && (
          <section className="space-y-10">
            <div>
              <h2 className="text-xl">{ehPacote ? 'O que o pacote soma' : 'Limites'}</h2>
              <p className="mt-1.5 max-w-2xl text-paper-300">
                {ehPacote ? 'É somado ao limite do plano em que o pacote for comprado. Precisa somar alguma coisa.' : 'Todos precisam de um número ou de “sem limite”. Zero vale: significa nenhum.'}
              </p>
              <div className="cartao mt-5 divide-y divide-ink-700">
                {limites.map((l) => (
                  <LinhaLimite
                    key={l.key}
                    recurso={l}
                    valor={form.limites[l.key] ?? { texto: '', semLimite: false }}
                    aoMudar={(v) => setForm({ ...form, limites: { ...form.limites, [l.key]: v } })}
                    ehPacote={!!ehPacote}
                    erro={erros.limites[l.key]}
                  />
                ))}
              </div>
            </div>

            {ehPacote ? (
              <fieldset className="min-w-0">
                <legend className="text-xl">Onde pode ser comprado</legend>
                <p className="mt-1.5 text-paper-300">Os planos em que este pacote pode ser comprado por cima. Sem nenhum, ele não pode ser publicado.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {planosDestino.map((p) => (
                    <label
                      key={p.code}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-ink-600 px-3.5 py-2.5 text-paper-100 transition-colors hover:border-paper-500 has-[:checked]:border-tramo-400/70 has-[:checked]:bg-tramo-400/10 has-[:checked]:text-tramo-300"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-tramo-400"
                        checked={destinos.includes(p.code)}
                        onChange={(e) => setDestinos((atual) => (e.target.checked ? [...atual, p.code] : atual.filter((c) => c !== p.code)).sort())}
                      />
                      {p.name}
                    </label>
                  ))}
                  {planosDestino.length === 0 && <p className="text-paper-500">Não há planos cadastrados.</p>}
                </div>
              </fieldset>
            ) : (
              <div>
                <h2 className="text-xl">Funções</h2>
                <p className="mt-1.5 text-paper-300">{funcoes.filter((f) => form.funcoes[f.key]).length} de {funcoes.length} incluídas.</p>
                <div className="mb-3 mt-4 flex gap-2">
                  <button type="button" onClick={() => setForm({ ...form, funcoes: Object.fromEntries(Object.keys(form.funcoes).map((k) => [k, true])) })} className="botao-discreto px-3 py-1.5 text-sm">
                    Ligar todas
                  </button>
                  <button type="button" onClick={() => setForm({ ...form, funcoes: Object.fromEntries(Object.keys(form.funcoes).map((k) => [k, false])) })} className="botao-discreto px-3 py-1.5 text-sm">
                    Desligar todas
                  </button>
                </div>
                <ul className="cartao divide-y divide-ink-700/70">
                  {funcoes.map((f) => (
                    <LinhaFuncao key={f.key} recurso={f} ligada={!!form.funcoes[f.key]} aoMudar={(v) => setForm({ ...form, funcoes: { ...form.funcoes, [f.key]: v } })} />
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => void ir(2)} disabled={salvando} className="botao-discreto">
                <ArrowLeft aria-hidden className="h-4 w-4" /> Preço
              </button>
              <button
                type="button"
                onClick={() => void avancar(4)}
                disabled={salvando || erros.total > 0 || (!ehPacote && limiteFalta) || pacoteVazio || semDestino}
                className="botao-primario"
              >
                {salvando ? 'Salvando…' : 'Salvar e revisar'}
                {!salvando && <ArrowRight aria-hidden className="h-4 w-4" />}
              </button>
              {!ehPacote && limiteFalta && <span className="text-sm text-paper-500">Falta definir algum limite.</span>}
              {pacoteVazio && <span className="text-sm text-paper-500">O pacote precisa somar alguma coisa.</span>}
              {!pacoteVazio && semDestino && <span className="text-sm text-paper-500">Escolha ao menos um plano de destino.</span>}
            </div>
          </section>
        )}

        {passo === 4 && (
          <section className="space-y-8">
            <div>
              <h2 className="text-xl">Revisar e publicar</h2>
              <p className="mt-1.5 max-w-2xl text-paper-300">É a primeira versão: ninguém assina ainda, então vale só para quem contratar a partir da publicação. Depois de publicada, a versão não muda mais: para corrigir, abre-se uma nova.</p>
            </div>

            <dl className="cartao divide-y divide-ink-700 text-[15px]">
              {/* cada linha leva ao passo onde se corrige */}
              <div className="grid items-start gap-1 px-6 py-4 sm:grid-cols-[160px_1fr_auto]">
                <dt className="text-paper-500">{ehPacote ? 'Pacote' : 'Plano'}</dt>
                <dd className="text-paper-100">
                  {plano.name} <span className="num text-paper-500">{plano.code}</span>
                </dd>
                <Editar aoClicar={() => void ir(1)} oque={ehPacote ? 'o pacote' : 'o plano'} />
              </div>
              {vendeMensal && (
                <div className="grid items-start gap-1 px-6 py-4 sm:grid-cols-[160px_1fr_auto]">
                  <dt className="text-paper-500">Mensal</dt>
                  <dd className="text-paper-100">
                    {typeof mensal === 'number' ? reais(mensal) : '—'}
                    {plano.bling_skus.monthly && <span className="num ml-3 text-paper-500">SKU {plano.bling_skus.monthly.sku}</span>}
                  </dd>
                  <Editar aoClicar={() => void ir(2)} oque="o preço mensal" />
                </div>
              )}
              {vendeAnual && (
                <div className="grid items-start gap-1 px-6 py-4 sm:grid-cols-[160px_1fr_auto]">
                  <dt className="text-paper-500">Anual</dt>
                  <dd className="text-paper-100">
                    {typeof anual === 'number' ? reais(anual) : '—'}
                    {plano.bling_skus.annual && <span className="num ml-3 text-paper-500">SKU {plano.bling_skus.annual.sku}</span>}
                  </dd>
                  <Editar aoClicar={() => void ir(2)} oque="o preço anual" />
                </div>
              )}
              <div className="grid items-start gap-1 px-6 py-4 sm:grid-cols-[160px_1fr_auto]">
                <dt className="text-paper-500">{ehPacote ? 'Soma' : 'Limites e funções'}</dt>
                <dd className="text-paper-100">
                  {ehPacote
                    ? limites.filter((l) => Number(form.limites[l.key]?.texto.trim() || 0) > 0).map((l) => `+${form.limites[l.key].texto.trim()} ${l.unit}`).join(', ') || '—'
                    : `${limites.length} limites definidos, ${funcoes.filter((f) => form.funcoes[f.key]).length} de ${funcoes.length} funções`}
                  {ehPacote && destinos.length > 0 && <span className="ml-3 text-paper-500">para {destinos.map((c) => planosDestino.find((p) => p.code === c)?.name ?? c).join(' e ')}</span>}
                </dd>
                <Editar aoClicar={() => void ir(3)} oque={ehPacote ? 'o que o pacote soma' : 'limites e funções'} />
              </div>
            </dl>

            {impactoErro ? (
              <ErroTela erro={impactoErro} aoTentar={() => irPara(4)} />
            ) : !impacto ? (
              <Esqueleto className="h-24 w-full" />
            ) : (
              <div className="space-y-4">
                <ListaDeMudancas impacto={impacto} />
                <Avisos avisos={impacto.warnings} />
                {impacto.blocking.length > 0 && (
                  <ul className="space-y-2">
                    {impacto.blocking.map((b, i) => (
                      <li key={`${b.code}-${i}`} role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-[14px] text-bad">
                        {b.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => void ir(3)} className="botao-discreto">
                <ArrowLeft aria-hidden className="h-4 w-4" /> Limites e funções
              </button>
              <button
                type="button"
                onClick={() => {
                  setErroPublicar(null);
                  setPublicarAberto(true);
                }}
                disabled={!impacto || !impacto.can_publish}
                className="botao-primario"
              >
                Publicar a versão {rascunho?.number ?? 1}
              </button>
              <Link to={`/planos/${encodeURIComponent(code)}/editar`} className="text-sm text-paper-300 underline underline-offset-2 hover:text-paper-50">
                Ajustar no editor completo
              </Link>
            </div>
          </section>
        )}
      </div>

      {impacto && (
        <PublicarDialogo
          aberto={publicarAberto}
          aoFechar={() => setPublicarAberto(false)}
          plano={plano}
          impacto={impacto}
          nota={base.nota}
          publicando={publicando}
          erro={erroPublicar}
          aoConfirmar={(c) => void publicar(c)}
        />
      )}
    </>
  );
}
