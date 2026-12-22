// Cotações do projeto (Item 305, Bloco 43; docs/investigacao_orcamentos_projeto.md, as decisões do Pedro de 10, 11 e
// 12/11/2026). As regras PURAS da tela de cotações: o valor de uma cotação (a soma dos itens quando há itens), a SITUAÇÃO
// dela (Aguardando resposta / Recebida / Fechada — decisão 17; a situação não é coluna do banco, é calculada aqui), o menor
// valor de um setor, a diferença entre cotações, os FECHAMENTOS (inteira, por item, parcial) por cotação e por setor, os
// conflitos ao fechar um item que já fechou em outra cotação, a descrição normalizada que casa os itens entre fornecedores,
// a comparação por item e os totais do quadro (fechado, a fechar, estimativa — só com os setores visíveis do projeto: o
// oculto não conta; o visível sem fechamento conta como pendente). Sem banco e sem React. Sem validade (decisão 12).
import type { Cotacao, CotacaoFechamentoParcial, CotacaoItem, CotacaoSetor } from '../types/cotacoes.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const meioDia = (iso: string): Date => new Date(`${iso}T12:00:00`);
const centavos = (n: number) => Math.round(n * 100) / 100;

/** "10/11/2026" · "—" */
export const dataBR = (iso: string | null | undefined): string => (iso ? meioDia(iso).toLocaleDateString('pt-BR') : '—');

/** Dias desde uma data (AAAA-MM-DD) até hoje; null sem data. */
export const diasDesde = (iso: string | null | undefined, hoje: Date = new Date()): number | null => {
  if (!iso) return null;
  const d = meioDia(iso);
  if (isNaN(d.getTime())) return null;
  const h = new Date(hoje);
  h.setHours(12, 0, 0, 0);
  return Math.round((h.getTime() - d.getTime()) / DAY_MS);
};

/** "pedido hoje", "pedido ontem", "pedido há 6 dias" */
export const textoPedidoHa = (requestedOn: string | null | undefined, hoje: Date = new Date()): string => {
  const d = diasDesde(requestedOn, hoje);
  if (d === null) return 'sem a data do pedido';
  if (d <= 0) return 'pedido hoje';
  return d === 1 ? 'pedido ontem' : `pedido há ${d} dias`;
};

/** O total de um item: quantidade × valor unitário quando há valor unitário (sem quantidade = 1); senão o total informado. */
export const totalDoItemInput = (it: { quantity: number | null; unit_price: number | null; total: number | null }): number | null => {
  const positivo = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (positivo(it.unit_price)) return centavos((positivo(it.quantity) ? it.quantity : 1) * it.unit_price);
  return positivo(it.total) ? centavos(it.total) : null;
};

// ── a descrição normalizada: casa os itens entre fornecedores ("Painel TV" = "painel tv" = "Painel  TV") ──────────────

