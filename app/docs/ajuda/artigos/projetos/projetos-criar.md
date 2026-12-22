---
id: projetos-criar
titulo: Criar um projeto
resumo: Abrir um projeto novo com cliente, data de início, Categoria de Receita e Template. Ele nasce Em Andamento.
modulo: projetos
ordem: 2
papeis: [owner, admin, manager]
plano:
rotas: []   # /projects é do projetos-lista (revisão da Rodada 3)
palavras_chave: [novo projeto, abrir projeto, começar projeto, cadastrar projeto, criar projeto, data de início, categoria de receita, nova categoria, template, novo cliente, projeto pela ficha do cliente]
relacionados: [comece-categoria-e-template, projetos-equipe, conceito-equipe-do-projeto, clientes-cadastrar, conceito-ciclo-do-projeto]
arquivos: [src/components/projects/modals/NewProjectModal.tsx, src/pages/Projects.tsx, src/components/finance/NovaCategoriaInline.tsx, src/hooks/useCategoriasReceita.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Um projeto novo precisa de cinco coisas: um nome, um cliente, a data de início, a Categoria de Receita e, se quiser, um Template. Tudo é preenchido numa janela só.

## Antes de começar

- Cadastre o cliente, ou crie-o dentro da própria janela (**Novo cliente**).
- Decida a **Categoria de Receita** e o **Template**. O artigo [Antes do primeiro projeto](/ajuda/comece-categoria-e-template) explica os dois.

## Passo a passo

1. No menu, abra **Projetos › Meus Projetos**.
2. Clique em **Novo Projeto** (no celular, é o botão redondo **+** ao lado do título **Projetos Ativos**).

![A lista de projetos com o botão Novo Projeto em destaque](print:projetos-criar/01-botao-novo-projeto)
*O botão fica no alto da lista de projetos.*

3. Preencha **Nome do Projeto**. Nomes repetidos não são aceitos; um nome parecido com o de outro projeto gera um aviso.
4. Em **Cliente**, digite para buscar. Se o cliente não existe, clique em **Novo cliente** e preencha pelo menos o **Nome completo**.
5. Escolha a **Data de início**.
6. Escolha a **Categoria de Receita**. A lista é a de **Financeiro › Categorias** (as categorias padrão já nascem com o escritório; enquanto a lista carrega, o campo diz **Carregando categorias...**). O Sócio Titular e o Administrador podem criar uma ali mesmo: **+ Nova categoria**, ao lado do campo, abre uma caixinha com o nome; **Salvar categoria** (ou Enter) cria a categoria e já a deixa escolhida. Um nome parecido com uma categoria que existe pergunta **Já existe a categoria X. Usar essa?** (**Usar a existente** / **Voltar**).
7. Se quiser, escolha o **Modelo de Processo (Template)**. Sem Template, o projeto nasce só com a fase **Geral**, e dá para aplicar um Template depois.
8. Clique em **Criar Projeto**.

![A janela Novo Projeto preenchida](print:projetos-criar/02-janela-preenchida)
*O botão **Criar Projeto** fica no rodapé da janela. Ao lado da categoria, os sócios têm o **+ Nova categoria**.*

## Pela ficha do cliente

O **+ Novo Projeto** da ficha do cliente (**Clientes e Fornecedores › o cliente**) abre a mesma janela com o cliente já escolhido e **travado**: a caixa mostra o nome com um cadeado, sem lista, e a dica **Projeto deste cliente. Para outro cliente, abra pela ficha dele ou por Meus Projetos.** Pelos outros caminhos (Meus Projetos, o Pipeline) o seletor de cliente é o de sempre. Veja [A ficha do cliente](/ajuda/clientes-ficha).

## O que acontece depois

- O projeto nasce com o status **Em Andamento** e abre na hora, na página do projeto.
- Com Template, as fases e as tarefas do Template são **copiadas** para o projeto, cada tarefa com a descrição, a **Meta/Estimativa** e o checklist do modelo (as tarefas nascem em Standby e sem responsável). Mudar o Template depois não muda o projeto.
- A fase **Geral** existe em todo projeto e não entra no progresso.
- As tarefas copiadas nascem sem responsável. Distribua-as na [Central de Tarefas](/ajuda/central-distribuir) ou pelo Quadro do projeto.

> [!ATENCAO]
> A **Data de início** é a data oficial do projeto: é por ela que as Métricas contam os projetos iniciados. Depois, ela só muda pelo botão **Editar** (no cabeçalho do projeto).

> [!DICA]
> O cliente criado por **Novo cliente** fica com só o nome. Complete o cadastro depois, em **Clientes**, se precisar de telefone, documento ou endereço.

## Perguntas comuns

**Posso trocar o Template depois?** Não há troca. Mas um projeto criado **sem** Template pode receber um: na página do projeto, a gestão clica em **Adicionar Template** e escolhe o modelo na janela **Aplicar Template**. As fases do Template entram depois das que o projeto já tem, e nada é apagado. Veja [Aplicar um Template depois](/ajuda/comece-categoria-e-template#aplicar-um-template-depois).

**O projeto nasce como Proposta?** Não. Pela janela **Novo Projeto** ele nasce **Em Andamento**. Uma proposta nasce pelo cartão **Nova Proposta Rápida**, em Clientes, e vira projeto no **Fechar Contrato**.

**Quem trabalha no projeto novo?** A gestão (Sócio Titular, Administrador e Gerente) trabalha em todos os projetos. Coordenador e Colaborador trabalham no projeto quando a gestão os põe na **equipe do projeto** (**+ Equipe**): aí ele aparece em **Meus Projetos** para eles. Fora da equipe, eles só chegam ao projeto pelo botão **Projeto** da janela de uma tarefa deles. Veja [Equipe do projeto](/ajuda/conceito-equipe-do-projeto).

**A lista de categorias veio vazia.** Não há categoria de receita cadastrada. Os sócios criam uma pelo **+ Nova categoria** ou em **Financeiro › Categorias**; o Gerente pede a quem cuida do Financeiro (a própria caixa diz isso).
