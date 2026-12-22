import { api } from '../lib/apiClient.ts';
import { roleLabel, rolePlural, type RoleLabelOverrides } from '../utils/roleLabels.ts';

// Item 274.21: nomes dos papéis escolhidos pelo escritório — coluna offices.role_labels (jsonb; Bloco 274-C, ainda não
// aplicado). Enquanto a coluna não existe, a leitura devolve available=false e a tela usa os padrões em português (o
// botão de editar nem aparece). Gravar é owner/admin (policy offices_update_owner_admin, Item 248).

const noPermission = () => `Só ${roleLabel('owner').toLowerCase()} e ${rolePlural('admin').toLowerCase()} alteram os nomes dos papéis.`;

export const officeRoleLabelsService = {
  async get(_officeId: string): Promise<{ success: boolean; available: boolean; data: RoleLabelOverrides | null; error?: string }> {
    // a coluna existe no banco da API (nao ha o caso "available=false")
    const res = await api.get<{ role_labels?: RoleLabelOverrides | null }>('/api/v1/office');
    if (!res.success) return { success: false, available: false, data: null, error: res.error || 'Erro ao ler os nomes dos papéis.' };
    return { success: true, available: true, data: res.data?.role_labels ?? null };
  },

  async save(_officeId: string, labels: RoleLabelOverrides | null): Promise<{ success: boolean; error?: string }> {
    const res = await api.patch('/api/v1/office', { role_labels: labels });
    if (res.success) return { success: true };
    return { success: false, error: res.status === 403 ? noPermission() : (res.error || 'Erro ao salvar os nomes dos papéis.') };
  },
};
