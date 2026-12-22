import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, FileText, Home, Lock, User, X } from "lucide-react";
import { SectorTabs } from "../kit/index.ts";
import { SectionErrorBoundary } from "../kit/SectionErrorBoundary.tsx";
import { BRIEFING_READ_SECTIONS, renderBriefingSectionContent } from "./BriefingSectionContent.tsx";
import { projectItemService, type ProjectItem } from "../../../services/projectItemService";
import { buildItemLinker, buildItemsView, itemPreviewLine } from "../../../utils/projectItemsView.ts";
import ProjectItemPreview from "../../projects/items/ProjectItemPreview.tsx";
import { systemDialogs } from "../../../utils/systemDialogs.ts";

// Item 300 (R4-32): leitura do briefing no portal do cliente — o olho do briefing não abria nada (o convidado não entra
// na rota interna /briefings/:id). Os mesmos setores, cards e títulos da leitura interna, só os cards que o modelo
// deixou visíveis; sem Editar e sem PDF.

export interface BriefingReadModalBriefing {
  id?: string;
  template_name: string;
  updated_at?: string | null;
  created_at: string;
  data: any;
  visibility?: unknown;
}

interface BriefingReadModalProps {
  briefing: BriefingReadModalBriefing | null;
  onClose: () => void;
  /** Item 302 (Parte 9): o projeto, para o clique no item abrir a janela dele (o cliente lê os itens do projeto dele) */
  projectId?: string;
  /** Item 304: o projeto e o cliente no cabeçalho, como na leitura interna — o projeto leva à página do projeto no
   *  portal (a que está atrás desta janela: fecha a janela); o cliente fica como texto */
  projectName?: string | null;
  clientName?: string | null;
}

const BriefingReadModal: React.FC<BriefingReadModalProps> = ({ briefing, onClose, projectId, projectName, clientName }) => {
  const [current, setCurrent] = useState(0);
  const [items, setItems] = useState<ProjectItem[]>([]);
  // ajuste 8: o clique num item DIVIDIDO abre a janela com todas as partes (os ids ligados à chave)
  const [previewItemIds, setPreviewItemIds] = useState<string[]>([]);

  useEffect(() => {
    if (!briefing || !projectId) return;
    let cancelled = false;
    projectItemService.getItems(projectId).then((res) => {
      if (!cancelled) setItems(res.success && res.data ? res.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [briefing, projectId]);

  const existingIds = useMemo(() => new Set(items.map((i) => i.id)), [items]);
  const linkFor = useMemo(() => buildItemLinker(briefing?.data, briefing?.visibility, existingIds), [briefing, existingIds]);
  const itemsView = useMemo(() => (briefing ? buildItemsView(items, { id: briefing.id || "", data: briefing.data, visibility: briefing.visibility }) : null), [items, briefing]);
  const openItem = useCallback((itemIds: string[]) => setPreviewItemIds(itemIds), []);
  const pendingItem = useCallback(() => {
    void systemDialogs.alert("Ainda não está em Eletros e mobiliário — vai ao sair da edição do briefing.", { title: "Eletros e mobiliário" });
  }, []);
  const closePreview = useCallback(() => setPreviewItemIds([]), []);
  const previewItem = previewItemIds.length > 0 ? items.find((i) => i.id === previewItemIds[0]) || null : null;
  const previewView = previewItem && itemsView ? itemsView.views.find((v) => v.item.id === previewItem.id) : undefined;
  // as partes (2 ou mais ids): cada uma com a quantidade dela, na ordem da divisão
  const previewParts = useMemo(
    () => (previewItemIds.length >= 2 ? previewItemIds.map((id) => ({ item: items.find((i) => i.id === id), qtd: itemsView?.views.find((v) => v.item.id === id)?.qtd ?? 1 })).filter((p): p is { item: ProjectItem; qtd: number } => !!p.item) : undefined),
    [previewItemIds, items, itemsView],
  );

  useEffect(() => {
    if (!briefing) return;
    setCurrent(0);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && previewItemIds.length === 0) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [briefing, onClose, previewItemIds]);

  if (!briefing) return null;

  const section = BRIEFING_READ_SECTIONS[current];
  const content = renderBriefingSectionContent(
    section.id,
    briefing.data?.[section.id],
    briefing.visibility,
    briefing.data?.hiddenItems,
    { jaPossui: briefing.data?.jaPossui, linkFor: projectId ? linkFor : undefined, onOpenItem: projectId ? openItem : undefined, onPendingItem: pendingItem },
  );
  const atualizado = new Date(briefing.updated_at || briefing.created_at).toLocaleDateString("pt-BR");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={briefing.template_name || "Briefing"}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 bg-gray-50 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2 text-lg font-bold text-gray-800">
              <FileText size={20} className="shrink-0 text-primary-600" />
              <span className="min-w-0 truncate" title={briefing.template_name || "Briefing"}>{briefing.template_name || "Briefing"}</span>
              <span className="flex shrink-0 items-center gap-1 rounded-full border border-orange-200 bg-orange-100 px-2 py-0.5 text-xs font-normal text-orange-700">
                <Lock size={10} /> Leitura
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
              {projectName && (
                <span className="flex min-w-0 items-center gap-1">
                  <Home size={12} className="shrink-0" />
                  <button type="button" onClick={onClose} className="truncate underline-offset-2 hover:underline" title="Voltar para a página do projeto">
                    {projectName}
                  </button>
                </span>
              )}
              {clientName && (
                <span className="flex min-w-0 items-center gap-1">
                  <User size={12} className="shrink-0" />
                  <span className="truncate">{clientName}</span>
                </span>
              )}
              <span className="flex items-center gap-1">
                <Calendar size={12} /> Atualizado em {atualizado}
              </span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-gray-500 hover:bg-gray-200" title="Fechar" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="border-b border-gray-200 bg-white px-4 py-2 sm:px-6">
          <SectorTabs sections={BRIEFING_READ_SECTIONS} current={current} onChange={setCurrent} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-gray-50/50 p-4 sm:p-6">
          <SectionErrorBoundary label={section.title}>
            {content || (
              <div className="py-12 text-center text-gray-500">
                <p>Nenhum dado disponível para esta seção</p>
              </div>
            )}
          </SectionErrorBoundary>
        </div>
      </div>
      {previewItem && <ProjectItemPreview item={previewItem} parts={previewParts} briefingLine={itemPreviewLine(previewView, !!itemsView?.agrupado, false)} onClose={closePreview} />}
    </div>
  );
};

export default BriefingReadModal;
