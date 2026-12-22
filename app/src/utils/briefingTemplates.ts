/**
 * briefingTemplates.ts — Utilitário de Máscara de Templates de Briefing
 *
 * Etapa 10 da migração de templates de briefing (ver tramo_roadmap.md, Item
 * "6 (briefing_templates)", e tramo_db_changelog.md, Item 139) — este arquivo
 * chegou a centralizar a lista de templates padrão e as funções de carga a
 * partir de `localStorage` (`DEFAULT_BRIEFING_TEMPLATES`, `loadBriefingTemplates`,
 * `loadFullBriefingTemplate`, `loadAllTemplatesRaw`). Removidas nesta etapa —
 * confirmado via grep completo em `src/` que nenhum componente as chamava mais
 * (Etapas 6-9 já tinham migrado todos os 4 consumidores reais pro banco via
 * `templateService`). Só sobra `applyTemplateMask`, ainda em uso ativo por
 * `ProposalBriefingCard.tsx` (Pré-Dimensionamento da Proposta).
 *
 * Importado por: ProposalBriefingCard.tsx (Máscara).
 */
import { DEFAULT_VISIBILITY } from '../types/briefingVisibility';
import { BriefingTemplate } from '../services/templateService';

// ============================================================================
// MASK — filtra o rascunho canônico com base na visibility do template
// ============================================================================

/**
 * Tipos mínimos necessários para a máscara (evita dependência circular com ProposalBriefingCard)
 */
interface MaskRoom {
    id: string;
    label: string;
    area: number | '';
    _included: boolean;
    isCustom?: boolean;
    canonicalKey?: string;
    subRooms?: MaskRoom[];
}
interface MaskSector {
    sectorKey: 'servico' | 'social' | 'privativo';
    label: string;
    rooms: MaskRoom[];
}

/**
 * Aplica a máscara do template ao rascunho canônico gerado por generateSmartDraft().
 *
 * REGRAS:
 * 1. Se visibility.sectorKey.canonicalKey === false → remove o room do sector.
 * 2. Se default_values.sectorKey.ambientesCustomizados existe → injeta rooms customizados.
 * 3. Usa optional chaining para ser crash-safe com templates mal formatados.
 *
 * IMPORTANTE: Nunca aplicar sobre rascunhos já salvos no banco (retroativo).
 *
 * Etapa 9 da migração de templates de briefing (ver tramo_roadmap.md, Item
 * "6 (briefing_templates)", e tramo_db_changelog.md, Item 139) — recebe agora
 * o `BriefingTemplate` real do banco (services/templateService.ts), não mais
 * o `LocalBriefingTemplate` de localStorage. `visibility` já é o mesmo
 * formato `BriefingVisibility` de antes (sem tradução); só `default_values`
 * mudou de nome (era `defaultValues`, camelCase, formato local).
 */
export const applyTemplateMask = (
    draft: MaskSector[],
    template: BriefingTemplate,
): MaskSector[] => {
    const vis = template.visibility ?? DEFAULT_VISIBILITY;

    return draft.map(sector => {
        const sectorVis = (vis as any)?.[sector.sectorKey] as Record<string, boolean> | undefined;

        // REGRA 1: Remove rooms cujo canonicalKey esteja marcado como false no template
        const filteredRooms = sector.rooms.filter(room => {
            if (!room.canonicalKey) return true; // rooms sem chave canônica sempre passam (ex: customizados existentes)
            if (!sectorVis) return true;          // se não há visibilidade para o setor, mantém tudo
            const visFlag = sectorVis[room.canonicalKey];
            return visFlag !== false;             // undefined = manter; false = remover
        });

        // REGRA 2: Injeta ambientes customizados definidos no template
        // (default_values, formato real do banco)
        const customEnvs: any[] = (template.default_values as any)?.[sector.sectorKey]?.ambientesCustomizados ?? [];
        const customRooms: MaskRoom[] = Array.isArray(customEnvs)
            ? customEnvs.map(env => ({
                id: crypto.randomUUID(),
                label: (env.nome || env.name || 'Ambiente') as string,
                area: '' as const,
                _included: false,
                isCustom: true,
            }))
            : [];

        return { ...sector, rooms: [...filteredRooms, ...customRooms] };
    });
};
