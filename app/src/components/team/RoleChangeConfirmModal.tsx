import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { describeRoleChange, namesMatch, needsTypedConfirmation, ROLE_SUMMARY } from '../../utils/roleChange.ts';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { AVISO_DRE_SOCIO, avisoDreSocioAPartirDeHoje, hojeEmBrasilia, SOCIO_LABEL } from '../../utils/roleLabels.ts';
import { drePeriodService } from '../../services/drePeriodService.ts';

// Item 241 — confirmação da troca de papel. Promover a owner (ou rebaixar um owner) pede digitar o nome da pessoa.
// Item 4 (09/12/2026): "socio" (o Administrador com a chave) como papel de origem ou de destino, e o aviso da linha da DRE
// quando a pessoa vira ou deixa de ser Sócio.
interface RoleChangeConfirmModalProps {
  memberName: string;
  fromRole: string | null;
  toRole: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

const RoleChangeConfirmModal: React.FC<RoleChangeConfirmModalProps> = ({ memberName, fromRole, toRole, busy, error, onConfirm, onCancel }) => {
  const { label: roleLabelOf } = useRoleLabels(); // Item 274.21
  const roleLabel = (r: string | null) => (r === 'socio' ? SOCIO_LABEL.singular : roleLabelOf(r));
  const mudaSocio = (fromRole === 'socio') !== (toRole === 'socio');
  // Bloco 58: com os períodos no banco, a troca vale só a partir de hoje (o texto novo); sem eles, o texto de antes
  const [comVigencia, setComVigencia] = useState<boolean>(drePeriodService.knownAvailable() === true);
  useEffect(() => {
    if (!mudaSocio) return;
    let cancelado = false;
    drePeriodService.disponivel().then((ok) => { if (!cancelado) setComVigencia(ok); });
    return () => { cancelado = true; };
  }, [mudaSocio]);
  const [typed, setTyped] = useState('');
  const reinforced = needsTypedConfirmation(fromRole, toRole);
  const { gain, lose } = describeRoleChange(fromRole, toRole);
  const canConfirm = !busy && (!reinforced || namesMatch(typed, memberName));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            {reinforced && <AlertTriangle size={22} className="text-amber-500 shrink-0 mt-0.5" />}
            <h2 className="text-base font-bold text-gray-900">
              Mudar {memberName} de {roleLabel(fromRole)} para {roleLabel(toRole)}?
            </h2>
          </div>

          <p className="text-sm text-gray-600">{ROLE_SUMMARY[toRole]}</p>

          {mudaSocio && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-aviso-dre>
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-500" />
              <span>{comVigencia ? avisoDreSocioAPartirDeHoje(toRole === 'socio', hojeEmBrasilia()) : AVISO_DRE_SOCIO}</span>
            </div>
          )}

          {gain.length > 0 && (
            <div>
              <p className="text-xs font-bold text-green-700 uppercase mb-1">Passa a poder</p>
              <ul className="text-sm text-gray-700 list-disc pl-5 space-y-0.5">
                {gain.map(item => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}
          {lose.length > 0 && (
            <div>
              <p className="text-xs font-bold text-red-700 uppercase mb-1">Deixa de poder</p>
              <ul className="text-sm text-gray-700 list-disc pl-5 space-y-0.5">
                {lose.map(item => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-gray-400">
            Resumo do inventário de permissões. Quem tem a sessão aberta passa a ver o novo papel ao voltar para a tela.
          </p>

          {reinforced && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <label className="block text-xs font-bold text-amber-800 mb-2">
                Mudança de {roleLabelOf('owner').toLowerCase()}. Para confirmar, digite o nome: <span className="font-extrabold">{memberName}</span>
              </label>
              <input
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoFocus
                className="w-full px-3 py-2 border border-amber-300 rounded-md text-sm focus:ring-2 focus:ring-amber-400 outline-none"
                placeholder={memberName}
              />
            </div>
          )}

          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onCancel} disabled={busy} className="flex-1 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-xl font-medium hover:bg-gray-50 disabled:opacity-50">
              Cancelar
            </button>
            <button type="button" onClick={onConfirm} disabled={!canConfirm} className="flex-1 py-2.5 bg-primary-600 text-white rounded-xl font-bold hover:bg-primary-700 disabled:opacity-50">
              {busy ? 'Alterando...' : 'Mudar papel'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RoleChangeConfirmModal;
