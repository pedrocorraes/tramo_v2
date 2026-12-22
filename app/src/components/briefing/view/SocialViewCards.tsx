import React from 'react';
import { Home, Sofa, UtensilsCrossed, Tv, FileText, Bath, MoveVertical, Flame, Droplets, PlusSquare } from 'lucide-react';
import { CatalogCardView } from './CatalogView.tsx';
import { CardColumns } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';
import { SectionTitle, CustomItemsList, ObservacoesSection, FieldRow } from './ViewHelpers';

/* Leitura e impressão geradas do catálogo (utils/briefingCatalog.ts) — os mesmos campos do formulário. */

const icon = (I: React.ComponentType<{ className?: string }>) => <I className="w-4 h-4 text-primary-500" />;
export const HallEntradaViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.hallEntrada']} data={data} icon={icon(Home)} />;
export const SalaEstarViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.salaEstar']} data={data} icon={icon(Sofa)} />;
export const SalaJantarViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.salaJantar']} data={data} icon={icon(UtensilsCrossed)} />;
export const HomeTheaterViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.homeTheater']} data={data} icon={icon(Tv)} />;
export const EscritorioViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.escritorio']} data={data} icon={icon(FileText)} />;
export const BanheiroSocialViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.banheiroSocial']} data={data} icon={icon(Bath)} />;
export const EscadaViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.escada']} data={data} icon={icon(MoveVertical)} />;
export const GourmetViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.gourmet']} data={data} icon={icon(Flame)} />;
export const AreaLazerViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['social.areaLazer']} data={data} icon={icon(Droplets)} />;

export const AmbientesCustomizadosSocialViewCard: React.FC<{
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
            icon={<PlusSquare className="w-4 h-4 text-primary-500" />}
            title={ambiente.nome}
          />
          {ambiente.area !== undefined && ambiente.area !== null && ambiente.area !== '' && (
            <FieldRow label="Área" value={`${ambiente.area} m²`} />
          )}
          {ambiente.itens && ambiente.itens.length > 0 && (
            <div className="space-y-1.5 mb-3">
              <h4 className="v-tags-title text-xs font-semibold text-gray-700">Itens:</h4>
              <ul className="v-tags-list list-disc list-inside text-xs text-gray-600 space-y-0.5">
                {ambiente.itens.map((item: string, index: number) => (
                  <li key={index} className="v-tag">{item}</li>
                ))}
              </ul>
            </div>
          )}
          <CustomItemsList items={ambiente.customItems} chaveBase={`social.ambientesCustomizados#${ambiente.id}`} />
          <ObservacoesSection observacoes={ambiente.observacoes} />
        </div>
      ))}
    </CardColumns>
  );
};
