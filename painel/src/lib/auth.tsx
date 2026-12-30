import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { login as apiLogin, loginCode, logout as apiLogout, setSessionLostHandler, setToken, setTwoFactorRequiredHandler, type LoginResult } from './api';

export interface Usuario {
  id: number;
  username: string;
  nome: string;
  /** Entrou com senha temporária: até trocar, o painel só mostra a troca de senha. */
  trocarSenha: boolean;
  /** O painel exige a confirmação em duas etapas e a pessoa ainda não ligou: até ligar, só essa tela. */
  ligarDuasEtapas: boolean;
}

interface Sessao {
  usuario: Usuario | null;
  /** true quando a sessão acabou por tempo/queda (e não porque a pessoa clicou em Sair). */
  expirou: boolean;
  /** Senha certa: entra ou, para quem usa a confirmação em duas etapas, devolve o bilhete para `entrarComCodigo`. */
  entrar: (usuario: string, senha: string) => Promise<string | null>;
  entrarComCodigo: (bilhete: string, codigo: string) => Promise<void>;
  sair: () => Promise<void>;
  /** A pessoa trocou a senha: libera o painel. */
  senhaTrocada: () => void;
  duasEtapasLigada: () => void;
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
    setTwoFactorRequiredHandler(() => setUsuario((u) => (u && !u.ligarDuasEtapas ? { ...u, ligarDuasEtapas: true } : u)));
    return () => {
      setSessionLostHandler(null);
      setTwoFactorRequiredHandler(null);
    };
  }, []);

  const abrir = useCallback((r: LoginResult) => {
    setToken(r.token);
    setExpirou(false);
    setUsuario({
      id: r.user.id,
      username: r.user.username,
      nome: r.user.display_name || r.user.username,
      trocarSenha: r.user.must_change_password === true,
      ligarDuasEtapas: r.user.must_setup_two_factor === true,
    });
  }, []);

  const entrar = useCallback(
    async (user: string, senha: string) => {
      const r = await apiLogin(user.trim(), senha);
      if ('ticket' in r) return r.ticket;
      abrir(r);
      return null;
    },
    [abrir],
  );

  const entrarComCodigo = useCallback(async (bilhete: string, codigo: string) => abrir(await loginCode(bilhete, codigo)), [abrir]);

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
  const duasEtapasLigada = useCallback(() => setUsuario((u) => (u ? { ...u, ligarDuasEtapas: false } : u)), []);

  const valor = useMemo(
    () => ({ usuario, expirou, entrar, entrarComCodigo, sair, senhaTrocada, duasEtapasLigada }),
    [usuario, expirou, entrar, entrarComCodigo, sair, senhaTrocada, duasEtapasLigada],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): Sessao {
  const c = useContext(Contexto);
  if (!c) throw new Error('useAuth fora do AuthProvider');
  return c;
}
