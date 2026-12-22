---
id: obra-etapas
titulo: Etapas da obra
resumo: A aba Obra: a primeira etapa, a Régua de Marcos, o status de cada etapa (Pendente, Em Andamento, Concluído, Impedimento) e o previsto.
modulo: obra
ordem: 1
papeis: [owner, admin, manager, team, member]
so_na_equipe: [team, member]
plano:
rotas: [/projects/:id?tab=obra]
palavras_chave: [obra, aba obra, etapas da obra, régua de marcos, primeira etapa, criar etapa, nova etapa, status da etapa, pendente, em andamento, concluído, impedimento, previsto, datas da etapa, atrasada]
relacionados: [obra-diario, obra-roteiro, obra-no-portal, projetos-pagina, projetos-recolher-reabrir]
arquivos: [src/components/projects/ProjectConstructionTracker.tsx, src/services/projectConstructionTrackerService.ts]
publico: sim
atualizado_em: 2026-10-31
aula:
---

A aba **Obra** da página do projeto acompanha a execução: as etapas da obra ficam na **Régua de Marcos**, cada uma com um status e, se quiser, as datas previstas; o diário registra o dia a dia. Este artigo é sobre as etapas; o diário está em [Diário de obra](/ajuda/obra-diario).

## A primeira etapa

Um projeto novo nasce sem etapas: a aba mostra **Nenhuma etapa de obra ainda** e dois caminhos para começar.

- **À mão**: digite o nome em **Nome da primeira etapa (ex.: Demolição)** e clique em **Criar etapa** (ou dê Enter). A etapa entra como **Pendente** e, com ela, aparecem a Régua de Marcos e o diário.
- **Por um roteiro**: o botão **Aplicar Roteiro de Obra** copia as etapas de um roteiro do escritório (plano Pro em diante). Veja [Aplicar um roteiro de obra](/ajuda/obra-roteiro).

![A aba Obra de um projeto sem etapas, com o campo da primeira etapa e o botão Criar etapa](print:obra-etapas/03-primeira-etapa)
*Sem etapas: o campo da primeira etapa à esquerda e, ao lado, Aplicar Roteiro de Obra.*

A aba Obra existe em todos os planos; o diário e os roteiros são do Pro em diante.

## A Régua de Marcos

![A Régua de Marcos de um projeto, com quatro etapas e o andamento](print:obra-etapas/01-regua-de-marcos)
*No alto, quantas etapas estão concluídas e a barra de andamento; embaixo, as etapas na ordem da obra, com o status e o previsto.*

- No alto, **N/M concluídas** e a barra **X% concluído**. Só as etapas **Concluído** contam; uma etapa **Em Andamento** não conta pela metade.
- Cada etapa tem o número de ordem, o nome, a etiqueta do status e, embaixo do nome, **Previsto: início – fim** quando as datas foram informadas.
- Esse andamento é só da obra. O progresso do projeto, que aparece na lista de projetos, vem das tarefas, não das etapas. Veja [A fase Geral e o progresso do projeto](/ajuda/conceito-geral-e-progresso).

## Mudar o status de uma etapa

1. Clique na etiqueta do status, à direita da etapa.
2. Escolha **Pendente**, **Em Andamento**, **Concluído** ou **Impedimento**.

A mudança é imediata. Se o Tramo não conseguir gravar, a etapa volta ao status anterior e aparece um aviso.

## As datas previstas

- Clique em **+ Previsto** (ou no texto **Previsto: …**, para mudar), escolha o início e o fim e confirme com ✓. **Limpar** apaga as datas. O fim não pode ser antes do início.
- As datas são opcionais e não têm cálculo nem alerta por e-mail. Servem para a equipe e para o cliente verem o combinado.
- Quando o fim previsto já passou e a etapa **não** está Concluída, a data fica em vermelho com o selo **Atrasada**. A etapa concluída nunca fica vermelha; o próprio dia de hoje ainda não é atraso. No portal, a etapa aparece sem o vermelho.

## Acrescentar, renomear, reordenar e excluir

- **Nova etapa**: no fim da lista, digite o nome em **Nova etapa...** e dê Enter, ou clique em **Adicionar**. A etapa entra no fim, como **Pendente**.
- **Renomear**: passe o mouse sobre a etapa e clique no lápis (**Renomear etapa**). Enter ou ✓ grava; Esc ou ✗ cancela. Um nome vazio só cancela.
- **Reordenar**: arraste a etapa pela alça, à esquerda do número.
- **Excluir**: a lixeira (**Excluir etapa**) pergunta, numa janela do Tramo, **Excluir esta etapa? As notas vinculadas serão preservadas.** O botão vermelho **Excluir** confirma. As notas do diário ligadas à etapa continuam no diário, só sem o selo dela.

## Quem pode

- **Ver**: todo mundo que abre o projeto, e o cliente e o construtor pelo portal.
- **Mudar** (status, nova etapa, renomear, reordenar, datas previstas, excluir): a gestão e quem está na equipe do projeto. Fora da equipe, a Régua é só leitura: sem lápis, lixeira e alça, sem o campo **Nova etapa...**, e a etiqueta de status não abre.
- Pelo portal, o cliente e o construtor mudam só o status. Veja [A obra no portal](/ajuda/obra-no-portal).

> [!DICA]
> Ponha o previsto nas etapas que têm data combinada com o cliente: o selo **Atrasada** aparece sozinho quando a data passa, sem precisar olhar o calendário.

> [!CELULAR]
> No celular, a aba **Obra** fica só com o ícone de capacete. A Régua de Marcos vem primeiro e o diário logo abaixo; o nome da etapa fica inteiro e a etiqueta de status desce para a linha de baixo.

![A aba Obra no celular, com a Régua de Marcos](print:obra-etapas/02-celular)
*No celular, as etapas ficam em cima e o diário embaixo.*

## Perguntas comuns

**Não aparece o campo Nova etapa...** O projeto ainda não tem etapas: use **Nome da primeira etapa** e **Criar etapa**, ou aplique um roteiro. O campo **Nova etapa...** aparece no fim da lista depois da primeira.

**Marquei todas as etapas como Concluído e o projeto continua Em Andamento.** O andamento da obra não muda o status do projeto. Para passar o projeto a Acompanhamento, use **Recolher para acompanhamento**. Veja [Recolher para acompanhamento e reabrir](/ajuda/projetos-recolher-reabrir).

**Excluí uma etapa por engano.** Ela não volta, mas as notas do diário que estavam ligadas a ela ficam. Crie a etapa de novo em **Nova etapa...** e arraste-a para o lugar.
