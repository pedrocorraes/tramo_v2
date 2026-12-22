// Item 298 (R5-16) — a mensagem depois de excluir um lançamento diz o que de fato aconteceu: nos modos "futuros" e
// "todos" só os não pagos saem, e o atual, se já pago, fica (antes a tela dizia "excluída com sucesso" sempre).
import type { DeleteLancamentoResult } from '../components/finance/DeleteLancamentoModal.tsx';

export const mensagemExclusao = (r: DeleteLancamentoResult, tipo: 'receita' | 'despesa'): string => {
  const nome = tipo === 'receita' ? 'Receita' : 'Despesa';
  const pago = tipo === 'receita' ? 'recebida' : 'paga';
  if (r.mode === 'current') return `${nome} excluída.`;
  const n = r.deletedCount;
  const base = n === 0 ? 'Nenhum lançamento excluído' : n === 1 ? '1 lançamento excluído' : `${n} lançamentos excluídos`;
  const atual = r.currentKeptPaid ? `; o atual, já ${pago}, ficou` : '';
  return `${base}${atual}. A programação foi encerrada.`;
};
