import { api, type ApiResult } from '../lib/apiClient.ts';
import { resolveSignedUrl } from './storageUrls.ts';
import { supplierService } from './supplierService.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { checkUploadFile } from '../utils/fileAcceptance.ts';
import { localISODate } from '../utils/dateOnly.ts';
import { totalDoItemInput } from '../utils/cotacoes.ts';
import { quoteSectorService } from './quoteSectorService.ts';
import type {
  Cotacao, CotacaoArquivoNovo, CotacaoFechamentoParcial, CotacaoFornecedor, CotacaoInput, CotacaoItem, CotacaoItemInput,
  QuadroCotacoes, ResultadoCotacoes,
} from '../types/cotacoes.ts';
import type { Supplier } from './supplierService.ts';

// ============================================================================
// Cotações do projeto (Item 305, Bloco 43 do v1; decisões do Pedro de 10, 11 e 12/11/2026). Cada projeto mostra TODOS
// os setores da lista do escritório (quoteSectorService), menos os que a gestão ocultou nele; as cotações, os itens de
// cada uma e os fechamentos parciais guardam o setor pelo id. Só a gestão lê e grava (as regras do banco); lançar uma
// cotação exige Cotações no plano. O banco preenche o escritório pelo projeto, o projeto e o setor do item pela cotação,
// a chave e o total do item e quem fechou, e trava: setor oculto não recebe cotação; setor com cotação não se oculta; a
// inteira só sem itens; a parte só sem itens. Na API (/api/v1/quotes) a cotação e os itens são gravados numa transação;
// o arquivo de cada cotação vai para a pasta <projeto>/cotacoes/<cotação>/ (só a gestão), pela regra de arquivos do
// Tramo (perfil 'cotacoes'), e abre por URL assinada. Nada ligado ao Financeiro (decisão 9).
// ============================================================================

type R<T> = ResultadoCotacoes<T>;

const BUCKET = 'project-files';
const MAX_BYTES = 25 * 1024 * 1024; // o limite do bucket project-files

const limpo = (s: string | null | undefined): string | null => {
  const t = (s || '').trim();
  return t ? t : null;
};
const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const centavos = (n: number) => Math.round(n * 100) / 100;
const positivo = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

const falha = <T,>(res: ApiResult, padrao: string): R<T> => {
  console.error('❌ projectQuoteService:', res.error);
  if (res.status === 404) return { success: false, error: 'Nada foi alterado (a cotação não existe mais ou falta permissão).' };
  return { success: false, error: humanizeDbMessage(res.error) || padrao };
};

const paraCotacao = (c: any): Cotacao => ({
  id: c.id,
  sector_id: c.sector_id,
  project_id: c.project_id,
  supplier_id: c.supplier_id,
  supplier_name: c.supplier_name,
  amount: num(c.amount),
  requested_on: c.requested_on ?? null,
  received_on: c.received_on ?? null,
  prazo_entrega: c.prazo_entrega ?? null,
  condicao_pagamento: c.condicao_pagamento ?? null,
  frete: c.frete ?? null,
  notes: c.notes ?? null,
  file: c.file_path ? { name: c.file_name || 'arquivo', type: c.file_kind || 'outro', size: Number(c.file_size || 0), path: c.file_path, preview_url: null } : null,
  closed_at: c.closed_at ?? null,
  created_at: c.created_at,
  itens: ((c.itens || []) as any[]).map((it): CotacaoItem => ({
    id: it.id, quote_id: it.quote_id, description: it.description, quantity: num(it.quantity), unit: it.unit ?? null,
    unit_price: num(it.unit_price), total: num(it.total), position: it.position ?? 0, closed_at: it.closed_at ?? null,
  })).sort((a, b) => a.position - b.position),
  parciais: ((c.parciais || []) as any[]).map((p): CotacaoFechamentoParcial => ({
    id: p.id, quote_id: p.quote_id, description: p.description, amount: Number(p.amount), created_at: p.created_at,
  })).sort((a, b) => a.created_at.localeCompare(b.created_at)),
});

