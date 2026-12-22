import React from 'react';
import { PackageCheck } from 'lucide-react';
import { useBriefingField } from './BriefingFieldContext.tsx';

/**
 * JaPossuiToggle — Item 302 (Parte 3): a marca "já possui" no fim de um chip MARCADO de campo com família (Eletro,
 * Mobiliário, Louças e metais e "Só se já possui"). Cinza e apagado = não tem; na cor do escritório = o cliente já
 * possui (o card "Eletros e mobiliário" mostra o selo e a leitura/impressão o texto "(já possui)"). Nos "Só se já
 * possui" (a marcenaria) é esta marca que faz o item ir para o card. Grava `data.jaPossui[chave]` pela chave do item
 * (`f.chaveFor(path)`). Não aparece no construtor do modelo (o "já possui" é do cliente, não do modelo); em leitura
 * (Colaborador) aparece só quando ligado, sem clique. Área de toque de 32 px, sem mudar a altura do chip.
 */
export const JaPossuiToggle: React.FC<{ path: string; soSe?: boolean; className?: string }> = ({ path, soSe, className }) => {
  const f = useBriefingField();
  if (f.isTemplateBuilder || !f.toggleJaPossui) return null;
  const chave = f.chaveFor(path);
  const on = f.isJaPossui(chave);
  if (f.readOnly && !on) return null;
  const title = on
    ? `O cliente já possui${soSe ? ' — vai para Eletros e mobiliário' : ''}${f.readOnly ? '' : ' (clique para desmarcar)'}`
    : soSe
      ? 'O cliente já possui? Marque para ir para Eletros e mobiliário'
      : 'O cliente já possui? Marque se já tem';
  return (
    <button
      type="button"
      disabled={f.readOnly}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        f.toggleJaPossui?.(chave);
      }}
      aria-pressed={on}
      aria-label={on ? 'Já possui — desmarcar' : 'Marcar como já possui'}
      data-ja-possui={on ? 'true' : 'false'}
      title={title}
      className={`-my-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
        on ? 'text-primary-600' : 'text-gray-300 hover:text-gray-500'
      } ${f.readOnly ? 'cursor-default' : ''} ${className || ''}`}
    >
      <PackageCheck size={13} aria-hidden />
    </button>
  );
};

export default JaPossuiToggle;
