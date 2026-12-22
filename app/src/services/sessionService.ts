import { currentUser } from '../lib/currentUser.ts';
import { teamService } from './teamService.ts';

export const sessionService = {
    /** O id de quem esta logado, ou null. */
    async getUserId(): Promise<string | null> {
        return currentUser.get()?.id ?? null;
    },

    /** O escritorio de quem esta logado, ou null se a pessoa nao tem escritorio. */
    async getOfficeId(userId?: string): Promise<string | null> {
        const me = currentUser.get();
        if (!me || (userId && userId !== me.id)) return null;
        return me.officeId ?? null;
    },

    /** O papel de quem esta logado (owner, admin, manager, team, member, client), ou null. */
    async getRole(): Promise<string | null> {
        return currentUser.get()?.role ?? null;
    },

    /** A foto de perfil de quem esta logado (o cabecalho), ou null. */
    async getMyAvatarUrl(): Promise<string | null> {
        const id = await this.getUserId();
        if (!id) return null;
        const res = await teamService.getCurrentUserProfile();
        return res.success ? res.data?.avatar_url ?? null : null;
    },
};
