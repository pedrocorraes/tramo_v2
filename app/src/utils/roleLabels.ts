// Item 274.21: nomes dos papéis. Os papéis internos (owner, admin, manager, team, member) e as permissões NÃO mudam —
// só o nome que aparece na tela. Padrão em português (os da tela Equipe); o escritório pode escolher outros (owner/admin,
// Equipe → "Nomes dos papéis"), guardados em offices.role_labels (Bloco 274-C). Fonte única: todo lugar que mostra um
// papel passa por roleLabel()/rolePlural() ou pelo hook useRoleLabels() (que re-renderiza quando os nomes mudam).

export type LabeledRole = 'owner' | 'admin' | 'manager' | 'team' | 'member';
export const LABELED_ROLES: LabeledRole[] = ['owner', 'admin', 'manager', 'team', 'member'];

export interface RoleLabel {
  singular: string;
  plural: string;
}

export type RoleLabelOverrides = Partial<Record<LabeledRole, Partial<RoleLabel>>>;

// Item 274.23: o owner é um só por escritório — o nome dele não tem plural (o "plural" é o próprio singular, e é o
// título do grupo na Equipe). Os outros papéis têm singular e plural.
export const SINGULAR_ONLY_ROLES: LabeledRole[] = ['owner'];

// Item 291 (decisão do Pedro, 27/10/2026): nomes padrão Sócio Titular, Sócio-administrador, Gerente, Coordenador e
// Colaborador. Os valores do banco (owner, admin…) não mudam; os nomes escolhidos pelo escritório valem por cima destes.
// Item 4 (09/12/2026, Bloco 54): o admin passa a "Administrador" — o "Sócio" saiu do papel (abaixo, SOCIO_LABEL).
export const DEFAULT_ROLE_LABELS: Record<LabeledRole, RoleLabel> = {
  owner: { singular: 'Sócio Titular', plural: 'Sócio Titular' },
  admin: { singular: 'Administrador', plural: 'Administradores' },
  manager: { singular: 'Gerente', plural: 'Gerentes' },
  team: { singular: 'Coordenador', plural: 'Coordenadores' },
  member: { singular: 'Colaborador', plural: 'Colaboradores' },
};

// Papéis que não são do escritório (não se renomeiam)
const OTHER_LABELS: Record<string, string> = { client: 'Cliente', guest: 'Convidado' };

export const isLabeledRole = (role: string | null | undefined): role is LabeledRole =>
  !!role && (LABELED_ROLES as string[]).includes(role);

const clean = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Padrão + escolhas válidas (texto não vazio); o resto cai no padrão. */
export const mergeRoleLabels = (overrides: RoleLabelOverrides | null | undefined): Record<LabeledRole, RoleLabel> => {
  const merged: Record<LabeledRole, RoleLabel> = { ...DEFAULT_ROLE_LABELS };
  if (overrides && typeof overrides === 'object') {
    LABELED_ROLES.forEach((role) => {
      const o = overrides[role];
      if (!o || typeof o !== 'object') return;
      const singular = clean(o.singular) ?? DEFAULT_ROLE_LABELS[role].singular;
      merged[role] = {
        singular,
        // Item 274.23: papel de um só (owner) — o plural é sempre o singular, mesmo que um plural antigo esteja gravado
        plural: SINGULAR_ONLY_ROLES.includes(role) ? singular : clean(o.plural) ?? DEFAULT_ROLE_LABELS[role].plural,
      };
    });
  }
  return merged;
};

// Nomes em vigor (padrão + escolhas do escritório). Quem carrega e troca é o RoleLabelsProvider.
let current: Record<LabeledRole, RoleLabel> = { ...DEFAULT_ROLE_LABELS };

export const applyRoleLabelOverrides = (overrides: RoleLabelOverrides | null | undefined): void => {
  current = mergeRoleLabels(overrides);
};

export const currentRoleLabels = (): Record<LabeledRole, RoleLabel> => current;

/** Nome do papel no singular ("Sócio Titular"); sem papel = o nome de colaborador (mesmo comportamento de antes). */
export const roleLabel = (role: string | null | undefined): string => {
  if (isLabeledRole(role)) return current[role].singular;
  if (role && OTHER_LABELS[role]) return OTHER_LABELS[role];
  return role ? String(role) : current.member.singular;
};

/** Nome do papel no plural ("Sócios-administradores") — títulos dos grupos da Equipe e da Central de Tarefas. */
export const rolePlural = (role: string | null | undefined): string =>
  isLabeledRole(role) ? current[role].plural : roleLabel(role);

