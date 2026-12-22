import React from 'react';
import { AlertCircle } from 'lucide-react';

interface Props {
  /** Nome do setor, para a mensagem e para o log. */
  label?: string;
  children: React.ReactNode;
}
interface State {
  error: Error | null;
}

/**
 * SectionErrorBoundary — se um card do briefing quebrar ao renderizar, mostra
 * a mensagem no lugar do setor em vez de derrubar a página inteira (sem
 * boundary, o React 18 desmonta a árvore toda e a tela fica em branco).
 */
export class SectionErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`❌ Erro ao renderizar o setor "${this.props.label || ''}" do briefing:`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: Props) {
    // Trocou de setor: tenta de novo
    if (prevProps.label !== this.props.label && this.state.error) this.setState({ error: null });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle size={16} /> Não foi possível mostrar o setor {this.props.label ? `"${this.props.label}"` : ''}.
          </div>
          <p className="mt-1 text-xs text-red-700">
            Os dados estão salvos. Erro: <code className="rounded bg-white px-1">{this.state.error.message}</code>
          </p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="mt-2 rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Tentar de novo
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default SectionErrorBoundary;
