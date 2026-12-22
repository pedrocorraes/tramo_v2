/**
 * briefingTemplateData.ts — dados de um briefing NOVO a partir do modelo (Item 264, #36 — R7).
 *
 * Usado nos dois lugares em que um briefing nasce de um modelo, para os dois nascerem iguais:
 * - BriefingForm.loadTemplateConfiguration (briefing novo aberto pela tela);
 * - briefingZipper.injectDraftIntoBriefing (briefing oficial criado no "Fechar Contrato" da proposta,
 *   que depois recebe o rascunho da proposta por cima).
 *
 * Função pura: quem chama busca o modelo (templateService.getTemplateById) e as perguntas aprendidas
 * (learnedQuestionsService.list) e passa os dois para cá.
 */
import { normalizeQuestion } from "../services/learnedQuestionsService.ts";
import { KIT_BANHEIRO_KEY, type KitItem } from "./kitBanheiro.ts";

export interface BriefingQuestion {
  id: string;
  pergunta: string;
  resposta: string;
}

/** O que a montagem usa de cada pergunta aprendida (LearnedQuestion serve). */
export interface LearnedQuestionRef {
  id: string;
  pergunta: string;
}

/**
 * Q-264.3: perguntas fixas do modelo (como o modelo as guardou) + aprendidas daquele modelo
 * (na ordem recebida — mais usadas primeiro), com resposta vazia, sem repetir o mesmo texto
 * (comparação normalizada, igual à coluna pergunta_norm).
 */
export const buildTemplateQuestions = (
  defaults: any | null,
  learned: LearnedQuestionRef[],
): BriefingQuestion[] => {
  const fixed: any[] = defaults?.questionario?.perguntas || [];
  const seen = new Set<string>();
  return [
    ...fixed.map((q: any, index: number) => ({
      id: q.id || `modelo_${index}`,
      pergunta: q.pergunta || q.texto || "",
      resposta: q.resposta || "",
    })),
    ...learned.map((q) => ({
      id: `aprendida_${q.id}`,
      pergunta: q.pergunta,
      resposta: "",
    })),
  ].filter((q) => {
    const norm = normalizeQuestion(q.pergunta);
    if (!norm || seen.has(norm)) return false;
    seen.add(norm);
    return true;
  });
};

/**
 * Aplica o modelo sobre `base` (os dados iniciais do briefing): valores-padrão do modelo com o mesmo
 * merge por setor de sempre (geral, servico, social, privativo, fachada) e o questionário montado por
 * buildTemplateQuestions. Sem modelo (`defaults` nulo), só o questionário (aprendidas, se houver).
 * Não altera `base`.
 */
/** id do dormitório-modelo do construtor */
export const DORMITORIO_MODELO_ID = "template-mock";

/**
 * Item 300 (R4-33): antes, mexer no dormitório-modelo do construtor gravava um dormitório de verdade (id
 * "template-mock") na lista `privativo.dormitoriosAdicionais` do modelo — e todo briefing novo nascia com um
 * "Dormitório Modelo". O dormitório-modelo agora fica em `privativo.dormitorioModelo`. Esta função limpa os modelos
 * antigos: tira o "template-mock" da lista e, se o modelo ainda não tem `dormitorioModelo`, usa-o como tal.
 * Não altera `defaults`.
 */
export const normalizeTemplateDefaults = (defaults: any | null): any | null => {
  const lista: any[] | undefined = defaults?.privativo?.dormitoriosAdicionais;
  if (!Array.isArray(lista) || !lista.some((d) => d?.id === DORMITORIO_MODELO_ID)) return defaults;
  const mock = lista.find((d) => d?.id === DORMITORIO_MODELO_ID);
  return {
    ...defaults,
    privativo: {
      ...defaults.privativo,
      dormitoriosAdicionais: lista.filter((d) => d?.id !== DORMITORIO_MODELO_ID),
      dormitorioModelo: defaults.privativo.dormitorioModelo || mock,
    },
  };
};

const isPlainObject = (v: any) => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Item 302 (ajuste 2 dos testes do Pedro, 02/11/2026): os campos de LUGARES (mesa, ilha, península, balcão) nascem
 * VAZIOS — um modelo salvo pelo construtor guarda o estado inicial antigo (`lugares: 4`, `lugares: 2`, a Mesa da Sala de
 * jantar com `quantidade: 1`), e isso levava o número para o briefing novo. Campo com o chip DESLIGADO no modelo perde o
 * número; com o chip ligado e um número digitado, é um padrão de verdade e fica.
 */
