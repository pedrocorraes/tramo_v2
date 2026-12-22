import React, { useState } from 'react';
import { Monitor, X } from 'lucide-react';

// Item 283.8 / 284.7 / 284.8 — aviso discreto no celular, acima de telas que no celular são para consulta (Financeiro,
// modelos de processo/roteiro/funil, Central de Tarefas): "o ideal é usar o computador". Exceção decidida pelo Pedro à
// regra "sem aviso 'melhor no computador'" (FA-5.8), que continua valendo no resto. Mesmo desenho da linha do aviso da
// licença (LicenseNotice). O ✕ esconde até fechar a aba (cada tela tem a sua chave).

interface DesktopNoticeProps {
  storageKey: string;
  message: string;
}

const readDismissed = (key: string): boolean => {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

const DesktopNotice: React.FC<DesktopNoticeProps> = ({ storageKey, message }) => {
  const [dismissedKey, setDismissedKey] = useState<string | null>(() => (readDismissed(storageKey) ? storageKey : null));
  if (dismissedKey === storageKey || readDismissed(storageKey)) return null;

  const dismiss = () => {
    setDismissedKey(storageKey);
    try { sessionStorage.setItem(storageKey, '1'); } catch { /* sem sessionStorage */ }
  };

  return (
    <div role="status" className="flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-4 py-1.5 text-xs text-gray-600">
      <Monitor size={13} className="shrink-0" />
      <span className="flex-1">{message}</span>
      <button type="button" onClick={dismiss} aria-label="Fechar o aviso" className="shrink-0 rounded p-1 text-gray-400 hover:text-gray-700">
        <X size={13} />
      </button>
    </div>
  );
};

export default DesktopNotice;
