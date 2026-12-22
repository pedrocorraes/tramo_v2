import React from 'react';
import { Link } from 'react-router-dom';
import { useBackOriginState } from '../../hooks/useBackNavigation.ts';

// Item 304 — o nome de um projeto ou de um cliente que abre a página dele: o mesmo texto, com o cursor de link e
// sublinhado ao passar o mouse. Leva a origem (o voltar do cabeçalho de lá volta para cá — hooks/useBackNavigation.ts).
// `onNavigate`: a página tem algo a fazer antes de sair (a edição do briefing grava e sincroniza, como nas outras saídas
// dela); o clique com Ctrl/⌘ ou o do meio continuam abrindo numa aba nova, sem sair daqui.

interface PageLinkProps {
  to: string;
  title?: string;
  className?: string;
  onNavigate?: (to: string) => void;
  children: React.ReactNode;
}

const PageLink: React.FC<PageLinkProps> = ({ to, title, className = '', onNavigate, children }) => {
  const originState = useBackOriginState();
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.stopPropagation(); // dentro de uma linha clicável, o clique é só do link
    if (!onNavigate || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(to);
  };
  return (
    <Link
      to={to}
      state={originState}
      title={title}
      onClick={handleClick}
      className={`underline-offset-2 hover:underline ${className}`}
    >
      {children}
    </Link>
  );
};

export default PageLink;
