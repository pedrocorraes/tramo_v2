import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { PASSWORD_MIN } from "../lib/backend.ts";
import { api, apiAuth } from "../lib/apiClient.ts";
import { useAuth } from "../contexts/AuthContext";
import {
  projectGuestService,
  InviteDetails,
} from "../services/projectGuestService";
import {
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  Loader2,
  Building2,
  Clock,
} from "lucide-react";
import TramoLogo from "../components/ui/TramoLogo.tsx";
import PasswordRules from "../components/auth/PasswordRules.tsx";

// ============================================================================
// InviteLanding — Rota pública /invite/:token
//
// FOCUS BUG FIX strategy:
//   • Only one early-return per non-interactive state (loading, error, already_accepted).
//   • The main interactive card is the SINGLE return path — the password <input>
//     lives in a fixed, always-rendered position in the JSX tree.
//   • Conditional blocks ({condition && <…/>}) control VISIBILITY of siblings
//     but NEVER wrap the <input> itself.
//
// DESIGN: Tramo light system (bg-gray-50, bg-white, border-gray-200, primary-600).
// ============================================================================

// ── Module-level shell — static type guarantees no remount ──────────────────
const PageShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
    <div className="w-full max-w-md">
      <div className="flex flex-col items-center mb-8">
        <TramoLogo iconOnly className="mb-3 h-12 w-12 object-contain" />
        <p className="text-xs text-gray-400 font-bold uppercase tracking-widest">
          Tramo · Portal da Obra
        </p>
      </div>
      {children}
    </div>
  </div>
);

