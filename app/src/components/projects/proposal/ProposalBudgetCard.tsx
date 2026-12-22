import { useSystemDialog } from '../../../hooks/useSystemDialog.tsx';
import React, { useState, useEffect } from 'react';
import { Save, Loader2, Calculator, CheckCircle2 } from 'lucide-react';
import { proposalService, Proposal } from '../../../services/proposalService';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import ValorInput from '../../finance/ValorInput.tsx';

interface ProposalBudgetCardProps {
    projectId: string;
}

const ProposalBudgetCard: React.FC<ProposalBudgetCardProps> = ({ projectId }) => {
    // Item 274.3: avisos pela janela do sistema
    const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();
    const [escopo, setEscopo] = useState('');
    // Item 304 (R6-4): o valor em número; o campo é o do Financeiro (ValorInput) — antes o texto era refeito a cada
    // tecla com os dois últimos algarismos como centavos, e "42000" virava R$ 420,00
    const [valor, setValor] = useState<number | undefined>(undefined);
    const [prazo, setPrazo] = useState('');
    const [condicoes, setCondicoes] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    // Item 284 (acerto 3b): a leitura falhou — aviso com "Tentar de novo" e sem salvar (gravaria em branco por cima)
    const [loadFailed, setLoadFailed] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    // Load existing data
    useEffect(() => {
        const loadProposal = async () => {
            setLoading(true);
            setLoadFailed(false);
            try {
                const res = await proposalService.readByProjectId(projectId);
                if (!res.success) {
                    setLoadFailed(true);
                    return;
                }
                const data = res.data;
                if (data) {
                    setEscopo(data.escopo || '');
                    setValor(data.valor != null && Number.isFinite(Number(data.valor)) ? Number(data.valor) : undefined);
                    setPrazo(data.prazo || '');
                    setCondicoes(data.condicoes_pagamento || '');
                }
            } catch (e) {
                console.error('[ProposalBudgetCard] load error:', e);
                setLoadFailed(true);
            } finally {
                setLoading(false);
            }
        };
        loadProposal();
    }, [projectId, reloadKey]);

    // Auto-clear "saved" indicator after 3s
    useEffect(() => {
        if (saved) {
            const t = setTimeout(() => setSaved(false), 3000);
            return () => clearTimeout(t);
        }
    }, [saved]);

    const handleSave = async () => {
        if (loading || loadFailed) return;
        setSaving(true);
        try {
            const payload: Proposal = {
                project_id: projectId,
                escopo: escopo.trim() || undefined,
                valor: valor ?? null,
                prazo: prazo.trim() || undefined,
                condicoes_pagamento: condicoes.trim() || undefined,
            };

            const result = await proposalService.upsert(payload);
            if (result.success) {
                setSaved(true);
            } else {
                await systemAlert('Não foi possível salvar o orçamento: ' + (result.error || 'erro desconhecido')); // Item 274.3
            }
        } catch (e: any) {
            await systemAlert('Não foi possível salvar o orçamento: ' + (e?.message || 'erro inesperado')); // Item 274.3
        } finally {
            setSaving(false);
        }
    };

    const inputBase = 'w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-green-400 focus:border-transparent outline-none transition-shadow bg-white placeholder:text-gray-300';
    const labelBase = 'block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5';

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {systemDialog}
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Calculator size={16} className="text-green-600" />
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider">Estruturação do Orçamento</h3>
                </div>
                {saved && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-green-600 animate-in fade-in slide-in-from-right-2 duration-300">
                        <CheckCircle2 size={14} />
                        Salvo!
                    </span>
                )}
            </div>

            {/* Body */}
            <div className="p-6">
                {loading ? (
                    <div className="flex items-center justify-center py-10 gap-2 text-gray-400">
                        <Loader2 size={20} className="animate-spin" />
                        <span className="text-sm">Carregando orçamento...</span>
                    </div>
                ) : loadFailed ? (
                    <LoadErrorBanner what="o orçamento" onRetry={() => setReloadKey(k => k + 1)} />
                ) : (
                    <div className="space-y-5">

                        {/* Escopo */}
                        <div>
                            <label className={labelBase}>Escopo dos Serviços</label>
                            <textarea
                                value={escopo}
                                onChange={e => setEscopo(e.target.value)}
                                rows={5}
                                placeholder="Descreva os entregáveis do projeto: ex. projeto de interiores completo, execução de ambientes sala, cozinha e suite..."
                                className={inputBase + ' resize-none leading-relaxed'}
                            />
                        </div>

                        {/* Valor + Prazo (side by side) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className={labelBase}>Valor Total Estimado</label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-400 select-none">R$</span>
                                    <ValorInput
                                        value={valor}
                                        onChange={setValor}
                                        placeholder="0,00"
                                        className={inputBase + ' pl-9'}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className={labelBase}>Prazo Estimado</label>
                                <input
                                    type="text"
                                    value={prazo}
                                    onChange={e => setPrazo(e.target.value)}
                                    placeholder="Ex: 45 dias úteis"
                                    className={inputBase}
                                />
                            </div>
                        </div>

                        {/* Condições de Pagamento */}
                        <div>
                            <label className={labelBase}>Condições de Pagamento</label>
                            <textarea
                                value={condicoes}
                                onChange={e => setCondicoes(e.target.value)}
                                rows={3}
                                placeholder="Ex: Sinal de 40% na assinatura + 2 parcelas mensais no cartão de crédito..."
                                className={inputBase + ' resize-none'}
                            />
                        </div>

                        {/* Save button */}
                        <div className="flex justify-end pt-1">
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="flex items-center gap-2 px-6 py-2.5 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-semibold text-sm rounded-xl shadow-sm shadow-green-200 transition-all"
                            >
                                {saving ? (
                                    <><Loader2 size={15} className="animate-spin" /> Salvando...</>
                                ) : (
                                    <><Save size={15} /> Salvar Orçamento</>
                                )}
                            </button>
                        </div>

                    </div>
                )}
            </div>
        </div>
    );
};

export default ProposalBudgetCard;
