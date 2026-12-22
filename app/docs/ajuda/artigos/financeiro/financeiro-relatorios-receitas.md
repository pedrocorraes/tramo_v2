---
id: financeiro-relatorios-receitas
titulo: Relatórios de receita: por categoria, cliente, projeto e fornecedor
resumo: Os relatórios de receita por categoria, cliente, projeto e fornecedor: o seletor Pagos/Pendentes/Todos, Cliente › Projeto e as comissões.
modulo: financeiro
ordem: 18
papeis: [owner, admin]
plano: finance_reports_advanced
rotas: []
palavras_chave: [receita por categoria, receita por cliente, receita por projeto, receita por fornecedor, ticket médio, maior cliente, saúde do projeto, todo o projeto, comissões, relatórios de receita, cliente projeto]
relacionados: [financeiro-relatorios, financeiro-categorias, financeiro-fornecedores, financeiro-relatorios-despesas, projetos-financeiro]
arquivos: [src/components/finance/reports/ReceitaPorCategoria.tsx, src/components/finance/reports/ReceitaPorCliente.tsx, src/components/finance/reports/ReceitaPorProjeto.tsx, src/components/finance/reports/ReceitaPorFornecedor.tsx, src/services/reportService.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Quatro abas de **Financeiro › Relatórios** olham a receita por um ângulo cada: a categoria, o cliente, o projeto e o fornecedor. Todas são do plano Pro em diante e têm o seletor **Pagos / Pendentes / Todos**: em **Pagos** (o padrão), contam as receitas recebidas no ano pela **data do recebimento**; em **Pendentes**, as que ainda vão entrar, pelo **vencimento**; em **Todos**, as duas. As categorias do grupo **Fora da DRE** (aportes, empréstimos, transferências) ficam fora de todos, numa linha própria.

## Receita por Categoria

Responde **de onde vem a receita**. Agrupa pela **categoria principal** (a raiz: Projeto de Arquitetura, Projeto de Interiores, Comissões…).

- Cartões: **Total Recebido** (ou **Total a Receber** / **Total (recebidas + a receber)**, conforme o seletor), **Categorias com Receitas** e **Maior Categoria**.
- Gráficos: a pizza **Distribuição por Categoria (recebidas)** e as barras **Top 5 Categorias**.
- Tabela **Detalhamento por Categoria**: clique numa categoria e ela abre por **Cliente › Projeto**, pelo vínculo de cada receita com o projeto (não importa em que subcategoria ela foi gravada). Receita sem projeto aparece como **Cliente › Sem projeto** ou **Sem projeto**.

![O relatório Receita por Categoria, com a pizza e a tabela](print:financeiro-relatorios-receitas/01-receita-por-categoria)
*Dentro de Projeto de Arquitetura, cada linha é um cliente com o projeto dele.*

## Receita por Cliente

Responde **quanto cada cliente rendeu no ano**, mês a mês.

- Cartões: **Total de Receitas**, **Ticket Médio por Cliente** (o total dividido pelo número de clientes da lista) e **Maior Receita**, com o nome.
- A tabela tem uma linha por cliente, com **JAN** a **DEZ** (ou **T1** a **T4**, no botão **Trimestre**), **Total Ano** e **%**. Clique no cliente para ver os projetos dele.
- A **comissão** de um fornecedor ligada a um projeto fica sob o cliente, numa sub-linha **Projeto — Comissão (fora da saúde do projeto)**, e conta no total do cliente. Comissão sem projeto vai para **Comissões sem projeto**.
- Receita sem cliente cadastrado entra com o nome digitado; sem nome nenhum, em **Sem Cliente**.

No escritório de demonstração, na visão **Trimestre** de 2026, Helena e Rodrigo Albuquerque receberam R$ 43.250,00 no 3º trimestre e R$ 30.000,00 no 4º. Abrindo a linha deles, aparecem os projetos: a Cobertura Bosque Alto (R$ 18.000,00 em cada trimestre), a comissão da marcenaria sobre a cobertura (R$ 1.250,00, à parte, "fora da saúde do projeto") e a Residência Albuquerque (R$ 24.000,00 e R$ 12.000,00).

![O relatório Receita por Cliente](print:financeiro-relatorios-receitas/02-receita-por-cliente)
*A visão por trimestre, com a linha de Helena e Rodrigo aberta: os projetos deles e a comissão à parte.*

## Receita por Projeto

Responde **quanto cada projeto rendeu**.

- **Este ano** (padrão) usa o ano do seletor; **Todo o Projeto** soma todos os anos, de todos os projetos, e avisa que o filtro de ano não se aplica.
- Colunas: **Projeto**, **Cliente**, **Receita** (o que entra na saúde do projeto) e **Total** (receita + comissão). A comissão aparece numa sub-linha do projeto, **Comissão (fora da saúde do projeto) · nome da categoria**; a receita lançada com a caixinha **entra na saúde do projeto** desmarcada, na sub-linha **Fora da saúde do projeto**.
- Linhas à parte: **Comissões sem projeto** e, por último, **Sem Projeto**.
- Cartões: **Total (todos os projetos)**, **Receita dos projetos (saúde do projeto)**, **Comissões (fora da saúde do projeto)** e **Sem Projeto**.

É a mesma separação do botão **Financeiro** do projeto, que não conta a comissão no **Total Recebido**. Veja [O botão Financeiro do projeto](/ajuda/projetos-financeiro).

## Receita por Fornecedor

Responde **quanto cada fornecedor rendeu em comissões**. Entram só as receitas lançadas numa categoria **Vincular a fornecedor em vez de cliente**, com o fornecedor escolhido. Tem o seletor e os modos **Este ano** e **Todo o Projeto**. Clique no fornecedor para ver os projetos. Vazio, o relatório oferece **Ver Todo o Projeto**. Veja [Fornecedores no Financeiro](/ajuda/financeiro-fornecedores).

> [!ATENCAO]
> Os quatro relatórios usam o mesmo seletor: deixe-o em **Pagos** para comparar com a DRE e o Fluxo de Caixa (os dois são só pagos, pela data do pagamento).

> [!DICA]
> **Receita por Categoria** diz de que tipo de trabalho vem o dinheiro; **Receita por Cliente** e **por Projeto** dizem de quem. Os totais batem entre si, porque a comissão conta nos três (na categoria dela, sob o cliente e sob o projeto).

## Perguntas comuns

**O ticket médio parece baixo.** Ele divide o total pelo número de linhas da tabela, inclusive **Sem Cliente** e os clientes digitados sem cadastro.

**"Todo o Projeto" significa o quê?** Todos os anos. O nome do botão vem do relatório por projeto e é o mesmo no de fornecedor.

**A receita de um projeto antigo não aparece dentro do cliente.** Confira se a receita foi lançada com o projeto escolhido na lista (o vínculo), não só com o nome digitado. O relatório abre por esse vínculo.
