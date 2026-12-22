// Item 4 (09/12/2026, Bloco 54): "Sócio" = o Administrador (admin) com a chave do Titular ligada. A chave segue sendo o que
// libera, no banco, configurar os outros Administradores e a si mesmo e corrigir o próprio ponto; na tela, a pessoa aparece como
// Sócio (contexts/SociosContext) e o Titular escolhe Sócio ou Administrador pela troca de papel (roleChoiceOptions, abaixo).
// Hierarquia de gestão — espelha caller_can_manage_role() do banco (Itens 231/232):
// owner → todos (inclusive outro owner e si mesmo); admin → manager/team/member; manager → team/member.
// Só decide o que a TELA mostra; quem decide de verdade é o banco (RLS + triggers).
// V1-31 (Bloco 33): com a chave do Sócio Titular ligada para quem chama (callerHasKey), o admin gerencia também os
// outros admins e a si mesmo — a ficha (valor/hora e o histórico, capacidade, dias, aviso de saída, ponto, contato), o
// papel, arquivar e reativar, convidar e excluir convite de admin. O owner NUNCA entra: ninguém abaixo dele mexe nele.
// Sem a chave (ou com a tabela do Bloco 33 ainda fora do banco), a regra de hoje.
export const canManageRole = (
  callerRole: string | null | undefined,
  targetRole: string | null | undefined,
  callerHasKey = false
): boolean => {
  const target = targetRole || 'member';
  switch (callerRole) {
    case 'owner': return true;
    case 'admin': return ['manager', 'team', 'member'].includes(target) || (callerHasKey && target === 'admin');
    case 'manager': return ['team', 'member'].includes(target);
    default: return false;
  }
};

// Item 292 / V1-31 (Bloco 33) — quem CONFIGURA quem (os dados de gestão e o ponto). É a mesma regra de quem gerencia
// quem, com a chave: o admin com a chave configura outro admin e a si mesmo. A antiga chave de tela
// ADMIN_CONFIGURES_ADMIN_ENABLED saiu — a chave agora é por pessoa e vem do banco (services/adminKeyService.ts).
export const canConfigureRole = (
  callerRole: string | null | undefined,
  targetRole: string | null | undefined,
  callerHasKey = false
): boolean => canManageRole(callerRole, targetRole, callerHasKey);

// Item 241 — troca de papel no modal da Equipe. O 'client' é externo e fica fora do seletor.
export const ASSIGNABLE_ROLES = ['owner', 'admin', 'manager', 'team', 'member'] as const;
export type AssignableRole = typeof ASSIGNABLE_ROLES[number];

// Papéis que quem está logado pode atribuir àquela pessoa — as MESMAS regras do banco (guard_profiles_update e
// profiles_update, Itens 231/232): só owner e admin trocam papéis; ninguém troca o PRÓPRIO papel; precisa gerenciar o
// papel ATUAL da pessoa e o NOVO (admin só mexe em manager/team/member — não cria admin nem owner; owner pode tudo); e nenhuma
// troca vai PARA nem sai DE 'client' (guard_client_role).
// V1-31 (Bloco 33): o admin com a chave também atribui e tira 'admin' — nunca 'owner'.
export const rolesAssignableBy = (
  callerRole: string | null | undefined,
  targetRole: string | null | undefined,
  isSelf: boolean,
  callerHasKey = false
): AssignableRole[] => {
  if (isSelf) return [];
  if (callerRole !== 'owner' && callerRole !== 'admin') return [];
  if (targetRole === 'client') return []; // o papel 'client' não entra nem sai por troca de papel (só pelo convite do portal)
  if (!canManageRole(callerRole, targetRole, callerHasKey)) return [];
  const current = targetRole || 'member';
  // Item 275.2: ninguém vira owner pela troca de papel — o banco só aceita um por escritório (Item 249) e recusava;
  // trocar o owner é pela "Transferir propriedade" da Equipe
  return ASSIGNABLE_ROLES.filter(role => role !== current && role !== 'owner' && canManageRole(callerRole, role, callerHasKey));
};

// Item 4 (decisões do Pedro, 09/12/2026): as escolhas da troca de papel com o Sócio. "socio" não é papel do banco: é o admin
// com a chave ligada. Só o Titular escolhe entre Sócio e Administrador (ligar ou desligar a chave); os outros veem as escolhas
// de rolesAssignableBy (o Sócio configura Administradores, mas não faz outro Sócio).
export type RoleChoice = AssignableRole | 'socio';
const CHOICE_ORDER: RoleChoice[] = ['socio', 'admin', 'manager', 'team', 'member'];

export const roleChoiceOptions = (
  callerRole: string | null | undefined,
  targetRole: string | null | undefined,
  targetIsSocio: boolean,
  isSelf: boolean,
  callerHasKey = false
): RoleChoice[] => {
  const base = rolesAssignableBy(callerRole, targetRole, isSelf, callerHasKey);
  if (callerRole !== 'owner' || isSelf || targetRole === 'owner' || targetRole === 'client') return base;
  const current: RoleChoice = targetIsSocio && targetRole === 'admin' ? 'socio' : ((targetRole || 'member') as RoleChoice);
  return CHOICE_ORDER.filter(c => c !== current && (c === 'socio' || (c === 'admin' && current === 'socio') || base.includes(c as AssignableRole)));
};

/** A escolha muda quem é sócio (o aviso da linha da DRE)? */
export const choiceChangesSocio = (fromIsSocio: boolean, to: RoleChoice): boolean => fromIsSocio !== (to === 'socio');
