---
id: cronograma-projeto
titulo: Cronograma do projeto
resumo: A aba Cronograma do projeto, só leitura: a barra clara é o planejado, a barra cheia é o realizado pelas horas; o clique abre a tarefa.
modulo: cronogramas
ordem: 1
papeis: [owner, admin, manager, team, member]
so_na_equipe: [team, member]
plano:
rotas: [/projects/:id?view=gantt, /projects/:id/gantt]
palavras_chave: [cronograma, cronograma do projeto, gantt, linha do tempo, planejado, realizado, barra, dia semana mês, prazo final, horas lançadas]
relacionados: [projetos-quadro-e-lista, cronograma-geral, projetos-pagina, tarefas-janela, calendario-agendar]
arquivos: [src/components/projects/ProjectDetailsView.tsx, src/components/schedule/ScheduleTimeline.tsx, src/utils/scheduleRows.ts, src/utils/realizedSegments.ts, src/services/scheduleService.ts]
publico: sim
atualizado_em: 2026-11-02
aula:
---

O **Cronograma** mostra as tarefas do projeto numa linha do tempo: onde cada uma está marcada e o que já foi feito de verdade, pelas horas lançadas. Ele fica na aba **Processos** da página do projeto, ao lado de **Lista** e **Quadro**, e é **só leitura**: as datas se mudam na janela da tarefa ou no Calendário.

## Ler o cronograma

1. Abra o projeto e, na barra da aba Processos, clique em **Cronograma**.
2. Escolha a escala: **Dia**, **Semana** ou **Mês**. A linha do tempo abre do começo ao fim do que as tarefas desenham, com o dia de hoje à vista.
3. Ao lado da escala ficam **◀ Hoje ▶**, os mesmos do Cronograma Geral: **◀** e **▶** andam no tempo (7 dias em Dia, 4 semanas em Semana, 3 meses em Mês), inclusive para antes do começo e depois do fim das tarefas; **Hoje** volta ao ponto em que a aba abriu, também depois de rolar à mão.

![O cronograma de um projeto, com o planejado e o realizado de cada tarefa](print:cronograma-projeto/01-cronograma)
*À esquerda, as tarefas; à direita, a barra clara do planejado e, dentro dela, a barra cheia do realizado. No alto, a escala e os botões ◀ Hoje ▶.*

Em cada tarefa:

- a **barra clara** é o **planejado**: o agendamento atual (início e fim do trabalho);
- a **barra cheia**, em pedaços, é o **realizado**: os dias em que alguém lançou horas na tarefa. Dias seguidos (ou separados só por sábado e domingo) viram um pedaço só; uma tarefa que voltou para revisão e foi trabalhada em duas épocas mostra dois ou mais pedaços;
- **✓** marca a tarefa concluída sem horas lançadas (só o planejado);
- **◆** marca o **Prazo final**; fica vermelho quando o prazo passou e a tarefa não foi concluída;
- a cor da barra é o **status** da tarefa (A Fazer, Em Andamento, Em Revisão, Travado, Concluído).

Passe o mouse: a dica diz **Planejado: 03/11 – 07/11 · Realizado: 04/11 – 06/11 e 12/11 (7h30 em 4 dias)**, e o Prazo final. Uma tarefa com horas lançadas aparece mesmo sem agendamento (**Planejado: sem agendamento**). O nome fica na coluna da esquerda, em até três linhas (inteiro na dica), e a barra que começa antes do período aparece entrando pela borda.

**Clique na tarefa** (no nome ou na barra) para abrir a janela dela. A faixa no alto lembra: **Só leitura · clique numa tarefa para abrir — as datas mudam na janela da tarefa.**

## Mudar as datas

O cronograma não arrasta. Para mover uma tarefa, abra-a e mude **Início do Trabalho** e **Fim do Trabalho**, ou arraste-a no **Calendário**. O cronograma relê sozinho ao fechar a janela.

## Quem pode

- **Ver**: todo mundo que abre o projeto (o Coordenador e o Colaborador, nos projetos em que estão na equipe ou pelo botão **Projeto** de uma tarefa deles).
- O cronograma do projeto está em todos os planos. O **Cronograma Geral**, com todos os projetos, é do plano Pro. Veja [Cronograma Geral](/ajuda/cronograma-geral).

> [!DICA]
> O realizado vem das horas: dê play na tarefa (ou lance as horas à mão) e a barra cheia aparece no dia. Uma tarefa concluída sem horas mostra só o planejado, com o ✓.

> [!CELULAR]
> No celular, o botão **Cronograma** fica só com o ícone de calendário. A lista das tarefas ocupa boa parte da tela; role de lado para ver as barras. A página não rola de lado.

## Perguntas comuns

**Cadê o Modo Leitura / Edição Liberada?** Não existe mais: o cronograma é só leitura. Arrastar mudava as datas reais sem confirmação; agora as datas se mudam na janela da tarefa ou no Calendário.

**A tarefa está concluída e a barra não ficou cheia.** A barra cheia é o realizado pelas horas lançadas, não o status. Sem horas, a tarefa concluída mostra o planejado com o ✓.

**Rolei para longe e quero voltar.** Clique em **Hoje**. Voltar da Lista ou do Quadro também abre a aba em hoje de novo.

**Existe um cronograma com as fases?** A aba lista as tarefas por data, sem as fases. O Quadro e a Lista mostram as fases. Veja [Fases e tarefas: Lista e Quadro](/ajuda/projetos-quadro-e-lista).
