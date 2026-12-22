import React from 'react';
import { AlertCircle, RotateCw } from 'lucide-react';

interface Props {
  /** Mensagem mostrada no lugar do conteúdo que quebrou. */
  message: string;
  /** Quando muda (ex.: a rota, a largura, a vista), a proteção tenta mostrar o conteúdo de novo. */
  resetKey?: string;
  children: React.ReactNode;
}
interface State {
  error: Error | null;
}

// Item 280 (20/10/2026): sem uma proteção destas, um erro ao desenhar qualquer parte da tela faz o React 18 desmontar
// a árvore inteira e a página some (fica só o fundo). Com ela, só o pedaço que quebrou vira a mensagem; o cabeçalho,
// a barra lateral e a barra inferior continuam à vista. Usada em volta do conteúdo de toda página (Layout) e do
// Calendário. Mesma ideia da SectionErrorBoundary do briefing.
class PageErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`❌ ${this.props.message}`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: Props) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" role="alert">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle size={18} className="shrink-0" /> {this.props.message}
        </div>
        <p className="mt-1 text-xs text-red-700">
          Nada foi perdido. Detalhe para o suporte: <code className="rounded bg-white px-1 break-all">{this.state.error.message}</code>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <RotateCw size={14} /> Recarregar
          </button>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }
}

export default PageErrorBoundary;
