---
id: conceito-tipos-de-tarefa
titulo: Tarefa de projeto, avulsa e do escritório
resumo: Os três tipos de tarefa do Tramo, onde cada um vive, quem cria cada um e o que só a avulsa tem (Repetir).
modulo: conceitos
ordem: 3
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [tipos de tarefa, tarefa de projeto, tarefa avulsa, tarefa do escritório, setor, compromisso, lembrete, sem projeto, repetir, onde foi o tempo]
relacionados: [tarefas-criar, tarefas-repetir, conceito-geral-e-progresso, tarefas-quem-pode, escritorio-setores]
arquivos: [src/utils/projectAccess.ts, src/components/projects/modals/TaskDetailsModal.tsx, src/utils/hoursByType.ts]
publico: sim
atualizado_em: 2026-11-14
aula:
---

Toda tarefa do Tramo é de um de três tipos. O tipo não é um campo que se escolhe: ele vem de **onde** a tarefa foi criada, e decide onde ela aparece, quem pode mexer nela e como as horas dela são contadas.

## Os três tipos

| Tipo | O que é | Onde nasce | Exemplo |
|---|---|---|---|
| **De projeto** | Vive numa fase de um projeto | Na Lista ou no Quadro do projeto, no Calendário escolhendo o projeto, ou pelo Template | "Planta baixa" |
| **Do escritório** | Vive numa coluna de um setor do Escritório (Marketing, Comercial, Administrativo…) | No quadro do setor, ou no Calendário escolhendo **Escritório** | "Postar o projeto no Instagram" |
| **Avulsa** | Sem projeto e sem setor: um compromisso ou um lembrete da pessoa | No Calendário, sem escolher projeto | "Separar os documentos para o contador" |

## O que muda de um tipo para outro

- **Onde aparece**: a de projeto, na Lista e no Quadro do projeto; a do escritório, no quadro do setor; a avulsa, só em Minhas Tarefas e no Calendário de quem é o responsável. As três aparecem em Minhas Tarefas, na Central de Tarefas e no Calendário.
- **Standby**: só a tarefa de projeto fica em Standby (esperando a vez). Avulsa e do escritório com responsável ficam em **A Fazer**.
- **Repetir**: a avulsa e a do escritório têm o botão **Repetir** (Diária, Semanal, Mensal); a de projeto, não. As repetições de uma tarefa do escritório nascem na mesma coluna da original e ficam num cartão só no quadro do setor. Veja [Tarefas que se repetem](/ajuda/tarefas-repetir).
- **Progresso**: só a de projeto conta no progresso do projeto, e mesmo assim fora da fase Geral.
- **Horas**: no desempenho de cada pessoa e em **Equipe › Horas por tipo**, as horas ficam separadas em **Projetos**, **Escritório** e **Avulsas**, pelo tipo da tarefa.
- **Quem cria**: a gestão cria qualquer tipo; Coordenador e Colaborador criam tarefa de projeto nos projetos em que estão na equipe e avulsa para si. Tarefa do escritório é só da gestão.
- **Quem apaga**: a avulsa, quem a criou para si; a de projeto e a do escritório, a gestão (e, na equipe do projeto, quem criou a tarefa). Nenhuma tarefa **com horas lançadas** se exclui: as horas nunca saem junto.

## Na janela da tarefa

O seletor **Projeto / Escritório**, no alto da janela **Nova Tarefa**, é onde o tipo é decidido: **Projeto** com um projeto escolhido cria a de projeto; **Projeto** sem nada escolhido cria a avulsa; **Escritório**, com o **Setor** (e a **Coluna**; sem ela, a primeira coluna do setor), cria a do escritório. Numa tarefa já criada, o tipo não muda.

> [!DICA]
> Reunião que não é de projeto nenhum? Avulsa. Reunião de um projeto? Tarefa na fase Geral desse projeto: ela fica no projeto sem entrar no progresso.

## Perguntas comuns

**Criei uma avulsa e queria que fosse do projeto.** Não dá para mover. Crie de novo pelo projeto (ou pelo seletor, escolhendo o projeto e a fase) e exclua a avulsa.

**A tarefa de um setor que foi excluído virou avulsa?** Sim: ao excluir um setor mantendo as tarefas, elas ficam sem coluna e passam a contar como avulsas, inclusive nas horas. Com horas lançadas, "Manter as tarefas" é a única opção.

**Repeti uma tarefa do escritório. Onde ficam as repetições?** Na mesma coluna da original, num cartão só com **N repetições**; abrir o cartão mostra a lista. Veja [O quadro do setor](/ajuda/escritorio-quadro).
