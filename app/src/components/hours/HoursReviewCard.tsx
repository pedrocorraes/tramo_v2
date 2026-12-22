import React, { useState } from 'react';
import { Clock, ChevronRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useHoursReview } from '../../hooks/useHoursReview.ts';
import { HOURS_REVIEW } from '../../config/hoursReview.ts';
import HoursReviewPanel from './HoursReviewPanel.tsx';

// Item 285 — cartão "Horas a conferir" do Dashboard. scope "mine" (Meu Painel, todos os papéis): só os registros da
// própria pessoa. scope "team" (Visão da Equipe, só owner/admin/manager): os de toda a equipe.
// Ajuste C (26/10/2026): o Dashboard lê uma vez (useHoursReview) e põe o cartão em dois lugares:
//   placement "top"    — no alto da página, em destaque, SÓ quando há registro a conferir (os avisos leves não contam);
//   placement "inline" — o lugar de sempre (antes de Aniversários): a linha discreta quando não há nada, ou o aviso de
//                        falha com "Tentar de novo"; com registro a conferir, fica vazio (o cartão está no alto).

type HoursReviewState = ReturnType<typeof useHoursReview>;

interface HoursReviewCardProps {
  scope: 'mine' | 'team';
  review: HoursReviewState;
  placement: 'top' | 'inline';
}

const HoursReviewCard: React.FC<HoursReviewCardProps> = ({ scope, review, placement }) => {
  const { user } = useAuth();
  const [panelOpen, setPanelOpen] = useState(false);
  const personId = scope === 'mine' ? user?.id ?? null : null;
  const title = scope === 'mine' ? 'Suas horas a conferir' : 'Horas a conferir';
  const days = HOURS_REVIEW.defaultPeriodDays;
  // o resultado é desta aba (ao trocar Meu Painel ↔ Visão da Equipe, os números da outra não aparecem nem por um instante)
  const ready = !review.loading && review.isCurrent && !review.error;
  const failed = !review.loading && !!review.error;
  const hasStrong = ready && review.strongCount > 0;

  const close = () => {
    setPanelOpen(false);
    review.reload();
  };

  const people = scope === 'team'
    ? new Set(review.items.filter((i) => !i.light).map((i) => i.log.user_id)).size
    : 0;
  const lightText = review.lightCount > 0 ? ` · ${review.lightCount} aviso${review.lightCount === 1 ? '' : 's'} leve${review.lightCount === 1 ? '' : 's'}` : '';

  let body: React.ReactNode = null;
  if (placement === 'top') {
    if (hasStrong) {
      body = (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="w-full text-left bg-amber-50 p-4 sm:p-5 rounded-xl shadow-sm border border-amber-300 border-l-4 border-l-amber-500 hover:bg-amber-100 transition-colors flex items-center gap-3"
        >
          <span className="shrink-0 w-10 h-10 rounded-full bg-white flex items-center justify-center"><Clock size={20} className="text-amber-600" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-gray-900">{title} ({review.strongCount})</span>
            <span className="block text-xs text-gray-600 mt-0.5">
              {scope === 'team'
                ? `${review.strongCount} registro${review.strongCount === 1 ? '' : 's'} de ${people} pessoa${people === 1 ? '' : 's'} nos últimos ${days} dias`
                : `${review.strongCount} registro${review.strongCount === 1 ? '' : 's'} nos últimos ${days} dias`}
              {' '}— cronômetro esquecido, lançamento longo ou ao mesmo tempo que outro.{lightText}
            </span>
          </span>
          <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 sm:px-3 text-xs sm:text-sm font-semibold text-white">
            Conferir <ChevronRight size={16} />
          </span>
        </button>
      );
    }
  } else if (failed) {
    body = (
      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
        <Clock size={14} className="text-gray-400" />
        Não foi possível conferir as horas.
        <button type="button" onClick={review.reload} className="font-semibold text-primary-600 hover:text-primary-700 underline">Tentar de novo</button>
      </div>
    );
  } else if (ready && review.strongCount === 0) {
    body = (
      <button type="button" onClick={() => setPanelOpen(true)} className="flex items-center gap-2 text-xs text-gray-400 hover:text-gray-600">
        <Clock size={14} />
        {title}: nada nos últimos {days} dias{lightText}
      </button>
    );
  }

  return (
    <>
      {body}
      <HoursReviewPanel open={panelOpen} onClose={close} personId={personId} title={title} />
    </>
  );
};

export default HoursReviewCard;
