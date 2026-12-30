import { Check, Circle } from "lucide-react";
import { PASSWORD_MIN } from "../../lib/backend.ts";
import { getPasswordStrength, PASSWORD_MAX, passwordTips } from "../../utils/passwordStrength.ts";

const BAR = ["w-0", "bg-red-500 w-1/4", "bg-yellow-500 w-2/4", "bg-green-500 w-3/4", "bg-green-600 w-full"];

/** Debaixo do campo de senha: o que é obrigatório, se a senha está aprovada e, se não for forte, como melhorar. */
const PasswordRules = ({ password }: { password: string }) => {
  const { strength, label, color } = getPasswordStrength(password);
  const long = password.length >= PASSWORD_MIN;
  const tooLong = password.length > PASSWORD_MAX;
  const approved = long && !tooLong;
  const missing = PASSWORD_MIN - password.length;

  return (
    <div className="mt-2 text-xs">
      {password && (
        <div className="mb-1.5 flex items-center space-x-2">
          <div className="flex-1 bg-gray-200 rounded-full h-2">
            <div className={`h-2 rounded-full transition-all duration-300 ${BAR[strength]}`} />
          </div>
          <span className={`font-medium ${color}`}>{label}</span>
        </div>
      )}
      <p className={`flex items-center gap-1.5 ${approved ? "text-green-600" : "text-gray-500"}`}>
        {approved ? <Check size={13} aria-hidden /> : <Circle size={13} aria-hidden />}
        Obrigatório: pelo menos {PASSWORD_MIN} caracteres
      </p>
      {password && (
        <p role="status" className={`mt-1 font-medium ${!approved ? "text-red-600" : strength < 3 ? "text-amber-600" : "text-green-600"}`}>
          {tooLong
            ? `Ainda não pode ser usada: use no máximo ${PASSWORD_MAX} caracteres.`
            : !long
              ? `Ainda não pode ser usada: ${missing === 1 ? "falta 1 caractere" : `faltam ${missing} caracteres`}.`
              : strength === 1
                ? "Senha aprovada, mas fraca. Para ficar mais forte (opcional):"
                : strength === 2
                  ? "Senha aprovada. Para ficar mais forte (opcional):"
                  : "Senha aprovada."}
        </p>
      )}
      {approved && strength < 3 && (
        <ul className="mt-1 space-y-0.5 text-gray-500">
          {passwordTips(password).map((tip) => (
            <li key={tip.text} className={`flex items-center gap-1.5 ${tip.ok ? "text-green-600" : ""}`}>
              {tip.ok ? <Check size={13} aria-label="atendido" /> : <Circle size={13} aria-label="não atendido" />}
              {tip.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default PasswordRules;
