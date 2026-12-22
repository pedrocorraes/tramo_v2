import React, { useState } from "react";
import {
  Mail,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import TramoLogo from "../components/ui/TramoLogo.tsx";

interface ForgotPasswordProps {
  onNavigateToLogin: () => void;
}

const ForgotPassword: React.FC<ForgotPasswordProps> = ({
  onNavigateToLogin,
}) => {
  const { resetPassword, isLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState(false);

  const handleInputChange = (value: string) => {
    setEmail(value);

    // Clear errors when user starts typing
    if (errors.email) {
      setErrors((prev) => ({
        ...prev,
        email: "",
      }));
    }
    if (resetError) {
      setResetError("");
    }
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!email.trim()) {
      newErrors.email = "E-mail é obrigatório";
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = "E-mail inválido";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (validateForm()) {
      const result = await resetPassword(email.trim().toLowerCase()); // Item 271.23 (#15b)

      if (result.success) {
        setResetSuccess(true);
      } else {
        setResetError(result.error || "Erro ao enviar e-mail de recuperação");
      }
    }
  };

  if (resetSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle size={32} className="text-green-600" />
            </div>

            <h2 className="text-2xl font-bold text-secondary-500 mb-4">
              E-mail Enviado!
            </h2>

            <p className="text-gray-600 mb-6">
              Enviamos um link de recuperação de senha para{" "}
              <strong>{email}</strong>. Verifique sua caixa de entrada e siga as
              instruções.
            </p>

            <div className="space-y-4">
              <button
                onClick={onNavigateToLogin}
                className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors flex items-center justify-center space-x-2"
              >
                <ArrowLeft size={20} />
                <span>Voltar ao Login</span>
              </button>

              <button
                onClick={() => {
                  setResetSuccess(false);
                  setEmail("");
                }}
                className="w-full border border-gray-300 text-secondary-500 py-3 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Enviar Novamente
              </button>
            </div>

            <p className="text-sm text-gray-500 mt-6">
              Não recebeu o e-mail? Verifique sua pasta de spam ou tente
              novamente.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Logo and Header */}
        <div className="text-center mb-8">
          <TramoLogo className="mx-auto mb-6 h-18 w-72 ml-14 object-cover" />
          <h2 className="text-xl font-semibold text-secondary-500 mb-2">
            Recuperar Senha
          </h2>
          <p className="text-gray-400">
            Digite seu e-mail para receber um link de recuperação
          </p>
        </div>

        {/* Forgot Password Form */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-8">
          {resetError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-3">
              <AlertCircle size={20} className="text-red-600 flex-shrink-0" />
              <p className="text-red-700 text-sm">{resetError}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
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
                  value={email}
                  onChange={(e) => handleInputChange(e.target.value)}
                  className={`w-full pl-10 pr-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors ${
                    errors.email ? "border-red-500" : "border-gray-300"
                  }`}
                  placeholder="seu@email.com"
                  disabled={isLoading}
                  autoComplete="email"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-sm text-red-600">{errors.email}</p>
              )}
            </div>

            <button
              type="submit"
              className="w-full bg-primary-500 text-white py-3 rounded-lg hover:bg-primary-600 transition-colors flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <span>Enviar Link de Recuperação</span>
                  <ArrowRight size={20} />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={onNavigateToLogin}
              className="text-primary-500 hover:text-primary-600 font-medium transition-colors flex items-center justify-center space-x-2 mx-auto"
              disabled={isLoading}
            >
              <ArrowLeft size={16} />
              <span>Voltar ao Login</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
