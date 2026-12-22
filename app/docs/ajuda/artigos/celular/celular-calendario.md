---
id: celular-calendario
titulo: O Calendário no celular
resumo: As vistas Dia, 3 dias, Mês e Agenda, tocar num horário para criar a tarefa, a gaveta do dia no Mês e a lista A agendar.
modulo: celular
ordem: 3
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [calendário no celular, agenda, dia, 3 dias, mês, tocar no horário, nova tarefa neste dia, gaveta do dia, a agendar no celular]
relacionados: [celular-usar-e-instalar, celular-o-que-da-para-fazer, tarefas-criar, calendario-visoes, calendario-criar-tarefa]
arquivos: [src/pages/GlobalCalendar.tsx, src/components/calendar/DayTasksSheet.tsx, src/components/calendar/CalendarToolbar.tsx]
publico: sim
atualizado_em: 2026-10-28
aula:
---

No celular, o **Calendário** abre na vista **Dia** de hoje e troca o arrastar pelo toque: tocar num horário vazio cria uma tarefa, tocar numa tarefa abre a janela dela. O resto é o mesmo Calendário do computador.

## As vistas

A barra do topo tem **Hoje**, **Anterior** e **Próximo**, e quatro vistas:

- **Dia**: a grade de horas de um dia, no horário do escritório.
- **3 dias**: três colunas a partir do dia escolhido; **Anterior** e **Próximo** andam de 3 em 3 dias.
- **Mês**: cada tarefa é uma barrinha na cor da prioridade, sem texto. Tocar no número de um dia abre a lista das tarefas dele.
- **Agenda**: a lista das tarefas por dia, com data, hora e nome.

A vista **Semana** fica só no computador; o botão **Ocultar fim de semana** também.

![O Calendário no celular, na vista Dia](print:celular-calendario/01-vista-dia)
*A vista Dia mostra as horas do expediente do escritório. Deslize para ver o resto do dia.*

## Criar uma tarefa

- Em **Dia** e **3 dias**: toque num horário vazio. A janela **Nova Tarefa** abre com aquele horário (30 minutos). Rolar a grade não cria nada; só o toque parado.
- Em **Mês**: toque no dia e, na gaveta, em **Nova tarefa neste dia**. A tarefa começa no início do expediente, com 1 hora.
- Nada é gravado até você tocar em **Criar**.

Com duas ou mais pessoas selecionadas (gestão), o Tramo pergunta antes **Para quem é esta tarefa?**.

![A vista Mês com a gaveta de um dia aberta](print:celular-calendario/02-mes-gaveta)
*A gaveta lista as tarefas do dia: hora, nome e projeto. Tocar numa tarefa abre a janela dela.*

## O que não se faz no celular

- **Arrastar e esticar** tarefas na grade. Para mudar o dia ou a hora, abra a tarefa e altere as datas.
- **Arrastar da lista A agendar** para um horário. A lista existe, atrás do botão **A agendar (N)** no topo, para consulta e para abrir cada tarefa; agendar é pela janela da tarefa, nas datas.
- Os filtros de prioridade e status da grade e o seletor do horário do escritório ficam no computador.

> [!QUEM-PODE]
> O botão **A agendar (N)** e o seletor de pessoas aparecem só para a gestão. Coordenador e Colaborador veem a própria agenda.

> [!DICA]
> Na vista **Mês**, um dia cheio mostra "+N mais". Tocar nele abre a mesma gaveta, com todas as tarefas do dia.

## Perguntas comuns

**Toquei num horário e nada aconteceu.** O toque precisa ser parado, em um espaço vazio da grade. Depois de rolar, espere a grade parar e toque de novo.

**Quero ver a semana inteira.** No celular, a vista mais larga é **3 dias**. Vire o aparelho na horizontal para ver melhor; a vista Semana continua só no computador.

**A tarefa que criei no celular ficou com 30 minutos.** É o padrão do toque. Ajuste o **Fim do Trabalho** na janela da tarefa, antes ou depois de criar.
