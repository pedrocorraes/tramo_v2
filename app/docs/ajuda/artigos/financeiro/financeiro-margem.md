---
id: financeiro-margem
titulo: Margem de lucro esperada
resumo: A Margem de Lucro Esperada: Geral, Por Template ou Por Categoria; como chega a cada projeto e onde se ajusta por projeto.
modulo: financeiro
ordem: 21
papeis: [owner, admin]
plano: time_cost_analysis
rotas: []
palavras_chave: [margem, margem de lucro, margem esperada, margem por template, margem por categoria, meta de margem, lucro do projeto, custo das horas, aba horas]
relacionados: [financeiro-comecar, projetos-horas, comece-categoria-e-template, financeiro-valor-contratado, templates-sistema]
arquivos: [src/pages/financeiro/DashboardFinanceiro.tsx, src/services/marginService.ts, src/components/projects/ProjectTimeDashboard.tsx]
publico: sim
atualizado_em: 2026-10-31
aula:
---

A **margem de lucro esperada** é a meta de lucro de cada projeto: quanto do Valor Contratado deve sobrar depois do custo das horas da equipe. Ela é definida uma vez, no Financeiro, e copiada para cada projeto novo, onde a aba **Horas** compara o planejado com o realizado. É do plano Pro em diante.

## Definir a margem padrão

1. Abra **Financeiro › Dashboard Financeiro › Configuração Inicial**.
2. Na seção **Margem de Lucro Esperada**, escolha o **Modo de configuração**:
   - **Geral**: um percentual para todos os projetos, em **Margem esperada (%)**. É obrigatório neste modo: **Informe a margem de lucro padrão (%). No modo "geral" ela é obrigatória — é a meta da aba Horas dos projetos.**
   - **Por Template**: um percentual por Template de processo do escritório. Os Templates do sistema aparecem com **(sistema — duplique o template para definir a margem)** e o campo deles fica travado.
   - **Por Categoria**: um percentual por categoria principal de receita (o tipo de projeto).
3. Clique em **Salvar Configuração**.

![A seção Margem de Lucro Esperada da Configuração Inicial, no modo Por Categoria](print:financeiro-margem/01-margem)
*Um percentual por tipo de projeto.*

No modo **Por Categoria**, se algum valor mudou, o Tramo pergunta **Aplicar nova margem aos projetos existentes?**, com **Aplicar a todos os projetos existentes** ou **Só para novos projetos**. Uma categoria sem valor gera o aviso **Configurações salvas. Sem margem definida: … — os projetos dessas categorias ficam sem meta na aba Horas.**

## Como a margem chega ao projeto

- Ao criar o projeto, o Tramo copia a margem conforme o modo: a geral, a do Template escolhido ou a da categoria de receita. A janela **Novo Projeto** não tem campo de margem.
- Depois, cada projeto tem a sua: na aba **Horas**, o lápis **Editar meta de margem** muda o valor daquele projeto, sem mexer nos outros.
- Trocar o modo depois não altera os projetos já criados (a não ser pela pergunta acima, no modo por categoria).

> [!ATENCAO]
> No modo **Por Template**, só os Templates do escritório recebem margem. Para dar uma margem a um Template do sistema, duplique-o em **Processos e Templates** e use a cópia nos projetos. Veja [Templates do sistema](/ajuda/templates-sistema).

> [!DICA]
> Comece com a margem **Geral** (30%, por exemplo). Quando o escritório conhecer o custo de cada tipo de projeto, passe para **Por Categoria**.

## Perguntas comuns

**Onde vejo se o projeto está dentro da margem?** Na aba **Horas** do projeto: o custo das horas lançadas contra o Valor Contratado e a meta de margem. Veja [A aba Horas do projeto](/ajuda/projetos-horas).

**Sem Valor Contratado a margem serve para alguma coisa?** Não: a conta precisa do valor do contrato. Informe-o pelo botão **Financeiro** do projeto. Veja [Valor Contratado e Falta Receber](/ajuda/financeiro-valor-contratado).
