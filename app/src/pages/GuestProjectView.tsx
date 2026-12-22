import React, { useState, useEffect, useCallback } from "react";
import { useParams, Navigate } from "react-router-dom";
import {
  DollarSign,
  Loader2,
  HardHat,
  Folder,
  BookOpen,
  MapPin,
  FileText,
  Calendar,
  Mail,
  Phone,
  User,
  Eye,
  Users,
} from "lucide-react";
import * as LucideIcons from "lucide-react";
import { useAuth } from "../contexts/AuthContext.tsx";
import { useOfficePlan } from "../contexts/PlanContext.tsx";
import { projectService } from "../services/projectService.ts";
import {
  GuestBriefingFull,
  GuestProjectSummary,
  projectGuestService,
} from "../services/projectGuestService.ts";
import ProjectConstructionTracker from "../components/projects/ProjectConstructionTracker";
import { projectConstructionTrackerService } from "../services/projectConstructionTrackerService.ts";
import ProjectFilesTab from "../components/projects/files/ProjectFilesTab";
import ProjectFinanceModal from "../components/projects/modals/ProjectFinanceModal";
import ProjectReferencesCard from "../components/projects/references/ProjectReferencesCard";
import ProjectItemsCard from "../components/projects/items/ProjectItemsCard";
import MeetingReadModal from "../components/projects/MeetingReadModal.tsx";
import BriefingReadModal from "../components/briefing/view/BriefingReadModal.tsx";
import { systemDialogs } from "../utils/systemDialogs.ts";
import { formatStoredDay } from "../utils/dateOnly.ts";

// ============================================================================
// GuestProjectView — A Cela de Vidro (Frente 4)
// Restricted project view for guest users. Clean VIP header: project title,
// category badge, and client name. Financial button gated to role === 'client'.
// Tab navigation (Documentos | Obra | Arquivos) lives INSIDE the white header
// card. Documentos tab is EXCLUSIVELY visible to role === 'client'.
// ============================================================================

// ── Types ───────────────────────────────────────────────────────────────────

interface ProjectData {
  id: string;
  title: string;
  nome_project: string;
  client?: {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    cpf?: string;
    rg?: string;
    data_nascimento?: string;
    ocupacao?: string;
    endereco?: {
      logradouro?: string;
      numero?: string;
      complemento?: string;
      bairro?: string;
      cidade?: string;
      estado?: string;
      cep?: string;
    };
  } | null;
  categoria?: { id: string; name: string; icone: string; cor: string } | null;
  endereco_obra?: {
    logradouro?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    estado?: string;
    cep?: string;
  } | null;
}

interface Meeting {
  id: string;
  title: string;
  date: string;
  content: string;
}

interface Briefing {
  id: string;
  template_name: string;
  created_at: string;
  continued_from_project_name?: string | null; // Item 3 (Bloco 57)
}

type GuestTab = "documentos" | "obra" | "arquivos";

// ── Helpers ─────────────────────────────────────────────────────────────────

const maskCPF = (v?: string) => {
  if (!v) return null;
  const d = v.replace(/\D/g, "");
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
};

const maskPhone = (v?: string) => {
  if (!v) return null;
  const d = v.replace(/\D/g, "");
  if (d.length <= 10)
    return d.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3").trim();
  return d.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3").trim();
};

// ── Component ────────────────────────────────────────────────────────────────

