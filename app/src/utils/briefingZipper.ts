/**
 * briefingZipper.ts — O Efeito Zíper (Fase 4)
 *
 * Responsabilidade: No momento do "Fechar Contrato", pegar o rascunho de vendas
 * (briefing_draft em project_proposals) e injetá-lo no Briefing Oficial
 * (coluna `data` na tabela `briefings`), respeitando a Matriz Tramo canônica.
 *
 * REGRAS SAGRADAS:
 * - Nunca bloqueia o fechamento de contrato (falha vira resultado `error`, com console.error)
 * - Merge não-destrutivo: só ativa ambientes com _included === true
 * - Ambientes customizados (isCustom) ganham chave dinâmica em sectorData
 * - Área útil total é injetada em geral.projetoInfo.metragemCasa
 * - Template de Briefing lido de project_proposals (escolhido no Momento Zero — Clients.tsx)
 * - Briefing que já existe: só completa o que está vazio; com 2+ briefings, não mexe (Item 265, #54/BUG-29)
 */

import { sessionService } from "../services/sessionService.ts";
import { proposalService } from "../services/proposalService.ts";
import { briefingService } from "../services/briefingService.ts";
import { emptyInstalacoes } from "./briefingLabels.ts";
import { templateService, withDefaultVisibility } from "../services/templateService.ts";
import { learnedQuestionsService } from "../services/learnedQuestionsService.ts";
import { applyTemplateToFormData } from "./briefingTemplateData.ts";
import { kitFromTemplate } from "./kitBanheiro.ts";
import { computeGrossArea, readDraftRates, stripRatesSector } from "./areaTotal.ts";

// ============================================================================
// TYPES (espelham ProposalBriefingCard — copiados para evitar import circular)
// ============================================================================
interface BriefingDraftRoom {
  id: string;
  canonicalKey?: string;
  label: string;
  area: number | "";
  _included: boolean;
  isCustom?: boolean;
  subRooms?: BriefingDraftRoom[];
}

interface BriefingDraftSector {
  sectorKey: "servico" | "social" | "privativo" | "__taxas"; // Item 272.16: '__taxas' guarda as taxas (areaTotal.ts)
  label: string;
  rooms: BriefingDraftRoom[];
}

// Item 272.16: metragem da casa pela regra única em cascata (soma × (1 + circulação) × (1 + paredes)) e a composição ao lado
const writeMetragem = (projetoInfo: any, netArea: number, draft: BriefingDraftSector[]) => {
  const rates = readDraftRates(draft);
  const total = String(computeGrossArea(netArea, rates.circulationPct, rates.wallsPct).toFixed(1));
  projetoInfo.metragemCasa = total; // a área atual — editável depois, como sempre
  projetoInfo.estimativaPreDimensionamento = total; // Item 272.20: a referência fixa da proposta (não acompanha a edição)
  projetoInfo.areaUtilAmbientes = String(netArea.toFixed(1));
  projetoInfo.taxaCirculacao = String(rates.circulationPct);
  projetoInfo.taxaParedes = String(rates.wallsPct);
};

