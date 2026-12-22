import React from "react";
import type { LucideIcon } from "lucide-react";
import { Home, Wrench, Users, Bed, Eye, Palette, HelpCircle } from "lucide-react";
import {
  GaragemViewCard,
  DepositoViewCard,
  LavanderiaViewCard,
  CozinhaViewCard,
  DespensaViewCard,
  PatioServicoViewCard,
  DependenciaServicoViewCard,
  AmbientesCustomizadosViewCard,
} from "./ServicoViewCards.tsx";
import {
  HallEntradaViewCard,
  SalaEstarViewCard,
  SalaJantarViewCard,
  HomeTheaterViewCard,
  EscritorioViewCard,
  BanheiroSocialViewCard,
  EscadaViewCard,
  GourmetViewCard,
  AreaLazerViewCard,
  AmbientesCustomizadosSocialViewCard,
} from "./SocialViewCards.tsx";
import {
  MezaninoViewCard,
  EstarIntimoViewCard,
  RoupariaViewCard,
  BanheiroMasterViewCard,
  SuitePrincipalViewCard,
  DormitoriosAdicionaisViewCard,
  AmbientesCustomizadosPrivativoViewCard,
} from "./PrivativoViewCards.tsx";
import {
  FachadaViewSection,
  GeralViewSection,
  IdentidadeEsteticaViewSection,
  QuestionarioViewSection,
} from "./FachadaGeralViewCards.tsx";
import { CardColumns, CardColumnsItem } from "../kit/index.ts";
import { CATALOG } from "../../../utils/briefingCatalog.ts";
import { stripHiddenSectionData } from "../../../utils/briefingHiddenItems.ts";
import { normalizeLegacySectionData } from "../../../utils/briefingCompat.ts";
import { BriefingReadProvider, type BriefingReadCtx } from "./BriefingReadContext.tsx";

/** Os setores da leitura, na ordem do formulário (títulos iguais aos da edição — Item 300, R4-30). */
export const BRIEFING_READ_SECTIONS: { id: string; title: string; icon: LucideIcon }[] = [
  { id: "geral", title: "Geral", icon: Home },
  { id: "servico", title: "Serviço", icon: Wrench },
  { id: "social", title: "Social", icon: Users },
  { id: "privativo", title: "Privativo", icon: Bed },
  { id: "fachada", title: "Fachada", icon: Eye },
  { id: "identidadeEstetica", title: "Identidade Estética", icon: Palette },
  { id: "questionario", title: "Questionário", icon: HelpCircle },
];

/** Diz se um card do setor aparece (chave do card em `BriefingVisibility`). */
export type CardVisible = (card: string) => boolean;

/**
 * Item 300 (R4-32): a leitura e a impressão mostram só os cards que o modelo deixou visíveis — o snapshot
 * `briefings.visibility`, o mesmo que o formulário usa. Nulo (briefings antigos) = tudo visível; chave ausente =
 * visível (Q-FA3.2); só `false` esconde.
 */
export const briefingCardVisible = (visibility: unknown, sectionId: string): CardVisible => (card) =>
  (visibility as Record<string, Record<string, boolean> | undefined> | null | undefined)?.[sectionId]?.[card] !== false;

/** Cards de Serviço, Social e Privativo (chaves de `BriefingVisibility`) */
const SECTOR_CARDS: Record<string, string[]> = {
  servico: ["garagem", "deposito", "lavanderia", "cozinha", "despensa", "patioServico", "dependenciaServico", "ambientesCustomizados"],
  social: ["hallEntrada", "salaEstar", "salaJantar", "homeTheater", "escritorio", "banheiroSocial", "escada", "gourmet", "areaLazer", "ambientesCustomizados"],
  privativo: ["mezanino", "estarIntimo", "rouparia", "banheiro", "suitePrincipal", "dormitoriosAdicionais", "ambientesCustomizados"],
};

/**
 * O conteúdo de um setor na leitura (`BriefingView`) e na impressão (`BriefingPrintView`) — uma montagem só
 * (antes cada página tinha a sua cópia). `null` quando o setor não tem dado.
 */
export const renderBriefingSectionContent = (
  sectionId: string,
  rawData: any,
  visibility: unknown,
  hiddenItems?: string[],
  /** Item 302: o mapa `data.jaPossui` do briefing (o texto "(já possui)" ao lado do item) */
  readCtx?: Partial<BriefingReadCtx>,
): React.ReactNode => {
  const content = renderSectionBody(sectionId, rawData, visibility, hiddenItems);
  if (!content) return null;
  return <BriefingReadProvider value={readCtx || {}}>{content}</BriefingReadProvider>;
};

