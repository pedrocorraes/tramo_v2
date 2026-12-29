import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FlaskConical } from 'lucide-react';
import { createTestSubscription, getInstallmentRules, listPlans, listSettings, type FormaDePagamento, type Plan, type RegraDeParcelamento } from '../lib/api';
import { reais } from '../lib/format';
import { FORMA } from '../lib/cobranca';
import { useAsync } from '../lib/useAsync';
import { Dialogo } from './Dialogo';

/**
 * Só fora de produção: cria um escritório de teste e contrata o plano por ele, como o Sócio faria no Tramo. Serve para
 * ver a cobrança funcionando (inclusive com o Mercado Pago de teste) sem precisar do app do Tramo.
 */
export function AssinaturaDeTeste() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="botao-discreto">
        <FlaskConical aria-hidden className="h-4 w-4" /> Criar assinatura de teste
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo="Criar assinatura de teste">
        <Formulario aoFechar={() => setAberto(false)} />
      </Dialogo>
    </>
  );
}

/** Quantas parcelas a regra vigente permite para o total (sem regra: 1). Igual a AdminCalcU.MaxInstallments. */
function maximoDeParcelas(totalCents: number, regra: RegraDeParcelamento | null): number {
  if (!regra || regra.max_installments < 1) return 1;
  const peloMinimo = regra.min_installment_cents <= 0 ? regra.max_installments : Math.floor(totalCents / regra.min_installment_cents);
  return Math.max(1, Math.min(regra.max_installments, peloMinimo));
}

