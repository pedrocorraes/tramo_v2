---
id: financeiro-orcamento-metas
titulo: Orçamento e metas do mês
resumo: A meta de receitas e de despesas do mês (geral ou por categoria), os cartões Meta, Programado e Realizado, e o mês sem meta.
modulo: financeiro
ordem: 10
papeis: [owner, admin]
plano: finance_budget
rotas: []
palavras_chave: [meta, metas, meta do mês, meta de receitas, meta de despesas, definir meta, meta geral, meta por categoria, orçamento, % atingido, % da meta, copiar mês anterior, excluir meta, sem meta neste mês]
relacionados: [financeiro-programados, financeiro-relatorios-orcamento, financeiro-receitas, financeiro-despesas, financeiro-categorias]
arquivos: [src/pages/financeiro/Orcamentos.tsx, src/services/metasService.ts, src/contexts/FinanceContext.tsx, src/utils/metaDoMes.ts, src/components/finance/SemMetaNoMes.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A **meta** é quanto o escritório espera receber (ou gastar) no mês. Ela fica em **Financeiro › Orçamento**, na seção **Meta de Receitas - Mês/Ano** (ou **Meta de Despesas**), e vale para o Pro em diante. É a meta que os cartões **Meta** e **% da Meta** das telas Receitas e Despesas mostram. Sem meta não há porcentagem: o programado do mês é informação própria e nunca faz as vezes da meta.

## Definir a meta

1. Abra **Financeiro › Orçamento**, escolha a aba (**Receitas** ou **Despesas**) e o mês.
2. Clique em **Definir Meta** (ou **Editar Meta**, se já existe).
3. Em **Tipo de Meta**, escolha:
   - **Meta Geral** — **Um valor único para o mês todo**: preencha **Valor da Meta** (o campo é o de valor do Financeiro: aceita "1.234,56", "42000" e "1,5", mostra o valor formatado ao sair e seleciona o valor ao entrar);
   - **Por Categoria** — **Valores específicos por categoria**: uma linha para cada categoria principal; preencha só as que importam (as em branco não são gravadas).
4. Clique em **Salvar Meta**. A mensagem **Meta salva com sucesso!** confirma. Se a meta não for gravada, o erro aparece na própria janela.

![A janela Definir Meta de Receitas, por categoria, com os valores de julho](print:financeiro-orcamento-metas/01-definir-meta)
*Por Categoria: uma linha para cada categoria principal de receita.*

- **Copiar Mês Anterior** traz a meta do mês anterior para o mês escolhido. Se o mês já tem meta, o Tramo pergunta antes: **Outubro/2026 já tem meta de receitas. Substituir pela meta do mês anterior?** (**Substituir**).
- **Excluir meta** apaga a meta do mês: **Excluir a meta de receitas de Outubro/2026? Os lançamentos não mudam.** A mensagem **Meta excluída.** confirma.

## Os cartões

- **Meta Definida**: o valor da meta (**Meta geral**) ou a soma das categorias (**Por categoria**).
- **Programado**: a soma dos lançamentos programados do mês, com **N lançamentos previstos — informação própria, não é meta**.
- **Realizado**: o que foi **pago no mês, pela data do pagamento**, programado ou não. Com meta por categoria, só os pagos das categorias que têm meta (o texto do cartão diz **Pagos no mês, só das categorias com meta**).
- **% Atingido**: Realizado ÷ Meta.
- **Saldo**: em receitas, **Acima da meta** ou **Falta atingir**; em despesas, **Abaixo do limite** ou **Acima do limite**. As cores seguem o sentido de cada tipo: em despesas, passar do limite fica vermelho.
- A barra **Progresso Geral** repete o percentual.

Com meta por categoria, aparecem ainda **Cobertura do Programado** (programado × meta, por categoria) e **Progresso Realizado** (pago × meta, por categoria).

## Quando não há meta

Num mês sem meta, a seção diz **Sem meta neste mês** e explica: **Defina a meta de receitas de Outubro para acompanhar o realizado (pagos pela data do pagamento).** Se há programados, aparece **Programado neste mês: R$ 2.000,00 (2 lançamentos previstos) — informação própria, não é meta.** O botão **Definir meta** abre a janela.

Nas telas **Receitas** e **Despesas**, os cartões **Meta** e **% da Meta** mostram **Sem meta neste mês**, com o atalho **Definir meta** (só para o Sócio Titular e o Administrador, que definem metas).

## Exemplo

Em julho de 2026, o escritório de demonstração tem meta de receitas por categoria: R$ 70.000,00 em Projeto de Arquitetura, R$ 40.000,00 em Projeto de Interiores e R$ 1.000,00 em Comissões de fornecedores (R$ 111.000,00 no total). O realizado de julho, só dessas três categorias, foi R$ 110.250,00: **99,3%**, **Falta atingir** R$ 750,00. Em **Progresso Realizado**, Projeto de Arquitetura passou da meta (R$ 73.000,00 de R$ 70.000,00) e as comissões também (R$ 1.250,00 de R$ 1.000,00); Projeto de Interiores ficou abaixo (R$ 36.000,00 de R$ 40.000,00). O rendimento da aplicação (R$ 312,45) não entra, porque a categoria dele não tem meta.

![O resultado de julho em Orçamentos e Metas: 99,3% da meta e o Progresso Realizado por categoria](print:financeiro-orcamento-metas/02-resultado-julho)
*Julho, receitas, meta por categoria: o Realizado, o % Atingido, o Falta atingir e, embaixo, o Progresso Realizado de cada categoria.*

> [!ATENCAO]
> O Realizado conta pela **data do pagamento**: os honorários do contador de junho, pagos em 3 de julho, entram em julho; os de julho, pagos em agosto, não. É a mesma regra do painel e da DRE. Veja [Marcar como pago ou recebido](/ajuda/financeiro-pago-recebido).

> [!DICA]
> A meta de **despesas** é um teto: **Abaixo do limite** é o bom resultado. Uma meta por categoria deixa a conta mais honesta: só o que foi orçado entra no %.

## Perguntas comuns

**Salvei a meta e nada mudou.** Se a leitura da meta falhou antes, o Tramo recusa gravar para não apagar a sua; use **Tentar de novo** na faixa do alto e salve outra vez.

**Tenho programações no mês e o % da Meta diz "Sem meta neste mês".** O programado não é meta. Defina a meta pelo botão (pode ser igual ao programado, se quiser).

**A meta do mês vale para o ano inteiro?** Não: cada mês tem a sua. O relatório **Orçamento Geral** mostra os meses lado a lado. Veja [Relatórios de orçamento](/ajuda/financeiro-relatorios-orcamento).
