import { formatMeasure } from '../../../utils/briefingCompat.ts';
import { formatPreDimEstimate } from "../../../utils/areaTotal.ts";
import { valueLabel } from '../../../utils/briefingCatalog.ts';
import React from "react";
import {
  Eye,
  Home,
  Lightbulb,
  Square,
  DoorOpen,
  HelpCircle,
  Cpu,
  PlusSquare,
  Plug,
} from "lucide-react";
import {
  SectionTitle,
  FieldRow,
  ObservacoesSection,
  CustomItemsList,
  TagList,
  hasFilledFields,
  hasActiveCheckboxes,
  hasArrayItems,
} from "./ViewHelpers";
import { CardColumns } from '../kit/index.ts';
import { INSTALACOES_GROUPS, labelFor } from "../../../utils/briefingLabels.ts";
import { ELEMENTOS_ESTETICOS } from "../identidadeEstetica/ElementosEsteticosCard.tsx";
import type { CardVisible } from "./BriefingSectionContent.tsx";

/** Sem o snapshot do modelo: todos os cards aparecem */
const ALL_VISIBLE: CardVisible = () => true;

const ESTILO_OPTION_LABELS: Record<string, string> = {
  neoclassica: "Neoclássica",
  colonial: "Colonial",
  rustica: "Rústica",
  contemporanea: "Contemporânea",
  moderna: "Moderna",
  minimalista: "Minimalista",
  industrial: "Industrial",
  escandinava: "Escandinava",
};

const FACHADA_OPTION_LABELS: Record<string, string> = {
  ...ESTILO_OPTION_LABELS,
  pedraNatural: "Pedra Natural",
  revestimentoCeramico: "Revestimento Cerâmico",
  concretoAparente: "Concreto Aparente",
  cimentoQueimado: "Cimento Queimado",
  deCorrer: "De Correr",
  deAbrir: "De Abrir (Giro)",
  maximar: "Maxim-ar",
  camarao: "Camarão",
  acoCorten: "Aço Corten",
  painelLateral: "Com Painel Lateral",
  bandeiraSuperior: "Com Bandeira Superior",
  brises: "Brises",
  pergola: "Pérgola",
  cobogo: "Cobogó",
  ripado: "Painel Ripado",
  beiral: "Beiral Aparente",
  jardimFrontal: "Jardim Frontal",
  jardimVertical: "Jardim Vertical",
  arvore: "Árvore Existente",
  ferroTrabalhado: "Ferro Trabalhado",
  cabosAco: "Cabos de Aço",
  spotsSolo: "Spots de Solo (Jardim)",
  fitaLed: "Fita LED (Detalhes)",
  sensoresPresenca: "Sensores de presença",
};

