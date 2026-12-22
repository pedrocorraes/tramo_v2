---
id: dia-tarefa-pausada
titulo: A tarefa pausada no cabeçalho
resumo: Por que a tarefa fica no topo com Continuar, a pergunta "E o status da tarefa?" ao pausar e o "Voltar para a tarefa?" ao retomar o dia.
modulo: dia
ordem: 5
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [tarefa pausada, continuar, pausar tarefa, cabeçalho, status da tarefa, voltar para a tarefa, cronômetro pausado, retomar]
relacionados: [dia-iniciar-encerrar, comece-dia-a-dia, dia-cronometro-esquecido, tarefas-cronometro, tarefas-status]
arquivos: [src/components/layout/HeaderPausedTaskChip.tsx, src/components/projects/PauseStatusChoice.tsx, src/components/layout/ResumeTaskQuestion.tsx, src/components/layout/HeaderTimer.tsx, src/hooks/useMyWorkState.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Quando você pausa o cronômetro de uma tarefa, ela não some: fica no centro do cabeçalho, em cinza, com o botão **Continuar**. É o seu lembrete de onde parou, e o jeito mais rápido de voltar.

## O que aparece no cabeçalho

Com o dia em andamento (ou em pausa), o cabeçalho mostra a última tarefa que você cronometrou:

- o nome da tarefa e o projeto ("Residência Albuquerque · pausada"; "Escritório · pausada" nas tarefas sem projeto);
- **hoje 1h20**: o tempo que você já cronometrou nessa tarefa hoje;
- **Continuar**, que religa o cronômetro;
- o ✕, que tira a tarefa do cabeçalho.

![O cabeçalho com uma tarefa pausada e o botão Continuar em destaque](print:dia-tarefa-pausada/01-tarefa-pausada)
*A tarefa pausada fica em cinza, sem o ponto pulsando. Clique no nome para abrir a tarefa.*

A tarefa só fica no cabeçalho se continuar **Em Andamento** ou **Em Revisão**. Concluída, travada ou arquivada, ela sai.

## "E o status da tarefa?"

Ao pausar à mão (pelo botão **Pausar tarefa** do cabeçalho, pelo menu **Opções do dia** ou pela janela da tarefa), o Tramo pergunta o que a tarefa vira:

- **Continua em andamento** (ou **Continua em revisão**, **Continua travada**): a opção já selecionada. Fechar a pergunta, pelo ✕ ou pelo Esc, faz o mesmo.
- **Concluída**: a tarefa vai para Concluído e sai do cabeçalho.
- **Travada**: o Tramo pede o motivo antes de gravar.

![A pergunta "E o status da tarefa?" aberta embaixo do cabeçalho](print:dia-tarefa-pausada/02-status-da-tarefa)
*A primeira opção mantém o status; é só fechar para deixar como está.*

As pausas automáticas nunca perguntam: ao ligar o cronômetro de outra tarefa, ao pausar o dia ou ao responder ao aviso **Antes de sair**, a tarefa anterior pausa e continua com o status que tinha.

## Continuar e o ✕

- **Continuar** liga o cronômetro de novo. A tarefa volta ao centro do cabeçalho com o ponto pulsando e o tempo correndo. Em revisão, ela continua em revisão.
- O **✕** só tira a tarefa do cabeçalho; nada é apagado. O tempo já registrado continua na aba **Tempo** da tarefa e na aba **Horas** do projeto. O ✕ vale em todos os seus aparelhos.
- Se o **Continuar** não for aceito (por exemplo, você deixou de ter acesso à tarefa), ela sai do cabeçalho.

## Ao retomar o dia

Depois de **Pausar o dia (intervalo)**, a tarefa continua no cabeçalho, pausada. Ao clicar em **Retomar o dia**, o Tramo pergunta **Dia retomado. Voltar para a tarefa "…"?**:

- **Sim** liga o cronômetro dela;
- **Agora não** (ou o ✕, ou o Esc) retoma só o dia, e a tarefa fica pausada no cabeçalho.

## Quando a tarefa sai do cabeçalho

- Você conclui, trava ou arquiva a tarefa, ou muda o status para fora de Em Andamento e Em Revisão (vale também se outra pessoa fizer isso).
- Você liga o cronômetro de outra tarefa: o cabeçalho passa a ser dessa.
- Você encerra o dia (o **Desfazer encerramento** a traz de volta).
- O dia vira: à meia-noite o cabeçalho zera.
- Você clica no ✕.

> [!CELULAR]
> No celular, a tarefa pausada aparece compacta, com os botões sem texto. Com o dia **em pausa**, o centro do cabeçalho mostra só **Dia em pausa**; a tarefa pausada volta a aparecer quando você retoma o dia.

## Perguntas comuns

**A tarefa pausada sumiu do cabeçalho depois que a internet caiu.** Ela volta sozinha assim que a conexão retorna: o Tramo mantém o último estado e tenta ler de novo em alguns segundos. Se ela não voltar, foi um dos casos da lista acima (o dia encerrado, por exemplo).

**Pausei, mas quero registrar que a tarefa está concluída.** Use a opção **Concluída** na pergunta **E o status da tarefa?**. Se já fechou a pergunta, abra a tarefa e mude o status lá.

**Posso ter duas tarefas pausadas no cabeçalho?** Não. O cabeçalho mostra uma só: a última que você cronometrou. As outras continuam em **Minhas Tarefas**.
