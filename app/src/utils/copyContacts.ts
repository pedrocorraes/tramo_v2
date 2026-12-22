// Item 280 (Fase 2) — "Copiar contatos" em Clientes, Equipe e Fornecedores: monta o texto a partir da lista que está na
// tela (já com a busca e os filtros aplicados), ignora quem não tem o dado e diz quantos ficaram de fora.
// Formatos: e-mails separados por "; " (prontos para o Para do e-mail); telefones um por linha; completo =
// "Nome — e-mail — telefone", um por linha (sem a parte que falta).

export interface ContactRow {
  name: string;
  email?: string | null;
  phone?: string | null;
}

export type CopyMode = 'emails' | 'phones' | 'both';

export const COPY_MODE_LABELS: Record<CopyMode, string> = {
  emails: 'Só e-mails',
  phones: 'Só telefones',
  both: 'E-mails e telefones',
};

const clean = (v?: string | null): string => (v || '').trim();

/** Telefone com só dígitos (como os clientes guardam) vira (DD) 99999-9999; qualquer outro formato fica como está. */
export const formatPhoneBR = (v?: string | null): string => {
  const raw = clean(v);
  if (!/^\d+$/.test(raw)) return raw;
  if (raw.length === 11) return `(${raw.slice(0, 2)}) ${raw.slice(2, 7)}-${raw.slice(7)}`;
  if (raw.length === 10) return `(${raw.slice(0, 2)}) ${raw.slice(2, 6)}-${raw.slice(6)}`;
  return raw;
};

export interface ContactsText {
  text: string;
  copied: number;   // linhas que entraram
  missing: number;  // linhas sem o dado pedido
}

export const buildContactsText = (rows: ContactRow[], mode: CopyMode): ContactsText => {
  if (mode === 'emails') {
    const emails = rows.map((r) => clean(r.email)).filter(Boolean);
    return { text: emails.join('; '), copied: emails.length, missing: rows.length - emails.length };
  }
  if (mode === 'phones') {
    const phones = rows.map((r) => formatPhoneBR(r.phone)).filter(Boolean);
    return { text: phones.join('\n'), copied: phones.length, missing: rows.length - phones.length };
  }
  const lines: string[] = [];
  rows.forEach((r) => {
    const email = clean(r.email);
    const phone = formatPhoneBR(r.phone);
    if (!email && !phone) return;
    lines.push([clean(r.name) || '—', email, phone].filter(Boolean).join(' — '));
  });
  return { text: lines.join('\n'), copied: lines.length, missing: rows.length - lines.length };
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "12 e-mails copiados; 3 sem e-mail." */
export const contactsNotice = (mode: CopyMode, r: ContactsText): string => {
  if (mode === 'emails') {
    const head = r.copied === 1 ? '1 e-mail copiado' : `${r.copied} e-mails copiados`;
    return r.missing > 0 ? `${head}; ${plural(r.missing, 'sem e-mail', 'sem e-mail')}.` : `${head}.`;
  }
  if (mode === 'phones') {
    const head = r.copied === 1 ? '1 telefone copiado' : `${r.copied} telefones copiados`;
    return r.missing > 0 ? `${head}; ${plural(r.missing, 'sem telefone', 'sem telefone')}.` : `${head}.`;
  }
  const head = r.copied === 1 ? '1 contato copiado' : `${r.copied} contatos copiados`;
  return r.missing > 0 ? `${head}; ${plural(r.missing, 'sem e-mail nem telefone', 'sem e-mail nem telefone')}.` : `${head}.`;
};

/** Copia para a área de transferência; com reserva para navegadores sem a API (ou fora de HTTPS). */
export const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* cai na reserva */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};
