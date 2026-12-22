import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.tsx';
import LoadingSpinner from '../ui/LoadingSpinner.tsx';

// Item 270 (R2): o member só lê o briefing — criar (/briefings/new) e editar (/briefings/:id/edit) ficam fechados para
// ele: a edição volta para a leitura do mesmo briefing; criar volta para o Dashboard. (O banco já só deixa o member
// ler briefings — policy "Member Vê Briefings", Item 179.)
// Item 306 (decisão do Pedro de 07/11/2026): o team (Coordenador) cria e edita o briefing em qualquer projeto do escritório
// a que chega — antes (Item 292 (c)) só nos projetos em que estava na equipe, e esta rota conferia a equipe.
const BriefingEditRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const { id } = useParams();

  if (isLoading) return <LoadingSpinner />;
  const backTo = id ? `/briefings/${id}` : '/dashboard';
  if (user?.role === 'member') return <Navigate to={backTo} replace />;
  return <>{children}</>;
};

export default BriefingEditRoute;
