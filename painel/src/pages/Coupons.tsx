import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Plus } from 'lucide-react';
import { ApiError, createCoupon, listCoupons, listPlans, type DuracaoDoCupom, type Plan } from '../lib/api';
import { diaCivil, lerReais, reais } from '../lib/format';
import { type Alcance, alcanceVazio, corpoDoAlcance, descontoPara, problemaDoAlcance, regraDoCupom, SITUACAO_CUPOM } from '../lib/cupons';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { CamposDoAlcance } from '../components/CamposDoCupom';
import { Chip } from '../components/Chip';
import { Dialogo } from '../components/Dialogo';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { ListaEmPaginas } from '../components/Paginas';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

export default function Coupons() {
  useTitulo('Cupons');
  const [novo, setNovo] = useState(false);
  const lista = useAsync((s) => listCoupons(s), 'cupons');
  const cupons = lista.data;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <p className="rotulo">Cobrança</p>
          <h1 className="mt-2 text-[26px] leading-tight">Cupons</h1>
          <p className="mt-1 max-w-3xl text-paper-300">
            Códigos de desconto que o Sócio digita ao contratar. O Tramo aplica o desconto antes de gerar a cobrança: o Mercado Pago já recebe o valor com
            desconto, e a nota sai pelo valor pago.
          </p>
        </div>
        <button type="button" onClick={() => setNovo(true)} className="botao-primario">
          <Plus aria-hidden className="h-4 w-4" /> Novo cupom
        </button>
      </header>

      <div className="mt-5">
        {lista.loading && !cupons ? (
          <div aria-busy="true" aria-label="Carregando os cupons" className="space-y-3">
            {[0, 1, 2].map((n) => (
              <Esqueleto key={n} className="h-20 w-full" />
            ))}
          </div>
        ) : lista.error ? (
          <ErroTela erro={lista.error} aoTentar={lista.recarregar} />
        ) : cupons && cupons.length === 0 ? (
          <Vazio titulo="Nenhum cupom ainda.">Crie o primeiro em “Novo cupom”.</Vazio>
        ) : (
          cupons && (
            <ListaEmPaginas nome="cupons" itens={cupons}>
              {(c) => {
                const s = SITUACAO_CUPOM[c.state];
                return (
                  <li key={c.id}>
                    <Link
                      to={`/cupons/${c.id}`}
                      className="group grid gap-x-6 gap-y-2 px-5 py-3 transition-colors hover:bg-ink-800 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-center"
                    >
                      <div className="min-w-0">
                        <p className="num truncate font-medium text-paper-50">{c.code}</p>
                        {c.description && <p className="truncate text-[13px] text-paper-500">{c.description}</p>}
                      </div>
                      <p className="text-paper-100">{regraDoCupom(c)}</p>
                      <p className="text-sm text-paper-300">
                        <span className="num text-paper-100">{c.redemptions}</span>
                        {c.max_redemptions ? ` de ${c.max_redemptions}` : ''} {c.redemptions === 1 && !c.max_redemptions ? 'uso' : 'usos'}
                        {c.discount_given_cents > 0 && (
                          <>
                            {' '}
                            · <span className="num">{reais(c.discount_given_cents)}</span> de desconto dado
                          </>
                        )}
                        {c.valid_until ? ` · até ${diaCivil(c.valid_until)}` : ''}
                      </p>
                      <div className="flex items-center gap-3 md:justify-end">
                        <Chip tom={s.tom}>{s.texto}</Chip>
                        <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-ink-600 transition-colors group-hover:text-tramo-400" />
                      </div>
                    </Link>
                  </li>
                );
              }}
            </ListaEmPaginas>
          )
        )}
      </div>

      <Dialogo aberto={novo} aoFechar={() => setNovo(false)} titulo="Novo cupom">
        <NovoCupomForm aoFechar={() => setNovo(false)} />
      </Dialogo>
    </>
  );
}

