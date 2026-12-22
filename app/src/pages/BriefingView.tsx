import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  ArrowLeft,
  Edit,
  FileText,
  Users,
  Calendar,
  Loader2,
  FileDown,
} from "lucide-react";
import { briefingService, BriefingRecord } from "../services/briefingService";
import { projectService } from "../services/projectService";
import { activeProjectMembers, formatProjectMember } from "../utils/projectMembers.ts";
import { useProjectAccess } from "../hooks/useProjectAccess.ts";
import { SectorTabs } from "../components/briefing/kit/index.ts";
import { SectionErrorBoundary } from "../components/briefing/kit/SectionErrorBoundary.tsx";
import {
  BRIEFING_READ_SECTIONS,
  renderBriefingSectionContent,
} from "../components/briefing/view/BriefingSectionContent.tsx";
import BriefingStatusBadge from "../components/briefing/BriefingStatusBadge.tsx";
import BriefingProjectLinks from "../components/briefing/BriefingProjectLinks.tsx";
import BriefingContinuacaoBanner, { type BriefingLinkProjeto } from "../components/briefing/BriefingContinuacaoBanner.tsx";
import { useViewMemory } from "../hooks/useViewMemory.ts";
import { systemDialogs } from "../utils/systemDialogs.ts";
import { projectItemService, type ProjectItem } from "../services/projectItemService";
import { buildItemLinker, buildItemsView, itemPreviewLine } from "../utils/projectItemsView.ts";
import ProjectItemPreview from "../components/projects/items/ProjectItemPreview.tsx";

interface BriefingViewProps {
  briefingId: string;
  onBack: () => void;
  /** "Editar": abre a edição no setor que estava sendo lido (rodada 2, item 5a). */
  onEdit: (sectionId: string) => void;
  /** Setor (id) em que a leitura abre — vem de "Salvar e Fechar"/"Cancelar" da edição. */
  initialSection?: string;
  projectName?: string;
  clientName?: string;
}

/** Ordem dos setores (a mesma do array `sections` dentro do componente e do BriefingForm). */
const SECTION_IDS = ["geral", "servico", "social", "privativo", "fachada", "identidadeEstetica", "questionario"];

