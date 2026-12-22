---
id: conceito-geral-e-progresso
titulo: A fase Geral e o progresso do projeto
resumo: A Geral nasce com o projeto e fica fora do progresso; o Tramo calcula o progresso ("—" = nada fora da Geral); fase com tarefa não se apaga.
modulo: conceitos
ordem: 8
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [geral, fase geral, progresso, porcentagem do projeto, conclusão, traço no progresso, apagar fase, fase com tarefa, coluna geral]
relacionados: [projetos-quadro-e-lista, projetos-recolher-reabrir, projetos-lista, conceito-ciclo-do-projeto]   # rodada 5: faq-progresso-com-traco
arquivos: [src/components/projects/ProjectProcessBoard.tsx, src/components/projects/ProjectTaskList.tsx, src/pages/Projects.tsx, src/utils/projectAccess.ts]
publico: sim
atualizado_em: 2026-10-28
aula:
---

Todo projeto tem uma fase chamada **Geral**, criada pelo Tramo junto com o projeto. Ela guarda o que não é etapa (reuniões, ajustes, o acompanhamento depois da entrega), e por isso fica fora da conta do progresso.

## A Geral

- Nasce com o projeto, por qualquer caminho (Novo Projeto, Fechar Contrato, Template). Só existe uma por projeto.
- **Não se apaga**, nem pela gestão. As outras fases se apagam só quando estão vazias.
- Uma fase nova não pode se chamar "Geral", nem no projeto nem no Template.
- No **Acompanhamento**, é a única fase que continua aberta e aceitando tarefas novas; nas listas de tarefas e na carga da equipe, só as tarefas da Geral de um projeto recolhido contam.

## O progresso

![A barra de progresso de um projeto na lista](print:conceito-geral-e-progresso/01-barra-de-progresso)
*A coluna Progresso mostra a porcentagem de tarefas concluídas fora da Geral.*

- **Progresso** = tarefas concluídas fora da Geral ÷ todas as tarefas fora da Geral. As tarefas da Geral não entram, nem no numerador nem no denominador.
- É calculado pelo Tramo a cada mudança de tarefa. Ninguém digita o progresso.
- **"—"** (um traço, sem barra) quer dizer que o projeto não tem tarefas fora da Geral: não há o que medir. Acontece em projetos criados sem Template, com tarefas só na Geral.
- Em 100%, a página do projeto sugere **Recolher para acompanhamento**.

A coluna **Etapa** da lista de projetos segue a mesma regra: "—" quando só há tarefas na Geral.

## Fase com tarefa não se apaga

- A lixeira de uma fase só aparece quando ela está vazia. Para apagar uma fase com tarefas, mova ou apague as tarefas antes.
- Quem está na equipe do projeto apaga só a fase vazia que ele mesmo criou; a gestão, qualquer fase vazia.

> [!DICA]
> Reunião de alinhamento, visita, ajuste pedido pelo cliente depois da entrega: tudo isso é tarefa da **Geral**. Assim o progresso continua medindo só as etapas do projeto.

## Perguntas comuns

**O progresso mostra "—" e o projeto tem tarefas.** Todas elas estão na Geral. Crie as fases (ou aplique um Template) e mova as tarefas para elas.

**Concluí uma tarefa da Geral e o progresso não mudou.** É o esperado: a Geral não entra na conta.

**Quero apagar a Geral de um projeto sem acompanhamento.** Não dá, e não precisa: uma Geral vazia não aparece nas listas de tarefas nem atrapalha o progresso.
