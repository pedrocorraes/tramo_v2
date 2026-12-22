import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Droplets, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { FieldCard, INPUT_CLASS, MINI_CLASS, useBriefingField } from '../kit/index.ts';
import { KIT_BANHEIRO_KEY, KIT_BANHEIRO_PADRAO, KIT_CONDICOES, kitItemQuando, kitPadrao, newKitItemId, type KitCondicao, type KitItem } from '../../../utils/kitBanheiro.ts';

/**
 * KitBanheiroCard — Item 302 (Parte 5): o "Kit banheiro" do MODELO de briefing, só no construtor (setor Privativo, ao
 * lado do Banheiro privativo). Lista de Louças e metais que o escritório monta (`default_values.kitBanheiro`): nome,
 * quantidade, ordem (↑↓), lixeira, "+ Item do kit" e "Usar / Restaurar a lista sugerida". O briefing recebe a CÓPIA ao
 * nascer e a sincronia pré-lança o kit no card "Eletros e mobiliário" para cada banheiro do briefing, sem repetir o
 * que o briefing já detalha. Kit vazio = nada. O card não aparece no briefing (edição, leitura ou impressão).
 * "Aparece quando" (ajuste de 02/11/2026): o item só vai para o banheiro que tem o campo escolhido marcado, e acompanha
 * a quantidade dele (Cuba 2 = 2 torneiras; a quantidade do kit é por peça, ou por banheiro no "Sempre"); o item que o
 * escritório acrescenta nasce "Sempre".
 */
const isPadrao = (kit: KitItem[]) =>
  kit.length === KIT_BANHEIRO_PADRAO.length &&
  kit.every(
    (k, i) =>
      k.id === KIT_BANHEIRO_PADRAO[i].id &&
      k.nome === KIT_BANHEIRO_PADRAO[i].nome &&
      (k.quantidade ?? 1) === (KIT_BANHEIRO_PADRAO[i].quantidade ?? 1) &&
      kitItemQuando(k) === kitItemQuando(KIT_BANHEIRO_PADRAO[i]),
  );

/** a linha do kit: setas · nome · "Aparece quando" · quantidade · lixeira (o cabeçalho usa a mesma grade) */
const ROW_GRID = 'grid grid-cols-[auto_minmax(0,1fr)_minmax(0,9.5rem)_auto_1.75rem] items-center gap-2';

