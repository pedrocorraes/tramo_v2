import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, Users } from 'lucide-react';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { useUserRole } from '../../hooks/useUserRole.ts';
import { HelpFrontmatter } from '../../utils/helpFrontmatter.ts';
import { rolesInOrder, MANAGEMENT_ROLES } from '../../services/helpContent.ts';
import { FEATURE_TEXTS, FeatureKey } from '../../config/plans.ts';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { canSeeUpgradeNotice } from '../plans/UpgradeNotice.tsx';

// Central de Ajuda — as caixas "Quem pode" e "Plano", GERADAS do cabeçalho do artigo (planta, seção 3.6):
//   - Quem pode usa os nomes que o escritório deu aos papéis (decisão 5); todos os cinco = "toda a equipe"; os papéis de
//     `so_na_equipe` vêm à parte, "só nos projetos em que estão na equipe" (revisão da Rodada 3);
//   - Plano sai do catálogo do painel (planWith): se o catálogo mudar, o artigo muda sozinho. Para a gestão, com o link
//     "Conhecer os planos", como o cadeado (Q-E.3); para Coordenador e Colaborador, só o aviso.

const ALL_INTERNAL = ['owner', 'admin', 'manager', 'team', 'member'];

const joinNames = (names: string[]): string => {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
};

export const QuemPodeBox: React.FC<{ meta: HelpFrontmatter; compact?: boolean }> = ({ meta, compact }) => {
  const { label } = useRoleLabels();
  if (meta.papeis.length === 0) return null;
  const teamOnly = rolesInOrder(meta.so_na_equipe.filter((r) => ALL_INTERNAL.includes(r) && meta.papeis.includes(r)));
  const internal = rolesInOrder(meta.papeis.filter((r) => ALL_INTERNAL.includes(r) && !teamOnly.includes(r)));
  const guest = meta.papeis.includes('guest');
  const everyone = teamOnly.length === 0 && ALL_INTERNAL.every((r) => internal.includes(r));
  const names = everyone ? ['toda a equipe'] : internal.map((r) => label(r));
  if (guest) names.push(everyone ? 'o convidado do portal' : 'convidado do portal');
  const onlyManagement = !everyone && teamOnly.length === 0 && internal.length > 0 && internal.every((r) => MANAGEMENT_ROLES.includes(r));
  return (
    <div className={`flex items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 text-gray-700 ${compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'}`}>
      <Users size={compact ? 14 : 16} className="mt-0.5 shrink-0 text-primary-600" />
      <p>
        <span className="font-semibold text-gray-900">Quem pode:</span> {joinNames(names)}
        {teamOnly.length > 0 && <>{names.length > 0 ? '; ' : ''}{joinNames(teamOnly.map((r) => label(r)))}, só nos projetos em que estão na equipe</>}.
        {onlyManagement && <span className="text-gray-500"> Quem não está nesta lista lê o artigo, mas não vê essa parte do sistema.</span>}
      </p>
    </div>
  );
};

export const PlanoBox: React.FC<{ meta: HelpFrontmatter; compact?: boolean }> = ({ meta, compact }) => {
  const role = useUserRole();
  const { featureText, planWith } = usePlan();
  const feature = meta.plano as FeatureKey;
  if (!feature || !(feature in FEATURE_TEXTS)) return null;
  const plano = planWith(feature);
  return (
    <div className={`flex items-start gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50 text-gray-700 ${compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'}`}>
      <Lock size={compact ? 14 : 16} className="mt-0.5 shrink-0 text-gray-400" />
      <p>
        <span className="font-semibold text-gray-900">Plano:</span> {featureText(feature).label} — {plano ? <>disponível a partir do plano <strong>{plano}</strong></> : 'fora dos planos à venda no momento'}.
        {canSeeUpgradeNotice(role) && (
          <>
            {' '}
            <Link to="/planos" className="font-semibold text-primary-600 hover:text-primary-700 hover:underline">Conhecer os planos</Link>
          </>
        )}
      </p>
    </div>
  );
};
