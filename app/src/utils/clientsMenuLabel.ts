// Pedido do Pedro (12/11/2026): o item do menu que abre /clients se chama "Clientes e Fornecedores" quando o plano do
// escritório tem Fornecedores (Pro e Premium); no Basic continua "Clientes". A lateral (aberta e recolhida) e o "Mais" do
// celular leem o nome de menuItems.ts. Os textos de ajuda que apontam para o cadastro de fornecedores só aparecem com
// Fornecedores no plano, então usam sempre o nome longo.

export const clientsMenuLabel = (hasSuppliers: boolean): string => (hasSuppliers ? 'Clientes e Fornecedores' : 'Clientes');

/** Onde ficam os fornecedores, para os textos de ajuda (o item do menu › a aba). */
export const SUPPLIERS_MENU_PATH = 'Clientes e Fornecedores › Fornecedores';
