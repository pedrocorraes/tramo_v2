import { CloudOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { PERIODOS, type Periodo } from '../lib/medidor';
import { ComoLer } from './ComoLer';

const relogio = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** O período dos gráficos e a hora da última leitura: o alto das abas Desempenho e Redis. */
export function BarraDoMedidor({ periodo, aoMudar, em, erro, assunto, children }: { periodo: Periodo; aoMudar: (p: Periodo) => void; em?: string; erro: Error | null; assunto: 'desempenho' | 'redis'; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div role="group" aria-label="Período dos gráficos" className="flex rounded-lg border border-ink-600 p-0.5">
        {PERIODOS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === periodo}
            onClick={() => aoMudar(p.id)}
            className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${p.id === periodo ? 'bg-ink-700 text-paper-50' : 'text-paper-300 hover:text-paper-50'}`}
          >
            {p.nome}
          </button>
        ))}
      </div>
      {children}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {erro ? (
          <p role="alert" className="flex items-center gap-2 text-sm text-warn">
            <CloudOff aria-hidden className="h-4 w-4 shrink-0" />
            {erro.message}
            {em && ` Última leitura: ${relogio.format(new Date(em))}.`}
          </p>
        ) : (
          em && <p className="num text-sm text-paper-500">Lido às {relogio.format(new Date(em))} · a cada 10 segundos</p>
        )}
        <ComoLer tela="monitor" inicial={assunto} />
      </div>
    </div>
  );
}
