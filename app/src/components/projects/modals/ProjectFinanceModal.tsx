import React, { useState, useEffect } from 'react';
import { X, DollarSign, TrendingUp, AlertCircle, CheckCircle, Clock, Edit2, Save } from 'lucide-react';
import { projectFinanceService, ProjectFinanceSummary } from '../../../services/projectFinanceService';
import { systemDialogs } from '../../../utils/systemDialogs.ts';
import { parseValorDigitado, formatValorDigitado } from '../../../utils/valorDigitado.ts';
import { pluralize } from '../../../utils/plural.ts';
import { useSelectAllOnFocus } from '../../../hooks/useSelectAllOnFocus.ts';

interface ProjectFinanceModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    isGuest?: boolean;
}

const ProjectFinanceModal: React.FC<ProjectFinanceModalProps> = ({ isOpen, onClose, projectId, isGuest = false }) => {
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState<ProjectFinanceSummary | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Edição de Orçamento
    const [isEditingBudget, setIsEditingBudget] = useState(false);
    const [newBudget, setNewBudget] = useState('');
    const [savingBudget, setSavingBudget] = useState(false);
    const selecionarValor = useSelectAllOnFocus(); // Item 304: ao entrar no campo, o valor todo selecionado

    useEffect(() => {
        if (isOpen && projectId) {
            loadData();
        }
    }, [isOpen, projectId]);

    const loadData = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await projectFinanceService.getProjectFinancialSummary(projectId, isGuest);
            if (result.success && result.data) {
                setSummary(result.data);
                // Item 295.4c: sem Valor Contratado, o campo abre vazio (não "0")
                setNewBudget(result.data.totalContratado > 0 ? formatValorDigitado(result.data.totalContratado) : ''); // Item 298 (D9): do jeito brasileiro
            } else {
                setError(result.error || 'Erro ao carregar dados financeiros.');
            }
        } catch (err) {
            setError('Erro inesperado ao carregar dados.');
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateBudget = async () => {
        // Item 298 (D9): em branco limpa o Valor Contratado (volta a "—"); negativo é recusado; vírgula vale como decimal
        const texto = newBudget.trim();
        const valor = texto === '' ? null : parseValorDigitado(texto);
        if (texto !== '' && valor === undefined) { void systemDialogs.alert('Informe um valor em reais (ex.: 36.000,00).'); return; }
        if (valor !== null && valor !== undefined && valor < 0) { void systemDialogs.alert('O Valor Contratado não pode ser negativo.'); return; }
        setSavingBudget(true);
        try {
            const result = await projectFinanceService.updateProjectBudget(projectId, valor ?? null);

            if (result.success) {
                setIsEditingBudget(false);
                loadData(); // Recarrega para atualizar cálculos
            } else {
                void systemDialogs.alert(result.error || 'Erro ao salvar orçamento');
            }
        } catch (err) {
            void systemDialogs.alert('Erro ao salvar orçamento');
        } finally {
            setSavingBudget(false);
        }
    };

    const handleToggleReceipt = async (receitaId: string, currentState: boolean) => {
        // Atualização otimista
        const originalSummary = summary;
        if (!summary) return;

        // Atualiza localmente para parecer instantâneo
        const updatedParcelas = summary.parcelas.map(p =>
            p.id === receitaId ? { ...p, recebido: !currentState } : p
        );
        setSummary({ ...summary, parcelas: updatedParcelas });

        try {
            const result = await projectFinanceService.updateReceiptStatus(receitaId, !currentState);
            if (!result.success) {
                // Reverte se der erro
                setSummary(originalSummary);
                void systemDialogs.alert(result.error || 'Não foi possível atualizar o recebimento.');
            } else {
                // Se deu certo, recarrega tudo para garantir cálculos de % corretos
                loadData();
            }
        } catch (err) {
            setSummary(originalSummary);
            void systemDialogs.alert('Erro ao atualizar status');
        }
    };

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
    };

    const formatDate = (dateStr: string) => {
        // Garante visualização correta da data local (evita dia anterior por timezone)
        const [year, month, day] = dateStr.split('-');
        return `${day}/${month}/${year}`;
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">

                {/* Header */}
                <div className="flex justify-between items-center p-6 border-b border-gray-100">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                            <DollarSign className="text-green-600" />
                            Financeiro do Projeto
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">
                            {summary?.projectName || 'Carregando...'}
                        </p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X size={24} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
                    {loading ? (
                        <div className="flex justify-center items-center h-40">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
                        </div>
                    ) : error ? (
                        <div className="text-center py-10 text-red-500 bg-white rounded-lg border border-red-100">
                            <AlertCircle className="mx-auto h-10 w-10 mb-2" />
                            <p>{error}</p>
                        </div>
                    ) : summary ? (() => {
                        // Item 295.4c: com Valor Contratado (> 0) há percentual e "falta receber"; as barras ficam entre 0 e 100%
                        const hasBudget = summary.totalContratado > 0;
                        const receivedPct = hasBudget ? Math.min(100, Math.max(0, summary.percentualRecebido)) : 0;
                        return (
                        <div className="space-y-6">

                            {/* KPIs Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {/* Card 1: Total Contratado (Editável apenas para usuários internos) */}
                                <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm relative group">
                                    <div className="flex justify-between items-start mb-2">
                                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Valor Contratado</p>
                                        {!isGuest && !isEditingBudget && (
                                            <button
                                                onClick={() => setIsEditingBudget(true)}
                                                // Item 298 (D9): o lápis fica visível (mais forte ao passar o mouse); no toque não há "passar o mouse"
                                                className="text-gray-400 hover:text-primary-600 opacity-60 group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity"
                                                title="Editar o Valor Contratado"
                                            >
                                                <Edit2 size={14} />
                                            </button>
                                        )}
                                    </div>

                                    {!isGuest && isEditingBudget ? (
                                        <div className="flex items-center gap-2 mt-1">
                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                value={newBudget}
                                                onChange={(e) => setNewBudget(e.target.value)}
                                                {...selecionarValor}
                                                placeholder="em branco = sem valor"
                                                className="w-full p-1 border rounded text-lg font-bold text-gray-900"
                                            />
                                            <button
                                                onClick={handleUpdateBudget}
                                                disabled={savingBudget}
                                                className="p-1.5 bg-green-600 text-white rounded hover:bg-green-700"
                                            >
                                                <Save size={16} />
                                            </button>
                                            <button
                                                onClick={() => setIsEditingBudget(false)}
                                                className="p-1.5 bg-gray-200 text-gray-600 rounded hover:bg-gray-300"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    ) : hasBudget ? (
                                        <h3 className="text-2xl font-bold text-gray-900">{formatCurrency(summary.totalContratado)}</h3>
                                    ) : (
                                        // Item 295.4c: sem Valor Contratado — o aviso no lugar do R$ 0,00 (e um botão visível também no celular)
                                        <div>
                                            <h3 className="text-2xl font-bold text-gray-300">—</h3>
                                            {isGuest ? (
                                                <p className="text-xs text-gray-500 mt-1">Ainda não informado.</p>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => setIsEditingBudget(true)}
                                                    className="mt-1 text-xs font-semibold text-primary-600 hover:text-primary-700 hover:underline"
                                                >
                                                    Informe o Valor Contratado
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    {hasBudget && (
                                        <div className="w-full bg-gray-100 h-1.5 mt-3 rounded-full overflow-hidden">
                                            <div className="bg-primary-500 h-full rounded-full" style={{ width: '100%' }}></div>
                                        </div>
                                    )}
                                </div>

                                {/* Card 2: Recebido */}
                                <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Total Recebido</p>
                                    <h3 className="text-2xl font-bold text-green-600">{formatCurrency(summary.totalRecebido)}</h3>
                                    <div className="w-full bg-gray-100 h-1.5 mt-3 rounded-full overflow-hidden">
                                        <div
                                            className="bg-green-500 h-full rounded-full transition-all duration-500"
                                            style={{ width: `${receivedPct}%` }}
                                        ></div>
                                    </div>
                                    {/* Item 295.4c: o percentual só existe com Valor Contratado */}
                                    {hasBudget && (
                                        <p className="text-xs text-gray-400 mt-2 text-right">{summary.percentualRecebido.toFixed(1).replace('.', ',')}% do contratado</p>
                                    )}
                                </div>

                                {/* Card 3: A Receber */}
                                <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Falta Receber</p>
                                    {/* Item 295.4c: sem Valor Contratado não há "falta receber" (antes: número negativo); recebido acima do
                                        contratado = nada falta, com o excedente escrito */}
                                    {!hasBudget ? (
                                        <>
                                            <h3 className="text-2xl font-bold text-gray-300">—</h3>
                                            <p className="text-xs text-gray-500 mt-1">
                                                {isGuest ? 'Sem Valor Contratado informado.' : 'Informe o Valor Contratado para ver quanto falta.'}
                                            </p>
                                        </>
                                    ) : (
                                        <>
                                            <h3 className="text-2xl font-bold text-orange-500">{formatCurrency(Math.max(0, summary.saldoRestante))}</h3>
                                            <div className="w-full bg-gray-100 h-1.5 mt-3 rounded-full overflow-hidden">
                                                <div
                                                    className="bg-orange-400 h-full rounded-full transition-all duration-500"
                                                    style={{ width: `${100 - receivedPct}%` }}
                                                ></div>
                                            </div>
                                            {summary.saldoRestante < 0 && (
                                                <p className="text-xs text-gray-500 mt-2 text-right">{formatCurrency(-summary.saldoRestante)} recebido acima do contratado</p>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Tabela de Parcelas */}
                            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                                <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                                    <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                        <TrendingUp size={18} className="text-gray-400" />
                                        Histórico de Receitas
                                    </h3>
                                    <span className="text-xs bg-gray-200 text-gray-600 px-2 py-1 rounded-full">
                                        {pluralize(summary.parcelas.length, 'lançamento', 'lançamentos')}
                                    </span>
                                </div>

                                {summary.parcelas.length === 0 ? (
                                    <div className="p-8 text-center text-gray-400">
                                        <p>Nenhuma receita lançada para este projeto ainda.</p>
                                        {!isGuest && (
                                            <p className="text-sm mt-1">Lance a receita em Financeiro › Receitas escolhendo este projeto.</p>
                                        )}
                                    </div>
                                ) : (
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-gray-50 text-gray-500 font-medium">
                                            <tr>
                                                <th className="px-6 py-3">Data</th>
                                                <th className="px-6 py-3">Descrição</th>
                                                <th className="px-6 py-3">Valor</th>
                                                <th className="px-6 py-3 text-center">Status</th>
                                                {!isGuest && <th className="px-6 py-3 text-center">Ação</th>}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {summary.parcelas.map((parcela) => (
                                                <tr key={parcela.id} className="hover:bg-gray-50 transition-colors">
                                                    <td className="px-6 py-4 text-gray-600 font-mono">
                                                        {formatDate(parcela.data)}
                                                    </td>
                                                    <td className="px-6 py-4 font-medium text-gray-800">
                                                        {parcela.descricao}
                                                    </td>
                                                    <td className="px-6 py-4 font-bold text-gray-700">
                                                        {formatCurrency(parcela.valor)}
                                                    </td>
                                                    <td className="px-6 py-4 text-center">
                                                        {parcela.recebido ? (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                                                <CheckCircle size={12} /> Recebido
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                                                                <Clock size={12} /> Pendente
                                                            </span>
                                                        )}
                                                    </td>
                                                    {!isGuest && (
                                                        <td className="px-6 py-4 text-center">
                                                            <button
                                                                onClick={() => handleToggleReceipt(parcela.id, parcela.recebido)}
                                                                className={`text-xs font-medium px-3 py-1.5 rounded transition-colors ${parcela.recebido
                                                                    ? 'text-gray-500 hover:bg-gray-100 border border-gray-200'
                                                                    : 'bg-green-600 text-white hover:bg-green-700 shadow-sm'
                                                                    }`}
                                                            >
                                                                {parcela.recebido ? 'Desmarcar' : 'Receber'}
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>

                        </div>
                        );
                    })() : null}
                </div>
            </div>
        </div>
    );
};

export default ProjectFinanceModal;