---
id: cronograma-geral
titulo: Cronograma Geral de todos os projetos
resumo: O Cronograma de Portfólio, só leitura: os projetos ativos e as tarefas do período, com o planejado, o realizado, Hoje, Dia, Semana e Mês.
modulo: cronogramas
ordem: 2
papeis: [owner, admin, manager]
plano: portfolio_gantt
rotas: [/timeline]
palavras_chave: [cronograma geral, cronograma de portfólio, portfólio, todos os projetos, linha do tempo, gantt geral, planejado, realizado, prazo final]
relacionados: [cronograma-projeto, projetos-lista, conceito-geral-e-progresso, dia-dashboard]   # rodada 5: planos-cadeado
arquivos: [src/pages/GlobalGantt.tsx, src/services/globalGanttService.ts, src/components/schedule/ScheduleTimeline.tsx, src/utils/scheduleRows.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O **Cronograma Geral** põe os projetos ativos do escritório numa linha do tempo só: a barra de cada projeto, com o progresso no nome, e embaixo dela as tarefas do período. É a visão de quem precisa enxergar todos os projetos de uma vez — e é **só leitura**.

## Ler o cronograma

1. No menu, abra **Cronograma Geral**. No celular, **Mais › Cronograma Geral**.
2. A tela se chama **Cronograma de Portfólio** e abre em **Mês**, com o dia de hoje à vista.

![O Cronograma Geral, com os projetos e as tarefas](print:cronograma-geral/01-cronograma-geral)
*Cada projeto é uma linha; as tarefas ficam embaixo, com o planejado (barra clara) e o realizado (barra cheia), na cor do status.*

- O subtítulo diz **Visão macro de N projetos ativos · M com tarefas neste período**.
- **◀ Hoje ▶**: volta para hoje ou anda no tempo (7 dias no Dia, 4 semanas na Semana, 3 meses no Mês). **Dia**, **Semana** e **Mês** mudam a escala.
- **Recolher** deixa só as barras dos projetos; **Expandir** mostra as tarefas de novo. O ▶ de cada projeto abre e fecha só ele.
- A lista da esquerda mostra **Projeto / Tarefa** e **Prazo final** (o Prazo final da tarefa).
- Entram só os **projetos ativos** (em andamento ou em acompanhamento: sem propostas, perdidos e arquivados) e, em cada um, as tarefas do **período em volta da data vista**; os projetos sem tarefa no período ficam fora da lista (o subtítulo diz quantos ficaram). Tarefas avulsas e do escritório não entram.
- A barra do projeto mostra o começo e o fim do trabalho; o progresso aparece no nome do projeto ("46%"). Veja [A fase Geral e o progresso do projeto](/ajuda/conceito-geral-e-progresso).
- Em cada tarefa, a **barra clara** é o planejado (o agendamento), a **barra cheia** é o realizado pelas horas lançadas, **✓** é a concluída sem horas e **◆** o Prazo final (vermelho quando passou). A dica traz as datas e as horas. A regra é a mesma do cronograma do projeto; veja [Cronograma do projeto](/ajuda/cronograma-projeto).
- **Clique numa tarefa** para abrir a janela dela. A faixa **Só leitura** lembra que as datas mudam na janela da tarefa.
- A grade rola por dentro, e a barra de rolagem de lado fica sempre à vista.

## Mudar as datas

Nada se arrasta aqui. Para mover uma tarefa, abra-a pelo clique e mude as datas na janela, ou use o Calendário. As datas de um projeto vêm das tarefas dele.

> [!QUEM-PODE]
> O Cronograma Geral é da gestão (Sócio Titular, Administrador e Gerente) e do plano Pro em diante. No Basic, a gestão vê o cadeado **Cronograma Geral · Disponível no plano Pro**.

> [!CELULAR]
> No celular, a lista da esquerda encolhe e os botões quebram em mais de uma linha; a grade rola de lado dentro da própria caixa, sem a página rolar de lado.

## Perguntas comuns

**O número de "projetos ativos" não bate com a lista de projetos.** Aqui contam só os em andamento e em acompanhamento. As propostas abertas, as perdidas e os arquivados ficam de fora.

**Uma tarefa não aparece aqui, mas está no projeto.** Ela não tem agendamento nem horas lançadas no período que está na tela. Ande no tempo com ◀ ▶, ou dê as datas no Calendário ou na janela dela.

**Cadê o Modo Leitura / Edição Liberada?** Saíram: o Cronograma Geral é só para ver. Arrastar aqui mudava as datas reais sem confirmação.