// ============================================================================
// MATRIZ BASE COMPLETA — espelha EXATAMENTE o useState de BriefingForm.tsx
// CRÍTICO: deve conter TODAS as raízes (geral, servico, social, privativo, fachada, etc.)
// para não crashar a tela oficial do Briefing no futuro.
// ============================================================================
export const generateInitialFormData = (): any => ({
  geral: {
    topografia: "",
    dimensoesFrente: "",
    dimensoesFundos: "",
    dimensoesLatDir: "",
    dimensoesLatEsq: "",
    metragemLote: "",
    recuoFrontal: "",
    recuoFundos: "",
    recuoLaterais: "",
    posicaoSol: "",
    obsTerreno: "",
    qtdPavimentos: "",
    metragemCasa: "",
    estiloArquitetonico: "",
    alturaPeDireito: "",
    peDireitoDuplo: false,
    ambientePeDireitoDuplo: "",
    nivelCasa: "",
    nivelGaragem: "",
    nivelAreaGourmet: "",
    nivelDeck: "",
    nivelJardim: "",
    sistemaAquecimento: [],
    sistemaAquecimentoCustom: [],
    climatizacao: [],
    climatizacaoCustom: [],
    elementosTecnicos: [],
    automacao: {
      ativo: false,
      nivelAutomacao: "",
      itensAutomacao: {
        iluminacao: {
          onOffSimples: false,
          dimerizacao: false,
          cenasIluminacao: false,
          sensoresPresenca: false,
        },
        controleSolar: {
          cortinasMotorizadas: false,
          persianasMotorizadas: false,
          toldosExternos: false,
        },
        climatizacao: {
          arCondicionadoIntegrado: false,
          pisoAquecido: false,
          toalheiroTermico: false,
          ventiladoresTeto: false,
        },
        audioVideo: {
          homeTheaterIntegrado: false,
          somAmbiente: false,
          liftTvProjetor: false,
        },
        seguranca: {
          fechaduraDigital: false,
          videoPorteiro: false,
          cftv: false,
          sensoresAbertura: false,
        },
        areaExterna: {
          irrigacaoAutomatizada: false,
          piscina: false,
          aspiracaoCentral: false,
        },
      },
      customItems: [],
      formasControle: {
        aplicativoCelular: false,
        comandoVoz: false,
        interruptoresKeypads: false,
        tabletsParede: false,
      },
      ecossistema: "",
      infraestrutura: {
        redeConectividade: {
          casaGrandePorte: false,
          pontosRedeTetoAP: false,
          redeCabeadaEstruturada: false,
        },
        rackCentral: {
          armarioTecnicoSimples: false,
          rackDedicadoVentilado: false,
          localIndefinido: false,
        },
      },
      observacoesTecnicas: "",
    },
    instalacoes: emptyInstalacoes(),
    observacoes: "",
  },
  servico: {
    garagem: {
      ativo: false,
      carro: { ativo: false, quantidade: 1 },
      moto: { ativo: false, quantidade: 1 },
      bicicleta: { ativo: false, quantidade: 1 },
      armario: false,
      observacoes: "",
      customItems: [],
    },
    deposito: {
      ativo: false,
      prateleiraAberta: false,
      armarioFechado: false,
      ventilacaoNatural: false,
      espacoGeladeira: false,
      observacoes: "",
      customItems: [],
    },
    lavanderia: {
      ativo: false,
      tipoLavanderia: "",
      tipoAbertura: "",
      tanque: { ativo: false, quantidade: 1, tipoAbertura: "" },
      maquinaLavar: {
        ativo: false,
        quantidade: 1,
        tipoAbertura: "",
        abertura: "",
      },
      maquinaSecar: {
        ativo: false,
        quantidade: 1,
        tipoAbertura: "",
        abertura: "",
      },
      maquinaLavaEseca: false,
      maquinaLavaEsecaAbertura: "",
      cabideiro: false,
      vassoureiro: false,
      armario: false,
      cestoRoupaLimpa: false,
      cestoRoupaSuja: false,
      varal: false,
      tabuaPassar: { ativo: false, tipo: "" },
      lixeira: { ativo: false, tipo: "" },
      observacoes: "",
      customItems: [],
    },
    cozinha: {
      ativo: false,
      cubas: {
        cubaInox: { ativo: false, quantidade: 1 },
        cubaInoxDupla: { ativo: false, quantidade: 1 },
        cubaEsculpida: { ativo: false, quantidade: 1 },
        farmSink: { ativo: false, quantidade: 1 },
        aguaQuente: false,
        triturador: false,
        customItems: [],
        observacoes: "",
      },
      acessoriosBancada: {
        calhaUmida: { ativo: false, tipo: "" },
        lixeiraEmbutida: false,
        dispenserDetergente: false,
        escorredor: { ativo: false, tipo: "" },
        customItems: [],
        observacoes: "",
      },
      refrigeracao: {
        geladeira: { ativo: false, quantidade: 1 },
        geladeiraside: { ativo: false, quantidade: 1 },
        freezer: { ativo: false, quantidade: 1 },
        customItems: [],
        observacoes: "",
      },
      coccao: {
        fogao: { ativo: false, bocas: 4 },
        fogaoEmbutir: { ativo: false, bocas: 4 },
        cooktop: { ativo: false, tipo: "", bocas: 4 },
        forno: { ativo: false, tipo: "" },
        microondas: { ativo: false, tipo: "" },
        torreQuente: {
          ativo: false,
          forno: false,
          microondas: false,
          outros: "",
        },
        customItems: [],
        observacoes: "",
      },
      mobiliario: {
        mesa: { ativo: false, lugares: '' },
        ilha: {
          ativo: false,
          funcao: "",
          incluirMesaBalcao: false,
          lugares: '',
          altura: "",
        },
        peninsula: {
          ativo: false,
          funcao: "",
          incluirMesaBalcao: false,
          lugares: '',
          altura: "",
        },
        balcao: { ativo: false, lugares: '' },
        customItems: [],
        observacoes: "",
      },
      outrosEquipamentos: {
        lavaLoucas: false,
        purificadorAgua: false,
        cafeteria: false,
        airFryer: false,
        tv: false,
        torreTomada: false,
        arCondicionado: false,
        customItems: [],
        observacoes: "",
      },
      complementos: {
        despenseiro: false,
        armario: false,
        cristaleira: false,
        bancadaEletros: false,
        fruteira: false,
        lixeiraEmbutida: false,
        lixeiraPedal: false,
        ralo: false,
        customItems: [],
        observacoes: "",
      },
      observacoes: "",
    },
    despensa: {
      ativo: false,
      prateleiraAberta: false,
      armarioFechado: false,
      ventilacaoNatural: false,
      espacoGeladeira: false,
      observacoes: "",
      customItems: [],
    },
    patioServico: {
      ativo: false,
      varal: false,
      tanque: false,
      lixeira: false,
      armarioExterno: false,
      abrigoBotijao: { ativo: false, tipo: "", quantidade: 1 },
      observacoes: "",
      customItems: [],
    },
    dependenciaServico: {
      ativo: false,
      banheiroServico: false,
      quartoServico: false,
      suiteServico: false,
      observacoes: "",
      customItems: [],
    },
    ambientesCustomizados: [],
  },
  social: {
    hallEntrada: {
      ativo: false,
      aparador: false,
      espelho: false,
      customItems: [],
      observacoes: "",
    },
    salaEstar: {
      ativo: false,
      sofa: { ativo: false, itens: [] },
      poltrona: { ativo: false, quantidade: 1 },
      mesaCentro: false,
      tv: { ativo: false, polegadas: "" },
      homeTheater: false,
      arCondicionado: false,
      customItems: [],
      observacoes: "",
    },
    salaJantar: {
      ativo: false,
      mesa: { ativo: false, lugares: '', formato: "" },
      cristaleira: false,
      aparador: false,
      buffet: false,
      adega: false,
      miniCervejeira: false,
      arCondicionado: false,
      customItems: [],
      observacoes: "",
    },
    homeTheater: {
      ativo: false,
      sofa: { ativo: false, itens: [] },
      assentosEspeciais: { ativo: false, observacao: "" },
      tv: { ativo: false, polegadas: "" },
      telaProjetor: false,
      sistemaSomAvancado: false,
      tratamentoAcustico: false,
      controleIluminacao: false,
      arCondicionado: false,
      customItems: [],
      observacoes: "",
    },
    escritorio: {
      ativo: false,
      mesaTrabalho: false,
      cadeiraEscritorio: { ativo: false, quantidade: 1 },
      cadeiraCliente: { ativo: false, quantidade: 1 },
      estantePrateleiras: false,
      armariosGaveteiros: false,
      arCondicionado: false,
      ventilador: false,
      customItems: [],
      observacoes: "",
    },
    banheiroSocial: {
      ativo: false,
      reversivelSuiteHospedes: false,
      reversivelEscritorio: false,
      reversivelOutro: { ativo: false, especificacao: "" },
      aguaQuente: { cuba: false, duchaHigienica: false },
      cuba: false,
      vasoSanitario: false,
      bide: false,
      chuveiro: false,
      toalheiroTermico: false,
      lavatorioExterno: false,
      customItems: [],
      observacoes: "",
    },
    escada: {
      ativo: false,
      exposta: false,
      enclausurada: false,
      iluminacaoNatural: false,
      posicionamento: "",
      estrutura: "",
      estruturaOutro: "",
      acabamento: "",
      acabamentoOutro: "",
      formato: "",
      formatoOutro: "",
      guardaCorpo: "",
      guardaCorpoOutro: "",
      customItems: [],
      observacoes: "",
    },
    gourmet: {
      ativo: false,
      layout: "",
      observacoesGerais: "",
      customItems: [],
    },
    areaLazer: {
      ativo: false,
      piscinaAdulta: { ativo: false, profundidade: "" },
      piscinaInfantil: { ativo: false, profundidade: "" },
      prainha: false,
      hidromassagem: { ativo: false, texto: "" },
      formatoPiscina: { ativo: false, texto: "" },
      aquecimento: { ativo: false, tipo: "" },
      deckMadeira: false,
      deckConcreto: false,
      gramado: false,
      pergolado: { ativo: false, texto: "" },
      duchaExterna: false,
      rede: false,
      balanco: false,
      arvoreExistente: false,
      arvorePlantar: false,
      customItems: [],
      observacoes: "",
    },
    ambientesCustomizados: [],
  },
  privativo: {
    mezanino: {
      ativo: false,
      finalidade: "",
      observacoes: "",
      customItems: [],
    },
    estarIntimo: {
      ativo: false,
      sofa: false,
      poltrona: { ativo: false, quantidade: 1 },
      mesaCentro: false,
      tv: { ativo: false, polegadas: "" },
      homeTheater: false,
      arCondicionado: false,
      customItems: [],
      observacoes: "",
    },
    rouparia: {
      ativo: false,
      tipo: "",
      armarioFechado: false,
      prateleirasAbertas: false,
      cabideiro: false,
      tabuaPassar: false,
      layoutPortas: "",
      numeroPortas: 2,
      customItems: [],
      observacoes: "",
    },
    banheiro: {
      ativo: false,
      cuba: { ativo: false, quantidade: 1 },
      vaso: { ativo: false, quantidade: 1, cabineReservada: false },
      chuveiro: { ativo: false, quantidade: 1 },
      aguaQuente: { cuba: false, duchaHigienica: false },
      bide: false,
      hidromassagem: false,
      banheiraImersao: false,
      customItems: [],
      observacoes: "",
    },
    suitePrincipal: {
      ativo: false,
      pavimento: "",
      cama: { ativo: false, tipo: "", outrasInformacoes: "" },
      tv: { ativo: false, tamanho: "" },
      movelApoioTv: false,
      escrivaninha: false,
      penteadeira: false,
      comoda: false,
      poltronaLeitura: false,
      sofa: false,
      recamier: false,
      chaise: false,
      banco: false,
      arCondicionado: false,
      ventiladorTeto: false,
      varanda: { ativa: false, observacoes: "" },
      closet: {
        ativo: false,
        layoutPortas: "",
        ilhaCentral: false,
        sapateira: false,
        espelhoCorpoInteiro: false,
        penteadeira: false,
        customItems: [],
        observacoes: "",
      },
      banheiro: {
        ativo: false,
        cuba: { ativo: false, quantidade: 1 },
        vaso: { ativo: false, quantidade: 1, cabineReservada: false },
        bide: false,
        chuveiro: { ativo: false, quantidade: 1 },
        aguaQuente: { cuba: false, duchaHigienica: false },
        hidromassagem: false,
        banheiraImersao: false,
        customItems: [],
        observacoes: "",
      },
      customItems: [],
      observacoes: "",
    },
    dormitoriosAdicionais: [],
    ambientesCustomizados: [],
  },
  fachada: {
    estiloPrincipal: "",
    estiloOutro: "",
    volumetria: "",
    telhadoColonial: false,
    telhadoEmbutido: false,
    observacoesEstilo: "",
    corPrincipal: "",
    corDetalhes: "",
    materiais: {},
    materiaisOutro: "",
    observacoesMateriais: "",
    esquadriasMaterial: "",
    esquadriasMaterialOutro: "",
    esquadriasCor: "",
    alturaEsquadrias: "",
    esquadriasTipo: {},
    peitorilBaixo: false,
    peitorilVidro: false,
    observacoesEsquadrias: "",
    portaMaterial: "",
    portaMaterialOutro: "",
    portaConfiguracao: "",
    portaComplementos: {},
    portaAltura: "",
    portaLargura: "",
    portaCor: "",
    portaPuxador: "",
    portaFechadura: "",
    observacoesPorta: "",
    estruturas: {},
    paisagismo: {},
    guardaCorpo: {},
    outrosElementos: "",
    observacoesElementos: "",
    iluminacaoTipos: {},
    iluminacaoTemperatura: "",
    observacoesIluminacao: "",
  },
  identidadeEstetica: {
    piso: "",
    rodape: "",
    portasInternas: "",
    gesso: "",
    iluminacao: "",
    cortinas: "",
    coresParedes: "",
    pedras: "",
    acabamentosRalos: "",
    marcenaria: "",
    customItems: [],
    observacoes: "",
  },
  questionario: {
    perguntas: [] as Array<{ id: string; pergunta: string; resposta: string }>,
  },
});