function Formulario({ aoFechar }: { aoFechar: () => void }) {
  const navegar = useNavigate();
  const { data: base, error: erroPlanos } = useAsync(async (s) => {
    const [lista, parcelamento, regras] = await Promise.all([listPlans(s), getInstallmentRules(s), listSettings(s)]);
    const formas = (Object.keys(FORMA) as FormaDePagamento[]).filter((f) => regras.find((c) => c.key === `pay_${f}`)?.value === true);
    return { planos: lista.filter((p) => p.kind === 'plan' && p.sellable), regra: parcelamento.current, formas };
  }, 'planos-a-venda-e-parcelamento');
  const planos = base?.planos;
  const [codigo, setCodigo] = useState('');
  const [ciclo, setCiclo] = useState<'monthly' | 'annual'>('monthly');
  const [escolhida, setForma] = useState<FormaDePagamento>('card');
  // só as formas ligadas em Configurações → Condições de pagamento
  const formas = base?.formas ?? [];
  const forma = formas.includes(escolhida) ? escolhida : (formas[0] ?? 'card');
  const [parcelas, setParcelas] = useState(1);
  const [email, setEmail] = useState('');
  const [cupom, setCupom] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const plano: Plan | undefined = planos?.find((p) => p.code === (codigo || planos[0]?.code));
  const precos = plano?.published?.prices;
  const cicloValido: 'monthly' | 'annual' = ciclo === 'annual' && precos?.annual == null ? 'monthly' : ciclo === 'monthly' && precos?.monthly == null ? 'annual' : ciclo;
  const preco = cicloValido === 'annual' ? precos?.annual : precos?.monthly;
  // a mesma conta do servidor (AdminCalcU.MaxInstallments): o menor entre o maximo da regra e o total / parcela minima
  const regra = base?.regra ?? null;
  const podeParcelar = cicloValido === 'annual' && forma === 'card';
  const maxParcelas = maximoDeParcelas(preco ?? 0, regra);
  const parcelasValidas = podeParcelar ? Math.min(parcelas, maxParcelas) : 1;

  async function criar() {
    if (!plano) return;
    setEnviando(true);
    setErro(null);
    try {
      const r = await createTestSubscription({
        plan_code: plano.code,
        cycle: cicloValido,
        payment_method: forma,
        ...(parcelasValidas > 1 ? { installments: parcelasValidas } : {}),
        ...(email.trim() ? { owner_email: email.trim() } : {}),
        ...(cupom.trim() ? { coupon_code: cupom.trim().toUpperCase() } : {}),
      });
      aoFechar();
      navegar(`/assinaturas/${r.subscription.id}`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui criar a assinatura de teste.');
      setEnviando(false);
    }
  }

  if (erroPlanos) return <p className="text-bad">{erroPlanos.message}</p>;
  if (!planos) return <p className="text-paper-300">Carregando os planos…</p>;
  if (planos.length === 0) return <p className="text-paper-300">Nenhum plano está à venda. Publique um plano e marque como à venda antes.</p>;

  return (
    <div className="space-y-5">
      <p className="text-paper-300">
        Cria um escritório de teste novo e contrata o plano por ele. Você recebe o link de pagamento na tela da assinatura. Isto não existe em produção.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="rotulo block">Plano</span>
          <select value={plano?.code ?? ''} onChange={(e) => setCodigo(e.target.value)} className="campo mt-2 w-full">
            {planos.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">Ciclo</span>
          <select value={cicloValido} onChange={(e) => setCiclo(e.target.value as 'monthly' | 'annual')} className="campo mt-2 w-full">
            {precos?.monthly != null && <option value="monthly">Mensal, {reais(precos.monthly)}</option>}
            {precos?.annual != null && <option value="annual">Anual, {reais(precos.annual)}</option>}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">Forma de pagamento</span>
          <select value={forma} onChange={(e) => setForma(e.target.value as FormaDePagamento)} className="campo mt-2 w-full">
            {formas.map((f) => (
              <option key={f} value={f}>
                {FORMA[f]}
              </option>
            ))}
          </select>
        </label>
        {podeParcelar && (
          <label className="block">
            <span className="rotulo block">Parcelas</span>
            <select value={parcelasValidas} onChange={(e) => setParcelas(Number(e.target.value))} disabled={maxParcelas === 1} className="campo mt-2 w-full">
              {Array.from({ length: maxParcelas }, (_, n) => n + 1).map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'À vista' : `${n}x de ${reais(Math.floor((preco ?? 0) / n))} + juros`}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {podeParcelar && (
        <p className="text-sm text-paper-500">
          {regra === null ? (
            <>
              Não há regra de parcelamento, então o anual sai só à vista.{' '}
              <Link to="/configuracoes#parcelamento" onClick={aoFechar} className="text-tramo-300 underline-offset-4 hover:underline">
                Cadastrar em Configurações → Condições de pagamento
              </Link>
            </>
          ) : (
            <>
              A regra vigente permite até {maxParcelas}x neste valor (máximo {regra.max_installments}x, parcela mínima {reais(regra.min_installment_cents)}). O
              número de parcelas é escolhido aqui, como o Sócio faz no Tramo; o Mercado Pago oferece até esse número. Os valores acima são o preço dividido:
              os juros do parcelamento quem calcula é o Mercado Pago, conforme o cartão, e aparecem só na página de pagamento (o Tramo registra o valor
              pago e a nota sai por ele).
            </>
          )}
        </p>
      )}
      <label className="block">
        <span className="rotulo block">Cupom (opcional)</span>
        <input value={cupom} onChange={(e) => setCupom(e.target.value.toUpperCase())} autoComplete="off" spellCheck={false} placeholder="BEMVINDO30" className="campo num mt-2 w-full" />
        <span className="mt-1.5 block text-sm text-paper-500">Conferido como na contratação do Sócio. Com cupom, as parcelas acima podem diminuir (são sobre o valor com desconto).</span>
      </label>
      <label className="block">
        <span className="rotulo block">E-mail do comprador (opcional)</span>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="off" placeholder="test_user_…@testuser.com" className="campo mt-2 w-full" />
        <span className="mt-1.5 block text-sm text-paper-500">Vazio = o comprador de teste cadastrado em Integrações → Mercado Pago (homologação); sem ele, um e-mail inventado. Para pagar no Mercado Pago de teste, abra o link numa <strong className="font-medium text-paper-300">janela anônima</strong> (sem login no Mercado Pago) e use o cartão Visa de teste <span className="num">4235 6477 2802 5682</span>, validade 11/30, código 123, titular <strong className="font-medium text-paper-300">APRO</strong>, CPF 12345678909. O Visa de teste só aceita à vista: para testar parcelado, use o Amex de teste <span className="num">3753 651535 56885</span>, código 1234 (o Mercado Pago oferece até 18x, com juros pagos pelo comprador). Todos os dados (titular que recusa, Pix, boleto) estão no{' '}<Link to="/testes" onClick={aoFechar} className="text-tramo-300 underline-offset-4 hover:underline">roteiro de testes</Link>.</span>
      </label>
      {forma !== 'card' && <p className="text-sm text-paper-500">Pix e boleto quase não funcionam no ambiente de teste do Mercado Pago. Para testar o pagamento, use cartão.</p>}
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={criar} disabled={enviando || preco == null} className="botao-primario">
          {enviando ? 'Criando…' : 'Criar assinatura'}
        </button>
      </div>
    </div>
  );
}
