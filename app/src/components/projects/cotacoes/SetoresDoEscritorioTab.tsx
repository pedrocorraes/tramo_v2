import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Info, Loader2, Pencil, Plus, Receipt, Trash2, X } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext.tsx';
import { usePlan } from '../../../contexts/PlanContext.tsx';
import { quoteSectorService } from '../../../services/quoteSectorService.ts';
import type { CotacaoSetor } from '../../../types/cotacoes.ts';
import UpgradeNotice from '../../plans/UpgradeNotice.tsx';
import { systemDialogs } from '../../../utils/systemDialogs.ts';
import { showToast } from '../../../utils/toasts.ts';
import { SUPPLIERS_MENU_PATH } from '../../../utils/clientsMenuLabel.ts';

// ============================================================================
// A lista de setores das Cotações (Item 305, Bloco 43; decisão do Pedro de 12/11/2026, que substitui os modelos de cotação):
// a aba "Cotações" de Processos e Templates. UMA lista por escritório — a de partida mais os setores criados (aqui ou pelo
// "+ Novo setor" de um projeto). Cada projeto mostra todos os setores dela (o que o projeto não precisa, oculta-se nele) e
// ela é também a lista de tipos dos fornecedores. A gestão ordena, renomeia (o nome muda em todo lugar: o projeto e o
// fornecedor guardam o setor pelo id), cria e tira um setor que nada usa — em uso, a tela diz onde e não tira. Este
// componente guarda o estado e fala com o quoteSectorService. Só a gestão chega aqui (a página é manager+; o banco também
// só deixa a gestão). Antes do Bloco 43, o aviso calmo; sem Cotações no plano (Basic), o cadeado.
// ============================================================================

interface Props {
  /** a página pergunta antes de trocar de aba com um nome sendo editado */
  onDirtyChange?: (dirty: boolean) => void;
}

const campo = 'flex-1 min-w-0 px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none';

