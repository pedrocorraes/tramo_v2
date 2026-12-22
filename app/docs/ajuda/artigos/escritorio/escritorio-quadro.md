---
id: escritorio-quadro
titulo: O quadro do setor
resumo: Nova Coluna, Nova Tarefa, renomear e mover colunas, arrastar tarefas, a etiqueta de cor, e o que a tarefa do escritório tem de diferente.
modulo: escritorio
ordem: 2
papeis: [owner, admin, manager]
plano: office_sectors
rotas: []
palavras_chave: [quadro do setor, nova coluna, nova tarefa, renomear coluna, excluir coluna, mover coluna, arrastar tarefa, etiqueta, tarefa do escritório, aba, coluna]
relacionados: [escritorio-setores, escritorio-editar-excluir, conceito-tipos-de-tarefa, tarefas-janela, tarefas-repetir]
arquivos: [src/pages/SectorBoard.tsx, src/services/sectorService.ts, src/components/projects/modals/TaskDetailsModal.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

O quadro de um setor funciona como o Quadro de um projeto: colunas que o escritório define, com os cartões das tarefas. A diferença é que aqui não há fases nem progresso: as colunas são o que o setor quiser (A fazer, Em andamento, Publicado…).

## Colunas

![O quadro de um setor, com as colunas e os cartões das tarefas](print:escritorio-quadro/01-quadro)
*O cabeçalho mostra o nome e a contagem de cada coluna; o cartão traz a prioridade na borda e a etiqueta de cor.*

- **Nova Coluna**, no alto, pede o nome (**Nome da coluna...**); Enter ou o **+** cria. A coluna entra no fim. Num setor sem colunas, o botão é **Criar Primeira Coluna**.
- Passe o mouse no cabeçalho da coluna para ver o lápis (**Renomear coluna**) e a lixeira (**Excluir coluna**). Ao renomear, Enter grava e Esc cancela.
- Arraste a coluna pelo cabeçalho para mudá-la de lugar.
- A coluna mostra **Vazio** sem tarefas e **Feito** quando todas as tarefas dela estão concluídas.
- Excluir uma coluna pergunta antes e diz o que acontece com as tarefas dela ("A tarefa fica avulsa" ou "As N tarefas ficam avulsas"): elas continuam existindo, sem coluna, como tarefas avulsas de quem é o responsável.

## Tarefas

- **Nova Tarefa**, no pé da coluna, pede só o nome (**Nova tarefa...**) e cria a tarefa como **A Fazer**; clique no cartão para preencher o resto na janela da tarefa. Se a tarefa não for gravada, o Tramo avisa e o nome digitado fica no campo.
- Arraste o cartão entre as colunas para organizá-lo. Mudar de coluna **não** muda o status da tarefa: o status se muda na janela ou em Minhas Tarefas.
- O cartão mostra a prioridade (a cor da borda), a bolinha do status (passe o mouse: **Status: A Fazer**, **Status: Em Andamento**…), se há descrição e comentários, o checklist, a data e as iniciais do responsável.
- Tarefas concluídas ficam no quadro, riscadas.
- **Uma série num cartão só.** As repetições de uma tarefa que se repete ficam num único cartão: à mostra, a próxima repetição aberta, com o selo da série (**Repete toda semana**, a data, **+N atrasadas** quando houver) e **N repetições · N abertas**. Clique no cartão para ver a lista das repetições (data, status, ✓); cada uma abre a janela dela. Arrastar o cartão para outra coluna leva a série inteira. O contador da coluna conta cartões (a dica diz quantas tarefas são).

## A tarefa do escritório na janela

- Aberta pelo quadro, a janela já vem com o setor fixo.
- Criada de outro lugar (o Calendário, por exemplo), o seletor **Projeto / Escritório** no alto da janela decide o tipo: em **Escritório**, escolha o **Setor** e a **Coluna**. Sem escolher a coluna, a tarefa vai para a primeira coluna do setor; um setor sem colunas avisa.
- Só a tarefa de setor tem a **Etiqueta** de cor (seis cores ou **Sem cor**), que aparece como uma faixa no cartão.
- **Repetir** existe na tarefa do escritório: as repetições nascem na mesma coluna da original (e com a mesma etiqueta de cor) e ficam no cartão da série. Veja [Tarefas que se repetem](/ajuda/tarefas-repetir).

> [!CELULAR]
> No celular, o quadro mostra uma coluna por vez; deslize para a próxima. O lápis e a lixeira dão lugar ao **⋯** do cabeçalho, com **Renomear**, **Mover para a esquerda**, **Mover para a direita** e **Excluir coluna**. Arrastar cartões continua funcionando; arrastar colunas, não.

![Uma coluna do quadro no celular, com o menu ⋯ aberto](print:escritorio-quadro/02-celular)
*No celular, o ⋯ do cabeçalho reúne as ações da coluna.*

> [!DICA]
> Use a **Etiqueta** para o que as colunas não dizem: o cliente de uma proposta, a rede social de um post, a urgência de uma conta.

## Perguntas comuns

**Movi o cartão para a coluna "Concluído" e ele continua aberto.** A coluna é só organização. Para concluir, mude o status na janela da tarefa ou arraste em Minhas Tarefas.

**Excluí a coluna e as tarefas sumiram do quadro.** Elas viraram avulsas (a janela avisou): estão em Minhas Tarefas e no Calendário do responsável, e as sem responsável no Backlog da Central. Não há como devolvê-las ao setor pela janela; crie-as de novo no quadro, se precisar.

**Quem cria tarefas no setor?** A gestão, pelo quadro. O responsável, qualquer pessoa do escritório.
