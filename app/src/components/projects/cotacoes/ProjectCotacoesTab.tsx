import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Info, Loader2, Receipt } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext.tsx';
import { usePlan } from '../../../contexts/PlanContext.tsx';
import { projectQuoteService } from '../../../services/projectQuoteService.ts';
import { quoteSectorService } from '../../../services/quoteSectorService.ts';
import type { Cotacao, CotacaoFechamentoParcial, CotacaoFornecedor, CotacaoInput, CotacaoItem, CotacaoSetor } from '../../../types/cotacoes.ts';
import { conflitosAoFechar, fechamentoDaCotacao, fechamentoDoSetor, menorCotacao, resumoQuadro, situacaoCotacao, valorCotacao, type ConflitoFechamento } from '../../../utils/cotacoes.ts';
import { limparTipos, setorPeloNome } from '../../../utils/cotacoesTipos.ts';
import { formatCurrency } from '../../../utils/currency.ts';
import { systemDialogs } from '../../../utils/systemDialogs.ts';
import { showToast } from '../../../utils/toasts.ts';
import UpgradeNotice from '../../plans/UpgradeNotice.tsx';
import CotacoesResumo from './CotacoesResumo.tsx';
import NovoSetorForm from './NovoSetorForm.tsx';
import CotacaoSetorCard from './CotacaoSetorCard.tsx';
import CotacaoFormModal from './CotacaoFormModal.tsx';
import CotacoesCompararModal from './CotacoesCompararModal.tsx';
import FechamentoParcialModal from './FechamentoParcialModal.tsx';

// ============================================================================
// Cotações do projeto (Item 305, Bloco 43; docs/investigacao_orcamentos_projeto.md, as decisões do Pedro de 10, 11 e
// 12/11/2026). A aba "Cotações" da página do projeto: os orçamentos de fornecedores da obra, por SETOR — todos os setores da
// lista do escritório aparecem (Marcenaria/Modulado, Iluminação…), menos os que a gestão ocultou neste projeto ("Mostrar
// ocultos" traz de volta; setor com cotação não se oculta). "+ Novo setor" cria o setor na lista do escritório (aparece em
// todos os projetos). Os ITENS de cada cotação no centro e o FECHAMENTO por item, inteiro ou em partes; o pedido ainda sem
// resposta fica "Aguardando resposta". O setor oculto não conta no "A fechar" nem na Estimativa; o visível sem fechamento
// conta como pendente. Sem validade e sem nada ligado ao Financeiro do escritório (decisões 12 e 9: a comissão, quando
// houver, é lançada à mão). Este componente guarda o estado e fala com os services (projectQuoteService,
// quoteSectorService); os componentes da pasta são burros. Só a gestão vê a aba (ProjectDetailsView) — o banco também só
// deixa a gestão ler. Antes do Bloco 43 (as tabelas não existem) a aba mostra "Cotações ainda não ativadas neste banco", sem
// erro; com o bloco e sem Cotações no plano (Basic), o cadeado.
// ============================================================================

interface Props {
  projectId: string;
}

type FormState = { aberto: false } | { aberto: true; setor: CotacaoSetor; cotacao: Cotacao | null };

