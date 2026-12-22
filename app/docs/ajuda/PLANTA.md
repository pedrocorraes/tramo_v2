# Central de Ajuda do Tramo — Fase 1: a planta

> **O que é este documento:** o projeto da Central de Ajuda, antes de escrever qualquer artigo ou código. Ele tem seis partes:
> 1. o mapa de artigos;
> 2. o modelo de artigo e o guia de estilo;
> 3. como a Central vai funcionar dentro do Tramo;
> 4. os prints automáticos;
> 5. o plano de rodadas;
> 6. as perguntas para o Pedro.
>
> **Fase 2 não começou.** Nada de código, nada no banco.
>
> **Fonte:** o código da branch `ajustes-24-10` (commit `9a13491`, 25/10/2026), que é a mais nova. Quando o manual "Tramo — Primeiros Passos" (`tramo_manual_primeiros_passos.md`, 10/10/2026), o `tramo_permissoes_ui.md` ou o `CLAUDE.md` dizem outra coisa, vale o código. As citações `arquivo:linha` são dessa branch. O que o código não responde está marcado **[CONFIRMAR COM PEDRO]** e reunido na seção 6.
>
> **Atenção à base:** esta branch (`central-ajuda`) nasceu da `main` (`8da7494`), que ainda **não tem** os Itens 284, 285 e 286. Esses itens estão na `ajustes-24-10`, aguardando os testes do Pedro. A Fase 2 precisa partir de um código que já os tenha (pergunta 1).

**Para quem é a Central:**
1. ajuda dentro do sistema;
2. base de um curso;
3. depois, talvez, uma parte aberta ao público, decidida artigo por artigo;
4. no futuro, o conhecimento de um assistente de IA.

Por causa do item 4, cada artigo nasce com um cabeçalho padronizado e seções que se sustentam sozinhas.

**Referência de nível:** braxio.com.br/ajuda. Dela vieram só a trilha numerada, os artigos curtos, o "Nesta página", o caminho, o anterior/próximo, a busca e o tom direto. Nenhum texto, nome ou layout foi copiado. O que essa central **não tem** e a do Tramo vai ter:
- **prints com destaque e seta** no botão certo;
- **"?" em cada tela**, abrindo o artigo daquela tela;
- **avisos por papel** ("Quem pode");
- **avisos por plano**, gerados do catálogo;
- a seção **Conceitos**;
- **relacionados**;
- uma **trilha que se ajusta ao papel** de quem lê;
- uma **conferência automática** que avisa quando o código de um artigo mudou (seção 3.9).

---

## 0. Convenções desta planta

**Papéis.** Os nomes padrão do Tramo (`utils/roleLabels.ts`; **Item 291, 27/10/2026**, e **Item 4, 09/12/2026**): **Sócio Titular** (owner), **Administrador** (admin), Gerente (manager), Coordenador (team), Colaborador (member). **Sócio** não é papel: é o Administrador que o Titular marca como sócio (nome fixo, não renomeável). Nos artigos (13/12/2026): "Administrador" onde é acesso e permissão; "Sócio" onde é ser sócio (a DRE, a retirada, o aporte, configurar os outros Administradores). O escritório pode renomear os papéis; a seção 3.6 explica como os artigos lidam com isso.

| Sigla | Quem |
|---|---|
| **Todos** | os cinco papéis internos |
| **G+** | Sócio Titular, Sócio-administrador e Gerente ("a gestão") |
| **A+** | Sócio Titular e Sócio-administrador |
| **S** | só o Sócio Titular |
| **EqP** | Coordenador ou Colaborador **na equipe do projeto** ("Add Equipe") |
| **Conv** | convidado do portal (cliente ou construtor) |

**Plano.** Indicado quando a função não está em todos os planos: **Pro** = Pro e Premium; **Premium** = só Premium (`config/plans.ts`).

**Prints.** **D** = 1280 px (computador), **C** = 390 px (celular), sempre no modo claro. O número é a ordem no artigo. "Destaque" é o elemento com contorno e seta.

**Público (sugestão).** **Sim**; **Não**; **Depois** = depende de uma decisão pendente.

**Origem.** A rota e os arquivos principais (`pages/` e `components/` sem o `src/`).

---

## 1. Mapa de artigos

São **12 passos na trilha** e **144 artigos**: 4 só da trilha, 114 nos módulos, 10 conceitos e 16 perguntas frequentes. Os outros 8 passos da trilha são artigos de módulo. Cada artigo é curto: 300 a 700 palavras, 2 a 3 prints.

### 1.1 Trilha "Comece por aqui" — do primeiro acesso ao primeiro projeto rodando

A trilha é uma lista numerada que **aponta para artigos**: quatro são só da trilha (passos 1, 2, 7 e 11); os outros oito são artigos dos módulos. Não há texto repetido. Dentro de um artigo aberto pela trilha aparece "Passo 8 de 12", e o anterior/próximo segue a trilha.

**A trilha muda com o papel** de quem lê:
- Sócio Titular, Sócio-administrador e Gerente veem os 12 passos;
- Coordenador e Colaborador veem os passos 1, 2, 3, 11 e 12.

| Passo | id | Título | Resumo | Para quem | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|---|
| 1 | `comece-o-tramo` *(só da trilha)* | O Tramo em 5 minutos | Como as peças se ligam (projeto → fases e tarefas → pessoas e horas → cliente e financeiro) e onde cada coisa fica no menu. | Todos | `components/layout/menuItems.ts:46-93`, `Sidebar.tsx`, `MobileNav.tsx` | 01 tela inteira com o menu numerado (D) · 02 barra de baixo (C) | Sim | `conceito-tipos-de-tarefa`, `conceito-ciclo-do-projeto`, `conceito-papeis` |
| 2 | `comece-primeiro-acesso` *(só da trilha)* | Primeiro acesso: entrar, criar a conta ou aceitar o convite | Entrar com e-mail e senha, recuperar a senha e o que fazer quando o escritório convidou você. | Todos | `/login`, `/register`, `/forgot-password`, `/reset-password` · `pages/Login.tsx`, `Register.tsx`, `ForgotPassword.tsx`; convite de equipe: `services/teamService.ts:271-323` | 01 tela de entrar, com e-mail fictício (D, C) · 02 "Enviar Link de Recuperação" (D) | Sim | `perfil-meu-perfil`, `faq-esqueci-a-senha`, `equipe-adicionar` |
| 3 | `perfil-meu-perfil` | Seu perfil: foto, telefone, aniversário e senha | → artigo do módulo "Seu dia no Tramo" (1.2.1) | Todos | | | | |
| 4 | `config-dados` | Os dados do escritório, a logo e a cor | → módulo Configurações (1.2.18) | A+ | | | | |
| 5 | `equipe-adicionar` | Trazer a equipe e escolher o papel de cada um | → módulo Equipe (1.2.10) | G+ | | | | |
| 6 | `clientes-cadastrar` | Cadastrar o primeiro cliente | → módulo Clientes e fornecedores (1.2.9) | G+ | | | | |
| 7 | `comece-categoria-e-template` *(só da trilha)* | Antes do primeiro projeto: Categoria de Receita e Template | Para que servem os dois campos do projeto novo, qual escolher e os Templates que já vêm prontos. | G+ (Categorias: A+) | `modals/NewProjectModal.tsx:546`, `pages/ProjectTemplates.tsx`, `pages/financeiro/Categorias.tsx` | 01 campos Categoria e Template na janela **Novo Projeto** (D) · 02 lista de Templates (D) | Sim | `conceito-categorias`, `templates-processo`, `projetos-criar` |
| 8 | `projetos-criar` | Criar o projeto | → módulo Projetos (1.2.3) | G+ | | | | |
| 9 | `projetos-equipe` | Pôr a equipe no projeto | → módulo Projetos | G+ | | | | |
| 10 | `central-distribuir` | Distribuir as tarefas entre as pessoas | → módulo Central de Tarefas (1.2.5) | G+ | | | | |
| 11 | `comece-dia-a-dia` *(só da trilha)* | O dia a dia da equipe: Iniciar Dia, Minhas Tarefas e cronômetro | O roteiro de um dia de trabalho: iniciar o dia, pegar a tarefa, ligar o cronômetro, pausar, encerrar; e onde o gestor acompanha. | Todos | `layout/WorkShiftWidget.tsx`, `pages/UserKanban.tsx`, `layout/HeaderTimer.tsx` | 01 cabeçalho com **Iniciar Dia** (D) · 02 Minhas Tarefas com o cronômetro ligado (D) · 03 o mesmo no celular (C) | Sim | `dia-iniciar-encerrar`, `tarefas-minhas-tarefas`, `tarefas-cronometro`, `conceito-dia-e-cronometro` |
| 12 | `celular-usar-e-instalar` | No celular: usar e instalar como app | → módulo No celular (1.2.2) | Todos | | | | |

### 1.2 Módulos

> Além dos módulos pedidos, a planta tem dois: **"Seu dia no Tramo"**, com o que vale para todos em qualquer tela (Dashboard, perfil, modo escuro, dia de trabalho, horas a conferir, rascunho, "Sem conexão"), e **"No celular"**. Sem esses dois, essas coisas ficariam espalhadas pelos outros módulos.

#### 1.2.1 Seu dia no Tramo

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `dia-dashboard` | Dashboard: Meu Painel e Visão da Equipe | O que cada cartão mostra, a janela dos indicadores e a diferença entre as duas abas. | Todos; aba Visão da Equipe G+ | `/` · `pages/Dashboard.tsx:758` (abas 762-774) | 01 Meu Painel (D, C) · 02 Visão da Equipe, destaque nas abas (D) | Sim | `dia-horas-a-conferir`, `dia-aniversarios`, `equipe-desempenho` |
| `perfil-meu-perfil` | Seu perfil: foto, telefone, aniversário e senha | Trocar a foto (com recorte), o telefone, a data de nascimento ("o escritório vê só o dia") e a senha. | Todos | `/profile` · `pages/Profile.tsx:194`, `ui/ImageCropperModal.tsx` | 01 Meu Perfil, destaque em **Sua Foto** (D) · 02 recorte da foto (D) | Sim | `dia-modo-escuro`, `equipe-contato`, `dia-aniversarios` |
| `dia-modo-escuro` | Modo claro, escuro ou igual ao sistema | Onde escolher o modo de cor e o que fica sempre claro (portal e impressão). | Todos | menu da sua foto · `layout/Header.tsx:174-183`, `utils/appearance.ts:12-18` | 01 menu da foto com as três opções (D, C) | Sim | `perfil-meu-perfil` |
| `dia-iniciar-encerrar` | Iniciar, pausar e encerrar o dia | **Iniciar Dia**, "Opções do dia" (pausar a tarefa, pausar o dia, encerrar), retomar e o "Bom dia" da primeira entrada. | Todos | cabeçalho · `layout/WorkShiftWidget.tsx:29-42`, `DayGuardModals.tsx`, `hooks/useDayGuard.ts` | 01 **Iniciar Dia** (D) · 02 Opções do dia aberto (D) · 03 Dia em pausa (C) | Sim | `conceito-dia-e-cronometro`, `dia-tarefa-pausada`, `dia-cronometro-esquecido` |
| `dia-tarefa-pausada` | A tarefa pausada no cabeçalho | Por que a tarefa aparece no topo com **Continuar**, o "E o status da tarefa?" ao pausar e o "Voltar para a tarefa?" ao retomar o dia. | Todos | `layout/HeaderPausedTaskChip.tsx`, `projects/PauseStatusChoice.tsx`, `layout/ResumeTaskQuestion.tsx` | 01 tarefa pausada no topo, destaque em **Continuar** (D) · 02 escolha do status (D) | Sim | `dia-iniciar-encerrar`, `tarefas-cronometro` |
| `dia-cronometro-esquecido` | Cronômetro esquecido: "Que horas você parou?" | Quando o Tramo pergunta, a sugestão de horário, **Salvar e parar**, **Apagar tempo**, **Decidir depois** e o "Seu dia ficou aberto". | Todos | `layout/DayGuardModals.tsx`, `hooks/useDayGuard.ts:21,160` | 01 janela "Cronômetro esquecido" (D, C) | Sim | `dia-horas-a-conferir`, `tarefas-lancar-horas` |
| `dia-horas-a-conferir` | Horas a conferir | O que entra na lista (os seis critérios), **Corrigir**, **Avisar**, **Está certo**; os seus no Meu Painel e os da equipe na Visão da Equipe e no desempenho. | Todos (os seus); G+ (toda a equipe) | `hours/HoursReviewCard.tsx`, `HoursReviewPanel.tsx`, `config/hoursReview.ts` | 01 cartão no Meu Painel (D) · 02 lista com os motivos (D, C) · 03 **Corrigir** abrindo o lançamento (D) | Sim | `tarefas-lancar-horas`, `dia-cronometro-esquecido`, `equipe-desempenho` |
| `dia-aniversarios` | Aniversários e "Equipe agora" no Dashboard | Quem aparece no cartão de aniversários (equipe para todos; clientes e integrantes para a gestão) e o que é "Equipe agora". | Todos; partes G+ | `dashboard/BirthdaysCard.tsx`, `TeamPresenceCard.tsx` | 01 cartão Aniversários (D) | Sim | `equipe-contato`, `perfil-meu-perfil` |
| `dia-notificacoes` | Notificações (o sino) | Abrir, marcar como lidas e limpar. **[CONFIRMAR COM PEDRO]** quais eventos notificam: quem decide é o banco. | Todos | `layout/NotificationBell.tsx` | 01 sino aberto (D) | Sim | `faq-o-que-notifica` |
| `dia-rascunhos` | Texto que não foi salvo: "Recuperamos…" | Rascunho no aparelho (atas, tarefa, diário, cadastro de cliente), **Usar**/**Descartar**, 7 dias, e salvar sem conexão. | Todos | `ui/DraftRecoveredBanner.tsx`, `hooks/useDraft.ts`, `utils/drafts.ts:1-12`, `services/readFailure.ts:36` | 01 faixa "Recuperamos…" numa ata (D) | Sim | `projetos-atas`, `dia-sem-conexao` |
| `dia-sem-conexao` | O aviso "Sem conexão com o servidor" | Por que aparece, **Tentar de novo** (e sozinho a cada 15 s), **Sair e entrar com outra conta**, e por que você continua conectado. | Todos | `ui/ConnectionLostScreen.tsx`, `App.tsx:265-267`, `contexts/AuthContext.tsx` | 01 a tela do aviso (D, C) | Sim | `dia-rascunhos`, `faq-funciona-sem-internet` |

#### 1.2.2 No celular

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `celular-usar-e-instalar` | Usar o Tramo no celular e instalar como app | A barra de baixo (**Início**, **Tarefas**, **Calendário**, **Projetos**, **Mais**) e como pôr o Tramo na tela do celular, no Android e no iPhone. | Todos (Projetos e Mais conforme o papel) | `layout/MobileNav.tsx:35-49`, `public/manifest.webmanifest`, `index.html:6-19` | 01 barra de baixo, destaque em **Mais** (C) · 02 Mais aberto (C) · 03 e 04 "Adicionar à Tela de Início" (foto do aparelho, feita à mão, ver 4.8) | Sim | `celular-o-que-da-para-fazer`, `faq-funciona-sem-internet` |
| `celular-o-que-da-para-fazer` | O que fazer no celular e o que é melhor no computador | O celular é para consultar e fazer o do dia; o aviso discreto em Financeiro, modelos e Central de Tarefas, e o ✕. | Todos | `layout/Layout.tsx:18-40`, `ui/DesktopNotice.tsx` | 01 aviso discreto no Financeiro (C) | Sim | `celular-usar-e-instalar` |
| `celular-calendario` | O Calendário no celular | Dia, 3 dias, Mês e Agenda; tocar num horário cria a tarefa; "Nova tarefa neste dia" no Mês; nada arrasta. | Todos | `pages/GlobalCalendar.tsx:553-555`, `calendar/DayTasksSheet.tsx:101` | 01 vista Dia (C) · 02 Mês com a gaveta do dia (C) | Sim | `calendario-visoes`, `calendario-criar-tarefa` |
| `celular-tarefas` | Tarefas e cronômetro no celular | Minhas Tarefas uma coluna por vez, a janela da tarefa e o cronômetro no topo. | Todos | `pages/UserKanban.tsx:591`, `layout/HeaderTimer.tsx` | 01 Minhas Tarefas (C) · 02 cabeçalho com o cronômetro (C) | Sim | `tarefas-minhas-tarefas`, `tarefas-cronometro` |

#### 1.2.3 Projetos

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `projetos-lista` | A lista de projetos | Os grupos (por Template, **Propostas**, **Acompanhamento**, **Sem Template**), ordenar, organizar, buscar e os arquivados. Coordenador e Colaborador na equipe veem só os seus, para leitura ("Meus Projetos"). | G+; EqP leitura · grupo Propostas: Premium | `/projects` · `pages/Projects.tsx:854`, `:97-101`, `:961` | 01 lista com os grupos (D) · 02 a mesma (C) | Sim | `projetos-criar`, `conceito-ciclo-do-projeto`, `projetos-perdida-arquivar-excluir` |
| `projetos-criar` | Criar um projeto | **Novo Projeto**: nome, cliente (ou **Novo cliente** ali mesmo), **Data de início**, **Categoria de Receita**, Template. O projeto nasce "Em Andamento" e abre em seguida. | G+ | `modals/NewProjectModal.tsx:173`, `:541-546` | 01 botão **Novo Projeto** (D) · 02 janela preenchida (D, C) | Sim | `comece-categoria-e-template`, `projetos-equipe`, `conceito-ciclo-do-projeto` |
| `projetos-pagina` | A página do projeto | As abas **Processos** (Lista, Quadro, Cronograma, Histórico, Horas), **Documentos**, **Obra** e **Arquivos**, e o que cada papel vê. | Todos (Histórico e Horas: G+) | `/projects/:id` · `projects/ProjectDetailsView.tsx:600`, `:715-727` | 01 cabeçalho e abas (D) · 02 abas com ícone (C) | Sim | `projetos-lista`, `tarefas-janela`, `obra-etapas`, `arquivos-projeto` |
| `projetos-quadro-e-lista` | Fases e tarefas: Lista e Quadro | Criar fases, arrastar tarefas, a fase **Geral** e o título das colunas. | G+ e EqP editam; os outros leem | `projects/ProjectProcessBoard.tsx`, `ProjectTaskList.tsx`, `pages/ProjectBoard.tsx:85` | 01 Quadro com uma fase destacada (D) · 02 Lista (D) | Sim | `conceito-geral-e-progresso`, `tarefas-criar` |
| `projetos-documentos` | Documentos: ficha técnica e local da obra | O que fica na aba Documentos e quem altera. | Todos leem; editar: G+ **[CONFIRMAR COM PEDRO]**: o CLAUDE.md diz que o Coordenador edita as informações do projeto, mas o código só deixa G+ (`ProjectDetailsView.tsx:228`) | `ProjectDetailsView.tsx:886`, `:1048` | 01 aba Documentos (D) | Sim | `projetos-editar`, `briefings-criar`, `projetos-atas` |
| `projetos-editar` | Editar as informações do projeto | **Editar Projeto**: o que muda e o que não muda (status e progresso são do Tramo, não se digitam). | G+ (ver a pergunta 6) | `ProjectDetailsView.tsx:228`, `:935` | 01 **Editar** no cabeçalho (D) | Sim | `conceito-ciclo-do-projeto`, `projetos-documentos` |
| `projetos-equipe` | Equipe do projeto (**Add Equipe**) | Quem entra, o que a equipe passa a poder (tarefas, fases, cronograma, atas, Obra) e por que Sócio Titular/Sócio-administrador/Gerente não precisam entrar. | G+ incluem; vale para Coordenador e Colaborador | `projects/ProjectTeamModal.tsx:95-121`, `hooks/useProjectAccess.ts:16-40` | 01 janela "Equipe do Projeto" (D) | Sim | `conceito-equipe-do-projeto`, `tarefas-quem-pode` |
| `projetos-recolher-reabrir` | Recolher para acompanhamento e reabrir | **Recolher para acompanhamento** (conclui as tarefas abertas fora da Geral), **Reabrir projeto** e **Devolver ao status anterior**/**Manter concluídas**. | G+ | `services/projectLifecycleService.ts`, `ProjectDetailsView.tsx:60-92` | 01 botão **Recolher** (D) · 02 janela de reabrir com as duas opções (D) | Sim | `conceito-ciclo-do-projeto` |
| `projetos-perdida-arquivar-excluir` | Proposta perdida, arquivar e excluir | ⋮ do projeto: **Marcar como Perdida**/**Restaurar Proposta**, **Arquivar**/**Desarquivar**, **Excluir** (digitar EXCLUIR) e **Excluir Permanentemente**. | G+ | `pages/Projects.tsx:812-833` | 01 menu ⋮ aberto (D) | Sim | `projetos-lista`, `propostas-perdida` |
| `projetos-template-depois` | Adicionar um Template a um projeto sem Template | Quando aparece **Adicionar Template** e o que ele copia. | G+ | `pages/ProjectDetails.tsx:202` | 01 botão **Adicionar Template** (D) | Sim | `templates-processo`, `conceito-template` |
| `projetos-historico` | Aba Histórico | O registro do que mudou no projeto e nas tarefas. | G+ | `projects/ProjectActivityFeed.tsx`, `ProjectDetailsView.tsx:721` | 01 Histórico (D) | Sim | `projetos-horas` |
| `projetos-horas` | Aba Horas: tempo e custo do projeto | Horas por pessoa e por tarefa, Original × Revisões, custo estimado e margem esperada do projeto. | G+ · Pro | `projects/ProjectTimeDashboard.tsx:29-31`, `:413-436`, `:680-704` | 01 aba Horas (D) · 02 dica do custo (D) | Sim | `conceito-revisoes`, `financeiro-margem`, `equipe-desempenho` |
| `projetos-financeiro` | O botão Financeiro do projeto | O que ele mostra e por que só o Sócio Titular e o Sócio-administrador o veem. | A+ | `pages/ProjectDetails.tsx:200`, `modals/ProjectFinanceModal.tsx:309` | 01 janela Financeiro do projeto (D) | Depois | `financeiro-receitas`, `conceito-categorias` |
| `projetos-atas` | Atas de reunião | **Nova Ata**, editar, **Salvar sem fechar** ("Salvo às…"), o rascunho e quem altera (quem criou ou G+). | Todos leem; G+ e EqP criam | `projects/ProjectMeetingMinutes.tsx:494`, `MeetingReadModal.tsx` | 01 ata aberta, destaque em **Salvar sem fechar** (D) · 02 a mesma (C) | Sim | `dia-rascunhos`, `projetos-documentos` |
| `projetos-referencias-eletros` | Referências e Eletrodomésticos e Mobiliário | Guardar referências e a lista de eletros/mobiliário; o cliente do portal também adiciona os dele (com foto). | Todos; altera quem criou ou G+; Conv (cliente) os seus | `projects/references/*`, `items/ProjectItemsCard.tsx` | 01 lista de eletros (D) | Sim | `portal-o-que-o-convidado-ve` |

