// Formatação em português do Brasil. Dinheiro chega da API em centavos.

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const inteiro = new Intl.NumberFormat('pt-BR');
const dia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
const diaHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const reais = (centavos: number): string => moeda.format(centavos / 100);
export const numero = (n: number): string => inteiro.format(n);

export function data(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dia.format(d).replace(/\./g, '');
}

/** Data sem hora (AAAA-MM-DD, como o vencimento) ou instante UTC; o dia sem hora não anda por causa do fuso. */
export function diaCivil(valor: string | null | undefined): string {
  if (!valor) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
  if (m && valor.length === 10) return dia.format(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).replace(/\./g, '');
  return data(valor);
}

export function dataHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : diaHora.format(d).replace(/\./g, '');
}

/**
 * O que a pessoa digitou em reais, em centavos. Aceita "59,90", "R$ 1.299,90", "59.90" e "60".
 * Devolve null se o campo está vazio e undefined se não deu para entender (nunca adivinha).
 */
export function lerReais(texto: string): number | null | undefined {
  const t = texto.replace(/R\$/gi, '').replace(/\s/g, '');
  if (t === '') return null;
  const m = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(t) ?? /^(\d+)(?:[,.](\d{1,2}))?$/.exec(t);
  if (!m) return undefined;
  const centavos = Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(centavos) ? centavos : undefined;
}

/** Centavos no formato do campo de preço: 5990 vira "59,90". */
export const paraCampo = (centavos: number): string => (centavos / 100).toFixed(2).replace('.', ',');

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const horaDe = (d: Date): string => hora.format(d);

/** Valor mensal equivalente de um plano anual (centavos, arredondado para baixo). */
export const porMes = (anualCentavos: number): number => Math.floor(anualCentavos / 12);

/**
 * Os rótulos das funções vêm como "Título (detalhe, detalhe)". A tela mostra o título em destaque e o detalhe em
 * cinza, em vez de uma linha comprida.
 */
export function partirRotulo(rotulo: string): { titulo: string; detalhe: string } {
  const m = /^(.*?)\s*\((.*)\)\s*$/.exec(rotulo);
  return m ? { titulo: m[1], detalhe: m[2] } : { titulo: rotulo, detalhe: '' };
}

/** "10 usuários", "2 por projeto", "20 GB". */
export function valorDoLimite(valor: number | null, unlimited: boolean | null, unidade: string): string {
  if (unlimited) return 'sem limite';
  if (valor === null) return 'indefinido';
  return `${numero(valor)} ${unidade}`.trim();
}
