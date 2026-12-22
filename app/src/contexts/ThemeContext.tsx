import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { usePlan } from './PlanContext.tsx';
import { readBrandCache, writeBrandCache, clearBrandCache } from '../lib/brandCache.ts';
import { officeBrandService } from '../services/officeBrandService.ts';
import {
    generateTailwindPalette,
    rgbToString,
    hexToRgb,
    generateSecondaryBase,
    generateAccentBase
} from '../utils/colors';
import { buildPriorityPaletteFromHex, priorityCssVars, PriorityPalette } from '../utils/priorityColors.ts';
import { userPreferencesService } from '../services/userPreferencesService.ts';
import { AppearanceMode, applyAppearance, canChooseAppearance, isAlwaysLightPath, readStoredAppearance, writeStoredAppearance } from '../utils/appearance.ts';

// --- COR PADRÃO OFICIAL (TRAMO) ---
// Isso garante que a tela de login tenha a cor da sua marca
const DEFAULT_COLOR = '#2C8EA9';

// Item 271.11 / 271.28: chaves do navegador com o nome atual (@tramo:*); a antiga (@arkkio:*) é lida uma vez e apagada
const COLOR_KEY = '@tramo:primaryColor';
const THEME_NAME_KEY = '@tramo:themeName';
const readLegacyAndMigrate = (newKey: string, oldKey: string): string | null => {
    try {
        const current = localStorage.getItem(newKey);
        if (current) return current;
        const legacy = localStorage.getItem(oldKey);
        if (legacy) {
            localStorage.setItem(newKey, legacy);
            localStorage.removeItem(oldKey);
        }
        return legacy;
    } catch {
        return null;
    }
};

interface ThemeContextType {
    primaryColor: string;
    setPrimaryColor: (color: string) => void;
    themeName: string;
    setThemeName: (name: string) => void;
    /** Item 272.1: logo e nome do escritório — a mesma fonte para o Header e para a tela neutra */
    officeLogo: string | null;
    officeName: string;
    /** Item 272.1: a marca do escritório (cor, logo, nome) já está pronta? Falso entre o "Entrar" e a leitura do banco
     *  (sem cache); verdadeiro de cara no F5 com a marca em cache. O convidado do portal nasce pronto (marca por projeto). */
    brandReady: boolean;
    /** Item 272.1: Configurações avisa a logo/nome novos sem recarregar */
    setOfficeBrand: (brand: { logo?: string | null; name?: string | null }) => void;
    /** Item 278.2: as 4 cores das prioridades da cor do tema (as mesmas das variáveis --color-priority-*) */
    priorityPalette: PriorityPalette;
    /** Item 280 (Fase 4): modo de cor da pessoa — claro (padrão), escuro ou igual ao sistema */
    appearanceMode: AppearanceMode;
    setAppearanceMode: (mode: AppearanceMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, isLoading: authLoading } = useAuth();
    // Item 276.4 (E6): a cor e a logo do escritório só se aplicam com a função white_label no plano; fora dele ficam
    // guardadas no banco e o sistema usa a marca do Tramo (voltam no upgrade). Nunca decide com o plano carregando.
    const { has: planHas, isLoading: planLoading } = usePlan();
    const whiteLabel = planHas('white_label');

    // Inicia com o que está no cache ou com a cor oficial da marca
    const [primaryColor, setPrimaryColorState] = useState<string>(() => {
        return readLegacyAndMigrate(COLOR_KEY, '@arkkio:primaryColor') || DEFAULT_COLOR;
    });

    const [themeName, setThemeNameState] = useState<string>(() => {
        return readLegacyAndMigrate(THEME_NAME_KEY, '@arkkio:themeName') || 'Tramo';
    });

    // Item 272.1: logo e nome começam pelo cache da marca (F5 sem piscar); o banco confirma
    const [officeLogo, setOfficeLogo] = useState<string | null>(() => readBrandCache()?.logo ?? null);
    const [officeName, setOfficeName] = useState<string>(() => readBrandCache()?.name ?? '');
    const [brandReady, setBrandReady] = useState<boolean>(() => !!readBrandCache());