const hasOwn = (value: Record<string, any>, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(value, key);

const normalizeFachadaData = (rawData: Record<string, any>) => {
  const estilo = rawData.estilo || {};
  const coresMateriais = rawData.coresMateriais || {};
  const esquadrias = rawData.esquadrias || {};
  const portaEntrada = rawData.portaEntrada || {};
  const elementosFachada = rawData.elementosFachada || {};
  const iluminacao = rawData.iluminacao || {};
  const read = (
    nested: Record<string, any>,
    nestedKey: string,
    legacyKey: string,
  ) => (hasOwn(nested, nestedKey) ? nested[nestedKey] : rawData[legacyKey]);
  const estilosSelecionados = Object.fromEntries(
    Object.entries(ESTILO_OPTION_LABELS)
      .filter(([key]) => estilo[key] === true)
      .map(([key]) => [key, true]),
  );

  return {
    ...rawData,
    estiloPrincipal: Object.keys(estilosSelecionados).length
      ? Object.keys(estilosSelecionados)
          .map((key) => ESTILO_OPTION_LABELS[key])
          .join(", ")
      : rawData.estiloPrincipal,
    estiloOutro: rawData.estiloOutro,
    estilosSelecionados,
    estiloCustomItems: estilo.customItems || [],
    volumetria: read(estilo, "volumetria", "volumetria"),
    telhadoColonial: read(estilo, "telhadoColonial", "telhadoColonial"),
    telhadoEmbutido: read(estilo, "telhadoEmbutido", "telhadoEmbutido"),
    observacoesEstilo: read(estilo, "observacoesEstilo", "observacoesEstilo"),
    corPrincipal: read(coresMateriais, "corPrincipal", "corPrincipal"),
    corDetalhes: read(coresMateriais, "corDetalhes", "corDetalhes"),
    materiais: read(coresMateriais, "materiais", "materiais"),
    materiaisOutro: read(coresMateriais, "materiaisOutro", "materiaisOutro"),
    observacoesMateriais: read(
      coresMateriais,
      "observacoesMateriais",
      "observacoesMateriais",
    ),
    materiaisCustomizados: coresMateriais.customItems || [],
    esquadriasMaterial: read(
      esquadrias,
      "esquadriasMaterial",
      "esquadriasMaterial",
    ),
    esquadriasMaterialOutro: read(
      esquadrias,
      "esquadriasMaterialOutro",
      "esquadriasMaterialOutro",
    ),
    esquadriasMateriais: esquadrias.material,
    esquadriasCustomMaterials: esquadrias.customMaterials || [],
    esquadriasCor: read(esquadrias, "esquadriasCor", "esquadriasCor"),
    esquadriasTipo: hasOwn(esquadrias, "tipo")
      ? esquadrias.tipo
      : rawData.esquadriasTipo,
    esquadriasCustomTypes: esquadrias.customTypes || [],
    alturaPadraoJanela: read(
      esquadrias,
      "alturaPadraoJanela",
      "alturaPadraoJanela",
    ),
    alturaPeitorilJanela: read(
      esquadrias,
      "alturaPeitorilJanela",
      "alturaPeitorilJanela",
    ),
    alturaPeitorilBascula: read(
      esquadrias,
      "alturaPeitorilBascula",
      "alturaPeitorilBascula",
    ),
    peitorilBaixo: read(esquadrias, "peitorilBaixo", "peitorilBaixo"),
    peitorilVidro: read(esquadrias, "peitorilVidro", "peitorilVidro"),
    observacoesEsquadrias: read(
      esquadrias,
      "observacoesEsquadrias",
      "observacoesEsquadrias",
    ),
    portaMaterial: read(portaEntrada, "portaMaterial", "portaMaterial"),
    portaMaterialOutro: read(
      portaEntrada,
      "portaMaterialOutro",
      "portaMaterialOutro",
    ),
    portaMateriais: portaEntrada.materiais,
    portaCustomMaterials: portaEntrada.customMaterials || [],
    portaConfiguracao: read(
      portaEntrada,
      "portaConfiguracao",
      "portaConfiguracao",
    ),
    portaConfiguracoes: portaEntrada.configuracao,
    portaCustomConfig: portaEntrada.customConfig || [],
    portaComplementos: read(
      portaEntrada,
      "portaComplementos",
      "portaComplementos",
    ),
    portaAltura: read(portaEntrada, "portaAltura", "portaAltura"),
    portaLargura: read(portaEntrada, "portaLargura", "portaLargura"),
    portaCor: read(portaEntrada, "portaCor", "portaCor"),
    portaPuxador: read(portaEntrada, "portaPuxador", "portaPuxador"),
    portaFechadura: read(portaEntrada, "portaFechadura", "portaFechadura"),
    observacoesPorta: read(
      portaEntrada,
      "observacoesPorta",
      "observacoesPorta",
    ),
    estruturas: hasOwn(elementosFachada, "estruturas")
      ? elementosFachada.estruturas
      : rawData.estruturas,
    paisagismo: hasOwn(elementosFachada, "paisagismo")
      ? elementosFachada.paisagismo
      : rawData.paisagismo,
    guardaCorpo: hasOwn(elementosFachada, "guardaCorpo")
      ? elementosFachada.guardaCorpo
      : rawData.guardaCorpo,
    elementosCustomEstruturas: elementosFachada.customEstruturas || [],
    elementosCustomPaisagismo: elementosFachada.customPaisagismo || [],
    elementosCustomGuardaCorpo: elementosFachada.customGuardaCorpo || [],
    outrosElementos: read(
      elementosFachada,
      "outrosElementos",
      "outrosElementos",
    ),
    observacoesElementos: read(
      elementosFachada,
      "observacoesElementos",
      "observacoesElementos",
    ),
    iluminacaoTipos: hasOwn(iluminacao, "tipos")
      ? iluminacao.tipos
      : rawData.iluminacaoTipos,
    iluminacaoCustomTipos: iluminacao.customTipos || [],
    iluminacaoTemperatura: read(
      iluminacao,
      "temperatura",
      "iluminacaoTemperatura",
    ),
    observacoesIluminacao: read(
      iluminacao,
      "observacoesIluminacao",
      "observacoesIluminacao",
    ),
    elementosExtras: rawData.elementosExtras || [],
  };
};

const hasActiveCustomItems = (items: any[]): boolean =>
  Array.isArray(items) && items.some((item) => item && item.ativo !== false);

export const FachadaViewSection: React.FC<{ data: any; visible?: CardVisible }> = ({
  data: rawData,
  visible = ALL_VISIBLE,
}) => {
  if (!rawData) return null;
  const data = normalizeFachadaData(rawData);

  const renderCheckboxList = (
    title: string,
    items: Record<string, boolean>,
  ) => {
    const activeItems = Object.entries(items)
      .filter(([_, value]) => value)
      .map(([key]) => key);
    if (activeItems.length === 0) return null;

    return (
      <div className="py-1">
        <span className="v-tags-title text-xs font-semibold text-gray-700 block mb-1">
          {title}:
        </span>
        <ul className="v-tags-list list-disc list-inside text-xs text-gray-600 space-y-0.5 ml-2">
          {activeItems.map((item) => (
            <li key={item} className="v-tag">
              {FACHADA_OPTION_LABELS[item] ||
                item
                  .replace(/([A-Z])/g, " $1")
                  .replace(/^./, (letter) => letter.toUpperCase())}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  // Item 300 (R4-32): cada card só com dado E visível no modelo do briefing
  const hasEstiloData =
    visible("estilo") &&
    (hasFilledFields(data, [
      "estiloPrincipal",
      "estiloOutro",
      "volumetria",
      "telhadoColonial",
      "telhadoEmbutido",
      "observacoesEstilo",
    ]) ||
    hasActiveCheckboxes(data.estilosSelecionados) ||
    hasActiveCustomItems(data.estiloCustomItems));

  const hasCoresMateriaisData =
    visible("coresMateriais") &&
    (hasFilledFields(data, [
      "corPrincipal",
      "corDetalhes",
      "materiaisOutro",
      "observacoesMateriais",
    ]) ||
    hasActiveCheckboxes(data.materiais) ||
    hasActiveCustomItems(data.materiaisCustomizados));

  const hasEsquadriasData =
    visible("esquadrias") &&
    (hasFilledFields(data, [
      "esquadriasMaterial",
      "esquadriasMaterialOutro",
      "esquadriasCor",
      "peitorilBaixo",
      "peitorilVidro",
      "observacoesEsquadrias",
    ]) ||
    hasActiveCheckboxes(data.esquadriasTipo) ||
    hasActiveCheckboxes(data.esquadriasMateriais) ||
    hasActiveCustomItems(data.esquadriasCustomMaterials) ||
    hasActiveCustomItems(data.esquadriasCustomTypes) ||
    hasFilledFields(data, [
      "alturaPadraoJanela",
      "alturaPeitorilJanela",
      "alturaPeitorilBascula",
    ]));

  const hasPortaData =
    visible("portaEntrada") &&
    (hasFilledFields(data, [
      "portaMaterial",
      "portaMaterialOutro",
      "portaConfiguracao",
      "portaAltura",
      "portaLargura",
      "portaCor",
      "portaFechadura",
      "observacoesPorta",
    ]) ||
    hasActiveCheckboxes(data.portaComplementos) ||
    hasActiveCheckboxes(data.portaMateriais) ||
    hasActiveCheckboxes(data.portaConfiguracoes) ||
    hasActiveCustomItems(data.portaCustomMaterials) ||
    hasActiveCustomItems(data.portaCustomConfig));

  const hasElementosData =
    visible("elementosFachada") &&
    (hasFilledFields(data, ["outrosElementos", "observacoesElementos"]) ||
    hasActiveCheckboxes(data.estruturas) ||
    hasActiveCheckboxes(data.paisagismo) ||
    hasActiveCheckboxes(data.guardaCorpo) ||
    hasActiveCustomItems(data.elementosCustomEstruturas) ||
    hasActiveCustomItems(data.elementosCustomPaisagismo) ||
    hasActiveCustomItems(data.elementosCustomGuardaCorpo));

  const hasIluminacaoData =
    visible("iluminacao") &&
    (hasFilledFields(data, ["iluminacaoTemperatura", "observacoesIluminacao"]) ||
      hasActiveCheckboxes(data.iluminacaoTipos) ||
      hasActiveCustomItems(data.iluminacaoCustomTipos));

  // "Elementos personalizados" é card próprio no formulário (antes contava como dado de "Elementos da fachada")
  const hasElementosExtrasData = visible("elementosExtras") && hasActiveCustomItems(data.elementosExtras);

  const hasAnyContent =
    hasEstiloData ||
    hasCoresMateriaisData ||
    hasEsquadriasData ||
    hasPortaData ||
    hasElementosData ||
    hasIluminacaoData ||
    hasElementosExtrasData;

  if (!hasAnyContent) return null;

  return (
    <CardColumns className="read-grid">
      {hasEstiloData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Eye className="w-4 h-4 text-primary-500" />}
            title="Estilo arquitetônico"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <FieldRow
              label="Estilo Principal"
              value={
                data.estiloPrincipal !== "Outro"
                  ? data.estiloPrincipal
                  : data.estiloOutro
              }
            />
            <FieldRow label="Volumetria" value={data.volumetria} />
            <FieldRow
              label="Telhado Colonial"
              value={data.telhadoColonial}
              isBadge
            />
            <FieldRow
              label="Telhado Embutido"
              value={data.telhadoEmbutido}
              isBadge
            />
          </div>
          <CustomItemsList
            items={data.estiloCustomItems}
            title="Estilos Personalizados"
          />
          <ObservacoesSection observacoes={data.observacoesEstilo} />
        </div>
      )}

      {hasCoresMateriaisData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Square className="w-4 h-4 text-primary-500" />}
            title="Cores e materiais"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <FieldRow label="Cor Principal" value={data.corPrincipal} />
            <FieldRow label="Cor dos Detalhes" value={data.corDetalhes} />
            {renderCheckboxList("Materiais", data.materiais || {})}
            {data.materiais?.Outro && (
              <FieldRow label="Outros Materiais" value={data.materiaisOutro} />
            )}
          </div>
          <CustomItemsList
            items={data.materiaisCustomizados}
            title="Materiais Personalizados"
          />
          <ObservacoesSection observacoes={data.observacoesMateriais} />
        </div>
      )}

      {hasEsquadriasData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Square className="w-4 h-4 text-primary-500" />}
            title="Esquadrias (janelas e aberturas)"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <FieldRow
              label="Material"
              value={
                data.esquadriasMaterial !== "Outro"
                  ? data.esquadriasMaterial
                  : data.esquadriasMaterialOutro
              }
            />
            <FieldRow label="Cor" value={data.esquadriasCor} />
            {renderCheckboxList("Materiais", data.esquadriasMateriais || {})}
            {renderCheckboxList("Tipos", data.esquadriasTipo || {})}
            <FieldRow
              label="Altura Padrão da Janela"
              value={formatMeasure(data.alturaPadraoJanela, "m")}
            />
            <FieldRow
              label="Altura do Peitoril da Janela"
              value={formatMeasure(data.alturaPeitorilJanela, "m")}
            />
            <FieldRow
              label="Altura do Peitoril da Basculante"
              value={formatMeasure(data.alturaPeitorilBascula, "m")}
            />
            <FieldRow
              label="Peitoril Baixo"
              value={data.peitorilBaixo}
              isBadge
            />
            <FieldRow
              label="Peitoril de Vidro"
              value={data.peitorilVidro}
              isBadge
            />
          </div>
          <CustomItemsList
            items={data.esquadriasCustomMaterials}
            title="Materiais Personalizados"
          />
          <CustomItemsList
            items={data.esquadriasCustomTypes}
            title="Tipos Personalizados"
          />
          <ObservacoesSection observacoes={data.observacoesEsquadrias} />
        </div>
      )}

      {hasPortaData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<DoorOpen className="w-4 h-4 text-primary-500" />}
            title="Porta de entrada principal"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <FieldRow
              label="Material"
              value={
                data.portaMaterial !== "Outro"
                  ? data.portaMaterial
                  : data.portaMaterialOutro
              }
            />
            <FieldRow label="Configuração" value={data.portaConfiguracao} />
            {renderCheckboxList("Complementos", data.portaComplementos || {})}
            <FieldRow label="Altura" value={formatMeasure(data.portaAltura, "m")} />
            <FieldRow label="Largura" value={formatMeasure(data.portaLargura, "m")} />
            <FieldRow label="Cor" value={data.portaCor} />
            <FieldRow label="Fechadura" value={valueLabel(data.portaFechadura)} />
          </div>
          {renderCheckboxList("Materiais", data.portaMateriais || {})}
          {renderCheckboxList("Configurações", data.portaConfiguracoes || {})}
          <CustomItemsList
            items={data.portaCustomMaterials}
            title="Materiais Personalizados"
          />
          <CustomItemsList
            items={data.portaCustomConfig}
            title="Configurações Personalizadas"
          />
          <ObservacoesSection observacoes={data.observacoesPorta} />
        </div>
      )}

      {hasElementosData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Square className="w-4 h-4 text-primary-500" />}
            title="Elementos da fachada"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
            {renderCheckboxList("Estruturas", data.estruturas || {})}
            {renderCheckboxList("Paisagismo", data.paisagismo || {})}
            {renderCheckboxList("Guarda-Corpo", data.guardaCorpo || {})}
            {data.outrosElementos && (
              <FieldRow label="Outros Elementos" value={data.outrosElementos} />
            )}
          </div>
          <CustomItemsList
            items={data.elementosCustomEstruturas}
            title="Estruturas Personalizadas"
          />
          <CustomItemsList
            items={data.elementosCustomPaisagismo}
            title="Paisagismo Personalizado"
          />
          <CustomItemsList
            items={data.elementosCustomGuardaCorpo}
            title="Guarda-Corpo Personalizado"
          />
          <ObservacoesSection observacoes={data.observacoesElementos} />
        </div>
      )}

      {hasIluminacaoData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Lightbulb className="w-4 h-4 text-primary-500" />}
            title="Iluminação da fachada"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            {renderCheckboxList(
              "Tipos de Iluminação",
              data.iluminacaoTipos || {},
            )}
            <FieldRow
              label="Temperatura da Iluminação"
              value={data.iluminacaoTemperatura}
            />
          </div>
          <CustomItemsList
            items={data.iluminacaoCustomTipos}
            title="Tipos de Iluminação Personalizados"
          />
          <ObservacoesSection observacoes={data.observacoesIluminacao} />
        </div>
      )}

      {hasElementosExtrasData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<PlusSquare className="w-4 h-4 text-primary-500" />}
            title="Elementos personalizados"
          />
          <div className="space-y-3">
            {data.elementosExtras
              .filter((item: any) => item?.ativo !== false)
              .map((item: any, index: number) => (
                <div
                  key={item.id || index}
                  className="border-b border-gray-100 pb-3 last:border-0 last:pb-0"
                >
                  <FieldRow label="Elemento" value={item.nome} />
                  <CustomItemsList items={item.customItems} title="Detalhes" />
                  <ObservacoesSection observacoes={item.observacoes} />
                </div>
              ))}
          </div>
        </div>
      )}
    </CardColumns>
  );
};

