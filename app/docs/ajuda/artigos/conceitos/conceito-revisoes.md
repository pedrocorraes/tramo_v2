---
id: conceito-revisoes
titulo: Revisões
resumo: Cada registro de horas é Original ou Revisão 01, 02…; como a rodada sobe, por que isso mede o retrabalho e onde aparece.
modulo: conceitos
ordem: 5
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [revisão, revisões, revisão 01, original, retrabalho, rodada, em revisão, corrigir revisão, horas de revisão, registro da rodada]
relacionados: [projetos-horas, tarefas-lancar-horas, tarefas-status, tarefas-cronometro]
arquivos: [src/components/projects/ProjectTimeDashboard.tsx, src/components/projects/modals/TaskDetailsModal.tsx, src/utils/timerStatusRules.ts, src/utils/taskSchedule.ts]
publico: sim
atualizado_em: 2026-10-28
aula:
---

Num escritório de arquitetura, uma tarefa raramente é feita uma vez só: o cliente pede ajustes e o trabalho volta. O Tramo registra isso com as **revisões**: cada registro de horas pertence a uma rodada, **Original** ou **Revisão 01**, **02**…, e o retrabalho fica visível em vez de se misturar ao trabalho original.

## Como a rodada sobe

- A tarefa começa na rodada **Original**.
- Cada vez que ela **entra** no status **Em Revisão**, o Tramo soma uma rodada: ao lado do status aparece **Revisão 01**, depois **Revisão 02**… Sair de Em Revisão e voltar conta uma rodada nova.
- As horas lançadas a partir daí, pelo cronômetro ou à mão, levam o número da rodada.
- Dar play numa tarefa Em Revisão mantém o status, de propósito: se o play a tirasse de revisão, a volta somaria outra rodada.

![O campo Revisão no lançamento de horas](print:conceito-revisoes/01-seletor-de-revisao)
*A gestão escolhe a rodada de um registro ao lançar ou editar as horas.*

## O que mais a revisão muda

- **O agendamento**: se a tarefa entra em revisão com o agendamento já terminado, ele vira um registro da rodada anterior e as datas da tarefa ficam vazias. A tarefa aparece como **A reagendar**, com o motivo "em Revisão 02 — sem agendamento para esta rodada", até ganhar um agendamento novo. Desagendar remove só os blocos da rodada atual; os registros das anteriores ficam.
- **A aba Horas do projeto**: em **Tempo e Custo por Atividade**, cada tarefa mostra as horas por ciclo, Original e Revisões, e a soma. É ali que se vê quanto do projeto foi retrabalho.
- **Corrigir**: a gestão clica em **Revisão 0N**, ao lado do status, e usa **Corrigir revisão** para acertar o número; e muda a rodada de um registro na edição das horas.

## Por que medir

- Para precificar: um tipo de projeto que sempre vai à terceira revisão custa mais do que o orçamento previu.
- Para conversar com o cliente: "esta é a terceira rodada de ajustes" é um fato registrado.
- Para a equipe: a tarefa em revisão fica Em Revisão, e não "A Fazer" de novo, então ninguém perde o histórico.

> [!DICA]
> Use **Em Revisão** só quando o trabalho voltou de verdade. Para uma pausa ou um bloqueio, use **Travado**, que não soma rodada.

## Perguntas comuns

**A tarefa está em Revisão 03 e foram só dois pedidos do cliente.** Alguém passou por Em Revisão sem querer. A gestão corrige o número em **Corrigir revisão**.

**As horas da revisão aparecem na aba Horas, mas não no Financeiro.** Certo: a aba Horas mede tempo e custo; o Financeiro mede receitas e despesas. O custo do retrabalho entra na margem do projeto, na aba Horas.

**Posso lançar horas numa rodada antiga?** A gestão pode, escolhendo a rodada no campo **Revisão** do lançamento.
