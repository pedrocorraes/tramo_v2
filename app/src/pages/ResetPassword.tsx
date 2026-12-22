import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { PASSWORD_MIN } from "../lib/backend.ts";
import { api } from "../lib/apiClient.ts";
import TramoLogo from "../components/ui/TramoLogo.tsx";
import { authErrorMessage } from "../utils/authErrors.ts";
import { clearRecoveryLinkError, recoveryLinkError } from "../utils/passwordRecovery.ts";

// Item 289 — "Criar nova senha": a tela do link de "Esqueci a senha". Com a sessão do link, a pessoa só sai daqui
// trocando a senha (ou saindo do sistema — o App não deixa navegar para o resto). Link vencido ou já usado → a
// mensagem e "Pedir outro link".

interface ResetPasswordProps {
  onNavigateToLogin: () => void;
  /** depois de trocar a senha (logado pelo link): segue para o sistema */
  onDone?: () => void;
}

const CONTINUE_AFTER_MS = 1500;

const ResetPassword: React.FC<ResetPasswordProps> = ({ onNavigateToLogin, onDone }) => {
  const { user, logout, endPasswordRecovery } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // null = conferindo; true = há a sessão do link; false = link vencido, já usado ou aberto sem sessão
  const [isValidSession, setIsValidSession] = useState<boolean | null>(null);
  const linkError = recoveryLinkError();

  // Modo API: o link do e-mail traz ?token=... (uso unico, 1 h). Nao ha sessao de recuperacao: o token vai junto com a senha nova.
  const resetToken = new URLSearchParams(window.location.search).get("token");

  useEffect(() => {
    if (resetToken) setIsValidSession(true);
    else setResetError("Link de recuperação inválido ou expirado. Solicite um novo link.");
    return;
  }, []);

  // depois de trocar a senha: "Senha alterada" e segue para o sistema (o App recria o onDone a cada atualização da
  // pessoa — a troca de senha relê a sessão —, então ele fica numa referência para o tempo não recomeçar)
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const hasOnDone = !!onDone;
  useEffect(() => {
    if (!resetSuccess || !hasOnDone) return;
    const t = setTimeout(() => { endPasswordRecovery(); onDoneRef.current?.(); }, CONTINUE_AFTER_MS);
    return () => clearTimeout(t);
  }, [resetSuccess, hasOnDone, endPasswordRecovery]);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));

    // Clear errors when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: "",
      }));
    }
    if (resetError) {
      setResetError("");
    }
  };

  // as mesmas regras do cadastro (Register.tsx)
  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.password.trim()) {
      newErrors.password = "Nova senha é obrigatória";
    } else if (formData.password.length < PASSWORD_MIN) {
      newErrors.password = `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres`;
    }

    if (!formData.confirmPassword.trim()) {
      newErrors.confirmPassword = "Confirmação de senha é obrigatória";
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "Senhas não coincidem";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValidSession) {
      setResetError("Sessão inválida. Peça outro link de recuperação.");
      return;
    }

    if (validateForm()) {
      setIsSubmitting(true);

      try {
        const res = await api.publicPost("/api/v1/auth/reset-password", { token: resetToken, password: formData.password });
        if (res.success) setResetSuccess(true);
        else if (res.code === "AUTH-TOKEN-INVALID") setResetError("Link de recuperação inválido ou expirado. Solicite um novo link.");
        else setResetError(res.error || "Erro ao redefinir senha. Tente novamente.");
        return;
      } catch (error) {
        setResetError(authErrorMessage(error, "update"));
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const requestNewLink = async () => {
    clearRecoveryLinkError();
    if (user) await logout();
    navigate("/forgot-password", { replace: true });
  };

  const cancelAndLeave = async () => {
    await logout();
    onNavigateToLogin();
  };

  const getPasswordStrength = (password: string) => {
    if (password.length === 0) return { strength: 0, label: "", color: "" };
    if (password.length < 6)
      return { strength: 1, label: "Fraca", color: "text-red-500" };
    if (password.length < 8)
      return { strength: 2, label: "Média", color: "text-yellow-500" };
    if (
      password.length >= 8 &&
      /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)
    ) {
      return { strength: 4, label: "Muito Forte", color: "text-green-600" };
    }
    return { strength: 3, label: "Forte", color: "text-green-500" };
  };

  const passwordStrength = getPasswordStrength(formData.password);

  if (resetSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle size={32} className="text-green-600" />
            </div>

            <h2 className="text-2xl font-bold text-secondary-500 mb-4">
              Senha alterada
            </h2>

            <p className="text-gray-600 mb-6">
              {onDone
                ? "Sua nova senha já vale. Abrindo o Tramo…"
                : "Sua nova senha já vale. Entre com ela."}
            </p>

            <button
              onClick={() => {
                if (onDone) { endPasswordRecovery(); onDone(); } else onNavigateToLogin();
              }}
              className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors flex items-center justify-center space-x-2"
            >
              <span>{onDone ? "Continuar" : "Fazer Login"}</span>
              <ArrowRight size={20} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const linkInvalid = isValidSession === false;

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Logo and Header */}
        <div className="text-center mb-8">
          <TramoLogo className="mx-auto mb-6 h-18 w-72 ml-14 object-cover" />
          <h2 className="text-xl font-semibold text-secondary-500 mb-2">
            Criar nova senha
          </h2>
          {isValidSession && (
            <p className="text-gray-400">
              {user?.email ? <>Digite a nova senha de <span className="font-medium text-gray-500">{user.email}</span></> : "Digite sua nova senha"}
            </p>
          )}
        </div>

        {/* Reset Password Form */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8">
          {isValidSession === null ? (
            <p className="py-6 text-center text-sm text-gray-400">Conferindo o link…</p>
          ) : linkInvalid ? (
            <div className="text-center">
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3 text-left">
                <AlertCircle size={20} className="text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-red-700 text-sm">
                  {linkError === "otp_expired" || !linkError
                    ? "Este link de recuperação venceu ou já foi usado. Peça outro link: ele chega no seu e-mail e vale por pouco tempo."
                    : "Este link de recuperação não é válido. Peça outro link."}
                </p>
              </div>
              <button
                onClick={requestNewLink}
                className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors"
              >
                Pedir outro link
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {resetError && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-3">
                  <AlertCircle size={20} className="text-red-600 flex-shrink-0" />
                  <p className="text-red-700 text-sm">{resetError}</p>
                </div>
              )}
              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-secondary-500 mb-2"
                >
                  Nova Senha
                </label>
                <div className="relative">
                  <Lock
                    size={20}
                    className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    id="password"
                    value={formData.password}
                    onChange={(e) =>
                      handleInputChange("password", e.target.value)
                    }
                    className={`w-full pl-10 pr-12 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors ${
                      errors.password ? "border-red-500" : "border-gray-300"
                    }`}
                    placeholder="Digite sua nova senha"
                    disabled={isSubmitting}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    disabled={isSubmitting}
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
                {formData.password && (
                  <div className="mt-2">
                    <div className="flex items-center space-x-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all duration-300 ${
                            passwordStrength.strength === 1
                              ? "bg-red-500 w-1/4"
                              : passwordStrength.strength === 2
                                ? "bg-yellow-500 w-2/4"
                                : passwordStrength.strength === 3
                                  ? "bg-green-500 w-3/4"
                                  : passwordStrength.strength === 4
                                    ? "bg-green-600 w-full"
                                    : "w-0"
                          }`}
                        />
                      </div>
                      <span
                        className={`text-xs font-medium ${passwordStrength.color}`}
                      >
                        {passwordStrength.label}
                      </span>
                    </div>
                  </div>
                )}
                {errors.password && (
                  <p className="mt-1 text-sm text-red-600">{errors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-secondary-500 mb-2"
                >
                  Confirmar Nova Senha
                </label>
                <div className="relative">
                  <Lock
                    size={20}
                    className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    id="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={(e) =>
                      handleInputChange("confirmPassword", e.target.value)
                    }
                    className={`w-full pl-10 pr-12 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors ${
                      errors.confirmPassword
                        ? "border-red-500"
                        : "border-gray-300"
                    }`}
                    placeholder="Confirme sua nova senha"
                    disabled={isSubmitting}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    disabled={isSubmitting}
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={20} />
                    ) : (
                      <Eye size={20} />
                    )}
                  </button>
                </div>
                {formData.confirmPassword &&
                  formData.password === formData.confirmPassword && (
                    <div className="mt-1 flex items-center space-x-1">
                      <CheckCircle size={16} className="text-green-500" />
                      <span className="text-sm text-green-600">
                        Senhas coincidem
                      </span>
                    </div>
                  )}
                {errors.confirmPassword && (
                  <p className="mt-1 text-sm text-red-600">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isSubmitting || !isValidSession}
              >
                {isSubmitting ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <span>Salvar nova senha</span>
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            </form>
          )}

          <div className="mt-6 text-center">
            {user ? (
              <button
                onClick={cancelAndLeave}
                className="text-gray-500 hover:text-gray-700 font-medium transition-colors"
                disabled={isSubmitting}
              >
                Cancelar e sair
              </button>
            ) : (
              <button
                onClick={onNavigateToLogin}
                className="text-primary-500 hover:text-primary-600 font-medium transition-colors"
                disabled={isSubmitting}
              >
                Voltar ao Login
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
