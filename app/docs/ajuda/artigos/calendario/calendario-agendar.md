---
id: calendario-agendar
titulo: "Agendar: a lista A Agendar"
resumo: Arrastar uma tarefa da lista para a grade, a chave Estimativa, a tarefa maior que o expediente, mais de um agendamento e desagendar.
modulo: calendario
ordem: 3
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [a agendar, agendar, arrastar para o calendário, estimativa, dias úteis, manter neste dia, continuar nos próximos dias úteis, novo agendamento, bloco, desagendar, soltar aqui, standby]
relacionados: [calendario-visoes, central-distribuir, tarefas-status, calendario-mover, calendario-equipe-e-cores]
arquivos: [src/pages/GlobalCalendar.tsx, src/services/taskEstimateService.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

A lista **A Agendar**, à direita do Calendário, reúne as tarefas que já têm responsável e ainda não têm data. Agendar é arrastar a tarefa para o dia e a hora em que ela vai ser feita.

## A lista

![A lista A Agendar ao lado do calendário](print:calendario-agendar/01-lista-a-agendar)
*No alto da lista, o seletor de pessoas, a busca e os filtros; embaixo, os cartões das tarefas sem data.*

- O **seletor de pessoas** decide de quem são as tarefas (e a agenda). Veja [Ver a agenda da equipe](/ajuda/calendario-equipe-e-cores).
- **Buscar**, os filtros de **Prioridade** e **Status**, e o botão de **ordenar por prioridade**.
- **Tarefa** ou **Projeto** muda o que vem primeiro no cartão.
- A chave **Standby** mostra também as tarefas de projeto em Standby, escondidas por padrão.
- A chave **Estimativa**, ligada por padrão, decide o tamanho do agendamento ao soltar (veja abaixo).

Cada cartão mostra a prioridade, o nome e o projeto, e os ícones de descrição, comentário e colaborador. Com duas ou mais pessoas selecionadas, o fundo do cartão tem a cor do responsável. Clicar no cartão abre a tarefa.

## Arrastar para a grade

1. Segure o cartão e leve-o até o dia e a hora na grade.
2. Solte. A tarefa ganha **Início** e **Fim do Trabalho** e sai da lista.

O tamanho do agendamento:

- com a chave **Estimativa** desligada, ou numa tarefa sem estimativa, o bloco tem **1 hora**;
- com a chave ligada e uma **Meta / Estimativa** na tarefa, o bloco tem o tamanho da estimativa. Se ela não cabe na jornada do responsável naquele dia, o Tramo pergunta: **Tarefa maior que o expediente**, com **Manter neste dia** (um bloco só) ou **Continuar nos próximos dias úteis** (um bloco por dia de trabalho, pulando o fim de semana). Se o bloco passaria da meia-noite, a divisão acontece sem perguntar.
- soltar na linha de dia inteiro, na visão Mês, marca a tarefa como **Dia Todo**.

Uma tarefa em **Standby** sai de Standby ao ser agendada e passa para **A Fazer**. Uma tarefa de outra rodada de revisão guarda o agendamento antigo como registro antes de receber o novo.

## Mais de um agendamento

Uma tarefa pode ter vários blocos. Na janela da tarefa, clique em **Novo Agendamento**: a janela fecha e aparece a faixa "Agendando: … — clique em um slot para fixar". Clique no horário desejado. Os blocos aparecem na janela da tarefa como **Agendamento 2 / 3**, e o **Tempo Programado** soma todos.

## Desagendar

- Arraste o bloco da grade de volta para a lista **A Agendar** e solte em qualquer ponto dela ("Soltar em qualquer lugar aqui para desagendar"). A tarefa volta para a lista, sem data.
- Se a tarefa tem blocos extras, o Tramo confirma antes: os blocos desta rodada são removidos; os registros de revisões anteriores ficam.
- Arrastar um bloco extra para a lista remove só aquele bloco.
- Na janela da tarefa, o botão **Desagendar** faz o mesmo.

> [!ATENCAO]
> Os itens de checklist não se agendam separados: o cartão tracejado abre a tarefa principal, e a data é sempre a dela.

> [!DICA]
> Precisa agendar para alguém que ainda não está na lista? Selecione a pessoa no seletor. A lista mostra só as tarefas das pessoas selecionadas.

## Perguntas comuns

**Soltei a tarefa e ela voltou para a lista com um aviso.** O Tramo não conseguiu gravar ("Não foi possível agendar a tarefa"). Confira se a tarefa continua existindo e tente de novo; se persistir, abra a tarefa e agende pelas datas.

**A estimativa é grande demais e o Tramo não dividiu.** Quando a divisão não cabe em um ano de dias úteis, aparece "Estimativa grande demais para dividir automaticamente — agende manualmente". Agende pela janela da tarefa, em blocos.

**A tarefa some da lista ao ser agendada. Como acho de novo?** Ela está na grade, no dia agendado, e em **Minhas Tarefas** do responsável. Para tirá-la da grade, desagende.