const SEAT_GROUPS: Array<{ path: string[]; fields: string[] }> = [
  { path: ["servico", "cozinha", "mobiliario"], fields: ["mesa", "ilha", "peninsula", "balcao"] },
  { path: ["social", "gourmet", "mobiliarioLayout"], fields: ["mesa", "ilha", "peninsula", "balcao"] },
  { path: ["social", "salaJantar"], fields: ["mesa"] },
];
const clearInactiveSeatDefaults = (defaults: any | null): any | null => {
  if (!isPlainObject(defaults)) return defaults;
  let out = defaults;
  SEAT_GROUPS.forEach(({ path, fields }) => {
    const group = path.reduce((node, k) => (isPlainObject(node) ? node[k] : undefined), out);
    if (!isPlainObject(group)) return;
    let changedGroup: any = null;
    fields.forEach((f) => {
      const field = group[f];
      if (!isPlainObject(field) || field.ativo === true) return;
      const hasNumber = typeof field.lugares === "number" || ("quantidade" in field && field.lugares === undefined);
      if (!hasNumber) return;
      const { quantidade: _q, ...rest } = field;
      changedGroup = { ...(changedGroup || group), [f]: { ...rest, lugares: "" } };
    });
    if (!changedGroup) return;
    // recoloca o grupo no caminho, copiando só os nós do caminho
    const rebuild = (node: any, i: number): any => (i === path.length ? changedGroup : { ...node, [path[i]]: rebuild(node[path[i]], i + 1) });
    out = rebuild(out, 0);
  });
  return out;
};

const deepMerge = (base: any, over: any): any => {
  if (!isPlainObject(base) || !isPlainObject(over)) return over === undefined ? base : over;
  const out: any = { ...base };
  Object.keys(over).forEach((k) => {
    out[k] = deepMerge(base[k], over[k]);
  });
  return out;
};

/**
 * Item 300 (R4-33): um dormitório novo no briefing parte do dormitório-modelo do modelo (valores-padrão marcados no
 * construtor), por cima do dormitório em branco; id, nome e pavimento são sempre os do novo.
 */
export const newDormitorioFromModel = (blank: any, model: any | null | undefined): any => {
  if (!isPlainObject(model)) return blank;
  const copy = JSON.parse(JSON.stringify(model));
  return { ...deepMerge(blank, copy), id: blank.id, nomeDormitorio: blank.nomeDormitorio, pavimento: blank.pavimento };
};

/** Item 302: o que é do CLIENTE nunca vem do modelo — o "já possui" e os vínculos com o card (o construtor não os mostra; é só segurança) */
const stripBriefingOnlyKeys = (defaults: any | null): any | null => {
  if (!defaults || typeof defaults !== 'object') return defaults;
  if (!('jaPossui' in defaults) && !('itensProjeto' in defaults)) return defaults;
  const { jaPossui: _jaPossui, itensProjeto: _itensProjeto, ...rest } = defaults;
  return rest;
};

/**
 * `kit` (Item 302, Parte 5): o kit banheiro do MODELO (kitFromTemplate), copiado para o briefing ao nascer
 * (`data.kitBanheiro` — resposta 1 do Pedro: cópia, como a visibilidade e o olho). Sem `kit`, fica o que vier nos
 * valores-padrão (ou nada).
 */
export const applyTemplateToFormData = (
  base: any,
  rawDefaults: any | null,
  learned: LearnedQuestionRef[],
  kit?: KitItem[],
): any => {
  const defaults = clearInactiveSeatDefaults(stripBriefingOnlyKeys(normalizeTemplateDefaults(rawDefaults)));
  const perguntas = buildTemplateQuestions(defaults, learned);
  const merged = defaults
    ? {
        ...base,
        ...defaults,
        geral: { ...base.geral, ...defaults.geral },
        servico: { ...base.servico, ...defaults.servico },
        social: { ...base.social, ...defaults.social },
        privativo: { ...base.privativo, ...defaults.privativo },
        fachada: { ...base.fachada, ...defaults.fachada },
      }
    : base;
  return {
    ...merged,
    ...(kit ? { [KIT_BANHEIRO_KEY]: kit.map((k) => ({ ...k })) } : {}),
    questionario: { ...(merged.questionario || base.questionario), perguntas },
  };
};
// Item 5 da investigação de 12/2026 (decisão do Pedro, 09/12/2026): o briefing NOVO nasce SEM `itensProjeto` — a
// sincronia com o card "Eletros e mobiliário" fica desligada até alguém usar "Importar itens do briefing" (antes nascia
// com o mapa vazio, ligada). O mapa dos valores-padrão do modelo continua fora (stripBriefingOnlyKeys).