const renderSectionBody = (sectionId: string, rawData: any, visibility: unknown, hiddenItems?: string[]): React.ReactNode => {
  if (!rawData) return null;
  // Item 301 (parte 7, resposta 6): os campos escondidos pelo "olho" dentro dos cards também ficam fora
  // Item 302 (resposta 2): dado antigo convertido na leitura (Mesa da Sala de jantar: quantidade → lugares)
  const data = normalizeLegacySectionData(sectionId, stripHiddenSectionData(sectionId, rawData, hiddenItems));
  const show = briefingCardVisible(visibility, sectionId);
  const ambientesCustomizados = Array.isArray(data.ambientesCustomizados) ? data.ambientesCustomizados : [];
  const dormitoriosAdicionais = Array.isArray(data.dormitoriosAdicionais) ? data.dormitoriosAdicionais : [];

  // setor com todos os cards escondidos no modelo: sem conteúdo (a leitura diz "Nenhum dado…", a impressão pula)
  const cards = SECTOR_CARDS[sectionId];
  if (cards && !cards.some(show)) return null;

  switch (sectionId) {
    case "servico":
      return (
        <CardColumns className="read-grid">
          {show("garagem") && <GaragemViewCard data={data.garagem} />}
          {show("deposito") && <DepositoViewCard data={data.deposito} />}
          {show("lavanderia") && <LavanderiaViewCard data={data.lavanderia} />}
          {show("cozinha") && (
            <CardColumnsItem size={CATALOG["servico.cozinha"].size}>
              <CozinhaViewCard data={data.cozinha} />
            </CardColumnsItem>
          )}
          {show("despensa") && <DespensaViewCard data={data.despensa} />}
          {show("patioServico") && <PatioServicoViewCard data={data.patioServico} />}
          {show("dependenciaServico") && <DependenciaServicoViewCard data={data.dependenciaServico} />}
          {show("ambientesCustomizados") && (
            <CardColumnsItem size="lg">
              <AmbientesCustomizadosViewCard ambientes={ambientesCustomizados} />
            </CardColumnsItem>
          )}
        </CardColumns>
      );

    case "social":
      return (
        <CardColumns className="read-grid">
          {show("hallEntrada") && <HallEntradaViewCard data={data.hallEntrada} />}
          {show("salaEstar") && <SalaEstarViewCard data={data.salaEstar} />}
          {show("salaJantar") && <SalaJantarViewCard data={data.salaJantar} />}
          {show("homeTheater") && <HomeTheaterViewCard data={data.homeTheater} />}
          {show("escritorio") && <EscritorioViewCard data={data.escritorio} />}
          {show("banheiroSocial") && <BanheiroSocialViewCard data={data.banheiroSocial} />}
          {show("escada") && <EscadaViewCard data={data.escada} />}
          {show("gourmet") && (
            <CardColumnsItem size={CATALOG["social.gourmet"].size}>
              <GourmetViewCard data={data.gourmet} />
            </CardColumnsItem>
          )}
          {show("areaLazer") && <AreaLazerViewCard data={data.areaLazer} />}
          {show("ambientesCustomizados") && (
            <CardColumnsItem size="lg">
              <AmbientesCustomizadosSocialViewCard ambientes={ambientesCustomizados} />
            </CardColumnsItem>
          )}
        </CardColumns>
      );

    case "privativo":
      return (
        <CardColumns className="read-grid">
          {show("mezanino") && <MezaninoViewCard data={data.mezanino} />}
          {show("estarIntimo") && <EstarIntimoViewCard data={data.estarIntimo} />}
          {show("rouparia") && <RoupariaViewCard data={data.rouparia} />}
          {show("banheiro") && <BanheiroMasterViewCard data={data.banheiro} />}
          {show("suitePrincipal") && (
            <CardColumnsItem size={CATALOG["privativo.suitePrincipal"].size}>
              <SuitePrincipalViewCard data={data.suitePrincipal} />
            </CardColumnsItem>
          )}
          {show("dormitoriosAdicionais") && (
            <CardColumnsItem size="lg">
              <DormitoriosAdicionaisViewCard dormitorios={dormitoriosAdicionais} />
            </CardColumnsItem>
          )}
          {show("ambientesCustomizados") && (
            <CardColumnsItem size="lg">
              <AmbientesCustomizadosPrivativoViewCard ambientes={ambientesCustomizados} />
            </CardColumnsItem>
          )}
        </CardColumns>
      );

    case "fachada":
      return <FachadaViewSection data={data} visible={show} />;

    case "geral":
      return <GeralViewSection data={data} visible={show} />;

    case "identidadeEstetica":
      return <IdentidadeEsteticaViewSection data={data} visible={show} hiddenItems={hiddenItems} />;

    case "questionario":
      return <QuestionarioViewSection data={data} />;

    default:
      return null;
  }
};
