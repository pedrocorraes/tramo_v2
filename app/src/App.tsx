import { useEffect, useState, Suspense, lazy } from "react";
import SystemDialogHost from './components/ui/SystemDialogHost.tsx';
import ToastHost from './components/ui/ToastHost.tsx';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { PlanProvider, usePlan } from "./contexts/PlanContext.tsx";
import { FinanceProvider } from "./contexts/FinanceContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { CrmFunnelProvider } from "./contexts/CrmFunnelContext";
import { RoleLabelsProvider } from "./contexts/RoleLabelsContext.tsx";
import { SociosProvider } from "./contexts/SociosContext.tsx";
import RouteGuard from "./components/auth/RouteGuard.tsx";
import ProjectTeamRoute from "./components/auth/ProjectTeamRoute.tsx";
import BriefingEditRoute from "./components/auth/BriefingEditRoute.tsx";
import Layout from "./components/layout/Layout";
import { reportScreen } from "./services/usageService.ts";
import LoadingSpinner from "./components/ui/LoadingSpinner";
import BrandSplash from "./components/ui/BrandSplash.tsx";
import ConnectionLostScreen from "./components/ui/ConnectionLostScreen.tsx";
import { useTheme } from "./contexts/ThemeContext";
import { readBrandCache } from "./lib/brandCache.ts";
import Notification, { NotificationType } from "./components/ui/Notification";
import { useHeaderBack } from "./hooks/useBackNavigation.ts";

// --- Lazy Loading ---
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ConfirmEmail = lazy(() => import("./pages/ConfirmEmail"));
const TeamInvite = lazy(() => import("./pages/TeamInvite"));
// Central de Ajuda (Fase 2): /ajuda e /ajuda/:id, dentro do sistema, para todos os papéis internos
const Ajuda = lazy(() => import("./pages/Ajuda.tsx"));

// PÁGINAS PRINCIPAIS (CÉREBROS)
const Clients = lazy(() => import("./pages/Clients"));
const Projects = lazy(() => import("./pages/Projects"));

// Outras páginas e componentes
const ProjectDetailsPage = lazy(() => import("./pages/ProjectDetails"));
const ProjectTemplates = lazy(() => import("./pages/ProjectTemplates"));
const ProjectBoard = lazy(() => import("./pages/ProjectBoard"));
const TaskCenter = lazy(() => import("./pages/TaskCenter"));
const Briefings = lazy(() => import("./pages/Briefings"));
const BriefingForm = lazy(() => import("./pages/settings/BriefingForm"));
const BriefingView = lazy(() => import("./pages/BriefingView"));
const BriefingPrintView = lazy(() => import("./pages/BriefingPrintView"));
const TemplateEditor = lazy(() => import("./pages/TemplateEditor"));
const ConstructionTemplateEditor = lazy(
  () => import("./pages/ConstructionTemplateEditor"),
);
const DashboardFinanceiro = lazy(
  () => import("./pages/financeiro/DashboardFinanceiro"),
);
const Categorias = lazy(() => import("./pages/financeiro/Categorias"));
const Receitas = lazy(() => import("./pages/financeiro/Receitas"));
const Despesas = lazy(() => import("./pages/financeiro/Despesas"));
const Orcamento = lazy(() => import("./pages/financeiro/Orcamentos"));
const Relatorios = lazy(() => import("./pages/financeiro/Relatorios"));
const FluxoDeCaixaPrint = lazy(() => import("./pages/financeiro/FluxoDeCaixaPrint.tsx")); // o "Exportar PDF" (13/11/2026)
const Settings = lazy(() => import("./pages/Settings"));
const Profile = lazy(() => import("./pages/Profile"));
const TeamManagement = lazy(() => import("./pages/TeamManagement"));
const Assinatura = lazy(() => import("./pages/Assinatura.tsx"));
// SectorBoard.tsx não é mais uma rota própria — virou componente interno,
// importado direto por Escritorio.tsx (aba ativa do módulo Escritório).
const Escritorio = lazy(() => import("./pages/Escritorio"));
const GlobalCalendar = lazy(() => import("./pages/GlobalCalendar"));
const UserKanban = lazy(() => import("./pages/UserKanban"));
const Pipeline = lazy(() => import("./pages/Pipeline"));
const Metricas = lazy(() => import("./pages/Metricas"));
const GlobalGantt = lazy(() => import("./pages/GlobalGantt"));
const Plans = lazy(() => import("./pages/Plans.tsx"));
// Item 276.2: o seletor de plano de teste só existe no build de desenvolvimento — em produção a importação some
const PlanTestBar = import.meta.env.DEV ? lazy(() => import("./components/plans/PlanTestBar.tsx")) : null;
const InviteLanding = lazy(() => import("./pages/InviteLanding"));
const GuestProjects = lazy(() => import("./pages/GuestProjects.tsx"));
const GuestProjectView = lazy(() => import("./pages/GuestProjectView"));

