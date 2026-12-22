import React, { useState, useEffect, useCallback } from 'react';
import { X, Users, Trash2, Loader2, AlertCircle, AlertTriangle, UserPlus } from 'lucide-react';
import { projectTeamService, ProjectTeamMember } from '../../services/projectTeamService.ts';
import { teamService, ProfileRecord } from '../../services/teamService.ts';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { managementLabels } from '../../utils/roleLabels.ts';

// ============================================================================
// Item 270 (#65): "Add Equipe" — quem, além de owner/admin/manager, edita as tarefas deste projeto.
// Só team e member ativos do escritório entram (o banco confere de novo); incluir e remover é manager+.
// ============================================================================

const TXT_AVISO_INCLUIR = 'Essa pessoa vai poder editar as tarefas deste projeto.';

interface ProjectTeamModalProps {
    projectId: string;
    isOpen: boolean;
    onClose: () => void;
}

const isEligible = (p: ProfileRecord) =>
    (p.role === 'team' || p.role === 'member') && p.is_active !== false && !p.archived_at && !p.is_pending;

const ProjectTeamModal: React.FC<ProjectTeamModalProps> = ({ projectId, isOpen, onClose }) => {
    const { label: roleLabel } = useRoleLabels(); // Item 274.21
    const [members, setMembers] = useState<ProjectTeamMember[]>([]);
    const [profiles, setProfiles] = useState<ProfileRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedUserId, setSelectedUserId] = useState('');
    // confirmação: incluir (aviso do Item 270) ou remover
    const [confirm, setConfirm] = useState<{ type: 'add' | 'remove'; userId: string } | null>(null);

    const load = useCallback(async () => {
        if (!isOpen) return;
        setLoading(true);
        setError(null);
        const [membersRes, profilesRes] = await Promise.all([
            projectTeamService.listByProject(projectId),
            teamService.getProfiles(),
        ]);
        if (membersRes.success) setMembers(membersRes.data || []);
        else setError(membersRes.error || 'Erro ao ler a equipe do projeto.');
        if (profilesRes.success) setProfiles(profilesRes.data || []);
        setLoading(false);
    }, [isOpen, projectId]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (isOpen) {
            setSelectedUserId('');
            setConfirm(null);
            setError(null);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const profileById = (id: string) => profiles.find(p => p.id === id);
    const personName = (id: string) => profileById(id)?.full_name || profileById(id)?.email || 'Pessoa sem nome';
    const memberIds = new Set(members.map(m => m.user_id));
    const candidates = profiles
        .filter(p => isEligible(p) && !memberIds.has(p.id))
        .sort((a, b) => (a.full_name || a.email || '').localeCompare(b.full_name || b.email || '', 'pt-BR'));

    const handleConfirm = async () => {
        if (!confirm) return;
        setSubmitting(true);
        setError(null);
        const res = confirm.type === 'add'
            ? await projectTeamService.addMember(projectId, confirm.userId)
            : await projectTeamService.removeMember(projectId, confirm.userId);
        setSubmitting(false);
        if (!res.success) {
            setError(res.error || 'Não foi possível salvar.');
            return;
        }
        setConfirm(null);
        setSelectedUserId('');
        await load();
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 animate-in fade-in duration-200">
            <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">

                {/* ── HEADER ──────────────────────────────────────────────────────── */}
                <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 flex-shrink-0 bg-white">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary-50 rounded-lg text-primary-600">
                            <Users size={18} />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-gray-800">Equipe do Projeto</h2>
                            <p className="text-xs text-gray-400">Quem edita as tarefas, as fases, as atas e a obra deste projeto</p>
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

                    {/* ── MEMBERS ─────────────────────────────────────────────────────── */}
                    <div className="px-6 pt-5 pb-3">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Na equipe</p>

                        {loading ? (
                            <div className="flex items-center justify-center py-8 text-gray-300">
                                <Loader2 size={22} className="animate-spin" />
                            </div>
                        ) : members.length === 0 ? (
                            <div className="text-center py-6">
                                <Users size={28} className="mx-auto mb-2 text-gray-200" />
                                <p className="text-sm text-gray-400 italic">Ninguém incluído ainda.</p>
                                <p className="text-xs text-gray-400 mt-1">{managementLabels()} já editam todos os projetos.</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {members.map(member => {
                                    const profile = profileById(member.user_id);
                                    const name = personName(member.user_id);
                                    return (
                                        <div key={member.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border bg-white border-gray-200 hover:border-gray-300 hover:shadow-sm transition-all">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-8 h-8 rounded-full bg-primary-100 border border-primary-200 flex items-center justify-center text-primary-700 font-bold text-xs flex-shrink-0">
                                                    {name.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-gray-800 truncate">{name}</p>
                                                    <p className="text-xs text-gray-400 truncate">{profile ? roleLabel(profile.role) : 'Inativo'}</p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => { setError(null); setConfirm({ type: 'remove', userId: member.user_id }); }}
                                                disabled={submitting}
                                                title="Remover da equipe"
                                                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all flex-shrink-0"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="mx-6 border-t border-gray-100" />

                    {/* ── ADD ─────────────────────────────────────────────────────────── */}
                    <div className="px-6 pt-4 pb-6">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Incluir pessoa</p>
                        <div className="flex gap-2">
                            <select
                                value={selectedUserId}
                                onChange={e => { setSelectedUserId(e.target.value); setError(null); }}
                                disabled={loading || submitting || candidates.length === 0}
                                className="flex-1 min-w-0 px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 outline-none focus:border-primary-500 hover:border-gray-300 transition-colors disabled:bg-gray-50"
                            >
                                <option value="">{candidates.length === 0 ? `Nenhum ${roleLabel('team').toLowerCase()} ou ${roleLabel('member').toLowerCase()} disponível` : `Escolha um ${roleLabel('team').toLowerCase()} ou ${roleLabel('member').toLowerCase()}...`}</option>
                                {candidates.map(p => (
                                    <option key={p.id} value={p.id}>{p.full_name || p.email} · {roleLabel(p.role)}</option>
                                ))}
                            </select>
                            <button
                                onClick={() => { setError(null); setConfirm({ type: 'add', userId: selectedUserId }); }}
                                disabled={!selectedUserId || submitting}
                                className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm flex-shrink-0"
                            >
                                <UserPlus size={15} /> <span className="hidden sm:inline">Incluir</span>
                            </button>
                        </div>

                        {/* ── CONFIRMAÇÃO ─────────────────────────────────────────────── */}
                        {confirm && (
                            <div className={`mt-4 p-4 rounded-xl border ${confirm.type === 'add' ? 'bg-amber-50 border-amber-200' : 'bg-red-50 border-red-200'}`}>
                                <div className="flex items-start gap-2">
                                    <AlertTriangle size={16} className={`mt-0.5 flex-shrink-0 ${confirm.type === 'add' ? 'text-amber-600' : 'text-red-500'}`} />
                                    <div className="text-sm">
                                        <p className="font-semibold text-gray-800">
                                            {confirm.type === 'add'
                                                ? `Incluir ${personName(confirm.userId)} na equipe?`
                                                : `Remover ${personName(confirm.userId)} da equipe?`}
                                        </p>
                                        <p className="text-gray-600 mt-1">
                                            {confirm.type === 'add'
                                                ? TXT_AVISO_INCLUIR
                                                : 'A pessoa volta a editar só as tarefas em que é responsável ou colaboradora.'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex justify-end gap-2 mt-3">
                                    <button
                                        onClick={() => setConfirm(null)}
                                        disabled={submitting}
                                        className="px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-white rounded-lg transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        onClick={handleConfirm}
                                        disabled={submitting}
                                        className={`flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-50 ${confirm.type === 'add' ? 'bg-primary-600 hover:bg-primary-700' : 'bg-red-600 hover:bg-red-700'}`}
                                    >
                                        {submitting && <Loader2 size={14} className="animate-spin" />}
                                        {confirm.type === 'add' ? 'Incluir' : 'Remover'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="mt-3 flex items-start gap-2 px-3 py-2.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                                <AlertCircle size={15} className="mt-0.5 flex-shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProjectTeamModal;
