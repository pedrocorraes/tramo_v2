---
id: financeiro-fornecedores
titulo: Fornecedores no Financeiro
resumo: A comissão do fornecedor (receita), a despesa paga a ele (a Despesa é o fornecedor), a ficha por projeto, os relatórios e arquivar.
modulo: financeiro
ordem: 12
papeis: [owner, admin]
plano: suppliers
rotas: []
palavras_chave: [ficha do fornecedor, pago e recebido, fornecedor, fornecedores, comissão, comissões, receita por fornecedor, despesa por fornecedor, vincular a fornecedor, cliente / fornecedor, marcenaria, loja parceira, despesa com fornecedor]
relacionados: [fornecedores, financeiro-categorias, financeiro-receitas, financeiro-despesas, financeiro-relatorios-receitas]
arquivos: [src/components/clients/FornecedorResumoModal.tsx, src/pages/financeiro/Receitas.tsx, src/pages/financeiro/Despesas.tsx, src/pages/financeiro/Categorias.tsx, src/services/supplierService.ts, src/components/finance/reports/ReceitaPorFornecedor.tsx, src/components/finance/reports/DespesaPorFornecedor.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Fornecedor, no Tramo, é a loja, a marcenaria ou o prestador com quem o escritório trabalha. O cadastro fica em **Clientes e Fornecedores › Fornecedores** (veja [Fornecedores](/ajuda/fornecedores)); aqui está a parte do dinheiro, nos dois sentidos: a **comissão** que o fornecedor paga ao escritório entra como receita, e o que o escritório **paga** ao fornecedor entra como despesa com o fornecedor na linha. Dois relatórios somam cada lado. É tudo do plano Pro em diante.

## Antes de começar

1. Para as comissões, crie (ou edite) em **Financeiro › Categorias** uma categoria principal de **receita** e marque **Vincular a fornecedor em vez de cliente**. Se quiser que a comissão não conte como honorário do projeto, marque também **Não entra na saúde do projeto**.
2. Cadastre o fornecedor em **Clientes e Fornecedores › Fornecedores**, ou deixe que o lançamento crie (ele pergunta antes).

## Lançar uma comissão (receita)

1. Em **Financeiro › Receitas**, na linha vazia, em **Cliente / Fornecedor**, digite o fornecedor e escolha na lista (etiqueta **Fornecedor**). A **Categoria** passa sozinha para a categoria marcada para fornecedor. Se preferir, escolha a categoria primeiro: aí a lista do campo mostra só fornecedores.
2. Em **Projeto**, digite e escolha o projeto da comissão (opcional). O campo continua com o fornecedor: o cliente do projeto não toma o lugar dele.
3. Valor, **Recebido** e Observação; Enter ou ✓.

Fornecedor e projeto ficam **juntos** na linha: a comissão aparece em **Receita por Fornecedor** e, em **Receita por Cliente** e **Receita por Projeto**, como a sub-linha **Comissão (fora da saúde do projeto)** do projeto. O **×** do fornecedor tira só o fornecedor; o projeto fica. Uma comissão sem projeto entra nesses dois relatórios em **Comissões sem projeto**. A ordem não importa: o fornecedor por cima de um projeto já escolhido leva a linha para a categoria de fornecedor e mantém o projeto.

![Uma comissão de fornecedor na linha rápida de Receitas](print:financeiro-fornecedores/01-comissao)
*O fornecedor no campo Cliente / Fornecedor, o projeto ao lado e a categoria Comissões de fornecedores.*

O Tramo confere o campo pela categoria: numa categoria de fornecedor, um **cliente cadastrado** é recusado (**… é um cliente cadastrado. Na categoria X o campo é o fornecedor — escolha um fornecedor da lista ou digite um nome novo.**); um nome novo abre **Fornecedor novo — Criar o fornecedor e lançar a receita nele?**; e um fornecedor **arquivado** é recusado: **"…" está arquivado. Desarquive em Clientes e Fornecedores › Fornecedores para usá-lo de novo.** Numa categoria comum, escolher um fornecedor da lista leva a linha para a categoria de fornecedor. A receita fica ligada ao fornecedor, ao projeto e à categoria, sem criar subcategoria.

Em **Financeiro › Orçamento › Novo Lançamento Previsto** (receita), o campo **Cliente / Fornecedor** funciona do mesmo jeito: a lista só com fornecedores na categoria de fornecedor, o projeto junto do fornecedor, o cliente recusado nessa categoria, o fornecedor recusado numa categoria comum e a pergunta antes de criar um fornecedor novo.

## Lançar uma despesa paga a um fornecedor

Em **Financeiro › Despesas**, o fornecedor é a própria **Despesa**: escolha a categoria e, em Despesa, o fornecedor do cadastro (com o caminhão), ou **Novo fornecedor…** no fim da lista. Os itens ficam embaixo dele: **Custos de projetos › Gráfica Plotar › Plotagem**. O nome segue o cadastro, e a despesa fica ligada ao fornecedor. Na categoria só de fornecedores (**Fornecedores**, no escritório de demonstração), a lista traz só fornecedores. O passo a passo, com os prints, está em [Lançar despesas](/ajuda/financeiro-despesas).

Em **Orçamento › Novo Lançamento Previsto** (despesa), o campo **Despesa** funciona do mesmo jeito; na categoria só de fornecedores ele se chama **Despesa (fornecedor do cadastro)**. Veja [Lançamentos programados](/ajuda/financeiro-programados).

## A ficha do fornecedor

Em **Clientes e Fornecedores › Fornecedores**, o botão do recibo (**Pago e recebido, por projeto**) abre a ficha do fornecedor, com o nome dele no alto: tudo o que o escritório pagou a ele e recebeu dele de comissão, separado por projeto, com as colunas **Projeto**, **Pago**, **A pagar**, **Comissão recebida** e **A receber**, e o **Total** no fim. Sem lançamento: **Nenhum lançamento com este fornecedor ainda.**

![A ficha da Marcenaria Horizonte, com o pago e a comissão por projeto](print:financeiro-fornecedores/03-ficha)
*A Marcenaria Horizonte, um projeto por linha: no Café Vértice, o que foi pago e o que falta pagar; na Casa Caldeira, a prateleira paga e a comissão recebida; na Cobertura Bosque Alto, a comissão.*

## Os relatórios

- **Financeiro › Relatórios › Receita por Fornecedor**: uma linha por fornecedor com o total e **%**; clique para ver os projetos. Vale o seletor **Pagos / Pendentes / Todos** e os modos **Este ano** / **Todo o Projeto** (todos os anos).
- **Financeiro › Relatórios › Despesa por Fornecedor**: as despesas pagas a fornecedores, uma linha por fornecedor (**Fornecedor**, **Total Ano**, **%**), com os cartões **Total pago a fornecedores** e **Maior Fornecedor**; clique para ver os projetos.

No escritório de demonstração, a Marcenaria Horizonte rendeu R$ 1.250,00 (Cobertura Bosque Alto) e a Iluminar Luminárias R$ 640,00 (Café Vértice) em 2026:

![O relatório Receita por Fornecedor de 2026](print:financeiro-fornecedores/02-receita-por-fornecedor)
*Uma linha por fornecedor, com o total e o %.*

## Arquivar e excluir

- **Arquivar** (em Clientes e Fornecedores › Fornecedores) tira o fornecedor das listas; ele não volta sozinho por um lançamento. Para usá-lo de novo, desarquive.
- **Excluir** é da gestão (Sócio Titular, Administrador e Gerente). O Tramo confere o uso antes e faz uma pergunta só. Um fornecedor livre abre a janela vermelha **Excluir fornecedor**: **Excluir "…" permanentemente? Se ele for uma Despesa no Financeiro sem nenhum lançamento, ela sai junto.** Um fornecedor com lançamentos, lançamentos previstos ou cotações (também na Despesa dele) não sai, e a janela **Fornecedor em uso** pergunta **Arquivar "…" agora?**
- Arquivado, o fornecedor continua como Despesa nas categorias e nos lançamentos que já tem; só não aparece para lançamentos novos.

> [!QUEM-PODE]
> Cadastrar, arquivar e excluir fornecedores é da gestão (Sócio Titular, Administrador e Gerente). Lançar, ver os relatórios e abrir a ficha do fornecedor é do Sócio Titular e do Administrador.

## Perguntas comuns

**Sem o plano Pro, onde entra a comissão?** Como receita comum, com o nome do fornecedor no campo **Cliente**. Os relatórios por fornecedor não existem no Basic.

**Uma despesa antiga ficou direto na categoria, sem o fornecedor como Despesa. Ela aparece no relatório?** Não: o relatório e a ficha contam as despesas cujo fornecedor está escolhido. Como a classificação de um lançamento salvo é travada, exclua e lance de novo com o fornecedor na Despesa.
