import React, { useState, useEffect } from "react";
import { Link, Outlet, useMatch, useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useOfficePlan } from "../../contexts/PlanContext.tsx";
import { projectGuestService } from "../../services/projectGuestService.ts";
import {
  applyOfficeBrandColor,
  resetOfficeBrandColor,
} from "../../lib/brandTheme";
import { readBrandCache, writeBrandCache } from "../../lib/brandCache.ts";
import { ArrowLeft, LogOut } from "lucide-react";
import TramoLogo from "../ui/TramoLogo.tsx";
import BrandSplash from "../ui/BrandSplash.tsx";

// ============================================================================
// GuestLayout — A Cela de Vidro
// Minimal LIGHT shell for guest users: topbar only, no sidebar.
// Fetches office branding (logo, name, primary_color) using user.office_id.
// Injects the office's brand color into the CSS custom property palette so
// the entire guest UI reflects the architecture firm's visual identity.
// ============================================================================

const GuestLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const projectMatch = useMatch("/guest/project/:projectId");
  const projectId = projectMatch?.params.projectId;
  const guestListMatch = useMatch("/guest");
  const isProjectList = !!guestListMatch;

  // Item 271.11 (BUG-15): começa pelo cache da marca (sem piscar com o padrão); o convite do projeto confirma
  const [officeLogo, setOfficeLogo] = useState<string | null>(() => readBrandCache()?.logo ?? null);
  const [officeName, setOfficeName] = useState<string>(() => readBrandCache()?.name || "TRAMO");
  // Item 272.1: sem marca em cache, a tela neutra cobre o portal até a marca do escritório do projeto chegar
  const [brandLoading, setBrandLoading] = useState(false);
  // Item 276.4 (E6): a marca do escritório do projeto só se aplica com white_label no plano DESSE escritório
  // (o plano do portal é por escritório do projeto, não por sessão); sem a função, marca do Tramo
  const [guestOffice, setGuestOffice] = useState<{ office_id: string; logo: string | null; name: string; color: string | null } | null>(null);
  const officePlan = useOfficePlan(guestOffice?.office_id);

  useEffect(() => {
    let mounted = true;

    const fetchBranding = async () => {
      if (!user?.id || !projectId) return;
      if (!readBrandCache()) setBrandLoading(true);
      try {
        const result = await projectGuestService.getMyActiveGuestProject(
          user.id,
          projectId,
        );
        if (!mounted) return;
        if (!result.success || !result.data) {
          setBrandLoading(false);
          return;
        }

        // a aplicação da marca fica no efeito abaixo, que espera o plano do escritório do projeto
        const office = result.data;
        setGuestOffice({
          office_id: office.office_id,
          logo: office.office_logo_url || null,
          name: office.office_name || "TRAMO",
          color: office.primary_color || null,
        });
      } catch (err) {
        console.error("[GuestLayout] Failed to fetch office branding:", err);
        // Silently fall back to Tramo defaults
        if (mounted) setBrandLoading(false);
      }
    };

    void fetchBranding();

    return () => {
      mounted = false;
      resetOfficeBrandColor();
    };
  }, [projectId, user?.id]);

  // Item 276.4: aplica a marca (ou a do Tramo) assim que o plano do escritório do projeto é conhecido
  useEffect(() => {
    if (!guestOffice || officePlan.isLoading) return;
    const whiteLabel = officePlan.has("white_label");
    setOfficeLogo(whiteLabel ? guestOffice.logo : null);
    setOfficeName(guestOffice.name);
    let vars: Record<string, string> | null = null;
    if (whiteLabel && guestOffice.color) {
      vars = applyOfficeBrandColor(guestOffice.color);
    } else {
      resetOfficeBrandColor();
    }
    writeBrandCache({ vars: vars || {}, logo: whiteLabel ? guestOffice.logo : null, name: guestOffice.name });
    setBrandLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestOffice, officePlan.isLoading, officePlan.info]);

  // Item 272.11: o mesmo logout() da equipe — encerra a sessão e, com o usuário zerado, o ThemeContext limpa o cache da
  // marca (antes era um redirect direto, que pulava essa limpeza)
  const handleSignOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  if (brandLoading) return <BrandSplash />;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* ── Topbar ───────────────────────────────────────────────────── */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-white sticky top-0 z-50 shadow-sm">
        {/* Office branding — logo if available, icon + name fallback */}
        <div className="flex items-center gap-3">
          {isProjectList ? (
            <TramoLogo className="h-12 w-48 object-contain" />
          ) : officeLogo ? (
            <img
              src={officeLogo}
              alt={officeName}
              className="h-9 max-w-[140px] object-contain"
            />
          ) : (
            <>
              <TramoLogo
                iconOnly
                className="h-9 w-9 flex-shrink-0 object-contain"
              />
              <div>
                <p className="text-xs font-bold text-gray-800 leading-tight">
                  {officeName}
                </p>
                <p className="text-[10px] text-gray-400 uppercase tracking-widest font-semibold">
                  Portal da Obra
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {projectId && (
            <Link
              to="/guest"
              aria-label="Voltar para seus projetos"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-gray-600 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl transition-all"
            >
              <ArrowLeft size={15} />
              Projetos
            </Link>
          )}
          <button
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-800 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl transition-all"
          >
            <LogOut size={15} />
            Sair
          </button>
        </div>
      </header>

      {/* ── Content ──────────────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
};

export default GuestLayout;
