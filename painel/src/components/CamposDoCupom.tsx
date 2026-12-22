import type { Plan } from '../lib/api';
import type { Alcance } from '../lib/cupons';

function Marca({ marcado, aoMudar, children }: { marcado: boolean; aoMudar: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-paper-100">
      <input type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} className="h-4 w-4 accent-tramo-400" />
      {children}
    </label>
  );
}

/** Descrição, ciclos, planos, validade e limite de usos. */
export function CamposDoAlcance({ a, aoMudar, planos }: { a: Alcance; aoMudar: (a: Alcance) => void; planos: Plan[] | null }) {
  const todos = a.planCodes.length === 0;
  return (
    <div className="space-y-5">
      <label className="block">
        <span className="rotulo block">Descrição (só o painel vê)</span>
        <input value={a.description} onChange={(e) => aoMudar({ ...a, description: e.target.value })} maxLength={200} placeholder="Ex.: campanha de lançamento, janeiro" className="campo mt-2 w-full" />
      </label>

      <fieldset>
        <legend className="rotulo">Vale para</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
          <Marca marcado={a.forMonthly} aoMudar={(v) => aoMudar({ ...a, forMonthly: v })}>
            Plano mensal
          </Marca>
          <Marca marcado={a.forAnnual} aoMudar={(v) => aoMudar({ ...a, forAnnual: v })}>
            Plano anual
          </Marca>
        </div>
      </fieldset>

      <fieldset>
        <legend className="rotulo">Planos</legend>
        <div className="mt-2 space-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-paper-100">
            <input type="radio" name="planos-do-cupom" checked={todos} onChange={() => aoMudar({ ...a, planCodes: [] })} className="h-4 w-4 accent-tramo-400" />
            Todos os planos
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-paper-100">
            <input
              type="radio"
              name="planos-do-cupom"
              checked={!todos}
              onChange={() => aoMudar({ ...a, planCodes: planos && planos.length ? [planos[0].code] : [] })}
              disabled={!planos || planos.length === 0}
              className="h-4 w-4 accent-tramo-400"
            />
            Só alguns planos
          </label>
          {!todos && planos && (
            <div className="ml-6 flex flex-wrap gap-x-6 gap-y-2">
              {planos.map((p) => (
                <Marca
                  key={p.code}
                  marcado={a.planCodes.includes(p.code)}
                  aoMudar={(v) => aoMudar({ ...a, planCodes: v ? [...a.planCodes, p.code] : a.planCodes.filter((c) => c !== p.code) })}
                >
                  {p.name}
                </Marca>
              ))}
            </div>
          )}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="rotulo block">Vale a partir de</span>
          <input type="date" value={a.validFrom} onChange={(e) => aoMudar({ ...a, validFrom: e.target.value })} className="campo mt-2 w-full" />
          <span className="mt-1 block text-sm text-paper-500">Vazio = já.</span>
        </label>
        <label className="block">
          <span className="rotulo block">Vale até (inclusive)</span>
          <input type="date" value={a.validUntil} onChange={(e) => aoMudar({ ...a, validUntil: e.target.value })} className="campo mt-2 w-full" />
          <span className="mt-1 block text-sm text-paper-500">Vazio = sem fim.</span>
        </label>
        <label className="block">
          <span className="rotulo block">Limite de usos</span>
          <input value={a.maxRedemptions} onChange={(e) => aoMudar({ ...a, maxRedemptions: e.target.value })} inputMode="numeric" placeholder="Sem limite" className="campo num mt-2 w-full" />
          <span className="mt-1 block text-sm text-paper-500">Cada escritório usa uma vez.</span>
        </label>
      </div>
    </div>
  );
}
