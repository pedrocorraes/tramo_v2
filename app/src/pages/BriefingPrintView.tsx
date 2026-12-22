import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { FileText, Loader2, Printer } from "lucide-react";
import { applyOfficeBrandColor } from "../lib/brandTheme";
import { usePlan } from "../contexts/PlanContext.tsx";
import { useAuth } from "../contexts/AuthContext.tsx";
import { isManagerPlusRole } from "../utils/projectAccess.ts";
import { briefingService, BriefingRecord } from "../services/briefingService";
import {
  BRIEFING_READ_SECTIONS,
  renderBriefingSectionContent,
} from "../components/briefing/view/BriefingSectionContent.tsx";
import { projectPhaseLabel } from "../utils/projectPhase.ts";
import TramoLogo from "../components/ui/TramoLogo.tsx";
import { emulatePrintMedia } from "../utils/printEmulation.ts";
import { measurePageCount, fillPageClones, waitForImages, nextFrames } from "../utils/printPagination.ts";
import { activeProjectMembers, formatProjectMember } from "../utils/projectMembers.ts";

/** Cor padrão do Tramo quando o escritório não tem cor própria (a janela de impressão não tem ThemeProvider). */
const DEFAULT_BRAND = "#2C8EA9";

// Item 272.17: o que muda entre tela e papel fica aqui, fora da emulação (o resto vale igual nos dois — index.css)
const BRIEFING_PRINT_MEDIA_CSS = `
@media print {
  .print-toolbar { display: none !important; }
  .print-wrapper { padding: 0 !important; margin: 0 !important; max-width: none !important; background: #fff !important; }
  .bp-doc { gap: 0 !important; padding: 0 !important; }
  .bp-sheet { outline: 0 !important; margin: 0 auto !important; }
}
@media screen {
  .print-wrapper { max-width: none !important; background: #f3f4f6 !important; }
  .bp-doc { gap: 8mm; padding: 4mm 0 12mm; }
  .bp-sheet { outline: 1px solid #d1d5db; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08); }
}
`;

interface OfficeBrand {
  name: string | null;
  logo_url: string | null;
  primary_color: string | null;
}

const formatDate = (value?: string | Date | null) => {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
};

const formatEndereco = (e: any): string => {
  if (!e || typeof e !== "object") return "";
  const parts: string[] = [];
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  if (rua) parts.push(rua + (e.complemento ? ` - ${e.complemento}` : ""));
  if (e.bairro) parts.push(e.bairro);
  const cidade = [e.cidade, e.estado].filter(Boolean).join("/");
  if (cidade) parts.push(cidade);
  if (e.cep) parts.push(`CEP ${e.cep}`);
  return parts.join(" · ");
};

/** Par rótulo/valor da capa; não imprime quando vazio (regra de supressão). */
const CoverField: React.FC<{ label: string; value?: React.ReactNode; wide?: boolean }> = ({ label, value, wide }) => {
  if (value === null || value === undefined || value === "" || value === "-") return null;
  return (
    <div className={`print-cover-field ${wide ? "print-cover-field-wide" : ""}`}>
      <span className="print-cover-label">{label}</span>
      <span className="print-cover-value">{value}</span>
    </div>
  );
};

