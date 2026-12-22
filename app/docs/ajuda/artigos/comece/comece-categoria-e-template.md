---
id: comece-categoria-e-template
titulo: "Antes do primeiro projeto: Categoria de Receita e Template"
resumo: Para que servem os dois campos da janela Novo Projeto, qual escolher e os Templates que já vêm prontos.
modulo: comece
ordem: 7
papeis: [owner, admin, manager]
plano:
rotas: [/projects/templates]   # até o artigo templates-processo existir (rodada 4)
palavras_chave: [categoria de receita, categoria, template, modelo de processo, processos e templates, fases, tipo de projeto, arquitetura, interiores]
relacionados: [projetos-criar, clientes-cadastrar, conceito-categorias, conceito-template]   # rodada 4/5: templates-processo
arquivos: [src/components/projects/modals/NewProjectModal.tsx, src/pages/ProjectTemplates.tsx, src/components/construction-templates/TaskTemplatesList.tsx, src/pages/financeiro/Categorias.tsx, src/pages/ProjectDetails.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A janela **Novo Projeto** tem dois campos que merecem uma decisão antes do primeiro projeto: a **Categoria de Receita** e o **Modelo de Processo (Template)**. O primeiro liga o projeto ao Financeiro; o segundo traz as fases e as tarefas prontas.

![Os campos Categoria de Receita e Template na janela Novo Projeto](print:comece-categoria-e-template/01-campos-no-novo-projeto)
*Os dois campos ficam na janela **Novo Projeto**. A categoria é obrigatória; o Template, não.*

## Categoria de Receita

- É a categoria do Financeiro em que as receitas do projeto vão entrar: por exemplo, **Projeto de Arquitetura** ou **Projeto de Interiores**. Ela também funciona como o **tipo** do projeto.
- A lista vem de **Financeiro › Categorias**, aba **Receitas**. O escritório já começa com um conjunto de categorias; o Sócio Titular e o Administrador criam outras em **Nova Categoria**.
- Ao lançar a primeira receita do projeto, o Tramo cria dentro da categoria uma **subcategoria com o nome do projeto**. Assim, os relatórios mostram quanto entrou por projeto.

> [!DICA]
> Escolha categorias por **tipo de serviço** (arquitetura, interiores, consultoria, acompanhamento de obra), não por cliente. O cliente já fica registrado no projeto.

## Template

- O Template é o **modelo de processo**: as fases e as tarefas que todo projeto daquele tipo tem. Ao criar o projeto, o Tramo **copia** o Template para dentro dele; depois disso, mudar o Template não muda o projeto.
- O Tramo traz dois Templates do sistema: **Projeto de Arquitetura** e **Projeto de Interiores**. Eles aparecem com um cadeado (**Template Padrão**) e não se editam; para ajustar, use **Duplicar**: o Tramo pede o nome da cópia numa janela (**Duplicar template**), já preenchida com "Cópia de …", e a cópia nasce editável.
- O escritório cria os seus em **Projetos › Processos e Templates**, aba **Processos Internos**, pelo botão **Novo Template**: fases, tarefas, checklists e estimativas de horas.
- Os Templates que não interessam podem ser escondidos com **Ocultar da minha lista**; eles ficam em **Modelos Ocultos**, de onde voltam.

![A aba Processos Internos, com os Templates do sistema e os do escritório](print:comece-categoria-e-template/02-lista-de-templates)
*Os Templates do sistema vêm prontos; os do escritório podem ser editados.*

## O que escolher no primeiro projeto

1. **Categoria:** a que corresponde ao serviço contratado.
2. **Template:** o do sistema que mais se parece com o seu processo. Depois de dois ou três projetos, duplique-o e ajuste as fases do jeito do escritório.
3. Sem Template, o projeto nasce só com a fase **Geral**. Depois, você monta as fases à mão, no Quadro, ou aplica um Template (abaixo).

## Aplicar um Template depois

Um projeto criado **sem** Template pode receber um depois, em vez de você montar as fases à mão:

1. Na página do projeto, clique em **Adicionar Template**, no cabeçalho. No celular, o botão aparece só como ícone.
2. Na janela **Aplicar Template**, escolha o modelo em **Selecione um modelo...**.
3. Clique em **Aplicar Template**.

- As fases do Template entram **depois** das fases que o projeto já tem. Nada é apagado.
- As tarefas do Template chegam em **Standby**, sem responsável e sem datas, com as estimativas e os checklists.
- O botão só aparece em projeto **sem** Template, e só para a gestão. Depois de aplicado, ele some: o Template se aplica uma vez só.

> [!ATENCAO]
> A fase **Geral** existe em todo projeto e não conta no progresso. Um Template não pode ter uma fase chamada "Geral".

## Perguntas comuns

**Posso mudar a categoria do projeto depois?** Hoje a janela **Editar** (do cabeçalho do projeto) não troca a categoria: ela é escolhida na criação. As receitas, porém, podem ser lançadas em qualquer categoria, projeto por projeto.

**Quem edita os Templates?** A gestão: Sócio Titular, Administrador e Gerente. Coordenador e Colaborador não abrem Processos e Templates.

**O Template serve para obra e briefing também?** Para a obra existem os **Roteiros de Obra**, e para o briefing os **Modelos de briefing**. A ideia é a mesma: um modelo copiado para cada projeto.
