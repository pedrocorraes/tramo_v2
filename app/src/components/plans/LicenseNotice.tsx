import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, Lock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { daysUntil } from '../../services/planService.ts';
import { canSeeUpgradeNotice } from './UpgradeNotice.tsx';

// Item 277 — aviso discreto da licença, numa linha acima das telas internas:
// - teste grátis (dias que faltam) e pagamento pendente (até quando funciona): só owner, admin e manager, como o cadeado (Q-E.3);
// - somente leitura: para toda a equipe, que precisa saber por que não consegue criar nem editar.
// Licença permanente, ativa, o seletor de teste e o portal não mostram nada. O link para a Assinatura é só do owner (Q-D.13).

const fmt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

const LicenseNotice: React.FC = () => {
  const { user } = useAuth();
  const { info, isLoading } = usePlan();
  if (isLoading || !info || !user || user.is_guest || info.source === 'test') return null;

  const manager = canSeeUpgradeNotice(user.role);
  const isOwner = user.role === 'owner';
  let text: string | null = null;
  let tone = 'border-gray-200 bg-gray-50 text-gray-600';
  let Icon = Clock;

  if (info.status === 'read_only') {
    text = info.source === 'trial' && info.trial_ends_at
      ? `Modo somente leitura: o teste grátis terminou em ${fmt(info.trial_ends_at)}. Tudo continua guardado; criar e editar voltam com a assinatura.`
      : 'Modo somente leitura: a licença venceu. Tudo continua guardado; criar e editar voltam quando a assinatura for regularizada.';
    tone = 'border-red-200 bg-red-50 text-red-800';
    Icon = Lock;
  } else if (info.status === 'trial' && manager && info.trial_ends_at) {
    const days = daysUntil(info.trial_ends_at);
    const left = days === 0 ? 'termina hoje' : days === 1 ? 'falta 1 dia' : `faltam ${days} dias`;
    text = `Teste grátis do Tramo: ${left} (até ${fmt(info.trial_ends_at)}).`;
  } else if (info.status === 'past_due' && manager) {
    text = info.grace_ends_at
      ? `Pagamento pendente: o sistema funciona normalmente até ${fmt(info.grace_ends_at)}.`
      : 'Pagamento pendente.';
    tone = 'border-amber-200 bg-amber-50 text-amber-800';
  }
  if (!text) return null;

  return (
    <div role="status" className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-1.5 text-xs ${tone}`}>
      <Icon size={13} className="shrink-0" />
      <span>{text}</span>
      {isOwner && (
        <Link to="/settings?tab=subscription" className="font-semibold underline underline-offset-2 hover:opacity-80">
          Assinar ou gerenciar
        </Link>
      )}
    </div>
  );
};

export default LicenseNotice;
