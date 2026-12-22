// Item 278.3-b — "um Enter grava todas as linhas novas" (Receitas e Despesas): o aviso único do fim do lote.
// Uma linha só preenchida = as mensagens de sempre; várias = o resumo ("3 linhas gravadas; 1 ficou incompleta (falta o
// valor)"). Sem texto (null) quando não há o que dizer — ex.: a única linha voltou para corrigir o nome (a janela já disse).

export type BatchNoticeType = 'success' | 'warning' | 'error';

export interface NewRowsBatchResult {
  filledRows: number;                                   // linhas preenchidas (as em branco não contam)
  saved: number;
  incomplete: { label: string; message: string }[];     // label: "o valor"; message: a de uma linha só
  back: number;                                         // "Voltar e corrigir" na pergunta do nome novo
  failed: { message: string }[];                        // recusa da conferência ou erro do banco
  savedMessage: string;                                 // a de uma linha só gravada ("Despesa salva! …")
  budgetNote?: boolean;                                 // Item 298 (R5-3): "Orçamento atualizado." só com meta/programado no mês
}

export const newRowsBatchNotice = (r: NewRowsBatchResult): { type: BatchNoticeType; message: string } | null => {
  if (r.filledRows === 1) {
    if (r.saved === 1) return { type: 'success', message: r.savedMessage };
    if (r.incomplete.length === 1) return { type: 'error', message: r.incomplete[0].message };
    if (r.failed.length === 1) return { type: 'error', message: r.failed[0].message };
    return null;
  }
  const parts: string[] = [];
  if (r.saved > 0) parts.push(r.saved === 1 ? '1 linha gravada' : `${r.saved} linhas gravadas`);
  if (r.incomplete.length > 0) {
    const labels = Array.from(new Set(r.incomplete.map((i) => i.label))).map((l) => `falta ${l}`).join(', ');
    parts.push(`${r.incomplete.length === 1 ? '1 ficou incompleta' : `${r.incomplete.length} ficaram incompletas`} (${labels})`);
  }
  if (r.back > 0) parts.push(r.back === 1 ? '1 ficou para corrigir o nome' : `${r.back} ficaram para corrigir o nome`);
  if (r.failed.length > 0) parts.push(`${r.failed.length === 1 ? '1 com erro' : `${r.failed.length} com erro`}: ${r.failed[0].message}`);
  if (parts.length === 0) return null;
  const allSaved = r.saved > 0 && r.incomplete.length === 0 && r.back === 0 && r.failed.length === 0;
  return {
    type: allSaved ? 'success' : r.saved > 0 ? 'warning' : 'error',
    message: parts.join('; ') + (allSaved && r.budgetNote ? '. Orçamento atualizado.' : '.'),
  };
};
