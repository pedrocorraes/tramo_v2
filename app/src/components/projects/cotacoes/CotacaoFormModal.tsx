import React, { useEffect, useRef, useState } from 'react';
import { X, Receipt, Upload, Trash2, FileText, Image as ImageIcon, FileSpreadsheet, File as FileIcon, Loader2, Hourglass, CheckCircle2, UserPlus } from 'lucide-react';
import ValorInput from '../../finance/ValorInput.tsx';
import { systemDialogs } from '../../../utils/systemDialogs.ts';
import { localISODate } from '../../../utils/dateOnly.ts';
import { formatCurrency } from '../../../utils/currency.ts';
import { tamanhoArquivo } from '../../../utils/cotacoes.ts';
import { acceptAttribute, acceptedTypesLabel, checkUploadFile, type FileKind } from '../../../utils/fileAcceptance.ts';
import type { LinhaColada } from '../../../utils/cotacoesColar.ts';
import type { Cotacao, CotacaoArquivo, CotacaoArquivoNovo, CotacaoArquivoTipo, CotacaoFornecedor, CotacaoInput, CotacaoSetor } from '../../../types/cotacoes.ts';
import { ordenarFornecedoresParaSetor, tiposDoFornecedor } from '../../../utils/cotacoesTipos.ts';
import CotacaoItensEditor, { draftDeItem, draftParaInput, novaChave, totalDoDraft, type ItemDraft } from './CotacaoItensEditor.tsx';
import ColarItensModal from './ColarItensModal.tsx';
import NovoFornecedorForm from './NovoFornecedorForm.tsx';
import { SUPPLIERS_MENU_PATH } from '../../../utils/clientsMenuLabel.ts';

// Cotações do projeto (Item 305, Bloco 43): a janela de lançar ou editar UMA cotação. Fornecedor (sempre do cadastro —
// decisão 7; os do tipo do setor primeiro — decisão 2 de 12/11; o atalho "Novo fornecedor", com o setor da cotação já
// marcado como tipo — decisão 5 de 12/11), valor (ValorInput; com
// itens, o valor é a soma deles e o campo fica só leitura), a data do pedido e a da resposta, os ITENS cotados (linha a
// linha ou colados de uma planilha), prazo de entrega, condição de pagamento e frete (texto livre; o frete com atalhos),
// observações e o arquivo (do computador). Só o fornecedor e a data do pedido bastam: a cotação nasce "Aguardando
// resposta" e vira "Recebida" quando ganha valor, itens ou arquivo (decisão 17). Sem validade (decisão 12). O arquivo
// passa pela regra de arquivos do Tramo, o perfil 'cotacoes' (decisão 8: PDF, imagem, .xlsx e .docx; o tipo conferido
// pelo conteúdo; macro e formato antigo do Office recusados; até 25 MB, o limite do bucket), com a mensagem dela, e é
// enviado ao salvar (bucket project-files, pasta <projeto>/cotacoes/). Quem grava é a aba (onSave); aqui só a tela.

const MAX_BYTES = 25 * 1024 * 1024; // o mesmo limite do bucket project-files

interface Props {
  isOpen: boolean;
  /** o setor da cotação (da lista do escritório) */
  setor: CotacaoSetor | null;
  /** a lista de setores do escritório (os nomes dos tipos dos fornecedores) */
  setores: CotacaoSetor[];
  fornecedores: CotacaoFornecedor[];
  /** os nomes da lista de setores (os tipos do "Novo fornecedor") */
  tiposSugeridos: string[];
  /** editar: a cotação; lançar: null */
  initial: Cotacao | null;
  onClose: () => void;
  onSave: (input: CotacaoInput) => Promise<boolean>;
  /** o atalho "Novo fornecedor": devolve o criado (ou null, com a mensagem já mostrada) */
  onCriarFornecedor: (dados: { name: string; tipos: string[]; telefone: string | null }) => Promise<CotacaoFornecedor | null>;
}

