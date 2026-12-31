import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useRef,
} from "react";
import { showTimerNotice } from "../utils/dayStateEvents.ts";
import { roleLabel } from "../utils/roleChange.ts";
import { SOCIO_LABEL } from "../utils/roleLabels.ts";
import { socioService } from "../services/socioService.ts";
import { api, apiAuth, type ApiResult } from "../lib/apiClient.ts";
import { currentUser } from "../lib/currentUser.ts";
import { lockoutMessage } from "../lib/lockoutMessage.ts";
import { clearAllDrafts, purgeDrafts } from "../utils/drafts.ts";

const noop = () => {};

// ============================================================================
// TYPES
// ============================================================================

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  office_id?: string;
  is_guest?: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  /** `code` e o da API (ex.: AUTH-EMAIL-NOT-CONFIRMED: a tela oferece reenviar o e-mail de confirmacao). */
  login: (
    email: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string; code?: string }>;
  register: (
    name: string,
    email: string,
    password: string,
    /** as caixinhas do cadastro (e-mails sobre o uso e novidades); fica de fora quando a tela não pergunta (convite) */
    consent?: { contact: boolean; news: boolean },
    /** nome do escritório informado no cadastro (opcional) */
    officeName?: string,
  ) => Promise<{ success: boolean; error?: string; info?: string; code?: string }>;
  logout: () => Promise<void>;
  resetPassword: (
    email: string,
  ) => Promise<{ success: boolean; error?: string }>;
  /** Reenvia o link de confirmacao do e-mail (a API responde sempre igual, exista a conta ou nao). */
  resendConfirmation: (
    email: string,
  ) => Promise<{ success: boolean; error?: string }>;
  isLoading: boolean;
  /** E-256b: reconsulta perfil/convite da sessão atual (ex.: logo após claim_invite) sem derrubar a tela. */
  refreshAccess: () => Promise<void>;
  /**
   * Item 284 (correção 2): há sessão guardada, mas o servidor não respondeu ao abrir o Tramo — a pessoa NÃO saiu do
   * sistema; o App mostra "Sem conexão com o servidor" no lugar da tela de login.
   */
  connectionLost: boolean;
  /** Item 284 (correção 2): tenta de novo ler quem é a pessoa (o "Tentar de novo" do aviso). */
  retryConnection: () => Promise<void>;
  /**
   * Item 289 (v1): o link de "Esqueci a senha" abria uma sessão de recuperação do Supabase. No v2 o link leva o token à
   * página /reset-password, fora da sessão: fica sempre false.
   */
  passwordRecovery: boolean;
  endPasswordRecovery: () => void;
  /**
   * Item 299 (D4, v1): aviso da tela de entrada para quem foi arquivado. No v2 a API recusa o arquivado no servidor (na
   * entrada, com a mesma resposta de senha errada, para não revelar quem tem conta): fica sempre null.
   */
  accessNotice: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined)
    throw new Error("useAuth must be used within an AuthProvider");
  return context;
};

// ============================================================================
// A pessoa logada vem de GET /me (e, sem escritorio, de GET /guest/me)
// ============================================================================

interface ApiMe {
  user: {
    id: string;
    email: string;
    full_name: string | null;
    role: string | null;
    office_id: string | null;
    avatar_url: string | null;
    is_active: boolean | null;
  };
}

/** Item 284 (correção 2b): a leitura não chegou ao servidor (status 0) ou o servidor está fora (5xx). A recusa (401/403) não é. */
class ConnectionFailure extends Error {}

async function fetchApiUser(): Promise<AuthUser | null> {
  const me = await api.get<ApiMe>("/api/v1/me");
  if (!me.success && (me.status === 0 || me.status >= 500)) throw new ConnectionFailure(me.error || "Sem conexão com o servidor.");
  if (!me.success || !me.data?.user) return null;
  const u = me.data.user;
  const fallbackName = u.email?.split("@")[0];
  // 1. Equipe interna
  if (u.office_id) {
    return {
      id: u.id,
      name: u.full_name || fallbackName || "Usuário",
      email: u.email || "",
      role: u.role || "member",
      office_id: u.office_id,
      is_guest: false,
    };
  }
  // 2. Convidado do portal (sem perfil de equipe)
  const guest = await api.get<{ name?: string } | null>("/api/v1/guest/me");
  if (guest.success && guest.data) {
    return {
      id: u.id,
      name: guest.data.name || fallbackName || "Convidado",
      email: u.email || "",
      role: "guest",
      is_guest: true,
    };
  }
  // 3. Sem acesso
  return null;
}