    const setOfficeBrand = (brand: { logo?: string | null; name?: string | null }) => {
        if (brand.logo !== undefined) setOfficeLogo(brand.logo || null);
        if (brand.name !== undefined) setOfficeName(brand.name || '');
        writeBrandCache({ ...(brand.logo !== undefined ? { logo: brand.logo || null } : {}), ...(brand.name !== undefined ? { name: brand.name || null } : {}) });
    };

    // Item 271.11 (BUG-15): devolve as variáveis aplicadas, para o cache que o index.html lê antes do React
    const applyThemeToDocument = (colorHex: string): Record<string, string> | null => {
        if (!colorHex || typeof colorHex !== 'string') return null;
        const root = document.documentElement;
        const primaryRgb = hexToRgb(colorHex);
        if (!primaryRgb) return null;

        const secondaryRgb = generateSecondaryBase(primaryRgb);
        const accentRgb = generateAccentBase(primaryRgb);

        const palettes = {
            primary: generateTailwindPalette(primaryRgb),
            secondary: generateTailwindPalette(secondaryRgb),
            accent: generateTailwindPalette(accentRgb),
        };

        const vars: Record<string, string> = {};
        Object.entries(palettes).forEach(([colorName, palette]) => {
            const paletteEntries = Object.entries(palette) as [string, { r: number; g: number; b: number }][];
            paletteEntries.forEach(([shade, value]) => {
                const name = `--color-${colorName}-${shade}`;
                const channels = rgbToString(value);
                root.style.setProperty(name, channels);
                vars[name] = channels;
            });
        });
        // Item 278.2: as 4 prioridades pela regra do brilho (a paleta acima não muda)
        Object.entries(priorityCssVars(buildPriorityPaletteFromHex(colorHex))).forEach(([name, channels]) => {
            root.style.setProperty(name, channels);
            vars[name] = channels;
        });
        return vars;
    };

    const setPrimaryColor = (color: string) => {
        setPrimaryColorState(color);
        try { localStorage.setItem(COLOR_KEY, color); } catch { /* sem localStorage */ }
        const vars = applyThemeToDocument(color);
        if (vars) writeBrandCache({ vars });
    };

    const setThemeName = (name: string) => {
        setThemeNameState(name);
        try { localStorage.setItem(THEME_NAME_KEY, name); } catch { /* sem localStorage */ }
    };

