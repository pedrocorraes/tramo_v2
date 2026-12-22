import { api } from '../lib/apiClient.ts';

// V1-05 (Bloco 20 do plano): o valor/hora, o telefone, a data de nascimento e o aviso de saída vêm de POST /team/private
// (função profile_private), que entrega esses campos só da própria pessoa (para Coordenador e Colaborador) ou do
// escritório inteiro (para a gestão). As leituras de pessoas da API já trazem as três colunas nulas para quem não pode
// vê-las (Bloco 36 na API). A jornada (work_capacity, dias_trabalho) continua na linha: a agenda e a carga precisam dela.
export interface ProfilePrivate {
  id: string;
  valor_hora: number | null;
  phone: string | null;
  data_nascimento: string | null;
  exit_warning_enabled: boolean;
  exit_warning_interval_min: number;
}

/** As colunas de profiles que a equipe lê (todas, menos as do profile_private). Mantida para as telas do v1. */
export const PROFILE_PUBLIC_COLUMNS =
  'id, email, full_name, role, office_id, created_at, updated_at, avatar_url, is_active, archived_at, is_pending, task_center_order, work_capacity, dias_trabalho';

const IDS_PER_QUERY = 200;

async function getPrivate(ids?: string[]): Promise<Map<string, ProfilePrivate>> {
  const out = new Map<string, ProfilePrivate>();
  const chunks = ids && ids.length > 0 ? Array.from({ length: Math.ceil(ids.length / IDS_PER_QUERY) }, (_, i) => ids.slice(i * IDS_PER_QUERY, (i + 1) * IDS_PER_QUERY)) : [null];
  for (const chunk of chunks) {
    const res = await api.post<ProfilePrivate[]>('/api/v1/team/private', { ids: chunk });
    // Leitura que falha é erro, nunca "sem dados": uma tela que grava a partir destes campos não pode cair no padrão
    if (!res.success) throw new Error(res.error || 'Erro ao ler os dados da pessoa.');
    (res.data || []).forEach((p) => out.set(p.id, p));
  }
  return out;
}

export const profilePrivateService = {
  /** Os campos privados das pessoas que quem está logado pode ver (só as dos ids, quando informados). */
  get: getPrivate,

  /** Junta os campos privados nas linhas lidas; quem não pode vê-los fica sem eles. */
  async merge<T extends { id: string }>(rows: T[]): Promise<T[]> {
    if (rows.length === 0) return rows;
    const priv = await getPrivate(rows.map((r) => r.id));
    return rows.map((r) => {
      const p = priv.get(r.id);
      if (!p) return r;
      return {
        ...r,
        valor_hora: p.valor_hora,
        phone: p.phone,
        data_nascimento: p.data_nascimento,
        exit_warning_enabled: p.exit_warning_enabled,
        exit_warning_interval_min: p.exit_warning_interval_min,
      };
    });
  },
};