#### 1.2.4 Tarefas e Minhas Tarefas

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `tarefas-janela` | A janela da tarefa, parte por parte | Título, status, responsável, colaboradores, datas, estimativa, checklist, comentários, aba **Tempo** e **Salvar Alterações**. | Todos (o que cada um muda: `tarefas-quem-pode`) | `modals/TaskDetailsModal.tsx` | 01 janela com as partes numeradas (D) · 02 a mesma (C) | Sim | `tarefas-quem-pode`, `tarefas-status`, `tarefas-cronometro` |
| `tarefas-criar` | Criar uma tarefa: de projeto, avulsa ou do escritório | Onde se cria cada uma e o seletor **Projeto**/**Escritório**; **VINCULAR TAREFA EXISTENTE**. | Todos; do escritório: G+ | `TaskDetailsModal.tsx:1022`, `:2822-2845` | 01 seletor Projeto/Escritório (D) | Sim | `conceito-tipos-de-tarefa`, `calendario-criar-tarefa` |
| `tarefas-minhas-tarefas` | Minhas Tarefas: as seis colunas | **A Fazer**, **Em Andamento**, **Em Revisão**, **Travado**, **Concluído**, **Standby**: arrastar entre elas e o que cada uma significa. | Todos | `/my-tasks` · `pages/UserKanban.tsx:584-599` | 01 as seis colunas (D) · 02 uma coluna por vez (C) | Sim | `tarefas-status`, `celular-tarefas` |
| `tarefas-status` | Status da tarefa | O que é cada status, Travado com motivo, Standby (e por que agendar no Calendário tira do Standby). | Todos | `utils/timerStatusRules.ts`, `TaskDetailsModal.tsx:1299-1312`, `:2009` | 01 seletor de status (D) | Sim | `tarefas-minhas-tarefas`, `calendario-agendar` |
| `tarefas-cronometro` | Cronômetro da tarefa | Ligar, pausar e parar; uma tarefa por vez; a confirmação ao parar um cronômetro longo (**Está certo**, **Ajustar**). | Todos | `layout/HeaderTimer.tsx`, `TaskDetailsModal.tsx`, `layout/TimerNotice.tsx` | 01 play na tarefa (D) · 02 cronômetro no topo (D) | Sim | `conceito-dia-e-cronometro`, `dia-cronometro-esquecido` |
| `tarefas-lancar-horas` | Lançar e corrigir horas à mão | Lançamento manual, editar um lançamento (o seu; a gestão edita de qualquer um) e a Revisão. | Todos (os seus); G+ (de qualquer um) | `TaskDetailsModal.tsx` (aba Tempo, `:377-380`) | 01 aba Tempo com o formulário (D) | Sim | `dia-horas-a-conferir`, `conceito-revisoes` |
| `tarefas-checklist-colaboradores` | Checklist, comentários e colaboradores | Marcar itens, comentar e pôr mais pessoas na tarefa (colaborador lança hora manual própria). | Todos | `TaskDetailsModal.tsx` | 01 checklist e comentários (D) | Sim | `tarefas-janela` |
| `tarefas-repetir` | Tarefas que se repetem | **Repetir** (Diária, Semanal, Mensal), só em tarefa sem projeto; o que acontece ao excluir a primeira. | Todos (nas que podem editar) | `TaskDetailsModal.tsx:3642`, `services/taskRecurrenceService.ts` | 01 **Repetir Tarefa** aberto (D) | Sim | `conceito-tipos-de-tarefa` |
| `tarefas-quem-pode` | Quem pode o quê nas tarefas | Tabela por papel: criar, editar, trocar responsável e datas, estimativa (só G+), apagar. | Todos | `utils/projectAccess.ts:23-55`, `hooks/useProjectAccess.ts` | (sem print; tabela) | Sim | `conceito-papeis`, `conceito-equipe-do-projeto` |

#### 1.2.5 Central de Tarefas

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `central-distribuir` | Distribuir as tarefas da equipe | A tela "Distribuição de Tarefas": uma área por pessoa, agrupadas por cargo, e arrastar do **Backlog** (tarefas sem responsável) para a pessoa. | G+ | `/projects/tasks` · `pages/TaskCenter.tsx:747`, `:431-446` | 01 tela com uma tarefa sendo arrastada do Backlog (D) · 02 uma pessoa por vez e o Backlog na gaveta (C) | Sim | `tarefas-janela`, `calendario-agendar` |
| `central-filtros` | Filtros, ordem e arquivar concluídas | Busca, prioridade, status, **Cargo**/**Carga**/**Alfabética**, **Expandir tudo** e **Arquivar concluídas**. | G+ | `TaskCenter.tsx` | 01 barra de filtros (D) | Sim | `central-distribuir` |

> ~~Divergência para a pergunta 9: os grupos da Central usam nomes fixos~~ → **resolvida no Item 291 (27/10/2026):** os grupos usam os nomes de papéis do escritório.

#### 1.2.6 Calendário

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `calendario-visoes` | As visões do Calendário | **Mês**, **Semana**, **Dia**, **Agenda** (e **3 dias** no celular); **Hoje**, **Anterior**, **Próximo**. | Todos | `/calendar` · `pages/GlobalCalendar.tsx:2054` | 01 Semana (D) | Sim | `celular-calendario` |
| `calendario-criar-tarefa` | Criar uma tarefa num horário | Clicar (ou tocar) num horário vazio. | Todos | `GlobalCalendar.tsx:801` | 01 horário clicado abrindo a tarefa (D) | Sim | `tarefas-criar` |
| `calendario-agendar` | Agendar: a barra "A agendar" | Arrastar uma tarefa para o calendário, a tarefa maior que o expediente (**Manter neste dia**/**Continuar nos próximos dias úteis**) e a saída do Standby. | G+ | `GlobalCalendar.tsx:795` | 01 barra A agendar (D) · 02 pergunta dos dias úteis (D) | Sim | `tarefas-status`, `central-distribuir` |
| `calendario-mover` | Mover e esticar tarefas: quem pode | A gestão move tudo; o Coordenador, as tarefas em que é responsável; o Colaborador, só a avulsa que ele criou. | Todos | `GlobalCalendar.tsx:809-814` | (sem print) | Sim | `tarefas-quem-pode` |
| `calendario-equipe-e-cores` | Ver a agenda da equipe e a cor de cada pessoa | O seletor de pessoas (a gestão vê todos) e a cor por pessoa, que vale para o escritório inteiro. **[CONFIRMAR COM PEDRO]** quem pode mudar a cor. | G+ (ver todos) | `GlobalCalendar.tsx:610-618`, `:818`, `services/officeMemberColorsService.ts` | 01 seletor de pessoas com as cores (D) | Sim | `calendario-visoes` |
| `calendario-expediente` | O horário do escritório | O seletor do horário (fica no Calendário, não em Configurações) e para que ele serve (agendamento, sugestão do "Que horas você parou?"). **[CONFIRMAR COM PEDRO]** quem pode mudar. | G+ **[CONFIRMAR]** | `GlobalCalendar.tsx:2061-2066` | 01 seletor do horário (D) | Sim | `dia-cronometro-esquecido` |

#### 1.2.7 Cronogramas

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `cronograma-projeto` | Cronograma do projeto (Gantt) | Ler e ajustar as datas das fases e tarefas; **Modo Leitura**/**Edição Liberada**. | Todos leem; G+ e EqP editam | `/projects/:id/gantt` · `pages/ProjectGantt.tsx:388`, `:400` | 01 Gantt com **Edição Liberada** (D) | Sim | `projetos-quadro-e-lista`, `cronograma-geral` |
| `cronograma-geral` | Cronograma Geral de todos os projetos | O "Cronograma de Portfólio": **Hoje**, **Dia**/**Semana**/**Mês**, duplo clique para detalhes. | G+ · Pro | `/timeline` · `pages/GlobalGantt.tsx:424` | 01 Cronograma Geral (D) | Sim | `cronograma-projeto`, `planos-cadeado` |

#### 1.2.8 Briefings

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `briefings-o-que-e` | O briefing do Tramo | Os setores (Geral, Serviço, Social, Privativo, Fachada, Identidade, Questionário), as sub-abas e os itens personalizados. | Todos | `components/briefing/*`, `utils/briefingCatalog.ts` | 01 briefing aberto num setor (D) | Sim | `briefings-preencher`, `briefings-modelos` |
| `briefings-criar` | Criar um briefing | Pelo projeto (**Criar briefing**, na aba Documentos) ou pela lista **Briefings**, escolhendo o modelo. | G+; Coordenador na equipe (pelo projeto) | `ProjectDetailsView.tsx:247`, `:1084-1100`, `pages/Briefings.tsx:650` | 01 **Criar briefing** no projeto (D) | Sim | `briefings-modelos`, `projetos-documentos` |
| `briefings-preencher` | Preencher e salvar o briefing | Salvamento automático, **Salvar e Fechar** (rascunho) e **Salvar final** (finaliza). | G+; Coordenador; o Colaborador volta para a leitura | `/briefings/:id/edit` · `pages/settings/BriefingForm.tsx:1523`, `BriefingEditRoute.tsx:15` | 01 formulário, destaque nos dois botões (D) | Sim | `briefings-ler-imprimir` |
| `briefings-ler-imprimir` | Ler, imprimir e salvar em PDF | A leitura por setor, **Editar** e **Salvar PDF** (impressão em folhas A4 com a marca do escritório no Premium). | Todos | `/briefings/:id`, `/print/briefing` · `pages/BriefingView.tsx:336`, `BriefingPrintView.tsx` | 01 leitura (D) · 02 página da impressão (D) | Sim | `config-logo` |
| `briefings-modelos` | Modelos de briefing | **Usar Modelo**, **Personalizar** (a cópia só nasce ao salvar), **Novo Modelo**, ocultar e restaurar os do sistema. | G+ · Novo e Personalizar: Pro | `pages/Briefings.tsx:95`, `:678`, `:744` | 01 Modelos Disponíveis (D) | Sim | `briefings-perguntas-aprendidas` |
| `briefings-perguntas-aprendidas` | Perguntas aprendidas | As perguntas do questionário que o modelo "aprende", fixar e apagar. | G+ | `pages/Briefings.tsx` | 01 "Perguntas aprendidas deste modelo" (D) | Sim | `briefings-modelos` |

#### 1.2.9 Clientes e fornecedores

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `clientes-cadastrar` | Cadastrar e editar um cliente | **Novo Cliente**, os campos, o rascunho do cadastro e o "Cliente já cadastrado" (**Usar o cliente existente**/**Criar novo mesmo assim**). | G+ | `/clients/new` · `components/clients/*`, `ClientsList.tsx:106` | 01 **Novo Cliente** (D) · 02 cadastro (D, C) | Sim | `clientes-abas`, `projetos-criar` |
| `clientes-abas` | Ativos, Leads e Antigos | Como o Tramo classifica cada cliente pelos projetos (não se escolhe à mão). | G+ | `pages/Clients.tsx:591` | 01 abas (D) | Sim | `conceito-ciclo-do-projeto` |
| `clientes-ficha` | A ficha do cliente | Dados, projetos do cliente e contatos. | G+ | `/clients/:id` · `ClientDetails.tsx:139` | 01 ficha (D) | Sim | `clientes-cadastrar` |
| `clientes-arquivar` | Arquivar um cliente | **Ver Arquivados** e o que muda. | G+ | `ClientsList.tsx` | 01 **Ver Arquivados** (D) | Sim | `clientes-abas` |
| `clientes-copiar-contatos` | Copiar contatos | Copiar os contatos da lista para colar no celular ou numa planilha. | G+ | `ClientsList.tsx` | 01 **Copiar contatos** (D) | Sim | `equipe-contato` |
| `fornecedores` | Fornecedores | Cadastrar fornecedores e ligá-los a categorias de despesa. | G+ · Pro | `SuppliersList.tsx:45`, `Clients.tsx:565` | 01 aba Fornecedores (D) | Sim | `financeiro-categorias` |

