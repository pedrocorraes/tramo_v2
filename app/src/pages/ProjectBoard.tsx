import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { projectService } from '../services/projectService.ts';
import ProjectProcessBoard from '../components/projects/ProjectProcessBoard';
import { useCrmFunnel } from '../contexts/CrmFunnelContext.tsx';
import { proposalService } from '../services/proposalService.ts';
import { useAuth } from '../contexts/AuthContext.tsx';

interface Project {
    id: string;
    nome_project: string;
}

const ProjectBoard: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [project, setProject] = useState<Project | null>(null);
    const [loading, setLoading] = useState(true);
    // V1-16 (Item 305, Bloco 31): o banco não devolveu o projeto (sem erro de leitura)
    const [unreadable, setUnreadable] = useState(false);
    const { user } = useAuth();
    const { stages: crmStages } = useCrmFunnel();
    // Item 269 (#64): proposta aberta não tem quadro — vai para a página da proposta, que aplica a regra de papel
    const [proposalCheck, setProposalCheck] = useState<'pending' | 'open' | 'no'>('pending');

    useEffect(() => {
        loadProject();
    }, [id]);

    useEffect(() => {
        if (!id) return;
        let cancelled = false;
        setProposalCheck('pending');
        proposalService.isOpenProposal(id, crmStages).then(open => {
            if (!cancelled) setProposalCheck(open ? 'open' : 'no');
        });
        return () => { cancelled = true; };
    }, [id, crmStages]);

    const loadProject = async () => {
        if (!id) return;

        const res = await projectService.getProjectById(id);
        if (res.success && res.data) {
            setProject({ id: res.data.id, nome_project: res.data.nome_project });
        }
        // a API responde 404 quando o banco não devolve a linha (o service traduz para 'Project not found')
        setUnreadable(!res.success && res.error === 'Project not found');
        setLoading(false);
    };

    if (proposalCheck === 'open') return <Navigate to={`/projects/${id}`} replace />;

    if (loading || proposalCheck === 'pending') {
        return (
            <div className="flex items-center justify-center h-screen">
                <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
            </div>
        );
    }

    if (!project) {
        // V1-16 (Item 305, Bloco 31): o Colaborador só lê os projetos da equipe dele e os das tarefas dele — sem a linha, o
        // Coordenador e o Colaborador voltam ao Dashboard, como na página do projeto
        if (unreadable && (user?.role === 'team' || user?.role === 'member')) return <Navigate to="/dashboard" replace />;
        return (
            <div className="flex items-center justify-center h-screen">
                <p className="text-gray-500">Projeto não encontrado</p>
            </div>
        );
    }

    return (
        <div className="h-screen flex flex-col bg-gray-50">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 px-3 md:px-6 py-3 md:py-4">
                {/* Item 283.11: no celular o "Ver Cronograma" fica só com o ícone (o título ficava espremido e a página rolava) */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-3 md:space-x-4 min-w-0">
                        <button
                            onClick={() => navigate(`/projects/${id}`)}
                            className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 transition-colors"
                        >
                            <ArrowLeft size={20} />
                            <span className="font-medium">Voltar</span>
                        </button>
                        <div className="h-6 w-px bg-gray-300" />
                        <h1 className="text-lg md:text-xl font-bold text-gray-900 truncate">{project.nome_project}</h1>
                    </div>
                    <button
                        onClick={() => navigate(`/projects/${id}/gantt`)}
                        title="Ver Cronograma"
                        className="flex items-center space-x-2 px-3 md:px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors shrink-0"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                        </svg>
                        <span className="hidden sm:inline">Ver Cronograma</span>
                    </button>
                </div>
            </div>

            {/* Process Board - Full Height */}
            <div className="flex-1 overflow-auto">
                <ProjectProcessBoard projectId={id!} />
            </div>
        </div>
    );
};

export default ProjectBoard;