// ============================================================================
// MAIN COMPONENT
// ============================================================================
const InviteLanding: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { refreshAccess, user, login, register, resendConfirmation } = useAuth();
  // Item 271.23 (#8-F): quem já é do escritório (tem perfil) não aceita convite de cliente — o link é do convidado
  const isInternalUser = !!user && !user.is_guest && !!user.office_id;

  const [viewState, setViewState] = useState<
    "loading" | "error" | "already_accepted" | "expired" | "ready"
  >("loading");
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Form state — always declared at top level so the input node is stable
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [claimed, setClaimed] = useState(false);
  // Modo API: cadastrar -> confirmar o e-mail -> entrar -> aceitar. "confirm" = esperando a pessoa abrir o link do e-mail.
  const [mode, setMode] = useState<"register" | "login" | "confirm">("register");
  const [resendInfo, setResendInfo] = useState("");

  // ── Session listener ──────────────────────────────────────────────────────
  useEffect(() => {
    // sessao da API: o e-mail de quem esta logado vem de GET /me (a tela mostra "Logado como" e o botao Aceitar)
    let alive = true;
    const load = async () => {
      if (!apiAuth.hasStoredSession()) {
        if (alive) setCurrentUser(null);
        return;
      }
      const me = await api.get<{ user: { email: string } }>("/api/v1/me");
      if (alive) setCurrentUser(me.success && me.data ? { email: me.data.user.email } : null);
    };
    void load();
    const stop = apiAuth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setCurrentUser(null);
      else if (event === "SIGNED_IN" || event === "USER_UPDATED") void load();
    });
    return () => {
      alive = false;
      stop();
    };
  }, []);

  // ── Invite details ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!token) {
      setViewState("error");
      setErrorMsg("Token de convite inválido.");
      return;
    }
    projectGuestService.getInviteDetails(token).then((res) => {
      if (!res.success || !res.data) {
        setViewState("error");
        setErrorMsg(res.error || "Convite não encontrado ou já utilizado.");
        return;
      }
      if (res.data.status !== "pending") {
        setInvite(res.data);
        setViewState("already_accepted");
        return;
      }
      // Item 256: convite vencido — mostra o estado antes do botão, sem chamar claim_invite
      if (res.data.is_expired) {
        setInvite(res.data);
        setViewState("expired");
        return;
      }
      setInvite(res.data);
      setViewState("ready");
    });
  }, [token]);

  // ── E-256b: após o claim, recarrega o acesso (perfil/convite) e só então vai ao portal ──
  // Antes: navigate("/guest") com o AuthContext ainda em "nenhum acesso" → caía em /login até o F5.
  const finishClaim = async () => {
    setClaimed(true);
    await new Promise((r) => setTimeout(r, 1500));
    await refreshAccess();
    navigate("/guest", { replace: true });
  };

  // ── Claim — logged-in path ────────────────────────────────────────────────
  const handleAcceptLoggedIn = async () => {
    if (!token) return;
    setSubmitting(true);
    setFormError("");
    try {
      const res = await projectGuestService.claimInvite(token);
      if (!res.success)
        throw new Error(res.error || "Erro ao aceitar convite.");
      if (!res.claimed)
        throw new Error("Convite inválido ou já utilizado.");
      await finishClaim();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Modo API: entrar ou criar a conta com o e-mail do convite. O aceite e um passo a parte (botao "Aceitar Convite"),
  //    porque a conta so entra depois de confirmar o e-mail.
  const handleApiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = invite?.guest_email;
    if (!invite || !email) return;
    if (!password) {
      setFormError("Informe a senha.");
      return;
    }
    if (mode === "register" && password.length < PASSWORD_MIN) {
      setFormError(`A senha deve ter pelo menos ${PASSWORD_MIN} caracteres.`);
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await login(email, password);
        if (!res.success) {
          if (res.code === "AUTH-EMAIL-NOT-CONFIRMED") setMode("confirm");
          else setFormError(res.error || "Não foi possível entrar.");
        }
        // sucesso: o SIGNED_IN carrega a sessao e a tela volta com o botao "Aceitar Convite"
        return;
      }
      const res = await register(invite.guest_name || "", email, password);
      if (!res.success) {
        if (res.code === "AUTH-EMAIL-EXISTS") {
          setMode("login");
          setFormError("Este e-mail já tem conta. Entre com a sua senha para aceitar o convite.");
        } else {
          setFormError(res.error || "Não foi possível criar a conta.");
        }
        return;
      }
      setMode("confirm");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!invite?.guest_email) return;
    const res = await resendConfirmation(invite.guest_email);
    setResendInfo(res.success ? "Enviamos um novo link. Confira também a caixa de spam." : res.error || "Não foi possível reenviar agora.");
  };

  // ── EARLY RETURNS for non-interactive states ──────────────────────────────

  if (viewState === "loading") {
    return (
      <PageShell>
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <Loader2 size={28} className="animate-spin" />
          <p className="text-sm">Verificando convite...</p>
        </div>
      </PageShell>
    );
  }

  if (viewState === "error") {
    return (
      <PageShell>
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-full bg-red-50 border border-red-100 flex items-center justify-center mb-4">
            <AlertCircle size={26} className="text-red-500" />
          </div>
          <h1 className="text-lg font-bold text-gray-800 mb-2">
            Convite Inválido
          </h1>
          <p className="text-sm text-gray-500 leading-relaxed">{errorMsg}</p>
        </div>
      </PageShell>
    );
  }

  if (viewState === "already_accepted") {
    return (
      <PageShell>
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mb-4">
            <CheckCircle size={26} className="text-emerald-600" />
          </div>
          <h1 className="text-lg font-bold text-gray-800 mb-2">
            Convite já aceito
          </h1>
          <p className="text-sm text-gray-500">
            Este convite já foi utilizado. Você já possui acesso ao Portal da
            Obra.
          </p>
          <button
            onClick={() => navigate("/")}
            className="mt-6 w-full py-2.5 bg-primary-600 text-white rounded-xl font-semibold text-sm hover:bg-primary-700 transition-colors shadow-sm"
          >
            Acessar agora
          </button>
        </div>
      </PageShell>
    );
  }

  if (viewState === "expired") {
    const vencidoEm = invite?.expires_at
      ? new Date(invite.expires_at).toLocaleDateString("pt-BR")
      : "";
    return (
      <PageShell>
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center mb-4">
            <Clock size={26} className="text-amber-500" />
          </div>
          <h1 className="text-lg font-bold text-gray-800 mb-2">
            Convite expirado
          </h1>
          <p className="text-sm text-gray-500 leading-relaxed">
            Este convite para{" "}
            <span className="font-semibold text-gray-700">
              {invite?.project_name || "o projeto"}
            </span>
            {vencidoEm ? ` venceu em ${vencidoEm}` : " venceu"}. Peça um novo
            convite ao escritório.
          </p>
        </div>
      </PageShell>
    );
  }

  // ── MAIN card — viewState === 'ready' ─────────────────────────────────────
  // The password <input> is a STABLE node in this single return path.
  // No conditional wrappers around it — only sibling blocks are conditional.
  return (
    <PageShell>
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
        {/* Card header */}
        <div className="bg-gray-50 border-b border-gray-100 px-8 py-7 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-primary-50 border border-primary-100 flex items-center justify-center mb-4">
            <Building2 size={26} className="text-primary-600" />
          </div>
          <p className="text-xs font-bold text-primary-600 uppercase tracking-widest mb-1">
            Portal da Obra
          </p>
          <h1 className="text-xl font-bold text-gray-800 mb-1">
            Você foi convidado!
          </h1>
          <p className="text-sm text-gray-400">Para acompanhar a obra:</p>
          <p className="text-base font-bold text-gray-700 mt-1">
            {invite?.project_name || "Projeto"}
          </p>
        </div>

        {/* Card body */}
        <div className="px-8 py-7 flex flex-col gap-4">
          {/* ── Success state (shown after any successful claim) */}
          {claimed && (
            <div className="flex flex-col items-center gap-3 text-center py-2">
              <CheckCircle size={36} className="text-emerald-600" />
              <p className="text-sm font-semibold text-gray-800">
                Acesso ativado com sucesso!
              </p>
              <p className="text-xs text-gray-400">Redirecionando...</p>
            </div>
          )}

          {/* Item 271.23 (#8-F): membro do escritório logado — aviso em vez de "Aceitar" (o banco também recusa e-mail diferente, Item 256) */}
          {!claimed && currentUser && isInternalUser && (
            <div className="flex items-start gap-2 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
              <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
              <span>
                Este link é para o <strong>cliente convidado</strong>. Você está logado como membro do escritório
                ({currentUser.email}). Para aceitar o convite, saia e entre com a conta do convidado — ou envie o link ao cliente.
              </span>
            </div>
          )}
          {/* ── Logged-in one-click accept */}
          {!claimed && currentUser && !isInternalUser && (
            <div className="flex flex-col gap-4">
              <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3">
                <p className="text-xs text-gray-400 mb-0.5">Logado como</p>
                <p className="text-sm font-semibold text-gray-800 truncate">
                  {currentUser.email}
                </p>
              </div>
              {formError && (
                <div className="flex items-start gap-2 px-3 py-2.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                  <AlertCircle size={15} className="mt-0.5 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              <button
                onClick={handleAcceptLoggedIn}
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-3 bg-primary-600 text-white rounded-xl font-bold text-sm hover:bg-primary-700 disabled:opacity-50 transition-all shadow-sm"
              >
                {submitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <CheckCircle size={16} />
                )}
                {submitting ? "Ativando acesso..." : "Aceitar Convite"}
              </button>
            </div>
          )}

          {/* ── New visitor form
                         The <input> is rendered as a SIBLING of the logged-in block,
                         not wrapped in a conditional that changes on every keystroke.
                         It is hidden via CSS (pointer-events-none + invisible) when not needed,
                         which keeps the DOM node stable and focus uninterrupted.         */}
          {/* Modo API: depois do cadastro a conta so entra apos confirmar o e-mail */}
          {!claimed && !currentUser && mode === "confirm" && (
            <div className="flex flex-col gap-4 text-center">
              <CheckCircle size={36} className="mx-auto text-emerald-600" />
              <p className="text-sm font-semibold text-gray-800">Confirme o seu e-mail</p>
              <p className="text-sm text-gray-500">
                Enviamos um link para <strong>{invite?.guest_email}</strong>. Abra-o para ativar a conta e <strong>volte a este link do convite</strong> para entrar e aceitar.
              </p>
              {resendInfo ? (
                <p className="text-xs text-emerald-700">{resendInfo}</p>
              ) : (
                <button type="button" onClick={handleResendConfirmation} className="text-xs text-primary-600 underline">
                  Não recebi o e-mail — reenviar
                </button>
              )}
              <button type="button" onClick={() => setMode("login")} className="text-xs text-gray-500 underline">
                Já confirmei — entrar agora
              </button>
            </div>
          )}
          {!claimed && !currentUser && !(mode === "confirm") && (
            <form
              onSubmit={handleApiSubmit}
              className="flex flex-col gap-4"
            >
              <p className="text-sm text-gray-500">
                {mode === "login"
                  ? "Entre com a senha da sua conta para aceitar o convite:"
                  : "Para acessar o portal, crie uma senha para sua conta:"}
              </p>

              {/* E-mail (read-only display) */}
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1.5">
                  E-mail
                </label>
                <div className="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-500 font-mono truncate">
                  {invite?.guest_email}
                </div>
              </div>

              {/* Password — static position, never unmounted */}
              <div>
                <label
                  htmlFor="invite-pwd"
                  className="block text-xs font-semibold text-gray-500 mb-1.5"
                >
                  Crie uma Senha
                </label>
                <div className="relative">
                  <input
                    id="invite-pwd"
                    type={showPwd ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setFormError("");
                    }}
                    placeholder={`Mínimo ${PASSWORD_MIN} caracteres`}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    className="w-full px-3.5 py-2.5 pr-10 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 outline-none focus:border-primary-500 hover:border-gray-300 transition-colors"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {mode === "register" && <PasswordRules password={password} />}
              </div>

              {formError && (
                <div className="flex items-start gap-2 px-3 py-2.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                  <AlertCircle size={15} className="mt-0.5 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-3 bg-primary-600 text-white rounded-xl font-bold text-sm hover:bg-primary-700 disabled:opacity-50 transition-all shadow-sm"
              >
                {submitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <CheckCircle size={16} />
                )}
                {mode === "login"
                  ? submitting ? "Entrando..." : "Entrar"
                  : submitting ? "Criando conta..." : "Criar conta"}
              </button>
              {<button
                  type="button"
                  onClick={() => { setMode(mode === "login" ? "register" : "login"); setFormError(""); }}
                  className="text-xs text-gray-500 underline"
                >
                  {mode === "login" ? "Ainda não tenho conta" : "Já tenho conta — entrar"}
                </button>}
            </form>
          )}
        </div>
      </div>
    </PageShell>
  );
};

export default InviteLanding;
