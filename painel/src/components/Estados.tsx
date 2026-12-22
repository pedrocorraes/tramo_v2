import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError } from '../lib/api';

export function ErroTela({ erro, aoTentar }: { erro: Error; aoTentar?: () => void }) {
  const api = erro instanceof ApiError ? erro : null;
  return (
    <div role="alert" className="cartao flex flex-col gap-4 p-6 sm:flex-row sm:items-start">
      <TriangleAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-bad" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-paper-50">Não foi possível carregar esta tela.</p>
        <p className="mt-1 text-paper-300">{erro.message}</p>
        {api?.requestId && (
          <p className="mt-3 text-sm text-paper-500">
            Se o problema continuar, mande este código a quem cuida do servidor:{' '}
            <span className="num text-paper-300">{api.requestId}</span>
          </p>
        )}
      </div>
      {aoTentar && (
        <button type="button" onClick={aoTentar} className="botao-discreto shrink-0">
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="cartao border-dashed px-6 py-10 text-center">
      <p className="font-semibold text-paper-50">{titulo}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-paper-300">{children}</p>}
    </div>
  );
}

/** Bloco cinza que pulsa enquanto o conteúdo carrega. */
export function Esqueleto({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulsar rounded-lg bg-ink-800 ${className}`} />;
}