> O "link de cadastro para o cliente preencher" (Item 282) está adiado: **não documentar**.

#### 1.2.10 Equipe

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `equipe-adicionar` | Trazer uma pessoa para a equipe | **Adicionar {papel}**, o "⏳ Convite pendente" e o cadastro da pessoa com o mesmo e-mail. **[CONFIRMAR COM PEDRO]**: o front não envia e-mail, embora diga "Convite enviado para…". | G+ (com a hierarquia de papéis) · limite de usuários por plano | `/team` · `pages/TeamManagement.tsx:396`, `:340-346`, `services/teamService.ts:271-323` | 01 **Adicionar** (D) · 02 convite pendente na lista (D) | Sim | `conceito-papeis`, `planos-limites` |
| `equipe-nomes-dos-papeis` | Renomear os papéis do escritório | Trocar "Coordenador" por "Arquiteto Sênior", por exemplo, e onde o nome novo aparece. | A+ | `TeamManagement.tsx`, `utils/roleLabels.ts` | 01 "Nomes dos papéis" (D) | Sim | `conceito-papeis` |
| `equipe-capacidade` | Capacidade, dias de trabalho e valor/hora | "Definir Carga de Trabalho": capacidade semanal, dias de trabalho e valor/hora. | G+ · valor/hora: Pro | `TeamManagement.tsx:728` | 01 janela de carga (D) | Sim | `equipe-desempenho`, `dia-horas-a-conferir` |
| `equipe-contato` | Telefone e data de nascimento | Quem edita (a própria pessoa e A+; o Gerente só lê) e onde aparecem (Aniversários, Avisar). | Todos (o seu); A+ (de todos) | `TeamManagement.tsx:256-257`, `pages/Profile.tsx` | 01 seção Contato (D) | Sim | `perfil-meu-perfil`, `dia-aniversarios` |
| `equipe-desempenho` | Desempenho e horas de uma pessoa | **Ver Desempenho e Horas**: Atividades, Resumo, Histórico de Ponto, **Adicionar ponto**, Aproveitamento e "Horas a conferir". | G+; a própria pessoa (pelo perfil) · Resumo: Pro | `modals/MemberPerformanceView.tsx:253-262`, `:388-462` | 01 gaveta do desempenho (D) · 02 a mesma (C) | Sim | `conceito-dia-e-cronometro`, `dia-horas-a-conferir` |
| `equipe-aviso-ao-sair` | Aviso ao sair | O que a pessoa vê ao sair com o cronômetro ligado (**Pausar tarefa**, **Pausar o dia**, **Encerrar o dia**) e o intervalo entre avisos que a gestão define. | G+ definem; vale para todos | `TeamManagement.tsx:271`, `:827`, `layout/DayGuardModals.tsx:183-195` | 01 janela "Antes de sair" (D) | Sim | `dia-iniciar-encerrar` |
| `equipe-arquivar` | Arquivar e reativar uma pessoa | **Arquivar Colaborador**, o que acontece com as tarefas e as horas, e o limite ao reativar. | G+ (hierarquia) | `TeamManagement.tsx` | 01 **Arquivar** (D) | Sim | `planos-limites` |
| `equipe-transferir-titularidade` | Transferir a titularidade do escritório | Passar o papel de Sócio Titular para outra pessoa (só existe um). | S | `TeamManagement.tsx` | 01 **Transferir titularidade** (D) | Sim | `conceito-papeis`, `config-assinatura` |
| `equipe-chave-do-titular` | Os Sócios: o cartão Sócios e o que um Sócio faz | O cartão **Sócios**, **Adicionar sócio**, a escolha **Sócio / Administrador** na engrenagem (só o Titular), o aviso da DRE "a partir de hoje", o que o Sócio faz a mais. **Reescrito em 13/12/2026** (o mesmo endereço da antiga "chave do Titular"). | S decide; owner, admin | `TeamManagement.tsx`, `roleLabels.ts`, `RoleChangeSection.tsx` | 01 cartão Sócios (Titular) · 02 engrenagem Sócio / Administrador (Titular) — **o Pedro tira** | Sim | `conceito-papeis`, `equipe-adicionar`, `financeiro-categorias` |
| `equipe-corrigir-proprio-ponto` | Pode corrigir o próprio ponto | O interruptor da engrenagem (Bloco 55), o que a pessoa vê em Meu Desempenho, "em qualquer dia, inclusive hoje", e o registro das correções. **Novo em 13/12/2026.** | quem configura a pessoa | `TeamManagement.tsx`, `MemberPerformanceView.tsx` | 01 interruptor na engrenagem (D) | Sim | `comece-dia-a-dia`, `equipe-desempenho` |

#### 1.2.11 Escritório (setores)

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `escritorio-setores` | Setores do escritório | Para que servem (o trabalho que não é de projeto) e as abas de setores. | G+ (o Colaborador só lê, no quadro) · Pro | `/escritorio` · `pages/Escritorio.tsx:222`, `:305-306` | 01 abas dos setores (D) | Sim | `conceito-tipos-de-tarefa`, `escritorio-quadro` |
| `escritorio-quadro` | O quadro do setor | **Nova Coluna**, **Nova Tarefa**, **Renomear**, mover colunas; uma coluna por vez no celular. | G+ · Pro | `pages/SectorBoard.tsx:81`, `:445` | 01 quadro (D) · 02 coluna e menu ⋯ (C) | Sim | `escritorio-setores` |
| `escritorio-editar-excluir` | Editar, ordenar e excluir setores | Nome e cor, **Ordenar setores** e **Excluir setor** (**Manter as tarefas** ou **Excluir tudo**, digitando EXCLUIR). | G+ · Pro | `Escritorio.tsx` | 01 janela de excluir (D) | Sim | `escritorio-setores` |

#### 1.2.12 Financeiro e relatórios

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `financeiro-comecar` | Configuração inicial do Financeiro | Saldo inicial e data de início ("Configuração Inicial"). | A+ | `/financeiro` · `pages/financeiro/DashboardFinanceiro.tsx:405` | 01 Configuração Inicial (D) | Sim | `financeiro-painel` |
| `financeiro-painel` | O painel do Financeiro | Saldo Atual, A Receber/A Pagar do mês, Top Despesas, margem esperada. | A+ · margem: Pro | `DashboardFinanceiro.tsx:772-788` | 01 painel (D) · 02 aviso no celular (C) | Sim | `financeiro-relatorios`, `financeiro-margem` |
| `financeiro-receitas` | Lançar receitas | A linha rápida da tabela, projeto e cliente, recebido/a receber; a subcategoria com o nome do projeto. | A+ | `/financeiro/receitas` · `Receitas.tsx:323-331`, `:564` | 01 linha de lançamento (D) | Sim | `conceito-categorias`, `financeiro-pago-recebido` |
| `financeiro-despesas` | Lançar despesas | Categoria, Despesa, Item, fornecedor; pago/a pagar. | A+ | `/financeiro/despesas` · `Despesas.tsx` | 01 linha de lançamento (D) | Sim | `financeiro-categorias`, `fornecedores` |
| `financeiro-pago-recebido` | Marcar como pago ou recebido | A data do pagamento (a do lançamento, nunca depois de hoje; programado: "hoje ou na data prevista"). | A+ | `services/lancamentoService.ts`, CLAUDE.md §12 (272.30) | 01 pergunta "hoje ou na data prevista" (D) | Sim | `financeiro-editar-lancamento` |
| `financeiro-editar-lancamento` | O que dá para mudar num lançamento salvo | Valor, datas, pago/recebido, observação, anexos (e o nome nas receitas); a classificação não se edita: excluir e lançar de novo, ou renomear em Categorias. | A+ | `lancamentoService.ts` (`editableLancamentoFields`) | 01 edição com os campos travados (D) | Sim | `financeiro-categorias` |
| `financeiro-anexos` | Anexos dos lançamentos | PDF, PNG ou JPG até 5 MB; abrir e excluir. | A+ | `services/anexoService.ts` | 01 **Anexos** (D) | Sim | `financeiro-editar-lancamento` |
| `financeiro-orcamento-metas` | Orçamento, recorrências e metas | Lançamentos programados e recorrentes (12 meses à frente), Meta Geral e metas por categoria. | A+ · Pro | `/financeiro/orcamento` · `Orcamentos.tsx:424` | 01 Orçamentos e Metas (D) | Sim | `financeiro-pago-recebido` |
| `financeiro-categorias` | Categorias financeiras | Os três níveis, "Grupo na DRE" e "Vinculada a fornecedor" (Pro), renomear (o nome novo vai para os lançamentos) e criar pelo lançamento (com confirmação de nome parecido). | A+ · partes Pro | `/financeiro/categorias` · `Categorias.tsx:543` | 01 árvore de categorias (D) | Sim | `conceito-categorias`, `financeiro-dre` |
| `financeiro-relatorios` | Relatórios | **Fluxo de Caixa** e **A Receber & A Pagar** em todos; os outros (Receita por Projeto, por Fornecedor…) no Pro. | A+ · partes Pro | `/financeiro/relatorios` · `Relatorios.tsx:41-80` | 01 lista de relatórios (D) | Sim | `financeiro-dre` |
| `financeiro-dre` | DRE | Como a DRE agrupa as categorias e como ajustar o grupo. | A+ · Pro | `Relatorios.tsx:41-55` | 01 DRE (D) | Sim | `financeiro-categorias` |
| `financeiro-margem` | Margem de lucro esperada | Geral, por Template ou por Categoria; o valor guardado em cada projeto. | A+ · Pro | `DashboardFinanceiro.tsx:772-788` | 01 margem (D) | Sim | `projetos-horas` |

> Não existe mais o relatório "horas × custo por profissional" do manual. **Não documentar.**

#### 1.2.13 Pipeline e propostas

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `pipeline-visao` | Pipeline: os projetos por fase | O quadro com todos os projetos, **Organizar**, **Ordenar** e "Acompanhamento no fim/junto do Template". | G+ | `/pipeline` · `pages/Pipeline.tsx:45`, `projects/ProjectPipeline.tsx` | 01 Pipeline (D) · 02 coluna do nome fixa (C) | Sim | `conceito-ciclo-do-projeto` |
| `propostas-rapida` | Proposta Rápida | O cartão "Nova Proposta Rápida" em Clientes: cliente, projeto, categoria, modelo de briefing e **Iniciar Proposta**. | G+ · Premium | `pages/Clients.tsx:386`, `:673` | 01 cartão Proposta Rápida (D) | Sim | `propostas-pagina` |
| `propostas-pagina` | A página da proposta | **Etapa da Negociação**, **Ficha do Cliente**, **Estruturação do Orçamento**. | G+ · Premium | `projects/ProposalDetailsView.tsx:395`, `utils/proposalAccess.ts:5-29` | 01 proposta aberta (D) | Sim | `propostas-fechar-contrato`, `templates-funil` |
| `propostas-pre-dimensionamento` | Pré-dimensionamento | O que ele calcula a partir do briefing. **[CONFIRMAR COM PEDRO]**: projeto com 2 ou mais briefings (Q-265.4). | G+ · Premium | `ProposalDetailsView.tsx:479` | 01 pré-dimensionamento (D) | Depois | `briefings-o-que-e` |
| `propostas-fechar-contrato` | Fechar Contrato e ativar o projeto | A janela que mostra o que vai acontecer, **Ativar Projeto**, o briefing oficial e a data de início. | G+ · Premium | `projects/proposal/*` | 01 janela do Fechar Contrato (D) | Sim | `conceito-ciclo-do-projeto`, `projetos-equipe` |
| `propostas-perdida` | Proposta perdida | **Marcar como Perdida** e **Restaurar Proposta**; onde ela aparece nas Métricas. | G+ | `pages/Projects.tsx:812-833` | 01 grupo Perdidas (D) | Sim | `metricas-como-conta` |

> **[CONFIRMAR COM PEDRO]**: o grupo "Propostas" do Pipeline não confere o plano (`ProjectPipeline.tsx` não usa `usePlan`); a lista de Projetos confere (`Projects.tsx:961`). Ver a pergunta 10.

#### 1.2.14 Métricas

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `metricas-visao` | Métricas comerciais | O período (**Este mês**, **Este ano**, **Tudo**) e os cartões. | G+ · Premium | `/metricas` · `pages/Metricas.tsx:358` | 01 Métricas (D) | Sim | `metricas-como-conta` |
| `metricas-como-conta` | Como cada número é contado | Projetos iniciados (pela data de início), propostas abertas, perdidas (pela data em que foi marcada) e convertidas, Em Andamento, Acompanhamento. | G+ · Premium | `Metricas.tsx`, CLAUDE.md §9 (`start_date`, `lost_at`) | (sem print) | Sim | `conceito-ciclo-do-projeto` |

#### 1.2.15 Processos e Templates

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `templates-processo` | Templates de processo | O que é um Template, os do sistema e os do escritório, e o que acontece com o projeto quando o Template muda (nada: é cópia). | G+ | `/projects/templates` · `pages/ProjectTemplates.tsx:309` | 01 **Processos Internos** (D) | Sim | `conceito-template`, `templates-editor` |
| `templates-editor` | Criar e editar um Template | **Novo Template**, fases, tarefas, checklists, estimativas; a fase de Template não pode se chamar "Geral". | G+ | `/projects/templates/:id` · `pages/TemplateEditor.tsx:589` | 01 editor (D) · 02 uma etapa por vez (C) | Sim | `templates-processo` |
| `templates-sistema` | Templates do sistema: duplicar, ocultar e ordenar | Os do sistema são só leitura: duplicar para mudar. | G+ | `ProjectTemplates.tsx` | 01 ações de um Template do sistema (D) | Sim | `templates-editor` |
| `templates-roteiros-obra` | Roteiros de obra | **Novo Roteiro** e as etapas padrão de obra. | G+ · Pro | `/construction-templates/:id` · `pages/ConstructionTemplateEditor.tsx:212` | 01 roteiro (D) | Sim | `obra-roteiro` |
| `templates-funil` | Funil de vendas | As etapas da negociação e **Salvar Funil**. | G+ · Premium | `ProjectTemplates.tsx:299` | 01 aba Funil (D) | Sim | `propostas-pagina` |

