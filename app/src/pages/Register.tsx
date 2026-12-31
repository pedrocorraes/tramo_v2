import { PASSWORD_MIN } from "../lib/backend.ts";
import React, { useEffect, useState } from "react";
import {
  User,
  Building2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import TramoLogo from "../components/ui/TramoLogo.tsx";
import PasswordRules from "../components/auth/PasswordRules.tsx";
import { reportSignupView } from "../services/usageService.ts";

interface RegisterProps {
  onNavigateToLogin: () => void;
}

const Register: React.FC<RegisterProps> = ({ onNavigateToLogin }) => {
  const { register, resendConfirmation, isLoading } = useAuth();
  const [formData, setFormData] = useState({
    name: "",
    officeName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  // as duas nascem desmarcadas (LGPD). Mudou o texto de uma delas, mude a versao em TramoAccountU.pas
  const [acceptContact, setAcceptContact] = useState(false);
  const [acceptNews, setAcceptNews] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [registerError, setRegisterError] = useState("");
  // Item 271.10 (BUG-22): estado próprio do envio (o isLoading global não é mais ligado pelo cadastro) e aviso informativo
  const [submitting, setSubmitting] = useState(false);
  const [registerInfo, setRegisterInfo] = useState("");
  // Cadastro feito, falta abrir o link do e-mail: o formulario da lugar ao aviso "aguardando confirmacao"
  const [sentTo, setSentTo] = useState("");
  const [resendInfo, setResendInfo] = useState("");
  const [resending, setResending] = useState(false);

  // so conta quantas vezes o cadastro foi aberto, para saber quantos desistem antes de criar a conta
  useEffect(() => reportSignupView(), []);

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
    if (registerError) {
      setRegisterError("");
    }
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = "Nome é obrigatório";
    } else if (formData.name.trim().length < 2) {
      newErrors.name = "Nome deve ter pelo menos 2 caracteres";
    }

    if (!formData.email.trim()) {
      newErrors.email = "E-mail é obrigatório";
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = "E-mail inválido";
    }

    if (!formData.password.trim()) {
      newErrors.password = "Senha é obrigatória";
    } else if (formData.password.length < PASSWORD_MIN) {
      newErrors.password = `Senha deve ter pelo menos ${PASSWORD_MIN} caracteres`;
    }

    if (!formData.confirmPassword.trim()) {
      newErrors.confirmPassword = "Confirmação de senha é obrigatória";
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "Senhas não coincidem";
    }

    if (!acceptTerms) {
      newErrors.terms = "Você deve aceitar os termos de uso";
    }
    if (!acceptContact) {
      newErrors.contact = "Para criar a conta, marque a permissão de e-mails";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (validateForm()) {
      setSubmitting(true);
      setRegisterError("");
      setRegisterInfo("");
      const result = await register(
        formData.name,
        formData.email.trim().toLowerCase(),
        formData.password,
        { contact: acceptContact, news: acceptNews },
        formData.officeName,
      );
      setSubmitting(false);

      if (!result.success) {
        setRegisterError(result.error || "Erro ao criar conta");
      } else if (result.info) {
        setSentTo(formData.email.trim().toLowerCase());
      }
    }
  };

  const handleResend = async () => {
    setResending(true);
    const res = await resendConfirmation(sentTo);
    setResending(false);
    setResendInfo(
      res.success
        ? "Enviamos um novo link. Confira também a caixa de spam."
        : res.error || "Não foi possível reenviar agora.",
    );
  };

  if (sentTo) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <TramoLogo className="mx-auto mb-6 h-18 w-72 ml-14 object-cover" />
          </div>
          <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 text-center">
            <div className="w-16 h-16 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Mail size={32} className="text-primary-500" />
            </div>
            <h1 className="text-xl font-bold text-gray-800 mb-2">E-mail enviado</h1>
            <p className="text-sm font-semibold text-amber-600 mb-4">Aguardando confirmação</p>
            <p className="text-gray-500 mb-6">
              Enviamos um link de confirmação para <strong className="text-gray-700">{sentTo}</strong>. Abra o e-mail e
              clique no link para ativar a sua conta. Depois disso, você já pode entrar.
            </p>
            {resendInfo ? (
              <p className="text-sm text-green-700 mb-4">{resendInfo}</p>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="text-sm text-primary-500 hover:text-primary-600 underline mb-4 disabled:opacity-50"
              >
                {resending ? "Enviando..." : "Não recebi o e-mail — reenviar"}
              </button>
            )}
            <button
              onClick={onNavigateToLogin}
              className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors"
            >
              Ir para o login
            </button>
          </div>
        </div>
      </div>
    );
  }


  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Logo and Header */}
        <div className="text-center mb-4">
          <TramoLogo className="mx-auto mb-3 h-18 w-72 ml-14 object-cover" />
          <p className="text-gray-400">Crie sua conta</p>
        </div>

        {/* Register Form */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 px-8 py-6">
          {registerError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-3">
              <AlertCircle size={20} className="text-red-600 flex-shrink-0" />
              <p className="text-red-700 text-sm">{registerError}</p>
            </div>
          )}
          {registerInfo && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center space-x-3">
              <AlertCircle size={20} className="text-green-600 flex-shrink-0" />
              <p className="text-green-700 text-sm">{registerInfo}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="name"
                className="block text-sm font-medium text-secondary-500 mb-2"
              >
                Nome Completo
              </label>
              <div className="relative">
                <User
                  size={20}
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  id="name"
                  value={formData.name}
                  onChange={(e) => handleInputChange("name", e.target.value)}
                  className={`w-full pl-10 pr-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors ${
                    errors.name ? "border-red-500" : "border-gray-300"
                  }`}
                  placeholder="Seu nome completo"
                  disabled={isLoading || submitting}
                  autoComplete="name"
                />
              </div>
              {errors.name && (
                <p className="mt-1 text-sm text-red-600">{errors.name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="office-name"
                className="block text-sm font-medium text-secondary-500 mb-2"
              >
                Nome do escritório{" "}
                <span className="font-normal text-gray-500">(opcional)</span>
              </label>
              <div className="relative">
                <Building2
                  size={20}
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  id="office-name"
                  value={formData.officeName}
                  onChange={(e) =>
                    handleInputChange("officeName", e.target.value)
                  }
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors"
                  placeholder="Nome da sua empresa"
                  maxLength={200}
                  disabled={isLoading || submitting}
                  autoComplete="organization"
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Você pode mudar depois em Configurações.
              </p>
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-secondary-500 mb-2"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail
                  size={20}
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                />
                <input
                  type="email"
                  id="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  className={`w-full pl-10 pr-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors ${
                    errors.email ? "border-red-500" : "border-gray-300"
                  }`}
                  placeholder="seu@email.com"
                  disabled={isLoading || submitting}
                  autoComplete="email"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-sm text-red-600">{errors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-secondary-500 mb-2"
              >
                Senha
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
                  placeholder="Sua senha"
                  disabled={isLoading || submitting}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  disabled={isLoading || submitting}
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              <PasswordRules password={formData.password} />
              {errors.password && (
                <p className="mt-1 text-sm text-red-600">{errors.password}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-secondary-500 mb-2"
              >
                Confirmar Senha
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
                  placeholder="Confirme sua senha"
                  disabled={isLoading || submitting}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  disabled={isLoading || submitting}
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

            <div className="flex items-start space-x-2">
              <input
                type="checkbox"
                id="terms"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="w-4 h-4 shrink-0 text-primary-500 border-gray-300 rounded focus:ring-primary-500 mt-1"
                disabled={isLoading || submitting}
              />
              <label htmlFor="terms" className="text-sm text-gray-600">
                Eu concordo com os{" "}
                <a
                  href="#"
                  className="text-primary-500 hover:text-primary-600 transition-colors"
                >
                  Termos de Uso
                </a>{" "}
                e{" "}
                <a
                  href="#"
                  className="text-primary-500 hover:text-primary-600 transition-colors"
                >
                  Política de Privacidade
                </a>
              </label>
            </div>
            {errors.terms && (
              <p className="text-sm text-red-600">{errors.terms}</p>
            )}

            <div className="!mt-2 flex items-start space-x-2">
              <input
                type="checkbox"
                id="contact"
                checked={acceptContact}
                onChange={(e) => setAcceptContact(e.target.checked)}
                className="w-4 h-4 shrink-0 text-primary-500 border-gray-300 rounded focus:ring-primary-500 mt-1"
                disabled={isLoading || submitting}
              />
              <label htmlFor="contact" className="text-sm text-gray-600">
                Permito que o Tramo me envie e-mails sobre o uso da conta: ajuda, prazo do teste e avisos
              </label>
            </div>
            {errors.contact && (
              <p className="!mt-1 text-sm text-red-600">{errors.contact}</p>
            )}

            <div className="!mt-2 flex items-start space-x-2">
              <input
                type="checkbox"
                id="news"
                checked={acceptNews}
                onChange={(e) => setAcceptNews(e.target.checked)}
                className="w-4 h-4 shrink-0 text-primary-500 border-gray-300 rounded focus:ring-primary-500 mt-1"
                disabled={isLoading || submitting}
              />
              <label htmlFor="news" className="text-sm text-gray-600">
                Quero receber novidades do Tramo por e-mail <span className="text-gray-400">(opcional)</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isLoading || submitting}
            >
              {isLoading || submitting ? (
                <>
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                  <span>Criando conta...</span>
                </>
              ) : (
                <>
                  <span>Criar Conta</span>
                  <ArrowRight size={20} />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-gray-600">
              Já tem uma conta?{" "}
              <button
                onClick={onNavigateToLogin}
                className="text-primary-500 hover:text-primary-600 font-medium transition-colors"
                disabled={isLoading || submitting}
              >
                Faça login
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Register;
