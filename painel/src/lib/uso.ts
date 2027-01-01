// Os textos e as contas pequenas das telas de uso e consumo (docs/METRICAS.md). As regras (fase, saúde, onde parou) são
// decididas no servidor; aqui só se diz em português.

import type { TipoDeRegistro, CanalDoContato, ContatoFeito, EscritorioEmUso, FaseDoEscritorio, Interesse, MotivoDeSaude, NivelDaAssinatura, ParouEm, RespostaDoContato, ResultadoDoContato, Saude } from './api';
import { numero } from './format';

type Tom = 'ok' | 'aviso' | 'marca' | 'mudo';

export const FASE: Record<FaseDoEscritorio, { texto: string; tom: Tom }> = {
  trial: { texto: 'Em teste', tom: 'marca' },
  not_converted: { texto: 'Não converteu', tom: 'mudo' },
  subscriber: { texto: 'Assinante', tom: 'ok' },
  canceled: { texto: 'Cancelado', tom: 'aviso' },
  courtesy: { texto: 'Cortesia', tom: 'mudo' },
};

export const INTERESSE: Record<Exclude<Interesse, ''>, { texto: string; tom: Tom }> = {
  hot: { texto: 'Quente', tom: 'ok' },
  warm: { texto: 'Morno', tom: 'marca' },
  cold: { texto: 'Frio', tom: 'mudo' },
};

/** O que o escritório fez na assinatura, do mais adiantado para o menos. */
export const ASSINATURA: Record<Exclude<NivelDaAssinatura, ''>, { texto: string; tom: Tom }> = {
  unpaid: { texto: 'Falta pagar', tom: 'aviso' },
  started: { texto: 'Iniciou compra', tom: 'aviso' },
  analyzed: { texto: 'Analisou', tom: 'marca' },
  glanced: { texto: 'Só olhou', tom: 'mudo' },
  plans: { texto: 'Viu planos', tom: 'mudo' },
};

/** "8 s", "2 min 5 s". */
export function duracao(segundos: number) {
  if (segundos < 60) return `${segundos} s`;
  const resto = segundos % 60;
  return `${Math.floor(segundos / 60)} min${resto ? ` ${resto} s` : ''}`;
}

export const PAROU: Record<Exclude<ParouEm, ''>, string> = {
  payment_generated: 'Gerou o pagamento e não pagou',
  saw_plans: 'Viu os planos, não assinou',
  email_unconfirmed: 'Não confirmou o e-mail',
  never_used: 'Confirmou e nunca usou',
  no_project: 'Usou, sem criar projeto',
  no_plans_view: 'Usou e não olhou os planos',
};

/** A ordem em que vale procurar quem não converteu: primeiro quem chegou mais perto de assinar. */
export const ORDEM_DE_PAROU: ParouEm[] = ['payment_generated', 'saw_plans', 'no_plans_view', 'no_project', 'never_used', 'email_unconfirmed', ''];

export const SAUDE: Record<Exclude<Saude, ''>, { texto: string; tom: Tom }> = {
  risk: { texto: 'Risco', tom: 'aviso' },
  attention: { texto: 'Atenção', tom: 'marca' },
  healthy: { texto: 'Saudável', tom: 'ok' },
};

export const MOTIVO_DE_SAUDE: Record<MotivoDeSaude, string> = {
  no_access: 'ninguém acessa',
  payment_late: 'pagamento em atraso',
  cancel_requested: 'pediu para cancelar',
  usage_drop: 'uso caiu pela metade',
  storage: 'espaço quase cheio',
  users: 'usuários quase no limite',
  renewal_unpaid: 'renovação sem pagamento',
};

export const CANAL: Record<CanalDoContato, string> = { phone: 'Telefone', email: 'E-mail', other: 'Outro' };

export const RESULTADO: Record<ResultadoDoContato, string> = {
  sent: 'Enviado',
  no_answer: 'Sem resposta',
  answered: 'Respondeu',
  interested: 'Tem interesse',
  not_interested: 'Não tem interesse',
  other: 'Outro',
};

export const RESPOSTA: Record<RespostaDoContato, string> = {
  answered: 'Respondeu',
  interested: 'Respondeu: tem interesse',
  not_interested: 'Respondeu: não tem interesse',
  no_answer: 'Não respondeu',
};

export type SituacaoDoContato = 'waiting' | RespostaDoContato | '';