const paraFornecedor = (s: Supplier): CotacaoFornecedor => ({
  id: s.id, name: s.name, setor_ids: s.quote_sector_ids || [], tipo_produto: s.tipo_produto ?? null, archived: !!s.archived,
});


// ── as regras da janela, repetidas aqui (o service não confia na tela) ──────────────────────────────────────────────

const validarItens = (itens: CotacaoItemInput[]): string | null => {
  for (const it of itens) {
    if (!limpo(it.description)) return 'Há um item sem descrição — preencha ou tire a linha.';
    if (it.quantity !== null && !positivo(it.quantity)) return `A quantidade de "${it.description}" precisa ser maior que zero.`;
    if (it.unit_price !== null && !positivo(it.unit_price)) return `O valor unitário de "${it.description}" precisa ser maior que zero.`;
    if (it.total !== null && !positivo(it.total)) return `O total de "${it.description}" precisa ser maior que zero.`;
  }
  return null;
};

/** A cotação tem resposta do fornecedor: valor digitado, itens ou o arquivo (decisão 17). Sem nada disso, ela aguarda. */
const temResposta = (input: CotacaoInput, atual: Cotacao | null): boolean => {
  const itensFinais = input.itens === undefined ? atual?.itens ?? [] : input.itens;
  const arquivoFinal = input.file === undefined ? !!atual?.file : !!input.file;
  return positivo(input.amount) || arquivoFinal || itensFinais.length > 0;
};

const validarInput = (input: CotacaoInput, atual: Cotacao | null): string | null => {
  if (!limpo(input.supplier_id) || !limpo(input.supplier_name)) return 'Escolha o fornecedor (sempre do cadastro).';
  if (!temResposta(input, atual) && !input.requested_on) return 'Sem valor, itens nem arquivo, a cotação fica "Aguardando resposta" — preencha a data em que o pedido foi feito ao fornecedor.';
  if (input.requested_on && input.received_on && input.received_on < input.requested_on) return 'A data da resposta não pode ser antes da data do pedido.';
  if (input.itens !== undefined) {
    const erro = validarItens(input.itens);
    if (erro) return erro;
    if (input.itens.length > 0 && atual && atual.parciais.length > 0) return `Esta cotação tem ${atual.parciais.length === 1 ? 'uma parte fechada' : `${atual.parciais.length} partes fechadas`} — desfaça as partes antes de lançar os itens.`;
  }
  return null;
};

/** A data da resposta: a digitada; senão a que já estava; senão hoje — nunca antes do pedido (o banco confere). */
const dataDaResposta = (input: CotacaoInput, atual: Cotacao | null, respondida: boolean): string | null => {
  if (!respondida) return null;
  const d = input.received_on || atual?.received_on || localISODate();
  return input.requested_on && d < input.requested_on ? input.requested_on : d;
};

const linhaDoItem = (it: CotacaoItemInput, position: number) => {
  const quantity = positivo(it.quantity) ? it.quantity : null;
  const unit_price = positivo(it.unit_price) ? centavos(it.unit_price) : null;
  return { description: limpo(it.description)!, quantity, unit: limpo(it.unit), unit_price, total: totalDoItemInput({ quantity, unit_price, total: it.total }), position };
};

const lerCotacao = async (cotacaoId: string): Promise<R<Cotacao>> => {
  const res = await api.get<any>(`/api/v1/quotes/${cotacaoId}`);
  if (!res.success || !res.data) return res.status === 404 ? { success: false, error: 'Cotação não encontrada.' } : falha(res, 'Não foi possível ler a cotação.');
  return { success: true, data: paraCotacao(res.data) };
};

