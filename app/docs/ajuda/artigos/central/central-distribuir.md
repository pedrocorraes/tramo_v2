---
id: central-distribuir
titulo: Distribuir as tarefas da equipe
resumo: A tela Distribuição de Tarefas: uma área por pessoa e o Backlog com as tarefas sem responsável, para arrastar.
modulo: central
ordem: 1
papeis: [owner, admin, manager]
plano:
rotas: [/projects/tasks]
palavras_chave: [central de tarefas, distribuição de tarefas, backlog, arrastar tarefa, responsável, carga, atribuir, delegar, sem responsável, a reagendar, standby]
relacionados: [central-filtros, projetos-equipe, comece-dia-a-dia, tarefas-janela, calendario-agendar]
arquivos: [src/pages/TaskCenter.tsx, src/services/taskCenterService.ts, src/utils/teamLoad.ts, src/utils/taskSchedule.ts]
publico: sim
atualizado_em: 2026-10-31
conferir: [P06]   # P06: selos A reagendar e Atrasado (Itens 291 e 293) (docs/ajuda/PENDENCIAS.md)
aula:
---

A **Central de Tarefas** é onde a gestão decide quem faz o quê. De um lado, o **Backlog**: as tarefas que ainda não têm responsável. Do outro, uma área por pessoa. Distribuir é arrastar.

## Antes de começar

- As tarefas nascem nos projetos (pelas fases do Template ou criadas à mão). As que ficam sem responsável aparecem no Backlog. Quando uma pessoa é **arquivada** na Equipe, as tarefas abertas dela vêm para o Backlog com a etiqueta **responsável arquivado: Nome**, para você redistribuir.
- Para alguém poder mexer no projeto inteiro, e não só na tarefa, veja [Equipe do projeto](/ajuda/projetos-equipe).

## Passo a passo

1. No menu, abra **Projetos › Central de Tarefas**.
2. No **Backlog**, à esquerda, encontre a tarefa. Ele tem três grupos — **De Projetos**, **Avulsas** e **Escritório** (as tarefas de setor) — e dá para ver por **Tarefa** ou por **Projeto**, buscar pelo nome e filtrar por **Prioridade** e **Status**. O botão ao lado da busca troca a ordem: **Prioridade** (Urgente, Alta, Média, Baixa) ou **Prazo final** (o prazo mais próximo primeiro; as tarefas sem Prazo final vão para o fim).
3. Arraste a tarefa para a área da pessoa e solte em qualquer ponto dela (na área vazia aparece **Arraste tarefas para cá**).
4. Para passar uma tarefa de uma pessoa para outra, arraste entre as áreas. Arrastar de volta para o Backlog tira o responsável. Arrastar o cartão de alguém que é só colaborador da tarefa troca o responsável principal.

![A Central de Tarefas com uma tarefa sendo arrastada do Backlog para uma pessoa](print:central-distribuir/01-arrastar-do-backlog)
*O Backlog fica à esquerda; cada pessoa tem a sua área, nos grupos dos papéis, com os nomes que o seu escritório usa.*

## O que acontece depois

- A pessoa passa a ser a **responsável** pela tarefa: ela aparece em **Minhas Tarefas** dela, e só ela liga o cronômetro.
- Arrastar **não agenda**: a tarefa entra na área da pessoa **sem data**. Para dar dia e hora, agende no **Calendário** ou na janela da tarefa.
- Se uma tarefa **de projeto** estava em **Standby**, ela continua em Standby e fica na linha **+ N em Standby**, no fim da área da pessoa. Ela sai de Standby quando for agendada. Uma tarefa avulsa ou do escritório em Standby passa a **A Fazer** ao ganhar responsável.
- A tarefa continua no projeto de origem; o que muda é quem a faz.
- Clique numa tarefa para abrir a janela dela e ajustar datas, prioridade ou colaboradores.

## O que aparece na área de cada pessoa

Todas as tarefas não concluídas em que a pessoa é responsável ou colaboradora: com data, sem data e **a reagendar**. As concluídas ficam por 7 dias, até alguém arquivar. Ficam de fora da lista principal:

- as tarefas de projeto em **Standby**, na linha **+ N em Standby**, no fim da área;
- as tarefas de projetos arquivados;
- nos projetos em **Acompanhamento**, as tarefas fora da fase **Geral**.

De uma tarefa que se repete, aparece só a repetição pendente mais antiga, com **+N atrasadas** quando houver.

## Ler a carga de cada pessoa

- No alto de cada área, uma barra mostra as **horas agendadas nos próximos 7 dias** contra a capacidade da pessoa (por exemplo, **12h/40h**; sem jornada configurada, a conta usa 40 h por semana e a dica avisa). Clique na barra para ver a lista das tarefas que entram na conta.
- **N a reagendar** aponta tarefas cujo agendamento já terminou e que não foram concluídas.
- Nos cartões, o selo **A reagendar** (âmbar) marca a tarefa cujo agendamento já terminou sem ela ser concluída, com o motivo escrito ao lado: por exemplo, **A reagendar · agendamento terminou em 21/10**, ou, na tarefa que voltou para revisão, **… · em Revisão 02 — sem agendamento para esta rodada**. O selo **Atrasado** (vermelho) marca só a tarefa com o **Prazo final** já passado.

- Para mudar a ordem das pessoas, use o botão de ordem no alto da tela (**Cargo**, **Carga** ou **Alfabética**; **Carga** ordena pelas horas da barra). **Expandir tudo** e **Recolher tudo** abrem e fecham as áreas de todas as pessoas; **↻** relê tudo. Os filtros, a ordem e o arquivar estão em [Filtros, ordem e arquivar concluídas](/ajuda/central-filtros).

> [!DICA]
> **Arquivar concluídas** pergunta antes, com o número, e tira da tela as tarefas já concluídas; elas continuam concluídas nos projetos. O botão verde com o número, no cartão de cada pessoa, faz o mesmo só com as concluídas em que ela é a responsável.

> [!CELULAR]
> No celular, a Central é para consulta: uma pessoa por vez (deslize para o lado) e o **Backlog** numa gaveta, pelo botão **Backlog (N)**. Arrastar fica para o computador.

![A Central de Tarefas no celular, com uma pessoa por vez](print:central-distribuir/02-celular)
*No celular, deslize para ver a próxima pessoa.*

## Perguntas comuns

**A tarefa não aparece no Backlog.** O Backlog mostra só as tarefas **sem responsável**. Se ela já tem alguém, procure na área dessa pessoa.

**Arrastei uma tarefa e ela não apareceu na lista da pessoa.** Ela estava em **Standby**: abra a linha **+ N em Standby**, no fim da área da pessoa. Para ela entrar na lista, agende-a.

**Arrastei para a pessoa errada.** Arraste de novo, para a pessoa certa, ou abra a tarefa e troque o **Responsável principal**.

**Posso pôr duas pessoas na mesma tarefa?** Sim: uma como responsável principal e as outras como **colaboradores**, na janela da tarefa.
