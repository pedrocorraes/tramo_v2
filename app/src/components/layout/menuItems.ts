import type { LucideIcon } from 'lucide-react';
import {
  Home, Users, IdCardLanyard, FolderOpen, FileText, DollarSign, Settings, Tag, LayoutDashboard, TrendingUp, TrendingDown,
  Wallet, FileBarChart, Layers, Calendar, CalendarRange, ClipboardList, LayoutGrid, LayoutList, BarChart2, Building2,
} from 'lucide-react';
import { useUserRole } from '../../hooks/useUserRole.ts';
import { useMyAuthorizedProjectIds } from '../../hooks/useMyAuthorizedProjectIds.ts';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { clientsMenuLabel } from '../../utils/clientsMenuLabel.ts';

// Item 280 (C-0) — a FONTE ÚNICA do menu: quem vê cada item (papel) e o que fica com cadeado (plano). A barra lateral
// (computador) e a barra inferior com o "Mais" (celular) leem daqui, então as duas seguem as mesmas regras das rotas
// (RouteGuard: minRole e feature). Item fora do papel não aparece; item fora do plano aparece com cadeado só para
// owner/admin/manager (a rota mostra "Disponível no plano X" ao abrir), como o Item 276.3 já fazia na lateral.

export interface MenuItem {
  path: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  locked?: boolean;
}

export interface MenuModel {
  /** Dashboard, Métricas e Escritório (manager+), Minhas Tarefas, Calendário, Meus Projetos (team/member na equipe) */
  top: MenuItem[];
  /** manager+: Meus Projetos, Briefings, Central de Tarefas, Pipeline, Processos e Templates */
  projects: MenuItem[];
  /** manager+: Clientes ("Clientes e Fornecedores" com Fornecedores no plano), Cronograma Geral, Equipe */
  management: MenuItem[];
  /** owner/admin: o Financeiro */
  finance: MenuItem[];
  /** owner/admin */
  settings: MenuItem | null;
  canAccessManagement: boolean;
  canAccessProjectsMenu: boolean;
  canAccessFinance: boolean;
  canAccessSettings: boolean;
  /** team/member que está na equipe de algum projeto (Q-270.11) */
  showMyProjectsLink: boolean;
}

export const useMenuItems = (): MenuModel => {
  const role = useUserRole();
  const { has } = usePlan();
  const currentRole = role || '';
  const canAccessManagement = ['owner', 'admin', 'manager'].includes(currentRole);
  const canAccessFinance = ['owner', 'admin'].includes(currentRole);
  // Q-D.13: admin altera tudo do escritório — Configurações para owner e admin (a aba Assinatura segue só do owner)
  const canAccessSettings = ['owner', 'admin'].includes(currentRole);
  const canAccessProjectsMenu = canAccessManagement;
  // Item 270 (Q-270.11): team e member que estão na equipe de algum projeto ganham "Meus Projetos" (só esses projetos);
  // quem não está em nenhuma equipe não vê — e quem sai da última equipe deixa de ver no próximo carregamento
  const canHaveProjectTeam = currentRole === 'team' || currentRole === 'member';
  const { ids: myTeamProjectIds } = useMyAuthorizedProjectIds(canHaveProjectTeam);
  const showMyProjectsLink = canHaveProjectTeam && myTeamProjectIds.size > 0;

  const top: MenuItem[] = [
    { path: '/', label: 'Dashboard', icon: Home, exact: true },
    ...(canAccessManagement ? [{ path: '/metricas', label: 'Métricas', icon: BarChart2, locked: !has('metrics') }] : []),
    ...(canAccessManagement ? [{ path: '/escritorio', label: 'Escritório', icon: Building2, locked: !has('office_sectors') }] : []),
    { path: '/my-tasks', label: 'Minhas Tarefas', icon: ClipboardList },
    { path: '/calendar', label: 'Calendário', icon: Calendar },
    ...(showMyProjectsLink ? [{ path: '/projects', label: 'Meus Projetos', icon: FolderOpen, exact: true }] : []),
  ];

  const projects: MenuItem[] = canAccessProjectsMenu ? [
    { path: '/projects', label: 'Meus Projetos', icon: FolderOpen, exact: true },
    { path: '/briefings', label: 'Briefings', icon: FileText },
    { path: '/projects/tasks', label: 'Central de Tarefas', icon: LayoutList },
    { path: '/pipeline', label: 'Pipeline', icon: LayoutGrid },
    { path: '/projects/templates', label: 'Processos e Templates', icon: Layers },
  ] : [];

  const management: MenuItem[] = canAccessManagement ? [
    { path: '/clients', label: clientsMenuLabel(has('suppliers')), icon: Users },
    { path: '/timeline', label: 'Cronograma Geral', icon: CalendarRange, locked: !has('portfolio_gantt') },
    { path: '/team', label: 'Equipe', icon: IdCardLanyard },
  ] : [];

  const finance: MenuItem[] = canAccessFinance ? [
    { path: '/financeiro', label: 'Dashboard Financeiro', icon: LayoutDashboard, exact: true },
    { path: '/financeiro/categorias', label: 'Categorias', icon: Tag },
    { path: '/financeiro/receitas', label: 'Receitas', icon: TrendingUp },
    { path: '/financeiro/despesas', label: 'Despesas', icon: TrendingDown },
    { path: '/financeiro/orcamento', label: 'Orçamento', icon: Wallet, locked: !has('finance_budget') },
    { path: '/financeiro/relatorios', label: 'Relatórios', icon: FileBarChart },
  ] : [];

  const settings: MenuItem | null = canAccessSettings ? { path: '/settings', label: 'Configurações', icon: Settings } : null;

  return { top, projects, management, finance, settings, canAccessManagement, canAccessProjectsMenu, canAccessFinance, canAccessSettings, showMyProjectsLink };
};

/** Ícone do grupo Financeiro (a lateral e o "Mais" usam o mesmo) */
export const FINANCE_GROUP_ICON = DollarSign;
