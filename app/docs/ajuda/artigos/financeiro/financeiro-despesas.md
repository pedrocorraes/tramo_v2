---
id: financeiro-despesas
titulo: Lançar despesas
resumo: A tela Despesas: Categoria › Despesa › Item, a Despesa que é um fornecedor do cadastro, o projeto, pago/a pagar e o nome novo.
modulo: financeiro
ordem: 5
papeis: [owner, admin]
plano:
rotas: [/financeiro/despesas]
palavras_chave: [despesas, lançar despesa, nova despesa, categoria despesa item, aluguel, salário, software, plotagem, rrt, maquete, pago, a pagar, despesa do projeto, custo do projeto, fornecedor da despesa, despesa fornecedor, novo fornecedor, usar o do cadastro, só de fornecedores]
relacionados: [financeiro-receitas, financeiro-categorias, financeiro-pago-recebido, financeiro-editar-lancamento, financeiro-relatorios-despesas]
arquivos: [src/pages/financeiro/Despesas.tsx, src/services/lancamentoService.ts, src/components/finance/NewSubcategoryConfirmModal.tsx, src/components/finance/NovoFornecedorModal.tsx, src/utils/despesaFornecedor.ts, src/utils/financeCategories.ts, src/components/finance/ValorInput.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Uma despesa é cada dinheiro que sai: aluguel, salário, a plotagem de um projeto, a RRT. Em **Financeiro › Despesas**, a linha vazia do fim da tabela lança a despesa em três níveis: a **Categoria** principal, a **Despesa** e, se quiser, o **Item**. A Despesa pode ser um nome comum ("Taxas e registros") ou um **fornecedor do cadastro** ("Gráfica Plotar").

## A tela

- Cartões do mês: **Despesas Pagas** (o que foi pago neste mês, pela data do pagamento), **Despesas a Pagar** (as pendentes com vencimento no mês), **Total Despesas** e, no Pro em diante, **Meta** e **% da Meta** (sem meta: **Sem meta neste mês** e o atalho **Definir meta**).
- **Ano:** e a faixa **JAN** a **DEZ**, compartilhada com Receitas.
- Colunas: **Data**, **Despesa**, **Categoria**, **Item**, **Projeto**, **Valor**, **Pago**, **Observação**, **Anexos** e **Ações**. Quando a Despesa é um fornecedor do cadastro, o nome dele aparece na coluna Despesa com o caminhão ao lado. Numa despesa gravada, o projeto cadastrado é um link que abre a página do projeto (a seta de lá volta para a lista, no mesmo mês). A lista é o extrato do mês pelo vencimento; uma despesa paga em outro mês mostra **pago em dd/mm** ao lado da caixinha. Uma despesa gravada direto na categoria principal mostra **—** na coluna Despesa. Um mês vazio diz **Nenhuma despesa em outubro de 2026.**

![A tela Despesas em julho, com a linha rápida preenchida](print:financeiro-despesas/01-linha-rapida)
*Despesa, categoria e item: a plotagem de um projeto entra em Custos de projetos › Maquetes e impressões › Plotagem.*

## Passo a passo

1. Escolha o mês na faixa.
2. Na linha vazia, digite o **dia**.
3. Em **Despesa**, digite o nome do segundo nível (por exemplo, "Contabilidade", "Internet e telefone") ou o nome de um fornecedor. A lista sugere as despesas da categoria escolhida e os fornecedores do cadastro, com o caminhão; se o nome bater com uma despesa existente, a **Categoria** se preenche sozinha. A seção abaixo explica a Despesa que é um fornecedor.
4. Em **Categoria**, digite parte do nome da categoria principal e escolha na lista (ou dê Enter). O campo funciona como os outros: texto com sugestões e um **×** para limpar.
5. Em **Item**, digite o terceiro nível, se quiser detalhar ("Honorários contábeis", "Plotagem", "RRT"). A lista sugere os itens da despesa escolhida.
6. Em **Projeto** (opcional), escolha o projeto quando a despesa foi feita para ele. A despesa é sempre do escritório (sai do caixa do escritório); escolher o projeto só a **liga** ao projeto, para ela aparecer em **Despesa por Projeto** e no custo daquele projeto.
7. Digite o **Valor** do jeito brasileiro ("49,90", "1.234,56"), marque **Pago** se já saiu e escreva a **Observação**. Ao entrar no campo (clique ou Tab), o valor fica selecionado e o que você digita o substitui.
8. Dê **Enter** ou clique no ✓ **Salvar**. A mensagem **Despesa salva!** confirma (ou **Despesa salva! Orçamento atualizado.**, quando o mês tem meta).

Como em Receitas, o Enter grava todas as linhas preenchidas e uma linha incompleta fica na tela com o aviso do campo que falta.

## Despesa ou item novo: a confirmação

Quando o nome digitado em **Despesa** ou **Item** ainda não existe naquele lugar, o Tramo pergunta antes de gravar:

- **Será criada a despesa nova 'Contabilidade' em Operacionais e Administrativos.** e, se houver item, **Será criado o item novo 'Honorários contábeis' em Operacionais e Administrativos → Contabilidade.**
- Se existe um nome parecido no mesmo lugar (só maiúsculas, acento ou plural diferentes), aparece **Já existe '…'. Usar esse?** com o botão **Usar '…'**.
- Se o nome parecido existe em **outra** categoria, aparece **Já existe '…' em CATEGORIA.** com **Usar o existente**, que leva a despesa para lá. Quando a outra categoria entra em outra linha da DRE (o nome de uma pessoa da Equipe, por exemplo), a janela explica as duas linhas e o botão principal é **Criar nesta categoria**.
- No fim, **Confirmar?**, com **Voltar e corrigir** e **Criar e salvar** (ou **Criar nesta categoria**).

![A pergunta antes de criar uma despesa nova](print:financeiro-despesas/02-confirmacao)
*A janela mostra o que vai ser criado e onde; Voltar e corrigir não grava nada.*

A despesa e o item criados aqui passam a existir em **Financeiro › Categorias**, dentro da categoria principal, e a DRE usa o **Grupo na DRE** da categoria principal. Veja [Categorias financeiras](/ajuda/financeiro-categorias).

## A Despesa que é um fornecedor do cadastro

Quando a despesa foi paga a um fornecedor (a gráfica, a marcenaria, a serralheria), escolha o próprio fornecedor como **Despesa**. Ele fica ao lado das Despesas comuns, na mesma categoria, e os itens ficam embaixo dele, como em qualquer Despesa. No escritório de demonstração, a plotagem de julho foi paga à Gráfica Plotar: **Custos de projetos › Gráfica Plotar › Plotagem**.

![A lista da Despesa em Custos de projetos, com as Despesas comuns e a Gráfica Plotar](print:financeiro-despesas/03-despesa-fornecedor)
*Na categoria Custos de projetos, a lista traz as Despesas comuns e os fornecedores do cadastro, com o caminhão.*

1. Escolha a **Categoria** (Custos de projetos).
2. Em **Despesa**, digite parte do nome e escolha o fornecedor com o caminhão.
3. Se ele ainda não está no cadastro, digite o nome: no fim da lista aparece **Novo fornecedor "…"…**; escolha essa opção. A janela **Novo fornecedor** pede o nome (já preenchido), o telefone e os tipos; **Criar fornecedor** cadastra e volta para a linha.
4. Em **Item**, digite o detalhe ("Plotagem"). Um item novo pede a confirmação de sempre.
5. Projeto, valor e **Pago**, como em qualquer despesa; Enter.

O que muda quando a Despesa é um fornecedor:

- **O nome segue o cadastro.** Trocar o nome do fornecedor em **Clientes e Fornecedores › Fornecedores** troca o nome da Despesa; em Categorias ele não se edita.
- **A despesa fica ligada ao fornecedor.** Ela aparece em **Relatórios › Despesa por Fornecedor** e na ficha do fornecedor. Veja [Fornecedores no Financeiro](/ajuda/financeiro-fornecedores).
- **Um fornecedor por categoria.** Na mesma categoria, o fornecedor aparece uma vez só; em outra categoria ele pode aparecer de novo.
- **O fornecedor arquivado** sai da lista para lançamentos novos; as despesas dele continuam.

Se você digitar à mão o nome de um fornecedor do cadastro, sem escolher na lista, o Tramo pergunta antes de gravar, na janela **Fornecedor do cadastro**: **"Marcenaria Horizonte" é um fornecedor do cadastro. Lançar no fornecedor (a Despesa fica ligada ao cadastro, sem criar uma cópia)?** O botão **Usar o do cadastro** lança no fornecedor; **Voltar e corrigir** não grava nada.

![A pergunta Fornecedor do cadastro, com o botão Usar o do cadastro](print:financeiro-despesas/04-usar-o-do-cadastro)
*O nome digitado é de um fornecedor do cadastro: o Tramo usa o fornecedor, sem criar uma Despesa com o mesmo nome.*

Numa categoria **só de fornecedores** (a do caminhão em Categorias), a lista traz só fornecedores. Um nome que não está no cadastro abre a pergunta **Fornecedor novo**, com **Criar fornecedor**; o nome de um cliente cadastrado é recusado. Veja [Categorias financeiras](/ajuda/financeiro-categorias).

## Despesas de projeto

- Escolher o **Projeto** liga a despesa ao projeto: ela entra em **Despesa por Projeto** e no custo daquele projeto. A categoria não precisa ser de projeto; o que liga é o campo **Projeto**. No escritório de demonstração, as plotagens, a RRT, a maquete e o transporte de obra ficam na categoria **Custos de projetos**, cada uma com o seu projeto.

> [!DICA]
> Salários: cada pessoa da equipe já tem **Equipe › Nome › Salário** criado pelo Tramo. Em **Despesa**, digite o nome da pessoa e em **Item**, Salário. O Tramo não lança o salário sozinho. A retirada de lucro de um sócio tem o item **Distribuição de lucros** embaixo do nome dele, que fica fora da DRE.

> [!ATENCAO]
> Os cartões **Despesas Pagas** e **Total Despesas** não contam as categorias do grupo **Fora da DRE** (retiradas, distribuição de lucros, empréstimos). Quando há um valor desses no mês, o cartão mostra embaixo **+ R$ X fora da DRE**.

> [!CELULAR]
> No celular (abaixo de 768 px) as linhas de lançamento e a coluna **Ações** ficam escondidas; a caixinha **Pago** e os anexos continuam funcionando.

## Perguntas comuns

**A lista de Despesa não sugere uma despesa que eu já criei.** Confira a **Categoria** da linha: a lista sugere as despesas da categoria escolhida. Sem categoria, digite o nome inteiro; se ele bater com o que existe, o Tramo reaproveita.

**Quero mudar a categoria de uma despesa salva.** Não dá: exclua e lance de novo. Para corrigir só o nome, renomeie em Categorias. Veja [O que dá para mudar num lançamento salvo](/ajuda/financeiro-editar-lancamento).

**Onde escolho o fornecedor da despesa?** Na própria **Despesa**: o fornecedor é escolhido ali, com o caminhão. Não há um campo Fornecedor à parte.

**A despesa de um projeto aparece na aba Horas do projeto?** Não. A aba Horas mostra o custo das horas da equipe. As despesas lançadas aqui aparecem em **Relatórios › Despesa por Projeto**.
