import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  HardHat,
  Plus,
  Trash2,
  GripVertical,
  CheckCircle2,
  Circle,
  Clock,
  AlertOctagon,
  ChevronDown,
  Send,
  Calendar,
  User,
  Pencil,
  Check,
  X,
  BookOpen,
  Loader2,
  Camera,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  DragDropContext,
  Droppable,
  Draggable,
  DropResult,
} from "@hello-pangea/dnd";
import {
  projectConstructionTrackerService,
  CONSTRUCTION_IMAGE_MAX_BYTES,
  ProjectConstructionStage,
  ProjectConstructionNote,
  StageStatus,
} from "../../services/projectConstructionTrackerService";
import { acceptAttribute, acceptedTypesLabel, checkUploadFile } from "../../utils/fileAcceptance.ts";
import { useAuth } from "../../contexts/AuthContext";
import { useProjectAccess } from "../../hooks/useProjectAccess.ts";
import { usePlan } from "../../contexts/PlanContext.tsx";
import UpgradeNotice from "../plans/UpgradeNotice.tsx";
import { useDraft } from "../../hooks/useDraft.ts";
import { draftKey } from "../../utils/drafts.ts";
import DraftRecoveredBanner from "../ui/DraftRecoveredBanner.tsx";
import { TEXT_KEPT_MESSAGE, isNetworkError } from "../../services/readFailure.ts";
import {
  extractStoragePath,
  resolveSignedUrl,
} from "../../services/storageUrls";
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { storedDayISO, localISODate } from '../../utils/dateOnly.ts';