const BriefingView: React.FC<BriefingViewProps> = ({
  briefingId,
  onBack,
  onEdit,
  initialSection,
  projectName,
  clientName,
}) => {
  const [briefing, setBriefing] = useState<BriefingRecord | null>(null);
  // Item 3 (Bloco 57): a ligação com o briefing de origem e com as continuações (só informação; sem as colunas, nada)
  const [ligacao, setLigacao] = useState<{ origem: BriefingLinkProjeto | null; continuacoes: BriefingLinkProjeto[] }>({ origem: null, continuacoes: [] });
  useEffect(() => {
    if (!briefing?.id) { setLigacao({ origem: null, continuacoes: [] }); return; }
    let cancelled = false;
    briefingService.getBriefingLinks(briefing).then((res) => { if (!cancelled) setLigacao(res); }).catch(() => {});
    return () => { cancelled = true; };
  }, [briefing?.id, briefing?.continued_from, briefing?.continued_from_project_name]);
  // "Editar" — manager+ sempre; o Coordenador (team) em qualquer projeto do escritório (Item 306, decisão de 07/11/2026 —
  // antes, Item 292 (c), só na equipe); o Colaborador nunca
  const briefingAccess = useProjectAccess(briefing?.project_id ?? null);
  const canEdit = briefingAccess.canEditBriefing;
  // Projeto do briefing (nome, cliente, integrantes) para o cabeçalho e para a impressão (rodada 3, item 5)
  const [project, setProject] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Item 304: o setor lido volta como estava ao voltar do projeto ou da ficha do cliente abertos pelo cabeçalho
  const [currentSection, setCurrentSection] = useViewMemory("briefing:setor", () =>
    Math.max(0, SECTION_IDS.indexOf(initialSection || "")),
  );
  // Item 302 (Parte 9): os itens de "Eletros e mobiliário" do projeto — o item da leitura que tem eletro ganha o clique
  const [items, setItems] = useState<ProjectItem[]>([]);
  // ajuste 8: o clique num item DIVIDIDO abre a janela com todas as partes (os ids ligados à chave)
  const [previewItemIds, setPreviewItemIds] = useState<string[]>([]);

  const loadBriefing = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const result = await briefingService.getBriefingById(briefingId);
    if (result.success && result.data) {
      setBriefing(result.data);
      if (result.data.project_id) {
        const [proj, its] = await Promise.all([projectService.getProjectById(result.data.project_id), projectItemService.getItems(result.data.project_id)]);
        setProject(proj.success && proj.data ? proj.data : null);
        setItems(its.success && its.data ? its.data : []);
      }
    } else {
      setError(result.error || "Erro ao carregar briefing");
    }
    setIsLoading(false);
  }, [briefingId]);

  const existingIds = useMemo(() => new Set(items.map((i) => i.id)), [items]);
  const linkFor = useMemo(() => buildItemLinker(briefing?.data, briefing?.visibility, existingIds), [briefing, existingIds]);
  const itemsView = useMemo(() => (briefing ? buildItemsView(items, { id: briefing.id, data: briefing.data, visibility: briefing.visibility }) : null), [items, briefing]);
  const previewItem = previewItemIds.length > 0 ? items.find((i) => i.id === previewItemIds[0]) || null : null;
  const previewView = previewItem && itemsView ? itemsView.views.find((v) => v.item.id === previewItem.id) : undefined;
  // as partes (2 ou mais ids): cada uma com a quantidade dela, na ordem da divisão
  const previewParts = useMemo(
    () => (previewItemIds.length >= 2 ? previewItemIds.map((id) => ({ item: items.find((i) => i.id === id), qtd: itemsView?.views.find((v) => v.item.id === id)?.qtd ?? 1 })).filter((p): p is { item: ProjectItem; qtd: number } => !!p.item) : undefined),
    [previewItemIds, items, itemsView],
  );
  const openItem = useCallback((itemIds: string[]) => setPreviewItemIds(itemIds), []);
  const pendingItem = useCallback(() => {
    void systemDialogs.alert("Ainda não está em Eletros e mobiliário — vai ao sair da edição do briefing.", { title: "Eletros e mobiliário" });
  }, []);
  const closePreview = useCallback(() => setPreviewItemIds([]), []);

  useEffect(() => {
    loadBriefing();
  }, [loadBriefing]);

  const sections = BRIEFING_READ_SECTIONS;

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Nome do projeto e do cliente: das props (quando a tela que abriu passou) ou do projeto carregado
  const nomeProjeto = projectName || project?.nome_project || project?.title || "";
  const nomeCliente = clientName || project?.client?.name || "";
  const integrantes = activeProjectMembers(project);

  const handleExportToPDF = async () => {
    if (!briefing) return;

    const params = new URLSearchParams({
      briefingId: briefing.id,
    });

    if (nomeProjeto) params.set("projectName", nomeProjeto);
    if (nomeCliente) params.set("clientName", nomeCliente);

    const printWindow = window.open(
      `/print/briefing?${params.toString()}`,
      "_blank",
    );

    // Item 300 (R4-32): pop-up bloqueado é aviso — antes virava "Erro ao carregar briefing" na leitura inteira
    if (!printWindow) {
      void systemDialogs.alert(
        "O navegador bloqueou a janela do PDF. Permita janelas (pop-ups) para este site e clique em Salvar PDF de novo.",
      );
    }
  };

  const renderSection = (
    sectionId: string,
    data: Record<string, unknown> | null,
  ) => {
    // Item 300 (R4-32): só os cards que o modelo do briefing deixou visíveis (a mesma montagem da impressão)
    const content = renderBriefingSectionContent(sectionId, data, briefing?.visibility, briefing?.data?.hiddenItems, {
      jaPossui: briefing?.data?.jaPossui,
      linkFor,
      onOpenItem: openItem,
      onPendingItem: pendingItem,
    });

    if (!content) {
      return (
        <div className="text-center py-12 text-gray-500">
          <p>Nenhum dado disponível para esta seção</p>
        </div>
      );
    }

    return content;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-primary-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Carregando briefing...</p>
        </div>
      </div>
    );
  }

  if (error || !briefing) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-red-600" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Erro ao carregar briefing
          </h3>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={onBack}
            className="px-6 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  const currentSectionData = sections[currentSection];
  const sectionData = briefing.data[currentSectionData.id];
  const SectionIcon = currentSectionData.icon;

  return (
    <div className="px-4 pb-6 md:px-6">
      {/* Cabeçalho da página */}
      <div className="hide-on-print flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg p-2 transition-colors hover:bg-gray-100"
            aria-label="Voltar"
          >
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900">
              <FileText className="h-5 w-5 shrink-0 text-primary-500" />
              <span className="truncate">{briefing.template_name}</span>
              <BriefingStatusBadge status={briefing.status} />
            </h1>
            {/* Item 3 (Bloco 57): a faixa "Continuação do briefing de [projeto]" / "Continuado em [projeto]", com o link
                para quem pode abrir o projeto (no portal, só o nome — GuestProjectView) */}
            <BriefingContinuacaoBanner origem={ligacao.origem} continuacoes={ligacao.continuacoes} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
              {/* Item 304: o projeto e o cliente abrem a página deles (para quem pode abrir); o voltar de lá volta aqui */}
              <BriefingProjectLinks
                projectId={briefing.project_id}
                projectName={nomeProjeto}
                projectStatus={project?.status}
                clientId={project?.client?.id || project?.client_id}
                clientName={nomeCliente}
              />
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                Criado em {formatDateTime(briefing.created_at)}
              </span>
            </div>
            {/* Integrantes do projeto, um por linha — a mesma informação da capa da impressão (rodada 3, item 5) */}
            {integrantes.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-xs text-gray-500">
                {integrantes.map((m, i) => (
                  <li key={i} className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    {/* Bloco 36: a data completa do integrante só para a gestão; os outros veem DD/MM */}
                    {formatProjectMember(m, { fullDate: briefingAccess.isManagerPlus })}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportToPDF}
            className="flex items-center gap-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-100"
          >
            <FileDown className="h-4 w-4" />
            <span>Salvar PDF</span>
          </button>
          {/* BOTÃO EDITAR — manager+, ou o Coordenador na equipe do projeto (Item 292) */}
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit(currentSectionData.id)}
              className="flex items-center gap-2 rounded-lg bg-primary-500 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
            >
              <Edit className="h-4 w-4" />
              <span>Editar</span>
            </button>
          )}
        </div>
      </div>

      {/* Abas dos setores (stepper abaixo de md) */}
      <div className="hide-on-print sticky top-0 z-10 -mx-4 border-b border-gray-200 bg-white/95 px-4 py-2 backdrop-blur-sm md:-mx-6 md:px-6">
        <SectorTabs sections={sections} current={currentSection} onChange={setCurrentSection} />
      </div>

      <div className="mt-4 space-y-4">
        {/* Título do setor */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100">
            <SectionIcon className="h-[18px] w-[18px] text-primary-500" />
          </div>
          <h2 className="text-base font-semibold text-gray-900">{currentSectionData.title}</h2>
          <span className="ml-auto text-xs text-gray-400">
            {currentSection + 1} de {sections.length}
          </span>
        </div>

        {/* Conteúdo do setor */}
        <SectionErrorBoundary label={currentSectionData.title}>
          {renderSection(currentSectionData.id, sectionData)}
        </SectionErrorBoundary>

        {/* Navegação */}
        <div className="hide-on-print rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (currentSection > 0) setCurrentSection(currentSection - 1);
                else onBack();
              }}
              className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{currentSection === 0 ? "Voltar" : "Anterior"}</span>
            </button>
            <span className="text-xs text-gray-400">
              {currentSection + 1} de {sections.length}
            </span>
            <button
              type="button"
              onClick={() => {
                if (currentSection < sections.length - 1) setCurrentSection(currentSection + 1);
              }}
              disabled={currentSection === sections.length - 1}
              className="rounded-lg bg-primary-500 px-4 py-2 text-sm text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Próximo
            </button>
          </div>
        </div>
      </div>
      {/* Item 302 (Parte 9): a janela do item, só para ver, aberta pelo clique na leitura */}
      {previewItem && <ProjectItemPreview item={previewItem} parts={previewParts} briefingLine={itemPreviewLine(previewView, !!itemsView?.agrupado)} onClose={closePreview} />}
    </div>
  );
};

export default BriefingView;