const automacaoItemLabels: Record<string, Record<string, string>> = {
  iluminacao: {
    onOffSimples: "On/Off simples",
    dimerizacao: "Dimerização",
    cenasIluminacao: "Cenas de iluminação",
    sensoresPresenca: "Sensores de presença",
  },
  controleSolar: {
    cortinasMotorizadas: "Cortinas motorizadas",
    persianasMotorizadas: "Persianas motorizadas",
    toldosExternos: "Toldos externos",
  },
  climatizacao: {
    arCondicionadoIntegrado: "Ar-condicionado integrado",
    pisoAquecido: "Piso aquecido",
    toalheiroTermico: "Toalheiro térmico",
    ventiladoresTeto: "Ventiladores de teto",
  },
  audioVideo: {
    homeTheaterIntegrado: "Home theater integrado",
    somAmbiente: "Som ambiente (multiroom)",
    liftTvProjetor: "Lift de TV ou projetor",
  },
  seguranca: {
    fechaduraDigital: "Fechadura digital",
    videoPorteiro: "Vídeo porteiro",
    cftv: "CFTV",
    sensoresAbertura: "Sensores de abertura",
  },
  areaExterna: {
    irrigacaoAutomatizada: "Irrigação automatizada",
    piscina: "Piscina (aquecimento/filtro)",
    aspiracaoCentral: "Aspiração central",
  },
};

