// Item 274.1 (#61): o que não foi finalizado é rascunho ("Salvar e Fechar" não finaliza; só "Salvar final").
// Item 300 (R4-31): regra única do rótulo — a lista Briefings, a leitura e a edição mostram o mesmo.

// Item 301 (parte 7, resposta 8): o status antigo "concluido" é o finalizado de antes — aparece como "Finalizado"
const FINAIS = ['finalizado', 'concluido', 'concluído'];

export const isBriefingFinal = (status?: string | null): boolean => FINAIS.includes(String(status || '').toLowerCase());

export const briefingStatusLabel = (status?: string | null): string => {
  if (!status || status === 'em_andamento' || status === 'rascunho') return 'Rascunho';
  if (isBriefingFinal(status)) return 'Finalizado';
  return status.charAt(0).toUpperCase() + status.slice(1);
};
