import React from 'react';
import { Box, Trash2 } from 'lucide-react';
import { CardColumns, FieldCard, Group, CustomItems, Notes, useBriefingField, Measure } from './kit/index.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';

interface AmbientesCustomizadosCardProps {
    ambientes: any[];
    updateCustomEnvironment: (id: string, field: string, value: any) => void;
    removeCustomEnvironment: (id: string) => void;
    /** Setor dono da lista (`servico`, `social`, `privativo`, `geral`, `fachada`). */
    sectionKey: string;
    itemLabel?: string;
    placeholderText?: string;
    /** Card "Adicionar…" (UniversalAddCard), colocado na mesma grade. */
    addCard?: React.ReactNode;
}

/**
 * Ambientes/elementos criados pelo usuário: um FieldCard por item, na grade
 * do setor. A lista pode se chamar `ambientesCustomizados` ou `elementosExtras`.
 */
const AmbientesCustomizadosCard: React.FC<AmbientesCustomizadosCardProps> = ({
    ambientes,
    updateCustomEnvironment,
    removeCustomEnvironment,
    sectionKey,
    itemLabel = 'Nome do ambiente',
    placeholderText = 'Detalhes sobre este ambiente…',
    addCard,
}) => {
    const f = useBriefingField();
    const sectionData = f.formData?.[sectionKey];
    const arrayKey = sectionData?.ambientesCustomizados ? 'ambientesCustomizados' : 'elementosExtras';
    const targetArray: any[] = sectionData?.[arrayKey] || [];

    return (
        <CardColumns breakpoint="lg">
            {ambientes?.map((ambiente: any) => {
                const realIndex = targetArray.findIndex((a: any) => a.id === ambiente.id);
                const basePath = `${sectionKey}.${arrayKey}[${realIndex}]`;
                const isActive = ambiente.ativo !== false;

                return (
                    <FieldCard
                        key={ambiente.id}
                        title={ambiente.nome}
                        icon={<Box size={18} />}
                        active={isActive}
                        onToggleActive={(c) => updateCustomEnvironment(ambiente.id, 'ativo', c)}
                        value={ambiente}
                        titleInput={
                            f.isTemplateBuilder ? (
                                <input
                                    type="text"
                                    value={ambiente.nome}
                                    onChange={(e) => updateCustomEnvironment(ambiente.id, 'nome', e.target.value)}
                                    className="w-full border-none bg-transparent p-0 text-base font-semibold text-gray-800 focus:ring-0"
                                    placeholder={itemLabel}
                                    aria-label={itemLabel}
                                />
                            ) : undefined
                        }
                        headerExtra={
                            !f.readOnly ? (
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const msg = f.isTemplateBuilder
                                            ? `Remover "${ambiente.nome}" do modelo?`
                                            : `Excluir "${ambiente.nome}"? As respostas deste ambiente serão apagadas.`;
                                        if (await systemDialogs.confirm(msg, { danger: true, confirmLabel: f.isTemplateBuilder ? 'Remover' : 'Excluir' })) removeCustomEnvironment(ambiente.id);
                                    }}
                                    className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                    title={f.isTemplateBuilder ? 'Remover do modelo' : 'Excluir'}
                                    aria-label={`Excluir ${ambiente.nome}`}
                                >
                                    <Trash2 size={15} />
                                </button>
                            ) : undefined
                        }
                    >
                        {/* Item 271.15 (#55): área do ambiente personalizado */}
                        <Measure inline label="Área" path={`${basePath}.area`} unit="m²" numeric placeholder="0" widthClass="w-24" />
                        <Group>
                            <CustomItems path={`${basePath}.customItems`} />
                        </Group>
                        <Notes path={`${basePath}.observacoes`} placeholder={placeholderText.replace('ambiente', ambiente.nome)} />
                    </FieldCard>
                );
            })}
            {addCard}
        </CardColumns>
    );
};

export default React.memo(AmbientesCustomizadosCard);
