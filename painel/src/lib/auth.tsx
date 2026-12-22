import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { login as apiLogin, logout as apiLogout, setSessionLostHandler, setToken, type LoginResult } from './api';

export interface Usuario {
  id: number;
  username: string;
  nome: string;
  /** Entrou com senha temporária: até trocar, o painel só mostra a troca de senha. */
  trocarSenha: boolean;
}

interface Sessao {
  usuario: Usuario | null;
  /** true quando a sessão acabou por tempo/queda (e não porque a pessoa clicou em Sair). */
  expirou: boolean;
  entrar: (usuario: string, senha: string) => Promise<LoginResult>;
  sair: () => Promise<void>;
  /** A pessoa trocou a senha: libera o painel. */
  senhaTrocada: () => void;
}

const Contexto = createContext<Sessao | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [expirou, setExpirou] = useState(false);

  // a API avisou que a sessão acabou: limpa tudo; o RequireAuth leva para a tela de entrada
  useEffect(() => {
    setSessionLostHandler(() => {
      setToken(null);
      setUsuario(null);
      setExpirou(true);
    });
    return () => setSessionLostHandler(null);
  }, []);

  const entrar = useCallback(async (user: string, senha: string) => {
    const r = await apiLogin(user.trim(), senha);
    setToken(r.token);
    setExpirou(false);
    setUsuario({ id: r.user.id, username: r.user.username, nome: r.user.display_name || r.user.username, trocarSenha: r.user.must_change_password === true });
    return r;
  }, []);

  const sair = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // se o servidor não respondeu, sai do mesmo jeito: o token só existia aqui
    }
    setToken(null);
    setUsuario(null);
    setExpirou(false);
  }, []);

  const senhaTrocada = useCallback(() => setUsuario((u) => (u ? { ...u, trocarSenha: false } : u)), []);

  const valor = useMemo(() => ({ usuario, expirou, entrar, sair, senhaTrocada }), [usuario, expirou, entrar, sair, senhaTrocada]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): Sessao {
  const c = useContext(Contexto);
  if (!c) throw new Error('useAuth fora do AuthProvider');
  return c;
}
