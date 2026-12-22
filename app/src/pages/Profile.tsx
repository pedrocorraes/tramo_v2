import { localISODate } from '../utils/dateOnly.ts';
import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import React, { useState, useEffect, useMemo } from 'react';
import { User, Lock, Camera, Save, Bell, Mail, Loader, AlertCircle, BarChart2, Phone, Cake } from 'lucide-react';
import { teamService, ProfileRecord } from '../services/teamService.ts';
import { adminKeyService } from '../services/adminKeyService.ts';
import { pontoProprioService } from '../services/pontoProprioService.ts';
import { avatarService } from '../services/avatarService.ts';
import { acceptAttribute, checkUploadFile } from '../utils/fileAcceptance.ts';
import { accountService } from '../services/accountService.ts';
import { maskPhoneBR } from '../utils/phone.ts';
import { useAuth } from '../contexts/AuthContext';
import Notification, { NotificationType } from '../components/ui/Notification';
import ImageCropperModal from '../components/ui/ImageCropperModal';
import MemberPerformanceView from '../components/projects/modals/MemberPerformanceView'; // 1. Importação do Componente
import { useViewMemory } from '../hooks/useViewMemory.ts';

type Tab = 'personal' | 'notifications' | 'performance'; // 2. Nova tab

const Profile: React.FC = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useViewMemory<Tab>('perfil:aba', 'personal'); // Item 304: volta na mesma aba (Meu Desempenho)
    const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
    // Item 284 (acerto 3b): "Salvar Alterações" só depois que o perfil carregou — antes, com a leitura falhando, o
    // formulário ficava vazio e salvar (até para trocar só a senha) gravava nome, foto, telefone e nascimento em branco
    const [profileLoaded, setProfileLoaded] = useState(false);
    const [loading, setLoading] = useState(false);
    const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);

    // Estados do Formulário
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    // Item 281 (telas): telefone e data de nascimento da própria pessoa (qualquer papel)
    const [phone, setPhone] = useState('');
    const [birthDate, setBirthDate] = useState('');
    // Item 292 (a): o perfil inteiro, para o Meu Desempenho (escritório, jornada, dias de trabalho)
    const [profileRecord, setProfileRecord] = useState<ProfileRecord | null>(null);
    // V1-31 (Bloco 33): o Sócio-administrador com a chave do Titular corrige o próprio ponto no Meu Desempenho — a chave
    // dele é lida do banco (para o admin, a função devolve só a própria linha); sem a tabela, como hoje
    const [callerHasKey, setCallerHasKey] = useState(false);
    // Item 6 (Bloco 55): "Pode corrigir o próprio ponto" da própria pessoa (ligado por quem a configura; sem o Bloco 55, como hoje)
    const [podeCorrigirPonto, setPodeCorrigirPonto] = useState(false);
    // Item 291.6: trocar a senha pede a senha atual (conferida com o login antes de gravar qualquer coisa)
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    // Controle do Modal de Recorte
    const [selectedImageForCrop, setSelectedImageForCrop] = useState<string | null>(null);

    useEffect(() => {
        if (user) loadProfile();
    }, [user]);

    useEffect(() => {
        if (!user || user.role !== 'admin') { setCallerHasKey(false); return; }
        let cancelled = false;
        adminKeyService.listKeys(user.office_id ?? null).then((res) => {
            if (cancelled || !res.success) return; // leitura que falhou não troca nada
            setCallerHasKey(res.data.available && res.data.byAdminId[user.id] === true);
        });
        return () => { cancelled = true; };
    }, [user]);

    useEffect(() => {
        if (!user || user.is_guest) { setPodeCorrigirPonto(false); return; }
        let cancelled = false;
        pontoProprioService.listar([user.id]).then((res) => {
            if (cancelled || !res.success) return; // leitura que falhou não troca nada
            setPodeCorrigirPonto(res.data.available && res.data.byId[user.id] === true);
        });
        return () => { cancelled = true; };
    }, [user]);

    const loadProfile = async () => {
        try {
            // Revisão final do Item 280: a leitura passa pelo service (antes era consulta direta na página)
            const res = await teamService.getCurrentUserProfile();
            if (!res.success) throw new Error(res.error); // Item 274.11
            const data = res.data;
            setLoadError(null);

            if (data) {
                setFullName(data.full_name || '');
                setAvatarUrl(data.avatar_url || null);
                setPhone(data.phone ? maskPhoneBR(data.phone) : '');
                setBirthDate(data.data_nascimento || '');
                setProfileRecord(data);
                setEmail(user?.email || '');
                setProfileLoaded(true);
            }
        } catch (error) {
            console.error('Erro ao carregar perfil:', error);
            setLoadError('o perfil'); // Item 274.11
        }
    };

    // Regra de arquivos (10/11/2026): a entrada é conferida pelo CONTEÚDO (perfil "imagens": PNG, JPG, GIF e WebP) antes
    // de abrir o recorte — o recorte sai em JPEG; a recusa aparece no aviso da página, com a mensagem da regra
    const onSelectFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        const check = await checkUploadFile(file, 'imagens');
        if (!check.ok) {
            setNotification({ type: 'error', message: check.message });
            return;
        }
        const reader = new FileReader();
        reader.addEventListener('load', () =>
            setSelectedImageForCrop(reader.result as string)
        );
        reader.readAsDataURL(file);
    };

    const handleUploadCroppedImage = async (blob: Blob) => {
        try {
            if (!user) return;

            if (!blob || blob.size === 0) {
                setNotification({ type: 'error', message: 'Erro ao processar imagem. Tente novamente.' });
                return;
            }

            setSelectedImageForCrop(null);
            setLoading(true);
            setNotification({ type: 'warning', message: 'Atualizando foto de perfil...' });

            const arrayBuffer = await blob.arrayBuffer();
            const oldUrl = avatarUrl; // V1-41: a foto de agora, apagada do armazenamento depois que a nova for gravada

            const uploaded = await avatarService.upload(user.id, arrayBuffer);
            if (!uploaded.success) {
                // a recusa da regra de arquivos vem com a mensagem pronta; os outros erros caem no aviso genérico abaixo
                if (uploaded.rejected) { setNotification({ type: 'error', message: uploaded.error }); return; }
                throw new Error(uploaded.error);
            }
            const publicUrl = uploaded.url;

            const { error: dbError } = await teamService.updateProfileRaw(user.id, {
                    avatar_url: publicUrl,
                    updated_at: new Date()
                });

            if (dbError) throw dbError;

            await avatarService.removeOld(user.id, oldUrl, publicUrl);
            setAvatarUrl(publicUrl);
            setNotification({ type: 'success', message: 'Foto atualizada com sucesso!' });
            setTimeout(() => window.location.reload(), 1500);

        } catch (error: any) {
            console.error('Falha no upload:', error);
            setNotification({ type: 'error', message: 'Não foi possível atualizar a foto. Tente novamente.' });
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!profileLoaded) return;
        setLoading(true);
        // Item 291.6: só troca a senha quem digitou alguma coisa em Segurança
        const wantsPasswordChange = !!(currentPassword || newPassword || confirmPassword);
        let passwordChanged = false;

        try {
            if (!user) return;

            // Item 291.6: a senha vem ANTES de gravar o perfil — com a senha atual errada, nada é salvo. Na API conferir a
            // senha atual e trocar são uma chamada só (PUT /me/password), que devolve uma sessão nova (as outras caem)
            if (wantsPasswordChange) {
                if (!currentPassword) throw new Error('Digite a senha atual para trocar a senha.');
                if (newPassword.length < 8) throw new Error('A senha nova precisa ter pelo menos 8 caracteres.');
                if (newPassword !== confirmPassword) throw new Error('As senhas não coincidem.');
                if (newPassword === currentPassword) throw new Error('A nova senha precisa ser diferente da atual.');
                const changed = await accountService.changePassword(currentPassword, newPassword);
                if (!changed.success) throw new Error(changed.error || 'Não foi possível trocar a senha.');
                passwordChanged = true;
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
            }

            const { error: profileError } = await teamService.updateProfileRaw(user.id, {
                    full_name: fullName,
                    avatar_url: avatarUrl,
                    // Item 281: em branco vira nulo (o banco também valida o formato e a data)
                    phone: phone.trim() || null,
                    data_nascimento: birthDate || null,
                    updated_at: new Date()
                });

            if (profileError) throw profileError;

            if (email !== user.email) {
                setNotification({ type: 'warning', message: 'Verifique seu e-mail para confirmar a alteração.' });
            }

            setNotification({ type: 'success', message: passwordChanged ? 'Perfil salvo e senha alterada.' : 'Perfil salvo com sucesso!' });
            setTimeout(() => window.location.reload(), passwordChanged ? 1500 : 1000);

        } catch (error: any) {
            setNotification({ type: 'error', message: error.message || 'Erro ao salvar alterações.' });
            // Item 291.6: com erro, a senha atual sai do campo (é digitada de novo); a nova e a confirmação ficam
            setCurrentPassword('');
        } finally {
            setLoading(false);
        }
    };

    // Item 292 (a): o Meu Desempenho recebe o perfil lido do banco, como a Equipe passa — antes ia só id, nome, papel e foto,
    // e o ajuste do próprio ponto do Sócio Titular parava em "Esta pessoa não está vinculada a um escritório" (sem office_id);
    // a capacidade e o Saldo também ficavam sem a jornada e os dias de trabalho
    const currentMemberProfile = useMemo<ProfileRecord | null>(
        () => (profileRecord ? { ...profileRecord, full_name: fullName, avatar_url: avatarUrl } : null),
        [profileRecord, fullName, avatarUrl]
    );

    return (
        <div className="max-w-3xl mx-auto p-6 space-y-8 pb-24">
            {loadError && <LoadErrorBanner what={loadError} onRetry={loadProfile} />}

            {selectedImageForCrop && (
                <ImageCropperModal
                    imageSrc={selectedImageForCrop}
                    onCancel={() => setSelectedImageForCrop(null)}
                    onCropComplete={handleUploadCroppedImage}
                />
            )}

            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Meu Perfil</h1>
                    <p className="text-gray-500">Gerencie suas informações pessoais.</p>
                </div>
                {/* O botão salvar só aparece na aba pessoal ou notificações */}
                {activeTab !== 'performance' && (
                    <button
                        onClick={() => handleSave()}
                        disabled={loading || !profileLoaded}
                        title={profileLoaded ? undefined : 'O perfil ainda não carregou'}
                        className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium transition-colors shadow-sm disabled:opacity-50"
                    >
                        {loading ? <Loader className="animate-spin" size={20} /> : <Save size={20} />}
                        {loading ? 'Salvando...' : 'Salvar Alterações'}
                    </button>
                )}
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="border-b border-gray-200 px-6">
                    <nav className="-mb-px flex gap-6 overflow-x-auto">
                        <button onClick={() => setActiveTab('personal')} className={`py-4 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap ${activeTab === 'personal' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                            <User size={18} /> Dados Pessoais
                        </button>
                        <button onClick={() => setActiveTab('performance')} className={`py-4 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap ${activeTab === 'performance' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                            <BarChart2 size={18} /> Meu Desempenho
                        </button>
                        <button onClick={() => setActiveTab('notifications')} className={`py-4 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap ${activeTab === 'notifications' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                            <Bell size={18} /> Notificações
                        </button>
                    </nav>
                </div>

                <div className="p-8">
                    {activeTab === 'personal' && (
                        <form onSubmit={handleSave} className="space-y-8 animate-fadeIn">
                            <div className="flex items-center gap-6">
                                <div className="relative group">
                                    <div className="w-24 h-24 rounded-full bg-gray-100 border-2 border-white shadow-md overflow-hidden flex items-center justify-center">
                                        {avatarUrl ? (
                                            <img src={avatarUrl} className="w-full h-full object-cover" alt="Avatar" />
                                        ) : (
                                            <User size={40} className="text-gray-400" />
                                        )}
                                    </div>
                                    <label className="absolute bottom-0 right-0 p-1.5 bg-primary-600 rounded-full text-white cursor-pointer hover:bg-primary-700 shadow-sm transition-transform hover:scale-110">
                                        <Camera size={14} />
                                        <input type="file" accept={acceptAttribute('imagens')} className="hidden" onChange={onSelectFile} />
                                    </label>
                                </div>
                                <div>
                                    <h3 className="font-medium text-gray-900">Sua Foto</h3>
                                    <p className="text-sm text-gray-500">Clique na câmera para alterar e ajustar o recorte.</p>
                                </div>
                            </div>

                            <hr className="border-gray-100" />

                            <div className="grid gap-6">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Nome Completo</label>
                                    <input
                                        type="text"
                                        value={fullName}
                                        onChange={e => setFullName(e.target.value)}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">E-mail de Acesso</label>
                                    <div className="relative">
                                        <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                        <input
                                            type="email"
                                            value={email}
                                            onChange={e => setEmail(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                                        />
                                    </div>
                                    <p className="text-xs text-amber-600 mt-1 flex items-center gap-1">
                                        <AlertCircle size={12} />
                                        Ao alterar, você precisará confirmar no e-mail antigo e no novo.
                                    </p>
                                </div>
                                {/* Item 281 (telas): telefone e data de nascimento — da própria pessoa, qualquer papel. O telefone aparece
                                    na Equipe (manager+) e no "Copiar contatos"; o aniversário, no cartão do Dashboard (só nome e dia) */}
                                <div className="grid sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Telefone</label>
                                        <div className="relative">
                                            <Phone size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                            <input
                                                type="tel"
                                                inputMode="tel"
                                                value={phone}
                                                onChange={e => setPhone(maskPhoneBR(e.target.value))}
                                                placeholder="(31) 99999-9999"
                                                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                                            />
                                        </div>
                                        <p className="text-xs text-gray-400 mt-1">Aparece na Equipe e no "Copiar contatos".</p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Data de nascimento</label>
                                        <div className="relative">
                                            <Cake size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                            <input
                                                type="date"
                                                value={birthDate}
                                                min="1900-01-01"
                                                max={localISODate()}
                                                onChange={e => setBirthDate(e.target.value)}
                                                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                                            />
                                        </div>
                                        <p className="text-xs text-gray-400 mt-1">O escritório vê só o dia do aniversário no Dashboard, sem a idade.</p>
                                    </div>
                                </div>
                            </div>

                            <hr className="border-gray-100" />

                            <div className="bg-gray-50 p-6 rounded-xl border border-gray-100 space-y-4">
                                <h3 className="font-medium text-gray-900 flex items-center gap-2"><Lock size={18} /> Segurança</h3>
                                {/* Item 291.6: para trocar a senha, a senha atual (conferida com o login) */}
                                <div className="md:w-1/2 md:pr-2">
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Senha atual</label>
                                    <input
                                        type="password"
                                        autoComplete="current-password"
                                        value={currentPassword}
                                        onChange={e => setCurrentPassword(e.target.value)}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none bg-white"
                                        placeholder="••••••••"
                                    />
                                    <p className="text-xs text-gray-400 mt-1">Só para trocar a senha. Esqueceu a atual? Saia do Tramo e use “Esqueceu a senha?” na tela de entrar.</p>
                                </div>
                                <div className="grid md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-500 mb-1">Nova Senha</label>
                                        <input
                                            type="password"
                                            autoComplete="new-password"
                                            value={newPassword}
                                            onChange={e => setNewPassword(e.target.value)}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none bg-white"
                                            placeholder="••••••••"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-500 mb-1">Confirmar Senha</label>
                                        <input
                                            type="password"
                                            autoComplete="new-password"
                                            value={confirmPassword}
                                            onChange={e => setConfirmPassword(e.target.value)}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none bg-white"
                                            placeholder="••••••••"
                                        />
                                    </div>
                                </div>
                            </div>
                        </form>
                    )}

                    {/* NOVA ABA DE DESEMPENHO */}
                    {activeTab === 'performance' && currentMemberProfile && (
                        <div className="animate-fadeIn -m-4">
                            {/* Passamos isModal={false} para ajustar o layout se necessário no componente, 
                                mas como ele é um modal originalmente, vamos apenas renderizá-lo inline. 
                                Precisamos garantir que ele renderize o conteúdo sem o overlay do modal.
                                
                                OBS: O MemberPerformanceView foi criado como um Modal. 
                                Se ele tiver lógica interna de "fixed inset-0", precisaremos ajustar lá.
                                Mas como solução rápida, vamos renderizá-lo aqui.
                            */}

                            {/* TRUQUE: O componente MemberPerformanceView é um Modal. 
                                Vamos usá-lo, mas ele vai abrir "por cima" da tela. 
                                O ideal seria refatorar para separar a View do Modal, mas para manter simples:
                                Vamos abrir ele como modal mesmo quando clicar na aba, ou melhor:
                                Vamos renderizar ele aqui dentro. 
                                SE ele tiver backdrop fixo, vai cobrir tudo.
                                
                                Solução melhor: O MemberPerformanceView aceita "onClose".
                                Vamos adaptar a chamada. Se você quiser que ele fique "embutido" na página,
                                teríamos que editar o MemberPerformanceView.tsx para aceitar uma prop "inline".
                                
                                Por enquanto, vou renderizá-lo como um componente normal, assumindo que ele 
                                tem um container "fixed" que precisamos sobrescrever ou que ele renderiza dentro do pai.
                                
                                Se o MemberPerformanceView tiver "fixed inset-0", ele vai cobrir a tela.
                                Vamos verificar. Se for o caso, a melhor UX para agora é: 
                                Clicar na aba abre o modal de performance (como um botão faria).
                                Mas como é uma aba, o usuário espera ver ali.
                                
                                Vou assumir que queremos ver EMBUTIDO.
                                Vou encapsular num container relative para tentar conter o absolute, 
                                mas se for fixed, não adianta.
                                
                                Vamos manter simples: Se o usuário clicar na aba "Meu Desempenho", 
                                renderizamos o componente. Se ele for um modal full-screen, ok.
                            */}
                            <MemberPerformanceView
                                isOpen={true}
                                onClose={() => setActiveTab('personal')} // Ao fechar, volta para dados pessoais
                                member={currentMemberProfile}
                                callerHasKey={callerHasKey}
                                selfPodeCorrigirPonto={podeCorrigirPonto}
                            />
                        </div>
                    )}

                    {activeTab === 'notifications' && (
                        // Item 287 (ajuste E, 26/10/2026): o Tramo ainda não envia alerta por e-mail nem no navegador — as
                        // opções ficam visíveis como "Em breve", desligadas e sem gravar nada (antes pareciam valer, e a de
                        // e-mail vinha marcada). O envio é da versão 2 (tramo_v1_atualizado_banco.md, V2-07).
                        <div className="space-y-4 animate-fadeIn">
                            <div className="flex items-center gap-2">
                                <h3 className="font-medium text-gray-900">Preferências de Alerta</h3>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600">Em breve</span>
                            </div>
                            <p className="text-sm text-gray-500">
                                O Tramo ainda não envia alertas por e-mail nem no navegador. Por enquanto, os avisos aparecem no sino, no alto da tela.
                            </p>
                            {[
                                { title: 'E-mail', hint: 'Receber atualizações por e-mail.' },
                                { title: 'Notificações no navegador', hint: 'Receber alertas no navegador.' },
                            ].map((opt) => (
                                <div key={opt.title} aria-disabled="true" className="flex items-center justify-between p-4 border border-gray-200 rounded-lg opacity-60 cursor-not-allowed">
                                    <div className="flex items-center gap-3">
                                        <div className="w-5 h-5 rounded border border-gray-300" />
                                        <div>
                                            <p className="font-medium text-gray-900">{opt.title}</p>
                                            <p className="text-xs text-gray-500">{opt.hint}</p>
                                        </div>
                                    </div>
                                    <span className="ml-3 shrink-0 whitespace-nowrap text-xs text-gray-400">Em breve</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {notification && <Notification type={notification.type} message={notification.message} onClose={() => setNotification(null)} />}
        </div>
    );
};

export default Profile;