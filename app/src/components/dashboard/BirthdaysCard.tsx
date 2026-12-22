import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBackOriginState } from '../../hooks/useBackNavigation.ts';
import { Cake, ChevronRight } from 'lucide-react';
import { birthdayService } from '../../services/birthdayService.ts';
import { upcomingBirthdays, UpcomingBirthday, BIRTHDAY_WINDOW_DAYS } from '../../utils/birthdays.ts';

interface BirthdaysCardProps {
  officeId?: string | null;
  /** manager+: também clientes e integrantes dos projetos, e o atalho para a Equipe */
  full?: boolean;
}

// Item 280 (Fase 3) — "Aniversários": os de hoje e dos próximos 7 dias, de clientes e integrantes dos projetos, com atalho
// para o cadastro (manager+). Item 281 — a equipe (profiles.data_nascimento) para todos os papéis, só nome e dia, sem idade;
// o atalho para a Equipe só para manager+. Sem sino nem mensagem.
const BirthdaysCard: React.FC<BirthdaysCardProps> = ({ officeId, full = false }) => {
  const [items, setItems] = useState<UpcomingBirthday[] | null>(null);
  const originState = useBackOriginState(); // Item 304: o cadastro ou o projeto aberto daqui volta para o Dashboard

  useEffect(() => {
    if (!officeId) return;
    let cancelled = false;
    birthdayService.getPeople(officeId, { clientsAndMembers: full, teamLink: full }).then((res) => {
      if (cancelled) return;
      setItems(res.success ? upcomingBirthdays(res.data) : []);
    });
    return () => { cancelled = true; };
  }, [officeId, full]);

  if (!officeId || items === null) return null;

  return (
    <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm border border-gray-200">
      <h3 className="font-semibold text-gray-700 flex items-center gap-2 text-sm">
        <Cake size={16} className="text-primary-600" /> Aniversários
        <span className="text-xs font-normal text-gray-400">hoje e nos próximos {BIRTHDAY_WINDOW_DAYS} dias</span>
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-gray-400">Nenhum aniversário nos próximos {BIRTHDAY_WINDOW_DAYS} dias.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100">
          {items.map((b) => {
            const inner = (
              <>
                <span className={`shrink-0 w-16 text-xs font-bold ${b.daysUntil === 0 ? 'text-primary-600' : 'text-gray-500'}`}>{b.label}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-gray-800 group-hover:text-primary-700">
                    {/* Bloco 36 (decisão do Pedro, 10/11/2026): só o dia e o nome — sem idade para ninguém */}
                    {b.name}
                  </span>
                  <span className="block truncate text-xs text-gray-400">
                    {b.kind === 'client' ? 'Cliente' : b.kind === 'team' ? 'Equipe' : `Integrante · ${b.context || 'projeto'}`}
                  </span>
                </span>
                {b.link && <ChevronRight size={14} className="shrink-0 text-gray-300 group-hover:text-primary-500" />}
              </>
            );
            const title = b.kind === 'client' ? 'Abrir o cadastro do cliente' : b.kind === 'team' ? 'Abrir a Equipe' : 'Abrir o projeto (Documentos)';
            return (
              <li key={b.key}>
                {b.link
                  ? <Link to={b.link} state={originState} className="flex items-center gap-3 py-2 group" title={title}>{inner}</Link>
                  : <div className="flex items-center gap-3 py-2">{inner}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default BirthdaysCard;
