import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Loader2, Trash2, X } from 'lucide-react';
import { conviteService, type ConviteItem, type ConviteTarefa, type ConviteVinculos } from '../../services/conviteService.ts';
import { showToast } from '../../utils/toasts.ts';

// Bloco 60 (decisões do Pedro, 13/12/2026): a janela da lixeira do convite pendente. Lista as tarefas e os itens de checklist
// de que o convite é responsável (nome, projeto, datas), com "Copiar lista"; "Passar tudo para:" escolhe quem recebe — ou
// "Deixar sem responsável", só se nenhuma tarefa estiver agendada (a regra do Bloco 25). Quem passa e exclui, numa transação
// só, é a função do banco excluir_convite. Com horas em nome do convite, a exclusão é recusada.

export interface ConviteParaExcluir {
  id: string;
  nome: string;
  email: string;
}

export interface PessoaDestino {
  id: string;
  nome: string;
  /** o destino também pode ser outro convite pendente (por exemplo, o convite refeito com o e-mail certo) */
  pendente: boolean;
}

interface ExcluirConviteModalProps {
  convite: ConviteParaExcluir;
  pessoas: PessoaDestino[];
  onClose: () => void;
  onExcluido: (conviteId: string) => void;
}

const NINGUEM = '__ninguem__';

// O separador é " · " (não o travessão, que aparece nos nomes de projeto: "Casa Toledo — Granja Viana"); o mesmo texto na
// janela e no "Copiar lista" (pedido do Pedro, 13/12/2026).
const SEP = ' · ';

/** "agendada para 15/12/2026" (ou "15/12/2026 a 18/12/2026"), "agendada (sem data)" quando só há agendamento, ou "sem data" */
const agendaDaTarefa = (t: ConviteTarefa): string =>
  t.datas ? `agendada para ${t.datas}` : t.agendada ? 'agendada (sem data)' : 'sem data';

const linhaDaTarefa = (t: ConviteTarefa): string =>
  [t.nome, t.projeto, agendaDaTarefa(t), ...(t.concluida ? ['concluída'] : [])].join(SEP);

const linhaDoItem = (i: ConviteItem): string => [`"${i.nome}"`, `na tarefa "${i.tarefa}"`, i.projeto].join(SEP);

const textoDaLista = (convite: ConviteParaExcluir, v: ConviteVinculos): string => {
  const linhas = [`Convite de ${convite.nome} (${convite.email})`];
  if (v.tarefas.length) {
    linhas.push('', `Tarefas (${v.tarefas.length}):`);
    v.tarefas.forEach((t) => linhas.push(`- ${linhaDaTarefa(t)}`));
  }
  if (v.itens.length) {
    linhas.push('', `Itens de checklist (${v.itens.length}):`);
    v.itens.forEach((i) => linhas.push(`- ${linhaDoItem(i)}`));
  }
  return linhas.join('\n');
};