const ProjectCotacoesTab: React.FC<Props> = ({ projectId }) => {
  const { isLoading: authLoading } = useAuth();
  const plan = usePlan();
  const [setores, setSetores] = useState<CotacaoSetor[]>([]);
  const [ocultos, setOcultos] = useState<string[]>([]);
  const [cotacoes, setCotacoes] = useState<Cotacao[]>([]);
  const [fornecedores, setFornecedores] = useState<CotacaoFornecedor[]>([]);
  const [mostrarOcultos, setMostrarOcultos] = useState(false);
  const [loading, setLoading] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [naoAtivado, setNaoAtivado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({ aberto: false });
  const [compararSetorId, setCompararSetorId] = useState<string | null>(null);
  const [parcialDe, setParcialDe] = useState<Cotacao | null>(null);
  const carregadoRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      // primeiro o quadro: sem as tabelas (antes do Bloco 43) a aba para aqui, sem as outras consultas
      const quadro = await projectQuoteService.getQuadro(projectId);
      if (quadro.naoAtivado) {
        setNaoAtivado(true);
        return;
      }
      const forns = await projectQuoteService.listFornecedores();
      setNaoAtivado(false);
      // leitura que falhou nunca vira "não há nada": a tela mantém o que tinha e mostra o erro com "Tentar de novo"
      if (!quadro.success || !quadro.data) throw new Error(quadro.error || 'Não foi possível carregar as cotações.');
      setSetores(quadro.data.setores);
      setOcultos(quadro.data.ocultos);
      setCotacoes(quadro.data.cotacoes);
      if (forns.success && forns.data) setFornecedores(forns.data);
      carregadoRef.current = true;
      setCarregado(true);
    } catch (e) {
      console.error('❌ [cotações]', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar as cotações.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { if (!authLoading) loadData(); }, [authLoading, loadData]);

  /** relê o quadro depois de uma gravação (a lista de setores, os ocultos e as cotações) */
  const reler = useCallback(async () => {
    const quadro = await projectQuoteService.getQuadro(projectId);
    if (quadro.success && quadro.data) {
      setSetores(quadro.data.setores);
      setOcultos(quadro.data.ocultos);
      setCotacoes(quadro.data.cotacoes);
    } else {
      showToast(quadro.error || 'Não foi possível reler as cotações — a tela pode estar desatualizada.', 'error');
    }
  }, [projectId]);

  const ocultosSet = useMemo(() => new Set(ocultos), [ocultos]);
  const visiveis = useMemo(() => setores.filter((st) => !ocultosSet.has(st.id)), [setores, ocultosSet]);
  const setoresOcultos = useMemo(() => setores.filter((st) => ocultosSet.has(st.id)), [setores, ocultosSet]);
  // decisão 3: o setor oculto não conta no "A fechar" nem na Estimativa; o visível sem fechamento conta como pendente
  const resumo = useMemo(() => resumoQuadro(visiveis, cotacoes), [visiveis, cotacoes]);
  const cotacoesDe = useCallback((setorId: string) => cotacoes.filter((c) => c.sector_id === setorId), [cotacoes]);
  const nomeDoSetor = (setorId: string) => setores.find((st) => st.id === setorId)?.name ?? 'o setor';
  const setorComparado = compararSetorId ? setores.find((st) => st.id === compararSetorId) ?? null : null;
  // os tipos do "Novo fornecedor": a lista de setores (a mesma lista — decisão 2)
  const nomesDosSetores = useMemo(() => setores.map((st) => st.name), [setores]);

  // ── setores ───────────────────────────────────────────────────────────────
  /** decisão 4: "+ Novo setor" cria na lista do escritório; o nome que já está na lista (oculto aqui) volta a aparecer */
  const criarSetor = async (nome: string): Promise<boolean> => {
    const existente = setorPeloNome(setores, nome);
    if (existente) {
      if (ocultosSet.has(existente.id)) {
        const mostrar = await systemDialogs.confirm(`O setor "${existente.name}" já está na lista do escritório, oculto neste projeto. Mostrar de novo aqui?`, { title: 'Setor oculto', confirmLabel: 'Mostrar' });
        if (!mostrar) return false;
        await mostrarSetor(existente);
        return true;
      }
      await systemDialogs.alert(`O setor "${existente.name}" já está neste projeto.`, { title: 'Novo setor' });
      return false;
    }
    const r = await quoteSectorService.createSetor(nome);
    if (!r.success || !r.data) { await systemDialogs.alert(r.error || 'Não foi possível criar o setor.'); return false; }
    await reler();
    showToast(`Setor "${r.data.name}" criado na lista do escritório — aparece em todos os projetos (nos que não precisarem, oculte).`, 'success', 7000);
    return true;
  };

  /** decisão 3: oculta só neste projeto; setor com cotação não se oculta (a tela explica) */
  const ocultarSetor = async (setor: CotacaoSetor) => {
    const n = cotacoesDe(setor.id).length;
    if (n > 0) {
      await systemDialogs.alert(`"${setor.name}" tem ${n === 1 ? 'uma cotação' : `${n} cotações`} neste projeto e não pode ser ocultado. Para ocultá-lo, exclua antes as cotações dele.`, { title: 'Ocultar setor' });
      return;
    }
    const r = await projectQuoteService.ocultarSetor(projectId, setor.id);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível ocultar o setor.'); await reler(); return; }
    if (compararSetorId === setor.id) setCompararSetorId(null);
    await reler();
    showToast(`"${setor.name}" oculto neste projeto — "Mostrar ocultos" traz de volta.`, 'info');
  };

  const mostrarSetor = async (setor: CotacaoSetor) => {
    const r = await projectQuoteService.mostrarSetor(projectId, setor.id);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível mostrar o setor.'); return; }
    await reler();
    showToast(`"${setor.name}" de volta neste projeto.`);
  };

  // ── fornecedores ──────────────────────────────────────────────────────────
  /** decisão 5: o atalho "Novo fornecedor" da janela da cotação (nome, tipos e telefone), no cadastro do escritório */
  const criarFornecedor = async (dados: { name: string; tipos: string[]; telefone: string | null }): Promise<CotacaoFornecedor | null> => {
    const r = await projectQuoteService.criarFornecedor({ ...dados, tipos: limparTipos(dados.tipos) });
    if (!r.success || !r.data) { await systemDialogs.alert(r.error || 'Não foi possível criar o fornecedor.'); return null; }
    const novo = r.data;
    setFornecedores((lista) => [...lista.filter((f) => f.id !== novo.id), novo].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
    // um tipo digitado agora vira setor na lista: relê para o setor novo aparecer
    if (dados.tipos.some((t) => !setorPeloNome(setores, t))) await reler();
    showToast(`Fornecedor "${novo.name}" criado no cadastro.`);
    return novo;
  };

  // ── cotações ──────────────────────────────────────────────────────────────
  const salvarCotacao = async (input: CotacaoInput): Promise<boolean> => {
    if (!form.aberto) return false;
    const r = form.cotacao
      ? await projectQuoteService.updateCotacao(form.cotacao.id, input)
      : await projectQuoteService.createCotacao(projectId, form.setor.id, input);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível salvar a cotação.'); await reler(); return false; }
    await reler();
    const nItens = input.itens?.length ?? 0;
    const situacao = r.data ? situacaoCotacao(r.data) : null;
    if (situacao === 'aguardando') showToast(form.cotacao ? `Cotação de ${input.supplier_name} continua aguardando resposta.` : `Pedido a ${input.supplier_name} registrado em ${form.setor.name} — aguardando resposta.`, 'info');
    else if (form.cotacao && situacaoCotacao(form.cotacao) === 'aguardando') showToast(`Resposta de ${input.supplier_name} registrada — a cotação passou a "Recebida".`);
    else showToast(form.cotacao ? 'Cotação atualizada.' : `Cotação de ${input.supplier_name} lançada em ${form.setor.name}${nItens ? `, com ${nItens} ${nItens === 1 ? 'item' : 'itens'}` : ''}.`);
    return true;
  };

  const excluirCotacao = async (c: Cotacao) => {
    const f = fechamentoDaCotacao(c);
    const ok = await systemDialogs.confirm(
      `Excluir a cotação de ${c.supplier_name}?${f.tipo !== 'nenhum' ? ` Ela tem ${formatCurrency(f.valor)} fechados — o fechamento sai junto.` : ''}${c.itens.length ? ` Os ${c.itens.length} itens saem junto.` : ''}${c.file ? ' O arquivo recebido sai junto.' : ''}`,
      { title: 'Excluir cotação', confirmLabel: 'Excluir', danger: true },
    );
    if (!ok) return;
    const r = await projectQuoteService.deleteCotacao(c.id);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível excluir a cotação.'); return; }
    await reler();
  };

  // ── fechamentos ───────────────────────────────────────────────────────────
  /** o texto da troca: "Cozinha já está fechada com Ipê — passa para Alto da Serra" */
  const textoConflitos = (conflitos: ConflitoFechamento[], paraQuem: string): string =>
    conflitos.map((k) => `• "${k.item.description}" já está fechado com ${k.fechadoEm.cotacao.supplier_name}${k.fechadoEm.item.total !== null ? ` (${formatCurrency(k.fechadoEm.item.total)})` : ''} — passa para ${paraQuem}${k.item.total !== null ? ` (${formatCurrency(k.item.total)})` : ''}.`).join('\n');

  /** fecha itens numa cotação; um item fechado em outra cotação do setor é trocado só com confirmação */
  const fecharItensDe = async (c: Cotacao, itens: CotacaoItem[], titulo: string, pergunta: string, avisos: string[] = []): Promise<boolean> => {
    const abertos = itens.filter((i) => !i.closed_at);
    if (abertos.length === 0) return false;
    const conflitos = conflitosAoFechar(abertos, cotacoesDe(c.sector_id));
    const linhas = [...avisos];
    if (conflitos.length) linhas.push(`Um item fechado numa cotação não pode ficar fechado em outra. Trocar:\n${textoConflitos(conflitos, c.supplier_name)}`);
    const ok = await systemDialogs.confirm(`${pergunta}${linhas.length ? `\n\n${linhas.join('\n\n')}` : ''}`, { title: conflitos.length ? 'Trocar o fechamento' : titulo, confirmLabel: conflitos.length ? 'Trocar e fechar' : 'Fechar' });
    if (!ok) return false;
    const r = await projectQuoteService.fecharItens(abertos.map((i) => i.id), conflitos.map((k) => k.fechadoEm.item.id));
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível fechar.'); await reler(); return false; }
    await reler();
    return true;
  };

  const fecharItem = async (c: Cotacao, item: CotacaoItem) => {
    const ok = await fecharItensDe(c, [item], 'Fechar item', `Fechar "${item.description}" com ${c.supplier_name}${item.total !== null ? ` por ${formatCurrency(item.total)}` : ''}?`);
    if (ok) showToast(`"${item.description}" fechado com ${c.supplier_name}.`);
  };

  /** "Fechar" numa célula da comparação por item (a linha pode ter mais de um item com a mesma descrição) */
  const fecharItensDaLinha = async (c: Cotacao, itens: CotacaoItem[], descricao: string) => {
    const soma = itens.reduce((s, i) => s + (i.total ?? 0), 0);
    const ok = await fecharItensDe(c, itens, 'Fechar item', `Fechar "${descricao}" com ${c.supplier_name}${soma > 0 ? ` por ${formatCurrency(soma)}` : ''}?`);
    if (ok) showToast(`"${descricao}" fechado com ${c.supplier_name}.`);
  };

  const desfazerItensDaLinha = async (_c: Cotacao, itens: CotacaoItem[]) => {
    const r = await projectQuoteService.desfazerItens(itens.map((i) => i.id));
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível desfazer.'); return; }
    await reler();
  };

  const desfazerItem = async (_c: Cotacao, item: CotacaoItem) => {
    const r = await projectQuoteService.desfazerItens([item.id]);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível desfazer.'); return; }
    await reler();
  };

  /** "Fechar com este": todos os itens da cotação, ou a cotação inteira quando não tem itens */
  const fecharInteira = async (c: Cotacao) => {
    const doSetor = cotacoesDe(c.sector_id);
    const setorNome = nomeDoSetor(c.sector_id);
    const menor = menorCotacao(doSetor);
    if (situacaoCotacao(c) === 'aguardando') {
      await systemDialogs.alert(`A cotação de ${c.supplier_name} ainda está aguardando resposta — registre o valor, os itens ou o arquivo antes de fechar.`, { title: 'Fechar com este fornecedor' });
      return;
    }
    const avisos: string[] = [];
    if (menor && menor.id !== c.id && valorCotacao(c) !== null) avisos.push(`Não é a de menor valor (${menor.supplier_name} cotou menos).`);

    if (c.itens.length > 0) {
      const abertos = c.itens.filter((i) => !i.closed_at);
      const somaAbertos = abertos.reduce((s, i) => s + (i.total ?? 0), 0);
      const pergunta = abertos.length === c.itens.length
        ? `Fechar ${setorNome} com ${c.supplier_name} — todos os ${c.itens.length} itens (${formatCurrency(valorCotacao(c) ?? 0)})?`
        : `Fechar com ${c.supplier_name} ${abertos.length === 1 ? 'o item que falta' : `os ${abertos.length} itens que faltam`} (${formatCurrency(somaAbertos)})? ${c.itens.length - abertos.length} já ${c.itens.length - abertos.length === 1 ? 'está fechado' : 'estão fechados'} com ele.`;
      const ok = await fecharItensDe(c, c.itens, 'Fechar com este fornecedor', pergunta, avisos);
      if (ok) showToast(`Fechado com ${c.supplier_name}: ${c.itens.length} itens.`);
      return;
    }
    if (c.parciais.length > 0) {
      const somaPartes = c.parciais.reduce((s, p) => s + p.amount, 0);
      avisos.push(valorCotacao(c) !== null
        ? `${c.parciais.length === 1 ? 'A parte já fechada' : `As ${c.parciais.length} partes já fechadas`} desta cotação (${formatCurrency(somaPartes)}) ${c.parciais.length === 1 ? 'fica' : 'ficam'} dentro do fechamento inteiro — o total do setor passa a contar o valor da cotação (${formatCurrency(valorCotacao(c)!)}), sem somar as partes de novo.`
        : `Esta cotação não tem valor digitado: o total fechado continua sendo o das partes (${formatCurrency(somaPartes)}).`);
    }
    const inteira = doSetor.find((x) => x.itens.length === 0 && !!x.closed_at && x.id !== c.id);
    if (inteira) avisos.push(`Hoje o setor está fechado com ${inteira.supplier_name} — vai passar para ${c.supplier_name}.`);
    const outros = doSetor.filter((x) => x.id !== c.id && x.id !== inteira?.id && fechamentoDaCotacao(x).tipo !== 'nenhum');
    if (outros.length) avisos.push(`O setor já tem fechamentos por item ou em partes com ${outros.map((x) => x.supplier_name).join(', ')} — esta cotação inteira se soma a eles no Total fechado.`);
    if (valorCotacao(c) === null && c.parciais.length === 0) avisos.push('Esta cotação não tem valor digitado — o total fechado do projeto não vai somá-la até o valor ser preenchido.');
    const ok = await systemDialogs.confirm(
      `Fechar ${setorNome} com ${c.supplier_name}?${avisos.length ? `\n\n${avisos.join('\n')}` : ''}`,
      { title: 'Fechar com este fornecedor', confirmLabel: 'Fechar' },
    );
    if (!ok) return;
    const r = await projectQuoteService.setFechadaInteira(c.id, true);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível marcar a cotação.'); await reler(); return; }
    await reler();
    showToast(`Fechado com ${c.supplier_name}.`);
  };

  const desfazerInteira = async (c: Cotacao) => {
    const r = c.itens.length > 0
      ? await projectQuoteService.desfazerItens(c.itens.filter((i) => !!i.closed_at).map((i) => i.id))
      : await projectQuoteService.setFechadaInteira(c.id, false);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível desfazer.'); return; }
    await reler();
  };

  const salvarParcial = async (dados: { description: string; amount: number }): Promise<boolean> => {
    if (!parcialDe) return false;
    const r = await projectQuoteService.addFechamentoParcial(parcialDe.id, dados);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível fechar esta parte.'); return false; }
    await reler();
    showToast(`"${dados.description}" fechado com ${parcialDe.supplier_name} por ${formatCurrency(dados.amount)}.`);
    return true;
  };

  const desfazerParcial = async (_c: Cotacao, p: CotacaoFechamentoParcial) => {
    const r = await projectQuoteService.removeFechamentoParcial(p.id);
    if (!r.success) { await systemDialogs.alert(r.error || 'Não foi possível desfazer.'); return; }
    await reler();
  };

  /** abre o arquivo da cotação numa aba nova, por URL assinada (a janela abre antes, para o navegador não bloquear) */
  const verArquivo = async (c: Cotacao) => {
    if (!c.file?.path) return;
    const janela = window.open('', '_blank');
    const r = await projectQuoteService.urlDoArquivo(c.file.path);
    if (!r.success || !r.data) {
      janela?.close();
      await systemDialogs.alert(r.error || 'Não foi possível abrir o arquivo.', { title: 'Arquivo da cotação' });
      return;
    }
    if (janela) { janela.opener = null; janela.location.href = r.data; } else window.open(r.data, '_blank', 'noopener');
  };

  // ── tela ──────────────────────────────────────────────────────────────────
  const titulo = (
    <div className="flex items-center gap-2">
      <Receipt size={20} className="text-primary-600" />
      <h2 className="text-lg font-bold text-gray-900">Cotações da obra</h2>
    </div>
  );

  if (naoAtivado) {
    return (
      <div className="p-4 sm:p-6 space-y-5 max-w-6xl mx-auto w-full">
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

  const semPlano = carregado && !plan.isLoading && !plan.has('project_quotes');

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-6xl mx-auto w-full">
      {titulo}

      {loading && !carregadoRef.current ? (
        <div className="flex items-center justify-center gap-2 py-16 text-gray-400"><Loader2 size={20} className="animate-spin" /> Carregando…</div>
      ) : erro && !carregadoRef.current ? (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{erro}</span>
          <button type="button" onClick={loadData} className="px-3 py-1.5 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700">Tentar de novo</button>
        </div>
      ) : semPlano ? (
        <UpgradeNotice feature="project_quotes" variant="block" />
      ) : (
        <>
          {erro && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center justify-between gap-3">
              <span>{erro} A tela mostra o que tinha sido carregado.</span>
              <button type="button" onClick={loadData} className="px-3 py-1 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700">Tentar de novo</button>
            </div>
          )}
          <CotacoesResumo resumo={resumo} />

          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Novo setor</p>
              {setoresOcultos.length > 0 && (
                <button type="button" onClick={() => setMostrarOcultos((v) => !v)} className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-900">
                  {mostrarOcultos ? <EyeOff size={14} /> : <Eye size={14} />}
                  {mostrarOcultos ? 'Esconder os ocultos' : `Mostrar ocultos (${setoresOcultos.length})`}
                </button>
              )}
            </div>
            <NovoSetorForm onCriar={criarSetor} />
            <p className="text-[11px] text-gray-400">O setor novo entra na lista do escritório e aparece em todos os projetos. A lista se ordena, renomeia e enxuga em Processos e Templates › Cotações.</p>
          </div>

          {visiveis.length === 0 ? (
            <div className="text-center py-10 text-sm text-gray-400">Todos os setores estão ocultos neste projeto. Use "Mostrar ocultos" ou crie um setor acima.</div>
          ) : (
            <div className="space-y-4">
              {visiveis.map((st) => (
                <CotacaoSetorCard
                  key={st.id}
                  setor={st}
                  cotacoes={cotacoesDe(st.id)}
                  fechamento={resumo.porSetor[st.id] ?? fechamentoDoSetor(st, cotacoes)}
                  onNovaCotacao={() => setForm({ aberto: true, setor: st, cotacao: null })}
                  onEditarCotacao={(c) => setForm({ aberto: true, setor: st, cotacao: c })}
                  onExcluirCotacao={excluirCotacao}
                  onComparar={() => setCompararSetorId(st.id)}
                  onFecharInteira={fecharInteira}
                  onDesfazerInteira={desfazerInteira}
                  onFecharItem={fecharItem}
                  onDesfazerItem={desfazerItem}
                  onFecharParte={(c) => setParcialDe(c)}
                  onDesfazerParcial={desfazerParcial}
                  onOcultar={() => ocultarSetor(st)}
                  onVerArquivo={verArquivo}
                />
              ))}
            </div>
          )}

          {mostrarOcultos && setoresOcultos.length > 0 && (
            <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Ocultos neste projeto</p>
              <ul className="divide-y divide-gray-200">
                {setoresOcultos.map((st) => (
                  <li key={st.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-sm text-gray-600 truncate" title={st.name}>{st.name}</span>
                    <button type="button" onClick={() => mostrarSetor(st)} className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 shrink-0">
                      <Eye size={14} /> Mostrar
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-gray-400 mt-2">O setor oculto não conta no "A fechar" nem na Estimativa deste projeto.</p>
            </div>
          )}
        </>
      )}

      <CotacaoFormModal
        isOpen={form.aberto}
        setor={form.aberto ? form.setor : null}
        setores={setores}
        fornecedores={fornecedores}
        tiposSugeridos={nomesDosSetores}
        initial={form.aberto ? form.cotacao : null}
        onClose={() => setForm({ aberto: false })}
        onSave={salvarCotacao}
        onCriarFornecedor={criarFornecedor}
      />
      <CotacoesCompararModal
        isOpen={!!setorComparado}
        setor={setorComparado}
        cotacoes={setorComparado ? cotacoesDe(setorComparado.id) : []}
        onClose={() => setCompararSetorId(null)}
        onFechar={fecharInteira}
        onDesfazer={desfazerInteira}
        onFecharItens={fecharItensDaLinha}
        onDesfazerItens={desfazerItensDaLinha}
      />
      <FechamentoParcialModal
        isOpen={!!parcialDe}
        fornecedor={parcialDe?.supplier_name ?? ''}
        setorNome={parcialDe ? nomeDoSetor(parcialDe.sector_id) : ''}
        onClose={() => setParcialDe(null)}
        onSave={salvarParcial}
      />
    </div>
  );
};

export default ProjectCotacoesTab;
