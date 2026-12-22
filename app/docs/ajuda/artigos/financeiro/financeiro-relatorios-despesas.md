---
id: financeiro-relatorios-despesas
titulo: Relatórios de despesa: por categoria, por item, por projeto e por fornecedor
resumo: Os quatro relatórios de despesa: o seletor Pagos/Pendentes/Todos, Categoria › Despesa › Item, o projeto, o fornecedor e o Fora da DRE.
modulo: financeiro
ordem: 19
papeis: [owner, admin]
plano: finance_reports_advanced
rotas: []
palavras_chave: [despesas por categoria, despesas por item, despesa por item, despesas por projeto, despesa por projeto, despesa por fornecedor, maior despesa, custo do projeto, relatórios de despesa]
relacionados: [financeiro-relatorios, financeiro-despesas, financeiro-categorias, financeiro-relatorios-receitas, financeiro-dre]
arquivos: [src/components/finance/reports/DespesaPorCategoria.tsx, src/components/finance/reports/DespesaPorItens.tsx, src/components/finance/reports/DespesaPorProjeto.tsx, src/components/finance/reports/DespesaPorFornecedor.tsx, src/services/reportService.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Quatro abas de **Financeiro › Relatórios** olham as despesas do ano: pela categoria principal, pela despesa e o item, pelo projeto e pelo fornecedor. São do plano Pro em diante e usam o seletor **Pagos / Pendentes / Todos**: em **Pagos** (o padrão), as despesas pagas no ano pela **data do pagamento**; em **Pendentes**, as que ainda vão sair, pelo **vencimento**; em **Todos**, as duas. As categorias do grupo **Fora da DRE** (retiradas, distribuição de lucros, empréstimos) ficam fora de todos, numa linha própria: **Fora da DRE (aportes e retiradas): R$ 15.000,00 — não entra na pizza nem no total.**

## Despesa por Categoria

Responde **para onde vai o dinheiro**, pela categoria principal (Equipe, Operacionais e Administrativos, Custos de projetos…).

- Cartões: **Total Pago** (ou **Total a Pagar** / **Total (pagas + a pagar)**, conforme o seletor), **Categorias com Despesas** e **Maior Categoria**.
- Gráficos: a pizza **Distribuição por Categoria (pagas)** e as barras **Top 5 Categorias**.
- Na tabela **Detalhamento por Categoria**, clique na categoria para ver as despesas (o segundo nível) e, embaixo de cada uma, os itens: **Categoria › Despesa › Item**. A Despesa que é um fornecedor do cadastro leva o caminhão. O lançamento feito direto na categoria aparece em **+ sem subcategoria**.

## Despesa por Item

Responde **quanto cada despesa custou, mês a mês**.

- Uma linha por **Despesa** (o segundo nível da categoria: Contabilidade, Internet e telefone, o nome de cada pessoa da Equipe…), com a coluna **Categoria** dizendo a principal. Clique na linha para abrir os **Itens** (o terceiro nível).
- A Despesa que é um fornecedor do cadastro vira **uma linha por fornecedor**, com o caminhão: se ele é Despesa em mais de uma categoria, a linha junta as duas (a coluna **Categoria** lista todas) e soma os itens pelo nome.
- Lançamento feito direto na categoria principal vira uma linha com o nome dela.
- Cartões: **Total de Despesas**, **Média por Despesa** (o total dividido pelo número de linhas) e **Maior Despesa**, com o nome.
- Botões **Mês** / **Trimestre** e **Atualizar**.

![O relatório Despesa por Item, com uma linha por despesa e os meses](print:financeiro-relatorios-despesas/01-despesas-por-itens)
*Cada pessoa da Equipe é uma linha, e cada fornecedor (com o caminhão) também; a seta abre os itens.*

## Despesa por Projeto

Responde **quanto cada projeto custou**, agrupado por cliente.

- Entram só as despesas **vinculadas a um projeto** (escolhido na lista ou digitado como projeto avulso). Despesas do escritório (aluguel, salários) ficam fora.
- Níveis: **Cliente › Projeto › Despesa › Item**, com os meses, **Total Ano** e **%**.
- Cartões: **Total de Despesas em Projetos**, **Clientes com Despesas** e **Cliente com Maior Despesa**.

No escritório de demonstração, o Café Vértice Ltda. é o projeto com mais despesas ligadas; clique na linha dele para ver quais são (o mobiliário da marcenaria e as luminárias, entre outras).

![O relatório Despesa por Projeto](print:financeiro-relatorios-despesas/02-despesa-por-projeto)
*As despesas ligadas a cada projeto no ano.*

## Despesa por Fornecedor

Responde **quanto foi pago a cada fornecedor**. Entram as despesas pagas a um fornecedor do cadastro (as que têm o fornecedor como Despesa, em qualquer categoria).

- Uma linha por fornecedor, com **Total Ano** e **%**; clique para ver os projetos.
- Cartões: **Total pago a fornecedores** e **Maior Fornecedor**.
- O mesmo fornecedor, projeto por projeto e com a comissão ao lado, está na ficha dele. Veja [Fornecedores no Financeiro](/ajuda/financeiro-fornecedores).

> [!ATENCAO]
> Os quatro relatórios seguem o seletor do alto. Em **Pagos**, o total de **Despesa por Categoria** é o das despesas pagas do ano pela data do pagamento, sem o Fora da DRE: o mesmo valor que a DRE distribui pelas linhas dela e, quando não há despesa paga antes da data de início do controle, o **Total Despesas** do Fluxo de Caixa.

> [!DICA]
> Para saber o custo de um projeto com as horas da equipe, use a aba **Horas** do projeto. Estes relatórios mostram só o que foi lançado como despesa. Veja [A aba Horas do projeto](/ajuda/projetos-horas).

## Perguntas comuns

**Uma despesa aparece em Pendentes e não em Pagos.** Ela ainda está pendente: marque-a como paga em Despesas e ela troca de lado.

**Lancei a despesa com o projeto e ela não está em Despesa por Projeto.** Confira na tela Despesas se a coluna **Projeto** da linha está preenchida. O projeto digitado precisa ter sido escolhido na lista, ou fica como projeto avulso, com o nome que você digitou.
