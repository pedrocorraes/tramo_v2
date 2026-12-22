---
id: projetos-equipe
titulo: Equipe do projeto (+ Equipe)
resumo: Pôr Coordenadores e Colaboradores para trabalhar num projeto, o que muda para eles e por que a gestão não precisa entrar.
modulo: projetos
ordem: 6
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [equipe, + equipe, add equipe, equipe do projeto, incluir pessoa, coordenador, colaborador, quem edita, permissão, meus projetos, trabalhar no projeto]
relacionados: [conceito-equipe-do-projeto, conceito-papeis, equipe-adicionar, projetos-criar, central-distribuir]   # sem espaço (5): tarefas-quem-pode
arquivos: [src/components/projects/ProjectTeamModal.tsx, src/hooks/useProjectAccess.ts, src/components/projects/ProjectDetailsView.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Estar no escritório não é estar no projeto. A **equipe do projeto** é a lista de Coordenadores e Colaboradores que trabalham **naquele** projeto. Quem está na lista cria e edita as fases e as tarefas do projeto; quem não está só vê as fases e as tarefas, e só chega ao projeto por uma tarefa sua.

## Antes de começar

- A pessoa precisa estar no escritório (artigo [Trazer uma pessoa para a equipe](/ajuda/equipe-adicionar)).
- Só Coordenador e Colaborador entram na equipe do projeto. Sócio Titular, Administrador e Gerente **não entram**: eles já trabalham em todos os projetos.

## Passo a passo

1. Abra o projeto em **Meus Projetos**.
2. No cabeçalho do projeto, clique em **+ Equipe** (a dica do botão diz os papéis que entram, com os nomes do seu escritório).
3. Na janela **Equipe do Projeto**, escolha a pessoa em **Incluir pessoa** e clique em **Incluir**.
4. Repita para cada pessoa. Para tirar alguém, clique em **Remover da equipe** ao lado do nome.

![A janela Equipe do Projeto com uma pessoa incluída](print:projetos-equipe/01-equipe-do-projeto)
*A lista **Na equipe** mostra quem já trabalha no projeto.*

## O que muda para a pessoa

**Antes, fora da equipe:**

- o projeto não aparece para ela em **Meus Projetos**;
- ela só chega ao projeto pelo botão **Projeto**, na janela de uma tarefa dela;
- lá, ela **vê** as fases e as tarefas e mexe só na própria tarefa (o colaborador de uma tarefa trabalha nela como o responsável);
- arquivos, pastas, referências e eletros ela já acrescenta, e muda só o que ela mesma pôs; não apaga nada (a pasta, só a que criou e vazia);
- o Coordenador, mesmo fora da equipe, edita as **informações do projeto** (**Editar** (no cabeçalho do projeto), com os dados do cliente só para leitura), o **briefing** (**Editar** e **Criar briefing**) e escreve **atas** em qualquer projeto a que chega.

**Depois, na equipe:**

- o projeto aparece em **Meus Projetos**, no menu (o item surge quando a pessoa está na equipe de pelo menos um projeto);
- ela cria fases e tarefas e edita **qualquer** tarefa do projeto: status, prioridade, datas, agendamentos, Prazo final, checklist e colaboradores (o Coordenador também escolhe o **responsável** e a **Meta / Estimativa**);
- move as tarefas entre as fases, no **Quadro**, e ajusta o **Cronograma**;
- escreve **atas** (muda as que escreveu; apagar é da gestão) e registra as etapas e o diário da **Obra**;
- apaga a fase vazia e a tarefa que ela mesma criou, se ninguém lançou horas nela;
- arquivos, pastas, referências e eletros continuam como antes: acrescenta e muda só o que acrescentou; apagar é da gestão (a pasta, só a que ela criou e vazia).

**Coordenador e Colaborador na equipe fazem quase o mesmo.** O Coordenador, a mais: escolhe o responsável e a estimativa das tarefas; edita o briefing (**Criar briefing** e **Editar**) e as informações do projeto. O Colaborador lê o briefing e cria atas só na equipe. A tabela completa, com o que muda dentro e fora da equipe, está em [Equipe do projeto: quem trabalha em cada projeto](/ajuda/conceito-equipe-do-projeto).

> [!QUEM-PODE]
> Só Sócio Titular, Administrador e Gerente incluem e tiram pessoas da equipe do projeto.

## O que não muda

- As **informações do projeto** (nome, início, dados do cliente, integrantes, local da obra) são editadas pela gestão e pelo Coordenador, pelo botão **Editar** (no cabeçalho do projeto); o cliente, a categoria e o Valor Contratado, só pela gestão. O Colaborador não edita, dentro ou fora da equipe.
- **+ Convidado** (portal), **+ Equipe**, **Recolher para acompanhamento**, **Financeiro** e as abas **Horas** e **Histórico** continuam só com a gestão.
- Arquivos, pastas, referências, eletros e atas: só a gestão apaga (inclusive uma pasta com arquivos de várias pessoas); quem está na equipe muda só o que acrescentou.

> [!DICA]
> Precisa que uma pessoa faça uma única tarefa de um projeto em que ela não está? Ponha-a como **responsável** ou **colaboradora** da tarefa. Para isso não é preciso entrar na equipe do projeto.

## Perguntas comuns

**Tirei a pessoa da equipe. As tarefas dela somem?** Não. As tarefas continuam com ela; o projeto só sai de **Meus Projetos** e ela volta a apenas ver as fases e as tarefas dos outros. Arquivos, pastas, referências e eletros ela continua acrescentando, e muda só o que ela mesma pôs.

**O Colaborador não vê Meus Projetos no menu.** Ele só vê o item quando está na equipe de pelo menos um projeto. Depois de incluído, o item aparece na próxima vez que a tela carregar.
