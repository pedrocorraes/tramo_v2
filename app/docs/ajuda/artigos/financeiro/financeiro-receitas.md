---
id: financeiro-receitas
titulo: Lançar receitas
resumo: A tela Receitas: a linha rápida com cliente, projeto e categoria ligados, a caixinha da saúde do projeto, o Enter que grava e o filtro.
modulo: financeiro
ordem: 4
papeis: [owner, admin]
plano:
rotas: [/financeiro/receitas]
palavras_chave: [aporte, aporte do sócio, modo sócio, escolha o sócio, etiqueta sócio, receitas, lançar receita, nova receita, parcela, honorários, entrada do contrato, recebido, a receber, cliente, fornecedor, projeto, categoria, linha rápida, enter grava, centavos, filtro projeto, saúde do projeto, entra na saúde do projeto, reembolso, fora da saúde, aporte, aportes dos sócios, aporte do sócio, sem projeto]
relacionados: [financeiro-pago-recebido, financeiro-editar-lancamento, financeiro-categorias, financeiro-fornecedores, projetos-financeiro]
arquivos: [src/pages/financeiro/Receitas.tsx, src/services/lancamentoService.ts, src/services/categoryService.ts, src/contexts/FinanceContext.tsx, src/components/finance/ValorInput.tsx, src/components/finance/QuickCategoryPicker.tsx, src/components/ui/PageLink.tsx, src/utils/financeCategories.ts, src/components/finance/LancamentoPrevistoModal.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Uma receita é cada dinheiro que entra: a parcela de um contrato, uma comissão de fornecedor, um rendimento. Em **Financeiro › Receitas**, cada receita é uma linha de uma tabela, e lançar é preencher a linha vazia do fim.

## A tela

- No alto, os cartões do mês escolhido: **Receitas Recebidas** (o que foi recebido neste mês, pela data do recebimento), **Receitas a Receber** (as pendentes com vencimento no mês) e **Total Receitas** (as duas somadas). No plano Pro em diante, também **Meta** e **% da Meta**; sem meta, os dois dizem **Sem meta neste mês**, com o atalho **Definir meta**.
- **Ano:** e a faixa de meses **JAN** a **DEZ**. O mês escolhido vale também para Despesas.
- O campo **Projeto:** filtra a lista e os cartões por um projeto. Com um projeto escolhido, aparece **Mostrando: Nome do projeto — só as receitas deste projeto (lista e cartões)**. As receitas novas continuam com o projeto escolhido na linha.
- A tabela: **Data**, **Cliente / Fornecedor**, **Projeto**, **Categoria**, **Valor**, **Recebido**, **Observação**, **Anexos** e **Ações**. A lista é o extrato do mês **pelo vencimento**; uma receita recebida em outro mês mostra **recebido em dd/mm** ao lado da caixinha. Um lançamento programado leva o selo **Auto**. Numa receita gravada, o **projeto** cadastrado abre a página do projeto e o **cliente** cadastrado abre a ficha dele (o sublinhado aparece com o mouse em cima); a seta de lá volta para a lista, no mesmo mês e com o filtro de projeto.
- No fim, cinco linhas vazias para lançar. Um mês sem receitas diz **Nenhuma receita em outubro de 2026.**

![A tela Receitas em julho, com a linha rápida preenchida](print:financeiro-receitas/01-linha-rapida)
*A linha vazia do fim: dia, cliente, projeto (com a caixinha da saúde do projeto embaixo), categoria, valor, a caixinha Recebido e a observação. O ✓ grava a linha.*

## Passo a passo

1. Escolha o mês na faixa.
2. Na linha vazia, digite o **dia** (só o número; o mês e o ano vêm da faixa). O ícone de calendário ao lado permite outra data.
3. Em **Cliente / Fornecedor**, comece a digitar: a lista sugere os clientes cadastrados (e os fornecedores, com a etiqueta **Fornecedor**). Escolha na lista ou dê Enter no nome certo. Ao escolher um cliente, a lista de projetos passa a mostrar só os dele; se ele tem um único projeto ativo, o projeto já entra sozinho.
4. Em **Projeto**, digite e escolha o projeto na lista, ou dê Enter: o Enter pega o projeto com o nome igual ao digitado, depois o que começa com ele e, só então, o primeiro da lista. Escolher o projeto preenche o **cliente** dele e a **Categoria** (se a linha ainda não tinha uma). Trocar o projeto troca o cliente. Com um **fornecedor** na linha, o projeto entra junto dele: o cliente do projeto não toma o lugar do fornecedor, e o **×** do fornecedor tira só o fornecedor (veja [Fornecedores no Financeiro](/ajuda/financeiro-fornecedores)).
5. Confira a **Categoria**: é um campo de texto com sugestões, como os outros; digite parte do nome e dê Enter. A lista tem só as categorias principais de receita.
6. Digite o **Valor** do jeito brasileiro: "1,5" grava R$ 1,50; "1.234,56" grava R$ 1.234,56. Ao entrar no campo (clique ou Tab), o valor fica selecionado e o que você digita o substitui.
7. Marque **Recebido** se o dinheiro já entrou; a data do recebimento fica igual à data da linha. Veja [Marcar como pago ou recebido](/ajuda/financeiro-pago-recebido).
8. Escreva a **Observação** (por exemplo, "Parcela 2/4") e dê **Enter** em qualquer campo, ou clique no ✓ **Salvar receita**. A mensagem **Receita salva!** confirma (ou **Receita salva! Orçamento atualizado.**, quando o mês tem meta), e a linha volta vazia.

Cada campo tem um **×** para limpar: o do cliente limpa o cliente e o projeto; o do projeto mantém o cliente; o da categoria limpa só a categoria. O **Limpar campos** da linha apaga tudo.

**Enter grava todas as linhas preenchidas**, de cima para baixo, não só a atual. Uma linha incompleta fica na tela com o campo que falta em vermelho: **Por favor, preencha a data**, **Por favor, preencha o nome**, **Por favor, selecione uma categoria** ou **Por favor, preencha o valor**. No fim aparece um resumo, como **2 linhas gravadas; 1 ficou incompleta (falta o valor).** O ✓ de uma linha incompleta avisa a mesma coisa.

## Cliente, projeto e a categoria do projeto

- **Cliente da lista + projeto da lista**: a receita é gravada em **Tipo › Cliente › PROJETO** (a categoria principal, a subcategoria do cliente e, dentro dela, a do projeto em maiúsculas), a mesma estrutura que o **Novo Projeto** cria. Se o galho ainda não existe, o Tramo cria. Veja [Categorias financeiras](/ajuda/financeiro-categorias).
- **Nome que não está na lista**: a receita fica como **cliente avulso**, com o texto digitado. Sem subcategoria.
- **Projeto digitado fora da lista**: vira **projeto avulso**. Antes de gravar, o Tramo pergunta **Será criada a subcategoria nova '…' em CATEGORIA.** com os botões **Criar e salvar** e **Voltar e corrigir**.
- **Categoria marcada para fornecedor** (Pro): o campo passa a ser o fornecedor, a lista mostra só fornecedores e o **Projeto** entra junto dele (a comissão fica ligada ao fornecedor e ao projeto). Um nome de **cliente cadastrado** é recusado (**… é um cliente cadastrado. Na categoria X o campo é o fornecedor — escolha um fornecedor da lista ou digite um nome novo.**); um nome novo abre a pergunta **Fornecedor novo — Criar o fornecedor e lançar a receita nele?**; um fornecedor arquivado é recusado até ser desarquivado. Escolher um fornecedor da lista numa categoria comum leva a linha para a categoria de fornecedor. Veja [Fornecedores no Financeiro](/ajuda/financeiro-fornecedores).

## Entra na saúde do projeto?

Com um projeto na linha, aparece embaixo dele a caixinha **entra na saúde do projeto**, já marcada. A saúde do projeto é o recebido e o **%** do contrato, no botão **Financeiro** do projeto e no portal do cliente. Desmarque quando a receita passa pelo projeto mas não é honorário: um reembolso de despesa, por exemplo.

![A linha rápida com um reembolso e a caixinha da saúde do projeto desmarcada](print:financeiro-receitas/02-saude-do-projeto)
*O reembolso da plotagem da Cobertura Bosque Alto: a receita fica ligada ao projeto, mas não conta no recebido nem no % do contrato.*

- Na lista, a receita desmarcada mostra a etiqueta **fora da saúde** ao lado do projeto. Ela continua nos relatórios, numa sub-linha própria do projeto.
- Na edição da receita (o lápis), a mesma caixinha aparece como **Entra na saúde do projeto**, para marcar ou desmarcar depois.
- Numa categoria que inteira não entra na saúde do projeto (as comissões, em Categorias), a caixinha vem desmarcada e travada.
- O cliente não vê no portal a receita desmarcada.

## O aporte de um sócio

O aporte é o dinheiro que um sócio põe no escritório. Ele entra no caixa, mas não é receita de projeto, e fica registrado em nome do sócio.

1. Na linha rápida, no campo **Cliente / Fornecedor**, comece a digitar o nome do sócio. Os sócios (o Sócio Titular e os Sócios) aparecem na lista com a etiqueta **SÓCIO**. Outro caminho: escolha primeiro a categoria **Aportes dos sócios**; a lista passa a mostrar só os sócios.
2. Escolhido o sócio, a linha entra no **modo sócio**:
   - a categoria fica **Aportes dos sócios**;
   - o campo **Projeto** fica cinza e vazio, com **O aporte do sócio não é receita de projeto** embaixo, e a caixinha **entra na saúde do projeto** some;
   - sem o sócio escolhido, a linha não grava e mostra **Escolha o sócio**.
3. Preencha o valor e a data e grave com **Enter**, como sempre.

![A linha rápida com a lista de Cliente / Fornecedor mostrando os sócios com a etiqueta SÓCIO](print:financeiro-receitas/03-aporte-do-socio)
*Os sócios aparecem junto com os clientes e os fornecedores, com a etiqueta SÓCIO.*

O Tramo grava o aporte em **Aportes dos sócios › Nome do sócio**, sem cliente e sem projeto (o galho do sócio nasce no primeiro aporte). Na lista e na edição, a linha mostra **Nome SÓCIO**.

Para sair do modo sócio, clique no **×** do nome, ou escolha um cliente, um fornecedor ou outra categoria.

A mesma regra vale no **Novo Lançamento Previsto** de receita, em **Financeiro › Orçamento**. Veja [Lançamentos programados](/ajuda/financeiro-programados).

A categoria **Aportes dos sócios** fica no grupo **Fora da DRE** e marcada como **Não entra na saúde do projeto**: o aporte não conta na receita da DRE, no recebido do projeto nem no portal do cliente. Veja [Categorias financeiras](/ajuda/financeiro-categorias#aportes-dos-socios-socio).

## O que não dá para fazer aqui

- **Buscar por texto ou exportar**: não existem nesta tela. Os relatórios somam por categoria, cliente e projeto.
- **Mudar a categoria, o projeto ou o cliente de uma receita salva**: a classificação fica travada. Veja [O que dá para mudar num lançamento salvo](/ajuda/financeiro-editar-lancamento).

> [!DICA]
> Para lançar as parcelas de um contrato de uma vez, use **Financeiro › Orçamento › Novo Lançamento Previsto** com o número de parcelas: o Tramo cria uma receita por mês. Veja [Lançamentos programados](/ajuda/financeiro-programados).

> [!ATENCAO]
> Os cartões **Receitas Recebidas** e **Total Receitas** não contam as categorias do grupo **Fora da DRE** (aportes dos sócios, empréstimos). Quando há um valor desses no mês, o cartão mostra embaixo **+ R$ X fora da DRE**. É a mesma conta do painel.

> [!CELULAR]
> No celular (abaixo de 768 px) a tabela mostra as receitas, mas as linhas de lançamento e a coluna **Ações** ficam escondidas. A caixinha **Recebido** e os anexos continuam funcionando.

## Perguntas comuns

**A receita sumiu da lista depois que mudei a data dela para outro mês.** Ela foi para o mês novo. Clique no mês certo na faixa.

**Marquei uma receita de setembro como recebida em outubro. Onde ela conta?** Na lista de setembro, com **recebido em dd/10** ao lado da caixinha; nos cartões **Receitas Recebidas** de outubro, no painel e na DRE de outubro. É a regra das datas: o que já aconteceu conta pela data do pagamento.

**Escolhi um projeto no filtro e a receita nova ficou sem projeto.** É o esperado: o filtro só filtra. O projeto da receita é o da linha; escolha-o ali.
