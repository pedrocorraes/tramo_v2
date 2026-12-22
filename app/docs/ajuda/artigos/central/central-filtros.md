---
id: central-filtros
titulo: Filtros, ordem e arquivar concluídas
resumo: Os filtros do Backlog (busca, Prioridade, Status, o ⇅), os três grupos, a ordem das pessoas, o ↻ e Arquivar concluídas.
modulo: central
ordem: 2
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [filtros central de tarefas, backlog, buscar tarefa, prioridade, status, fazendo, travado, ordem das pessoas, cargo, carga, alfabética, expandir tudo, recolher tudo, arquivar concluídas, atualizar]
relacionados: [central-distribuir, calendario-agendar, tarefas-status, dia-dashboard]
arquivos: [src/pages/TaskCenter.tsx, src/services/taskCenterService.ts, src/utils/teamLoad.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A Central de Tarefas tem duas metades. O **Backlog**, à esquerda, tem busca e filtros para achar a tarefa sem responsável. As áreas das pessoas, à direita, têm só a ordem e o abrir e fechar. Este artigo é sobre essas ferramentas; distribuir está em [Distribuir as tarefas da equipe](/ajuda/central-distribuir).

## Os filtros do Backlog

![O Backlog da Central de Tarefas, com a busca, o ⇅ e os filtros de prioridade e status](print:central-filtros/01-backlog)
*Os filtros valem só para o Backlog: as áreas das pessoas mostram sempre todas as tarefas delas.*

- **Tarefa** ou **Projeto**: o cartão mostra o nome da tarefa ou o do projeto em primeiro lugar. A escolha é a mesma do Calendário.
- **Buscar tarefa ou projeto...** procura no nome da tarefa e no do projeto, sem diferenciar maiúsculas (acentos contam).
- O ⇅ troca a ordem: **Prioridade** (Urgente, Alta, Média, Baixa) ou **Prazo final** (o mais próximo primeiro; sem Prazo final, vai para o fim, por prioridade). A escolha fica guardada neste navegador.
- **Prioridade**: **Todas**, **Urgente**, **Alta**, **Média** ou **Baixa**, um por vez.
- **Status**: **Todos**, **Standby**, **A Fazer**, **Fazendo**, **Revisão** ou **Travado**, um por vez. **Fazendo** acha as tarefas Em Andamento e **Travado** as travadas, de onde quer que tenham sido gravadas.
- O Backlog separa três grupos: **De Projetos**, **Avulsas** (sem projeto e sem setor) e **Escritório** (as tarefas de setor sem responsável). Os botões **Proj**, **Avul** e **Escr**, no alto, pulam para cada grupo. Vazio, mostra **Nenhuma tarefa encontrada.** O Backlog não mostra tarefas concluídas.
- A tarefa aberta de uma pessoa **arquivada** aparece no Backlog com a etiqueta **responsável arquivado: Nome**, para ser redistribuída.

## A ordem das pessoas

O botão no alto da tela mostra a ordem atual e abre o menu com **Cargo**, **Carga** e **Alfabética**. A ordem vale dentro de cada grupo de papel; os grupos ficam sempre na sequência Sócio Titular, Administradores, Gerentes, Coordenadores, Colaboradores, com os nomes que o escritório usa (relidos ao voltar para a aba, se alguém os mudou em **Equipe › Nomes dos papéis**).

- **Cargo** (o padrão): a ordem em que as pessoas entraram no escritório, da mais recente para a mais antiga.
- **Carga**: quem tem mais horas na barra de carga vem primeiro (a mesma conta da barra: as horas agendadas nos próximos 7 dias).
- **Alfabética**: pelo nome.

A escolha volta para **Cargo** quando a página é recarregada.

## Abrir, fechar e atualizar

- **Expandir tudo** e **Recolher tudo** abrem e fecham as áreas de todas as pessoas. Os grupos de papel abrem e fecham clicando no cabeçalho do grupo. A Central recarrega sozinha a cada minuto e ao voltar para a aba, e as áreas recolhidas continuam recolhidas.
- O botão **↻** (**Atualizar**), ao lado, relê tudo na hora.

## Arquivar concluídas

- As tarefas concluídas ficam na Central por 7 dias. **Arquivar concluídas**, no alto, pergunta antes, com o número ("Arquivar as 12 tarefas concluídas?"), e tira da tela todas as concluídas de uma vez; elas continuam concluídas nos projetos e em Minhas Tarefas. Se o banco recusar, o Tramo avisa.
- Na área de cada pessoa, o botão verde com o número de concluídas arquiva só as concluídas em que ela é a **responsável** (o número conta só essas), também com confirmação.

> [!DICA]
> Para achar uma tarefa que já tem responsável, não use o Backlog: use **Expandir tudo** e a busca do navegador (Ctrl+F ou ⌘F) pelo nome.

> [!CELULAR]
> No celular, o Backlog fica na gaveta **Backlog (N)**, com os mesmos filtros e os três grupos. A ordem das pessoas e o Expandir e Recolher continuam no alto; arrastar fica para o computador.

## Perguntas comuns

**Filtrei por Travado e a tarefa não apareceu.** Confira se ela tem responsável: os filtros valem só para o Backlog, que mostra as tarefas sem responsável.

**Arquivei as concluídas e preciso ver uma delas.** Abra o projeto dela: a Lista e o Histórico mostram as concluídas, arquivadas ou não.

**Uma tarefa de setor está em "Escritório", e não em "Avulsas".** É o esperado desde que o Backlog tem os três grupos: a tarefa que vive numa coluna de um setor fica em **Escritório**; **Avulsas** é só para as que não têm projeto nem setor.
