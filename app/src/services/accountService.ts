import { PASSWORD_MIN } from '../lib/backend.ts';
import { api, apiAuth, ApiSession } from '../lib/apiClient.ts';

type Result<T = undefined> = { success: boolean; data?: T; error?: string };

export const accountService = {
    /** Troca a senha. Na API pede a senha atual e devolve uma sessao nova (as outras sessoes caem). */
    async changePassword(currentPassword: string, newPassword: string): Promise<Result> {
        if (!currentPassword) return { success: false, error: 'Informe a senha atual para trocar a senha.' };
        if (newPassword.length < PASSWORD_MIN) return { success: false, error: `A nova senha deve ter pelo menos ${PASSWORD_MIN} caracteres.` };
        const changed = await api.put<ApiSession>('/api/v1/me/password', { current_password: currentPassword, new_password: newPassword });
        if (!changed.success || !changed.data) {
            return { success: false, error: changed.code === 'AUTH-WRONG-PASSWORD' ? 'A senha atual está incorreta.' : (changed.error || 'Não foi possível trocar a senha.') };
        }
        apiAuth.replaceSession(changed.data);
        return { success: true };
    },

    /** Envia a foto de perfil (JPEG recortado) e devolve o endereco publico. Quem chama grava o endereco no perfil. */
    async uploadAvatar(blob: Blob, _userId: string): Promise<Result<{ url: string }>> {
        const res = await api.upload<{ url: string }>('/api/v1/files/avatars', blob, { name: 'avatar.jpg' });
        return res.success && res.data?.url ? { success: true, data: { url: res.data.url } } : { success: false, error: res.error || 'Falha no upload.' };
    },
};
