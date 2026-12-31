import { useCallback, useEffect, useRef, useState } from 'react';
import { atualizarUso } from './api';

const IDADE_MAXIMA_MS = 60_000;

/**
 * Busca os dados na API do app ao abrir a tela, se os guardados já passaram de um minuto (sozinho, o servidor só busca de
 * hora em hora: um escritório recém-criado demoraria a aparecer). A tela mostra os guardados enquanto isso.
 * `atualizar` é o botão: esse mostra o erro; na busca automática o erro já vem em `settings.sync_error`.
 */
export function useUsoAtual(settings: { synced_at: string | null } | undefined, recarregar: () => void) {
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const conferido = useRef(false);

  const buscar = useCallback(
    async (mostrarErro: boolean) => {
      setAtualizando(true);
      setErro(null);
      try {
        await atualizarUso();
      } catch (e) {
        if (mostrarErro) setErro(e instanceof Error ? e.message : 'Não foi possível atualizar.');
      }
      recarregar();
      setAtualizando(false);
    },
    [recarregar],
  );

  useEffect(() => {
    if (!settings || conferido.current) return;
    conferido.current = true;
    if (!settings.synced_at || Date.now() - Date.parse(settings.synced_at) > IDADE_MAXIMA_MS) void buscar(false);
  }, [settings, buscar]);

  return { atualizando, erro, atualizar: () => void buscar(true) };
}
