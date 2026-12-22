import React from 'react';
import { Home, Sofa, Shirt, Bath, Bed, PlusSquare } from 'lucide-react';
import { CatalogCardView } from './CatalogView.tsx';
import { CardColumns } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';
import { SectionTitle, CustomItemsList, ObservacoesSection, FieldRow } from './ViewHelpers';

/* Leitura e impressão geradas do catálogo (utils/briefingCatalog.ts) — os mesmos campos do formulário. */

const icon = (I: React.ComponentType<{ className?: string }>) => <I className="w-4 h-4 text-primary-500" />;
export const MezaninoViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['privativo.mezanino']} data={data} icon={icon(Home)} />;
export const EstarIntimoViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['privativo.estarIntimo']} data={data} icon={icon(Sofa)} />;
export const RoupariaViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['privativo.rouparia']} data={data} icon={icon(Shirt)} />;
export const BanheiroMasterViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['privativo.banheiro']} data={data} icon={icon(Bath)} />;
export const SuitePrincipalViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['privativo.suitePrincipal']} data={data} icon={icon(Bed)} />;

/** Dormitórios adicionais: um card por dormitório, campos do catálogo `privativo.dormitorio`. */
export const DormitoriosAdicionaisViewCard: React.FC<{ dormitorios: any[] }> = ({ dormitorios }) => {
  if (!dormitorios || dormitorios.length === 0) return null;
  return (
    <CardColumns>
      {dormitorios.map((dormitorio, index) => (
        <CatalogCardView
          key={dormitorio.id || index}
          card={CATALOG['privativo.dormitorio']}
          data={dormitorio}
          icon={icon(Bed)}
          title={dormitorio.nomeDormitorio || `Dormitório ${index + 1}`}
          extraRows={[{ label: 'Pavimento', value: dormitorio.pavimento || '' }]}
          chaveBase={dormitorio.id ? `privativo.dormitoriosAdicionais#${dormitorio.id}` : undefined}
        />
      ))}
    </CardColumns>
  );
};

export const AmbientesCustomizadosPrivativoViewCard: React.FC<{
  ambientes: any[];
}> = ({ ambientes }) => {
  if (!ambientes || ambientes.length === 0) return null;

  return (
    <CardColumns>
      {ambientes.filter((a: any) => a?.ativo !== false).map((ambiente: any) => (
        <div
          key={ambiente.id}
          className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break"
        >
          <SectionTitle
            icon={<PlusSquare className="w-5 h-5 text-primary-500" />}
            title={ambiente.nome}
          />
          {ambiente.area !== undefined && ambiente.area !== null && ambiente.area !== '' && (
            <FieldRow label="Área" value={`${ambiente.area} m²`} />
          )}
          {ambiente.itens && ambiente.itens.length > 0 && (
            <div className="space-y-2 mb-4">
              <h4 className="v-tags-title font-medium text-gray-700 text-sm">Itens:</h4>
              <ul className="v-tags-list list-disc list-inside text-sm text-gray-600 space-y-1">
                {ambiente.itens.map((item: string, index: number) => (
                  <li key={index} className="v-tag">{item}</li>
                ))}
              </ul>
            </div>
          )}
          <CustomItemsList items={ambiente.customItems} chaveBase={`privativo.ambientesCustomizados#${ambiente.id}`} />
          <ObservacoesSection observacoes={ambiente.observacoes} />
        </div>
      ))}
    </CardColumns>
  );
};