const ExcluirConviteModal: React.FC<ExcluirConviteModalProps> = ({ convite, pessoas, onClose, onExcluido }) => {
  const [vinculos, setVinculos] = useState<ConviteVinculos | null>(null);
  const [erroLeitura, setErroLeitura] = useState<string | null>(null);
  const [destino, setDestino] = useState('');
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    conviteService.vinculos(convite.id).then((res) => {
      if (cancelado) return;
      if (res.success && res.data) setVinculos(res.data);
      else setErroLeitura(res.error || 'Não foi possível conferir as tarefas e os itens deste convite.');
    });
    return () => { cancelado = true; };
  }, [convite.id]);

  const temVinculos = !!vinculos && (vinculos.tarefas.length > 0 || vinculos.itens.length > 0);
  const agendadas = useMemo(() => (vinculos ? vinculos.tarefas.filter((t) => t.agendada).length : 0), [vinculos]);
  const destinos = useMemo(() => pessoas.filter((p) => p.id !== convite.id), [pessoas, convite.id]);
  // a leitura que falhou nunca vira "não há nada": sem a lista, o botão fica desligado
  const podeConfirmar = !!vinculos && !busy && vinculos.horas === 0 && (!temVinculos || destino !== '');

  const copiar = async () => {
    if (!vinculos) return;
    try {
      await navigator.clipboard.writeText(textoDaLista(convite, vinculos));
      showToast('Lista copiada.');
    } catch {
      showToast('Não foi possível copiar a lista.', 'error');
    }
  };

  const confirmar = async () => {
    if (!vinculos || !podeConfirmar) return;
    setBusy(true);
    setErro(null);
    const novo = !temVinculos || destino === NINGUEM ? null : destino;
    const res = await conviteService.excluir(convite.id, novo, temVinculos);
    setBusy(false);
    if (!res.success) { setErro(res.error || 'Não foi possível excluir o convite.'); return; }
    const para = novo ? destinos.find((p) => p.id === novo)?.nome : null;
    showToast(temVinculos ? (para ? `Convite excluído. As tarefas e os itens passaram para ${para}.` : 'Convite excluído. As tarefas e os itens ficaram sem responsável.') : 'Convite excluído.');
    onExcluido(convite.id);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" data-excluir-convite>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Trash2 size={18} className="text-red-600" /> Excluir convite</h3>
          <button type="button" onClick={onClose} disabled={busy} className="p-1 text-gray-400 hover:text-gray-600 rounded" aria-label="Fechar"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          <p className="text-sm text-gray-700">
            Excluir o convite de <strong>{convite.nome}</strong> ({convite.email})? O link do convite deixa de valer. Dá para convidar de novo depois.
          </p>

          {!vinculos && !erroLeitura && (
            <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Conferindo as tarefas e os itens…</p>
          )}
          {erroLeitura && <p className="text-sm text-red-600" data-excluir-convite-erro-leitura>{erroLeitura} Feche e tente de novo.</p>}

          {vinculos && vinculos.horas > 0 && (
            <p className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800" data-excluir-convite-horas>
              O convite de {convite.nome} não pode ser excluído: {vinculos.horas === 1 ? 'há 1 registro de horas' : `há ${vinculos.horas} registros de horas`} em nome desta pessoa. Apague esses registros na tarefa e exclua de novo.
            </p>
          )}

          {vinculos && temVinculos && vinculos.horas === 0 && (
            <>
              <div className="rounded-lg border border-gray-200">
                <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 bg-gray-50 rounded-t-lg">
                  <p className="text-xs font-bold text-gray-700">
                    {vinculos.tarefas.length === 1 ? '1 tarefa' : `${vinculos.tarefas.length} tarefas`} e {vinculos.itens.length === 1 ? '1 item de checklist' : `${vinculos.itens.length} itens de checklist`} com {convite.nome}
                  </p>
                  <button type="button" onClick={copiar} className="flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700" data-excluir-convite-copiar>
                    <Copy size={12} /> Copiar lista
                  </button>
                </div>
                <ul className="max-h-48 overflow-y-auto custom-scrollbar divide-y divide-gray-100 text-xs text-gray-700" data-excluir-convite-lista>
                  {vinculos.tarefas.length > 0 && (
                    <li className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase text-gray-500">Tarefas ({vinculos.tarefas.length})</li>
                  )}
                  {vinculos.tarefas.map((t) => (
                    <li key={t.id} className="px-3 py-2">
                      <span className="font-medium text-gray-900">{t.nome}</span>
                      <span className="text-gray-500">{SEP}{t.projeto}{SEP}</span>
                      <span className={t.agendada ? 'font-medium text-amber-700' : 'text-gray-500'}>{agendaDaTarefa(t)}</span>
                      {t.concluida && <span className="text-gray-500">{SEP}concluída</span>}
                    </li>
                  ))}
                  {vinculos.itens.length > 0 && (
                    <li className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase text-gray-500">Itens de checklist ({vinculos.itens.length})</li>
                  )}
                  {vinculos.itens.map((i) => (
                    <li key={i.id} className="px-3 py-2">
                      <span className="font-medium text-gray-900">"{i.nome}"</span>
                      <span className="text-gray-500">{SEP}na tarefa "{i.tarefa}"{SEP}{i.projeto}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <label className="block text-xs font-bold text-gray-600">
                Passar tudo para:
                <select
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  disabled={busy}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  data-excluir-convite-destino
                >
                  <option value="">Escolha quem recebe</option>
                  {destinos.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.pendente ? ' · convite pendente' : ''}</option>)}
                  <option value={NINGUEM} disabled={agendadas > 0}>Deixar sem responsável{agendadas > 0 ? ' (indisponível: há tarefa agendada)' : ''}</option>
                </select>
              </label>
              {agendadas > 0 && (
                <p className="text-xs text-gray-500">
                  {agendadas === 1 ? 'Há 1 tarefa agendada' : `Há ${agendadas} tarefas agendadas`}: tarefa agendada precisa de responsável, então tudo passa para uma pessoa.
                </p>
              )}
            </>
          )}

          {erro && <p className="text-sm text-red-600 font-medium" data-excluir-convite-erro>{erro}</p>}
        </div>

        <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-100 bg-gray-50 rounded-b-xl">
          <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 text-sm font-medium border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-100 disabled:opacity-50">Cancelar</button>
          <button
            type="button"
            disabled={!podeConfirmar}
            onClick={confirmar}
            className="flex items-center gap-2 px-4 py-2 text-sm font-bold bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
            data-excluir-convite-confirmar
          >
            {busy && <Loader2 size={14} className="animate-spin" />} Excluir convite
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExcluirConviteModal;
