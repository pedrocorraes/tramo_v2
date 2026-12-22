---
id: calendario-criar-tarefa
titulo: Criar uma tarefa num horário
resumo: Clicar (ou tocar) num horário vazio abre a janela Nova Tarefa com aquele horário; com várias pessoas, o Tramo pergunta para quem é.
modulo: calendario
ordem: 2
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [criar tarefa no calendário, clicar no horário, horário vazio, nova tarefa, para quem é esta tarefa, agendar tarefa nova, compromisso]
relacionados: [tarefas-criar, calendario-visoes, calendario-agendar, celular-calendario]
arquivos: [src/pages/GlobalCalendar.tsx, src/components/projects/modals/TaskDetailsModal.tsx]
publico: sim
atualizado_em: 2026-10-28
aula:
---

O jeito mais rápido de marcar um compromisso ou uma tarefa nova é clicar no horário em que ela vai acontecer. A janela abre já com o dia e a hora preenchidos.

## Passo a passo

1. Abra o **Calendário** em **Semana** ou **Dia**.
2. Clique num horário vazio. Um clique cria uma tarefa de 30 minutos; clicar e arrastar para baixo marca o período inteiro.
3. A janela **Nova Tarefa** abre com o **Início** e o **Fim do Trabalho** daquele horário e você como responsável.
4. Dê um título; escolha o **Projeto** e a **Fase**, ou deixe sem projeto para uma tarefa avulsa.
5. Clique em **Criar Tarefa**. Nada é gravado antes disso.

![A janela Nova Tarefa aberta por um clique no horário, com o Início e o Fim do Trabalho em destaque](print:calendario-criar-tarefa/01-horario-clicado)
*O horário clicado vira o agendamento da tarefa nova.*

Com duas ou mais pessoas selecionadas no seletor, o Tramo pergunta antes **Para quem é esta tarefa?** e lista as pessoas selecionadas.

## O que cada papel cria por aqui

- **Gestão**: tarefa de projeto, do escritório ou avulsa, para qualquer pessoa.
- **Coordenador**: tarefa de projeto nos projetos em que está na equipe, ou avulsa para si.
- **Colaborador**: só a avulsa, já com ele como responsável.

Os tipos de tarefa e os outros lugares para criar estão em [Criar uma tarefa](/ajuda/tarefas-criar).

> [!DICA]
> Clicou em cima de um bloco em vez do espaço vazio? A janela que abre é a da tarefa existente. Feche e clique num ponto livre da grade.

> [!CELULAR]
> No celular, toque parado num horário vazio (**Dia** e **3 dias**) ou use **Nova tarefa neste dia** na gaveta do **Mês**.

## Perguntas comuns

**Cliquei no horário e a tarefa nasceu em Standby.** Escolheu um projeto e tirou o responsável? Tarefa de projeto sem responsável fica em Standby. Mantenha um responsável para ela ir para **A Fazer**.

**Quero uma tarefa que ocupe o dia inteiro.** Na janela, marque **Dia Todo**. Na visão Mês, clique no dia.

**A janela abriu com o dia errado nas horas da noite.** Confira o **Início do Trabalho** antes de criar e corrija a data se precisar.
