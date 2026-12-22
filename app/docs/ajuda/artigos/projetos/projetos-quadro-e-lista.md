---
id: projetos-quadro-e-lista
titulo: "Fases e tarefas: Lista e Quadro"
resumo: Ver e criar fases, arrastar tarefas entre elas no Quadro, mudar o status na Lista, a fase Geral e quem pode mexer.
modulo: projetos
ordem: 4
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/projects/:id/board]
palavras_chave: [fases, quadro, lista, kanban do projeto, nova fase, nova tarefa, adicionar tarefa, mover tarefa, geral, excluir fase, colunas do projeto]
relacionados: [conceito-geral-e-progresso, tarefas-criar, projetos-pagina, tarefas-status, projetos-equipe]
arquivos: [src/components/projects/ProjectProcessBoard.tsx, src/components/projects/ProjectTaskList.tsx, src/pages/ProjectBoard.tsx]
publico: sim
atualizado_em: 2026-11-14
aula:
---

As **fases** são as etapas do projeto — as do Template com que ele foi criado (nos Templates do sistema, por exemplo: Pré-projeto, Estudo preliminar, Anteprojeto…) —, e as **tarefas** vivem dentro delas. Na aba **Processos**, a **Lista** mostra as fases em sequência; o **Quadro** mostra uma coluna por fase.

## A Lista

![A Lista do projeto, com as fases e as tarefas](print:projetos-quadro-e-lista/02-lista)
*Cada fase abre e fecha pela seta; as colunas são Tarefa, Responsável, Status, Prioridade e Prazo.*

- Cada fase é um bloco com as suas tarefas. Clique na tarefa para abrir a janela dela.
- O **Status** muda ali mesmo, pela lista suspensa da linha. Para **Travado**, o Tramo pede o motivo. O **Responsável** também (a gestão e o Coordenador na equipe): **Remover responsável** numa tarefa agendada pergunta **Tirar o responsável?** e, com **Tirar e desagendar**, tira as datas junto.
- **Prazo** mostra o Prazo final, com **Atrasado** quando já passou e **A reagendar** quando o agendamento terminou sem a tarefa ser concluída.
- **Adicionar tarefa**, no fim de cada fase, cria uma tarefa já naquela fase.
- Num projeto em **Acompanhamento**, as fases ficam recolhidas e só a **Geral** aceita tarefas novas.

## O Quadro

![O Quadro do projeto, com uma fase em destaque](print:projetos-quadro-e-lista/01-quadro)
*Cada coluna é uma fase. Arraste os cartões entre as colunas.*

- Arraste uma tarefa de uma coluna para outra para mudá-la de fase.
- **Nova Tarefa**, no fim da coluna, cria uma tarefa na fase.
- **Nova Fase** cria uma coluna nova (digite o nome e confirme). Uma fase não pode se chamar "Geral".
- A lixeira de uma fase aparece só quando ela está **vazia**; a Geral nunca tem lixeira.

## A fase Geral

Todo projeto nasce com a fase **Geral**, criada pelo Tramo. Ela é para o que não pertence a uma etapa: reuniões, ajustes, o acompanhamento depois da entrega. As tarefas da Geral **não entram no progresso** do projeto. Veja [A fase Geral e o progresso](/ajuda/conceito-geral-e-progresso).

## Quem pode

- A **gestão** e quem está na **equipe do projeto** criam fases e tarefas, movem tarefas entre fases e editam qualquer tarefa do projeto.
- Apagar uma fase: só vazia. A gestão apaga qualquer fase vazia; quem está na equipe, a fase vazia que ele mesmo criou.
- Trocar o responsável e a estimativa de uma tarefa: a gestão e o Coordenador na equipe do projeto.
- Fora da equipe, Coordenador e Colaborador só leem a Lista e o Quadro e mexem nas próprias tarefas (as em que são responsáveis ou colaboradores).

> [!ATENCAO]
> Uma fase com tarefas não se apaga, nem pela gestão. Mova ou apague as tarefas primeiro. A Geral não se apaga nunca.

> [!DICA]
> As fases vêm do Template. Para um projeto repetir sempre as mesmas fases, ajuste o Template em **Processos e Templates**; os projetos já criados não mudam.

> [!CELULAR]
> No celular, o Quadro rola de lado (deslize para ver as outras fases) e a Lista rola de lado dentro do cartão.

## Perguntas comuns

**Movi a tarefa de fase e o progresso não mudou.** O progresso conta tarefas concluídas, não a fase em que estão. Ele muda ao concluir.

**As fases vieram do Template e quero outras neste projeto.** Crie as fases novas com **Nova Fase**, mova as tarefas para elas e apague as fases que ficaram vazias. O Template não muda.

**O botão Nova Fase não aparece.** Você não está na equipe do projeto. Peça à gestão para incluir você (**+ Equipe**).