/** O corpo da cotação para a API (os mesmos campos e regras da tela do v1). */
const corpoDaCotacao = (input: CotacaoInput, atual: Cotacao | null, itensFinais: number) => {
  const respondida = temResposta(input, atual);
  return {
    supplier_id: input.supplier_id,
    supplier_name: limpo(input.supplier_name),
    amount: itensFinais > 0 ? null : positivo(input.amount) ? centavos(input.amount) : null,
    requested_on: input.requested_on || null,
    received_on: dataDaResposta(input, atual, respondida),
    prazo_entrega: limpo(input.prazo_entrega),
    condicao_pagamento: limpo(input.condicao_pagamento),
    frete: limpo(input.frete),
    notes: limpo(input.notes),
  };
};

/** Os itens para a API: os que têm id da cotação mudam, os outros entram, os que não vierem saem. */
const corpoDosItens = (atual: Cotacao | null, entrada: CotacaoItemInput[]) =>
  entrada.map((it, i) => {
    const linha = linhaDoItem(it, i);
    return it.id && atual?.itens.some((x) => x.id === it.id) ? { id: it.id, ...linha } : linha;
  });

/** Envia o arquivo da cotação (a regra de arquivos aqui; a API confere de novo e grava na pasta da cotação). */
const enviarArquivo = async (cotacaoId: string, novo: CotacaoArquivoNovo): Promise<R<Cotacao>> => {
  const check = await checkUploadFile(novo.file, 'cotacoes', { maxBytes: MAX_BYTES });
  if (!check.ok) return { success: false, error: `${novo.file.name}: ${check.message}` };
  const typed = novo.file.type === check.mime ? novo.file : new Blob([novo.file], { type: check.mime });
  const res = await api.upload<any>(`/api/v1/quotes/${cotacaoId}/file`, typed, { name: novo.file.name, kind: novo.type === 'outro' ? undefined : novo.type }, 'PUT');
  if (!res.success || !res.data) return { success: false, error: `Não foi possível enviar o arquivo: ${res.error || 'erro no envio'}` };
  return { success: true, data: paraCotacao(res.data) };
};

