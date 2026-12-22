// Item 311: a cor do setor (office_sectors.color) em todo lugar onde o setor aparece — uma bolinha ao lado do nome.
// O atalho do tema ("theme:1" a "theme:4") é resolvido na hora pela regra de utils/sectorColor.ts (o mesmo das abas
// do Escritório); setor sem cor, nada.
import React from 'react';
import { resolveSectorColor } from '../../utils/sectorColor.ts';

interface SectorDotProps {
  /** a cor gravada no setor (hex ou atalho do tema) */
  color?: string | null;
  /** diâmetro em px (padrão 8) */
  size?: number;
  className?: string;
}

const SectorDot: React.FC<SectorDotProps> = ({ color, size = 8, className = '' }) => {
  const hex = resolveSectorColor(color);
  if (!hex) return null;
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 rounded-full ${className}`}
      style={{ width: size, height: size, backgroundColor: hex }}
    />
  );
};

export default SectorDot;