export const SITUACAO: Record<Exclude<SituacaoDoContato, ''>, { texto: string; tom: Tom }> = {
  waiting: { texto: 'Aguardando resposta', tom: 'aviso' },
  answered: { texto: 'Respondeu', tom: 'ok' },
  interested: { texto: 'Tem interesse', tom: 'ok' },
  not_interested: { texto: 'Sem interesse', tom: 'mudo' },
  no_answer: { texto: 'Sem resposta', tom: 'mudo' },
};

/** Como está um contato: a resposta registrada depois ou, sem ela, o que o próprio resultado já diz. */
export function situacaoDoContato(c: ContatoFeito) {
  const id: SituacaoDoContato = c.reply || (c.result === 'sent' ? 'waiting' : c.result === 'other' ? '' : c.result);
  return id ? { id, ...SITUACAO[id] } : null;
}

/** O motivo que o cliente marcou ao cancelar. */
export const MOTIVO_DO_CLIENTE: Record<string, string> = {
  price: 'Preço',
  not_using: 'Não estava usando',
  missing_feature: 'Faltou uma função',
  difficult: 'Difícil de usar',
  competitor: 'Foi para outro sistema',
  closing: 'Encerrou as atividades',
  other: 'Outro motivo',
};

/** Como a assinatura acabou, segundo o sistema. */
export const CAUSA_DO_FIM: Record<string, string> = {
  customer: 'Cancelou',
  withdrawal: 'Desistiu nos primeiros dias',
  non_payment: 'Falta de pagamento',
  '': 'Pediu para cancelar',
};

const TELAS: Record<string, string> = {
  '/': 'Início',
  '/dashboard': 'Início',
  '/clients': 'Clientes',
  '/clients/new': 'Novo cliente',
  '/clients/:id': 'Ficha do cliente',
  '/projects': 'Projetos',
  '/projects/:id': 'Projeto',
  '/projects/:id/board': 'Quadro do projeto',
  '/projects/tasks': 'Tarefas dos projetos',
  '/projects/templates': 'Modelos de projeto',
  '/projects/templates/:id': 'Modelo de projeto',
  '/briefings': 'Briefings',
  '/briefings/new': 'Novo briefing',
  '/briefings/:id': 'Briefing',
  '/briefings/:id/edit': 'Editar briefing',
  '/financeiro': 'Financeiro',
  '/financeiro/categorias': 'Financeiro: categorias',
  '/financeiro/receitas': 'Financeiro: receitas',
  '/financeiro/despesas': 'Financeiro: despesas',
  '/financeiro/orcamento': 'Financeiro: orçamento',
  '/financeiro/relatorios': 'Financeiro: relatórios',
  '/settings': 'Configurações',
  '/profile': 'Perfil',
  '/ajuda': 'Ajuda',
  '/ajuda/:id': 'Artigo de ajuda',
  '/planos': 'Planos',
  '/assinatura': 'Assinatura',
  '/team': 'Equipe',
  '/escritorio': 'Escritório',
  '/calendar': 'Calendário',
  '/my-tasks': 'Minhas tarefas',
  '/pipeline': 'Funil de vendas',
  '/metricas': 'Métricas',
  '/timeline': 'Cronograma',
  '/construction-templates/:id': 'Modelo de obra',
};

export const nomeDaTela = (rota: string): string => TELAS[rota] ?? rota;

export const REGISTRO: Record<TipoDeRegistro, string> = {
  projects: 'Projetos',
  tasks: 'Tarefas',
  transactions: 'Lançamentos financeiros',
  clients: 'Clientes',
  briefings: 'Briefings',
  proposals: 'Propostas de projeto',
  quotes: 'Orçamentos',
  suppliers: 'Fornecedores',
  meetings: 'Reuniões',
  hours: 'Apontamentos de horas',
  comments: 'Comentários em tarefas',
};

/** Quantos registros de um tipo; null enquanto a API do app não manda o detalhe. */
export const quantosRegistros = (e: Pick<EscritorioEmUso, 'record_counts'>, tipo: TipoDeRegistro): number | null => e.record_counts?.[tipo]?.total ?? null;

/** Todos os tipos somados; sem o detalhe por tipo, a soma que já existia (projetos, clientes, tarefas e lançamentos). */
export function totalDeRegistros(e: Pick<EscritorioEmUso, 'records' | 'record_counts'>): number {
  const tipos = Object.values(e.record_counts ?? {});
  return tipos.length ? tipos.reduce((n, t) => n + t.total, 0) : e.records;
}

