import { api } from '../lib/apiClient.ts';

// Bloco 61 (decisões do Pedro, 13/12/2026): "Este artigo foi útil?" no fim de cada artigo da Central de Ajuda. A pessoa grava e
// troca a própria resposta (PUT /api/v1/help/feedback, função ajuda_responder) e lê só a dela (GET ?artigo=, ajuda_minha_resposta);
// a tabela não se lê pela API. Se a leitura falhar, `disponivel` = false e o cartão não aparece — nunca um erro na tela.

export interface MinhaRespostaAjuda {
  util: boolean;
  observacao: string | null;
  versao_artigo: string | null;
  atualizado_em: string;
}

export const AJUDA_OBSERVACAO_MAX = 1000;

/** A mensagem para a tela: as da função já vêm em português (código ajuda_*); o resto vira a frase geral. */
const mensagem = (code?: string, error?: string): string =>
  code && /^ajuda_/.test(code) && error ? error : 'Não foi possível gravar a resposta. Tente de novo.';

export const ajudaRespostaService = {
  /** A resposta da própria pessoa a este artigo (null = ainda não respondeu). */
  async minha(artigo: string): Promise<{ disponivel: boolean; data: MinhaRespostaAjuda | null; erro?: boolean }> {
    const res = await api.get<MinhaRespostaAjuda | null>('/api/v1/help/feedback', { artigo });
    if (!res.success) {
      console.error('❌ ajudaRespostaService.minha:', res.error);
      return { disponivel: false, data: null, erro: true };
    }
    return { disponivel: true, data: res.data ?? null };
  },

  /**
   * Grava ou troca a resposta. `observacao` null = não mexe na observação que já existe (o clique no Sim ou no Não);
   * '' = apaga; o banco recusa mais de 1.000 caracteres.
   */
  async responder(artigo: string, util: boolean, observacao: string | null, versao: string | null): Promise<{ success: boolean; error?: string }> {
    const res = await api.put('/api/v1/help/feedback', {
      artigo,
      util,
      observacao: observacao ?? null,
      versao: versao ?? null,
    });
    if (res.success) return { success: true };
    console.error('❌ ajudaRespostaService.responder:', res.error);
    return { success: false, error: mensagem(res.code, res.error) };
  },
};
