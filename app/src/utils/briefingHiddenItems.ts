// Item 301 (parte 7, resposta 6 do Pedro) — na leitura e na impressão do briefing, os campos escondidos pelo "olho" dentro
// dos cards (formData.hiddenItems, gravado pelo modelo) também não aparecem — a mesma regra dos cards ocultos (Item 300).
// O caminho do "olho" é o do próprio dado (ou o de um grupo que o contém) — menos nos campos da Fachada escritos à mão e
// nos elementos da Identidade, que têm um caminho próprio: a tabela abaixo diz quais dados cada um esconde. O
// dormitório-modelo (Item 301, parte 4/R4-33) esconde o campo em todos os dormitórios.

/** "olho" com caminho próprio → os caminhos dos dados que ele esconde */
const HIDDEN_ALIASES: Record<string, string[]> = {
  'fachada.estilo.telhado': ['fachada.estilo.telhadoColonial', 'fachada.estilo.telhadoEmbutido'],
  'fachada.estilo.observacoes': ['fachada.estilo.observacoesEstilo'],
  'fachada.coresMateriais.cores': ['fachada.corPrincipal', 'fachada.corDetalhes'],
  'fachada.coresMateriais.observacoes': ['fachada.observacoesMateriais'],
  'fachada.esquadrias.blocoMateriais': ['fachada.esquadrias.material', 'fachada.esquadrias.customMaterials', 'fachada.esquadriasCor'],
  'fachada.esquadrias.cor': ['fachada.esquadriasCor'],
  'fachada.esquadrias.blocoTipos': ['fachada.esquadrias.tipo', 'fachada.esquadrias.customTypes'],
  'fachada.esquadrias.blocoAlturas': ['fachada.alturaPadraoJanela', 'fachada.alturaPeitorilJanela', 'fachada.alturaPeitorilBascula', 'fachada.peitorilBaixo', 'fachada.peitorilVidro'],
  'fachada.esquadrias.observacoes': ['fachada.observacoesEsquadrias'],
  'fachada.portaEntrada.blocoMateriais': ['fachada.portaEntrada.materiais', 'fachada.portaEntrada.customMaterials'],
  'fachada.portaEntrada.blocoConfig': ['fachada.portaEntrada.configuracao', 'fachada.portaEntrada.customConfig'],
  'fachada.portaEntrada.blocoDetalhes': ['fachada.portaAltura', 'fachada.portaLargura', 'fachada.portaFechadura', 'fachada.portaPuxador'],
  'fachada.portaEntrada.observacoes': ['fachada.observacoesPorta'],
  'fachada.elementosFachada.blocoEstruturas': ['fachada.elementosFachada.estruturas', 'fachada.elementosFachada.customEstruturas'],
  'fachada.elementosFachada.blocoPaisagismo': ['fachada.elementosFachada.paisagismo', 'fachada.elementosFachada.customPaisagismo'],
  'fachada.elementosFachada.blocoGuardaCorpo': ['fachada.elementosFachada.guardaCorpo', 'fachada.elementosFachada.customGuardaCorpo'],
  'fachada.elementosFachada.observacoes': ['fachada.observacoesElementos'],
  'fachada.iluminacao.blocoTipos': ['fachada.iluminacao.tipos', 'fachada.iluminacao.customTipos'],
  'fachada.iluminacao.blocoTemperatura': ['fachada.iluminacao.temperatura'],
  'fachada.iluminacao.observacoes': ['fachada.observacoesIluminacao'],
};

const DORM_MODEL = 'privativo.dormitorioModelo.';

/** "privativo.dormitoriosAdicionais[0].tv" → ['privativo', 'dormitoriosAdicionais', 0, 'tv'] */
const tokens = (path: string): (string | number)[] =>
  path.split('.').flatMap((part) => {
    const m = /^([^[]+)((?:\[\d+\])+)$/.exec(part);
    if (!m) return [part];
    return [m[1], ...Array.from(m[2].matchAll(/\[(\d+)\]/g)).map((x) => Number(x[1]))];
  });

const deletePath = (root: any, path: string) => {
  const ts = tokens(path);
  let cur = root;
  for (let i = 0; i < ts.length - 1; i++) {
    if (cur == null || typeof cur !== 'object') return;
    cur = cur[ts[i] as any];
  }
  if (cur && typeof cur === 'object') delete cur[ts[ts.length - 1] as any];
};

/** Os caminhos de dado que um "olho" esconde */
const expand = (hidden: string, data: any): string[] => {
  if (HIDDEN_ALIASES[hidden]) return HIDDEN_ALIASES[hidden];
  if (hidden.startsWith('identidadeEstetica.elementos.')) return [`identidadeEstetica.${hidden.slice('identidadeEstetica.elementos.'.length)}`];
  if (hidden.startsWith(DORM_MODEL)) {
    const rest = hidden.slice(DORM_MODEL.length);
    const n = Array.isArray(data?.privativo?.dormitoriosAdicionais) ? data.privativo.dormitoriosAdicionais.length : 0;
    return Array.from({ length: n }, (_, i) => `privativo.dormitoriosAdicionais[${i}].${rest}`);
  }
  return [hidden];
};

/**
 * Cópia do dado de UM setor sem os campos escondidos pelo "olho" (`hiddenItems` do briefing). Sem nada escondido naquele
 * setor, devolve o próprio dado (sem copiar).
 */
export const stripHiddenSectionData = (sectionId: string, sectionData: any, hiddenItems?: string[] | null): any => {
  if (!sectionData || !Array.isArray(hiddenItems) || hiddenItems.length === 0) return sectionData;
  const relevant = hiddenItems.filter((h) => typeof h === 'string' && h.startsWith(`${sectionId}.`));
  if (relevant.length === 0) return sectionData;
  const root: any = { [sectionId]: JSON.parse(JSON.stringify(sectionData)) };
  relevant.forEach((h) => expand(h, root).forEach((p) => deletePath(root, p)));
  return root[sectionId];
};
