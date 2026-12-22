// Item 271.8 (BUG-26): descrição de um lançamento para exibição. O cadastro de Receitas gravava `descricao = ''`
// (o nome digitado ia para `cliente_avulso`); a gravação foi corrigida, mas as receitas antigas ficam como estão
// (regra 2, sem backfill) — por isso as telas mostram o fornecedor/cliente/avulso quando a descrição está vazia.
export const lancamentoDescricao = (
  l:
    | {
        descricao?: string | null;
        cliente_avulso?: string | null;
        projeto_avulso?: string | null;
        fornecedor?: { name?: string | null } | null;
        cliente?: { nome_completo?: string | null; name?: string | null } | null;
      }
    | null
    | undefined,
): string => {
  if (!l) return '';
  const d = (l.descricao || '').trim();
  if (d) return d;
  return String(l.fornecedor?.name || l.cliente?.nome_completo || l.cliente?.name || l.cliente_avulso || l.projeto_avulso || '').trim();
};