// ============================================================================
// Item 271.4 (BUG-28): ambiente personalizado da proposta vai para `<setor>.ambientesCustomizados` — o formato que o
// formulário (AmbientesCustomizadosCard), a leitura e a impressão leem — casando pelo nome com os que o modelo já
// trouxe. A chave dinâmica `<setor>[<id>] = { nomePersonalizado }`, que nenhuma tela lia, deixa de ser gravada.
// ============================================================================
const normalizeEnvName = (v: unknown): string =>
  String(v ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Cria (ou ativa/completa) o ambiente personalizado no setor. Devolve true quando mudou algo. */
const upsertCustomEnvironment = (sectorData: any, label: string, area: number, onlyIfMissing: boolean): boolean => {
  if (!Array.isArray(sectorData.ambientesCustomizados)) sectorData.ambientesCustomizados = [];
  const list: any[] = sectorData.ambientesCustomizados;
  const existing = list.find((e) => normalizeEnvName(e?.nome) === normalizeEnvName(label));
  if (existing) {
    if (onlyIfMissing) return false;
    let changed = false;
    if (existing.ativo === false) { existing.ativo = true; changed = true; }
    if (area > 0 && (existing.area === undefined || existing.area === null || existing.area === "")) { existing.area = area; changed = true; }
    return changed;
  }
  list.push({ id: crypto.randomUUID(), nome: label, ativo: true, area: area > 0 ? area : "", itens: [], observacoes: "", customItems: [] });
  return true;
};

// ============================================================================
// MERGE — O coração do Efeito Zíper
// ============================================================================
export const mergeDraftIntoFormData = (
  draft: BriefingDraftSector[],
  baseFormData: any,
): any => {
  // Deep clone seguro — nunca mutamos o original
  const result = JSON.parse(JSON.stringify(baseFormData));

  // Acumulador para a área útil total → será injetada em geral.metragemCasa
  let totalNetArea = 0;

  for (const sector of stripRatesSector(draft)) {
    // Mapeia sectorKey → chave do formData
    // 'servico' → result.servico | 'social' → result.social | 'privativo' → result.privativo
    const sectorData = result[sector.sectorKey];
    if (!sectorData) continue;

    for (const room of sector.rooms) {
      if (!room._included) continue;

      const roomArea = typeof room.area === "number" ? room.area : 0;
      totalNetArea += roomArea;

      // ── Dormitório adicional: push no array ───────────────────────────
      if (room.canonicalKey === "dormitoriosAdicionais") {
        const dormObj: any = {
          id: crypto.randomUUID(), // OBRIGATÓRIO: evita Warning de key no React
          ativo: true,
          area: roomArea,
          label: room.label,
        };
        if (room.subRooms) {
          for (const sub of room.subRooms) {
            if (sub._included && sub.canonicalKey) {
              const subArea = typeof sub.area === "number" ? sub.area : 0;
              totalNetArea += subArea;
              dormObj[sub.canonicalKey] = { ativo: true, area: subArea };
            }
          }
        }
        result.privativo.dormitoriosAdicionais.push(dormObj);
        continue;
      }

      // ── Ambiente customizado (sem canonicalKey): entra em ambientesCustomizados (Item 271.4) ─
      if (room.isCustom || !room.canonicalKey) {
        upsertCustomEnvironment(sectorData, room.label, roomArea, false);
        continue;
      }

      // ── Caso geral: ativa pelo canonicalKey ───────────────────────────
      if (sectorData[room.canonicalKey] !== undefined) {
        sectorData[room.canonicalKey].ativo = true;
        if (roomArea > 0) sectorData[room.canonicalKey].area = roomArea;
      }

      // ── subRooms (Banheiro e Closet da Suíte) ────────────────────────
      if (room.subRooms) {
        for (const sub of room.subRooms) {
          if (!sub._included || !sub.canonicalKey) continue;
          const subArea = typeof sub.area === "number" ? sub.area : 0;
          totalNetArea += subArea;
          const parentNode = sectorData[room.canonicalKey];
          if (parentNode && parentNode[sub.canonicalKey] !== undefined) {
            parentNode[sub.canonicalKey].ativo = true;
            if (subArea > 0) parentNode[sub.canonicalKey].area = subArea;
          }
        }
      }
    }
  }

  // ── Cereja do bolo: injeta área útil total em geral.projetoInfo.metragemCasa ─
  // PATH CORRETO confirmado em ProjetoInfoCard.tsx linha 35:
  // renderInput('Metragem Estimada (m²)', 'geral.projetoInfo.metragemCasa', ...)
  if (totalNetArea > 0) {
    if (!result.geral.projetoInfo) result.geral.projetoInfo = {};
    writeMetragem(result.geral.projetoInfo, totalNetArea, draft); // Item 272.16: total com as taxas, não só a soma
  }

  return result;
};

// ============================================================================
// COMPLETAR — briefing que já existe (Item 265, #54 / BUG-29, Q-54.2)
// Só preenche o que está vazio: liga o ambiente marcado que está desligado (e cria o nó dele a partir
// do formulário inicial se o briefing antigo não o tiver), grava a área onde não há, a metragem só se
// vazia, os dormitórios adicionais só se a lista estiver vazia e o ambiente personalizado só se a chave
// não existir (o formato certo dele é o #55/BUG-28). Nada é apagado nem trocado.
// ============================================================================
const isEmptyValue = (value: unknown): boolean =>
  value === undefined || value === null || value === "" || value === 0;

export const completeBriefingWithDraft = (
  draft: BriefingDraftSector[],
  existingData: any,
): { data: any; changes: number } => {
  const initial = generateInitialFormData();
  // Deep clone seguro — nunca mutamos o original
  const result = existingData ? JSON.parse(JSON.stringify(existingData)) : initial;
  let changes = 0;
  let totalNetArea = 0;
  const newDorms: any[] = [];

  const fillNode = (node: any, area: number) => {
    if (!node || typeof node !== "object") return;
    if (node.ativo !== true) {
      node.ativo = true;
      changes++;
    }
    if (area > 0 && isEmptyValue(node.area)) {
      node.area = area;
      changes++;
    }
  };

  for (const sector of stripRatesSector(draft)) {
    // setor ausente num briefing antigo = setor vazio
    if (!result[sector.sectorKey]) result[sector.sectorKey] = initial[sector.sectorKey];
    const sectorData = result[sector.sectorKey];

    for (const room of sector.rooms) {
      if (!room._included) continue;

      const roomArea = typeof room.area === "number" ? room.area : 0;
      totalNetArea += roomArea;

      // ── Dormitório adicional: entra só se o briefing ainda não tem nenhum ─
      if (room.canonicalKey === "dormitoriosAdicionais") {
        const dormObj: any = {
          id: crypto.randomUUID(),
          ativo: true,
          area: roomArea,
          label: room.label,
        };
        for (const sub of room.subRooms ?? []) {
          if (sub._included && sub.canonicalKey) {
            const subArea = typeof sub.area === "number" ? sub.area : 0;
            totalNetArea += subArea;
            dormObj[sub.canonicalKey] = { ativo: true, area: subArea };
          }
        }
        newDorms.push(dormObj);
        continue;
      }

      // ── Ambiente personalizado: só se ainda não existe pelo nome (Item 271.4) ─
      if (room.isCustom || !room.canonicalKey) {
        if (upsertCustomEnvironment(sectorData, room.label, roomArea, true)) changes++;
        continue;
      }

      // ── Caso geral e subRooms (Banheiro e Closet da Suíte) ────────────
      // Briefing antigo sem a chave do ambiente (ou do sub-ambiente): o nó nasce do formulário
      // inicial — é um acréscimo, nada do que existe é apagado.
      if (sectorData[room.canonicalKey] === undefined && initial[sector.sectorKey]?.[room.canonicalKey] !== undefined) {
        sectorData[room.canonicalKey] = initial[sector.sectorKey][room.canonicalKey];
      }
      const node = sectorData[room.canonicalKey];
      if (node !== undefined) fillNode(node, roomArea);
      for (const sub of room.subRooms ?? []) {
        if (!sub._included || !sub.canonicalKey) continue;
        const subArea = typeof sub.area === "number" ? sub.area : 0;
        totalNetArea += subArea;
        if (node && typeof node === "object" && node[sub.canonicalKey] === undefined) {
          const initialSub = initial[sector.sectorKey]?.[room.canonicalKey]?.[sub.canonicalKey];
          if (initialSub !== undefined) node[sub.canonicalKey] = initialSub;
        }
        if (node && node[sub.canonicalKey] !== undefined) fillNode(node[sub.canonicalKey], subArea);
      }
    }
  }

  if (newDorms.length > 0) {
    if (!result.privativo) result.privativo = initial.privativo;
    const current = result.privativo.dormitoriosAdicionais;
    if (!Array.isArray(current) || current.length === 0) {
      result.privativo.dormitoriosAdicionais = newDorms;
      changes += newDorms.length;
    }
  }

  // metragem da proposta só se o briefing ainda não tem
  if (totalNetArea > 0) {
    if (!result.geral) result.geral = initial.geral;
    if (!result.geral.projetoInfo) result.geral.projetoInfo = {};
    if (isEmptyValue(result.geral.projetoInfo.metragemCasa)) {
      writeMetragem(result.geral.projetoInfo, totalNetArea, draft); // Item 272.16
      changes++;
    }
  }

  return { data: result, changes };
};

// ============================================================================
// ORQUESTRADOR — chamado no "Fechar Contrato" (ProposalDetailsView), depois de a proposta fechar.
// Item 265 (#54 / BUG-29): nunca sobrescreve um briefing. 0 briefings → cria como briefing novo do
// modelo (Item 264, R7); 1 → completa só o vazio; 2+ → não mexe (Q-265.2). Devolve o que fez
// (o modal mostra) e nunca lança — falha aqui não desfaz o contrato já fechado.
// ============================================================================
export type ZipperOutcome = "created" | "completed" | "no_draft" | "multiple" | "error";

export interface ZipperResult {
  outcome: ZipperOutcome;
  briefingId?: string;
  /** campos preenchidos no briefing que já existia ("completed") */
  changes?: number;
  /** quantos briefings o projeto tem ("multiple": 2 ou mais — nada é criado nem alterado; Item 302, Parte 1) */
  briefingCount?: number;
  error?: string;
}

const zipperError = (message: string, err?: unknown): ZipperResult => {
  console.error(`❌ [ZIPPER] ${message}`, err ?? "");
  const detail = (err as { message?: unknown } | null)?.message;
  return {
    outcome: "error",
    error: typeof detail === "string" && detail.trim() ? `${message} ${detail}` : message,
  };
};

export const injectDraftIntoBriefing = async (
  projectId: string,
): Promise<ZipperResult> => {
  try {
    // 1. Busca o rascunho de vendas + o template escolhido no Momento Zero
    const { data: proposalData, error: proposalError } = await proposalService.getBriefingDraftState(projectId);
    if (proposalError) return zipperError("Erro ao ler o rascunho da proposta.", proposalError);

    const draft = proposalData?.briefing_draft;
    if (!draft || !Array.isArray(draft) || draft.length === 0) {
      return { outcome: "no_draft" };
    }

    // Template de briefing lido do banco (Momento Zero), com fallback seguro
    const briefingTemplate = {
      id: (proposalData?.briefing_template_id as string) || "",
      name:
        (proposalData?.briefing_template_name as string) ||
        "Residencial Completo (Padrão)",
    };

    // 2. Escritório (multi-tenant) — vem da sessão
    const officeId = await sessionService.getOfficeId();
    if (!officeId) return zipperError("Escritório não encontrado.");

    // 3. Briefings do projeto — lista, não .maybeSingle() (com 2+, o erro dele virava "não existe" e criava outro)
    const listRes = await briefingService.getBriefingsByProject(projectId);
    if (!listRes.success) return zipperError("Erro ao ler os briefings do projeto.", { message: listRes.error });
    const briefings = listRes.data ?? [];

    const count = briefings?.length ?? 0;
    // Item 302 (Parte 1, regra 15 do Pedro): um briefing por projeto — com 2 ou mais, o Fechar Contrato NÃO cria outro
    // nem altera os que existem (antes, Item 274.2, criava um "principal" ao lado deles); o Pedro resolve à mão
    if (count > 1) {
      console.warn(`⚠️ [ZIPPER] O projeto tem ${count} briefings — nenhum foi criado nem alterado (um briefing por projeto).`);
      return { outcome: "multiple", briefingCount: count };
    }

    if (briefings && count === 1) {
      // 4a. Já existe: completa só o vazio (Q-54.2)
      const existing = briefings[0];
      const { data: completed, changes } = completeBriefingWithDraft(
        draft as BriefingDraftSector[],
        existing.data,
      );
      if (changes > 0) {
        const updateRes = await briefingService.updateBriefing(existing.id, completed);
        if (!updateRes.success) return zipperError("Erro ao completar o briefing existente.", { message: updateRes.error });
      }
      return { outcome: "completed", briefingId: existing.id, changes };
    }

    // 4b. Nenhum: nasce como um briefing NOVO do modelo — snapshot da visibilidade, valores-padrão,
    // perguntas fixas e aprendidas (Item 264, R7) — com o rascunho da proposta por cima (liga os
    // ambientes marcados e grava áreas e metragem; não desliga nada do modelo). Sem modelo, ou modelo
    // apagado → visibilidade nula (tudo visível) e só o rascunho.
    let visibility = null as ReturnType<typeof withDefaultVisibility> | null;
    let base = generateInitialFormData();
    if (briefingTemplate.id) {
      const tplRes = await templateService.getTemplateById(briefingTemplate.id);
      if (tplRes.success && tplRes.data) {
        visibility = withDefaultVisibility(tplRes.data.visibility as any);
        const learnedRes = await learnedQuestionsService.list(tplRes.data.id);
        base = applyTemplateToFormData(
          base,
          tplRes.data.default_values || null,
          learnedRes.success ? learnedRes.data || [] : [],
          kitFromTemplate(tplRes.data.default_values, !!tplRes.data.is_system_template), // Item 302: cópia do kit
        );
      }
    }
    const createData = mergeDraftIntoFormData(draft as BriefingDraftSector[], base);

    const createRes = await briefingService.createBriefing({
      formData: createData,
      projectId,
      templateId: briefingTemplate.id || null,
      templateName: briefingTemplate.name,
      visibility,
    });
    if (!createRes.success) return zipperError("Erro ao criar o briefing oficial.", { message: createRes.error });
    const inserted = createRes.data;

    return { outcome: "created", briefingId: inserted?.id };
  } catch (err) {
    return zipperError("Falha inesperada ao aplicar o rascunho da proposta.", err);
  }
};
