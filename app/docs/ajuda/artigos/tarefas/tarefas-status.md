---
id: tarefas-status
titulo: Status da tarefa
resumo: O que é cada status, Travado com motivo, Em Revisão e o número da revisão, Standby e por que agendar tira a tarefa de lá.
modulo: tarefas
ordem: 4
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [status, a fazer, em andamento, em revisão, revisão 01, travado, travada, motivo do travamento, concluído, standby, destravar, reabrir tarefa]
relacionados: [tarefas-minhas-tarefas, tarefas-janela, tarefas-cronometro, central-distribuir, faq-nao-salva-sem-responsavel]   # sem espaço (5): conceito-revisoes, calendario-agendar
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/utils/timerStatusRules.ts, src/components/projects/modals/BlockedReasonPrompt.tsx]
publico: sim
atualizado_em: 2026-11-11
aula:
---

O **status** diz em que ponto a tarefa está. Ele muda pelo campo **Status** da janela da tarefa, arrastando o cartão em Minhas Tarefas ou no Quadro do projeto, e, em alguns casos, sozinho: o play do cronômetro, o agendamento e o **Marcar Concluída** também mudam o status.

## Os seis status

![O seletor de status aberto na janela da tarefa](print:tarefas-status/01-seletor-de-status)
*O status grava na hora: ao lado do campo aparece "Salvo". A lista abre por cima dos outros campos (para cima, quando está perto do rodapé).*

- **Standby**: a tarefa existe, mas ainda não está na vez. É o status das tarefas de projeto que o Template cria e das que estão sem responsável. Elas não contam nos indicadores nem na carga.
- **A Fazer**: distribuída, com responsável, ainda não começada.
- **Em Andamento**: em execução. **Dar play** no cronômetro leva a tarefa para cá; escolher Em Andamento à mão **não** liga o cronômetro.
- **Em Revisão**: o trabalho foi entregue e espera revisão, ou voltou para ajustes. Veja abaixo.
- **Travado**: parada. O Tramo pede o **motivo do travamento** (opcional) ao travar, de qualquer tela. Dar play numa tarefa travada pergunta antes: "Esta tarefa está travada. Destravar e começar?".
- **Concluído**: feita. **Marcar Concluída** no cabeçalho da janela faz o mesmo que escolher este status; o cronômetro ligado para. Para reabrir, troque o status.

## Em Revisão e o número da revisão

Cada vez que a tarefa **entra** em Em Revisão, o Tramo soma uma rodada: ao lado do status aparece **Revisão 01**, **Revisão 02**… Os registros de horas passam a ser marcados com a rodada, e a aba **Horas** do projeto separa o trabalho original do retrabalho. O porquê está em [Revisões](/ajuda/conceito-revisoes).

Se o agendamento da tarefa já tinha terminado quando ela entrou em revisão, ele vira um registro da rodada anterior e as datas da tarefa ficam vazias: a tarefa aparece como **A reagendar** até ganhar um agendamento novo. Em revisão, dar play mantém o status.

A gestão pode corrigir o número clicando em **Revisão 0N** e usando **Corrigir revisão**.

## Standby e o agendamento

- Uma tarefa de projeto sem **Responsável Principal** fica em Standby ("Ninguém (Standby)" no campo).
- **Agendar tira do Standby**: ao dar uma data à tarefa, na janela ou no Calendário (ou com **Novo Agendamento**), ela passa para **A Fazer**. A janela avisa: "Status alterado de Standby para A Fazer — a tarefa foi agendada. Pode trocar antes de salvar."
- **Uma tarefa com data precisa de responsável**: a janela não salva início e fim com o **Responsável Principal** vazio. Escolha a pessoa (ou peça a quem pode) antes de agendar. Veja [Por que a tarefa não salva com data e sem responsável?](/ajuda/faq-nao-salva-sem-responsavel).
- Distribuir pela Central de Tarefas (arrastar para uma pessoa) **não** tira do Standby: a tarefa ganha responsável e continua esperando a data.
- **Tarefa avulsa** (sem projeto) com responsável não fica em Standby: a opção aparece riscada no seletor.

## Travado

- Ao travar, a janela **Travar esta tarefa** pede o motivo; **Cancelar** não muda nada.
- O motivo aparece no campo **Motivo do travamento** da janela, nos cartões e no histórico da tarefa.
- A tarefa travada fica em destaque vermelho nas listas e em terceiro lugar nas Prioridades do Dashboard, depois das atrasadas e das "a reagendar".

> [!DICA]
> Trave em vez de deixar parada: o motivo escrito evita a pergunta "por que isso não andou?" e a tarefa continua visível na coluna Travado.

> [!QUEM-PODE]
> Quem muda o status: a gestão, quem está na equipe do projeto, o responsável pela tarefa e os colaboradores dela. Quem tem só um item do checklist atribuído não muda.

## Perguntas comuns

**A tarefa saiu do Standby sozinha.** Alguém a agendou, na janela ou no Calendário. É a regra: agendar tira do Standby.

**Concluí sem querer.** Abra a tarefa e troque o **Status** de volta. O tempo registrado continua lá.

**Coloquei Em Andamento e o cronômetro não ligou.** É assim mesmo: só o play liga o cronômetro. O caminho contrário funciona: o play coloca Em Andamento.
