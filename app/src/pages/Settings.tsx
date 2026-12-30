import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import React, { useState, useEffect, useRef } from 'react';
import { Building, Save, Upload, Loader, CreditCard, Palette, Check, Pipette, Crown, Lock, Users, Sparkles, Gauge } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { teamService } from '../services/teamService';
import { usePlan } from '../contexts/PlanContext.tsx';
import { daysUntil } from '../services/planService.ts';
import { Protect } from '../components/auth/Protect.tsx';
import UpgradeNotice from '../components/plans/UpgradeNotice.tsx';
import { sessionService } from '../services/sessionService.ts';
import { officeBrandService } from '../services/officeBrandService.ts';
import { acceptAttribute, checkUploadFile } from '../utils/fileAcceptance.ts';
import { useAuth } from '../contexts/AuthContext';
import Notification, { NotificationType } from '../components/ui/Notification';
import { useTheme } from '../contexts/ThemeContext';
import LogoCropperModal from '../components/ui/LogoCropperModal.tsx';
import { formatLimit } from '../config/plans.ts';
import { isValidCpfCnpj, maskCpfCnpj } from '../utils/documentMask.ts';
import SubscribeButton from '../components/plans/SubscribeButton.tsx';
import PlanUsageTab from '../components/plans/PlanUsageTab.tsx';
import { getPlanUsage, getStorageState, type PlanUsage, type StorageState } from '../services/usageService.ts';
import { formatBytes } from '../utils/formatBytes.ts';

// Cor padrão original do sistema
const SYSTEM_DEFAULT_COLOR = { name: 'Padrão do Sistema', value: '#2C8EA9' };

// --- PALETA ARQUITETÔNICA PREMIUM (16 opções cuidadosamente curadas) ---
const PRESET_COLORS = [
  { name: 'Azul Petróleo', value: '#005F6A' },
  { name: 'Marinho', value: '#1A2F4E' },
  { name: 'Royal Blue', value: '#3B82F6' },
  { name: 'Verde Sálvia', value: '#77815C' },
  { name: 'Esmeralda', value: '#10B981' },
  { name: 'Grafite', value: '#36454F' },
  { name: 'Slate Gray', value: '#64748B' },
  { name: 'Areia', value: '#C2B280' },
  { name: 'Nude', value: '#E3BC9A' },
  { name: 'Terracota', value: '#E2725B' },
  { name: 'Bordô', value: '#800000' },
  { name: 'Rose Gold', value: '#B76E79' },
  { name: 'Mostarda', value: '#E1AD01' },
  { name: 'Âmbar', value: '#F59E0B' },
  { name: 'Roxo Profundo', value: '#8B5CF6' },
];

type Tab = 'office' | 'subscription' | 'usage' | 'appearance';

// as abas que só o Sócio Titular vê
const OWNER_TABS: Tab[] = ['subscription', 'usage'];

