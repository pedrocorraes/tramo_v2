import { api, type ApiResult } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';

// Bloco 34 — o valor/hora por período: /api/v1/hourly-rates (tabela profile_hourly_rates). Cada linha diz "a partir deste
// dia, a hora desta pessoa vale X". Quem lê e quem grava é o banco: a própria pessoa lê os dela; a gestão lê e grava as do
// escritório. O valor de hoje em profiles.valor_hora o banco acompanha sozinho.

const IDS_PER_QUERY = 200; // ids por pedido, para a URL não estourar

export interface HourlyRate {
  id: string;
  office_id: string;
  profile_id: string;
  valor_hora: number;
  /** 'AAAA-MM-DD' */
  vale_a_partir_de: string;
  created_at?: string | null;
  updated_at?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
}

export interface HourlyRatesByProfile {
  /** profile_id → períodos em ordem crescente de vale_a_partir_de */
  byProfile: Record<string, HourlyRate[]>;
  /** No v2 a tabela sempre existe (migration 011): fica true. Mantido para as telas do v1. */
  available: boolean;
}

export const EMPTY_HOURLY_RATES: HourlyRatesByProfile = { byProfile: {}, available: false };

type WriteResult = { success: boolean; error?: string; code?: string };

const noPermission = (): WriteResult => ({
  success: false,
  code: 'so_gestao',
  error: 'Nada foi gravado: você não tem permissão para alterar o valor/hora desta pessoa.',
});

/** Traduz a recusa (o code da API é o HINT do banco, ou o código da API) para a tela. */
const translateError = (res: ApiResult): WriteResult => {
  if (res.code === 'data_futura') return { success: false, code: res.code, error: 'A data não pode ser depois de hoje.' };
  if (res.code === 'valor_invalido') return { success: false, code: res.code, error: 'O valor/hora não pode ser negativo.' };
  if (res.code === 'so_gestao' || res.status === 403) return noPermission();
  if (res.status === 409) return { success: false, code: '23505', error: 'Já existe um valor para esta data.' };
  return { success: false, code: res.code, error: humanizeDbMessage(res.error) };
};

const normalizeRow = (r: HourlyRate): HourlyRate => ({
  ...r,
  valor_hora: Number(r.valor_hora),
  vale_a_partir_de: String(r.vale_a_partir_de || '').slice(0, 10),
});

export const hourlyRateService = {
  /** No v2 a tabela sempre existe. */
  knownAvailable(): boolean | null {
    return true;
  },

  /** Os períodos das pessoas (as regras do banco entregam só o que quem está logado pode ver). */
  async listForProfiles(profileIds: string[]): Promise<{ success: boolean; data: HourlyRatesByProfile; error?: string }> {
    const ids = Array.from(new Set(profileIds.filter(Boolean)));
    const byProfile: Record<string, HourlyRate[]> = {};
    for (let i = 0; i < ids.length; i += IDS_PER_QUERY) {
      const res = await api.get<HourlyRate[]>('/api/v1/hourly-rates', { profile_ids: ids.slice(i, i + IDS_PER_QUERY).join(',') });
      if (!res.success) {
        console.error('❌ hourlyRateService.listForProfiles:', res.error);
        return { success: false, data: { ...EMPTY_HOURLY_RATES }, error: humanizeDbMessage(res.error) };
      }
      (res.data || []).forEach((raw) => {
        const r = normalizeRow(raw);
        (byProfile[r.profile_id] ||= []).push(r);
      });
    }
    return { success: true, data: { byProfile, available: true } };
  },

  /** Um período novo. Data repetida para a mesma pessoa → code '23505' (a tela oferece trocar o valor daquela data). */
  async add(input: { office_id: string; profile_id: string; valor_hora: number; vale_a_partir_de: string }): Promise<WriteResult> {
    // o escritório vem do token
    const res = await api.post('/api/v1/hourly-rates', { profile_id: input.profile_id, valor_hora: input.valor_hora, vale_a_partir_de: input.vale_a_partir_de });
    return res.success ? { success: true } : translateError(res);
  },

  /** Corrige o valor e/ou a data de um período (por id, no escritório). */
  async update(id: string, _officeId: string, fields: { valor_hora: number; vale_a_partir_de: string }): Promise<WriteResult> {
    const res = await api.patch(`/api/v1/hourly-rates/${id}`, fields);
    return res.success ? { success: true } : translateError(res);
  },

  /** Apaga um período (por id, no escritório). Sem períodos, o valor de hoje da pessoa volta a 0 (o banco cuida). */
  async remove(id: string, _officeId: string): Promise<WriteResult> {
    const res = await api.del(`/api/v1/hourly-rates/${id}`);
    if (res.success) return { success: true };
    if (res.status === 404) return { success: false, code: 'so_gestao', error: 'Nada foi apagado: você não tem permissão para alterar o valor/hora desta pessoa (ou o período já não existe).' };
    return translateError(res);
  },

  /**
   * O dia (no fuso do escritório) do primeiro registro de horas da pessoa — é a data do PRIMEIRO valor dela (ajuste de
   * 10/11/2026: o primeiro valor vale para todas as horas, inclusive as já lançadas); null quando ela não tem registro.
   */
  async firstTimeLogDay(profileId: string): Promise<{ success: boolean; data?: string | null; error?: string }> {
    const res = await api.get<{ day: string | null }>(`/api/v1/hourly-rates/first-day/${profileId}`);
    if (!res.success) return { success: false, error: humanizeDbMessage(res.error) };
    return { success: true, data: res.data?.day ?? null };
  },
};
