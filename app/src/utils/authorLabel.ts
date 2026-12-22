// Bloco 39 (task_comments): a chave task_comments.user_id → profiles passa a ON DELETE SET NULL — o comentário fica, sem
// o autor, quando a conta sai do sistema. A tela mostra "autor removido" (em cinza, itálico) no lugar do nome: para
// user_id nulo e também para o perfil que não vem no embed (apagado, ou que quem está logado não lê). O mesmo texto vale
// para o autor de uma notificação ou de um registro do histórico cuja conta já não existe.
// Bloco 40 (10/11/2026): o comentário guarda o nome de quem escreveu (task_comments.author_name, gravado pelo banco ao
// comentar) — sem o perfil, a tela mostra o nome guardado; "autor removido" só quando não há nome nenhum. Antes do Bloco
// 40 a coluna não existe (vem undefined) e tudo fica como no Bloco 39.

export const AUTOR_REMOVIDO = 'autor removido';

/** O nome do autor como a tela escreve: o do perfil; sem perfil, o nome guardado (Bloco 40); sem nada, "autor removido". */
export const authorName = (user?: { full_name?: string | null } | null, storedName?: string | null): string =>
  (user?.full_name || '').trim() || (storedName || '').trim() || AUTOR_REMOVIDO;

/** true quando não há autor para mostrar (user_id nulo ou perfil ausente E nenhum nome guardado) — a tela usa o estilo "removido". */
export const isAuthorRemoved = (user?: { full_name?: string | null } | null, userId?: string | null, storedName?: string | null): boolean =>
  (!userId || !(user?.full_name || '').trim()) && !(storedName || '').trim();

/** true quando o perfil saiu mas o nome ficou guardado (Bloco 40) — a tela mostra o nome, sem foto, com a dica. */
export const isStoredAuthor = (user?: { full_name?: string | null } | null, userId?: string | null, storedName?: string | null): boolean =>
  (!userId || !(user?.full_name || '').trim()) && !!(storedName || '').trim();
