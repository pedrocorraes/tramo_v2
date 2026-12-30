import React, { useState, useEffect } from 'react';
import Header from './Header';
import Sidebar from './Sidebar';
import MobileNav from './MobileNav.tsx';
import DayGuardModals from './DayGuardModals.tsx';
import TimerNotice from './TimerNotice.tsx';
import LicenseNotice from '../plans/LicenseNotice.tsx';
import StorageNotice from '../plans/StorageNotice.tsx';
import DesktopNotice from '../ui/DesktopNotice.tsx';
import { useAuth } from '../../contexts/AuthContext';
import { useDayGuard } from '../../hooks/useDayGuard.ts';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { useLocation } from 'react-router-dom';
import PageErrorBoundary from '../ui/PageErrorBoundary.tsx';
import { HelpDrawerProvider } from '../../contexts/HelpDrawerContext.tsx';

interface LayoutProps {
  children: React.ReactNode;
}

// Item 283.8 / 284.7 / 284.8 — telas que no celular são para consulta: um aviso discreto no alto, com ✕ (exceções à
// FA-5.8 decididas pelo Pedro — Financeiro em 23/10/2026; modelos e Central de Tarefas em 24/10/2026)
const DESKTOP_NOTICES: { match: (path: string) => boolean; storageKey: string; message: string }[] = [
  {
    match: (path) => path.startsWith('/financeiro'),
    storageKey: '@tramo:financeDesktopNotice',
    message: 'No celular o Financeiro é para consulta e para marcar o que foi pago. Para lançar e editar, use o computador.', // Item 298 (R5-11, resposta 4)
  },
  {
    match: (path) => path.startsWith('/projects/templates') || path.startsWith('/construction-templates'),
    storageKey: '@tramo:templatesDesktopNotice',
    message: 'No celular os modelos são para consulta e ajustes simples. Para montar e reorganizar, o ideal é usar o computador.',
  },
  {
    match: (path) => path === '/projects/tasks',
    storageKey: '@tramo:taskCenterDesktopNotice',
    message: 'No celular a Central de Tarefas é para consulta. Para distribuir as tarefas entre as pessoas, o ideal é usar o computador.',
  },
];

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebarCollapsed');
    return saved === 'true';
  });
  const { user } = useAuth();
  const dayGuard = useDayGuard();
  // Item 280 (C-0): no celular (abaixo de md) a barra lateral some e a barra inferior entra no lugar
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  const desktopNotice = DESKTOP_NOTICES.find((n) => n.match(pathname)) || null;

  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', sidebarCollapsed.toString());
  }, [sidebarCollapsed]);

  const handleSidebarToggle = () => {
    setSidebarCollapsed(!sidebarCollapsed);
  };

  if (!user) return null;

  return (
    // Central de Ajuda (revisão de 27/10/2026): a gaveta "Ajuda sobre esta tela" — o menu da foto e o "Mais" a abrem
    <HelpDrawerProvider>
    <div className="flex h-screen flex-col overflow-hidden bg-gray-50 supports-[height:100dvh]:h-[100dvh]">
      <Header />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {!isMobile && (
          <Sidebar
            isCollapsed={sidebarCollapsed}
            onToggle={handleSidebarToggle}
          />
        )}

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Item 277: teste grátis, carência e somente leitura — uma linha discreta acima da tela */}
          <LicenseNotice />
          {/* espaco de armazenamento perto do limite ou estourado (docs/METRICAS.md) */}
          <StorageNotice />
          {/* Item 283.8 / 284.7 / 284.8: no celular, telas de consulta (Financeiro, modelos, Central de Tarefas) */}
          {isMobile && desktopNotice && <DesktopNotice key={desktopNotice.storageKey} storageKey={desktopNotice.storageKey} message={desktopNotice.message} />}
          <main className="flex-1 min-w-0 min-h-0 overflow-y-auto">
            {/* Um erro dentro da página mostra a mensagem só aqui; cabeçalho e barras continuam (volta ao trocar de página) */}
            <div className="mx-auto h-full max-w-full">
              <PageErrorBoundary message="Não foi possível abrir esta página — recarregue." resetKey={pathname}>{children}</PageErrorBoundary>
            </div>
          </main>
        </div>
      </div>

      {/* Item 280 (C-0): a barra inferior do celular (fora do fluxo de rolagem da tela, embaixo de tudo) */}
      {isMobile && <MobileNav />}

      {/* Aviso discreto de cronômetro/dia (tarefa pausada ao trocar de tarefa, dia pausado/retomado) */}
      <TimerNotice />

      {/* Prevenção de cronômetro/dia esquecidos (aviso ao sair, Bom dia, esquecido ao abrir) */}
      <DayGuardModals
        modal={dayGuard.modal}
        busy={dayGuard.busy}
        error={dayGuard.error}
        actions={dayGuard.actions}
        userName={user.name}
      />
    </div>
    </HelpDrawerProvider>
  );
};

export default Layout;