function publishCurrentUser(user: AuthUser | null) {
  currentUser.set(
    user
      ? {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          officeId: user.office_id ?? null,
          isGuest: !!user.is_guest,
        }
      : null,
  );
}

/** Mensagem para a pessoa a partir do `code` da API (o texto do servidor serve quando nao ha mensagem propria). */
function apiErrorMessage(res: ApiResult, onRegister = false): string {
  switch (res.code) {
    case "AUTH-003":
      return "Email ou senha incorretos";
    case "AUTH-EMAIL-NOT-CONFIRMED":
      return "Email não confirmado. Verifique sua caixa de entrada.";
    case "AUTH-EMAIL-EXISTS":
      return "Este email já está cadastrado";
    // Conta trancada por excesso de tentativas: qual bloqueio é e quando a conta será liberada, no fuso do aparelho
    // (sem o data da API, o texto do servidor, que vem no fuso configurado lá)
    case "AUTH-004":
      return lockoutMessage(res.data) || res.error || "Muitas tentativas — aguarde alguns minutos e tente de novo.";
    // Limite por endereço de rede: o texto da API diz em quantos segundos tentar de novo
    case "RATE-LIMIT":
      return res.error || "Muitas tentativas — aguarde alguns minutos e tente de novo.";
    // Item 271.10 (BUG-22): os demais textos que o mapa do Supabase traduzia, agora pelos códigos da API
    case "AUTH-008":
      return "Muitas tentativas — aguarde alguns minutos e tente de novo.";
    case "INTERNAL":
      if (!onRegister) return res.error || "Erro inesperado. Tente de novo.";
      return "Não foi possível criar a conta — avise o escritório.";
    case "VAL-001":
      return res.error || "A senha precisa ter pelo menos 8 caracteres.";
    case "VAL-002":
      return res.error || "Informe uma senha válida.";
    default:
      return res.error || "Erro inesperado. Tente de novo.";
  }
}

