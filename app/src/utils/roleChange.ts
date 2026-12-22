import { ROLE_HIERARCHY } from '../config/rbac-rules.ts';
import { ADMINISTRADOR_DESCRICAO, DEFAULT_ROLE_LABELS, SOCIO_DESCRICAO, roleLabel as roleLabelFromSource } from './roleLabels.ts';

// Item 241 — textos e regras de apresentação da troca de papel (a regra de QUEM pode está em utils/roleHierarchy.ts
// e, de verdade, no banco). Item 274.21: os nomes vêm da fonte única (utils/roleLabels — padrão em português ou o
// que o escritório escolheu); ROLE_LABELS fica como a tabela dos padrões.
export const ROLE_LABELS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(DEFAULT_ROLE_LABELS).map(([role, l]) => [role, l.singular])),
  client: 'Cliente'
};

export const roleLabel = roleLabelFromSource;

// Item 291.1b: os textos seguem as regras de hoje — o Coordenador não cria projetos nem clientes (Q-D.2/Q-D.3/Q-D.9) e
// sem nomes de papel fixos (o escritório renomeia). Item 306 (Bloco 21, 08/11/2026): o Coordenador escolhe o responsável e a
// estimativa nos projetos em que está na equipe e edita as informações e o briefing de qualquer projeto do escritório (antes,
// Item 292 (c): o briefing só nos projetos da equipe; as informações, o responsável e a estimativa, só a gestão)
export const ROLE_SUMMARY: Record<string, string> = {
  owner: 'Acesso total, inclusive assinatura e cobrança; altera o papel de qualquer pessoa.',
  // Item 4 (09/12/2026): o Administrador e o Sócio (o admin com a chave do Titular), com as frases da escolha
  admin: ADMINISTRADOR_DESCRICAO,
  socio: SOCIO_DESCRICAO,
  manager: 'Gestão de equipe, clientes, projetos e tarefas (Equipe, Métricas, Horas e Histórico dos projetos).',
  team: 'Trabalha nos projetos em que está na equipe, onde escolhe o responsável e a estimativa; edita as informações e o briefing de qualquer projeto e as datas das próprias tarefas.',
  member: 'Cuida das próprias tarefas; nos projetos em que está na equipe, trabalha nas fases e tarefas.'
};

// Item 4: o Sócio tem o nível do admin (as capacidades a mais dele estão nas frases)
const level = (role: string | null | undefined): number => (ROLE_HIERARCHY as Record<string, number>)[role === 'socio' ? 'admin' : (role || 'member')] ?? 0;

// O que cada degrau de papel libera — resumo do inventário de permissões (tramo_permissoes_ui.md), não a lista inteira.
interface Capability { label: string; minRole: string }
// Item 291.1b: criar projetos e clientes é da gestão (Q-D.2/Q-D.3); Processos e Templates, do Gerente para cima (Item 272.2);
// logo e cores, do Administrador para cima (Q-D.13) — só assinatura, cobrança e a titularidade ficam com o owner
export const ROLE_CAPABILITIES: Capability[] = [
  { label: 'Escolher o responsável e a estimativa das tarefas nos projetos da equipe', minRole: 'team' },
  { label: 'Editar as informações e o briefing de qualquer projeto e as datas das próprias tarefas', minRole: 'team' },
  { label: 'Criar projetos e propostas, cadastrar clientes e montar a equipe dos projetos', minRole: 'manager' },
  { label: 'Equipe, Métricas, Escritório e as abas Horas e Histórico dos projetos', minRole: 'manager' },
  { label: 'Ajustar carga, valor/hora, dias de trabalho e ponto de quem está abaixo', minRole: 'manager' },
  { label: 'Processos e Templates (criar e editar os modelos do escritório)', minRole: 'manager' },
  { label: 'Configurações do escritório (dados, logo e cores) e Financeiro', minRole: 'admin' },
  { label: 'Alterar o papel de outras pessoas', minRole: 'admin' },
  { label: 'Assinatura e cobrança; transferir a titularidade', minRole: 'owner' }
];

export const describeRoleChange = (from: string | null | undefined, to: string): { gain: string[]; lose: string[] } => {
  const fromLevel = level(from);
  const toLevel = level(to);
  return {
    gain: ROLE_CAPABILITIES.filter(c => level(c.minRole) > fromLevel && level(c.minRole) <= toLevel).map(c => c.label),
    lose: ROLE_CAPABILITIES.filter(c => level(c.minRole) > toLevel && level(c.minRole) <= fromLevel).map(c => c.label)
  };
};

// Promover a owner e rebaixar um owner pedem confirmação reforçada: digitar o nome da pessoa
export const needsTypedConfirmation = (from: string | null | undefined, to: string): boolean => from === 'owner' || to === 'owner';

// Compara o que foi digitado com o nome, sem diferenciar maiúsculas, acentos nem espaços sobrando
const normalizeName = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const namesMatch = (typed: string, name: string): boolean => {
  const expected = normalizeName(name);
  return expected.length > 0 && normalizeName(typed) === expected;
};