export const KitBanheiroCard: React.FC = () => {
  const f = useBriefingField();
  const raw = f.read(KIT_BANHEIRO_KEY);
  const kit: KitItem[] = Array.isArray(raw) ? raw : [];
  const [novo, setNovo] = useState('');
  const disabled = f.readOnly;

  const set = (list: KitItem[]) => f.updateFormData(KIT_BANHEIRO_KEY, list);
  const update = (id: string, patch: Partial<KitItem>) => set(kit.map((k) => (k.id === id ? { ...k, ...patch } : k)));
  const remove = (id: string) => set(kit.filter((k) => k.id !== id));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= kit.length) return;
    const next = [...kit];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };
  const add = () => {
    const nome = novo.trim();
    if (!nome) return;
    set([...kit, { id: newKitItemId(nome), nome, quantidade: 1, quando: 'sempre' }]);
    setNovo('');
  };

  return (
    <FieldCard
      title="Kit banheiro"
      icon={<Droplets size={18} />}
      size="md"
      summary={kit.length === 0 ? 'Kit vazio — nada é pré-lançado' : `${kit.length} ${kit.length === 1 ? 'item' : 'itens'} de Louças e metais`}
      bodyClassName="space-y-3"
    >
      <p className="text-xs text-gray-500">
        Louças e metais pré-lançados em "Eletros e mobiliário" para cada banheiro do briefing, no cômodo do banheiro, sem repetir o que o briefing já detalha (cuba, vaso,
        chuveiro…). Cada item vai só para o banheiro que tem o que está em "Aparece quando", na quantidade dele (2 cubas = o dobro dos itens da Cuba); "Sempre" = por banheiro. Vale para os briefings criados deste modelo daqui em diante.{' '}
        <span className="font-medium text-gray-600">Kit vazio = nada.</span>
      </p>

      {kit.length > 0 ? (
        <ul className="divide-y divide-gray-100 rounded-md border border-gray-200" data-kit-banheiro>
          <li className={`${ROW_GRID} bg-gray-50 px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-gray-400`} aria-hidden>
            <span />
            <span>Item</span>
            <span>Aparece quando</span>
            <span>Qtd.</span>
            <span />
          </li>
          {kit.map((k, i) => (
            <li key={k.id} className={`${ROW_GRID} px-2 py-1.5`} data-kit-item={k.id}>
              <span className="flex shrink-0 flex-col text-gray-300">
                <button type="button" onClick={() => move(i, -1)} disabled={disabled || i === 0} className="rounded p-0.5 hover:text-primary-600 disabled:opacity-30" title="Subir" aria-label={`Subir ${k.nome}`}>
                  <ArrowUp size={12} />
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={disabled || i === kit.length - 1} className="rounded p-0.5 hover:text-primary-600 disabled:opacity-30" title="Descer" aria-label={`Descer ${k.nome}`}>
                  <ArrowDown size={12} />
                </button>
              </span>
              <input
                type="text"
                value={k.nome}
                onChange={(e) => update(k.id, { nome: e.target.value })}
                disabled={disabled}
                aria-label="Nome do item do kit"
                className={`${INPUT_CLASS} min-w-0`}
              />
              <select
                value={kitItemQuando(k)}
                onChange={(e) => update(k.id, { quando: e.target.value as KitCondicao })}
                disabled={disabled}
                aria-label={`Aparece quando — ${k.nome}`}
                title={KIT_CONDICOES.find((c) => c.value === kitItemQuando(k))?.label}
                data-kit-quando
                className={`${MINI_CLASS} w-full min-w-0`}
              >
                {KIT_CONDICOES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <span className="inline-flex shrink-0 items-center gap-1">
                <span className="text-[10px] text-gray-400">×</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  inputMode="numeric"
                  value={k.quantidade ?? 1}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    update(k.id, { quantidade: Number.isNaN(n) || n < 1 ? 1 : n });
                  }}
                  disabled={disabled}
                  aria-label="Quantidade"
                  className={`${MINI_CLASS} w-12`}
                />
              </span>
              {!disabled ? (
                <button type="button" onClick={() => remove(k.id)} className="shrink-0 rounded-full p-1 text-gray-300 hover:bg-red-50 hover:text-red-500" title="Tirar do kit" aria-label={`Tirar ${k.nome} do kit`}>
                  <Trash2 size={13} />
                </button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-md border border-dashed border-gray-300 px-3 py-2 text-xs text-gray-500">Kit vazio: nenhum item de louças e metais é pré-lançado nos banheiros deste modelo.</p>
      )}

      {!disabled && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            placeholder="Ex.: Porta-escova"
            aria-label="Novo item do kit"
            className={`${INPUT_CLASS} w-48`}
          />
          <button
            type="button"
            onClick={add}
            disabled={!novo.trim()}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-500 hover:border-primary-400 hover:text-primary-700 disabled:opacity-50"
          >
            <Plus size={12} /> Item do kit
          </button>
          {!isPadrao(kit) && (
            <button
              type="button"
              onClick={() => set(kitPadrao())}
              className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-primary-700 hover:bg-primary-50"
              title="A lista inicial sugerida pelo Tramo"
            >
              <RotateCcw size={12} /> {kit.length === 0 ? 'Usar a lista sugerida' : 'Restaurar a lista sugerida'}
            </button>
          )}
        </div>
      )}
    </FieldCard>
  );
};

export default React.memo(KitBanheiroCard);
