import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  ArrowLeft,
  Save,
  Home,
  Wrench,
  Users,
  Bed,
  Palette,
  Eye,
  Loader2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from "lucide-react";

// --- IMPORTAÇÕES ---
import { useAutosave } from "../../hooks/useAutosave.ts";
import { briefingService } from "../../services/briefingService";
import { templateService, withDefaultVisibility } from "../../services/templateService.ts";
import {
  learnedQuestionsService,
  normalizeQuestion,
  type LearnedQuestion,
} from "../../services/learnedQuestionsService.ts";
import {
  BriefingVisibility,
  DEFAULT_VISIBILITY,
} from "../../types/briefingVisibility";
import { useUserRole } from "../../hooks/useUserRole"; // Importando Hook
import { emptyInstalacoes } from "../../utils/briefingLabels.ts";
import { applyTemplateToFormData } from "../../utils/briefingTemplateData.ts";
import { normalizeLegacyBriefingData } from "../../utils/briefingCompat.ts";
import { kitFromTemplate } from "../../utils/kitBanheiro.ts";
import { syncIsOn } from "../../utils/itensProjeto.ts";
import { briefingItemsSyncService } from "../../services/briefingItemsSyncService.ts";
import { listBriefingItems } from "../../utils/briefingItems.ts";
import { showToast } from "../../utils/toasts.ts";
import { SectorTabs } from "../../components/briefing/kit/index.ts";
import { SectionErrorBoundary } from "../../components/briefing/kit/SectionErrorBoundary.tsx";
import { useSystemDialog } from "../../hooks/useSystemDialog.tsx";
import { systemDialogs } from "../../utils/systemDialogs.ts";
import BriefingStatusBadge from "../../components/briefing/BriefingStatusBadge.tsx";
import BriefingProjectLinks from "../../components/briefing/BriefingProjectLinks.tsx";
import { projectService } from "../../services/projectService";
import { useViewMemory } from "../../hooks/useViewMemory.ts";
import { useOpenFromHere } from "../../hooks/useBackNavigation.ts";

// --- IMPORTAÇÕES DE COMPONENTES VIZINHOS ---
import BriefingGeralForm from "../BriefingGeralForm";
import BriefingServicoForm from "../BriefingServicoForm";
import BriefingSocialForm from "../BriefingSocialForm";
import BriefingPrivativoForm from "../BriefingPrivativoForm";
import BriefingFachadaForm from "../BriefingFachadaForm";
import BriefingIdentidadeEsteticaForm from "../BriefingIdentidadeEsteticaForm";
import BriefingQuestionarioForm from "../BriefingQuestionarioForm";

interface BriefingFormProps {
  templateId?: string;
  templateName?: string;
  projectId?: string;
  briefingId?: string;
  onBack: () => void;
  /** Item 271.25 (sobra 13): o setor atual viaja junto, para o formulário não reabrir no Geral depois do 1º autosave */
  onBriefingCreated?: (briefingId: string, sectionId?: string) => void;
  /** Setor (id) em que o formulário abre — vem de "Editar" na leitura (rodada 2, item 5a). */
  initialSection?: string;
  /** "Salvar e Fechar": grava e volta para a leitura do briefing no mesmo setor (rodada 2, item 5b). */
  onClose?: (briefingId: string, sectionId: string) => void;

  // --- PROPS DO MODO EDITOR ---
  isTemplateBuilder?: boolean;
  visibilityOverride?: BriefingVisibility;
  onToggleVisibility?: (
    section: keyof BriefingVisibility,
    field: string,
  ) => void;

  // --- NOVAS PROPS ---
  initialData?: any;
  onDataChange?: (data: any) => void;
}

/** Ordem dos setores (a mesma do array `sections` dentro do componente). */
const SECTION_IDS = ["geral", "servico", "social", "privativo", "fachada", "identidadeEstetica", "questionario"];

