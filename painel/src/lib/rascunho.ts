// O formulário do rascunho: o que a pessoa vê e digita, a validação, a comparação com o que está salvo e o corpo do
// PATCH (só o que mudou). Tudo aqui é função pura, sem tela.
//
// Regras do README da tramo-admin que isto respeita:
// - função sem registro = desligada; limite sem registro = "indefinido" e impede publicar um plano;
// - limite: número (0 vale: "nenhum") ou "sem limite"; pacote só soma número (nada de "sem limite");
// - preço em centavos, de 1 até 99.999.999; campo vazio = ciclo sem preço (null retira o ciclo).

import type { DraftPatch, Version, VersionResource } from './api';
import { lerReais, paraCampo } from './format';

export const PRECO_MAXIMO = 99_999_999;
export const LIMITE_MAXIMO = 1_000_000;
export const SKU_MAXIMO = 60;

/** O SKU do Bling é opcional. Letras sem acento, números, ponto, hífen, barra, sublinhado e espaço; começa por letra ou número. */
export function erroDoSku(texto: string): string | null {
  const t = texto.trim();
  if (t === '') return null;
  if (t.length > SKU_MAXIMO) return `O SKU pode ter até ${SKU_MAXIMO} caracteres.`;
  if (!/^[A-Za-z0-9][A-Za-z0-9._/ -]*$/.test(t)) return 'Use letras sem acento, números, ponto, hífen, barra, sublinhado ou espaço, começando por letra ou número.';
  return null;
}

export interface LimiteForm {
  /** O número digitado. Vazio e sem "sem limite" = indefinido. */
  texto: string;
  semLimite: boolean;
}

export interface Form {
  nota: string;
  mensal: string;
  anual: string;
  funcoes: Record<string, boolean>;
  limites: Record<string, LimiteForm>;
}

export interface Erros {
  mensal?: string;
  anual?: string;
  limites: Record<string, string>;
  /** Quantos campos têm erro (o botão Salvar espera zero). */
  total: number;
}

/** O formulário como o servidor guardou. */
export function formDoRascunho(v: Version): Form {
  const funcoes: Form['funcoes'] = {};
  const limites: Form['limites'] = {};
  for (const r of v.resources) {
    if (r.kind === 'feature') funcoes[r.key] = r.enabled === true;
    else if (!r.defined) limites[r.key] = { texto: '', semLimite: false };
    else if (r.unlimited) limites[r.key] = { texto: '', semLimite: true };
    else limites[r.key] = { texto: String(r.value ?? 0), semLimite: false };
  }
  return {
    nota: v.note ?? '',
    mensal: v.prices.monthly !== null ? paraCampo(v.prices.monthly) : '',
    anual: v.prices.annual !== null ? paraCampo(v.prices.annual) : '',
    funcoes,
    limites,
  };
}

function lerLimite(l: LimiteForm): number | null | 'sem-limite' | undefined {
  if (l.semLimite) return 'sem-limite';
  const t = l.texto.trim();
  if (t === '') return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return n <= LIMITE_MAXIMO ? n : undefined;
}

function erroDePreco(texto: string): string | undefined {
  const c = lerReais(texto);
  if (c === undefined) return 'Digite o valor em reais, por exemplo 59,90.';
  if (c === null) return undefined;
  if (c < 1) return 'O preço precisa ser maior que zero. Deixe vazio para não vender neste ciclo.';
  if (c > PRECO_MAXIMO) return 'O preço máximo é R$ 999.999,99.';
  return undefined;
}

export function validar(f: Form): Erros {
  const erros: Erros = { limites: {}, total: 0 };
  const mensal = erroDePreco(f.mensal);
  const anual = erroDePreco(f.anual);
  if (mensal) erros.mensal = mensal;
  if (anual) erros.anual = anual;
  for (const [chave, l] of Object.entries(f.limites)) {
    if (lerLimite(l) === undefined) erros.limites[chave] = `Use um número inteiro, de 0 a ${LIMITE_MAXIMO.toLocaleString('pt-BR')}.`;
  }
  erros.total = (mensal ? 1 : 0) + (anual ? 1 : 0) + Object.keys(erros.limites).length;
  return erros;
}

/** Uma "impressão digital" do formulário: dois formulários com a mesma assinatura dizem a mesma coisa para o servidor. */
export function assinatura(f: Form): string {
  const preco = (t: string) => {
    const c = lerReais(t);
    return c === undefined ? `?${t.trim()}` : c === null ? '-' : String(c);
  };
  const limites = Object.keys(f.limites)
    .sort()
    .map((k) => {
      const v = lerLimite(f.limites[k]);
      return `${k}=${v === undefined ? `?${f.limites[k].texto.trim()}` : v === null ? '-' : v}`;
    });
  const funcoes = Object.keys(f.funcoes)
    .sort()
    .map((k) => `${k}=${f.funcoes[k] ? 1 : 0}`);
  return [f.nota.trim(), preco(f.mensal), preco(f.anual), limites.join(','), funcoes.join(',')].join('|');
}

/**
 * O PATCH com só o que mudou entre `base` (o que está salvo) e `atual`. Devolve null se nada mudou.
 * Só chame com o formulário válido (`validar(atual).total === 0`).
 */
export function montarPedido(base: Form, atual: Form, recursos: VersionResource[]): DraftPatch | null {
  const pedido: DraftPatch = {};

  const nota = atual.nota.trim();
  if (nota !== base.nota.trim()) pedido.note = nota;

  const precos: NonNullable<DraftPatch['prices']> = {};
  const m0 = lerReais(base.mensal);
  const m1 = lerReais(atual.mensal);
  if (m1 !== m0) precos.monthly = m1 ?? null;
  const a0 = lerReais(base.anual);
  const a1 = lerReais(atual.anual);
  if (a1 !== a0) precos.annual = a1 ?? null;
  if (Object.keys(precos).length > 0) pedido.prices = precos;

  const mudancas: NonNullable<DraftPatch['resources']> = [];
  for (const r of recursos) {
    if (r.kind === 'feature') {
      if ((base.funcoes[r.key] ?? false) !== (atual.funcoes[r.key] ?? false)) mudancas.push({ key: r.key, enabled: atual.funcoes[r.key] ?? false });
      continue;
    }
    const antes = base.limites[r.key] ? lerLimite(base.limites[r.key]) : null;
    const depois = atual.limites[r.key] ? lerLimite(atual.limites[r.key]) : null;
    if (antes === depois) continue;
    if (depois === 'sem-limite') mudancas.push({ key: r.key, unlimited: true });
    else if (depois === null || depois === undefined) mudancas.push({ key: r.key, unset: true });
    else mudancas.push({ key: r.key, value: depois });
  }
  if (mudancas.length > 0) pedido.resources = mudancas;

  return Object.keys(pedido).length > 0 ? pedido : null;
}