#### 1.2.16 Obra e diário

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `obra-etapas` | Etapas da obra | **Régua de Marcos**, **Nova etapa…** e o andamento de cada etapa. | Todos leem; G+ e EqP editam | aba Obra · `projects/ProjectConstructionTracker.tsx` | 01 régua de marcos (D) · 02 a mesma (C) | Sim | `obra-diario`, `obra-no-portal` |
| `obra-diario` | Diário de obra | "O que aconteceu na obra hoje?", **Anexar fotos**, vincular a uma etapa, rascunho. | G+ e EqP; Conv (cliente e construtor) em nome próprio · Pro | `ProjectConstructionTracker.tsx:392`, `:1024` | 01 nota com foto (D) | Sim | `dia-rascunhos`, `obra-no-portal` |
| `obra-roteiro` | Aplicar um roteiro de obra | Trazer as etapas de um roteiro para o projeto. | G+ e EqP · Pro | `ProjectConstructionTracker.tsx:814` | 01 escolha do roteiro (D) | Sim | `templates-roteiros-obra` |
| `obra-no-portal` | A obra no portal | O que o cliente e o construtor veem e o que mudam (só o status da etapa, e notas em nome próprio). | G+ · Premium | `pages/GuestProjectView.tsx:210-212` | 01 aba Obra no portal (D) | Sim | `portal-o-que-o-convidado-ve` |

#### 1.2.17 Arquivos

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `arquivos-projeto` | Arquivos do projeto | **Adicionar**, pastas, abrir, os tipos aceitos e o tamanho máximo (25 MB). | Todos leem; quem criou ou G+ alteram | aba Arquivos · `projects/files/ProjectFilesTab.tsx`, `utils/projectFileTypes.ts`, `utils/projectAccess.ts:78` | 01 aba Arquivos (D) · 02 a mesma (C) | Sim | `portal-o-que-o-convidado-ve` |

#### 1.2.18 Portal do cliente e do construtor

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `portal-o-que-e` | O portal do cliente e do construtor | Para que serve, o que cada um vê e o que depende do plano. | G+ · cliente: Pro; construtor: Premium | `pages/GuestProjectView.tsx:207-212`, `config/plans.ts` | 01 portal do cliente (D) | Sim | `portal-convidar`, `planos-limites` |
| `portal-convidar` | Convidar o cliente ou o construtor | **Convidar** → "Acessos Externos" → **Novo Convite** → Tipo de Acesso → **Link de Acesso Gerado** (vale 14 dias); limites por projeto; revogar. | G+ · Pro/Premium | `projects/ProjectGuestsModal.tsx:77` | 01 Novo Convite (D) · 02 link gerado (D) | Sim | `portal-aceitar-convite` |
| `portal-aceitar-convite` | Para o convidado: aceitar o convite e entrar | Abrir o link, criar a senha com o e-mail convidado, "Seus projetos". | Conv | `/invite/:token`, `/guest` · `pages/InviteLanding.tsx:56`, `GuestProjects.tsx:61` | 01 tela do convite (C) · 02 Seus projetos (C) | Sim | `portal-o-que-o-convidado-ve` |
| `portal-o-que-o-convidado-ve` | O que o convidado vê | As abas **Obra**, **Documentos** (só cliente), **Arquivos** e **Financeiro** (só cliente), conforme o plano do escritório. | Conv · por plano | `GuestProjectView.tsx:259`, `layout/GuestLayout.tsx` | 01 abas do portal (D, C) | Sim | `obra-no-portal`, `projetos-referencias-eletros` |

#### 1.2.19 Configurações

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `config-dados` | Dados do escritório | Nome Fantasia, CNPJ, Endereço e **Salvar Dados**; onde a logo e a cor entram. | A+ | `/settings` · `pages/Settings.tsx:251-311` | 01 Dados da Empresa (D) | Sim | `config-logo`, `config-tema` |
| `config-logo` | A logo do escritório: ajustar e enviar | **Alterar** → ajuste em retângulo (arrastar, zoom abaixo de 100%), prévia claro/escuro, **Usar recorte** ou **Usar sem cortar** (SVG), e **Salvar Dados**. | A+ · Premium | `ui/LogoCropperModal.tsx`, `ui/ImageCropperModal.tsx`, `Settings.tsx:293-306` (Item 286) | 01 janela de ajuste com a prévia (D) · 02 a mesma (C) | Sim | `config-dados`, `briefings-ler-imprimir` |
| `config-tema` | A cor do escritório | **Tema Padrão**, **Paleta Premium & Personalizada** e onde a cor aparece (sistema, portal, impressão). | A+ · Premium | `Settings.tsx:310-322`, `contexts/ThemeContext.tsx:64-67` | 01 paleta (D) | Sim | `config-logo`, `dia-modo-escuro` |
| `config-assinatura` | Assinatura | Plano atual, situação (permanente, teste, pagamento pendente, somente leitura), usuários e "Identificador do escritório". | S | `/settings?tab=subscription` · `Settings.tsx:50-96`, `:271` | 01 aba Assinatura (D) | Depois | `planos-teste-carencia`, `planos-comparar` |

#### 1.2.20 Planos

| id | Título | Resumo | Papéis · plano | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|---|
| `planos-comparar` | Os planos: Basic, Pro e Premium | O que entra em cada um (da página "Planos do Tramo"). **[CONFIRMAR COM PEDRO]** preços e como assinar. | Todos (a página: G+) | `/planos` · `pages/Plans.tsx:25`, `config/plans.ts` | 01 Planos do Tramo (D) | Depois | `planos-cadeado`, `conceito-planos` |
| `planos-cadeado` | O cadeado "Disponível no plano…" | O que o cadeado quer dizer, quem o vê (Sócio Titular, Sócio-administrador e Gerente) e **Conhecer os planos**. | G+ | `plans/UpgradeNotice.tsx:12-13` | 01 cadeado numa página (D) · 02 cadeado no menu (D) | Sim | `planos-comparar` |
| `planos-teste-carencia` | Teste grátis, pagamento pendente e somente leitura | O aviso no topo, os 30 dias de teste, os 7 dias de carência e o que é "somente leitura" (nada é apagado). | Todos (avisos conforme o papel) | `plans/LicenseNotice.tsx:22-43` | 01 aviso de teste grátis (D) | Depois | `config-assinatura`, `faq-mudar-de-plano` |
| `planos-limites` | Limites de usuários e de convidados | Usuários por plano (e o "Usuários: N de M" em Equipe), convidados por projeto; no limite só se bloqueia convidar e reativar. | G+ | `TeamManagement.tsx:423-424`, `config/plans.ts:102-106` | 01 contador de usuários (D) | Sim | `equipe-adicionar`, `portal-convidar` |

### 1.3 Conceitos

A seção que explica o "porquê". São artigos curtos, com exemplo e sem passo a passo, citados pelos artigos dos módulos.

| id | Título | Resumo | Origem | Prints | Púb. | Relacionados |
|---|---|---|---|---|---|---|
| `conceito-tipos-de-tarefa` | Tarefa de projeto, avulsa e do escritório | De projeto = numa fase do projeto; avulsa = sem projeto e sem coluna (compromisso, lembrete); do escritório = no quadro de um setor. Quem cria cada uma e o que só a avulsa tem (Repetir). | `utils/projectAccess.ts:23-26`, `TaskDetailsModal.tsx:1022`, `:2822-2845` | 01 esquema dos três tipos (desenho, não print) | Sim | `tarefas-criar`, `escritorio-setores`, `tarefas-repetir` |
| `conceito-dia-e-cronometro` | Dia de trabalho, cronômetro e Aproveitamento | O ponto (o dia) e o cronômetro (a tarefa) são coisas diferentes; o **Aproveitamento** = horas em tarefas ÷ horas do dia; Capacidade utilizada; Saldo da jornada. **[CONFIRMAR COM PEDRO]**: o pedido fala em "Eficiência"; a tela diz "Aproveitamento" (pergunta 7). | `MemberPerformanceView.tsx:253-256`, `utils/workShifts.ts:64-70`, `WorkShiftWidget.tsx:29-42` | 01 indicadores do desempenho com a dica (D) | Sim | `dia-iniciar-encerrar`, `equipe-desempenho`, `dia-horas-a-conferir` |
| `conceito-revisoes` | Revisões | Cada registro de horas é "Original" ou "Revisão 01, 02…"; como se marca, por que conta (retrabalho) e onde aparece (aba Horas). | `ProjectTimeDashboard.tsx:29-31`, `TaskDetailsModal.tsx:377-380`, `utils/timerStatusRules.ts:19` | 01 seletor Original/Revisão (D) | Sim | `projetos-horas`, `tarefas-lancar-horas` |
| `conceito-categorias` | Categorias: tipo de projeto, cliente e financeiro | A "Categoria de Receita" do projeto é também o tipo de projeto; a subcategoria com o nome do projeto nasce ao lançar a primeira receita dele; as subcategorias de Equipe por pessoa. **[CONFIRMAR COM PEDRO]**: o manual diz que o **cliente** vira subcategoria; o código cria a subcategoria com o **nome do projeto** (pergunta 8). | `NewProjectModal.tsx:546`, `Receitas.tsx:323-331`, `services/categoryService.ts:364-371` | 01 árvore de categorias com um projeto (D) | Sim | `financeiro-categorias`, `comece-categoria-e-template` |
| `conceito-ciclo-do-projeto` | O ciclo do projeto | **Proposta** → **Em Andamento** → **Acompanhamento** → arquivado; "perdida" e "arquivado" são marcações, não status; como se passa de um para outro (Fechar Contrato, Recolher, Reabrir). | `ProjectDetailsView.tsx:60-92`, `utils/proposalAccess.ts:11-29`, CLAUDE.md §7 | 01 esquema do ciclo (desenho) | Sim | `projetos-recolher-reabrir`, `propostas-fechar-contrato` |
| `conceito-geral-e-progresso` | A fase Geral e o progresso do projeto | A Geral nasce com o projeto e não conta no progresso; o progresso é calculado pelo Tramo (— = sem tarefas fora da Geral); fase com tarefa não se apaga. | CLAUDE.md §7 (Item 266, 273) | 01 barra de progresso (D) | Sim | `projetos-quadro-e-lista` |
| `conceito-papeis` ✅ | Papéis: Sócio Titular, Sócio-administrador, Gerente, Coordenador e Colaborador | O que cada papel faz (tabela por papel), a hierarquia (quem convida, troca o papel e corrige o ponto de quem), um Sócio Titular por escritório, os nomes que o escritório pode trocar. **Escrito na revisão de 27/10/2026.** | `utils/roleLabels.ts:20-26`, `TeamManagement.tsx:349-355`, `config/rbac-rules.ts` | (tabela) | Sim | `equipe-nomes-dos-papeis`, `tarefas-quem-pode`, `conceito-equipe-do-projeto` |
| `conceito-equipe-do-projeto` ✅ | Equipe do projeto: quem trabalha em cada projeto | Estar no escritório não é estar no projeto: tabela Coordenador × Colaborador na equipe e fora dela (fora, só pelo botão **Projeto** da tarefa, para ver), e o que o Coordenador faz a mais. **Escrito na revisão de 27/10/2026.** | `ProjectTeamModal.tsx:121`, `useProjectAccess.ts:16-40` | (sem print) | Sim | `projetos-equipe`, `conceito-papeis` |
| `conceito-template` | Template: o modelo que vira projeto | O Template é copiado no projeto (sem vínculo depois); Templates do sistema e do escritório; roteiro de obra e modelo de briefing seguem a mesma ideia. | CLAUDE.md §9 (`project_template_tasks`) | (sem print) | Sim | `templates-processo`, `briefings-modelos` |
| `conceito-planos` | Planos e licença | Funções por plano, o cadeado, o teste grátis, a carência e o somente leitura; ao mudar de plano o acesso some, mas o dado fica. | `config/plans.ts`, `LicenseNotice.tsx` | (sem print) | Depois | `planos-comparar`, `planos-teste-carencia` |

### 1.4 Perguntas frequentes

Cada pergunta é um artigo curtíssimo (3–8 frases) com link para o artigo completo. Uma pergunta por arquivo ajuda a busca e o futuro assistente de IA.

| id | Pergunta | Responde com | Púb. |
|---|---|---|---|
| `faq-esqueci-a-senha` | Esqueci a senha. E agora? | **Esqueci minha senha** na tela de entrar | Sim |
| `faq-nao-vejo-o-menu` | Por que não vejo um item do menu? | Papel (`conceito-papeis`) ou plano (`planos-cadeado`); Meus Projetos só com equipe | Sim |
| `faq-cadeado` | Por que aparece um cadeado? | `planos-cadeado` | Sim |
| `faq-cronometro-a-noite` | O cronômetro ficou ligado a noite toda | `dia-cronometro-esquecido`, `dia-horas-a-conferir` | Sim |
| `faq-apaguei-sem-querer` | Apaguei sem querer: dá para recuperar? | Arquivar × excluir (projeto, cliente, pessoa). **[CONFIRMAR COM PEDRO]** se há como recuperar o excluído | Depois |
| `faq-convite-nao-chegou` | A pessoa não recebeu o convite | Equipe: o e-mail do convite (spam; conferir o e-mail; apagar e convidar de novo) — o envio entra antes do lançamento (revisão de 27/10/2026); portal: copiar o link e mandar | Sim |
| `faq-criei-conta-sem-convite` ✅ | Criei uma conta em vez de aceitar o convite | Um escritório vazio no nome da pessoa ("Escritório de …", como Sócio Titular); o convite continua esperando; o suporte resolve. **Escrito na revisão de 27/10/2026.** | Sim |
| `faq-mudar-o-socio` | Como troco o Sócio Titular do escritório? | `equipe-transferir-titularidade` | Sim |
| `faq-progresso-com-traco` | Por que o progresso mostra "—"? | `conceito-geral-e-progresso` | Sim |
| `faq-mudar-de-plano` | O que acontece com os dados se eu mudar de plano? | O acesso some, o dado fica e volta no upgrade | Depois |
| `faq-funciona-sem-internet` | O Tramo funciona sem internet? | Não (o app instalado também precisa de internet); rascunho e "Sem conexão" | Sim |
| `faq-saiu-do-standby` | Por que a tarefa saiu do Standby sozinha? | Agendar no Calendário tira do Standby | Sim |
| `faq-nao-apaga-a-fase` | Por que não consigo apagar uma fase? | Fase com tarefa não se apaga; a Geral não se apaga | Sim |
| `faq-exportar-dados` | Como exporto meus dados? | **[CONFIRMAR COM PEDRO]**: o código não tem exportação (o `xlsx` e o `jspdf` estão no `package.json`, mas nenhum arquivo os usa); a regra de licenças diz "vê e exporta tudo" no somente leitura | Depois |
| `faq-dois-escritorios` | Posso estar em dois escritórios? | Hoje não (`tramo_multiplos_escritorios.md`) | Não (por ora) |
| `faq-o-que-notifica` | O que gera notificação no sino? | **[CONFIRMAR COM PEDRO]** | Sim |
| `faq-logo-sumiu-no-escuro` | Minha logo some no modo escuro | `config-logo` (prévia escura, logo com fundo) | Sim |

### 1.5 O que **não** entra (decidido pelo código)
- O relatório "horas × custo por profissional", o status "Novo Projeto" e o botão "Concluir Projeto"/"Em Obra" do manual: não existem mais.
- "Preferências de Alerta" (e-mail e push) em Meu Perfil: as opções não são gravadas (`Profile.tsx:37-38`). Não documentar até decidir (pergunta 11).
- O seletor de plano de teste (`PlanTestBar`, só em desenvolvimento) e qualquer tela de teste.
- O link de cadastro do cliente (Item 282, adiado).

---

## 2. Modelo de artigo e guia de estilo

### 2.1 O arquivo de um artigo

