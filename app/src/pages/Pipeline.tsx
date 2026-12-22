import React, { useRef, useState, useCallback, useEffect } from 'react';
import { LayoutGrid, Check, ArrowUpDown } from 'lucide-react';
import ProjectPipelineComponent, { PipelineImperativeHandle } from '../components/projects/ProjectPipeline';
import { ProjectSortOption } from '../utils/projectSort.ts';
import { AcompanhamentoPlacement } from '../utils/acompanhamentoPlacement.ts';
import AcompanhamentoPlacementToggle from '../components/projects/AcompanhamentoPlacementToggle.tsx';
import { usePlan } from '../contexts/PlanContext.tsx';

const SORT_OPTIONS: { id: ProjectSortOption; label: string }[] = [
    { id: 'date', label: 'Mais Recentes' },
    { id: 'status', label: 'Etapa' },
    { id: 'name', label: 'Nome (A-Z)' },
];

const Pipeline: React.FC = () => {
    const pipelineRef = useRef<PipelineImperativeHandle>(null);
    const { has: planHas } = usePlan(); // Item 291.3: sem o funil no plano, o subtítulo não fala de propostas
    const [isOrganizeMode, setIsOrganizeMode] = useState(false);
    const [organizeAvailable, setOrganizeAvailable] = useState(false);
    const [sortBy, setSortBy] = useState<ProjectSortOption>('date');
    const [placement, setPlacement] = useState<AcompanhamentoPlacement>('fim'); // Item 266 (R6, D7)
    const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
    const sortMenuRef = useRef<HTMLDivElement>(null);

    const handleOrganizeModeChange = useCallback((v: boolean) => setIsOrganizeMode(v), []);
    const handleOrganizeAvailableChange = useCallback((v: boolean) => setOrganizeAvailable(v), []);
    // Só reflete o que o filho (ProjectPipeline) já decidiu/restaurou/persistiu —
    // Pipeline.tsx não lê/escreve localStorage diretamente, mesmo padrão de
    // isOrganizeMode/organizeAvailable acima.
    const handleSortChange = useCallback((v: ProjectSortOption) => setSortBy(v), []);
    // Item 266 (R6, D7): o filho guarda a preferência (a mesma da tela Projetos); aqui só reflete
    const handlePlacementChange = useCallback((v: AcompanhamentoPlacement) => setPlacement(v), []);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) setIsSortMenuOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    return (
        <div className="space-y-6 animate-in fade-in duration-300 p-3 md:p-6 max-w-[1800px] mx-auto">
            {/* Header Limpo - Título Principal */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
                        <LayoutGrid className="text-primary-600" size={32} />
                        Pipeline
                    </h1>
                    <p className="text-gray-500 mt-2">
                        {planHas('crm_funnel')
                            ? 'Propostas por etapa do funil e o fluxo de trabalho de todos os projetos ativos.'
                            : 'O fluxo de trabalho de todos os projetos ativos.'}
                    </p>
                </div>
                {/* Item 283.11: no celular os controles quebram linha (antes a página rolava de lado) */}
                <div className="flex flex-wrap md:flex-nowrap items-center gap-2 md:gap-3">
                    {!isOrganizeMode && (
                        <AcompanhamentoPlacementToggle value={placement} onChange={(v) => pipelineRef.current?.setPlacement(v)} />
                    )}
                    {!isOrganizeMode && (
                        <div className="relative" ref={sortMenuRef}>
                            <button
                                onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
                                className="flex items-center space-x-2 px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-gray-600 font-medium bg-white"
                            >
                                <ArrowUpDown size={18} />
                                <span>Ordenar</span>
                            </button>
                            {isSortMenuOpen && (
                                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in zoom-in-95">
                                    <div className="px-4 py-2 text-xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-50 mb-1">Ordenar por</div>
                                    {SORT_OPTIONS.map((option) => (
                                        <button
                                            key={option.id}
                                            onClick={() => { pipelineRef.current?.setSort(option.id); setIsSortMenuOpen(false); }}
                                            className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between hover:bg-gray-50 ${sortBy === option.id ? 'text-primary-600 font-bold bg-primary-50' : 'text-gray-700'}`}
                                        >
                                            <span>{option.label}</span>
                                            {sortBy === option.id && <Check size={16} />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    {organizeAvailable && (
                        isOrganizeMode ? (
                            <button
                                onClick={() => pipelineRef.current?.saveOrder()}
                                className="px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border bg-primary-600 text-white border-primary-600 hover:bg-primary-700"
                            >
                                <Check size={18} /> Concluir
                            </button>
                        ) : (
                            <button
                                onClick={() => pipelineRef.current?.enterOrganize()}
                                className="px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                            >
                                <LayoutGrid size={18} /> Organizar
                            </button>
                        )
                    )}
                </div>
            </div>

            {/* Renderiza a Tabela (Sem o título duplicado dentro dela) */}
            <ProjectPipelineComponent
                ref={pipelineRef}
                onOrganizeModeChange={handleOrganizeModeChange}
                onOrganizeAvailableChange={handleOrganizeAvailableChange}
                onSortChange={handleSortChange}
                onPlacementChange={handlePlacementChange}
            />
        </div>
    );
};

export default Pipeline;