const BriefingPrintView: React.FC = () => {
  const [briefingIdFromUrl, setBriefingIdFromUrl] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string>();
  const [clientName, setClientName] = useState<string>();
  const [briefing, setBriefing] = useState<BriefingRecord | null>(null);
  const [projectData, setProjectData] = useState<any>(null);
  const [clientData, setClientData] = useState<any>(null);
  const [office, setOffice] = useState<OfficeBrand | null>(null);
  // Item 276.4 (E6, decisão 5 de 10/10): a logo e a cor do escritório na impressão só com white_label no plano
  const { has: planHas } = usePlan();
  const brandEnabled = planHas("white_label");
  // Bloco 36 (V1-05 parte 2): a data de nascimento completa dos integrantes só para a gestão; os outros imprimem DD/MM
  const { user } = useAuth();
  const fullBirthDates = !user?.is_guest && isManagerPlusRole(user?.role);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const printedOnce = useRef(false);
  // Item 272.17: as páginas são folhas montadas aqui (cabeçalho, corpo e rodapé com "Página X de Y")
  const [pageCount, setPageCount] = useState(0);
  const [paginated, setPaginated] = useState(false);
  const firstFlowRef = useRef<HTMLDivElement>(null);
  const pageBodiesRef = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const initializeSession = async () => {
      const params = new URLSearchParams(window.location.search);
      const id = params.get("briefingId");
      const project = params.get("projectName");
      const client = params.get("clientName");

      // A aba nova ja le a sessao guardada (refresh token no localStorage); token na URL nao e aceito

      if (id) {
        setBriefingIdFromUrl(id);
        setProjectName(project || undefined);
        setClientName(client || undefined);
      } else {
        setError("ID do briefing não encontrado");
        setIsLoading(false);
      }
    };
    initializeSession();
  }, []);

  useEffect(() => {
    if (briefingIdFromUrl) loadBriefing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [briefingIdFromUrl]);

  // A janela de impressão não passa pelo ThemeProvider: aplica a cor do escritório (ou a do Tramo)
  useEffect(() => {
    applyOfficeBrandColor((brandEnabled && office?.primary_color) || DEFAULT_BRAND);
  }, [office?.primary_color, brandEnabled]);

  // Item 272.17: com o documento pronto, a tela passa a usar as regras do papel (WYSIWYG) — o que se mede aqui é o
  // que sai na impressão. Desfeito ao sair da tela.
  const documentReady = !!briefing && !isLoading && !error;
  useLayoutEffect(() => {
    if (!documentReady) return;
    return emulatePrintMedia();
  }, [documentReady]);

  // Item 272.17: mede quantas páginas o conteúdo ocupou (depois das fontes e das imagens)
  useEffect(() => {
    if (!documentReady) return;
    let cancelled = false;
    const run = async () => {
      try {
        await (document as any).fonts?.ready;
      } catch {
        /* sem a API de fontes: mede assim mesmo */
      }
      if (firstFlowRef.current) await waitForImages(firstFlowRef.current);
      await nextFrames(2);
      if (cancelled || !firstFlowRef.current) return;
      setPageCount(measurePageCount(firstFlowRef.current));
    };
    void run();
    return () => { cancelled = true; };
  }, [documentReady]);

  // Item 272.17: folhas 2…N recebem cópias do conteúdo, cada uma deslocada até a sua página
  useLayoutEffect(() => {
    if (!pageCount || !firstFlowRef.current) return;
    fillPageClones(firstFlowRef.current, pageBodiesRef.current.slice(1, pageCount));
    setPaginated(true);
  }, [pageCount]);

  // Abre a impressão uma vez, depois de paginar e das imagens; a janela fica aberta para "Salvar PDF" de novo
  useEffect(() => {
    if (!paginated || printedOnce.current) return;
    printedOnce.current = true;
    const timer = setTimeout(() => {
      void waitForImages(document).then(() => window.print());
    }, 300);
    return () => clearTimeout(timer);
  }, [paginated]);

  const loadBriefing = async () => {
    if (!briefingIdFromUrl) return;
    setIsLoading(true);
    setError(null);
    // Item 271.25 (sobra 5): tudo pelo service (regra 4) — briefing, projeto, cliente e marca numa chamada
    const result = await briefingService.getPrintContext(briefingIdFromUrl);
    if (result.success && result.data) {
      setBriefing(result.data.briefing);
      document.title = `Briefing - ${result.data.briefing.template_name || "Projeto"}`;
      if (result.data.project) setProjectData(result.data.project);
      if (result.data.client) setClientData(result.data.client);
      if (result.data.office) setOffice(result.data.office as OfficeBrand);
    } else {
      setError(result.error || "Erro ao carregar briefing");
    }
    setIsLoading(false);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-center">
          <Loader2 className="mx-auto mb-4 h-12 w-12 animate-spin text-gray-400" />
          <p className="text-gray-600">Preparando o documento…</p>
        </div>
      </div>
    );
  }

  if (error || !briefing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
            <FileText className="h-8 w-8 text-red-600" />
          </div>
          <h3 className="mb-2 text-lg font-medium text-gray-900">Erro ao carregar briefing</h3>
          <p className="mb-6 text-gray-600">{error}</p>
        </div>
      </div>
    );
  }

  const nomeProjeto = projectData?.nome_project || projectData?.title || projectName || "Projeto";
  const integrantes = activeProjectMembers(projectData);
  const nomeCliente = clientData?.nome || clientName || "";
  const nomeEscritorio = office?.name || "";
  const emissao = formatDate(new Date());
  const atualizado = formatDate(briefing.updated_at);

  const logo = brandEnabled && office?.logo_url ? (
    <img src={office.logo_url} alt={nomeEscritorio || "Escritório"} className="print-logo-img" />
  ) : (
    <TramoLogo className="print-logo-img" />
  );

  // Item 272.17: o conteúdo corrido (capa + setores) — vai inteiro no corpo da 1ª folha; as outras folhas mostram cópias
  const documentBody = (
    <>
      {/* Capa compacta: o conteúdo começa na mesma página */}
      <section className="print-cover">
        {/* Sem logo na capa: a logo fica só no cabeçalho de todas as páginas (rodada 3, item 1) */}
        <div className="print-cover-head">
          <p className="print-cover-kicker">Briefing de projeto</p>
          <h1 className="print-cover-title">{nomeProjeto}</h1>
          <p className="print-cover-sub">{briefing.template_name}</p>
        </div>
        <div className="print-cover-fields">
          <CoverField label="Cliente" value={nomeCliente} />
          <CoverField label="Tipo" value={projectData?.tipo_project} />
          {/* Item 300 (R4-32): a fase como a tela mostra ('Em Obra' = Acompanhamento; arquivado; perdida) */}
          <CoverField label="Fase" value={projectPhaseLabel(projectData)} />
        </div>
        {/* Integrantes do projeto (Documentos do projeto), um por linha, logo abaixo do cliente (rodada 3, item 5) */}
        {integrantes.length > 0 && (
          <div className="print-cover-list">
            <span className="print-cover-label">Integrantes</span>
            {integrantes.map((m, i) => (
              <p key={i} className="print-cover-value">
                {formatProjectMember(m, { fullDate: fullBirthDates })}
              </p>
            ))}
          </div>
        )}
        <div className="print-cover-fields">
          <CoverField label="Escritório" value={nomeEscritorio} />
          <CoverField label="Emitido em" value={emissao} />
          <CoverField label="Última atualização" value={atualizado} />
          <CoverField label="Endereço da obra" value={formatEndereco(projectData?.endereco_obra)} wide />
          {clientData?.email && <CoverField label="E-mail" value={clientData.email} />}
          {clientData?.telefone && <CoverField label="Telefone" value={clientData.telefone} />}
        </div>

        {projectData?.pets?.length > 0 && (
          <div className="print-cover-list">
            <span className="print-cover-label">Pets</span>
            <p className="print-cover-value">
              {projectData.pets
                .map((p: any) => [p.nome, p.tipo, p.necessidadesEspeciais].filter(Boolean).join(", "))
                .join(" · ")}
            </p>
          </div>
        )}
      </section>

      {/* Setores corridos; um setor sem cards não imprime (CSS :has) */}
      {/* Item 300 (R4-30/R4-32): títulos e cards da leitura — só os que o modelo do briefing deixou visíveis */}
      {BRIEFING_READ_SECTIONS.map((section) => {
        const content = renderBriefingSectionContent(
          section.id,
          briefing.data?.[section.id],
          briefing.visibility,
          briefing.data?.hiddenItems,
          { jaPossui: briefing.data?.jaPossui },
        );
        if (!content) return null;
        return (
          <section key={section.id} className="print-sector">
            <h2 className="print-sector-title">{section.title}</h2>
            {content}
          </section>
        );
      })}
    </>
  );

  const pages = Math.max(1, pageCount);

  return (
    <div className="print-wrapper">
      {/* Sem margem de página: o navegador não imprime URL/data nem números próprios; cabeçalho e rodapé são nossos */}
      <style>{`@page { size: A4; margin: 0; }`}</style>
      {/* Item 272.17: regras só do papel e só da tela — fora da emulação (data-print-emulation="skip") */}
      <style data-print-emulation="skip">{BRIEFING_PRINT_MEDIA_CSS}</style>

      <div className="print-content">
        <div className="print-toolbar">
          <div
            role="button"
            tabIndex={0}
            onClick={() => window.print()}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); window.print(); } }}
            className="print-toolbar-button"
          >
            <Printer size={16} /> Salvar PDF
          </div>
          <span className="print-toolbar-hint">
            Na janela de impressão, em “Destino”, escolha <strong>Salvar como PDF</strong>.
            {pageCount > 0 && ` · ${pageCount} ${pageCount === 1 ? "página" : "páginas"}`}
          </span>
        </div>

        <div className="bp-doc">
          {Array.from({ length: pages }, (_, index) => (
            <div key={index} className="bp-sheet">
              <div className="bp-header">
                <div className="print-header-logo">{logo}</div>
                <div className="print-header-info">
                  <div className="print-project-name">Briefing — {nomeProjeto}</div>
                  <div className="print-client-name">
                    {[nomeCliente, atualizado ? `atualizado em ${atualizado}` : ""].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>
              <div className="bp-body" ref={(el) => { pageBodiesRef.current[index] = el; }}>
                {index === 0 && (
                  <div className="bp-flow" ref={firstFlowRef}>
                    {documentBody}
                  </div>
                )}
              </div>
              {/* Item 272.17: a ÚNICA numeração do documento — escritório | Página X de Y | Gerado com Tramo */}
              <div className="bp-footer">
                <span className="bp-footer-left">{nomeEscritorio || "Tramo"}</span>
                <span className="bp-footer-page">{pageCount > 0 ? `Página ${index + 1} de ${pageCount}` : ""}</span>
                <span className="bp-footer-right">{nomeEscritorio ? "Gerado com Tramo" : ""}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default BriefingPrintView;