function NovoCupomForm({ aoFechar }: { aoFechar: () => void }) {
  const navegar = useNavigate();
  const planos = useAsync(async (s) => (await listPlans(s)).filter((p) => p.kind === 'plan'), 'planos-para-cupom');
  const [codigo, setCodigo] = useState('');
  const [tipo, setTipo] = useState<'percent' | 'fixed'>('percent');
  const [valor, setValor] = useState('');
  const [duracao, setDuracao] = useState<DuracaoDoCupom>('once');
  const [vezes, setVezes] = useState('3');
  const [alcance, setAlcance] = useState<Alcance>(alcanceVazio);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const codigoLimpo = codigo.trim().toUpperCase();
  const codigoOk = /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(codigoLimpo);
  const percentual = tipo === 'percent' ? Number(valor.replace(',', '.')) : NaN;
  const centavos = tipo === 'fixed' ? lerReais(valor) : null;
  const valorOk =
    tipo === 'percent'
      ? Number.isFinite(percentual) && percentual >= 0.01 && percentual <= 100 && Math.abs(percentual * 100 - Math.round(percentual * 100)) < 1e-6
      : typeof centavos === 'number' && centavos >= 1;
  const vezesOk = duracao !== 'repeating' || /^([2-9]|[1-9]\d|1[01]\d|120)$/.test(vezes.trim());
  const problema =
    !codigoOk && codigo
      ? 'O código tem de 3 a 40 caracteres: letras, números, - ou _ (sem espaço e sem acento).'
      : valor && !valorOk
        ? tipo === 'percent'
          ? 'O percentual vai de 0,01 a 100.'
          : 'Informe um valor em reais, por exemplo 50,00.'
        : !vezesOk
          ? 'Em quantas cobranças: de 2 a 120.'
          : problemaDoAlcance(alcance);
  const pronto = codigoOk && valorOk && vezesOk && !problemaDoAlcance(alcance);

  const regra = {
    kind: tipo,
    percent: tipo === 'percent' && valorOk ? percentual : null,
    amount_cents: tipo === 'fixed' && valorOk ? (centavos as number) : null,
    duration: duracao,
    duration_charges: duracao === 'repeating' ? Number(vezes) : null,
  };
  const exemplo = exemploDe(planos.data, alcance, regra);

  async function criar() {
    if (!pronto) return;
    setEnviando(true);
    setErro(null);
    try {
      const c = await createCoupon({
        code: codigoLimpo,
        kind: tipo,
        ...(tipo === 'percent' ? { percent: percentual } : { amount_cents: centavos as number }),
        duration: duracao,
        ...(duracao === 'repeating' ? { duration_charges: Number(vezes) } : {}),
        ...corpoDoAlcance(alcance),
      });
      aoFechar();
      navegar(`/cupons/${c.id}`);
    } catch (e) {
      setErro(mensagem(e, 'Não consegui criar o cupom.'));
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-5">
      <label className="block">
        <span className="rotulo block">Código</span>
        <input
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.toUpperCase())}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          placeholder="BEMVINDO30"
          className={`campo num mt-2 w-full ${codigo && !codigoOk ? 'border-bad' : ''}`}
        />
        <span className="mt-1 block text-sm text-paper-500">O que o Sócio digita. Não muda depois de criado.</span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="rotulo block">Desconto</span>
          <select value={tipo} onChange={(e) => { setTipo(e.target.value as 'percent' | 'fixed'); setValor(''); }} className="campo mt-2 w-full">
            <option value="percent">Percentual</option>
            <option value="fixed">Valor fixo em reais</option>
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">{tipo === 'percent' ? 'Quanto (%)' : 'Quanto (R$)'}</span>
          <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder={tipo === 'percent' ? '15' : '50,00'} className={`campo num mt-2 w-full ${valor && !valorOk ? 'border-bad' : ''}`} />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="rotulo block">Por quanto tempo</span>
          <select value={duracao} onChange={(e) => setDuracao(e.target.value as DuracaoDoCupom)} className="campo mt-2 w-full">
            <option value="once">Só na primeira cobrança</option>
            <option value="repeating">Nas primeiras cobranças…</option>
            <option value="forever">Em todas as cobranças</option>
          </select>
        </label>
        {duracao === 'repeating' && (
          <label className="block">
            <span className="rotulo block">Quantas cobranças</span>
            <input value={vezes} onChange={(e) => setVezes(e.target.value)} inputMode="numeric" className={`campo num mt-2 w-full ${vezesOk ? '' : 'border-bad'}`} />
          </label>
        )}
      </div>
      <p className="-mt-2 text-sm text-paper-500">
        {duracao === 'forever'
          ? 'Enquanto a assinatura durar. Vira preço permanente para quem usou: use com cuidado.'
          : 'No plano anual, cada cobrança é um ano.'}{' '}
        O código, o desconto e a duração não mudam depois de criados.
      </p>

      <CamposDoAlcance a={alcance} aoMudar={setAlcance} planos={planos.data} />

      {exemplo && (
        <p className="rounded-lg border border-ink-700 bg-ink-900/60 px-4 py-3 text-sm text-paper-300">
          <span className="text-paper-100">{regraDoCupom(regra)}.</span> {exemplo}
        </p>
      )}
      {(problema || erro) && (
        <p role="alert" className="text-sm text-bad">
          {erro ?? problema}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={() => void criar()} disabled={enviando || !pronto} className="botao-primario">
          {enviando ? 'Criando…' : 'Criar cupom'}
        </button>
      </div>
    </div>
  );
}

/** "Exemplo: no Basic mensal (R$ 89,00), a primeira cobrança sai por R$ 75,65." com o primeiro plano à venda que o cupom alcança. */
function exemploDe(
  planos: Plan[] | null,
  a: Alcance,
  regra: { kind: 'percent' | 'fixed'; percent: number | null; amount_cents: number | null; duration: DuracaoDoCupom; duration_charges: number | null },
): string | null {
  if (!planos || (regra.percent === null && regra.amount_cents === null)) return null;
  const alvo = planos.find((p) => p.sellable && p.published && (a.planCodes.length === 0 || a.planCodes.includes(p.code)));
  if (!alvo || !alvo.published) return null;
  const ciclo = a.forMonthly && alvo.published.prices.monthly != null ? 'monthly' : 'annual';
  const preco = ciclo === 'monthly' ? alvo.published.prices.monthly : alvo.published.prices.annual;
  if (preco == null) return null;
  const desconto = descontoPara(regra, preco);
  if (desconto >= preco) {
    const gratis = regra.duration === 'once' ? 'a primeira cobrança fica zerada' : regra.duration === 'repeating' ? `as ${regra.duration_charges} primeiras cobranças ficam zeradas` : 'todas as cobranças ficam zeradas, enquanto a assinatura durar';
    return `No ${alvo.name} ${ciclo === 'monthly' ? 'mensal' : 'anual'} (${reais(preco)}), ${gratis}: sem Mercado Pago e sem nota fiscal.${regra.duration === 'forever' ? '' : ' A cobrança começa no vencimento seguinte.'}`;
  }
  const quando =
    regra.duration === 'once' ? 'a primeira cobrança sai' : regra.duration === 'repeating' ? `as ${regra.duration_charges} primeiras cobranças saem` : 'todas as cobranças saem';
  return `Exemplo: no ${alvo.name} ${ciclo === 'monthly' ? 'mensal' : 'anual'} (${reais(preco)}), ${quando} por ${reais(preco - desconto)}.`;
}