const formasControleLabels: Record<string, string> = {
  aplicativoCelular: "Aplicativo no celular",
  comandoVoz: "Comando de voz",
  interruptoresKeypads: "Interruptores inteligentes / keypads",
  tabletsParede: "Tablets fixos na parede",
};

const infraestruturaLabels: Record<string, Record<string, string>> = {
  redeConectividade: {
    casaGrandePorte: "Casa de grande porte (múltiplos pontos Wi-Fi)",
    pontosRedeTetoAP: "Pontos de rede no teto para Access Points",
    redeCabeadaEstruturada: "Rede cabeada estruturada",
  },
  rackCentral: {
    armarioTecnicoSimples: "Armário técnico simples",
    rackDedicadoVentilado: "Rack dedicado ventilado",
    localIndefinido: "Local ainda indefinido",
  },
};

const nivelAutomacaoLabels: Record<string, string> = {
  nenhuma: "Nenhuma (instalação tradicional)",
  basica: "Básica (dispositivos Wi-Fi / assistente de voz)",
  intermediaria: "Intermediária (interruptores inteligentes / sistema sem fio)",
  completa: "Completa / Profissional (automação centralizada cabeada)",
};

const ecossistemaLabels: Record<string, string> = {
  homekit: "Apple HomeKit",
  alexa: "Amazon Alexa",
  google: "Google Home",
  indefinido: "Não definido",
};

const hasAutomacaoData = (automacao: any): boolean => {
  if (!automacao || !automacao.ativo) return false;
  return true;
};

