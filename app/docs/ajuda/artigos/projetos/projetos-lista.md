---
id: projetos-lista
titulo: A lista de projetos
resumo: Os grupos (Propostas, por Template, Acompanhamento, Sem Template), as colunas, Ordenar, Organizar, os arquivados e o que cada papel vê.
modulo: projetos
ordem: 1
papeis: [owner, admin, manager, team, member]
so_na_equipe: [team, member]   # a caixa Quem pode: a gestão vê todos; Coordenador e Colaborador, só os projetos em que estão na equipe
plano:
rotas: [/projects]
palavras_chave: [meus projetos, lista de projetos, projetos ativos, grupos, template, propostas, recusadas, acompanhamento, sem template, ordenar, organizar, ver arquivados, buscar projeto, progresso, tarefa atual]
relacionados: [projetos-criar, projetos-pagina, projetos-perdida-arquivar-excluir, projetos-recolher-reabrir, conceito-ciclo-do-projeto]
arquivos: [src/pages/Projects.tsx, src/components/projects/AcompanhamentoPlacementToggle.tsx, src/utils/acompanhamentoPlacement.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

**Meus Projetos** é a lista de tudo o que o escritório está fazendo: as propostas em negociação, os projetos em andamento e os que já estão em acompanhamento. Cada linha diz em que ponto o projeto está e qual é a tarefa da vez.

## Os grupos

Os projetos ficam em grupos, que abrem e fecham pela seta:

- **Propostas**: as propostas abertas (só para a gestão, no plano Premium). Dentro do grupo, o filtro **Ativas** / **Recusadas**.
- Um grupo por **Template**: os projetos criados com aquele Template.
- **Acompanhamento**: os projetos recolhidos, quando a chave "Projetos em acompanhamento" está em **no fim**. Em **junto do template**, cada um fica no grupo do seu Template, com o selo **Acompanhamento**. A escolha é sua e fica guardada.
- **Sem Template**: os projetos criados sem Template, por último.

![A lista de projetos com os grupos](print:projetos-lista/01-lista-com-grupos)
*O cabeçalho diz quantos projetos estão em andamento e quantas propostas há.*

## As colunas

- **Projeto**: o nome e o cliente. Clique para abrir a página do projeto.
- **Etapa**: a fase em que o projeto está. "—" quando só há tarefas na fase Geral.
- **Resp.**: a foto do responsável pela tarefa atual.
- **Tarefa Atual**: a tarefa da vez, com a bandeira do Prazo final e, quando for o caso, **Atrasado · prazo dd/mm** ou **A reagendar · agendamento terminou em dd/mm**. Se o projeto tem alguma tarefa **Travada**, é ela que aparece aqui, no lugar da tarefa atual, com a linha vermelha **Travada · motivo** (o motivo escrito ao travar).
- **Status** e **Prioridade**: da tarefa mostrada. Na tarefa travada, o selo **Travado**.
- **Progresso**: a porcentagem concluída fora da fase Geral. "—" quando não há tarefas fora da Geral. Veja [A fase Geral e o progresso](/ajuda/conceito-geral-e-progresso).
- **⋮**: o menu do projeto, para a gestão. Veja [Proposta recusada, arquivar e excluir](/ajuda/projetos-perdida-arquivar-excluir).

## Buscar, ordenar e organizar

- **Buscar projetos…** filtra pelo nome.
- **Ordenar**: **Mais Recentes**, **Prioridade**, **Etapa**, **Progresso** ou **Nome (A-Z)**, dentro de cada grupo.
- **Organizar** (gestão): arraste os grupos de Template para a ordem que o escritório prefere e clique em **Concluir**. A ordem vale para todo o escritório. Propostas, Acompanhamento e Sem Template não se movem.
- **Ver Arquivados** (gestão) mostra os projetos arquivados; **Voltar aos Ativos** retorna.

## O que cada papel vê

- A **gestão** vê todos os projetos, as propostas e os botões **Novo Projeto**, **Organizar** e **Ver Arquivados**.
- **Coordenador** e **Colaborador** veem só os projetos em que estão na equipe, sem propostas e sem os botões. O item **Meus Projetos** aparece no menu deles quando estão na equipe de pelo menos um projeto. Aos outros projetos eles chegam pela janela de uma tarefa deles; um projeto que a pessoa não pode ler volta ao Dashboard. Veja [Equipe do projeto](/ajuda/projetos-equipe).

> [!DICA]
> Um projeto "sumiu" da lista? Olhe em **Ver Arquivados** e, nas propostas, em **Recusadas**. Nada é apagado ao arquivar ou marcar como recusada.

> [!CELULAR]
> No celular, o cabeçalho é compacto: **Projetos Ativos** com o **+** redondo ao lado (o Novo Projeto), **Organizar** e **Ver Arquivados** só com o ícone na mesma linha, a busca na linha inteira e, embaixo, a escolha "no fim / junto do template" e **Ordenar**; a lista aparece já na primeira tela. A tabela de cada grupo rola de lado dentro do próprio cartão; a página não rola de lado. Toque no nome para abrir o projeto.

![A lista de projetos no celular](print:projetos-lista/02-celular)
*No celular, o cabeçalho compacto e a lista já na primeira tela; deslize a tabela para ver as outras colunas.*

## Perguntas comuns

**O grupo Propostas não aparece.** Ele existe só para a gestão e no plano Premium (proposta rápida e funil). Sem o plano, as propostas ficam fora da lista até o upgrade; o dado continua guardado.

**A Tarefa Atual mostra uma tarefa que não é a mais importante.** A coluna mostra primeiro uma tarefa travada, se houver; senão, a tarefa da vez pela ordem das fases. Ela não escolhe pela prioridade. Abra o projeto para ver todas.

**Mudei a ordem com Organizar e ela mudou para os colegas.** É assim mesmo: a ordem dos grupos é do escritório.
