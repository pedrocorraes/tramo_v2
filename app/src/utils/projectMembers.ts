/**
 * Integrantes do projeto (`projects.team_members`, cadastrados na página Documentos do projeto):
 * [{ nome, relacao, ocupacao, email, telefone, cpf, rg, dataNascimento, observacoes }].
 * Usado na capa da impressão e no cabeçalho da leitura do briefing (rodada 3, item 5).
 */

export interface ProjectMember {
  nome?: string;
  relacao?: string;
  ocupacao?: string;
  dataNascimento?: string;
  observacoes?: string;
}

/** `team_members` válido: só itens com nome. */
export const activeProjectMembers = (project: any): ProjectMember[] =>
  Array.isArray(project?.team_members) ? project.team_members.filter((m: any) => m && typeof m.nome === 'string' && m.nome.trim()) : [];

/** "AAAA-MM-DD" (input date) vira "DD/MM/AAAA" sem passar por Date — `new Date("AAAA-MM-DD")` é UTC e no Brasil cai no dia anterior. */
export const formatBirthDate = (value?: string): string => {
  if (!value) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

/** Só o dia e o mês ("DD/MM") de "AAAA-MM-DD" ou "DD/MM/AAAA" — o que quem não é da gestão vê (Bloco 36). */
export const formatBirthDayMonth = (value?: string): string => {
  const v = (value || '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return `${m[3]}/${m[2]}`;
  m = /^(\d{1,2})\/(\d{1,2})(?:\/\d{4})?$/.exec(v);
  if (m) return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}`;
  return '';
};

/** A idade em anos feitos (null sem ano ou data inválida) — só a gestão a vê (Bloco 36). */
export const memberAge = (value?: string, now: Date = new Date()): number | null => {
  const v = (value || '').trim();
  let y: number, mo: number, d: number;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) { y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]); }
  else {
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
    if (!m) return null;
    d = Number(m[1]); mo = Number(m[2]); y = Number(m[3]);
  }
  if (!y || !mo || !d) return null;
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age -= 1;
  return age > 0 && age < 130 ? age : null;
};

/** A data de nascimento do integrante como quem olha pode vê-la: a gestão, "DD/MM/AAAA"; os outros, "DD/MM" (Bloco 36). */
export const memberBirthLabel = (m: ProjectMember, fullDate: boolean): string =>
  m.dataNascimento ? (fullDate ? formatBirthDate(m.dataNascimento) : formatBirthDayMonth(m.dataNascimento)) : '';

/**
 * Uma linha por integrante: "Nome · relação · ocupação · DD/MM/AAAA · observações".
 * Bloco 36 (V1-05 parte 2, decisão do Pedro): a data completa só para a gestão (`fullDate`); os outros veem "DD/MM".
 * Sem a opção, a linha sai como sempre (a data completa) — quem chama decide pelo papel.
 */
export const formatProjectMember = (m: ProjectMember, opts: { fullDate?: boolean } = {}): string =>
  [m.nome, m.relacao, m.ocupacao, memberBirthLabel(m, opts.fullDate !== false), m.observacoes]
    .map((x) => (x ?? '').toString().trim())
    .filter(Boolean)
    .join(' · ');
