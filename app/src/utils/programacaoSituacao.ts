// Item 301 (parte 2): a situação de uma programação do Orçamento. O campo `orcamentos.ativo` não serve sozinho: a parcelada
// fica com ativo = false logo depois de gerar todas as parcelas (generateAllInstallments) — e aparecia "Encerrada" com
// parcelas ainda pendentes. A situação vem dos lançamentos dela:
//  • Em andamento — ainda há lançamento pendente (ou a recorrente continua gerando);
//  • Concluída — parcelada com todas as parcelas pagas/recebidas;
//  • Encerrada — só quando alguém encerrou: recorrente desligada, ou parcelada sem pendentes e com parcelas faltando.

export type SituacaoProgramacao = 'em_andamento' | 'concluida' | 'encerrada';

interface ProgramacaoContagem {
  recorrente: boolean;
  parcelas?: number | null;
  ativo: boolean;
  pagos: number;
  pendentes: number;
}

export const situacaoProgramacao = (p: ProgramacaoContagem): SituacaoProgramacao => {
  if (p.recorrente) return p.ativo ? 'em_andamento' : 'encerrada';
  if (p.pendentes > 0) return 'em_andamento';
  const total = p.parcelas ?? 0;
  if (total > 0 && p.pagos >= total) return 'concluida';
  // programação antiga que gerava parcela a parcela e ainda não terminou
  if (p.ativo) return 'em_andamento';
  return 'encerrada';
};

export const SITUACAO_LABEL: Record<SituacaoProgramacao, string> = {
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  encerrada: 'Encerrada',
};

/** A coluna "Lançamentos": "N de M recebidas" (parcelada) ou "N recebidos · N pendentes" (recorrente) */
export const resumoLancamentosProgramacao = (p: ProgramacaoContagem, tipo: 'receita' | 'despesa'): string => {
  const receita = tipo === 'receita';
  if (!p.recorrente && (p.parcelas ?? 0) > 0) {
    return `${p.pagos} de ${p.parcelas} ${receita ? (p.parcelas === 1 ? 'recebida' : 'recebidas') : p.parcelas === 1 ? 'paga' : 'pagas'}`;
  }
  if (p.pagos + p.pendentes === 0) return 'nenhum';
  const pagoWord = receita ? (p.pagos === 1 ? 'recebido' : 'recebidos') : p.pagos === 1 ? 'pago' : 'pagos';
  return `${p.pagos} ${pagoWord} · ${p.pendentes} ${p.pendentes === 1 ? 'pendente' : 'pendentes'}`;
};
