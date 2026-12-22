// Item 281 (telas, 20/10/2026) — máscara de telefone para digitação, a mesma do cadastro de cliente (ClientDetails):
// só dígitos, "(31) 99999-9999" (ou "(31) 9999-9999" com 8 dígitos). O banco aceita até 30 caracteres só com números e
// sinais (gatilho trg_profiles_contact_fields); a formatação para leitura/cópia é a formatPhoneBR de copyContacts.ts.
export const maskPhoneBR = (v: string): string =>
  v.replace(/\D/g, '').slice(0, 11).replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2').replace(/(-\d{4})\d+?$/, '$1');