// Item 4 (decisões do Pedro, 09/12/2026; Bloco 54): "Sócio" não é papel do banco — é o Administrador (admin) com a chave do
// Titular ligada (a lista vem de office_socios(), contexts/SociosContext). É nome FIXO: o escritório não renomeia (não entra
// em Equipe › Nomes dos papéis, e offices.role_labels continua só com os cinco papéis).
export const SOCIO_LABEL: RoleLabel = { singular: 'Sócio', plural: 'Sócios' };

/** O nome do papel de uma pessoa, com o Sócio: o admin sócio é "Sócio"; o resto, pelo papel (roleLabel). */
export const memberRoleLabel = (role: string | null | undefined, socio: boolean): string =>
  socio && role === 'admin' ? SOCIO_LABEL.singular : roleLabel(role);

/** Item 4: as frases da escolha Sócio / Administrador (o convite, a engrenagem, a troca de papel). */
export const SOCIO_DESCRICAO =
  'Dono do escritório junto com o Titular. Configura toda a equipe, inclusive os Administradores, e corrige o próprio ponto. No Financeiro, entra como sócio: pró-labore na linha de sócios, retirada e aporte.';
export const ADMINISTRADOR_DESCRICAO =
  'Para quem cuida da gestão sem ser sócio, como um gerente financeiro. Acessa o Financeiro e as configurações do escritório, mas não configura sócios nem outros Administradores, e não corrige o próprio ponto.';
/** Item 4: virar ou deixar de ser Sócio muda a linha da DRE da pessoa (o banco acerta — Bloco 54). */
export const AVISO_DRE_SOCIO = 'A linha da DRE desta pessoa muda em todos os meses, inclusive os anteriores.';
/** Bloco 58 (decisões do Pedro, 11/12/2026): com a linha com vigência, a troca vale só a partir de hoje (o dia em Brasília).
 *  `vira` = a pessoa passa a ser Sócio; senão, deixa de ser. Sem o Bloco 58 no banco, vale o AVISO_DRE_SOCIO de antes. */
export const avisoDreSocioAPartirDeHoje = (vira: boolean, hoje: string): string =>
  vira
    ? `A partir de hoje (${hoje}), os pagamentos desta pessoa entram na DRE em "Remuneração dos sócios". Os meses anteriores continuam como estão.`
    : `A partir de hoje (${hoje}), os pagamentos desta pessoa voltam a entrar na DRE junto com a Equipe. Os meses anteriores continuam em "Remuneração dos sócios".`;
/** Bloco 58: o dia de hoje em Brasília, dd/mm/aaaa (o mesmo "hoje" que o banco grava na troca). */
export const hojeEmBrasilia = (agora: Date = new Date()): string =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(agora);

/** Item 291: a gestão com os nomes em vigor ("Sócio Titular, Administrador e Gerente") — mensagens de permissão. */
export const managementLabels = (): string => `${roleLabel('owner')}, ${roleLabel('admin')} e ${roleLabel('manager')}`;

/** Item 300 (R4-25): o que cada papel faz, em uma frase — a mesma na Equipe e na Central de Tarefas (antes a Central tinha
 *  textos próprios, e o do Coordenador, "Gestão de projetos.", não batia com a regra de hoje — Q-D.7 corrigida). */
const ROLE_DESCRIPTIONS: Record<LabeledRole, string> = {
  owner: 'Acesso irrestrito a todo o sistema.',
  // Item 4 (09/12/2026): o Administrador não é sócio (a frase da escolha, curta)
  admin: 'Cuida da gestão e do Financeiro sem ser sócio; não configura sócios nem outros Administradores.',
  manager: 'Gestão de equipe, clientes, projetos e tarefas.',
  // Item 306 (Bloco 21, 08/11/2026): na equipe do projeto, escolhe o responsável e a estimativa; as informações e o briefing,
  // em qualquer projeto do escritório
  team: 'Trabalha nos projetos em que está na equipe, onde também escolhe o responsável e a estimativa das tarefas; edita as informações e o briefing de qualquer projeto do escritório.',
  member: 'Cuida das próprias tarefas e trabalha nos projetos em que está na equipe.',
};

export const roleDescription = (role: string | null | undefined): string => (isLabeledRole(role) ? ROLE_DESCRIPTIONS[role] : '');

/** Item 4: o cartão Sócios da Equipe (o Titular e os Sócios). */
export const SOCIOS_CARD_DESCRICAO = 'Os donos do escritório: o Titular e os Sócios. Configuram toda a equipe e entram na linha de sócios da DRE.';
