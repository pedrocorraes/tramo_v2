import { useEffect, useMemo, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Aba, Abas, useAbas, type ItemDeAba } from '../components/Abas';
import {
  ApiError,
  createDraft,
  deleteDraft,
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
import { horaDe, lerReais, porMes, reais } from '../lib/format';
import { assinatura, formDoRascunho, montarPedido, validar, type Form } from '../lib/rascunho';
import { skuPodeGravar, useSku } from '../lib/useSku';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Dialogo } from '../components/Dialogo';
import { ErroTela, Esqueleto } from '../components/Estados';
import { Interruptor } from '../components/Interruptor';
import { SelosDoPlano } from '../components/PlanoPartes';
import { Carimbo } from '../components/editor/Carimbo';
import { CampoPreco, LinhaLimite } from '../components/editor/Campos';
import { FuncoesPorModulo } from '../components/editor/FuncoesPorModulo';
import { CampoSku } from '../components/editor/CampoSku';
import { Avisos, ListaDeMudancas } from '../components/editor/Impacto';
import { PublicarDialogo } from '../components/editor/PublicarDialogo';

/** Os ajustes do plano que valem na hora (nome, ordem, à venda, teste grátis e, no pacote, os destinos). */
interface Ajustes {
  nome: string;
  ordem: string;
  skuMensal: string;
  skuAnual: string;
  aVenda: boolean;
  teste: boolean;
  destinos: string[];
}

const ajustesDe = (p: Plan): Ajustes => ({
  nome: p.name,
  ordem: String(p.sort),
  skuMensal: p.bling_skus.monthly?.sku ?? '',
  skuAnual: p.bling_skus.annual?.sku ?? '',
  aVenda: p.on_sale,
  teste: p.is_trial_plan,
  destinos: [...p.targets].sort(),
});

function erroDosAjustes(a: Ajustes): { nome?: string; ordem?: string; skuAnual?: string } {
  const e: { nome?: string; ordem?: string; skuAnual?: string } = {};
  const m = a.skuMensal.trim().toLowerCase();
  if (m !== '' && m === a.skuAnual.trim().toLowerCase()) e.skuAnual = 'É o mesmo SKU do ciclo mensal. Cada ciclo tem o seu serviço no Bling.';
  if (a.nome.trim() === '') e.nome = 'Dê um nome ao plano.';
  else if (a.nome.trim().length > 80) e.nome = 'O nome pode ter até 80 caracteres.';
  if (!/^\d+$/.test(a.ordem.trim()) || Number(a.ordem.trim()) > 9999) e.ordem = 'Use um número de 0 a 9999.';
  return e;
}

