import React, { useEffect, useRef, useState } from 'react';
import { ClipboardCopy, ChevronDown, Mail, Phone, Users } from 'lucide-react';
import { buildContactsText, contactsNotice, copyToClipboard, COPY_MODE_LABELS, ContactRow, CopyMode } from '../../utils/copyContacts.ts';

interface CopyContactsButtonProps {
  /** a lista que está na tela (já com busca e filtros) */
  rows: ContactRow[];
  /** quais opções oferecer (a Equipe só tem e-mail) */
  modes?: CopyMode[];
  onDone: (message: string, ok: boolean) => void;
  className?: string;
}

const ICONS: Record<CopyMode, React.ReactNode> = { emails: <Mail size={15} />, phones: <Phone size={15} />, both: <Users size={15} /> };

// Item 280 (Fase 2) — "Copiar contatos" com as opções: só e-mails, só telefones, ou os dois. Copia o que está na tela.
const CopyContactsButton: React.FC<CopyContactsButtonProps> = ({ rows, modes = ['emails', 'phones', 'both'], onDone, className = '' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const choose = async (mode: CopyMode) => {
    setOpen(false);
    const built = buildContactsText(rows, mode);
    if (built.copied === 0) {
      onDone(mode === 'emails' ? 'Ninguém na lista tem e-mail.' : mode === 'phones' ? 'Ninguém na lista tem telefone.' : 'Ninguém na lista tem e-mail nem telefone.', false);
      return;
    }
    const ok = await copyToClipboard(built.text);
    onDone(ok ? contactsNotice(mode, built) : 'Não foi possível copiar. Tente de novo.', ok);
  };

  const single = modes.length === 1;
  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => (single ? void choose(modes[0]) : setOpen((v) => !v))}
        disabled={rows.length === 0}
        aria-haspopup={single ? undefined : 'menu'}
        aria-expanded={single ? undefined : open}
        title={single ? 'Copiar os e-mails da lista que está na tela' : 'Copiar os contatos da lista que está na tela'}
        className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <ClipboardCopy size={16} />
        <span className="hidden sm:inline">{single ? 'Copiar e-mails' : 'Copiar contatos'}</span>
        {!single && <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {open && !single && (
        <div role="menu" className="absolute right-0 top-full mt-1 w-56 bg-white rounded-xl shadow-xl border border-gray-100 p-1 z-50">
          {modes.map((mode) => (
            <button
              key={mode}
              type="button"
              role="menuitem"
              onClick={() => void choose(mode)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg text-left"
            >
              <span className="text-gray-400">{ICONS[mode]}</span>
              {COPY_MODE_LABELS[mode]}
            </button>
          ))}
          <p className="px-3 pt-1 pb-1.5 text-[11px] text-gray-400">Copia a lista como está na tela ({rows.length}).</p>
        </div>
      )}
    </div>
  );
};

export default CopyContactsButton;
