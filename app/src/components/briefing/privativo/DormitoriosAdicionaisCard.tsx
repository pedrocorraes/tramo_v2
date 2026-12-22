import React from 'react';
import { BedDouble, Trash2 } from 'lucide-react';
import { CardColumns, BriefingFieldProvider, CatalogCardForm, useBriefingField } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';
import { systemDialogs } from '../../../utils/systemDialogs.ts';

interface DormitoriosAdicionaisCardProps {
  dormitorios: any[];
  onRemoveDormitorio: (dormitorioId: string) => void;
  /** Construtor: o dormitório-modelo grava aqui (o padrão dos dormitórios novos), nunca na lista de dormitórios */
  modelPath?: string;
}

const DORMITORIO = CATALOG['privativo.dormitorio'];

/** Item 300 (R4-33): onde o modelo guarda o dormitório-modelo (valores-padrão e campos ocultos dos dormitórios novos) */
export const DORMITORIO_MODELO_PATH = 'privativo.dormitorioModelo';
/** Antes do Item 300 o dormitório-modelo gravava como o 1º dormitório da lista — os ocultos ficavam com este prefixo */
const LEGACY_MODEL_PREFIX = 'privativo.dormitoriosAdicionais[0]';

/** Cópia de `obj` com `newValue` em `relativePath` (ex.: "banheiro.vaso.quantidade"); função = recebe o valor atual */
const setAtPath = (obj: any, relativePath: string, newValue: any) => {
  const target = { ...(obj || {}) };
  const parts = relativePath.split('.');
  let cursor: any = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    cursor[part] = cursor[part] && typeof cursor[part] === 'object' ? { ...cursor[part] } : {};
    cursor = cursor[part];
  }
  const last = parts[parts.length - 1];
  cursor[last] = typeof newValue === 'function' ? newValue(cursor[last]) : newValue;
  return target;
};

