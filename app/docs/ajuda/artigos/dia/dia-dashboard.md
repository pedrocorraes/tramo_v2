---
id: dia-dashboard
titulo: "Dashboard: Meu Painel e Visão da Equipe"
resumo: O que cada cartão do Dashboard mostra, a Janela dos indicadores, a tabela de Prioridades e a diferença entre as duas abas.
modulo: dia
ordem: 1
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/, /dashboard]
palavras_chave: [dashboard, início, painel, meu painel, visão da equipe, indicadores, prioridades, próximas entregas, gráficos, janela dos indicadores, carga da equipe, equipe agora, a reagendar, atrasado]
relacionados: [dia-horas-a-conferir, dia-aniversarios, comece-dia-a-dia, central-distribuir, conceito-papeis]   # rodada 4: equipe-desempenho
arquivos: [src/pages/Dashboard.tsx, src/components/dashboard/TeamLoadCard.tsx, src/components/dashboard/TeamPresenceCard.tsx, src/utils/teamLoad.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O **Dashboard** é a primeira tela depois de entrar (no celular, **Início**). Ele resume o que está acontecendo com as suas tarefas e, para a gestão, com o escritório inteiro. Nada se edita aqui: é uma tela de leitura, com atalhos para as tarefas e os projetos.

## As duas abas

- **Meu Painel**: só o que é seu. Entram as tarefas em que você é o **responsável** ou **colaborador**, e os itens de checklist atribuídos a você.
- **Visão da Equipe**: as tarefas de todas as pessoas, mais os cartões **Equipe agora**, **Monitoramento de Carga da Equipe** e as prioridades de cada pessoa.

Os botões das abas aparecem só para a gestão; Coordenador e Colaborador veem direto o Meu Painel.

![O Dashboard na aba Meu Painel, com a saudação, a Janela dos indicadores, os cinco cartões e os gráficos](print:dia-dashboard/01-meu-painel)
*A saudação muda com a hora do dia. Embaixo dela, os botões **Meu Painel** e **Visão da Equipe** (só para a gestão).*

## A janela dos indicadores

- O seletor **Janela dos indicadores** vale para os cinco cartões, os gráficos e a carga da equipe: **1 semana** (o padrão), **2 semanas**, **1 mês** ou **3 meses**. A escolha fica guardada neste navegador.
- Entram na janela as tarefas com agendamento dentro dela. As tarefas **atrasadas** e as **sem data** entram sempre, qualquer que seja a janela. As tarefas em **Standby** ficam de fora.
- Os cinco cartões: **A Fazer**, **Em Andamento**, **Travada**, **Em Revisão** e **Concluídas (7 dias)**. O último conta só o que foi concluído nos últimos 7 dias e mostra a variação em relação aos 7 dias anteriores, por exemplo **+50% vs. 7 dias anteriores**: verde quando subiu, vermelho quando caiu. Passe o mouse para ver os dois números. Sem nenhuma tarefa concluída nos 7 dias anteriores, não há com o que comparar e a variação não aparece. Os outros quatro cartões são a foto de agora, sem variação.
- Os gráficos: **Distribuição por Status**, **Tarefas por Prioridade** e, na Visão da Equipe, **Tarefas por Responsável** (as tarefas abertas de cada pessoa na janela). Passe o mouse sobre uma fatia ou barra para ver o número.

## Horas a conferir e Aniversários

- Se houver algum registro de horas que merece uma olhada (um cronômetro muito longo, por exemplo), um cartão âmbar aparece logo abaixo das abas, com o botão **Conferir**. Sem nada a conferir, fica só uma linha discreta antes de Aniversários: "nada nos últimos 30 dias". Veja [Horas a conferir](/ajuda/dia-horas-a-conferir).
- **Aniversários** mostra os de hoje e dos próximos 7 dias. Veja [Aniversários e Equipe agora](/ajuda/dia-aniversarios).

## Minhas Prioridades

No Meu Painel, a tabela **Minhas Prioridades (Próximas Entregas)** lista as suas tarefas abertas, na ordem do que pede ação primeiro:

1. **Atrasadas**: o Prazo final já passou (selo vermelho **Atrasado**).
2. **A reagendar**: o último agendamento terminou e a tarefa não foi concluída. A linha âmbar diz o motivo, por exemplo **A reagendar · agendamento terminou em 21/10**.
3. **Travadas** (selo **Travada**).
4. O resto.

Dentro de cada grupo, vem primeiro o Prazo final mais próximo; sem Prazo final, a tarefa vai para o fim do grupo. Com o mesmo prazo, desempata a prioridade (Urgente, Alta, Média, Baixa).

- **Com Prazo Final ou a reagendar** (ligado por padrão) mostra só as tarefas com Prazo final, vencido ou não, e as com o agendamento já terminado. Desligue para ver todas, inclusive as **Sem prazo**.
- Quando há tarefas de mais de um projeto, aparece um filtro por projeto.
- Cada tabela mostra **10** tarefas. Havendo mais, o rodapé diz "10 de N tarefas", com **Ver todas (N)** e, depois, **Mostrar só as 10 primeiras**. Ao recarregar a página, volta para 10.
- Clique no nome da tarefa para abrir a janela dela; clique no nome do projeto, em cima, para abrir o projeto.
- A coluna **Prazo & Urgência** traz a data do Prazo final e uma barra que avança do começo da tarefa até o prazo.

Ficam fora da tabela as tarefas de projeto em **Standby**. De uma tarefa que se repete, aparece a repetição pendente mais antiga; se uma repetição está em revisão, ela também aparece.

> [!DICA]
> A tarefa sumiu da tabela? Na maioria das vezes ela está sem Prazo final e sem agendamento vencido: desligue **Com Prazo Final ou a reagendar**.

## Visão da Equipe

![O Dashboard na aba Visão da Equipe, com os botões das abas em destaque](print:dia-dashboard/02-visao-da-equipe)
*Na Visão da Equipe, os cartões passam a contar as tarefas de todo o escritório.*

- **Equipe agora**: quem está com o dia em andamento, em pausa, encerrado ou sem iniciar; a tarefa no cronômetro de cada pessoa, com o tempo correndo; e as tarefas **Em Andamento** de que ela é responsável. Só entram as pessoas ativas: o convite que ainda não foi aceito não aparece. Atualiza sozinho a cada 90 segundos e ao voltar para a aba; **Atualizar agora** força a leitura.
- **Monitoramento de Carga da Equipe**: uma linha por pessoa ativa, com **Tarefas Ativas** (e a divisão "agendadas no período · sem data"), **Ocupação no período** (horas agendadas / capacidade; a pessoa sem jornada configurada leva um **\*** e a conta usa 40 h por semana), **Status Carga** e **A reagendar**. Os níveis: **Tranquilo** até 50%, **Moderado** acima disso e **Cheio** a partir de 85%; acima de 100% aparece "acima da capacidade".
- **Detalhamento de Prioridades por Membro**: a mesma tabela de prioridades, uma por pessoa com tarefa pendente.

**Como a carga é calculada.** Só entram as horas **agendadas** dentro da janela (de hoje até o fim do período), divididas pela capacidade da pessoa nos dias de trabalho dela nesse mesmo período. A estimativa da tarefa **não entra**: ela serve ao custo e à aba Horas do projeto. Ficam fora da conta as tarefas em Standby, as concluídas e os itens de checklist. O responsável e cada colaborador contam as horas inteiras da tarefa ("inclui X h como colaborador"). Uma tarefa cujo agendamento já terminou sem ser concluída vai para **A reagendar**, só com a quantidade.

Clique no número de **Tarefas Ativas** ou em **A reagendar** para abrir a lista das tarefas da pessoa, em três grupos: agendadas no período, sem data e a reagendar. Cada tarefa abre a janela dela.

> [!QUEM-PODE]
> A aba **Visão da Equipe**, e com ela Equipe agora, a carga e as prioridades por pessoa, é só da gestão: Sócio Titular, Administrador e Gerente.

> [!CELULAR]
> No celular, os botões **Meu Painel** e **Visão da Equipe** ocupam a linha toda e a Janela dos indicadores fica numa linha própria. As tabelas rolam de lado dentro do próprio cartão; a página não rola de lado. A carga mostra uma pessoa por linha.

## Perguntas comuns

**Os números do Meu Painel e da Visão da Equipe são diferentes.** É o esperado: o Meu Painel conta só as suas tarefas; a Visão da Equipe, as de todo o escritório.

**Mudei a janela para 1 mês e a ocupação de todo mundo caiu.** A capacidade cresce junto com o período: uma pessoa de 40 h por semana tem 40 h na janela de 1 semana e cerca de 176 h na de 1 mês. A mesma agenda vira uma porcentagem menor.

**Uma tarefa aparece como "A reagendar", mas não está atrasada.** São coisas diferentes. **Atrasado** olha só o Prazo final. **A reagendar** olha o agendamento: ele terminou e a tarefa continua aberta. Para resolver, agende de novo ou conclua a tarefa.