const getSelectedAutomacaoItems = (
  itensAutomacao: any,
): { category: string; items: string[] }[] => {
  if (!itensAutomacao) return [];

  const categoryLabels: Record<string, string> = {
    iluminacao: "Iluminação",
    controleSolar: "Controle Solar",
    climatizacao: "Climatização",
    audioVideo: "Áudio e Vídeo",
    seguranca: "Segurança e Acesso",
    areaExterna: "Área Externa",
  };

  const result: { category: string; items: string[] }[] = [];

  for (const [categoryKey, categoryData] of Object.entries(itensAutomacao)) {
    if (categoryData && typeof categoryData === "object") {
      const selectedItems: string[] = [];
      for (const [itemKey, isSelected] of Object.entries(
        categoryData as Record<string, boolean>,
      )) {
        if (isSelected && automacaoItemLabels[categoryKey]?.[itemKey]) {
          selectedItems.push(automacaoItemLabels[categoryKey][itemKey]);
        }
      }
      if (selectedItems.length > 0) {
        result.push({
          category: categoryLabels[categoryKey] || categoryKey,
          items: selectedItems,
        });
      }
    }
  }

  return result;
};

const getSelectedFormasControle = (formas: any): string[] => {
  if (!formas) return [];
  return Object.entries(formas)
    .filter(([_, isSelected]) => isSelected)
    .map(([key]) => formasControleLabels[key] || key);
};

const getSelectedInfraestrutura = (
  infra: any,
): { category: string; items: string[] }[] => {
  if (!infra) return [];

  const categoryLabels: Record<string, string> = {
    redeConectividade: "Rede e Conectividade",
    rackCentral: "Rack / Central",
  };

  const result: { category: string; items: string[] }[] = [];

  for (const [categoryKey, categoryData] of Object.entries(infra)) {
    if (categoryData && typeof categoryData === "object") {
      const selectedItems: string[] = [];
      for (const [itemKey, isSelected] of Object.entries(
        categoryData as Record<string, boolean>,
      )) {
        if (isSelected && infraestruturaLabels[categoryKey]?.[itemKey]) {
          selectedItems.push(infraestruturaLabels[categoryKey][itemKey]);
        }
      }
      if (selectedItems.length > 0) {
        result.push({
          category: categoryLabels[categoryKey] || categoryKey,
          items: selectedItems,
        });
      }
    }
  }

  return result;
};

