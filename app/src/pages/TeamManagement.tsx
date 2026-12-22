import { formatStoredDay, localISODate, storedDayISO } from '../utils/dateOnly.ts';
import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import React, { useCallback, useEffect, useState } from 'react';
import { Users, Crown, Shield, Briefcase, UserCheck, User, Plus, Mail, BarChart2, Trash2, Settings, Save, X, Archive, RefreshCcw, Tag, Search, Phone, Cake, PieChart, Pencil } from 'lucide-react';
import { useRoleLabels } from '../contexts/RoleLabelsContext.tsx';
import RoleLabelsModal from '../components/team/RoleLabelsModal.tsx';
import TransferOwnershipModal, { TransferCandidate, type NewRole as TransferNewRole } from '../components/team/TransferOwnershipModal.tsx';
import ExcluirConviteModal, { type ConviteParaExcluir } from '../components/team/ExcluirConviteModal.tsx';
import { roleDescription, SOCIO_LABEL, SOCIOS_CARD_DESCRICAO, type RoleLabelOverrides } from '../utils/roleLabels.ts';
import { useSocios } from '../contexts/SociosContext.tsx';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { systemDialogs } from '../utils/systemDialogs.ts';
import CopyContactsButton from '../components/ui/CopyContactsButton.tsx';
import CopyValueButton from '../components/ui/CopyValueButton.tsx';
import { formatPhoneBR } from '../utils/copyContacts.ts';
import { maskPhoneBR } from '../utils/phone.ts';
import Notification, { NotificationType } from '../components/ui/Notification.tsx';
import { teamService, ProfileRecord } from '../services/teamService';
import { Role } from '../types/rbac';
import { useUserRole } from '../hooks/useUserRole';
import { sessionService } from '../services/sessionService.ts';
import { useAuth } from '../contexts/AuthContext';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

// IMPORTAÇÕES DE MODAIS
import InviteMemberModal from '../components/projects/modals/InviteMemberModal.tsx';
import EstimateHoursInput from '../components/projects/EstimateHoursInput.tsx';
import RoleChangeSection from '../components/team/RoleChangeSection.tsx';
import { useMemberRoleChange } from '../hooks/useMemberRoleChange.ts';
import { formatHoursShort } from '../utils/estimateHours.ts';
import { canManageRole as canManageRoleRule } from '../utils/roleHierarchy.ts';
import { adminKeyService, AdminKeys, EMPTY_ADMIN_KEYS } from '../services/adminKeyService.ts';
import { pontoProprioService } from '../services/pontoProprioService.ts';
import { HourlyRate, hourlyRateService } from '../services/hourlyRateService.ts';
import { diaDoRegistro, periodoVigente, valorHoraNaData } from '../utils/valorHoraPeriodo.ts';
import { formatBRL } from '../components/hours/HoursByType.tsx';
import { VALOR_HORA_NAO_CONFIGURADO, valorHoraNaoConfigurado } from '../utils/valorHora.ts';
import MemberPerformanceView from '../components/projects/modals/MemberPerformanceView.tsx';
import TeamHoursByType from '../components/team/TeamHoursByType.tsx';
import { Protect } from '../components/auth/Protect.tsx';
import ValorInput from '../components/finance/ValorInput.tsx';
import { useViewMemory } from '../hooks/useViewMemory.ts';
import { usePlan } from '../contexts/PlanContext.tsx';

interface ProfileWithCapacity extends ProfileRecord {
    work_capacity?: number;
    valor_hora?: number;
}

type ActiveTab = 'active' | 'archived' | 'hours';

// Valor/hora por período (Bloco 34): o histórico da pessoa aberta na engrenagem. available=false = a tabela ainda não
// existe no banco → o campo único de hoje e o payload de hoje (com valor_hora); 'error' = a leitura falhou de verdade.
interface RateHistoryState {
    status: 'loading' | 'ok' | 'error';
    available: boolean;
    list: HourlyRate[];
}
const RATE_HISTORY_LOADING: RateHistoryState = { status: 'loading', available: false, list: [] };
type RateFormState = { mode: 'add' } | { mode: 'edit'; rate: HourlyRate };

// Mesma convenção de Date.getDay() (0=Domingo ... 6=Sábado) — sem conversão ao comparar
// com dias_trabalho vindo do banco.
const DIAS_SEMANA = [
    { value: 0, label: 'Dom' },
    { value: 1, label: 'Seg' },
    { value: 2, label: 'Ter' },
    { value: 3, label: 'Qua' },
    { value: 4, label: 'Qui' },
    { value: 5, label: 'Sex' },
    { value: 6, label: 'Sáb' },
];