/** Um dormitório adicional: provider aninhado com paths relativos ao item da lista; campos do catálogo `privativo.dormitorio`. */
const DormitorioCard: React.FC<{
  dormitorio: any;
  index: number;
  dormitorios: any[];
  onRemove: (id: string) => void;
  modelPath?: string;
}> = ({ dormitorio, index, dormitorios, onRemove, modelPath }) => {
  const outer = useBriefingField();
  const absolutePath = modelPath || `privativo.dormitoriosAdicionais[${index}]`;

  // Grava no dormitório certo dentro da lista (path relativo, ex.: "banheiro.vaso.quantidade")
  const handleLocalUpdate = (relativePath: string, newValue: any) => {
    // Item 300 (R4-33): no construtor grava no dormitório-modelo — antes a primeira mudança criava um dormitório de
    // verdade ("Dormitório Modelo") na lista do modelo, e todo briefing novo nascia com ele
    if (modelPath) {
      outer.updateFormData(modelPath, setAtPath(outer.read(modelPath) || dormitorio, relativePath, newValue));
      return;
    }
    const saved: any[] = outer.read('privativo.dormitoriosAdicionais') || [];
    const newDormitorios = [...(saved.length ? saved : dormitorios)];
    newDormitorios[index] = setAtPath(newDormitorios[index], relativePath, newValue);
    outer.updateFormData('privativo.dormitoriosAdicionais', newDormitorios);
  };

  // Item 300 (R4-33): o que o modelo ocultou no dormitório-modelo fica oculto em TODOS os dormitórios do briefing
  const fromPrefix = (key: string, prefix: string, to: string) =>
    key.startsWith(`${prefix}.`) ? `${to}${key.slice(prefix.length)}` : null;
  const isItemHidden = (key: string) => {
    if (outer.isItemHidden(key)) return true;
    const other = modelPath
      ? fromPrefix(key, modelPath, LEGACY_MODEL_PREFIX) // modelos antigos: ocultos gravados no 1º dormitório
      : fromPrefix(key, absolutePath, DORMITORIO_MODELO_PATH);
    return !!other && outer.isItemHidden(other);
  };
  // No construtor, mostrar um oculto antigo (prefixo do 1º dormitório) tira as duas marcas
  const toggleHiddenItem = (key: string) => {
    const legacy = modelPath ? fromPrefix(key, modelPath, LEGACY_MODEL_PREFIX) : null;
    if (legacy && outer.isItemHidden(legacy)) {
      const list: string[] = outer.read('hiddenItems') || [];
      outer.updateFormData('hiddenItems', list.filter((k) => k !== legacy && k !== key));
      return;
    }
    outer.toggleHiddenItem(key);
  };

  const scope = {
    formData: dormitorio,
    updateFormData: handleLocalUpdate,
    hiddenPrefix: absolutePath,
    idPrefix: dormitorio.id,
    isItemHidden,
    toggleHiddenItem,
    // Item 302 (Parte 3): a chave dos itens deste dormitório é pelo id (o número na lista muda quando um dormitório sai)
    chavePrefix: modelPath ? undefined : `privativo.dormitoriosAdicionais#${dormitorio.id}`,
  };

  const nome = dormitorio.nomeDormitorio || `Dormitório ${index + 1}`;

  return (
    <BriefingFieldProvider value={scope}>
      <CatalogCardForm
        card={DORMITORIO}
        icon={<BedDouble size={18} />}
        hookBase={absolutePath}
        value={dormitorio}
        title={nome}
        titleInput={
          outer.isTemplateBuilder ? (
            <div>
              <span className="text-base font-semibold text-gray-800">Modelo de dormitório</span>
              <p className="text-xs text-gray-500">Configuração padrão dos dormitórios adicionais</p>
            </div>
          ) : (
            <div className="flex flex-col">
              <input
                type="text"
                value={dormitorio.nomeDormitorio || ''}
                onChange={(e) => handleLocalUpdate('nomeDormitorio', e.target.value)}
                disabled={outer.readOnly}
                className="w-full rounded border-none bg-transparent p-0 text-base font-semibold text-gray-800 placeholder:text-gray-400 focus:ring-0"
                placeholder={`Dormitório ${index + 1}`}
                aria-label="Nome do dormitório"
              />
              <input
                type="text"
                value={dormitorio.pavimento || ''}
                onChange={(e) => handleLocalUpdate('pavimento', e.target.value)}
                disabled={outer.readOnly}
                className="w-full rounded border-none bg-transparent p-0 text-xs text-gray-500 placeholder:text-gray-400 focus:ring-0"
                placeholder="Pavimento (ex.: térreo)"
                aria-label="Pavimento"
              />
            </div>
          )
        }
        headerExtra={
          !outer.isTemplateBuilder && !outer.readOnly ? (
            <button
              type="button"
              onClick={async () => {
                if (await systemDialogs.confirm(`Excluir "${nome}"? As respostas deste dormitório serão apagadas.`, { danger: true, confirmLabel: 'Excluir' })) onRemove(dormitorio.id);
              }}
              className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
              title="Excluir dormitório"
              aria-label="Excluir dormitório"
            >
              <Trash2 size={15} />
            </button>
          ) : undefined
        }
      />
    </BriefingFieldProvider>
  );
};

const DormitoriosAdicionaisCard: React.FC<DormitoriosAdicionaisCardProps> = ({ dormitorios, onRemoveDormitorio, modelPath }) => {
  if (!dormitorios || dormitorios.length === 0) return null;
  return (
    <CardColumns breakpoint="xl">
      {dormitorios.map((dormitorio: any, index: number) => (
        <DormitorioCard key={dormitorio.id} dormitorio={dormitorio} index={index} dormitorios={dormitorios} onRemove={onRemoveDormitorio} modelPath={modelPath} />
      ))}
    </CardColumns>
  );
};

export default React.memo(DormitoriosAdicionaisCard);
