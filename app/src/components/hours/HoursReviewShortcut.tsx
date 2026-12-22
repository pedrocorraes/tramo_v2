import React, { useState } from 'react';
import { Clock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useHoursReview } from '../../hooks/useHoursReview.ts';
import { HOURS_REVIEW } from '../../config/hoursReview.ts';
import HoursReviewPanel from './HoursReviewPanel.tsx';

// Item 285 — atalho "Horas a conferir (N)" no desempenho de uma pessoa (Equipe; e Meu Perfil, para a própria). Só
// aparece se houver o que conferir. Quem não é owner/admin/manager só vê o atalho no próprio desempenho.

interface HoursReviewShortcutProps {
  personId: string;
  personName?: string | null;
}

const MANAGER_ROLES = ['owner', 'admin', 'manager'];

const HoursReviewShortcut: React.FC<HoursReviewShortcutProps> = ({ personId, personName }) => {
  const { user } = useAuth();
  const allowed = !!user?.id && (user.id === personId || MANAGER_ROLES.includes(user.role || ''));
  const [open, setOpen] = useState(false);
  const review = useHoursReview({ personId, periodDays: HOURS_REVIEW.defaultPeriodDays, enabled: allowed });
  const isMe = user?.id === personId;
  const title = isMe ? 'Suas horas a conferir' : `Horas a conferir — ${(personName || '').trim() || 'pessoa'}`;
  if (!allowed || review.loading || review.error || review.strongCount === 0) {
    // com a lista aberta e tudo corrigido, o atalho some mas a lista continua aberta até ser fechada
    return open ? <HoursReviewPanel open onClose={() => { setOpen(false); review.reload(); }} personId={personId} title={title} layerClassName="z-[9999]" /> : null;
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
        title={`Registros dos últimos ${HOURS_REVIEW.defaultPeriodDays} dias que podem estar errados`}
      >
        <Clock size={13} /> Horas a conferir ({review.strongCount})
      </button>
      <HoursReviewPanel open={open} onClose={() => { setOpen(false); review.reload(); }} personId={personId} title={title} layerClassName="z-[9999]" />
    </>
  );
};

export default HoursReviewShortcut;
