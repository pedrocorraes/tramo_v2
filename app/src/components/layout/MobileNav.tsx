import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Home, ClipboardList, Calendar, FolderOpen, Menu, X, Lock, User, CircleQuestionMark, BookOpen } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMenuItems, MenuItem, FINANCE_GROUP_ICON } from './menuItems.ts';
import { useHelpDrawer } from '../../contexts/HelpDrawerContext.tsx';

// Item do "Mais": uma tela (path) ou uma ação (onSelect — "Ajuda sobre esta tela" abre a gaveta, não muda de tela)
type MoreItem = MenuItem & { onSelect?: () => void };

// Item 280 (C-0) — a barra inferior do celular, no lugar da barra lateral (abaixo de md):
// - member e team: Dashboard · Minhas Tarefas · Calendário (+ Meus Projetos quando estão na equipe de algum projeto);
// - manager, admin e owner: + Projetos + "Mais", que abre o resto do menu (as mesmas regras da lateral: menuItems.ts).
// A barra fica dentro da coluna da tela (não flutua por cima do conteúdo); só o "Mais" abre por cima, com o fundo escuro.

const BAR_ITEMS_LIMIT = 5;

const isPathActive = (pathname: string, item: MenuItem): boolean => {
  if (item.path === '/' || item.path === '/dashboard') return pathname === '/' || pathname === '/dashboard';
  if (item.exact) return pathname === item.path;
  return pathname === item.path || pathname.startsWith(item.path + '/');
};

const MobileNav: React.FC = () => {
  const menu = useMenuItems();
  const { openScreenHelp } = useHelpDrawer();
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  // o "Mais" fecha ao trocar de tela e com Esc
  useEffect(() => { setMoreOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  // Os itens da barra (no máximo 5): os três de todo mundo, Projetos para quem pode, e o "Mais" para manager+
  const bar: { key: string; label: string; icon: LucideIcon; path?: string; exact?: boolean; more?: boolean }[] = [
    { key: 'dashboard', label: 'Início', icon: Home, path: '/dashboard' },
    { key: 'tasks', label: 'Tarefas', icon: ClipboardList, path: '/my-tasks' },
    { key: 'calendar', label: 'Calendário', icon: Calendar, path: '/calendar' },
  ];
  if (menu.canAccessProjectsMenu || menu.showMyProjectsLink) bar.push({ key: 'projects', label: 'Projetos', icon: FolderOpen, path: '/projects', exact: true });
  if (menu.canAccessManagement) bar.push({ key: 'more', label: 'Mais', icon: Menu, more: true });

  // O que vai para o "Mais": tudo da lateral que não está na barra, nos mesmos grupos
  const inBar = new Set(bar.filter(b => b.path).map(b => b.path as string));
  const groups: { title: string; items: MoreItem[] }[] = [
    { title: 'Projetos', items: menu.projects.filter(i => !inBar.has(i.path)) },
    { title: 'Escritório', items: [...menu.top.filter(i => !inBar.has(i.path) && i.path !== '/'), ...menu.management] },
    { title: 'Financeiro', items: menu.finance },
    // Central de Ajuda (revisão do Pedro, 27/10/2026): no grupo Conta do "Mais", a ajuda da tela atual (a gaveta) e a Central
    { title: 'Conta', items: [
      ...(menu.settings ? [menu.settings] : []),
      { path: '/profile', label: 'Meu Perfil', icon: User },
      { path: '#ajuda-desta-tela', label: 'Ajuda sobre esta tela', icon: CircleQuestionMark, onSelect: openScreenHelp },
      { path: '/ajuda', label: 'Central de Ajuda', icon: BookOpen },
    ] },
  ].filter(g => g.items.length > 0);

  const moreActive = groups.some(g => g.items.some(i => isPathActive(location.pathname, i)));

  return (
    <>
      <nav
        aria-label="Menu principal"
        className="shrink-0 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${Math.min(bar.length, BAR_ITEMS_LIMIT)}, minmax(0, 1fr))` }}>
          {bar.map((b) => {
            const Icon = b.icon;
            const active = b.more ? (moreOpen || moreActive) : (b.path ? isPathActive(location.pathname, { path: b.path, label: b.label, icon: b.icon, exact: b.exact }) : false);
            const cls = `flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium leading-none ${active ? 'text-primary-600' : 'text-gray-500'}`;
            return (
              <li key={b.key} className="min-w-0">
                {b.more ? (
                  <button type="button" onClick={() => setMoreOpen(v => !v)} aria-expanded={moreOpen} aria-haspopup="dialog" className={cls}>
                    <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                    <span className="truncate">{b.label}</span>
                  </button>
                ) : (
                  <NavLink to={b.path as string} end={b.exact} className={cls} aria-current={active ? 'page' : undefined}>
                    <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                    <span className="truncate">{b.label}</span>
                  </NavLink>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Mais opções do menu">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-2xl bg-white shadow-2xl pb-[env(safe-area-inset-bottom)]">
            <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-4 py-3">
              <span className="text-sm font-bold text-gray-800">Mais</span>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Fechar" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 overflow-y-auto px-2 py-2">
              {groups.map((g) => (
                <div key={g.title} className="mb-2">
                  <div className="flex items-center gap-2 px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    {g.title === 'Financeiro' && React.createElement(FINANCE_GROUP_ICON, { size: 12 })}
                    {g.title}
                  </div>
                  <ul>
                    {g.items.map((item) => {
                      const Icon = item.icon;
                      const active = isPathActive(location.pathname, item);
                      return (
                        <li key={item.path}>
                          <button
                            type="button"
                            onClick={() => { setMoreOpen(false); if (item.onSelect) item.onSelect(); else navigate(item.path); }}
                            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${active ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-50'}`}
                          >
                            <Icon size={18} className={active ? 'text-primary-600' : 'text-gray-400'} />
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {item.locked && <Lock size={14} className="text-gray-400" aria-label="Com cadeado no seu plano" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default MobileNav;
