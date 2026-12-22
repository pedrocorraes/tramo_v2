---
id: projetos-pagina
titulo: A página do projeto
resumo: O cabeçalho, as abas Processos (Lista, Quadro, Cronograma, Histórico, Horas), Documentos, Obra e Arquivos, os botões e o que cada papel vê.
modulo: projetos
ordem: 3
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/projects/:id]
palavras_chave: [página do projeto, abas do projeto, processos, documentos, obra, arquivos, lista, quadro, cronograma, histórico, horas, convidado, convidar, equipe, add equipe, editar projeto, financeiro do projeto, voltar]
relacionados: [projetos-lista, projetos-quadro-e-lista, projetos-documentos, projetos-equipe, projetos-editar, projetos-cotacoes]
arquivos: [src/components/projects/ProjectDetailsView.tsx, src/pages/ProjectDetails.tsx, src/hooks/useBackNavigation.ts, src/components/ui/PageLink.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A página do projeto reúne tudo o que é dele: as fases e tarefas, a ficha do cliente e os documentos, a obra e os arquivos. O cabeçalho tem os botões de gestão; as abas, o conteúdo.

## O cabeçalho

![O cabeçalho do projeto: o nome e as ações em cima; o cliente, o tipo e as abas embaixo](print:projetos-pagina/01-cabecalho-e-abas)
*Na linha de cima, o nome do projeto e as ações; na de baixo, o cliente, o tipo do projeto e as abas.*

**Na linha de cima**, o nome do projeto (com o espaço que ele precisar) e, à direita, as ações, nesta ordem:

1. **+ Convidado**: o portal do cliente e do construtor, na janela **Convidados do portal** (gestão; plano Pro). Veja [Convidar o cliente ou o construtor](/ajuda/portal-convidar).
2. **+ Equipe**: quem trabalha neste projeto, na janela **Equipe do Projeto** (gestão). Veja [Equipe do projeto](/ajuda/projetos-equipe).
3. **Acompanhamento**: recolhe o projeto para acompanhamento (a dica diz o nome inteiro, **Recolher para acompanhamento**). Num projeto em acompanhamento, aparece o selo **Acompanhamento** e o botão **Reabrir** (dica: **Reabrir projeto**). Veja [O ciclo do projeto](/ajuda/conceito-ciclo-do-projeto).
4. **Financeiro**: o financeiro do projeto.
5. **Editar**, por último (gestão e Coordenador): as informações do projeto. Veja [Editar as informações do projeto](/ajuda/projetos-editar).

Quando o projeto nasceu sem Template, aparece também **Adicionar Template**, antes dos outros. Veja [Adicionar um Template a um projeto sem Template](/ajuda/projetos-template-depois). Quem não tem nenhuma das ações (o Colaborador) vê só o nome na linha de cima.

**Na linha de baixo**, à esquerda, **Cliente:** com o nome do cliente (para a gestão, um link que abre a ficha dele; a seta de lá volta para o projeto) e o selo do **tipo do projeto** (a categoria); à direita, as abas **Processos**, **Documentos**, **Obra** e **Arquivos** (com as **Cotações**, para a gestão, nos planos que as têm).

Quando a tela é estreita, os botões ficam só com o ícone, aos poucos (primeiro **+ Convidado** e **+ Equipe**), e as abas também; nada sai da tela. Passe o mouse para ler o nome de cada um (a dica do **+ Equipe** diz os papéis que entram, com os nomes do seu escritório). Em edição, **Cancelar** e **Salvar** ficam no lugar das ações.

A **seta de voltar**, à esquerda do nome, leva à tela de onde você abriu o projeto (o Calendário, a Central de Tarefas, a janela da tarefa, o Pipeline, a ficha do cliente, o Dashboard…), como ela estava. Aberto pelo menu, pelo endereço, numa aba nova ou depois de atualizar a página, o projeto volta para **Meus Projetos**.

## A aba Processos

É a aba do trabalho. Na barra abaixo do cabeçalho:

- **Lista** e **Quadro**: as fases e tarefas. Veja [Fases e tarefas: Lista e Quadro](/ajuda/projetos-quadro-e-lista).
- **Cronograma**: a linha do tempo das tarefas, só leitura, em Dia, Semana ou Mês: a barra clara é o planejado e a barra cheia, o realizado pelas horas lançadas; o clique abre a tarefa. Veja [Cronograma do projeto](/ajuda/cronograma-projeto).
- **Histórico** (gestão): o que mudou no projeto e nas tarefas. Veja [Aba Histórico](/ajuda/projetos-historico).
- **Horas** (gestão; plano Pro): tempo e custo do projeto. Veja [Aba Horas](/ajuda/projetos-horas).

À direita da barra: o selo **Acompanhamento** quando o projeto foi recolhido, os botões **Recolher para acompanhamento** ou **Reabrir projeto** (gestão) e **Financeiro** (Sócio Titular e Administrador). O texto desses botões nunca quebra no meio: quando falta espaço, eles descem juntos para a linha de baixo. Com todas as fases concluídas, uma faixa verde sugere recolher.

## As outras abas

- **Documentos**: a ficha técnica do cliente, o local da obra, os briefings, as referências, os eletros e mobiliário e as atas. Veja [Documentos](/ajuda/projetos-documentos).
- **Obra**: o acompanhamento da obra: as etapas (a primeira se cria à mão ou vem de um roteiro), o status e as datas previstas de cada uma e, a partir do plano Pro, o diário de obra com fotos e os roteiros. Veja [Etapas da obra](/ajuda/obra-etapas).
- **Arquivos**: os arquivos do projeto (plantas, fotos, PDFs e documentos), organizados em pastas. Veja [Arquivos do projeto](/ajuda/arquivos-projeto).

A aba em que você está fica no endereço da página: ao atualizar, você continua nela.

## O que cada papel vê

- **Gestão**: tudo, inclusive Histórico, Horas, os botões do cabeçalho e, para Sócio Titular e Administrador, o **Financeiro**.
- **Coordenador e Colaborador na equipe do projeto**: as abas Processos (Lista, Quadro e Cronograma), Documentos, Obra e Arquivos, trabalhando nas fases, tarefas, atas e Obra; sem **+ Convidado** e **+ Equipe**, sem Histórico e sem Horas. O Coordenador tem **Editar** (os dados do cliente só para leitura) e, na equipe, escolhe o responsável e a estimativa das tarefas. Nenhum dos dois apaga arquivos, referências, eletros ou atas; a pasta, só a que criou e vazia.
- **Fora da equipe**: chegam ao projeto pelo botão **Projeto** da janela de uma tarefa deles; nas fases e tarefas só veem e mexem apenas na própria tarefa; arquivos, referências e eletros acrescentam, e mudam só o que puseram, sem apagar. O Coordenador edita as informações do projeto, o briefing e escreve atas em qualquer projeto a que chega. Um projeto que a pessoa não pode ler (o Colaborador só lê os da equipe e os das tarefas dele) leva de volta ao Dashboard. Veja [Equipe do projeto: quem trabalha em cada projeto](/ajuda/conceito-equipe-do-projeto).

![A página do projeto no celular, com as abas só com ícones](print:projetos-pagina/02-celular)
*No celular, as abas e os botões ficam só com o ícone.*

> [!DICA]
> O botão **Projeto**, no cabeçalho da janela de qualquer tarefa, abre a página do projeto dela.

> [!QUEM-PODE]
> A seta de voltar aparece para todos e leva à tela de onde a pessoa veio; sem uma tela de origem, a gestão volta para **Meus Projetos** e o Coordenador e o Colaborador, para o Dashboard.

## Perguntas comuns

**Não vejo a aba Horas.** Ela é da gestão e do plano Pro. No Basic, a gestão vê o cadeado "Disponível no plano Pro".

**O projeto está em Acompanhamento e as fases sumiram.** Elas ficam recolhidas na Lista, com só a Geral aberta. Veja [Recolher para acompanhamento e reabrir](/ajuda/projetos-recolher-reabrir).

**Onde ficam o briefing e as atas?** Na aba **Documentos**.
