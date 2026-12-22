import { roleLabel } from './roleLabels.ts';

// Item 300 (R4-29): as mensagens de erro do banco falam em "owner", "admin", "manager", "team" e "member" e em "Transferir
// propriedade" — a tela mostra os nomes dos papéis em vigor no escritório (Item 291) e "Transferir titularidade".
const ROLE_WORDS: [RegExp, string][] = [
  [/\bowner\b/gi, 'owner'],
  [/\badmin\b/gi, 'admin'],
  [/\bmanager\b/gi, 'manager'],
  [/\bteam\b/gi, 'team'],
  [/\bmember\b/gi, 'member'],
];

export const humanizeDbMessage = (message?: string | null): string => {
  let text = String(message || '');
  text = text
    .replace(/Transferir propriedade/g, 'Transferir titularidade')
    .replace(/transferir a propriedade/g, 'transferir a titularidade')
    .replace(/^transfer_ownership: /, '');
  for (const [re, role] of ROLE_WORDS) text = text.replace(re, roleLabel(role));
  return text;
};
