import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ApiError, getCoupon, listPlans, updateCoupon, type Cupom } from '../lib/api';
import { CICLO, SITUACAO_ASSINATURA } from '../lib/cobranca';
import { dataHora, diaCivil, reais } from '../lib/format';
import { type Alcance, corpoDoAlcance, problemaDoAlcance, regraDoCupom, SITUACAO_CUPOM } from '../lib/cupons';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { CamposDoAlcance } from '../components/CamposDoCupom';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto } from '../components/Estados';
import { Paginador, usePaginas } from '../components/Paginas';
import { Interruptor } from '../components/Interruptor';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

const alcanceDe = (c: Cupom): Alcance => ({
  description: c.description,
  forMonthly: c.for_monthly,
  forAnnual: c.for_annual,
  planCodes: c.plans.map((p) => p.code),
  validFrom: c.valid_from ?? '',
  validUntil: c.valid_until ?? '',
  maxRedemptions: c.max_redemptions ? String(c.max_redemptions) : '',
});

export default function CouponDetail() {
  const { id } = useParams();
  const num = Number(id);
  const base = useAsync(async (s) => {
    const [cupom, planos] = await Promise.all([getCoupon(num, s), listPlans(s)]);
    return { cupom, planos: planos.filter((p) => p.kind === 'plan') };
  }, `cupom:${num}`);
  const [cupom, setCupom] = useState<Cupom | null>(null);
  const c = cupom ?? base.data?.cupom ?? null;
  const usos = c?.uses ?? [];
  const pag = usePaginas('cupom-usos', usos, String(num));
  useTitulo(c ? `Cupom ${c.code}` : 'Cupom');

  if (base.loading && !c) return <Esqueleto className="h-64 w-full" />;
  if (base.error) return <ErroTela erro={base.error} aoTentar={base.recarregar} />;
  if (!c || !base.data) return null;
  const s = SITUACAO_CUPOM[c.state];

  return (
    <>
      <Link to="/cupons" className="inline-flex items-center gap-1.5 text-sm text-paper-300 hover:text-paper-50">
        <ArrowLeft aria-hidden className="h-4 w-4" /> Cupons
      </Link>
      <header className="mt-4">
        <p className="rotulo">Cupom</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <h1 className="num text-[26px] leading-tight">{c.code}</h1>
          <Chip tom={s.tom}>{s.texto}</Chip>
        </div>
        <p className="mt-2 max-w-2xl text-lg text-paper-100">{regraDoCupom(c)}.</p>
        <p className="mt-1 text-sm text-paper-500">
          Criado em {dataHora(c.created_at)} por {c.created_by || '—'}
          {c.updated_at && c.updated_at !== c.created_at ? ` · mudado em ${dataHora(c.updated_at)} por ${c.updated_by || '—'}` : ''}
        </p>
      </header>

      <dl className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          ['Usos', `${c.redemptions}${c.max_redemptions ? ` de ${c.max_redemptions}` : ''}`],
          ['Usos já pagos', String(c.paid_redemptions)],
          ['Desconto dado (cobranças pagas)', reais(c.discount_given_cents)],
        ].map(([r, v]) => (
          <div key={r} className="cartao p-5">
            <dt className="rotulo">{r}</dt>
            <dd className="num mt-2 text-2xl text-paper-50">{v}</dd>
          </div>
        ))}
      </dl>

      <Edicao c={c} planos={base.data.planos} aoGravar={setCupom} />

      <section className="mt-6">
        <h2 className="text-xl">Quem usou</h2>
        <p className="mt-1.5 max-w-2xl text-paper-300">
          Um uso por escritório. Contratação que nunca foi paga (trocada por outra ou vencida) devolve o uso.
        </p>
        {usos.length === 0 ? (
          <p className="mt-5 text-paper-500">Ninguém usou este cupom ainda.</p>
        ) : (
          <div className="cartao mt-5 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-ink-700">
                <tr>
                  {['Escritório', 'Plano', 'Assinatura', 'Usou em', 'Cobranças com desconto', 'Desconto dado'].map((h) => (
                    <th key={h} className="rotulo px-4 py-3 text-left font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700">
                {pag.visiveis.map((u) => {
                  const sa = SITUACAO_ASSINATURA[u.subscription_status];
                  return (
                    <tr key={u.subscription_id}>
                      <td className="px-4 py-3">
                        <Link to={`/assinaturas/${u.subscription_id}`} className="text-tramo-300 underline-offset-4 hover:underline">
                          {u.office_name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-paper-100">
                        {u.plan_name} <span className="text-paper-500">· {CICLO[u.cycle].toLowerCase()}</span>
                      </td>
                      <td className="px-4 py-3">
                        {u.released_at ? <Chip>Uso devolvido</Chip> : <Chip tom={sa.tom}>{sa.texto}</Chip>}
                      </td>
                      <td className="px-4 py-3 text-paper-300">{diaCivil(u.redeemed_at)}</td>
                      <td className="num px-4 py-3 text-paper-100">{u.charges_used}</td>
                      <td className="num px-4 py-3 text-paper-100">{reais(u.discount_given_cents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Paginador p={pag} />
      </section>
    </>
  );
}

function Edicao({ c, planos, aoGravar }: { c: Cupom; planos: Parameters<typeof CamposDoAlcance>[0]['planos']; aoGravar: (c: Cupom) => void }) {
  const [a, setA] = useState<Alcance>(() => alcanceDe(c));
  const [ativo, setAtivo] = useState(c.active);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setA(alcanceDe(c));
    setAtivo(c.active);
  }, [c]);
  const problema = problemaDoAlcance(a);
  const mudou = JSON.stringify(corpoDoAlcance(a)) !== JSON.stringify(corpoDoAlcance(alcanceDe(c))) || ativo !== c.active;

  async function gravar() {
    if (problema || !mudou) return;
    setEnviando(true);
    setErro(null);
    setOk(false);
    try {
      aoGravar(await updateCoupon(c.id, { ...corpoDoAlcance(a), active: ativo }));
      setOk(true);
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="mt-6">
      <h2 className="text-xl">Onde e até quando vale</h2>
      <p className="mt-1.5 max-w-2xl text-paper-300">
        O código, o desconto e a duração não mudam: quem já usou tem essa regra. Para outra regra, crie outro cupom e desative este. Desativar ou vencer
        o cupom não tira o desconto de quem já usou.
      </p>
      <div className="cartao mt-5 space-y-6 p-6">
        <Interruptor marcado={ativo} aoMudar={setAtivo} apoio={ativo ? 'Quem tiver o código pode usar, dentro das regras abaixo.' : 'Ninguém novo consegue usar.'}>
          Cupom ativo
        </Interruptor>
        <CamposDoAlcance a={a} aoMudar={setA} planos={planos} />
        {(problema || erro) && (
          <p role="alert" className="text-sm text-bad">
            {erro ?? problema}
          </p>
        )}
        {ok && !mudou && (
          <p role="status" className="text-sm text-ok">
            Mudanças gravadas.
          </p>
        )}
        <button type="button" onClick={() => void gravar()} disabled={enviando || !!problema || !mudou} className="botao-primario">
          {enviando ? 'Gravando…' : 'Gravar mudanças'}
        </button>
      </div>
    </section>
  );
}
