---
id: calendario-expediente
titulo: O horário do escritório
resumo: O seletor do horário no alto do Calendário (a gestão muda; os outros só veem) e para que o horário serve no Tramo.
modulo: calendario
ordem: 6
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [horário do escritório, expediente, horário de funcionamento, 08:00, 20:00, grade do calendário, fim do expediente, jornada]
relacionados: [calendario-visoes, calendario-agendar, dia-cronometro-esquecido, dia-iniciar-encerrar]
arquivos: [src/pages/GlobalCalendar.tsx, src/services/officeSettingsService.ts, src/utils/dayGuard.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O **horário do escritório** é a hora em que o expediente começa e termina (por exemplo, 08:00 — 20:00). Ele fica no alto do Calendário, não em Configurações, porque é lá que ele mais aparece: é o horário da grade.

## Onde mudar

![O seletor do horário do escritório, ao lado do título do Calendário](print:calendario-expediente/01-seletor-do-horario)
*Duas listas de horas, começo e fim. A mudança grava na hora.*

1. Abra o **Calendário** no computador.
2. Ao lado do título, escolha a hora de início e a de fim.
3. Pronto: não há botão de salvar. Se a gravação falhar, o Tramo avisa e volta ao horário anterior.

Coordenador e Colaborador veem o horário, mas não o alteram. Se o horário não carregar, aparece "Horário não carregou · Tentar de novo" no lugar do seletor, e nada é gravado até carregar.

## Para que o horário serve

- **A grade do Calendário** mostra só as horas do expediente.
- **Agendar com a estimativa**: ao arrastar uma tarefa para a grade com a chave **Estimativa** ligada, o Tramo divide a estimativa pelos dias de trabalho do responsável, dentro do expediente.
- **Tempo Programado**: num agendamento que atravessa dias, cada dia conta as horas do expediente, limitadas à jornada do responsável. A carga da equipe usa a mesma medida.
- **Cronômetro esquecido**: a sugestão de **Que horas você parou?** é o fim do expediente do dia em que o cronômetro foi ligado. A pergunta **Seu dia ficou aberto** sugere a mesma hora.
- **Fechamento automático**: concluir uma tarefa ou mandá-la para revisão com o cronômetro ligado desde um dia anterior fecha o registro no fim do expediente daquele dia.
- **Nova tarefa neste dia**, no celular: a tarefa começa no início do expediente.

> [!QUEM-PODE]
> Só Sócio Titular, Administrador e Gerente mudam o horário do escritório.

> [!ATENCAO]
> O horário é um só para o escritório, sem variação por dia da semana. A jornada de cada pessoa (capacidade e dias de trabalho) fica na Equipe e é outra coisa.

## Perguntas comuns

**Mudei o horário e a grade do Calendário encolheu.** É o efeito esperado: a grade mostra só o expediente. As tarefas fora dele continuam existindo e aparecem na visão Agenda.

**O cronômetro esquecido sugeriu 20:00, mas o escritório fecha às 18:00.** Ajuste o fim do expediente no seletor. A sugestão passa a ser 18:00.

**Posso ter horários diferentes para cada dia?** Hoje não. O horário vale para todos os dias.
