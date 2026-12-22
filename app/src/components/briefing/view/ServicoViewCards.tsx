import React from 'react';
import { Car, Archive, Package, Shirt, ChefHat, Sun, Home, PlusSquare } from 'lucide-react';
import { CatalogCardView } from './CatalogView.tsx';
import { CardColumns } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';
import { SectionTitle, CustomItemsList, ObservacoesSection, FieldRow } from './ViewHelpers';

/* Leitura e impressão geradas do catálogo (utils/briefingCatalog.ts) — os mesmos campos do formulário. */

const icon = (I: React.ComponentType<{ className?: string }>) => <I className="w-4 h-4 text-primary-500" />;
export const GaragemViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['servico.garagem']} data={data} icon={icon(Car)} />;
export const DepositoViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['servico.deposito']} data={data} icon={icon(Archive)} />;
export const DespensaViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['servico.despensa']} data={data} icon={icon(Package)} />;
export const LavanderiaViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['servico.lavanderia']} data={data} icon={icon(Shirt)} />;
export const CozinhaViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['servico.cozinha']} data={data} icon={icon(ChefHat)} />;
export const PatioServicoViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['servico.patioServico']} data={data} icon={icon(Sun)} />;
export const DependenciaServicoViewCard: React.FC<{ data: any }> = ({ data }) => <CatalogCardView card={CATALOG['servico.dependenciaServico']} data={data} icon={icon(Home)} />;

export const AmbientesCustomizadosViewCard: React.FC<{ ambientes: any[] }> = ({ ambientes }) => {
  if (!ambientes || ambientes.length === 0) return null;

  return (
    <CardColumns>
      {ambientes.filter((a: any) => a?.ativo !== false).map((ambiente: any) => (
        <div key={ambiente.id} className="read-card bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] avoid-page-break">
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

          <CustomItemsList items={ambiente.customItems} chaveBase={`servico.ambientesCustomizados#${ambiente.id}`} />
          <ObservacoesSection observacoes={ambiente.observacoes} />
        </div>
      ))}
    </CardColumns>
  );
};