/** Sem acento, minúsculas, espaços únicos — a chave que casa um item de uma cotação com o mesmo item nas outras. */
export const normalizarDescricao = (s: string | null | undefined): string =>
  (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// ── o valor de uma cotação ─────────────────────────────────────────────────────────────────────────────────────────

export const itensOrdenados = (c: Cotacao): CotacaoItem[] => [...c.itens].sort((a, b) => a.position - b.position);

/** A soma dos itens com total (os sem valor não entram); null quando nenhum item tem total. */
export const somaItens = (itens: CotacaoItem[]): number | null => {
  const comTotal = itens.filter((i) => typeof i.total === 'number' && i.total > 0);
  if (comTotal.length === 0) return null;
  return centavos(comTotal.reduce((s, i) => s + (i.total as number), 0));
};

/** O valor da cotação: a soma dos itens quando há itens; senão o valor digitado; null = só o arquivo (fora das contas). */
export const valorCotacao = (c: Cotacao): number | null => {
  if (c.itens.length > 0) return somaItens(c.itens);
  return typeof c.amount === 'number' && Number.isFinite(c.amount) && c.amount > 0 ? c.amount : null;
};

/** A cotação tem valor (digitado ou pela soma dos itens). */
export const comValor = (c: Cotacao): boolean => valorCotacao(c) !== null;

// ── a situação da cotação (decisão 17) ───────────────────────────────────────────────────────────────────────────────

export type SituacaoCotacao = 'aguardando' | 'recebida' | 'fechada';

/** A cotação já tem resposta do fornecedor: valor digitado, itens ou o arquivo. */
export const temResposta = (c: Cotacao): boolean => (typeof c.amount === 'number' && c.amount > 0) || c.itens.length > 0 || !!c.file;

/**
 * "Aguardando resposta": o pedido foi feito ao fornecedor e ainda não chegou valor, item nem arquivo. "Recebida": chegou
 * alguma dessas coisas. "Fechada": tem algum fechamento — inteira, por item ou em partes. No definitivo, a mesma regra
 * vira a coluna `status` de project_quotes, mantida por gatilho.
 */
export const situacaoCotacao = (c: Cotacao): SituacaoCotacao => {
  if (!!c.closed_at || c.parciais.length > 0 || c.itens.some((i) => !!i.closed_at)) return 'fechada';
  return temResposta(c) ? 'recebida' : 'aguardando';
};

/** A cotação de menor valor do setor (empate: a primeira da lista); null sem nenhuma com valor. */
export const menorCotacao = (cotacoes: Cotacao[]): Cotacao | null => {
  let menor: Cotacao | null = null;
  let menorValor = Number.POSITIVE_INFINITY;
  for (const c of cotacoes) {
    const v = valorCotacao(c);
    if (v !== null && v < menorValor) { menor = c; menorValor = v; }
  }
  return menor;
};

/** A ordem da comparação lado a lado: do menor valor para o maior; as sem valor por último (as aguardando resposta no
 *  fim de tudo); empate pelo fornecedor. */
export const ordenarParaComparar = (cotacoes: Cotacao[]): Cotacao[] =>
  [...cotacoes].sort((a, b) => {
    const aa = situacaoCotacao(a) === 'aguardando' ? 1 : 0;
    const ba = situacaoCotacao(b) === 'aguardando' ? 1 : 0;
    if (aa !== ba) return aa - ba;
    const av = valorCotacao(a) ?? Number.POSITIVE_INFINITY;
    const bv = valorCotacao(b) ?? Number.POSITIVE_INFINITY;
    if (av !== bv) return av - bv;
    return a.supplier_name.localeCompare(b.supplier_name, 'pt-BR');
  });

export interface DiferencaParaMenor {
  valor: number;
  /** em %, sobre o menor (0 para a própria menor) */
  pct: number;
}

/** Quanto a cotação passa da menor do setor; null quando uma das duas não tem valor. */
export const diferencaParaMenor = (c: Cotacao, menor: Cotacao | null): DiferencaParaMenor | null => {
  const vm = menor ? valorCotacao(menor) : null;
  const vc = valorCotacao(c);
  if (vm === null || vc === null) return null;
  const valor = centavos(vc - vm);
  return { valor, pct: vm > 0 ? (valor / vm) * 100 : 0 };
};

// ── os fechamentos ─────────────────────────────────────────────────────────────────────────────────────────────────

export type TipoFechamento = 'nenhum' | 'inteira' | 'itens' | 'parcial';

export interface FechamentoCotacao {
  tipo: TipoFechamento;
  /** o que foi fechado com este fornecedor, em reais (itens fechados + fechamentos parciais; ou o valor da inteira) */
  valor: number;
  itensFechados: CotacaoItem[];
  itensTotal: number;
  parciais: CotacaoFechamentoParcial[];
  /** inteira, ou todos os itens fechados */
  completa: boolean;
  /** a cotação inteira fechada mas sem valor digitado (só o arquivo): o total não a soma */
  semValor: boolean;
}

/** O que esta cotação tem de fechado — inteira (sem itens), item a item, ou em partes. */
export const fechamentoDaCotacao = (c: Cotacao): FechamentoCotacao => {
  const parciais = [...c.parciais];
  const somaParciais = centavos(parciais.reduce((s, p) => s + p.amount, 0));
  if (c.itens.length > 0) {
    const itensFechados = itensOrdenados(c).filter((i) => !!i.closed_at);
    const valorItens = centavos(itensFechados.reduce((s, i) => s + (i.total ?? 0), 0));
    if (itensFechados.length === 0 && parciais.length === 0) return { tipo: 'nenhum', valor: 0, itensFechados, itensTotal: c.itens.length, parciais, completa: false, semValor: false };
    return { tipo: itensFechados.length > 0 ? 'itens' : 'parcial', valor: centavos(valorItens + somaParciais), itensFechados, itensTotal: c.itens.length, parciais, completa: itensFechados.length === c.itens.length, semValor: false };
  }
  if (c.closed_at) {
    // fechada inteira: o valor é o da cotação — as partes fechadas antes ficam DENTRO dele (não somam de novo); sem valor
    // digitado, valem as partes (e, sem partes, a cotação fica fora da soma)
    const v = valorCotacao(c);
    const valor = v ?? somaParciais;
    return { tipo: 'inteira', valor, itensFechados: [], itensTotal: 0, parciais, completa: true, semValor: v === null && parciais.length === 0 };
  }
  if (parciais.length > 0) return { tipo: 'parcial', valor: somaParciais, itensFechados: [], itensTotal: 0, parciais, completa: false, semValor: false };
  return { tipo: 'nenhum', valor: 0, itensFechados: [], itensTotal: 0, parciais, completa: false, semValor: false };
};

/** "Fechada", "Fechada · 2 de 4 itens", "Fechada · 4 itens", "Fechada em parte · R$ 8.000,00" — o texto curto do selo. */
export const textoFechamento = (f: FechamentoCotacao, formatar: (n: number) => string): string | null => {
  if (f.tipo === 'nenhum') return null;
  if (f.tipo === 'inteira') return f.parciais.length ? `Fechada (com ${f.parciais.length === 1 ? 'a parte' : `as ${f.parciais.length} partes`})` : 'Fechada';
  if (f.tipo === 'itens') return f.completa ? `Fechada · ${f.itensTotal} ${f.itensTotal === 1 ? 'item' : 'itens'}` : `Fechada · ${f.itensFechados.length} de ${f.itensTotal} itens`;
  return `Fechada em parte · ${formatar(f.valor)}`;
};

export type EstadoSetor = 'aberto' | 'parcial' | 'fechado';

export interface FechamentoSetor {
  estado: EstadoSetor;
  /** a soma de tudo o que fechou no setor, com qualquer fornecedor */
  total: number;
  /** as cotações com algum fechamento, na ordem do quadro */
  cotacoes: Cotacao[];
  /** cotações fechadas inteiras sem valor digitado (ficam fora da soma) */
  fechadasSemValor: number;
}

/**
 * O fechamento do setor no projeto: "fechado" quando uma cotação fechou inteira ou todos os itens de uma cotação fecharam;
 * "parcial" quando há algum fechamento sem isso; "aberto" sem nenhum.
 */
export const fechamentoDoSetor = (setor: CotacaoSetor, cotacoes: Cotacao[]): FechamentoSetor => {
  const doSetor = cotacoes.filter((c) => c.sector_id === setor.id);
  const comFechamento: Cotacao[] = [];
  let total = 0;
  let fechadasSemValor = 0;
  let completa = false;
  for (const c of doSetor) {
    const f = fechamentoDaCotacao(c);
    if (f.tipo === 'nenhum') continue;
    comFechamento.push(c);
    total += f.valor;
    if (f.semValor) fechadasSemValor += 1;
    if (f.completa) completa = true;
  }
  const estado: EstadoSetor = comFechamento.length === 0 ? 'aberto' : completa ? 'fechado' : 'parcial';
  return { estado, total: centavos(total), cotacoes: comFechamento, fechadasSemValor };
};

export interface ConflitoFechamento {
  /** o item que se quer fechar */
  item: CotacaoItem;
  /** o item igual (descrição normalizada) já fechado em OUTRA cotação do mesmo setor do projeto */
  fechadoEm: { item: CotacaoItem; cotacao: Cotacao };
}

/**
 * Um item fechado numa cotação não pode ser fechado em outra: para cada item a fechar, acha o item igual (pela
 * descrição normalizada) já fechado numa outra cotação do mesmo setor do projeto. A tela avisa e pede para confirmar a troca.
 */
export const conflitosAoFechar = (itens: CotacaoItem[], cotacoesDoSetor: Cotacao[]): ConflitoFechamento[] => {
  const out: ConflitoFechamento[] = [];
  for (const item of itens) {
    const chave = normalizarDescricao(item.description);
    if (!chave) continue;
    for (const c of cotacoesDoSetor) {
      if (c.id === item.quote_id) continue;
      const igual = c.itens.find((i) => !!i.closed_at && normalizarDescricao(i.description) === chave);
      if (igual) { out.push({ item, fechadoEm: { item: igual, cotacao: c } }); break; }
    }
  }
  return out;
};

// ── a comparação POR ITEM (parte E) ───────────────────────────────────────────────────────────────────────────────

export interface LinhaComparacao {
  /** a descrição normalizada que casa o item entre os fornecedores */
  chave: string;
  /** a descrição mostrada: a primeira cotada */
  descricao: string;
  /** por cotação (id): os itens que ela cotou nesta linha (quase sempre um; dois com a mesma descrição somam) — vazio = deixou de fora */
  celulas: Record<string, CotacaoItem[]>;
  /** os ids das cotações com o menor total da linha (só quando duas ou mais cotaram com valor) */
  menores: string[];
  /** a cotação com quem a linha fechou (fechamento por item), ou null */
  fechadaCom: string | null;
}

export interface ColunaComparacao {
  cotacao: Cotacao;
  /** aguardando resposta (sem valor, itens nem arquivo) */
  aguardando: boolean;
  /** a cotação veio com itens (sem itens, só o total — a coluna não abre por linha) */
  comItens: boolean;
  /** quantas linhas da comparação ela cotou */
  linhasCotadas: number;
  /** o total da cotação (a soma dos itens, ou o valor digitado); null = sem valor */
  total: number | null;
  /** o que já fechou com este fornecedor neste setor (itens, inteira ou partes) */
  fechado: number;
}

export interface ComparacaoPorItem {
  colunas: ColunaComparacao[];
  linhas: LinhaComparacao[];
  /** alguma cotação do setor tem itens */
  temItens: boolean;
  /** as linhas que TODAS as cotações com itens cotaram com valor — a comparação "maçã com maçã" */
  linhasDeTodos: string[];
  /** por cotação (id): a soma só das linhas que todos cotaram */
  somaDeTodos: Record<string, number>;
}

/** O total de uma célula (a soma dos itens com valor dela); null quando nenhum tem valor. */
export const totalDaCelula = (itens: CotacaoItem[]): number | null => {
  const comTotal = itens.filter((i) => typeof i.total === 'number');
  return comTotal.length === 0 ? null : centavos(comTotal.reduce((s, i) => s + (i.total as number), 0));
};

/**
 * A comparação lado a lado por item: as linhas são a UNIÃO dos itens de todas as cotações do setor no projeto, casados pela
 * descrição normalizada (sem acento, minúsculas, espaços únicos); as colunas são as cotações, do menor valor para o maior.
 * Cada célula diz o que o fornecedor cotou naquela linha (ou nada — "deixou de fora"); o menor de cada linha é marcado
 * quando dois ou mais cotaram; o item fechado é marcado. Ordem das linhas: na ordem em que aparecem.
 */
export const comparacaoPorItem = (setor: CotacaoSetor, cotacoes: Cotacao[]): ComparacaoPorItem => {
  const doSetor = ordenarParaComparar(cotacoes.filter((c) => c.sector_id === setor.id));
  const linhas: LinhaComparacao[] = [];
  const porChave = new Map<string, LinhaComparacao>();
  const nova = (chave: string, descricao: string): LinhaComparacao => {
    const l: LinhaComparacao = { chave, descricao, celulas: {}, menores: [], fechadaCom: null };
    doSetor.forEach((c) => { l.celulas[c.id] = []; });
    porChave.set(chave, l);
    linhas.push(l);
    return l;
  };
  doSetor.forEach((c) => {
    itensOrdenados(c).forEach((it) => {
      const chave = normalizarDescricao(it.description);
      if (!chave) return;
      const l = porChave.get(chave) ?? nova(chave, it.description.trim());
      l.celulas[c.id].push(it);
    });
  });
  const comItens = doSetor.filter((c) => c.itens.length > 0);
  linhas.forEach((l) => {
    const valores = comItens.map((c) => ({ id: c.id, v: totalDaCelula(l.celulas[c.id]) })).filter((x): x is { id: string; v: number } => x.v !== null);
    if (valores.length >= 2) {
      const min = Math.min(...valores.map((x) => x.v));
      l.menores = valores.filter((x) => x.v === min).map((x) => x.id);
    }
    l.fechadaCom = comItens.find((c) => l.celulas[c.id].some((i) => !!i.closed_at))?.id ?? null;
  });
  const linhasDeTodos = comItens.length >= 2
    ? linhas.filter((l) => comItens.every((c) => totalDaCelula(l.celulas[c.id]) !== null)).map((l) => l.chave)
    : [];
  const somaDeTodos: Record<string, number> = {};
  comItens.forEach((c) => {
    somaDeTodos[c.id] = centavos(linhas.filter((l) => linhasDeTodos.includes(l.chave)).reduce((s, l) => s + (totalDaCelula(l.celulas[c.id]) ?? 0), 0));
  });
  const colunas: ColunaComparacao[] = doSetor.map((c) => ({
    cotacao: c,
    aguardando: situacaoCotacao(c) === 'aguardando',
    comItens: c.itens.length > 0,
    linhasCotadas: linhas.filter((l) => l.celulas[c.id].length > 0).length,
    total: valorCotacao(c),
    fechado: fechamentoDaCotacao(c).valor,
  }));
  return { colunas, linhas, temItens: comItens.length > 0, linhasDeTodos, somaDeTodos };
};

// ── o resumo do quadro ─────────────────────────────────────────────────────────────────────────────────────────────

export interface ResumoQuadro {
  /** a soma de tudo o que fechou no projeto (inteiras com valor + itens fechados + fechamentos parciais), nos setores visíveis */
  totalFechado: number;
  setoresTotal: number;
  setoresFechados: number;
  /** setores com algum fechamento, mas não fechados por inteiro */
  setoresParciais: number;
  /** setores abertos (com ou sem cotação) ou fechados em parte, na ordem do quadro (os em parte marcados) */
  setoresAFechar: { setor: CotacaoSetor; estado: EstadoSetor }[];
  /**
   * A estimativa da obra: o fechado + o menor valor de cada setor ainda aberto + nos setores fechados EM PARTE por item, o
   * menor valor de cada item que ainda não fechou (sem isso, fechar um item fazia a estimativa CAIR). null sem setores ou
   * sem nenhum valor ainda.
   */
  estimativaMenor: number | null;
  /** setores abertos sem nenhuma cotação com valor — sem cotação, só pedidos aguardando ou só arquivos (fora da estimativa) */
  setoresAbertosSemValor: number;
  /** setores fechados em parte sem itens (só partes): o que falta neles não tem como entrar na estimativa */
  setoresEmParteSemItens: number;
  /** itens ainda abertos, nos setores fechados em parte, que ninguém cotou com valor (fora da estimativa) */
  itensAbertosSemValor: number;
  /** cotações fechadas inteiras que são só arquivo (sem valor digitado): o total fechado não as soma */
  fechadasSemValor: number;
  /** cotações ainda aguardando resposta do fornecedor, nos setores visíveis */
  aguardando: number;
  /** o fechamento de cada setor, pelo id */
  porSetor: Record<string, FechamentoSetor>;
}

/**
 * Os totais do quadro, só com os setores VISÍVEIS do projeto (decisão 3 de 12/11): o setor oculto não conta no "A fechar"
 * nem na Estimativa; o visível sem nenhum fechamento (com ou sem cotação) conta como pendente.
 */
export const resumoQuadro = (setores: CotacaoSetor[], cotacoes: Cotacao[]): ResumoQuadro => {
  let totalFechado = 0;
  let setoresFechados = 0;
  let setoresParciais = 0;
  let somaRestante = 0;
  let setoresAbertosSemValor = 0;
  let setoresEmParteSemItens = 0;
  let itensAbertosSemValor = 0;
  let fechadasSemValor = 0;
  const setoresAFechar: { setor: CotacaoSetor; estado: EstadoSetor }[] = [];
  const porSetor: Record<string, FechamentoSetor> = {};
  setores.forEach((st) => {
    const doSetor = cotacoes.filter((c) => c.sector_id === st.id);
    const f = fechamentoDoSetor(st, cotacoes);
    porSetor[st.id] = f;
    totalFechado += f.total;
    fechadasSemValor += f.fechadasSemValor;
    if (f.estado === 'fechado') { setoresFechados += 1; return; }
    if (f.estado === 'parcial') {
      setoresParciais += 1;
      setoresAFechar.push({ setor: st, estado: 'parcial' });
      // o que falta: o menor valor de cada linha (item) que ainda não fechou com ninguém
      const comp = comparacaoPorItem(st, doSetor);
      if (!comp.temItens) { setoresEmParteSemItens += 1; return; }
      comp.linhas.filter((l) => !l.fechadaCom).forEach((l) => {
        const valores = comp.colunas.filter((col) => col.comItens).map((col) => totalDaCelula(l.celulas[col.cotacao.id])).filter((v): v is number => v !== null);
        if (valores.length > 0) somaRestante += Math.min(...valores);
        else itensAbertosSemValor += 1;
      });
      return;
    }
    setoresAFechar.push({ setor: st, estado: 'aberto' });
    const menor = menorCotacao(doSetor);
    const v = menor ? valorCotacao(menor) : null;
    if (v !== null) somaRestante += v;
    else setoresAbertosSemValor += 1;
  });
  const visiveis = new Set(setores.map((st) => st.id));
  return {
    totalFechado: centavos(totalFechado),
    setoresTotal: setores.length,
    setoresFechados,
    setoresParciais,
    setoresAFechar,
    // sem nenhum valor ainda (nada fechado e nenhuma cotação com valor), a estimativa é "—", não R$ 0,00
    estimativaMenor: setores.length === 0 || (totalFechado === 0 && somaRestante === 0) ? null : centavos(totalFechado + somaRestante),
    setoresAbertosSemValor,
    setoresEmParteSemItens,
    itensAbertosSemValor,
    fechadasSemValor,
    aguardando: cotacoes.filter((c) => visiveis.has(c.sector_id) && situacaoCotacao(c) === 'aguardando').length,
    porSetor,
  };
};

/** "1,2 MB", "840 KB" */
export const tamanhoArquivo = (bytes: number | null | undefined): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
};

/** "42" · "2,5" · "" — a quantidade como a pessoa escreve */
export const formatQtd = (q: number | null | undefined): string => (q === null || q === undefined ? '' : q.toLocaleString('pt-BR', { maximumFractionDigits: 3 }));
