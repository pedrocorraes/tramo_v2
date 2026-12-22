import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyToClipboard } from '../../utils/copyContacts.ts';

interface CopyValueButtonProps {
  value?: string | null;
  /** "e-mail" ou "telefone" — vai no título e no aviso de leitura */
  what: string;
  className?: string;
}

// Item 280 (Fase 2) — o ícone pequeno ao lado de um e-mail ou telefone: copia só aquele valor e mostra "Copiado" por 1,5 s.
const CopyValueButton: React.FC<CopyValueButtonProps> = ({ value, what, className = '' }) => {
  const [done, setDone] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  if (!value) return null;
  const onClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await copyToClipboard(value);
    if (!ok) return;
    setDone(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDone(false), 1500);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      title={done ? 'Copiado' : `Copiar ${what}`}
      aria-label={done ? `${what} copiado` : `Copiar ${what}`}
      className={`inline-flex items-center justify-center rounded p-0.5 text-gray-300 hover:text-gray-600 hover:bg-gray-100 ${done ? 'text-green-600' : ''} ${className}`}
    >
      {done ? <Check size={12} /> : <Copy size={12} />}
    </button>
  );
};

export default CopyValueButton;
