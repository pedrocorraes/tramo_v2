import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { RequireAuth } from './components/RequireAuth';
import { Esqueleto } from './components/Estados';
import { FaixaDoAmbiente } from './components/FaixaDoAmbiente';
import { AuthProvider } from './lib/auth';

// cada tela é carregada só quando se entra nela
const Login = lazy(() => import('./pages/Login'));
const Plans = lazy(() => import('./pages/Plans'));
const PlanDetail = lazy(() => import('./pages/PlanDetail'));
const PlanEdit = lazy(() => import('./pages/PlanEdit'));
const PlanNew = lazy(() => import('./pages/PlanNew'));
const PlanSetup = lazy(() => import('./pages/PlanSetup'));
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
const SubscriptionDetail = lazy(() => import('./pages/SubscriptionDetail'));
const TestGuide = lazy(() => import('./pages/TestGuide'));
const Coupons = lazy(() => import('./pages/Coupons'));
const Users = lazy(() => import('./pages/Users'));
const CouponDetail = lazy(() => import('./pages/CouponDetail'));
const Cobrancas = lazy(() => import('./pages/Cobrancas'));
const Notas = lazy(() => import('./pages/Notas'));
const Exceptions = lazy(() => import('./pages/Exceptions'));
const Integrations = lazy(() => import('./pages/Integrations'));
const IntegrationDetail = lazy(() => import('./pages/IntegrationDetail'));
const EmailTemplates = lazy(() => import('./pages/EmailTemplates'));
const EmailTemplateEdit = lazy(() => import('./pages/EmailTemplateEdit'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Audit = lazy(() => import('./pages/Audit'));
const Settings = lazy(() => import('./pages/Settings'));
const Backups = lazy(() => import('./pages/Backups'));
const Monitor = lazy(() => import('./pages/Monitor'));
const Versoes = lazy(() => import('./pages/Versoes'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Comunicacoes = lazy(() => import('./pages/Comunicacoes'));
const Uso = lazy(() => import('./pages/Uso'));
const Consumo = lazy(() => import('./pages/Consumo'));
const Escritorio = lazy(() => import('./pages/Escritorio'));
const NotFound = lazy(() => import('./pages/NotFound'));

function Carregando() {
  return (
    <div className="space-y-4 p-8" aria-busy="true" aria-label="Carregando">
      <Esqueleto className="h-6 w-40" />
      <Esqueleto className="h-24 w-full max-w-xl" />
    </div>
  );
}

function Raiz() {
  return (
    <AuthProvider>
      <FaixaDoAmbiente />
      <Suspense fallback={<Carregando />}>
        <Outlet />
      </Suspense>
    </AuthProvider>
  );
}

// Roteador "de dados" (e não o <BrowserRouter>) porque só ele deixa perguntar antes de sair de uma tela com alterações
// sem salvar (useBlocker, usado no editor de plano).
const roteador = createBrowserRouter([
  {
    element: <Raiz />,
    children: [
      { path: '/entrar', element: <Login /> },
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: '/comunicacoes', element: <Comunicacoes /> },
          { path: '/assistente', element: <Assistant /> },
          { path: '/uso', element: <Uso /> },
          { path: '/consumo', element: <Consumo /> },
          { path: '/escritorios/:id', element: <Escritorio /> },
          { path: '/planos', element: <Plans /> },
          { path: '/planos/novo', element: <PlanNew /> },
          { path: '/planos/:code', element: <PlanDetail /> },
          { path: '/planos/:code/editar', element: <PlanEdit /> },
          { path: '/planos/:code/cadastro', element: <PlanSetup /> },
          { path: '/assinaturas', element: <Subscriptions /> },
          { path: '/assinaturas/:id', element: <SubscriptionDetail /> },
          { path: '/testes', element: <TestGuide /> },
          { path: '/cupons', element: <Coupons /> },
          { path: '/usuarios', element: <Users /> },
          { path: '/cupons/:id', element: <CouponDetail /> },
          { path: '/notas', element: <Notas /> },
          { path: '/cobrancas', element: <Cobrancas /> },
          { path: '/pendencias-financeiras', element: <Exceptions /> },
          // endereços antigos da mesma tela
          { path: '/pendencias', element: <Navigate to="/pendencias-financeiras" replace /> },
          { path: '/financeiro', element: <Navigate to="/pendencias-financeiras" replace /> },
          { path: '/integracoes', element: <Integrations /> },
          { path: '/integracoes/:provider', element: <IntegrationDetail /> },
          { path: '/emails', element: <EmailTemplates /> },
          { path: '/emails/:kind', element: <EmailTemplateEdit /> },
          { path: '/auditoria', element: <Audit /> },
          { path: '/armazenamento', element: <Backups /> },
          { path: '/monitor', element: <Monitor /> },
          { path: '/configuracoes', element: <Settings /> },
          { path: '/versoes', element: <Versoes /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
  // na VPS o painel mora em /painel/ (vite.config.ts, base); no desenvolvimento, na raiz
], { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || undefined });

export default function App() {
  return <RouterProvider router={roteador} />;
}