const SetoresDoEscritorioTab: React.FC<Props> = ({ onDirtyChange }) => {
  const { isLoading: authLoading } = useAuth();
  const plan = usePlan();
  const [setores, setSetores] = useState<CotacaoSetor[]>([]);
  const [naoAtivado, setNaoAtivado] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null);
  const [novo, setNovo] = useState('');
  const [salvando, setSalvando] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      const r = await quoteSectorService.listSetores();
      if (r.naoAtivado) { setNaoAtivado(true); return; }
      setNaoAtivado(false);
      // leitura que falhou nunca vira "não há nada": a tela mantém o que tinha e mostra o erro com "Tentar de novo"
      if (!r.success || !r.data) throw new Error(r.error || 'Não foi possível carregar a lista de setores.');
      setSetores(r.data);
      setCarregado(true);
    } catch (e) {
      console.error('❌ [setores das cotações]', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar a lista de setores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (!authLoading) loadData(); }, [authLoading, loadData]);

  const pararDeEditar = () => { setEditando(null); onDirtyChange?.(false); };

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novo.trim() || salvando) return;
    setSalvando(true);
    try {
      const r = await quoteSectorService.createSetor(novo);
      if (!r.success || !r.data) { await systemDialogs.alert(r.error || 'Não foi possível criar o setor.'); return; }
      setNovo('');
      showToast(`Setor "${r.data.name}" criado — aparece em todos os projetos.`);
      await loadData();
    } finally {
      setSalvando(false);
    }
  };

  const salvarNome = async () => {
    if (!editando || salvando) return;
    const atual = setores.find((s) => s.id === editando.id);
    if (!atual || editando.nome.trim() === atual.name) { pararDeEditar(); return; }
    setSalvando(true);
    try {
      const r = await quoteSectorService.renameSetor(editando.id, editando.nome);
      if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível renomear o setor.'); return; }
      pararDeEditar();
      showToast(`"${atual.name}" agora é "${r.data?.name ?? editando.nome.trim()}" — em todos os projetos e nos fornecedores.`);
      await loadData();
    } finally {
      setSalvando(false);
    }
  };

  /** sobe ou desce um setor (a ordem aparece igual em todos os projetos) */
  const mover = async (indice: number, delta: -1 | 1) => {
    const destino = indice + delta;
    if (destino < 0 || destino >= setores.length || salvando) return;
    const novaOrdem = [...setores];
    [novaOrdem[indice], novaOrdem[destino]] = [novaOrdem[destino], novaOrdem[indice]];
    setSetores(novaOrdem.map((s, i) => ({ ...s, position: i })));   // atualização otimista
    setSalvando(true);
    try {
      const r = await quoteSectorService.reordenar(novaOrdem);
      if (!r.success) await systemDialogs.alert(r.error || 'Não foi possível mudar a ordem.');
      await loadData();
    } finally {
      setSalvando(false);
    }
  };

  /** decisão 1: sai só o setor que nada usa; em uso, a tela diz onde e não tira */
  const tirar = async (setor: CotacaoSetor) => {
    if (salvando) return;
    const uso = await quoteSectorService.usoDoSetor(setor.id);
    if (!uso.success || !uso.data) { await systemDialogs.alert(uso.error || 'Não foi possível conferir o uso do setor.'); return; }
    const { cotacoes, projetos, fornecedores } = uso.data;
    if (cotacoes > 0 || fornecedores.length > 0) {
      const linhas: string[] = [];
      if (cotacoes > 0) linhas.push(`• ${cotacoes} ${cotacoes === 1 ? 'cotação' : 'cotações'} em: ${projetos.join(', ')}.`);
      if (fornecedores.length > 0) linhas.push(`• É tipo de ${fornecedores.length === 1 ? 'um fornecedor' : `${fornecedores.length} fornecedores`}: ${fornecedores.join(', ')}.`);
      await systemDialogs.alert(
        `O setor "${setor.name}" está em uso e não sai da lista:\n${linhas.join('\n')}\n\nPara tirá-lo, exclua antes essas cotações e tire o tipo desses fornecedores (${SUPPLIERS_MENU_PATH}). Se o setor só não serve a um projeto, oculte-o no projeto.`,
        { title: 'Setor em uso' },
      );
      return;
    }
    const ok = await systemDialogs.confirm(`Tirar "${setor.name}" da lista de setores? Ele some de todos os projetos (nenhum tem cotação nele).`, { title: 'Tirar setor', confirmLabel: 'Tirar', danger: true });
    if (!ok) return;
    setSalvando(true);
    try {
      const r = await quoteSectorService.deleteSetor(setor.id);
      if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível tirar o setor.'); await loadData(); return; }
      showToast(`Setor "${setor.name}" tirado da lista.`, 'info');
      await loadData();
    } finally {
      setSalvando(false);
    }
  };

  const titulo = (
    <div>
      <div className="flex items-center gap-2">
        <Receipt size={20} className="text-primary-600" />
        <h2 className="text-lg font-bold text-gray-900">Setores das cotações</h2>
      </div>
      <p className="text-sm text-gray-500 mt-1">
        A lista do escritório: cada projeto mostra todos os setores (o que o projeto não precisa, você oculta nele), e ela é também a lista de tipos dos fornecedores. Renomear muda o nome em todo lugar.
      </p>
    </div>
  );

  if (naoAtivado) {
    return (
      <div className="space-y-5 max-w-3xl">
        {titulo}
        <div className="flex items-start gap-3 p-4 bg-gray-50 border border-gray-200 rounded-xl text-gray-700">
          <Info size={18} className="shrink-0 mt-0.5 text-gray-400" />
          <div className="text-sm">
            <p className="font-semibold">Cotações ainda não ativadas neste banco.</p>
            <p className="text-xs text-gray-500 mt-0.5">A tela já está pronta; as Cotações passam a funcionar quando o banco for atualizado. Nada foi alterado.</p>
          </div>
        </div>
      </div>
    );
  }

  if (carregado && !plan.isLoading && !plan.has('project_quotes')) {
    return (
      <div className="space-y-5 max-w-3xl">
        {titulo}
        <UpgradeNotice feature="project_quotes" variant="block" />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      {titulo}
      {loading && !carregado ? (
        <div className="flex items-center justify-center gap-2 py-16 text-gray-400"><Loader2 size={20} className="animate-spin" /> Carregando…</div>
      ) : erro && !carregado ? (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{erro}</span>
          <button type="button" onClick={loadData} className="px-3 py-1.5 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700">Tentar de novo</button>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          {erro && (
            <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-3">
              <span>{erro} A tela mostra o que tinha sido carregado.</span>
              <button type="button" onClick={loadData} className="px-3 py-1 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700">Tentar de novo</button>
            </div>
          )}
          <ul className="divide-y divide-gray-100">
            {setores.map((s, i) => (
              <li key={s.id} className="flex items-center gap-2 px-4 py-2.5">
                <span className="w-6 text-xs text-gray-400 tabular-nums shrink-0">{i + 1}.</span>
                {editando?.id === s.id ? (
                  <>
                    <input
                      type="text"
                      value={editando.nome}
                      onChange={(e) => { setEditando({ id: s.id, nome: e.target.value }); onDirtyChange?.(true); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvarNome(); } if (e.key === 'Escape') pararDeEditar(); }}
                      maxLength={60}
                      autoFocus
                      aria-label={`Novo nome de ${s.name}`}
                      className={campo}
                    />
                    <button type="button" onClick={salvarNome} disabled={salvando || !editando.nome.trim()} title="Salvar o nome" aria-label="Salvar o nome" className="p-1.5 text-green-700 hover:bg-green-50 rounded-lg disabled:opacity-40"><Check size={16} /></button>
                    <button type="button" onClick={pararDeEditar} title="Cancelar" aria-label="Cancelar" className="p-1.5 text-gray-400 hover:bg-gray-100 rounded-lg"><X size={16} /></button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 min-w-0 text-sm text-gray-900 truncate" title={s.name}>{s.name}</span>
                    <button type="button" onClick={() => mover(i, -1)} disabled={i === 0 || salvando} title="Subir" aria-label={`Subir ${s.name}`} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg disabled:opacity-30"><ArrowUp size={14} /></button>
                    <button type="button" onClick={() => mover(i, 1)} disabled={i === setores.length - 1 || salvando} title="Descer" aria-label={`Descer ${s.name}`} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg disabled:opacity-30"><ArrowDown size={14} /></button>
                    <button type="button" onClick={() => setEditando({ id: s.id, nome: s.name })} disabled={salvando} title="Renomear" aria-label={`Renomear ${s.name}`} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg disabled:opacity-30"><Pencil size={14} /></button>
                    <button type="button" onClick={() => tirar(s)} disabled={salvando} title="Tirar da lista (só o setor que nada usa)" aria-label={`Tirar ${s.name} da lista`} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30"><Trash2 size={14} /></button>
                  </>
                )}
              </li>
            ))}
            {setores.length === 0 && <li className="px-4 py-6 text-sm text-gray-400 text-center">Nenhum setor na lista.</li>}
          </ul>
          <form onSubmit={criar} className="flex flex-col sm:flex-row gap-2 px-4 py-3 border-t border-gray-100 bg-gray-50/50">
            <input
              type="text"
              value={novo}
              onChange={(e) => setNovo(e.target.value)}
              placeholder="Novo setor — ex.: Serralheria, Paisagismo, Automação…"
              maxLength={60}
              aria-label="Nome do novo setor"
              className={campo}
            />
            <button type="submit" disabled={!novo.trim() || salvando} className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0">
              {salvando ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Novo setor
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default SetoresDoEscritorioTab;
