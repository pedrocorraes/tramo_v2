---
id: dia-cronometro-esquecido
titulo: "Cronômetro esquecido: \"Que horas você parou?\""
resumo: Quando o Tramo pergunta a hora em que você parou, a sugestão de horário, Salvar e parar, Apagar tempo e Decidir depois.
modulo: dia
ordem: 6
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [cronômetro esquecido, cronômetro ligado a noite toda, que horas você parou, esqueci o cronômetro, apagar tempo, salvar e parar, decidir depois, 8 horas, cronômetro longo]
relacionados: [dia-horas-a-conferir, dia-iniciar-encerrar, comece-dia-a-dia, tarefas-lancar-horas, tarefas-cronometro]   # rodada 4/5: faq-cronometro-a-noite
arquivos: [src/components/layout/DayGuardModals.tsx, src/hooks/useDayGuard.ts, src/utils/dayGuard.ts]
publico: sim
atualizado_em: 2026-10-28
aula:
---

Acontece: você sai e deixa o cronômetro de uma tarefa ligado. Em vez de registrar uma noite inteira de trabalho, o Tramo percebe o esquecimento e pergunta a que horas você parou de verdade.

## Quando o Tramo pergunta

A janela **Cronômetro esquecido** aparece ao abrir o Tramo ou ao voltar para a aba, quando há um cronômetro seu:

- ligado há **mais de 8 horas**, ou
- ligado **em um dia anterior**.

Ela também aparece se você clicar em **Pausar tarefa** num cronômetro assim, ou der play em outra tarefa enquanto ele está ligado.

## O que responder

![A janela Cronômetro esquecido, com a pergunta "Que horas você parou?"](print:dia-cronometro-esquecido/01-cronometro-esquecido)
*A janela já vem preenchida com o fim do expediente do dia em que o cronômetro foi ligado.*

A janela diz desde quando o cronômetro está ligado e pergunta **Que horas você parou?**:

1. Confira o dia e a hora. A sugestão é o **fim do expediente** do escritório no dia em que o cronômetro foi ligado (ou agora, se for antes disso).
2. Leia a linha **Fica registrado: Xh Ym de trabalho nesta tarefa**, que mostra o tempo que vai ficar gravado.
3. Escolha:
   - **Salvar e parar**: o registro termina na hora informada;
   - **Apagar tempo**: o registro inteiro é descartado. O Tramo confirma antes ("Tem certeza? Esse tempo será perdido e não dá para desfazer"), com **Sim, apagar** e **Voltar**;
   - **Decidir depois**: fecha sem mexer em nada. A pergunta volta na próxima vez que você abrir o Tramo ou a aba.

A hora precisa ser depois do início do cronômetro e já ter passado; senão a janela avisa e não grava.

> [!ATENCAO]
> **Apagar tempo** não tem volta. Se não tem certeza, prefira **Salvar e parar** com a hora aproximada: um registro parado pode ser corrigido depois, na aba **Tempo** da tarefa.

## O que o Tramo faz sozinho

- Se alguém marcar a tarefa como **Concluída** ou mandá-la para **Em Revisão** com o cronômetro ligado, o sistema fecha o registro: no fim do expediente do dia em que ele foi ligado, se for de um dia anterior, ou na hora, se for do mesmo dia.
- Com menos de 8 horas e no mesmo dia, o Tramo não pergunta nada. No computador, só o aviso **Antes de sair** lembra do cronômetro quando o mouse sai da janela.
- O que escapar dessas duas proteções aparece em [Horas a conferir](/ajuda/dia-horas-a-conferir), para você ou a gestão corrigir.

## E o dia?

A pergunta deste artigo é sobre o **cronômetro** da tarefa. Para o **dia** esquecido aberto, a janela é outra: **Seu dia ficou aberto**, com a pergunta **A que horas você encerrou?**. Veja [Iniciar, pausar e encerrar o dia](/ajuda/dia-iniciar-encerrar).

## Perguntas comuns

**Respondi "Decidir depois" e a janela voltou.** É de propósito: enquanto o cronômetro estiver ligado, ela volta a cada abertura, até você salvar ou apagar.

**Salvei com a hora errada. Dá para corrigir?** Sim. Abra a tarefa, aba **Tempo**, e edite o registro. O registro também aparece em **Horas a conferir** se tiver ficado muito longo.

**Por que a sugestão veio 20:00?** É o fim do expediente cadastrado para o escritório (o horário fica no Calendário). Se o seu escritório encerra mais cedo, a gestão pode ajustar o horário lá.
