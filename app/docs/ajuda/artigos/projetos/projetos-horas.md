---
id: projetos-horas
titulo: "Aba Horas: tempo e custo do projeto"
resumo: Tempo Trabalhado, Estimativa Total, Custo Operacional, Custo Estimado e Margem; as horas por pessoa e por tarefa, Original e Revisões.
modulo: projetos
ordem: 12
papeis: [owner, admin, manager]
plano: time_cost_analysis
rotas: [/projects/:id?view=hours]
palavras_chave: [aba horas, horas do projeto, custo do projeto, custo operacional, custo estimado, margem, meta de margem, esforço relativo, tempo por tarefa, original, revisões, retrabalho, valor/hora, valor de cada dia]
relacionados: [conceito-revisoes, projetos-financeiro, tarefas-lancar-horas, projetos-pagina]
arquivos: [src/components/projects/ProjectTimeDashboard.tsx, src/utils/valorHoraPeriodo.ts, src/services/hourlyRateService.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

A aba **Horas** responde a duas perguntas: quanto tempo o projeto já consumiu e quanto isso custou. Ela soma todas as horas lançadas nas tarefas do projeto, pelo cronômetro ou à mão, e as compara com a estimativa e com o valor contratado.

## Os cartões do alto

![A aba Horas de um projeto](print:projetos-horas/01-aba-horas)
*Os cartões resumem o projeto; embaixo, as horas por pessoa e por atividade.*

- **Tempo Trabalhado**: a soma das horas lançadas, com o número de registros.
- **Estimativa Total**: a soma das **Meta / Estimativa** das tarefas, e a diferença para o trabalhado (verde quando ainda cabe, âmbar quando passou).
- **Custo Operacional**: horas lançadas × o valor/hora de cada pessoa **no dia de cada registro** (o valor/hora tem histórico: um registro de setembro usa o valor de setembro). Quem está sem valor/hora na data fica fora da conta, e o cartão avisa ("Custo incompleto: horas de Fulano sem valor/hora cadastrado"; na lista, "Valor/hora de Fulano não configurado. Configure em Equipe.").
- **Custo Estimado**: a estimativa × o valor/hora de hoje de cada pessoa.
- **Margem**: a margem de lucro esperada do projeto, comparada com o Valor Contratado. O lápis **Editar meta de margem** ajusta a meta só deste projeto.

## Por pessoa e por atividade

- **Desempenho por Colaborador**: as horas de cada pessoa no projeto, com o papel dela embaixo do nome (com os nomes que o escritório usa), o custo e o **Esforço Relativo** (a parte dela no total).
- **Tempo e Custo por Atividade**: fase por fase, cada tarefa com o estimado, o trabalhado e o custo. As horas de cada tarefa aparecem separadas por ciclo: **Original** e **Revisão 01**, **02**… O porquê está em [Revisões](/ajuda/conceito-revisoes).

![A seção Tempo e Custo por Atividade](print:projetos-horas/02-por-atividade)
*Cada fase abre as suas tarefas, com as horas do trabalho original e das revisões.*

## De onde vêm os números

- As horas vêm dos registros da aba **Tempo** de cada tarefa. Corrigir um registro lá muda a aba Horas na hora.
- O valor/hora de cada pessoa fica na engrenagem do cartão dela, em **Equipe**, com o histórico de valores por período. Veja [O valor da hora ao longo do tempo](/ajuda/equipe-valor-hora-historico).
- A margem esperada nasce das Configurações (geral, por Template ou por categoria) e é gravada no projeto na criação; aqui se ajusta só a deste projeto.
- A estimativa vem do Template ou da **Meta / Estimativa** de cada tarefa.

> [!ATENCAO]
> A aba Horas é **análise**: ela não muda nada nas tarefas. E ela não é a carga da equipe: a carga olha os **agendamentos** futuros; a aba Horas olha as horas **lançadas**.

> [!QUEM-PODE]
> Só a gestão vê a aba Horas, e só no plano Pro ou Premium. No Basic, a aba mostra o cadeado "Disponível no plano Pro".

## Perguntas comuns

**O Custo Operacional está menor do que deveria.** Alguém da equipe está sem valor/hora na data dos registros. Preencha na engrenagem do cartão dela, em **Equipe** (o primeiro valor vale para todas as horas já lançadas); o custo passa a contar as horas dessa pessoa.

**As horas de uma pessoa não aparecem.** Ela lançou as horas em outra tarefa ou em outro projeto. Confira a aba **Tempo** das tarefas, ou o desempenho dela na Equipe.

**A margem ficou vermelha.** O custo operacional já passou do que a margem esperada permitia sobre o Valor Contratado. Reveja o escopo ou a meta.