const BriefingForm: React.FC<BriefingFormProps> = ({
  templateId,
  templateName,
  projectId,
  briefingId,
  onBack,
  onBriefingCreated,
  initialSection,
  onClose,
  isTemplateBuilder = false,
  visibilityOverride,
  onToggleVisibility,
  initialData,
  onDataChange,
}) => {
  const role = useUserRole(); // 1. Obtendo Role
  const isReadOnly = role === "member"; // 2. Definindo modo Leitura

  // Item 304: o setor volta como estava ao voltar do projeto ou da ficha do cliente abertos pelo cabeçalho
  const [currentSection, setCurrentSection] = useViewMemory("briefing:setor", () =>
    Math.max(0, SECTION_IDS.indexOf(initialSection || "")),
  );
  // Item 271.25 (sobra 13): o autosave que cria o briefing precisa saber o setor aberto sem entrar nas deps
  const currentSectionRef = useRef(currentSection);
  useEffect(() => { currentSectionRef.current = currentSection; }, [currentSection]);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // --- FIX: USANDO REF PARA ID IMEDIATO ---
  const briefingIdRef = useRef<string | undefined>(briefingId);
  const [currentBriefingId, setCurrentBriefingId] = useState<
    string | undefined
  >(briefingId);

  const isEditMode = !!currentBriefingId;
  const [storedTemplateName, setStoredTemplateName] = useState<
    string | undefined
  >(templateName);
  // Item 300 (R4-31): o status (Rascunho/Finalizado) aparece no cabeçalho da edição
  const [briefingStatus, setBriefingStatus] = useState<string | null>(null);
  // Item 304: o projeto do briefing (nome, status e cliente) para o cabeçalho, como na leitura
  const [headerProjectId, setHeaderProjectId] = useState<string | null>(projectId || null);
  const [headerProject, setHeaderProject] = useState<any>(null);
  const openFromHere = useOpenFromHere();

  // --- VISIBILIDADE ---
  const [localVisibility, setLocalVisibility] =
    useState<BriefingVisibility>(DEFAULT_VISIBILITY);
  const activeVisibility =
    isTemplateBuilder && visibilityOverride
      ? visibilityOverride
      : localVisibility;

  // --- Item 264 (#36): modelo lido do banco + perguntas aprendidas POR MODELO ---
  // snapshot da visibilidade do modelo, gravado quando o autosave cria o briefing (nulo = tudo visível)
  const snapshotVisibilityRef = useRef<BriefingVisibility | null>(null);
  // perguntas fixas do modelo (default_values) — não viram "aprendidas"
  const templateQuestionNormsRef = useRef<Set<string>>(new Set());
  // perguntas já registradas nesta edição (Q-264.2: conta uma vez por briefing)
  const recordedNormsRef = useRef<Set<string>>(new Set());
  const [learnedQuestions, setLearnedQuestions] = useState<LearnedQuestion[]>([]);
  // carga do modelo + aprendidas em andamento (template nulo = briefing sem modelo ou modelo apagado:
  // não sugere nem registra). O registro ao salvar ESPERA por ela (na edição a carga
  // não bloqueia a tela; salvar antes de terminar contaria as sugeridas como "digitadas novas")
  const learningPromiseRef = useRef<Promise<{
    template: { id: string } | null;
    learned: LearnedQuestion[];
  }> | null>(null);
  // "Não sugerir mais neste modelo" apaga da lista aprendida — policy olq_delete_mgr (owner/admin/manager)
  const canForgetLearned = role === "owner" || role === "admin" || role === "manager";

  // Controle de carregamento inicial
  const [hasLoadedInitialData, setHasLoadedInitialData] = useState(false);
  const isInitialLoadRef = useRef(true);
  // Item 302 (Parte 6): o que a sincronia com o card precisa ao SAIR da edição — o briefing como está, o projeto dele e o
  // snapshot da visibilidade (as refs valem dentro das funções assíncronas sem fechar sobre um estado velho)
  const formDataRef = useRef<any>(null);
  const briefingProjectIdRef = useRef<string | null>(projectId || null);
  const briefingVisibilityRef = useRef<unknown>(null);
  // Item 302 (ajuste 5a dos testes do Pedro, 02/11/2026): as chaves de item que a pessoa DESMARCOU nesta edição — se
  // marcar de novo antes de sair, o item apagado no card volta na saída (antes só voltava com duas saídas)
  const unmarkedChavesRef = useRef<Set<string>>(new Set());
  const prevWantedChavesRef = useRef<Set<string> | null>(null);
  // Item 283.4: a tela ainda está aberta (a gravação que termina depois de sair não navega)
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => {
    if (projectId) briefingProjectIdRef.current = projectId;
  }, [projectId]);

  // Sincroniza props com ref e state
  useEffect(() => {
    if (briefingId) {
      briefingIdRef.current = briefingId;
      setCurrentBriefingId(briefingId);
    }
  }, [briefingId]);

  useEffect(() => {
    if (templateName) setStoredTemplateName(templateName);
  }, [templateName]);

  // --- ESTADO COMPLETO DO FORMULÁRIO ---
  const [formData, setFormData] = useState<any>({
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
          cafeteira: false,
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
        cubas: {
          cubaInox: { ativo: false, quantidade: 1 },
          cubaInoxDupla: { ativo: false, quantidade: 1 },
          cubaEsculpida: { ativo: false, quantidade: 1 },
          farmSink: { ativo: false, quantidade: 1 },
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
        churrascoLenha: {
          churrasqueiraAlvenaria: { ativo: false, tamanho: "" },
          churrasqueiraGas: { ativo: false, modelo: "" },
          parrilhaArgentina: { ativo: false, tamanho: "" },
          fogaoLenha: { ativo: false, bocas: 4 },
          fornoLenha: false,
          fornoIglu: { ativo: false, tamanho: "" },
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
        refrigeracao: {
          geladeira: { ativo: false, quantidade: 1 },
          geladeiraSide: { ativo: false, quantidade: 1 },
          freezerVertical: { ativo: false, quantidade: 1 },
          freezerHorizontal: { ativo: false, quantidade: 1 },
          cervejeira: { ativo: false, quantidade: 1 },
          miniCervejeira: { ativo: false, quantidade: 1 },
          adega: { ativo: false, quantidade: 1 },
          balcaoRefrigerado: { ativo: false, observacao: "" },
          customItems: [],
          observacoes: "",
        },
        mobiliarioLayout: {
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
          aparador: false,
          ambienteEstar: false,
          tv: { ativo: false, polegadas: "" },
          customItems: [],
          observacoes: "",
        },
        outrosEquipamentos: {
          purificadorAgua: false,
          torreTomada: false,
          arCondicionado: false,
          ventiladorTeto: false,
          lixeiraEmbutida: false,
          lixeiraPedal: false,
          sistemaSomInterno: false,
          sistemaSomExterno: false,
          customItems: [],
          observacoes: "",
        },
        banheiroApoio: {
          cuba: false,
          vasoSanitario: false,
          bide: false,
          chuveiro: false,
          toalheiroTermico: false,
          lavatorioExterno: false,
          customItems: [],
          observacoes: "",
        },
        observacoesGerais: "",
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
      materiais: {
        Madeira: false,
        "Pedra Natural": false,
        Vidro: false,
        Tijolinho: false,
        "Revestimento Cerâmico": false,
        "Concreto Aparente": false,
        "Cimento Queimado": false,
        ACM: false,
        Outro: false,
      },
      materiaisOutro: "",
      observacoesMateriais: "",
      esquadriasMaterial: "",
      esquadriasMaterialOutro: "",
      esquadriasCor: "",
      alturaEsquadrias: "",
      esquadriasTipo: {
        "De Correr": false,
        "De Abrir": false,
        Pivotante: false,
        Basculante: false,
        Guilhotina: false,
        Fixa: false,
      },
      peitorilBaixo: false,
      peitorilVidro: false,
      observacoesEsquadrias: "",
      portaMaterial: "",
      portaMaterialOutro: "",
      portaConfiguracao: "",
      portaComplementos: {
        painelLateralFixo: false,
        painelLateralVidro: false,
        bandeiraSuperiorFixa: false,
        bandeiraSuperiorVidro: false,
      },
      portaAltura: "",
      portaLargura: "",
      portaCor: "",
      portaPuxador: "",
      portaFechadura: "",
      observacoesPorta: "",
      estruturas: {
        Pergolado: false,
        Brise: false,
        Colunas: false,
        "Estrutura Metálica": false,
        Clapboard: false,
        Balanço: false,
        Cimalha: false,
      },
      paisagismo: {
        "Jardineira Baixa": false,
        "Jardineira Alta": false,
        "Jardim Vertical": false,
      },
      guardaCorpo: {
        "Guarda-Corpo de Vidro": false,
        "Guarda-Corpo de Alumínio e Vidro": false,
        "Guarda-Corpo de Serralheria": false,
      },
      outrosElementos: "",
      observacoesElementos: "",
      iluminacaoTipos: {
        "Rasgo de Iluminação": false,
        "Iluminação Indireta": false,
        "Perfil de LED": false,
        Arandelas: false,
        "Balizadores de Piso": false,
      },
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
      perguntas: [] as Array<{
        id: string;
        pergunta: string;
        resposta: string;
      }>,
    },
  });

  // --- CARREGAMENTO DE DADOS ---
  useEffect(() => {
    if (isTemplateBuilder) {
      if (initialData) {
        setFormData((prev: any) => ({ ...prev, ...initialData }));
      }
      setHasLoadedInitialData(true);
      return;
    }

    if (currentBriefingId) {
      // Só carrega do banco quando ainda não há dados na tela. Depois que o
      // autosave cria o briefing novo (setCurrentBriefingId + navigate), os
      // dados já estão aqui: recarregar trocaria o formulário pelo spinner,
      // desmontaria os cards (abas, cards abertos e itens em digitação
      // voltariam ao estado inicial) e descartaria o que foi editado entre o
      // snapshot do autosave e a resposta do banco.
      if (!hasLoadedInitialData) loadBriefingData();
    } else if (templateId) {
      loadTemplateConfiguration();
    } else {
      setHasLoadedInitialData(true);
    }
  }, [currentBriefingId, templateId, isTemplateBuilder, initialData]);

  // Item 264 (#36): lê o modelo do banco (perguntas fixas) e as perguntas aprendidas DELE.
  // Modelo apagado/inexistente → sem sugestões e sem registro (o briefing abre com tudo visível).
  const loadTemplateLearning = async (tplId: string) => {
    const tplRes = await templateService.getTemplateById(tplId);
    if (!tplRes.success || !tplRes.data) {
      console.warn("⚠️ Modelo do briefing não encontrado (apagado?):", tplId);
      templateQuestionNormsRef.current = new Set();
      setLearnedQuestions([]);
      return { template: null, learned: [] as LearnedQuestion[] };
    }
    const tpl = tplRes.data;
    const fixed: Array<{ pergunta?: string }> =
      tpl.default_values?.questionario?.perguntas || [];
    templateQuestionNormsRef.current = new Set(
      fixed.map((q) => normalizeQuestion(q.pergunta)).filter(Boolean),
    );
    const learnedRes = await learnedQuestionsService.list(tpl.id);
    const learned = learnedRes.success ? learnedRes.data || [] : [];
    setLearnedQuestions(learned);
    return { template: tpl, learned };
  };

  const loadTemplateConfiguration = async () => {
    if (!templateId) return;
    setIsLoading(true);

    try {
      // Item 264 (#36 / BUG-11): o modelo vem do banco — antes era o localStorage legado
      // ("briefing_templates_local"), que ninguém mais grava, e o briefing abria com todos os cards.
      const learning = loadTemplateLearning(templateId);
      learningPromiseRef.current = learning;
      const { template, learned } = await learning;

      if (template) {
        const visibility = withDefaultVisibility(template.visibility as any);
        snapshotVisibilityRef.current = visibility; // gravado quando o autosave cria o briefing
        briefingVisibilityRef.current = visibility; // Item 302: a mesma regra para a lista dos itens
        setLocalVisibility(visibility);
      }

      // Q-264.3: valores-padrão do modelo (merge por setor) + perguntas fixas e aprendidas DESTE modelo,
      // sem repetir. R7: mesma montagem do briefing oficial criado no "Fechar Contrato" (briefingZipper).
      const defaults: any = template?.default_values || null;
      // Item 302 (Parte 5): o briefing nasce com a CÓPIA do kit banheiro do modelo (sistema sem a chave = sugerido;
      // modelo do escritório sem a chave = vazio)
      const kit = template ? kitFromTemplate(defaults, !!template.is_system_template) : [];
      setFormData((prev: any) => applyTemplateToFormData(prev, defaults, learned, kit));
    } catch (error) {
      console.error("Erro ao carregar template:", error);
    } finally {
      setIsLoading(false);
      setHasLoadedInitialData(true);
    }
  };

  const loadBriefingData = useCallback(async () => {
    if (!currentBriefingId) return;

    setIsLoading(true);
    try {
      const result = await briefingService.getBriefingById(currentBriefingId);
      if (result.success && result.data) {
        // Item 302 (resposta 2): dado antigo convertido ao abrir (Mesa da Sala de jantar: quantidade → lugares); a linha
        // de base é o dado convertido — a conversão só vai ao banco quando a pessoa mudar algo
        const loaded = normalizeLegacyBriefingData(result.data.data);
        setFormData(loaded);
        formDataRef.current = loaded;
        if (result.data.project_id) {
          briefingProjectIdRef.current = result.data.project_id; // Item 302: o card é do projeto do briefing
          setHeaderProjectId(result.data.project_id); // Item 304
        }
        briefingVisibilityRef.current = result.data.visibility ?? null;
        // Item 283.4: o que veio do banco já está gravado — abrir a edição não grava nada (antes gravava duas vezes)
        setAutosaveBaseline(loaded);

        // Item 264 (#36): visibilidade = snapshot do briefing (nulo nos briefings antigos = tudo visível)
        setLocalVisibility(
          result.data.visibility
            ? withDefaultVisibility(result.data.visibility as any)
            : DEFAULT_VISIBILITY,
        );
        // Q-264.2: perguntas já respondidas ao abrir não contam de novo
        // Item 301 (parte 7, resposta 4): nem as já contadas noutra visita — o briefing guarda quais foram contadas
        // (questionario.contadas); antes, a pergunta digitada sem resposta numa visita e respondida noutra contava duas vezes
        const perguntasCarregadas: Array<{ pergunta?: string; resposta?: string }> =
          result.data.data?.questionario?.perguntas || [];
        const contadas: string[] = Array.isArray(result.data.data?.questionario?.contadas)
          ? result.data.data.questionario.contadas
          : [];
        recordedNormsRef.current = new Set([
          ...perguntasCarregadas
            .filter((q) => (q?.resposta || "").trim())
            .map((q) => normalizeQuestion(q?.pergunta))
            .filter(Boolean),
          ...contadas,
        ]);
        // perguntas aprendidas do modelo do briefing (sem esperar: só servem à lixeira e ao registro)
        if (result.data.template_id) {
          learningPromiseRef.current = loadTemplateLearning(result.data.template_id);
        }

        if (result.data.template_name) {
          setStoredTemplateName(result.data.template_name);
        }
        setBriefingStatus(result.data.status || null);

        setHasLoadedInitialData(true);
      } else {
        console.error("Error loading briefing:", result.error);
      }
    } catch (error) {
      console.error("Error loading briefing data:", error);
    } finally {
      setIsLoading(false);
    }
  }, [currentBriefingId]);

  // Item 302: a ref acompanha o estado (lida nas saídas da edição)
  formDataRef.current = formData;

  // Item 304: o projeto do cabeçalho (o construtor de modelo não tem projeto)
  useEffect(() => {
    if (!headerProjectId || isTemplateBuilder) {
      setHeaderProject(null);
      return;
    }
    let cancelled = false;
    projectService.getProjectById(headerProjectId).then((res) => {
      if (!cancelled) setHeaderProject(res.success && res.data ? res.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [headerProjectId, isTemplateBuilder]);

  // Item 302 (ajuste 5a): a cada mudança, o que o briefing manda para o card; o que saiu da lista fica anotado como
  // "desmarcado nesta edição" (a lista é pequena e a função é pura — custa menos que o próprio redesenho do formulário)
  useEffect(() => {
    if (!hasLoadedInitialData || isLoading || isTemplateBuilder || isReadOnly || !syncIsOn(formData)) return;
    const wanted = new Set(listBriefingItems(formData, briefingVisibilityRef.current).map((r) => r.chave));
    const prev = prevWantedChavesRef.current;
    if (prev) prev.forEach((chave) => { if (!wanted.has(chave)) unmarkedChavesRef.current.add(chave); });
    prevWantedChavesRef.current = wanted;
  }, [formData, hasLoadedInitialData, isLoading, isTemplateBuilder, isReadOnly]);

  // --- AUTOSAVE LOGIC (REFATORADO COM LOCK DE CRIAÇÃO E MODO READ-ONLY) ---
  const isCreatingRef = useRef<boolean>(false);
  // Item 302 (Parte 1): um briefing por projeto — o projeto já tinha um quando o formulário tentou criar; nada mais é
  // gravado por este formulário (a pessoa é levada ao briefing que existe)
  const existingBriefingRef = useRef<string | null>(null);

  const saveFullAutosave = useCallback(
    async (data: any) => {
      // 🔒 BLOQUEIO TOTAL SE FOR READ-ONLY (MEMBER)
      if (isReadOnly) {
        return; // Sai silenciosamente, não tenta salvar
      }

      if (isTemplateBuilder) {
        return;
      }
      if (existingBriefingRef.current) return; // Item 302 (Parte 1): o projeto já tem briefing — este formulário não grava

      const activeId = briefingIdRef.current;

      if (!activeId) {
        if (isCreatingRef.current) {
          let attempts = 0;
          while (isCreatingRef.current && attempts < 100) {
            await new Promise((resolve) => setTimeout(resolve, 100));
            attempts++;
          }
          if (briefingIdRef.current) {
            return saveFullAutosave(data);
          }
        }

        if (!projectId || !templateId || !templateName) {
          console.warn(
            "⚠️ Informações do projeto não disponíveis para autosave",
          );
          return;
        }

        isCreatingRef.current = true;

        try {
          const result = await briefingService.createBriefing({
            formData: data,
            projectId: projectId!,
            templateId: templateId as any,
            templateName: templateName!,
            visibility: snapshotVisibilityRef.current, // Item 264: snapshot do modelo
          });

          if (!result.success) {
            // Item 302 (Parte 1): um briefing por projeto — o projeto já tem um (link antigo, duas abas, janela
            // aberta antes): não cria o segundo, avisa e leva à leitura do que existe
            if (result.existingBriefingId) {
              existingBriefingRef.current = result.existingBriefingId;
              const existingId = result.existingBriefingId;
              const sectionId = SECTION_IDS[currentSectionRef.current];
              void systemDialogs.alert("Este projeto já tem um briefing. Vamos abrir o que existe.", { title: "Briefing" }).then(() => {
                if (!aliveRef.current) return;
                if (onClose) onClose(existingId, sectionId);
                else onBack();
              });
              return;
            }
            console.error(
              "❌ Erro ao criar briefing (Autosave):",
              result.error,
            );
            throw new Error(result.error || "Erro ao criar briefing");
          }

          if (result.data?.id) {
            briefingIdRef.current = result.data.id;
            setCurrentBriefingId(result.data.id);

            // Item 283.4: a gravação termina mesmo se a pessoa já saiu da tela — só leva para a edição se ainda está nela
            if (onBriefingCreated && aliveRef.current) {
              onBriefingCreated(result.data.id, SECTION_IDS[currentSectionRef.current]);
            }
          }
        } finally {
          isCreatingRef.current = false;
        }

        return;
      }

      // Item 302 (Parte 6, seção 2.7 do plano): o formulário NÃO é dono de `itensProjeto` (a sincronia ao sair e o
      // "Dividir" do card são) — antes de cada gravação, relê a chave do servidor e grava o que está lá, nunca a cópia
      // carregada ao abrir (senão o salvamento automático apagaria a divisão feita no card, em outra aba)
      let toSave = data;
      if (syncIsOn(data)) {
        const fresh = await briefingService.getItensProjeto(activeId);
        if (fresh.success && fresh.map) toSave = { ...data, itensProjeto: fresh.map };
      }
      const result = await briefingService.updateBriefing(activeId, toSave);
      if (!result.success) {
        console.error("❌ Erro ao atualizar briefing:", result.error);
        throw new Error(result.error || "Erro ao salvar briefing");
      }
    },
    [
      isTemplateBuilder,
      projectId,
      templateId,
      templateName,
      onBriefingCreated,
      onClose,
      onBack,
      isReadOnly,
    ],
  );

  // Item 274.1: avisos pela janela do sistema
  const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();

  // Hook de autosave (Só ativa se NÃO for read-only)
  const {
    status: autosaveStatus,
    lastSavedAt,
    trigger: triggerAutosave,
    flush: flushAutosave,
    setBaseline: setAutosaveBaseline,
  } = useAutosave(saveFullAutosave, { debounceMs: 2000 });

  // Trigger autosave quando formData mudar (APÓS carregamento inicial e SE NÃO FOR READ-ONLY)
  useEffect(() => {
    if (!hasLoadedInitialData || isLoading || isTemplateBuilder || isReadOnly) {
      return;
    }

    if (isInitialLoadRef.current) {
      isInitialLoadRef.current = false;
      return;
    }

    triggerAutosave(formData);
  }, [
    formData,
    hasLoadedInitialData,
    isLoading,
    isTemplateBuilder,
    triggerAutosave,
    isReadOnly,
  ]);

  // Item 283.4: o flush ao sair roda só ao fechar a tela (antes rodava a cada troca de status e regravava o mesmo
  // pendente que ainda estava a caminho — o segundo PATCH igual); o status é lido por ref
  const autosaveStatusRef = useRef(autosaveStatus);
  autosaveStatusRef.current = autosaveStatus;
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (autosaveStatusRef.current === "saving") {
        e.preventDefault();
        e.returnValue = "";
        void flushAutosave().catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      void flushAutosave().catch(() => {});
    };
  }, [flushAutosave]);

  // Item 284.2: a página vai para o fundo (iPhone: outro app, tela bloqueada — o Safari pode descartar a aba) ou fecha:
  // grava na hora o que ainda não foi gravado (o autosave de 2 s podia não ter chegado). Sem mudança, não grava nada.
  useEffect(() => {
    const flush = () => { void flushAutosave().catch(() => {}); };
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [flushAutosave]);

  // Item 264 (#36, Q-264.2): ao salvar, registra como aprendidas DESTE modelo as perguntas respondidas
  // ou digitadas novas — fora as fixas do modelo e as já registradas nesta edição. Sem modelo: nada.
  const recordLearnedQuestions = async (): Promise<boolean> => {
    if (isReadOnly || !learningPromiseRef.current) return false;
    // espera a carga do modelo e usa a lista que ela devolveu (o estado pode ainda não ter chegado)
    const { template, learned } = await learningPromiseRef.current;
    const tplId = template?.id ?? null;
    if (!tplId) return false;
    const learnedNorms = new Set(learned.map((q) => normalizeQuestion(q.pergunta)));
    const perguntas: Array<{ pergunta?: string; resposta?: string }> =
      formData?.questionario?.perguntas || [];
    const toRecord: string[] = [];
    perguntas.forEach((q) => {
      const norm = normalizeQuestion(q.pergunta);
      if (!norm || templateQuestionNormsRef.current.has(norm) || recordedNormsRef.current.has(norm)) return;
      const answered = !!(q.resposta || "").trim();
      const typedNew = !learnedNorms.has(norm);
      if (answered || typedNew) toRecord.push((q.pergunta || "").trim());
    });
    if (toRecord.length === 0) return false;

    const res = await learnedQuestionsService.record(tplId, toRecord, briefingIdRef.current ?? null);
    if (!res.success) {
      console.error("❌ Perguntas aprendidas não registradas:", res.error);
      return false;
    }
    toRecord.forEach((q) => recordedNormsRef.current.add(normalizeQuestion(q)));
    const listRes = await learnedQuestionsService.list(tplId);
    if (listRes.success) setLearnedQuestions(listRes.data || []);
    return true;
  };

  // Item 301 (parte 7, resposta 4): guarda no briefing as perguntas já contadas (questionario.contadas), para a próxima
  // visita não contar de novo; a gravação não dispara o salvamento automático (a linha de base é a mesma)
  const persistCountedQuestions = async () => {
    const id = briefingIdRef.current;
    if (!id) return;
    const contadas = Array.from(recordedNormsRef.current).sort();
    const atual: string[] = Array.isArray(formData?.questionario?.contadas) ? formData.questionario.contadas : [];
    if (JSON.stringify([...atual].sort()) === JSON.stringify(contadas)) return;
    const next = { ...formData, questionario: { ...(formData?.questionario || {}), contadas } };
    const res = await briefingService.updateBriefing(id, next);
    if (!res.success) {
      console.error("❌ Perguntas contadas não gravadas no briefing:", res.error);
      return;
    }
    setAutosaveBaseline(next);
    setFormData(next);
  };

  // Item 264 (#36): "Não sugerir mais neste modelo" — apaga a pergunta da lista aprendida do modelo
  const handleForgetLearned = async (perguntaText: string): Promise<boolean> => {
    const norm = normalizeQuestion(perguntaText);
    const row = learnedQuestions.find((q) => normalizeQuestion(q.pergunta) === norm);
    if (!row) return true;
    const res = await learnedQuestionsService.remove(row.id);
    if (!res.success) {
      await systemAlert(res.error || "Não foi possível apagar a pergunta aprendida.");
      return false;
    }
    setLearnedQuestions((prev) => prev.filter((q) => q.id !== row.id));
    return true;
  };

  // Item 274.1 (#61): grava o que está pendente (salvamento automático e perguntas aprendidas) SEM mexer no status.
  // Devolve false se não conseguiu gravar (e avisa).
  const saveDraft = async (): Promise<boolean> => {
    try {
      await flushAutosave();
      // Item 264 (#36): perguntas aprendidas por modelo, no banco (antes: localStorage do navegador)
      if (await recordLearnedQuestions()) await persistCountedQuestions();
      return true;
    } catch (error) {
      console.error("❌ Erro no save manual:", error);
      await systemAlert("Não foi possível salvar o briefing. Confira a conexão e tente de novo.");
      return false;
    }
  };

  // Item 302 (Parte 6): a sincronia briefing → card "Eletros e mobiliário", ao SAIR da edição por qualquer saída
  // (Salvar e Fechar, Salvar final, as duas "Voltar"). Só com a sincronia LIGADA (briefing novo nasce com
  // `itensProjeto: {}`; o antigo, sem a chave, não cria nada sozinho — Parte 10). Relê o mapa do servidor (o card pode ter
  // dividido), compara, cria/apaga/acerta, grava o mapa novo com o JSON inteiro e avisa discretamente; janela só nos
  // conflitos. Se falhar, avisa e sai mesmo assim — o briefing já está gravado; a próxima saída refaz tudo.
  const runItemsSync = async (): Promise<void> => {
    if (isReadOnly || isTemplateBuilder || existingBriefingRef.current) return;
    const id = briefingIdRef.current;
    const pid = briefingProjectIdRef.current;
    const data = formDataRef.current;
    if (!id || !pid || !data || !syncIsOn(data)) return;
    try {
      const fresh = await briefingService.getItensProjeto(id);
      const map = fresh.success && fresh.map ? fresh.map : data.itensProjeto;
      // ajuste 5a: desmarcou e marcou de novo nesta edição → o item apagado no card volta
      const wantedNow = new Set(listBriefingItems(data, briefingVisibilityRef.current).map((r) => r.chave));
      const reativar = new Set(Array.from(unmarkedChavesRef.current).filter((c) => wantedNow.has(c)));
      const result = await briefingItemsSyncService.run({
        projectId: pid,
        data: { ...data, itensProjeto: map },
        visibility: briefingVisibilityRef.current,
        reativar,
        confirmRemoval: async (ask) => {
          const lista = ask.map((a) => `• ${a.nome}${a.detalhe ? ` (${a.detalhe})` : ""}`).join("\n");
          return systemDialogs.confirm(
            `${ask.length === 1 ? "Este item saiu do briefing, mas tem informação em Eletros e mobiliário" : "Estes itens saíram do briefing, mas têm informação em Eletros e mobiliário"}:\n\n${lista}\n\nRemover também de Eletros e mobiliário? Se ficarem, aparecem como "fora do briefing".`,
            { title: "Eletros e mobiliário", confirmLabel: "Remover", cancelLabel: "Manter", danger: true },
          );
        },
      });
      const next = briefingItemsSyncService.withMap(data, result.map);
      const saved = await briefingService.updateBriefing(id, next);
      if (!saved.success) throw new Error(saved.error || "Não foi possível gravar os vínculos.");
      setAutosaveBaseline(next);
      formDataRef.current = next;
      setFormData(next);
      unmarkedChavesRef.current = new Set(); // o que voltou, voltou; o resto recomeça do zero
      if (result.summaryText) showToast(result.summaryText);
      if (result.warnings.length > 0) await systemDialogs.alert(result.warnings.join("\n"), { title: "Eletros e mobiliário" });
    } catch (error) {
      console.error("❌ Sincronia dos itens do briefing:", error);
      showToast("Os itens não foram atualizados em Eletros e mobiliário; serão na próxima saída da edição.", "error");
    }
  };

  // Item 302 (Parte 6): as duas saídas "Voltar" (a seta do cabeçalho e o botão do primeiro setor) também gravam o que
  // está pendente e sincronizam antes de sair (antes só o desmonte gravava)
  const saveAndSyncBeforeLeaving = async () => {
    if (!isTemplateBuilder && !isReadOnly) {
      try {
        await flushAutosave();
      } catch {
        // sem conexão: o pendente fica para a próxima vez (como antes); a sincronia também avisa e sai
      }
      await runItemsSync();
    }
  };
  const handleExit = async () => {
    await saveAndSyncBeforeLeaving();
    onBack();
  };
  // Item 304: o projeto e o cliente do cabeçalho são mais uma saída — gravam e sincronizam como as outras; o voltar da
  // página aberta volta para esta edição
  const handleOpenFromHeader = async (to: string) => {
    await saveAndSyncBeforeLeaving();
    openFromHere(to);
  };

  // "Salvar final": grava e marca o briefing como finalizado (Item 274.1: só este botão finaliza)
  const handleSave = async () => {
    if (isReadOnly) return; // BLOQUEIO MANUAL TAMBÉM

    setIsSaving(true);
    try {
      // Item 300 (R4-31): briefing novo sem nenhuma alteração — o "Salvar final" cria o briefing agora (antes não
      // fazia nada: o briefing só nasce na primeira gravação automática)
      if (!briefingIdRef.current) {
        try {
          await saveFullAutosave(formData);
          if (briefingIdRef.current) setAutosaveBaseline(formData);
        } catch {
          // o aviso sai abaixo (sem briefing gravado)
        }
        if (existingBriefingRef.current) return; // Item 302 (Parte 1): o projeto já tem briefing — a tela já avisou
      }
      if (!(await saveDraft())) return;
      const activeId = briefingIdRef.current;
      if (!activeId) {
        await systemAlert("Não foi possível criar o briefing. Confira a conexão e tente de novo.");
        return;
      }
      // Item 264: pelo service (regra 4) — antes era UPDATE direto aqui
      const res = await briefingService.finalizeBriefing(activeId);
      if (!res.success) {
        console.error("❌ Erro ao finalizar briefing:", res.error);
        // A17 da varredura: antes a tela seguia como se tivesse finalizado
        await systemAlert(res.error || "Não foi possível marcar o briefing como finalizado.");
        return;
      }
      // Item 300 (R4-31): retorno visível — antes o botão não dizia nada
      setBriefingStatus("finalizado");
      await systemAlert("Briefing salvo e marcado como Finalizado.");
      await runItemsSync(); // Item 302 (Parte 6)
      // Item 301 (parte 7, resposta 3 do Pedro): depois do aviso, volta para a leitura no mesmo setor
      if (onClose) onClose(activeId, currentSectionData.id);
    } finally {
      setIsSaving(false);
    }
  };

  // "Salvar e Fechar": grava (inclusive o autosave pendente) e volta para a leitura no mesmo setor —
  // Item 274.1 (#61): fica em rascunho (não finaliza); um briefing já finalizado continua finalizado
  const handleSaveAndClose = async () => {
    if (isReadOnly) return;
    setIsSaving(true);
    let ok = false;
    try {
      ok = await saveDraft();
    } finally {
      setIsSaving(false);
    }
    if (!ok) return;
    if (existingBriefingRef.current) return; // Item 302 (Parte 1): o projeto já tem briefing — a tela já avisou
    await runItemsSync(); // Item 302 (Parte 6)
    const id = briefingIdRef.current;
    if (onClose && id) onClose(id, currentSectionData.id);
    else onBack();
  };

  // --- FUNÇÃO HELPER PARA ATUALIZAÇÃO SEGURA (BLOQUEADA SE READ-ONLY) ---
  const updateFormData = useCallback(
    (path: string, valueOrFn: any | ((prevValue: any) => any)) => {
      if (isReadOnly) return; // 🔒 BLOQUEIO DE EDIÇÃO NO STATE

      setFormData((prev: any) => {
        const newData = JSON.parse(JSON.stringify(prev));
        const keys = path.split(".");
        let current = newData;

        for (let i = 0; i < keys.length - 1; i++) {
          const key = keys[i];
          const arrayMatch = key.match(/^(.+)\[(\d+)\]$/);

          if (arrayMatch) {
            const arrayName = arrayMatch[1];
            const arrayIndex = parseInt(arrayMatch[2], 10);
            if (!current[arrayName]) current[arrayName] = [];
            if (!current[arrayName][arrayIndex])
              current[arrayName][arrayIndex] = {};
            current = current[arrayName][arrayIndex];
          } else {
            if (!current[key]) current[key] = {};
            if (
              typeof current[key] !== "object" ||
              Array.isArray(current[key])
            ) {
              current[key] = {
                ativo: false,
                quantidade: 1,
                abertura: typeof current[key] === "string" ? current[key] : "",
              };
            }
            current = current[key];
          }
        }

        const lastKey = keys[keys.length - 1];
        const lastKeyArrayMatch = lastKey.match(/^(.+)\[(\d+)\]$/);

        if (lastKeyArrayMatch) {
          const arrayName = lastKeyArrayMatch[1];
          const arrayIndex = parseInt(lastKeyArrayMatch[2], 10);
          if (typeof valueOrFn === "function") {
            current[arrayName][arrayIndex] = valueOrFn(
              current[arrayName][arrayIndex],
            );
          } else {
            current[arrayName][arrayIndex] = valueOrFn;
          }
        } else {
          if (typeof valueOrFn === "function") {
            current[lastKey] = valueOrFn(current[lastKey]);
          } else {
            current[lastKey] = valueOrFn;
          }
        }

        if (onDataChange) {
          setTimeout(() => onDataChange(newData), 0);
        }

        return newData;
      });
    },
    [onDataChange, isReadOnly],
  );

  const sections = [
    {
      id: "geral",
      title: "Geral",
      icon: Home,
      description: "Informações gerais do projeto",
    },
    {
      id: "servico",
      title: "Serviço",
      icon: Wrench,
      description: "Áreas de serviço e utilidades",
    },
    {
      id: "social",
      title: "Social",
      icon: Users,
      description: "Áreas sociais e de convivência",
    },
    {
      id: "privativo",
      title: "Privativo",
      icon: Bed,
      description: "Áreas privadas e íntimas",
    },
    {
      id: "fachada",
      title: "Fachada",
      icon: Eye,
      description: "Características da fachada",
    },
    {
      id: "identidadeEstetica",
      title: "Identidade Estética",
      icon: Palette,
      description: "Estilo e preferências estéticas",
    },
    {
      id: "questionario",
      title: "Questionário",
      icon: HelpCircle,
      description: "Perguntas personalizadas",
    },
  ];

  const handleSectionChange = (sectionIndex: number) => {
    setCurrentSection(sectionIndex);
  };

  const handleNext = () => {
    if (currentSection < sections.length - 1) {
      setCurrentSection(currentSection + 1);
    }
  };

  const handlePrevious = () => {
    if (currentSection > 0) {
      setCurrentSection(currentSection - 1);
    }
  };

  const currentSectionData = sections[currentSection];

  // Q-FA3.2: chave de visibilidade ausente = card visível. O pai (Briefings.tsx)
  // alterna com `!valor`, e `!undefined` daria `true` (o card continuaria
  // visível no 1º clique). Quando a chave não existe, chamamos duas vezes:
  // undefined → true → false, e o card oculta no mesmo clique.
  const handleToggleVisibility = (
    section: keyof BriefingVisibility,
    field: string,
  ) => {
    if (!onToggleVisibility) return;
    // Item 271.25 (sobra 3): o Briefings.tsx passou a alternar certo quando a chave não existe — sem chamada dupla
    onToggleVisibility(section, field);
  };

  const renderSectionForm = () => {
    const commonProps = {
      formData: formData,
      updateFormData,
      visibility: activeVisibility,
      isTemplateBuilder,
      onToggleVisibility: handleToggleVisibility,
      readOnly: isReadOnly, // 3. PASSANDO PROP READ-ONLY (Seus subcomponentes devem suportar isso)
    };

    switch (currentSectionData.id) {
      case "geral":
        return <BriefingGeralForm {...commonProps} />;
      case "servico":
        return <BriefingServicoForm {...commonProps} />;
      case "social":
        return <BriefingSocialForm {...commonProps} />;
      case "privativo":
        return <BriefingPrivativoForm {...commonProps} />;
      case "fachada":
        return <BriefingFachadaForm {...commonProps} />;
      case "identidadeEstetica":
        return <BriefingIdentidadeEsteticaForm {...commonProps} />;
      case "questionario":
        // Item 264 (#36): lixeira em pergunta aprendida — só no preenchimento, não no construtor de modelo
        return (
          <BriefingQuestionarioForm
            {...commonProps}
            learnedNorms={
              isTemplateBuilder
                ? undefined
                : new Set(learnedQuestions.map((q) => normalizeQuestion(q.pergunta)))
            }
            canForgetLearned={!isTemplateBuilder && canForgetLearned}
            onForgetLearned={isTemplateBuilder ? undefined : handleForgetLearned}
          />
        );
      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-primary-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Carregando briefing...</p>
        </div>
      </div>
    );
  }

  const formatTime = (date: Date | null) => {
    if (!date) return "";
    return date.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const sectionForm = (
    <SectionErrorBoundary label={currentSectionData.title}>{renderSectionForm()}</SectionErrorBoundary>
  );

  const SectionIcon = currentSectionData.icon;

  // Cabeçalho do setor + abas (um só layout para construtor e preenchimento — FA-3.3)
  const sectorBar = (
    <div className="sticky top-0 z-10 -mx-4 border-b border-gray-200 bg-white/95 px-4 py-2 backdrop-blur-sm md:-mx-6 md:px-6">
      <SectorTabs
        sections={sections}
        current={currentSection}
        onChange={handleSectionChange}
        trailing={
          isTemplateBuilder ? (
            <span className="hidden items-center gap-1 rounded-md bg-primary-50 px-2.5 py-1 text-[11px] font-medium text-primary-700 lg:flex">
              <Eye size={12} /> Use os "olhos" para ocultar campos
            </span>
          ) : !isReadOnly ? (
            <button
              type="button"
              onClick={handleSaveAndClose}
              disabled={isSaving}
              className="flex items-center gap-1.5 rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary-700 disabled:opacity-50"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span className="hidden sm:inline">Salvar e Fechar</span>
            </button>
          ) : undefined
        }
      />
    </div>
  );

  const sectionHeading = (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100">
        <SectionIcon size={18} className="text-primary-500" />
      </div>
      <div>
        <h2 className="text-base font-semibold text-gray-900">{currentSectionData.title}</h2>
        <p className="text-xs text-gray-400">{currentSectionData.description}</p>
      </div>
      <span className="ml-auto text-xs text-gray-400">
        {currentSection + 1} de {sections.length}
      </span>
    </div>
  );

  const footerNav = (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={() => {
          if (currentSection === 0) void handleExit();
          else handlePrevious();
        }}
        className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50"
      >
        <ArrowLeft size={16} />
        <span>{currentSection === 0 ? "Voltar" : "Anterior"}</span>
      </button>

      <span className="text-xs text-gray-400">
        {currentSection + 1} de {sections.length}
      </span>

      {currentSection === sections.length - 1 ? (
        !isReadOnly && (
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 rounded-lg bg-primary-500 px-4 py-2 text-sm text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            <span>Salvar final</span>
          </button>
        )
      ) : (
        <button
          type="button"
          onClick={handleNext}
          className="rounded-lg bg-primary-500 px-4 py-2 text-sm text-white transition-colors hover:bg-primary-600"
        >
          Próximo
        </button>
      )}
    </div>
  );

  if (isTemplateBuilder) {
    return (
      <div className="px-4 pb-6 md:px-6">
        {sectorBar}
        <div className="mt-4 space-y-4">
          {sectionHeading}
          {sectionForm}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pb-6 md:px-6">
      {/* Cabeçalho da página */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex min-w-0 items-center gap-3">
          {/* Item 300 (R4-31): a seta do cabeçalho sai do briefing (antes, fora do Geral, voltava para o Geral); o
              salvamento automático grava o que estiver pendente ao sair */}
          <button
            type="button"
            onClick={() => void handleExit()}
            className="rounded-lg p-2 transition-colors hover:bg-gray-100"
            aria-label="Voltar"
            title="Sair do briefing"
          >
            <ArrowLeft size={20} className="text-secondary-500" />
          </button>
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-bold text-secondary-500">
              {isReadOnly ? "Visualizar briefing" : isEditMode ? "Editar briefing" : "Novo briefing"}
              <span className="truncate text-base font-normal text-gray-400">
                {storedTemplateName || templateName || "Briefing personalizado"}
              </span>
              <BriefingStatusBadge status={briefingStatus} />
              {isReadOnly && (
                <span className="flex items-center gap-1 rounded-full border border-primary-200 bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700">
                  <Eye size={12} /> Apenas leitura
                </span>
              )}
            </h1>
            {/* Item 304: o projeto e o cliente, como na leitura — abrem a página deles (para quem pode abrir) */}
            {headerProject && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                <BriefingProjectLinks
                  projectId={headerProject.id}
                  projectName={headerProject.nome_project || headerProject.title || ""}
                  projectStatus={headerProject.status}
                  clientId={headerProject.client?.id || headerProject.client_id}
                  clientName={headerProject.client?.name || ""}
                  onNavigate={(to) => void handleOpenFromHeader(to)}
                />
              </div>
            )}
            <p className="text-xs text-gray-400">
              {isReadOnly
                ? "Consulte as informações para o desenvolvimento do projeto."
                : isEditMode
                  ? "Atualize as informações do briefing."
                  : "Preencha as informações para o desenvolvimento do projeto."}
            </p>
          </div>
        </div>

        {/* STATUS DE AUTOSAVE (só na edição, não em leitura) */}
        {isEditMode && !isReadOnly && (
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600 shadow-sm">
            {autosaveStatus === "saving" && (
              <>
                <Loader2 size={14} className="animate-spin text-primary-500" />
                <span>Salvando…</span>
              </>
            )}
            {autosaveStatus === "saved" && lastSavedAt && (
              <>
                <CheckCircle2 size={14} className="text-green-500" />
                <span>Salvo às {formatTime(lastSavedAt)}</span>
              </>
            )}
            {autosaveStatus === "error" && (
              <>
                <AlertCircle size={14} className="text-red-500" />
                <span className="text-red-600">Erro ao salvar</span>
              </>
            )}
            {autosaveStatus === "idle" && <span className="text-gray-400">Salvamento automático</span>}
          </div>
        )}
      </div>

      {sectorBar}

      <div className="mt-4 space-y-4">
        {sectionHeading}
        {sectionForm}
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">{footerNav}</div>
      </div>
      {systemDialog}
    </div>
  );
};

export default BriefingForm;