/** o tipo da cotação a partir do que a regra de arquivos achou NO CONTEÚDO (não pelo nome) */
const tipoDoKind = (kind: FileKind): CotacaoArquivoTipo => {
  if (kind === 'pdf') return 'pdf';
  if (kind === 'xlsx') return 'planilha';
  if (kind === 'docx') return 'documento';
  if (kind === 'png' || kind === 'jpeg' || kind === 'gif' || kind === 'webp') return 'imagem';
  return 'outro';
};

const IconeArquivo: React.FC<{ tipo: CotacaoArquivoTipo }> = ({ tipo }) => {
  if (tipo === 'pdf' || tipo === 'documento') return <FileText size={16} />;
  if (tipo === 'imagem') return <ImageIcon size={16} />;
  if (tipo === 'planilha') return <FileSpreadsheet size={16} />;
  return <FileIcon size={16} />;
};

const campo = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none';

/** os atalhos do Frete (o campo continua livre) */
const FRETE_SUGESTOES = ['Incluso', 'À parte', 'Por conta do cliente', 'A combinar'];

const CotacaoFormModal: React.FC<Props> = ({ isOpen, setor, setores, fornecedores, tiposSugeridos, initial, onClose, onSave, onCriarFornecedor }) => {
  const setorNome = setor?.name ?? '';
  const [fornecedorSel, setFornecedorSel] = useState<string>('');
  const [valor, setValor] = useState<number | undefined>(undefined);
  const [pedidoEm, setPedidoEm] = useState('');
  const [recebidaEm, setRecebidaEm] = useState('');
  const [prazo, setPrazo] = useState('');
  const [condicao, setCondicao] = useState('');
  const [frete, setFrete] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [itens, setItens] = useState<ItemDraft[]>([]);
  const [colando, setColando] = useState(false);
  /** undefined = não mexeu no arquivo; null = tirou; objeto = o novo (enviado ao salvar) */
  const [arquivo, setArquivo] = useState<CotacaoArquivoNovo | null | undefined>(undefined);
  const [criandoFornecedor, setCriandoFornecedor] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [conferindoArquivo, setConferindoArquivo] = useState(false);
  const inputArquivoRef = useRef<HTMLInputElement>(null);
  /** a conferência do arquivo é assíncrona: só vale a resposta da última escolha, nesta abertura da janela */
  const escolhaRef = useRef(0);

  // abre com os dados da cotação (editar) ou limpo (lançar)
  useEffect(() => {
    if (!isOpen) return;
    if (initial) {
      setFornecedorSel(initial.supplier_id);
      setValor(initial.amount ?? undefined);
      setPedidoEm(initial.requested_on || '');
      setRecebidaEm(initial.received_on || '');
      setPrazo(initial.prazo_entrega || '');
      setCondicao(initial.condicao_pagamento || '');
      setFrete(initial.frete || '');
      setObservacoes(initial.notes || '');
      setItens([...initial.itens].sort((a, b) => a.position - b.position).map(draftDeItem));
    } else {
      setFornecedorSel('');
      setValor(undefined);
      setPedidoEm(localISODate());
      setRecebidaEm('');
      setPrazo('');
      setCondicao('');
      setFrete('');
      setObservacoes('');
      setItens([]);
    }
    setArquivo(undefined);
    setCriandoFornecedor(false);
    setColando(false);
    setSalvando(false);
    setConferindoArquivo(false);
    escolhaRef.current += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initial]);

  // Esc fecha (a janela de colar, quando aberta, fecha primeiro)
  useEffect(() => {
    if (!isOpen || colando) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, colando, onClose]);

  if (!isOpen) return null;

  const arquivoAtual: CotacaoArquivo | null = arquivo === undefined
    ? initial?.file ?? null
    : arquivo && { name: arquivo.file.name, type: arquivo.type, size: arquivo.file.size, path: null, preview_url: arquivo.preview_url };
  // decisão 2: os fornecedores do tipo do setor primeiro; os arquivados só se for o desta cotação
  const visiveis = fornecedores.filter((f) => !f.archived || f.id === initial?.supplier_id);
  const { doTipo, outros } = ordenarFornecedoresParaSetor(visiveis, setor);
  const rotulo = (f: CotacaoFornecedor) => {
    const tipos = tiposDoFornecedor(f, setores);
    return `${f.name}${tipos.length ? ` — ${tipos.join(', ')}` : ''}${f.archived ? ' (arquivado)' : ''}`;
  };
  const temItens = itens.length > 0;
  const somaItens = itens.reduce((s, d) => s + (totalDoDraft(d) ?? 0), 0);
  // decisão 17: sem valor, itens nem arquivo, a cotação é um pedido aguardando a resposta do fornecedor
  const temResposta = temItens || !!arquivoAtual || (typeof valor === 'number' && valor > 0);

  // a regra de arquivos do Tramo, perfil 'cotacoes' — recusa com a mensagem dela; o envio é ao salvar
  const escolherArquivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const minha = ++escolhaRef.current;
    setConferindoArquivo(true);
    let r: Awaited<ReturnType<typeof checkUploadFile>>;
    try {
      r = await checkUploadFile(f, 'cotacoes', { maxBytes: MAX_BYTES });
    } finally {
      if (minha === escolhaRef.current) setConferindoArquivo(false);
    }
    if (minha !== escolhaRef.current) return;
    if (!r.ok) {
      await systemDialogs.alert(`${f.name}: ${r.message}`, { title: 'Arquivo não aceito' });
      return;
    }
    const tipo = tipoDoKind(r.kind);
    setArquivo({ file: f, type: tipo, preview_url: tipo === 'imagem' ? URL.createObjectURL(f) : null });
  };

  const inserirColados = (linhas: LinhaColada[], substituir: boolean) => {
    const novos: ItemDraft[] = linhas.map((l) => ({
      key: novaChave(), description: l.description, qtdTexto: l.quantity === null ? '' : l.quantity.toLocaleString('pt-BR', { maximumFractionDigits: 3 }), quantity: l.quantity,
      unit: l.unit || '', unit_price: l.unit_price ?? undefined, total: l.unit_price === null ? (l.total ?? undefined) : undefined, fechado: false,
    }));
    setItens(substituir ? novos : [...itens, ...novos]);
  };

  const criarFornecedor = async (dados: { name: string; tipos: string[]; telefone: string | null }): Promise<boolean> => {
    const novo = await onCriarFornecedor(dados);
    if (!novo) return false;
    setFornecedorSel(novo.id);
    setCriandoFornecedor(false);
    return true;
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const forn = fornecedores.find((f) => f.id === fornecedorSel) ?? null;
    if (!forn) { await systemDialogs.alert('Escolha o fornecedor na lista (o cadastro de Fornecedores).'); return; }
    const temValor = typeof valor === 'number' && valor > 0;
    if (!temResposta && !pedidoEm) { await systemDialogs.alert('Sem valor, itens nem arquivo, a cotação fica "Aguardando resposta" — preencha a data em que o pedido foi feito ao fornecedor.'); return; }
    if (itens.some((d) => !d.description.trim())) { await systemDialogs.alert('Há um item sem descrição — preencha ou tire a linha.'); return; }
    if (temResposta && pedidoEm && recebidaEm && recebidaEm < pedidoEm) { await systemDialogs.alert('A data da resposta não pode ser antes da data do pedido.'); return; }
    setSalvando(true);
    try {
      const ok = await onSave({
        supplier_id: forn.id,
        supplier_name: forn.name,
        amount: temItens ? null : (temValor ? valor! : null),
        requested_on: pedidoEm || null,
        received_on: temResposta ? recebidaEm || null : null,
        prazo_entrega: prazo.trim() || null,
        condicao_pagamento: condicao.trim() || null,
        frete: frete.trim() || null,
        notes: observacoes.trim() || null,
        itens: itens.map(draftParaInput),
        ...(arquivo !== undefined ? { file: arquivo } : {}),
      });
      if (ok) onClose();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-2 sm:p-4" onClick={onClose}>
      <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-primary-50 rounded-lg text-primary-600 shrink-0"><Receipt size={18} /></div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-gray-800 truncate">{initial ? 'Editar cotação' : 'Nova cotação'} · {setorNome}</h2>
              <p className="text-xs text-gray-400">Só a gestão vê as cotações.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"><X size={18} /></button>
        </div>

        <form onSubmit={salvar} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Fornecedor *</label>
            <div className="flex items-center gap-2">
              <select value={fornecedorSel} onChange={(e) => setFornecedorSel(e.target.value)} className={campo} aria-label="Fornecedor">
                <option value="">Escolha…</option>
                {doTipo.length > 0 && (
                  <optgroup label={`Do tipo ${setorNome}`}>
                    {doTipo.map((f) => <option key={f.id} value={f.id}>{rotulo(f)}</option>)}
                  </optgroup>
                )}
                {outros.length > 0 && (
                  doTipo.length > 0
                    ? <optgroup label="Outros fornecedores">{outros.map((f) => <option key={f.id} value={f.id}>{rotulo(f)}</option>)}</optgroup>
                    : outros.map((f) => <option key={f.id} value={f.id}>{rotulo(f)}</option>)
                )}
              </select>
              {!criandoFornecedor && (
                <button type="button" onClick={() => setCriandoFornecedor(true)} className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-primary-700 bg-white border border-primary-200 rounded-lg hover:bg-primary-50" title="Criar um fornecedor no cadastro do escritório">
                  <UserPlus size={14} /> Novo
                </button>
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-1">Sempre do cadastro de Fornecedores ({SUPPLIERS_MENU_PATH}){doTipo.length > 0 ? `; os do tipo ${setorNome} aparecem primeiro` : ''}.</p>
            {criandoFornecedor && (
              <div className="mt-2">
                <NovoFornecedorForm setorNome={setorNome} sugestoes={tiposSugeridos} onCriar={criarFornecedor} onCancelar={() => setCriandoFornecedor(false)} />
              </div>
            )}
          </div>

          {/* a situação que a cotação vai ter ao salvar */}
          {temResposta ? (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-lg bg-gray-50 text-gray-700 border border-gray-200"><CheckCircle2 size={13} className="text-green-600" /> Recebida — com {[temItens ? 'itens' : typeof valor === 'number' && valor > 0 ? 'valor' : null, arquivoAtual ? 'arquivo' : null].filter(Boolean).join(' e ')}</p>
          ) : (
            <p className="flex items-start gap-1.5 text-xs font-medium px-2 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200"><Hourglass size={13} className="shrink-0 mt-0.5" /> <span>Aguardando resposta — sem valor, itens nem arquivo, a cotação fica registrada como o pedido feito ao fornecedor. Vira "Recebida" quando você lançar o valor, os itens ou o arquivo.</span></p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Valor (R$){temItens ? ' · a soma dos itens' : ''}</label>
              {temItens ? (
                <p className={`${campo} tabular-nums font-semibold bg-gray-50`} title="Com itens lançados, o valor da cotação é a soma deles">{formatCurrency(somaItens)}</p>
              ) : (
                <ValorInput value={valor} onChange={setValor} className={`${campo} tabular-nums`} placeholder="0,00" />
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Pedido em{!temResposta ? ' *' : ''}</label>
              <input type="date" value={pedidoEm} onChange={(e) => setPedidoEm(e.target.value)} className={campo} aria-label="Pedido em" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Recebida em</label>
              <input type="date" value={temResposta ? recebidaEm : ''} min={pedidoEm || undefined} disabled={!temResposta} onChange={(e) => setRecebidaEm(e.target.value)} className={`${campo} disabled:opacity-60`} aria-label="Recebida em" title={temResposta ? 'Vazia, fica a data de hoje' : 'Aguardando resposta'} />
              <p className="text-[11px] text-gray-400 mt-1">{temResposta ? 'Vazia, fica a data de hoje.' : 'Aguardando a resposta.'}</p>
            </div>
          </div>

          <CotacaoItensEditor itens={itens} onChange={setItens} onColar={() => setColando(true)} />

          {/* decisão 18: as condições da cotação como campos (texto livre; o frete com atalhos) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Prazo de entrega</label>
              <input type="text" value={prazo} onChange={(e) => setPrazo(e.target.value)} className={campo} placeholder="ex.: 45 dias após a medição" maxLength={120} aria-label="Prazo de entrega" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Condição de pagamento</label>
              <input type="text" value={condicao} onChange={(e) => setCondicao(e.target.value)} className={campo} placeholder="ex.: 40% de entrada + 3× sem juros" maxLength={120} aria-label="Condição de pagamento" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Frete</label>
              <input type="text" value={frete} onChange={(e) => setFrete(e.target.value)} className={campo} placeholder="ex.: Incluso" maxLength={120} aria-label="Frete" />
              <div className="flex flex-wrap gap-1 mt-1">
                {FRETE_SUGESTOES.map((f) => (
                  <button key={f} type="button" onClick={() => setFrete(f)} className={`px-1.5 py-0.5 text-[11px] rounded border transition-colors ${frete === f ? 'bg-primary-50 border-primary-300 text-primary-700' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>{f}</button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Arquivo recebido</label>
            <input ref={inputArquivoRef} type="file" accept={acceptAttribute('cotacoes')} className="hidden" onChange={escolherArquivo} aria-label="Arquivo da cotação" />
            {arquivoAtual ? (
              <div className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg bg-gray-50">
                {arquivoAtual.preview_url ? (
                  <img src={arquivoAtual.preview_url} alt="" className="w-12 h-12 object-cover rounded border border-gray-200 shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded border border-gray-200 bg-white flex items-center justify-center text-gray-500 shrink-0"><IconeArquivo tipo={arquivoAtual.type} /></div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-800 truncate" title={arquivoAtual.name}>{arquivoAtual.name}</p>
                  <p className="text-xs text-gray-400">{tamanhoArquivo(arquivoAtual.size) || '—'}{arquivoAtual.path ? '' : ' · enviado ao salvar'}</p>
                </div>
                <button type="button" onClick={() => inputArquivoRef.current?.click()} disabled={conferindoArquivo} className="px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-60">{conferindoArquivo ? 'Conferindo…' : 'Trocar'}</button>
                <button type="button" onClick={() => setArquivo(null)} aria-label="Tirar o arquivo" title="Tirar o arquivo" className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={14} /></button>
              </div>
            ) : (
              <button type="button" onClick={() => inputArquivoRef.current?.click()} disabled={conferindoArquivo} className="w-full flex items-center justify-center gap-2 px-3 py-3 border-2 border-dashed border-gray-300 rounded-lg text-sm text-gray-600 hover:border-primary-400 hover:text-primary-700 transition-colors disabled:opacity-60">
                {conferindoArquivo ? <><Loader2 size={16} className="animate-spin" /> Conferindo o arquivo…</> : <><Upload size={16} /> Anexar o orçamento do computador</>}
              </button>
            )}
            <p className="text-[11px] text-gray-400 mt-1">Aceitos: {acceptedTypesLabel('cotacoes')}, até 25 MB — o tipo é conferido pelo conteúdo do arquivo; com macro e o formato antigo do Office (.xls, .doc) não. Um arquivo por cotação; a nova versão do fornecedor é outra cotação. Sem valor nem itens, o arquivo basta — a cotação aparece como "só o arquivo" e fica fora das somas até o valor ser preenchido.</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Observações</label>
            <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={3} className={`${campo} resize-none`} placeholder="O que está incluído, o que ficou de fora, o que combinar com o fornecedor…" maxLength={2000} />
          </div>
        </form>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 bg-gray-50/50 shrink-0">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors">Cancelar</button>
          <button type="button" onClick={salvar} disabled={salvando || conferindoArquivo} className="flex items-center gap-2 px-5 py-2 bg-primary-600 text-white text-sm font-bold rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-60">
            {salvando && <Loader2 size={14} className="animate-spin" />} {initial ? 'Salvar' : 'Lançar cotação'}
          </button>
        </div>
      </div>

      <ColarItensModal isOpen={colando} itensAtuais={itens.length} onClose={() => setColando(false)} onInserir={inserirColados} />
    </div>
  );
};

export default CotacaoFormModal;
