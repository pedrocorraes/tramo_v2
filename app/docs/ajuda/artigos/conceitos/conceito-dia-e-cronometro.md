---
id: conceito-dia-e-cronometro
titulo: Dia de trabalho, cronômetro e Aproveitamento
resumo: O dia (ponto) e o cronômetro (tarefa) são medidas diferentes; Aproveitamento, Capacidade utilizada e Saldo da jornada comparam as duas.
modulo: conceitos
ordem: 4
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [dia de trabalho, ponto, jornada, cronômetro, aproveitamento, capacidade utilizada, saldo da jornada, horas de ponto, horas em tarefas, desempenho, eficiência]
relacionados: [dia-iniciar-encerrar, tarefas-cronometro, dia-horas-a-conferir, comece-dia-a-dia]   # rodada 4: equipe-desempenho, equipe-capacidade
arquivos: [src/components/projects/modals/MemberPerformanceView.tsx, src/utils/workShifts.ts, src/components/layout/WorkShiftWidget.tsx]
publico: sim
atualizado_em: 2026-11-11
aula:
---

O Tramo mede o tempo de duas formas, de propósito. O **dia** é a jornada da pessoa, como um ponto: começa no **Iniciar Dia** e termina no **Encerrar o dia**, com intervalos. O **cronômetro** é o tempo em cada tarefa. Comparar os dois é o que diz se o dia rendeu.

## Duas medidas, dois registros

| | O dia (ponto) | O cronômetro (tarefa) |
|---|---|---|
| Mede | quanto tempo a pessoa esteve trabalhando | quanto tempo foi para cada tarefa |
| Liga e desliga | **Iniciar Dia**, **Pausar o dia**, **Encerrar o dia** | o play na tarefa, **Pausar tarefa**, outra tarefa |
| Fica registrado | no histórico de ponto da pessoa | na aba **Tempo** da tarefa e na aba **Horas** do projeto |
| Quem corrige | quem está acima da pessoa | a própria pessoa (os seus registros) e a gestão |

O cronômetro não roda sem o dia: dar play numa tarefa com o dia desligado inicia o dia junto. Já o dia conta sem cronômetro nenhum. Os dois só se encontram nos indicadores do desempenho.

## Os indicadores

Em **Meu Perfil › Meu Desempenho** (e, para a gestão, em **Equipe › Ver Desempenho e Horas**), o mês escolhido mostra:

![Os indicadores do desempenho de uma pessoa](print:conceito-dia-e-cronometro/01-indicadores)
*Horas de ponto, horas em tarefas e os três resultados: Aproveitamento, Capacidade utilizada e Saldo da jornada.*

- **Horas de ponto**: a soma dos períodos de ponto do mês (início a fim de cada período, em minutos). Um período ainda aberto conta até agora.
- **Horas em tarefas**: a soma dos registros de tempo do mês, pelo dia em que começaram: o cronômetro (que só conta quando é parado) e os lançamentos à mão (horas e minutos digitados).
- **Aproveitamento** = horas em tarefas ÷ horas de ponto, nos **dias completos** (no mês atual, até ontem; num mês passado, o mês inteiro), arredondado para o inteiro — a mesma base da Capacidade utilizada e do Saldo. Diz quanto do dia virou tarefa registrada. Verde a partir de 60% (um verde mais claro abaixo disso); acima de 100% (mais horas em tarefas do que de ponto), âmbar: quase sempre horas lançadas à mão num horário sem ponto. Sem ponto no período, mostra **—**.
- **Capacidade utilizada** = horas em tarefas dos dias completos ÷ a capacidade da pessoa nesses dias. A capacidade de um dia é a carga semanal ÷ os dias de trabalho por semana (os dois ficam na engrenagem da Equipe); contam os dias de trabalho do 1º do mês até ontem (no mês passado, o mês inteiro).
- **Saldo da jornada** = horas de ponto − horas esperadas, nos mesmos dias completos. Só os períodos de ponto já encerrados entram; o esperado é a capacidade dos dias de trabalho até ontem, sem descontar feriados nem férias. Positivo é sobra; negativo, falta.

Nenhum desses números usa a estimativa de horas das tarefas: só o ponto, o cronômetro e os lançamentos à mão.

**Aproveitamento** é o nome oficial deste indicador no Tramo.

## Para que serve

- Para a pessoa: ver se está registrando o que faz. Um Aproveitamento baixo quase sempre é cronômetro esquecido de ligar, não trabalho que não aconteceu.
- Para a gestão: comparar a jornada com as tarefas antes de olhar custo. As horas em tarefas, com o valor/hora que valia no dia de cada registro, viram o **Custo do período** e o custo dos projetos. Veja [O valor da hora ao longo do tempo](/ajuda/equipe-valor-hora-historico).
- Nos planos: o dia e o cronômetro existem em todos; a análise (Aproveitamento, capacidade, custo) é do Pro em diante.

> [!DICA]
> O jeito mais simples de ter um Aproveitamento fiel: iniciar o dia ao chegar e dar play na tarefa antes de começar. Trocar de tarefa é só dar play na próxima.

## Perguntas comuns

**Meu Aproveitamento passou de 100%.** Você registrou mais horas em tarefas do que de ponto: quase sempre horas lançadas à mão num dia ou horário sem ponto. Peça a correção do ponto a quem está acima de você.

**O Saldo da jornada está negativo no começo do mês.** Ele conta só os dias completos até ontem e compara com a capacidade cadastrada. Dias de folga sem ponto contam como falta, se estiverem nos seus dias de trabalho.

**O Aproveitamento conta a tarefa que está rodando agora?** Não. O cronômetro ligado só entra quando é parado, e o dia de hoje só entra amanhã, quando estiver completo.
