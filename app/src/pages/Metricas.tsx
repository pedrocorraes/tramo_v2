import React, { useState, useEffect, useMemo } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  TrendingUp,
  FolderOpen,
  CheckCircle2,
  Clock,
  BarChart2,
  Loader,
  AlertCircle,
  XCircle,
  HardHat,
  CalendarRange,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { projectService } from "../services/projectService";
import { proposalService } from "../services/proposalService.ts";
import { projectTemplateService } from "../services/projectTemplateService.ts";
import { isOpenProposalProject } from "../utils/proposalAccess.ts";
import { useCrmFunnel } from "../contexts/CrmFunnelContext";
import { themeChartPalette } from "../utils/priorityColors.ts";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import ChartTooltip from "../components/ui/ChartTooltip.tsx"; // Item 294 (A): a caixinha desta página, agora de todos os gráficos
import PieWithLegend from "../components/ui/PieWithLegend.tsx";

// ============================================================================
// TYPES
// ============================================================================

interface ChartDataPoint {
  name: string;
  value: number;
}

interface MonthlyDataPoint {
  month: string;
  projetos: number;
}

// Item 272.4: período dos cartões e gráficos que dependem de data — "Este mês / Este ano / Tudo" (começa em "Este ano")
type Period = "month" | "year" | "all";
const PERIOD_OPTIONS: { id: Period; label: string }[] = [
  { id: "month", label: "Este mês" },
  { id: "year", label: "Este ano" },
  { id: "all", label: "Tudo" },
];
const periodCaption = (period: Period, now: Date): string =>
  period === "month"
    ? `em ${format(now, "MMMM 'de' yyyy", { locale: ptBR })}`
    : period === "year"
      ? `em ${now.getFullYear()}`
      : "desde o início";
const inPeriod = (iso: string | null | undefined, period: Period, now: Date): boolean => {
  if (period === "all") return true;
  if (!iso) return false;
  const d = new Date(iso);
  if (isNaN(d.getTime()) || d.getFullYear() !== now.getFullYear()) return false;
  return period === "year" || d.getMonth() === now.getMonth();
};
// Item 272.4: data da perda. `projects.lost_at` ainda não existe (Bloco proposto no changelog, PENDENTE) — até lá, e
// para as perdidas antigas sem data, vale a data de criação da proposta
const lostDate = (p: any): string | null => p.lost_at || p.created_at || null;
// Item 272.15: a data oficial do projeto é a de início (start_date — Fechar Contrato ou "+ Novo Projeto"); sem ela, a
// de cadastro. Vale só para projetos (proposta aberta e perdida ficam fora do "iniciados").
const projectStartDate = (p: any): string | null => p.start_date || p.created_at || null;

// ============================================================================
// CONSTANTS
// ============================================================================

// Item 271.6 (#57 + BUG-13): as listas fixas de status saíram. Proposta aberta = regra única do Item 269
// (isOpenProposalProject: proposta sem closed_at, status Proposta ou etapa do funil do escritório); convertida =
// proposta com closed_at (Item 265); em andamento = 'Em Andamento'; acompanhamento = 'Em Obra' (Item 266).

/**
 * Generates a theme-coherent palette from a hex color.
 * Returns N variants by stepping opacity/lightness so donut slices
 * stay harmonious with the primary brand color.
 */
// Item 271.27: a paleta dos gráficos vem de uma função só — Item 278.2: themeChartPalette (nos temas claros escurece)

const MONTHS_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

// ============================================================================
// HELPER COMPONENTS
// ============================================================================

const EmptyChart: React.FC<{ message?: string }> = ({
  message = "Nenhum dado disponível ainda.",
}) => (
  <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-3 py-10">
    <BarChart2 size={40} className="opacity-30" />
    <p className="text-sm">{message}</p>
  </div>
);

