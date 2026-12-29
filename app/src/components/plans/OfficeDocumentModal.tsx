import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { isValidCpfCnpj, maskCpfCnpj } from '../../utils/documentMask.ts';

// O CPF ou CNPJ do escritório, pedido na hora de assinar quando ainda não foi informado (a cobrança e a nota precisam dele).

interface Props {
  busy: boolean;
  error: string | null;
  onConfirm: (document: string) => void;
  onClose: () => void;
}

const OfficeDocumentModal: React.FC<Props> = ({ busy, error, onConfirm, onClose }) => {
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (isValidCpfCnpj(value)) onConfirm(value.replace(/\D/g, ''));
    else setInvalid(true);
  };

  const message = invalid ? 'Este CPF ou CNPJ não é válido. Confira os números.' : error;

  // no body: a aba de Configurações tem animação, e um "fixed" dentro dela não cobriria a tela
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="office-document-title">
      <form onSubmit={submit} noValidate className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="office-document-title" className="text-lg font-bold text-gray-900">Qual é o CPF ou CNPJ do escritório?</h2>
            <p className="mt-1 text-sm text-gray-500">Ele vai na cobrança e na nota fiscal da assinatura. Fica salvo em Dados da Empresa.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Fechar" className="rounded-full p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-50"><X size={20} /></button>
        </div>
        <div>
          <label htmlFor="office-document" className="block text-sm font-medium text-gray-700">CPF ou CNPJ</label>
          <input
            id="office-document"
            autoFocus
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(e) => { setValue(maskCpfCnpj(e.target.value)); setInvalid(false); }}
            aria-invalid={!!message}
            aria-describedby={message ? 'office-document-error' : undefined}
            placeholder="00.000.000/0000-00"
            className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:ring-2 focus:ring-primary-500"
          />
          {message && <p id="office-document-error" role="alert" className="mt-1 text-sm text-red-700">{message}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancelar</button>
          <button type="submit" disabled={busy || !value} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">{busy ? 'Abrindo…' : 'Salvar e continuar'}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
};

export default OfficeDocumentModal;
