import { api, type ApiResult } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { chaveDoTipo, limparTipos, ordenarSetores, setorPeloNome } from '../utils/cotacoesTipos.ts';
import type { CotacaoSetor, ResultadoCotacoes } from '../types/cotacoes.ts';

// Cotações (Bloco 43 do v1) — a lista de setores do escritório (/api/v1/quote-sectors). Os setores são também os "tipos"
// do fornecedor (suppliers.quote_sector_ids). Só a gestão grava; o nome não se repete no escritório; setor em uso não
// sai (o banco recusa com setor_em_uso e a mensagem pronta).

type R<T> = ResultadoCotacoes<T>;

const limpo = (s: string | null | undefined): string => (s || '').trim().replace(/\s+/g, ' ');

const falha = <T,>(res: ApiResult, padrao: string): R<T> => {
  if (res.status === 409 && res.code !== 'setor_em_uso') return { success: false, error: 'Já existe um setor com esse nome na lista do escritório.' };
  console.error('❌ quoteSectorService:', res.error);
  return { success: false, error: humanizeDbMessage(res.error) || padrao };
};

const paraSetor = (s: { id: string; name: string; position: number | null }): CotacaoSetor => ({ id: s.id, name: s.name, position: s.position ?? 0 });

export interface UsoDoSetor {
  cotacoes: number;
  projetos: string[];
  fornecedores: string[];
}

const lerLista = async (): Promise<{ data: CotacaoSetor[]; res: ApiResult }> => {
  const res = await api.get<{ id: string; name: string; position: number | null }[]>('/api/v1/quote-sectors');
  return { data: res.success ? ordenarSetores((res.data || []).map(paraSetor)) : [], res };
};

export const quoteSectorService = {
  /** A lista de setores do escritório (na ordem). */
  async listSetores(): Promise<R<CotacaoSetor[]>> {
    const { data, res } = await lerLista();
    if (!res.success) return falha(res, 'Não foi possível ler a lista de setores.');
    return { success: true, data };
  },

  /** Um setor novo, no fim da lista. */
  async createSetor(nome: string): Promise<R<CotacaoSetor>> {
    const name = limpo(nome);
    if (!name) return { success: false, error: 'Digite o nome do setor.' };
    const lista = await lerLista();
    if (!lista.res.success) return falha(lista.res, 'Não foi possível ler a lista de setores.');
    const igual = setorPeloNome(lista.data, name);
    if (igual) return { success: false, error: `Já existe o setor "${igual.name}" na lista do escritório.` };
    const position = lista.data.reduce((m, s) => Math.max(m, s.position), -1) + 1;
    const res = await api.post<{ id: string; name: string; position: number | null }>('/api/v1/quote-sectors', { name, position });
    if (!res.success || !res.data) return falha(res, 'Não foi possível criar o setor.');
    return { success: true, data: paraSetor(res.data) };
  },

  async renameSetor(id: string, nome: string): Promise<R<CotacaoSetor>> {
    const name = limpo(nome);
    if (!name) return { success: false, error: 'Digite o nome do setor.' };
    const lista = await lerLista();
    if (!lista.res.success) return falha(lista.res, 'Não foi possível ler a lista de setores.');
    const igual = lista.data.find((s) => s.id !== id && chaveDoTipo(s.name) === chaveDoTipo(name));
    if (igual) return { success: false, error: `Já existe o setor "${igual.name}" na lista do escritório.` };
    const res = await api.patch<{ id: string; name: string; position: number | null }>(`/api/v1/quote-sectors/${id}`, { name });
    if (!res.success || !res.data) {
      if (res.status === 404) return { success: false, error: 'Nada foi alterado (o setor não existe mais ou falta permissão).' };
      return falha(res, 'Não foi possível renomear o setor.');
    }
    return { success: true, data: paraSetor(res.data) };
  },

  /** A ordem nova da lista (tudo ou nada). */
  async reordenar(emOrdem: CotacaoSetor[]): Promise<R<null>> {
    const items = emOrdem.map((s, i) => ({ id: s.id, position: i })).filter((it, i) => emOrdem[i].position !== it.position);
    if (items.length === 0) return { success: true, data: null };
    const res = await api.post('/api/v1/quote-sectors/reorder', { items });
    return res.success ? { success: true, data: null } : falha(res, 'Não foi possível mudar a ordem.');
  },

  /** Onde o setor é usado (antes de tirá-lo da lista): cotações, os projetos delas e os fornecedores com o tipo. */
  async usoDoSetor(id: string): Promise<R<UsoDoSetor>> {
    const res = await api.get<UsoDoSetor>(`/api/v1/quote-sectors/${id}/usage`);
    if (!res.success || !res.data) return falha(res, 'Não foi possível conferir o uso do setor.');
    const projetos = res.data.projetos.slice(0, 20);
    if (res.data.projetos.length > projetos.length) projetos.push(`e mais ${res.data.projetos.length - projetos.length}`);
    return { success: true, data: { cotacoes: res.data.cotacoes, projetos, fornecedores: res.data.fornecedores } };
  },

  async deleteSetor(id: string): Promise<R<null>> {
    const res = await api.del(`/api/v1/quote-sectors/${id}`);
    if (res.success) return { success: true, data: null };
    if (res.code === 'setor_em_uso') return { success: false, error: humanizeDbMessage(res.error) };
    if (res.status === 404) return { success: false, error: 'Nada foi excluído (o setor não existe mais ou falta permissão).' };
    return falha(res, 'Não foi possível tirar o setor da lista.');
  },

  /** Os ids dos setores pelos nomes (os tipos do fornecedor); o que não existe entra no fim da lista. */
  async idsDosNomes(nomes: string[]): Promise<R<string[]>> {
    const lista = await lerLista();
    if (!lista.res.success) return falha(lista.res, 'Não foi possível ler a lista de setores.');
    const setores = [...lista.data];
    let position = setores.reduce((m, s) => Math.max(m, s.position), -1) + 1;
    const ids: string[] = [];
    for (const nome of limparTipos(nomes)) {
      let s = setorPeloNome(setores, nome);
      if (!s) {
        const res = await api.post<{ id: string; name: string; position: number | null }>('/api/v1/quote-sectors', { name: nome, position: position++ });
        if (!res.success || !res.data) return falha(res, `Não foi possível criar o setor "${nome}".`);
        s = paraSetor(res.data);
        setores.push(s);
      }
      ids.push(s.id);
    }
    return { success: true, data: ids };
  },
};