    // 1. Aplica o tema inicial (Cache ou Padrão) — o index.html já aplicou o cache antes do React; aqui só garante
    useEffect(() => {
        applyThemeToDocument(primaryColor || DEFAULT_COLOR);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // 2. Busca o tema do escritório no banco
    // Item 271.11 (BUG-15): a cor só volta ao padrão quando a pessoa SAI (tinha usuário e deixou de ter) — não
    // enquanto a sessão ainda está carregando (antes, o cache era zerado a cada abertura e a cor do escritório
    // só voltava depois de duas consultas)
    // Item 272.1: cor, logo e nome vêm numa leitura só (officeBrandService); brandReady só vira verdadeiro no fim —
    // até lá o App mostra a tela neutra, e o sistema aparece já com a marca certa (sem a troca visível)
    const hadUserRef = useRef(false);
    useEffect(() => {
        let cancelled = false;
        const fetchOfficeTheme = async () => {
            if (!user) {
                if (hadUserRef.current) {
                    hadUserRef.current = false;
                    setPrimaryColor(DEFAULT_COLOR);
                    clearBrandCache();
                    setOfficeLogo(null);
                    setOfficeName('');
                    setBrandReady(false);
                }
                return;
            }
            hadUserRef.current = true;
            // Convidado do portal: a marca é do projeto aberto, carregada pelo GuestLayout — aqui não há o que esperar
            if (user.is_guest) {
                setBrandReady(true);
                return;
            }
            if (planLoading) return; // a tela neutra espera também o plano (um instante — a fonte de hoje é fixa)

            try {
                const res = await officeBrandService.getMyOfficeBrand(user.id);
                if (cancelled) return;
                const office = res.data;
                if (office && whiteLabel) {
                    const color = office.primary_color || DEFAULT_COLOR;
                    if (color !== primaryColor) setPrimaryColor(color);
                    setOfficeLogo(office.logo_url || null);
                    setOfficeName(office.name || '');
                    writeBrandCache({ logo: office.logo_url || null, name: office.name || null });
                } else if (office) {
                    // Item 276.4: sem white_label — marca do Tramo (o nome do escritório continua; não é marca)
                    if (primaryColor !== DEFAULT_COLOR) setPrimaryColor(DEFAULT_COLOR);
                    setOfficeLogo(null);
                    setOfficeName(office.name || '');
                    writeBrandCache({ logo: null, name: office.name || null });
                }
            } catch (err) {
                console.error('Erro ao sincronizar tema:', err);
            } finally {
                // Com ou sem escritório (e mesmo com erro), a tela do sistema aparece — a tela neutra nunca prende ninguém
                if (!cancelled) setBrandReady(true);
            }
        };

        fetchOfficeTheme();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, planLoading, whiteLabel]);

    const priorityPalette = useMemo(() => buildPriorityPaletteFromHex(primaryColor || DEFAULT_COLOR), [primaryColor]);

    // Item 280 (Fase 4) — modo de cor: começa pela cópia do navegador (o index.html já aplicou antes do React), o banco
    // confirma no login (a preferência da pessoa vale em todos os aparelhos); "igual ao sistema" acompanha o aparelho.
    const [appearanceMode, setAppearanceModeState] = useState<AppearanceMode>(() => readStoredAppearance());
    // A rota entra na conta: /print e /guest ficam sempre claros, mesmo chegando por navegação (ex.: login → portal)
    const { pathname } = useLocation();
    // A-6: fora do desenvolvimento, ou para quem não é owner, vale sempre o claro (o seletor também fica escondido)
    const appearanceAllowed = canChooseAppearance(user?.role);
    // Enquanto o login carrega, mantém o que o index.html já aplicou (senão a tela piscaria clara antes de voltar ao escuro)
    useEffect(() => {
        if (authLoading && !isAlwaysLightPath(pathname)) return;
        applyAppearance(appearanceAllowed ? appearanceMode : 'light', pathname);
    }, [appearanceMode, pathname, appearanceAllowed, authLoading]);
    useEffect(() => {
        if (!appearanceAllowed || appearanceMode !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
        const mql = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = () => applyAppearance('system', pathname);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, [appearanceMode, pathname, appearanceAllowed]);
    useEffect(() => {
        if (!user || user.is_guest || !user.office_id || !canChooseAppearance(user.role)) return;
        let cancelled = false;
        userPreferencesService.getAppearancePreferences(user.id, user.office_id).then((res) => {
            if (cancelled || !res.success) return;
            // Sem escolha guardada no banco, é o Claro (o padrão) — não herda o modo de outra pessoa que usou este navegador
            const saved = res.data?.mode;
            const mode: AppearanceMode = saved === 'dark' || saved === 'system' ? saved : 'light';
            writeStoredAppearance(mode);
            setAppearanceModeState(mode);
        });
        return () => { cancelled = true; };
    }, [user]);
    const setAppearanceMode = (mode: AppearanceMode) => {
        setAppearanceModeState(mode);
        writeStoredAppearance(mode);
        if (user && !user.is_guest && user.office_id) {
            userPreferencesService.updateAppearancePreferences(user.id, user.office_id, { mode }).then((res) => {
                if (!res.success) console.error('❌ Não foi possível guardar o modo de cor:', res.error);
            });
        }
    };

    return (
        <ThemeContext.Provider value={{ primaryColor, setPrimaryColor, themeName, setThemeName, officeLogo, officeName, brandReady, setOfficeBrand, priorityPalette, appearanceMode, setAppearanceMode }}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) throw new Error('useTheme must be used within a ThemeProvider');
    return context;
};