// Item 301 (parte 7, resposta 1 do Pedro): "Previsto: início – fim" da etapa (as colunas start_date/end_date já existiam,
// sem tela). Opcional; quem edita a etapa muda; o portal só lê; sem alerta. "03/11" no ano corrente, "03/11/27" fora dele.
const previstoDia = (value?: string | null): string => {
  const iso = storedDayISO(value);
  if (!iso) return '';
  const dm = `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  return iso.slice(0, 4) === String(new Date().getFullYear()) ? dm : `${dm}/${iso.slice(2, 4)}`;
};
// Item 301 (ajuste 1, pedido do Pedro): etapa ATRASADA = o fim previsto já passou (antes de hoje) e ela não está concluída.
// Só na tela do escritório — no portal do cliente/construtor a data aparece normal.
const isStageLate = (stage: { status: StageStatus; end_date?: string | null }): boolean => {
  const end = storedDayISO(stage.end_date);
  return !!end && stage.status !== 'completed' && end < localISODate();
};
const previstoTexto = (start?: string | null, end?: string | null): string => {
  const a = previstoDia(start);
  const b = previstoDia(end);
  if (a && b) return a === b ? a : `${a} – ${b}`;
  if (a) return `a partir de ${a}`;
  if (b) return `até ${b}`;
  return '';
};

// ============================================================================
// TYPES & CONSTANTS
//
// Etapa 9 da migração de leitura sem autenticação (Item 1 da auditoria de
// segurança) — ⚠️ maior risco do plano: única tela com guestMode real, e
// note.image_urls usado tanto pra exibir quanto como identidade no fluxo
// de edição. Desenho: cache de signed URL (`resolvedUrls`) chaveado pelo
// PATH da imagem (não pelo id da nota — uma nota tem várias imagens).
// editImages/removedImages guardam path puro (extraído via
// extractStoragePath em handleStartEdit) — a signed URL vive só em
// resolvedUrls, nunca entra na lógica de comparação/remoção. Blobs locais
// (pendingImages/imagePreviews, formulário de nota nova) não são tocados.
//
// projectConstructionTrackerService.ts (Etapa 10, ainda não migrado)
// continua gravando getPublicUrl() completa — extractStoragePath aceita
// os dois formatos.
// ============================================================================

const BUCKET_NAME = "construction_media";

// Mesmos valores das Etapas 2/4/6 — expiresIn de resolveSignedUrl é 1h (storageUrls.ts).
const PROACTIVE_REFRESH_INTERVAL_MS = 50 * 60 * 1000;
const MAX_RETRY_ATTEMPTS = 2;

interface StatusConfig {
  label: string;
  bg: string;
  text: string;
  border: string;
  icon: React.ReactNode;
}

const STATUS_CONFIG: Record<StageStatus, StatusConfig> = {
  pending: {
    label: "Pendente",
    bg: "bg-gray-100",
    text: "text-gray-600",
    border: "border-gray-200",
    icon: <Circle size={12} />,
  },
  in_progress: {
    label: "Em Andamento",
    bg: "bg-primary-50",
    text: "text-primary-700",
    border: "border-primary-200",
    icon: <Clock size={12} />,
  },
  completed: {
    label: "Concluído",
    bg: "bg-green-50",
    text: "text-green-700",
    border: "border-green-200",
    icon: <CheckCircle2 size={12} />,
  },
  blocked: {
    label: "Impedimento",
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-200",
    icon: <AlertOctagon size={12} />,
  },
};

const ALL_STATUSES: StageStatus[] = [
  "pending",
  "in_progress",
  "completed",
  "blocked",
];

// ============================================================================
// HELPER: Format date in friendly Brazilian Portuguese
// ============================================================================
const formatFriendlyDate = (isoString: string): string => {
  const date = new Date(isoString);
  const day = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
  }).format(date);
  const time = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return `${day} às ${time}`;
};

// ============================================================================
// HELPER: Nome do autor da nota (Item 263, #37)
// Convidado mostra o tipo ("Pedro Cliente · Cliente", "Pedro Construtor · Construtor"); equipe sem sufixo.
// ============================================================================
const AUTHOR_KIND_SUFFIX: Record<string, string> = {
  client: " · Cliente",
  builder: " · Construtor",
};

const formatAuthorName = (
  author: ProjectConstructionNote["author"],
  guestMode: boolean,
): string =>
  author?.full_name
    ? `${author.full_name}${(author.kind && AUTHOR_KIND_SUFFIX[author.kind]) || ""}`
    : guestMode
      ? "Convidado"
      : "Usuário";

// ============================================================================
// SUB-COMPONENT: Status Badge Dropdown
// ============================================================================
interface StatusBadgeProps {
  status: StageStatus;
  onChange: (status: StageStatus) => void;
  disabled?: boolean;
}

const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  onChange,
  disabled,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cfg = STATUS_CONFIG[status];

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        className={`
                    inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold
                    border transition-all select-none
                    ${cfg.bg} ${cfg.text} ${cfg.border}
                    ${disabled ? "cursor-default opacity-100" : "cursor-pointer hover:opacity-80"}
                `}
      >
        {cfg.icon}
        {cfg.label}
        {!disabled && <ChevronDown size={10} className="opacity-60" />}
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 z-[100] bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden min-w-[160px]">
          {ALL_STATUSES.map((s) => {
            const c = STATUS_CONFIG[s];
            return (
              <button
                key={s}
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                }}
                className={`
                                    w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold
                                    hover:bg-gray-50 transition-colors text-left
                                    ${s === status ? `${c.bg} ${c.text}` : "text-gray-700"}
                                `}
              >
                <span className={`${c.text}`}>{c.icon}</span>
                {c.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// SUB-COMPONENT: Lightbox / Carousel Modal
// ============================================================================
interface LightboxState {
  images: string[]; // paths puros, não URLs — resolvidos via resolvedUrls
  currentIndex: number;
}

interface LightboxModalProps {
  lightbox: LightboxState;
  onClose: () => void;
  resolvedUrls: Record<string, string>;
  onImageError: (path: string) => void;
}

const LightboxModal: React.FC<LightboxModalProps> = ({
  lightbox,
  onClose,
  resolvedUrls,
  onImageError,
}) => {
  const [idx, setIdx] = useState(lightbox.currentIndex);
  const total = lightbox.images.length;

  const prev = () => setIdx((i) => (i - 1 + total) % total);
  const next = () => setIdx((i) => (i + 1) % total);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [total]);

  // Lock body scroll while open
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center"
      onClick={onClose}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
      >
        <X size={22} />
      </button>

      {/* Counter */}
      {total > 1 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 text-white/60 text-sm font-medium z-10 bg-black/40 px-3 py-1 rounded-full">
          {idx + 1} / {total}
        </div>
      )}

      {/* Prev arrow */}
      {total > 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            prev();
          }}
          className="absolute left-4 top-1/2 -translate-y-1/2 p-3 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
        >
          <ChevronLeft size={28} />
        </button>
      )}

      {/* Main image */}
      {resolvedUrls[lightbox.images[idx]] ? (
        <img
          src={resolvedUrls[lightbox.images[idx]]}
          alt={`Foto ${idx + 1}`}
          className="max-h-screen max-w-[calc(100vw-120px)] object-contain p-4 select-none"
          onClick={(e) => e.stopPropagation()}
          onError={() => onImageError(lightbox.images[idx])}
        />
      ) : (
        <div onClick={(e) => e.stopPropagation()}>
          <Loader2 size={28} className="animate-spin text-white/50" />
        </div>
      )}

      {/* Next arrow */}
      {total > 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            next();
          }}
          className="absolute right-4 top-1/2 -translate-y-1/2 p-3 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
        >
          <ChevronRight size={28} />
        </button>
      )}

      {/* Thumbnail strip (when more than 1 image) */}
      {total > 1 && (
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-10"
          onClick={(e) => e.stopPropagation()}
        >
          {lightbox.images.map((path, i) => (
            <button key={i} onClick={() => setIdx(i)}>
              {resolvedUrls[path] ? (
                <img
                  src={resolvedUrls[path]}
                  alt={`Miniatura ${i + 1}`}
                  className={`w-12 h-12 object-cover rounded-lg border-2 transition-all ${
                    i === idx
                      ? "border-white opacity-100"
                      : "border-white/20 opacity-50 hover:opacity-80"
                  }`}
                  onError={() => onImageError(path)}
                />
              ) : (
                <div className="w-12 h-12 rounded-lg border-2 border-white/20 bg-white/5 flex items-center justify-center">
                  <Loader2 size={12} className="animate-spin text-white/40" />
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================
interface ProjectConstructionTrackerProps {
  projectId: string;
  refreshKey?: number;
  onRequestTemplate: () => void;
  guestMode?: boolean;
  guestOfficeId?: string;
  /** Item 263 (#37): mostra o seletor de status da etapa (default true). Falso = badge fixo, só leitura. */
  canChangeStatus?: boolean;
}

const ProjectConstructionTracker: React.FC<ProjectConstructionTrackerProps> = ({
  projectId,
  refreshKey = 0,
  onRequestTemplate,
  guestMode = false,
  guestOfficeId,
  canChangeStatus = true,
}) => {
  const { user } = useAuth();
  // Item 270 (#65): na equipe interna, a Obra é de owner/admin/manager e de quem está na equipe do projeto
  const projectAccess = useProjectAccess(guestMode ? null : projectId);
  // Item 276.3: diário de obra e roteiros são Pro+ (gate só na tela interna; no portal a aba inteira segue o plano do
  // escritório do projeto — 276.4)
  const { has: planHas } = usePlan();
  const diaryLocked = !guestMode && !planHas('construction_diary');
  const templatesLocked = !guestMode && !planHas('construction_templates');

  const [stages, setStages] = useState<ProjectConstructionStage[]>([]);
  const [notes, setNotes] = useState<ProjectConstructionNote[]>([]);
  const [loading, setLoading] = useState(true);

  // ── Note compose form ────────────────────────────────────────────────────
  const [noteContent, setNoteContent] = useState("");
  const [noteStageId, setNoteStageId] = useState<string | null>(null);
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);

  // Photo uploads (compose)
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Stage inline editing ─────────────────────────────────────────────────
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  // Item 301 (resposta 1): datas previstas da etapa
  const [editingDatesId, setEditingDatesId] = useState<string | null>(null);
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");

  // ── Add stage ───────────────────────────────────────────────────────────
  const [newStageName, setNewStageName] = useState("");
  const [isAddingStage, setIsAddingStage] = useState(false);

  // ── Note edit mode ───────────────────────────────────────────────────────
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editStageId, setEditStageId] = useState<string | null>(null);
  const [editImages, setEditImages] = useState<string[]>([]); // paths puros (não URLs) — identidade, ver handleStartEdit
  const [removedImages, setRemovedImages] = useState<string[]>([]); // to be deleted from storage
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // ── Lightbox ────────────────────────────────────────────────────────────
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  // Cache de signed URLs já resolvidas, chaveado por PATH da imagem (não
  // por id da nota — uma nota pode ter várias imagens). Contador de
  // tentativas de re-resolução via onError fica em ref, não state.
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const retryCountRef = useRef<Record<string, number>>({});

  // ── Resolução de signed URL ─────────────────────────────────────────────
  const resolveImagePaths = useCallback(async (paths: string[]) => {
    const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
    if (uniquePaths.length === 0) return;
    const entries = await Promise.all(
      uniquePaths.map(async (path) => {
        const result = await resolveSignedUrl(BUCKET_NAME, path);
        return [path, result.success ? (result.url ?? null) : null] as const;
      }),
    );
    setResolvedUrls((prev) => {
      const next = { ...prev };
      for (const [path, url] of entries) {
        if (url) next[path] = url;
      }
      return next;
    });
  }, []);

  // Fallback reativo: dispara quando uma <img> falha ao carregar (signed URL
  // expirada). Re-resolve, até MAX_RETRY_ATTEMPTS — depois disso, desiste.
  const handleImageError = useCallback(
    (path: string) => {
      const attempts = retryCountRef.current[path] ?? 0;
      if (attempts >= MAX_RETRY_ATTEMPTS) return;
      retryCountRef.current[path] = attempts + 1;
      resolveImagePaths([path]);
    },
    [resolveImagePaths],
  );

  // ── RBAC helpers ─────────────────────────────────────────────────────────
  // guestMode overrides all RBAC: guests can only update status and post notes.
  // Item 270 (#65): internamente, etapas, roteiro, status e diário só para manager+ e autorizados — os outros veem.
  const canManageStages = !guestMode && projectAccess.canEditObra;
  const canChangeStageStatus = canChangeStatus && (guestMode || canManageStages);
  const canWriteNotes = guestMode || canManageStages;

  // Item 284.2 — rascunho no aparelho da nota do diário (interno e portal): a página recarregar ou sair da tela não perde
  // o texto (só o texto — as fotos escolhidas não ficam guardadas)
  const noteDraft = useDraft<string>({
    key: user && canWriteNotes && !diaryLocked ? draftKey(user.id, "obra-nota", projectId) : null,
    value: noteContent,
    baseline: "",
  });

  const canManageNote = (noteUserId: string): boolean => {
    if (!user) return false;
    if (user.id === noteUserId) return true;
    return ["owner", "admin", "manager"].includes(user.role || "");
  };

  // ── Data loading ─────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    const [stagesRes, notesRes] = await Promise.all([
      projectConstructionTrackerService.getProjectStages(projectId, guestMode),
      projectConstructionTrackerService.getProjectNotes(
        projectId,
        null,
        guestMode,
      ),
    ]);
    if (stagesRes.success) setStages(stagesRes.data || []);
    if (notesRes.success) {
      const notesData = notesRes.data || [];
      setNotes(notesData);
      const allPaths = notesData.flatMap((n) =>
        (n.image_urls || []).map((u) => extractStoragePath(u, BUCKET_NAME)),
      );
      await resolveImagePaths(allPaths);
    }
    setLoading(false);
  }, [projectId, guestMode, resolveImagePaths]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  // Renovação proativa: re-resolve todas as imagens visíveis periodicamente,
  // com margem antes da expiração de 1h.
  useEffect(() => {
    const allPaths = notes.flatMap((n) =>
      (n.image_urls || []).map((u) => extractStoragePath(u, BUCKET_NAME)),
    );
    if (allPaths.length === 0) return;
    const interval = setInterval(() => {
      resolveImagePaths(allPaths);
    }, PROACTIVE_REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [notes, resolveImagePaths]);

  // ── Progress ─────────────────────────────────────────────────────────────
  const completedCount = stages.filter((s) => s.status === "completed").length;
  const progress =
    stages.length > 0 ? Math.round((completedCount / stages.length) * 100) : 0;

  // ── Stage handlers ────────────────────────────────────────────────────────
  const handleStatusChange = async (stageId: string, status: StageStatus) => {
    if (!canChangeStageStatus) return;
    setStages((prev) =>
      prev.map((s) => (s.id === stageId ? { ...s, status } : s)),
    );
    const res = await projectConstructionTrackerService.updateStageStatus(
      stageId,
      { status },
      guestMode,
      guestMode ? guestOfficeId : user?.office_id,
    );
    // Item 263 (#37): o banco recusou (sem permissão ou erro) → desfaz a mudança otimista e avisa
    if (!res.success) {
      await loadData();
      void systemDialogs.alert(res.error || "Não foi possível alterar o status da etapa.");
    }
  };

  const handleAddStage = async () => {
    if (!newStageName.trim()) return;
    setIsAddingStage(true);
    const res = await projectConstructionTrackerService.addProjectStage(
      projectId,
      newStageName.trim(),
    );
    if (res.success && res.data) {
      setStages((prev) => [...prev, res.data!]);
      setNewStageName("");
    } else {
      void systemDialogs.alert(res.error || "Não foi possível adicionar a etapa.");
    }
    setIsAddingStage(false);
  };

  const handleStartRename = (stage: ProjectConstructionStage) => {
    setEditingStageId(stage.id);
    setEditingName(stage.name);
  };

  const handleConfirmRename = async (stageId: string) => {
    if (!editingName.trim()) {
      setEditingStageId(null);
      return;
    }
    setStages((prev) =>
      prev.map((s) =>
        s.id === stageId ? { ...s, name: editingName.trim() } : s,
      ),
    );
    setEditingStageId(null);
    const res = await projectConstructionTrackerService.updateProjectStage(stageId, {
      name: editingName.trim(),
    });
    // Item 270: recusado → volta o nome do banco e avisa
    if (!res.success) {
      await loadData();
      void systemDialogs.alert(res.error || "Não foi possível renomear a etapa.");
    }
  };

  // Item 301 (resposta 1): "Previsto: início – fim" — grava o dia (como o "Dia todo" das tarefas); vazio apaga
  const handleStartDates = (stage: ProjectConstructionStage) => {
    setEditingDatesId(stage.id);
    setDateStart(storedDayISO(stage.start_date));
    setDateEnd(storedDayISO(stage.end_date));
  };
  const handleSaveDates = async (stageId: string) => {
    if (dateStart && dateEnd && dateEnd < dateStart) {
      void systemDialogs.alert("O fim previsto precisa ser no mesmo dia ou depois do início.", { title: "Previsto" });
      return;
    }
    const updates = { start_date: dateStart || null, end_date: dateEnd || null };
    setEditingDatesId(null);
    setStages((prev) => prev.map((s) => (s.id === stageId ? { ...s, ...updates } : s)));
    const res = await projectConstructionTrackerService.updateProjectStage(stageId, updates);
    if (!res.success) {
      await loadData();
      void systemDialogs.alert(res.error || "Não foi possível gravar as datas previstas.");
    }
  };

  const handleDeleteStage = async (stageId: string) => {
    if (
      !(await systemDialogs.confirm(
        "Excluir esta etapa? As notas vinculadas serão preservadas.",
        { danger: true, confirmLabel: 'Excluir' },
      ))
    )
      return;
    setStages((prev) => prev.filter((s) => s.id !== stageId));
    const res = await projectConstructionTrackerService.deleteProjectStage(stageId);
    if (!res.success) {
      await loadData();
      void systemDialogs.alert(res.error || "Não foi possível excluir a etapa.");
    }
  };

  const handleDragEnd = async (result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index)
      return;
    const reordered = Array.from(stages);
    const [moved] = reordered.splice(result.source.index, 1);
    reordered.splice(result.destination.index, 0, moved);
    const withNewIndexes = reordered.map((s, i) => ({ ...s, order_index: i }));
    setStages(withNewIndexes);
    const results = await Promise.all(
      withNewIndexes.map((s) =>
        projectConstructionTrackerService.updateProjectStage(s.id, {
          order_index: s.order_index,
        }),
      ),
    );
    const failed = results.find((r) => !r.success);
    if (failed) {
      await loadData();
      void systemDialogs.alert(failed.error || "Não foi possível reordenar as etapas.");
    }
  };

  // ── Compose: Note handlers ────────────────────────────────────────────────

  // Regra de arquivos (10/11/2026): cada foto conferida pelo CONTEÚDO (perfil "imagens") e pelo limite de 10 MB antes de
  // entrar na prévia — as recusadas numa janela só, com o nome na frente; as aceitas entram
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (e.target) e.target.value = "";

    const validFiles: File[] = [];
    const newPreviews: string[] = [];
    const rejected: string[] = [];

    for (const file of files) {
      const check = await checkUploadFile(file, "imagens", { maxBytes: CONSTRUCTION_IMAGE_MAX_BYTES });
      if (check.ok) {
        validFiles.push(file);
        newPreviews.push(URL.createObjectURL(file));
      } else {
        rejected.push(`${file.name}: ${check.message}`);
      }
    }

    if (validFiles.length > 0) {
      setPendingImages((prev) => [...prev, ...validFiles]);
      setImagePreviews((prev) => [...prev, ...newPreviews]);
    }
    if (rejected.length > 0) {
      void systemDialogs.alert(`${rejected.length === 1 ? "Esta foto não será enviada" : "Algumas fotos não serão enviadas"}:\n\n${rejected.join("\n")}\n\nAceitas: ${acceptedTypesLabel("imagens")}, até 10 MB cada.`);
    }
  };

  const handleRemovePendingImage = (index: number) => {
    URL.revokeObjectURL(imagePreviews[index]);
    setPendingImages((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitNote = async () => {
    if (!noteContent.trim()) return;
    setIsSubmittingNote(true);

    let imageUrls: string[] = [];

    if (pendingImages.length > 0) {
      const results = await Promise.all(
        pendingImages.map((file) =>
          projectConstructionTrackerService.uploadConstructionImage(
            projectId,
            file,
          ),
        ),
      );
      const successful = results.filter((r) => r.success && r.url) as {
        success: true;
        url: string;
      }[];
      imageUrls = successful.map((r) => r.url);
      if (successful.length < results.length) {
        void systemDialogs.alert("Algumas imagens não puderam ser enviadas.");
      }
    }

    const res = await projectConstructionTrackerService.addNote(
      {
        project_id: projectId,
        stage_id: noteStageId,
        content: noteContent.trim(),
        image_urls: imageUrls,
      },
      guestMode,
      guestMode ? guestOfficeId : user?.office_id,
    );

    if (res.success && res.data) {
      setNotes((prev) => [res.data!, ...prev]);
      // Resolve a signed URL das imagens recém-enviadas agora — sem
      // isso, ficariam com o placeholder de loading até a próxima
      // renovação proativa (50min) ou reload da tela.
      const newPaths = (res.data.image_urls || []).map((u) =>
        extractStoragePath(u, BUCKET_NAME),
      );
      await resolveImagePaths(newPaths);
      setNoteContent("");
      noteDraft.clear(); // Item 284.2: publicada — o rascunho sai do aparelho
      setNoteStageId(null);
      imagePreviews.forEach((url) => URL.revokeObjectURL(url));
      setPendingImages([]);
      setImagePreviews([]);
    } else {
      // Item 270: recusado → as fotos recém-enviadas não ficam órfãs no Storage; o texto continua no campo
      await Promise.all(imageUrls.map((url) => projectConstructionTrackerService.deleteConstructionImage(url)));
      void systemDialogs.alert(isNetworkError(res.error) ? TEXT_KEPT_MESSAGE : (res.error || "Não foi possível publicar a nota."));
    }
    setIsSubmittingNote(false);
  };

  // ── Note: Delete ─────────────────────────────────────────────────────────
  const handleDeleteNote = async (noteId: string) => {
    if (!(await systemDialogs.confirm("Excluir esta nota do diário?", { danger: true, confirmLabel: 'Excluir' }))) return;
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    const res = await projectConstructionTrackerService.deleteNote(noteId);
    if (!res.success) {
      await loadData();
      void systemDialogs.alert(res.error || "Não foi possível excluir a nota.");
    }
  };

  // ── Note: Edit mode ──────────────────────────────────────────────────────
  const handleStartEdit = (note: ProjectConstructionNote) => {
    setEditingNoteId(note.id);
    setEditContent(note.content);
    setEditStageId(note.stage_id ?? null);
    // Path puro, não a URL/valor cru do banco — editImages/removedImages
    // usam path como identidade daqui pra frente; a signed URL pra
    // exibição vem sempre de resolvedUrls (já resolvido pelo loadData).
    setEditImages(
      (note.image_urls || []).map((u) => extractStoragePath(u, BUCKET_NAME)),
    );
    setRemovedImages([]);
  };

  const handleCancelEdit = () => {
    setEditingNoteId(null);
    setEditContent("");
    setEditStageId(null);
    setEditImages([]);
    setRemovedImages([]);
  };

  const handleRemoveEditImage = (path: string) => {
    setEditImages((prev) => prev.filter((p) => p !== path));
    setRemovedImages((prev) => [...prev, path]);
  };

  const handleSaveEdit = async (noteId: string) => {
    if (!editContent.trim()) return;
    setIsSavingEdit(true);

    // 1. Update the note record — primeiro a nota (Item 270): se o banco recusar, as fotos ficam
    const res = await projectConstructionTrackerService.updateNote(noteId, {
      content: editContent.trim(),
      stage_id: editStageId,
      image_urls: editImages,
    });

    if (res.success && res.data) {
      // 2. Delete removed images from storage (best-effort)
      if (removedImages.length > 0) {
        await Promise.all(
          removedImages.map((url) =>
            projectConstructionTrackerService.deleteConstructionImage(url),
          ),
        );
      }
      setNotes((prev) => prev.map((n) => (n.id === noteId ? res.data! : n)));
      handleCancelEdit();
    } else {
      void systemDialogs.alert(res.error || "Não foi possível salvar a nota.");
    }
    setIsSavingEdit(false);
  };

  // ── Lightbox helpers ─────────────────────────────────────────────────────
  const openLightbox = (images: string[], startIndex: number) => {
    setLightbox({ images, currentIndex: startIndex });
  };
  const closeLightbox = () => setLightbox(null);

  // ── Loading state ────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="animate-spin text-primary-500" size={32} />
      </div>
    );
  }

  // ── Empty state ──────────────────────────────────────────────────────────
  if (stages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
        <div className="w-20 h-20 bg-primary-50 rounded-2xl flex items-center justify-center mb-6 shadow-sm border border-primary-100">
          <HardHat size={40} className="text-primary-500" />
        </div>
        {/* Item 300 (R4-1/R4-2): a primeira etapa também se cria à mão (antes só aplicando um roteiro, função Pro — no
            Basic, e no Pro sem roteiro, a aba ficava vazia); com a primeira etapa aparecem a régua e o diário (no plano) */}
        <h3 className="text-xl font-bold text-gray-800 mb-2">
          {guestMode ? "Nenhum roteiro de obra aplicado" : "Nenhuma etapa de obra ainda"}
        </h3>
        <p className="text-gray-500 text-sm max-w-sm mb-8">
          {guestMode
            ? "As etapas da obra ainda n\u00e3o foram configuradas. Aguarde o escritório aplicar um roteiro."
            : canManageStages
              ? "Crie a primeira etapa aqui ou aplique um roteiro de obra, para acompanhar o andamento e registrar o diário de campo deste projeto."
              : "As etapas da obra ainda não foram criadas."}
        </p>
        {!guestMode && canManageStages && (
          <div className="flex w-full max-w-sm items-center gap-2 mb-4">
            <input
              placeholder="Nome da primeira etapa (ex.: Demolição)"
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddStage()}
              className="flex-1 min-w-0 px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-200"
            />
            <button
              onClick={handleAddStage}
              disabled={isAddingStage || !newStageName.trim()}
              className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-xl disabled:opacity-50 whitespace-nowrap"
            >
              {isAddingStage ? <Loader2 size={14} className="animate-spin" /> : "Criar etapa"}
            </button>
          </div>
        )}
        {!guestMode && canManageStages && templatesLocked && (
          <UpgradeNotice feature="construction_templates" variant="block" label="Aplicar Roteiro de Obra" />
        )}
        {!guestMode && canManageStages && !templatesLocked && (
          <button
            onClick={onRequestTemplate}
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl shadow-sm transition-all hover:shadow-md"
          >
            <HardHat size={18} />
            Aplicar Roteiro de Obra
          </button>
        )}
      </div>
    );
  }

  // ── Main layout ──────────────────────────────────────────────────────────
  return (
    <>
      {/* Lightbox */}
      {lightbox && (
        <LightboxModal
          lightbox={lightbox}
          onClose={closeLightbox}
          resolvedUrls={resolvedUrls}
          onImageError={handleImageError}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 p-6 pb-20">
        {/* ── LEFT: Stage Ruler ─────────────────────────────────────── */}
        <div className="space-y-5">
          {/* Progress header */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <HardHat size={18} className="text-primary-500" />
                <h3 className="font-bold text-gray-800">Régua de Marcos</h3>
              </div>
              <span className="text-sm font-bold text-gray-500">
                {completedCount}/{stages.length} concluídas
              </span>
            </div>
            {/* Progress bar */}
            <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
              <div
                className="h-2.5 rounded-full transition-all duration-500 bg-primary-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-xs text-gray-400 mt-2 text-right font-medium">
              {progress}% concluído
            </p>
          </div>

          {/* Stage list */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-visible">
            <DragDropContext onDragEnd={!guestMode ? handleDragEnd : () => {}}>
              <Droppable droppableId="stages">
                {(provided) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className="divide-y divide-gray-100"
                  >
                    {stages.map((stage, index) => (
                      <Draggable
                        key={stage.id}
                        draggableId={stage.id}
                        index={index}
                        isDragDisabled={!canManageStages}
                      >
                        {(drag, snapshot) => (
                          <div
                            ref={drag.innerRef}
                            {...drag.draggableProps}
                            className={`
                                                            flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 group transition-colors
                                                            ${snapshot.isDragging ? "bg-primary-50 shadow-md rounded-xl" : "hover:bg-gray-50"}
                                                        `}
                          >
                            {/* Drag handle — hidden for view-only users */}
                            {canManageStages ? (
                              <div
                                {...drag.dragHandleProps}
                                className="text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing flex-shrink-0"
                              >
                                <GripVertical size={16} />
                              </div>
                            ) : (
                              // Spacer keeps layout consistent
                              <div
                                className="w-4 flex-shrink-0"
                                {...drag.dragHandleProps}
                              />
                            )}

                            {/* Index */}
                            <span className="text-xs font-bold text-gray-300 w-5 text-center flex-shrink-0">
                              {index + 1}
                            </span>

                            {/* Name — editable only for managers. Item 300 (R4-7): largura mínima — no celular a etiqueta desce
                                para a linha de baixo em vez de espremer o nome */}
                            <div className="flex-1 min-w-[9rem]">
                              {canManageStages &&
                              editingStageId === stage.id ? (
                                <div className="flex items-center gap-2">
                                  <input
                                    autoFocus
                                    value={editingName}
                                    onChange={(e) =>
                                      setEditingName(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter")
                                        handleConfirmRename(stage.id);
                                      if (e.key === "Escape")
                                        setEditingStageId(null);
                                    }}
                                    className="flex-1 text-sm font-medium border border-primary-300 rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-primary-200"
                                  />
                                  <button
                                    onClick={() =>
                                      handleConfirmRename(stage.id)
                                    }
                                    className="text-green-600 hover:text-green-700"
                                  >
                                    <Check size={15} />
                                  </button>
                                  <button
                                    onClick={() => setEditingStageId(null)}
                                    className="text-gray-400 hover:text-gray-600"
                                  >
                                    <X size={15} />
                                  </button>
                                </div>
                              ) : (
                                // Item 300 (R4-7): no celular o nome ficava cortado ("Demol…") ao lado da etiqueta — agora quebra
                                <span className="text-sm font-medium text-gray-800 line-clamp-2" title={stage.name}>
                                  {stage.name}
                                </span>
                              )}
                              {/* Item 301 (resposta 1): "Previsto: início – fim" — quem edita a etapa muda; o portal só lê */}
                              {canManageStages && editingDatesId === stage.id ? (
                                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                                  <span className="font-medium">Previsto:</span>
                                  <input type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)} aria-label="Início previsto" className="rounded border border-gray-300 px-1.5 py-0.5" />
                                  <span>–</span>
                                  <input type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} aria-label="Fim previsto" className="rounded border border-gray-300 px-1.5 py-0.5" />
                                  <button onClick={() => handleSaveDates(stage.id)} className="text-green-600 hover:text-green-700" title="Gravar as datas previstas" aria-label="Gravar as datas previstas"><Check size={15} /></button>
                                  <button onClick={() => setEditingDatesId(null)} className="text-gray-400 hover:text-gray-600" title="Cancelar" aria-label="Cancelar"><X size={15} /></button>
                                  {(dateStart || dateEnd) && (
                                    <button onClick={() => { setDateStart(''); setDateEnd(''); }} className="text-gray-400 underline hover:text-gray-600">Limpar</button>
                                  )}
                                </div>
                              ) : previstoTexto(stage.start_date, stage.end_date) ? (
                                (() => {
                                  // Item 301 (ajuste 1): fim previsto passado e etapa não concluída → em vermelho, com "Atrasada" (não no portal)
                                  const late = !guestMode && isStageLate(stage);
                                  const texto = (
                                    <>
                                      <span className={late ? 'font-medium text-red-600' : ''}>Previsto: {previstoTexto(stage.start_date, stage.end_date)}</span>
                                      {late && <span className="ml-1.5 inline-flex items-center rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600">Atrasada</span>}
                                    </>
                                  );
                                  return canManageStages ? (
                                    <button onClick={() => handleStartDates(stage)} className={`mt-0.5 block text-left text-xs ${late ? '' : 'text-gray-500'} hover:text-primary-600`} title={late ? 'O fim previsto já passou e a etapa não está concluída — clique para mudar as datas previstas' : 'Mudar as datas previstas'}>
                                      {texto}
                                    </button>
                                  ) : (
                                    <span className={`mt-0.5 block text-xs ${late ? '' : 'text-gray-500'}`} title={late ? 'O fim previsto já passou e a etapa não está concluída' : undefined}>{texto}</span>
                                  );
                                })()
                              ) : canManageStages ? (
                                <button onClick={() => handleStartDates(stage)} className="mt-0.5 block text-xs text-gray-400 opacity-0 transition-opacity hover:text-primary-600 group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100">
                                  + Previsto
                                </button>
                              ) : null}
                            </div>

                            {/* Status badge — convidado cliente/construtor também muda (Q-D.10 revisada); sem permissão = badge fixo */}
                            <StatusBadge
                              status={stage.status}
                              onChange={(s) => handleStatusChange(stage.id, s)}
                              disabled={!canChangeStageStatus}
                            />

                            {/* Action icons — hidden for view-only users */}
                            {canManageStages && (
                              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                <button
                                  onClick={() => handleStartRename(stage)}
                                  className="p-1.5 text-gray-400 hover:text-primary-600 rounded-lg hover:bg-primary-50 transition-colors"
                                  title="Renomear etapa"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteStage(stage.id)}
                                  className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                                  title="Excluir etapa"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>

            {/* Add stage row — hidden for view-only users */}
            {canManageStages && (
              <div className="px-4 py-3 border-t border-gray-100 flex items-center gap-2">
                <Plus size={15} className="text-gray-400 flex-shrink-0" />
                <input
                  placeholder="Nova etapa..."
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddStage()}
                  className="flex-1 text-sm text-gray-700 outline-none placeholder-gray-300 bg-transparent"
                />
                {newStageName.trim() && (
                  <button
                    onClick={handleAddStage}
                    disabled={isAddingStage}
                    className="px-3 py-1 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
                  >
                    {isAddingStage ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      "Adicionar"
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── RIGHT: Construction Diary ──────────────────────────────── */}
        <div className="space-y-5">
          {/* Item 276.3: diário de obra é Pro+ — fora do plano, o cadeado no lugar do diário (as notas ficam guardadas) */}
          {diaryLocked && <UpgradeNotice feature="construction_diary" variant="block" />}
          {/* Note compose form — Item 270: sem autorização no projeto, o diário é só leitura */}
          {diaryLocked ? null : !canWriteNotes ? (
            !projectAccess.isLoading && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
              <div className="flex items-center gap-2 mb-2">
                <BookOpen size={18} className="text-primary-500" />
                <h3 className="font-bold text-gray-800">Diário de Obra</h3>
              </div>
              <p className="text-sm text-gray-500">
                Só leitura. Para escrever no diário, peça a um gestor para incluir você na equipe do projeto.
              </p>
            </div>
            )
          ) : (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
            <div className="flex items-center gap-2 mb-4">
              <BookOpen size={18} className="text-primary-500" />
              <h3 className="font-bold text-gray-800">Diário de Obra</h3>
            </div>

            {noteDraft.recovered && (
              <DraftRecoveredBanner
                className="mb-3"
                savedAt={noteDraft.recovered.savedAt}
                what="a nota que você estava escrevendo"
                onUse={() => { const v = noteDraft.acceptRecovered(); if (v !== null) setNoteContent(v); }}
                onDiscard={noteDraft.discardRecovered}
              />
            )}
            <textarea
              placeholder="O que aconteceu na obra hoje?"
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              rows={3}
              className="w-full text-sm border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-300 resize-none placeholder-gray-400 transition-all"
            />

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptAttribute("imagens")}
              multiple
              className="hidden"
              onChange={handleFileSelect}
            />

            {/* Image preview grid */}
            {imagePreviews.length > 0 && (
              <div
                className={`grid gap-2 mt-3 ${
                  imagePreviews.length === 1
                    ? "grid-cols-1"
                    : imagePreviews.length === 2
                      ? "grid-cols-2"
                      : "grid-cols-3"
                }`}
              >
                {imagePreviews.map((src, i) => (
                  <div key={i} className="relative group/img">
                    <img
                      src={src}
                      alt={`Preview ${i + 1}`}
                      className={`rounded-xl object-cover w-full ${
                        imagePreviews.length === 1 ? "max-h-48" : "h-20"
                      }`}
                    />
                    <button
                      onClick={() => handleRemovePendingImage(i)}
                      className="absolute top-1 right-1 p-0.5 bg-black/60 hover:bg-red-600 text-white rounded-full opacity-0 group-hover/img:opacity-100 transition-opacity"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between mt-3 gap-3">
              {/* Left: stage link + camera */}
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <select
                  value={noteStageId || ""}
                  onChange={(e) => setNoteStageId(e.target.value || null)}
                  className="flex-1 text-xs border border-gray-200 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-200 bg-white text-gray-600 cursor-pointer min-w-0"
                >
                  <option value="">Vincular a uma etapa (opcional)</option>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSubmittingNote}
                  title="Anexar fotos"
                  className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors flex-shrink-0 disabled:opacity-40"
                >
                  <Camera size={16} />
                </button>
              </div>

              <button
                onClick={handleSubmitNote}
                disabled={!noteContent.trim() || isSubmittingNote}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow-md flex-shrink-0"
              >
                {isSubmittingNote ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Send size={14} />
                )}
                Publicar
              </button>
            </div>
          </div>
          )}

          {/* Notes timeline */}
          <div className={`${diaryLocked ? 'hidden ' : ''}space-y-3`}>
            {notes.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 text-center">
                <Calendar size={32} className="mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-400">
                  Nenhuma entrada no diário ainda.
                </p>
                <p className="text-xs text-gray-300 mt-1">
                  Registre o que aconteceu na obra hoje.
                </p>
              </div>
            ) : (
              notes.map((note) => {
                const linkedStage = note.stage_id
                  ? stages.find((s) => s.id === note.stage_id)
                  : null;
                const isEditing = editingNoteId === note.id;
                const canManage = canManageNote(note.user_id);
                // Paths puros (não URLs) — usados pra indexar
                // resolvedUrls e como identidade no lightbox.
                const notePaths = (note.image_urls || []).map((u) =>
                  extractStoragePath(u, BUCKET_NAME),
                );

                return (
                  <div
                    key={note.id}
                    className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 group hover:border-primary-200 transition-colors"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Avatar */}
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                          {note.author?.full_name ? (
                            note.author.full_name.charAt(0).toUpperCase()
                          ) : (
                            <User size={14} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-800 truncate">
                            {formatAuthorName(note.author, guestMode)}
                          </p>
                          <p className="text-xs text-gray-400 flex items-center gap-1">
                            <Calendar size={10} />
                            {formatFriendlyDate(note.created_at)}
                          </p>
                        </div>
                      </div>

                      {/* Action buttons — only for note owner or privileged roles */}
                      {/* Item 300 (R4-3): o convidado não vê Editar/Excluir — a gravação dele falharia (sem escritório e sem
                          regra no banco para ele) */}
                      {canManage && !isEditing && !guestMode && (
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0">
                          <button
                            onClick={() => handleStartEdit(note)}
                            className="p-1.5 text-gray-300 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-all"
                            title="Editar nota"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => handleDeleteNote(note.id)}
                            className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                            title="Excluir nota"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Stage badge */}
                    {linkedStage && !isEditing && (
                      <div className="mb-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary-50 text-primary-700 border border-primary-200 rounded-full text-xs font-semibold">
                          <HardHat size={10} />
                          {linkedStage.name}
                        </span>
                      </div>
                    )}

                    {/* ── View mode ── */}
                    {!isEditing && (
                      <>
                        <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                          {note.content}
                        </p>

                        {/* Image grid */}
                        {notePaths.length > 0 && (
                          <div
                            className={`grid gap-2 mt-3 ${
                              notePaths.length === 1
                                ? "grid-cols-1"
                                : notePaths.length === 2
                                  ? "grid-cols-2"
                                  : "grid-cols-3"
                            }`}
                          >
                            {notePaths.map((path, idx) =>
                              resolvedUrls[path] ? (
                                <img
                                  key={idx}
                                  src={resolvedUrls[path]}
                                  alt={`Anexo ${idx + 1}`}
                                  onClick={() => openLightbox(notePaths, idx)}
                                  onError={() => handleImageError(path)}
                                  className={`rounded-xl object-cover w-full cursor-pointer hover:opacity-90 transition-opacity ${
                                    notePaths.length === 1 ? "max-h-64" : "h-24"
                                  }`}
                                />
                              ) : (
                                <div
                                  key={idx}
                                  className={`rounded-xl w-full bg-gray-50 flex items-center justify-center ${
                                    notePaths.length === 1
                                      ? "max-h-64 aspect-video"
                                      : "h-24"
                                  }`}
                                >
                                  <Loader2
                                    size={16}
                                    className="animate-spin text-gray-300"
                                  />
                                </div>
                              ),
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* ── Edit mode ── */}
                    {isEditing && (
                      <div className="space-y-3">
                        {/* Edit textarea */}
                        <textarea
                          autoFocus
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          rows={3}
                          className="w-full text-sm border border-primary-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-200 resize-none transition-all"
                        />

                        {/* Edit stage select */}
                        <select
                          value={editStageId || ""}
                          onChange={(e) =>
                            setEditStageId(e.target.value || null)
                          }
                          className="w-full text-xs border border-gray-200 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-200 bg-white text-gray-600"
                        >
                          <option value="">Sem etapa vinculada</option>
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>

                        {/* Current images with remove buttons */}
                        {editImages.length > 0 && (
                          <div
                            className={`grid gap-2 ${
                              editImages.length === 1
                                ? "grid-cols-1"
                                : editImages.length === 2
                                  ? "grid-cols-2"
                                  : "grid-cols-3"
                            }`}
                          >
                            {editImages.map((path, i) => (
                              <div key={i} className="relative group/eimg">
                                {resolvedUrls[path] ? (
                                  <img
                                    src={resolvedUrls[path]}
                                    alt={`Foto ${i + 1}`}
                                    className={`rounded-xl object-cover w-full ${
                                      editImages.length === 1
                                        ? "max-h-48"
                                        : "h-20"
                                    }`}
                                    onError={() => handleImageError(path)}
                                  />
                                ) : (
                                  <div
                                    className={`rounded-xl w-full bg-gray-50 flex items-center justify-center ${
                                      editImages.length === 1
                                        ? "max-h-48 aspect-video"
                                        : "h-20"
                                    }`}
                                  >
                                    <Loader2
                                      size={14}
                                      className="animate-spin text-gray-300"
                                    />
                                  </div>
                                )}
                                <button
                                  onClick={() => handleRemoveEditImage(path)}
                                  className="absolute top-1 right-1 p-0.5 bg-black/60 hover:bg-red-600 text-white rounded-full opacity-0 group-hover/eimg:opacity-100 transition-opacity"
                                  title="Remover foto"
                                >
                                  <X size={11} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Edit action buttons */}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={handleCancelEdit}
                            disabled={isSavingEdit}
                            className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={() => handleSaveEdit(note.id)}
                            disabled={!editContent.trim() || isSavingEdit}
                            className="inline-flex items-center gap-2 px-4 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg transition-all disabled:opacity-50"
                          >
                            {isSavingEdit ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Check size={13} />
                            )}
                            Salvar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default ProjectConstructionTracker;
