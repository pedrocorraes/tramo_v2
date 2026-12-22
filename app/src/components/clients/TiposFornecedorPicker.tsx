import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { chaveDoTipo, limparTipos } from '../../utils/cotacoesTipos.ts';

// Item 305, Bloco 43 (decisões do Pedro de 11 e 12/11/2026): o tipo do fornecedor é MÚLTIPLA ESCOLHA, com a LISTA DE
// SETORES das Cotações do escritório (o setor é o tipo), na ordem dela. Uma loja de modulados pode ser "Marcenaria/Modulado"
// e "Serralheria". Dá para digitar um tipo novo (ele entra na lista de setores ao salvar o fornecedor). Componente burro:
// recebe os nomes da lista e devolve os escolhidos (pelo nome; o serviço grava pelo id). Usado em Clientes › Fornecedores e
// no atalho "Novo fornecedor" da cotação.

interface Props {
  /** os nomes da lista de setores do escritório, na ordem dela */
  sugestoes: string[];
  /** os tipos escolhidos */
  value: string[];
  onChange: (tipos: string[]) => void;
  /** texto pequeno embaixo (opcional) */
  ajuda?: string;
  idPrefix?: string;
}

const TiposFornecedorPicker: React.FC<Props> = ({ sugestoes, value, onChange, ajuda, idPrefix = 'tipos' }) => {
  const [novo, setNovo] = useState('');
  const escolhidos = new Set(value.map(chaveDoTipo));
  // a lista na ordem dela; os escolhidos que não estão nela (um tipo digitado agora) aparecem no fim
  const opcoes = limparTipos([...sugestoes, ...value]);

  const alternar = (tipo: string) => {
    const k = chaveDoTipo(tipo);
    onChange(escolhidos.has(k) ? value.filter((t) => chaveDoTipo(t) !== k) : [...value, tipo]);
  };

  const acrescentar = () => {
    const nome = novo.trim().replace(/\s+/g, ' ');
    if (!nome) return;
    const k = chaveDoTipo(nome);
    const existente = opcoes.find((o) => chaveDoTipo(o) === k);
    if (!escolhidos.has(k)) onChange([...value, existente ?? nome]);
    setNovo('');
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipos do fornecedor">
        {opcoes.map((t) => {
          const on = escolhidos.has(chaveDoTipo(t));
          return (
            <button
              key={t}
              type="button"
              onClick={() => alternar(t)}
              aria-pressed={on}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-lg border transition-colors ${on ? 'bg-primary-50 border-primary-300 text-primary-700 font-medium' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}
            >
              {on && <Check size={12} />} {t}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 mt-2">
        <input
          id={`${idPrefix}-novo`}
          type="text"
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); acrescentar(); } }}
          placeholder="Outro tipo (digite e aperte Enter)"
          maxLength={60}
          className="flex-1 min-w-0 px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none"
          aria-label="Digitar um tipo novo"
        />
        <button type="button" onClick={acrescentar} disabled={!novo.trim()} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">
          <Plus size={12} /> Tipo
        </button>
      </div>
      {ajuda && <p className="text-[11px] text-gray-400 mt-1">{ajuda}</p>}
    </div>
  );
};

export default TiposFornecedorPicker;
