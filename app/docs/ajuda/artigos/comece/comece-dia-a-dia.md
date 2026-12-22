---
id: comece-dia-a-dia
titulo: O dia a dia da equipe: Iniciar Dia, Minhas Tarefas e cronômetro
resumo: O roteiro de um dia de trabalho no Tramo: iniciar o dia, pegar a tarefa, ligar o cronômetro, pausar e encerrar.
modulo: comece
ordem: 11
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [corrigir o próprio ponto, iniciar dia, ponto, cronômetro, relógio, timer, minhas tarefas, kanban, pausar, encerrar o dia, dia de trabalho, intervalo, horas, corrigir o ponto, ajustar ponto, histórico de ponto]
relacionados: [central-distribuir, celular-usar-e-instalar, conceito-papeis, dia-iniciar-encerrar, tarefas-minhas-tarefas]   # sem espaço (5): tarefas-cronometro, conceito-dia-e-cronometro
arquivos: [src/components/projects/modals/WorkShiftHistory.tsx, src/utils/roleHierarchy.ts, src/pages/Profile.tsx, src/components/layout/WorkShiftWidget.tsx, src/pages/UserKanban.tsx, src/components/layout/HeaderTimer.tsx, src/components/layout/HeaderPausedTaskChip.tsx, src/components/layout/DayGuardModals.tsx, src/utils/timerStatusRules.ts]
publico: sim
atualizado_em: 2026-12-13
conferir: []
aula:
---

No Tramo, um dia de trabalho tem duas marcações: o **dia** (a sua jornada, como um ponto) e o **cronômetro** (o tempo em cada tarefa). Este artigo mostra o roteiro de um dia comum, do **Iniciar Dia** até o **Encerrar o dia**, e onde a gestão acompanha.

## Antes de começar

- Alguém da gestão já distribuiu as tarefas: as suas aparecem em **Minhas Tarefas**.
- O cronômetro só liga em tarefa de que você é o **responsável principal**. Quem é colaborador lança as horas à mão, na aba **Tempo** da tarefa.

## Passo a passo

1. Entre no Tramo. Na primeira vez do dia, aparece a pergunta **Vamos iniciar o dia?**. Clique em **Iniciar Dia**. Se preferir, clique em **Agora não** e inicie depois pelo botão escuro do cabeçalho.

![O cabeçalho do Tramo com o botão Iniciar Dia](print:comece-dia-a-dia/01-iniciar-dia)
*O botão **Iniciar Dia** fica no cabeçalho, do lado direito. Depois de iniciado, ele vira **Opções do dia**.*

2. Abra **Minhas Tarefas**. As tarefas ficam em seis colunas: **A Fazer**, **Em Andamento**, **Em Revisão**, **Travado**, **Concluído** e **Standby**.
3. Clique na tarefa que vai fazer. A janela da tarefa abre.
4. Clique no botão redondo verde **Iniciar o cronômetro da tarefa**. O cronômetro aparece no topo da tela e a tarefa vai para **Em Andamento** sozinha. Se o dia ainda não foi iniciado, o play inicia o dia junto e avisa: **Dia iniciado às 09:12, junto com a tarefa.**

![Minhas Tarefas com o cronômetro ligado no topo](print:comece-dia-a-dia/02-minhas-tarefas-cronometro)
*Com o cronômetro ligado, o nome da tarefa e o tempo ficam no cabeçalho, com o botão **Pausar tarefa**.*

5. Para trocar de tarefa, ligue o cronômetro da outra: a anterior pausa sozinha. Só existe um cronômetro ligado por vez.
6. Na hora do almoço, abra **Opções do dia** e escolha **Pausar o dia (intervalo)**. Ao voltar, clique em **Retomar o dia**.
7. No fim do expediente, abra **Opções do dia** e clique em **Encerrar o dia**. O cronômetro que estiver ligado pausa no mesmo clique.

## Pausar e continuar uma tarefa

- **Pausar tarefa** para o cronômetro e mantém o dia contando. O Tramo pergunta **E o status da tarefa?**: ela pode continuar em andamento, ficar como concluída ou como travada.
- A tarefa pausada fica no cabeçalho com o botão **Continuar**. O ✕ só a tira do cabeçalho; o tempo já registrado fica guardado.
- Dar play numa tarefa **Em Revisão** mantém o status. Numa tarefa **Travada**, o Tramo pergunta antes de destravar. Tarefa **Concluída** não tem play.

> [!DICA]
> Arraste os cartões entre as colunas de **Minhas Tarefas** para mudar o status sem abrir a tarefa. Para **Travado**, o Tramo pede o motivo.

> [!ATENCAO]
> Saiu com o cronômetro ligado? Ao fechar o Tramo, aparece **Antes de sair**, com as opções **Pausar tarefa**, **Pausar o dia** e **Encerrar o dia**. Se mesmo assim o cronômetro ficar ligado de um dia para o outro, na próxima entrada o Tramo pergunta **Que horas você parou?** e sugere um horário.