const Settings: React.FC = () => {
  const { user } = useAuth();
  // Q-D.13: a página abre para owner e admin; a aba Assinatura é só do owner
  const isOwner = user?.role === 'owner';
  // Item 276.3: tema e logo do escritório são Premium — fora do plano, a aba Aparência e a logo ficam com cadeado
  // (cor e logo gravadas ficam guardadas e não são aplicadas — 276.4)
  const { has: planHas, info: planInfo, planLabel, isLoading: planLoading, catalog } = usePlan();
  const whiteLabelEnabled = planHas('white_label');
  const navigate = useNavigate();
  // Item 277: teste grátis com os dias que faltam, carência com a data e somente leitura com o motivo (nada é apagado)
  const subscriptionStatus = (): { text: string; className: string } => {
    if (!planInfo) return { text: '—', className: 'text-gray-500' };
    if (planInfo.permanent) return { text: 'Licença permanente', className: 'text-green-600' };
    const fmt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
    const until = planInfo.valid_until ? ` até ${fmt(planInfo.valid_until)}` : '';
    if (planInfo.status === 'active') return { text: `Ativa${until}`, className: 'text-green-600' };
    if (planInfo.status === 'trial') {
      const days = daysUntil(planInfo.trial_ends_at);
      if (days === null || !planInfo.trial_ends_at) return { text: 'Teste grátis', className: 'text-amber-600' };
      const left = days === 0 ? 'termina hoje' : days === 1 ? 'falta 1 dia' : `faltam ${days} dias`;
      return { text: `Teste grátis — ${left} (até ${fmt(planInfo.trial_ends_at)})`, className: 'text-amber-600' };
    }
    if (planInfo.status === 'past_due') {
      return { text: planInfo.grace_ends_at ? `Pagamento pendente — funciona normalmente até ${fmt(planInfo.grace_ends_at)}` : 'Pagamento pendente (carência)', className: 'text-amber-600' };
    }
    if (planInfo.source === 'trial' && planInfo.trial_ends_at) {
      return { text: `Somente leitura — o teste grátis terminou em ${fmt(planInfo.trial_ends_at)}`, className: 'text-red-600' };
    }
    return { text: 'Somente leitura (licença vencida)', className: 'text-red-600' };
  };

  // Consumindo o Contexto Global de Tema
  const { primaryColor, setPrimaryColor, setOfficeBrand } = useTheme();

  // Item 277: o aviso da licença leva direto à aba Assinatura (/settings?tab=subscription)
  const [searchParams] = useSearchParams();
  // Item 304 (R6-3): a aba Assinatura é só do Sócio Titular — pelo endereço (?tab=subscription), quem não pode vê-la
  // abre em Dados da Empresa (antes via a aba vazia); o efeito cobre o papel que muda com a página aberta
  const [activeTab, setActiveTab] = useState<Tab>(() => OWNER_TABS.find((tab) => isOwner && tab === searchParams.get('tab')) ?? 'office');
  useEffect(() => {
    if (OWNER_TABS.includes(activeTab) && !isOwner) setActiveTab('office');
  }, [activeTab, isOwner]);
  const [subscriptionUsers, setSubscriptionUsers] = useState<number | null>(null);
  // o espaço que vale de verdade (no teste grátis é o do teste, e não o do plano) e o que já foi usado dele
  const [storage, setStorage] = useState<StorageState | null>(null);
  const [planUsage, setPlanUsage] = useState<PlanUsage | null>(null);
  const [planUsageFailed, setPlanUsageFailed] = useState(false);
  const loadPlanUsage = async () => {
    const data = await getPlanUsage();
    setPlanUsage(data);
    setPlanUsageFailed(data === null);
  };
  useEffect(() => {
    if (!OWNER_TABS.includes(activeTab) || !isOwner) return;
    let cancelled = false;
    teamService.countOfficeUsers().then((res) => { if (!cancelled) setSubscriptionUsers(res.success ? (res.data ?? 0) : null); });
    getStorageState().then((data) => { if (!cancelled) setStorage(data); });
    if (activeTab === 'usage') void loadPlanUsage();
    return () => { cancelled = true; };
  }, [activeTab, isOwner, planInfo]);

  const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);

  // --- Estado para a Cor Personalizada ---
  const isCustomColor = !PRESET_COLORS.some(c => c.value.toLowerCase() === primaryColor.toLowerCase());
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customHex, setCustomHex] = useState(
    isCustomColor ? primaryColor : '#000000'
  );

  const [officeName, setOfficeName] = useState('');
  const [officeCnpj, setOfficeCnpj] = useState('');
  // o documento como veio do cadastro: um antigo, incompleto, não impede de salvar os outros campos
  const savedCnpjRef = useRef('');
  const cnpjInvalid = officeCnpj !== '' && officeCnpj !== savedCnpjRef.current && !isValidCpfCnpj(officeCnpj);
  const [showCnpjError, setShowCnpjError] = useState(false);
  const [officeAddress, setOfficeAddress] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  // Item 271.27 (#51): a logo nova só vai para o banco no "Salvar Dados" — avisa enquanto não salvar
  const [logoDirty, setLogoDirty] = useState(false);
  // Item 284 (acerto 3b): "Salvar Dados" só depois que os dados do escritório carregaram — antes, se a leitura falhava,
  // o formulário ficava vazio e salvar gravava nome, CNPJ, endereço e logo em branco por cima
  const [officeLoaded, setOfficeLoaded] = useState(false);
  const [, setUploadingLogo] = useState(false);
  // Item 286: o arquivo escolhido abre o ajuste (recorte retangular, PNG transparente) antes de ir para o armazenamento
  const [logoToCrop, setLogoToCrop] = useState<File | null>(null);
  // V1-41 (prevenção): a logo gravada no escritório e a enviada que ainda não foi salva — para apagar do armazenamento a que
  // deixa de ser usada (a antiga depois do "Salvar Dados"; a enviada, ao trocar de novo ou ao sair sem salvar)
  const savedLogoRef = useRef<string | null>(null);
  const pendingLogoRef = useRef<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = user?.id ?? null;
  useEffect(() => () => {
    const pending = pendingLogoRef.current;
    if (userIdRef.current && pending && pending !== savedLogoRef.current) void officeBrandService.removeLogoFile(userIdRef.current, pending);
  }, []);

  // Carrega dados da empresa ao entrar
  useEffect(() => {
    if (user) loadOfficeData();
  }, [user]);

  const loadOfficeData = async () => {
    try {
      if (!user) return;

      // O escritório da pessoa (Fonte da verdade: OFFICES)
      const officeRes = await officeBrandService.getMyOfficeDetails();
      if (!officeRes.success) throw new Error(officeRes.error); // Item 274.11
      const office = officeRes.data;
      setLoadError(null);

      if (office) {
        setOfficeName(office.name || '');
        savedCnpjRef.current = maskCpfCnpj(office.cnpj || '');
        setOfficeCnpj(savedCnpjRef.current);
        setOfficeAddress(office.address || '');
        setLogoUrl(office.logo_url || null);
        savedLogoRef.current = office.logo_url || null;
        setOfficeLoaded(true);
      }
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
      setLoadError('os dados do escritório'); // Item 274.11
    }
  };

  // Item 286: escolher o arquivo abre o ajuste; o envio acontece no "Usar recorte" (PNG) ou no "Usar sem cortar" (como veio).
  // Regra de arquivos (10/11/2026): a entrada é conferida pelo CONTEÚDO (perfil "logo": PNG, JPG, WebP e SVG) antes de abrir
  // o ajuste — sem limite de tamanho aqui, porque uma imagem grande ainda vira o recorte de 480×128; os 2 MB valem para o
  // "Usar sem cortar" (no ajuste) e no envio (o service)
  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // escolher o mesmo arquivo de novo também abre o ajuste
    if (!file) return;
    const check = await checkUploadFile(file, 'logo');
    if (!check.ok) {
      setNotification({ type: 'error', message: check.message });
      return;
    }
    setLogoToCrop(file);
  };

  const uploadLogo = async (body: Blob & { name?: string }) => {
    if (!user) return;
    setLogoToCrop(null);
    setUploadingLogo(true);
    const res = await officeBrandService.uploadLogo(user.id, body);
    setUploadingLogo(false);
    if (!res.success || !res.url) {
      setNotification({ type: 'error', message: res.rejected && res.error ? res.error : 'Erro no envio da logo. Use PNG, JPEG, SVG ou WEBP de até 2 MB.' });
      return;
    }
    // V1-41: a enviada antes, sem salvar, deixa de ser usada
    const previous = pendingLogoRef.current;
    if (previous && previous !== savedLogoRef.current) void officeBrandService.removeLogoFile(user.id, previous);
    pendingLogoRef.current = res.url;
    setLogoUrl(res.url);
    setLogoDirty(true);
    setNotification({ type: 'warning', message: 'Logo carregada, mas ainda não salva — clique em "Salvar Dados".' });
  };

  // --- ALTERAÇÃO DE TEMA (SALVA EM OFFICES) ---
  const handleThemeChange = async (color: string) => {
    // 1. Feedback visual imediato
    setPrimaryColor(color);
    setNotification({ type: 'success', message: 'Tema atualizado! Salvando...' });

    if (!user) return;

    try {
      // Busca o ID do escritório
      const officeId = await sessionService.getOfficeId(user.id);

      if (!officeId) {
        throw new Error('Usuário sem escritório vinculado.');
      }

      // Salva a cor na tabela OFFICES
      const { error } = await officeBrandService.updateOfficeRaw(officeId, { primary_color: color });

      if (error) throw error;
      setNotification({ type: 'success', message: 'Tema salvo para todos do escritório!' });

    } catch (err) {
      console.error(err);
      setNotification({ type: 'error', message: 'Erro ao salvar tema no banco.' });
    }
  };

  // --- SALVAR DADOS DA EMPRESA (SALVA EM OFFICES) ---
  const handleSave = async () => {
    if (!officeLoaded) return;
    if (cnpjInvalid) {
      setShowCnpjError(true);
      setNotification({ type: 'error', message: 'O CNPJ ou CPF não é válido. Confira os números.' });
      return;
    }
    setLoading(true);
    try {
      if (!user) return;

      // Busca o ID do escritório
      const officeId = await sessionService.getOfficeId(user.id);

      if (!officeId) {
        throw new Error('Usuário sem escritório vinculado.');
      }

      // Atualiza a tabela OFFICES
      const { error } = await officeBrandService.updateOfficeRaw(officeId, {
          name: officeName,
          cnpj: officeCnpj,
          address: officeAddress,
          logo_url: logoUrl,
          // primary_color: Atualizado separadamente no handleThemeChange
        });

      if (error) throw error;
      // V1-41: gravou — a logo antiga deixa de ser usada
      const oldLogo = savedLogoRef.current;
      savedLogoRef.current = logoUrl;
      pendingLogoRef.current = null;
      if (oldLogo && oldLogo !== logoUrl) void officeBrandService.removeLogoFile(user.id, oldLogo);
      savedCnpjRef.current = officeCnpj;
      setLogoDirty(false);
      setOfficeBrand({ logo: logoUrl, name: officeName }); // Item 272.1: o Header mostra a logo/nome novos na hora
      setNotification({ type: 'success', message: 'Dados da empresa salvos!' });
    } catch (error: any) {
      setNotification({ type: 'error', message: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`max-w-5xl mx-auto p-6 space-y-8 ${activeTab === 'usage' || activeTab === 'subscription' ? 'pb-6' : 'pb-24'}`}>
      {loadError && <LoadErrorBanner what={loadError} onRetry={loadOfficeData} />}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Configurações</h1>
          <p className="text-gray-500">Gerencie a identidade e preferências do sistema.</p>
        </div>

        {activeTab === 'office' && (
          <button onClick={handleSave} disabled={loading || !officeLoaded} title={officeLoaded ? undefined : 'Os dados do escritório ainda não carregaram'} className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium transition-colors shadow-sm disabled:opacity-50">
            {loading ? <Loader className="animate-spin" size={20} /> : <Save size={20} />}
            {loading ? 'Salvando...' : logoDirty ? 'Salvar Dados (logo alterada)' : 'Salvar Dados'}
          </button>
        )}
      </div>

      <div className="border-b border-gray-200">
        <nav className="-mb-px flex gap-8 overflow-x-auto">
          <button onClick={() => setActiveTab('office')} className={`pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap ${activeTab === 'office' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            <Building size={18} /> Dados da Empresa
          </button>
          <button onClick={() => setActiveTab('appearance')} className={`pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap ${activeTab === 'appearance' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            <Palette size={18} /> Aparência e Tema{!whiteLabelEnabled && <Lock size={14} className="text-gray-400" />}
          </button>
          {isOwner && (
            <button onClick={() => setActiveTab('subscription')} className={`pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap ${activeTab === 'subscription' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              <CreditCard size={18} /> Assinatura
            </button>
          )}
          {isOwner && (
            <button onClick={() => setActiveTab('usage')} className={`pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap ${activeTab === 'usage' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              <Gauge size={18} /> Consumo do plano
            </button>
          )}
        </nav>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[400px]">

        {/* --- ABA DADOS --- */}
        {activeTab === 'office' && (
          <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-col sm:flex-row gap-8 items-start">
              <div className="w-full sm:w-1/3">
                <label className="block text-sm font-medium text-gray-700 mb-2">Logo do Escritório</label>
                <p className="text-xs text-gray-500 mb-4">Aparece no topo do sistema e documentos.</p>
              </div>
              <div className="flex-1">
                <Protect feature="white_label" hintVariant="inline" hintLabel="Logo do escritório">
                <div className="relative w-64 h-24 bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center overflow-hidden hover:bg-gray-100 transition-colors group">
                  {logoUrl ? <img src={logoUrl} className="w-full h-full object-contain p-2" /> : <div className="text-gray-400 flex flex-col items-center"><Upload size={24} /><span className="text-xs mt-1">Carregar</span></div>}
                  <label className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer"><span className="text-sm font-medium">Alterar</span><input type="file" accept={acceptAttribute('logo')} className="hidden" onChange={handleLogoUpload} /></label>
                </div>
                {logoDirty && <p className="text-xs text-amber-600 mt-2">Logo alterada — ainda não salva. Clique em "Salvar Dados".</p>}
                {logoToCrop && (
                  <LogoCropperModal
                    file={logoToCrop}
                    onCancel={() => setLogoToCrop(null)}
                    onCropped={(blob) => uploadLogo(blob)}
                    onUseOriginal={() => uploadLogo(logoToCrop)}
                  />
                )}
                </Protect>
              </div>
            </div>
            <hr className="border-gray-100" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1">Nome Fantasia</label><input type="text" value={officeName} onChange={e => setOfficeName(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" /></div>
              <div>
                <label htmlFor="office-cnpj" className="block text-sm font-medium text-gray-700 mb-1">CNPJ ou CPF</label>
                <input id="office-cnpj" type="text" inputMode="numeric" value={officeCnpj} onChange={e => { setOfficeCnpj(maskCpfCnpj(e.target.value)); setShowCnpjError(false); }} onBlur={() => setShowCnpjError(cnpjInvalid)} aria-invalid={showCnpjError} aria-describedby={showCnpjError ? 'office-cnpj-error' : undefined} placeholder="00.000.000/0000-00" className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" />
                {showCnpjError && <p id="office-cnpj-error" role="alert" className="mt-1 text-sm text-red-700">Este CNPJ ou CPF não é válido. Confira os números.</p>}
              </div>
              <div className="col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1">Endereço</label><input type="text" value={officeAddress} onChange={e => setOfficeAddress(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" /></div>
            </div>
          </div>
        )}

        {/* --- ABA APARÊNCIA --- */}
        {/* O modo de cor (claro/escuro) NÃO fica aqui: é da pessoa e não depende do plano — está no menu do perfil, no cabeçalho (20/10/2026) */}
        {activeTab === 'appearance' && !whiteLabelEnabled && (
          <div className="p-8"><UpgradeNotice feature="white_label" variant="block" label="Aparência e Tema" /></div>
        )}
        {activeTab === 'appearance' && whiteLabelEnabled && (
          <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

            {/* ── SEÇÃO 1: TEMA PADRÃO DO SISTEMA ── */}
            <div>
              <h3 className="text-sm font-medium text-gray-900 mb-4">Tema Padrão</h3>
              <p className="text-sm text-gray-500 mb-5">A cor base do sistema Tramo. Selecione para restaurar o padrão oficial.</p>
              <div className="flex items-center gap-4">
                {(() => {
                  const isActive = primaryColor.toLowerCase() === SYSTEM_DEFAULT_COLOR.value.toLowerCase();
                  return (
                    <button
                      title={`${SYSTEM_DEFAULT_COLOR.name} — ${SYSTEM_DEFAULT_COLOR.value}`}
                      onClick={() => {
                        setShowCustomInput(false);
                        handleThemeChange(SYSTEM_DEFAULT_COLOR.value);
                      }}
                      className={`relative w-12 h-12 rounded-full shadow-md border-2 transition-all duration-200 hover:scale-110 focus:outline-none ${isActive
                          ? 'border-gray-800 ring-2 ring-offset-2 ring-gray-800 scale-110'
                          : 'border-white hover:border-gray-300'
                        }`}
                      style={{ backgroundColor: SYSTEM_DEFAULT_COLOR.value }}
                    >
                      {isActive && (
                        <span className="absolute inset-0 flex items-center justify-center">
                          <Check size={16} strokeWidth={3} className="text-white drop-shadow" />
                        </span>
                      )}
                    </button>
                  );
                })()}
                <div>
                  <p className="text-sm font-medium text-gray-700">Padrão do Sistema</p>
                  <p className="text-xs text-gray-400 font-mono mt-0.5">{SYSTEM_DEFAULT_COLOR.value}</p>
                </div>
              </div>
            </div>

            {/* ── DIVISOR ── */}
            <hr className="my-2 border-gray-200" />

            {/* ── SEÇÃO 2: PALETA PREMIUM & CORES DA MARCA ── */}
            <div className="bg-gray-50 p-6 rounded-xl border border-gray-100">

              {/* Cabeçalho Premium */}
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-sm font-medium text-gray-900">Paleta Premium & Personalizada</h3>
                <Crown size={16} className="text-amber-500" />
              </div>
              <p className="text-sm text-gray-500 mb-6">Escolha uma cor arquitetônica ou insira o HEX da identidade visual do seu escritório.</p>

              {/* Grade de cores premium */}
              <div className="flex flex-wrap gap-3 mb-4">
                {PRESET_COLORS.map((color) => {
                  const isActive = primaryColor.toLowerCase() === color.value.toLowerCase();
                  return (
                    <button
                      key={color.value}
                      title={`${color.name} — ${color.value}`}
                      onClick={() => {
                        setShowCustomInput(false);
                        handleThemeChange(color.value);
                      }}
                      className={`relative w-10 h-10 rounded-full shadow-sm border-2 transition-all duration-200 hover:scale-110 focus:outline-none ${isActive
                          ? 'border-gray-800 ring-2 ring-offset-2 ring-gray-800 scale-110'
                          : 'border-white hover:border-gray-300'
                        }`}
                      style={{ backgroundColor: color.value }}
                    >
                      {isActive && (
                        <span className="absolute inset-0 flex items-center justify-center">
                          <Check size={14} strokeWidth={3} className="text-white drop-shadow" />
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Botão: Cor Personalizada */}
                <button
                  title="Cor Personalizada"
                  onClick={() => setShowCustomInput(prev => !prev)}
                  className={`relative w-10 h-10 rounded-full border-2 transition-all duration-200 hover:scale-110 focus:outline-none overflow-hidden ${isCustomColor
                      ? 'border-gray-800 ring-2 ring-offset-2 ring-gray-800 scale-110'
                      : 'border-white hover:border-gray-300'
                    }`}
                  style={{
                    background: 'conic-gradient(from 0deg, #e2725b, #e1ad01, #77815c, #2c8ea9, #8b5cf6, #b76e79, #e2725b)',
                  }}
                >
                  {isCustomColor && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Check size={14} strokeWidth={3} className="text-white drop-shadow" />
                    </span>
                  )}
                  {!isCustomColor && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Pipette size={14} strokeWidth={2.5} className="text-white drop-shadow" />
                    </span>
                  )}
                </button>
              </div>

              {/* Painel: Input Cor Personalizada */}
              {showCustomInput && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 bg-white border border-gray-200 rounded-xl animate-in fade-in slide-in-from-top-1 duration-200 mt-2">
                  <div className="flex items-center gap-3">
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden border-2 border-gray-300 shadow-sm cursor-pointer hover:border-primary-400 transition-colors">
                      <input
                        type="color"
                        value={customHex}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setCustomHex(val);
                        }}
                        onBlur={(e) => {
                          const val = e.target.value.toUpperCase();
                          setCustomHex(val);
                          handleThemeChange(val);
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        title="Abrir seletor de cores do sistema"
                      />
                      <div className="w-full h-full" style={{ backgroundColor: customHex }} />
                      <div className="absolute bottom-0.5 right-0.5">
                        <Pipette size={10} className="text-white drop-shadow" />
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs text-gray-500 mb-1 font-medium">Código HEX</label>
                      <input
                        type="text"
                        value={customHex}
                        maxLength={7}
                        placeholder="#000000"
                        onChange={(e) => {
                          // Item 272.23: guarda como digitado (maiúsculas só no visual — CSS); a cor vai em maiúsculas
                          const val = e.target.value;
                          setCustomHex(val);
                          if (/^#[0-9A-F]{6}$/i.test(val)) {
                            handleThemeChange(val.toUpperCase());
                          }
                        }}
                        className="w-32 px-3 py-2 font-mono text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none uppercase bg-white tracking-wider"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-400">
                    <div className="w-4 h-4 rounded-full border border-gray-300" style={{ backgroundColor: customHex }} />
                    <span>Prévia da cor aplicada ao sistema</span>
                  </div>
                </div>
              )}
            </div>

            {/* ── PREVIEW VISUAL ── */}
            <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
              <h4 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                <Palette size={16} className="text-primary-600" />
                Preview da Paleta Gerada
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-3">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Principal (Primary)</span>
                  <div className="flex gap-2">
                    <div className="h-12 w-full rounded-lg bg-primary-500 shadow-sm flex items-center justify-center text-xs text-white font-mono">500</div>
                    <div className="h-12 w-full rounded-lg bg-primary-700 shadow-sm flex items-center justify-center text-xs text-white font-mono">700</div>
                  </div>
                  <button className="w-full px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors shadow-sm">
                    Botão Principal
                  </button>
                </div>
                <div className="space-y-3">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Apoio (Secondary)</span>
                  <div className="flex gap-2">
                    <div className="h-12 w-full rounded-lg bg-secondary-500 shadow-sm flex items-center justify-center text-xs text-white font-mono">500</div>
                    <div className="h-12 w-full rounded-lg bg-secondary-700 shadow-sm flex items-center justify-center text-xs text-white font-mono">700</div>
                  </div>
                  <button className="w-full px-4 py-2 bg-white text-secondary-700 border border-secondary-200 rounded-lg text-sm font-medium hover:bg-secondary-50 transition-colors shadow-sm">
                    Botão Secundário
                  </button>
                </div>
                <div className="space-y-3">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Detalhe (Accent)</span>
                  <div className="flex gap-2">
                    <div className="h-12 w-full rounded-lg bg-accent-500 shadow-sm flex items-center justify-center text-xs text-white font-mono">500</div>
                    <div className="h-12 w-full rounded-lg bg-accent-200 shadow-sm flex items-center justify-center text-xs text-accent-800 font-mono">200</div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-accent-50 rounded-lg border border-accent-100">
                    <div className="w-3 h-3 rounded-full bg-accent-500 animate-pulse"></div>
                    <span className="text-xs font-medium text-accent-700">Status Ativo</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* --- ABA ASSINATURA (Item 276.6, E-7a) --- */}
        {activeTab === 'subscription' && isOwner && (
          <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="bg-gradient-to-r from-gray-800 to-gray-900 rounded-xl p-8 text-white shadow-lg relative overflow-hidden">
              <div className="relative z-10">
                <p className="text-gray-400 text-sm font-medium mb-1">PLANO ATUAL</p>
                <h2 className="text-3xl font-bold mb-1 flex items-center gap-3">
                  <Crown size={28} className="text-amber-400" />
                  {planLoading ? '…' : `Tramo ${planLabel}`}
                </h2>
                {import.meta.env.DEV && planInfo?.source === 'test' && <p className="text-xs text-amber-300 mb-3">Modo de teste: este é o plano escolhido no seletor de teste, não a licença do escritório.</p>}
                {planInfo?.status === 'read_only' && <p className="text-xs text-red-200 mb-3">Somente leitura: você vê e exporta tudo; criar e editar voltam quando a assinatura for regularizada. Nenhum dado foi apagado.</p>}
                <div className="flex flex-wrap gap-8 text-sm opacity-90 mt-4">
                  <div><p className="text-gray-400">Situação</p><p className={`font-semibold ${subscriptionStatus().className.replace('text-green-600', 'text-green-400').replace('text-amber-600', 'text-amber-300').replace('text-red-600', 'text-red-300')}`}>{subscriptionStatus().text}</p></div>
                  <div>
                    <p className="text-gray-400">Usuários</p>
                    <p className="font-semibold flex items-center gap-1.5">
                      <Users size={14} />
                      {subscriptionUsers === null ? '—' : subscriptionUsers}
                      {planInfo ? (planInfo.limits.max_users === null ? ' (sem limite)' : ` de ${planInfo.limits.max_users}`) : ''}
                    </p>
                    <p className="text-[11px] text-gray-400">ativos e convites pendentes; arquivados não contam</p>
                  </div>
                  <div>
                    <p className="text-gray-400">Armazenamento</p>
                    <p className="font-semibold">
                      {storage === null
                        ? formatLimit('storage_gb', planInfo?.storage_gb)
                        : storage.limit_bytes === null
                          ? 'sem limite'
                          : `${formatBytes(storage.limit_bytes)}${planInfo?.status === 'trial' ? ' no teste grátis' : ''}`}
                    </p>
                    {storage !== null && (
                      <p className="text-[11px] text-gray-400">
                        {storage.limit_bytes === null
                          ? `${formatBytes(storage.used_bytes)} usados`
                          : `${formatBytes(Math.max(storage.limit_bytes - storage.used_bytes, 0))} disponíveis · ${formatBytes(storage.used_bytes)} usados`}
                      </p>
                    )}
                    {planInfo?.status === 'trial' && storage !== null && storage.limit_bytes !== null && (planInfo.storage_gb ?? 0) * 1024 ** 3 > storage.limit_bytes && (
                      <p className="text-[11px] text-gray-400">depois de assinar: {formatLimit('storage_gb', planInfo.storage_gb)}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-gray-200 p-4 rounded-lg">
              <div>
                <p className="text-sm font-semibold text-gray-900">Cobrança e plano</p>
                <p className="text-sm text-gray-500">Contrate, pague, consulte as cobranças e notas fiscais ou cancele.</p>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                <button type="button" onClick={() => navigate('/planos')} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">
                  <Sparkles size={14} /> Conhecer os planos
                </button>
                <SubscribeButton onDocumentSaved={(d) => { setOfficeCnpj(maskCpfCnpj(d)); savedCnpjRef.current = maskCpfCnpj(d); }} />
              </div>
            </div>
          </div>
        )}

        {/* --- ABA CONSUMO DO PLANO --- */}
        {activeTab === 'usage' && isOwner && (
          <>
            {planUsageFailed && <div className="px-6 pt-6"><LoadErrorBanner what="o consumo do plano" onRetry={loadPlanUsage} /></div>}
            <PlanUsageTab
              planLabel={planLoading ? '…' : planLabel}
              info={planInfo}
              has={planHas}
              catalog={catalog}
              users={subscriptionUsers}
              storage={storage}
              usage={planUsage}
              onSeePlans={() => navigate('/planos')}
            />
          </>
        )}
      </div>
      {notification && <Notification type={notification.type} message={notification.message} onClose={() => setNotification(null)} />}
    </div>
  );
};

export default Settings;