```markdown
---
id: projetos-criar
titulo: Criar um projeto
resumo: Como abrir um projeto novo com cliente, data de início, categoria e Template.
modulo: projetos
ordem: 2
papeis: [owner, admin, manager]
plano:                       # vazio = todos os planos; senão a chave do catálogo (ex.: time_cost_analysis)
rotas: [/projects]
palavras_chave: [novo projeto, abrir projeto, começar projeto, cadastrar projeto]
relacionados: [comece-categoria-e-template, projetos-equipe, conceito-ciclo-do-projeto]
arquivos: [src/components/projects/modals/NewProjectModal.tsx]
publico: sim                 # sim | nao | depois
atualizado_em: 2026-10-25
---

Um parágrafo de abertura (1–2 frases): o que você vai fazer e para quê.

## Antes de começar
(opcional — o que precisa existir antes: cliente cadastrado, Template escolhido…)

## Passo a passo
1. No menu, abra **Meus Projetos**.
2. Clique em **Novo Projeto**.
3. Preencha **Nome do Projeto**, **Cliente** e **Data de início**.

![Janela Novo Projeto com os campos preenchidos](print:projetos-criar/02-janela-preenchida)
*O botão **Criar Projeto** fica no rodapé da janela.*

## O que acontece depois
O projeto nasce **Em Andamento** e abre na tela do projeto.

> [!DICA]
> Ainda não cadastrou o cliente? Use **Novo cliente** dentro da própria janela.

> [!ATENCAO]
> A **Data de início** é a data oficial do projeto: é por ela que as Métricas contam os projetos iniciados.

## Perguntas comuns
**Posso trocar o Template depois?** …
```

**Campos do cabeçalho:**

| Campo | Obrigatório | Para quê |
|---|---|---|
| `id` | sim | Endereço fixo (`/ajuda/projetos-criar`), relacionados e "?". **Nunca muda**, mesmo que o título mude. |
| `titulo`, `resumo` | sim | Lista, busca, cartão do "?", resposta do futuro assistente. O resumo tem até 140 caracteres. |
| `modulo`, `ordem` | sim | A lateral, o caminho e o anterior/próximo. |
| `papeis` | sim | A caixa **Quem pode**, gerada (nunca escrita à mão), e o filtro "o que vale para mim". |
| `plano` | não | A caixa **Plano**, gerada do catálogo (`minPlanFor`): se o catálogo mudar, o artigo muda sozinho. |
| `rotas` | não | O "?" da tela abre este artigo (seção 3.5). |
| `palavras_chave` | sim | Busca com os nomes que as pessoas usam ("kanban", "gantt", "ponto", "relógio"). |
| `relacionados` | não | Até 5. Completados automaticamente pelo mesmo módulo. |
| `arquivos` | sim | Origem no código: a conferência automática (3.9) avisa quando um deles muda. |
| `publico` | sim | A futura parte aberta só mostra `sim`. |
| `atualizado_em` | sim | Data da última conferência no código (aparece no rodapé do artigo). |
| `so_na_equipe` | não | Papéis de `papeis` que só valem nos projetos em que a pessoa está na equipe. A caixa **Quem pode** diz "…, só nos projetos em que estão na equipe", com os nomes do escritório (revisão da Rodada 3, 28/10/2026). |
| `conferir` | não | **Interno, nunca aparece na tela.** Os códigos das pendências do artigo (`[P03, P07]`), cada um com a linha em `docs/ajuda/PENDENCIAS.md` (artigo, o que conferir, de quem depende). |

**Nenhuma marca visível no texto** (revisão da Rodada 3, 28/10/2026): nada de `[CONFERIR …]`, `[CONFIRMAR COM PEDRO]` ou TODO no corpo, no título ou no resumo. O que falta conferir vai para o campo `conferir:` e para o `PENDENCIAS.md`; o `ajuda:conferir` recusa a marca visível e a pendência sem par.

**As caixas** são escritas como citação com marcador e o Tramo as desenha:
- `> [!DICA]`;
- `> [!ATENCAO]`;
- `> [!QUEM-PODE]`, só para exceções; a caixa principal vem do cabeçalho;
- `> [!CELULAR]`, para "no celular é diferente".

**Os prints** são referenciados por nome, `print:<artigo>/<nn>-<nome>`. O Tramo escolhe a versão de 1280 ou de 390 conforme a tela de quem lê. A legenda é a linha em itálico logo abaixo.

### 2.2 Guia de estilo

**Tom**
- Português do Brasil, falando com **você**. Direto, sem pressa e sem marketing.
- Frases curtas: até ~20 palavras, uma ideia por frase, voz ativa ("Clique em **Salvar**", não "O botão Salvar deve ser clicado").
- Sem jargão: entrar (não "logar"), enviar (não "fazer upload"), excluir (não "deletar"), definir (não "setar"), janela (não "modal"), lista suspensa (não "dropdown").
- Sem "simplesmente", "basta", "fácil": o que é fácil para quem escreve nem sempre é para quem lê.

**Nomes**
- Os nomes de **telas, abas, botões e campos** aparecem **em negrito e exatamente como na tela**, inclusive maiúsculas: **Novo Projeto**, **Salvar Dados**, **Usar sem cortar**. Se a tela mudar o texto, o artigo muda junto (3.9 avisa).
- Caminhos com "›": **Configurações › Dados da Empresa › Logo do Escritório**.
- **"Template"** com T maiúsculo é o nome oficial: "o Template", "Templates do sistema". "Modelo" só para o modelo de briefing e o roteiro de obra, como a tela diz.
- **Nunca** o nome antigo do sistema. A conferência automática recusa o artigo que o tiver.
- Papéis sempre pelo nome do Tramo (Sócio Titular, Sócio-administrador, Gerente, Coordenador, Colaborador), nunca owner, admin ou manager no texto. "A gestão" = os três primeiros.
- Status do projeto como a tela mostra: **Proposta**, **Em Andamento**, **Acompanhamento** (nunca "Em Obra" nem "Concluído").

