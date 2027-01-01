// As requisições de um escritório, em palavras: a que parte do sistema cada rota pertence e o que ela faz.
// A API do app manda só o método e o formato do endereço ("GET /tasks/:id"), nunca um código de registro.

const AREAS: { nome: string; comeca: string[] }[] = [
  { nome: 'Projetos', comeca: ['projects', 'project-', 'template-order'] },
  { nome: 'Tarefas', comeca: ['tasks', 'task-', 'checklist-items', 'time-blocks', 'day', 'personal-board'] },
  { nome: 'Financeiro', comeca: ['finance'] },
  { nome: 'Clientes', comeca: ['clients'] },
  { nome: 'Briefings', comeca: ['briefing'] },
  { nome: 'Propostas e orçamentos', comeca: ['proposal', 'quote'] },
  { nome: 'Fornecedores', comeca: ['suppliers'] },
  { nome: 'Obra', comeca: ['construction'] },
  { nome: 'Agenda e reuniões', comeca: ['calendar', 'sector-meetings'] },
  { nome: 'Horas', comeca: ['hours', 'time-logs', 'work-shifts', 'hourly-rates'] },
  { nome: 'Arquivos', comeca: ['files'] },
  { nome: 'Escritório e equipe', comeca: ['team', 'invites', 'office', 'admin-keys'] },
  { nome: 'Entrada e conta', comeca: ['auth', 'me'] },
  { nome: 'Notificações', comeca: ['notifications'] },
  { nome: 'Planos e assinatura', comeca: ['plans', 'subscription'] },
  { nome: 'Ajuda', comeca: ['help', 'learned-questions'] },
  { nome: 'Convidados', comeca: ['guest'] },
];
const CONVIDADOS = ['project-guests'];
const REUNIOES = ['project-meetings'];

function areaDe(rota: string): string {
  const p = rota.split('/')[1] ?? '';
  if (CONVIDADOS.includes(p)) return 'Convidados';
  if (REUNIOES.includes(p)) return 'Agenda e reuniões';
  return AREAS.find((a) => a.comeca.some((c) => p === c || (p.startsWith(c) && (c.endsWith('-') || c.length > 4))))?.nome ?? 'Outros';
}

export interface RotaUsada {
  route: string;
  requests: number;
  errors: number;
}

export interface AreaUsada {
  nome: string;
  consultas: number;
  gravacoes: number;
  erros: number;
  total: number;
  rotas: RotaUsada[];
}

/** GET só lê; o resto grava. */
const soLe = (r: RotaUsada) => r.route.startsWith('GET ');

/** As rotas somadas por parte do sistema, da mais usada para a menos. */
export function porArea(rotas: RotaUsada[]): AreaUsada[] {
  const areas = new Map<string, AreaUsada>();
  for (const r of rotas) {
    const nome = areaDe(r.route);
    const a = areas.get(nome) ?? { nome, consultas: 0, gravacoes: 0, erros: 0, total: 0, rotas: [] };
    if (soLe(r)) a.consultas += r.requests;
    else a.gravacoes += r.requests;
    a.erros += r.errors;
    a.total += r.requests;
    a.rotas.push(r);
    areas.set(nome, a);
  }
  return [...areas.values()].sort((a, b) => b.total - a.total);
}

const VERBO: Record<string, string> = { GET: 'Consulta', POST: 'Inclui', PUT: 'Altera', PATCH: 'Altera', DELETE: 'Exclui' };

/** "GET /tasks/:id" em duas partes: o que faz e o endereço. */
export function rotaEmPalavras(rota: string): { verbo: string; endereco: string } {
  const [metodo, ...resto] = rota.split(' ');
  return { verbo: VERBO[metodo] ?? metodo, endereco: resto.join(' ') };
}