// ============================================================================
// PROVIDER
// ============================================================================

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [connectionLost, setConnectionLost] = useState(false);
  const lastUserId = useRef<string | null>(null);
  // E-256b: o carregamento da pessoa vive dentro do useEffect de montagem; a ref deixa refreshAccess() reutiliza-lo.
  const loadApiUserRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadApiUser = async () => {
      try {
        const next = await fetchApiUser();
        if (mounted) {
          setUser(next);
          setConnectionLost(false);
        }
        publishCurrentUser(next);
        // Item 299 (v1): os rascunhos de outra pessoa neste aparelho saem
        if (next) purgeDrafts(next.id);
      } catch (err) {
        console.error("[Auth] Erro crítico no loadApiUser:", err);
        if (mounted) {
          setUser(null);
          // a sessão continua guardada: o App mostra "Sem conexão com o servidor" em vez da tela de login
          setConnectionLost(err instanceof ConnectionFailure);
        }
        publishCurrentUser(null);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    loadApiUserRef.current = loadApiUser;

    // Boot: ha sessao guardada que serve (ou que se renova)? Entao carrega a pessoa.
    (async () => {
      const hasSession = await apiAuth.restore();
      if (!mounted) return;
      if (hasSession) {
        await loadApiUser();
      } else {
        setUser(null);
        publishCurrentUser(null);
        setIsLoading(false);
      }
    })();

    const stop = apiAuth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        lastUserId.current = null;
        publishCurrentUser(null);
        if (mounted) {
          setUser(null);
          setIsLoading(false);
        }
      } else if (event === "SIGNED_IN") {
        if (mounted) setIsLoading(true);
        void loadApiUser();
      } else if (event === "USER_UPDATED") {
        void loadApiUser();
      }
      // TOKEN_REFRESHED (a cada ~15 min): nada a recarregar — o papel e relido ao voltar o foco para a aba (abaixo).
    });

    return () => {
      mounted = false;
      stop();
    };
  }, []);

  // Item 241 — o papel do banco SEMPRE prevalece: o papel só era relido no login e a cada renovação do token (~1 h). Quem
  // teve o papel alterado por outra pessoa agora o vê ao voltar o foco para a aba (no máx. 1 consulta a cada 30 s).
  // Só atualiza papel/escritório — nunca derruba a sessão nem mexe em isLoading (o login segue o fluxo de sempre).
  useEffect(() => {
    if (!user || user.is_guest) return;
    const userId = user.id;
    const currentRole = user.role;
    let lastRun = Date.now();

    const refreshRole = async () => {
      if (document.visibilityState !== "visible" || Date.now() - lastRun < 30_000) return;
      lastRun = Date.now();
      try {
        let profile: { office_id: string | null; role: string | null } | null = null;
        const me = await api.get<ApiMe>("/api/v1/me");
        profile = me.success && me.data?.user ? me.data.user : null;
        if (!profile?.office_id) return;
        const role = profile.role || "member";
        if (role === currentRole) return;
        const officeId = profile.office_id;
        setUser((prev) =>
          prev && prev.id === userId && !prev.is_guest ? { ...prev, role, office_id: officeId } : prev,
        );
        const snapshot = currentUser.get();
        if (snapshot) currentUser.set({ ...snapshot, role, officeId });
        // Item 4: o Administrador com a chave do Titular é Sócio (a mesma regra do cartão Sócios)
        let papel = roleLabel(role);
        if (role === "admin") {
          const socios = await socioService.listSocios();
          if (socios.success && socios.data.ids.includes(userId)) papel = SOCIO_LABEL.singular;
        }
        showTimerNotice(`Seu papel agora é ${papel}.`, { durationMs: 8000 });
      } catch (err) {
        console.error("[Auth] Erro ao reler o papel:", err);
      }
    };

    window.addEventListener("focus", refreshRole);
    document.addEventListener("visibilitychange", refreshRole);
    return () => {
      window.removeEventListener("focus", refreshRole);
      document.removeEventListener("visibilitychange", refreshRole);
    };
  }, [user]);

  // E-256b: o portal só reconhece o convidado depois do claim_invite, mas o SIGNED_IN do login/cadastro
  // já tinha consultado o acesso antes (e concluído "nenhum acesso"). Reconsulta a sessão atual e
  // atualiza `user` sem mexer em isLoading — a página que chamou continua montada.
  const refreshAccess = async () => {
    await loadApiUserRef.current?.();
    return;
  };

  // Item 284 (correção 2): o "Tentar de novo" do aviso de conexão
  const retryConnection = async () => {
    setIsLoading(true);
    await loadApiUserRef.current?.();
  };

  // ── Auth actions ───────────────────────────────────────────────────────────

  const login = async (
    email: string,
    password: string,
  ): Promise<{ success: boolean; error?: string; code?: string }> => {
    // Sem isLoading global aqui: ele trocaria a tela de login pelo "Carregando" e, no erro, a tela remontava zerada e a mensagem
    // se perdia (o mesmo defeito do cadastro, Item 271.10). O SIGNED_IN do apiClient liga o isLoading quando a sessao chega.
    const res = await apiAuth.login(email, password);
    if (!res.success) return { success: false, error: apiErrorMessage(res), code: res.code };
    return { success: true };
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    consent?: { contact: boolean; news: boolean },
    officeName?: string,
  ): Promise<{ success: boolean; error?: string; info?: string; code?: string }> => {
    const res = await apiAuth.register(name, email, password, consent, officeName);
    if (!res.success) return { success: false, error: apiErrorMessage(res, true), code: res.code };
    if (res.data?.email_confirmation_required) {
      // a conta existe, mas so entra depois de abrir o link que a API mandou por e-mail
      return { success: true, info: "Conta criada. Enviamos um link para confirmar o seu e-mail — abra-o para poder entrar." };
    }
    return { success: true };
  };

  const logout = async () => {
    clearAllDrafts(); // Item 299 (v1): os rascunhos não ficam no aparelho depois de sair
    await apiAuth.logout();
    publishCurrentUser(null);
    setUser(null);
    setConnectionLost(false);
    setIsLoading(false);
  };

  const resetPassword = async (
    email: string,
  ): Promise<{ success: boolean; error?: string }> => {
    // a API responde 200 sempre igual (nao revela se a conta existe); o link volta para /reset-password?token=...
    const res = await api.publicPost("/api/v1/auth/forgot-password", { email });
    return res.success ? { success: true } : { success: false, error: apiErrorMessage(res) };
  };

  const resendConfirmation = async (
    email: string,
  ): Promise<{ success: boolean; error?: string }> => {
    const res = await api.publicPost("/api/v1/auth/resend-confirmation", { email });
    return res.success ? { success: true } : { success: false, error: apiErrorMessage(res) };
  };

  // ── Loading screen ─────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mb-4" />
          <p className="text-gray-600">Carregando autenticação...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        logout,
        resetPassword,
        resendConfirmation,
        isLoading,
        refreshAccess,
        connectionLost,
        retryConnection,
        passwordRecovery: false,
        endPasswordRecovery: noop,
        accessNotice: null,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// ============================================================================
// HELPERS
// ============================================================================