const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  /** Item 272.4: o período do número ("em outubro de 2026", "em 2026", "desde o início") ou "agora" */
  caption: string;
  icon: React.ElementType;
  color: string;
  bgColor: string;
}> = ({ label, value, sub, caption, icon: Icon, color, bgColor }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-5 flex items-start gap-3 md:gap-4">
    <div
      className={`w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${bgColor}`}
    >
      <Icon size={22} className={color} />
    </div>
    {/* Item 283.3: min-w-0 — o texto nunca passa da borda do cartão (antes não encolhia abaixo da maior palavra) */}
    <div className="min-w-0">
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1 break-words">
        {label}
      </p>
      <p className="text-3xl font-bold text-gray-900 leading-none">{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
      <p className="text-[11px] font-semibold text-primary-600 mt-1">{caption}</p>
    </div>
  </div>
);

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const Metricas: React.FC = () => {
  const { user } = useAuth();
  // Item 271.6: etapas do funil do escritório (fonte única, Item 271.26) para a regra de proposta aberta
  const { stages } = useCrmFunnel();
  const { primaryColor } = useTheme();

  // ── Data state ──────────────────────────────────────────────────────────────
  const [projects, setProjects] = useState<any[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("year"); // Item 272.4

  // ── Load all data ────────────────────────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      setLoadingData(true);
      try {
        const projRes = await projectService.getProjectsByUser({
          includeLost: true,
        });
        if (!projRes.success || !projRes.data) {
          setDataError(projRes.error || "Erro ao carregar projetos.");
          return;
        }

        const rawProjects = projRes.data;

        // Item 271.6: a linha da proposta (closed_at) decide aberta × convertida; modelos pelo service (regra 4)
        // Item 271 rev: nomes por id (inclui modelos de sistema ocultos — getTemplates os esconderia e o projeto cairia em "Sem template")
        const templateIds = [...new Set(rawProjects.map((p: any) => p.template_id).filter(Boolean))] as string[];
        const [proposalRows, templateNameMap] = await Promise.all([
          proposalService.listByProjectIds(rawProjects.map((p: any) => p.id)),
          projectTemplateService.getTemplateNamesByIds(templateIds),
        ]);
        const proposalByProject = new Map(proposalRows.map((r) => [r.project_id, r]));

        // Attach resolved templateName and the proposal row to each project
        const enriched = rawProjects.map((p: any) => ({
          ...p,
          proposal: proposalByProject.get(p.id) ?? null,
          resolvedTemplateName:
            (p.template_id && templateNameMap.get(p.template_id)) || null,
        }));

        setProjects(enriched);
      } catch (e: any) {
        setDataError(e.message);
      } finally {
        setLoadingData(false);
      }
    };
    load();
  }, [user]);

  // ── KPI calculations ─────────────────────────────────────────────────────────
  // Item 272.15: projetos (não propostas abertas nem perdidas) — base do cartão "Projetos iniciados" e do gráfico
  const startedProjects = useMemo(
    () => projects.filter((p) => !p.lost && !isOpenProposalProject(p, p.proposal ?? null, stages)),
    [projects, stages],
  );

  const kpis = useMemo(() => {
    const now = new Date();

    // Item 272.15 (antes 272.4 "Criados"): projetos iniciados no período, pela data de início (reserva: cadastro)
    const initiatedThisMonth = startedProjects.filter((p) => inPeriod(projectStartDate(p), period, now)).length;

    // Item 271.6 (#57): cartões pelo ciclo do projeto (Item 266) e pela proposta (Item 265)
    const isOpen = (p: any) => isOpenProposalProject(p, p.proposal ?? null, stages);

    // Propostas abertas: sem contrato fechado, não perdidas, não arquivadas
    const proposals = projects.filter((p) => !p.lost && !p.archived && isOpen(p)).length;

    // Convertidas: proposta com contrato fechado (closed_at) no período, arquivada ou não — o número não cai com o Arquivo
    const converted = projects.filter(
      (p) => !!p.proposal?.closed_at && !p.lost && inPeriod(p.proposal.closed_at, period, now),
    ).length;

    // Em produção: 'Em Andamento' (não arquivado, não perdido, não proposta aberta)
    const inProgress = projects.filter(
      (p) => !p.archived && !p.lost && !isOpen(p) && p.status === "Em Andamento",
    ).length;

    // Acompanhamento: 'Em Obra' (rótulo "Acompanhamento", Item 266)
    const inFollowUp = projects.filter(
      (p) => !p.archived && !p.lost && p.status === "Em Obra",
    ).length;

    // Ciclos encerrados — perdido (Closed Lost) no período, pela data da perda (lost_at; reserva: criação)
    const lostProposals = projects.filter((p) => p.lost === true && inPeriod(lostDate(p), period, now)).length;

    // Fórmula CRM correta: apenas ciclos encerrados (do período) entram no divisor.
    // Propostas abertas são excluídas — ciclo ainda não terminou.
    const conversionDenominator = converted + lostProposals;
    const conversionRate =
      conversionDenominator > 0
        ? Math.round((converted / conversionDenominator) * 100)
        : 0;

    return {
      initiatedThisMonth,
      proposals,
      converted,
      inProgress,
      inFollowUp,
      conversionRate,
      lostCount: lostProposals,
      caption: periodCaption(period, now),
    };
  }, [projects, startedProjects, stages, period]);

  // ── Chart data calculations ──────────────────────────────────────────────────
  // Item 272.4: o gráfico de criados segue o período — "Este mês" por dia, "Este ano" pelos 12 meses do ano,
  // "Tudo" por mês desde a primeira proposta/projeto (no máximo os últimos 36 meses)
  const monthlyData = useMemo((): MonthlyDataPoint[] => {
    const now = new Date();
    const result: MonthlyDataPoint[] = [];
    // Item 272.15: projetos pela data de início (reserva: cadastro)
    const dates = startedProjects
      .map((p) => new Date(projectStartDate(p) || ''))
      .filter((d) => !isNaN(d.getTime()));

    if (period === "month") {
      const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      for (let day = 1; day <= days; day++) {
        const count = dates.filter(
          (d) => d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === day,
        ).length;
        result.push({ month: String(day).padStart(2, "0"), projetos: count });
      }
      return result;
    }

    let first: Date;
    if (period === "year") {
      first = new Date(now.getFullYear(), 0, 1);
    } else {
      // Item 298 (R5-32): "Tudo" mostra todos os meses desde o primeiro projeto — o gráfico conta o mesmo que o cartão
      // (antes parava em 36 meses e os anteriores sumiam do gráfico, mas não do cartão)
      const earliest = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : now;
      first = new Date(earliest.getFullYear(), earliest.getMonth(), 1);
    }
    const last = period === "year" ? new Date(now.getFullYear(), 11, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
    for (let d = new Date(first); d <= last; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const monthIdx = d.getMonth();
      const year = d.getFullYear();
      const count = dates.filter((pd) => pd.getMonth() === monthIdx && pd.getFullYear() === year).length;
      result.push({ month: `${MONTHS_PT[monthIdx]}/${String(year).slice(2)}`, projetos: count });
    }
    return result;
  }, [startedProjects, period]);

  // Item 271.6: os gráficos por categoria e por modelo não contam arquivados nem perdidos. Item 298 (R5-32): nem as
  // propostas abertas — são os projetos ativos (em andamento ou em acompanhamento)
  const activeProjects = useMemo(
    () => projects.filter((p) => !p.archived && !p.lost && !isOpenProposalProject(p, p.proposal ?? null, stages)),
    [projects, stages],
  );
  const byCategory = useMemo((): ChartDataPoint[] => {
    const map = new Map<string, number>();
    activeProjects.forEach((p) => {
      const name = p.categoria?.name || p.category?.name || "Sem categoria";
      map.set(name, (map.get(name) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [activeProjects]);

  const byTemplate = useMemo((): ChartDataPoint[] => {
    const map = new Map<string, number>();
    activeProjects.forEach((p) => {
      // resolvedTemplateName é populado pelo useEffect via join com project_templates
      // Fallback: 'Sem template' apenas para projetos sem template_id ou ID não encontrado
      const name = p.resolvedTemplateName || "Sem template";
      map.set(name, (map.get(name) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [activeProjects]);


  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div className="p-6 space-y-8 animate-in fade-in duration-300 mx-auto pb-16">
      {/* ── HEADER ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <TrendingUp className="text-primary-600" size={28} />
            Métricas Comerciais
          </h1>
          <p className="text-gray-500 mt-1 text-sm">
            Visão gerencial do portfólio de projetos.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* Item 272.4: seletor de período — vale para os cartões e gráficos que dependem de data */}
          <div className="inline-flex items-center gap-1 bg-gray-100 rounded-lg p-1" role="group" aria-label="Período">
            <CalendarRange size={14} className="text-gray-400 ml-1.5" />
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  period === opt.id ? "bg-white text-gray-900 shadow-sm border border-gray-200" : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {!loadingData && (
            // Item 298 (R5-32): ativos (sem propostas abertas, perdidos e arquivados) e, ao lado, o total cadastrado
            <span className="text-xs text-gray-400 bg-gray-100 px-3 py-1.5 rounded-full" title="Ativos: projetos em andamento ou em acompanhamento — sem propostas abertas ou recusadas e sem arquivados.">
              {activeProjects.length} projeto{activeProjects.length !== 1 ? "s" : ""} ativo{activeProjects.length !== 1 ? "s" : ""} · de {projects.length} cadastrado{projects.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      {/* ── Loading / Error states ── */}
      {loadingData && (
        <div className="flex items-center justify-center py-20 text-gray-400 gap-3">
          <Loader className="animate-spin" size={24} />
          <span className="text-sm">Carregando dados do portfólio...</span>
        </div>
      )}

      {dataError && !loadingData && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-5 text-red-700 text-sm">
          <AlertCircle size={20} />
          <span>{dataError}</span>
        </div>
      )}

      {!loadingData && !dataError && (
        <>
          {/* ── KPI CARDS ── */}
          {/* Item 283.3: uma coluna no celular; no computador três por linha — com seis (xl) cada cartão deixava ~43 px
              para o texto, os rótulos saíam do cartão e a página rolava de lado em 1280 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
            {/* Primary theme — genérico */}
            <KpiCard
              label="Projetos iniciados"
              value={kpis.initiatedThisMonth}
              sub="Pela data de início (ou de cadastro, se vazia)"
              caption={kpis.caption}
              icon={TrendingUp}
              color="text-primary-600"
              bgColor="bg-primary-50"
            />
            {/* Amber — semântico: atenção / pendência */}
            <KpiCard
              label="Propostas Abertas"
              value={kpis.proposals}
              sub="Sem contrato fechado"
              caption="agora"
              icon={Clock}
              color="text-primary-600"
              bgColor="bg-primary-50"
            />
            {/* Rose — semântico: perda / alerta crítico. R5 (ajustes do Ralph, 09/11/2026): "Recusadas" só no texto — a conta segue lost/lost_at */}
            <KpiCard
              label="Propostas Recusadas"
              value={kpis.lostCount}
              sub="Marcadas como recusadas"
              caption={kpis.caption}
              icon={XCircle}
              color="text-primary-600"
              bgColor="bg-primary-50"
            />
            {/* Primary theme — conversão positiva */}
            <KpiCard
              label="Convertidas"
              value={kpis.converted}
              sub={`Contrato fechado · taxa de conversão: ${kpis.conversionRate}%`}
              caption={kpis.caption}
              icon={CheckCircle2}
              color="text-primary-600"
              bgColor="bg-primary-50"
            />
            {/* Primary theme — produção ativa */}
            <KpiCard
              label="Em Andamento"
              value={kpis.inProgress}
              sub="Projetos em produção"
              caption="agora"
              icon={FolderOpen}
              color="text-primary-600"
              bgColor="bg-primary-50"
            />
            {/* Item 271.6: acompanhamento (Em Obra) separado da produção */}
            <KpiCard
              label="Acompanhamento"
              value={kpis.inFollowUp}
              sub="Projetos em obra / acompanhamento"
              caption="agora"
              icon={HardHat}
              color="text-primary-600"
              bgColor="bg-primary-50"
            />
          </div>

          {/* ── CHART 1: SAZONALIDADE — Full Width ── */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="mb-5">
              <h3 className="text-sm font-semibold text-gray-900">
                Projetos Iniciados por {period === "month" ? "Dia" : "Mês"}
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Pela data de início · {kpis.caption}
                {period === "all" && monthlyData.length >= 36 ? " (últimos 36 meses)" : ""}
              </p>
            </div>
            {startedProjects.length === 0 ? (
              <EmptyChart message="Nenhum projeto iniciado ainda." />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart
                  data={monthlyData}
                  margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="colorProjetos"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor={primaryColor}
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="95%"
                        stopColor={primaryColor}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: "#9CA3AF" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#9CA3AF" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="projetos"
                    name="Projetos"
                    stroke={primaryColor}
                    strokeWidth={2.5}
                    fill="url(#colorProjetos)"
                    dot={{ r: 3, fill: primaryColor, strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: primaryColor }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* ── CHARTS 2 + 3: PIE side by side ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Por Categoria */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="mb-5">
                <h3 className="text-sm font-semibold text-gray-900">
                  Portfólio por Categoria
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Distribuição dos projetos por tipologia · agora (sem arquivados e propostas recusadas).
                </p>
              </div>
              {byCategory.length === 0 ? (
                <EmptyChart message="Nenhuma categoria identificada." />
              ) : (
                // Item 298 (D8, R5-32): a pizza única do sistema — rótulo só nas fatias de 3 % ou mais, as menores em
                // "Outras", valor e % na legenda (a legenda inteira, antes parava em 8)
                <PieWithLegend
                  data={byCategory.map((d, i) => ({ ...d, cor: themeChartPalette(primaryColor, byCategory.length)[i] }))}
                  height={180}
                  outerRadius={80}
                  innerRadius={50}
                  labels={false}
                  formatValue={(v) => `${v} projeto${v === 1 ? '' : 's'}`}
                />
              )}
            </div>

            {/* Por Template */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="mb-5">
                <h3 className="text-sm font-semibold text-gray-900">
                  Portfólio por Template
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Distribuição dos projetos por fluxo de trabalho · agora (sem arquivados e propostas recusadas).
                </p>
              </div>
              {byTemplate.length === 0 ? (
                <EmptyChart message="Nenhum template identificado." />
              ) : (
                // Item 298 (D8, R5-32): a pizza única do sistema — rótulo só nas fatias de 3 % ou mais, as menores em
                // "Outras", valor e % na legenda (a legenda inteira, antes parava em 8)
                <PieWithLegend
                  data={byTemplate.map((d, i) => ({ ...d, cor: themeChartPalette(primaryColor, byTemplate.length)[i] }))}
                  height={180}
                  outerRadius={80}
                  innerRadius={50}
                  labels={false}
                  formatValue={(v) => `${v} projeto${v === 1 ? '' : 's'}`}
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Metricas;