import React from 'react';
import { Check, Lock } from 'lucide-react';
import { PLAN_MODULES, FeatureKey, BaseKey } from '../../config/plans.ts';
import { featureText, PlanCatalog } from '../../services/planCatalogService.ts';
import type { OfficePlan } from '../../services/planService.ts';
import type { GuestUse, PlanUsage, StorageState } from '../../services/usageService.ts';
import { formatBytes } from '../../utils/formatBytes.ts';

// A aba "Consumo do plano" (Configurações, só do Sócio Titular): o que o plano prevê e quanto já foi usado.
// Só mostra: os dados chegam prontos da página.

interface PlanUsageTabProps {
  planLabel: string;
  info: OfficePlan | null;
  has: (feature: FeatureKey) => boolean;
  catalog: PlanCatalog;
  /** null = ainda carregando (ou não carregou) */
  users: number | null;
  storage: StorageState | null;
  usage: PlanUsage | null;
  onSeePlans: () => void;
}

interface CardProps {
  title: string;
  value: string;
  detail: string;
  /** usado / limite; ausente = sem barra (sem limite, fora do plano ou carregando) */
  meter?: { used: number; limit: number };
  locked?: boolean;
}

const Card: React.FC<CardProps> = ({ title, value, detail, meter, locked }) => {
  const percent = meter && meter.limit > 0 ? Math.min(100, Math.round((meter.used / meter.limit) * 100)) : 0;
  const bar = percent >= 100 ? 'bg-red-500' : percent >= 80 ? 'bg-amber-500' : 'bg-primary-500';
  return (
    <li className={`rounded-lg border border-gray-200 px-4 py-3 flex flex-col gap-1.5 ${locked ? 'bg-gray-50' : ''}`}>
      <h3 className="text-sm font-medium text-gray-500">{title}</h3>
      <p className={`text-lg font-bold flex items-center gap-2 ${locked ? 'text-gray-400' : 'text-gray-900'}`}>
        {locked && <Lock size={16} />}
        {value}
      </p>
      {meter && (
        <div
          role="progressbar"
          aria-label={title}
          aria-valuenow={meter.used}
          aria-valuemin={0}
          aria-valuemax={meter.limit}
          aria-valuetext={value}
          className="h-2 rounded-full bg-gray-100 overflow-hidden"
        >
          {/* um mínimo visível quando há algum uso, mesmo que pequeno */}
          <div className={`h-full rounded-full ${bar}`} style={{ width: `${meter.used > 0 ? Math.max(percent, 2) : 0}%` }} />
        </div>
      )}
      <p className="text-xs text-gray-500">{detail}</p>
    </li>
  );
};

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;

const usersCard = (users: number | null, limit: number | null | undefined): CardProps => {
  const title = 'Usuários (equipe)';
  if (users === null || limit === undefined) return { title, value: '—', detail: 'Ativos e convites pendentes.' };
  if (limit === null) return { title, value: String(users), detail: 'Sem limite no plano. Ativos e convites pendentes.' };
  const free = limit - users;
  const vacancies = free > 0 ? plural(free, 'vaga livre', 'vagas livres') : free === 0 ? 'Nenhuma vaga livre' : 'Acima do limite';
  return { title, value: `${users} de ${limit}`, meter: { used: users, limit }, detail: `${vacancies}. Contam ativos e convites pendentes.` };
};

const storageCard = (storage: StorageState | null, info: OfficePlan | null): CardProps => {
  const title = 'Armazenamento';
  if (!storage) return { title, value: '—', detail: 'Espaço dos arquivos do escritório.' };
  if (storage.limit_bytes === null) return { title, value: formatBytes(storage.used_bytes), detail: 'Usados. Sem limite no plano.' };
  const free = Math.max(storage.limit_bytes - storage.used_bytes, 0);
  const trial = info?.status === 'trial';
  const planBytes = typeof info?.storage_gb === 'number' ? info.storage_gb * 1024 ** 3 : null;
  const after = trial && planBytes !== null && planBytes > storage.limit_bytes ? ` Depois de assinar: ${formatBytes(planBytes)}.` : '';
  return {
    title,
    value: `${formatBytes(storage.used_bytes)} de ${formatBytes(storage.limit_bytes)}`,
    meter: { used: storage.used_bytes, limit: storage.limit_bytes },
    detail: `${formatBytes(free)} disponíveis${trial ? ' no teste grátis' : ''}.${after}`,
  };
};

