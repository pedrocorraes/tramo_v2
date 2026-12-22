/**
 * lavatorioExterno.ts — Item 302 (ajuste de 02/11/2026, pedido do Pedro): a Cuba e o "Lavatório externo" do mesmo
 * banheiro. O campo existe no Banheiro social, no Banheiro de apoio da Área gourmet e, desde 02/11/2026, nos banheiros
 * do Privativo — o Banheiro privativo, o da Suíte principal e o dos dormitórios, que usam o mesmo bloco (no catálogo, o
 * chip com `cubaExterna`). No Privativo a Cuba tem quantidade (1 ou 2): os textos dizem quantas. A regra fica aqui, num lugar só, para o formulário, a sincronia do card e a leitura/impressão.
 *
 * - Cuba e Lavatório externo marcados: o formulário pergunta logo abaixo "A cuba marcada é a do lavatório externo?" e
 *   grava a resposta em `<banheiro>.cubaLavatorioExterno` ('mesma' | 'duas').
 *   · "a mesma" → um item "Cuba" com o detalhe "no lavatório externo";
 *   · "são duas" → "Cuba" e "Cuba (lavatório externo)", e os itens do kit que pedem a Cuba contam uma cuba a mais
 *     (briefingItems.ts — o kit acompanha a quantidade de cubas);
 *   · sem resposta → uma cuba só.
 * - Lavatório externo SEM a Cuba: o lavatório externo tem a cuba dele → "Cuba (lavatório externo)", e os itens do kit
 *   que pedem a Cuba aparecem (o banheiro "tem cuba").
 * - O item "Cuba (lavatório externo)" usa a chave do campo (`<banheiro>.lavatorioExterno`).
 */

export type CubaLavatorioResposta = 'mesma' | 'duas';

/** onde a resposta fica, dentro do objeto do banheiro */
export const CUBA_LAVATORIO_KEY = 'cubaLavatorioExterno';
export const CUBA_LAVATORIO_PERGUNTA = 'A cuba marcada é a do lavatório externo?';
export const CUBA_LAVATORIO_OPCOES: { value: CubaLavatorioResposta; label: string }[] = [
  { value: 'mesma', label: 'Sim, é a mesma (dentro do banheiro não tem cuba)' },
  { value: 'duas', label: 'Não, são duas: uma dentro e outra no lavatório externo' },
];

/** a pergunta e as opções para `n` cubas marcadas (1 = os textos de sempre; 2 = o Privativo com Cuba 2) */
export const cubaLavatorioTextos = (n: number): { pergunta: string; opcoes: { value: CubaLavatorioResposta; label: string }[] } =>
  n <= 1
    ? { pergunta: CUBA_LAVATORIO_PERGUNTA, opcoes: CUBA_LAVATORIO_OPCOES }
    : {
        pergunta: `As ${n} cubas marcadas são as do lavatório externo?`,
        opcoes: [
          { value: 'mesma', label: 'Sim, são as mesmas (dentro do banheiro não tem cuba)' },
          { value: 'duas', label: `Não, são ${n + 1}: ${n} dentro e 1 no lavatório externo` },
        ],
      };
/** o nome do item da cuba do lavatório externo no card "Eletros e mobiliário" */
export const CUBA_LAVATORIO_ITEM = 'Cuba (lavatório externo)';
/** o detalhe do item "Cuba" quando ela é a do lavatório externo */
export const CUBA_NO_LAVATORIO = 'no lavatório externo';

const isOn = (v: any) => v === true || (!!v && typeof v === 'object' && (v.ativo === true || v.ativa === true));

export interface CubaLavatorio {
  cuba: boolean;
  lavatorio: boolean;
  /** a resposta gravada (só vale com os dois marcados) */
  resposta: CubaLavatorioResposta | null;
  /** os dois marcados: o formulário mostra a pergunta */
  perguntar: boolean;
  /** as cubas marcadas no campo Cuba (a quantidade, no Privativo; 1 no chip simples; 0 sem a Cuba) */
  cubasMarcadas: number;
  /** nasce o item "Cuba (lavatório externo)" */
  itemLavatorio: boolean;
  /** detalhe do item "Cuba" */
  detalheCuba?: string;
  /** o texto da resposta na leitura e na impressão */
  leitura?: string;
}

/** A situação da Cuba e do Lavatório externo num banheiro (o objeto do banheiro no JSON do briefing). */
export const cubaLavatorio = (obj: any): CubaLavatorio => {
  const cuba = isOn(obj?.cuba);
  const q = cuba && obj?.cuba && typeof obj.cuba === 'object' ? parseInt(String(obj.cuba.quantidade ?? ''), 10) : NaN;
  const n = cuba ? (Number.isFinite(q) && q > 0 ? q : 1) : 0;
  const lavatorio = isOn(obj?.lavatorioExterno);
  const raw = obj?.[CUBA_LAVATORIO_KEY];
  const resposta: CubaLavatorioResposta | null = raw === 'mesma' || raw === 'duas' ? raw : null;
  const ambos = cuba && lavatorio;
  const r = ambos ? resposta : null;
  return {
    cuba,
    lavatorio,
    resposta,
    perguntar: ambos,
    cubasMarcadas: n,
    itemLavatorio: lavatorio && (!cuba || r === 'duas'),
    detalheCuba: r === 'mesma' ? CUBA_NO_LAVATORIO : undefined,
    leitura:
      r === 'mesma'
        ? n > 1
          ? `${n} cubas no lavatório externo`
          : 'cuba no lavatório externo'
        : r === 'duas'
          ? n > 1
            ? `${n + 1} cubas: ${n} dentro e 1 no lavatório externo`
            : '2 cubas: dentro e no lavatório externo'
          : undefined,
  };
};
