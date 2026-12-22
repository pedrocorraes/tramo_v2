import React, { useEffect, useMemo, useState } from 'react';
import { Crown, Loader2, X } from 'lucide-react';
import { namesMatch } from '../../utils/roleChange.ts';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { hojeEmBrasilia, memberRoleLabel, SOCIO_LABEL } from '../../utils/roleLabels.ts';
import { useSocios } from '../../contexts/SociosContext.tsx';
import { drePeriodService } from '../../services/drePeriodService.ts';

// Item 275.2 (#7, passo 4) — transferir a titularidade do escritório (Item 291: antes "propriedade") (só o owner; Q-D.13). Componente "burro": quem grava
// é a função do banco transfer_ownership (Item 249), chamada pela página. Confirmação reforçada: digitar o nome da pessoa.

export interface TransferCandidate {
  id: string;
  name: string;
  email: string;
  role: string | null;
}

// Item 4 (09/12/2026, Bloco 54): o Titular escolhe para onde vai o Titular atual — Sócio (o padrão; Administrador com a chave),
// Administrador, Gerente, Coordenador ou Colaborador
export type NewRole = 'socio' | 'admin' | 'manager' | 'team' | 'member';
const MY_ROLE_OPTIONS: NewRole[] = ['socio', 'admin', 'manager', 'team', 'member'];

interface TransferOwnershipModalProps {
  candidates: TransferCandidate[];
  busy: boolean;
  error: string | null;
  onConfirm: (newOwnerId: string, myNewRole: NewRole) => void;
  onClose: () => void;
}

const TransferOwnershipModal: React.FC<TransferOwnershipModalProps> = ({ candidates, busy, error, onConfirm, onClose }) => {
  const { label: labelOf } = useRoleLabels();
  const label = (r: string | null) => (r === 'socio' ? SOCIO_LABEL.singular : labelOf(r));
  // Item 4: o papel de cada pessoa da lista com a mesma regra do cartão Sócios (o Administrador com a chave é Sócio)
  const { isSocio } = useSocios();
  const papelDe = (c: TransferCandidate) => (c.role === 'admin' && isSocio(c.id) ? memberRoleLabel(c.role, true) : label(c.role));
  // Bloco 58: com a linha da DRE com vigência, deixar de ser sócio vale só a partir de hoje
  const [comVigencia, setComVigencia] = useState<boolean>(drePeriodService.knownAvailable() === true);
  useEffect(() => { let c = false; drePeriodService.disponivel().then((ok) => { if (!c) setComVigencia(ok); }); return () => { c = true; }; }, []);
  const [newOwnerId, setNewOwnerId] = useState('');
  const [myRole, setMyRole] = useState<NewRole>('socio');
  const [typed, setTyped] = useState('');
  const chosen = useMemo(() => candidates.find((c) => c.id === newOwnerId) || null, [candidates, newOwnerId]);
  const canConfirm = !!chosen && namesMatch(typed, chosen.name) && !busy;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-gray-100">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary-50 text-primary-700"><Crown size={18} /></div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Transferir a titularidade do escritório</h2>
              <p className="text-xs text-gray-500 mt-0.5">Só existe um {label('owner').toLowerCase()} por escritório. Depois da transferência, só a outra pessoa cuida da assinatura, da cobrança e de uma nova transferência.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="p-1 rounded-full text-gray-400 hover:bg-gray-100 disabled:opacity-50" aria-label="Fechar"><X size={20} /></button>
        </div>

        <div className="p-6 space-y-4">
          {candidates.length === 0 ? (
            <p className="text-sm text-gray-600">Ninguém pode receber a titularidade agora: a pessoa precisa ser do escritório, estar ativa e já ter aceitado o convite (ter conta).</p>
          ) : (
            <>
              <label className="block text-xs font-bold text-gray-600">
                Quem passa a ser {label('owner').toLowerCase()}
                <select
                  value={newOwnerId}
                  onChange={(e) => { setNewOwnerId(e.target.value); setTyped(''); }}
                  disabled={busy}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="">Escolha uma pessoa</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} · {papelDe(c)}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold text-gray-600">
                Para onde vai o Titular atual?
                <select
                  value={myRole}
                  onChange={(e) => setMyRole(e.target.value as NewRole)}
                  disabled={busy}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {MY_ROLE_OPTIONS.map((r) => <option key={r} value={r}>{label(r)}</option>)}
                </select>
              </label>
              {chosen && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-2">
                  <p><strong>{chosen.name}</strong> passa a ser {label('owner').toLowerCase()} e você passa a ser {label(myRole).toLowerCase()}. Só {chosen.name} poderá desfazer, transferindo de volta.{myRole !== 'socio' ? (comVigencia ? ` Você deixa de ser sócio: a partir de hoje (${hojeEmBrasilia()}), os seus pagamentos voltam a entrar na DRE junto com a Equipe; os meses anteriores continuam em "Remuneração dos sócios".` : ' Você deixa de ser sócio: a sua linha da DRE muda em todos os meses, inclusive os anteriores.') : ''}</p>
                  <label className="block text-xs font-bold text-amber-900">
                    Para confirmar, digite o nome: {chosen.name}
                    <input
                      type="text"
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      disabled={busy}
                      className="mt-1 w-full px-3 py-2 border border-amber-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                      autoComplete="off"
                    />
                  </label>
                </div>
              )}
            </>
          )}
          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-100 bg-gray-50">
          <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 text-sm font-medium border border-gray-200 text-gray-700 rounded-lg hover:bg-white disabled:opacity-50">Cancelar</button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => chosen && onConfirm(chosen.id, myRole)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-bold bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
          >
            {busy && <Loader2 size={14} className="animate-spin" />} Transferir
          </button>
        </div>
      </div>
    </div>
  );
};

export default TransferOwnershipModal;