// o limite de convidados vale para cada projeto: a barra mostra o projeto com mais convidados
const guestCard = (title: string, included: boolean, limit: number | null | undefined, use: GuestUse | undefined): CardProps => {
  if (!included || limit === 0) return { title, value: 'Não incluído', locked: true, detail: 'O portal deste tipo de convidado não faz parte do plano.' };
  if (!use || limit === undefined) return { title, value: '—', detail: 'O limite vale para cada projeto.' };
  const total = use.total === 0
    ? 'Nenhum convidado ainda.'
    : `${plural(use.total, 'convidado', 'convidados')} em ${plural(use.projects, 'projeto', 'projetos')}.`;
  if (limit === null) return { title, value: String(use.total), detail: `Sem limite por projeto. ${total}` };
  return {
    title,
    value: `${use.max_in_project} de ${limit} por projeto`,
    meter: { used: use.max_in_project, limit },
    detail: `${use.total > 0 ? 'No projeto com mais convidados. ' : ''}${total}`,
  };
};

const PlanUsageTab: React.FC<PlanUsageTabProps> = ({ planLabel, info, has, catalog, users, storage, usage, onSeePlans }) => {
  const limits = info?.limits;
  const closed = usage ? usage.projects_total - usage.projects_open : 0;
  const cards: CardProps[] = [
    usersCard(users, limits?.max_users),
    storageCard(storage, info),
    guestCard('Clientes no portal', has('client_portal'), limits?.max_guests_client, usage?.client_guests),
    guestCard('Construtores no portal', has('builder_portal'), limits?.max_guests_builder, usage?.builder_guests),
    {
      title: 'Projetos',
      value: usage ? String(usage.projects_open) : '—',
      detail: `Sem limite no plano.${closed > 0 ? ` Mais ${plural(closed, 'arquivado ou perdido', 'arquivados ou perdidos')}.` : ''}`,
    },
    { title: 'Clientes cadastrados', value: usage ? String(usage.clients_total) : '—', detail: 'Sem limite no plano.' },
  ];

  const modules = PLAN_MODULES.map((module) => {
    const missing = module.rows.flatMap((row) => ('feature' in row && !has(row.feature) ? [row.feature as FeatureKey | BaseKey] : []));
    return { name: module.name, total: module.rows.length, included: module.rows.length - missing.length, missing };
  });

  return (
    <div className="p-5 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <section aria-labelledby="consumo-uso">
        <h2 id="consumo-uso" className="text-base font-semibold text-gray-900 mb-2">
          Uso do plano Tramo {planLabel}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => <Card key={card.title} {...card} />)}
        </ul>
      </section>

      <section aria-labelledby="consumo-funcoes">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 id="consumo-funcoes" className="text-base font-semibold text-gray-900">Funções incluídas, por área</h2>
          <button type="button" onClick={onSeePlans} className="text-sm font-medium text-primary-600 hover:underline">
            Comparar planos
          </button>
        </div>
        <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-5">
          {modules.map((module) => (
            <li key={module.name} className="flex items-start gap-2 text-sm">
              {module.missing.length === 0
                ? <Check size={16} className="mt-0.5 shrink-0 text-green-600" />
                : <Lock size={16} className="mt-0.5 shrink-0 text-amber-500" />}
              <span className="text-gray-700">
                {module.name} <span className="text-gray-400 whitespace-nowrap">{module.included} de {module.total}</span>
                {module.missing.length > 0 && (
                  <span className="block text-xs text-gray-500">
                    Falta: {module.missing.map((key) => featureText(catalog, key).label).join(', ')}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

export default PlanUsageTab;