export const projectQuoteService = {
  /** Os fornecedores do cadastro (inclusive arquivados, para mostrar o nome nas cotações antigas). */
  async listFornecedores(): Promise<R<CotacaoFornecedor[]>> {
    const r = await supplierService.getSuppliers(true);
    if (!r.success) return { success: false, error: r.error || 'Não foi possível ler os fornecedores.' };
    return { success: true, data: (r.data || []).map(paraFornecedor) };
  },

  /** Um fornecedor novo no cadastro, já com os tipos (os setores das Cotações). */
  async criarFornecedor(dados: { name: string; tipos: string[]; telefone: string | null }): Promise<R<CotacaoFornecedor>> {
    const r = await supplierService.createSupplier({ name: dados.name, tipos: dados.tipos, contato_telefone: dados.telefone || undefined } as any);
    if (!r.success || !r.data) return { success: false, error: r.error || 'Não foi possível criar o fornecedor.' };
    return { success: true, data: paraFornecedor(r.data) };
  },

  /** O quadro do projeto: a lista de setores, os ocultos e as cotações com os itens e os fechamentos parciais. */
  async getQuadro(projectId: string): Promise<R<QuadroCotacoes>> {
    const lista = await quoteSectorService.listSetores();
    if (!lista.success || !lista.data) return { success: false, error: lista.error || 'Não foi possível ler a lista de setores.' };
    const res = await api.get<{ ocultos: string[]; cotacoes: any[] }>('/api/v1/quotes', { project_id: projectId });
    if (!res.success || !res.data) return falha(res, 'Não foi possível ler as cotações.');
    return { success: true, data: { setores: lista.data, ocultos: res.data.ocultos || [], cotacoes: (res.data.cotacoes || []).map(paraCotacao) } };
  },

  async ocultarSetor(projectId: string, sectorId: string): Promise<R<null>> {
    const res = await api.post('/api/v1/quotes/hidden', { project_id: projectId, sector_id: sectorId });
    return res.success ? { success: true, data: null } : falha(res, 'Não foi possível ocultar o setor.');
  },

  async mostrarSetor(projectId: string, sectorId: string): Promise<R<null>> {
    const res = await api.del('/api/v1/quotes/hidden', { project_id: projectId, sector_id: sectorId });
    return res.success ? { success: true, data: null } : falha(res, 'Não foi possível mostrar o setor.');
  },

  /** Lança a cotação (com os itens, numa transação) e, depois, o arquivo. */
  async createCotacao(projectId: string, sectorId: string, input: CotacaoInput): Promise<R<Cotacao>> {
    const erro = validarInput(input, null);
    if (erro) return { success: false, error: erro };
    if (input.file) {
      // a regra de arquivos antes de lançar: arquivo recusado não deixa cotação pela metade
      const check = await checkUploadFile(input.file.file, 'cotacoes', { maxBytes: MAX_BYTES });
      if (!check.ok) return { success: false, error: `${input.file.file.name}: ${check.message}` };
    }
    const itens = input.itens && input.itens.length > 0 ? corpoDosItens(null, input.itens) : undefined;
    const res = await api.post<any>('/api/v1/quotes', {
      project_id: projectId,
      sector_id: sectorId,
      ...corpoDaCotacao(input, null, itens?.length ?? 0),
      ...(itens ? { itens } : {}),
    });
    if (!res.success || !res.data) return falha(res, 'Não foi possível lançar a cotação.');
    if (!input.file) return { success: true, data: paraCotacao(res.data) };
    const enviado = await enviarArquivo(res.data.id, input.file);
    if (!enviado.success) {
      // sem o arquivo, a cotação lançada agora sai (como no v1: ou tudo, ou nada)
      await api.del(`/api/v1/quotes/${res.data.id}`);
      return enviado;
    }
    return enviado;
  },

  /** Salva a cotação (os campos, os itens e o arquivo). */
  async updateCotacao(cotacaoId: string, input: CotacaoInput): Promise<R<Cotacao>> {
    const lida = await lerCotacao(cotacaoId);
    if (!lida.success || !lida.data) return lida;
    const atual = lida.data;
    const erro = validarInput(input, atual);
    if (erro) return { success: false, error: erro };
    const itensFinais = input.itens === undefined ? atual.itens.length : input.itens.length;
    const res = await api.patch<any>(`/api/v1/quotes/${cotacaoId}`, {
      ...corpoDaCotacao(input, atual, itensFinais),
      ...(input.itens !== undefined ? { itens: corpoDosItens(atual, input.itens) } : {}),
    });
    if (!res.success || !res.data) return falha(res, 'Não foi possível salvar a cotação.');
    if (input.file) return enviarArquivo(cotacaoId, input.file);
    if (input.file === null && atual.file) {
      const tirou = await api.del<any>(`/api/v1/quotes/${cotacaoId}/file`);
      if (!tirou.success || !tirou.data) return falha(tirou, 'A cotação foi salva, mas o arquivo não saiu.');
      return { success: true, data: paraCotacao(tirou.data) };
    }
    return { success: true, data: paraCotacao(res.data) };
  },

  /** Exclui a cotação (os itens e as partes saem junto; o arquivo sai do armazenamento). */
  async deleteCotacao(cotacaoId: string): Promise<R<null>> {
    const res = await api.del(`/api/v1/quotes/${cotacaoId}`);
    if (res.success) return { success: true, data: null };
    if (res.status === 404) return { success: false, error: 'Nada foi excluído (a cotação não existe mais ou falta permissão).' };
    return falha(res, 'Não foi possível excluir a cotação.');
  },

  /** Fecha a cotação inteira (a outra fechada do mesmo setor deixa de estar) ou desfaz. */
  async setFechadaInteira(cotacaoId: string, fechada: boolean): Promise<R<Cotacao>> {
    if (fechada) {
      const lida = await lerCotacao(cotacaoId);
      if (!lida.success || !lida.data) return lida;
      const c = lida.data;
      if (c.itens.length > 0) return { success: false, error: 'Esta cotação tem itens — o fechamento é item a item.' };
      if (c.amount === null && !c.file) return { success: false, error: 'Esta cotação ainda está aguardando resposta — registre o valor ou o arquivo antes de fechar.' };
    }
    const res = await api.post<any>(`/api/v1/quotes/${cotacaoId}/close`, { closed: fechada });
    if (!res.success || !res.data) return falha(res, fechada ? 'Não foi possível fechar a cotação.' : 'Não foi possível desfazer.');
    return { success: true, data: paraCotacao(res.data) };
  },

  /** Fecha itens (e libera os de outra cotação, para trocar o fechamento), numa transação. */
  async fecharItens(itemIds: string[], liberar: string[] = []): Promise<R<{ fechados: number; liberados: number }>> {
    if (!itemIds.length && !liberar.length) return { success: true, data: { fechados: 0, liberados: 0 } };
    const res = await api.post<{ fechados: number; liberados: number }>('/api/v1/quotes/items/close', { close_ids: itemIds, release_ids: liberar });
    if (!res.success || !res.data) return falha(res, 'Não foi possível fechar.');
    return { success: true, data: res.data };
  },

  async desfazerItens(itemIds: string[]): Promise<R<{ desfeitos: number }>> {
    if (!itemIds.length) return { success: true, data: { desfeitos: 0 } };
    const res = await api.post<{ desfeitos: number }>('/api/v1/quotes/items/reopen', { ids: itemIds });
    if (!res.success || !res.data) return falha(res, 'Não foi possível desfazer.');
    return { success: true, data: res.data };
  },

  /** Uma parte fechada da cotação (sem itens): "Bancada da cozinha", R$ 3.200. */
  async addFechamentoParcial(cotacaoId: string, dados: { description: string; amount: number }): Promise<R<CotacaoFechamentoParcial>> {
    const descricao = limpo(dados.description);
    if (!descricao) return { success: false, error: 'Diga o que fechou (ex.: "Bancada da cozinha").' };
    if (!positivo(dados.amount)) return { success: false, error: 'Digite o valor do que fechou.' };
    const res = await api.post<any>(`/api/v1/quotes/${cotacaoId}/partials`, { description: descricao, amount: centavos(dados.amount) });
    if (!res.success || !res.data) return falha(res, 'Não foi possível fechar esta parte.');
    const d = res.data;
    return { success: true, data: { id: d.id, quote_id: d.quote_id, description: d.description, amount: Number(d.amount), created_at: d.created_at } };
  },

  async removeFechamentoParcial(parcialId: string): Promise<R<null>> {
    const res = await api.del(`/api/v1/quotes/partials/${parcialId}`);
    if (res.success) return { success: true, data: null };
    if (res.status === 404) return { success: false, error: 'Nada foi desfeito (a parte não existe mais ou falta permissão).' };
    return falha(res, 'Não foi possível desfazer.');
  },

  /** O endereço (assinado) do arquivo da cotação. */
  async urlDoArquivo(path: string): Promise<R<string>> {
    const r = await resolveSignedUrl(BUCKET, path);
    return r.success && r.url ? { success: true, data: r.url } : { success: false, error: r.error || 'Não foi possível abrir o arquivo.' };
  },

  /**
   * Quantas cotações o projeto tem (a janela de excluir o projeto). Na API os arquivos das cotações saem do disco com o
   * projeto (a pasta dele); `paths` fica vazia.
   */
  async arquivosDoProjeto(projectId: string, _officeId: string): Promise<{ cotacoes: number; paths: string[] }> {
    const res = await api.get<{ cotacoes: any[] }>('/api/v1/quotes', { project_id: projectId });
    return { cotacoes: res.success ? (res.data?.cotacoes || []).length : 0, paths: [] };
  },
};
