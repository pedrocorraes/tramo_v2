import React from 'react';
import type { Cotacao } from '../../../types/cotacoes.ts';

// Cotações do projeto (Item 305, Bloco 43; decisão 18 do Pedro — texto livre, aprovado no protótipo v2): as linhas Prazo de entrega,
// Condição de pagamento e Frete no fim das duas comparações (por item e por cotação). Componente burro: recebe as
// cotações já na ordem das colunas e as classes da primeira coluna e das células da tabela onde entra.

interface Props {
  cotacoes: Cotacao[];
  thClassName: string;
  tdClassName: string;
}

const LINHAS: { rotulo: string; campo: 'prazo_entrega' | 'condicao_pagamento' | 'frete' }[] = [
  { rotulo: 'Prazo de entrega', campo: 'prazo_entrega' },
  { rotulo: 'Condição de pagamento', campo: 'condicao_pagamento' },
  { rotulo: 'Frete', campo: 'frete' },
];

const CotacoesCompararCondicoes: React.FC<Props> = ({ cotacoes, thClassName, tdClassName }) => (
  <>
    {LINHAS.map((l, i) => (
      <tr key={l.campo} className={i === 0 ? 'border-t-2 border-gray-200' : ''}>
        <th scope="row" className={thClassName}>{l.rotulo}</th>
        {cotacoes.map((c) => (
          <td key={c.id} className={`${tdClassName} text-xs`}>
            {c[l.campo] ? <span className="text-gray-800 whitespace-pre-wrap">{c[l.campo]}</span> : <span className="text-gray-400">—</span>}
          </td>
        ))}
      </tr>
    ))}
  </>
);

export default CotacoesCompararCondicoes;
