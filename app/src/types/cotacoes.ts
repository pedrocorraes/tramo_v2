// Cotações do projeto (Item 305, Bloco 43; decisões do Pedro de 10, 11 e 12/11/2026 — docs/investigacao_orcamentos_projeto.md
// e docs/plano_aplicacao_sql_2026-11-06.md, seção 56). Os tipos que a tela e os services usam, em snake_case como as colunas
// das tabelas project_quote_* e office_quote_sectors. UMA lista de setores do escritório (12/11: no lugar dos modelos), que é
// também a lista de tipos do fornecedor; cada projeto mostra todos os setores, menos os ocultos nele; a cotação guarda o
// setor pelo id. A situação da cotação (aguardando, recebida, fechada) não é coluna: a tela calcula (utils/cotacoes.ts,
// situacaoCotacao). Sem validade (decisão 12) e sem nada ligado ao Financeiro (decisão 9).

/** O tipo do arquivo da cotação, pelo que a regra de arquivos achou no conteúdo (project_quotes.file_kind). */
export type CotacaoArquivoTipo = 'pdf' | 'imagem' | 'planilha' | 'documento' | 'outro';

/** Um fornecedor do cadastro do escritório (decisão 7: a cotação é sempre de um fornecedor do cadastro). */
export interface CotacaoFornecedor {
  id: string;
  name: string;
  /** os tipos do fornecedor: setores da lista, pelo id (suppliers.quote_sector_ids, Bloco 43); vazio = ainda não escolhidos */
  setor_ids: string[];
  /** o texto de antes (suppliers.tipo_produto) — com os tipos escolhidos, os nomes juntos (o banco preenche) */
  tipo_produto: string | null;
  archived: boolean;
}

/** Um setor da lista do escritório (office_quote_sectors): Marcenaria/Modulado, Iluminação… — também um tipo de fornecedor. */
export interface CotacaoSetor {
  id: string;
  name: string;
  position: number;
}

/** O arquivo guardado de uma cotação (bucket project-files, pasta <projeto>/cotacoes/<cotação>/). */
export interface CotacaoArquivo {
  name: string;
  type: CotacaoArquivoTipo;
  size: number;
  /** o caminho no bucket (null = o arquivo novo, ainda não enviado) */
  path: string | null;
  /** a prévia local (blob:) de uma imagem escolhida agora, só nesta sessão */
  preview_url: string | null;
}

/** O arquivo escolhido na janela, ainda não enviado: vai junto do salvar. */
export interface CotacaoArquivoNovo {
  file: File;
  type: CotacaoArquivoTipo;
  preview_url: string | null;
}

/** Um item de UMA cotação: o que aquele fornecedor cotou. */
export interface CotacaoItem {
  id: string;
  quote_id: string;
  description: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  /** quantidade × valor unitário quando há valor unitário; senão o total colado/digitado; nulo = item sem valor */
  total: number | null;
  position: number;
  /** este item fechou com este fornecedor (o fechamento por item) */
  closed_at: string | null;
}

/** Fechamento parcial de uma cotação SEM itens: "fechou a bancada da cozinha por R$ 8.000". */
export interface CotacaoFechamentoParcial {
  id: string;
  quote_id: string;
  description: string;
  amount: number;
  created_at: string;
}

export interface Cotacao {
  id: string;
  /** o setor da lista do escritório, pelo id (renomear na lista renomeia aqui) */
  sector_id: string;
  project_id: string;
  supplier_id: string;
  supplier_name: string;
  /** o valor digitado, usado só quando a cotação NÃO tem itens; nulo = só o arquivo, ou aguardando */
  amount: number | null;
  /** AAAA-MM-DD — o pedido ao fornecedor */
  requested_on: string | null;
  /** AAAA-MM-DD — a resposta (hoje, quando chega valor, itens ou arquivo e o campo está vazio) */
  received_on: string | null;
  prazo_entrega: string | null;
  condicao_pagamento: string | null;
  frete: string | null;
  notes: string | null;
  file: CotacaoArquivo | null;
  /** a cotação SEM itens fechada inteira ("Fechar com este") */
  closed_at: string | null;
  created_at: string;
  itens: CotacaoItem[];
  parciais: CotacaoFechamentoParcial[];
}

export interface CotacaoItemInput {
  /** o id de um item que já existia (mantém o fechamento dele); sem id = item novo */
  id?: string;
  description: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  /** usado só quando não há valor unitário (uma planilha colada só com o total) */
  total: number | null;
}

export interface CotacaoInput {
  supplier_id: string;
  supplier_name: string;
  amount: number | null;
  requested_on: string | null;
  received_on: string | null;
  prazo_entrega: string | null;
  condicao_pagamento: string | null;
  frete: string | null;
  notes: string | null;
  /** undefined = não mexer no arquivo; null = tirar o arquivo; objeto = o arquivo novo (enviado ao salvar) */
  file?: CotacaoArquivoNovo | null;
  /** undefined = não mexer nos itens; lista = os itens como ficaram (os que saíram da lista são apagados) */
  itens?: CotacaoItemInput[];
}

/** O quadro de um projeto: a lista de setores do escritório (na ordem dela), os ocultos neste projeto e as cotações. */
export interface QuadroCotacoes {
  setores: CotacaoSetor[];
  /** os ids dos setores ocultos neste projeto */
  ocultos: string[];
  cotacoes: Cotacao[];
}

/** O retorno dos services das Cotações. `naoAtivado` = as tabelas ainda não existem neste banco (o Bloco 43). */
export interface ResultadoCotacoes<T> {
  success: boolean;
  data?: T;
  error?: string;
  naoAtivado?: boolean;
}
