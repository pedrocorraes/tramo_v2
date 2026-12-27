// Indicador de força da senha (cadastro e "Criar nova senha"). Só informa: quem recusa é a regra do Tramo
// (mínimo PASSWORD_MIN aqui na tela; mínimo e máximo de 72 na API).
import { PASSWORD_MIN } from "../lib/backend.ts";

export interface PasswordStrength {
  strength: 0 | 1 | 2 | 3 | 4;
  label: string;
  color: string;
}

// Comparadas sem maiúsculas e sem os números e símbolos do fim: "Senha@123" cai em "senha"
const COMMON_WORDS = [
  "password", "passw0rd", "p@ssw0rd", "senha", "minhasenha", "mudar", "tramo", "admin", "administrador",
  "usuario", "teste", "qwerty", "abc", "abcd", "iloveyou", "welcome", "brasil", "arquitetura",
];

// Sequências de números, do alfabeto e do teclado (ida e volta)
const SEQUENCES = [
  "01234567890123456789",
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiop",
  "asdfghjklç",
  "zxcvbnm",
].flatMap((s) => [s, [...s].reverse().join("")]);

const isObvious = (password: string): boolean => {
  const lower = password.toLowerCase();
  if (SEQUENCES.some((s) => s.includes(lower))) return true; // 12345678, abcdefgh
  if (new Set(lower).size <= 2) return true; // aaaaaaaa, 12121212
  if (/^(.{1,4})\1+$/.test(lower)) return true; // 12341234, abcabcabc
  const word = lower.replace(/[^a-zà-ÿ]+$/, "");
  return COMMON_WORDS.includes(lower) || COMMON_WORDS.includes(word);
};

export const getPasswordStrength = (password: string): PasswordStrength => {
  if (password.length === 0) return { strength: 0, label: "", color: "" };
  if (password.length < PASSWORD_MIN || isObvious(password))
    return { strength: 1, label: "Fraca", color: "text-red-500" };

  const types = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(password)).length;
  if (password.length >= 12 && types >= 3) return { strength: 4, label: "Muito Forte", color: "text-green-600" };
  if (types >= 3 || (password.length >= 12 && types === 2))
    return { strength: 3, label: "Forte", color: "text-green-500" };
  return { strength: 2, label: "Média", color: "text-yellow-500" };
};