**Estrutura**
- Um artigo = uma tarefa ou uma ideia. Mais de 7 passos é sinal de que são dois artigos.
- Títulos de seção (##) curtos e úteis sozinhos ("Passo a passo", "O que acontece depois", "Quem pode"), porque viram o "Nesta página" e os pedaços que o assistente de IA vai ler.
- Cada seção se entende sozinha: nada de "como vimos acima". Repita o nome da coisa.
- Números com algarismos nos passos e nos limites ("até 2 MB", "7 dias").

**Prints e caixas**
- 2 a 3 prints por artigo; cada um com **legenda** (o que mostra e onde está o destaque) e **texto alternativo** (para leitores de tela).
- Nenhum dado de pessoa real nos prints: só os dados de demonstração do Traço Vivo (seção 4.6).
- Dica: atalho ou jeito melhor de fazer. Atenção: o que não se desfaz ou surpreende. Quem pode: exceção de papel. Celular: o que muda no telefone.

---

## 3. Como vai funcionar no Tramo (sem banco)

### 3.1 Onde ficam as coisas

```
docs/ajuda/
  PLANTA.md                       ← este documento
  artigos/
    comece/      comece-o-tramo.md, comece-primeiro-acesso.md, …
    dia/         dia-dashboard.md, perfil-meu-perfil.md, …
    projetos/    projetos-criar.md, …
    …            (uma pasta por módulo; conceitos/ e faq/ também)
  modulos.json                    ← ordem e nome dos módulos e a ordem da trilha
  prints/
    projetos-criar/01-botao-novo-projeto--1280.webp
    projetos-criar/01-botao-novo-projeto--390.webp
  cenas/                          ← o roteiro dos prints (seção 4), um arquivo por módulo
src/
  pages/Ajuda.tsx                 ← /ajuda e /ajuda/:id
  components/ajuda/               ← HelpButton (o "?"), HelpDrawer, ArticleView, HelpSearch, Callout, TrailList
  services/helpContent.ts         ← carrega o índice e os artigos (a "camada de serviço", como o resto do Tramo)
  utils/helpFrontmatter.ts        ← lê o cabeçalho (sem biblioteca)
  utils/helpSearch.ts             ← a busca (sem biblioteca)
scripts/ajuda/
  prints.mjs                      ← tira os prints (seção 4)
  conferir.mjs                    ← valida os artigos e avisa o que ficou velho (3.9)
```

**Por que os artigos ficam em `docs/ajuda/` e não em `src/`:** os mesmos arquivos vão servir à ajuda no sistema, ao curso, à futura parte aberta e ao assistente de IA. O Vite lê arquivos fora de `src/` sem configuração nova (`import.meta.glob('/docs/ajuda/artigos/**/*.md', { query: '?raw', import: 'default' })`).

### 3.2 As telas

- **`/ajuda`** (início):
  - busca no topo;
  - a trilha "Comece por aqui", com os passos do papel de quem lê;
  - os módulos em cartões, com 3 artigos de destaque em cada;
  - Conceitos e Perguntas frequentes.
- **`/ajuda/:id`** (artigo):
  - no computador, três colunas: a lateral com os módulos e os artigos do módulo aberto; o artigo; e o **Nesta página** (os ## do artigo), fixo à direita;
  - em cima, o **caminho** (Ajuda › Projetos › Criar um projeto) e o resumo em destaque;
  - logo depois, as caixas **Quem pode** e **Plano**, geradas do cabeçalho;
  - embaixo, **Relacionados**, **Anterior/Próximo** (no módulo, ou na trilha quando o artigo foi aberto por ela) e "Atualizado em …".
- **Rotas:**
  - `/ajuda` e `/ajuda/:id` ficam **dentro do sistema** (shell interno com o `Layout`), para todos os papéis internos, sem guard de papel. O artigo mostra a todos; a caixa Quem pode explica.
  - O portal ganha o "?" com os artigos de convidado (seção 3.5).
- **Entrada no menu:** "Ajuda" no menu da sua foto (computador) e no grupo "Conta" do **Mais** (celular, `MobileNav.tsx:47`), além do "?".

### 3.3 Busca no navegador
- **Sem servidor e sem biblioteca.** Ao abrir a Central, o Tramo monta um índice pequeno em memória com título, resumo, palavras-chave, os ## e o texto sem formatação de cada artigo. Estimativa: 144 artigos, ~70 KB de texto no índice (~15–20 KB comprimido), num pedaço de código que só carrega com a ajuda.
- **Sem acento e sem maiúsculas** ("orcamento" acha "Orçamento"), por palavra e por começo de palavra ("cron" acha "cronômetro" e "cronograma").
- **Peso:** título > palavras-chave > ## > resumo > texto. Os resultados aparecem enquanto você digita, com o trecho encontrado em destaque e o módulo de cada resultado. A seta leva ao artigo e à seção.
- **Sinônimos** pelas `palavras_chave` de cada artigo: kanban → Minhas Tarefas, gantt → Cronograma, ponto → Iniciar Dia, relógio → cronômetro.
- **Sem resultado:** "Não achou? Tente outra palavra", com os artigos mais lidos do módulo da tela de onde você veio.
- Se um dia a busca precisar perdoar erros de digitação, a biblioteca **MiniSearch** (7.2.0) pesa **17,9 KB minificada / 6,1 KB comprimida** (medido com o esbuild do projeto). Não é necessária agora.

### 3.4 Lendo o artigo: Markdown
- **Única biblioteca nova: `marked` (versão fixa 18.1.1)**, para transformar o texto em página. Medido com o esbuild do projeto: **46,9 KB minificada / 14,2 KB comprimida**. Vai num pedaço separado, que só carrega quando alguém abre a ajuda: **as outras telas não ficam mais pesadas**.
- **O cabeçalho é lido por um utilitário próprio** (~40 linhas, só `chave: valor` e listas `[a, b]`). Bibliotecas de YAML seriam 10× maiores para nada.
- **HTML dentro do texto é recusado** (o `marked` é configurado para escapar). As caixas e os prints são extensões pequenas do próprio `marked`. Como o conteúdo é nosso e validado, não precisa de sanitizador.
- **Artigos sob demanda:** o índice (cabeçalhos) carrega com a Central; o texto de cada artigo, só quando é aberto (um pedaço por artigo, `import.meta.glob` sem `eager`).
- **Prints:** importados pelo Vite como endereço (`?url`), com nome único por versão. Saem no `dist/` só os usados. Usa-se `<picture>`: 390 px no celular, 1280 px no computador. Tocar no print amplia.

### 3.5 A ajuda de cada tela ("Ajuda sobre esta tela")

- **Revisão do Pedro (27/10/2026): o "?" saiu do cabeçalho** (cabeçalho mais limpo). A ajuda da tela abre por **"Ajuda sobre esta tela"**, no **menu da foto** (todos os papéis internos, computador e celular) e, no celular, também no **Mais** (grupo Conta). Ao lado, **"Central de Ajuda"** abre `/ajuda`. Código: `contexts/HelpDrawerContext.tsx` (o provider fica no `Layout`) e `components/ajuda/HelpDrawer.tsx`.
- "Ajuda sobre esta tela" **muda de acordo com a tela** em que você está e abre uma **gaveta à direita**, de 420 px; no celular, em tela cheia. Na gaveta:
  - o artigo da tela, sem sair dela;
  - **Abrir na Central de Ajuda**;
  - a busca.
- **Pergunta 3:** gaveta (decidido: gaveta).
- **Em 8 janelas complicadas**, um "?" pequeno dentro da própria janela:
  - janela da tarefa;
  - Novo Projeto;
  - Add Equipe;
  - Convidar (portal);
  - Fechar Contrato;
  - agendar no Calendário;
  - ajuste da logo;
  - lançamento financeiro.
- **O mapa tela → artigo sai do cabeçalho dos artigos** (`rotas`), sem lista à mão para manter. Vence o padrão mais específico: `/projects/:id?tab=obra` vence `/projects/:id`. Uma tela sem artigo abre o início da Central.
- **O mapa** (quando a tela tem abas, a aba conta):

| Tela | Rota | Artigo de "Ajuda sobre esta tela" |
|---|---|---|
| Dashboard | `/` | `dia-dashboard` |
| Meu Perfil | `/profile` | `perfil-meu-perfil` |
| Minhas Tarefas | `/my-tasks` | `tarefas-minhas-tarefas` |
| Calendário | `/calendar` | `calendario-visoes` |
| Meus Projetos | `/projects` | `projetos-lista` |
| Projeto (Processos) | `/projects/:id` | `projetos-pagina` |
| Projeto (Documentos / Obra / Arquivos) | `/projects/:id?tab=…` | `projetos-documentos` / `obra-etapas` / `arquivos-projeto` |
| Proposta | `/projects/:id` (proposta aberta) | `propostas-pagina` |
| Quadro do projeto | `/projects/:id/board` | `projetos-quadro-e-lista` |
| Gantt do projeto | `/projects/:id/gantt` | `cronograma-projeto` |
| Central de Tarefas | `/projects/tasks` | `central-distribuir` |
| Processos e Templates | `/projects/templates` (`/:id`) | `templates-processo` / `templates-editor` |
| Roteiro de obra | `/construction-templates/:id` | `templates-roteiros-obra` |
| Briefings (lista, leitura, edição) | `/briefings`, `/briefings/:id`, `/briefings/:id/edit` | `briefings-modelos` / `briefings-ler-imprimir` / `briefings-preencher` |
| Pipeline | `/pipeline` | `pipeline-visao` |
| Clientes (lista, ficha, novo) | `/clients`, `/clients/:id`, `/clients/new` | `clientes-abas` / `clientes-ficha` / `clientes-cadastrar` |
| Cronograma Geral | `/timeline` | `cronograma-geral` |
| Equipe | `/team` | `equipe-adicionar` |
| Escritório | `/escritorio` | `escritorio-setores` |
| Métricas | `/metricas` | `metricas-visao` |
| Financeiro (painel, receitas, despesas, orçamento, categorias, relatórios) | `/financeiro`, `/financeiro/…` | `financeiro-painel` / `financeiro-receitas` / `financeiro-despesas` / `financeiro-orcamento-metas` / `financeiro-categorias` / `financeiro-relatorios` |
| Configurações (Dados, Aparência, Assinatura) | `/settings?tab=…` | `config-dados` / `config-tema` / `config-assinatura` |
| Planos | `/planos` | `planos-comparar` |
| Portal (lista e projeto) | `/guest`, `/guest/project/:id` | `portal-aceitar-convite` / `portal-o-que-o-convidado-ve` |

- **No portal** (fora desta fase), a ajuda ficaria no `GuestLayout`. A gaveta mostra só os artigos de convidado (`papeis` com `guest`), sem a lateral da Central. Por enquanto o convidado não entra em `/ajuda` (o `App.tsx` prende o convidado em `/guest/*`).

### 3.6 Papéis, planos e nomes do escritório

- **Quem pode e Plano** são **gerados** do cabeçalho, nunca escritos à mão:
  - "Quem pode: **Sócio Titular**, **Sócio-administrador** e **Gerente**";
  - "Disponível no plano **Pro**", com o nome do catálogo.
- **Nomes do escritório:** se o escritório renomeou os papéis, a caixa usa os nomes dele (`roleLabels`); o texto do artigo fala dos papéis pelo nome padrão. **Pergunta 5.**
- **"O que vale para mim":** uma chave na lateral (ligada por padrão) esconde os artigos que não valem para o seu papel. A busca mostra tudo, marcando "(para a gestão)". Assim o Colaborador não se perde em Financeiro, mas acha se procurar. **Pergunta 4.**
- **O plano do escritório:**
  - o artigo de uma função fora do plano continua visível, com a caixa "Disponível no plano Pro";
  - para Sócio Titular, Sócio-administrador e Gerente, a caixa traz **Conhecer os planos**, como o cadeado (regra Q-E.3);
  - para Coordenador e Colaborador, só o aviso.

### 3.7 Celular e modo escuro

- **Celular** (< 768 px, `useIsMobile`):
  - lateral e "Nesta página" viram dois botões no topo do artigo ("Módulos" e "Nesta página"), cada um abrindo uma gaveta;
  - prints de 390 px;
  - texto 16 px;
  - nada de rolar de lado: tabela larga rola dentro da própria caixa.
- **Escuro:** a página usa as mesmas cores do resto do Tramo (as classes `dark:` do Item 280). Os **prints continuam claros**, com borda fina e cantos arredondados, para não "acender" no escuro. A legenda avisa só quando importa (ex.: o artigo do modo escuro tem um print escuro, tirado de propósito).

### 3.8 Preparada para abrir sem login, mas só dentro do sistema por enquanto

- Os componentes da Central **não dependem de estar logado**:
  - papel, plano e nomes chegam por propriedades;
  - sem eles, a Central mostra os nomes padrão e a caixa de plano.
- No futuro, a parte aberta é **uma rota pública que mostra só `publico: sim`**, ou um site separado gerado dos mesmos arquivos. **Não agora.**

### 3.9 Manter atualizado: `npm run ajuda:conferir`

Um script de Node (sem biblioteca) que roda antes de cada rodada de artigos e pode entrar na lista de verificação dos commits, como o `tsc`. Ele **recusa**:
- cabeçalho incompleto;
- `id` repetido;
- relacionado que não existe;
- print citado que não existe;
- rota que não está no `App.tsx`;
- o nome antigo do sistema;
- resumo com mais de 140 caracteres.

E **aponta para revisão** (sem recusar) "template" minúsculo onde parece ser o nome do produto.

E **avisa** quando algum dos `arquivos` de um artigo mudou no git depois do `atualizado_em`: "projetos-criar: NewProjectModal.tsx mudou em 3 commits desde 25/10". É o que impede a ajuda de envelhecer em silêncio, como aconteceu com o manual.

### 3.10 Pronta para o assistente de IA (futuro)

- O cabeçalho já é o "cartão" de cada artigo: id, título, resumo, papéis, plano, rotas, palavras-chave.
- Os ## são os pedaços que o assistente lê.
- Cada seção se sustenta sozinha (guia de estilo).
- Um `ajuda:exportar` futuro gera um `ajuda.json` com tudo isso: id, título, resumo, papéis, plano, rotas, seções com o texto puro e os links.
- O assistente pode responder "só para o seu papel" e citar o artigo.

### 3.11 Peso e dependências (resumo)

| O quê | Peso | Onde |
|---|---|---|
| `marked` 18.1.1 | 14,2 KB comprimido | só no pedaço da ajuda |
| Índice da busca | ~15–20 KB comprimido (estimado, 144 artigos) | só no pedaço da ajuda |
| Cada artigo | 1–3 KB comprimido | carregado ao abrir |
| Prints | ~40–90 KB cada (WebP); ~230 prints ≈ 12–18 MB no repositório | arquivos servidos à parte, só os abertos são baixados |
| `puppeteer-core` (prints) | 0 KB no Tramo (só para desenvolvimento) | `devDependencies`; usa o Chrome já instalado |

Nenhuma outra biblioteca. Nada no banco.

---

## 4. Prints automáticos

### 4.1 O que é
- **Um roteiro no projeto**, rodado com `npm run ajuda:prints`. Ele:
  1. abre o Tramo num navegador de teste;
  2. entra no **Traço Vivo** com as contas de teste;
  3. visita cada tela da lista;
  4. aplica o destaque e a seta;
  5. recorta e salva cada print em 1280 e 390 px, no modo claro.
- **Pode ser rodado de novo a qualquer hora** para atualizar todos (ou só um artigo, `-- --artigo projetos-criar`, ou um módulo, `-- --modulo financeiro`).
- É a mesma técnica dos testes dos Itens 284–286: `puppeteer-core` com o Chrome do Mac, gravações bloqueadas.

### 4.2 Credenciais
- O roteiro **lê** `TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD`, `TEST_MEMBER_EMAIL` e `TEST_MEMBER_PASSWORD` do `.env.local` na hora de rodar. Elas **nunca são escritas**: nem em arquivo, nem em log, nem no relatório.
- O print da tela de entrar é tirado **antes** do login, com um e-mail fictício digitado ("voce@seuescritorio.com.br"). A entrada de verdade acontece depois, sem print.

### 4.3 Travas de segurança, na ordem

**1. Escritório certo, ou nada**
- Depois de entrar, o roteiro lê o escritório da própria sessão (a leitura do perfil que o Tramo já faz).
- **Para tudo** se não for o Traço Vivo (`b44ef148…`).
- **Para tudo** se for o Jacyntho + Cor (`a03abdbe…`). É uma lista fixa no código do roteiro.

**2. Nada gravado**
- Toda chamada que grava é **recusada no navegador**: POST, PATCH, PUT e DELETE no banco e no armazenamento.
- As exceções formam uma lista fechada: o login (`/auth/v1/token`) e as funções que só leem (por exemplo `get_office_plan`, `get_my_plan`).
- O relatório final lista o que foi recusado. O esperado é zero tentativas, ou só as conhecidas (por exemplo, a preferência gravada ao abrir uma tela).

**3. Nenhum dado de pessoa real** (pergunta 13)
- **(a)** Os prints usam só os dados de demonstração do Traço Vivo: projetos, clientes e pessoas fictícios.
- **(b)** E, como segunda garantia, uma **máscara** no navegador troca nas respostas de leitura nome, e-mail, telefone e foto de **pessoas** por um elenco fictício fixo. Cada pessoa recebe sempre o mesmo nome fictício, então os prints ficam coerentes entre si. Isso cobre a pessoa logada no topo, a lista da Equipe e o seletor de pessoas.

**4. Nada fica guardado**
- O navegador de teste usa um perfil temporário, apagado no fim.
- O Tramo do Pedro na porta 5173 não é tocado: o roteiro sobe o próprio servidor numa porta separada (5190).

### 4.4 Como uma cena é escrita (`docs/ajuda/cenas/<modulo>.mjs`)

```js
export default [
  {
    artigo: 'projetos-criar', nome: '02-janela-preenchida',
    papel: 'admin',                     // 'admin' ou 'member' — as duas contas de teste
    larguras: [1280, 390],
    rota: '/projects',
    antes: async (t) => {               // t = ajudantes: clicarTexto, preencher, esperarTexto, esc, rolarAte…
      await t.clicarTexto('Novo Projeto');
      await t.preencher('Nome do Projeto', 'Residência Alto da Serra');   // digitado, nunca salvo
    },
    destaque: { texto: 'Criar Projeto', seta: 'esquerda' },               // contorno + seta neste botão
    recorte: 'janela',                  // 'tela' | 'janela' (a janela aberta) | 'principal' | seletor
    plano: null,                        // 'basic' | 'pro' para prints do cadeado (override de teste, só no roteiro)
  },
];
```

**Destaque**
- Uma camada desenhada por cima da página (sem mexer no Tramo):
  - **contorno de 3 px** com cantos arredondados no elemento;
  - **seta** do lado pedido;
  - se preciso, **números** (1, 2, 3) para prints com várias partes, como a janela da tarefa.
- A cor do destaque é uma só, forte e fora da paleta do Tramo. Sugestão: laranja `#F97316`. **Pergunta 14.**

**Recorte**
- Pela caixa do elemento pedido, com margem.
- Em 1280: proporção de 1×, já nítida no artigo.
- Em 390: 2×, para telas de celular.

**Arquivo**
- WebP com qualidade 85, em `docs/ajuda/prints/<artigo>/<nn>-<nome>--<largura>.webp`.
- O nome não muda entre execuções: o git mostra só os prints que mudaram de verdade.

### 4.5 Modo claro, plano e data
- **Claro sempre:** a preferência de aparência é gravada só no navegador de teste e o navegador é emulado em "claro".
- **Cadeado:** o roteiro usa o *override de teste* de plano (só em desenvolvimento, `services/planService.ts:43-51`). O Traço Vivo continua Premium.
- **Telas só do Sócio Titular** (aba Assinatura, Transferir titularidade): não há conta de teste Sócio. O roteiro pode **fingir o papel na resposta de leitura do perfil**, só no navegador. **Pergunta 13.**
- **Data:** não se congela o relógio (atrapalha a sessão). As telas de calendário são tiradas numa semana com dados de demonstração, e o roteiro navega até ela.

### 4.6 Dados de demonstração no Traço Vivo
- Para os prints ficarem bonitos e completos, o Traço Vivo precisa de um "escritório de vitrine". Por exemplo:
  - 4–6 projetos fictícios em todas as fases;
  - uma proposta aberta;
  - tarefas em todos os status;
  - um briefing preenchido;
  - uma obra com etapas e diário;
  - lançamentos financeiros de três meses;
  - 2 clientes e 1 fornecedor;
  - um convidado de portal.
- Isso é **gravar pelas telas**, permitido pela regra, mas é uma decisão do Pedro: **quem monta** (ele ou o Claude, pelas telas, no Traço Vivo) e **quando** (antes da rodada 2). **Pergunta 12.**
- **O roteiro de prints em si nunca grava.**
- **Feito** (decisão 12): montado pelo Claude, pelas telas, na Fase 2; na revisão de 27/10/2026, com nomes realistas (sem "DEMO ·"), 7 tarefas da conta de teste na semana e os lançamentos com o projeto vinculado. O registro, com os ids e como apagar, é o `docs/ajuda/demo_traco_vivo.md`.

### 4.7 O relatório de cada execução
Fica em `scratchpad`, fora do projeto. Traz:
- os prints novos, iguais e alterados;
- as cenas que falharam, com o motivo;
- as gravações recusadas, que devem ser zero ou só as conhecidas;
- a confirmação "escritório: Traço Vivo".

Nunca traz e-mail nem senha.

### 4.8 O que não dá para automatizar
- A instalação no celular (o menu do Android e o do iPhone) e a tela inicial com o ícone: são fotos do aparelho, feitas uma vez pelo Pedro ou num simulador.
- Ficam na mesma pasta e com o mesmo padrão de nome, marcadas `manual` no relatório.

---

## 5. Plano de rodadas

**Rodada** = uma sessão de trabalho do Claude com commit e um roteiro de teste para o Pedro. As estimativas são de tamanho e servem para planejar; a primeira rodada calibra as outras.

| Rodada | O quê | Tamanho estimado | Pedro |
|---|---|---|---|
| **Fase 2** | **Estrutura + roteiro de prints + trilha "Comece por aqui"**. <br>**Telas:** `/ajuda` e `/ajuda/:id` com lateral, busca, Nesta página, caminho, anterior/próximo, relacionados, caixas, celular e escuro; o "?" no cabeçalho com o mapa e a gaveta. <br>**Scripts:** `ajuda:conferir` e `ajuda:prints` com as travas. <br>**Conteúdo:** os **4 artigos só da trilha** e os **8 de módulo** que a trilha usa (12), com ~30 prints; o artigo-modelo revisado com o Pedro antes dos outros. | 1 rodada longa (≈ 1 dia de trabalho do Claude): ~1.300–1.700 linhas de código e ~12 artigos | Decidir as perguntas abaixo antes; montar ou autorizar os dados de demonstração; testar a Central (≈ 1 h) e ler os 12 artigos (≈ 1 h) |
| **Rodada 3** | **O dia a dia:** Seu dia no Tramo (10), No celular (3), Tarefas e Minhas Tarefas (9), Calendário (6), Projetos (13) e Conceitos (10) — sem os que a trilha já fez. | ≈ 51 artigos, ~90 prints | Ler (≈ 3 h) |
| **Rodada 4** | **A gestão:** Central de Tarefas (1), Cronogramas (2), Briefings (6), Clientes e fornecedores (5), Equipe (7), Escritório (3), Processos e Templates (5), Obra (4), Arquivos (1). | ≈ 34 artigos, ~60 prints | Ler (≈ 2 h) |
| **Rodada 5** | **Comercial e dinheiro:** Pipeline e propostas (6), Financeiro (12), Métricas (2), Portal (4), Configurações (3), Planos (4) e as Perguntas frequentes (16). | ≈ 47 artigos, ~50 prints | Ler (≈ 2–3 h) |
| **Rodada 6** | **O comercial, o portal e as perguntas** (feita em 02/11/2026, junto com a manutenção dos Itens 302 e 303): Pipeline e propostas (6), Portal (4), Configurações (3), Planos (4) e as Perguntas frequentes (16 + a já existente). | 35 artigos novos, 28 atualizados, 203 prints | Ler (≈ 2 h) |
| Depois (opcional) | Os "?" dentro das 8 janelas, a revisão de "público" artigo por artigo, o `ajuda:exportar` para o assistente de IA e a parte aberta. | a decidir | — |

**Total:** 144 artigos e ~230 prints em 4 rodadas (Fase 2 + 3), além das perguntas respondidas. O que mais pode atrasar são as respostas das perguntas marcadas **[CONFIRMAR COM PEDRO]**: cada módulo com pergunta aberta espera a resposta para fechar o artigo (o resto do módulo segue).

**Dependência:** a Fase 2 deve partir de um código que já tenha os Itens 284, 285 e 286. Hoje eles estão só na `ajustes-24-10`.

---

## 6. Perguntas para o Pedro

> As perguntas ficam como foram feitas na Fase 1, com os nomes antigos dos papéis. As respostas estão nas decisões do Pedro (26/10/2026) e na seção 7 (revisão de 27/10/2026): a 6 virou a Q-D.7 corrigida (as informações do projeto são só da gestão) e a 9 foi resolvida no Item 291.

1. **Base da Fase 2:** os artigos descrevem a `ajustes-24-10` (Itens 284–286 incluídos), mas a `central-ajuda` nasceu da `main`. Começo a Fase 2 depois de a `ajustes-24-10` entrar na `main`, ou trago a `ajustes-24-10` para a `central-ajuda` antes?
2. **Nome e lugar:** "Central de Ajuda" em `/ajuda`, com "Ajuda" no menu da foto e no **Mais** do celular. Está bom?
3. **O "?":** um só no cabeçalho, que muda com a tela e abre uma **gaveta** à direita (recomendado), ou um "?" ao lado do título de cada tela? Abrir em gaveta ou ir para a página?
4. **Artigos por papel:** a lateral esconde, por padrão, o que não vale para o papel de quem lê (a busca mostra tudo). Ou prefere todos sempre visíveis, com o selo "para a gestão"?
5. **Nomes dos papéis:** a caixa "Quem pode" usa os nomes que o escritório deu aos papéis, e o texto do artigo usa os nomes padrão (Sócio, Administrador, Gerente, Coordenador, Colaborador). Está bom?
6. **Coordenador e as informações do projeto:** o CLAUDE.md (Q-D.7) diz que o Coordenador edita as informações do projeto; o código só deixa Sócio, Administrador e Gerente (`ProjectDetailsView.tsx:228`). Qual vale? O artigo descreve o código até você decidir.
7. **"Eficiência" ou "Aproveitamento"?** O pedido fala em Eficiência; a tela do desempenho diz **Aproveitamento** (horas em tarefas ÷ horas do dia). O artigo usa o nome da tela. Quer mudar a tela?
8. **Categorias × clientes:** o manual diz que o cliente vira subcategoria em Receitas; o código cria a subcategoria com o **nome do projeto** ao lançar a primeira receita dele (`Receitas.tsx:323-331`). O artigo descreve o código. É assim que deve ser?
9. **Central de Tarefas:** os grupos usam nomes fixos ("Sócios", "Coordenadores"…) e ignoram os nomes de papéis do escritório. Corrigir num item futuro, ou documentar como está?
10. **Pipeline sem o plano:** o grupo "Propostas" do Pipeline não confere o plano (Premium), a lista de Projetos confere. É de propósito?
11. **"Preferências de Alerta"** em Meu Perfil não são gravadas. Tirar da tela ou fazer funcionar? Enquanto isso, a ajuda não fala delas.
12. **Dados de demonstração** no Traço Vivo para os prints (seção 4.6): posso montar pelas telas, no Traço Vivo, antes da Fase 2? Ou prefere montar você? Algum tema para os projetos fictícios (residencial, comercial…)?
13. **Pessoas nos prints:** as pessoas, clientes e convidados do Traço Vivo são todos fictícios? Mesmo assim, ligo a **máscara** de nomes no navegador (4.3)? E, para as telas só do Sócio (Assinatura, Transferir propriedade) e do portal, posso **fingir o papel** no navegador de teste (só leitura), ou prefere criar uma conta de teste Sócio e um convidado fictício?
14. **Cor do destaque** dos prints: laranja `#F97316` (fora da paleta do Tramo)? Ou outra?
15. **Prints no repositório:** ~230 prints em WebP somam ~12–18 MB no git (e no repasse ao Yann). Está bom, ou prefere guardar os prints fora do repositório?
16. **Convite de equipe:** a tela diz "Convite enviado para…", mas o front não envia e-mail: a pessoa precisa se cadastrar com o mesmo e-mail. Alguém (Supabase, o Ralph) manda o e-mail? O que o artigo e a FAQ devem dizer?
17. **Cor de cada pessoa no Calendário e horário do escritório:** quem pode mudar? O código guarda os dois para o escritório inteiro; não achei a trava de papel na tela.
18. **Notificações:** quais eventos geram aviso no sino? É decidido no banco; quero listar no artigo.
19. **Exportar dados:** não existe exportação no código (o `xlsx` e o `jspdf` estão no `package.json`, mas nenhum arquivo os usa), e a regra de licenças diz que no somente leitura a pessoa "vê e exporta tudo". O que a FAQ deve dizer? É um item a fazer?
20. **Somente leitura:** o banco ainda não aplica o somente leitura (R276-9b é o próximo do pacote Planos). O artigo `planos-teste-carencia` descreve a regra (o que vai acontecer) ou espera o R276-9b?
21. **Planos e preços:** a ajuda mostra preços e o caminho para assinar (a plataforma do Ralph), ou só as funções de cada plano?
22. **Excluídos:** dá para recuperar um projeto, cliente ou pessoa excluídos (pelo suporte, por exemplo)? A FAQ "Apaguei sem querer" depende disso.
23. **Curso:** o curso vai ser em vídeo, texto ou ao vivo? Se for vídeo, a trilha e os artigos podem virar o roteiro de cada aula: quer um campo "aula" no cabeçalho desde já?
24. **Parte pública:** a sugestão de "Público" de cada artigo (Sim/Não/Depois) está boa como ponto de partida? Os artigos de Planos e Assinatura ficaram como "Depois" (dependem das perguntas 20 e 21).
25. **Itens em teste:** os artigos de Horas a conferir (285), corte da logo (286) e as mudanças do 284 entram já na Fase 2/rodada 3, ou esperam o resultado dos seus testes?

---

## 7. Revisão do Pedro da Fase 2 (27/10/2026)

Aplicada na branch `central-ajuda` depois do merge da `ajustes-24-10` com o **Item 291**.

1. **Nomes dos papéis:** os padrão passam a ser **Sócio Titular**, **Sócio-administrador**, Gerente, Coordenador e Colaborador (Item 291). Trocados em todos os artigos, nesta planta e nas caixas "Quem pode" (que já usam os nomes do escritório). "Transferir propriedade" → **"Transferir titularidade"**.
2. **E-mail:** o Tramo vai mandar e-mail antes do lançamento. O convite de equipe e a recuperação de senha estão descritos **como se o e-mail chegasse** (`equipe-adicionar`, `comece-primeiro-acesso`); saíram as frases "o Tramo não manda e-mail" e "peça para a pessoa criar a conta". Os dois artigos têm um comentário no cabeçalho para conferir quando o envio for ligado.
3. **Papéis no projeto:** a regra conferida no código está nos conceitos novos **`conceito-papeis`** (tabela por papel e a hierarquia) e **`conceito-equipe-do-projeto`** (Coordenador × Colaborador, na equipe e fora dela), citados em `equipe-adicionar` e `projetos-equipe`. O `projetos-equipe` explica o **Add Equipe** e o que muda para a pessoa. Achado: fora da equipe, além de ver, a pessoa ainda mexe na própria tarefa, acrescenta arquivos, referências e eletrodomésticos (como qualquer pessoa do escritório), e o Coordenador edita qualquer briefing — descrito como o código faz. **Mudou no Item 292 (c):** fora da equipe, Coordenador e Colaborador só veem — seção 8.
4. **Passo 7:** "Aplicar um Template depois" (botão **Adicionar Template** → janela **Aplicar Template**), além de montar à mão.
5. **Passo 8:** a frase de que Coordenador e Colaborador não veem o projeto foi corrigida pela regra do item 3.
6. **Passo 11:** a seção **Corrigir o ponto** (quem corrige o de quem, pela hierarquia; onde; o que dá para corrigir; o que o Tramo recusa; a marca "manual"/"editado por").
7. **FAQ nova:** `faq-criei-conta-sem-convite` ("Criei uma conta em vez de aceitar o convite").
8. **Dados de demonstração** sem o "DEMO ·", com nomes realistas; tarefas da conta de teste nesta semana; a foto da conta de teste; os 12 lançamentos refeitos com o projeto vinculado (ver `demo_traco_vivo.md`).
9. **Prints** refeitos e `ajuda:conferir` sem erros.
10. **O "?" saiu do cabeçalho** (seção 3.5): "Ajuda sobre esta tela" e "Central de Ajuda" no menu da foto e no "Mais".

### 7.1 Roteiro de teste da revisão (só o que mudou)

| # | Onde | Passo | Esperado |
|---|---|---|---|
| C1 | Computador | Olhe o cabeçalho | Sem o "?"; ao lado do sino, só a foto |
| C2 | Computador, em Equipe | Menu da foto › **Ajuda sobre esta tela** | Gaveta à direita com "Trazer uma pessoa para a equipe"; Esc fecha |
| C3 | Computador | Menu da foto › **Central de Ajuda** | Abre `/ajuda` |
| C4 | Celular (gestão) | **Mais** › fim da lista | Grupo Conta com Configurações, Meu Perfil, Ajuda sobre esta tela e Central de Ajuda; "Ajuda sobre esta tela" abre a gaveta em tela cheia |
| C5 | Celular (Coordenador ou Colaborador) | Menu da foto | As duas opções de ajuda |
| C6 | Central | Busque "papéis" e "equipe do projeto" | Os conceitos novos com as tabelas (rolam dentro do artigo no celular) |
| C7 | Central | Artigo-modelo › **Corrigir o ponto** | A tabela de quem corrige o ponto de quem e o passo a passo |
| C8 | Central | Busque "criei uma conta" | A pergunta frequente nova |
| C9 | Central | equipe-adicionar e comece-primeiro-acesso | O convite descrito como e-mail que chega; sem "o Tramo não manda e-mail" |
| C10 | Central | Passo 7 › "Aplicar um Template depois" | Adicionar Template → janela Aplicar Template |
| C11 | Central, celular | Fim de um artigo com título longo (ex.: conceito-equipe-do-projeto) | "Anterior / Próximo" sem a página rolar de lado |
| C12 | Traço Vivo | Projetos, Clientes, Financeiro | Nenhum "DEMO ·"; os 12 lançamentos com o projeto (o Financeiro da Residência Albuquerque mostra as receitas) |
| C13 | Traço Vivo, conta de teste | Dashboard | Números e gráficos com as 7 tarefas da semana; a foto de pessoa no cabeçalho |

## 8. Rodada do Item 293 (27/10/2026)

Merge da `ajustes-24-10` na `central-ajuda` com o **Item 292 (tela)** e o **Item 293**.

1. **Equipe do projeto** (`conceito-equipe-do-projeto`, `projetos-equipe`): fora da equipe, Coordenador e Colaborador **só veem** as fases e as tarefas. **Corrigido no Item 295 (ajuste 4, 28/10/2026):** arquivos, pastas, referências e eletrodomésticos eles acrescentam, dentro ou fora da equipe, e só não apagam o que não foram eles que puseram. O Coordenador só edita e cria briefing nos projetos em que está na equipe. A tabela "na equipe × fora", o que muda para a pessoa e as perguntas comuns foram atualizados.
2. **Ponto** (`comece-dia-a-dia`, `conceito-papeis`): a regra de **hoje**. O Sócio-administrador não corrige o próprio ponto nem o de outro Sócio-administrador, nem muda a jornada e o valor da hora deles: isso fica com o Sócio Titular. Os dois artigos têm a marca *[CONFERIR APÓS O BLOCO 292-A]*: o bloco proposto no Item 292 muda essa regra quando for gravado. O Sócio Titular corrige o próprio ponto também por **Meu Perfil › Meu Desempenho** (Item 292 a). No `conceito-papeis`, "Editar os briefings" do Coordenador passa a "os da equipe".
3. **Central de Tarefas** (`central-distribuir`):
   - o "A reagendar" com o motivo escrito no cartão (Item 293);
   - nova seção "O que aparece na área de cada pessoa": todas as não concluídas, com data, sem data e a reagendar; Standby com projeto na linha "+ N em Standby";
   - arrastar não agenda: a tarefa entra sem data, e a de Standby vai para "+ N em Standby";
   - uma pergunta comum nova.
4. **Prints:** `central-distribuir/01` e `/02` refeitos com o motivo do "A reagendar". A rodada inteira rodou, para a máscara dar a cada pessoa o mesmo nome fictício dos outros prints. Só esses dois mudaram de verdade; os outros que saíram diferentes por causa da hora e da tarefa do caso 293 voltaram ao que estavam: a saudação "Boa noite" no lugar de "Bom dia" e a contagem "Em Revisão". `ajuda:conferir` sem erros.

### 8.1 Roteiro de teste (só o que mudou)

| # | Onde | Passo | Esperado |
|---|---|---|---|
| C14 | Central | `conceito-equipe-do-projeto` › tabela "Na equipe × fora da equipe" | Fora da equipe: Briefing "só lê (os dois)"; arquivos, pastas, referências e eletrodomésticos "acrescenta; muda e apaga o que acrescentou" (Item 295, ajuste 4) |
| C15 | Central | `projetos-equipe` › "O que muda para a pessoa" | Fora da equipe, só vê; na equipe, acrescenta arquivos, referências e eletrodomésticos |
| C16 | Central | `comece-dia-a-dia` › Corrigir o ponto, e `conceito-papeis` › hierarquia | A regra de hoje para o Sócio-administrador e a linha *[CONFERIR APÓS O BLOCO 292-A …]* |
| C17 | Central | `central-distribuir` | "O que aparece na área de cada pessoa", o arrastar sem agendar e o print com "A reagendar · agendamento terminou em …" |
| C18 | Tramo, Coordenador fora da equipe de um projeto | Abra o projeto pelo botão **Projeto** de uma tarefa dele › Documentos e Arquivos | "Anexar", "Adicionar Item" e "Nova Pasta" aparecem; a lixeira só no que ele pôs; o briefing abre só para ler (Item 295, ajuste 4) |

## 9. Rodada 4 — "A gestão" + manutenção (noite de 28 para 29/10/2026)

Merge da `ajustes-24-10` com os **Itens 295, 296 e 297**. Relatório completo: `docs/ajuda/RELATORIO_RODADA4.md`.

1. **Manutenção (Parte A):** topo da página do projeto (Item 297) em `projetos-pagina`, `projetos-editar`; as janelas do Tramo (Item 296) em `projetos-atas`, `projetos-referencias-eletros`, `comece-categoria-e-template`; o valor da proposta e o aviso em `conceito-ciclo-do-projeto` e `projetos-financeiro`; "Opções do dia" e o menu da foto em `dia-iniciar-encerrar` e `dia-modo-escuro`; a regra de fora da equipe corrigida onde ainda dizia "só leitura"; P07, P11 e P14 fora do PENDENCIAS.
2. **Os 9 módulos da rodada (34 artigos, 40 prints):** Central de Tarefas (1), Cronogramas (2), Briefings (6), Clientes e fornecedores (5), Equipe (7), Escritório (3), Processos e Templates (5), Obra e diário (4), Arquivos (1). `clientes-cadastrar`, `central-distribuir` e `equipe-adicionar` conferidos no código.
3. **Divergências desta planta corrigidas pelo código:** a Obra tem quatro status (Pendente, Em Andamento, Concluído, Impedimento); o fornecedor entra pelas **receitas** (categoria marcada "Vincular a fornecedor em vez de cliente"), não pelas despesas; não existe "ordenar" os Templates; o Colaborador não chega ao quadro do setor; o Escritório não tem aviso discreto no celular; o cronograma do projeto que as pessoas usam é a **aba Cronograma** (a página `/projects/:id/gantt` não tem link); a ficha do cliente não tem rota própria (`/clients/:id` mostra a lista).
4. **Prints:** rodada completa no fim (a máscara dá o mesmo nome a cada pessoa só quando a execução é inteira); `prints.mjs` mascara a leitura do próprio perfil do `AuthContext` pela pessoa da sessão (a conta de teste é "Marina Castelo" também no cabeçalho) e aceita o papel fingido por ali; a foto CC0 `cenas/arquivos/obra-forro.jpg` para a prévia do diário.

### 9.1 Roteiro de teste (só o que mudou)

| # | Onde | Passo | Esperado |
|---|---|---|---|
| C19 | Central | Lateral | Os nove módulos novos, com os artigos na ordem do cabeçalho |
| C20 | Tramo, aba Obra de um projeto | Menu da foto › **Ajuda sobre esta tela** | `obra-etapas`; na aba Arquivos, `arquivos-projeto` |
| C21 | Tramo, Escritório, Processos e Templates, Cronograma Geral, Briefings, Equipe | **Ajuda sobre esta tela** | `escritorio-setores`, `templates-processo`, `cronograma-geral`, `briefings-modelos`, `equipe-adicionar` |
| C22 | Central | `projetos-pagina` › O cabeçalho | O arranjo único (Item 297) e os links de Obra e Arquivos |
| C23 | Central | `clientes-arquivar` › Excluir | O ATENÇÃO: apaga projetos, lançamentos e orçamentos |
| C24 | Central | `obra-etapas` › Antes de começar | Sem roteiro, não há Nova etapa... (Achado 1 do relatório) |
| C25 | Central | `equipe-capacidade` › Quem configura quem | A tabela da regra de hoje (sem o Bloco 292-A) |
| C26 | Central | `briefings-preencher` | Salvar e Fechar × Salvar final |

## 10. Rodada 5 — "O dinheiro" (madrugada de 29/10/2026)

Sem merge novo (a `ajustes-24-10` já estava inteira na `central-ajuda`). Relatório completo: `docs/ajuda/RELATORIO_RODADA5.md`.

1. **Dados de demonstração do dinheiro (Parte A):** 42 lançamentos, 5 categorias principais (+18 subcategorias e itens pelos lançamentos), 2 regras programadas, 2 metas por categoria, 1 fornecedor, 1 anexo e o Valor Contratado dos três projetos de demonstração — tudo pelas telas, no Traço Vivo (`demo_traco_vivo.md`, seção "Rodada 5"). O mês do exemplo é **julho de 2026** (sem sobras de teste). As sobras de teste do escritório estão listadas lá, sem mexer.
2. **Módulo "Financeiro e relatórios" (23 artigos, 22 prints) e "Métricas" (2 artigos, 1 print):** `financeiro-quem-ve`, `-comecar`, `-painel`, `-receitas`, `-despesas`, `-pago-recebido`, `-editar-lancamento`, `-anexos`, `-programados`, `-orcamento-metas`, `-categorias`, `-fornecedores`, `-valor-contratado`, `-relatorios`, `-fluxo-de-caixa`, `-a-receber-a-pagar`, `-dre`, `-relatorios-receitas`, `-relatorios-despesas`, `-relatorios-orcamento`, `-margem`, `-celular`, `-perguntas`; `metricas-visao`, `metricas-como-conta`. Diferenças para a tabela da seção 1.2.12: o `financeiro-orcamento-metas` da planta virou dois (`-programados` e `-orcamento-metas`); `financeiro-relatorios` virou quatro (a página e os três grupos) mais os dois relatórios de todos os planos à parte; entraram `-quem-ve`, `-fornecedores`, `-valor-contratado`, `-celular` e `-perguntas`, pedidos pela rodada.
3. **Divergências desta planta corrigidas pelo código:** a página Orçamento não tem abas de metas (duas seções); o seletor Recebido/A Receber/Todos existe só em três relatórios; a DRE e o Fluxo de Caixa usam a data do pagamento, o resto a data de vencimento; não há exportação em planilha (o artigo diz "ainda não disponível").
4. **Artigos antigos ligados:** `projetos-financeiro`, `conceito-categorias` (os dois galhos do projeto), `fornecedores`, `clientes-cadastrar` (P08 resolvida), `conceito-dia-e-cronometro` (a conta exata do Aproveitamento, Capacidade e Saldo) e `equipe-desempenho` (Capacidade utilizada corrigida: horas em tarefas, não de ponto).

### 10.1 Roteiro de teste (só o que mudou)

| # | Onde | Passo | Esperado |
|---|---|---|---|
| C27 | Central | Lateral | Os módulos "Financeiro e relatórios" (23 artigos) e "Métricas" (2), na ordem do cabeçalho |
| C28 | Central | `financeiro-dre` › Exemplo | A conta de julho de 2026 fecha em R$ 73.254,65; abra Financeiro › Relatórios › DRE no Traço Vivo e confira a coluna Jul |
| C29 | Tramo, Financeiro › Relatórios | Fluxo de Caixa, linha Julho | R$ 110.562,45 / R$ 52.307,80 / R$ 58.254,65 / R$ 213.564,65 (`financeiro-fluxo-de-caixa`) |
| C30 | Tramo, Financeiro › Despesas, OUT | Caixinha Pago de um lançamento Auto vencido (se houver) | A pergunta "Pago hoje … ou na data prevista …?" (`financeiro-pago-recebido`) |
| C31 | Tramo, Financeiro, Receitas, Despesas, Categorias, Orçamento, Relatórios, Métricas | Menu da foto › **Ajuda sobre esta tela** | `financeiro-comecar`, `financeiro-receitas`, `financeiro-despesas`, `financeiro-categorias`, `financeiro-programados`, `financeiro-relatorios`, `metricas-visao` |
| C32 | Central | `financeiro-quem-ve` | A tabela por papel e por plano |
| C33 | Central | `equipe-desempenho` › Os indicadores do mês | Capacidade utilizada = horas em tarefas ÷ capacidade (corrigido) |

## 11. Manutenção dos Itens 298 a 301 (noite de 31/10/2026)

Merge da `ajustes-24-10` com os **Itens 298 (Financeiro), 299 (exclusões e horas), 300 (telas) e 301 (ajustes)** e o diagnóstico do Item 302. Relatório completo: `docs/ajuda/RELATORIO_MANUTENCAO_298_301.md`.

1. **Financeiro (Item 298):** os 23 artigos do módulo reescritos pela regra única das datas (pagos pela data do pagamento; pendentes pelo vencimento), o Fora da DRE à parte, as metas sem o programado, a projeção prudente, a linha rápida nova, as séries, a lista **Programações**, as categorias (Grupo na DRE obrigatório, a linha da DRE da pessoa, Distribuição de lucros), o fornecedor nas despesas e os 13 relatórios com o seletor Pagos / Pendentes / Todos. P15 e P16 fora do PENDENCIAS.
2. **Exclusões e horas (Itens 299 e 301):** tarefa, série, projeto, setor e cliente; pasta com arquivos; pessoa arquivada sem acesso e as tarefas dela no Backlog; as janelas vermelhas.
3. **Telas (Itens 300 e 301):** Central (filtros, Carga, ↻, três grupos do Backlog), cronogramas só leitura com planejado × realizado, Obra (primeira etapa, Previsto, Atrasada), Arquivos, Clientes, Equipe, Processos e Templates (Duplicar, só leitura, roteiros, funil com setas), Briefings (snapshot do modelo, Salvar final, dormitório-modelo, aprendidas), Escritório (Setor, primeira coluna, séries num cartão) e Projetos no celular.
4. **Código da Central:** "Ajuda sobre esta tela" passa a ler `?view=` (R4-19): a aba Cronograma abre `cronograma-projeto`; Histórico e Horas, os artigos deles.
5. **Prints:** a rodada inteira refeita (a máscara dá o mesmo nome fictício a cada pessoa só na execução completa); dois prints novos (`cronograma-projeto/01-cronograma`, `obra-etapas/03-primeira-etapa`). O `prints.mjs` passou a impor o modo de cor da cena na leitura de `user_preferences` (a conta de teste guarda "Escuro" e a primeira rodada saiu toda escura) e o `clicarTexto` aceita `aria-label`/`title` quando o botão só tem ícone (o "+" de Novo Projeto no celular). Cenas pelo código de hoje: linha rápida de Despesas com a coluna Fornecedor e a categoria por Enter; o galho de Categorias pelo `aria-label`; a internet de 10/10 fingida como programada (`a7cb60f6…`); o setor Comercial (apagado nos testes de 31/10) fingido na leitura; o briefing de teste da Loja Aurora fora da lista; o desempenho no mês anterior e o Calendário na semana de 25–31/10 quando a rodada cai no começo do mês; a linha rápida de Receitas com o projeto antes do cliente/fornecedor.
6. **Divergências desta planta corrigidas pelo código:** o cronograma do projeto e o Geral não têm mais Edição Liberada (só leitura); a primeira etapa de obra se cria à mão; a página dos modelos se chama Processos e Templates; as repetições de uma tarefa de setor ficam no setor; o Gerente não exclui clientes, projetos nem fornecedores (arquiva); fornecedor entra também nas despesas.

### 11.1 Roteiro de teste (só o que mudou)

| # | Onde | Passo | Esperado |
|---|---|---|---|
| C34 | Tramo, projeto › Processos › Cronograma | Menu da foto › **Ajuda sobre esta tela** | `cronograma-projeto` (antes abria a página do projeto); em Histórico e Horas, `projetos-historico` e `projetos-horas` |
| C35 | Central | `financeiro-painel` › A regra das datas | Pagos pela data do pagamento; pendentes pelo vencimento; a tabela "O que cada número conta" |
| C36 | Tramo, Financeiro › Relatórios › Fluxo de Caixa | Linha Julho | 110.562,45 / 37.307,80 / 73.254,65 / −15.000,00 / 58.254,65 / 140.064,65; Dinheiro em Caixa Final = Saldo Atual (286.526,25) |
| C37 | Central | `financeiro-programados` › A lista Programações | Em andamento / Concluída / Encerrada e "Encerrar a programação" |
| C38 | Central | `projetos-perdida-arquivar-excluir` e `equipe-arquivar` | Excluir só sem horas e só para os sócios; a pessoa arquivada perde o acesso e as tarefas vão para o Backlog |
| C39 | Central | `cronograma-projeto` | Só leitura; barra clara = planejado, barra cheia = realizado; o print novo |
| C40 | Central | `obra-etapas` | A primeira etapa à mão (print novo), Previsto e Atrasada |
| C41 | Central | `arquivos-projeto` › Excluir uma pasta | Pasta com arquivos sai com "excluir" digitado; Coordenador e Colaborador só a pasta deles |
| C42 | Central | `templates-funil` | Setas ↑↓; renomear leva as propostas; excluir pergunta o destino |
| C43 | Central | `briefings-preencher` e `briefings-ler-imprimir` | Salvar final volta à leitura; a leitura respeita o modelo; Voltar para Documentos |
| C44 | Central | `central-filtros` | Fazendo/Travado, Carga pelas horas, ↻, os três grupos do Backlog |
| C45 | Central | PENDENCIAS | Sem P10, P15 e P16; a seção "Para o futuro" com F01–F03 |

## 12. Rodada 6 — "O comercial, o portal e as perguntas" + manutenção dos Itens 302 e 303 (noite de 02/11/2026)

Merge da `ajustes-24-10` (`1622487`) com o **Item 302 (briefing × "Eletros e mobiliário" e um briefing por projeto, com os ajustes dos testes do Pedro e o kit banheiro pelo que está marcado)** e o **Item 303 (Receitas com fornecedor e projeto juntos, abas no singular, excluir fornecedor com uma pergunta)**. Relatório completo: `docs/ajuda/RELATORIO_RODADA6.md`.

1. **Item 303 (Parte B):** `financeiro-receitas` e `financeiro-fornecedores` (fornecedor **e** projeto na mesma linha da comissão; o Enter no Projeto pega o digitado), `financeiro-relatorios` e `financeiro-relatorios-despesas` (Despesa por Categoria / Item / Projeto no singular; o cadeado "Meta e % da Meta"), `fornecedores` (excluir: uma pergunta só, "Fornecedor em uso"; só os sócios), `projetos-perdida-arquivar-excluir` ("Abrir o projeto" chega com o Recolher destacado) e `cronograma-projeto` (◀ Hoje ▶ também no projeto).
2. **Item 302 (Parte C):** dois artigos novos — `projetos-eletros-do-briefing` (o card por cômodo e família, "Sem cômodo", Já possui, do/fora do briefing, Dividir, a quantidade à mão e "Voltar ao automático", Apagados aqui · Trazer de volta, Trazer itens do briefing) e `briefings-kit-banheiro` (a lista sugerida, "Aparece quando", a quantidade por peça, modelos antigos vazios) — e os de briefing reescritos: `briefings-o-que-e` (Banheiro privativo; um briefing por projeto), `briefings-criar` (a janela "já tem briefing"), `briefings-preencher` (já possui, lugares digitados → cadeiras e banquetas, Banheiro e Suíte de serviço, closet e banheiro como grupos, o Banheiro de apoio da gourmet, a pergunta do lavatório externo, a sincronia ao sair pelas quatro saídas), `briefings-ler-imprimir` (o clique que abre o item; a impressão sem clique), `briefings-modelos` (família do item personalizado; o Kit banheiro), `projetos-referencias-eletros` e `projetos-documentos` (o card novo; várias fotos, capa e colar imagem), o portal (`portal-o-que-o-convidado-ve`: o cliente vê o card e não divide; o construtor não tem Documentos) e `equipe-capacidade` (o aviso "Valor/hora não configurado"). "Banheiro padrão" não aparece mais em artigo nenhum. A tela do Item 292 está desligada e não é citada.
3. **Rodada 6 (Parte D):** 33 artigos novos — Pipeline e propostas (`pipeline-visao`, `propostas-rapida`, `propostas-pagina`, `propostas-pre-dimensionamento`, `propostas-fechar-contrato`, `propostas-perdida`), Portal (`portal-o-que-e`, `portal-convidar`, `portal-aceitar-convite`, `portal-o-que-o-convidado-ve`), Configurações (`config-logo`, `config-tema`, `config-assinatura`), Planos (`planos-comparar`, `planos-cadeado`, `planos-teste-carencia`, `planos-limites`) e as 16 perguntas previstas nesta planta (`faq-esqueci-a-senha` … `faq-logo-sumiu-no-escuro`), ao lado de `faq-criei-conta-sem-convite`. Os planos entram só pelas funções (sem preço); a troca de plano manda falar com o suporte (P18).
4. **Dados de demonstração (Parte A):** a proposta aberta **Casa Caldeira — Alphaville** (cliente Mariana e Felipe Caldeira, etapa Elaboração, R$ 42.000,00, pré-dimensionamento preenchido) e o briefing da Residência Albuquerque enriquecido para o card "Eletros e mobiliário" nascer (37 itens em 4 cômodos) — tudo pela tela, no Traço Vivo (`demo_traco_vivo.md`, seção "Rodada 6"). Nada apagado; o setor Comercial não foi recriado; a aparência da conta de teste já estava em Claro.
5. **Prints:** 203 prints na rodada inteira refeita; os novos do portal, da proposta, da licença e do cadeado são fingidos só na leitura (convidada, convite, teste grátis, override de plano) — o `prints.mjs` passou a responder também gravações fingidas (POST/PATCH/rpc) sem chegar ao banco e a tirar de todo print a barra "Modo de teste" e o botão "Testar plano" (só de desenvolvimento).
6. **PENDENCIAS:** P17 (somente leitura no banco), P18 (plataforma de assinatura e preços), P19 (exportação) e P20 (recuperar o que foi excluído) novas; P01, P02, P03 e P12 com os artigos novos; **F03 resolvida** (o Item 302 virou artigo).

### 12.1 Roteiro de teste (só o que mudou)

| # | Onde | Passo | Esperado |
|---|---|---|---|
| C46 | Central | `briefings-o-que-e` e `briefings-preencher` | "Banheiro privativo" (nenhum "Banheiro padrão"), um briefing por projeto, a caixinha "já possui", os lugares digitados que viram cadeiras e banquetas, a pergunta do lavatório externo |
| C47 | Tramo, Residência Albuquerque › Documentos | **Criar briefing** | A janela "Este projeto já tem briefing" com **Abrir**; em Briefings › Usar Modelo, o cliente com "· já tem briefing" |
| C48 | Central + Tramo | `projetos-eletros-do-briefing`; Residência Albuquerque › Documentos › **Eletros e mobiliário** | 4 cômodos (Cozinha, Sala de jantar, Banheiro social, Suíte principal · Banheiro), Geladeira e Cristaleira com **Já possui**, Torneira e Toalheiro de rosto ×2 na suíte; **Dividir** abre a janela; as fotos no lápis |
| C49 | Central + Tramo | `briefings-kit-banheiro`; Briefings › modelo padrão › **Personalizar** › Privativo › Kit banheiro | A lista sugerida com **Aparece quando** e a quantidade por peça; Voltar sem salvar |
| C50 | Central | `briefings-ler-imprimir` | O clique num item da leitura abre a janela; "(já possui)"; a impressão sem clique |
| C51 | Central + Tramo | `financeiro-receitas`; Receitas › linha vazia › Comissões de fornecedores | Fornecedor **Marcenaria Horizonte** (Enter) e projeto **Cobertura Bosque Alto** (Enter) ficam juntos (o teste 20 da manutenção de 31/10 agora passa); nada gravado se não der ✓ |
| C52 | Central | `financeiro-relatorios-despesas` e `fornecedores` | "Despesa por Categoria/Item/Projeto" no singular; excluir fornecedor com uma pergunta ("Fornecedor em uso"), só os sócios |
| C53 | Central | `cronograma-projeto` | ◀ Hoje ▶ na aba Cronograma do projeto |
| C54 | Central + Tramo | `pipeline-visao` … `propostas-perdida`; Pipeline › Propostas | **Casa Caldeira — Alphaville** na Elaboração; Perdidas › Proposta Dumont; a página da proposta com a régua, o Pré-dimensionamento, R$ 42.000,00 e **Fechar Contrato** (abrir e Cancelar — não ativar) |
| C55 | Central + Tramo | `portal-convidar`; projeto › **Convidar** | A janela Acessos Externos com Clientes 0/2 e Construtores 0/1; fechar sem enviar |
| C56 | Central + Tramo | `config-assinatura`; Configurações › Assinatura (só o Titular) › menu da foto › **Ajuda sobre esta tela** | Abre `config-assinatura`; Dados da Empresa › Alterar logo abre a janela de ajuste (Cancelar) |
| C57 | Central + Tramo | `planos-cadeado`; (só em desenvolvimento) Testar plano › Basic › Cronograma Geral | A página trancada com **Conhecer os planos**; o cadeado no menu; **Sair do teste** |
| C58 | Central | A seção **Perguntas frequentes** | 17 perguntas, `faq-criei-conta-sem-convite` primeiro; `faq-esqueci-a-senha` com o aviso de que o e-mail ainda depende do envio (P01) |
| C59 | Central | PENDENCIAS | P17–P20 novas; sem F03; `npm run ajuda:conferir` → 0 erros |
