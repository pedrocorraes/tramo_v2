---
id: financeiro-categorias
titulo: Categorias financeiras
resumo: A tela Categorias: os três níveis, o fornecedor como Despesa, a categoria só de fornecedores, o Grupo na DRE e a linha de cada pessoa.
modulo: financeiro
ordem: 11
papeis: [owner, admin]
plano:
rotas: [/financeiro/categorias]
palavras_chave: [desde, histórico da linha, linha da dre da pessoa, definido na equipe, aportes dos sócios, sócio, categorias, categorias financeiras, nova categoria, subcategoria, renomear categoria, excluir categoria, grupo na dre, linha na dre, não entra na saúde do projeto, vincular a fornecedor, categoria equipe, categoria do projeto, três níveis, distribuição de lucros, aportes dos sócios, só de fornecedores, caminhão, despesa fornecedor, comissões]
relacionados: [conceito-categorias, financeiro-dre, financeiro-despesas, financeiro-receitas, financeiro-fornecedores]
arquivos: [src/pages/financeiro/Categorias.tsx, src/services/categoryService.ts, src/utils/dreGroups.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

**Financeiro › Categorias** é a árvore que organiza o dinheiro: as categorias principais de receita e de despesa, as subcategorias e os itens. Os relatórios somam por ela, e a DRE lê de cada categoria o **Grupo na DRE**. O porquê da árvore está em [Categorias: tipo de projeto, cliente e financeiro](/ajuda/conceito-categorias).

## A tela

Dois painéis, **Receitas** e **Despesas**, cada um com **Nova Categoria** e uma busca (**Buscar receitas...** / **Buscar despesas...**). A seta abre os filhos de cada categoria; a busca abre sozinha os pais do que achou. Os botões de cada linha são **+** (**Adicionar Subcategoria**), o lápis e a lixeira. As linhas são baixas e a faixa colorida na borda diz o tipo: verde é receita, vermelho é despesa.

![A tela Categorias, com Custos de projetos, Fornecedores e Comissões de fornecedores abertas](print:financeiro-categorias/01-categorias)
*Fornecedores, só de fornecedores, com a Marcenaria Horizonte, a Iluminar Luminárias e a Serralheria Inox; nas Comissões de fornecedores, abertas pela setinha, a Marcenaria Horizonte e os três projetos dela.*


- **Três níveis**: categoria principal › subcategoria › item. O **+** some no terceiro nível: não existe um quarto.
- Na categoria principal, dois ícones podem aparecer: o olho cortado (**Não entra na saúde do projeto**, só nas receitas) e o caminhão (**Vinculada a fornecedor**). Uma categoria do grupo Fora da DRE leva o selo **Fora da DRE**.
- Na despesa, uma Despesa com o caminhão ao lado é um **fornecedor do cadastro**: o nome segue o cadastro de **Clientes e Fornecedores › Fornecedores** e não se edita aqui. Ela nasce sozinha no primeiro lançamento (veja [Lançar despesas](/ajuda/financeiro-despesas)); os itens dela têm o **+**, como os de qualquer Despesa.
- A categoria **Equipe** e a subcategoria de cada pessoa são do sistema: a lixeira fica desabilitada (**Vinculada a um membro da equipe — não pode ser excluída.**) e o nome da pessoa segue o cadastro dela na Equipe. O lápis da pessoa muda só a linha da DRE (veja abaixo).

## Criar

1. Clique em **Nova Categoria** no painel certo, ou no **+** da categoria que vai receber a subcategoria.
2. Preencha **Nome da Categoria** (ou **Nome da Subcategoria**).
3. Em categoria principal, marque, se for o caso, **Não entra na saúde do projeto** (receita) e a marca do fornecedor (Pro): **Vincular a fornecedor em vez de cliente** na receita, **Vincular a fornecedor** na despesa. A seção abaixo explica as duas.
4. Escolha o **Grupo na DRE**. Na categoria principal ele é obrigatório e já vem preenchido (**Receita bruta** nas receitas, **Despesas operacionais** nas despesas); na subcategoria, **Herda da categoria principal** é o padrão.
5. Clique em **Criar**. A mensagem **Categoria criada com sucesso!** confirma. Um nome que já existe no mesmo lugar é recusado em vermelho, com a janela aberta para corrigir: **Já existe uma categoria com o nome "…" nesta categoria. Escolha outro nome.**

As categorias também nascem sozinhas:

- num escritório novo, as padrão já nascem com ele (nos escritórios antigos, o primeiro acesso ao Financeiro ou o primeiro **Novo Projeto** as cria, numa gravação só): **Projeto de Arquitetura**, **Projeto de Interiores**, **Consultorias**, **Administração de Obras**, **Outros** e, num escritório novo, **Aportes dos sócios** (Fora da DRE e marcada como **Não entra na saúde do projeto**; o lançamento nela vai sem projeto — veja [Lançar receitas](/ajuda/financeiro-receitas)) nas receitas; **Equipe**, **Operacionais e Administrativos**, **Software e Tecnologia**, **Marketing e Comercial** e **Impostos e Serviços Fiscais** nas despesas;
- cada pessoa convidada ganha **Equipe › Nome › Salário**; cada pessoa marcada como sócio ganha também **Equipe › Nome › Distribuição de lucros** (Fora da DRE), criado no primeiro uso desta tela;
- o **Novo Projeto** e a primeira receita do projeto criam **Tipo › Cliente › PROJETO**; as telas Receitas e Despesas criam despesas e itens ao lançar. Veja [Lançar despesas](/ajuda/financeiro-despesas);
- o Sócio Titular e o Administrador também criam uma categoria principal de receita pelo **+ Nova categoria** do **Novo Projeto** e da **Nova Proposta Rápida**, sem sair da janela (ela nasce com o grupo **Receita bruta** na DRE).

## As categorias vinculadas a fornecedor (o caminhão)

A marca muda a categoria de um jeito na despesa e de outro na receita. No escritório de demonstração (o print do começo), **Fornecedores** é uma despesa só de fornecedores, e **Comissões de fornecedores** é uma receita vinculada.

- **Despesa só de fornecedores:** as Despesas da categoria são só fornecedores do cadastro, cada um com os itens embaixo. O **+** da categoria principal some, porque cada fornecedor aparece sozinho no primeiro lançamento. Nas outras categorias de despesa, o fornecedor também pode ser a Despesa, ao lado das Despesas comuns (o exemplo da Gráfica Plotar, em Custos de projetos, está em [Lançar despesas](/ajuda/financeiro-despesas)).
- **Receita vinculada a fornecedor** (as comissões): cada lançamento escolhe um fornecedor do cadastro e o projeto, se houver, e a categoria não tem subcategorias. Mesmo assim, ela tem a setinha, como as outras: abrindo, aparece uma linha por fornecedor já lançado, com o caminhão e o número de lançamentos; a setinha do fornecedor abre os projetos dele. Tudo começa recolhido e é **só para consulta**: sem **+**, lápis nem lixeira (ao passar o mouse, **Só para consulta: o fornecedor vem do lançamento**). Antes do primeiro lançamento: **Nenhum fornecedor lançado ainda — aparecem aqui ao lançar.**

Ao marcar a caixinha, a janela explica o que ela faz:

![A janela de edição da categoria Fornecedores, com Vincular a fornecedor marcada](print:financeiro-categorias/02-vincular-a-fornecedor)
*Vincular a fornecedor numa categoria de despesa: a frase embaixo da caixinha diz o que muda.*

Uma categoria de despesa com Despesas comuns não vira só de fornecedores de uma vez. A janela avisa, em vermelho: **Esta categoria tem 2 Despesas que não são fornecedores do cadastro. Para ela ser só de fornecedores, mova ou exclua essas Despesas antes.** Na receita, o aviso é o das subcategorias: a receita vinculada não tem subcategoria.

## Grupo na DRE

O campo diz em que linha da DRE os lançamentos da categoria entram: **Receita bruta**; **Deduções e impostos sobre a receita**; **Custos diretos (dos projetos)**; **Remuneração dos sócios**; **Despesas operacionais**; **Resultado financeiro (juros, tarifas, rendimentos)**; **Fora da DRE (aporte, empréstimo, retirada, transferência)**. A subcategoria pode **Herdar da categoria principal**. Veja [DRE](/ajuda/financeiro-dre).

## A linha da DRE de cada pessoa

Cada pessoa da Equipe tem a sua subcategoria (**Equipe › Nome**), e a linha dela na DRE vem do papel: **o Sócio Titular e os Sócios** ficam em **Remuneração dos sócios**; **as outras pessoas**, na linha da Equipe (**Custos diretos**). Vale para tudo o que a pessoa recebe (salário, 13º, férias…), salvo os itens marcados como Fora da DRE.

O lápis da pessoa abre a janela **Linha da DRE desta pessoa**, que só mostra: **Definido na Equipe.** *O Titular e os Sócios ficam em Remuneração dos sócios; as outras pessoas, na linha da Equipe. Para mudar, a escolha Sócio / Administrador da pessoa, na Equipe.* Veja [Os Sócios](/ajuda/equipe-chave-do-titular).

**A troca vale a partir de hoje.** Quando alguém vira Sócio (ou deixa de ser), os pagamentos **a partir daquele dia** vão para a linha nova; os de antes continuam na linha em que estavam. Por isso:

- na lista, a pessoa que já trocou mostra **(desde dd/mm/aaaa)** ao lado da linha de hoje;
- a janela do lápis ganha o **Histórico**: cada linha com a data em que passou a valer (**desde dd/mm/aaaa: Remuneração dos sócios**; **antes: Equipe — custo direto**) e a frase **Cada pagamento fica na linha que valia na data dele.**;
- enquanto a pessoa é **convite pendente**, a linha muda sem histórico: o histórico começa quando ela aceita.

![Categorias com a pessoa que mudou de linha, o (desde …) e a janela com o Histórico](print:financeiro-categorias/03-linha-com-historico)
*A linha de hoje, desde quando, e o histórico no lápis.*

**A categoria que ficou sem pessoa.** Quando um convite pendente com lançamentos é excluído, a categoria dele fica em Categorias, solta da pessoa. Se ela já tinha histórico, o lápis mostra o histórico e a linha **travada**: *Esta categoria tem histórico na DRE (era de uma pessoa da Equipe): a linha fica como está, para cada pagamento continuar na linha do seu período.*

O item embaixo da pessoa (**Equipe › Nome › Item**) tem a própria escolha, na janela de criar ou editar: **Segue a pessoa (hoje: …)** ou **Fora da DRE (retirada de lucro: não é despesa, só sai do caixa)**. É assim que a retirada de um sócio fica fora do lucro: o item **Distribuição de lucros** já vem marcado Fora da DRE.

## Aportes dos sócios › sócio

A raiz de receita **Aportes dos sócios** (Fora da DRE e fora da saúde do projeto) tem um galho por sócio, com a etiqueta **SÓCIO**, que o Tramo cria no primeiro aporte de cada um. O nome do galho segue o cadastro da pessoa na Equipe: ele não tem lápis nem lixeira, e a raiz não tem **+**. Veja [Lançar receitas](/ajuda/financeiro-receitas#o-aporte-de-um-socio).

## Renomear

1. Clique no lápis da categoria, mude o nome e clique em **Atualizar**.
2. O nome novo vai também para os lançamentos e os lançamentos programados que usavam o nome antigo: **Categoria atualizada! O nome novo foi aplicado em 3 lançamentos e orçamentos**.

Um nome repetido no mesmo nível é recusado. O nome de uma pessoa da Equipe não se edita aqui (**O nome desta categoria segue o cadastro do membro — edite o nome da pessoa em Equipe.**).

## Excluir

A lixeira confere a categoria **e as subcategorias dela** antes de apagar:

- **em uso** (lançamentos, lançamentos previstos, metas ou projetos), recusa com as contagens: **Esta categoria (ou uma subcategoria dela) está em uso: 9 lançamentos, 1 meta. Para excluí-la, mova ou exclua antes o que a usa.**;
- **vazia, mas com subcategorias**, lista os nomes e pede a palavra **excluir** digitada: **Esta categoria tem 2 subcategorias (…), todas sem lançamentos. Todas serão excluídas junto.**;
- **vazia e sem filhos**, pergunta **Tem certeza que deseja excluir esta categoria? Esta ação não pode ser desfeita.** (botão vermelho **Excluir**).

Categoria do sistema e categoria de pessoa não se excluem.

> [!DICA]
> **Não entra na saúde do projeto** serve para receitas que passam pelo projeto mas não são honorários (comissões de fornecedores, reembolsos): elas saem do **Total Recebido** do botão Financeiro do projeto e do portal, e nos relatórios aparecem numa sub-linha própria do projeto.

> [!ATENCAO]
> Uma categoria principal nunca fica sem Grupo na DRE. Se um escritório antigo tiver a raiz **Equipe** sem grupo, o Tramo a marca como **Custos diretos** ao abrir esta tela; as outras raízes antigas sem grupo aparecem na linha **Não classificadas** da DRE até serem classificadas aqui.

## Perguntas comuns

**A categoria que criei não aparece em Receitas.** As telas Receitas e Despesas listam só as categorias **principais**; as subcategorias entram pelos campos Despesa e Item, ou pelo projeto.

**Entrou um sócio novo e o salário dele está como custo direto.** Clique no lápis da subcategoria dele em **Equipe** e escolha **Remuneração dos sócios (para quem é sócio)**. O item **Distribuição de lucros** aparece embaixo dele na próxima vez que a tela abrir.

**Posso ter a mesma despesa em duas categorias?** Sim, com o mesmo nome em categorias principais diferentes. Ao lançar, o Tramo avisa que **Já existe '…' em CATEGORIA.** e oferece usar a existente.
