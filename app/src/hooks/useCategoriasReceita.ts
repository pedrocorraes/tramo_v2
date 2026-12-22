import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useFinanceContext } from '../contexts/FinanceContext.tsx';
import { useRoleLabels } from '../contexts/RoleLabelsContext.tsx';
import { categoryService, type Categoria } from '../services/categoryService.ts';

// R3 (ajustes do Ralph, 09/11/2026): as categorias principais de receita para o seletor do Novo Projeto e da Proposta
// Rápida — a regra única. A lista vem do FinanceContext (que cria as padrão ao entrar e relê com refreshCategorias), e a
// tela espera `prontas` em vez de ler direto e pegar a lista pela metade. Lista vazia nunca fica muda: `avisoVazio` diz
// o que fazer — e, para quem não pode criar categoria (só owner e admin gravam, regra do banco), a quem pedir.
// R1: `podeCriar` também decide quem vê o "+ Nova categoria"; a criada pelo atalho entra na lista na hora (registrarCriada).

interface Options {
  /** a tela está aberta (o modal) — fora disso o hook não semeia */
  ativo: boolean;
  /** Item 298 (D6), mantido: lista vazia e quem pode criar → chama a criação das padrão (a mesma promessa única da aba) */
  semearSeVazio?: boolean;
}

/** R3: os papéis que o banco deixa gravar categoria (regra "Management manage categories") */
const CATEGORY_WRITER_ROLES = ['owner', 'admin'];

export const useCategoriasReceita = ({ ativo, semearSeVazio = false }: Options) => {
  const { user } = useAuth();
  const { categoriasReceitas, categoriasProntas, loadErrorParts, refreshCategorias } = useFinanceContext();
  const { label } = useRoleLabels();
  const podeCriar = CATEGORY_WRITER_ROLES.includes(user?.role || '');
  const erroDeLeitura = loadErrorParts.includes('as categorias');

  // R1: a categoria criada pelo atalho entra na lista na hora, até a releitura do FinanceContext trazê-la
  const [criada, setCriada] = useState<Categoria | null>(null);
  const principais = useMemo(() => {
    const raizes = categoriasReceitas.filter(c => !c.parent_id);
    return criada && !raizes.some(c => c.id === criada.id) ? [...raizes, criada] : raizes;
  }, [categoriasReceitas, criada]);

  // Item 298 (D6): o Novo Projeto que lê zero chama a criação das padrão — agora pela promessa única e só uma vez por
  // abertura (e só para quem pode criar; para os outros o banco recusaria)
  const semeouRef = useRef(false);
  useEffect(() => {
    if (!ativo) { semeouRef.current = false; return; }
    if (!semearSeVazio || !categoriasProntas || !podeCriar || semeouRef.current || principais.length > 0) return;
    semeouRef.current = true;
    categoryService.seedDefaultCategories().then((r) => {
      if (r.success) void refreshCategorias(); // outra aba (ou o Bloco 35) pode ter criado: a releitura traz
    });
  }, [ativo, semearSeVazio, categoriasProntas, podeCriar, principais.length, refreshCategorias]);

  // R1: a criada (ou a existente escolhida) pelo atalho — seleciona na hora e relê a lista do FinanceContext
  const registrarCriada = useCallback(async (categoria: Categoria) => {
    setCriada(categoria);
    await refreshCategorias();
  }, [refreshCategorias]);

  // o texto embaixo do seletor quando a lista está vazia (nulo = há categorias ou ainda carregando)
  const avisoVazio: string | null = useMemo(() => {
    if (!categoriasProntas || principais.length > 0) return null;
    if (erroDeLeitura) return 'Não foi possível carregar as categorias.';
    if (podeCriar) return 'Nenhuma categoria de receita cadastrada. Crie uma em "+ Nova categoria" ou em Financeiro › Categorias.';
    return `As categorias ainda não foram criadas. Peça a quem cuida do Financeiro (${label('owner')} ou ${label('admin')}) para abrir Financeiro › Categorias.`;
  }, [categoriasProntas, principais.length, erroDeLeitura, podeCriar, label]);

  return {
    /** as categorias principais de receita (sem as subcategorias), já com a criada pelo atalho */
    principais,
    registrarCriada,
    /** a criação das padrão e a primeira leitura terminaram */
    prontas: categoriasProntas,
    /** a leitura das categorias falhou (o aviso oferece "Tentar de novo") */
    erroDeLeitura,
    /** quem pode criar categoria (owner e admin) */
    podeCriar,
    avisoVazio,
    refreshCategorias,
  };
};
