---
id: tarefas-meu-kanban
titulo: Meu Kanban: o seu quadro pessoal
resumo: O Meu Kanban, em Minhas Tarefas: o quadro só seu, com data e horário, etiqueta, checklist, repetição e o Calendário.
modulo: tarefas
ordem: 10
papeis: [owner, admin, manager, team, member]
plano: 
rotas: [/my-tasks]
palavras_chave: [meu kanban, quadro pessoal, kanban pessoal, cartão pessoal, lembrete, anotação pessoal, só eu vejo, etiqueta, cor do cartão, checklist do cartão, horário do cartão, repetir cartão, cadeado]
relacionados: [tarefas-minhas-tarefas, calendario-visoes, tarefas-repetir]
arquivos: [src/components/personal/PersonalKanbanBoard.tsx, src/components/personal/PersonalCardModal.tsx, src/hooks/usePersonalKanban.ts, src/pages/GlobalCalendar.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

O **Meu Kanban** é um quadro só seu, para o que não é tarefa do escritório: lembretes, ideias, a lista do que fazer antes de uma reunião. **Ninguém mais vê**, nem a gestão. O cartão não tem responsável, projeto, cronômetro nem horas: não entra nas Métricas nem no custo de ninguém.

## Abrir o quadro

Em **Minhas Tarefas**, no alto, troque a aba **Tarefas** por **Meu Kanban** (a aba tem um cadeado). O quadro vazio oferece **Começar com A fazer, Fazendo e Feito**, que cria as três colunas; ou crie as suas em **Nova coluna**.

![O Meu Kanban com três colunas e cartões](print:tarefas-meu-kanban/01-quadro)
*As colunas são suas: crie, renomeie, mude de lugar e exclua. Os cartões mostram o dia (e a hora), a etiqueta, o checklist e a nota.*

- **Novo cartão**, no pé da coluna, pede só o título; Enter cria e o campo fica aberto para o próximo.
- **Arraste** o cartão para mudar de lugar ou de coluna.
- O menu **⋯** da coluna tem **Renomear**, **Mover para a esquerda**, **Mover para a direita**, **Excluir os concluídos** e **Excluir coluna** (com os cartões dela; o Tramo pergunta antes).

## O cartão

Clique no cartão para abrir a janela dele.

![A janela do cartão pessoal](print:tarefas-meu-kanban/02-cartao)
*O título, a data com o horário, a etiqueta, a repetição, a nota e o checklist.*

- **A bolinha** antes do título conclui o cartão: ele fica riscado e desce para o fim da coluna. Clicar de novo reabre, e ele volta ao lugar.
- **Data** e horário, numa linha: **das** … **às** …. O horário é opcional — **sem horário, o cartão fica o dia inteiro**. Ao escolher o início, o fim vem uma hora depois (dá para mudar). O **X** limpa a data e o horário.
- **Etiqueta**: as bolinhas coloridas; passe o mouse para ver o nome da cor. A primeira, vazia e riscada, é **Sem etiqueta**.
- **Repetir**: **Diária**, **Semanal** ou **Mensal**, e quando termina (**Nunca**, **Até uma data** ou **Depois de N vezes**). A repetição pede a data do cartão.
- **Nota** e **Checklist** (marcar, adicionar, renomear, reordenar e excluir os itens).

O título, a nota, a data, a etiqueta e a repetição vão com o **Salvar**; o checklist e a bolinha gravam na hora. Sair com mudanças não salvas pergunta antes.

## A repetição: um cartão de cada vez

O cartão que se repete não cria uma fila de cópias. Quando você **conclui** o atual (a bolinha), nasce o próximo: o mesmo título, a nota, a etiqueta, o mesmo horário e o checklist desmarcado, com a data seguinte, **na primeira coluna** do quadro. O aviso diz a data do próximo, ou que era a última repetição. Quem conclui com atraso não recebe os cartões dos dias que passaram: o próximo nasce **hoje** ou depois (o dia conta, não a hora).

## No Calendário

O cartão com data aparece no seu **Calendário**, com o mesmo desenho das tarefas e um **cadeado** antes do título (na segunda linha, **Meu Kanban**). Sem horário, fica na faixa do dia inteiro; com horário, no bloco da hora. As próximas datas de um cartão que se repete aparecem esmaecidas, como prévia.

- **Clique** no cartão para abrir a janela dele ali mesmo, no Calendário.
- **Arraste** para mudar o dia e o horário, como nas tarefas: na faixa do dia inteiro, ele fica sem horário; no Mês, muda só o dia.
- Na agenda de outra pessoa, nenhum cartão pessoal aparece.

> [!ATENCAO]
> O Meu Kanban é pessoal de verdade: ninguém, nem a gestão, vê os seus cartões. Para o que a equipe precisa ver, use uma tarefa.

## Perguntas comuns

**Concluí o cartão que se repete e o próximo não apareceu na mesma coluna.** O próximo nasce sempre na primeira coluna do quadro.

**Posso pôr um cartão na agenda de outra pessoa?** Não. O cartão é só seu.