function Secao({ id, titulo, texto, children }: { id: string; titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8">
      {/* o nome já está na aba: o título fica só para o leitor de tela */}
      <h2 className="sr-only">{titulo}</h2>
      {texto && <p className="max-w-3xl text-sm text-paper-300">{texto}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Mensagem({ tipo, children }: { tipo: 'ok' | 'erro'; children: React.ReactNode }) {
  return (
    <p
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-[14px] ${tipo === 'erro' ? 'border-bad/40 bg-bad/10 text-bad' : 'border-ok/35 bg-ok/10 text-ok'}`}
    >
      {children}
    </p>
  );
}

export default function PlanEdit() {
  const { code = '' } = useParams();
  const navigate = useNavigate();

  // carga: o plano, o rascunho (se houver), o impacto dele e, para pacote, a lista de planos (os destinos possíveis)
  const carga = useAsync(async (signal) => {
    const plano = await getPlan(code, signal);
    const [rascunho, impacto, todos] = await Promise.all([
      plano.draft ? getDraft(code, signal) : Promise.resolve<Version | null>(null),
      plano.draft ? getImpact(code, signal) : Promise.resolve<Impact | null>(null),
      plano.kind === 'pack' ? listPlans(signal) : Promise.resolve<Plan[]>([]),
    ]);
    return { plano, rascunho, impacto, todos };
  }, `editar:${code}`);

  const [plano, setPlano] = useState<Plan | null>(null);
  const [rascunho, setRascunho] = useState<Version | null>(null);
  const [impacto, setImpacto] = useState<Impact | null>(null);
  const [impactoFalhou, setImpactoFalhou] = useState(false);
  const [planosDestino, setPlanosDestino] = useState<Plan[]>([]);
  const [base, setBase] = useState<Form | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [ajBase, setAjBase] = useState<Ajustes | null>(null);
  const [aj, setAj] = useState<Ajustes | null>(null);

  const [salvando, setSalvando] = useState(false);
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  const [erroSalvar, setErroSalvar] = useState<ApiError | Error | null>(null);
  const [salvandoAj, setSalvandoAj] = useState(false);
  const [msgAj, setMsgAj] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [erroAbrir, setErroAbrir] = useState<string | null>(null);
  const [publicarAberto, setPublicarAberto] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [erroPublicar, setErroPublicar] = useState<string | null>(null);
  const [descartarAberto, setDescartarAberto] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [erroDescartar, setErroDescartar] = useState<string | null>(null);

  // o que veio do servidor vira o estado da tela (e o formulário recomeça dali)
  useEffect(() => {
    const d = carga.data;
    if (!d) return;
    setPlano(d.plano);
    setRascunho(d.rascunho);
    setImpacto(d.impacto);
    setImpactoFalhou(false);
    setPlanosDestino(d.todos.filter((p) => p.kind === 'plan'));
    const f = d.rascunho ? formDoRascunho(d.rascunho) : null;
    setBase(f);
    setForm(f);
    const a = ajustesDe(d.plano);
    setAjBase(a);
    setAj(a);
  }, [carga.data]);

  // a conferência de cada SKU no Bling, enquanto digita
  const [estMensal, tentarMensal] = useSku(aj?.skuMensal ?? '', code, plano?.bling_skus.monthly ?? null);
  const [estAnual, tentarAnual] = useSku(aj?.skuAnual ?? '', code, plano?.bling_skus.annual ?? null);

  const ehPacote = plano?.kind === 'pack';
  const erros = useMemo(() => (form ? validar(form) : null), [form]);
  const sujo = !!form && !!base && assinatura(form) !== assinatura(base);
  const errosAj = aj ? erroDosAjustes(aj) : {};
  const ajSujo = !!aj && !!ajBase && JSON.stringify({ ...aj, nome: aj.nome.trim(), skuMensal: aj.skuMensal.trim(), skuAnual: aj.skuAnual.trim(), ordem: Number(aj.ordem) }) !== JSON.stringify({ ...ajBase, ordem: Number(ajBase.ordem) });
  const algoSujo = sujo || ajSujo;

  useTitulo(plano ? `Editar ${plano.name}` : 'Editar plano');

  // sair da tela com alterações sem salvar: pergunta (em outro endereço do painel e ao fechar/recarregar a aba)
  const bloqueio = useBlocker(({ currentLocation, nextLocation }) => algoSujo && currentLocation.pathname !== nextLocation.pathname && nextLocation.pathname !== '/entrar');
  useEffect(() => {
    if (!algoSujo) return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [algoSujo]);

  /** O impacto de depois de salvar. Se falhar, a tela diz que não conseguiu conferir (e não finge que está tudo certo). */
  async function atualizarImpacto() {
    try {
      setImpacto(await getImpact(code));
      setImpactoFalhou(false);
    } catch {
      setImpacto(null);
      setImpactoFalhou(true);
    }
  }

  async function salvar() {
    if (!form || !base || !rascunho || !erros || erros.total > 0) return;
    const pedido = montarPedido(base, form, rascunho.resources);
    if (!pedido) return;
    setSalvando(true);
    setErroSalvar(null);
    try {
      const novo = await patchDraft(code, pedido);
      setRascunho(novo);
      const f = formDoRascunho(novo);
      setBase(f);
      setForm(f);
      setSalvoEm(new Date());
      await atualizarImpacto();
    } catch (e) {
      setErroSalvar(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setSalvando(false);
    }
  }

  async function salvarAjustes() {
    if (!plano || !aj || !ajBase || errosAj.nome || errosAj.ordem || errosAj.skuAnual || !skuPodeGravar(estMensal) || !skuPodeGravar(estAnual)) return;
    const corpo: PlanPatch = {};
    if (aj.nome.trim() !== ajBase.nome) corpo.name = aj.nome.trim();
    const skus: NonNullable<PlanPatch['bling_skus']> = {};
    if (aj.skuMensal.trim() !== ajBase.skuMensal) skus.monthly = aj.skuMensal.trim() === '' ? null : aj.skuMensal.trim();
    if (aj.skuAnual.trim() !== ajBase.skuAnual) skus.annual = aj.skuAnual.trim() === '' ? null : aj.skuAnual.trim();
    if (Object.keys(skus).length > 0) corpo.bling_skus = skus;
    if (Number(aj.ordem) !== Number(ajBase.ordem)) corpo.sort = Number(aj.ordem);
    if (aj.aVenda !== ajBase.aVenda) corpo.on_sale = aj.aVenda;
    if (aj.teste !== ajBase.teste) corpo.is_trial_plan = aj.teste;
    const mudouDestinos = ehPacote && JSON.stringify(aj.destinos) !== JSON.stringify(ajBase.destinos);
    setSalvandoAj(true);
    setMsgAj(null);
    try {
      let atual = plano;
      if (Object.keys(corpo).length > 0) atual = await patchPlan(code, corpo);
      if (mudouDestinos) atual = await setTargets(code, aj.destinos);
      setPlano(atual);
      const a = ajustesDe(atual);
      setAjBase(a);
      setAj(a);
      setMsgAj({ tipo: 'ok', texto: 'Ajustes salvos. Já valem, sem precisar publicar.' });
      if (atual.draft && !sujo) await atualizarImpacto();
    } catch (e) {
      setMsgAj({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não consegui salvar os ajustes.' });
      // o primeiro passo pode ter dado certo: relê o plano para a tela não mentir sobre o que está salvo
      try {
        const p = await getPlan(code);
        setPlano(p);
        setAjBase(ajustesDe(p));
      } catch {
        // sem resposta: fica como está, com o erro à vista
      }
    } finally {
      setSalvandoAj(false);
    }
  }

  async function abrirRascunho() {
    setAbrindo(true);
    setErroAbrir(null);
    try {
      await createDraft(code);
      carga.recarregar();
    } catch (e) {
      setErroAbrir(e instanceof Error ? e.message : 'Não consegui abrir o rascunho.');
    } finally {
      setAbrindo(false);
    }
  }

  async function descartar() {
    setDescartando(true);
    setErroDescartar(null);
    try {
      await deleteDraft(code);
      setDescartarAberto(false);
      carga.recarregar();
    } catch (e) {
      setErroDescartar(e instanceof Error ? e.message : 'Não consegui descartar o rascunho.');
    } finally {
      setDescartando(false);
    }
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
      // o servidor pode ter recusado por um impedimento novo: relê o que falta
      if (e instanceof ApiError && (e.code === 'PUBLISH-BLOCKED' || e.code === 'NO-DRAFT')) void atualizarImpacto();
    }
  }

  /* ------------------------------------------------------------------------------------------------------------ */

  const voltar = (
    <Link to={`/planos/${encodeURIComponent(code)}`} className="mb-3 inline-flex items-center gap-2 text-paper-300 transition-colors hover:text-paper-50">
      <ArrowLeft aria-hidden className="h-4 w-4" /> {plano ? `Ver ${plano.name}` : 'Voltar ao plano'}
    </Link>
  );

  // cada assunto numa aba; o número ao lado diz onde há o que corrigir
  const comRascunho = !!(rascunho && form);
  const pacote = plano?.kind === 'pack';
  const abas: ItemDeAba<string>[] = [
    { id: 'ajustes', nome: 'Ajustes' },
    ...(comRascunho
      ? [{ id: 'preco', nome: 'Preço' }, { id: 'limites', nome: pacote ? 'O que soma' : 'Limites' }, ...(pacote ? [] : [{ id: 'funcoes', nome: 'Funções' }]), { id: 'publicar', nome: 'Publicar' }]
      : [{ id: 'rascunho', nome: 'Rascunho' }]),
  ];
  const [aba, setAba] = useAbas(abas.map((x) => x.id));

  if (carga.error) {
    const naoExiste = carga.error instanceof ApiError && carga.error.code === 'PLAN-NOT-FOUND';
    return (
      <>
        <Link to="/planos" className="mb-3 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
          <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
        </Link>
        {naoExiste ? (
          <div>
            <h1 className="text-[26px] leading-tight">Este plano não existe.</h1>
            <p className="mt-2 text-paper-300">
              O código <span className="num text-paper-100">{code}</span> não está no catálogo.
            </p>
          </div>
        ) : (
          <ErroTela erro={carga.error} aoTentar={carga.recarregar} />
        )}
      </>
    );
  }

  if (!plano || !aj || !ajBase) {
    return (
      <div aria-busy="true" aria-label="Carregando o plano">
        <Esqueleto className="h-4 w-32" />
        <Esqueleto className="mt-5 h-9 w-72" />
        <Esqueleto className="mt-6 h-40 w-full" />
      </div>
    );
  }

  const recursos = rascunho?.resources ?? [];
  const funcoes = recursos.filter((r) => r.kind === 'feature');
  const limites = recursos.filter((r) => r.kind === 'limit');
  const ligadas = form ? funcoes.filter((f) => form.funcoes[f.key]).length : 0;
  const mensal = form ? lerReais(form.mensal) : null;
  const anual = form ? lerReais(form.anual) : null;

  let ajudaAnual: string | undefined;
  if (typeof anual === 'number' && anual > 0) {
    ajudaAnual = `${reais(porMes(anual))} por mês`;
    if (typeof mensal === 'number' && mensal > 0) {
      const economia = Math.round((1 - anual / (mensal * 12)) * 100);
      ajudaAnual += economia > 0 ? `, ${economia}% a menos que pagar mês a mês.` : economia < 0 ? `. Atenção: fica mais caro que 12 meses no mensal.` : '. Igual a 12 meses no mensal.';
    }
  }

  return (
    <>
      {voltar}

      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div>
          <p className="rotulo">
            Editar {ehPacote ? 'pacote' : 'plano'} <span className="num ml-2 text-[13px] font-normal normal-case tracking-normal">{plano.code}</span>
          </p>
          <h1 className="mt-2 text-[26px] leading-tight">{plano.name}</h1>
        </div>
        <SelosDoPlano plano={plano} />
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3 pb-20 lg:pb-0">
          {erroAbrir && <Mensagem tipo="erro">{erroAbrir}</Mensagem>}
          {erroSalvar && (
            <div role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-[14px] text-bad">
              <p className="font-semibold">Nada foi salvo.</p>
              <p className="mt-0.5">{erroSalvar.message}</p>
              {erroSalvar instanceof ApiError && erroSalvar.requestId && <p className="num mt-1 text-[13px] text-bad/80">código {erroSalvar.requestId}</p>}
            </div>
          )}

          <Abas
            rotulo="Partes do plano"
            atual={aba}
            aoEscolher={setAba}
            itens={abas.map((x) => ({
              ...x,
              alerta: x.id === 'ajustes' ? Object.keys(errosAj).length : x.id === 'preco' ? [erros?.mensal, erros?.anual].filter(Boolean).length : x.id === 'limites' ? Object.values(erros?.limites ?? {}).filter(Boolean).length : 0,
            }))}
          />

          {/* ---- o que vale na hora ---- */}
          <Aba ativa={aba === 'ajustes'}>
          <Secao id="ajustes" titulo="Ajustes do plano" texto="Valem na hora, sem rascunho e sem publicar.">
            <div className="cartao p-5">
              <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_140px]">
                <div>
                  <label htmlFor="aj-nome" className="rotulo">
                    Nome
                  </label>
                  <input
                    id="aj-nome"
                    type="text"
                    maxLength={80}
                    value={aj.nome}
                    onChange={(e) => setAj({ ...aj, nome: e.target.value })}
                    aria-invalid={errosAj.nome ? true : undefined}
                    aria-describedby={errosAj.nome ? 'aj-nome-erro' : undefined}
                    className={`campo mt-3 ${errosAj.nome ? 'border-bad hover:border-bad focus:border-bad' : ''}`}
                  />
                  {errosAj.nome && (
                    <p id="aj-nome-erro" className="mt-2 text-sm text-bad">
                      {errosAj.nome}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="aj-ordem" className="rotulo">
                    Ordem
                  </label>
                  <input
                    id="aj-ordem"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={aj.ordem}
                    onChange={(e) => setAj({ ...aj, ordem: e.target.value })}
                    aria-invalid={errosAj.ordem ? true : undefined}
                    aria-describedby="aj-ordem-nota"
                    className={`campo num mt-3 text-right ${errosAj.ordem ? 'border-bad hover:border-bad focus:border-bad' : ''}`}
                  />
                  <p id="aj-ordem-nota" className={`mt-2 text-sm ${errosAj.ordem ? 'text-bad' : 'text-paper-500'}`}>
                    {errosAj.ordem ?? 'Menor aparece primeiro.'}
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-ink-700 pt-4">
                <p className="rotulo">Serviço no Bling (SKU)</p>
                <p className="mt-2 text-sm text-paper-500">
                  O código do serviço cadastrado no Bling, um por ciclo: é por ele que a nota fiscal sai. O Bling é consultado: o SKU precisa existir lá, ser um serviço e não pode ser de outro plano ou pacote. O do anual vale para qualquer número de parcelas.
                </p>
                <div className="mt-3 grid gap-4 lg:grid-cols-2">
                  <CampoSku id="aj-sku-mensal" rotulo="SKU mensal" valor={aj.skuMensal} aoMudar={(v) => setAj({ ...aj, skuMensal: v })} estado={estMensal} aoTentar={tentarMensal} apoio="ainda não informado" />
                  <CampoSku id="aj-sku-anual" rotulo="SKU anual" valor={aj.skuAnual} aoMudar={(v) => setAj({ ...aj, skuAnual: v })} estado={estAnual} aoTentar={tentarAnual} erro={errosAj.skuAnual} apoio="ainda não informado" />
                </div>
              </div>

              <div className="mt-4 grid items-start gap-4 border-t border-ink-700 pt-4 xl:grid-cols-2">
                <Interruptor marcado={aj.aVenda} aoMudar={(v) => setAj({ ...aj, aVenda: v })} apoio="Ligado e com versão publicada, aparece para quem vai contratar. Desligado, deixa de ser vendido, mas quem já assina continua.">
                  À venda
                </Interruptor>
                {!ehPacote && (
                  <Interruptor
                    marcado={aj.teste}
                    aoMudar={(v) => setAj({ ...aj, teste: v })}
                    desligado={ajBase.teste}
                    apoio={ajBase.teste ? 'Este é o plano do teste. Para trocar, abra o outro plano e marque nele.' : 'É o plano que o Tramo dá a quem começa o teste. Só um plano por vez: ao marcar este, o outro é desmarcado.'}
                  >
                    Plano do teste grátis
                  </Interruptor>
                )}
              </div>

              {ehPacote && (
                <div className="mt-4 border-t border-ink-700 pt-4">
                <fieldset className="min-w-0">
                  <legend className="rotulo">Onde pode ser comprado</legend>
                  <p className="mt-3 text-sm text-paper-500">Os planos em que este pacote pode ser comprado por cima. Sem nenhum, ele não pode ser publicado.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {planosDestino.map((p) => (
                      <label
                        key={p.code}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-ink-600 px-3.5 py-2.5 text-paper-100 transition-colors hover:border-paper-500 has-[:checked]:border-tramo-400/70 has-[:checked]:bg-tramo-400/10 has-[:checked]:text-tramo-300"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-tramo-400"
                          checked={aj.destinos.includes(p.code)}
                          onChange={(e) =>
                            setAj({ ...aj, destinos: (e.target.checked ? [...aj.destinos, p.code] : aj.destinos.filter((c) => c !== p.code)).sort() })
                          }
                        />
                        {p.name}
                      </label>
                    ))}
                    {planosDestino.length === 0 && <p className="text-paper-500">Não há planos cadastrados.</p>}
                  </div>
                </fieldset>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-ink-700 pt-4">
                <button type="button" onClick={salvarAjustes} disabled={!ajSujo || salvandoAj || !!errosAj.nome || !!errosAj.ordem || !!errosAj.skuAnual || !skuPodeGravar(estMensal) || !skuPodeGravar(estAnual)} className={ajSujo ? 'botao-primario' : 'botao-discreto'}>
                  {salvandoAj ? 'Salvando…' : 'Salvar ajustes'}
                </button>
                {ajSujo && !salvandoAj && <span className="text-sm text-warn">Alterações sem salvar.</span>}
              </div>
              {msgAj && (
                <div className="mt-4">
                  <Mensagem tipo={msgAj.tipo}>{msgAj.texto}</Mensagem>
                </div>
              )}
            </div>
          </Secao>
          </Aba>

          {/* ---- o rascunho ---- */}
          {rascunho && form && erros ? (
            <fieldset disabled={salvando} className="min-w-0">
              <Aba ativa={aba === 'preco'}>
              <Secao id="preco" titulo="Preço" texto="Em reais. Deixe vazio o ciclo que este plano não vende.">
                <div className="cartao grid divide-y divide-ink-700 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <CampoPreco id="preco-mensal" doBling={{ sku: plano.bling_skus.monthly?.sku, plano: plano.code }} rotulo="Mensal" valor={form.mensal} aoMudar={(v) => setForm({ ...form, mensal: v })} erro={erros.mensal} ajuda={typeof mensal === 'number' && mensal > 0 ? 'por mês' : undefined} />
                  <CampoPreco id="preco-anual" doBling={{ sku: plano.bling_skus.annual?.sku, plano: plano.code }} rotulo="Anual" valor={form.anual} aoMudar={(v) => setForm({ ...form, anual: v })} erro={erros.anual} ajuda={ajudaAnual ?? (typeof anual === 'number' && anual > 0 ? 'por ano' : undefined)} />
                </div>
              </Secao>
              </Aba>

              <Aba ativa={aba === 'limites'}>
              <Secao
                id="limites"
                titulo={ehPacote ? 'O que o pacote soma' : 'Limites'}
                texto={ehPacote ? 'É somado ao limite do plano em que o pacote for comprado. Precisa somar alguma coisa.' : 'Todos precisam de um número ou de “sem limite” antes de publicar. Zero vale: significa nenhum.'}
              >
                <div className="grid gap-3 xl:grid-cols-2 [&>*]:cartao [&>*]:rounded-xl [&>*]:border [&>*]:border-ink-700 [&>*]:bg-ink-850">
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
              </Secao>
              </Aba>

              {!ehPacote && (
                <Aba ativa={aba === 'funcoes'}>
                <Secao id="funcoes" titulo="Funções" texto={`${ligadas} de ${funcoes.length} incluídas nesta versão.`}>
                  <FuncoesPorModulo funcoes={funcoes} ligadas={form.funcoes} aoMudar={(novo) => setForm({ ...form, funcoes: novo })} />
                </Secao>
                </Aba>
              )}

              <Aba ativa={aba === 'publicar'} className="space-y-4">
              <Secao id="nota" titulo="Anotação da versão" texto="Para que serve esta mudança? Aparece no histórico de versões e no registro da publicação. É opcional.">
                <label htmlFor="nota-texto" className="sr-only">
                  Anotação da versão
                </label>
                <textarea
                  id="nota-texto"
                  rows={3}
                  maxLength={500}
                  value={form.nota}
                  onChange={(e) => setForm({ ...form, nota: e.target.value })}
                  placeholder="Ex.: Primeira tabela de preços"
                  className="campo resize-y"
                />
                <p className="num mt-1.5 text-right text-[13px] text-paper-500">{form.nota.length}/500</p>
              </Secao>

              <Secao id="impacto" titulo="O que muda se publicar" texto="Comparado com a versão publicada. É o que o Tramo vai fazer com quem já assina.">
                {sujo ? (
                  <p className="cartao px-6 py-5 text-warn">Há alterações sem salvar. Salve o rascunho para ver o impacto atualizado.</p>
                ) : impactoFalhou ? (
                  <ErroTela erro={new Error('Não consegui calcular o impacto agora.')} aoTentar={() => void atualizarImpacto()} />
                ) : impacto ? (
                  <div className="space-y-4">
                    <ListaDeMudancas impacto={impacto} />
                    <Avisos avisos={impacto.warnings} />
                  </div>
                ) : (
                  <Esqueleto className="h-24 w-full" />
                )}
              </Secao>
              </Aba>
            </fieldset>
          ) : (
            <Aba ativa={aba === 'rascunho'}>
            <section className="cartao border-dashed px-6 py-8">
              <h2 className="text-xl">Não há rascunho aberto</h2>
              <p className="mt-2 max-w-xl text-paper-300">
                {plano.published
                  ? `A versão ${plano.published.number} está publicada e não pode ser editada. Para mudar preço, limites ou funções, abra um rascunho: ele começa como cópia dela e só vale depois de publicado.`
                  : 'Este plano ainda não tem versão nenhuma. Abra um rascunho para preencher preço, limites e funções.'}
              </p>
            </section>
            </Aba>
          )}
        </div>

        <Carimbo
          plano={plano}
          rascunhoNumero={rascunho?.number ?? null}
          impacto={impacto}
          impactoFalhou={impactoFalhou}
          sujo={sujo}
          invalido={!!erros && erros.total > 0}
          salvando={salvando}
          salvoEm={salvoEm}
          abrindo={abrindo}
          aoSalvar={() => void salvar()}
          aoPublicar={() => {
            setErroPublicar(null);
            setPublicarAberto(true);
          }}
          aoDescartar={() => {
            setErroDescartar(null);
            setDescartarAberto(true);
          }}
          aoAbrir={() => void abrirRascunho()}
        />
      </div>

      {/* no celular o carimbo fica no fim da página: a barra de baixo mantém o Salvar à mão */}
      {sujo && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-ink-700 bg-ink-900/95 px-5 py-3 backdrop-blur lg:hidden">
          <p className="text-sm text-warn">{salvoEm ? `Último salvo às ${horaDe(salvoEm)}. ` : ''}Alterações sem salvar.</p>
          <button type="button" onClick={() => void salvar()} disabled={salvando || !!erros?.total} className="botao-primario">
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      )}

      {impacto && (
        <PublicarDialogo
          aberto={publicarAberto}
          aoFechar={() => setPublicarAberto(false)}
          plano={plano}
          impacto={impacto}
          nota={base?.nota ?? ''}
          publicando={publicando}
          erro={erroPublicar}
          aoConfirmar={(c) => void publicar(c)}
        />
      )}

      <Dialogo aberto={descartarAberto} aoFechar={() => setDescartarAberto(false)} titulo={`Descartar o rascunho da versão ${rascunho?.number ?? ''}?`} ocupado={descartando}>
        <div className="space-y-5">
          <p className="text-paper-300">
            Tudo o que foi mudado neste rascunho é apagado, inclusive o que já estava salvo.{' '}
            {plano.published ? `A versão ${plano.published.number}, que está publicada, continua como está.` : 'Como o plano ainda não tem versão publicada, ele ficará sem nenhuma versão até você abrir outro rascunho.'}
          </p>
          {erroDescartar && <Mensagem tipo="erro">{erroDescartar}</Mensagem>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setDescartarAberto(false)} disabled={descartando} className="botao-discreto">
              Manter o rascunho
            </button>
            <button type="button" onClick={() => void descartar()} disabled={descartando} className="botao border border-bad/50 bg-bad/10 text-bad hover:bg-bad/20">
              {descartando ? 'Descartando…' : 'Descartar rascunho'}
            </button>
          </div>
        </div>
      </Dialogo>

      <Dialogo aberto={bloqueio.state === 'blocked'} aoFechar={() => bloqueio.reset?.()} titulo="Sair sem salvar?">
        <div className="space-y-5">
          <p className="text-paper-300">Há alterações que ainda não foram salvas. Se sair agora, elas se perdem.</p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => bloqueio.proceed?.()} className="botao-discreto">
              Sair sem salvar
            </button>
            <button type="button" onClick={() => bloqueio.reset?.()} className="botao-primario">
              Continuar editando
            </button>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
