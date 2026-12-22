---
id: calendario-visoes
titulo: As visões do Calendário
resumo: Mês, Semana, Dia e Agenda (e 3 dias no celular), Hoje, Anterior e Próximo, o fim de semana escondido e o que cada bloco mostra.
modulo: calendario
ordem: 1
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/calendar]
palavras_chave: [calendário, agenda, mês, semana, dia, hoje, fim de semana, ocultar fim de semana, filtros do calendário, minha agenda, cores do calendário]
relacionados: [calendario-criar-tarefa, calendario-agendar, calendario-equipe-e-cores, celular-calendario, tarefas-meu-kanban]
arquivos: [src/pages/GlobalCalendar.tsx, src/components/calendar/CalendarToolbar.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

O **Calendário** é a agenda do escritório: cada tarefa agendada aparece como um bloco no dia e na hora marcados. Você vê a sua agenda; a gestão vê também a das outras pessoas.

## As visões

No alto do calendário, a barra tem **Hoje**, **Anterior** e **Próximo**, e as visões:

- **Mês**: os dias do mês, com as tarefas de cada um. Um dia cheio mostra "+N mais".
- **Semana**: sete colunas, uma por dia, com a grade de horas. É a visão que abre no computador.
- **Dia**: um dia só, com a grade de horas.
- **Agenda**: a lista das tarefas por dia, com data, hora e nome.

Em **Semana** e **Mês**, o botão **Ocultar fim de semana** esconde sábado e domingo; a escolha fica lembrada neste navegador. No celular, as visões são **Dia**, **3 dias**, **Mês** e **Agenda**. Veja [O Calendário no celular](/ajuda/celular-calendario).

![O Calendário na visão Semana](print:calendario-visoes/01-semana)
*A grade mostra as horas do expediente do escritório. Cada bloco é um agendamento.*

## O que aparece

- **Cada bloco** traz o nome da tarefa e o projeto (ou o setor). Clique no bloco para abrir a janela da tarefa.
- A cor do bloco segue a **prioridade** da tarefa. Com duas ou mais pessoas selecionadas, a cor passa a ser a **da pessoa**.
- Uma tarefa com mais de um agendamento aparece em cada um deles. Os **itens de checklist** atribuídos a você aparecem na data da tarefa, tracejados.
- Uma tarefa que se repete aparece em cada repetição.
- Na **sua** agenda, os cartões do seu **Meu Kanban** com data aparecem com o mesmo desenho das tarefas e um **cadeado** antes do título (na segunda linha, **Meu Kanban**): sem horário, na faixa do dia inteiro; com horário, no bloco da hora. Clique para abrir o cartão ali mesmo; arraste para mudar o dia e o horário. Ninguém mais os vê. Veja [Meu Kanban](/ajuda/tarefas-meu-kanban).
- Os filtros **Prioridade** e **Status**, ao lado do título, filtram o que a grade mostra.

**De quem é a agenda.** Coordenador e Colaborador veem a própria agenda: as tarefas em que são responsáveis ou colaboradores. A gestão escolhe quem ver no seletor de pessoas, na lista **A Agendar**, e pode ver várias pessoas de uma vez. Veja [Ver a agenda da equipe](/ajuda/calendario-equipe-e-cores).

## Ao lado do calendário

Para a gestão, a lista **A Agendar** fica à direita, com as tarefas que têm responsável e ainda não têm data. Arrastar uma delas para a grade agenda a tarefa. Veja [Agendar: a lista A Agendar](/ajuda/calendario-agendar).

No alto, ao lado do título, o seletor do **horário do escritório** (por exemplo, 08:00 — 20:00) define as horas da grade. Veja [O horário do escritório](/ajuda/calendario-expediente).

> [!DICA]
> Ficou perdido em outro mês? **Hoje** volta para o dia de hoje em qualquer visão.

> [!CELULAR]
> No celular não há a visão Semana nem o botão do fim de semana, e nada se arrasta: tocar num horário cria uma tarefa e tocar num bloco abre a tarefa.

## Perguntas comuns

**Uma tarefa minha não aparece no Calendário.** Ela não tem agendamento (está em **A Agendar**, para a gestão) ou tem só o Prazo final, que não entra na grade. Abra a tarefa e dê a ela um **Início** e um **Fim do Trabalho**.

**O bloco ocupa o sábado e o domingo.** Um agendamento feito à mão que atravessa o fim de semana aparece inteiro na grade, mas as horas só contam nos dias de trabalho do responsável.

**As cores mudaram.** Você selecionou mais de uma pessoa: com duas ou mais, cada pessoa tem a sua cor. Com uma só, a cor é a da prioridade.
