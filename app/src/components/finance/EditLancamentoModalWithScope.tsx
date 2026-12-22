import React, { useState, useEffect } from 'react';
import { X, Calendar, DollarSign, User, AlertTriangle, Info, RefreshCw } from 'lucide-react';
import { Categoria } from '../../services/categoryService';
import { lancamentoService, Lancamento, editableLancamentoFields } from '../../services/lancamentoService.ts';
import { lancamentoPrevistoService } from '../../services/lancamentoPrevistoService';
import ExtendRecurringBackwardModal, { ExtendBackwardOptions } from './ExtendRecurringBackwardModal';
import ShortenRecurringModal, { ShortenOptions } from './ShortenRecurringModal';
import ChangeDueDayModal, { ChangeDueDayOptions } from './ChangeDueDayModal';
import { detectDateChange, calculateGapMonthsList, calculateMonthsToBeRemoved } from '../../utils/dateChangeDetection';
import { categoryChainOf, STORED_CATEGORY_GONE_HINT } from '../../utils/financeCategories.ts';
import { LockedField, LockedHint } from './LockedClassification.tsx';
import { usePaymentDateChoice } from '../../hooks/usePaymentDateChoice.tsx';
import { notAfterToday, todayISO } from '../../utils/paymentDate.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { formatValorDigitado, parseValorDigitado } from '../../utils/valorDigitado.ts';
import { useSelectAllOnFocus } from '../../hooks/useSelectAllOnFocus.ts';

interface Client {
  id: string;
  name: string;
}

interface Supplier {
  id: string;
  name: string;
  suggestedCategoryId?: string;
  suggestedCategoryName?: string;
}

interface Project {
  id: string;
  title: string;
  client_id?: string;
  category_id?: string;
}

interface EditLancamentoModalWithScopeProps {
  isOpen: boolean;
  onClose: () => void;
  lancamento: Lancamento | null;
  categorias: Categoria[];
  clientes?: Client[];
  fornecedores?: Supplier[];
  projetos?: Project[];
  onSuccess: () => void;
}

type EditMode = 'current' | 'future' | 'all';