const TeamManagement: React.FC = () => {
    const c = String.fromCharCode;
    const TXT_ARCHIVE_BODY = 'Ao arquivar, o colaborador n' + c(227) + 'o aparecer' + c(225) + ' nos seletores de respons' + c(225) + 'vel e vistas globais.';
    const TXT_ARCHIVE_SUB = 'O hist' + c(243) + 'rico de tarefas e projetos ' + c(233) + ' preservado.';
    const TXT_ARCHIVED_AT = 'Arquivado em: ';
    const TXT_NO_ARCHIVED = 'Nenhum colaborador arquivado';

    const { user, refreshAccess, isLoading: authLoading } = useAuth();
    // V1-31 (Bloco 33): as chaves do Titular — lidas depois do login e de novo ao voltar para a aba (como os nomes dos
    // papéis). Sem a tabela no banco (available=false), nenhuma chave vale e a tela é a de hoje.
    const [adminKeys, setAdminKeys] = useState<AdminKeys>(EMPTY_ADMIN_KEYS);
    // Item 4 (09/12/2026, Bloco 54): quem é sócio (o Titular e os Administradores com a chave), para todos do escritório
    const { isSocio, reload: reloadSocios } = useSocios();
    // Item 275.2 (#7): transferir a propriedade do escritório (só o owner)
    const [isTransferOpen, setIsTransferOpen] = useState(false);
    const [transferBusy, setTransferBusy] = useState(false);
    const [transferError, setTransferError] = useState<string | null>(null);
    // Item 274.21: nomes dos papéis (fonte única; editáveis por owner/admin quando o banco já tem o campo — Bloco 274-C)
    const roleLabels = useRoleLabels();
    const [isRoleLabelsOpen, setIsRoleLabelsOpen] = useState(false);
    const [roleLabelsBusy, setRoleLabelsBusy] = useState(false);
    const [roleLabelsError, setRoleLabelsError] = useState<string | null>(null);
    const [profiles, setProfiles] = useState<ProfileWithCapacity[]>([]);
    // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
    const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
    const [archivedProfiles, setArchivedProfiles] = useState<ProfileWithCapacity[]>([]);
    // Item 304: voltando de um projeto aberto pela janela da tarefa (no desempenho ou em Horas por tipo), a Equipe abre
    // como estava — a aba e o desempenho aberto
    const [activeTab, setActiveTab] = useViewMemory<ActiveTab>('equipe:aba', 'active');
    // Item 278.7: busca nos cartões da Equipe (nome ou e-mail, sem diferenciar acentos), nos ativos e nos arquivados
    const [memberSearch, setMemberSearch] = useState('');
    // Item 280 (Fase 2): aviso do "Copiar e-mails" (o perfil não tem telefone — só e-mail)
    const [copyNotice, setCopyNotice] = useState<{ type: NotificationType; message: string } | null>(null);
    const [loading, setLoading] = useState(true);
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [selectedRole, setSelectedRole] = useState<Role>('member');
    const [inviteAsSocio, setInviteAsSocio] = useState(false); // Item 4: "Adicionar sócio" abre o convite em Sócio
    const [currentOfficeId, setCurrentOfficeId] = useState<string | null>(null);

    const [performanceMember, setPerformanceMember] = useViewMemory<ProfileRecord | null>('equipe:desempenho', null);
    const [performanceMonth, setPerformanceMonth] = useViewMemory<Date | null>('equipe:desempenhoMes', null); // Item 287: aberto de "Horas por tipo"
    const [memberToArchive, setMemberToArchive] = useState<ProfileRecord | null>(null);
    // Bloco 60: o convite pendente na janela de exclusão (lista as tarefas e os itens; passa tudo para outra pessoa)
    const [conviteParaExcluir, setConviteParaExcluir] = useState<ConviteParaExcluir | null>(null);
    const [isArchiving, setIsArchiving] = useState(false);
    // Item 299 (D4): tarefas abertas de quem vai ser arquivado (sem a pessoa da janela = conferindo; -1 = não deu)
    const [archiveOpenTasks, setArchiveOpenTasks] = useState<{ id: string; count: number } | null>(null);

    const [capacityModalMember, setCapacityModalMember] = useState<ProfileWithCapacity | null>(null);
    const [newCapacity, setNewCapacity] = useState<number>(40); // horas SEMANAIS em decimal (37h30 = 37,5)
    const [newValorHora, setNewValorHora] = useState<string>('0');
    // Item 281 (telas): telefone e data de nascimento na janela da pessoa — só a própria pessoa, owner e admin alteram
    // (o manager vê os campos desligados; o banco recusa de qualquer jeito — guard_profiles_update)
    const [newPhone, setNewPhone] = useState('');
    const [newBirthDate, setNewBirthDate] = useState('');
    const [newDiasTrabalho, setNewDiasTrabalho] = useState<number[]>([1, 2, 3, 4, 5]);
    const [isSavingCapacity, setIsSavingCapacity] = useState(false);
    const [newExitWarningEnabled, setNewExitWarningEnabled] = useState<boolean>(true);
    const [newExitWarningInterval, setNewExitWarningInterval] = useState<string>('30');
    // Item 6 (Bloco 55): "Pode corrigir o próprio ponto" — o da pessoa da engrenagem (null = lendo ou sem a coluna no banco)
    // e o de quem está logado (para o próprio desempenho)
    const [newPodeCorrigir, setNewPodeCorrigir] = useState(false);
    const [pontoProprioOk, setPontoProprioOk] = useState<boolean | null>(null);
    const [meuPontoProprio, setMeuPontoProprio] = useState(false);
    // Bloco 34: o histórico do valor/hora da pessoa da engrenagem e o formulário "Mudar o valor" / corrigir um período
    const [rateHistory, setRateHistory] = useState<RateHistoryState>(RATE_HISTORY_LOADING);
    const [rateForm, setRateForm] = useState<RateFormState | null>(null);
    const [rateFormValor, setRateFormValor] = useState<number | undefined>(undefined);
    const [rateFormDate, setRateFormDate] = useState<string>(localISODate());
    const [rateBusy, setRateBusy] = useState(false);
    // Ajuste de 10/11/2026 (decisão do Pedro, depois do teste de tela): a referência da pessoa na engrenagem ("na equipe
    // desde" · "primeiro registro de horas em") e a escolha "A partir de quando?" na mudança de valor (hoje · início deste
    // mês · outra data). O primeiro valor não pergunta data: vale desde o primeiro registro de horas (ou hoje, sem registro).
    const [rateRef, setRateRef] = useState<{ desde: string | null; primeiroLog: string | null | undefined }>({ desde: null, primeiroLog: undefined });
    const [rateFromMode, setRateFromMode] = useState<'hoje' | 'mes' | 'outra'>('hoje');

    const currentUserRole = useUserRole();
    // owner/admin/manager = papéis de gestão (alinhado ao trigger guard_profiles_update, Item 231)
    const isManagementRole = ['owner', 'admin', 'manager'].includes(currentUserRole ?? '');

    // V1-31 (Bloco 33): quem está logado é Sócio-administrador com a chave ligada pelo Titular
    const hasKey = currentUserRole === 'admin' && adminKeys.available && adminKeys.byAdminId[user?.id ?? ''] === true;

    const loadAdminKeys = useCallback(async () => {
        if (authLoading || !user || user.is_guest) return;
        const res = await adminKeyService.listKeys(user.office_id ?? null);
        // leitura que falhou não troca nada (a tela continua com o que tinha — nunca "sem chave" por falha)
        if (res.success) setAdminKeys(res.data);
    }, [authLoading, user]);

    useEffect(() => { loadAdminKeys(); }, [loadAdminKeys]);

    // Item 6 (Bloco 55): o interruptor de quem está logado (o Gerente e quem está abaixo veem o próprio ponto pela Equipe)
    useEffect(() => {
        if (authLoading || !user || user.is_guest) return;
        let cancelled = false;
        pontoProprioService.listar([user.id]).then((res) => {
            if (!cancelled && res.success) setMeuPontoProprio(res.data.available && res.data.byId[user.id] === true);
        });
        return () => { cancelled = true; };
    }, [authLoading, user]);

    // ao voltar para a aba (no máx. 1 leitura a cada 30 s, como os nomes dos papéis — Item 300): a chave pode ter sido
    // ligada ou desligada pelo Titular, ou desligada pelo banco (a pessoa mudou de papel ou foi arquivada)
    useEffect(() => {
        if (authLoading || !user) return;
        let lastRun = Date.now();
        const reload = () => {
            if (document.visibilityState !== 'visible' || Date.now() - lastRun < 30_000) return;
            lastRun = Date.now();
            loadAdminKeys();
        };
        window.addEventListener('focus', reload);
        document.addEventListener('visibilitychange', reload);
        return () => {
            window.removeEventListener('focus', reload);
            document.removeEventListener('visibilitychange', reload);
        };
    }, [authLoading, user, loadAdminKeys]);

    // Item 4 (Bloco 54): a pessoa é Sócia — o Administrador com a chave ligada (para todos, pela lista dos sócios; o convite
    // pendente com a chave, que a lista não traz, pela chave que só o Titular lê)
    const memberIsSocio = (m: { id: string; role?: string | null; is_pending?: boolean | null }): boolean =>
        m.role === 'admin' && (isSocio(m.id) || (m.is_pending === true && adminKeys.byAdminId[m.id] === true));

    // Item 241 — troca de papel no modal: depois de salvar, a pessoa muda de grupo na lista. Item 4: a escolha Sócio /
    // Administrador mexe na chave — relê a lista dos sócios e as chaves
    const handleRoleChanged = (newRole: string, socio: boolean) => {
        if (!capacityModalMember) return;
        const memberId = capacityModalMember.id;
        setProfiles(prev => prev.map(p => (p.id === memberId ? { ...p, role: newRole } : p)));
        setCapacityModalMember(prev => (prev ? { ...prev, role: newRole } : prev));
        setAdminKeys(prev => ({ ...prev, byAdminId: { ...prev.byAdminId, [memberId]: socio } }));
        void reloadSocios();
        void loadAdminKeys();
    };
    const roleChange = useMemberRoleChange(capacityModalMember?.id ?? null, handleRoleChanged, {
        officeId: capacityModalMember?.office_id ?? currentOfficeId,
        memberRole: capacityModalMember?.role ?? null,
        memberIsSocio: capacityModalMember ? memberIsSocio(capacityModalMember) : false,
    });

    useEffect(() => {
        if (user) loadTeamMembers();
    }, [user]);

    // Devolve a lista de ativos lida (Bloco 34: depois de gravar um período, a engrenagem relê o valor de hoje da pessoa)
    const loadTeamMembers = async (showLoading = true): Promise<ProfileWithCapacity[] | undefined> => {
        if (showLoading) setLoading(true);
        try {
            if (!user) return;

            const myOfficeId = await sessionService.getOfficeId(user.id);

            if (!myOfficeId) {
                console.error('Usuário sem escritório vinculado.');
                setLoading(false);
                return;
            }

            setCurrentOfficeId(myOfficeId);

            const [activeRes, archivedRes] = await Promise.all([
                teamService.getProfiles(),
                teamService.getArchivedProfiles()
            ]);

            if (activeRes.data) setProfiles(activeRes.data as ProfileWithCapacity[]);
            if (archivedRes.data) setArchivedProfiles(archivedRes.data as ProfileWithCapacity[]);
            setLoadError(activeRes.success && archivedRes.success ? null : 'a equipe'); // Item 274.11
            return activeRes.data as ProfileWithCapacity[] | undefined;

        } catch (error) {
            console.error('Error loading team members:', error);
            setLoadError('a equipe'); // Item 274.11
            return undefined;
        } finally {
            setLoading(false);
        }
    };

    const normalizeSearch = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const searchTerm = normalizeSearch(memberSearch.trim());
    const matchesSearch = (p: ProfileWithCapacity) => !searchTerm || normalizeSearch(`${p.full_name || ''} ${p.email || ''}`).includes(searchTerm);
    const visibleProfiles = profiles.filter(matchesSearch);
    const visibleArchived = archivedProfiles.filter(matchesSearch);
    const getProfilesByRole = (role: string) => visibleProfiles.filter(p => p.role === role);

    const handleInvite = async (email: string, role: Role, fullName?: string, socio?: boolean) => {
        if (atUserLimit) throw new Error(userLimitMessage('convidar mais pessoas')); // Item 276.5 (a janela mostra o motivo)
        if (!currentOfficeId) {
            await systemAlert('Erro: Escritório não identificado. Tente recarregar a página.');
            return;
        }
        const result = await teamService.inviteMember(email, role, fullName, currentOfficeId);
        if (result.success) {
            // Item 4 (Bloco 54): convidado como Sócio — o Titular grava a chave já no convite pendente
            if (socio && role === 'admin' && result.id) {
                const k = await adminKeyService.setKey(result.id, result.officeId || currentOfficeId, true);
                await loadAdminKeys();
                await loadTeamMembers();
                if (!k.success) {
                    await systemAlert(`Convite enviado para ${email} como ${roleLabels.label('admin')}: a escolha Sócio não foi gravada (${k.error || 'tente de novo'}). Ela pode ser feita depois, na troca de papel da engrenagem.`, { title: 'Convite enviado' });
                    return;
                }
                await systemAlert(`Convite enviado para ${email}, como Sócio.`);
                return;
            }
            await loadTeamMembers();
            await systemAlert(result.reactivated
                ? `${email} estava arquivado neste escritório: o acesso foi liberado de novo (mesmo perfil e histórico) e um e-mail avisou a pessoa.`
                : `Convite enviado para ${email}`);
        } else {
            throw new Error(result.error || 'Erro ao enviar convite');
        }
    };

    const handleArchiveClick = async (member: ProfileRecord) => {
        setMemberToArchive(member);
        setArchiveOpenTasks(null);
        const res = await teamService.getOpenTasksCount(member.id);
        setArchiveOpenTasks({ id: member.id, count: res.success && typeof res.data === 'number' ? res.data : -1 });
    };

    // Item 299 (D4): o que a janela de arquivar diz das tarefas abertas (nada muda nelas)
    const archiveTasksText = (member: ProfileRecord): string => {
        const name = member.full_name || member.email;
        const count = archiveOpenTasks?.id === member.id ? archiveOpenTasks.count : null;
        if (count === null) return 'Conferindo as tarefas abertas…';
        if (count < 0) return 'Não foi possível conferir as tarefas abertas.';
        if (count === 0) return `${name} não tem tarefas abertas.`;
        const one = count === 1;
        return `${name} tem ${one ? '1 tarefa aberta' : `${count} tarefas abertas`}. ${one ? 'Ela não muda' : 'Elas não mudam'}: ${one ? 'aparece' : 'aparecem'} no Backlog da Central de Tarefas com a etiqueta "responsável arquivado", para passar a outra pessoa.`;
    };

    const confirmArchive = async () => {
        if (!memberToArchive) return;
        setIsArchiving(true);
        try {
            const result = await teamService.archiveMember(memberToArchive.id);
            if (result.success) {
                const archived = { ...memberToArchive, is_active: false, archived_at: new Date().toISOString() };
                setProfiles(prev => prev.filter(p => p.id !== memberToArchive.id));
                setArchivedProfiles(prev => [archived as ProfileWithCapacity, ...prev]);
                setMemberToArchive(null);
            } else {
                await systemAlert(result.error || 'Erro ao arquivar membro.');
            }
        } catch (error) {
            console.error('Erro ao arquivar:', error);
            await systemAlert('Erro ao tentar arquivar o membro.');
        } finally {
            setIsArchiving(false);
        }
    };

    const handleReactivate = async (member: ProfileRecord) => {
        // Item 276.5: reativar também conta no limite (quem está arquivado não conta até voltar)
        if (atUserLimit && member.role !== 'client') {
            await systemAlert(userLimitMessage('reativar esta pessoa'), { title: 'Limite de usuários' });
            return;
        }
        try {
            const result = await teamService.reactivateMember(member.id);
            if (result.success) {
                const reactivated = { ...member, is_active: true, archived_at: null };
                setArchivedProfiles(prev => prev.filter(p => p.id !== member.id));
                setProfiles(prev => [...prev, reactivated as ProfileWithCapacity]);
            } else {
                await systemAlert(result.error || 'Erro ao reativar membro.');
            }
        } catch (error) {
            console.error('Erro ao reativar:', error);
            await systemAlert('Erro ao tentar reativar o membro.');
        }
    };

    // Item 299 (D7): o convite pendente sai pela janela vermelha. Bloco 60 (13/12/2026): a janela lista as tarefas e os itens de
    // checklist do convite e escolhe quem recebe tudo; a função do banco excluir_convite passa e exclui numa transação só.
    const handleDeleteClick = (member: ProfileRecord) => {
        setConviteParaExcluir({ id: member.id, nome: member.full_name || member.email, email: member.email });
    };

    // Bloco 34: o histórico do valor/hora da pessoa (sem a tabela: available=false e o campo único de hoje)
    const loadRateHistory = async (memberId: string) => {
        // se uma leitura desta sessão já disse que a tabela não existe, a janela abre direto no campo de hoje (sem piscar)
        setRateHistory(hourlyRateService.knownAvailable() === false ? { status: 'ok', available: false, list: [] } : RATE_HISTORY_LOADING);
        const res = await hourlyRateService.listForProfiles([memberId]);
        // leitura que falhou não vira "sem período": a engrenagem avisa e o Salvar não manda valor_hora (nada muda nele)
        if (!res.success) { setRateHistory({ status: 'error', available: false, list: [] }); return; }
        setRateHistory({ status: 'ok', available: res.data.available, list: res.data.byProfile[memberId] ?? [] });
    };

    // a referência da pessoa: na equipe desde (a criação do perfil) · o primeiro registro de horas (lido à parte)
    const loadRateRef = async (member: ProfileWithCapacity) => {
        const criadoEm = (member as { created_at?: string | null }).created_at;
        setRateRef({ desde: criadoEm ? diaDoRegistro(criadoEm) || null : null, primeiroLog: undefined });
        const res = await hourlyRateService.firstTimeLogDay(member.id);
        setRateRef(prev => ({ ...prev, primeiroLog: res.success ? (res.data ?? null) : null }));
    };

    const handleOpenCapacityModal = (member: ProfileWithCapacity) => {
        setCapacityModalMember(member);
        setNewCapacity(member.work_capacity != null ? Number(member.work_capacity) : 40);
        setNewValorHora(member.valor_hora?.toString() || '0');
        setNewDiasTrabalho(member.dias_trabalho && member.dias_trabalho.length > 0 ? member.dias_trabalho : [1, 2, 3, 4, 5]);
        setNewExitWarningEnabled(member.exit_warning_enabled ?? true);
        setNewExitWarningInterval(String(member.exit_warning_interval_min ?? 30));
        // Item 6 (Bloco 55): o interruptor da pessoa (leitura que falhou ou sem a coluna: o interruptor não aparece)
        setNewPodeCorrigir(false);
        setPontoProprioOk(null);
        void pontoProprioService.listar([member.id]).then((res) => {
            if (!res.success || !res.data.available) { setPontoProprioOk(false); return; }
            setNewPodeCorrigir(res.data.byId[member.id] === true);
            setPontoProprioOk(true);
        });
        setNewPhone(member.phone ? maskPhoneBR(member.phone) : '');
        setNewBirthDate(member.data_nascimento || '');
        setRateForm(null);
        void loadRateHistory(member.id);
        void loadRateRef(member);
    };

    // Bloco 34: depois de criar, corrigir ou apagar um período, o banco já acertou profiles.valor_hora — relê as pessoas e
    // o histórico, e a pessoa da engrenagem recebe o valor de hoje novo
    const afterRateChange = async (memberId: string) => {
        await loadRateHistory(memberId);
        const active = await loadTeamMembers(false);
        const fresh = active?.find(p => p.id === memberId);
        if (fresh) {
            setCapacityModalMember(prev => (prev && prev.id === memberId ? { ...prev, valor_hora: fresh.valor_hora } : prev));
            setNewValorHora(fresh.valor_hora?.toString() || '0');
        }
    };

    const openAddRate = () => {
        setRateFormValor(undefined);
        setRateFormDate(localISODate());
        setRateFromMode('hoje');
        setRateForm({ mode: 'add' });
    };

    const openEditRate = (rate: HourlyRate) => {
        setRateFormValor(Number(rate.valor_hora));
        setRateFormDate(storedDayISO(rate.vale_a_partir_de));
        setRateForm({ mode: 'edit', rate });
    };

    const handleSaveRate = async () => {
        if (!capacityModalMember || !rateForm) return;
        const officeId = capacityModalMember.office_id || currentOfficeId;
        if (!officeId) { await systemAlert('Esta pessoa não está vinculada a um escritório.'); return; }
        const valor = rateFormValor;
        if (valor === undefined || !Number.isFinite(valor)) { await systemAlert('Digite o valor/hora.'); return; }
        if (valor < 0) { await systemAlert('O valor/hora não pode ser negativo.'); return; }
        // a data: corrigir usa a digitada; o PRIMEIRO valor vale desde o primeiro registro de horas (ou hoje); a mudança, pela
        // escolha "A partir de quando?" (hoje · início deste mês · outra data)
        const primeiroValor = rateForm.mode === 'add' && rateHistory.list.length === 0;
        const dia = rateForm.mode === 'edit' ? storedDayISO(rateFormDate)
            : primeiroValor ? (rateRef.primeiroLog || localISODate())
            : rateFromMode === 'hoje' ? localISODate()
            : rateFromMode === 'mes' ? `${localISODate().slice(0, 7)}-01`
            : storedDayISO(rateFormDate);
        if (!dia) { await systemAlert('Escolha a data a partir da qual o valor vale.'); return; }
        if (dia > localISODate()) { await systemAlert('A data não pode ser depois de hoje.'); return; }
        // um valor por pessoa por dia: gravar de novo na mesma data é trocar o valor daquela data
        const mesmaData = rateHistory.list.find(r => storedDayISO(r.vale_a_partir_de) === dia && (rateForm.mode === 'add' || r.id !== rateForm.rate.id));
        setRateBusy(true);
        try {
            let res: { success: boolean; error?: string; code?: string };
            if (rateForm.mode === 'add') {
                if (mesmaData) {
                    const trocar = await systemConfirm(
                        `Já existe um valor para ${formatStoredDay(dia)} (${formatBRL(Number(mesmaData.valor_hora))}). Trocar para ${formatBRL(valor)}?`,
                        { title: 'Já existe um valor para esta data', confirmLabel: 'Trocar' }
                    );
                    if (!trocar) return;
                    res = await hourlyRateService.update(mesmaData.id, officeId, { valor_hora: valor, vale_a_partir_de: dia });
                } else {
                    res = await hourlyRateService.add({ office_id: officeId, profile_id: capacityModalMember.id, valor_hora: valor, vale_a_partir_de: dia });
                    if (!res.success && res.code === '23505') {
                        // alguém gravou nesta data enquanto a janela estava aberta: a lista é relida e a pessoa corrige aquele período
                        await systemAlert('Já existe um valor para esta data — a lista foi atualizada. Corrija aquele período ou escolha outra data.', { title: 'Já existe um valor para esta data' });
                        await loadRateHistory(capacityModalMember.id);
                        return;
                    }
                }
            } else {
                if (mesmaData) {
                    await systemAlert(`Já existe um valor para ${formatStoredDay(dia)}. Corrija aquele período ou escolha outra data.`, { title: 'Já existe um valor para esta data' });
                    return;
                }
                res = await hourlyRateService.update(rateForm.rate.id, officeId, { valor_hora: valor, vale_a_partir_de: dia });
            }
            if (!res.success) {
                await systemAlert(res.error || 'Não foi possível gravar o valor/hora.', { title: 'Não foi possível salvar' });
                return;
            }
            setRateForm(null);
            await afterRateChange(capacityModalMember.id);
        } finally {
            setRateBusy(false);
        }
    };

    // Bloco 34: apagar um período — janela vermelha, como as outras exclusões do sistema
    const handleDeleteRate = async (rate: HourlyRate) => {
        if (!capacityModalMember) return;
        const officeId = capacityModalMember.office_id || currentOfficeId;
        if (!officeId) { await systemAlert('Esta pessoa não está vinculada a um escritório.'); return; }
        const unico = rateHistory.list.length === 1;
        const ok = await systemConfirm(
            `Apagar o período de ${formatStoredDay(rate.vale_a_partir_de)} (${formatBRL(Number(rate.valor_hora))})? ${unico
                ? 'É o único período: a pessoa fica sem valor/hora e o custo das horas dela passa a sair sem valor.'
                : 'As horas desse período passam a usar o valor do período anterior (ou do seguinte, se este for o primeiro).'}`,
            { title: 'Apagar este período?', confirmLabel: 'Apagar', danger: true }
        );
        if (!ok) return;
        setRateBusy(true);
        try {
            const res = await hourlyRateService.remove(rate.id, officeId);
            if (!res.success) {
                await systemAlert(res.error || 'Não foi possível apagar o período.', { title: 'Nada foi apagado' });
                return;
            }
            setRateForm(null);
            await afterRateChange(capacityModalMember.id);
        } finally {
            setRateBusy(false);
        }
    };
    // Item 6 (Bloco 55): o interruptor "Pode corrigir o próprio ponto" — na engrenagem da gestão, com a coluna no banco; não na
    // própria ficha; no Titular e nos Sócios, só a linha "Corrige sempre o próprio ponto."
    const corrigeSempre = (m: ProfileWithCapacity): boolean => m.role === 'owner' || memberIsSocio(m);
    const mostraInterruptorPonto = (m: ProfileWithCapacity | null): boolean =>
        !!m && isManagementRole && pontoProprioOk === true && user?.id !== m.id && m.is_pending !== true && !corrigeSempre(m);
    const canEditContactOf = (member: ProfileWithCapacity | null): boolean =>
        !!member && (user?.id === member.id || currentUserRole === 'owner' || currentUserRole === 'admin');

    const handleSaveCapacity = async () => {
        if (!capacityModalMember) return;
        setIsSavingCapacity(true);
        try {
            // Item 241: jornada semanal com fração (37h30 = 37,5); o banco guarda NUMERIC(5,2)
            if (isNaN(newCapacity) || newCapacity < 0 || newCapacity > 168) {
                await systemAlert('A capacidade semanal deve ficar entre 0 e 168 horas.');
                return;
            }
            const updatePayload: Record<string, any> = { work_capacity: newCapacity, dias_trabalho: newDiasTrabalho };
            // Bloco 34: com o histórico do valor/hora no banco, o Salvar NÃO manda valor_hora (o banco mantém o valor de hoje
            // pelo histórico; mandar aqui criaria um período "a partir de hoje" a cada ajuste de capacidade). Só quando a
            // tabela comprovadamente não existe (available=false) o campo único de hoje vai no pedido, como antes.
            // Leitura do histórico pendente ou falhada: também não manda (o valor de hoje fica como está).
            const semHistorico = rateHistory.status === 'ok' && !rateHistory.available;
            if (semHistorico) {
                // Item 298 (R5-33): valor/hora em branco grava VAZIO (o desempenho mostra "Não configurado"); zero digitado grava 0
                const valorHoraFloat = parseFloat(newValorHora.replace(',', '.'));
                updatePayload.valor_hora = newValorHora.trim() === '' ? null : (isNaN(valorHoraFloat) || valorHoraFloat < 0 ? 0 : valorHoraFloat);
            }
            // Aviso ao sair: só owner/admin/manager enviam (o banco também recusa qualquer outro)
            if (isManagementRole) {
                updatePayload.exit_warning_enabled = newExitWarningEnabled;
                updatePayload.exit_warning_interval_min = parseInt(newExitWarningInterval, 10);
            }
            // Item 6 (Bloco 55): o interruptor vai no pedido só quando aparece (não na própria ficha, nem no Titular e nos Sócios)
            if (mostraInterruptorPonto(capacityModalMember)) updatePayload.pode_corrigir_ponto = newPodeCorrigir;
            // Item 281: contato só vai no pedido quando quem salva pode alterá-lo (em branco vira nulo)
            if (canEditContactOf(capacityModalMember)) {
                updatePayload.phone = newPhone.trim() || null;
                updatePayload.data_nascimento = newBirthDate || null;
            }
            const { data: gravadas, error } = await teamService.updateProfileRaw(capacityModalMember.id, updatePayload);
            if (error) throw error;
            // Item 300 (R4-26): sem permissão o banco não grava e não avisa (0 linhas) — antes a janela fechava como se
            // tivesse salvo
            if (!gravadas || gravadas.length === 0) {
                await systemAlert('Nada foi gravado: você não tem permissão para alterar os dados de gestão desta pessoa.', { title: 'Não foi possível salvar' });
                return;
            }
            setProfiles(prev => prev.map(p =>
                p.id === capacityModalMember.id ? { ...p, ...updatePayload } : p
            ));
            setCapacityModalMember(null);
        } catch (error: any) {
            console.error('Erro ao salvar capacidade:', error);
            await systemAlert(error?.message ? `Não foi possível salvar: ${humanizeDbMessage(error.message)}` : 'Erro ao atualizar capacidade.'); // Item 300 (R4-29)
        } finally {
            setIsSavingCapacity(false);
        }
    };

    const handleSaveRoleLabels = async (overrides: RoleLabelOverrides | null) => {
        setRoleLabelsBusy(true);
        setRoleLabelsError(null);
        const res = await roleLabels.save(overrides);
        setRoleLabelsBusy(false);
        if (!res.success) { setRoleLabelsError(res.error || 'Não foi possível salvar os nomes.'); return; }
        setIsRoleLabelsOpen(false);
    };

    // Item 275.2: quem pode receber — do escritório, ativo, com conta (convite aceito), não cliente e não a própria pessoa
    const transferCandidates: TransferCandidate[] = profiles
        .filter(p => p.id !== user?.id && p.role !== 'client' && p.is_active !== false && p.is_pending !== true)
        .map(p => ({ id: p.id, name: p.full_name || p.email, email: p.email, role: p.role }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const handleTransferOwnership = async (newOwnerId: string, myNewRole: TransferNewRole) => {
        setTransferBusy(true);
        setTransferError(null);
        const res = await teamService.transferOwnership(newOwnerId, myNewRole);
        setTransferBusy(false);
        if (!res.success) { setTransferError(res.error || 'Não foi possível transferir a titularidade.'); return; }
        setIsTransferOpen(false);
        // Item 300 (R4-29): a confirmação vem ANTES de reler o papel — quem passa a ser Coordenador ou Colaborador perde a
        // página Equipe na hora, e a janela (desta página) não aparecia; a do sistema fica por cima de qualquer página
        await systemDialogs.alert(`Titularidade transferida. Agora você é ${myNewRole === 'socio' ? SOCIO_LABEL.singular : roleLabels.label(myNewRole)}.`, { title: 'Transferir titularidade' });
        void reloadSocios();
        await refreshAccess(); // o papel de quem está logado mudou — o menu e as permissões acompanham na hora
        await loadTeamMembers(false);
    };

    // Item 276.5 (Q-0.4): usuários do plano — contam ativos e convites pendentes (sem o papel client), arquivados não;
    // no limite só bloqueia convidar e reativar (ninguém é desligado). O limite vem do catálogo (usePlan().limit).
    const { limit: planLimit, has: planHas } = usePlan();
    const maxUsers = planLimit('max_users');
    const usersCount = profiles.filter(p => p.role !== 'client').length;
    const atUserLimit = maxUsers !== null && usersCount >= maxUsers;
    const userLimitMessage = (acao: string) =>
        `Limite de usuários do plano atingido (${usersCount} de ${maxUsers}). Para ${acao}, arquive alguém da equipe ou mude de plano.`;

    const openInviteModal = async (role: Role, socio = false) => {
        if (atUserLimit) {
            await systemAlert(userLimitMessage('convidar mais pessoas'), { title: 'Limite de usuários' });
            return;
        }
        setSelectedRole(role);
        setInviteAsSocio(socio);
        setIsInviteModalOpen(true);
    };

    // A regra única de utils/roleHierarchy (espelha caller_can_manage_role do banco). V1-31 (Bloco 33): com a chave do
    // Titular, o Sócio-administrador também gerencia os outros Sócios-administradores e a si mesmo — convidar, trocar o
    // papel, arquivar, reativar, excluir convite e a ficha; o Titular continua fora do alcance de todos.
    const canManageRole = (targetRole: Role): boolean => !!currentUserRole && canManageRoleRule(currentUserRole, targetRole, hasKey);

    // Item 291.1b / Item 300: as descrições seguem as regras de hoje (fonte única utils/roleLabels.roleDescription) (Q-D.2/Q-D.3/Q-D.7 corrigida, Item 270) — antes o Coordenador
    // aparecia como "Criação de projetos", que ele não faz desde o Q-D.9
    // Item 4 (decisões do Pedro, 09/12/2026): o cartão "Sócios" no topo (o Titular e os Sócios, na cor do sistema); depois os
    // cartões da equipe — Administradores (sem a chave), Gerentes, Coordenadores, Colaboradores — em cinza, sem cor forte
    const CINZA = { cardBg: 'bg-white', badgeColor: 'bg-gray-100', borderColor: 'border-gray-200', textColor: 'text-gray-700' };
    const roleHierarchy = [
        { key: 'socios', role: 'admin', label: SOCIO_LABEL.plural, icon: Crown, description: SOCIOS_CARD_DESCRICAO, cardBg: 'bg-primary-50', badgeColor: 'bg-primary-900', borderColor: 'border-primary-900', textColor: 'text-white',
          members: () => visibleProfiles.filter(p => p.role === 'owner' || memberIsSocio(p)).sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : (a.full_name || '').localeCompare(b.full_name || '', 'pt-BR'))) },
        { key: 'admin', role: 'admin', label: roleLabels.plural('admin'), icon: Shield, description: roleDescription('admin'), ...CINZA, members: () => getProfilesByRole('admin').filter(p => !memberIsSocio(p)) },
        { key: 'manager', role: 'manager', label: roleLabels.plural('manager'), icon: Briefcase, description: roleDescription('manager'), ...CINZA, members: () => getProfilesByRole('manager') },
        { key: 'team', role: 'team', label: roleLabels.plural('team'), icon: UserCheck, description: roleDescription('team'), ...CINZA, members: () => getProfilesByRole('team') },
        { key: 'member', role: 'member', label: roleLabels.plural('member'), icon: User, description: roleDescription('member'), ...CINZA, members: () => getProfilesByRole('member') },
    ];

    const formatArchivedAt = (dateStr: string) => {
        try { return format(parseISO(dateStr), 'dd/MM/yyyy', { locale: ptBR }); }
        catch { return dateStr.split('T')[0]; }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="flex flex-col items-center gap-2">
                    <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-gray-500">Carregando equipe...</p>
                </div>
            </div>
        );
    }

    return (<>{systemDialog}
        {isRoleLabelsOpen && (
            <RoleLabelsModal
                current={roleLabels.overrides}
                busy={roleLabelsBusy}
                error={roleLabelsError}
                onSave={handleSaveRoleLabels}
                onClose={() => setIsRoleLabelsOpen(false)}
            />
        )}
        {conviteParaExcluir && (
            <ExcluirConviteModal
                convite={conviteParaExcluir}
                pessoas={profiles
                    .filter(p => p.is_active !== false && !p.archived_at)
                    .map(p => ({ id: p.id, nome: p.full_name || p.email, pendente: p.is_pending === true }))
                    .sort((a, b) => Number(a.pendente) - Number(b.pendente) || a.nome.localeCompare(b.nome, 'pt-BR'))}
                onClose={() => setConviteParaExcluir(null)}
                onExcluido={(id) => { setProfiles(prev => prev.filter(p => p.id !== id)); setConviteParaExcluir(null); }}
            />
        )}
        {isTransferOpen && (
            <TransferOwnershipModal
                candidates={transferCandidates}
                busy={transferBusy}
                error={transferError}
                onConfirm={handleTransferOwnership}
                onClose={() => setIsTransferOpen(false)}
            />
        )}
        <div className="p-3 md:p-6 space-y-3 md:space-y-6">
            {loadError && <LoadErrorBanner what={loadError} onRetry={async () => { await loadTeamMembers(true); }} />}
            {/* HEADER — Item 283.11: no celular o título em cima e os botões embaixo. Item 290: no celular, sem o subtítulo
                e com "Nomes dos papéis" e "Usuários: N de M" numa linha só (o "Transferir titularidade" foi para o cartão do Sócio Titular) */}
            <div className="flex flex-col gap-2 md:gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-2 md:gap-3">
                        <Users className="text-primary-600 w-7 h-7 md:w-8 md:h-8" size={32} />
                        {'Gest' + c(227) + 'o de Equipe'}
                    </h1>
                    <p className="hidden md:block text-gray-500 mt-1">{'Hierarquia, permiss' + c(245) + 'es e capacidade de trabalho.'}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 md:justify-start md:gap-3">
                    {/* Item 274.21: nomes dos papéis — owner/admin; aparece só quando o banco já tem o campo (Bloco 274-C) */}
                    {roleLabels.available && ['owner', 'admin'].includes(currentUserRole ?? '') && (
                        <button
                            type="button"
                            onClick={() => { setRoleLabelsError(null); setIsRoleLabelsOpen(true); }}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border border-gray-200 rounded-lg text-gray-700 hover:bg-gray-50"
                        >
                            <Tag size={14} /> Nomes dos papéis
                        </button>
                    )}
                    {/* Item 276.5: "Usuários: N de M" (ativos e convites pendentes; arquivados não contam) — vermelho no limite */}
                    <div className="text-sm text-gray-500" title="Contam as pessoas ativas e os convites pendentes; quem está arquivado não conta.">
                        Usuários: <span className={`font-bold ${atUserLimit ? 'text-red-600' : 'text-gray-900'}`}>{usersCount}{maxUsers !== null ? ` de ${maxUsers}` : ''}</span>
                        {maxUsers === null && <span className="text-gray-400"> (sem limite)</span>}
                    </div>
                </div>
            </div>

            {/* TABS — Item 288 (parte 2): no celular a barra passava da largura da tela (com a aba "Horas", Item 287, e o número
                de arquivados) e a PÁGINA rolava de lado. Agora: sem os ícones e com menos espaço abaixo de 640 px, e a barra rola
                dentro do próprio espaço se ainda faltar largura — nunca a página */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl w-fit max-w-full overflow-x-auto">
                <button
                    onClick={() => setActiveTab('active')}
                    className={`flex shrink-0 items-center gap-2 whitespace-nowrap px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'active' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    <Users size={15} className="hidden sm:block" />
                    Ativos
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${activeTab === 'active' ? 'bg-primary-100 text-primary-700' : 'bg-gray-200 text-gray-500'}`}>
                        {visibleProfiles.length}
                    </span>
                </button>
                <button
                    onClick={() => setActiveTab('archived')}
                    className={`flex shrink-0 items-center gap-2 whitespace-nowrap px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'archived' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    <Archive size={15} className="hidden sm:block" />
                    Arquivados
                    {visibleArchived.length > 0 && (
                        <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${activeTab === 'archived' ? 'bg-gray-100 text-gray-700' : 'bg-gray-200 text-gray-500'}`}>
                            {visibleArchived.length}
                        </span>
                    )}
                </button>
                {/* Item 287: horas do mês por tipo (projetos, Escritório, avulsas), por pessoa e do escritório */}
                <button
                    onClick={() => setActiveTab('hours')}
                    className={`flex shrink-0 items-center gap-2 whitespace-nowrap px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'hours' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    <PieChart size={15} className="hidden sm:block" />
                    <span className="hidden sm:inline">Horas por tipo</span>
                    <span className="sm:hidden">Horas</span>
                </button>
            </div>

            {/* Item 278.7: busca por nome ou e-mail — vale para os ativos e os arquivados. Item 290: no celular a busca e o
                "Copiar contatos" ficam na mesma linha (a busca ocupa o resto); no computador, como antes */}
            <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:flex-none sm:w-full sm:max-w-sm">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape') setMemberSearch(''); }}
                    placeholder="Buscar pessoa (nome ou e-mail)"
                    aria-label="Buscar pessoa por nome ou e-mail"
                    className="w-full pl-9 pr-8 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
                {memberSearch && (
                    <button type="button" onClick={() => setMemberSearch('')} title="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded">
                        <X size={14} />
                    </button>
                )}
            </div>
            {/* Item 280 (Fase 2): copia os contatos da lista que está na tela — os arquivados só com a aba Arquivados aberta.
                Item 281: com o telefone do perfil, os três modos (só e-mails, só telefones, e-mails e telefones) */}
            <CopyContactsButton
                className="shrink-0"
                rows={(activeTab === 'archived' ? visibleArchived : visibleProfiles).map(p => ({ name: p.full_name || p.email, email: p.email, phone: p.phone || undefined }))}
                onDone={(message, ok) => setCopyNotice({ type: ok ? 'success' : 'warning', message })}
            />
            </div>
            {copyNotice && <Notification type={copyNotice.type} message={copyNotice.message} onClose={() => setCopyNotice(null)} />}

            {/* ABA HORAS POR TIPO — Item 287 */}
            {activeTab === 'hours' && (
                <TeamHoursByType
                    people={[...profiles.map(p => ({ ...p, archived: false })), ...archivedProfiles.map(p => ({ ...p, archived: true }))]}
                    matches={(p) => !searchTerm || normalizeSearch(`${p.full_name || ''} ${p.email || ''}`).includes(searchTerm)}
                    searchActive={!!searchTerm}
                    showCost={planHas('time_cost_analysis')}
                    onOpenPerson={(personId, month) => {
                        const person = profiles.find(p => p.id === personId) ?? archivedProfiles.find(p => p.id === personId) ?? null;
                        if (!person) return;
                        setPerformanceMonth(month);
                        setPerformanceMember(person);
                    }}
                />
            )}

            {/* ABA ATIVOS */}
            {activeTab === 'active' && (
                <div className="space-y-4">
                    {/* Item 278.7: nenhum ativo com o termo — avisa e oferece os arquivados que batem */}
                    {searchTerm && visibleProfiles.length === 0 && (
                        <div className="text-center py-10 text-gray-500 bg-white rounded-xl border border-dashed border-gray-200 text-sm">
                            <p>Ninguém ativo com esse nome ou e-mail.</p>
                            {visibleArchived.length > 0 && (
                                <button type="button" onClick={() => setActiveTab('archived')} className="mt-2 font-semibold text-primary-700 hover:underline">
                                    Ver {visibleArchived.length === 1 ? '1 pessoa arquivada' : `${visibleArchived.length} pessoas arquivadas`}
                                </button>
                            )}
                        </div>
                    )}
                    {roleHierarchy.map((roleConfig) => {
                        const Icon = roleConfig.icon;
                        const roleMembers = roleConfig.members();
                        // Item 278.7: durante a busca, só os grupos com alguém que bate
                        if (searchTerm && roleMembers.length === 0) return null;
                        return (
                            <div key={roleConfig.key} className={`${roleConfig.cardBg} ${roleConfig.borderColor} border-2 rounded-xl p-4 md:p-6 shadow-sm hover:shadow-md transition-shadow`}>
                                {/* Item 283.11: no celular o botão "Adicionar …" vai para baixo do título (saía do cartão) */}
                                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between mb-4">
                                    <div className="flex items-start gap-4">
                                        <div className={`${roleConfig.badgeColor} ${roleConfig.textColor} p-3 rounded-lg`}>
                                            <Icon size={24} />
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-xl font-bold text-gray-900">{roleConfig.label}</h3>
                                                <span className={`${roleConfig.badgeColor} ${roleConfig.textColor} text-xs font-bold px-2 py-1 rounded-full`}>{roleMembers.length}</span>
                                            </div>
                                            <p className="text-sm text-gray-600 mt-1">{roleConfig.description}</p>
                                        </div>
                                    </div>
                                    {/* Item 290 / Item 4: no cartão Sócios, o Titular vê "Transferir titularidade" e "Adicionar sócio" (o
                                        convite já como Sócio); nos outros cartões, o "Adicionar …" para quem gerencia o papel */}
                                    {roleConfig.key === 'socios' ? (
                                        currentUserRole === 'owner' && (
                                            <div className="flex flex-wrap gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    className={`${roleConfig.badgeColor} ${roleConfig.textColor} px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-md`}
                                                    onClick={() => openInviteModal('admin' as Role, true)}
                                                >
                                                    <Plus size={16} /> Adicionar sócio
                                                </button>
                                                <button
                                                    type="button"
                                                    className="bg-white text-primary-900 border border-primary-900 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-100 transition-colors flex items-center justify-center gap-2"
                                                    onClick={() => { setTransferError(null); setIsTransferOpen(true); }}
                                                >
                                                    <Crown size={16} /> Transferir titularidade
                                                </button>
                                            </div>
                                        )
                                    ) : canManageRole(roleConfig.role as Role) && (
                                        <button
                                            className="bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center gap-2 shrink-0"
                                            onClick={() => openInviteModal(roleConfig.role as Role)}
                                        >
                                            <Plus size={16} /> Adicionar {roleLabels.label(roleConfig.role)}
                                        </button>
                                    )}
                                </div>

                                {roleMembers.length > 0 ? (
                                    <div className="space-y-2 mt-4">
                                        {roleMembers.map((member) => {
                                            const isPending = member.is_pending === true;
                                            const isSelf = user?.id === member.id;
                                            const hierarchyPermission = canManageRole(member.role as Role);
                                            // Hierarquia completa (Item 232): a engrenagem só aparece para quem o banco deixa editar —
                                            // owner (todos, inclusive si mesmo), admin (manager/team/member), manager (team/member).
                                            // Ninguém abaixo do owner edita a própria capacidade/valor-hora/aviso de saída.
                                            // V1-31 (Bloco 33): o admin com a chave do Titular também em outro admin e em si mesmo (a
                                            // mesma regra para a engrenagem, arquivar e excluir convite — hierarchyPermission já leva a chave).
                                            const canEditSettings = hierarchyPermission;
                                            const canArchive = hierarchyPermission && !isSelf && !isPending;
                                            // Item 4: no cartão Sócios, a etiqueta "Titular" ou "Sócio" (na cor do sistema); o interruptor da
                                            // chave e o selo "Com a chave do Titular" saíram — Sócio ou Administrador é a escolha de papel
                                            const etiquetaSocio = roleConfig.key === 'socios' ? (member.role === 'owner' ? 'Titular' : SOCIO_LABEL.singular) : null;
                                            // Valor/hora em 0 ou vazio: aviso discreto só para quem vê o valor/hora (quem abre a engrenagem, no
                                            // plano com a análise de horas); o cálculo não muda (V1-45, decisão do Pedro de 02/11/2026)
                                            const avisoValorHora = !isPending && canEditSettings && planHas('time_cost_analysis') && valorHoraNaoConfigurado((member as ProfileWithCapacity).valor_hora);

                                            return (
                                                <div key={member.id || member.email} className="bg-white rounded-lg p-4 sm:p-5 border border-gray-200 hover:border-gray-300 transition-all hover:shadow-sm">
                                                    {/* Item 288 (parte 2): no celular os botões vão para uma linha embaixo — ao lado, eles espremiam o nome
                                                        e o e-mail até sumirem ("A.", "an…") */}
                                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                                                        <div className="flex items-center gap-4 flex-1 min-w-0">
                                                            <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-base flex-shrink-0 ${roleConfig.badgeColor} ${roleConfig.textColor} overflow-hidden`}>
                                                                {member.avatar_url
                                                                    ? <img src={member.avatar_url} className="w-full h-full object-cover" alt="" />
                                                                    : (member.full_name?.charAt(0).toUpperCase() || member.email.charAt(0).toUpperCase())}
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <p className="font-semibold text-gray-900 truncate">{member.full_name || 'Sem nome'}</p>
                                                                    {!isPending && (
                                                                        <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded border border-gray-200" title="Capacidade de Trabalho">
                                                                            {formatHoursShort((member as ProfileWithCapacity).work_capacity || 40)}
                                                                        </span>
                                                                    )}
                                                                    {etiquetaSocio && (
                                                                        <span className="text-[10px] font-bold uppercase tracking-wide bg-primary-600 text-white px-2 py-0.5 rounded whitespace-nowrap" data-etiqueta-socio>
                                                                            {etiquetaSocio}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <p className="text-sm text-gray-500 truncate flex items-center gap-1" title={member.email}>
                                                                    <Mail size={12} /> <span className="truncate">{member.email}</span>
                                                                    <CopyValueButton value={member.email} what="e-mail" className="shrink-0" />
                                                                </p>
                                                                {/* Item 281: telefone do perfil (quando há), com o ícone de copiar */}
                                                                {member.phone && (
                                                                    <p className="text-sm text-gray-500 truncate flex items-center gap-1" title={formatPhoneBR(member.phone)}>
                                                                        <Phone size={12} /> <span className="truncate">{formatPhoneBR(member.phone)}</span>
                                                                        <CopyValueButton value={formatPhoneBR(member.phone)} what="telefone" className="shrink-0" />
                                                                    </p>
                                                                )}
                                                                {isPending && <p className="text-xs text-yellow-600 mt-0.5">⏳ Convite pendente</p>}
                                                                {avisoValorHora && (
                                                                    <p className="text-xs text-amber-700 mt-0.5" data-valor-hora-aviso title="O custo das horas desta pessoa sai R$ 0,00 até alguém definir o valor/hora (na engrenagem).">
                                                                        {VALOR_HORA_NAO_CONFIGURADO}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-2 sm:border-t-0 sm:pt-0 sm:pl-4 sm:border-l sm:border-gray-200">
                                                            {/* Revisão do 276: abre em todos os planos — dentro está o Histórico de Ponto (captura de horas,
                                                                todos os planos); a parte de análise é que fica de fora sem a função (na própria janela) */}
                                                            {/* Item 300 (R4-27): convite pendente não tem desempenho nem ponto (o banco recusaria) */}
                                                            {!isPending && (
                                                            <button
                                                                className="p-2 text-gray-400 hover:bg-primary-50 hover:text-primary-600 rounded-lg transition-colors"
                                                                title="Ver Desempenho e Horas"
                                                                onClick={() => setPerformanceMember(member)}
                                                            >
                                                                <BarChart2 size={20} />
                                                            </button>
                                                            )}
                                                            {canEditSettings && !isPending && (
                                                                <button
                                                                    className="p-2 text-gray-400 hover:bg-orange-50 hover:text-orange-600 rounded-lg transition-colors"
                                                                    title="Configurar Capacidade de Trabalho"
                                                                    onClick={() => handleOpenCapacityModal(member as ProfileWithCapacity)}
                                                                >
                                                                    <Settings size={20} />
                                                                </button>
                                                            )}
                                                            {canArchive && (
                                                                <button
                                                                    className="p-2 text-gray-400 hover:bg-amber-50 hover:text-amber-600 rounded-lg transition-colors"
                                                                    title="Arquivar Colaborador"
                                                                    onClick={() => handleArchiveClick(member)}
                                                                >
                                                                    <Archive size={20} />
                                                                </button>
                                                            )}
                                                            {isPending && hierarchyPermission && (
                                                                <button
                                                                    className="p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
                                                                    title="Excluir Convite Pendente"
                                                                    onClick={() => handleDeleteClick(member)}
                                                                >
                                                                    <Trash2 size={20} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="text-center py-8 text-gray-400 bg-white rounded-lg border-2 border-dashed border-gray-200">
                                        <Users size={32} className="mx-auto mb-2 opacity-50" />
                                        <p className="text-sm">Nenhum {roleLabels.label(roleConfig.role).toLowerCase()} cadastrado</p>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ABA ARQUIVADOS */}
            {activeTab === 'archived' && (
                <div className="space-y-3">
                    {visibleArchived.length === 0 ? (
                        <div className="text-center py-16 text-gray-400 bg-white rounded-xl border border-dashed border-gray-200">
                            <Archive size={40} className="mx-auto mb-3 opacity-30" />
                            <p className="text-sm font-medium">{searchTerm && archivedProfiles.length > 0 ? 'Ninguém arquivado com esse nome ou e-mail.' : TXT_NO_ARCHIVED}</p>
                        </div>
                    ) : (
                        visibleArchived.map((member) => (
                            <div key={member.id} className="bg-white rounded-lg p-5 border border-gray-200 flex items-center justify-between gap-6 opacity-80">
                                <div className="flex items-center gap-4 flex-1 min-w-0">
                                    <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center font-bold text-base flex-shrink-0 text-gray-400 overflow-hidden">
                                        {member.avatar_url
                                            ? <img src={member.avatar_url} className="w-full h-full object-cover" alt="" />
                                            : (member.full_name?.charAt(0).toUpperCase() || member.email.charAt(0).toUpperCase())}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-gray-600 truncate">{member.full_name || 'Sem nome'}</p>
                                        <p className="text-sm text-gray-400 truncate flex items-center gap-1" title={member.email}>
                                            <Mail size={12} /> <span className="truncate">{member.email}</span>
                                            <CopyValueButton value={member.email} what="e-mail" className="shrink-0" />
                                        </p>
                                        {member.phone && (
                                            <p className="text-sm text-gray-400 truncate flex items-center gap-1" title={formatPhoneBR(member.phone)}>
                                                <Phone size={12} /> <span className="truncate">{formatPhoneBR(member.phone)}</span>
                                                <CopyValueButton value={formatPhoneBR(member.phone)} what="telefone" className="shrink-0" />
                                            </p>
                                        )}
                                        {member.archived_at && (
                                            <p className="text-xs text-gray-400 mt-0.5">
                                                {TXT_ARCHIVED_AT}{formatArchivedAt(member.archived_at)}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                {/* Item 299 (D4): só quem pode arquivar esta pessoa a reativa (antes aparecia para todos e, fora da
                                    hierarquia, o banco não gravava e a tela dizia que deu certo) */}
                                {canManageRole(member.role as Role) && (
                                    <button
                                        onClick={() => handleReactivate(member)}
                                        className="flex items-center gap-2 px-4 py-2 bg-primary-50 text-primary-700 border border-primary-200 rounded-lg text-sm font-semibold hover:bg-primary-100 transition-colors whitespace-nowrap"
                                    >
                                        <RefreshCcw size={16} /> Reativar
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </div>
            )}

            {/* MODAIS */}
            <InviteMemberModal
                isOpen={isInviteModalOpen}
                onClose={() => setIsInviteModalOpen(false)}
                defaultRole={selectedRole}
                onInvite={handleInvite}
                socio={inviteAsSocio}
            />

            <MemberPerformanceView
                isOpen={!!performanceMember}
                onClose={() => { setPerformanceMember(null); setPerformanceMonth(null); }}
                member={performanceMember}
                initialMonth={performanceMonth}
                callerHasKey={hasKey}
                selfPodeCorrigirPonto={!!performanceMember && performanceMember.id === user?.id && meuPontoProprio}
            />

            {/* MODAL: CONFIGURAR CAPACIDADE */}
            {capacityModalMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-800">Definir Carga de Trabalho</h3>
                            <button onClick={() => setCapacityModalMember(null)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6">
                            <RoleChangeSection
                                memberName={capacityModalMember.full_name || capacityModalMember.email}
                                memberRole={capacityModalMember.role}
                                isSelf={user?.id === capacityModalMember.id}
                                currentUserRole={currentUserRole}
                                history={roleChange.history}
                                busy={roleChange.busy}
                                error={roleChange.error}
                                onChangeRole={roleChange.changeRole}
                                onClearError={roleChange.clearError}
                                callerHasKey={hasKey}
                                memberIsSocio={memberIsSocio(capacityModalMember)}
                            />
                            <p className="text-sm text-gray-600 mb-4">
                                Defina a jornada semanal de <strong>{capacityModalMember.full_name}</strong> em horas e minutos (ex.: 37h30). Ela alimenta o cálculo de ocupação, a estimativa automática das tarefas de dia todo e o Saldo da jornada.
                            </p>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Capacidade semanal</label>
                            <EstimateHoursInput
                                value={newCapacity}
                                onChange={setNewCapacity}
                                idPrefix="weekly-capacity"
                                className="flex items-center gap-2"
                                hoursInputClassName="w-24 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none font-bold text-lg text-gray-800 text-right"
                                minutesInputClassName="w-24 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none font-bold text-lg text-gray-800 text-right ml-2"
                                labelClassName="text-sm font-medium text-gray-500"
                            />
                            {/* Item 300 (R4-26): o que o zero quer dizer, igual no desempenho e na carga */}
                            <p className="text-[11px] text-gray-400 mt-1">0 = jornada não configurada: o desempenho mostra "Jornada não configurada" e a carga da equipe usa 40 h por semana.</p>
                            {/* Item 276.3: valor/hora é da análise de horas (Pro+) — fora do plano o campo some (o valor gravado fica) */}
                            <Protect feature="time_cost_analysis" upgradeHint={false}>
                            <label className="block text-xs font-bold text-gray-500 uppercase mt-4 mb-1">{'Valor por Hora (R$)'}</label>
                            {rateHistory.status === 'loading' ? (
                                <p className="text-sm text-gray-400 py-2">Lendo o histórico do valor/hora…</p>
                            ) : rateHistory.status === 'error' ? (
                                <p className="text-xs text-red-600 py-2">
                                    Não foi possível ler o histórico do valor/hora — o valor de hoje fica como está.{' '}
                                    <button type="button" onClick={() => loadRateHistory(capacityModalMember.id)} className="font-semibold underline">Tentar de novo</button>
                                </p>
                            ) : !rateHistory.available ? (
                                /* sem a tabela do Bloco 34 no banco: o campo único de hoje, e o Salvar manda valor_hora como antes.
                                   Item 304 (R6-4): o campo de valor do Financeiro (antes type="number": "1.234,56" virava 1,23 e a
                                   roda do mouse mudava o valor); o estado segue em texto "45.5" e o salvar não mudou */
                                <ValorInput
                                    value={newValorHora.trim() === '' || !Number.isFinite(Number(newValorHora)) ? undefined : Number(newValorHora)}
                                    onChange={(n) => setNewValorHora(n === undefined ? '' : String(n))}
                                    className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none font-bold text-lg text-gray-800"
                                />
                            ) : (
                                /* Bloco 34: o valor de hoje "desde dd/mm/aaaa", "Mudar o valor" e o histórico (corrigir, apagar) */
                                (() => {
                                    const vigente = periodoVigente(rateHistory.list);
                                    const valorHoje = capacityModalMember.valor_hora;
                                    const lista = [...rateHistory.list].sort((a, b) => storedDayISO(b.vale_a_partir_de).localeCompare(storedDayISO(a.vale_a_partir_de)));
                                    return (
                                        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2" data-valor-hora-historico>
                                            {(rateRef.desde || rateRef.primeiroLog) && (
                                                <p className="text-[11px] text-gray-500">
                                                    {[rateRef.desde ? `Na equipe desde ${formatStoredDay(rateRef.desde)}` : null,
                                                      rateRef.primeiroLog ? `primeiro registro de horas em ${formatStoredDay(rateRef.primeiroLog)}` : null].filter(Boolean).join(' · ')}
                                                </p>
                                            )}
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-sm text-gray-800 min-w-0">
                                                    {vigente ? (
                                                        <>Valor/hora: <strong>{formatBRL(Number(vigente.valor_hora))}</strong> <span className="text-gray-500">desde {formatStoredDay(vigente.vale_a_partir_de)}</span></>
                                                    ) : valorHoraNaoConfigurado(valorHoje) ? (
                                                        <span className="text-amber-700" data-valor-hora-aviso>{VALOR_HORA_NAO_CONFIGURADO}</span>
                                                    ) : (
                                                        <>Valor/hora: <strong>{formatBRL(Number(valorHoje))}</strong> <span className="text-gray-500">(sem período cadastrado)</span></>
                                                    )}
                                                </p>
                                                {!rateForm && (
                                                    <button
                                                        type="button"
                                                        onClick={openAddRate}
                                                        disabled={rateBusy}
                                                        className="shrink-0 px-3 py-1.5 text-xs font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
                                                    >
                                                        Mudar o valor
                                                    </button>
                                                )}
                                            </div>

                                            {rateForm && (() => {
                                                // ajuste de 10/11/2026: o primeiro valor não pergunta data; a mudança escolhe "a partir de quando" e mostra a consequência
                                                const primeiroValor = rateForm.mode === 'add' && rateHistory.list.length === 0;
                                                const hoje = localISODate();
                                                const inicioMes = `${hoje.slice(0, 7)}-01`;
                                                const diaEscolhido = rateForm.mode === 'add' && !primeiroValor
                                                    ? (rateFromMode === 'hoje' ? hoje : rateFromMode === 'mes' ? inicioMes : storedDayISO(rateFormDate))
                                                    : '';
                                                const diaAnterior = diaEscolhido ? localISODate(new Date(new Date(`${diaEscolhido}T12:00:00`).getTime() - 86400000)) : '';
                                                const valorAntes = diaAnterior ? valorHoraNaData(rateHistory.list, valorHoje, diaAnterior) : null;
                                                const noMeio = diaEscolhido ? rateHistory.list.filter(r => storedDayISO(r.vale_a_partir_de) > diaEscolhido) : [];
                                                return (
                                                <div className="rounded-lg border border-primary-100 bg-white p-3 space-y-2">
                                                    <p className="text-[11px] font-bold text-gray-500 uppercase">{rateForm.mode === 'add' ? (primeiroValor ? 'Primeiro valor' : 'Novo valor') : `Corrigir o período de ${formatStoredDay(rateForm.rate.vale_a_partir_de)}`}</p>
                                                    <div className={`grid grid-cols-1 gap-2 ${rateForm.mode === 'edit' ? 'sm:grid-cols-2' : ''}`}>
                                                        <div>
                                                            <label className="block text-[11px] font-medium text-gray-500 mb-1">Valor/hora (R$)</label>
                                                            <ValorInput
                                                                value={rateFormValor}
                                                                onChange={setRateFormValor}
                                                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold text-gray-800 focus:ring-2 focus:ring-primary-500 outline-none"
                                                            />
                                                        </div>
                                                        {rateForm.mode === 'edit' && (
                                                            <div>
                                                                <label className="block text-[11px] font-medium text-gray-500 mb-1">A partir de</label>
                                                                <input
                                                                    type="date"
                                                                    value={rateFormDate}
                                                                    max={hoje}
                                                                    onChange={(e) => setRateFormDate(e.target.value)}
                                                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-800 focus:ring-2 focus:ring-primary-500 outline-none"
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                    {primeiroValor && (
                                                        <p className="text-[11px] text-gray-600">Este valor vale para todas as horas desta pessoa, inclusive as já lançadas.</p>
                                                    )}
                                                    {rateForm.mode === 'add' && !primeiroValor && (
                                                        <div className="space-y-2">
                                                            <p className="text-[11px] font-medium text-gray-500">A partir de quando?</p>
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                {([['hoje', 'Hoje'], ['mes', 'Início deste mês'], ['outra', 'Outra data']] as const).map(([m, rotulo]) => (
                                                                    <button
                                                                        key={m}
                                                                        type="button"
                                                                        onClick={() => { setRateFromMode(m); if (m === 'outra' && !rateFormDate) setRateFormDate(hoje); }}
                                                                        disabled={rateBusy}
                                                                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${rateFromMode === m ? 'bg-primary-600 border-primary-600 text-white' : 'border-gray-300 text-gray-700 hover:bg-gray-50'} disabled:opacity-50`}
                                                                    >
                                                                        {rotulo}
                                                                    </button>
                                                                ))}
                                                                {rateFromMode === 'outra' && (
                                                                    <input
                                                                        type="date"
                                                                        value={rateFormDate}
                                                                        max={hoje}
                                                                        onChange={(e) => setRateFormDate(e.target.value)}
                                                                        className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-800 focus:ring-2 focus:ring-primary-500 outline-none"
                                                                    />
                                                                )}
                                                            </div>
                                                            {diaEscolhido && (
                                                                <p className="text-[11px] text-gray-600">
                                                                    As horas antes de <strong>{formatStoredDay(diaEscolhido)}</strong> continuam com {valorAntes === null ? 'o valor da época (ou sem valor/hora)' : <strong>{formatBRL(valorAntes)}</strong>}; a partir dessa data, {rateFormValor === undefined ? <strong>o valor novo</strong> : <strong>{formatBRL(rateFormValor)}</strong>}.
                                                                </p>
                                                            )}
                                                            {noMeio.length > 0 && (
                                                                <p className="text-[11px] text-amber-700">
                                                                    Atenção: {noMeio.length === 1 ? 'fica no meio o período' : 'ficam no meio os períodos'} de {noMeio.map(r => `${formatStoredDay(r.vale_a_partir_de)} (${formatBRL(Number(r.valor_hora))})`).join(', ')} — {noMeio.length === 1 ? 'ele continua valendo a partir da data dele' : 'eles continuam valendo a partir das datas deles'}. Para o valor novo valer dali em diante, corrija ou apague {noMeio.length === 1 ? 'esse período' : 'esses períodos'}.
                                                                </p>
                                                            )}
                                                        </div>
                                                    )}
                                                    {rateForm.mode === 'edit' && (
                                                        <p className="text-[11px] text-gray-400">Nunca depois de hoje. As horas lançadas a partir dessa data passam a usar este valor; as anteriores ficam com o valor da época.</p>
                                                    )}
                                                    <div className="flex justify-end gap-2">
                                                        <button type="button" onClick={() => setRateForm(null)} disabled={rateBusy} className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancelar</button>
                                                        <button type="button" onClick={handleSaveRate} disabled={rateBusy} className="px-3 py-1.5 text-xs font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">{rateBusy ? 'Gravando…' : 'Gravar'}</button>
                                                    </div>
                                                </div>
                                                );
                                            })()}

                                            {lista.length > 0 && (
                                                <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
                                                    {lista.map(r => (
                                                        <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
                                                            <span className="text-gray-700">
                                                                <span className="font-medium">{formatStoredDay(r.vale_a_partir_de)}</span> · {formatBRL(Number(r.valor_hora))}
                                                                {vigente && vigente.id === r.id && <span className="ml-1.5 text-[10px] font-bold uppercase text-primary-700">hoje</span>}
                                                            </span>
                                                            <span className="flex items-center gap-1 shrink-0">
                                                                <button type="button" title="Corrigir o valor ou a data" disabled={rateBusy} onClick={() => openEditRate(r)} className="p-1 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded disabled:opacity-50"><Pencil size={14} /></button>
                                                                <button type="button" title="Apagar este período" disabled={rateBusy} onClick={() => handleDeleteRate(r)} className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded disabled:opacity-50"><Trash2 size={14} /></button>
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                            <p className="text-[11px] text-gray-400">O custo de cada registro de horas usa o valor que valia no dia dele; antes do primeiro período vale o primeiro.</p>
                                        </div>
                                    );
                                })()
                            )}
                            </Protect>

                            <label className="block text-xs font-bold text-gray-500 uppercase mt-4 mb-1">Dias de Trabalho</label>
                            <div className="grid grid-cols-7 gap-1.5">
                                {DIAS_SEMANA.map(dia => {
                                    const isSelected = newDiasTrabalho.includes(dia.value);
                                    return (
                                        <button
                                            key={dia.value}
                                            type="button"
                                            onClick={() => setNewDiasTrabalho(prev =>
                                                prev.includes(dia.value)
                                                    ? prev.filter(d => d !== dia.value)
                                                    : [...prev, dia.value].sort((a, b) => a - b)
                                            )}
                                            className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                                                isSelected
                                                    ? 'bg-primary-600 text-white'
                                                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                                            }`}
                                        >
                                            {dia.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex gap-2 mt-2">
                                <button
                                    type="button"
                                    onClick={() => setNewDiasTrabalho([1, 2, 3, 4, 5])}
                                    className="flex-1 py-1.5 text-xs font-medium text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 transition-colors"
                                >
                                    Seg-Sex
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setNewDiasTrabalho([1, 2, 3, 4, 5, 6])}
                                    className="flex-1 py-1.5 text-xs font-medium text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 transition-colors"
                                >
                                    Seg-Sáb
                                </button>
                            </div>

                            {/* Item 281 (telas): contato — edita a própria pessoa, owner e admin; para o manager fica só leitura */}
                            <div className="mt-4 pt-4 border-t border-gray-100">
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Contato</label>
                                {/* Item 283.7: no celular telefone e data um embaixo do outro (a data do iPhone vazava na coluna estreita) */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-medium text-gray-500 mb-1">Telefone</label>
                                        <div className="relative">
                                            <Phone size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                            <input
                                                type="tel"
                                                inputMode="tel"
                                                value={newPhone}
                                                disabled={!canEditContactOf(capacityModalMember)}
                                                onChange={(e) => setNewPhone(maskPhoneBR(e.target.value))}
                                                placeholder="(31) 99999-9999"
                                                className="w-full pl-8 pr-2 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none disabled:bg-gray-50 disabled:text-gray-400"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-medium text-gray-500 mb-1">Data de nascimento</label>
                                        <div className="relative">
                                            <Cake size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                            <input
                                                type="date"
                                                value={newBirthDate}
                                                min="1900-01-01"
                                                max={localISODate()}
                                                disabled={!canEditContactOf(capacityModalMember)}
                                                onChange={(e) => setNewBirthDate(e.target.value)}
                                                className="w-full pl-8 pr-2 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none disabled:bg-gray-50 disabled:text-gray-400"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <p className="text-[11px] text-gray-400 mt-1">
                                    {canEditContactOf(capacityModalMember)
                                        ? 'O aniversário aparece no Dashboard de todos do escritório, só com o nome e o dia.'
                                        : `Só ${roleLabels.label('owner')} e ${roleLabels.label('admin')} alteram o telefone e a data de nascimento de outra pessoa.`}
                                </p>
                            </div>

                            {isManagementRole && (
                                <div className="mt-4 pt-4 border-t border-gray-100 space-y-2">
                                    <label className="flex items-center justify-between text-xs font-bold text-gray-500 uppercase">
                                        Aviso ao sair
                                        <input
                                            type="checkbox"
                                            checked={newExitWarningEnabled}
                                            onChange={(e) => setNewExitWarningEnabled(e.target.checked)}
                                            className="w-4 h-4"
                                        />
                                    </label>
                                    {newExitWarningEnabled && (
                                        <label className="flex items-center justify-between text-xs font-bold text-gray-500 uppercase">
                                            Intervalo entre avisos
                                            <select
                                                value={newExitWarningInterval}
                                                onChange={(e) => setNewExitWarningInterval(e.target.value)}
                                                className="px-2 py-1 border border-gray-300 rounded-lg text-sm font-medium normal-case text-gray-800"
                                            >
                                                <option value="15">15 min</option>
                                                <option value="30">30 min</option>
                                                <option value="60">60 min</option>
                                                <option value="120">120 min</option>
                                            </select>
                                        </label>
                                    )}
                                    <p className="text-[11px] text-gray-400 normal-case">Avisa quando o mouse sai pela parte de cima da janela com cronômetro ou dia iniciado.</p>
                                    {/* Item 6 (Bloco 55): "Pode corrigir o próprio ponto", ao lado do aviso ao sair */}
                                    {mostraInterruptorPonto(capacityModalMember) && (
                                        <div className="pt-2" data-ponto-proprio>
                                            <label className="flex items-center justify-between text-xs font-bold text-gray-500 uppercase">
                                                Pode corrigir o próprio ponto
                                                <input type="checkbox" checked={newPodeCorrigir} onChange={(e) => setNewPodeCorrigir(e.target.checked)} className="w-4 h-4" />
                                            </label>
                                            <p className="text-[11px] text-gray-400 normal-case">Adicionar, editar e apagar os próprios períodos, em qualquer dia, inclusive hoje. Cada correção fica registrada.</p>
                                        </div>
                                    )}
                                    {pontoProprioOk === true && user?.id !== capacityModalMember.id && corrigeSempre(capacityModalMember) && (
                                        <p className="pt-2 text-[11px] text-gray-400 normal-case" data-ponto-proprio-sempre>Corrige sempre o próprio ponto.</p>
                                    )}
                                </div>
                            )}

                            <div className="mt-6 flex gap-3">
                                <button
                                    onClick={() => setCapacityModalMember(null)}
                                    className="flex-1 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleSaveCapacity}
                                    disabled={isSavingCapacity}
                                    className="flex-1 py-2.5 bg-primary-600 text-white rounded-xl font-medium hover:bg-primary-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {isSavingCapacity ? 'Salvando...' : <><Save size={18} /> Salvar</>}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: ARQUIVAR */}
            {memberToArchive && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4 text-amber-600">
                                <Archive size={32} />
                            </div>
                            <h2 className="text-xl font-bold text-gray-900 mb-2">Arquivar Colaborador?</h2>
                            <p className="text-sm text-gray-700 font-semibold mb-3">
                                {memberToArchive.full_name || memberToArchive.email}
                            </p>
                            <p className="text-sm text-gray-500 mb-1">{TXT_ARCHIVE_BODY}</p>
                            <p className="text-xs text-gray-400 mb-3">{TXT_ARCHIVE_SUB}</p>
                            <p className={`text-sm mb-6 ${archiveOpenTasks?.id === memberToArchive.id && archiveOpenTasks.count > 0 ? 'text-amber-700 font-medium' : 'text-gray-500'}`}>{archiveTasksText(memberToArchive)}</p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setMemberToArchive(null)}
                                    disabled={isArchiving}
                                    className="flex-1 py-3 bg-white border border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={confirmArchive}
                                    disabled={isArchiving}
                                    className="flex-1 py-3 bg-amber-500 text-white rounded-xl font-semibold hover:bg-amber-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                >
                                    {isArchiving ? 'Arquivando...' : <><Archive size={18} /> Arquivar</>}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

        </div>
    </>);
};

export default TeamManagement;