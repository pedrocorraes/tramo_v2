// Item 272.31: "Geral" é o nome reservado da fase Geral do projeto (marcada pelo banco — Item 266; com o Bloco H ela nasce
// sozinha com o projeto). Um modelo de processo não pode ter uma fase com esse nome — sem diferença de maiúsculas,
// acentos e espaços —, porque ao aplicar o modelo essa fase seria ignorada (o projeto já tem a Geral).
export const RESERVED_GENERAL_MESSAGE = 'Esse nome é reservado para a fase Geral do projeto';

export const isReservedGeneralTitle = (title: string | null | undefined): boolean =>
  (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ') === 'geral';