const PASTAS: Record<string, string> = {
  'project-files': 'Arquivos dos projetos',
  construction_media: 'Fotos e vídeos de obra',
  'lancamento-anexos': 'Anexos do financeiro',
  avatars: 'Fotos de perfil',
  logos: 'Logotipos',
};

export const nomeDaPasta = (p: string): string => PASTAS[p] ?? p;

const GB = 1024 ** 3;
const MB = 1024 ** 2;

/** 0 B, 340 KB, 12,4 MB, 1,05 GB. */
export function tamanho(bytes: number): string {
  if (bytes >= GB) return `${(bytes / GB).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GB`;
  if (bytes >= MB) return `${(bytes / MB).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  if (bytes >= 1024) return `${numero(Math.round(bytes / 1024))} KB`;
  return `${numero(bytes)} B`;
}

export const plural = (n: number, um: string, varios: string): string => `${numero(n)} ${n === 1 ? um : varios}`;

/** "hoje", "ontem", "há 8 dias" ou "nunca". */
export function haQuanto(iso: string | null | undefined): string {
  if (!iso) return 'nunca';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'nunca';
  const meiaNoite = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((meiaNoite(new Date()) - meiaNoite(d)) / 86400000);
  if (dias <= 0) return 'hoje';
  return dias === 1 ? 'ontem' : `há ${numero(dias)} dias`;
}

/** Quanto a média por dia útil mudou dos 30 dias anteriores para os últimos 30 (conta do servidor). Sem base, null. */
export function variacao(e: Pick<EscritorioEmUso, 'usage_change'>): number | null {
  return e.usage_change;
}

/** O que aparece junto do dia num gráfico: "feriado: Natal", "sábado"... */
export function diasSemExpediente(dias: { day: string; holiday: string | null }[]): Map<string, string> {
  return new Map(
    dias.map((d) => {
      const semana = new Date(d.day + 'T12:00:00').getDay();
      return [d.day, d.holiday ?? (semana === 0 ? 'domingo' : 'sábado')];
    }),
  );
}

/** O modelo de e-mail que combina com a situação do escritório; a pessoa troca se quiser. */
export function modeloSugerido(e: EscritorioEmUso): string {
  if (e.phase === 'canceled') return 'contact_after_cancel';
  if (e.phase === 'not_converted') {
    if (e.stopped_at === 'payment_generated') return 'contact_payment_pending';
    if (e.stopped_at === 'email_unconfirmed') return 'contact_welcome';
    return 'contact_trial_ended';
  }
  if (e.phase === 'subscriber') {
    if (e.reasons.includes('payment_late') || e.reasons.includes('renewal_unpaid')) return 'contact_payment_pending';
    if (e.reasons.includes('no_access') || e.reasons.includes('usage_drop')) return 'contact_miss_you';
    if (e.reasons.includes('storage')) return 'contact_storage';
    return 'contact_welcome';
  }
  // em teste: quem chegou perto de assinar vem antes do prazo e do uso
  if (e.checkout === 'unpaid') return 'contact_payment_pending';
  if (e.checkout === 'started' || e.checkout === 'analyzed') return 'contact_finish_help';
  if (e.days_left <= 7) return 'contact_trial_ending';
  if (e.activity === 'never') return 'contact_welcome';
  if (e.activity === 'inactive') return 'contact_miss_you';
  return e.projects === 0 ? 'contact_first_project' : 'contact_welcome';
}

export const primeiroNome = (nome: string): string => nome.trim().split(/\s+/)[0] ?? '';

/** Onde o espaço está em relação ao limite do plano e à margem (a mesma conta que a API do app faz ao recusar o envio). */
export function situacaoDoEspaco(usado: number, limite: number | null, margem: number): { texto: string; tom: 'marca' | 'aviso' | 'ruim' } {
  if (limite === null) return { texto: '', tom: 'marca' };
  if (usado > limite + Math.floor((limite * margem) / 100)) return { texto: 'Envio bloqueado', tom: 'ruim' };
  if (usado > limite) return { texto: 'Na margem', tom: 'ruim' };
  if (usado * 100 >= limite * 80) return { texto: 'Perto do limite', tom: 'aviso' };
  return { texto: '', tom: 'marca' };
}

/** Os últimos `n` dias, do mais antigo para hoje, como AAAA-MM-DD. */
export function ultimosDias(n: number): string[] {
  const hoje = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (n - 1 - i));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
}
