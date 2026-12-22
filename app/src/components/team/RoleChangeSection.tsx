import React, { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { roleChoiceOptions, type RoleChoice } from '../../utils/roleHierarchy.ts';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { ADMINISTRADOR_DESCRICAO, SOCIO_DESCRICAO, SOCIO_LABEL } from '../../utils/roleLabels.ts';
import type { RoleChangeRecord } from '../../services/teamService.ts';
import RoleChangeConfirmModal from './RoleChangeConfirmModal.tsx';

// Item 241 — seção "Papel" do modal de configuração do colaborador. Componente "burro": quem busca e grava é o hook
// useMemberRoleChange. O seletor só oferece o que quem está logado pode atribuir àquela pessoa (mesmas regras do banco);
// para quem não pode trocar, mostra o papel sem edição. Item 4 (09/12/2026): o Titular escolhe também entre Sócio e Administrador
// (a chave), com a frase de cada um; "socio" vai para o hook como uma escolha (useMemberRoleChange liga ou desliga a chave).
interface RoleChangeSectionProps {
  memberName: string;
  memberRole: string | null;
  isSelf: boolean;
  currentUserRole: string | null;
  history: RoleChangeRecord[];
  busy: boolean;
  error: string | null;
  onChangeRole: (newRole: string) => Promise<boolean>;
  onClearError: () => void;
  /** V1-31 (Bloco 33): quem está logado é Sócio (Administrador com a chave do Titular) — também atribui e tira 'admin' */
  callerHasKey?: boolean;
  /** Item 4: a pessoa é Sócia (Administrador com a chave) */
  memberIsSocio?: boolean;
}

const RoleChangeSection: React.FC<RoleChangeSectionProps> = ({
  memberName, memberRole, isSelf, currentUserRole, history, busy, error, onChangeRole, onClearError, callerHasKey = false, memberIsSocio = false
}) => {
  const { label: roleLabel } = useRoleLabels(); // Item 274.21
  const [selected, setSelected] = useState<RoleChoice | ''>('');
  const [confirming, setConfirming] = useState(false);

  const options = roleChoiceOptions(currentUserRole, memberRole, memberIsSocio, isSelf, callerHasKey);
  const socioAtual = memberIsSocio && memberRole === 'admin';
  const choiceLabel = (c: string | null) => (c === 'socio' ? SOCIO_LABEL.singular : roleLabel(c));
  const currentLabel = socioAtual ? SOCIO_LABEL.singular : roleLabel(memberRole);
  // a frase da escolha Sócio / Administrador (só o Titular vê as duas)
  const frase = selected === 'socio' ? SOCIO_DESCRICAO : selected === 'admin' && currentUserRole === 'owner' ? ADMINISTRADOR_DESCRICAO : null;
  const readOnlyHint = isSelf
    ? 'Ninguém altera o próprio papel.'
    : `Só ${roleLabel('owner')} e ${roleLabel('admin')} alteram papéis.`;

  const handleConfirm = async () => {
    const ok = await onChangeRole(selected);
    if (ok) {
      setConfirming(false);
      setSelected('');
    }
  };

  return (
    <div className="mb-4 pb-4 border-b border-gray-100">
      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Papel</label>
      {options.length === 0 ? (
        <>
          <p className="text-sm font-bold text-gray-800">{currentLabel}</p>
          <p className="text-[11px] text-gray-400">{readOnlyHint}</p>
        </>
      ) : (
        <div className="flex items-center gap-2">
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value as RoleChoice | '')}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-xl text-sm font-bold text-gray-800 focus:ring-2 focus:ring-primary-500 outline-none"
          >
            <option value="">{currentLabel} (atual)</option>
            {options.map(role => <option key={role} value={role}>{choiceLabel(role)}</option>)}
          </select>
          <button
            type="button"
            disabled={!selected}
            onClick={() => { onClearError(); setConfirming(true); }}
            className="px-3 py-2 text-sm font-bold bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-40"
          >
            Alterar
          </button>
        </div>
      )}

      {frase && <p className="mt-1.5 text-[11px] text-gray-500" data-frase-papel>{frase}</p>}

      {history.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {history.map(change => (
            <li key={change.id} className="text-[11px] text-gray-400">
              {change.changed_by_name ?? 'Sistema'} mudou de {roleLabel(change.old_role)} para {roleLabel(change.new_role)} · {format(parseISO(change.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
            </li>
          ))}
        </ul>
      )}

      {confirming && selected && (
        <RoleChangeConfirmModal
          memberName={memberName}
          fromRole={socioAtual ? 'socio' : memberRole}
          toRole={selected}
          busy={busy}
          error={error}
          onConfirm={handleConfirm}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
};

export default RoleChangeSection;
