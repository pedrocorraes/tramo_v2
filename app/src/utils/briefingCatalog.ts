/**
 * briefingCatalog.ts — catálogo ÚNICO dos campos dos cards de Serviço, Social
 * e Privativo do briefing (rodada 2, item 2). O formulário de edição, a
 * leitura (BriefingView) e a impressão (/print/briefing) percorrem a mesma
 * lista: um campo novo entra aqui e aparece nos três lugares.
 *
 * As CHAVES são as gravadas no JSON de `briefings.data` e não mudam. Os
 * rótulos de chave vêm de `labelFor` (briefingLabels); os rótulos de VALOR
 * (ex.: "movel" → "Roupeiro (móvel)") ficam em VALUE_LABELS/valueLabel, para
 * nenhum valor sair com a chave crua na leitura nem na impressão.
 */

export type CatalogOption = string | { value: string; label: string };

/**
 * Item 302: família do item para o card "Eletros e mobiliário" (quem não tem `item` é "Não vai"). `soSeJaPossui` = a
 * marcenaria: só entra na lista quando marcada como "já possui", e aí vira Mobiliário. A família nunca é gravada no JSON
 * do briefing — a leitura, a sincronia e o card a descobrem pela chave do item (utils/briefingItems.ts).
 */
export type ItemFamily = 'eletro' | 'mobiliario' | 'loucas' | 'soSeJaPossui';
/** Item 302: assentos derivados de "lugares" — a mesa cria as cadeiras; ilha, península e balcão com refeição criam as banquetas. */
export interface SeatsRule {
  name: 'cadeira' | 'banqueta';
  /** só quando este campo do objeto está marcado (ilha/península: `incluirMesaBalcao`) */
  when?: string;
}
interface ItemMark {
  item?: ItemFamily;
  seats?: SeatsRule;
}

export type CatalogField = CatalogFieldBase & ItemMark;

type CatalogFieldBase =
  /** booleano simples (chip). `siblingSelect` = select irmão, gravado em outra chave (lava e seca → abertura). */
  | {
      kind: 'bool';
      key: string;
      label?: string;
      siblingSelect?: { key: string; options: CatalogOption[]; placeholder?: string };
      /** Item 302: o chip "Lavatório externo" — com a Cuba marcada no mesmo banheiro, a pergunta da cuba aparece logo abaixo (utils/lavatorioExterno.ts) */
      cubaExterna?: boolean;
    }
  /** { ativo, quantidade } — quantidade sempre ao lado; `select` = tipo ao lado (abrigo de botijão); `children` = campos gravados em `<key>.<filho>` e mostrados em linha logo depois do chip, quando ativo (vaso → cabine reservada). `qtyField: 'lugares'` (mesa, balcão, hidromassagem) é DIGITADO: começa vazio, sem setas, inteiro de 1 a 99 (Item 302, ajuste 2). */
  | { kind: 'qty'; key: string; label?: string; min?: number; max?: number; qtyField?: string; unit?: string; select?: { field: string; options: CatalogOption[]; placeholder?: string }; children?: CatalogField[] }
  /** { ativo, <field> } com select ao lado; `select2` = segundo select (cooktop: tipo + bocas). */
  | { kind: 'select'; key: string; label?: string; field?: string; options: CatalogOption[]; placeholder?: string; numeric?: boolean; select2?: { field: string; options: CatalogOption[]; placeholder?: string; numeric?: boolean } }
  /** { ativo, <field> } com texto curto ao lado. */
  | { kind: 'text'; key: string; label?: string; field?: string; placeholder?: string; widthClass?: string }
  /** medida/contagem com rótulo fixo e unidade (valor direto na chave). */
  | { kind: 'measure'; key: string; label?: string; unit?: string; numeric?: boolean; placeholder?: string; min?: number; max?: number; widthClass?: string; compatUnit?: boolean }
  /** escolha entre opções fixas (valor direto na chave). `outroKey` = texto livre quando o valor é "Outro"; `block` = linha própria (rótulo em cima, chips embaixo). */
  | { kind: 'choice'; key: string; label?: string; options: CatalogOption[]; multiple?: boolean; outroKey?: string; block?: boolean }
  /** texto livre com rótulo fixo (valor direto na chave). */
  | { kind: 'input'; key: string; label?: string; placeholder?: string; multiline?: boolean; rows?: number; widthClass?: string }
  /** { ativo, ...filhos } — chip com sub-opções indentadas. */
  | { kind: 'group'; key: string; label?: string; fields: CatalogField[]; customItems?: boolean; notes?: boolean; notesLabel?: string; /** rótulo pequeno em volta dos filhos (ex.: "Equipamentos" dentro do banheiro) */ innerLabel?: string }
  /** só apresentação: sub-linha com rótulo próprio dentro de um grupo/seção; os campos continuam no mesmo nível do JSON (`key` só identifica a linha). */
  | { kind: 'row'; key: string; label: string; fields: CatalogField[] }
  /** marcador de POSIÇÃO dos itens personalizados dentro de um grupo/seção (só edição; a leitura usa a flag `customItems`). */
  | { kind: 'customItems'; key: 'customItems'; label?: string }
  /** Ilha/Península: { ativo, funcoes[], incluirMesaBalcao, lugares, altura } (BUG-2.1/2.6). Item 302 (ajuste 2): os lugares são digitados (1–99), sem limite por peça. */
  | { kind: 'ilha'; key: string; label?: string }
  /** Sofás: { ativo?, itens: [{ id, tamanho }] }. `withToggle` = chip "Sofás" com a lista dentro. */
  | { kind: 'sofas'; key: string; label?: string; withToggle?: boolean }
  /** Camas de um dormitório: { ativo, itens: [{ id, tipo, detalhes }] }. */
  | { kind: 'camas'; key: string; label?: string }
  /** Água quente: { cuba, duchaHigienica } (sem ativo próprio). */
  | { kind: 'aguaQuente'; key: string; label?: string };

