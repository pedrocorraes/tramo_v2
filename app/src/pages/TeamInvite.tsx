import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { User, Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle, Loader2, Building2 } from "lucide-react";
import { PASSWORD_MIN } from "../lib/backend.ts";
import { api, apiAuth } from "../lib/apiClient.ts";
import TramoLogo from "../components/ui/TramoLogo.tsx";
import PasswordRules from "../components/auth/PasswordRules.tsx";

// ============================================================================
// TeamInvite — rota pública /team-invite?token=...
//
// O botão "Aceitar convite" do e-mail de convite de equipe cai aqui. O e-mail é o do convite e não pode ser trocado
// (campo só de leitura). Quem abre o link provou a caixa de e-mail: confirmar o convite cria a conta já confirmada e
// entra no app, sem o passo "confirme o seu e-mail".
// ============================================================================

interface Invitation {
  email: string;
  full_name: string;
  office_name: string;
  role_label: string;
}

const TeamInvite: React.FC = () => {
  const navigate = useNavigate();
  const token = new URLSearchParams(window.location.search).get("token") || "";
  const [state, setState] = useState<"loading" | "ready" | "invalid">(token ? "loading" : "invalid");
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [invalidMsg, setInvalidMsg] = useState("Link de convite incompleto. Abra o link do e-mail de novo.");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    api.publicGet<Invitation>("/api/v1/auth/team-invitation", { token }).then((res) => {
      if (!alive) return;
      if (res.success && res.data) {
        setInvite(res.data);
        setName(res.data.full_name || "");
        setState("ready");
      } else {
        setInvalidMsg(res.error || "Este convite não vale mais. Peça um novo convite ao escritório.");
        setState("invalid");
      }
    });
    return () => {
      alive = false;
    };
  }, [token]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = "Nome deve ter pelo menos 2 caracteres";
    if (password.length < PASSWORD_MIN) next.password = `Senha deve ter pelo menos ${PASSWORD_MIN} caracteres`;
    if (password !== confirmPassword) next.confirmPassword = "Senhas não coincidem";
    if (!acceptTerms) next.terms = "Você deve aceitar os termos de uso";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setFormError("");
    const res = await apiAuth.acceptTeamInvite(token, name.trim(), password);
    if (res.success) {
      // a sessão já chegou (SIGNED_IN): o app carrega a pessoa e abre o painel
      navigate("/dashboard", { replace: true });
      return;
    }
    setSubmitting(false);
    if (res.code === "AUTH-INVITE-INVALID") {
      setInvalidMsg(res.error || "Este convite não vale mais.");
      setState("invalid");
      return;
    }
    setFormError(res.error || "Não foi possível confirmar o convite agora.");
  };

  const inputClass = (field: string) =>
    `w-full pl-10 pr-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors ${
      errors[field] ? "border-red-500" : "border-gray-300"
    }`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <TramoLogo className="mx-auto mb-6 h-18 w-72 ml-14 object-cover" />
          <p className="text-gray-400">Convite para a equipe</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8">
          {state === "loading" && (
            <div className="flex flex-col items-center gap-3 text-gray-500 py-6">
              <Loader2 size={32} className="animate-spin" />
              <p>Verificando o convite...</p>
            </div>
          )}

          {state === "invalid" && (
            <div className="text-center">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <AlertCircle size={32} className="text-red-600" />
              </div>
              <h1 className="text-xl font-bold text-gray-800 mb-2">Convite indisponível</h1>
              <p className="text-gray-500 mb-6">{invalidMsg}</p>
              <p className="text-sm text-gray-500 mb-4">Se você já aceitou este convite, entre com o seu e-mail e a sua senha.</p>
              <button
                onClick={() => navigate("/login", { replace: true })}
                className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors"
              >
                Ir para o login
              </button>
            </div>
          )}

          {state === "ready" && invite && (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="flex items-start gap-3 p-4 bg-primary-50 border border-primary-100 rounded-lg">
                <Building2 size={22} className="text-primary-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700">
                  Você foi convidado para o escritório <strong>{invite.office_name}</strong> como{" "}
                  <strong>{invite.role_label}</strong>. Confira o seu nome e crie a sua senha para entrar.
                </p>
              </div>

              {formError && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-3">
                  <AlertCircle size={20} className="text-red-600 flex-shrink-0" />
                  <p className="text-red-700 text-sm">{formError}</p>
                </div>
              )}

              <div>
                <label htmlFor="invite-name" className="block text-sm font-medium text-secondary-500 mb-2">
                  Nome Completo
                </label>
                <div className="relative">
                  <User size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    id="invite-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setErrors((prev) => ({ ...prev, name: "" }));
                    }}
                    className={inputClass("name")}
                    placeholder="Seu nome completo"
                    disabled={submitting}
                    autoComplete="name"
                  />
                </div>
                {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
              </div>

              <div>
                <label htmlFor="invite-email" className="block text-sm font-medium text-secondary-500 mb-2">
                  E-mail
                </label>
                <div className="relative">
                  <Mail size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  {/* o e-mail é o do convite: só leitura, com aparência de desabilitado */}
                  <input
                    id="invite-email"
                    type="email"
                    value={invite.email}
                    readOnly
                    disabled
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed"
                  />
                </div>
                <p className="mt-1 text-xs text-gray-400">O e-mail é o do convite e não pode ser alterado.</p>
              </div>

              <div>
                <label htmlFor="invite-password" className="block text-sm font-medium text-secondary-500 mb-2">
                  Crie uma Senha
                </label>
                <div className="relative">
                  <Lock size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    id="invite-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrors((prev) => ({ ...prev, password: "" }));
                    }}
                    className={`${inputClass("password")} pr-12`}
                    placeholder={`Mínimo ${PASSWORD_MIN} caracteres`}
                    disabled={submitting}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
                <PasswordRules password={password} />
                {errors.password && <p className="mt-1 text-sm text-red-600">{errors.password}</p>}
              </div>

              <div>
                <label htmlFor="invite-confirm" className="block text-sm font-medium text-secondary-500 mb-2">
                  Confirmar Senha
                </label>
                <div className="relative">
                  <Lock size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    id="invite-confirm"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setErrors((prev) => ({ ...prev, confirmPassword: "" }));
                    }}
                    className={inputClass("confirmPassword")}
                    placeholder="Repita a senha"
                    disabled={submitting}
                    autoComplete="new-password"
                  />
                </div>
                {confirmPassword && password === confirmPassword && (
                  <div className="mt-1 flex items-center space-x-1">
                    <CheckCircle size={16} className="text-green-500" />
                    <span className="text-sm text-green-600">Senhas coincidem</span>
                  </div>
                )}
                {errors.confirmPassword && <p className="mt-1 text-sm text-red-600">{errors.confirmPassword}</p>}
              </div>

              <div className="flex items-start space-x-2">
                <input
                  type="checkbox"
                  id="invite-terms"
                  checked={acceptTerms}
                  onChange={(e) => {
                    setAcceptTerms(e.target.checked);
                    setErrors((prev) => ({ ...prev, terms: "" }));
                  }}
                  className="w-4 h-4 text-primary-500 border-gray-300 rounded focus:ring-primary-500 mt-1"
                  disabled={submitting}
                />
                <label htmlFor="invite-terms" className="text-sm text-gray-600">
                  Eu concordo com os{" "}
                  <a href="#" className="text-primary-500 hover:text-primary-600 transition-colors">
                    Termos de Uso
                  </a>{" "}
                  e{" "}
                  <a href="#" className="text-primary-500 hover:text-primary-600 transition-colors">
                    Política de Privacidade
                  </a>
                </label>
              </div>
              {errors.terms && <p className="text-sm text-red-600">{errors.terms}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    <span>Confirmando...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle size={20} />
                    <span>Confirmar convite</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default TeamInvite;
