import { useState } from 'react';
import { ApiError, createInstallmentRule, type Parcelamento } from '../lib/api';
import { dataHora, lerReais, paraCampo, reais } from '../lib/format';
import { Chip } from './Chip';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

const dia = (iso: string) => dataHora(iso);

/** A regra de parcelamento do anual: a que vale agora, a nova e o histórico. */
export function ParcelamentoBloco({ p, aoMudar }: { p: Parcelamento; aoMudar: (n: Parcelamento) => void }) {
  const atual = p.current;
  const [maximo, setMaximo] = useState(atual?.max_installments ?? 12);
  const [minimo, setMinimo] = useState(atual ? paraCampo(atual.min_installment_cents) : '100,00');
  const [desde, setDesde] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const centavos = lerReais(minimo);
  const valido = typeof centavos === 'number' && centavos >= 0;

  async function salvar() {
    if (!valido) return;
    setEnviando(true);
    setErro(null);
    setOk(false);
    try {
      aoMudar(await createInstallmentRule({ max_installments: maximo, min_installment_cents: centavos as number, ...(desde ? { valid_from: desde } : {}) }));
      setOk(true);
      setDesde('');
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar a regra.'));
    } finally {
      setEnviando(false);
    }
  }

  // exemplo com o anual de R$ 1.200,00 (para quem ajusta enxergar o efeito)
  const exemplo = valido ? Math.max(1, Math.min(maximo, (centavos as number) > 0 ? Math.floor(120000 / (centavos as number)) : maximo)) : null;

  return (
    <div className="cartao p-6">
      <h2 className="mb-1 text-lg text-paper-50">Parcelamento do anual no cartão</h2>
      <p className="text-paper-100">
        {atual ? (
          <>
            Vale agora: <strong className="font-medium text-paper-50">até {atual.max_installments}x</strong>, com parcela mínima de{' '}
            <strong className="num font-medium text-paper-50">{reais(atual.min_installment_cents)}</strong>, desde {dia(atual.valid_from)}.
          </>
        ) : (
          <span className="text-warn">Nenhuma regra cadastrada: o plano anual só é vendido à vista.</span>
        )}
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="rotulo block">Máximo de parcelas</span>
          <select value={maximo} onChange={(e) => setMaximo(Number(e.target.value))} className="campo mt-2 w-full">
            {Array.from({ length: 12 }, (_, n) => n + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? '1 (só à vista)' : `${n}x`}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">Parcela mínima (R$)</span>
          <input value={minimo} onChange={(e) => setMinimo(e.target.value)} inputMode="decimal" className={`campo num mt-2 w-full ${valido ? '' : 'border-bad'}`} />
        </label>
        <label className="block">
          <span className="rotulo block">Vale a partir de</span>
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="campo mt-2 w-full" />
          <span className="mt-1 block text-sm text-paper-500">Vazio = agora.</span>
        </label>
      </div>
      {exemplo !== null && (
        <p className="mt-3 text-sm text-paper-500">
          Exemplo: um anual de R$ 1.200,00 poderia ser pago em até {exemplo}x.
        </p>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="mt-3 text-sm text-ok">
          Regra gravada.
        </p>
      )}
      <div className="mt-4">
        <button type="button" onClick={() => void salvar()} disabled={enviando || !valido} className="botao-primario">
          {enviando ? 'Gravando…' : 'Gravar regra nova'}
        </button>
      </div>

      {p.rules.length > 0 && (
        <details className="mt-6 border-t border-ink-700 pt-4">
          <summary className="cursor-pointer text-sm text-paper-300 hover:text-paper-50">Histórico ({p.rules.length})</summary>
          <ul className="mt-3 space-y-2 text-sm">
            {p.rules.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-paper-300">
                <span>
                  até {r.max_installments}x, mínimo <span className="num">{reais(r.min_installment_cents)}</span>, desde {dia(r.valid_from)}
                </span>
                <span className="text-paper-500">por {r.created_by ?? '—'}</span>
                {r.in_force && <Chip tom="ok">Vale agora</Chip>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