// --- Guest layout ---
const GuestLayout = lazy(() => import("./components/layout/GuestLayout"));

// --- Wrappers ---

// Item 300 (R4-19): a página antiga do Cronograma (/projects/:id/gantt) não tinha link em lugar nenhum e repetia a aba
// Cronograma do projeto — o endereço abre a aba (e a ajuda da tela, que lê ?view=gantt)
const ProjectGanttRedirect = () => {
  const { id } = useParams();
  return <Navigate to={`/projects/${id}?tab=processos&view=gantt`} replace />;
};

const BriefingFormWrapper = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const [searchParams] = useSearchParams();

  const templateId = searchParams.get("templateId");
  const templateName = searchParams.get("templateName") || "Template";
  const projectId = searchParams.get("projectId");
  const section = searchParams.get("section") || undefined; // setor em que a edição abre (vem de "Editar" na leitura)

  // "Salvar e Fechar" / "Cancelar" voltam para a leitura no mesmo setor
  const handleClose = (briefingId: string, sectionId: string) => {
    navigate(`/briefings/${briefingId}?section=${sectionId}`, {
      state: location.state,
    });
  };

  // Item 304: o voltar volta para quem abriu o briefing (o projeto, como estava); aberto pelo menu, por endereço ou
  // depois de um F5, para a lista (a regra única do voltar — antes era o returnTo, que o F5 guardava)
  const handleBack = useHeaderBack("/briefings");

  if (id) {
    return (
      <BriefingForm
        briefingId={id}
        initialSection={section}
        onBack={handleBack}
        onClose={handleClose}
      />
    );
  }

  return (
    <BriefingForm
      templateId={templateId || undefined}
      templateName={templateName}
      projectId={projectId || undefined}
      initialSection={section}
      onBack={handleBack}
      onClose={handleClose}
      onBriefingCreated={(newId: string, sectionId?: string) => {
        // Item 271.25 (sobra 13): mantém o setor aberto na troca de rota
        navigate(`/briefings/${newId}/edit${sectionId ? `?section=${sectionId}` : ""}`, {
          replace: true,
          state: location.state,
        });
      }}
    />
  );
};

const BriefingViewWrapper = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const section = searchParams.get("section") || undefined;

  // Item 304: o voltar volta para quem abriu o briefing (o projeto, como estava); aberto pelo menu, por endereço ou
  // depois de um F5, para a lista (a regra única do voltar — antes era o returnTo, que o F5 guardava)
  const handleBack = useHeaderBack("/briefings");

  return (
    <BriefingView
      briefingId={id!}
      initialSection={section}
      onBack={handleBack}
      onEdit={(sectionId) =>
        navigate(`/briefings/${id}/edit?section=${sectionId}`, {
          state: location.state,
        })
      }
    />
  );
};

// Item 272.1: as rotas públicas (login, cadastro, senha, convite) — usadas sem usuário e, durante o login, por baixo
// da tela neutra (a tela de login continua montada: o erro de senha volta a aparecer nela, em vez de se perder no remonte)
const PublicRoutes = () => {
  const navigate = useNavigate();
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route
          path="/login"
          element={
            <Login
              onNavigateToRegister={() => navigate("/register")}
              onNavigateToForgotPassword={() => navigate("/forgot-password")}
            />
          }
        />
        <Route
          path="/register"
          element={<Register onNavigateToLogin={() => navigate("/login")} />}
        />
        <Route
          path="/forgot-password"
          element={
            <ForgotPassword onNavigateToLogin={() => navigate("/login")} />
          }
        />
        <Route
          path="/reset-password"
          element={
            <ResetPassword onNavigateToLogin={() => navigate("/login")} />
          }
        />
        <Route
          path="/confirm-email"
          element={<ConfirmEmail onNavigateToLogin={() => navigate("/login")} />}
        />
        <Route path="/team-invite" element={<TeamInvite />} />
        <Route path="/invite/:token" element={<InviteLanding />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
};

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/confirm-email",
  "/team-invite",
  "/print",
  "/invite",
];

