import React, { useState } from 'react';
import { X, Save, Loader2, RotateCcw } from 'lucide-react';
import { DEFAULT_ROLE_LABELS, LABELED_ROLES, SINGULAR_ONLY_ROLES, type LabeledRole, type RoleLabelOverrides } from '../../utils/roleLabels.ts';

// Item 274.21 — janela "Nomes dos papéis" (Equipe; owner/admin): singular e plural de cada papel, valendo para o
// escritório inteiro. Vazio = padrão. Só o nome muda: papéis e permissões continuam os mesmos. Componente "burro".

interface RoleLabelsModalProps {
  current: RoleLabelOverrides | null;
  busy: boolean;
  error: string | null;
  onSave: (overrides: RoleLabelOverrides | null) => void;
  onClose: () => void;
}

type Form = Record<LabeledRole, { singular: string; plural: string }>;

const fromOverrides = (o: RoleLabelOverrides | null): Form =>
  Object.fromEntries(LABELED_ROLES.map((r) => [r, { singular: o?.[r]?.singular ?? '', plural: o?.[r]?.plural ?? '' }])) as Form;

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500';

const RoleLabelsModal: React.FC<RoleLabelsModalProps> = ({ current, busy, error, onSave, onClose }) => {
  const [form, setForm] = useState<Form>(() => fromOverrides(current));

  const set = (role: LabeledRole, field: 'singular' | 'plural', value: string) =>
    setForm((prev) => ({ ...prev, [role]: { ...prev[role], [field]: value } }));

  const submit = () => {
    const out: RoleLabelOverrides = {};
    LABELED_ROLES.forEach((role) => {
      const singular = form[role].singular.trim();
      // Item 274.23: o owner (um só por escritório) guarda só o singular
      const plural = SINGULAR_ONLY_ROLES.includes(role) ? '' : form[role].plural.trim();
      if (singular || plural) out[role] = { ...(singular ? { singular } : {}), ...(plural ? { plural } : {}) };
    });
    onSave(Object.keys(out).length ? out : null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Nomes dos papéis</h2>
            <p className="text-xs text-gray-500 mt-0.5">Como cada papel aparece no sistema, para todo o escritório. Vazio = padrão. As permissões não mudam.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="p-1 rounded-full text-gray-400 hover:bg-gray-100 disabled:opacity-50" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {/* Item 283.11: no celular o papel em cima e os dois campos lado a lado (os campos ficavam cortados) */}
          <div className="hidden sm:grid grid-cols-[1fr_1.2fr_1.2fr] gap-2 text-[10px] font-bold uppercase text-gray-400">
            <span>Padrão</span>
            <span>Nome (singular)</span>
            <span>Plural</span>
          </div>
          {LABELED_ROLES.map((role) => (
            <div key={role} className="grid grid-cols-2 sm:grid-cols-[1fr_1.2fr_1.2fr] gap-2 items-center">
              <span className="col-span-2 sm:col-span-1 text-sm font-semibold sm:font-normal text-gray-700">{DEFAULT_ROLE_LABELS[role].singular}</span>
              <input
                value={form[role].singular}
                placeholder={DEFAULT_ROLE_LABELS[role].singular}
                maxLength={40}
                onChange={(e) => set(role, 'singular', e.target.value)}
                className={inputClass}
              />
              {SINGULAR_ONLY_ROLES.includes(role) ? (
                <span className="text-xs text-gray-400">Sem plural: um só por escritório</span>
              ) : (
                <input
                  value={form[role].plural}
                  placeholder={DEFAULT_ROLE_LABELS[role].plural}
                  maxLength={40}
                  onChange={(e) => set(role, 'plural', e.target.value)}
                  className={inputClass}
                />
              )}
            </div>
          ))}
          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-gray-100 bg-gray-50">
          <button type="button" disabled={busy} onClick={() => setForm(fromOverrides(null))} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50">
            <RotateCcw size={14} /> Voltar aos padrões
          </button>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 text-sm font-medium border border-gray-200 text-gray-700 rounded-lg hover:bg-white disabled:opacity-50">
              Cancelar
            </button>
            <button type="button" disabled={busy} onClick={submit} className="flex items-center gap-2 px-4 py-2 text-sm font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RoleLabelsModal;
