import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { projectService } from '../../../services/projectService';
import { useTheme } from '../../../contexts/ThemeContext';
import { useCrmFunnel } from '../../../contexts/CrmFunnelContext';
import { useSystemDialog } from '../../../hooks/useSystemDialog.tsx';

interface ProposalStepperProps {
    currentStage: string;
    projectId: string;
    onUpdate: () => void;
}

const ProposalStepper: React.FC<ProposalStepperProps> = ({
    currentStage,
    projectId,
    onUpdate,
}) => {
    const { primaryColor } = useTheme();
    const { stages, loading, ready, loadFailed, reload } = useCrmFunnel();
    const [loadingStage, setLoadingStage] = useState<string | null>(null);
    // Item 274.3: se o banco recusar a troca de etapa, avisa e a etapa fica onde estava (A1 da varredura)
    const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();

    // Match current stage against dynamic stage labels (case-insensitive).
    // Resilience: if stage is unset, orphaned, or unknown,
    // findIndex returns -1 → activeIndex falls back to 0 (first stage). Intentional.
    const normalised = (currentStage || '').toLowerCase().trim();
    const currentIndex = stages.findIndex(s => s.toLowerCase().trim() === normalised);
    const activeIndex = currentIndex < 0 ? 0 : currentIndex;

    // Progress line
    const n = stages.length;
    const progressPct = n > 1 ? (activeIndex / (n - 1)) * 100 : 0;

    const handleStepClick = async (label: string, idx: number) => {
        if (idx === activeIndex || loadingStage) return;
        setLoadingStage(label);
        try {
            // ✅ HOTFIX: Atualiza APENAS o campo `stage` (etapa CRM).
            // O campo `status` é reservado exclusivamente para o botão 'Fechar Contrato'.
            const res = await projectService.updateProject(projectId, { stage: label });
            if (!res.success) {
                await systemAlert(res.error || 'Não foi possível mudar a etapa da proposta.');
                return;
            }
            onUpdate();
        } catch (e: any) {
            console.error('[ProposalStepper] updateProject error:', e);
            await systemAlert(e?.message || 'Não foi possível mudar a etapa da proposta.');
        } finally {
            setLoadingStage(null);
        }
    };

    // Item 284 (acerto 3): sem as etapas do escritório lidas do banco, nenhuma etapa para clicar — antes, se a leitura
    // falhava, apareciam as etapas padrão e o clique gravava na proposta uma etapa que pode não existir no funil
    if (!ready && loadFailed && !loading) {
        return (
            <div className="min-h-14 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-sm text-red-700">
                <span>Não foi possível carregar as etapas do funil.</span>
                <button onClick={reload} className="font-semibold underline hover:text-red-800">Tentar de novo</button>
            </div>
        );
    }
    if (!ready) {
        return <div className="h-14 flex items-center justify-center"><div className="w-5 h-5 rounded-full border-2 border-gray-200 border-t-primary-500 animate-spin" /></div>;
    }

    return (
        <div className="relative flex items-center justify-between w-full" style={{ minHeight: '56px' }}>
            {systemDialog}

            {/* Track: background */}
            <div
                className="absolute top-1/2 left-0 w-full h-1 bg-gray-200 -translate-y-1/2 rounded-full"
                style={{ zIndex: 0 }}
            />

            {/* Track: filled progress */}
            <div
                className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full transition-all duration-500"
                style={{ width: `${progressPct}%`, backgroundColor: primaryColor, zIndex: 0 }}
            />

            {/* Steps */}
            {stages.map((label, idx) => {
                const isPast = idx < activeIndex;
                const isCurrent = idx === activeIndex;
                const isFuture = idx > activeIndex;
                const isThisLoading = loadingStage === label;

                return (
                    <div
                        key={`${label}-${idx}`}
                        className="relative flex flex-col items-center"
                        style={{ zIndex: 1 }}
                    >
                        {/* Circle */}
                        <button
                            onClick={() => handleStepClick(label, idx)}
                            disabled={!!loadingStage}
                            title={label}
                            className={[
                                'w-9 h-9 rounded-full border-2 flex items-center justify-center',
                                'transition-all duration-300 focus:outline-none',
                                isPast ? 'text-white shadow-sm cursor-pointer' : '',
                                isCurrent ? 'bg-white shadow-md cursor-default' : '',
                                isFuture ? 'bg-gray-100 border-gray-200 text-gray-400 hover:border-gray-300 hover:bg-gray-200 cursor-pointer' : '',
                                isThisLoading ? 'animate-pulse' : '',
                            ].join(' ')}
                            style={
                                isPast
                                    ? { backgroundColor: primaryColor, borderColor: primaryColor }
                                    : isCurrent
                                        ? { borderColor: primaryColor, borderWidth: '3px' }
                                        : {}
                            }
                        >
                            {isThisLoading ? (
                                <div
                                    className="w-3.5 h-3.5 rounded-full border-2 border-transparent animate-spin"
                                    style={{ borderTopColor: isCurrent ? primaryColor : '#9ca3af' }}
                                />
                            ) : isPast ? (
                                <Check size={15} strokeWidth={3} className="text-white" />
                            ) : isCurrent ? (
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: primaryColor }} />
                            ) : (
                                <div className="w-3 h-3 rounded-full bg-gray-300" />
                            )}
                        </button>

                        {/* Label */}
                        <span
                            className={[
                                'absolute top-10 w-max text-xs font-semibold leading-tight pointer-events-none',
                                idx === 0
                                    ? 'left-0 text-left'
                                    : idx === stages.length - 1
                                        ? 'right-0 text-right'
                                        : 'left-1/2 -translate-x-1/2 text-center',
                                isCurrent ? 'text-gray-800' : isPast ? 'text-gray-500' : 'text-gray-400',
                            ].join(' ')}
                        >
                            {label}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

export default ProposalStepper;