// --- APP CONTENT ---
function AppContent() {
  const { user, isLoading: isAuthLoading, connectionLost, retryConnection, logout, passwordRecovery } = useAuth();
  const { isLoading: planLoading } = usePlan();
  const { brandReady } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [notification, setNotification] = useState<{
    type: NotificationType;
    message: string;
  } | null>(null);

  const onPublicPath = PUBLIC_PATHS.some((path) => location.pathname.startsWith(path));

  // Que tela foi aberta (docs/METRICAS.md do tramo_v2): só o nome dela, sem id. Só depois de um instante nela, para um
  // redirecionamento não contar; telas sem login, a da assinatura e a "/" (que só redireciona) ficam de fora
  useEffect(() => {
    const path = location.pathname;
    if (!user?.id || onPublicPath || path === "/" || path.startsWith("/assinatura")) return;
    const wait = window.setTimeout(() => reportScreen(path), 800);
    return () => window.clearTimeout(wait);
  }, [user?.id, onPublicPath, location.pathname]);

  // A tela da assinatura nao depende da sessao do Tramo: quem identifica o escritorio e o link de uso unico (ou a sessao
  // de gestao guardada na aba, na volta do pagamento). Por isso vem antes das regras de login.
  if (location.pathname.startsWith("/assinatura")) {
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <Assinatura />
      </Suspense>
    );
  }

  if (isAuthLoading) {
    // Item 272.1: durante o "Entrar" a tela de login fica montada por baixo e a tela neutra cobre tudo; no F5 com a
    // marca em cache continua o spinner na cor do escritório (sem tela neutra); sem cache, a tela neutra
    if (!user && onPublicPath) {
      return (
        <>
          <PublicRoutes />
          <BrandSplash />
        </>
      );
    }
    return readBrandCache() ? <LoadingSpinner /> : <BrandSplash />;
  }

  // Item 284 (correção 2): há sessão guardada, mas o servidor não respondeu — a pessoa continua conectada; o aviso
  // fica no lugar da tela de login (e volta sozinho para onde estava quando a conexão voltar)
  if (!user && connectionLost) {
    return <ConnectionLostScreen onRetry={retryConnection} onLogout={logout} />;
  }

  if (!user && !onPublicPath) {
    return <Navigate to="/login" replace />;
  }

  // Item 289: entrou pelo link de "Esqueci a senha" — só a tela "Criar nova senha" até trocar a senha (ou sair); antes, o
  // /reset-password só existia para quem não estava logado e a pessoa caía no Dashboard sem trocar nada
  if (user && passwordRecovery) {
    if (location.pathname !== "/reset-password") return <Navigate to="/reset-password" replace />;
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <ResetPassword
          onNavigateToLogin={() => navigate("/login")}
          onDone={() => navigate(user.is_guest ? "/guest" : "/dashboard", { replace: true })}
        />
      </Suspense>
    );
  }

  if (
    user?.is_guest &&
    !location.pathname.startsWith("/guest") &&
    !location.pathname.startsWith("/invite") &&
    !location.pathname.startsWith("/confirm-email") &&
    !location.pathname.startsWith("/reset-password") &&
    !location.pathname.startsWith("/team-invite")
  ) {
    return <Navigate to="/guest" replace />;
  }

  if (!user) {
    return <PublicRoutes />;
  }

  // Revisão do 276: a sessão interna só mostra telas com o plano pronto — nenhuma decide com o plano carregando (cadeado
  // piscando, grupo de propostas sumindo e voltando). Só acontece no login e na troca de pessoa ou escritório.
  if (!user.is_guest && planLoading) {
    return readBrandCache() ? <LoadingSpinner /> : <BrandSplash />;
  }

  // o "Exportar PDF" do Fluxo de Caixa (13/11/2026): a folha A4 fora do layout, como a impressão do briefing
  if (location.pathname.startsWith("/print/fluxo-de-caixa")) {
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <FluxoDeCaixaPrint />
      </Suspense>
    );
  }

  if (location.pathname.startsWith("/print/briefing")) {
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <BriefingPrintView />
      </Suspense>
    );
  }

  // Links do e-mail (confirmar o e-mail, redefinir a senha, aceitar convite de equipe) abrem mesmo com sessao ativa: sem
  // isto o token se perdia no redirecionamento
  if (
    location.pathname.startsWith("/confirm-email") ||
    location.pathname.startsWith("/reset-password") ||
    location.pathname.startsWith("/team-invite")
  ) {
    return <PublicRoutes />;
  }

  // Public invite page — also accessible when logged-in
  if (location.pathname.startsWith("/invite")) {
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
          <Route path="/invite/:token" element={<InviteLanding />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    );
  }

  // ── Guest shell (no sidebar) ─────────────────────────────────────────────
  if (location.pathname.startsWith("/guest")) {
    if (!user.is_guest) return <Navigate to="/dashboard" replace />;
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
          <Route element={<GuestLayout />}>
            <Route path="/guest" element={<GuestProjects />} />
            <Route
              path="/guest/project/:projectId"
              element={<GuestProjectView />}
            />
          </Route>
          <Route path="*" element={<Navigate to="/guest" replace />} />
        </Routes>
        {PlanTestBar && <PlanTestBar />}
      </Suspense>
    );
  }

  // Item 272.1: a tela do sistema só aparece com a marca do escritório pronta (cor, logo e nome) — sem a troca visível
  // de Tramo para escritório logo depois do "Entrar". No F5 com cache, brandReady já nasce verdadeiro.
  if (!brandReady) return <BrandSplash />;

  return (
    <>
      <Suspense fallback={<LoadingSpinner />}>
        <Layout>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />

            {/* Item 269 + #4 (16/10/2026): rotas do menu de gestão só para o papel do menu (Q-D.6);
                Financeiro owner/admin; Configurações owner + admin (Q-D.13). /projects/:id, /board e /gantt
                continuam abertos — a página do projeto decide (proposta só manager+). */}
            {/* --- ROTAS DE CLIENTES --- */}
            <Route
              path="/clients"
              element={
                <RouteGuard minRole="manager">
                  {/* @ts-ignore */}
                  <Clients />
                </RouteGuard>
              }
            />
            <Route
              path="/clients/new"
              element={
                <RouteGuard minRole="manager">
                  {/* @ts-ignore */}
                  <Clients />
                </RouteGuard>
              }
            />
            <Route
              path="/clients/:id"
              element={
                <RouteGuard minRole="manager">
                  {/* @ts-ignore */}
                  <Clients />
                </RouteGuard>
              }
            />

            {/* --- ROTAS DE PROJETOS --- */}
            {/* Item 270 (Q-270.11): Meus Projetos — manager+ vê todos; team e member na equipe de algum projeto veem
                só os projetos da equipe; os outros voltam para o Dashboard */}
            <Route
              path="/projects"
              element={
                <ProjectTeamRoute>
                  {/* @ts-ignore */}
                  <Projects projects={[]} />
                </ProjectTeamRoute>
              }
            />

            <Route path="/projects/:id" element={<ProjectDetailsPage />} />
            <Route
              path="/projects/templates"
              element={
                <RouteGuard minRole="manager">
                  <ProjectTemplates />
                </RouteGuard>
              }
            />
            <Route
              path="/projects/templates/:id"
              element={
                <RouteGuard minRole="manager">
                  <TemplateEditor />
                </RouteGuard>
              }
            />
            <Route path="/projects/:id/board" element={<ProjectBoard />} />
            <Route
              path="/projects/tasks"
              element={
                <RouteGuard minRole="manager">
                  <TaskCenter />
                </RouteGuard>
              }
            />

            {/* --- ROTAS DE BRIEFING --- */}
            <Route
              path="/briefings"
              element={
                <RouteGuard minRole="manager">
                  {/* @ts-ignore */}
                  <Briefings
                    onStartBriefing={(tid: string, pid: string, tname: string) =>
                      navigate(
                        `/briefings/new?templateId=${tid}&projectId=${pid}&templateName=${encodeURIComponent(tname)}`,
                      )
                    }
                    onViewBriefing={(id: string) => navigate(`/briefings/${id}`)}
                    onEditBriefing={(id: string) =>
                      navigate(`/briefings/${id}/edit`)
                    }
                  />
                </RouteGuard>
              }
            />
            {/* Item 270 (R2): criar e editar briefing fechado para o member (ele só lê) */}
            <Route path="/briefings/new" element={<BriefingEditRoute><BriefingFormWrapper /></BriefingEditRoute>} />
            <Route path="/briefings/:id" element={<BriefingViewWrapper />} />
            <Route
              path="/briefings/:id/edit"
              element={<BriefingEditRoute><BriefingFormWrapper /></BriefingEditRoute>}
            />

            {/* --- FINANCEIRO E CONFIG --- */}
            <Route
              path="/financeiro"
              element={
                <RouteGuard minRole="admin">
                  <DashboardFinanceiro />
                </RouteGuard>
              }
            />
            <Route
              path="/financeiro/categorias"
              element={
                <RouteGuard minRole="admin">
                  <Categorias />
                </RouteGuard>
              }
            />
            <Route
              path="/financeiro/receitas"
              element={
                <RouteGuard minRole="admin">
                  <Receitas />
                </RouteGuard>
              }
            />
            <Route
              path="/financeiro/despesas"
              element={
                <RouteGuard minRole="admin">
                  <Despesas />
                </RouteGuard>
              }
            />
            <Route
              path="/financeiro/orcamento"
              element={
                <RouteGuard minRole="admin" feature="finance_budget">
                  <Orcamento />
                </RouteGuard>
              }
            />
            <Route
              path="/financeiro/relatorios"
              element={
                <RouteGuard minRole="admin">
                  <Relatorios />
                </RouteGuard>
              }
            />

            <Route
              path="/settings"
              element={
                <RouteGuard minRole="admin">
                  <Settings />
                </RouteGuard>
              }
            />
            <Route path="/profile" element={<Profile />} />
            <Route path="/ajuda" element={<Ajuda />} />
            <Route path="/ajuda/:id" element={<Ajuda />} />
            {/* Item 276.1: "Conhecer os planos" (o cadeado abre aqui) — owner, admin e manager */}
            <Route
              path="/planos"
              element={
                <RouteGuard minRole="manager">
                  <Plans />
                </RouteGuard>
              }
            />

            <Route
              path="/team"
              element={
                <RouteGuard minRole="manager">
                  <TeamManagement />
                </RouteGuard>
              }
            />
            <Route
              path="/escritorio"
              element={
                <RouteGuard minRole="manager" feature="office_sectors">
                  <Escritorio />
                </RouteGuard>
              }
            />
            <Route path="/projects/:id/gantt" element={<ProjectGanttRedirect />} />
            <Route path="/calendar" element={<GlobalCalendar />} />
            <Route path="/my-tasks" element={<UserKanban />} />
            <Route
              path="/pipeline"
              element={
                <RouteGuard minRole="manager">
                  <Pipeline />
                </RouteGuard>
              }
            />
            <Route
              path="/metricas"
              element={
                <RouteGuard minRole="manager" feature="metrics">
                  <Metricas />
                </RouteGuard>
              }
            />
            <Route
              path="/timeline"
              element={
                <RouteGuard minRole="manager" feature="portfolio_gantt">
                  <GlobalGantt />
                </RouteGuard>
              }
            />

            {/* --- ROTEIROS DE OBRA --- */}
            <Route
              path="/construction-templates/:id"
              element={
                <RouteGuard minRole="manager" feature="construction_templates">
                  <ConstructionTemplateEditor />
                </RouteGuard>
              }
            />

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Layout>
      </Suspense>
      {notification && (
        <Notification
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}
      {PlanTestBar && (
        <Suspense fallback={null}>
          <PlanTestBar />
        </Suspense>
      )}
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        {/* Item 276.1: o plano vem antes do tema (o tema do escritório só se aplica com a função white_label) */}
        <PlanProvider>
          <ThemeProvider>
            <RoleLabelsProvider>
              {/* Item 4 (Bloco 54): os sócios do escritório (office_socios), para a Equipe, o topo e o Financeiro */}
              <SociosProvider>
              <CrmFunnelProvider>
                <FinanceProvider>
                  <AppContent />
                  {/* Item 296: a janela do sistema (aviso, confirmação, pedir um texto) chamada por utils/systemDialogs.ts */}
                  <SystemDialogHost />
                  <ToastHost />
                </FinanceProvider>
              </CrmFunnelProvider>
              </SociosProvider>
            </RoleLabelsProvider>
          </ThemeProvider>
        </PlanProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
