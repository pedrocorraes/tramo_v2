---
id: calendario-equipe-e-cores
titulo: Ver a agenda da equipe e a cor de cada pessoa
resumo: O seletor de pessoas da gestão (várias de uma vez, lembrado na conta) e a cor de cada pessoa, que vale para o escritório inteiro.
modulo: calendario
ordem: 5
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [agenda da equipe, selecionar pessoas, várias pessoas, cor da pessoa, cor no calendário, matiz, cor automática, legenda, quem está selecionado]
relacionados: [calendario-visoes, calendario-agendar, central-distribuir, dia-dashboard]
arquivos: [src/pages/GlobalCalendar.tsx, src/services/officeMemberColorsService.ts, src/utils/personColors.ts]
publico: sim
atualizado_em: 2026-10-28
aula:
---

A gestão não vê só a própria agenda: no seletor de pessoas, à direita, escolhe de quem é a agenda que a grade e a lista **A Agendar** mostram, uma pessoa ou várias ao mesmo tempo. Cada pessoa tem uma cor, a mesma para todo o escritório.

## Selecionar pessoas

![O seletor de pessoas aberto, com a bolinha de cor de cada uma](print:calendario-equipe-e-cores/01-seletor-de-pessoas)
*A caixa soma pessoas; clicar no nome deixa só aquela pessoa selecionada.*

1. No alto da lista **A Agendar**, clique no seletor (mostra o nome da pessoa ou "N pessoas").
2. Marque a **caixa** de cada pessoa para somar; desmarque para tirar. Sempre fica pelo menos uma.
3. Clique no **nome** para ver só aquela pessoa.

A seleção fica guardada na sua conta: ao voltar ao Calendário, as mesmas pessoas estão selecionadas.

Com **uma** pessoa, os blocos têm a cor da prioridade. Com **duas ou mais**, cada bloco e cada cartão da lista tem a cor da pessoa responsável; o ícone de colaborador leva uma bolinha com a cor de cada colaborador selecionado.

## A cor de cada pessoa

- A bolinha ao lado do nome, no seletor, é a cor da pessoa. Clique nela para abrir a barra de cor, arraste e solte; **Cor automática** volta à cor que o Tramo dá sozinho.
- A cor é do **escritório**: todo mundo que abre o Calendário vê a mesma cor para a mesma pessoa.
- Um triângulo amarelo ao lado do nome avisa que a cor está parecida com a de outra pessoa selecionada e pode confundir.
- As cores aparecem também nas Prioridades e nos cartões coloridos da lista **A Agendar**; no modo escuro, em tons escuros.

> [!QUEM-PODE]
> O seletor de pessoas e a troca de cor existem só para a gestão. Coordenador e Colaborador veem a própria agenda e não trocam a própria cor.

> [!DICA]
> Para ver a semana de uma pessoa só, clique no nome dela no seletor. Para voltar a ver o time, marque as caixas de novo.

## Perguntas comuns

**Criei uma tarefa clicando no horário e o Tramo perguntou "Para quem é esta tarefa?".** É porque havia mais de uma pessoa selecionada. Escolha a pessoa; a tarefa nasce com ela como responsável.

**Troquei a cor de uma pessoa e ela mudou para todo mundo.** É o esperado: a cor é uma por pessoa no escritório, não uma por quem olha.

**Não consigo desmarcar a última pessoa.** A seleção nunca fica vazia. Marque outra pessoa primeiro e depois desmarque essa.
