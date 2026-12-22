---
id: tarefas-minhas-tarefas
titulo: "Minhas Tarefas: as seis colunas"
resumo: A Fazer, Em Andamento, Em Revisão, Travado, Concluído e Standby; arrastar entre elas, o que cada coluna significa e o que aparece aqui.
modulo: tarefas
ordem: 3
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/my-tasks]
palavras_chave: [minhas tarefas, kanban, quadro, colunas, a fazer, em andamento, em revisão, travado, concluído, standby, arrastar, meu quadro]
relacionados: [tarefas-status, celular-tarefas, comece-dia-a-dia, tarefas-janela, tarefas-meu-kanban]
arquivos: [src/pages/UserKanban.tsx, src/utils/recurrenceView.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

**Minhas Tarefas** é o seu quadro: tudo o que é seu, em seis colunas, uma por status. Arrastar um cartão de uma coluna para outra muda o status da tarefa.

## As abas Tarefas e Meu Kanban

No alto, **Tarefas** é o quadro das suas tarefas (o que este artigo descreve) e **Meu Kanban**, com o cadeado, é o seu quadro pessoal, que só você vê. Veja [Meu Kanban: o seu quadro pessoal](/ajuda/tarefas-meu-kanban).

## O que aparece aqui

- As tarefas em que você é o **responsável** e as em que é **colaborador** (com o ícone de duas pessoas no cartão).
- Os **itens de checklist** atribuídos a você, como cartões tracejados.
- A tarefa de uma **proposta** atribuída a você aparece como as outras, com o nome do projeto. A janela dela não tem o botão **Projeto**: a proposta é só da gestão.
- As **concluídas** ficam na coluna por **7 dias** e depois saem. O botão **Arquivar**, no alto da coluna, tira todas da tela agora (elas continuam concluídas no projeto).
- De uma tarefa que se repete, aparece a repetição pendente mais antiga, com o selo "Repete toda semana" e a data; se uma repetição está em revisão, ela também aparece.

Cada cartão mostra o projeto (ou o setor, com a bolinha da cor dele), a prioridade, o Prazo final com "(!)" quando já passou, e os ícones de descrição e comentário.

![Minhas Tarefas com as seis colunas](print:tarefas-minhas-tarefas/01-seis-colunas)
*A ordem das colunas segue o caminho da tarefa: A Fazer, Em Andamento, Em Revisão, Travado, Concluído e, no fim, Standby.*

## As colunas

- **A Fazer**: distribuída e ainda não começada.
- **Em Andamento**: em execução. Ligar o cronômetro leva a tarefa para cá.
- **Em Revisão**: entregue e esperando revisão (ou de volta para ajustes).
- **Travado**: parada por um motivo que o Tramo pede ao mover para cá.
- **Concluído**: feita; fica 7 dias à vista.
- **Standby**: tarefas de projeto esperando a vez, agrupadas por projeto. Tarefa avulsa não fica em Standby.

O significado de cada status e o que muda ao trocar estão em [Status da tarefa](/ajuda/tarefas-status).

## Arrastar

1. Segure o cartão e leve até outra coluna.
2. Solte. O status muda na hora, sem abrir a tarefa.
3. Para **Travado**, a janela **Travar esta tarefa** pede o motivo (opcional); **Cancelar** deixa o cartão onde estava.

Quem tem só um **item do checklist** atribuído não muda o status arrastando: o cartão volta e o Tramo avisa. O colaborador da tarefa muda, como o responsável. Clique no cartão para abrir a tarefa.

![Minhas Tarefas no celular, uma coluna por vez](print:tarefas-minhas-tarefas/02-celular)
*No celular, deslize para ver as outras colunas.*

> [!DICA]
> O selo do projeto no cartão é um atalho: clique nele para abrir a página do projeto.

> [!CELULAR]
> No celular aparece uma coluna por vez, com encaixe ao deslizar. Para arrastar para uma coluna fora da tela, leve o cartão até a borda.

## Perguntas comuns

**Uma tarefa minha não está aqui.** Confira se ela está em **Standby** (a última coluna) ou se foi concluída há mais de 7 dias. Se é uma tarefa que se repete, só a repetição mais antiga aparece. O Colaborador vê aqui só as tarefas dos projetos que ele pode ler: os da equipe dele e os das tarefas atribuídas a ele.

**Arrastei para Concluído e a tarefa sumiu.** Ela está na coluna Concluído, por 7 dias. Se você clicou em **Arquivar**, ela só saiu da tela.

**Arrastei uma avulsa para Standby e não foi.** Só tarefa de projeto fica em Standby.
