---
id: celular-tarefas
titulo: Tarefas e cronômetro no celular
resumo: Minhas Tarefas uma coluna por vez, a janela da tarefa em tela cheia e o cronômetro no topo, com o botão de pausar.
modulo: celular
ordem: 4
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [tarefas no celular, minhas tarefas celular, cronômetro no celular, play no celular, pausar no celular, janela da tarefa celular, deslizar colunas]
relacionados: [tarefas-minhas-tarefas, tarefas-cronometro, celular-usar-e-instalar, comece-dia-a-dia]
arquivos: [src/pages/UserKanban.tsx, src/components/layout/HeaderTimer.tsx, src/components/projects/modals/TaskDetailsModal.tsx]
publico: sim
atualizado_em: 2026-10-28
aula:
---

A rotina de tarefas funciona inteira no celular: ver as suas tarefas, mover um cartão, abrir a tarefa e usar o cronômetro. O que muda é o jeito de mostrar: uma coluna por vez e janelas em tela cheia.

## Minhas Tarefas

1. Na barra de baixo, toque em **Tarefas**.
2. As colunas são as mesmas do computador: **A Fazer**, **Em Andamento**, **Em Revisão**, **Travado**, **Concluído** e **Standby**. Aparece uma de cada vez; deslize para o lado para ver a próxima.
3. Toque num cartão para abrir a tarefa.
4. Para mudar o status, segure o cartão e arraste até a borda: a coluna seguinte entra na tela e você solta nela. Para **Travado**, o Tramo pede o motivo.

![Minhas Tarefas no celular, com uma coluna por vez](print:celular-tarefas/01-minhas-tarefas)
*O número no alto da coluna é a quantidade de tarefas nela.*

## A janela da tarefa

- Abre em **tela cheia**, com o cabeçalho (o botão **Projeto**, o ✓ de concluir e o ✕) e o rodapé (**Cancelar** e **Salvar**) sempre à vista; o meio rola.
- As abas **Checklist**, **Comentários**, **Tempo** e **Histórico** rolam de lado.
- Os campos têm letra de 16 px, para o celular não dar zoom ao tocar.
- Com texto não salvo na descrição ou no comentário, fechar pergunta antes; o texto também fica guardado no aparelho.

## O cronômetro

- Na janela da tarefa, toque no botão redondo verde para ligar o cronômetro. A tarefa vai para **Em Andamento** e o cronômetro aparece no topo da tela.
- No topo, a versão compacta: o ponto pulsando, o tempo e o botão de **pausar**. O nome da tarefa fica só na janela dela.
- Ao pausar, a pergunta **E o status da tarefa?** aparece centrada, com o fundo escurecido.

![O cabeçalho do celular com o cronômetro ligado](print:celular-tarefas/02-cronometro-no-topo)
*No celular, a logo some enquanto o cronômetro está ligado, para caber o tempo.*

- O botão do **dia** fica à direita, só com o ponto colorido: verde para iniciar, a cor do escritório com o dia em andamento. Tocar nele abre as opções de pausar e encerrar.
- Com o dia em pausa, o centro mostra **Dia em pausa** e a hora.

> [!DICA]
> Instale o Tramo na tela do celular: instalado, ele abre como um app, direto da tela inicial. Veja [Usar o Tramo no celular](/ajuda/celular-usar-e-instalar).

> [!ATENCAO]
> O cronômetro continua contando no servidor, mesmo com o celular bloqueado ou o app fechado. Ao sair, pause a tarefa ou encerre o dia; se esquecer, o Tramo pergunta **Que horas você parou?** na próxima vez.

## Perguntas comuns

**Não consigo arrastar o cartão para outra coluna.** Segure o cartão até ele "levantar" e só então arraste. Se a coluna de destino está fora da tela, arraste até a borda e espere ela entrar. Alternativa: abra a tarefa e troque o **Status**.

**O cronômetro sumiu do topo quando troquei de app.** Ele volta assim que o Tramo lê de novo o servidor, em alguns segundos. O tempo não para enquanto isso.

**Posso lançar horas à mão pelo celular?** Sim: abra a tarefa, aba **Tempo**, **+ Lançar hora**.