export const GeralViewSection: React.FC<{ data: any; visible?: CardVisible }> = ({
  data,
  visible = ALL_VISIBLE,
}) => {
  if (!data) return null;

  const renderListItems = (items: any[]) => {
    if (!items || items.length === 0) return null;

    return (
      <ul className="v-tags-list list-disc list-inside text-sm text-gray-600 space-y-1 ml-2">
        {items.map((item, index) => {
          if (typeof item === "string") {
            return <li key={index} className="v-tag">{item}</li>;
          }
          if (typeof item === "object" && item !== null) {
            if (item.ativo === false) return null;
            return <li key={item.id || index} className="v-tag">{item.nome}</li>;
          }
          return null;
        })}
      </ul>
    );
  };

  // ─── Automação — tratada separadamente (objeto com flag .ativo) ───────────
  const automacao = data.automacao;
  // Item 300 (R4-32): cada card só com dado E visível no modelo do briefing
  const showAutomacao = visible("automacao") && hasAutomacaoData(automacao);

  // ─── TERRENO ─────────────────────────────────────────────────────────────
  // Caminho Zíper: data.terreno.*  |  Legado: data.*
  const _terrenoFields = [
    "topografia",
    "dimensoesFrente",
    "dimensoesFundos",
    "dimensoesLatDir",
    "dimensoesLatEsq",
    "metragemLote",
    "recuoFrontal",
    "recuoFundos",
    "recuoLaterais",
    "posicaoSol",
    "obsTerreno",
  ];
  const hasTerrenoData =
    visible("terreno") &&
    (hasFilledFields(data.terreno ?? {}, _terrenoFields) ||
      hasFilledFields(data, _terrenoFields));

  // ─── PROJETO INFO ─────────────────────────────────────────────────────────
  // Caminho Zíper: data.projetoInfo.*  |  Legado: data.*
  const _projetoFields = [
    "qtdPavimentos",
    "metragemCasa",
    "estiloArquitetonico",
    "alturaPeDireito",
    "peDireitoDuplo",
    "ambientePeDireitoDuplo",
  ];
  const hasProjetoData =
    visible("projetoInfo") &&
    (hasFilledFields(data.projetoInfo ?? {}, _projetoFields) ||
      hasFilledFields(data, _projetoFields));

  // ─── NÍVEIS ───────────────────────────────────────────────────────────────
  // Caminho Zíper: data.niveis.*  |  Legado: data.*
  const _niveisFields = [
    "nivelCasa",
    "nivelGaragem",
    "nivelAreaGourmet",
    "nivelDeck",
    "nivelJardim",
  ];
  const hasNiveisData =
    visible("niveis") &&
    (hasFilledFields(data.niveis ?? {}, _niveisFields) ||
      hasFilledFields(data, _niveisFields));

  // ─── AQUECIMENTO, CLIMATIZAÇÃO, ELEMENTOS TÉCNICOS ────────────────────────
  // Confirmado: BriefingGeralForm os salva planos em geral.sistemaAquecimento[],
  // geral.climatizacao[], geral.elementosTecnicos[] — sem sub-objeto extra.
  const hasAquecimentoData =
    visible("aquecimento") &&
    (hasArrayItems(data.sistemaAquecimento) || hasArrayItems(data.sistemaAquecimentoCustom));
  const hasClimatizacaoData =
    visible("climatizacao") &&
    (hasArrayItems(data.climatizacao) || hasArrayItems(data.climatizacaoCustom));
  const hasElementosTecnicosData = visible("elementosTecnicos") && hasArrayItems(data.elementosTecnicos);

  // ─── INSTALAÇÕES E INFRAESTRUTURA (BUG-2.5) ──────────────────────────────
  const instalacoes = data.instalacoes || {};
  const hasInstalacoesData =
    visible("instalacoes") &&
    (INSTALACOES_GROUPS.some((g) =>
      g.items.some((it) => instalacoes?.[g.key]?.[it.key] === true),
    ) ||
    (Array.isArray(instalacoes.customItems) &&
      instalacoes.customItems.some((i: any) => i && i.ativo !== false)) ||
    (typeof instalacoes.observacoes === "string" &&
      instalacoes.observacoes.trim() !== ""));

  const hasElementosExtrasData =
    visible("elementosExtras") &&
    (hasArrayItems(data.elementosExtras) || hasArrayItems(data.ambientesCustomizados));
  const showObservacoes = visible("observacoes") && !!data.observacoes;
  const hasAnyContent =
    hasTerrenoData ||
    hasProjetoData ||
    hasNiveisData ||
    hasInstalacoesData ||
    hasAquecimentoData ||
    hasClimatizacaoData ||
    hasElementosTecnicosData ||
    hasElementosExtrasData ||
    showObservacoes ||
    showAutomacao;

  if (!hasAnyContent) return null;

  const selectedAutomacaoItems = showAutomacao
    ? getSelectedAutomacaoItems(automacao.itensAutomacao)
    : [];
  const selectedFormasControle = showAutomacao
    ? getSelectedFormasControle(automacao.formasControle)
    : [];
  const selectedInfraestrutura = showAutomacao
    ? getSelectedInfraestrutura(automacao.infraestrutura)
    : [];
  const automacaoCustomItems = showAutomacao
    ? (automacao.customItems || []).filter((item: any) => item.ativo !== false)
    : [];

  // Helpers de leitura com fallback duplo
  const t = (field: string) => data.terreno?.[field] ?? data[field];
  const p = (field: string) => data.projetoInfo?.[field] ?? data[field];
  const n = (field: string) => data.niveis?.[field] ?? data[field];

  return (
    <CardColumns className="read-grid">
      {/* ── TERRENO ─────────────────────────────────────────────────── */}
      {hasTerrenoData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Home className="w-4 h-4 text-primary-500" />}
            title="Informações do terreno"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <FieldRow label="Topografia" value={t("topografia")} />
            <FieldRow label="Dimensões - Frente" value={formatMeasure(t("dimensoesFrente"), "m")} />
            <FieldRow label="Dimensões - Fundos" value={formatMeasure(t("dimensoesFundos"), "m")} />
            <FieldRow
              label="Dimensões - Lateral Direita"
              value={formatMeasure(t("dimensoesLatDir"), "m")}
            />
            <FieldRow
              label="Dimensões - Lateral Esquerda"
              value={formatMeasure(t("dimensoesLatEsq"), "m")}
            />
            <FieldRow label="Metragem do Lote" value={formatMeasure(t("metragemLote"), "m²")} />
            <FieldRow label="Recuo Frontal" value={formatMeasure(t("recuoFrontal"), "m")} />
            <FieldRow label="Recuo de Fundos" value={formatMeasure(t("recuoFundos"), "m")} />
            <FieldRow label="Recuos Laterais" value={formatMeasure(t("recuoLaterais"), "m")} />
            <FieldRow label="Posição do Sol" value={t("posicaoSol")} />
          </div>
          <ObservacoesSection observacoes={t("obsTerreno")} />
        </div>
      )}

      {/* ── INFORMAÇÕES GERAIS DO PROJETO ───────────────────────────── */}
      {hasProjetoData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Home className="w-4 h-4 text-primary-500" />}
            title="Informações gerais do projeto"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <FieldRow
              label="Quantidade de Pavimentos"
              value={p("qtdPavimentos")}
            />
            <FieldRow label="Metragem da Casa" value={formatMeasure(p("metragemCasa"), "m²")} />
            {/* Item 272.20: a referência fixa da proposta (leitura e impressão) — não acompanha a Metragem da Casa editada */}
            {(() => {
              const estimate = formatPreDimEstimate({
                estimativaPreDimensionamento: p("estimativaPreDimensionamento"),
                areaUtilAmbientes: p("areaUtilAmbientes"),
                taxaCirculacao: p("taxaCirculacao"),
                taxaParedes: p("taxaParedes"),
              });
              return estimate ? <FieldRow label="Estimativa do pré-dimensionamento" value={estimate} /> : null;
            })()}
            <FieldRow
              label="Estilo Arquitetônico"
              value={p("estiloArquitetonico")}
            />
            <FieldRow
              label="Altura do Pé-Direito"
              value={formatMeasure(p("alturaPeDireito"), "m")}
            />
            <FieldRow
              label="Pé-Direito Duplo"
              value={p("peDireitoDuplo")}
              isBadge
            />
            {p("peDireitoDuplo") && (
              <FieldRow
                label="Ambiente com Pé-Direito Duplo"
                value={p("ambientePeDireitoDuplo")}
              />
            )}
          </div>
        </div>
      )}

      {/* ── NÍVEIS ──────────────────────────────────────────────────── */}
      {hasNiveisData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Home className="w-4 h-4 text-primary-500" />}
            title="Níveis em relação à rua"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <FieldRow label="Nível da Casa" value={formatMeasure(n("nivelCasa"), "m")} />
            <FieldRow label="Nível da Garagem" value={formatMeasure(n("nivelGaragem"), "m")} />
            <FieldRow
              label="Nível da Área Gourmet"
              value={formatMeasure(n("nivelAreaGourmet"), "m")}
            />
            <FieldRow label="Nível do Deck" value={formatMeasure(n("nivelDeck"), "m")} />
            <FieldRow label="Nível do Jardim" value={formatMeasure(n("nivelJardim"), "m")} />
          </div>
        </div>
      )}

      {/* ── INSTALAÇÕES E INFRAESTRUTURA (BUG-2.5) ──────────────────── */}
      {hasInstalacoesData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Plug className="w-4 h-4 text-primary-500" />}
            title="Instalações e infraestrutura"
          />
          {INSTALACOES_GROUPS.map((g) => (
            <TagList
              key={g.key}
              title={g.label}
              items={g.items
                .filter((it) => instalacoes?.[g.key]?.[it.key] === true)
                .map((it) => it.label)}
            />
          ))}
          <CustomItemsList items={instalacoes.customItems} />
          <ObservacoesSection observacoes={instalacoes.observacoes} />
        </div>
      )}

      {/* ── AQUECIMENTO ─────────────────────────────────────────────── */}
      {hasAquecimentoData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Home className="w-4 h-4 text-primary-500" />}
            title="Aquecimento de água"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
            {data.sistemaAquecimento && data.sistemaAquecimento.length > 0 && (
              <div className="py-2">
                <span className="font-medium text-gray-700 text-sm block mb-1">
                  Sistemas:
                </span>
                {renderListItems(data.sistemaAquecimento)}
              </div>
            )}
            {data.sistemaAquecimentoCustom &&
              data.sistemaAquecimentoCustom.length > 0 && (
                <div className="py-2">
                  <span className="font-medium text-gray-700 text-sm block mb-1">
                    Sistemas Customizados:
                  </span>
                  {renderListItems(data.sistemaAquecimentoCustom)}
                </div>
              )}
          </div>
        </div>
      )}

      {/* ── CLIMATIZAÇÃO ────────────────────────────────────────────── */}
      {hasClimatizacaoData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Home className="w-4 h-4 text-primary-500" />}
            title="Climatização"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
            {data.climatizacao && data.climatizacao.length > 0 && (
              <div className="py-2">
                <span className="font-medium text-gray-700 text-sm block mb-1">
                  Sistemas:
                </span>
                {renderListItems(data.climatizacao)}
              </div>
            )}
            {data.climatizacaoCustom && data.climatizacaoCustom.length > 0 && (
              <div className="py-2">
                <span className="font-medium text-gray-700 text-sm block mb-1">
                  Sistemas Customizados:
                </span>
                {renderListItems(data.climatizacaoCustom)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── AUTOMAÇÃO ───────────────────────────────────────────────── */}
      {showAutomacao && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Cpu className="w-4 h-4 text-primary-500" />}
            title="Tecnologia e automação"
          />
          <div className="space-y-4">
            {automacao.nivelAutomacao && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                <FieldRow
                  label="Nível de Automação"
                  value={
                    nivelAutomacaoLabels[automacao.nivelAutomacao] ||
                    automacao.nivelAutomacao
                  }
                />
                {automacao.ecossistema && (
                  <FieldRow
                    label="Ecossistema"
                    value={
                      ecossistemaLabels[automacao.ecossistema] ||
                      automacao.ecossistema
                    }
                  />
                )}
              </div>
            )}

            {selectedAutomacaoItems.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2">
                  Itens para Automação
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {selectedAutomacaoItems.map((categoryGroup) => (
                    <div key={categoryGroup.category} className="py-1">
                      <span className="v-tags-title text-xs font-semibold text-gray-700 block mb-1">
                        {categoryGroup.category}:
                      </span>
                      <ul className="v-tags-list list-disc list-inside text-sm text-gray-600 space-y-0.5 ml-2">
                        {categoryGroup.items.map((item, idx) => (
                          <li key={idx} className="v-tag">{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedFormasControle.length > 0 && (
              <div>
                <h4 className="v-tags-title text-sm font-medium text-gray-700 mb-2">
                  Formas de Controle
                </h4>
                <ul className="v-tags-list list-disc list-inside text-sm text-gray-600 space-y-0.5 ml-2">
                  {selectedFormasControle.map((item, idx) => (
                    <li key={idx} className="v-tag">{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedInfraestrutura.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2">
                  Infraestrutura Técnica
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  {selectedInfraestrutura.map((categoryGroup) => (
                    <div key={categoryGroup.category} className="py-1">
                      <span className="v-tags-title text-xs font-semibold text-gray-700 block mb-1">
                        {categoryGroup.category}:
                      </span>
                      <ul className="v-tags-list list-disc list-inside text-sm text-gray-600 space-y-0.5 ml-2">
                        {categoryGroup.items.map((item, idx) => (
                          <li key={idx} className="v-tag">{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {automacaoCustomItems.length > 0 && (
              <div>
                <h4 className="v-tags-title text-sm font-medium text-gray-700 mb-2">
                  Itens Personalizados
                </h4>
                <ul className="v-tags-list list-disc list-inside text-sm text-gray-600 space-y-0.5 ml-2">
                  {automacaoCustomItems.map((item: any, idx: number) => (
                    <li key={item.id || idx} className="v-tag">{item.nome}</li>
                  ))}
                </ul>
              </div>
            )}

            {automacao.observacoesTecnicas && (
              <ObservacoesSection observacoes={automacao.observacoesTecnicas} />
            )}
          </div>
        </div>
      )}

      {/* ── ELEMENTOS TÉCNICOS ──────────────────────────────────────── */}
      {hasElementosTecnicosData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Home className="w-4 h-4 text-primary-500" />}
            title="Elementos técnicos adicionais"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
            {data.elementosTecnicos && data.elementosTecnicos.length > 0 && (
              <div className="py-2">
                <span className="font-medium text-gray-700 text-sm block mb-1">
                  Elementos:
                </span>
                {renderListItems(data.elementosTecnicos)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── OBSERVAÇÕES GERAIS ──────────────────────────────────────── */}
      {showObservacoes && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<Home className="w-4 h-4 text-primary-500" />}
            title="Observações gerais"
          />
          <p className="text-sm text-gray-600 whitespace-pre-wrap">
            {data.observacoes}
          </p>
        </div>
      )}
      {/* ── NECESSIDADES ESPECÍFICAS / ELEMENTOS EXTRAS ───────────────────────── */}
      {hasElementosExtrasData && (
        <div className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
          <SectionTitle
            icon={<PlusSquare className="w-4 h-4 text-primary-500" />}
            title="Necessidades específicas"
          />
          <div className="space-y-4">
            {(data.elementosExtras || [])
              .filter((it: any) => it && it.ativo !== false)
              .map((amb: any) => (
                <div
                  key={amb.id || amb.nome}
                  className="bg-white rounded-lg p-3 border border-gray-100"
                >
                  <h4 className="text-sm font-medium text-gray-800 mb-2">
                    {amb.nome}
                  </h4>
                  <CustomItemsList items={amb.customItems || []} />
                  <ObservacoesSection observacoes={amb.observacoes || ""} />
                </div>
              ))}

            {(data.ambientesCustomizados || [])
              .filter((it: any) => it && it.ativo !== false)
              .map((amb: any) => (
                <div
                  key={amb.id || amb.nome}
                  className="bg-white rounded-lg p-3 border border-gray-100"
                >
                  <h4 className="text-sm font-medium text-gray-800 mb-2">
                    {amb.nome}
                  </h4>
                  <CustomItemsList items={amb.customItems || []} />
                  <ObservacoesSection observacoes={amb.observacoes || ""} />
                </div>
              ))}
          </div>
        </div>
      )}

    </CardColumns>
  );
};

export const IdentidadeEsteticaViewSection: React.FC<{
  data: any;
  visible?: CardVisible;
  /** `hiddenItems` do briefing: os elementos fixos escondidos no modelo ficam fora, como no formulário */
  hiddenItems?: string[];
}> = ({ data, visible = ALL_VISIBLE, hiddenItems }) => {
  if (!data) return null;

  // Item 300 (R4-30/R4-32): os mesmos cards e títulos do formulário — os 10 elementos fixos (menos os escondidos no
  // modelo), os elementos adicionais (`elementosExtras`, que a leitura não mostrava) e as observações gerais
  const hidden = new Set(Array.isArray(hiddenItems) ? hiddenItems : []);
  const elementos = ELEMENTOS_ESTETICOS.filter(
    (el) => !hidden.has(`identidadeEstetica.elementos.${el.id}`) && String(data[el.id] ?? "").trim() !== "",
  );
  const extras = visible("elementosAdicionais")
    ? (Array.isArray(data.elementosExtras) ? data.elementosExtras : []).filter(
        (el: any) => el && el.ativo !== false && (String(el.nome ?? "").trim() || String(el.observacoes ?? "").trim()),
      )
    : [];
  // dados antigos (antes do briefing v2): lista `customItems` sem nome
  const legacyItems = visible("elementosAdicionais") && Array.isArray(data.customItems) ? data.customItems : [];
  const observacoes = visible("observacoes") && String(data.observacoes ?? "").trim() ? data.observacoes : "";

  if (elementos.length === 0 && extras.length === 0 && legacyItems.length === 0 && !observacoes) return null;

  const cardClass =
    "read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break";

  return (
    <CardColumns className="read-grid">
      {elementos.map((el) => (
        <div key={el.id} className={cardClass}>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">{labelFor(el.id)}</h3>
          <p className="text-sm text-gray-600 whitespace-pre-wrap">{data[el.id]}</p>
        </div>
      ))}

      {extras.map((el: any, index: number) => (
        <div key={el.id || index} className={cardClass}>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">{el.nome || "Elemento adicional"}</h3>
          {String(el.observacoes ?? "").trim() ? (
            <p className="text-sm text-gray-600 whitespace-pre-wrap">{el.observacoes}</p>
          ) : (
            <p className="text-sm text-gray-400 italic">Sem descrição</p>
          )}
        </div>
      ))}

      {legacyItems.map((item: any, index: number) => (
        <div key={`legado-${index}`} className={cardClass}>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            Elemento adicional {index + 1}
          </h3>
          {typeof item === "object" ? (
            <div className="space-y-2">
              {Object.entries(item).map(([key, value]) => (
                <div key={key}>
                  <span className="text-xs font-medium text-gray-500">
                    {key}:{" "}
                  </span>
                  <span className="text-sm text-gray-600">
                    {String(value)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-600">{String(item)}</p>
          )}
        </div>
      ))}

      {observacoes && (
        <div className={cardClass}>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            Observações gerais
          </h3>
          <p className="text-sm text-gray-600 whitespace-pre-wrap">
            {observacoes}
          </p>
        </div>
      )}
    </CardColumns>
  );
};

export const QuestionarioViewSection: React.FC<{ data: any }> = ({ data }) => {
  if (!data) return null;

  const perguntas = data.perguntas || [];

  if (perguntas.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="text-center text-gray-500">
          <HelpCircle className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>Nenhuma pergunta adicionada ao questionário</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {perguntas.map((pergunta: any, index: number) => (
        <div
          key={pergunta.id || index}
          className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 avoid-page-break"
        >
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
              <span className="text-sm font-semibold text-primary-600">
                {index + 1}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">
                {pergunta.pergunta}
              </h3>
              {pergunta.resposta ? (
                <p className="text-sm text-gray-600 whitespace-pre-wrap bg-gray-50 rounded-lg p-3">
                  {pergunta.resposta}
                </p>
              ) : (
                <p className="text-sm text-gray-400 italic">Sem resposta</p>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
