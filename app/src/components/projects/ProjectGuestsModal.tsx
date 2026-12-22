import React, { useState, useEffect, useCallback } from 'react';
import { X, Users, Copy, Check, Trash2, Link2, UserCheck, HardHat, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { projectGuestService, ProjectGuest } from '../../services/projectGuestService';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import { usePlan } from '../../contexts/PlanContext.tsx';
import UpgradeNotice from '../plans/UpgradeNotice.tsx';

// ============================================================================
// PROPS
// ============================================================================

interface ProjectGuestsModalProps {
    projectId: string;
    officeId: string;
    isOpen: boolean;
    onClose: () => void;
}

// ============================================================================
// HELPERS — light design system
// ============================================================================

const STATUS_CONFIG: Record<ProjectGuest['status'], { label: string; classes: string }> = {
    pending: { label: 'Pendente', classes: 'bg-amber-50 text-amber-700 border border-amber-200' },
    active: { label: 'Ativo', classes: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
    revoked: { label: 'Revogado', classes: 'bg-gray-100 text-gray-400 border border-gray-200' },
};

const ACCESS_CONFIG: Record<ProjectGuest['access_level'], { label: string; classes: string; icon: React.ReactNode }> = {
    client: { label: 'Cliente', classes: 'bg-primary-50 text-primary-700 border border-primary-200', icon: <UserCheck size={11} /> },
    builder: { label: 'Construtor', classes: 'bg-orange-50 text-orange-700 border border-orange-200', icon: <HardHat size={11} /> },
};

function CopyButton({ text, label }: { text: string; label?: string }) {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        });
    };
    return (
        <button
            onClick={copy}
            title="Copiar link"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${copied
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200 hover:text-gray-800'
                }`}
        >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {label && <span>{copied ? 'Copiado!' : label}</span>}
        </button>
    );
}

// ============================================================================
// COMPONENT
// ============================================================================

const ProjectGuestsModal: React.FC<ProjectGuestsModalProps> = ({ projectId, officeId, isOpen, onClose }) => {
    const [guests, setGuests] = useState<ProjectGuest[]>([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [generatedLink, setGeneratedLink] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [revokeLoadingId, setRevokeLoadingId] = useState<string | null>(null);
    // Item 274.7: confirmações e avisos pela janela do sistema
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();

    // Form fields
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [accessLevel, setAccessLevel] = useState<'client' | 'builder'>('client');
    // Item 276.3: o portal do construtor é Premium — fora do plano, a opção Construtor fica com cadeado
    const { has: planHas, limit: planLimit } = usePlan();
    const builderPortalEnabled = planHas('builder_portal');
    // Item 276.5: limites por projeto do catálogo (Basic 0/0 · Pro 2/0 · Premium 2/1) — nunca constante na tela
    const clientLimit = planLimit('max_guests_client') ?? 0;
    const builderLimit = planLimit('max_guests_builder') ?? 0;
    const guestLimits = { client: clientLimit, builder: builderLimit };

    // ── Computed limits ───────────────────────────────────────────────────────
    const activeOrPendingClients = guests.filter(g => g.access_level === 'client' && g.status !== 'revoked').length;
    const activeOrPendingBuilders = guests.filter(g => g.access_level === 'builder' && g.status !== 'revoked').length;
    const clientLimitReached = activeOrPendingClients >= clientLimit;
    const builderLimitReached = activeOrPendingBuilders >= builderLimit;

    // ── Load ───────────────────────────────────────────────────────────────────
    const load = useCallback(async () => {
        if (!isOpen) return;
        setLoading(true);
        const res = await projectGuestService.listByProject(projectId);
        if (res.success) setGuests(res.data || []);
        setLoading(false);
    }, [isOpen, projectId]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (isOpen) {
            setName('');
            setEmail('');
            setAccessLevel('client');
            setFormError(null);
            setGeneratedLink(null);
        }
    }, [isOpen]);

    // ── Submit invite ──────────────────────────────────────────────────────────
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);
        setGeneratedLink(null);

        if (!name.trim() || !email.trim()) {
            setFormError('Preencha nome e e-mail.');
            return;
        }

        if (accessLevel === 'client' && clientLimitReached) {
            setFormError(`Limite de ${clientLimit} ${clientLimit === 1 ? 'convidado' : 'convidados'} do tipo Cliente atingido.`);
            return;
        }
        if (accessLevel === 'builder' && builderLimitReached) {
            setFormError(`Limite de ${builderLimit} ${builderLimit === 1 ? 'convidado' : 'convidados'} do tipo Construtor atingido.`);
            return;
        }

        setSubmitting(true);
        const res = await projectGuestService.invite({ project_id: projectId, office_id: officeId, name, email, access_level: accessLevel }, guestLimits);
        setSubmitting(false);

        if (!res.success) {
            setFormError(res.error || 'Erro ao enviar convite.');
            return;
        }

        if (res.invite_token) {
            setGeneratedLink(projectGuestService.getMagicLink(res.invite_token));
        }
        setName('');
        setEmail('');
        await load();
    };

    // ── Revoke ─────────────────────────────────────────────────────────────────
    // Item 274.7: só sai da tela se o banco confirmou; recusa → janela do sistema (A9 / achado nº 6 da varredura)
    const handleRevoke = async (guestId: string) => {
        if (!(await systemConfirm('Revogar este acesso?', { danger: true, confirmLabel: 'Revogar' }))) return;
        setRevokeLoadingId(guestId);
        const res = await projectGuestService.revokeGuest(guestId);
        setRevokeLoadingId(null);
        if (!res.success) {
            await systemAlert(res.error || 'Não foi possível revogar o acesso.');
            return;
        }
        await load();
    };

    // Item 271.9 (BUG-27): convidado revogado volta pela lista, sem novo convite (a constraint de e-mail único é inteira)
    const handleReactivate = async (guestId: string) => {
        if (!(await systemConfirm('Reativar este acesso?', { confirmLabel: 'Reativar' }))) return;
        setRevokeLoadingId(guestId);
        const res = await projectGuestService.reactivateGuest(guestId, guestLimits);
        setRevokeLoadingId(null);
        if (!res.success) {
            await systemAlert(res.error || 'Não foi possível reativar.'); // Item 274.7: janela do sistema
            return;
        }
        await load();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 animate-in fade-in duration-200">
            {systemDialog}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">

                {/* ── HEADER ──────────────────────────────────────────────────────── */}
                <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 flex-shrink-0 bg-white">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary-50 rounded-lg text-primary-600">
                            <Users size={18} />
                        </div>
                        <div>
                            {/* R6 (ajustes do Ralph, 09/11/2026; decisão do Pedro): a janela do "+ Convidado" chama-se "Convidados do
                                portal" (antes "Acessos Externos / Portal da Obra"); as opções Cliente e Construtor continuam dentro */}
                            <h2 className="text-sm font-bold text-gray-800">Convidados do portal</h2>
                            <p className="text-xs text-gray-400">Cliente e construtor com acesso ao portal deste projeto</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto">

                    {/* ── GUEST LIST ─────────────────────────────────────────────────── */}
                    <div className="px-6 pt-5 pb-3">
                        <div className="flex items-center justify-between mb-3">
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                                Convidados Atuais
                            </p>
                            <button
                                onClick={load}
                                disabled={loading}
                                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                            >
                                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                            </button>
                        </div>

                        {loading ? (
                            <div className="flex items-center justify-center py-8 text-gray-300">
                                <Loader2 size={22} className="animate-spin" />
                            </div>
                        ) : guests.length === 0 ? (
                            <div className="text-center py-8">
                                <Users size={32} className="mx-auto mb-3 text-gray-200" />
                                <p className="text-sm text-gray-400 italic">Nenhum convidado ainda.</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {guests.map(guest => {
                                    const statusCfg = STATUS_CONFIG[guest.status];
                                    const accessCfg = ACCESS_CONFIG[guest.access_level];
                                    const link = guest.invite_token ? projectGuestService.getMagicLink(guest.invite_token) : null;
                                    const canRevoke = guest.status !== 'revoked';

                                    return (
                                        <div
                                            key={guest.id}
                                            className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all ${guest.status === 'revoked'
                                                ? 'bg-gray-50 border-gray-100 opacity-50'
                                                : 'bg-white border-gray-200 hover:border-gray-300 hover:shadow-sm'
                                                }`}
                                        >
                                            {/* Avatar + Info */}
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-8 h-8 rounded-full bg-primary-100 border border-primary-200 flex items-center justify-center text-primary-700 font-bold text-xs flex-shrink-0">
                                                    {guest.name.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-gray-800 truncate">{guest.name}</p>
                                                    <p className="text-xs text-gray-400 truncate">{guest.email}</p>
                                                </div>
                                            </div>

                                            {/* Badges + Actions */}
                                            <div className="flex items-center gap-1.5 flex-shrink-0">
                                                <span className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${accessCfg.classes}`}>
                                                    {accessCfg.icon} {accessCfg.label}
                                                </span>
                                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${statusCfg.classes}`}>
                                                    {statusCfg.label}
                                                </span>
                                                {guest.status === 'pending' && link && <CopyButton text={link} />}
                                                {guest.status === 'revoked' && (
                                                    <button
                                                        onClick={() => handleReactivate(guest.id)}
                                                        disabled={revokeLoadingId === guest.id}
                                                        title="Reativar acesso"
                                                        className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-all"
                                                    >
                                                        {revokeLoadingId === guest.id
                                                            ? <Loader2 size={14} className="animate-spin" />
                                                            : <RefreshCw size={14} />
                                                        }
                                                    </button>
                                                )}
                                                {canRevoke && (
                                                    <button
                                                        onClick={() => handleRevoke(guest.id)}
                                                        disabled={revokeLoadingId === guest.id}
                                                        title="Revogar acesso"
                                                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                                    >
                                                        {revokeLoadingId === guest.id
                                                            ? <Loader2 size={14} className="animate-spin" />
                                                            : <Trash2 size={14} />
                                                        }
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="mx-6 border-t border-gray-100" />

                    {/* ── INVITE FORM ─────────────────────────────────────────────────── */}
                    <div className="px-6 pt-4 pb-6">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Novo Convite</p>

                        {/* VIP counters */}
                        <div className="flex gap-2 mb-4">
                            <div className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium ${clientLimitReached
                                ? 'bg-red-50 border-red-200 text-red-500'
                                : 'bg-gray-50 border-gray-200 text-gray-500'
                                }`}>
                                <UserCheck size={13} />
                                <span>Clientes: {activeOrPendingClients}/{clientLimit}</span>
                            </div>
                            <div className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium ${builderLimitReached
                                ? 'bg-red-50 border-red-200 text-red-500'
                                : 'bg-gray-50 border-gray-200 text-gray-500'
                                }`}>
                                <HardHat size={13} />
                                <span>Construtores: {activeOrPendingBuilders}/{builderLimit}</span>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-3">
                            {/* Name */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 mb-1.5">Nome</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    placeholder="Ex: Maria Silva"
                                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 outline-none focus:border-primary-500 hover:border-gray-300 transition-colors"
                                />
                            </div>

                            {/* Email */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 mb-1.5">E-mail</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={e => { setEmail(e.target.value); setFormError(null); }}
                                    placeholder="email@exemplo.com"
                                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 outline-none focus:border-primary-500 hover:border-gray-300 transition-colors"
                                />
                            </div>

                            {/* Access level cards */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 mb-2">Tipo de Acesso</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {/* Client */}
                                    <label className={`relative flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${clientLimitReached
                                        ? 'border-gray-100 bg-gray-50 opacity-40 cursor-not-allowed'
                                        : accessLevel === 'client'
                                            ? 'border-primary-500 bg-primary-50'
                                            : 'border-gray-200 bg-white hover:border-gray-300'
                                        }`}>
                                        <input
                                            type="radio"
                                            name="access_level"
                                            value="client"
                                            checked={accessLevel === 'client'}
                                            disabled={clientLimitReached}
                                            onChange={() => setAccessLevel('client')}
                                            className="sr-only"
                                        />
                                        <UserCheck size={17} className={accessLevel === 'client' ? 'text-primary-600' : 'text-gray-400'} />
                                        <div>
                                            <p className={`text-sm font-semibold ${accessLevel === 'client' ? 'text-primary-700' : 'text-gray-700'}`}>Cliente</p>
                                            <p className="text-[10px] text-gray-400">Casal / Contratante</p>
                                        </div>
                                        {clientLimitReached && (
                                            <span className="absolute top-1 right-1.5 text-[9px] font-bold text-red-500">CHEIO</span>
                                        )}
                                    </label>

                                    {/* Builder */}
                                    {!builderPortalEnabled ? (
                                        <UpgradeNotice feature="builder_portal" variant="inline" label="Construtor" className="justify-center" />
                                    ) : (
                                    <label className={`relative flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${builderLimitReached
                                        ? 'border-gray-100 bg-gray-50 opacity-40 cursor-not-allowed'
                                        : accessLevel === 'builder'
                                            ? 'border-orange-500 bg-orange-50'
                                            : 'border-gray-200 bg-white hover:border-gray-300'
                                        }`}>
                                        <input
                                            type="radio"
                                            name="access_level"
                                            value="builder"
                                            checked={accessLevel === 'builder'}
                                            disabled={builderLimitReached}
                                            onChange={() => setAccessLevel('builder')}
                                            className="sr-only"
                                        />
                                        <HardHat size={17} className={accessLevel === 'builder' ? 'text-orange-600' : 'text-gray-400'} />
                                        <div>
                                            <p className={`text-sm font-semibold ${accessLevel === 'builder' ? 'text-orange-700' : 'text-gray-700'}`}>Construtor</p>
                                            <p className="text-[10px] text-gray-400">Empreiteiro / Obra</p>
                                        </div>
                                        {builderLimitReached && (
                                            <span className="absolute top-1 right-1.5 text-[9px] font-bold text-red-500">CHEIO</span>
                                        )}
                                    </label>
                                    )}
                                </div>
                            </div>

                            {/* Error */}
                            {formError && (
                                <div className="flex items-start gap-2 px-3 py-2.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                                    <AlertCircle size={15} className="mt-0.5 flex-shrink-0" />
                                    <span>{formError}</span>
                                </div>
                            )}

                            {/* Submit */}
                            <button
                                type="submit"
                                disabled={submitting || (accessLevel === 'client' && clientLimitReached) || (accessLevel === 'builder' && builderLimitReached)}
                                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-xl font-semibold hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                            >
                                {submitting ? <Loader2 size={15} className="animate-spin" /> : <Users size={15} />}
                                {submitting ? 'Enviando...' : 'Enviar Convite'}
                            </button>
                        </form>

                        {/* ── GENERATED LINK ─────────────────────────────────────────── */}
                        {generatedLink && (
                            <div className="mt-4 p-4 bg-primary-50 border border-primary-200 rounded-xl">
                                <div className="flex items-center gap-2 mb-1.5">
                                    <Link2 size={14} className="text-primary-600" />
                                    <p className="text-sm font-bold text-primary-700">Link de Acesso Gerado</p>
                                </div>
                                <p className="text-xs text-gray-500 mb-3">
                                    Copie e envie via WhatsApp. Válido até ser aceito.
                                </p>
                                <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-3 py-2">
                                    <span className="text-[11px] text-gray-500 truncate flex-1 font-mono">{generatedLink}</span>
                                    <CopyButton text={generatedLink} label="Copiar" />
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProjectGuestsModal;