export interface CatalogSection {
  /** sub-objeto do card (ex.: `cubas`); sem `key`, os campos ficam na raiz do card. */
  key?: string;
  /** título da seção (vira o nome da aba em cards com `tabs`). */
  label?: string;
  /** rótulo pequeno do grupo de chips quando é diferente do título da aba (Suíte → "Cama e mobiliário"). */
  groupLabel?: string;
  /** campos em bloco, acima do grupo de chips (texto livre, escolha única em largura total). */
  intro?: CatalogField[];
  fields: CatalogField[];
  /** itens personalizados em `<base>.customItems` */
  customItems?: boolean;
  /** observações em `<base>.<notes>` (padrão `observacoes`); `false` = sem */
  notes?: string | false;
  /** `chips` (padrão) = flex-wrap; `grid` = campos em grade (escolhas e textos). */
  layout?: 'chips' | 'grid';
  /** só mostra quando `<card>.<key>` === equals (Rouparia: ambiente / móvel). */
  when?: { key: string; equals: string };
  /** em cards com `tabs`, fica ACIMA das abas (ex.: layout da Área gourmet). */
  beforeTabs?: boolean;
}

export interface CatalogCard {
  path: string;
  title: string;
  size?: 'sm' | 'md' | 'lg';
  /** cabeçalho com a caixa "ativo" (padrão true). */
  toggle?: boolean;
  /** seções como sub-abas (Cozinha, Gourmet, Suíte). */
  tabs?: boolean;
  sections: CatalogSection[];
  /** itens personalizados e observações na raiz do card */
  customItems?: boolean;
  customItemsLabel?: string;
  notes?: string | false;
  notesLabel?: string;
}

/* ------------------------------------------------------------------ */
/* Opções compartilhadas                                               */
/* ------------------------------------------------------------------ */

