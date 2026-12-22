/**
 * valorHora.ts — o valor/hora de uma pessoa "não configurado" (0 ou vazio).
 *
 * A pessoa nova nasce com valor/hora 0 no banco (`profiles.valor_hora DEFAULT 0` — decisão do Pedro, 02/11/2026, V1-45);
 * em branco grava vazio (Item 298). Nos dois casos o custo das horas dela sai R$ 0,00. A tela mostra o aviso discreto
 * "Valor/hora não configurado" na pessoa, só para quem vê o valor/hora; o cálculo não muda.
 */
export const VALOR_HORA_NAO_CONFIGURADO = 'Valor/hora não configurado';

export const valorHoraNaoConfigurado = (valor: unknown): boolean => {
  if (valor === null || valor === undefined || valor === '') return true;
  const n = typeof valor === 'number' ? valor : Number(valor);
  return !Number.isFinite(n) || n === 0;
};