## O que acontece depois

- As horas de cada tarefa ficam na aba **Tempo** da tarefa e na aba **Horas** do projeto.
- O seu dia (início, intervalo e fim) fica no seu histórico de ponto, em **Meu Perfil › Meu Desempenho**. Se algo ficou errado, peça a correção a quem está acima de você (veja [Corrigir o ponto](/ajuda/comece-dia-a-dia#corrigir-o-ponto)).
- O Tramo usa as duas marcações para calcular o **Aproveitamento**: as horas em tarefas divididas pelas horas do dia.

## Onde a gestão acompanha

- **Dashboard › Visão da Equipe**: o cartão **Equipe agora** mostra quem está com o dia aberto e em qual tarefa; o **Monitoramento de Carga da Equipe** mostra as horas agendadas de cada pessoa no período.
- **Equipe › Ver Desempenho e Horas**: o resumo do mês de cada pessoa, com **Aproveitamento**, **Capacidade utilizada** e **Saldo da jornada**.
- **Horas a conferir**, no Dashboard: os registros que merecem uma olhada, como um cronômetro muito longo.

> [!CELULAR]
> No celular, o botão do dia fica só com o ponto colorido, sem o texto, e **Minhas Tarefas** mostra uma coluna por vez. O cronômetro continua no topo. Veja [Usar o Tramo no celular](/ajuda/celular-usar-e-instalar).

![Minhas Tarefas no celular, com o cronômetro no topo](print:comece-dia-a-dia/03-celular)
*No celular, deslize para ver as outras colunas.*

## Corrigir o ponto

Às vezes o ponto precisa de ajuste: um intervalo esquecido, um dia que começou mais cedo, um período que faltou. **Quem corrige o ponto é quem está acima da pessoa:**

| De quem é o ponto | Quem corrige |
|---|---|
| Colaborador ou Coordenador | Gerente, Administrador, Sócio ou Sócio Titular |
| Gerente | Administrador, Sócio ou Sócio Titular |
| Administrador | Sócio ou Sócio Titular |
| Sócio | o próprio Sócio, outro Sócio ou o Sócio Titular |
| Sócio Titular | o próprio Sócio Titular |

- Corrigem o próprio ponto: o Sócio Titular, os Sócios e quem tem **Pode corrigir o próprio ponto** ligado na engrenagem (qualquer papel). Veja [Pode corrigir o próprio ponto](/ajuda/equipe-corrigir-proprio-ponto).
- Ninguém corrige o ponto de alguém do mesmo papel: um Gerente não corrige o de outro Gerente, e um Administrador não corrige o de outro. Os Sócios, sim: corrigem o dos Administradores e o dos outros Sócios.
- Por isso, o ponto do Administrador é corrigido pelo Sócio Titular ou por um Sócio.
- Iniciar, pausar e encerrar o próprio dia continuam com cada um. Também é de cada um fechar o dia que ficou aberto, quando o Tramo pergunta.

Para corrigir:

1. Abra **Equipe** e, no cartão da pessoa, clique em **Ver Desempenho e Horas**. Para o próprio ponto (quem pode), use **Meu Perfil › Meu Desempenho**.
2. Abra a aba **Histórico de Ponto**.
3. Escolha o que fazer:
   - **Adicionar ponto**, para um período que faltou;
   - **Editar este período**, para mudar o início ou o fim;
   - **Inserir intervalo neste período**, para um intervalo esquecido;
   - **Apagar este período**.
4. Na janela, preencha **Data**, **Início** e **Fim** e salve. Se o período passou da meia-noite, marque **O fim é no dia seguinte**.

O Tramo não aceita:

- horário no futuro;
- fim antes do início;
- mais de 24 horas num período;
- dois períodos da mesma pessoa que se sobrepõem.

O período lançado à mão ganha a marca **manual** ("Adicionado por …"). O período corrigido mostra **editado por …**. Apagar não deixa marca na tela, mas cada correção (adicionar, editar e apagar) fica registrada no sistema, com quem fez e quando.

## Perguntas comuns

**Liguei o cronômetro sem iniciar o dia. E o ponto?** O play já iniciou o dia junto: o cronômetro de tarefa não roda sem o dia. Se você trabalhou antes do play, o tempo entra lançando as horas à mão na tarefa (aba **Tempo › + Lançar hora**) e pedindo a quem está acima de você para corrigir o início do ponto.

**Posso ligar o cronômetro de uma tarefa de outra pessoa?** Não. Só o responsável principal liga o cronômetro. Se você ajuda na tarefa, peça para ser incluído como colaborador e lance as suas horas à mão.

**O dia conta aos fins de semana?** Só se você iniciar o dia. O Tramo não inicia nada sozinho.

**Meu ponto está errado. Posso corrigir?** Não diretamente: peça a quem está acima de você na Equipe (veja [Corrigir o ponto](/ajuda/comece-dia-a-dia#corrigir-o-ponto)). Só o Sócio Titular corrige o próprio ponto.