export const TV_SIZES = ['32"', '40"', '43"', '50"', '55"', '65"', '75"', '85"'];
export const TV_SIZES_DORM = ['32"', '40"', '43"', '50"', '55"'];
export const POLEGADAS = ['32', '40', '43', '50', '55', '65', '75', '85'].map((p) => ({ value: p, label: `${p}"` }));
export const MESA_FORMATOS = ['Redonda', 'Retangular', 'Quadrada', 'Oval'];
export const BOCAS_4_6 = [
  { value: '4', label: '4 bocas' },
  { value: '5', label: '5 bocas' },
  { value: '6', label: '6 bocas' },
];
export const BOCAS_2_6 = [2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} bocas` }));
export const BOCAS_2_4_6 = [2, 4, 6].map((n) => ({ value: String(n), label: `${n} bocas` }));
export const ABERTURA_MAQUINA = ['Frontal', 'Superior'];
export const CAMA_TIPOS = ['Casal', 'Queen', 'King', 'Super King'];
export const CAMA_TIPOS_DORM = ['Solteiro', 'Casal', 'Queen', 'King', 'Bicama', 'Beliche', 'Berço'];
export const CLOSET_PORTAS: CatalogOption[] = ['De correr', 'De abrir', { value: 'Sem portas', label: 'Sem portas (aberto)' }];
export const ILHA_FUNCOES_OPCOES = ['Cuba', 'Cooktop', 'Livre'];

const bools = (...keys: string[]): CatalogField[] => keys.map((key) => ({ kind: 'bool', key }));
/** Item 302: booleanos com família (vão para o card "Eletros e mobiliário"). */
const marked = (item: ItemFamily, ...keys: string[]): CatalogField[] => keys.map((key) => ({ kind: 'bool', key, item }));

/* ------------------------------------------------------------------ */
/* Blocos repetidos                                                     */
/* ------------------------------------------------------------------ */

/** Equipamentos de um banheiro do Privativo (o Banheiro privativo, o da suíte e o de um dormitório). */
export const BANHEIRO_FIELDS: CatalogField[] = [
  // Equipamentos como chips em linha; o que depende do chip fica ao lado dele, sem sub-linha (rodada 3, item 3b).
  // Chaves iguais às de antes: vaso { ativo, quantidade, cabineReservada }, hidromassagem { ativo, lugares }.
  // Item 302: Louças e metais (o nicho é alvenaria e a água quente é informação — não vão)
  { kind: 'qty', key: 'cuba', max: 2, item: 'loucas' },
  { kind: 'qty', key: 'vaso', qtyField: 'quantidade', min: 1, max: 3, children: [{ kind: 'bool', key: 'cabineReservada' }], item: 'loucas' },
  { kind: 'qty', key: 'chuveiro', max: 2, item: 'loucas' },
  { kind: 'bool', key: 'nicho' },
  { kind: 'bool', key: 'bide', item: 'loucas' },
  { kind: 'qty', key: 'hidromassagem', qtyField: 'lugares', unit: 'lugares', item: 'loucas' },
  { kind: 'bool', key: 'banheiraImersao', item: 'loucas' },
  // Item 302 (02/11/2026): o Lavatório externo, com a pergunta da cuba, como no Banheiro social (utils/lavatorioExterno.ts)
  { kind: 'bool', key: 'lavatorioExterno', item: 'loucas', cubaExterna: true },
  { kind: 'customItems', key: 'customItems' },
  { kind: 'aguaQuente', key: 'aguaQuente' },
];

/** Banheiro embutido num card maior (Suíte, dormitório): grupo com equipamentos, itens personalizados e, se pedido, observações. */
export const banheiroGroup = (key: string, label: string, notesLabel?: string): CatalogField => ({
  kind: 'group',
  key,
  label,
  fields: BANHEIRO_FIELDS,
  innerLabel: 'Equipamentos',
  customItems: true,
  notes: !!notesLabel,
  notesLabel,
});

export const CLOSET_FIELDS: CatalogField[] = [
  // Layout numa linha própria; itens numa linha abaixo, nunca lado a lado (rodada 3, item 3a). Chaves iguais às de antes.
  { kind: 'choice', key: 'layoutPortas', options: CLOSET_PORTAS, block: true },
  { kind: 'row', key: 'itens', label: 'Itens', fields: [...bools('ilhaCentral', 'sapateira'), ...marked('mobiliario', 'espelhoCorpoInteiro', 'penteadeira'), ...marked('eletro', 'arCondicionado'), { kind: 'customItems', key: 'customItems' }] }, // Item 271.25 (sobra 18): ar-condicionado no closet
];

/** Cubas, acessórios e cocção são iguais na Cozinha e na Área Gourmet, com pequenas diferenças de opções. */
const cubasFields = (): CatalogField[] => [
  { kind: 'qty', key: 'cubaInox', max: 5, item: 'loucas' },
  { kind: 'qty', key: 'cubaInoxDupla', max: 3, item: 'loucas' },
  { kind: 'qty', key: 'cubaEsculpida', max: 3, item: 'loucas' },
  { kind: 'qty', key: 'farmSink', max: 2, item: 'loucas' },
  { kind: 'bool', key: 'aguaQuente' },
  { kind: 'bool', key: 'triturador', item: 'eletro' },
];

/** Item 302 (resposta 9 do Pedro): a torre quente é informação, não item — forno e micro-ondas são os da cocção; marcados só aqui viram UM item com o detalhe "na torre quente" (briefingItems.ts). */
const torreQuente: CatalogField = {
  kind: 'group',
  key: 'torreQuente',
  fields: [...bools('forno', 'microondas'), { kind: 'input', key: 'outros', label: 'Outros', placeholder: 'Ex.: gaveta aquecida', widthClass: 'w-48' }],
};

/* ------------------------------------------------------------------ */
/* Cards                                                                */
/* ------------------------------------------------------------------ */

export const CATALOG: Record<string, CatalogCard> = {
  /* ───────────── SERVIÇO ───────────── */
  'servico.garagem': {
    path: 'servico.garagem',
    title: 'Garagem',
    sections: [{ fields: [{ kind: 'qty', key: 'carro', max: 10 }, { kind: 'qty', key: 'moto', max: 10 }, { kind: 'qty', key: 'bicicleta', max: 10 }, ...bools('armario')] }],
    customItems: true,
    notes: 'observacoes',
  },
  'servico.deposito': {
    path: 'servico.deposito',
    title: 'Depósito',
    sections: [{ fields: [...marked('soSeJaPossui', 'prateleiraAberta', 'armarioFechado'), ...bools('ventilacaoNatural', 'espacoGeladeira')] }],
    customItems: true,
    notes: 'observacoes',
  },
  'servico.despensa': {
    path: 'servico.despensa',
    title: 'Despensa',
    sections: [{ fields: [...marked('soSeJaPossui', 'prateleiraAberta', 'armarioFechado'), ...bools('ventilacaoNatural', 'espacoGeladeira')] }],
    customItems: true,
    notes: 'observacoes',
  },
  'servico.lavanderia': {
    path: 'servico.lavanderia',
    title: 'Lavanderia',
    size: 'md',
    sections: [
      {
        layout: 'grid',
        fields: [
          { kind: 'choice', key: 'tipoLavanderia', options: ['Integrada à casa', 'Anexa / Independente'] },
          { kind: 'choice', key: 'tipoAbertura', options: ['Aberta', 'Fechada com porta'] },
        ],
      },
      {
        label: 'Máquinas e tanque',
        fields: [
          { kind: 'qty', key: 'tanque', max: 5, item: 'loucas' },
          { kind: 'qty', key: 'maquinaLavar', max: 3, select: { field: 'abertura', options: ABERTURA_MAQUINA, placeholder: 'Abertura' }, item: 'eletro' },
          { kind: 'qty', key: 'maquinaSecar', max: 3, select: { field: 'abertura', options: ABERTURA_MAQUINA, placeholder: 'Abertura' }, item: 'eletro' },
          { kind: 'bool', key: 'maquinaLavaEseca', siblingSelect: { key: 'maquinaLavaEsecaAbertura', options: ABERTURA_MAQUINA, placeholder: 'Abertura' }, item: 'eletro' },
        ],
      },
      {
        label: 'Itens',
        fields: [
          ...bools('cabideiro', 'vassoureiro', 'armario', 'cestoRoupaLimpa', 'cestoRoupaSuja', 'varal'),
          { kind: 'bool', key: 'ralo', item: 'loucas' },
          { kind: 'select', key: 'tabuaPassar', options: ['Embutida', 'Móvel'], placeholder: 'Tipo' },
          { kind: 'select', key: 'lixeira', options: ['Embutida', 'Com pedal', 'Simples'], placeholder: 'Tipo' },
        ],
        customItems: true,
      },
    ],
    notes: 'observacoes',
  },
  'servico.cozinha': {
    path: 'servico.cozinha',
    title: 'Cozinha',
    size: 'lg',
    tabs: true,
    sections: [
      { key: 'cubas', label: 'Cubas', fields: cubasFields(), customItems: true, notes: 'observacoes' },
      {
        key: 'acessoriosBancada',
        label: 'Acessórios da bancada',
        fields: [
          { kind: 'select', key: 'calhaUmida', options: ['Quadrada', 'Retangular'], placeholder: 'Formato', item: 'loucas' },
          { kind: 'bool', key: 'lixeiraEmbutidaBancada', label: 'Lixeira embutida' },
          { kind: 'bool', key: 'dispenserDetergente', item: 'loucas' },
          { kind: 'select', key: 'escorredor', options: ['Embutido', 'Sobre a bancada'], placeholder: 'Tipo', item: 'loucas' },
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'refrigeracao',
        label: 'Refrigeração',
        fields: [{ kind: 'qty', key: 'geladeira', max: 3, item: 'eletro' }, { kind: 'qty', key: 'geladeiraside', max: 2, item: 'eletro' }, { kind: 'qty', key: 'freezer', max: 3, item: 'eletro' }],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'coccao',
        label: 'Cocção',
        fields: [
          { kind: 'select', key: 'fogao', field: 'bocas', options: BOCAS_4_6, placeholder: 'Bocas', numeric: true, item: 'eletro' },
          { kind: 'select', key: 'fogaoEmbutir', field: 'bocas', options: BOCAS_4_6, placeholder: 'Bocas', numeric: true, item: 'eletro' },
          { kind: 'select', key: 'cooktop', options: ['Gás', 'Elétrico', 'Indução'], placeholder: 'Tipo', select2: { field: 'bocas', options: BOCAS_4_6, placeholder: 'Bocas', numeric: true }, item: 'eletro' },
          { kind: 'select', key: 'forno', options: ['Elétrico', 'Gás', 'Combinado'], placeholder: 'Tipo', item: 'eletro' },
          { kind: 'select', key: 'microondas', options: ['Embutido', 'Sobre bancada', 'Nicho'], placeholder: 'Instalação', item: 'eletro' },
          ...marked('eletro', 'coifa', 'depurador'),
          torreQuente,
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'mobiliario',
        label: 'Mobiliário',
        fields: [
          // Item 302: a mesa vai (Mobiliário) e cria as cadeiras; ilha, península e balcão são marcenaria (não vão), mas as banquetas vão
          { kind: 'qty', key: 'mesa', qtyField: 'lugares', unit: 'lugares', item: 'mobiliario', seats: { name: 'cadeira' } },
          { kind: 'ilha', key: 'ilha', seats: { name: 'banqueta', when: 'incluirMesaBalcao' } },
          { kind: 'ilha', key: 'peninsula', seats: { name: 'banqueta', when: 'incluirMesaBalcao' } },
          { kind: 'qty', key: 'balcao', qtyField: 'lugares', unit: 'lugares', seats: { name: 'banqueta' } },
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'outrosEquipamentos',
        label: 'Outros equipamentos',
        fields: marked('eletro', 'lavaLoucas', 'purificadorAgua', 'cafeteira', 'airFryer', 'tv', 'torreTomada', 'arCondicionado'),
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'complementos',
        label: 'Complementos',
        fields: [...bools('despenseiro', 'armario'), { kind: 'bool', key: 'cristaleira', item: 'soSeJaPossui' }, ...bools('bancadaEletros', 'fruteira', 'lixeiraEmbutida', 'lixeiraPedal'), { kind: 'bool', key: 'ralo', item: 'loucas' }],
        customItems: true,
        notes: 'observacoes',
      },
    ],
    notes: 'observacoes',
    notesLabel: 'Observações gerais da cozinha',
  },
  'servico.patioServico': {
    path: 'servico.patioServico',
    title: 'Pátio de serviço',
    sections: [
      {
        fields: [
          ...bools('varal'),
          { kind: 'bool', key: 'tanque', item: 'loucas' },
          ...bools('lixeira'),
          { kind: 'bool', key: 'armarioExterno', item: 'soSeJaPossui' },
          { kind: 'qty', key: 'abrigoBotijao', max: 5, unit: 'un.', select: { field: 'tipo', options: ['Alvenaria', 'Metal', 'Madeira'], placeholder: 'Tipo' } },
        ],
      },
    ],
    customItems: true,
    notes: 'observacoes',
  },
  'servico.dependenciaServico': {
    path: 'servico.dependenciaServico',
    title: 'Dependência de serviço',
    sections: [{ fields: bools('banheiroServico', 'quartoServico', 'suiteServico') }],
    customItems: true,
    notes: 'observacoes',
  },

  /* ───────────── SOCIAL ───────────── */
  'social.hallEntrada': {
    path: 'social.hallEntrada',
    title: 'Hall de entrada',
    sections: [{ fields: marked('mobiliario', 'aparador', 'espelho') }],
    customItems: true,
    notes: 'observacoes',
  },
  'social.salaEstar': {
    path: 'social.salaEstar',
    title: 'Sala de estar',
    sections: [
      {
        fields: [
          { kind: 'sofas', key: 'sofa', withToggle: true, item: 'mobiliario' },
          { kind: 'qty', key: 'poltrona', max: 10, item: 'mobiliario' },
          { kind: 'bool', key: 'mesaCentro', item: 'mobiliario' },
          ...marked('eletro', 'homeTheater', 'arCondicionado'),
          { kind: 'select', key: 'tv', options: TV_SIZES, placeholder: 'Polegadas', item: 'eletro' },
        ],
      },
    ],
    customItems: true,
    notes: 'observacoes',
  },
  'social.salaJantar': {
    path: 'social.salaJantar',
    title: 'Sala de jantar',
    sections: [
      {
        fields: [
          // Item 302 (resposta 2 do Pedro): o número ao lado da Mesa passa a ser "lugares" (antes era quantidade de mesas) e gera as
          // cadeiras; dado antigo convertido na leitura (briefingCompat.normalizeLegacySectionData: ≥ 2 vira lugares; 1 fica vazio)
          { kind: 'qty', key: 'mesa', qtyField: 'lugares', unit: 'lugares', select: { field: 'formato', options: MESA_FORMATOS, placeholder: 'Formato' }, item: 'mobiliario', seats: { name: 'cadeira' } },
          // Item 302 (ajuste 1 dos testes do Pedro): a Cristaleira é marcenaria como a da Cozinha — "só se já possui"
          { kind: 'bool', key: 'cristaleira', item: 'soSeJaPossui' },
          ...marked('mobiliario', 'aparador', 'buffet'),
          ...marked('eletro', 'adega', 'miniCervejeira', 'arCondicionado'),
        ],
      },
    ],
    customItems: true,
    notes: 'observacoes',
  },
  'social.homeTheater': {
    path: 'social.homeTheater',
    title: 'Home theater',
    sections: [
      {
        fields: [
          { kind: 'sofas', key: 'sofa', withToggle: true, item: 'mobiliario' },
          { kind: 'text', key: 'assentosEspeciais', placeholder: 'Descreva os assentos…', item: 'mobiliario' },
          { kind: 'select', key: 'tv', options: TV_SIZES, placeholder: 'Polegadas', item: 'eletro' },
          ...marked('eletro', 'telaProjetor', 'sistemaSomAvancado'),
          ...bools('tratamentoAcustico', 'controleIluminacao'),
          { kind: 'bool', key: 'arCondicionado', item: 'eletro' },
        ],
      },
    ],
    customItems: true,
    notes: 'observacoes',
  },
  'social.escritorio': {
    path: 'social.escritorio',
    title: 'Escritório',
    sections: [
      {
        fields: [
          { kind: 'bool', key: 'mesaTrabalho', item: 'mobiliario' },
          { kind: 'qty', key: 'cadeiraEscritorio', max: 10, item: 'mobiliario' },
          { kind: 'qty', key: 'cadeiraCliente', max: 10, item: 'mobiliario' },
          ...marked('soSeJaPossui', 'estantePrateleiras', 'armariosGaveteiros'),
          ...marked('eletro', 'arCondicionado', 'ventilador'),
        ],
      },
    ],
    customItems: true,
    notes: 'observacoes',
  },
  'social.banheiroSocial': {
    path: 'social.banheiroSocial',
    title: 'Banheiro social',
    size: 'md',
    sections: [
      {
        label: 'Reversibilidade',
        fields: [...bools('reversivelSuiteHospedes', 'reversivelEscritorio'), { kind: 'text', key: 'reversivelOutro', field: 'especificacao', placeholder: 'Ex.: lavabo, depósito…' }],
      },
      { label: 'Equipamentos', fields: [...marked('loucas', 'cuba', 'vasoSanitario', 'bide', 'chuveiro'), { kind: 'bool', key: 'toalheiroTermico', item: 'eletro' }, { kind: 'bool', key: 'lavatorioExterno', item: 'loucas', cubaExterna: true }], customItems: true },
      { fields: [{ kind: 'aguaQuente', key: 'aguaQuente' }] },
    ],
    notes: 'observacoes',
  },
  'social.escada': {
    path: 'social.escada',
    title: 'Escada',
    size: 'md',
    sections: [
      { label: 'Tipo', fields: bools('exposta', 'enclausurada', 'iluminacaoNatural') },
      {
        layout: 'grid',
        fields: [
          { kind: 'choice', key: 'posicionamento', options: ['Central', 'Lateral', 'Frontal', 'Posterior'] },
          { kind: 'choice', key: 'formato', options: ['Reta', 'L', 'U', 'Caracol', 'Outro'], outroKey: 'formatoOutro' },
          { kind: 'choice', key: 'estrutura', options: ['Concreto', 'Madeira', 'Metal', 'Outro'], outroKey: 'estruturaOutro' },
          { kind: 'choice', key: 'acabamento', options: ['Madeira', 'Porcelanato', 'Mármore', 'Granito', 'Outro'], outroKey: 'acabamentoOutro' },
          { kind: 'choice', key: 'guardaCorpo', options: ['Vidro', 'Madeira', 'Metal', 'Alvenaria', 'Outro'], outroKey: 'guardaCorpoOutro' },
        ],
      },
      { label: 'Outros itens', fields: [], customItems: true },
    ],
    notes: 'observacoes',
  },
  'social.gourmet': {
    path: 'social.gourmet',
    title: 'Área gourmet',
    size: 'lg',
    tabs: true,
    sections: [
      { beforeTabs: true, intro: [{ kind: 'choice', key: 'layout', label: 'Layout preferido', options: ['Aberta', 'Fechada com porta de vidro'] }], fields: [] },
      { key: 'cubas', label: 'Cubas', fields: cubasFields(), customItems: true, notes: 'observacoes' },
      {
        key: 'acessoriosBancada',
        label: 'Acessórios da bancada',
        fields: [
          { kind: 'select', key: 'calhaUmida', options: ['Retangular', 'Quadrada'], placeholder: 'Tipo', item: 'loucas' },
          ...bools('lixeiraEmbutidaBancada'),
          ...marked('loucas', 'dispenserDetergente', 'escorredor'),
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'churrascoLenha',
        label: 'Churrasco e lenha',
        fields: [
          { kind: 'group', key: 'churrasqueiraAlvenaria', fields: [{ kind: 'measure', key: 'tamanho', label: 'Tamanho', unit: 'cm', placeholder: '80x60', widthClass: 'w-28' }] },
          { kind: 'text', key: 'churrasqueiraGas', field: 'modelo', placeholder: 'Modelo / marca', item: 'eletro' },
          { kind: 'group', key: 'parrilhaArgentina', fields: [{ kind: 'measure', key: 'tamanho', label: 'Tamanho', unit: 'cm', placeholder: '80x60', widthClass: 'w-28' }] },
          { kind: 'select', key: 'fogaoLenha', field: 'bocas', options: BOCAS_2_4_6, placeholder: 'Bocas', numeric: true },
          { kind: 'bool', key: 'fornoLenha' },
          { kind: 'group', key: 'fornoIglu', fields: [{ kind: 'measure', key: 'tamanho', label: 'Tamanho', unit: 'cm', placeholder: '100', widthClass: 'w-28' }] },
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'coccao',
        label: 'Cocção',
        fields: [
          { kind: 'select', key: 'fogao', field: 'bocas', options: BOCAS_4_6, placeholder: 'Bocas', numeric: true, item: 'eletro' },
          { kind: 'select', key: 'fogaoEmbutir', field: 'bocas', options: BOCAS_4_6, placeholder: 'Bocas', numeric: true, item: 'eletro' },
          { kind: 'select', key: 'cooktop', options: ['Indução', 'Gás', 'Elétrico'], placeholder: 'Tipo', select2: { field: 'bocas', options: BOCAS_2_6, placeholder: 'Bocas', numeric: true }, item: 'eletro' },
          ...marked('eletro', 'coifa', 'depurador'),
          { kind: 'select', key: 'forno', options: ['Gás', 'Elétrico'], placeholder: 'Tipo', item: 'eletro' },
          { kind: 'select', key: 'microondas', options: ['Embutido', 'Convencional', 'Nicho'], placeholder: 'Tipo', item: 'eletro' },
          torreQuente,
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'refrigeracao',
        label: 'Refrigeração',
        fields: [
          ...['geladeira', 'geladeiraSide', 'freezerVertical', 'freezerHorizontal', 'cervejeira', 'miniCervejeira', 'adega'].map((key): CatalogField => ({ kind: 'qty', key, max: 3, item: 'eletro' })),
          { kind: 'text', key: 'balcaoRefrigerado', field: 'observacao', placeholder: 'Detalhes…', item: 'eletro' },
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'mobiliarioLayout',
        label: 'Mobiliário e layout',
        fields: [
          {
            kind: 'group',
            key: 'mesa',
            fields: [
              { kind: 'measure', key: 'lugares', label: 'Lugares', unit: 'lugares', numeric: true, placeholder: '4' },
              { kind: 'choice', key: 'formato', label: 'Formato', options: MESA_FORMATOS },
            ],
            item: 'mobiliario',
            seats: { name: 'cadeira' },
          },
          { kind: 'ilha', key: 'ilha', seats: { name: 'banqueta', when: 'incluirMesaBalcao' } },
          { kind: 'ilha', key: 'peninsula', seats: { name: 'banqueta', when: 'incluirMesaBalcao' } },
          { kind: 'qty', key: 'balcao', qtyField: 'lugares', unit: 'lugares', seats: { name: 'banqueta' } },
          { kind: 'bool', key: 'aparador', item: 'mobiliario' },
          { kind: 'bool', key: 'ambienteEstar' },
          { kind: 'select', key: 'tv', field: 'polegadas', options: POLEGADAS, placeholder: 'Polegadas', item: 'eletro' },
        ],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'outrosEquipamentos',
        label: 'Outros equipamentos',
        fields: [...marked('eletro', 'purificadorAgua', 'torreTomada', 'arCondicionado', 'ventiladorTeto'), ...bools('lixeiraEmbutida', 'lixeiraPedal', 'sistemaSomInterno', 'sistemaSomExterno')],
        customItems: true,
        notes: 'observacoes',
      },
      {
        key: 'banheiroApoio',
        label: 'Banheiro de apoio',
        fields: [...marked('loucas', 'cuba', 'vasoSanitario', 'bide', 'chuveiro'), { kind: 'bool', key: 'toalheiroTermico', item: 'eletro' }, { kind: 'bool', key: 'lavatorioExterno', item: 'loucas', cubaExterna: true }],
        customItems: true,
        notes: 'observacoes',
      },
    ],
    notes: 'observacoesGerais',
    notesLabel: 'Observações gerais da área gourmet',
  },
  'social.areaLazer': {
    path: 'social.areaLazer',
    title: 'Área de lazer',
    size: 'md',
    sections: [
      {
        label: 'Piscinas e hidro',
        fields: [
          { kind: 'group', key: 'piscinaAdulta', fields: [{ kind: 'measure', key: 'profundidade', label: 'Profundidade', unit: 'm', placeholder: '1,40', compatUnit: true }] },
          { kind: 'group', key: 'piscinaInfantil', fields: [{ kind: 'measure', key: 'profundidade', label: 'Profundidade', unit: 'm', placeholder: '0,60', compatUnit: true }] },
          { kind: 'bool', key: 'prainha' },
          {
            kind: 'group',
            key: 'hidromassagem',
            fields: [
              { kind: 'measure', key: 'lugares', label: 'Lugares', unit: 'lugares', numeric: true, placeholder: '4' },
              { kind: 'input', key: 'texto', label: 'Descrição', placeholder: 'Modelo, posição…', widthClass: 'w-56' },
            ],
            item: 'loucas',
          },
          { kind: 'text', key: 'formatoPiscina', placeholder: 'Descreva o formato…', widthClass: 'w-48' },
          { kind: 'select', key: 'aquecimento', options: ['Solar', 'Elétrico', { value: 'TrocadorDeCalor', label: 'Trocador de calor' }], placeholder: 'Tipo' },
        ],
      },
      {
        label: 'Deck e paisagismo',
        fields: [
          ...bools('deckMadeira', 'deckConcreto', 'gramado'),
          { kind: 'text', key: 'pergolado', placeholder: 'Função do pergolado…' },
          { kind: 'bool', key: 'duchaExterna', item: 'loucas' },
          ...bools('rede', 'balanco', 'arvoreExistente', 'arvorePlantar'),
        ],
        customItems: true,
      },
    ],
    notes: 'observacoes',
  },

  /* ───────────── PRIVATIVO ───────────── */
  'privativo.mezanino': {
    path: 'privativo.mezanino',
    title: 'Mezanino',
    sections: [
      {
        label: 'Itens e mobiliário',
        intro: [{ kind: 'input', key: 'finalidade', label: 'Finalidade do mezanino', multiline: true, rows: 2, placeholder: 'Ex.: sala de TV, biblioteca, escritório…' }],
        fields: [],
        customItems: true,
      },
    ],
    notes: 'observacoes',
  },
  'privativo.estarIntimo': {
    path: 'privativo.estarIntimo',
    title: 'Estar íntimo',
    sections: [
      { fields: [{ kind: 'sofas', key: 'sofa', item: 'mobiliario' }] },
      {
        label: 'Mobiliário',
        fields: [
          { kind: 'qty', key: 'poltrona', max: 10, item: 'mobiliario' },
          { kind: 'bool', key: 'mesaCentro', item: 'mobiliario' },
          { kind: 'select', key: 'tv', field: 'tamanho', options: TV_SIZES, placeholder: 'Polegadas', item: 'eletro' },
          ...marked('eletro', 'homeTheater', 'arCondicionado', 'frigobar'),
          ...marked('mobiliario', 'tapete', 'movelTv'),
        ],
        customItems: true,
      },
    ],
    notes: 'observacoes',
  },
  'privativo.rouparia': {
    path: 'privativo.rouparia',
    title: 'Roupeiro / rouparia',
    sections: [
      {
        intro: [
          {
            kind: 'choice',
            key: 'tipo',
            label: 'Tipo',
            options: [
              { value: 'ambiente', label: 'Rouparia (ambiente)' },
              { value: 'movel', label: 'Roupeiro (móvel)' },
            ],
          },
        ],
        fields: [],
      },
      {
        label: 'Itens do ambiente',
        when: { key: 'tipo', equals: 'ambiente' },
        fields: [
          { kind: 'bool', key: 'armarioFechado', label: 'Armário com portas' },
          ...bools('prateleirasAbertas', 'cabideiro'),
          { kind: 'bool', key: 'tabuaPassar', label: 'Espaço para tábua' },
          { kind: 'bool', key: 'tanqueApoio', item: 'loucas' },
          { kind: 'bool', key: 'espelho', item: 'mobiliario' },
        ],
      },
      {
        layout: 'grid',
        when: { key: 'tipo', equals: 'movel' },
        fields: [
          {
            kind: 'choice',
            key: 'layoutPortas',
            options: [
              { value: 'abrir', label: 'De abrir' },
              { value: 'correr', label: 'De correr' },
            ],
          },
          { kind: 'measure', key: 'numeroPortas', unit: 'portas', numeric: true, min: 0, placeholder: '4' },
        ],
      },
      { label: 'Outros itens', fields: [], customItems: true },
    ],
    notes: 'observacoes',
  },
  'privativo.banheiro': {
    path: 'privativo.banheiro',
    title: 'Banheiro privativo', // Item 302 (02/11/2026): antes "Banheiro padrão" — só o nome; a chave continua `privativo.banheiro`
    size: 'md',
    sections: [{ label: 'Equipamentos', fields: BANHEIRO_FIELDS, customItems: true }],
    notes: 'observacoes',
  },
  'privativo.suitePrincipal': {
    path: 'privativo.suitePrincipal',
    title: 'Suíte principal',
    size: 'lg',
    tabs: true,
    sections: [
      {
        label: 'Quarto',
        intro: [{ kind: 'input', key: 'pavimento', placeholder: 'Ex.: térreo, 2º pavimento…', widthClass: 'w-64' }],
        groupLabel: 'Cama e mobiliário',
        fields: [
          {
            kind: 'group',
            key: 'cama',
            fields: [
              { kind: 'choice', key: 'tipo', label: 'Tipo', options: CAMA_TIPOS },
              { kind: 'input', key: 'outrasInformacoes', label: 'Detalhes', placeholder: 'Ex.: box, baú, dossel…', widthClass: 'w-56' },
            ],
            item: 'mobiliario',
          },
          { kind: 'select', key: 'tv', options: TV_SIZES, placeholder: 'Polegadas', item: 'eletro' },
          { kind: 'bool', key: 'guardaRoupa', item: 'soSeJaPossui' },
          ...marked('mobiliario', 'movelApoioTv', 'escrivaninha', 'penteadeira', 'comoda', 'poltronaLeitura', 'sofa', 'recamier', 'chaise', 'banco'),
          ...marked('eletro', 'arCondicionado', 'ventiladorTeto'),
        ],
      },
      { label: 'Closet', fields: [{ kind: 'group', key: 'closet', fields: CLOSET_FIELDS, customItems: true, notes: true, notesLabel: 'Observações do closet' }] },
      { label: 'Banheiro', fields: [banheiroGroup('banheiro', 'Banheiro da suíte', 'Observações do banheiro')] },
      { label: 'Varanda', fields: [{ kind: 'group', key: 'varanda', fields: [], notes: true, notesLabel: 'Observações da varanda' }] },
    ],
    customItems: true,
    customItemsLabel: 'Itens adicionais da suíte',
    notes: 'observacoes',
    notesLabel: 'Observações gerais da suíte',
  },
  /** Um dormitório adicional: campos relativos ao item da lista `privativo.dormitoriosAdicionais[n]`. */
  'privativo.dormitorio': {
    path: '',
    title: 'Dormitório',
    size: 'md',
    toggle: false,
    sections: [
      { fields: [{ kind: 'camas', key: 'camas', item: 'mobiliario' }] },
      {
        label: 'Mobiliário',
        fields: [
          { kind: 'select', key: 'tv', field: 'tamanho', options: TV_SIZES_DORM, placeholder: 'Polegadas', item: 'eletro' },
          { kind: 'bool', key: 'movelApoioTv', item: 'mobiliario' },
          { kind: 'bool', key: 'guardaRoupa', item: 'soSeJaPossui' },
          ...marked('mobiliario', 'escrivaninha', 'penteadeira', 'comoda', 'poltronaLeitura', 'camaAuxiliar'),
          ...marked('eletro', 'arCondicionado', 'ventiladorTeto'),
        ],
      },
      {
        fields: [
          { kind: 'group', key: 'closet', fields: CLOSET_FIELDS, customItems: true },
          banheiroGroup('banheiro', 'Banheiro privativo'),
          { kind: 'group', key: 'varanda', label: 'Varanda privativa', fields: [], notes: true },
        ],
      },
    ],
    customItems: true,
    customItemsLabel: 'Itens adicionais do quarto',
    notes: 'observacoes',
  },
};

/* ------------------------------------------------------------------ */
/* Rótulos de VALOR (chave crua → texto legível)                        */
/* ------------------------------------------------------------------ */

export const VALUE_LABELS: Record<string, string> = {
  // Rouparia
  ambiente: 'Rouparia (ambiente)',
  movel: 'Roupeiro (móvel)',
  abrir: 'De abrir',
  correr: 'De correr',
  // Porta de entrada (fachada)
  comum: 'Comum',
  eletronica: 'Eletrônica',
  // Área de lazer
  TrocadorDeCalor: 'Trocador de calor',
  // Automação
  nenhuma: 'Nenhuma (instalação tradicional)',
  basica: 'Básica (dispositivos Wi-Fi / assistente de voz)',
  intermediaria: 'Intermediária (interruptores inteligentes / sistema sem fio)',
  completa: 'Completa / profissional (automação centralizada cabeada)',
  homekit: 'Apple HomeKit',
  alexa: 'Amazon Alexa',
  google: 'Google Home',
  indefinido: 'Não definido',
  // Closet
  'Sem portas': 'Sem portas (aberto)',
};

// As opções {value,label} do catálogo também entram no dicionário de valores
const collectOptionLabels = (fields: CatalogField[]) => {
  fields.forEach((f) => {
    if ('options' in f && Array.isArray(f.options)) {
      f.options.forEach((o) => {
        if (typeof o !== 'string' && !(o.value in VALUE_LABELS)) VALUE_LABELS[o.value] = o.label;
      });
    }
    if (f.kind === 'qty' && f.select) collectOptionLabels([{ kind: 'choice', key: f.select.field, options: f.select.options }]);
    if (f.kind === 'select' && f.select2) collectOptionLabels([{ kind: 'choice', key: f.select2.field, options: f.select2.options }]);
    if (f.kind === 'group') collectOptionLabels(f.fields);
  });
};
Object.values(CATALOG).forEach((card) => card.sections.forEach((s) => collectOptionLabels(s.fields)));

/** Texto legível de um valor gravado; valores não catalogados saem como estão. */
export const valueLabel = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return VALUE_LABELS[text] ?? text;
};

/** Lista de todos os paths (relativos ao card) de um card — para auditoria e testes. */
export const catalogPaths = (card: CatalogCard): string[] => {
  const out: string[] = [];
  const walk = (fields: CatalogField[], base: string) => {
    fields.forEach((f) => {
      if (f.kind === 'customItems') return;
      if (f.kind === 'row') return walk(f.fields, base); // linha de apresentação: mesmo nível
      const p = base ? `${base}.${f.key}` : f.key;
      out.push(p);
      if (f.kind === 'group') walk(f.fields, p);
      if (f.kind === 'qty' && f.children) walk(f.children, p);
      if (f.kind === 'bool' && f.siblingSelect) out.push(base ? `${base}.${f.siblingSelect.key}` : f.siblingSelect.key);
      if (f.kind === 'choice' && f.outroKey) out.push(base ? `${base}.${f.outroKey}` : f.outroKey);
    });
  };
  card.sections.forEach((s) => walk(s.fields, s.key || ''));
  return out;
};

/* ------------------------------------------------------------------ */
/* "Está preenchido?" — indicador ligado nos sub-grupos (rodada 2, item 4) */
/* ------------------------------------------------------------------ */

const filledText = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== '';
const on = (v: any) => v === true || (!!v && typeof v === 'object' && (v.ativo === true || v.ativa === true));

/** Algum campo da lista tem valor no objeto? */
export const catalogFieldsHaveValue = (fields: CatalogField[], obj: any): boolean => {
  if (!obj) return false;
  return fields.some((f) => {
    const v = obj[f.key];
    switch (f.kind) {
      case 'bool':
        return on(v) || (!!f.siblingSelect && filledText(obj[f.siblingSelect.key]));
      case 'qty':
      case 'select':
      case 'text':
      case 'group':
      case 'ilha':
        return on(v);
      case 'measure':
      case 'input':
        return filledText(v);
      case 'choice':
        return Array.isArray(v) ? v.length > 0 : filledText(v);
      case 'sofas':
      case 'camas':
        return Array.isArray(v?.itens) && v.itens.length > 0;
      case 'aguaQuente':
        return !!v && (v.cuba === true || v.duchaHigienica === true);
      case 'customItems':
        return Array.isArray(obj.customItems) && obj.customItems.some((i: any) => i && i.ativo !== false);
      case 'row':
        return catalogFieldsHaveValue(f.fields, obj);
      default:
        return false;
    }
  });
};

/** A seção (aba ou grupo) de um card tem algo preenchido, contando itens personalizados e observações? */
export const catalogSectionHasValue = (section: CatalogSection, cardData: any): boolean => {
  const obj = section.key ? cardData?.[section.key] : cardData;
  if (!obj) return false;
  if (catalogFieldsHaveValue([...(section.intro || []), ...section.fields], obj)) return true;
  if (section.customItems && Array.isArray(obj.customItems) && obj.customItems.some((i: any) => i && i.ativo !== false)) return true;
  const notesKey = section.notes === false ? '' : section.notes || '';
  return !!notesKey && filledText(obj[notesKey]);
};
