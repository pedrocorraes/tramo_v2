---
id: tarefas-cronometro
titulo: Cronômetro da tarefa
resumo: Ligar, pausar e parar o cronômetro, uma tarefa por vez, o que ele muda no status e a conferência ao parar um cronômetro longo.
modulo: tarefas
ordem: 5
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [cronômetro, timer, play, pausar tarefa, parar o cronômetro, tempo decorrido, relógio, contar horas, está certo, ajustar]
relacionados: [dia-cronometro-esquecido, dia-tarefa-pausada, tarefas-lancar-horas, comece-dia-a-dia, conceito-dia-e-cronometro]
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/components/layout/HeaderTimer.tsx, src/utils/timerStatusRules.ts, src/utils/dayGuard.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

O **cronômetro** registra o tempo que você passa em cada tarefa. Ele liga na janela da tarefa, aparece no cabeçalho enquanto corre e grava um registro de horas na aba **Tempo** quando para.

## Ligar

1. Abra a tarefa.
2. No cartão do alto, clique no botão redondo verde (**Iniciar o cronômetro da tarefa**).
3. A tarefa vai para **Em Andamento** sozinha (se estava Em Revisão, continua Em Revisão). O tempo passa a correr no cabeçalho.

![A janela da tarefa com o botão de play em destaque](print:tarefas-cronometro/01-play)
*Ao lado do play, o Tempo Decorrido, o Tempo Programado e a Meta / Estimativa.*

- Só o **Responsável Principal** liga o cronômetro. Quem é colaborador da tarefa lança as horas à mão.
- Tarefa **Concluída** não tem play: reabra a tarefa ou use **+ Lançar hora**.
- Tarefa **Travada**: o Tramo pergunta "Destravar e começar?" antes.
- Existe **um cronômetro por vez**. Ligar outro pausa o anterior, que fica no cabeçalho com **Continuar**.
- O cronômetro não roda sem o dia: com o dia desligado, o play inicia o dia junto (**Dia iniciado às 09:12, junto com a tarefa.**); com o dia em pausa, o play retoma o dia.

## No cabeçalho

![O cabeçalho com o cronômetro ligado](print:tarefas-cronometro/02-cronometro-no-topo)
*O ponto pulsa enquanto o cronômetro corre. Clique no nome da tarefa para abri-la.*

- O nome da tarefa, o projeto e o tempo ficam no centro do cabeçalho, em qualquer tela.
- **Pausar tarefa** para o cronômetro e pergunta **E o status da tarefa?**; a tarefa fica no cabeçalho com **Continuar**. Veja [A tarefa pausada no cabeçalho](/ajuda/dia-tarefa-pausada).
- Pausar o dia ou encerrar o dia também para o cronômetro.

## Parar pela janela da tarefa

Na janela, o botão vira um quadrado vermelho. Clique para parar. Se o cronômetro está ligado há **mais de 8 horas** ou desde um dia anterior, o Tramo confere antes de gravar: "O cronômetro da tarefa ficou ligado por 9h 20m. Está certo ou quer ajustar?"

- **Está certo** grava o tempo todo.
- **Ajustar** abre os campos de horas e minutos; **Salvar ajuste** grava o tempo corrigido.
- **Cancelar (a tarefa continua contando)** deixa o cronômetro ligado.

Se você esquecer o cronômetro e só voltar no dia seguinte, a pergunta é outra, ao abrir o Tramo: **Que horas você parou?**. Veja [Cronômetro esquecido](/ajuda/dia-cronometro-esquecido).

## Onde o tempo vai

- Na aba **Tempo** da tarefa, cada registro com início, fim, duração e a rodada (**Original** ou **Revisão 0N**).
- No **Tempo Decorrido** do cartão do alto (cronômetro mais lançamentos manuais), comparado com a **Meta / Estimativa** na barra.
- Na aba **Horas** do projeto e no desempenho de cada pessoa.
- Em **Horas a conferir**, se o registro ficou longo demais ou cruzou com outro.

> [!DICA]
> Trocou de tarefa? Dê play na nova e pronto: a anterior pausa sozinha, sem pergunta. A pergunta de status aparece só quando você pausa à mão.

> [!ATENCAO]
> Concluir a tarefa ou mandá-la para revisão com o cronômetro ligado fecha o registro automaticamente: no mesmo dia, na hora; de um dia anterior, no fim do expediente daquele dia.

## Perguntas comuns

**O play está cinza.** Você não é o responsável principal, ou a tarefa está concluída. Peça para ser o responsável, ou lance as horas à mão na aba **Tempo**.

**Liguei o cronômetro e a tarefa de outra pessoa pausou?** Não. O cronômetro é seu: ligar o seu só pausa o seu anterior. O cronômetro de outra pessoa não é afetado.

**Dá para ter dois cronômetros ao mesmo tempo?** Não. Um por pessoa. Se você faz duas coisas ao mesmo tempo, registre uma pelo cronômetro e a outra à mão.
