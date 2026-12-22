// V1-31 (Bloco 33) e Valor/hora por período (Bloco 34): tabelas que a tela já sabe ler mas que o banco pode ainda não
// ter (os blocos entram no banco em uso depois da tela). Quando a tabela não existe, o PostgREST responde:
//   - 42P01   (relation does not exist — a consulta chegou ao Postgres sem a tabela), ou
//   - PGRST205 (tabela fora do schema cache; a mensagem fala em "schema cache").
// Os dois querem dizer o mesmo para a tela: "a função do banco ainda não existe" → a tela cai no comportamento de
// hoje, sem erro na tela e com um console.info só. Qualquer outro erro é erro de verdade e é mostrado como sempre.

interface PgError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

export const isMissingTableError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const e = error as PgError;
  if (e.code === '42P01' || e.code === 'PGRST205') return true;
  // sem código, só a mensagem do PostgREST ("Could not find the table 'public.x' in the schema cache")
  const message = String(e.message || '');
  return /schema cache/i.test(message) && /could not find/i.test(message);
};

const avisadas = new Set<string>();

/** Um aviso discreto por tabela, uma vez por sessão — a tela segue como hoje. */
export const noteMissingTable = (table: string): void => {
  if (avisadas.has(table)) return;
  avisadas.add(table);
  console.info(`ℹ️ A tabela ${table} ainda não existe no banco — a tela segue como antes dela.`);
};

/**
 * Item 305, Bloco 43: já se sabe, nesta sessão, que a tabela não existe (o aviso foi dado) — quem lê pode pular a consulta
 * (cada consulta a uma tabela que não existe deixa uma linha de erro de rede no console do navegador). Recarregar a página
 * pergunta de novo.
 */
export const isKnownMissingTable = (table: string): boolean => avisadas.has(table);

/** A dica (HINT) que as guardas do banco mandam junto com a recusa (padrão do Bloco 26). */
export const dbHint = (error: unknown): string => {
  if (!error || typeof error !== 'object') return '';
  return String((error as PgError).hint || '').trim();
};

// Bloco 36 (V1-05 parte 2): funções que a tela já sabe chamar mas que o banco pode ainda não ter (ex.: client_birthdays).
// Função ausente no PostgREST: PGRST202 ("Could not find the function … in the schema cache") ou 42883 (undefined_function).
export const isMissingFunctionError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const e = error as PgError;
  if (e.code === 'PGRST202' || e.code === '42883') return true;
  const message = String(e.message || '');
  return /schema cache/i.test(message) && /could not find the function/i.test(message);
};

/** Um aviso discreto por função, uma vez por sessão — a tela segue como hoje. */
export const noteMissingFunction = (fn: string): void => {
  const key = `fn:${fn}`;
  if (avisadas.has(key)) return;
  avisadas.add(key);
  console.info(`ℹ️ A função ${fn} ainda não existe no banco — a tela segue como antes dela.`);
};
