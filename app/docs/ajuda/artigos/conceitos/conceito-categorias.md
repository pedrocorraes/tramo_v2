---
id: conceito-categorias
titulo: "Categorias: tipo de projeto, cliente e financeiro"
resumo: A Categoria de Receita do projeto é o tipo de projeto; cliente e projeto viram subcategorias (Tipo › Cliente › PROJETO); Equipe e DRE.
modulo: conceitos
ordem: 6
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [categorias, categoria de receita, tipo de projeto, subcategoria, árvore de categorias, categoria do cliente, categoria do projeto, categoria da equipe, salário, grupo na dre]
relacionados: [financeiro-categorias, financeiro-dre, comece-categoria-e-template, projetos-criar, projetos-editar]
arquivos: [src/components/projects/modals/NewProjectModal.tsx, src/pages/financeiro/Receitas.tsx, src/services/categoryService.ts, src/pages/financeiro/Categorias.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

No Tramo, uma única árvore de **categorias** serve ao financeiro e aos projetos. A **Categoria de Receita** que você escolhe ao criar um projeto é também o **tipo** do projeto; e a árvore ganha, sozinha, os galhos do cliente e do projeto: **Tipo › Cliente › PROJETO**.

## A árvore

![A árvore de categorias com um projeto dentro da categoria do cliente](print:conceito-categorias/01-arvore)
*Receitas: a categoria do tipo de projeto, o cliente e, dentro dele, o projeto. Despesas: categoria, despesa e item.*

- **Receitas**: as raízes são os tipos de projeto (por exemplo, **Projeto de Arquitetura** e **Projeto de Interiores**). Dentro de cada uma fica o galho do **cliente** e, dentro dele, o do **projeto** (com o nome em maiúsculas), criados pelo Tramo nos momentos descritos abaixo. Uma raiz à parte, **Aportes dos sócios**, recebe o dinheiro que entra sem ser receita. Ela nasce fora da DRE e fora da saúde do projeto, e o lançamento nela não aceita projeto: aporte não é receita de projeto. Veja [Lançar receitas](/ajuda/financeiro-receitas).
- **Despesas**: até três níveis, **Categoria › Despesa › Item** (por exemplo, Software e Tecnologia › Licença de software › Mensalidade). A **Equipe** tem a sua: cada pessoa da equipe ganha uma subcategoria dentro de Equipe, com o item **Salário**; cada sócio ganha também o item **Distribuição de lucros**, que fica fora da DRE. O fornecedor de uma despesa não é categoria: é o campo **Fornecedor** da linha.
- Cada categoria tem um **Grupo na DRE**, que diz em que linha do demonstrativo os lançamentos dela entram. Veja [DRE](/ajuda/financeiro-dre).

## Como as subcategorias nascem

- **O tipo de projeto** é escolhido no **Novo Projeto**, no campo **Categoria de Receita**, e aparece ao lado do nome do projeto. As categorias padrão já nascem com o escritório; o Sócio Titular e o Administrador criam outras em **Financeiro › Categorias** ou pelo **+ Nova categoria** do próprio Novo Projeto (e da Proposta Rápida).
- **O cliente e o projeto** entram na árvore ao criar o projeto (**Novo Projeto** ou Proposta Rápida): o Tramo cria, dentro da categoria escolhida, a subcategoria do **cliente** e, dentro dela, a do **projeto**. A primeira receita lançada com o cliente e o projeto escolhidos na lista usa esse mesmo galho (ou o cria, num projeto antigo). Receitas antigas gravadas direto em **Tipo › PROJETO** continuam onde estão: os relatórios abrem por **Cliente › Projeto** pelo vínculo de cada receita com o projeto, e não pela subcategoria.
- **A pessoa da equipe** ganha a subcategoria ao entrar na equipe (criada pelo sistema), para os salários. A linha da DRE dela vem do papel: o Sócio Titular e os Sócios em **Remuneração dos sócios**, os outros em **Equipe — custo direto**. Quando alguém vira Sócio (ou deixa de ser), a troca vale a partir daquele dia, e Categorias mostra **(desde dd/mm/aaaa)** e o histórico. Veja [Categorias financeiras](/ajuda/financeiro-categorias#a-linha-da-dre-de-cada-pessoa).
- **O sócio que põe dinheiro no escritório** ganha, no primeiro aporte, um galho com o nome dele dentro de **Aportes dos sócios**.
- **Despesas e itens novos** podem ser criados na hora do lançamento; o Tramo confere se já existe um nome parecido antes.

## Por que isso importa

- O relatório de **Receita por Categoria** agrupa pelo tipo de projeto e abre por cliente e projeto; a **DRE** lê o **Grupo na DRE** de cada categoria, partindo da mais específica.
- O Financeiro do projeto lê as receitas pelo vínculo com o projeto, não pelo nome da categoria.
- Renomear uma categoria em **Financeiro › Categorias** leva o nome novo também para as cópias nos lançamentos.

> [!ATENCAO]
> A subcategoria do projeto não acompanha o nome do projeto: se o projeto for renomeado depois da primeira receita, renomeie a categoria em **Financeiro › Categorias**.

> [!DICA]
> Escolha bem o tipo de projeto no **Novo Projeto**: ele decide a raiz de receitas do projeto e a margem esperada quando a margem é por categoria.

## Perguntas comuns

**Lancei a receita e a categoria do cliente não apareceu.** A receita foi lançada sem escolher o cliente e o projeto na lista (como receita avulsa). Exclua e lance de novo escolhendo os dois.

**Dois clientes com o mesmo nome?** A subcategoria é pelo nome: o Tramo reaproveita a existente. Diferencie os nomes no cadastro dos clientes.

**Quem mexe nas categorias?** Só o Sócio Titular e os Administradores (os Sócios inclusive), em **Financeiro › Categorias** (e, para uma categoria de receita nova, pelo **+ Nova categoria** do Novo Projeto). Veja [Categorias financeiras](/ajuda/financeiro-categorias).
