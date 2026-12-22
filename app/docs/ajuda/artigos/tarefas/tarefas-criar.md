---
id: tarefas-criar
titulo: "Criar uma tarefa: de projeto, avulsa ou do escritório"
resumo: Onde se cria cada tipo de tarefa, o seletor Projeto/Escritório da janela, o Vincular tarefa existente e o que cada papel pode criar.
modulo: tarefas
ordem: 2
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [criar tarefa, nova tarefa, adicionar tarefa, tarefa avulsa, tarefa do escritório, tarefa de projeto, vincular tarefa existente, compromisso, lembrete]
relacionados: [tarefas-janela, tarefas-quem-pode, central-distribuir, conceito-tipos-de-tarefa, calendario-criar-tarefa]   # sem espaço (5): projetos-quadro-e-lista
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/components/projects/ProjectTaskList.tsx, src/components/projects/ProjectProcessBoard.tsx, src/pages/GlobalCalendar.tsx, src/pages/SectorBoard.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Existem três tipos de tarefa no Tramo, e cada um nasce num lugar: a **de projeto**, numa fase do projeto; a **do escritório**, numa coluna de um setor; e a **avulsa**, sem projeto e sem setor, para um compromisso ou um lembrete seu. O porquê dos três está em [Tarefa de projeto, avulsa e do escritório](/ajuda/conceito-tipos-de-tarefa).

## Onde criar

- **No projeto**: na aba **Processos**, em **Lista**, clique em **Adicionar tarefa** no fim da fase; no **Quadro**, em **Nova Tarefa** no fim da coluna. A tarefa já nasce naquela fase.
- **No Calendário**: clique num horário vazio (no celular, toque). A janela **Nova Tarefa** abre com aquele horário e você escolhe o destino.
- **No setor do Escritório**: no quadro do setor, **Nova Tarefa** no fim da coluna.
- Em **Minhas Tarefas** e na Central de Tarefas não se cria: lá você vê e distribui.

## O seletor Projeto / Escritório

Quando a janela abre sem um destino já definido (pelo Calendário), ela mostra o seletor no alto:

![A janela Nova Tarefa com o seletor Projeto e Escritório](print:tarefas-criar/01-seletor-projeto-escritorio)
*Deixe **Projeto** sem nenhum projeto escolhido para criar uma tarefa avulsa.*

- **Projeto**: escolha o projeto e a **Fase**. Sem escolher nenhum projeto, a tarefa fica **avulsa**.
- **Escritório**: escolha o **Setor** e a **Coluna**. Sem escolher a coluna, a tarefa vai para a **primeira coluna** do setor; um setor sem nenhuma coluna avisa (**Este setor ainda não tem colunas…**). Só a gestão vê esta opção.

Depois, preencha o título, a prioridade, o responsável e as datas, e clique em **Criar Tarefa**. Nada é gravado antes disso. Uma tarefa **com data precisa de responsável**: com início e fim preenchidos e o responsável vazio, o Tramo não cria (quem não escolhe o responsável, como o Colaborador, já nasce como responsável da própria tarefa).

## Vincular tarefa existente

Ao escolher uma fase (ou uma coluna de setor), aparece **VINCULAR TAREFA EXISTENTE**: uma lista das tarefas que já estão naquela fase. Escolha uma para **agendar uma tarefa que já existe** no horário clicado, em vez de criar outra igual. Se a tarefa estava concluída, o Tramo a devolve para **Em Revisão** e avisa; se estava em Standby, passa para **A Fazer**. Dá para trocar antes de salvar.

## O que cada papel cria

- **Gestão** (Sócio Titular, Administrador e Gerente): qualquer tipo, para qualquer pessoa.
- **Coordenador**: tarefas de projeto nos projetos em que está na equipe, e avulsas para si.
- **Colaborador**: tarefas de projeto nos projetos em que está na equipe (pela página do projeto) e avulsas para si. Pelo Calendário, só a avulsa, já com ele como responsável.

> [!DICA]
> Uma tarefa nova sem responsável e sem data, com projeto, nasce em **Standby**: ela aparece no Backlog da Central de Tarefas, para a gestão distribuir.

> [!ATENCAO]
> O projeto e a fase não mudam depois de criada. Se errou o destino, exclua a tarefa (se puder) e crie de novo, ou mova-a entre as fases pelo **Quadro**.

## Perguntas comuns

**Quero uma tarefa só para mim, sem projeto.** Clique num horário vazio do Calendário, dê um título e crie, sem escolher projeto. É a tarefa avulsa; só ela aceita **Repetir**.

**Criei no Calendário e a tarefa não apareceu no projeto.** Ela ficou avulsa, porque nenhum projeto foi escolhido. Crie de novo pelo projeto ou pelo seletor, escolhendo o projeto e a fase.

**O Colaborador pode criar tarefa de projeto?** Pela página do projeto, nos projetos em que está na equipe. Pelo Calendário, a janela dele cria só avulsa.
