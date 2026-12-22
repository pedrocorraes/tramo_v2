import { useEffect } from 'react';

/** Título da aba: "Planos · Painel do Tramo". */
export function useTitulo(titulo: string): void {
  useEffect(() => {
    document.title = titulo ? `${titulo} · Painel do Tramo` : 'Painel do Tramo';
  }, [titulo]);
}
