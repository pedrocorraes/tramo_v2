import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';
import { formatCurrency } from '../../../utils/currency.ts';
import { interpretarColagem, montarLinhasColadas, PAPEIS_COLUNA, type LinhaColada, type PapelColuna } from '../../../utils/cotacoesColar.ts';
import { totalDoItemInput } from '../../../utils/cotacoes.ts';

// Cotações do projeto (Item 305, Bloco 43): COLAR os itens de uma planilha. A pessoa cola o texto (tabulação, ponto-e-vírgula
// ou vírgula; a primeira linha pode ser cabeçalho), vê a PRÉVIA com o papel adivinhado de cada coluna (e troca, se
// errou), e só então insere. Componente burro: devolve as linhas prontas (onInserir). Regras em utils/cotacoesColar.ts.

interface Props {
  isOpen: boolean;
  /** quantos itens a cotação já tem (para a escolha "acrescentar ou substituir") */
  itensAtuais: number;
  onClose: () => void;
  onInserir: (linhas: LinhaColada[], substituir: boolean) => void;
}

const campo = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none';

const ColarItensModal: React.FC<Props> = ({ isOpen, itensAtuais, onClose, onInserir }) => {
  const [texto, setTexto] = useState('');
  const [papeis, setPapeis] = useState<PapelColuna[] | null>(null);
  const [substituir, setSubstituir] = useState(false);

  useEffect(() => { if (isOpen) { setTexto(''); setPapeis(null); setSubstituir(false); } }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  const interpretado = useMemo(() => (texto.trim() ? interpretarColagem(texto) : null), [texto]);
  // os papéis adivinhados valem até a pessoa trocar um
  const papeisAtuais = papeis && interpretado && papeis.length === interpretado.papeis.length ? papeis : interpretado?.papeis ?? null;
  const montado = useMemo(() => (interpretado && papeisAtuais ? montarLinhasColadas(interpretado.celulas, papeisAtuais) : null), [interpretado, papeisAtuais]);

  if (!isOpen) return null;

  const trocarPapel = (i: number, p: PapelColuna) => {
    if (!papeisAtuais) return;
    // um papel só numa coluna (menos "ignorar")
    const next = papeisAtuais.map((x, j) => (j === i ? p : (x === p && p !== 'ignorar' ? 'ignorar' : x)));
    setPapeis(next);
  };

  const inserir = () => {
    if (!montado || montado.linhas.length === 0) return;
    onInserir(montado.linhas, substituir);
    onClose();
  };

  const soma = montado ? montado.linhas.reduce((s, l) => s + (totalDoItemInput(l) ?? 0), 0) : 0;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[10010] p-2 sm:p-4" onClick={onClose}>
      <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-primary-50 rounded-lg text-primary-600 shrink-0"><ClipboardPaste size={18} /></div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-gray-800">Colar itens de uma planilha</h2>
              <p className="text-xs text-gray-400">Copie as linhas do Excel, do Google Planilhas ou do PDF e cole aqui. A primeira linha pode ser o cabeçalho.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <textarea
            value={texto}
            onChange={(e) => { setTexto(e.target.value); setPapeis(null); }}
            rows={5}
            className={`${campo} font-mono text-xs resize-y`}
            placeholder={'Descrição\tQtd\tUn\tValor unitário\tTotal\nCozinha\t1\tvb\t18.500,00\t18.500,00\nSuíte do casal\t1\tvb\t12.400,00\t12.400,00'}
            aria-label="Texto colado da planilha"
            autoFocus
          />

          {texto.trim() && !interpretado && <p className="text-sm text-gray-500">Nada para interpretar — cole pelo menos uma linha com a descrição do item.</p>}

          {interpretado && papeisAtuais && montado && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Prévia · {montado.linhas.length} {montado.linhas.length === 1 ? 'item' : 'itens'}
                  {interpretado.cabecalho ? ' · a primeira linha é o cabeçalho' : ' · sem cabeçalho'}
                  {montado.ignoradas > 0 ? ` · ${montado.ignoradas} ${montado.ignoradas === 1 ? 'linha ignorada' : 'linhas ignoradas'} (sem descrição ou rodapé "Total")` : ''}
                </p>
                <p className="text-xs text-gray-500">separado por {interpretado.separador === 'tab' ? 'tabulação' : interpretado.separador === ';' ? 'ponto-e-vírgula' : 'vírgula'}</p>
              </div>
              {interpretado.avisos.map((a) => <p key={a} className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{a}</p>)}
              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50">
                      {papeisAtuais.map((p, i) => (
                        <th key={i} className="px-2 py-1.5 text-left font-medium text-gray-600 min-w-[7rem]">
                          <select value={p} onChange={(e) => trocarPapel(i, e.target.value as PapelColuna)} className="w-full px-1.5 py-1 border border-gray-300 rounded bg-white text-gray-800 text-xs" aria-label={`Papel da coluna ${i + 1}`}>
                            {PAPEIS_COLUNA.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                          {interpretado.cabecalho && <span className="block mt-0.5 text-[10px] text-gray-400 truncate" title={interpretado.cabecalho[i]}>{interpretado.cabecalho[i] || '—'}</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {interpretado.celulas.slice(0, 12).map((l, li) => (
                      <tr key={li}>
                        {l.map((c, ci) => <td key={ci} className={`px-2 py-1 text-gray-700 ${papeisAtuais[ci] === 'ignorar' ? 'text-gray-400 line-through' : ''}`}>{c || <span className="text-gray-300">—</span>}</td>)}
                      </tr>
                    ))}
                    {interpretado.celulas.length > 12 && <tr><td colSpan={papeisAtuais.length} className="px-2 py-1 text-gray-400 italic">… e mais {interpretado.celulas.length - 12} linhas</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-600">Como vai entrar: {montado.linhas.slice(0, 3).map((l) => `${l.description}${l.quantity ? ` × ${l.quantity.toLocaleString('pt-BR')}${l.unit ? ` ${l.unit}` : ''}` : ''}${totalDoItemInput(l) !== null ? ` = ${formatCurrency(totalDoItemInput(l)!)}` : ' (sem valor)'}`).join(' · ')}{montado.linhas.length > 3 ? ' · …' : ''} — <span className="font-semibold tabular-nums">soma {formatCurrency(soma)}</span></p>
              {itensAtuais > 0 && (
                <label className="flex items-center gap-2 text-xs text-gray-700">
                  <input type="checkbox" checked={substituir} onChange={(e) => setSubstituir(e.target.checked)} className="rounded border-gray-300" />
                  Substituir os {itensAtuais} {itensAtuais === 1 ? 'item já lançado' : 'itens já lançados'} (desmarcado: os colados entram no fim da lista)
                </label>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 bg-gray-50/50 shrink-0">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors">Cancelar</button>
          <button type="button" onClick={inserir} disabled={!montado || montado.linhas.length === 0} className="px-5 py-2 bg-primary-600 text-white text-sm font-bold rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            Inserir {montado && montado.linhas.length > 0 ? `${montado.linhas.length} ${montado.linhas.length === 1 ? 'item' : 'itens'}` : 'itens'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ColarItensModal;
