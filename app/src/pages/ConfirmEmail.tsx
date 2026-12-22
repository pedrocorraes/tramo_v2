import React, { useState } from "react";
import { CheckCircle, AlertCircle, Loader2, Mail, Lock } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/apiClient.ts";
import TramoLogo from "../components/ui/TramoLogo.tsx";

// ============================================================================
// ConfirmEmail — rota pública /confirm-email?token=...
//
// O link do e-mail de cadastro cai aqui. A confirmação pede a senha do cadastro junto com o token: só quem tem a caixa
// de e-mail E a senha confirma (quem cadastrasse antes o e-mail de um convidado não ficaria com a vaga).
// Senha errada não gasta o token; a pessoa tenta de novo ou se cadastra de novo com o mesmo e-mail.
// ============================================================================

interface ConfirmEmailProps {
  onNavigateToLogin: () => void;
}

async function confirmEmail(token: string, password: string): Promise<{ ok: boolean; retry: boolean; message: string }> {
  const res = await api.publicPost("/api/v1/auth/verify-email", { token, password });
  if (res.success) return { ok: true, retry: false, message: "" };
  if (res.code === "AUTH-WRONG-PASSWORD" || res.code === "AUTH-CONFIRM-PASSWORD")
    return { ok: false, retry: true, message: res.error || "Senha incorreta." };
  return {
    ok: false,
    retry: false,
    message:
      res.code === "AUTH-TOKEN-INVALID" || res.code === "VAL-TOKEN"
        ? "Este link é inválido, já foi usado ou expirou."
        : res.error || "Não foi possível confirmar o e-mail agora.",
  };
}

const ConfirmEmail: React.FC<ConfirmEmailProps> = ({ onNavigateToLogin }) => {
  const { resendConfirmation } = useAuth();
  const token = new URLSearchParams(window.location.search).get("token");
  const [state, setState] = useState<"password" | "loading" | "ok" | "error">(token ? "password" : "error");
  const [message, setMessage] = useState(token ? "" : "Link de confirmação incompleto. Abra o link do e-mail de novo.");
  const [email, setEmail] = useState("");
  const [resendInfo, setResendInfo] = useState("");
  const [resending, setResending] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !password) return;
    setState("loading");
    setPasswordError("");
    const result = await confirmEmail(token, password);
    if (result.retry) {
      setState("password");
      setPasswordError(result.message);
      return;
    }
    setState(result.ok ? "ok" : "error");
    setMessage(result.message);
  };

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setResending(true);
    const res = await resendConfirmation(email.trim().toLowerCase());
    setResending(false);
    setResendInfo(
      res.success
        ? "Se este e-mail tem uma conta ainda sem confirmar, enviamos um novo link. Confira também a caixa de spam."
        : res.error || "Não foi possível reenviar agora.",
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <TramoLogo className="mx-auto mb-6 h-18 w-72 ml-14 object-cover" />
        </div>
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 text-center">
          {state === "password" && (
            <form onSubmit={handleConfirm} className="text-left space-y-3">
              <h1 className="text-xl font-bold text-gray-800 mb-2 text-center">Confirme o seu e-mail</h1>
              <p className="text-gray-500 mb-4 text-center">Digite a senha que você escolheu no cadastro.</p>
              <label htmlFor="confirm-password" className="block text-sm font-medium text-secondary-500">
                Senha
              </label>
              <div className="relative">
                <Lock size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="confirm-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  autoFocus
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>
              {passwordError && <p className="text-sm text-red-600">{passwordError}</p>}
              <button
                type="submit"
                disabled={!password}
                className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors disabled:opacity-50"
              >
                Confirmar e-mail
              </button>
            </form>
          )}

          {state === "loading" && (
            <div className="flex flex-col items-center gap-3 text-gray-500">
              <Loader2 size={32} className="animate-spin" />
              <p>Confirmando o seu e-mail...</p>
            </div>
          )}

          {state === "ok" && (
            <>
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <CheckCircle size={32} className="text-green-600" />
              </div>
              <h1 className="text-xl font-bold text-gray-800 mb-2">E-mail confirmado!</h1>
              <p className="text-gray-500 mb-6">Pronto: agora você já pode entrar com o seu e-mail e a sua senha.</p>
              <button
                onClick={onNavigateToLogin}
                className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors"
              >
                Ir para o login
              </button>
            </>
          )}

          {state === "error" && (
            <>
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <AlertCircle size={32} className="text-red-600" />
              </div>
              <h1 className="text-xl font-bold text-gray-800 mb-2">Não foi possível confirmar</h1>
              <p className="text-gray-500 mb-6">{message}</p>
              <form onSubmit={handleResend} className="text-left space-y-3">
                <label htmlFor="resend-email" className="block text-sm font-medium text-secondary-500">
                  Receber um novo link
                </label>
                <div className="relative">
                  <Mail size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    id="resend-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
                {resendInfo && <p className="text-sm text-green-700">{resendInfo}</p>}
                <button
                  type="submit"
                  disabled={resending || !email.trim()}
                  className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors disabled:opacity-50"
                >
                  {resending ? "Enviando..." : "Reenviar link"}
                </button>
              </form>
              <button onClick={onNavigateToLogin} className="mt-4 text-sm text-primary-500 hover:text-primary-600">
                Voltar ao login
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConfirmEmail;
