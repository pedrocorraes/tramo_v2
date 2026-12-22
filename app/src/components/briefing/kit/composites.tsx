import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useBriefingField } from './BriefingFieldContext.tsx';
import { ChoiceChips } from './ChoiceChips.tsx';
import { Group, Check, CheckGroup, Measure, MINI_CLASS } from './fields.tsx';
import { ILHA_FUNCOES, getFuncoes } from '../../../utils/briefingCompat.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { CAMA_TIPOS_DORM } from '../../../utils/briefingCatalog.ts';
import { JaPossuiToggle } from './JaPossuiToggle.tsx';
import { CUBA_LAVATORIO_KEY, cubaLavatorio, cubaLavatorioTextos } from '../../../utils/lavatorioExterno.ts';

/* Blocos compostos do briefing, usados pelo catálogo (kinds ilha, aguaQuente, camas). */

/** Ilha / Península: função múltipla (BUG-2.1), mesa/balcão e medidas (BUG-2.6). Item 302 (ajuste 2): lugares digitados, 1–99. */
export const IlhaPeninsula: React.FC<{ path: string; label: string }> = ({ path, label }) => {
  const f = useBriefingField();
  const item = f.read(path);
  return (
    <CheckGroup label={label} path={path}>
      <ChoiceChips
        label="Função (pode marcar mais de uma)"
        options={ILHA_FUNCOES}
        multiple
        value={getFuncoes(item)}
        onChange={(next) => f.updateFormData(`${path}.funcoes`, next)}
        disabled={f.readOnly}
        className="basis-full"
      />
      <Check label="Incluir mesa/balcão" path={`${path}.incluirMesaBalcao`} />
      {item?.incluirMesaBalcao && (
        <>
          <Measure inline label="Lugares" path={`${path}.lugares`} unit="lugares" seats placeholder="2" />
          <Measure inline label="Altura" path={`${path}.altura`} unit="cm" placeholder="90" />
        </>
      )}
    </CheckGroup>
  );
};

/** Grupo "Água quente" (dois booleanos, sem `ativo` próprio). Oculta-se como um bloco só. */
export const AguaQuenteGroup: React.FC<{ path: string; className?: string }> = ({ path, className }) => (
  <Group label={t('aguaQuente')} path={path} className={className}>
    <Check label={t('cuba')} path={`${path}.cuba`} hiddenPath={path} />
    <Check label={t('duchaHigienica')} path={`${path}.duchaHigienica`} hiddenPath={path} />
  </Group>
);

/** Camas de um dormitório: `<path>` = lista `[{ id, tipo, detalhes }]`. */
export const BedList: React.FC<{ path: string; /** Item 302: a marca "já possui" em cada cama */ marcaJaPossui?: boolean }> = ({ path, marcaJaPossui }) => {
  const f = useBriefingField();
  const [tipo, setTipo] = useState('');
  const [detalhes, setDetalhes] = useState('');
  const itens: any[] = f.read(path) || [];

  const add = () => {
    if (!tipo) return;
    f.updateFormData(path, [...itens, { id: Date.now().toString(), tipo, detalhes }]);
    setTipo('');
    setDetalhes('');
  };

  return (
    <>
      {itens.map((cama) => (
        <span key={cama.id} className="inline-flex items-center gap-1 rounded-full border border-primary-500 bg-primary-50 py-1 pl-2.5 pr-1 text-sm text-primary-800">
          {cama.tipo}
          {cama.detalhes && <span className="text-primary-500"> · {cama.detalhes}</span>}
          {marcaJaPossui && <JaPossuiToggle path={`${path}#${cama.id}`} />}
          {!f.readOnly && (
            <button
              type="button"
              onClick={() => f.updateFormData(path, itens.filter((c) => c.id !== cama.id))}
              className="rounded-full p-0.5 text-primary-400 hover:bg-red-50 hover:text-red-500"
              title="Remover cama"
              aria-label={`Remover cama ${cama.tipo}`}
            >
              <X size={12} />
            </button>
          )}
        </span>
      ))}
      {!f.readOnly && (
        <span className="inline-flex flex-wrap items-center gap-1">
          <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo da cama" className={MINI_CLASS}>
            <option value="">Tipo…</option>
            {CAMA_TIPOS_DORM.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={detalhes}
            onChange={(e) => setDetalhes(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            placeholder="Detalhes (ex.: box, baú…)"
            aria-label="Detalhes da cama"
            className={`${MINI_CLASS} w-44`}
          />
          <button
            type="button"
            onClick={add}
            disabled={!tipo}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-xs text-gray-500 hover:border-primary-400 hover:text-primary-700 disabled:opacity-50"
          >
            <Plus size={12} /> Cama
          </button>
        </span>
      )}
    </>
  );
};

/**
 * Item 302 (lavatório externo): com a Cuba e o Lavatório externo marcados no mesmo banheiro, a pergunta logo abaixo do
 * chip (não é janela). `base` = o objeto do banheiro (Banheiro social, Banheiro de apoio, e os do Privativo: o Banheiro
 * privativo, o da suíte e o dos dormitórios — com a Cuba 2, os textos dizem quantas). A resposta fica em
 * `<base>.cubaLavatorioExterno` e decide os itens do card (utils/lavatorioExterno.ts). Clicar de novo na resposta
 * marcada tira a resposta. No construtor de modelo não aparece (a resposta é de cada projeto).
 */
export const CubaLavatorioPergunta: React.FC<{ base: string }> = ({ base }) => {
  const f = useBriefingField();
  if (f.isTemplateBuilder) return null;
  const join = (k: string) => [base, k].filter(Boolean).join('.');
  if (f.shouldHide(join('cuba')) || f.shouldHide(join('lavatorioExterno'))) return null;
  const c = cubaLavatorio(f.read(base));
  if (!c.perguntar) return null;
  const textos = cubaLavatorioTextos(c.cubasMarcadas); // no Privativo a Cuba pode ser 2
  return (
    <ChoiceChips
      label={textos.pergunta}
      options={textos.opcoes}
      value={c.resposta}
      onChange={(next) => f.updateFormData(join(CUBA_LAVATORIO_KEY), next || null)}
      disabled={f.readOnly}
      className="basis-full"
    />
  );
};
