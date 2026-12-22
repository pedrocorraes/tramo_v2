import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { usePlan } from '../contexts/PlanContext.tsx';
import { lancamentoPrevistoService } from '../services/lancamentoPrevistoService.ts';
import { joinWithE } from '../utils/plural.ts';

/**
 * Os lançamentos automáticos ao abrir o Painel do Financeiro e os Relatórios (decisão do Pedro, 13/11/2026). Antes, a série de
 * uma programação recorrente só crescia quando alguém abria Receitas, Despesas ou Orçamentos e Metas; agora também ao abrir
 * estas duas telas. É a MESMA geração daquelas telas (lancamentoPrevistoService.generateLancamentosForMonth), pelo mês de HOJE
 * e para receitas e despesas: a recorrente a 3 meses (ou menos) do último mês gerado ganha os próximos 12; o mês de hoje das
 * programações que ainda não o têm. Abrir duas telas juntas não gera duas vezes: as gerações rodam uma de cada vez (a fila do
 * serviço e, entre abas do mesmo navegador, a trava do navegador). Uma vez por abertura da tela; o escritório em somente
 * leitura não gera (nada seria gravado). `onGerado`: a tela relê os números quando algo foi gerado. A rotina diária no
 * servidor novo (sem depender de abrir uma tela) é do Ralph — docs/ralph_versao_nova_pendencias.md.
 */
export function useLancamentosAutomaticos(onGerado: () => void) {
  const { user, isLoading: authLoading } = useAuth();
  const { info, isLoading: planLoading } = usePlan();
  const somenteLeitura = info?.status === 'read_only';
  const [issue, setIssue] = useState<string | null>(null);
  const onGeradoRef = useRef(onGerado);
  onGeradoRef.current = onGerado;
  const jaGerou = useRef(false);

  const gerar = useCallback(async () => {
    const hoje = new Date();
    try {
      const result = await lancamentoPrevistoService.generateLancamentosForMonth(hoje.getFullYear(), hoje.getMonth() + 1);
      const failed = result.success ? (result.failedItems || []) : ['todos'];
      setIssue(failed.length === 0 ? null : failed[0] === 'todos' ? 'os lançamentos automáticos do mês' : `os lançamentos automáticos de ${joinWithE(failed)}`);
      if (result.success && (result.generated || 0) > 0) onGeradoRef.current();
    } catch (error) {
      console.error('❌ Erro ao gerar os lançamentos automáticos:', error);
      setIssue('os lançamentos automáticos do mês');
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user || planLoading || somenteLeitura || jaGerou.current) return;
    jaGerou.current = true;
    gerar();
  }, [authLoading, user, planLoading, somenteLeitura, gerar]);

  return { issue, retry: gerar };
}
