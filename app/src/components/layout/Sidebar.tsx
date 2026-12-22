import React, { useState, useEffect, useRef, useCallback } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useMenuItems } from "./menuItems.ts";
import {
  FolderOpen,
  DollarSign,
  Settings,
  ChevronRight,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Lock,
} from "lucide-react";

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

// Margem (px) entre o menu flutuante e as bordas de cima/baixo da tela
const FLOATING_MENU_MARGIN = 12;

// --- SUB-COMPONENTE: ITEM DE DROPDOWN INTELIGENTE ---
// Este componente resolve o problema: Ele cria um menu flutuante quando colapsado
// e um menu acordeão quando expandido.
const SidebarDropdown = ({
  icon: Icon,
  label,
  isCollapsed,
  isActive,
  isOpen,
  onToggle,
  items,
}: any) => {
  // Se estiver colapsado, usamos comportamento de HOVER (CSS group)
  // Se estiver expandido, usamos comportamento de CLICK (state isOpen)

  // Menu flutuante (colapsado): position: fixed, posicionado a partir do ícone e deslocado
  // para cima se não couber para baixo, com max-height + rolagem própria. Fixed também
  // evita o corte por containers com overflow hidden. O hover/fechamento continua em CSS
  // (group-hover) — o menu é descendente do wrapper, então mover o mouse do ícone para
  // ele não fecha.
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
    arrowTop: number;
  } | null>(null);

  const repositionMenu = useCallback(() => {
    const wrapper = wrapperRef.current;
    const menu = menuRef.current;
    if (!wrapper || !menu) return;

    const rect = wrapper.getBoundingClientRect();
    const maxHeight = Math.max(120, window.innerHeight - FLOATING_MENU_MARGIN * 2);
    // scrollHeight = altura natural do conteúdo (não limitada pelo max-height); +2 = bordas
    const naturalHeight = menu.firstElementChild
      ? (menu.firstElementChild as HTMLElement).scrollHeight + 2
      : menu.offsetHeight;
    const menuHeight = Math.min(naturalHeight, maxHeight);

    let top = rect.top;
    if (top + menuHeight > window.innerHeight - FLOATING_MENU_MARGIN) {
      top = window.innerHeight - FLOATING_MENU_MARGIN - menuHeight;
    }
    top = Math.max(FLOATING_MENU_MARGIN, top);

    // setinha continua apontando para o centro do ícone, dentro do menu
    const arrowTop = Math.min(
      Math.max(rect.top + rect.height / 2 - top - 4, 12),
      Math.max(12, menuHeight - 20),
    );

    setMenuPos({ top, left: rect.right + 8, maxHeight, arrowTop });
  }, []);

  // Reposiciona ao redimensionar a janela enquanto o menu está aberto
  useEffect(() => {
    if (!isCollapsed || !isHovered) return;
    window.addEventListener("resize", repositionMenu);
    return () => window.removeEventListener("resize", repositionMenu);
  }, [isCollapsed, isHovered, repositionMenu]);

  return (
    <div
      ref={wrapperRef}
      className={`relative group ${isCollapsed ? "" : "block"}`}
      onMouseEnter={
        isCollapsed
          ? () => {
              setIsHovered(true);
              repositionMenu();
            }
          : undefined
      }
      onMouseLeave={isCollapsed ? () => setIsHovered(false) : undefined}
    >
      {/* 1. O BOTÃO PRINCIPAL (Gatilho) */}
      <button
        onClick={!isCollapsed ? onToggle : undefined} // Só clica se estiver expandido
        className={`
          w-full flex items-center text-sm font-medium rounded-lg transition-all duration-200
          ${isCollapsed ? "justify-center px-3 py-3" : "px-3 py-3"}
          ${
            isActive
              ? "bg-primary-50 text-primary-600"
              : "text-secondary-500 hover:bg-gray-50 hover:text-secondary-600"
          }
        `}
      >
        <Icon
          size={20}
          className={`${isActive ? "text-primary-500" : ""} ${!isCollapsed ? "mr-3" : ""}`}
        />

        {!isCollapsed && (
          <>
            <span className="flex-1 text-left">{label}</span>
            {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </>
        )}
      </button>

      {/* 2. MENU FLUTUANTE (Apenas quando COLAPSADO + HOVER) */}
      {isCollapsed && (
        <div
          ref={menuRef}
          className="fixed w-56 invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-[opacity,visibility] duration-200 z-50"
          style={{
            top: menuPos?.top ?? 0,
            left: menuPos?.left ?? 72,
          }}
        >
          {/* Caixa com rolagem própria (se nem deslocando para cima couber) */}
          <div
            className="bg-white rounded-xl shadow-xl border border-gray-100 p-2 overflow-y-auto"
            style={{ maxHeight: menuPos?.maxHeight }}
          >
            {/* Cabeçalho do Menu Flutuante */}
            <div className="px-3 py-2 text-xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 mb-1">
              {label}
            </div>
            {/* Links */}
            <div className="flex flex-col space-y-1">
              {items.map((subItem: any) => (
                <NavLink
                  key={subItem.path}
                  to={subItem.path}
                  end={subItem.exact}
                  className={({ isActive }) => `
                    flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors
                    ${isActive ? "bg-primary-50 text-primary-700" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"}
                  `}
                >
                  {React.createElement(subItem.icon, {
                    size: 16,
                    className: "mr-2 opacity-70",
                  })}
                  {subItem.label}
                  {subItem.locked && <Lock size={13} className="ml-auto text-gray-400" />}
                </NavLink>
              ))}
            </div>
          </div>

          {/* Setinha apontando para a esquerda (fora da caixa com rolagem, para não ser cortada) */}
          <div
            className="absolute -left-1 w-2 h-2 bg-white border-l border-b border-gray-100 transform rotate-45"
            style={{ top: menuPos?.arrowTop ?? 16 }}
          ></div>
        </div>
      )}

      {/* 3. MENU ACORDEÃO (Apenas quando EXPANDIDO + ISOPEN) */}
      {!isCollapsed && isOpen && (
        <div className="ml-4 mt-1 space-y-1 border-l-2 border-gray-100 pl-2">
          {items.map((subItem: any) => (
            <NavLink
              key={subItem.path}
              to={subItem.path}
              end={subItem.exact}
              className={({ isActive }) => `
                w-full flex items-center text-sm font-medium rounded-lg transition-all duration-200 px-3 py-2
                ${isActive ? "bg-primary-50 text-primary-600" : "text-secondary-500 hover:bg-gray-50 hover:text-secondary-600"}
              `}
            >
              {({ isActive }) => (
                <>
                  {React.createElement(subItem.icon, {
                    size: 18,
                    className: `${isActive ? "text-primary-500" : ""} mr-3`,
                  })}
                  <span className="flex-1 text-left">{subItem.label}</span>
                  {subItem.locked && <Lock size={14} className="text-gray-400" />}
                </>
              )}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
};

const Sidebar: React.FC<SidebarProps> = ({ isCollapsed, onToggle }) => {
  const location = useLocation();
  // Item 280 (C-0): quem vê o quê e os cadeados do plano vêm de menuItems.ts — a mesma fonte da barra inferior do celular
  const menu = useMenuItems();
  const { canAccessManagement, canAccessFinance, canAccessSettings, canAccessProjectsMenu } = menu;

  // Estados de Expansão (Apenas para modo expandido)
  const [isFinancialExpanded, setIsFinancialExpanded] = useState(false);
  const [isProjectsExpanded, setIsProjectsExpanded] = useState(false);

  // Verifica atividade
  const isProjectsActive =
    location.pathname.startsWith("/projects") ||
    location.pathname === "/pipeline" ||
    location.pathname.startsWith("/briefings");
  const isFinancialActive = location.pathname.startsWith("/financeiro");

  // Auto-expandir ao carregar (apenas se sidebar estiver aberta)
  useEffect(() => {
    if (!isCollapsed) {
      if (isFinancialActive) setIsFinancialExpanded(true);
      if (isProjectsActive) setIsProjectsExpanded(true);
    }
  }, [location.pathname, isCollapsed]);

  // --- COMPONENTE DE TOOLTIP SIMPLES (Para links normais) ---
  const Tooltip = ({ text }: { text: string }) => {
    if (!isCollapsed) return null;
    return (
      <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 whitespace-nowrap pointer-events-none transform translate-x-[-10px] group-hover:translate-x-0">
        <div className="absolute top-1/2 -left-1 -mt-1 border-4 border-transparent border-r-gray-900" />
        {text}
      </div>
    );
  };

  // Helper para renderizar Links Simples
  const renderSimpleLink = (item: any) => {
    const Icon = item.icon;
    const isDashboard = item.path === "/" || item.path === "/dashboard";
    const isActiveOverride = isDashboard
      ? location.pathname === "/" || location.pathname === "/dashboard"
      : undefined;

    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.exact}
        className={({ isActive }) => {
          const active =
            isActiveOverride !== undefined ? isActiveOverride : isActive;
          return `
            group relative w-full flex items-center text-sm font-medium rounded-lg transition-all duration-200
            ${isCollapsed ? "justify-center px-3 py-3" : "px-3 py-3"}
            ${active ? "bg-primary-100 text-primary-600" : "text-secondary-500 hover:bg-gray-50 hover:text-secondary-600"}
          `;
        }}
      >
        {({ isActive }) => {
          const active =
            isActiveOverride !== undefined ? isActiveOverride : isActive;
          return (
            <>
              <Icon
                size={20}
                className={`${active ? "text-primary-500" : ""} ${!isCollapsed ? "mr-3" : ""}`}
              />
              {!isCollapsed && (           
                <span className="flex-1 text-left truncate">
                  {item.label}
                </span>
              )}
              {item.locked && <Lock size={14} className={`text-gray-400 ${isCollapsed ? "absolute -top-0.5 right-1" : ""}`} />}
              <Tooltip text={item.locked ? `${item.label} — com cadeado no seu plano` : item.label} />
            </>
          );
        }}
      </NavLink>
    );
  };

  // --- DADOS DOS MENUS (menuItems.ts) ---
  const topMenuItems = menu.top;
  const projectSubItems = menu.projects;
  const managementItems = menu.management;
  const financialSubItems = menu.finance;

  return (
    <aside
      className={`
      relative flex-shrink-0 bg-white border-r border-gray-300 transition-all duration-300 ease-in-out z-40
      ${isCollapsed ? "w-16" : "w-64"}
    `}
    >
      <div className="flex flex-col h-full">
        {/* HEADER */}
        <div
          className={`flex items-center justify-end px-4 mt-2 h-[50px] flex-shrink-0 ${isCollapsed ? "justify-center" : ""}`}
        >
          <button
            onClick={onToggle}
            className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
          >
            {isCollapsed ? (
              <ChevronsRight size={18} className="text-secondary-500" />
            ) : (
              <ChevronsLeft size={18} className="text-secondary-500" />
            )}
          </button>
        </div>

        {/* NAVEGAÇÃO - Use overflow-visible quando colapsado para os menus flutuantes funcionarem */}
        <div className={`flex-1 px-2 py-4 custom-scrollbar ${isCollapsed ? "overflow-visible" : "overflow-y-auto"}`}>
          <nav className="space-y-1">
            {/* Itens Simples */}
            {topMenuItems.map(renderSimpleLink)}

            {/* Projetos Dropdown (Inteligente) */}
            {canAccessProjectsMenu && (
              <div className="pt-2">
                <SidebarDropdown
                  icon={FolderOpen}
                  label="Projetos"
                  isCollapsed={isCollapsed}
                  isActive={isProjectsActive}
                  isOpen={isProjectsExpanded}
                  onToggle={() => setIsProjectsExpanded(!isProjectsExpanded)}
                  items={projectSubItems}
                />
              </div>
            )}

            {/* Gestão */}
            {canAccessManagement && (
              <div className="pt-2 border-t border-gray-100 mt-2">
                {managementItems.map(renderSimpleLink)}
              </div>
            )}

            {/* Financeiro Dropdown (Inteligente) */}
            {canAccessFinance && (
              <div className="pt-2">
                <SidebarDropdown
                  icon={DollarSign}
                  label="Financeiro"
                  isCollapsed={isCollapsed}
                  isActive={isFinancialActive}
                  isOpen={isFinancialExpanded}
                  onToggle={() => setIsFinancialExpanded(!isFinancialExpanded)}
                  items={financialSubItems}
                />
              </div>
            )}
          </nav>
        </div>

        {/* Configurações */}
        {canAccessSettings && (
          <div className="p-2 border-t border-gray-300">
            {renderSimpleLink({
              path: "/settings",
              label: "Configurações",
              icon: Settings,
            })}
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