const GuestProjectView: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();

  const [guestAccess, setGuestAccess] = useState<GuestProjectSummary | null>(
    null,
  );
  const isClient = guestAccess?.access_level === "client";
  // Item 276.4 (E6): o plano é o do escritório do projeto — abas e acesso seguem esse plano, não a sessão
  const officePlan = useOfficePlan(guestAccess?.office_id);

  const [project, setProject] = useState<ProjectData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFinanceModalOpen, setIsFinanceModalOpen] = useState(false);
  // Item 304 (R6-5): null = o convidado ainda não escolheu — vale a primeira aba com conteúdo (abaixo); depois de um
  // clique, a escolha dele fica
  const [activeTab, setActiveTab] = useState<GuestTab | null>(null);
  // a obra tem etapas? (sem etapa, a aba Obra só diz "Nenhum roteiro de obra aplicado"); null = não lido ou a leitura falhou
  const [hasStages, setHasStages] = useState<boolean | null>(null);

  // Documentos-tab data (client only)
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  // Item 270 (R2b): o cliente abre e lê a ata inteira (só leitura)
  const [openMeeting, setOpenMeeting] = useState<Meeting | null>(null);
  const closeMeeting = useCallback(() => setOpenMeeting(null), []);
  const [briefings, setBriefings] = useState<Briefing[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  // Item 300 (R4-32): o olho do briefing abre a leitura (antes não fazia nada)
  const [openBriefing, setOpenBriefing] = useState<GuestBriefingFull | null>(null);
  const [openingBriefingId, setOpeningBriefingId] = useState<string | null>(null);
  const closeBriefing = useCallback(() => setOpenBriefing(null), []);
  const handleOpenBriefing = async (briefingId: string) => {
    if (!projectId || openingBriefingId) return;
    setOpeningBriefingId(briefingId);
    const res = await projectGuestService.getGuestBriefing(projectId, briefingId);
    setOpeningBriefingId(null);
    if (res.success) setOpenBriefing(res.data);
    else await systemDialogs.alert(res.error);
  };

  // ── Load project ─────────────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true;

    const loadProject = async () => {
      if (!projectId || !user?.id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setGuestAccess(null);
      setProject(null);
      setActiveTab(null);
      setHasStages(null);

      const accessResult = await projectGuestService.getMyActiveGuestProject(
        user.id,
        projectId,
      );
      if (!mounted) return;
      if (!accessResult.success || !accessResult.data) {
        setLoading(false);
        return;
      }

      setGuestAccess(accessResult.data);
      const [projectResult, stagesResult] = await Promise.all([
        projectService.getProjectById(projectId, true),
        projectConstructionTrackerService.getProjectStages(projectId, true),
      ]);
      if (!mounted) return;
      if (projectResult.success && projectResult.data)
        setProject(projectResult.data);
      setHasStages(stagesResult.success ? (stagesResult.data?.length ?? 0) > 0 : null);
      setLoading(false);
    };

    void loadProject();
    return () => {
      mounted = false;
    };
  }, [projectId, user?.id]);

  // ── Load docs (meetings + briefings) — only for clients ──────────────────
  useEffect(() => {
    if (!projectId || !isClient) return;
    const loadDocs = async () => {
      setLoadingDocs(true);
      // Item 263 (#37, F4): leitura pelo service (regra 4 do CLAUDE.md) — mesmas consultas de antes
      const res = await projectGuestService.getGuestDocuments(projectId);
      setMeetings(res.meetings);
      setBriefings(res.briefings);
      setLoadingDocs(false);
    };
    loadDocs();
  }, [projectId, isClient]);

  if (!projectId) return <Navigate to="/guest" replace />;

  // Loading skeleton
  if (loading || (guestAccess && officePlan.isLoading)) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="animate-spin text-primary-500" size={32} />
      </div>
    );
  }

  if (!guestAccess) return <Navigate to="/guest" replace />;

  // Item 276.4 (E6, Q-F.2): sem o portal do cliente/construtor no plano do escritório, a URL direta volta à lista
  if (!officePlan.has(guestAccess.access_level === "builder" ? "builder_portal" : "client_portal")) {
    return <Navigate to="/guest" replace />;
  }
  const showObra = officePlan.has("portal_construction");
  const showArquivos = officePlan.has("portal_files");
  const showFinance = isClient && officePlan.has("portal_finance");
  // Item 276.4 / revisão: sem a obra compartilhada no plano, o portal abre em Documentos (cliente) — ou Arquivos;
  // calculado no próprio render (antes um efeito trocava a aba depois, e a Obra vazia aparecia por um instante)
  const tabAvailable = (t: GuestTab) => (t === "obra" ? showObra : t === "arquivos" ? showArquivos : isClient);
  const fallbackTab: GuestTab = showObra ? "obra" : isClient ? "documentos" : "arquivos";
  // Item 304 (R6-5): a primeira aba com conteúdo — a Obra quando há etapas; sem etapa, Documentos (cliente) ou Arquivos
  // (construtor). Leitura das etapas falhou = como antes (Obra).
  const firstTab: GuestTab = showObra && hasStages !== false ? "obra" : isClient ? "documentos" : showArquivos ? "arquivos" : fallbackTab;
  const wantedTab: GuestTab = activeTab ?? firstTab;
  const currentTab: GuestTab = tabAvailable(wantedTab) ? wantedTab : fallbackTab;

  // No data
  if (!project) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-2 text-gray-400">
        <HardHat size={32} />
        <p className="text-sm">Projeto não encontrado.</p>
      </div>
    );
  }

  // Category badge
  const CategoryBadge = () => {
    if (!project.categoria) return null;
    const Icon =
      (LucideIcons as Record<string, any>)[project.categoria.icone] ??
      LucideIcons.Circle;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 border border-gray-200 rounded text-xs font-normal text-gray-600 flex-shrink-0">
        <Icon size={10} style={{ color: project.categoria.cor }} />
        {project.categoria.name}
      </span>
    );
  };

  const clientName = project.client?.name ?? null;
  const projectTitle = project.title || project.nome_project;
  const client = project.client;

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      {/* ── Unified White Header ── */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-20 shadow-sm">
        {/* Row 1 — project identity + SWAPPED: MAIN TABS (Documentos, Obra, Arquivos) */}
        <div className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Left */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="p-2 bg-primary-50 border border-primary-100 rounded-xl flex-shrink-0">
              <HardHat size={18} className="text-primary-600" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2 flex-wrap">
                <span className="truncate">{projectTitle}</span>
                <CategoryBadge />
              </h1>
              {clientName && (
                <p className="text-sm text-gray-500 mt-0.5">
                  Cliente:{" "}
                  <span className="font-medium text-gray-700">
                    {clientName}
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Right — Main Tabs styled as premium pill selector */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex bg-gray-100 p-1 rounded-lg">
              {isClient && (
                <button
                  onClick={() => setActiveTab("documentos")}
                  className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${currentTab === "documentos" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
                >
                  <BookOpen size={16} />{" "}
                  <span className="hidden sm:inline">Documentos</span>
                </button>
              )}
              {showObra && (
              <button
                onClick={() => setActiveTab("obra")}
                className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${currentTab === "obra" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
              >
                <HardHat size={16} />{" "}
                <span className="hidden sm:inline">Obra</span>
              </button>
              )}
              {showArquivos && (
              <button
                onClick={() => setActiveTab("arquivos")}
                className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${currentTab === "arquivos" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
              >
                <Folder size={16} />{" "}
                <span className="hidden sm:inline">Arquivos</span>
              </button>
              )}
            </div>
          </div>
        </div>

        {/* SUB BAR (Swapped: Finance button for Client role) */}
        {showFinance && (
          <div className="bg-white border-b border-gray-200 px-6 py-3 flex justify-end items-center shadow-sm">
            <button
              onClick={() => setIsFinanceModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-green-50 text-green-700 border border-green-200 rounded-lg hover:bg-green-100 font-medium transition-colors text-sm"
            >
              <DollarSign size={16} />
              <span className="hidden sm:inline">Financeiro</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Tab Content ─────────────────────────────────────────────────────── */}

      {/* ─ DOCUMENTOS (client-only, 100% read-only) ─ */}
      {currentTab === "documentos" && isClient && (
        <div className="p-6 space-y-8">
          <div className="flex flex-col gap-6 w-full max-w-6xl mx-auto">
            {/* 1. Ficha Técnica — read-only */}
            <div className="w-full">
              <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2 mb-4">
                <Users size={18} className="text-primary-600" />
                Ficha Técnica do Cliente
              </h3>
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-6 border-b border-gray-100 bg-gray-50/50">
                  <div className="flex items-center gap-2 mb-4">
                    <User size={14} className="text-primary-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
                      Contratante Principal
                    </span>
                  </div>
                  <div className="space-y-5">
                    <div>
                      <h2 className="text-xl font-bold text-gray-900">
                        {client?.name || (
                          <span className="text-gray-400 italic font-normal text-base">
                            Não informado
                          </span>
                        )}
                      </h2>
                      {client?.ocupacao && (
                        <p className="text-sm text-gray-500 mt-0.5">
                          {client.ocupacao}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                      <div>
                        <p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">
                          CPF
                        </p>
                        <p className="text-sm font-medium text-gray-800">
                          {client?.cpf ? (
                            maskCPF(client.cpf)
                          ) : (
                            <span className="text-gray-400 italic font-normal">
                              Não informado
                            </span>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">
                          RG
                        </p>
                        <p className="text-sm font-medium text-gray-800">
                          {client?.rg || (
                            <span className="text-gray-400 italic font-normal">
                              Não informado
                            </span>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">
                          Nascimento
                        </p>
                        <p className="text-sm font-medium text-gray-800">
                          {client?.data_nascimento ? (
                            new Date(
                              client.data_nascimento + "T12:00:00",
                            ).toLocaleDateString("pt-BR")
                          ) : (
                            <span className="text-gray-400 italic font-normal">
                              Não informado
                            </span>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">
                          E-mail
                        </p>
                        <p className="text-sm font-medium text-gray-800 flex items-center gap-1">
                          {client?.email ? (
                            <>
                              <Mail size={13} className="text-gray-400" />
                              {client.email}
                            </>
                          ) : (
                            <span className="text-gray-400 italic font-normal">
                              Não informado
                            </span>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">
                          Telefone
                        </p>
                        <p className="text-sm font-medium text-gray-800 flex items-center gap-1">
                          {client?.phone ? (
                            <>
                              <Phone size={13} className="text-gray-400" />
                              {maskPhone(client.phone)}
                            </>
                          ) : (
                            <span className="text-gray-400 italic font-normal">
                              Não informado
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    {client?.endereco?.logradouro ||
                    client?.endereco?.cidade ? (
                      <div className="pt-3 border-t border-gray-100">
                        <p className="text-xs text-gray-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                          <MapPin size={11} /> Endereço
                        </p>
                        <p className="text-sm font-medium text-gray-800">
                          {[
                            client?.endereco?.logradouro,
                            client?.endereco?.numero,
                            client?.endereco?.complemento,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                        <p className="text-sm text-gray-600">
                          {[
                            client?.endereco?.bairro,
                            client?.endereco?.cidade,
                            client?.endereco?.estado,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          {client?.endereco?.cep
                            ? " · CEP " + client.endereco.cep
                            : ""}
                        </p>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-gray-100">
                        <p className="text-xs text-gray-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                          <MapPin size={11} /> Endereço
                        </p>
                        <p className="text-sm text-gray-400 italic font-normal">
                          Não informado
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Local da Obra — read-only */}
            <div className="w-full">
              <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2 mb-4">
                <MapPin size={18} className="text-primary-600" />
                Local da Obra
              </h3>
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                {project.endereco_obra?.logradouro ? (
                  <div className="flex items-start gap-4">
                    <div className="mt-1 p-2 bg-green-50 rounded-lg text-primary-600">
                      <MapPin size={24} />
                    </div>
                    <div>
                      <p className="text-lg font-bold text-gray-800">
                        {project.endereco_obra.logradouro}
                        {project.endereco_obra.numero
                          ? `, ${project.endereco_obra.numero}`
                          : ""}
                      </p>
                      {project.endereco_obra.bairro && (
                        <p className="text-gray-600">
                          {project.endereco_obra.bairro}
                        </p>
                      )}
                      <p className="text-sm text-gray-500">
                        {[
                          project.endereco_obra.cidade,
                          project.endereco_obra.estado,
                        ]
                          .filter(Boolean)
                          .join(" - ")}
                      </p>
                      {project.endereco_obra.cep && (
                        <p className="text-xs text-gray-400 mt-1 font-mono">
                          CEP: {project.endereco_obra.cep}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-400 italic">
                    Endereço da obra não cadastrado.
                  </p>
                )}
              </div>
            </div>

            {/* 3. Briefings — read-only list */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 w-full">
              <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-4">
                <FileText size={14} className="text-primary-600" />
                Briefings
              </h4>
              {loadingDocs ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-gray-300" />
                </div>
              ) : briefings.length === 0 ? (
                <div className="py-6 text-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                  <p className="text-xs text-gray-400">
                    Nenhum briefing vinculado.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {briefings.map((b) => (
                    <button
                      type="button"
                      key={b.id}
                      onClick={() => void handleOpenBriefing(b.id)}
                      disabled={!!openingBriefingId}
                      className="w-full text-left p-4 border border-gray-100 bg-gray-50 rounded-xl flex justify-between items-center hover:border-primary-200 hover:shadow-sm transition-all"
                      title="Abrir o briefing"
                    >
                      <div>
                        <p className="font-bold text-gray-800">
                          {b.template_name && b.template_name !== "Template"
                            ? b.template_name
                            : "Briefing Residencial"}
                        </p>
                        <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                          <Calendar size={10} />
                          {new Date(b.created_at).toLocaleDateString("pt-BR")}
                        </p>
                        {/* Item 3 (Bloco 57): no portal só o nome, sem link (o cliente pode não estar no outro projeto) */}
                        {b.continued_from_project_name && (
                          <p className="text-xs text-gray-500 mt-0.5" data-briefing-continuacao>Continuação do briefing de {b.continued_from_project_name}</p>
                        )}
                      </div>
                      <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-gray-400 shadow-sm border border-gray-100">
                        {openingBriefingId === b.id ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Referências — read-only via isGuest */}
            <ProjectReferencesCard projectId={projectId} isGuest={true} />

            {/* 5. Eletros e mobiliário — colaborativo (Item 302: o cliente vê agrupado pelo briefing; o construtor, a lista corrida) */}
            <ProjectItemsCard projectId={projectId} />

            {/* 6. Atas de Reunião — só leitura; clicar no card abre a ata inteira (Item 270, R2b) */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 w-full">
              <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-4">
                <FileText size={14} className="text-primary-600" />
                Atas de Reunião
              </h4>
              {loadingDocs ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-gray-300" />
                </div>
              ) : meetings.length === 0 ? (
                <div className="py-6 text-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                  <p className="text-xs text-gray-400">
                    Nenhuma ata registrada.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col space-y-3">
                  {meetings.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => setOpenMeeting(m)}
                      className="bg-gray-50 border border-gray-100 rounded-xl p-4 hover:border-primary-200 hover:shadow-sm transition-all group cursor-pointer"
                    >
                      <div className="flex justify-between items-start mb-1">
                        <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase">
                          <Calendar size={12} />
                          {formatStoredDay(m.date)}
                        </div>
                        <span className="p-1 text-gray-400 group-hover:text-primary-600" title="Visualizar">
                          <Eye size={14} />
                        </span>
                      </div>
                      <h4 className="font-bold text-gray-800 text-sm mb-1 group-hover:text-primary-600">
                        {m.title}
                      </h4>
                      <div className="text-xs text-gray-500 line-clamp-2">
                        {m.content
                          ?.replace(/<[^>]+>/g, " ")
                          .substring(0, 150) || "Sem conteúdo..."}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─ OBRA ─ */}
      {currentTab === "obra" && showObra && (
        <div className="flex-1">
          <ProjectConstructionTracker
            projectId={projectId}
            guestMode={true}
            guestOfficeId={guestAccess.office_id}
            // Q-D.10 revisada (Item 258): cliente e construtor mudam o status da etapa (só o status — guard do Item 257)
            canChangeStatus={
              guestAccess.access_level === "client" ||
              guestAccess.access_level === "builder"
            }
            onRequestTemplate={() => {
              /* guests cannot apply templates */
            }}
          />
        </div>
      )}

      {/* ─ ARQUIVOS ─ */}
      {currentTab === "arquivos" && showArquivos && (
        <ProjectFilesTab projectId={projectId} isGuest={true} />
      )}

      <MeetingReadModal meeting={openMeeting} onClose={closeMeeting} />
      <BriefingReadModal briefing={openBriefing} onClose={closeBriefing} projectId={projectId} projectName={projectTitle} clientName={clientName} />

      <ProjectFinanceModal
        isOpen={isFinanceModalOpen}
        onClose={() => setIsFinanceModalOpen(false)}
        projectId={projectId}
        isGuest={true}
      />
    </div>
  );
};

export default GuestProjectView;
