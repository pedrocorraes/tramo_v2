import React, { useState } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import TramoLogo from './TramoLogo.tsx';

// Item 284 (correção 2): a pessoa tem sessão guardada, mas o servidor não respondeu ao abrir o Tramo (internet fora,
// servidor fora, bloqueio de rede). Antes o Tramo ia para a tela de login — parecia que a pessoa tinha saído, com a
// sessão ainda válida. Agora fica este aviso: tenta de novo sozinho quando a internet volta e a cada 15 s, e pelo
// botão; "Sair" continua disponível para entrar com outra conta.

interface ConnectionLostScreenProps {
  onRetry: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const ConnectionLostScreen: React.FC<ConnectionLostScreenProps> = ({ onRetry, onLogout }) => {
  const [retrying, setRetrying] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const retry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  const leave = async () => {
    setLeaving(true);
    try {
      await onLogout();
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4" role="alert">
      <div className="w-full max-w-sm bg-white border border-gray-200 rounded-2xl shadow-sm p-6 text-center space-y-4">
        <TramoLogo className="h-7 w-auto mx-auto opacity-70" />
        <div className="mx-auto w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
          <WifiOff size={22} className="text-gray-500" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-gray-900">Sem conexão com o servidor</h1>
          <p className="text-sm text-gray-600">
            Você continua conectado. Assim que a conexão voltar, o Tramo abre sozinho — ou use "Tentar de novo".
          </p>
        </div>
        <button
          type="button"
          onClick={retry}
          disabled={retrying || leaving}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg disabled:opacity-60"
        >
          <RefreshCw size={16} className={retrying ? 'animate-spin' : ''} />
          {retrying ? 'Tentando…' : 'Tentar de novo'}
        </button>
        <button
          type="button"
          onClick={leave}
          disabled={retrying || leaving}
          className="text-xs text-gray-500 hover:text-gray-700 underline disabled:opacity-60"
        >
          Sair e entrar com outra conta
        </button>
      </div>
    </div>
  );
};

export default ConnectionLostScreen;
