import React, { useState } from 'react';
import { FlaskConical, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { PLAN_ORDER, PLAN_LABELS } from '../../config/plans.ts';

// Item 276.2 — seletor de plano SÓ PARA TESTE. Este arquivo só entra no build de desenvolvimento (o App o importa
// atrás de `import.meta.env.DEV`); em produção nem o código existe. Quem troca é só o owner (sessão interna), para o
// próprio navegador; enquanto o teste está ativo, a faixa fixa "Modo de teste: plano X" aparece para qualquer sessão
// do navegador (inclusive o portal, que lê o plano do escritório do projeto com o mesmo override), com "Sair do teste".
// Item 280 — A-7 (20/10/2026): abaixo de 768 px o botão e a faixa ficam ACIMA da barra inferior do celular (altura da
// barra, 3.5rem, mais a área segura) para não cobrir o "Mais"; no computador continuam no canto/rodapé de sempre.

const PlanTestBar: React.FC = () => {
  const { user } = useAuth();
  const { testAvailable, testOverride, setTestOverride } = usePlan();
  const [open, setOpen] = useState(false);

  if (!testAvailable) return null;
  const isOwner = !!user && !user.is_guest && user.role === 'owner';

  if (testOverride) {
    return (
      <div className="fixed inset-x-0 bottom-[calc(3.5rem_+_env(safe-area-inset-bottom))] z-[9000] flex flex-wrap items-center justify-center gap-3 bg-amber-500 px-4 py-2 text-sm font-semibold text-amber-950 shadow-lg md:bottom-0" role="status">
        <FlaskConical size={16} />
        <span>Modo de teste: plano <strong>{PLAN_LABELS[testOverride]}</strong></span>
        {isOwner && (
          <span className="flex items-center gap-1">
            {PLAN_ORDER.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setTestOverride(p)}
                className={`rounded-md px-2 py-0.5 text-xs font-bold ${p === testOverride ? 'bg-amber-950 text-amber-100' : 'bg-amber-100/70 text-amber-900 hover:bg-amber-100'}`}
              >
                {PLAN_LABELS[p]}
              </button>
            ))}
          </span>
        )}
        <button
          type="button"
          onClick={() => setTestOverride(null)}
          className="inline-flex items-center gap-1 rounded-md bg-amber-950 px-3 py-1 text-xs font-bold text-amber-50 hover:bg-amber-900"
        >
          <X size={12} /> Sair do teste
        </button>
      </div>
    );
  }

  if (!isOwner) return null;

  return (
    <div className="fixed bottom-[calc(3.5rem_+_env(safe-area-inset-bottom)_+_0.75rem)] right-3 z-[9000] md:bottom-3">
      {open ? (
        <div className="flex items-center gap-1 rounded-lg border border-amber-300 bg-white p-1.5 shadow-lg">
          <span className="px-1 text-xs font-semibold text-gray-600">Testar plano:</span>
          {PLAN_ORDER.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => { setTestOverride(p); setOpen(false); }}
              className="rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900 hover:bg-amber-200"
            >
              {PLAN_LABELS[p]}
            </button>
          ))}
          <button type="button" onClick={() => setOpen(false)} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Fechar"><X size={14} /></button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Só em desenvolvimento: ver o sistema como outro plano"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-white/90 px-3 py-1.5 text-xs font-semibold text-amber-800 shadow hover:bg-amber-50"
        >
          <FlaskConical size={14} /> Testar plano
        </button>
      )}
    </div>
  );
};

export default PlanTestBar;