const EditLancamentoModalWithScope: React.FC<EditLancamentoModalWithScopeProps> = ({
  isOpen,
  onClose,
  lancamento,
  categorias,
  onSuccess
}) => {
  // Item 272.24: depois de salvo, a classificação (Categoria, Despesa, Item, Projeto, Cliente/Fornecedor) não se edita —
  // fica só para leitura; o salvar manda só descrição (receita), valor, datas, pago e observação, em qualquer escopo.
  // Resolve o achado nº 1 da varredura 273 (esta janela renomeava o lançamento e, ao trocar a categoria, apagava
  // Despesa e Item em silêncio).
  const [step, setStep] = useState<'select' | 'edit'>('edit');
  const selecionarValor = useSelectAllOnFocus(); // Item 304: ao entrar no Valor, ele todo selecionado — o que se digita substitui
  const [editMode, setEditMode] = useState<EditMode | null>(null);
  const [formData, setFormData] = useState({
    descricao: '',
    valor: '',
    data_transacao: '',
    pago: false,
    data_pagamento: '',
    observacao: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [installmentCounts, setInstallmentCounts] = useState<{ paidCount: number; unpaidCount: number } | null>(null);
  const [isRecorrente, setIsRecorrente] = useState(false);
  const [orcamentoDataInicio, setOrcamentoDataInicio] = useState<string | null>(null);
  const [showExtendBackwardModal, setShowExtendBackwardModal] = useState(false);
  const [showShortenModal, setShowShortenModal] = useState(false);
  const [showChangeDueDayModal, setShowChangeDueDayModal] = useState(false);
  const [gapMonths, setGapMonths] = useState<{ month: number; year: number; label: string }[]>([]);
  const [monthsToRemove, setMonthsToRemove] = useState<{ month: number; year: number; label: string }[]>([]);
  const [existingLancamentosInGap, setExistingLancamentosInGap] = useState(0);
  const [lancamentosInPeriod, setLancamentosInPeriod] = useState({ total: 0, paid: 0, unpaid: 0 });
  const [hasPaidLancamentos, setHasPaidLancamentos] = useState(false);
  // Item 298 (ajuste 8): "Incluir também os meses já pagos" — desmarcado por padrão; só valor, descrição e observação
  const [incluirPagos, setIncluirPagos] = useState(false);
  // Item 272.30: a data do pagamento ao marcar pago (comum = a data do lançamento; programado = pergunta)
  const { choosePaymentDate, dialog: paymentDateDialog } = usePaymentDateChoice();

  useEffect(() => {
    if (isOpen && lancamento) {
      const formDataObj = {
        descricao: lancamento.descricao,
        valor: formatValorDigitado(Number(lancamento.valor)), // Item 298 (R5-2): mostrado e lido do jeito brasileiro
        data_transacao: lancamento.data_transacao,
        pago: lancamento.pago,
        data_pagamento: lancamento.data_pagamento || (lancamento.pago ? notAfterToday(lancamento.data_transacao) : ''), // Item 272.30: pago sem data (antigo) = a data do lançamento
        observacao: lancamento.observacao || ''
      };

      setFormData(formDataObj);
      setStep('edit');
      setEditMode(null);
      setError(null);
      setInstallmentCounts(null);
      setIsRecorrente(false);

      if (lancamento.orcamento_origem_id) {
        lancamentoPrevistoService.getOrcamentoById(lancamento.orcamento_origem_id).then(result => {
          if (result.success && result.data) {
            setIsRecorrente(result.data.recorrente === true);
            setOrcamentoDataInicio(result.data.data_inicio || null);
            if (result.data.parcelas && result.data.parcelas > 1) {
              lancamentoPrevistoService.getInstallmentCounts(lancamento.orcamento_origem_id!).then(countsResult => {
                if (countsResult.success) {
                  setInstallmentCounts({
                    paidCount: countsResult.paidCount || 0,
                    unpaidCount: countsResult.unpaidCount || 0
                  });
                }
              });
            }
            if (result.data.recorrente) {
              lancamentoPrevistoService.hasPaidLancamentos(lancamento.orcamento_origem_id!).then(paidResult => {
                if (paidResult.success) {
                  setHasPaidLancamentos(paidResult.hasPaid || false);
                }
              });
            }
          }
        });
      }
    }
  }, [isOpen, lancamento, categorias]);

  const handleContinueToScope = async () => {
    if (!lancamento) return;

    if (lancamento.tipo === 'receita' && !formData.descricao.trim()) {
      setError('A descrição é obrigatória');
      return;
    }

    const valor = (parseValorDigitado(formData.valor) ?? NaN);
    if (isNaN(valor) || valor <= 0) {
      setError('Valor inválido');
      return;
    }

    if (!formData.data_transacao) {
      setError('A data é obrigatória');
      return;
    }
    // Item 271 rev2 (271.20): lançamento pago precisa da data do pagamento
    if (formData.pago && !formData.data_pagamento) {
      setError(tipo === 'receita' ? 'Informe a data do recebimento' : 'Informe a data do pagamento');
      return;
    }

    setError(null);

    if (!lancamento.orcamento_origem_id) {
      await handleSubmitDirect();
      return;
    }

    if (isRecorrente && orcamentoDataInicio) {
      const dateInfo = detectDateChange(lancamento.data_transacao, formData.data_transacao);
      // Item 298 (R5-14): "Alterar Início" e "Estender" só fazem sentido no PRIMEIRO lançamento da série (o do mês de
      // início da programação); mover outro para outro mês é uma edição "apenas este"
      const isFirstOfSeries = lancamento.data_transacao.slice(0, 7) === orcamentoDataInicio.slice(0, 7);
      const muda = dateInfo.movedBackward || dateInfo.movedForward || dateInfo.onlyDayChanged;
      if (muda && (dateInfo.onlyDayChanged || isFirstOfSeries)) {
        // Item 298 (R5-14): os outros campos (valor, descrição, observação, pago) não se perdem no desvio para as janelas
        // de série — são gravados neste lançamento antes
        const salvo = await lancamentoService.updateLancamento(lancamento.id, editableLancamentoFields({
          ...(lancamento.tipo === 'receita' ? { descricao: formData.descricao.trim() } : {}),
          valor,
          pago: formData.pago,
          ...(formData.pago ? { data_pagamento: formData.data_pagamento || null } : {}),
          observacao: formData.observacao.trim() || null
        }));
        if (!salvo.success) {
          setError(salvo.error || 'Erro ao atualizar lançamento');
          return;
        }
      }
      if ((dateInfo.movedBackward || dateInfo.movedForward) && !isFirstOfSeries) {
        await handleSubmitDirect();
        return;
      }

      if (dateInfo.movedBackward) {
        const gaps = calculateGapMonthsList(formData.data_transacao, orcamentoDataInicio);
        setGapMonths(gaps);

        if (lancamento.orcamento_origem_id) {
          const existingResult = await lancamentoPrevistoService.getExistingLancamentosInGap(
            lancamento.orcamento_origem_id,
            formData.data_transacao,
            orcamentoDataInicio
          );
          setExistingLancamentosInGap(existingResult.count || 0);
        }

        setShowExtendBackwardModal(true);
        return;
      }

      if (dateInfo.movedForward) {
        const monthsRemoved = calculateMonthsToBeRemoved(orcamentoDataInicio, formData.data_transacao);
        setMonthsToRemove(monthsRemoved);

        if (lancamento.orcamento_origem_id && monthsRemoved.length > 0) {
          const firstMonth = monthsRemoved[0];
          const lastMonth = monthsRemoved[monthsRemoved.length - 1];
          const startDate = `${firstMonth.year}-${String(firstMonth.month).padStart(2, '0')}-01`;
          const endYear = lastMonth.month === 12 ? lastMonth.year + 1 : lastMonth.year;
          const endMonth = lastMonth.month === 12 ? 1 : lastMonth.month + 1;
          const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-01`;

          const periodResult = await lancamentoPrevistoService.getLancamentosInPeriod(
            lancamento.orcamento_origem_id,
            startDate,
            endDate
          );
          // Item 298 (R5-14): o lançamento editado vai para o novo início — não conta entre os que ficam para trás
          const esteNoPeriodo = lancamento.data_transacao >= startDate && lancamento.data_transacao < endDate ? 1 : 0;
          setLancamentosInPeriod({
            total: Math.max(0, (periodResult.total || 0) - esteNoPeriodo),
            paid: Math.max(0, (periodResult.paid || 0) - (esteNoPeriodo && lancamento.pago ? 1 : 0)),
            unpaid: Math.max(0, (periodResult.unpaid || 0) - (esteNoPeriodo && !lancamento.pago ? 1 : 0))
          });
        }

        setShowShortenModal(true);
        return;
      }

      if (dateInfo.onlyDayChanged) {
        setShowChangeDueDayModal(true);
        return;
      }
    }

    setIncluirPagos(false); // Item 298 (ajuste 8): a opção nasce desmarcada a cada vez
    setStep('select');
  };

  const handleSubmitDirect = async () => {
    setError(null);
    // Item 271 rev2 (271.20): o caminho direto (e o das parcelas) também confere a data do pagamento
    if (formData.pago && !formData.data_pagamento) {
      setError(tipo === 'receita' ? 'Informe a data do recebimento' : 'Informe a data do pagamento');
      return;
    }
    setLoading(true);

    if (!lancamento) return;

    try {
      // Item 272.24: só os campos editáveis; a despesa guarda o nome dela (com o "(Parcela X/Y)")
      const updateParams = editableLancamentoFields({
        ...(lancamento.tipo === 'receita' ? { descricao: formData.descricao.trim() } : {}),
        valor: (parseValorDigitado(formData.valor) ?? NaN),
        data_transacao: formData.data_transacao,
        pago: formData.pago,
        ...(formData.pago ? { data_pagamento: formData.data_pagamento || null } : {}), // Item 271.20
        observacao: formData.observacao.trim() || null
      });

      const result = await lancamentoService.updateLancamento(lancamento.id, updateParams);

      if (!result.success) {
        setError(result.error || 'Erro ao atualizar lançamento');
        setLoading(false);
        return;
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao atualizar lançamento');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMode = (mode: EditMode) => {
    setEditMode(mode);
  };

  const handleSubmit = async () => {
    setError(null);

    if (!lancamento || !editMode) {
      // Item 283.13: só o que falta — nunca o lançamento inteiro (traz nome e e-mail do cliente)
      console.error('❌ EditLancamentoModalWithScope: falta o lançamento ou o modo de edição', { temLancamento: !!lancamento, editMode });
      return;
    }

    if (lancamento.tipo === 'receita' && !formData.descricao.trim()) {
      setError('A descrição é obrigatória');
      return;
    }

    const valor = (parseValorDigitado(formData.valor) ?? NaN);
    if (isNaN(valor) || valor <= 0) {
      setError('Valor inválido');
      return;
    }

    if (!formData.data_transacao) {
      setError('A data é obrigatória');
      return;
    }

    setLoading(true);

    try {
      const parcelaInfo = lancamentoPrevistoService.extractInstallmentNumber(lancamento.descricao);
      const isInstallment = parcelaInfo !== null;

      // Item 272.24: só os campos editáveis, em qualquer escopo; a despesa guarda o nome dela (com o "(Parcela X/Y)")
      const updateParams = editableLancamentoFields({
        ...(lancamento.tipo === 'receita' ? { descricao: formData.descricao.trim() } : {}),
        valor: valor,
        data_transacao: formData.data_transacao,
        pago: formData.pago,
        ...(formData.pago ? { data_pagamento: formData.data_pagamento || null } : {}), // Item 271.20
        observacao: formData.observacao.trim() || null
      });

      const dateChanged = formData.data_transacao !== lancamento.data_transacao;

      if (isInstallment && dateChanged && lancamento.orcamento_origem_id && (editMode === 'future' || editMode === 'current' || editMode === 'all')) {
        // a data das parcelas vai pelo updateDataInicioParcelado abaixo
        const basicParams = { ...updateParams };
        delete basicParams.data_transacao;
        const updateBasicResult = await lancamentoService.updateLancamento(lancamento.id, basicParams);

        if (!updateBasicResult.success) {
          setError(updateBasicResult.error || 'Erro ao atualizar lançamento');
          setLoading(false);
          return;
        }

        const [, , diaStr] = formData.data_transacao.split('-');
        const novoDia = parseInt(diaStr, 10);

        // Item 298 (resposta 5): as parcelas já pagas/recebidas nunca entram no reagendamento
        const result = await lancamentoPrevistoService.updateDataInicioParcelado(
          lancamento.orcamento_origem_id,
          lancamento.id,
          novoDia,
          editMode,
          formData.data_transacao,
          false
        );

        if (!result.success) {
          const errorMsg = result.error || 'Erro ao atualizar parcelas';
          if (errorMsg.includes('Conflito') || errorMsg.includes('duplicada') || errorMsg.includes('409')) {
            setError('Não foi possível atualizar as parcelas devido a conflito de datas. Tente escolher uma data diferente.');
          } else {
            setError(errorMsg);
          }
          setLoading(false);
          return;
        }

        let mensagem = '';
        if (editMode === 'current') {
          mensagem = `Sucesso! A data foi atualizada.`;
        } else if (result.monthChanged) {
          mensagem = `Sucesso! ${result.updatedCount || 0} parcela(s) foram empurradas para os próximos meses.`;
        } else {
          mensagem = `Sucesso! ${result.updatedCount || 0} parcela(s) tiveram o dia de vencimento atualizado para dia ${novoDia}.`;
        }

        void systemDialogs.alert(mensagem);
        onSuccess();
        onClose();
        return;
      }

      // CORREÇÃO: Forçar booleano para evitar tipo "boolean | undefined"
      const shouldUpdateOnlyDay = !!(dateChanged && (editMode === 'future' || editMode === 'all') && lancamento.orcamento_origem_id && !isInstallment);

      const result = await lancamentoService.updateLancamentoWithMode(
        lancamento.id,
        editMode,
        updateParams,
        lancamento.orcamento_origem_id,
        shouldUpdateOnlyDay,
        undefined,
        incluirPagos && (editMode === 'future' || editMode === 'all') // Item 298 (ajuste 8)
      );

      if (!result.success) {
        const errorMessage = result.error || 'Erro ao atualizar lançamento';
        if (errorMessage.includes('duplicate key') || errorMessage.includes('duplicados') || errorMessage.includes('Conflito') || errorMessage.includes('409') || errorMessage.includes('23505')) {
          setError('Não foi possível atualizar os lançamentos devido a conflito de datas. Verifique se não há lançamentos duplicados para a mesma data.');
        } else {
          setError(errorMessage);
        }
        setLoading(false);
        return;
      }

      if (shouldUpdateOnlyDay && result.updatedCount) {
        const newDay = parseInt(formData.data_transacao.split('-')[2], 10);
        if (result.updatedCount > 1) {
          void systemDialogs.alert(`Sucesso! ${result.updatedCount} lançamentos tiveram o dia de vencimento ajustado para dia ${newDay}.`);
        } else {
          void systemDialogs.alert(`Sucesso! Lançamento atualizado para o dia ${newDay}.`);
        }
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      const errorMessage = err.message || 'Erro ao atualizar lançamento';
      if (errorMessage.includes('duplicate key') || errorMessage.includes('duplicados') || errorMessage.includes('Conflito') || errorMessage.includes('409') || errorMessage.includes('23505')) {
        setError('Não foi possível atualizar os lançamentos devido a conflito de datas. Verifique se não há lançamentos duplicados para a mesma data.');
      } else {
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleExtendBackwardConfirm = async (options: ExtendBackwardOptions) => {
    if (!lancamento?.orcamento_origem_id) return;

    setLoading(true);
    setError(null);

    try {
      // Item 298 (R5-15): "Excluir lançamentos existentes no período" agora chega ao serviço (antes não tinha efeito)
      const result = await lancamentoPrevistoService.updateDataInicioRecorrente(
        lancamento.orcamento_origem_id,
        formData.data_transacao,
        options.createAsPaid,
        options.deleteExistingInGap
      );

      if (!result.success) {
        setError(result.error || 'Erro ao estender lançamentos');
        setLoading(false);
        return;
      }

      if (options.updateDayForFuture) {
        // Item 298 (R5-15): "em todos os lançamentos futuros" = deste em diante, e só os não pagos (antes era a série
        // inteira, inclusive os pagos)
        const dateInfo = detectDateChange(lancamento.data_transacao, formData.data_transacao);
        await lancamentoPrevistoService.updateDueDayWithScope(
          lancamento.orcamento_origem_id,
          lancamento.id,
          dateInfo.newDay,
          'current_and_future',
          false
        );
      }

      setShowExtendBackwardModal(false);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao processar');
    } finally {
      setLoading(false);
    }
  };

  const handleShortenConfirm = async (options: ShortenOptions) => {
    if (!lancamento?.orcamento_origem_id) return;

    setLoading(true);
    setError(null);

    try {
      // Item 298 (R5-14): o lançamento editado nunca é apagado pelo "Excluir apenas pendentes" — ele vai para o novo início
      const result = await lancamentoPrevistoService.shortenRecurring(
        lancamento.orcamento_origem_id,
        formData.data_transacao,
        options.deleteMode,
        lancamento.id
      );

      if (!result.success) {
        setError(result.error || 'Erro ao alterar início');
        setLoading(false);
        return;
      }
      const movido = await lancamentoService.updateLancamento(lancamento.id, editableLancamentoFields({ data_transacao: formData.data_transacao }));
      if (!movido.success) {
        setError(movido.error || 'A programação mudou de início, mas este lançamento não foi movido. Ajuste a data dele.');
        setLoading(false);
        return;
      }

      setShowShortenModal(false);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao processar');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeDueDayConfirm = async (options: ChangeDueDayOptions) => {
    if (!lancamento?.orcamento_origem_id) return;

    setLoading(true);
    setError(null);

    try {
      const dateInfo = detectDateChange(lancamento.data_transacao, formData.data_transacao);

      const result = await lancamentoPrevistoService.updateDueDayWithScope(
        lancamento.orcamento_origem_id,
        lancamento.id,
        dateInfo.newDay,
        options.scope,
        options.includePaid
      );

      if (!result.success) {
        setError(result.error || 'Erro ao alterar dia de vencimento');
        setLoading(false);
        return;
      }

      setShowChangeDueDayModal(false);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao processar');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !lancamento) return null;

  const tipo = lancamento.tipo;
  const dateChanged = formData.data_transacao !== lancamento.data_transacao;
  const hasOrcamentoOrigem = !!lancamento.orcamento_origem_id;
  // Item 272.24: classificação só para leitura
  const chain = categoryChainOf(lancamento.categoria_id, categorias);
  const categoryWarning = lancamento.categoria_id && categorias.length > 0 && !chain.found ? STORED_CATEGORY_GONE_HINT : null;
  const projectName = lancamento.projeto?.nome_project || lancamento.projeto?.title || lancamento.projeto_avulso || '';
  const originName = lancamento.fornecedor?.name || lancamento.cliente?.nome_completo || lancamento.cliente?.name || lancamento.cliente_avulso || '';

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className={`flex items-center justify-between p-6 border-b ${tipo === 'receita' ? 'bg-green-50' : 'bg-red-50'}`}>
          <h2 className="text-2xl font-bold text-gray-900">
            Editar Lançamento
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {step === 'select' && (
          <div className="p-6 space-y-6">
            <div className="flex items-start space-x-3 p-4 bg-primary-50 border border-primary-200 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-primary-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-primary-900">
                  Como deseja aplicar as alterações?
                </p>
                <p className="text-sm text-primary-700 mt-1">
                  Este lançamento foi gerado automaticamente. Escolha o escopo da edição.
                </p>
                {dateChanged && hasOrcamentoOrigem && (
                  <p className="text-sm text-primary-700 mt-2 font-medium">
                    Nota: Você alterou a data. Ao editar múltiplos lançamentos, apenas o dia será ajustado em cada lançamento, mantendo o mês e ano originais.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                <input
                  type="radio"
                  name="editMode"
                  value="current"
                  checked={editMode === 'current'}
                  onChange={() => handleSelectMode('current')}
                  className="mt-1 w-4 h-4 text-primary-600 border-gray-300 focus:ring-primary-500"
                />
                <div className="ml-3 flex-1">
                  <p className="font-medium text-gray-900">Editar apenas este lançamento</p>
                  <p className="text-sm text-gray-600 mt-1">
                    Altera apenas este lançamento, incluindo mudança completa de data (dia, mês e ano). A programação continuará gerando novos lançamentos nos próximos meses com os valores originais.
                  </p>
                </div>
              </label>

              <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                <input
                  type="radio"
                  name="editMode"
                  value="future"
                  checked={editMode === 'future'}
                  onChange={() => handleSelectMode('future')}
                  className="mt-1 w-4 h-4 text-primary-600 border-gray-300 focus:ring-primary-500"
                />
                <div className="ml-3 flex-1">
                  <p className="font-medium text-gray-900">Editar este e os futuros lançamentos</p>
                  <p className="text-sm text-gray-600 mt-1">
                    Valor, descrição e observação passam a ser estes neste lançamento e nos futuros da mesma programação que ainda não foram {tipo === 'receita' ? 'recebidos' : 'pagos'}.
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Nota: este lançamento recebe tudo o que foi digitado nele, mesmo já {tipo === 'receita' ? 'recebido' : 'pago'}; os outros já {tipo === 'receita' ? 'recebidos' : 'pagos'} não mudam (a não ser que marque abaixo); a data de cada mês é mantida.
                  </p>
                </div>
              </label>

              <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                <input
                  type="radio"
                  name="editMode"
                  value="all"
                  checked={editMode === 'all'}
                  onChange={() => handleSelectMode('all')}
                  className="mt-1 w-4 h-4 text-primary-600 border-gray-300 focus:ring-primary-500"
                />
                <div className="ml-3 flex-1">
                  <p className="font-medium text-gray-900">Editar todos os lançamentos</p>
                  <p className="text-sm text-gray-600 mt-1">
                    Valor, descrição e observação passam a ser estes em todos os lançamentos desta programação (passados, presente e futuros) que ainda não foram {tipo === 'receita' ? 'recebidos' : 'pagos'}.
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Nota: este lançamento recebe tudo o que foi digitado nele, mesmo já {tipo === 'receita' ? 'recebido' : 'pago'}; os outros já {tipo === 'receita' ? 'recebidos' : 'pagos'} não mudam (a não ser que marque abaixo); a data de cada mês é mantida.
                  </p>
                </div>
              </label>
            </div>

            {/* Item 298 (ajuste 8): incluir os meses já pagos — desmarcado por padrão; nunca muda pago nem a data do pagamento */}
            {(editMode === 'future' || editMode === 'all') && (
              <label className="flex items-start gap-3 p-4 border border-amber-200 bg-amber-50 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={incluirPagos}
                  onChange={(e) => setIncluirPagos(e.target.checked)}
                  className="mt-1 w-4 h-4 text-amber-600 border-gray-300 rounded focus:ring-amber-500"
                />
                <span className="text-sm">
                  <span className="font-medium text-amber-900">Incluir também os meses já {tipo === 'receita' ? 'recebidos' : 'pagos'}</span>
                  <span className="block text-xs text-amber-700 mt-1">
                    Muda o valor desses meses na DRE e no caixa. Mesmo assim, só valor, descrição e observação mudam — {tipo === 'receita' ? 'recebido' : 'pago'} e a data do {tipo === 'receita' ? 'recebimento' : 'pagamento'} nunca.
                  </span>
                </span>
              </label>
            )}

            {installmentCounts && installmentCounts.paidCount > 0 && dateChanged && (editMode === 'future' || editMode === 'all') && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-3">
                <div className="flex items-start space-x-2">
                  <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-amber-900">
                      Existem parcelas já {tipo === 'receita' ? 'recebidas' : 'pagas'}
                    </p>
                    <p className="text-amber-700 mt-1">
                      {installmentCounts.paidCount} parcela(s) {tipo === 'receita' ? 'recebida(s)' : 'paga(s)'} e {installmentCounts.unpaidCount} pendente(s)
                    </p>
                  </div>
                </div>
                {/* Item 298 (resposta 5): as já pagas/recebidas nunca entram no reagendamento — a opção de incluí-las saiu */}
                <p className="text-xs text-amber-700 ml-7">
                  As parcelas já {tipo === 'receita' ? 'recebidas' : 'pagas'} não mudam de data.
                </p>
              </div>
            )}

            <div className="flex items-start space-x-3 p-4 bg-primary-50 border border-primary-200 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-primary-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-primary-900">
                  Importante
                </p>
                <p className="text-sm text-primary-700 mt-1">
                  {/* Item 298 (D4, resposta 5): a regra da série */}
                  Este lançamento recebe tudo o que foi digitado nele. Nos outros da série mudam só valor, descrição e observação, e só nos ainda não {tipo === 'receita' ? 'recebidos' : 'pagos'} (ou também nos já {tipo === 'receita' ? 'recebidos' : 'pagos'}, se marcar a opção). {tipo === 'receita' ? 'Recebido' : 'Pago'} é sempre só deste lançamento. A data de cada mês é mantida; o dia de vencimento, quando muda, vale para os futuros.
                </p>
              </div>
            </div>

            <div className="flex justify-between pt-4 border-t">
              <button
                onClick={() => setStep('edit')}
                className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Voltar
              </button>
              <div className="flex gap-3">
                <button
                  onClick={onClose}
                  className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!editMode || loading}
                  className={`px-6 py-2 rounded-lg text-white transition-colors ${tipo === 'receita'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-red-600 hover:bg-red-700'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {loading ? 'Salvando...' : 'Confirmar'}
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 'edit' && (
          <div className="p-6 space-y-6">
            {hasOrcamentoOrigem && !isRecorrente && (
              <div className="flex items-start space-x-3 p-4 bg-primary-50 border border-primary-200 rounded-lg">
                <AlertTriangle className="w-5 h-5 text-primary-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-primary-900">
                    Lançamento Programado
                  </p>
                  <p className="text-sm text-primary-700 mt-1">
                    Este lançamento foi gerado automaticamente. Após editar, você poderá escolher se deseja aplicar as alterações apenas a este lançamento ou a toda a série.
                  </p>
                </div>
              </div>
            )}

            {hasOrcamentoOrigem && isRecorrente && (
              <div className="flex items-start space-x-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                <RefreshCw className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-amber-900">
                    Lançamento Recorrente
                  </p>
                  <p className="text-sm text-amber-700 mt-1">
                    Este é um lançamento recorrente gerado automaticamente. Você pode alterar a data de vencimento e o sistema irá guiá-lo sobre como aplicar a mudança.
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                {error}
              </div>
            )}

            {tipo === 'receita' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <User className="inline w-4 h-4 mr-2" />
                  Descrição *
                </label>
                <input
                  type="text"
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  required
                />
              </div>
            )}

            {/* Item 272.24: classificação só para leitura */}
            <div className="space-y-3 p-4 bg-gray-50 border border-gray-200 rounded-lg">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tipo === 'receita' ? (
                  <>
                    <LockedField label={chain.second ? 'Categoria / subcategoria' : 'Categoria'} value={chain.second ? `${chain.root} → ${chain.second}` : chain.root} warning={categoryWarning} />
                    <LockedField label={lancamento.fornecedor_id ? 'Fornecedor' : 'Cliente'} value={originName} />
                  </>
                ) : (
                  <>
                    <LockedField label="Categoria" value={chain.root} warning={categoryWarning} />
                    <LockedField label="Despesa" value={chain.second} />
                    <LockedField label="Item" value={chain.third} />
                  </>
                )}
                <LockedField label="Projeto" value={projectName} />
              </div>
              <LockedHint />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <DollarSign className="inline w-4 h-4 mr-2" />
                Valor *
              </label>
              <input
                type="text"
                value={formData.valor}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^\d.,]/g, '');
                  setFormData({ ...formData, valor: value });
                }}
                {...selecionarValor}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline w-4 h-4 mr-2" />
                Data *
              </label>
              <input
                type="date"
                value={formData.data_transacao}
                onChange={(e) => setFormData({ ...formData, data_transacao: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Observação (opcional)
              </label>
              <textarea
                value={formData.observacao}
                onChange={(e) => setFormData({ ...formData, observacao: e.target.value })}
                rows={3}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
              />
            </div>

            <div>
              <label className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  checked={formData.pago}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    if (!checked) {
                      setFormData(prev => ({ ...prev, pago: false }));
                      return;
                    }
                    // Item 272.30: comum = a data do lançamento; programado = pergunta "hoje ou na data prevista"
                    const dataPagamento = await choosePaymentDate({ tipo, data_transacao: formData.data_transacao, orcamento_origem_id: lancamento?.orcamento_origem_id });
                    if (dataPagamento === null) return;
                    setFormData(prev => ({ ...prev, pago: true, data_pagamento: dataPagamento }));
                  }}
                  className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                />
                <span className="text-sm font-medium text-gray-700">
                  Marcar como {tipo === 'receita' ? 'recebido' : 'pago'}
                </span>
              </label>
              {/* Item 271.20 (#42-F): data real do pagamento (lancamentos.data_pagamento, Item 262) — em branco, o banco usa hoje ao marcar */}
              {formData.pago && (
                <div className="mt-2">
                  <label className="block text-xs font-medium text-gray-500 mb-1">Data do {tipo === 'receita' ? 'recebimento' : 'pagamento'}</label>
                  <input
                    type="date"
                    value={formData.data_pagamento}
                    max={todayISO()}
                    onChange={(e) => setFormData({ ...formData, data_pagamento: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Obrigatória enquanto estiver marcado como {tipo === 'receita' ? 'recebido' : 'pago'}.</p>
                </div>
              )}
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleContinueToScope}
                className={`px-6 py-2 rounded-lg text-white transition-colors ${tipo === 'receita'
                  ? 'bg-green-600 hover:bg-green-700'
                  : 'bg-red-600 hover:bg-red-700'
                  }`}
              >
                Continuar
              </button>
            </div>
          </div>
        )}
      </div>

      {paymentDateDialog}

      <ExtendRecurringBackwardModal
        isOpen={showExtendBackwardModal}
        onClose={() => setShowExtendBackwardModal(false)}
        onConfirm={handleExtendBackwardConfirm}
        tipo={tipo}
        gapMonths={gapMonths}
        existingLancamentosInGap={existingLancamentosInGap}
        dayChanged={detectDateChange(lancamento?.data_transacao || '', formData.data_transacao).dayChanged}
        newDay={detectDateChange(lancamento?.data_transacao || '', formData.data_transacao).newDay}
        loading={loading}
      />

      <ShortenRecurringModal
        isOpen={showShortenModal}
        onClose={() => setShowShortenModal(false)}
        onConfirm={handleShortenConfirm}
        tipo={tipo}
        monthsToRemove={monthsToRemove}
        lancamentosInPeriod={lancamentosInPeriod}
        loading={loading}
      />

      <ChangeDueDayModal
        isOpen={showChangeDueDayModal}
        onClose={() => setShowChangeDueDayModal(false)}
        onConfirm={handleChangeDueDayConfirm}
        tipo={tipo}
        originalDay={detectDateChange(lancamento?.data_transacao || '', formData.data_transacao).originalDay}
        newDay={detectDateChange(lancamento?.data_transacao || '', formData.data_transacao).newDay}
        hasPaidLancamentos={hasPaidLancamentos}
        loading={loading}
      />
    </div>
  );
};

export default EditLancamentoModalWithScope;