---
id: tarefas-repetir
titulo: Tarefas que se repetem
resumo: Repetir uma tarefa sem projeto, avulsa ou do escritório (Diária, Semanal, Mensal), como a série aparece e o que muda ao excluir.
modulo: tarefas
ordem: 8
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [repetir, recorrência, tarefa recorrente, série, diária, semanal, mensal, duplicar para data específica, toda semana, todo mês, excluir série, tarefa do escritório, setor]
relacionados: [tarefas-criar, tarefas-minhas-tarefas, tarefas-janela, conceito-tipos-de-tarefa, calendario-visoes]
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/services/taskRecurrenceService.ts, src/utils/recurrenceView.ts, src/components/ui/RecurrenceBadge.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Reunião semanal, fechamento do mês, backup toda sexta: uma tarefa **sem projeto** pode se repetir, seja ela **avulsa** ou do **escritório** (de um setor, em **Escritório**). O Tramo cria as repetições como tarefas separadas, uma para cada data, e mostra uma por vez nas listas.

## Criar a repetição

1. Abra a tarefa (avulsa ou do escritório). No rodapé, clique em **Repetir** e depois em **Recorrência**.
2. Na janela **Repetir Tarefa**: se a tarefa já tem data, ela é a primeira repetição; senão, escolha a **Primeira repetição** (dia e horário).
3. Escolha a **Frequência**: **Diária**, **Semanal** ou **Mensal**.
4. Em **Termina**, escolha **Nunca**, **Até uma data** ou **Depois de N vezes**.
5. Clique em **Confirmar**.

![A janela Repetir Tarefa](print:tarefas-repetir/01-repetir-tarefa)
*A própria tarefa é a primeira repetição; as outras são criadas a partir dela.*

O botão **Repetir** só existe em tarefa **sem projeto**: as avulsas e as do escritório. Tarefas de projeto não se repetem: elas são fases de um trabalho que acontece uma vez. A tarefa precisa de **responsável**: sem ele, o Tramo avisa (**A tarefa precisa de responsável**) e pede para escolher e salvar antes.

**Duplicar para data específica**, no mesmo menu, faz uma cópia única da tarefa numa data escolhida, sem criar série (também só com responsável).

## Como a série aparece

- No **Calendário**, cada repetição fica no seu dia.
- No **quadro do setor** (tarefa do escritório), as repetições nascem na mesma coluna da original e ficam num cartão só: a próxima repetição aberta, com o selo da série e **N repetições**; clique no cartão para ver a lista; arrastar o cartão leva a série inteira para outra coluna. Veja [O quadro do setor](/ajuda/escritorio-quadro).
- Em **Minhas Tarefas**, na **Central de Tarefas** e nas **Prioridades** do Dashboard aparece **um cartão por série**: a repetição pendente mais antiga, com o selo **Repete toda semana** (ou todo dia, todo mês) e a data. Se há repetições atrasadas além dela, o selo **+N atrasadas** aparece em vermelho.
- Ao concluir a repetição mostrada, a seguinte toma o lugar dela.
- Uma repetição em **Em Revisão** (ou que voltou da revisão sem data nova) aparece sempre, com o próprio cartão, ao lado da próxima.

As repetições são criadas em janelas: o Tramo mantém cerca de **12 meses** de repetições à frente e cria as seguintes à medida que o tempo passa.

## Desagendar e excluir

Numa tarefa que faz parte de uma série, **Desagendar** e **Excluir** perguntam o alcance:

- **Só esta**: só esta repetição.
- **Esta e as futuras**: esta e todas as próximas; as já passadas ficam.
- **Série inteira** (só no Excluir tarefa): todas, inclusive as passadas e a original.

Antes de confirmar, o Tramo lista as tarefas afetadas ("3 tarefas serão excluídas permanentemente"). **As repetições com horas lançadas nunca saem**: a prévia diz quantas ficam ("2 serão excluídas; 1 fica porque tem horas lançadas") e, depois, a mensagem diz quais ("1 ocorrência foi mantida porque tem horas lançadas: 03/11."). **Só esta** numa repetição com horas é recusada, como em qualquer tarefa de projeto ou avulsa; numa série do **escritório** (de um setor), a repetição com horas sai e as horas ficam no Escritório. Veja [A janela da tarefa](/ajuda/tarefas-janela).

> [!ATENCAO]
> Excluir repetições é definitivo. Para parar uma série daqui para a frente sem perder o histórico, use **Esta e as futuras**. As repetições já trabalhadas (com horas) ficam de qualquer jeito.

> [!QUEM-PODE]
> **Repetir**: na tarefa **avulsa**, só o **responsável principal** — de qualquer papel, também o Coordenador e o Colaborador — e a gestão. Quem é só colaborador da tarefa, ou só dono de um item do checklist, não vê o botão. Na tarefa **do escritório** (de um setor), só a gestão (Sócio Titular, Administrador e Gerente), mesmo que a pessoa seja a responsável.

## Perguntas comuns

**Sou o responsável pela tarefa do setor e não vejo o Repetir.** É de propósito: a repetição das tarefas do escritório é da gestão. Peça a quem é da gestão para criar a série. Na sua tarefa avulsa, você vê o botão.

**Sou só colaborador da tarefa e não vejo o Repetir.** O botão é do responsável principal da tarefa (e da gestão).

**A tarefa de projeto não tem o botão Repetir.** É de propósito: só a tarefa sem projeto (avulsa ou do escritório) se repete.

**Quero mudar o horário de todas as repetições.** Hoje cada repetição é uma tarefa; mude a que está na vez e, se for para sempre, exclua **Esta e as futuras** e crie a série de novo com o horário certo.

**Concluí a repetição de hoje e a próxima apareceu com a data da semana que vem.** É o esperado: a lista mostra sempre a próxima pendente.
