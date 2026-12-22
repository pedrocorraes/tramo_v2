import { useCallback, useEffect, useState } from 'react';
import { teamService, RoleChangeRecord } from '../services/teamService.ts';
import { adminKeyService } from '../services/adminKeyService.ts';
import { roleLabel } from '../utils/roleLabels.ts';

// Item 241 — troca de papel de UMA pessoa (a do modal da Equipe): carrega o rastro e executa a troca.
// Item 4 (09/12/2026, Bloco 54): a escolha "socio" — o papel vira Administrador (se ainda não é) e o Titular liga a chave;
// "admin" a partir de um Sócio só desliga a chave (o papel fica); o resto, a troca de papel de sempre (a chave desliga sozinha
// no banco quando a pessoa sai de Administrador). onChanged recebe o papel novo e se a pessoa ficou Sócia.
interface SocioOpcoes { officeId?: string | null; memberRole?: string | null; memberIsSocio?: boolean }

export const useMemberRoleChange = (memberId: string | null, onChanged: (newRole: string, socio: boolean) => void, socio: SocioOpcoes = {}) => {
  const [history, setHistory] = useState<RoleChangeRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!memberId) {
      setHistory([]);
      return;
    }
    const result = await teamService.getRoleChanges(memberId);
    setHistory(result.success && result.data ? result.data : []);
  }, [memberId]);

  useEffect(() => {
    setError(null);
    loadHistory();
  }, [loadHistory]);

  const { officeId = null, memberRole = null, memberIsSocio = false } = socio;
  const changeRole = useCallback(async (newRole: string): Promise<boolean> => {
    if (!memberId) return false;
    setBusy(true);
    setError(null);
    try {
      if (newRole === 'socio' || (newRole === 'admin' && memberIsSocio)) {
        if (!officeId) { setError('Esta pessoa não está vinculada a um escritório.'); return false; }
        if (newRole === 'socio' && memberRole !== 'admin') {
          const r = await teamService.changeMemberRole(memberId, 'admin');
          if (!r.success) { setError(r.error || 'Não foi possível alterar o papel.'); return false; }
        }
        const k = await adminKeyService.setKey(memberId, officeId, newRole === 'socio');
        if (!k.success) {
          if (newRole === 'socio' && memberRole !== 'admin') {
            onChanged('admin', false);
            await loadHistory();
            setError(`O papel passou a ${roleLabel('admin')}, mas a escolha Sócio não foi gravada: ${k.error || 'tente de novo.'}`);
          } else {
            setError(k.error || 'Não foi possível gravar a escolha.');
          }
          return false;
        }
        onChanged('admin', newRole === 'socio');
        await loadHistory();
        return true;
      }
      const result = await teamService.changeMemberRole(memberId, newRole);
      if (!result.success) {
        setError(result.error || 'Não foi possível alterar o papel.');
        return false;
      }
      onChanged(newRole, false);
      await loadHistory();
      return true;
    } finally {
      setBusy(false);
    }
  }, [memberId, onChanged, loadHistory, officeId, memberRole, memberIsSocio]);

  const clearError = useCallback(() => setError(null), []);

  return { history, busy, error, changeRole, clearError };
};
