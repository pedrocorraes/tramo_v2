import { api } from '../lib/apiClient.ts';

// Bloco 36 (V1-05 parte 2 — aniversário dos clientes): a data de nascimento do cliente não vem nas leituras de clientes
// para quem não é da gestão; vem de POST /clients/birthdays (função client_birthdays): dia e mês para quem lê o cliente;
// a data completa (com o ano) só para a gestão (owner, admin e manager). No v2 a API é quem tira a coluna (decisão de
// 15/11/2026: sem REVOKE por coluna no banco).

/** As colunas de clients que a tela usa da linha (todas, menos data_nascimento — V1-05 parte 2). Mantida para as telas do v1. */
export const CLIENT_PUBLIC_COLUMNS =
  'id, name, nome, email, phone, document, address, status, created_at, updated_at, user_id, office_id, cep, rua, numero, complemento, bairro, cidade, estado, cnpj, cpf, rg, inscricao_estadual, observacoes, contato, ocupacao, tipo_pessoa, archived';

export interface ClientBirthday {
  id: string;
  birth_day: number | null;
  birth_month: number | null;
  /** 'AAAA-MM-DD' — só para a gestão; nula para os outros */
  data_nascimento: string | null;
}

type BirthdaysResult =
  | { success: true; data: Map<string, ClientBirthday> }
  | { success: false; error: string; data: Map<string, ClientBirthday> };

const IDS_PER_QUERY = 200;

const pad2 = (n: number) => String(n).padStart(2, '0');

/** "DD/MM" a partir do dia e do mês (vazio sem os dois). */
export const formatDayMonth = (day?: number | null, month?: number | null): string =>
  day && month ? `${pad2(day)}/${pad2(month)}` : '';

export const clientPrivateService = {
  /** Dia e mês (e, para a gestão, a data completa) dos clientes pedidos. Leitura que falha é erro, nunca "sem data". */
  async getBirthdays(ids: string[]): Promise<BirthdaysResult> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    const out = new Map<string, ClientBirthday>();
    if (unique.length === 0) return { success: true, data: out };
    for (let i = 0; i < unique.length; i += IDS_PER_QUERY) {
      const chunk = unique.slice(i, i + IDS_PER_QUERY);
      const res = await api.post<ClientBirthday[]>('/api/v1/clients/birthdays', { ids: chunk });
      if (!res.success) return { success: false, error: res.error || 'Erro ao ler os aniversários dos clientes.', data: out };
      (res.data || []).forEach((row) => {
        out.set(row.id, {
          id: row.id,
          birth_day: row.birth_day ?? null,
          birth_month: row.birth_month ?? null,
          data_nascimento: row.data_nascimento ? String(row.data_nascimento).slice(0, 10) : null,
        });
      });
    }
    return { success: true, data: out };
  },

  /** Junta birth_day, birth_month e data_nascimento nas linhas lidas (quem não pode ver o ano fica sem ele). */
  async merge<T extends { id: string }>(rows: T[]): Promise<{ success: true; data: (T & ClientBirthday)[] } | { success: false; error: string }> {
    if (rows.length === 0) return { success: true, data: [] };
    const res = await this.getBirthdays(rows.map((r) => r.id));
    if (!res.success) return { success: false, error: res.error };
    return {
      success: true,
      data: rows.map((r) => {
        const b = res.data.get(r.id);
        return { ...r, id: r.id, birth_day: b?.birth_day ?? null, birth_month: b?.birth_month ?? null, data_nascimento: b?.data_nascimento ?? null };
      }),
    };
  },
};
