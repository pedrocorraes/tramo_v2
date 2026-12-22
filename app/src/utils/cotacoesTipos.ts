// Cotações (Item 305, Bloco 43; decisões do Pedro de 10, 11 e 12/11/2026): a LISTA DE SETORES do escritório — uma só, que é
// também a lista de tipos do fornecedor (múltipla escolha). Regras puras, sem banco e sem React:
//   • a lista de partida (a mesma que o banco grava em cada escritório — fn_offices_seed_quote_sectors);
//   • a chave de um nome (sem acento, minúsculas, espaços únicos): dois setores não têm a mesma chave;
//   • os tipos de um fornecedor: os setores escolhidos (pelo id); sem eles, o texto de antes (tipo_produto);
//   • a ordem dos fornecedores numa cotação: os do tipo do setor primeiro.

import type { CotacaoFornecedor, CotacaoSetor } from '../types/cotacoes.ts';

/** Decisão 7 do Pedro (10/11/2026): a lista de partida dos setores do escritório, na ordem. */
export const SETORES_DE_PARTIDA: string[] = ['Iluminação', 'Marmoraria', 'Marcenaria/Modulado', 'Cortina/Papel', 'Vidraçaria', 'Móvel/Adorno'];

/** Antes do Bloco 43 (sem a tabela): a lista de partida, com ids de mentira — a tela de Fornecedores funciona pelo nome. */
export const setoresDePartida = (): CotacaoSetor[] => SETORES_DE_PARTIDA.map((name, position) => ({ id: `partida:${position}`, name, position }));

/** A chave de comparação de um nome: sem acento, minúsculas, espaços únicos ("Marcenaria/Modulado" = "marcenaria/modulado"). */
export const chaveDoTipo = (s: string | null | undefined): string =>
  (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Sem espaço nas pontas, sem vazio e sem repetir (sem diferenciar maiúsculas e acentos) — mantém a primeira grafia. */
export const limparTipos = (tipos: (string | null | undefined)[]): string[] => {
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const t of tipos) {
    const nome = (t || '').trim().replace(/\s+/g, ' ');
    const k = chaveDoTipo(nome);
    if (!k || vistos.has(k)) continue;
    vistos.add(k);
    out.push(nome);
  }
  return out;
};

/** O texto de antes (tipo_produto) como lista: separado por vírgula; vazio = nenhum. */
export const tiposDoTexto = (texto: string | null | undefined): string[] => limparTipos((texto || '').split(','));

/** O setor da lista com o mesmo nome (pela chave), ou undefined. */
export const setorPeloNome = (setores: CotacaoSetor[], nome: string): CotacaoSetor | undefined => {
  const k = chaveDoTipo(nome);
  return k ? setores.find((s) => chaveDoTipo(s.name) === k) : undefined;
};

/** A lista na ordem dela (a posição; empate pelo nome). */
export const ordenarSetores = (setores: CotacaoSetor[]): CotacaoSetor[] =>
  [...setores].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'pt-BR'));

/** O fornecedor ainda não tem os tipos escolhidos (só o texto de antes, ou nada). */
export const semTiposEscolhidos = (f: { setor_ids?: string[] | null }): boolean => !f.setor_ids || f.setor_ids.length === 0;

/**
 * Os nomes dos tipos de um fornecedor, para mostrar: os setores escolhidos (pelo id, com o nome de hoje da lista); sem eles,
 * o texto de antes, separado por vírgula.
 */
export const tiposDoFornecedor = (f: { setor_ids?: string[] | null; tipo_produto?: string | null }, setores: CotacaoSetor[]): string[] => {
  if (semTiposEscolhidos(f)) return tiposDoTexto(f.tipo_produto);
  const porId = new Map(setores.map((s) => [s.id, s.name]));
  return (f.setor_ids || []).map((id) => porId.get(id)).filter((n): n is string => !!n);
};

/**
 * Os setores da lista que já valem como tipos do fornecedor, pelo nome — para abrir o formulário: os escolhidos; sem eles,
 * as partes do texto de antes que têm um setor com o mesmo nome (o resto do texto aparece como "anotado antes").
 */
export const nomesMarcadosDoFornecedor = (f: { setor_ids?: string[] | null; tipo_produto?: string | null }, setores: CotacaoSetor[]): string[] => {
  if (!semTiposEscolhidos(f)) return tiposDoFornecedor(f, setores);
  return tiposDoTexto(f.tipo_produto).map((t) => setorPeloNome(setores, t)?.name).filter((n): n is string => !!n);
};

/** O fornecedor é do tipo do setor? (pelo id; o fornecedor de antes, sem tipos escolhidos, pelo nome no texto de antes) */
export const fornecedorDoSetor = (f: CotacaoFornecedor, setor: CotacaoSetor): boolean => {
  if (!semTiposEscolhidos(f)) return f.setor_ids.includes(setor.id);
  const k = chaveDoTipo(setor.name);
  return !!k && tiposDoTexto(f.tipo_produto).some((t) => chaveDoTipo(t) === k);
};

/** Decisão 2: ao cotar num setor, os fornecedores daquele tipo primeiro; depois os outros; cada parte em ordem alfabética. */
export const ordenarFornecedoresParaSetor = (fornecedores: CotacaoFornecedor[], setor: CotacaoSetor | null): { doTipo: CotacaoFornecedor[]; outros: CotacaoFornecedor[] } => {
  const porNome = (a: CotacaoFornecedor, b: CotacaoFornecedor) => a.name.localeCompare(b.name, 'pt-BR');
  if (!setor) return { doTipo: [], outros: [...fornecedores].sort(porNome) };
  const doTipo = fornecedores.filter((f) => fornecedorDoSetor(f, setor)).sort(porNome);
  const outros = fornecedores.filter((f) => !fornecedorDoSetor(f, setor)).sort(porNome);
  return { doTipo, outros };
};
