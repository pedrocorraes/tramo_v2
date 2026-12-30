# Rotas da API

> Todas as rotas da `tramo-api`, por domínio, com quem pode chamar e o que cada uma devolve. Base: `/api/v1` (a de saúde é `GET /api/health`). Respostas no envelope `{ success, data }` ou `{ success: false, error, code }`; o que cada erro significa está em [DECISOES.md](DECISOES.md) (regras 5, 15 e 22). Quem pode o quê, por papel: [PERMISSOES.md](PERMISSOES.md).

## Autenticação, conta e plano
| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/health` | público | banco, cache; 503 se o banco não responde |
| _limite por IP_ | — | `register`, `login`, `verify-email`, `resend-confirmation`, `forgot-password`, `reset-password`, `team-invitation` e `team-invitation/accept`: `tramo.auth_ip_limit` pedidos por minuto (padrão 30), em **dois contadores**: o `login` e o resto. Errar o login até o limite não barra o `forgot-password`, que é a saída do bloqueio da conta. Acima disso: 429 `RATE-LIMIT` com `Retry-After` e a mensagem "Muitas tentativas a partir desta rede. Tente de novo em N segundos." |
| `POST /api/v1/auth/register` | público | `{ email, password, name? }` → 201 com `{ user, session, email_confirmation_required }`. Cria `auth.users`; o gatilho cria escritório, perfil `owner` e categorias (ou **adota o convite de equipe**). Com confirmação exigida (padrão), `session` é `null` e sai um e-mail com o link E-mail com conta **ainda não confirmada**: 201 de novo, com a senha nova e um link novo (o anterior deixa de valer); conta confirmada: 409 `AUTH-EMAIL-EXISTS` |
| `POST /api/v1/auth/verify-email` | público | `{ token, password }` (o token do link e a senha do cadastro) → 200 `{ verified, email }`. Sem senha: 400 `AUTH-CONFIRM-PASSWORD`; senha errada: 400 `AUTH-WRONG-PASSWORD` e o token continua valendo. Uso único; depois disso o login entra |
| `POST /api/v1/auth/resend-confirmation` | público | `{ email }` → **200 sempre igual**; reenvia o link se a conta existe e não confirmou (no máximo 1 por minuto, 5 por hora) |
| `POST /api/v1/auth/login` | público | `{ email, password }` → sessão. Erro genérico igual para senha errada e e-mail desconhecido; `403 AUTH-EMAIL-NOT-CONFIRMED` só depois de a senha estar certa. 10 senhas erradas em 60 s trancam a **conta** (15 min, depois 1 h, depois 24 h no mesmo dia): a tentativa que tranca e as seguintes dão `429 AUTH-004` com a mensagem curta "Por segurança, sua conta foi bloqueada pela Nª vez por excesso de tentativas e será liberada às HH:MM." (HH:MM no fuso `tramo.timezone`) e `data: { tier, locked_until }` (`locked_until` em ISO UTC: o front mostra no fuso do aparelho). Também quando o limite por IP do login estoura com a conta bloqueada. Na que tranca, a dona da conta recebe um e-mail "(Nº bloqueio)" com o horário no fuso configurado seguido de `tramo.timezone_label` (padrão "horário de Brasília"), a duração, a regra do próximo bloqueio e um link de redefinição (`/reset-password`), que destranca na hora e zera a contagem |
| `POST /api/v1/auth/refresh` | público | `{ refresh_token }` → sessão nova; o refresh usado deixa de valer (rotação) |
| `POST /api/v1/auth/logout` | opcional | `{ refresh_token }` opcional no corpo. Revoga o access token do Bearer **e** o refresh token do corpo; idempotente |
| `POST /api/v1/auth/forgot-password` | público | `{ email }` → **200 sempre igual**; manda o link de redefinição (1 h) se a conta existe e está ativa |
| `POST /api/v1/auth/reset-password` | público | `{ token, password }` → 200. Define a senha, **confirma o e-mail**, derruba **todas** as sessões e destranca a conta |
| `GET /api/v1/auth/team-invitation?token=` | público | o link do e-mail de convite de equipe (`/team-invite?token=`) → 200 `{ email, full_name, office_name, role_label }`. Não gasta o link. 400 `AUTH-INVITE-INVALID` se o link não existe, foi usado ou venceu (`tramo.invite_token_ttl_s`, padrão 7 dias), ou se o convite foi excluído, arquivado ou já aceito |
| `POST /api/v1/auth/team-invitation/accept` | público | `{ token, password, full_name? }` → 200 + **sessão**. Cria a conta com o e-mail do convite **já confirmada** (o link prova a caixa), o gatilho adota o perfil pendente e a pessoa entra. Se o e-mail já tinha cadastro por `/register` sem confirmar, aquela conta recebe a senha do aceite. Senha fraca não gasta o link. Uso único |
| `PUT /api/v1/me/password` | logado | `{ current_password, new_password }` → 200 + sessão nova; as outras sessões caem |
| `GET /api/v1/me` | logado | perfil e escritório, **lidos pela RLS** |
| `GET /api/v1/me/plan` | logado | plano efetivo (`get_office_plan`, a função do banco que o front já usa). Desde a 015 traz também `plan_name`, `plan_version`, `managed_by` (`manual` ou `platform`), `billing_cycle` e `cancels_at` |
| `GET /api/v1/me/session` | logado | como o **banco** vê a requisição (`current_user`, `auth.uid()`, papel): prova de identidade e ajuda de depuração |

## Equipe, escritório, preferências e notificações (fatia 2.2b)

Tudo "logado". A coluna **Quem** mostra a regra do **servidor** (`TramoPermissionsU.pas`); onde diz "banco", quem decide são as
policies e as guardas do Postgres. O escritório e a pessoa são **sempre os do token**: não existe id de escritório no corpo
nem na URL.

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/v1/team/members` | todos | perfis ativos do escritório (alimenta os seletores de responsável) |
| `GET /api/v1/team/count` | todos | `{ count }` de usuários que contam no plano (ativos e pendentes, sem `client`) |
| `GET /api/v1/team/archived` | owner, admin, manager | perfis arquivados (aba Arquivados da tela de Equipe, rota manager+) |
| `GET /api/v1/team/archived?basic=1` | qualquer pessoa do escritório | arquivados só com `id, email, full_name, avatar_url, role, office_id, is_active, archived_at` (tarefas, horas e avatares de quem saiu, como a RLS de `profiles` sempre mostrou) |
| `GET /api/v1/team/members/{id}` | todos | um perfil (a RLS entrega o próprio ou do mesmo escritório; senão 404) |
| `PATCH /api/v1/team/members/{id}` | banco | `full_name, avatar_url, phone, data_nascimento, work_capacity, valor_hora, dias_trabalho, exit_warning_enabled, exit_warning_interval_min, pode_corrigir_ponto`. Campo fora da lista = 400 |
| `PUT /api/v1/team/members/{id}/role` | banco | `{ role }` (só owner/admin; nunca o próprio; o escritório não fica sem owner) |
| `POST /api/v1/team/members/{id}/archive` · `/reactivate` | banco (hierarquia) | arquivar tira o acesso **na hora** e encerra os refresh tokens |
| `DELETE /api/v1/team/members/{id}` | banco (hierarquia) | **só convite pendente**, pela função `excluir_convite` (`?novo_responsavel=` recebe as tarefas e os itens; ver "Versão do v1 de 13/12/2026"); quem tem conta se arquiva |
| `GET /api/v1/team/members/{id}/role-changes?limit=5` | banco | rastro das trocas de papel |
| `POST /api/v1/team/invitations` | banco (hierarquia: owner qualquer papel, admin manager/team/member, manager team/member) | `{ email, role, full_name? }` → 201 + perfil pendente **e e-mail de convite** com o botão "Aceitar convite" (link de uso único para `/team-invite?token=`, ver `auth/team-invitation`). 409 `TEAM-EMAIL-EXISTS` se o e-mail tem convite **pendente** em qualquer escritório, ou conta **em uso** (perfil ativo em qualquer escritório, ou conta sem perfil, como o convidado do portal). Arquivado **neste** escritório: **200** (não 201) com o mesmo perfil reativado e o papel do convite, e o e-mail "Seu acesso foi liberado" (botão para `/login`, a senha é a de sempre). Arquivado em **outro** escritório: 201 com um perfil **novo** (id novo); no aceite a conta antiga é desativada (`deleted_at`) e nasce outra, e o perfil arquivado de lá fica só como histórico |
| _avisos por e-mail_ (03/11) | — | `transfer-ownership` com sucesso: e-mail para quem recebeu ("Você agora é Sócio do …") e para quem transferiu ("Você transferiu a propriedade do …", com o papel novo). `members/:id/archive` com sucesso: e-mail para o(s) Sócio(s) ativo(s) do escritório, com quem arquivou, quem foi e quando. Datas no fuso `tramo.timezone`, com `tramo.timezone_label`. Falha no envio vai para o log e não desfaz a ação |
| `POST /api/v1/team/members/:id/reactivate` (regra a mais) | — | 409 `TEAM-ACCOUNT-RETIRED` se a conta desse perfil foi desativada porque a pessoa aceitou convite de outro escritório |
| `POST /api/v1/team/transfer-ownership` | owner (banco) | `{ new_owner_id, my_new_role }` → função `transfer_ownership` |
| `GET /api/v1/team/presence` | owner, admin, manager | "Equipe agora": dia, cronômetro e tarefas em andamento (o "hoje" é o fuso `tramo.timezone`) |
| `GET /api/v1/team/birthdays` | todos | `{ team, clients, projects }`; clientes e projetos só para owner/admin/manager |
| `GET` · `PATCH /api/v1/office` | banco (PATCH: owner, admin) | `name, cnpj, address, logo_url, primary_color (#RRGGBB), role_labels` |
| `GET` · `PUT /api/v1/office/business-hours` | PUT: owner, admin, manager | `{ start_hour, end_hour }` (padrão 8 e 20) |
| `GET /api/v1/office/member-colors` · `PUT`/`DELETE …/{profileId}` | escrita: owner, admin, manager | cor (`hue` 0 a 360) de cada pessoa no calendário |
| `GET`/`POST /api/v1/office/sectors` · `GET`/`PATCH`/`DELETE …/{id}` | escrita: owner, admin, manager | setores; `DELETE ?mode=keep_tasks\|cascade` (obrigatório) numa transação só |
| `GET`/`POST /api/v1/office/sectors/{id}/columns` · `DELETE /api/v1/office/sector-columns/{id}` | escrita: owner, admin, manager | colunas do setor |
| `GET`/`PATCH /api/v1/me/preferences/{secao}` | a própria pessoa | seção livre (`calendar`, `daily`, `appearance`, `hoursReview`…); PATCH **mescla** numa instrução só |
| `GET`/`PUT /api/v1/me/task-center-order` · `GET /api/v1/me/exit-warning` | a própria pessoa | ordem da Central de Tarefas; aviso ao sair |
| `GET /api/v1/notifications?limit=20` · `GET …/unread-count` | a própria pessoa | já com nome de quem agiu, do projeto e dos responsáveis citados |
| `POST /api/v1/notifications/{id}/read` · `POST …/read-all` · `DELETE …/read` | a própria pessoa | marcar como lida / todas / apagar as lidas |

## Clientes, projetos e propostas (fatia 2.3)

Contrato com as **colunas do banco** (snake_case); a conversão do formato antigo do front (`nomeCompleto`, `endereco{}`, `clienteId`...)
fica no adaptador da Fase 3. Onde a coluna "Quem" diz "banco", decidem as policies; os nomes das regras do servidor estão em
[PERMISSOES.md](PERMISSOES.md).

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/v1/clients?include_archived=` | todos | clientes por nome, cada um com `projects` (quantos projetos tem) |
| `POST` · `PATCH /{id}` · `DELETE /{id}` `/api/v1/clients` | owner, admin, manager | CPF, CNPJ, telefone e CEP guardados só com dígitos; arquivar = `PATCH {archived:true}`; CPF/CNPJ repetido no escritório = `409 DUP-CPF`/`DUP-CNPJ` |
| `GET /api/v1/clients/project-summaries` · `/{id}/active-projects` | todos | o que a tela Clientes usa para separar Ativos, Leads e Antigos; aviso antes de arquivar |
| `GET`/`PUT /api/v1/office/crm-funnel` | PUT: owner, admin, manager (banco) | etapas do funil (as 6 padrão se nunca salvou) |
| `GET /api/v1/projects?include_lost=&mine=` | todos | projetos mais novos primeiro, com `client` e `category` juntos; `mine=true` só os da equipe do projeto |
| `GET /api/v1/projects/{id}` | todos (RLS) | com `client`, `category` e `template_name`; o convidado ativo do portal também enxerga o dele |
| `POST /api/v1/projects` | owner, admin, manager | **uma transação só**: projeto, data de início (meia-noite no fuso do escritório), margem esperada, fases/tarefas/checklists do modelo e a Geral; depois (melhor esforço) as categorias financeiras `categoria / cliente / PROJETO` |
| `PATCH /api/v1/projects/{id}` | owner, admin, manager e team (`rlProjectsEdit`, desde 16/11/2026) | `title` (espelha em `nome_project`), cliente, categoria, modelo, status, etapa, orçamento, equipe, `archived`, `lost`...<br>• **O Coordenador (team)** edita as informações do projeto (Item 306). O que é só da gestão (arquivar, perdido, status, funil, cliente, categoria, Valor Contratado, margem, modelo) a guarda `guard_projects_gestao_columns` recusa com 422 `so_gestao` e a mensagem do banco.<br>• **`current_column_id` sozinho** (o Kanban pessoal move o projeto) fica sem regra extra e a policy decide: desde o Item 305 o Colaborador não altera o projeto e recebe 404, e a tela segue sem erro, como no v1 |
| `DELETE /api/v1/projects/{id}` | owner, admin, manager | |
| `GET`/`POST /api/v1/projects/{id}/columns` · `DELETE /api/v1/project-columns/{id}` | banco | fases; apagar fase com tarefa ou a Geral = `422` com a mensagem do banco |
| `GET /api/v1/projects/{id}/structure` · `POST …/apply-template` | apply: owner, admin, manager | `{phases, tasks}`; aplicar o modelo numa transação só |
| `GET`/`POST …/team` · `DELETE …/team/{userId}` · `GET /api/v1/me/team-projects` | banco | "Add Equipe": só owner/admin/manager mudam; só `team` e `member` entram (gatilho) |
| `GET`/`POST /api/v1/projects/{id}/meetings` · `PATCH`/`DELETE /api/v1/project-meetings/{id}` | banco | atas: quem está na equipe cria; manager+ e o autor mudam |
| `GET …/open-phase-tasks` · `POST …/recolher` · `GET …/open-recolhimento` · `POST …/reabrir` | banco (funções) | recolher/reabrir com a mensagem da função do banco (`403`, `404`, `422`) |
| `GET`/`PUT /api/v1/projects/{id}/proposal` · `POST …/proposal/close` · `GET …/proposal/close-preview` | owner, admin, manager | decisão do Pedro (16/10/2026); PUT grava só os campos enviados, `closed_at` nunca; fechar é uma vez só (`409 CONTRACT-CLOSED`) |
| `GET …/proposal-state` · `GET /api/v1/proposals/status?project_ids=` · `/overview` | todos | situação (sem o conteúdo) para o quadro e para esconder proposta de quem não vê |
| `GET /api/v1/project-lookups/title-exists?title=&exclude_id=` · `GET /api/v1/project-templates` · `…/{id}/phase-count` | todos | nome repetido (sem diferenciar caixa, só não arquivados); modelos ativos que o escritório não escondeu |

## Tarefas (fatia 2.4a)

Quem pode o que é do **banco** (D10 e `can_edit_task()`): a API herda e só acrescenta que projeto, fase e responsável enviados têm que ser
**do escritório** (sem isso um uuid de outro escritório entraria na tarefa). `office_id` e `user_id` são sempre os do token.

| Rota | O que faz |
|---|---|
| `GET /api/v1/task-overview` | `{ tasks, checklist_items }` do escritório de uma vez (calendário, central, kanban pessoal): com projeto, fase/setor, seguidores e colaboradores; status normalizado; sem projeto arquivado; em projeto "Em Obra" só a Geral; sem limite de 1000 linhas |
| `GET /api/v1/tasks?project_id=` · `GET /api/v1/tasks/{id}` | tarefas do projeto por `order_index`; uma tarefa |
| `POST /api/v1/tasks` | `content` obrigatório; nasce `todo`; vai para o fim da fase; `status`, `task_status` e `completed` andam juntos |
| `PATCH /api/v1/tasks/{id}` | a mesma regra do front: `completed` ⇄ `done`; `completed_at` carimbado pelo servidor (o enviado é ignorado); projeto e autor não mudam; `null` limpa o campo (inclui `card_color`) |
| `DELETE /api/v1/tasks/{id}` | a série de repetições passa para a próxima **pelo gatilho do banco** (`fn_task_recurrence_handoff`); sem como passar, `422` e nada é apagado |
| `POST /api/v1/tasks/reorder` | `{ updates: [{ id, order_index, column_id? }] }` — **tudo ou nada** (o front de hoje faz N chamadas em paralelo e deixa a lista pela metade) |
| `PUT /api/v1/tasks/{id}/revision-count` | auditoria (`task_status_history`) e contador **na mesma transação**; o valor antigo vem do banco |
| `POST /api/v1/tasks/{id}/duplicate` | só tarefa avulsa; mesma hora e duração em outra data (UTC), com o checklist |
| `GET`/`POST /api/v1/tasks/{id}/checklist` · `POST …/checklist/reorder` · `PATCH`/`DELETE /api/v1/checklist-items/{id}` | itens nascem com autor e escritório; marcar = `completed` + `status` juntos; o responsável do item marca o dele (policy) |
| `GET`/`PUT`/`POST /api/v1/tasks/{id}/collaborators` · `DELETE …/{userId}` | `PUT { user_ids }` substitui todos **numa transação** (se não puder, nada muda) |
| `GET`/`POST /api/v1/tasks/{id}/comments` · `PATCH`/`DELETE /api/v1/task-comments/{id}` | só o autor altera e apaga (nem o owner) |
| `GET`/`POST`/`DELETE /api/v1/tasks/{id}/time-blocks` · `PATCH`/`DELETE /api/v1/time-blocks/{id}` · `DELETE /api/v1/time-blocks?ids=` · `GET /api/v1/time-blocks/last-ends?task_ids=` | agendamentos adicionais; o selo "Atrasado" lê o fim do último de cada tarefa |

## Cronômetro, ponto do dia, histórico e estimativa (fatia 2.4b)

Quem pode o que é do **banco**: `task_time_logs_*` (só manager+, o responsável e a equipe ligam; só o dono ou manager+ mexe; cronômetro aberto
dos outros só manager+ enxerga), `guard_work_shifts` (sobreposição, futuro, hierarquia; **só o owner ajusta o próprio ponto manual**: quem não é
owner só fecha o próprio período aberto) e os índices de um período aberto e de um cronômetro aberto por pessoa. A API acrescenta que tarefa e
pessoa são **do escritório** e que "hoje" é o dia no fuso do escritório (`tramo.timezone`, padrão `America/Sao_Paulo`).

| Rota | O que faz |
|---|---|
| `GET /api/v1/time-logs?task_id=` · `GET …/summary?task_id=` · `GET …/active?task_id=` | registros da tarefa (com a pessoa e quem lançou/editou), soma e "há hora lançada", e o meu cronômetro aberto nela |
| `GET /api/v1/time-logs/open` · `GET …/header-task?since=&dismissed=` | meus cronômetros abertos (título, status e projeto da tarefa) e a tarefa pausada que fica no cabeçalho |
| `POST /api/v1/time-logs/start { task_id }` | **uma transação**: acha o que já está ligado, pausa os outros (e avisa quais), abre este e liga o dia (retoma a pausa ou inicia). Idempotente para a mesma tarefa. `409 TIMER-NEEDS-REVIEW` se o outro cronômetro está "longo" (mais de 8 h ou de outro dia): nada é pausado às cegas. `403 TIMER-NOT-ALLOWED`, `422` se a tarefa está concluída. Se a parte do dia falhar, o cronômetro fica (savepoint) e a resposta diz `day.action = failed` |
| `POST /api/v1/time-logs/{id}/stop { adjusted_minutes? }` | pausa; idempotente (parar o que já parou devolve o registro) |
| `POST /api/v1/time-logs` · `PATCH`/`DELETE …/{id}` | lançamento manual (meio-dia no fuso do escritório, até 1440 min; `user_id` opcional para lançar por outra pessoa, o banco decide); editar mantém o início se o dia local não muda |
| `GET /api/v1/day` | `{ state: none, working, paused ou ended, shift, worked_before_ms, last_ended_at }` do dia, no fuso do escritório |
| `GET /api/v1/work-shifts?user_id=&from=&to=` | períodos de ponto cujo início cai no intervalo (a própria pessoa, ou manager+ de qualquer uma) |
| `POST /api/v1/work-shifts` | `{}` inicia o dia (idempotente: devolve o período aberto); com `started_at`/`ended_at` é ponto manual (a guarda do banco decide quem pode) |
| `PATCH /api/v1/work-shifts/{id}` · `DELETE …/{id}` | fechar (saída/pausa), reabrir (`ended_at` e `ended_reason` nulos), trocar o motivo; apagar |
| `POST /api/v1/work-shifts/{id}/break { break_start, break_end }` | **atômico**: encurta o período fechado e abre o outro; um sem o outro não existe |
| `GET /api/v1/task-activity?project_id=&scope=main\|all` · `?task_id=` | histórico unido (`task_status_history` + `task_activity_log` + "tarefa criada" montada das tarefas), do mais novo ao mais velho, **inclui tarefas já excluídas**; cada evento vem com `actor_name` ("Sistema" sem autor, "Usuário Removido" se a pessoa saiu) e, nas trocas de responsável, `old_assignee_name`/`new_assignee_name`. `scope=main` filtra no banco (comentário, título, responsável, exclusão, criada, status Concluída/Revisão/Travada e **prazo final**). Frases, agrupamento por dia/tarefa e junção das criações em rajada continuam no front (apresentação) |
| `POST /api/v1/task-estimates/{id}` | recalcula e grava `programmed_hours` (principal + agendamentos adicionais) **no mesmo UPDATE**, em hora local do escritório: Dia Todo = jornada diária × dias de trabalho; mesmo dia = duração exata; atravessa dias = sobreposição com o horário do escritório, só nos dias de trabalho, limitada pela jornada. Resposta `{ id, programmed_hours }` |

O que o front de hoje faz em várias idas ao banco, sem transação, a API faz numa só: ligar o cronômetro, inserir intervalo no ponto, gravar a
estimativa e montar o histórico (3 consultas em páginas de 1000 mais uma de nomes). O `dayResumeService.continueHeaderTask` é só orquestração e o
front a monta com `GET /tasks`, `GET /time-logs/open`, `POST /time-logs/start` e `PATCH /tasks/{id}`; a API **não muda o status da tarefa** ao ligar
o cronômetro (a tela é quem faz). Limite de segurança: o cálculo Dia Todo olha no máximo 3660 dias (o front não tem teto) e o de hora atravessando dias
366, como o front.

## Calendário e repetição de tarefas (fatia 2.4c)

Só leitura no calendário, e quem lê é do **banco** (policies de escritório): todo papel recebe o escritório inteiro, como as tarefas, e a tela escolhe o
que mostrar (os filtros por projeto/fase "Em Obra" continuam no front, em `passesCalendarFilters`). Cada rota devolve o formato que o PostgREST
entregava (a linha da tarefa + `project`, `collaborators` e `column` com o `sector` dentro), sem o limite de 1000 linhas.

| Rota | O que faz |
|---|---|
| `GET /api/v1/calendar/projects` | `[{ id, status }]` dos projetos não arquivados |
| `GET /api/v1/calendar/dated-tasks` · `GET …/undated-tasks` | tarefas com prazo (por prazo) · tarefas sem data e **com responsável**, a lista "A agendar" (por `order_index`) |
| `GET /api/v1/calendar/legacy-tasks?assignee_id=` | tarefas antigas sem escritório dos projetos ativos; **o banco as esconde** (a policy exige o escritório), então vem vazio, como hoje |
| `GET /api/v1/calendar/general-columns` | ids das fases Geral dos projetos ativos "Em Obra" |
| `GET /api/v1/calendar/assigned-checklists?assignee_id=` | itens de checklist com responsável (todos, ou só os da pessoa) com a tarefa-mãe e o projeto |
| `POST /api/v1/calendar/task-extras` | `{ block_task_ids?, review_task_ids?, comment_task_ids? }` (até 5000 cada) → `{ blocks, review_entered_at, tasks_with_comments }`: os agendamentos adicionais, a última entrada em Revisão de cada tarefa e quais têm comentário, numa ida só. É POST porque a lista de ids não cabe na URL |
| `GET /api/v1/calendar/tasks/{id}` | uma tarefa com os mesmos campos da carga (reler só ela depois de gravar). `getTaskRow` do front = `GET /tasks/{id}`; `getOfficeIdOf` = `/me` |
| `POST /api/v1/task-recurrences` | `{ source_task_id, frequency: daily, weekly ou monthly, end_type?: never, until_date ou after_count, end_date?, end_count?, first_schedule?: { start_date, due_date } }` → 201 a série, com `generated`. **Uma transação**: dar a data à tarefa (se não tinha; sai do Standby), soltá-la de uma série antiga (o gatilho do banco passa a antiga para outra repetição), criar a série, ligar a tarefa e gerar as primeiras ocorrências. Só tarefa avulsa (`422 REC-PROJECT`); tarefa que já repete dá `409 REC-ACTIVE`. Se qualquer passo falha, nada fica pela metade (o front de hoje desfaz na mão) |
| `POST /api/v1/task-recurrences/retop` | estende a janela das séries ativas que estão perto de acabar (diária: 7 dias; semanal e mensal: 3 períodos) → `{ generated, failed }`. Abaixo de manager só as séries cuja primeira tarefa é da própria pessoa (o banco só aceita avulsa criada para si); manager+ todas. Cada série num savepoint |
| `GET /api/v1/task-recurrences/frequencies?ids=` · `GET …/{id}/status` | mapa série → frequência (o selo "Repete toda semana") · a série, ou `null` se não existe mais (conta como inativa) |
| `GET …/{id}/is-first?task_id=` | a tarefa é a mais antiga entre as **ainda abertas** da série (o `created_at` das ocorrências de um lote empata; o prazo desempata) |
| `GET …/{id}/preview?scope=forward&task_id=` ou `?scope=series` | `[{ id, content, due_date }]` do que a confirmação vai mostrar |
| `DELETE …/{id}/tasks?scope=forward&task_id=` ou `?scope=series` | `{ deleted }`. **Tudo ou nada**: a RLS esconde em silêncio o que a pessoa não pode apagar, e a API confere a contagem (`403` e nada muda). A passagem da série para uma repetição que fica é do gatilho do banco (`P0001` com a mensagem pronta se não houver como) |
| `POST …/{id}/unschedule-forward` | `{ task_id }` → `{ kept_task_id, deleted }`: "esta e as futuras" para Desagendar. Do meio da série, apaga ela e as futuras; na primeira aberta, ela sobrevive sem data, sem agendamentos adicionais e fora da série, e as futuras saem. A série para de gerar |

**Geração das ocorrências** (`TramoRecurrenceControllerU.GenerateAhead`, um INSERT… SELECT): a partir da última já gerada (ou da original), preserva a duração
(Dia Todo continua Dia Todo); diária soma dias, semanal 7 dias, mensal soma meses sobre a data **original** (31/jan → 28/fev → 31/mar), tudo em UTC; "até a
data" inclui o próprio dia; "depois de N" encerra a série ao chegar em N. Copia título, descrição, prioridade, responsável e o checklist (desmarcado) e calcula
`programmed_hours` de cada uma pelo mesmo cálculo de todo agendamento. As ocorrências são avulsas e **nascem "A Fazer"** (o banco, em `enforce_standby_assignee_rule`,
não deixa avulsa com responsável em Standby; o front de hoje cai na mesma regra). **Duas telas abertas ao mesmo tempo estendem uma vez só**: a linha da série é
travada, a necessidade é reconferida depois da trava e o INSERT ignora prazos que já existem (índice único série + prazo).

## Modelos, briefings e perguntas aprendidas (fatia 2.5)

Quem pode o que: o **banco** impõe modelo de **sistema** só leitura, fase de modelo só manager+ e nunca chamada "Geral" (CHECK), modelo em uso por projeto
não se apaga (FK), briefing só manager+ e team gravam (o member só lê, o cliente do portal lê o do projeto dele), ocultar modelo de briefing só manager+,
perguntas aprendidas gravam owner/admin/manager/team e apagam manager+. O que o banco **não** impõe e a tela sim: **gravar modelos** (as telas de modelos são manager+) e
**apagar briefing**: são as regras `rlTemplatesWrite` e `rlBriefingsManage` do servidor (ler vale para todos). O plano (`briefing_custom_templates`, `construction_templates`)
é só da tela, como o resto da licença na v1.

| Rota | O que faz |
|---|---|
| `GET /api/v1/project-templates` · `?manage=1` | modelos **ativos** não ocultos, por nome (modais de novo projeto/aplicar) · tela de Modelos: todos, sistema primeiro, com `real_columns` (títulos das fases) |
| `POST /api/v1/project-templates` · `GET`/`PATCH`/`DELETE …/{id}` | criar (`{ name, description? }`, sempre do escritório, nunca de sistema) · ler · editar nome e descrição · apagar (`409 TEMPLATE-IN-USE` se um projeto usa; fases, tarefas e checklists saem junto). Modelo de sistema: `403` |
| `GET …/names?ids=` · `GET …/hidden` | mapa id → nome, **inclusive de modelo oculto** (gráfico das Métricas) · modelos que o escritório ocultou |
| `PUT`/`DELETE …/{id}/hidden` | ocultar (idempotente) e restaurar |
| `POST …/{id}/duplicate { name }` | copia o modelo **inteiro numa transação**: fases, tarefas e checklists, agora **com a descrição e as horas estimadas das tarefas** (a cópia do front de hoje as perdia, ~100 chamadas sem transação). Pode copiar modelo de sistema |
| `GET …/{id}/structure` · `PUT …/{id}/structure` | o que o editor carrega (modelo + fases + tarefas com `checklist_count`) · salvar `{ name, description, columns: [{ id?, title }] }` numa transação: nome, **ordem e título** das fases que existem, e cria as sem id (provisório `temp-…`). Não apaga fase que ficou de fora |
| `POST …/{id}/columns { title }` · `DELETE /api/v1/project-template-columns/{id}` | fase no fim da lista (`422 VAL-RESERVED` para "Geral", com acento e espaços) · apagar a fase leva as tarefas junto |
| `POST /api/v1/project-template-columns/{id}/tasks` | `{ content, description?, estimated_hours?, checklist? }` → tarefa **com o checklist**, no fim da fase, numa transação |
| `PATCH`/`DELETE /api/v1/project-template-tasks/{id}` · `POST …/reorder` | editar (com `checklist` os itens são **substituídos** na mesma transação; mover só para fase do **mesmo** modelo) · reordenar e mover em lote, tudo ou nada |
| `GET`/`PUT /api/v1/project-template-tasks/{id}/checklist` | ler · substituir (`{ items: [texto ou { content }] }`, a ordem é a da lista) |
| `GET`/`POST /api/v1/construction-templates` · `GET`/`PATCH`/`DELETE …/{id}` · `PUT …/{id}/stages` | modelos de obra do escritório; `PUT stages { stages: [{ name, order_index? }] }` substitui as etapas numa transação e **valida tudo antes de apagar** as antigas |
| `GET`/`PUT /api/v1/template-order` | `{ template_id: posição }` do escritório · gravar `{ orders: [{ template_id, display_order }] }` de uma vez (tudo ou nada; modelo que não existe dá `409`) |
| `GET`/`POST /api/v1/briefing-templates` · `GET`/`PATCH`/`DELETE …/{id}` | modelos de sistema + do escritório, menos os ocultos; criar (`visibility`, `default_values`, `is_default` em JSON); o modelo oculto ainda abre por id; sistema: `403` |
| `POST …/{id}/duplicate { name }` · `GET …/hidden` · `PUT`/`DELETE …/{id}/hidden` | copia **com as perguntas aprendidas** do original (`learned_copied`), numa transação · ocultos · ocultar/restaurar |
| `GET`/`POST /api/v1/briefings` · `GET`/`PATCH`/`DELETE …/{id}` | lista do escritório com o nome do projeto (`?project_id=`) · criar `{ project_id, template_id?, template_name?, visibility?, data, status? }`: projeto **do escritório**, `team` só na **equipe do projeto**, `template_id` que não é uuid vira nulo, campo fora da lista é `400` · `PATCH { data }` · apagar é manager+ |
| `POST …/{id}/finalize` · `POST …/{id}/duplicate` · `GET …/{id}/print-context` | finalizar · cópia em `rascunho` com "(Cópia)" no nome e dono = quem duplicou · `{ briefing, project, client, office }` da impressão (a RLS decide, o cliente do portal lê o dele) |
| `GET /api/v1/learned-questions?template_id=` · `POST …/record` · `POST …/copy` · `DELETE …/{id}` | listar (mais usadas primeiro) · `{ template_id, perguntas, briefing_id? }` → `{ count }` (nova insere; repetida soma o uso; as repetidas na mesma chamada contam uma vez) · copiar de um modelo para outro do escritório · apagar (`403` para quem não é manager+) |

Fora desta fatia: `templateService.ensureSystemTemplateExists` (o front cria o modelo de sistema se não houver nenhum; o banco proíbe, e os modelos de sistema chegam
com os dados na Fase 4) e `withDefaultVisibility` (completar a visibilidade com o padrão é da tela). A margem esperada do modelo (`expected_margin`) saiu na 2.6 (rotas de margens).

## Financeiro (fatia 2.6, em três partes: cadastros e lançamentos, motor das programações, painel)

Quem pode o que: o **banco** já restringe lançamentos, orçamentos, metas, configuração e anexos a **owner/admin** (`Strict Finance Lancamentos`, `Strict Finance Orcamentos`,
`Management manage orcamentos`, `metas_*_owner_admin`, `Financas_Config_Seguras`, `lancamento_anexos_*`); categorias todo o escritório lê e owner/admin escrevem; fornecedores todo o
escritório lê e `team` para cima escreve no banco, mas a tela (Clientes › Fornecedores) é manager+. A regra do servidor **`rlFinance`** (owner/admin) devolve **403** em vez da lista
vazia que a RLS entregaria a um manager; `rlClientsWrite` (manager+) fecha o buraco do `team` nos fornecedores. O resto vem do banco.

| Rota | O que faz |
|---|---|
| `GET /api/v1/finance/categories` · `?tipo=` · `?root_only=true` | categorias do escritório por ordem e nome, todas as colunas (com `office_id`); qualquer papel lê |
| `POST …/categories { name, tipo?, icone?, cor?, parent_id?, exclude_from_project_health?, link_to_supplier?, dre_group? }` | `201` criada · **`200` se já existe no mesmo lugar** (sem diferença de caixa e espaços; `already_existed: true`), como o front reaproveitava. Subcategoria herda tipo, ícone e cor da mãe. **No máximo 3 níveis** (`422 CAT-DEPTH`; o banco não limita, o front só lia a mensagem de um gatilho que não existe mais). Trava por chave: 10 pedidos iguais ao mesmo tempo dão UMA linha |
| `GET …/categories/{id}` · `GET …/{id}/check?tipo=` · `PATCH` · `DELETE` | uma · `{ ok, error?, code? }`: a categoria existe NESTE escritório e é do tipo do lançamento? · editar (`name`, `icone`, `cor`, flags, `dre_group`; **renomear leva o nome novo** aos lançamentos, projetos avulsos e itens de orçamento que o guardaram, mantendo "(Parcela X/Y)", na mesma transação: `copies_updated`; nome que já existe no mesmo lugar, mesmo sem acento, é `409 CAT-DUP`) · apagar (`409 CAT-HAS-CHILDREN` / `CAT-IN-USE` com a mensagem do front; categoria protegida do sistema ou da equipe: o gatilho do banco recusa, `422`) |
| `POST …/categories/seed-defaults` | categorias padrão (5 receitas, 5 despesas; "Equipe" como raiz protegida) **uma vez só** por escritório, mesmo com várias telas abertas: `{ seeded }`. Desde a migration 010 o escritório já nasce com elas, e a resposta normal é `seeded=false` |
| `GET /api/v1/suppliers` · `?include_archived=true` · `GET …/last-categories` | por nome · `{ fornecedor_id: categoria_id }` da última categoria usada (financeiro) |
| `POST …/suppliers/find-or-create { name }` · `POST …/suppliers` · `PATCH`/`DELETE …/{id}` · `PUT …/{id}/archived` | encontrar ou criar por nome **e desarquivar** o arquivado (`reactivated`) · criar à mão: nome repetido é `409 DUP-SUPPLIER` e, se o repetido está arquivado, `data.duplicate_archived` o traz (a tela oferece desarquivar) · apagar só sem uso (`409 SUP-IN-USE`: lançamentos e orçamentos apontam sem cascata, e o manager nem enxerga os lançamentos) |
| `GET`/`PUT /api/v1/finance/config` | saldo inicial e data de início (UMA por escritório; salvar de várias telas não duplica) |
| `GET`/`PUT …/finance/margins/config` · `GET …/margins/templates` · `PUT …/templates/{id}` · `GET …/margins/categories` · `PUT …/categories/{id}` · `POST …/categories/{id}/apply-to-projects` · `PUT …/margins/projects/{id}` | modo (`geral`/`template`/`categoria`) e margem padrão (só vale no modo geral) · margem por modelo (só do escritório: `422 MARGIN-TEMPLATE-LOCKED`) · por categoria de receita · levar a margem aos projetos existentes (`{ count }`) · margem de UM projeto (regra do projeto, manager+). Fecha o `expected_margin` que a 2.5 deixou para cá |
| `GET /api/v1/finance/goals?ano=` · `GET …/goals/one?ano&mes&tipo` · `PUT …/goals` · `POST …/goals/copy-previous` · `DELETE …/goals/{id}` | metas do ano · a do mês (ou `null`) · gravar `{ ano, mes, tipo, tipo_meta, valor_meta_geral?, metas_categorias? }`: cria ou substitui a meta e as linhas por categoria numa transação (categoria de outro escritório e repetida são `422`) · copiar o mês anterior (janeiro olha dezembro do ano anterior) |
| `GET /api/v1/finance/transactions` · `?ano&mes&status=pago\|pendente&tipo=` | lançamentos com categoria, cliente, fornecedor e projeto embutidos; **sem o corte de 1000 linhas**. Sem ano, todos; só ano, o ano; ano e mês, o mês |
| `GET …/transactions/balance-before?date=&start=` · `GET …/transactions/{id}` | `{ receitas, despesas }` dos **pagos com categoria** antes da data (e desde o início) · um |
| `POST …/transactions` | `{ descricao, valor, tipo, data_transacao, categoria_id, … }` → `201`. **Categoria, cliente, fornecedor, projeto e programação têm de ser do escritório** (`422 REF-*`) e a categoria do **tipo** do lançamento (`REF-CATEGORY-TYPE`). A data do pagamento nunca fica no futuro (fuso do escritório) e só existe se está pago |
| `PATCH …/transactions/{id}` · `?mode=current\|future\|all` | editar um; em `future`/`all` de uma série vale para as parcelas da programação numa transação (descrição, observação e data **não** vão para as outras; `update_only_day: true` muda só o DIA, ajustado ao fim de cada mês; `descricao_rename` renomeia as descrições automáticas e o item da programação). Trocar o fornecedor da série leva a programação junto. Resposta: o lançamento + `updated_count` |
| `DELETE …/transactions/{id}` · `?mode=…` · `POST …/{id}/toggle-paid` | apagar um, ou a série (só os **não pagos**; a programação é desativada): `{ deleted_count }` · inverter pago numa instrução só (10 cliques simultâneos não se perdem) |
| `GET /api/v1/finance/budgets` · `?ano&mes` · `GET …/budgets/active?tipo=` · `GET …/budgets/{id}` | programações (orçamentos) com categoria, cliente, fornecedor e projeto · as ativas · uma |
| `POST …/budgets` | cria a programação **e gera os lançamentos na mesma transação**: pagamento único (só o mês do início, e encerra), **parcelada** (todas as parcelas de uma vez, "Nome (Parcela X/Y)", dia 31 vale até o fim de cada mês; encerra) ou **recorrente** (12 meses). Recorrente + parcelada é `422`; se um lançamento não entra, a programação também não (o front deixava a programação sozinha) |
| `PATCH`/`DELETE …/budgets/{id}` · `PATCH`/`DELETE …/budgets/{id}/future-transactions` | editar a programação (não mexe nos lançamentos) · apagar (`?delete_generated=true` apaga os não pagos; **os lançamentos que sobram ficam soltos**: o banco zera a origem) · levar item, valor, categoria, cliente, projeto e observação aos lançamentos **não pagos de hoje em diante** · apagar os não pagos (a partir de `?from=`) |
| `POST …/budgets/generate-month { ano, mes, tipo? }` | **abrir o mês**: completa o que falta de cada programação ativa (a regra do `generateLancamentosForMonth`), sem duplicar mesmo com 6 telas abertas (trava por programação; a conferência de "já existe" vem depois da trava). Uma programação que falha **não derruba as outras**: `{ generated, failed_items }` |
| `POST …/budgets/{id}/due-day` · `…/due-day-scope` · `…/extend-backward` · `…/shorten` · `…/installments/change-date` | recorrente: mudar o dia (a partir de hoje, regenerando 12 meses) · mudar o dia por escopo (`current_only`, `current_and_future`, `all`, com ou sem os pagos) · **estender o início para trás** (cria os meses que faltam, `gap_months`) · **encurtar** (`keep_all` / `delete_unpaid`; pagos nunca saem) · parcelada: mudar o dia e, se a data nova cai em outro mês, **empurrar** as parcelas o mesmo número de meses (só as abertas, ou também as pagas com `incluir_pagas`) |
| `GET …/budgets/{id}/installment-counts` · `paid-count` · `earliest-date` · `transactions-count?start&end` · `gap-count?new_start&old_start` | as leituras que o modal de edição faz |
| `GET /api/v1/finance/dashboard/summary` · `alerts` · `chart?months=` · `pending` · `cash-projection?days=` · `top-expenses?limit=` | o painel: totais do **mês** (pagos com categoria) e do anterior, saldo acumulado desde a data de início · pendências até 7 dias à frente por categoria principal · últimos N meses · pendências do mês · projeção de caixa dia a dia (saldo mínimo e a data dele) · maiores despesas pagas do mês. Cada bloco é UMA consulta (o front baixava todos os lançamentos e somava no navegador) |
| `GET /api/v1/finance/projects/{id}/summary` | resumo financeiro do projeto (contratado, recebido, a receber, %, saldo, parcelas). Funciona para a equipe (owner/admin) **e para o convidado do projeto**: não existe "modo convidado" escolhido pelo cliente, quem decide é a RLS. A categoria fora da "saúde do projeto" não conta |

**Regras de calendário mantidas do front:** o dia de vencimento vale até o fim de cada mês; "hoje" e "o mês" são os do **fuso do escritório** (o front usava o do navegador); a conta do painel é
a do front, reescrita em SQL e conferida contra uma reimplementação independente nos testes.

**Quirks do front que foram mantidos de propósito** (mudar é decisão de produto, não de migração): editar "este e os próximos"/"todos" uma série **atinge também os já pagos** (só o apagar poupa os pagos);
"mudar o dia dos próximos" de uma recorrente pode repetir um mês se há um lançamento pago em outro dia dele; "estender para trás" com início novo **depois** do atual não muda nada; abrir um mês **muito à frente** do último lançamento estende 12 meses a partir do último (não a partir do mês aberto) e cria
o mês aberto, então os meses do meio ficam sem lançamento; `update_only_day` conta todas as parcelas, mesmo as que já estavam no dia.

**Achados da 2.6:** (1) `lancamentos.orcamento_origem_id` tem **duas FKs** (`ON DELETE SET NULL` e `ON DELETE CASCADE`); o teste mostrou que vale o `SET NULL`: apagar a programação **deixa os lançamentos soltos**
(pagos e abertos), que é o que o front espera, então a API não apaga lançamento sozinha. A duplicidade fica para a limpeza do schema, não para esta migração. (2) O banco **não limita os níveis de categoria**
(`check_categoria_hierarchy_depth` não existe no catálogo vivo); a API impõe os 3 do front. (3) `financeiroService.getAlertasFinanceiros` lia `valor_planejado`/`alerta_percentual`, que o orçamento não tem: código
morto, não portado. (4) Não houve mudança de banco nesta fatia.

**Fora desta fatia:** os **anexos de lançamento** (`anexoService`: metadados + arquivo no bucket `lancamento-anexos`) foram feitos na **2.7**, porque dependem do armazenamento e da URL assinada;
`calcularProgresso` (conta do navegador sobre a lista que ele já tem), `getUltimasTransacoes`, `getAlertasFinanceiros` (lia colunas que o orçamento não tem; nenhuma tela chama),
`cleanupDuplicateCategories` e `getTeamCategoryByProfile` (nenhuma tela chama). O **`reportService` não toca o banco** (agrega no navegador o que `lancamentos`, `budgets`, `goals` e `categories` entregam), então
continua no front: a API só precisa entregar essas listas inteiras, sem o corte de 1000 linhas.

## Arquivos (fatia 2.7)

**Decisão D6 (usuário, 30/10/2026): disco local primeiro.** Os 5 buckets do Supabase viram 5 pastas de `tramo.storage_root` (`/data/files`, volume `tramo_api_files`): `<root>/<bucket>/<caminho do objeto>`.
O caminho do objeto é o **mesmo** que o front já grava nas tabelas (`project_files.file_path`, `project_items.image_url`, `project_references.url`, `lancamento_anexos.arquivo_path`), então os arquivos
copiados do Supabase na Fase 4 caem no lugar certo sem reescrever essas colunas. Trocar por S3/MinIO depois mexe só em `TramoStorageU.pas`.

**Como o arquivo entra:** no **corpo, bruto** (sem multipart): `fetch(url, { method: 'POST', body: file })`, com o tipo no `Content-Type` e o nome original em `?name=`. Limites e tipos são os dos buckets do Supabase
(changelog, Item 261): `project-files` 25 MB e 11 tipos (`image/*`, PDF, Word, Excel, PowerPoint, iWork), `construction_media` 10 MB `image/*`, `lancamento-anexos` 5 MB (PDF, PNG, JPEG), `avatars` 2 MB (JPEG, PNG, WebP),
`logos` 2 MB (PNG, JPEG, SVG, WebP). Além do tipo declarado, o **início do arquivo tem de ser do tipo** (PNG que não é PNG, PDF que é imagem, "SVG" que é HTML: `415 FILE-CONTENT`).

**Como o arquivo sai:** `POST /files/sign` devolve uma **URL assinada** (HMAC-SHA256 de bucket, caminho, validade e nome de download; **1 h** por padrão, entre 1 min e 24 h) que o front põe em `<img src>` ou abre numa
aba, **sem login** (é um bearer, como o `createSignedUrl` do Supabase). **Quem pode assinar é decidido aqui, pelo banco**: a equipe do escritório dono do projeto; o convidado ativo do projeto (itens e referências só o
**cliente**; o construtor assina os arquivos e o diário); nos anexos de lançamento, owner/admin do escritório do lançamento. Logo e foto de perfil são **públicos** (URL fixa em `<img>`, PDF e e-mail).

| Rota | O que faz |
|---|---|
| `GET /api/v1/files/object?b&p&e&s&d?` | entrega o arquivo da URL assinada (sem login). Link adulterado, vencido ou de bucket público: `403`; arquivo apagado: `404`. Imagem e PDF abrem na aba, o resto baixa; `d` força download com esse nome (`filename*=UTF-8''…` com acento). Sempre com `nosniff` e `Content-Security-Policy: sandbox` (SVG aberto direto não executa script) |
| `GET /api/v1/files/public?b=avatars\|logos&p=` | foto de perfil e logo, sem login e sem assinatura (`Cache-Control: public`, o nome tem a hora). Qualquer outro bucket: `404` |
| `POST /api/v1/files/sign { bucket, path, expires_in?, download?: true \| "nome.pdf" }` | `{ url, expires_at, expires_in }` (`403` sem permissão, `404` se não existe, `400` para bucket público ou caminho inválido; o caminho pode vir como a **URL pública antiga do Supabase**, o dado legado) |
| `POST /api/v1/files/sign-many { bucket, paths: [..até 200], expires_in? }` | `{ urls: { caminho: url \| null } }` para as galerias (null = sem permissão ou não existe) |
| `POST /api/v1/files/avatars` · `POST /api/v1/files/logos` | imagem no corpo → `201 { bucket, path, url, size }`. O servidor dá o nome (`usuário-hora.ext`). Logo: **owner/admin** (`rlOfficeBrand`; o bucket do Supabase não tinha dono). O front depois grava a URL em `profiles.avatar_url` / `offices.logo_url` |
| `GET /api/v1/project-files/folders?project_id=` · `POST …/folders { project_id, name }` | pastas do projeto, cada uma com `files` (equipe do escritório **e convidado ativo** leem) · criar pasta |
| `POST /api/v1/project-files/upload?project_id&folder_id&name` · `DELETE …/{id}` | enviar (qualquer pessoa do escritório) → `201` a linha; a pasta tem de ser **deste** projeto (`422 REF-FOLDER`) · apagar: **quem enviou ou manager+** (a policy), `403` com a mensagem do front |
| `GET /api/v1/project-items?project_id=` · `POST` · `PATCH …/{id}` · `DELETE …/{id}` · `PUT …/{id}/image` | itens (eletros): o convidado **cliente** também cadastra os dele (a policy). A foto é um passo à parte (`PUT image`, imagem no corpo): a nova só entra depois do banco aceitar e **a antiga sai do disco depois**; `image_url` por texto é `400` |
| `GET /api/v1/project-references?project_id=` · `POST …/upload?project_id&name` · `DELETE …/{id}` | referências (imagens); o cliente do portal lê, o construtor não |
| `GET /api/v1/finance/attachments?lancamento_id=` · `POST …/upload?lancamento_id&name` · `DELETE …/{id}` | comprovantes do lançamento (**owner/admin**): PDF, PNG ou JPEG até 5 MB, caminho `usuário/lançamento/hora_nome`; o escritório vem do gatilho do banco |

**Segurança:** o caminho em disco vem do servidor (ids e nome limpo: só `[A-Za-z0-9._-]`, sem `..`); toda leitura e escrita confere a raiz de novo; gravar **nunca sobrescreve** (arquivo temporário + renomear);
nome de download não injeta cabeçalho; comparação da assinatura em tempo constante; a chave é `tramo.storage_secret` (vazia = derivada da chave do JWT) e trocá-la só invalida links de 1 h.

**Linha e arquivo andam juntos.** Enviar: a linha entra na transação (a RLS decide quem pode), o arquivo é gravado ainda dentro dela e, **se o commit falha, o arquivo é apagado** (testado com um gatilho adiado que faz o banco
recusar só no COMMIT). Apagar: primeiro a linha (se o banco recusa, o arquivo fica), depois o arquivo. Apagar um **projeto** apaga a pasta dele do disco. **O que o banco apaga em cascata** (pasta, lançamento, cliente)
deixa arquivo órfão: fica para um job de limpeza da Fase 5 (os órfãos não são alcançáveis: sem a linha, ninguém consegue assinar).

**Operação:** `tramo.storage_root` (`/data/files`) é um **volume do Docker; faça backup dele junto com o dump do Postgres** (o banco guarda só o caminho). `STORAGE_SECRET` e `PUBLIC_URL` no `.env`
(`PUBLIC_URL` é o endereço público da API; vazio, as URLs usam o do pedido, só para desenvolvimento). O motor aceita corpo de até **30 MiB** e o middleware mantém **5 MiB** nas demais rotas; **no nginx**:
`client_max_body_size 1m;` em `/api/` e `client_max_body_size 30m;` nas rotas `/upload`, `…/image` e `/api/v1/files/`. Para o front (Fase 3): `supabase.storage.upload` vira `fetch(POST …/upload?…, { body: file })`,
`createSignedUrl` vira `POST /files/sign` e `getPublicUrl` vira o `url` devolvido.

**Fora desta fatia:** o **diário de obra** (`construction_media`: envio, apagar e as notas) foi feito na **2.8**; a **cópia dos arquivos do
Supabase** e a reescrita das colunas com URL completa (`profiles.avatar_url` 14 de 18, `offices.logo_url` 2 de 2, `profiles.office_logo_url`) são da Fase 4; miniaturas, antivírus, cota por escritório e entrega parcial (`Range`) não existem
no front de hoje e ficam fora.

Resposta de sucesso `{ "success": true, "data": … }`; erro `{ "success": false, "error": "<mensagem>", "code": "<código>", "request_id": "<id>" }`
(`error` é texto, como os services do front esperam; o `code` é estável). **Toda resposta** leva o cabeçalho `X-Request-Id`
(o que o cliente mandou, se válido, ou um gerado; DECISOES regra 24): é o "código do erro" procurado no painel de auditoria
(`/auditoria/`). O portão cheio responde `503 { "success": false, "error": "Servidor ocupado, tente novamente", "code": "SRV-503", "request_id" }`
com `Retry-After: 2` (antes de 06/12/2026 o `error` vinha como objeto). Sessão: JWT HS256 de 15 min + refresh rotativo de
7 dias, ambos no Redis. Os links dos e-mails apontam para o front: `<APP_URL>/confirm-email?token=…` e
`<APP_URL>/reset-password?token=…` (telas a criar na Fase 3).

## Convidados e obra (fatia 2.8)

Cobre `projectGuestService` (17 chamadas, com as funções `get_invite_details`, `claim_invite` e `project_guest_authors` do banco) e `projectConstructionTrackerService` (15 chamadas e 3 de storage). **Sem mudança de banco.**
O fluxo do convidado no sistema novo é: o escritório convida → a pessoa abre o link, **cria a conta com o e-mail do convite** (o gatilho não cria escritório para ela) → **confirma o e-mail** → entra → **aceita** (`claim`).
Na Fase 3 a página `/invite/{token}` passa a mostrar "confirme o seu e-mail e volte a este link" entre o cadastro e o aceite (hoje o Supabase entra direto, com a confirmação desligada).

**Aceite do convite (decisão D5, aprovada: "retornar uma mensagem clara caso a regra não for atendida").** Cada recusa devolve um **código estável** e uma **mensagem escrita para a pessoa**:

| Código | HTTP | Quando |
|---|---|---|
| `INVITE-NOT-FOUND` | 404 | o link não existe (ou nem é um token) |
| `INVITE-REVOKED` | 403 (410 nos detalhes) | o escritório cancelou o convite |
| `INVITE-USED` | 409 | outra conta já aceitou |
| `INVITE-EXPIRED` | 410 | passou do prazo (14 dias); a mensagem traz a data |
| `INVITE-EMAIL-UNVERIFIED` | 403 | a conta ainda não confirmou o e-mail |
| `INVITE-EMAIL-MISMATCH` | 403 | a conta logada tem outro e-mail; a mensagem diz o convidado e o da conta |
| `INVITE-INTERNAL` | 403 | a conta já é da equipe de um escritório (uma pessoa só tem um perfil) |
| `GUEST-LIMIT` · `OFFICE-READ-ONLY` · `PLAN-FEATURE` | 409 · 403 · 403 | ao convidar ou reativar: limite de convidados do tipo no projeto, escritório só leitura, plano sem o portal (a mensagem é a do banco) |
| `GUEST-DUPLICATE` · `GUEST-IS-TEAM` | 409 | o e-mail já tem convite neste projeto (revogado: manda usar "Reativar"); o e-mail é de gente da equipe |

O que **já era do banco** continua dele: `claim_invite` confere e-mail e prazo e ativa numa instrução só (por isso um aceite perdido numa corrida vira "já aceito", nunca erro), e o gatilho `fn_guard_project_guest_plan` **trava a contagem do projeto**
(advisory lock): seis convites ao mesmo tempo para um limite de 1 deixam entrar exatamente um (testado). A API acrescentou o que faltava: **e-mail verificado** (mesmo com `require_email_confirmation=false`), a **conta que já é de equipe**, o
**projeto TEM de ser do escritório do convite** (o banco só confere o escritório do convite: um gerente conseguia convidar para projeto de outro escritório; provado no banco sozinho no teste) e a **gestão só para manager+**
(a UI só mostra "Convidados" a eles, mas o banco deixa **qualquer pessoa do escritório ler o `invite_token`** de quem ainda não aceitou).

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/v1/invites/{token}` | **público** (o token é a credencial) | pendente: `guest_name`, `guest_email`, `project_name`, `office_name`, `access_level`, `status`, `expires_at`, `is_expired` (vencido ainda é 200: a página mostra "expirado"); aceito: só `status: active` e os nomes; cancelado: 410; não existe: 404. **Não devolve id de escritório, projeto nem convite** (o `get_invite_details` devolvia a anônimos) |
| `POST /api/v1/invites/{token}/claim` | logado | `{ claimed, already_claimed, access_level, project, office }` ou a recusa da tabela acima. Repetir com a mesma conta é 200 (`already_claimed`) |
| `GET /api/v1/project-guests?project_id=` | owner, admin, manager | convidados do projeto (todos os status) com `invite_token` e `is_expired`. O link é `/invite/{invite_token}` |
| `POST /api/v1/project-guests` | owner, admin, manager | `{ project_id, email, name, access_level: client \| builder }` → 201 + convidado. E-mail em minúsculas; escritório e quem convidou vêm do servidor (`office_id`, `status`, `user_id` no corpo = 400) |
| `POST /api/v1/project-guests/{id}/revoke` · `…/reactivate` | owner, admin, manager | revogar tira o acesso **na hora**; reativar volta a `active` (quem já aceitou) ou a `pending` com mais 14 dias, e o gatilho confere o limite de novo |
| `GET /api/v1/guest/me` | logado | o acesso ativo mais recente da pessoa (sem o link) ou `null` |
| `GET /api/v1/guest/projects` · `…/projects/{id}` | logado | projeto, escritório, logo e cor de cada acesso ativo; `null` se a pessoa não é convidada daquele projeto |
| `GET /api/v1/guest/projects/{id}/documents` | convidado | `{ meetings, briefings }` da aba Documentos (a RLS entrega só ao **cliente**; o construtor recebe listas vazias) |
| `GET /api/v1/construction/stages?project_id=` | equipe e convidado ativo | etapas por `order_index` |
| `POST /api/v1/construction/stages/instantiate` | quem edita a obra | `{ project_id, template_id }` → **idempotente**: com etapas já criadas devolve as que existem (200); senão copia o roteiro, todas `pending` (201). Trava por projeto: 5 telas ao mesmo tempo copiam uma vez só |
| `POST /api/v1/construction/stages` · `PATCH …/{id}` · `DELETE …/{id}` | quem edita a obra | criar (`order_index` opcional: sem ele entra depois da última), mudar `name, order_index, status, start_date, end_date`, apagar (as notas ficam, sem etapa) |
| `POST /api/v1/construction/stages/reorder` | quem edita a obra | `{ project_id, ids: [todas, na ordem nova] }` → **tudo ou nada** (o front mandava N chamadas em paralelo e ignorava a falha de uma) |
| `GET /api/v1/construction/notes?project_id=&stage_id=` | equipe e convidado ativo | notas, mais novas primeiro, cada uma com `author { full_name, avatar_url, kind: team \| client \| builder }` numa consulta só |
| `POST /api/v1/construction/notes` · `PATCH …/{id}` · `DELETE …/{id}` | ver abaixo | `{ project_id, stage_id?, content, image_urls? }`; o autor e o escritório vêm do servidor. Mudar e apagar: o autor ou owner/admin/manager (o convidado não). As fotos que saem da nota saem do disco **depois** de o banco aceitar |
| `GET /api/v1/construction/authors?project_id=` | equipe e convidado ativo | `[{ user_id, name, kind }]` (a função `project_guest_authors`; nunca devolve e-mail) |
| `POST /api/v1/construction/images/upload?project_id=&name=` | quem edita a obra e convidado ativo | imagem no corpo (10 MB) → `201 { bucket, path, url, size }`. O caminho é `projeto/QUEM-ENVIOU/hora_nome` |
| `DELETE /api/v1/construction/images?path=` | quem enviou, ou manager+ | só **foto solta** (que nenhuma nota usa; `409 IMAGE-IN-USE`). `deleted: false` se o caminho não é nosso ou o arquivo já não existia |

**Quem faz o quê na obra (herdado do banco, sem regra nova na API):** a equipe do escritório lê; **criar, mudar, apagar e reordenar etapas e escrever nota** é de quem pode trabalhar no projeto (`can_work_on_project`: owner, admin, manager ou a equipe do projeto);
o **convidado ativo** (cliente ou construtor, igual desde o Item 258) lê, **muda só o status** da etapa (a guarda `guard_guest_stage_update`; a API recusa antes, com `GUEST-STAGE-STATUS-ONLY` e a mensagem) e escreve nota em nome próprio. A recusa da equipe leva a mensagem que a tela já mostra
(`OBRA-NO-PERMISSION`, `NOTE-NO-PERMISSION`).

**Fotos do diário.** No Supabase subia quem era do escritório ou convidado ativo e **só o dono do objeto apagava**; sem `storage.objects` aqui, a API refaz isso pelo **nome do arquivo, que leva o id de quem enviou**. Uma nota só aceita fotos **deste projeto,
enviadas pela própria pessoa e ainda não usadas em outra nota** (senão apagar a nota apagaria a foto de outra pessoa: `NOTE-IMAGE-PROJECT`, `NOTE-IMAGE-OWNER`, `NOTE-IMAGE-USED`, `NOTE-IMAGE-MISSING`, `NOTE-IMAGE-INVALID`), até 20 por nota. A URL pública antiga do Supabase vale no corpo
e é guardada como caminho puro. Apagar o projeto leva a pasta `construction_media/{projeto}` (2.7).

**Fora do que foi feito:** a trava por plano de `construction_diary`, `portal_construction`, `portal_files` e `portal_finance` continua **só na tela** (`useOfficePlan`): as travas de funções pagas que o Pedro vai pôr no banco (R277-1/R276-8) a API herda.
`ensureSystemTemplateExists` e o job que apaga fotos órfãs de nota apagada em cascata (projeto/cliente) ficam para a Fase 5.

## Consultas em lote (Etapa 0 da Fase 3)

As telas do front baixavam listas inteiras e filtravam no navegador, ou faziam várias chamadas em sequência. Estas rotas (todas `rlNone`: herdam a RLS, nenhuma regra nova) entregam o que as telas pedem numa chamada.
Sem mudança de banco. Pedidas pelo levantamento das 35 páginas/componentes que ainda falam direto com o Supabase.

| Rota | O que entrega |
|---|---|
| `GET /api/v1/tasks?project_ids=a,b` (até 200) · `?sector_id=` · `?column_id=[&project_id=]` · `?gantt=1` | tarefas de vários projetos, de um setor, de uma coluna (com `project_id`: as dele ou avulsas) e as do Gantt global (com início e prazo, ou concluídas sem início). **`&with=assignee,collaborators`** acrescenta `assignee { id, full_name, email, avatar_url, is_active }` e `collaborator_ids` |
| `GET /api/v1/task-checklists/progress?project_id=` ou `?sector_id=` | `[{ task_id, total, done }]`: o andamento do checklist de cada tarefa, numa consulta (a tela baixava todos os itens) |
| `GET /api/v1/time-logs?project_id=` · `?user_id=&from=&to=` | horas de todas as tarefas do projeto, ou de uma pessoa no intervalo (pelo início, ISO 8601); `&with=task` traz `task { content, project { nome_project } }`. A consulta por `?task_id=` não mudou |
| `GET /api/v1/work-shifts/authors?ids=a,b` | `[{ id, full_name }]` de quem lançou ponto, **inclusive arquivados** (a lista da equipe só traz os ativos); só do próprio escritório |
| `GET /api/v1/projects` | agora com `template_name` e o filtro **`?client_id=`** (a ficha do cliente baixava todos os projetos) |
| `GET /api/v1/projects/pipeline` | projetos **não arquivados** (perdidos inclusos) com `client { id, name }` e `tasks [{ status, completed, column_title }]`; mesma visibilidade da lista (`team`/`member` só os da equipe, nunca proposta aberta) |
| `GET /api/v1/project-columns?project_ids=a,b` (até 200) | fases de vários projetos: `{ id, project_id, title, order_index, is_general }` |
| `GET /api/v1/clients/{id}` | um cliente, todas as colunas (404 se não é do escritório) |
| `GET /api/v1/office/sectors/{id}` | agora com `task_count` (a página do Escritório contava no navegador) |
| `GET /api/v1/me/plan?office_id=` | o plano de **outro** escritório, para o convidado do portal; a função `get_office_plan` do banco responde só ao escritório da pessoa ou a escritório de um projeto em que ela é convidada ativa, senão `null` |

Listas de ids na URL são validadas (`400 VAL-IDS`), têm teto de 200 e nunca entregam dado de outro escritório (projeto alheio na lista simplesmente não devolve nada). `UuidCsvToJson` (`TramoUtilU.pas`) é o helper.
O lado do front desta etapa está nos services de `app/src/services`.

## Versão do v1 de 14/11/2026 (migration 011, 15 e 16/11/2026)

O que entrou para o front do Pedro de 14/11 funcionar sobre a API. As regras novas do banco (Blocos 1 a 35 e 38 a 53) valem por baixo de todas as rotas. Quando uma guarda recusa com uma **dica** (`HINT`), ela vira o `code` da resposta, com a mensagem do banco:

- **Status:** `409` para 23505/23503, `403` para 42501, `404` para P0002 e `422` no resto.
- **Códigos:** `cliente_com_projeto`, `programacao_com_pago`, `fornecedor_em_uso`, `tem_horas`, `nome_repetido`, `briefing_existente`, `fora_do_plano`, `somente_leitura`…

**Rotas novas**

| Rota | O que faz |
|---|---|
| `GET /api/v1/clients/{id}/delete-impact` · `POST /api/v1/clients/birthdays { ids }` | Contagem dos projetos, lançamentos e programações do cliente. O excluir recusa cliente com projeto (Bloco 4) · Dia e mês de aniversário (`client_birthdays`); a data completa só para a gestão |
| `POST /api/v1/team/private { ids }` · `GET /api/v1/team/office-birthdays` | `valor_hora`, `phone` e `data_nascimento` de quem a pessoa pode ver (`profile_private`) · Os aniversários do escritório |
| `GET`/`POST /api/v1/hourly-rates` · `PATCH`/`DELETE …/{id}` · `GET …/first-day/{profileId}` | Valor/hora por período (Bloco 34; `rlPeopleDetails`) · O primeiro dia com hora lançada da pessoa |
| `GET /api/v1/admin-keys` · `PUT …/{adminId}` | A chave do Titular para cada Sócio-administrador (Bloco 33) |
| `GET`/`POST /api/v1/sector-meetings` · `GET …/count` · `PATCH`/`DELETE …/{id}` | Atas dos setores (Bloco 44) |
| `/api/v1/personal-board`: `GET`; `columns`, `columns/reorder`, `columns/{id}/done-cards`; `cards`, `cards/move`, `cards/{id}/done`; `series` | Meu Kanban (Blocos 45 e 47). Só o dono, também pela RLS |
| `GET /api/v1/project-deletion/{id}` | O que a exclusão do projeto leva e o que fica (horas, lançamentos guardados) |
| `GET /api/v1/proposal-tasks/{projectId}` · `POST …/archive` · `POST …/restore` | As tarefas da proposta perdida: listar, arquivar e devolver |
| `GET /api/v1/finance-reports/years` | `{ de, ate }`: os anos que os relatórios oferecem |
| `/api/v1/hours/*`: `logs`, `by-tasks`, `by-sector`, `task-titles`, `tasks`, `people`, `open-tasks`, `blocks`, `collaborations`, `has-hours` | As leituras de horas das telas novas (conferência de horas, horas por tipo, registros da pessoa) |
| `GET`/`POST /api/v1/quote-sectors` · `PATCH`/`DELETE …/{id}` · `POST …/reorder` · `GET …/{id}/usage` | A lista de setores das Cotações do escritório (Bloco 43) |
| `GET /api/v1/quotes?project_id=` · `GET`/`POST`/`PATCH`/`DELETE …/{id}` · `PUT`/`DELETE …/{id}/file` · `POST …/{id}/close` · `POST …/items/close` · `POST …/items/reopen` · `POST …/{id}/partials` · `DELETE …/partials/{id}` · `POST`/`DELETE …/hidden` | As Cotações do projeto. O plano (Pro+) é conferido pelo banco e só a gestão grava. O arquivo vai para `<projeto>/cotacoes/`, que só a gestão lê |
| `POST /api/v1/construction-templates/ensure-default` · `POST …/{id}/duplicate { name }` | A cópia padrão do Roteiro de Obra do escritório (Bloco 53) · Duplicar um roteiro |
| `GET /api/v1/guest/projects/{id}/briefings/{briefingId}` | O briefing no portal |
| `POST /api/v1/project-items/batch` · `GET`/`POST`/`DELETE …/{id}/photos` · `PUT …/{id}/cover` · `DELETE …/{id}/briefing-item` | Eletros em lote · Várias fotos por item (pasta `<projeto>/itens/<item>/`) · A capa · Tirar o item do briefing (`delete_briefing_item`) |
| `GET /api/v1/project-files/folders/{id}/delete-impact` · `DELETE …/folders/{id}?with_files=true` | Quantos arquivos a pasta tem · Apagar a pasta com os arquivos. Sem `with_files`, pasta com arquivo dá `409 FOLDER-NOT-EMPTY` |
| `DELETE /api/v1/files/avatars?path=` · `DELETE /api/v1/files/logos?path=` | A foto ou a logo antiga, se não está em uso. A foto, só a própria pessoa; a logo, quem cuida da marca |
| `POST /api/v1/office/crm-funnel/move { from, to }` · `PATCH /api/v1/office/sector-columns/{id}` · `POST /api/v1/office/sectors/reorder` · `POST /api/v1/office/sector-columns/reorder` | Mover as propostas de uma etapa do funil para outra · Renomear coluna de setor · Reordenar setores e colunas |
| `GET /api/v1/finance/budgets/overview?tipo=` | Todas as programações do tipo (ativas e encerradas), cada uma com `pagos` e `pendentes` (Item 299) |
| `GET /api/v1/finance/categories/{id}/delete-impact` · `DELETE …/categories/{id}?tree=true` | As subcategorias e o que usa a categoria ou uma descendente · Apagar a árvore de baixo para cima numa transação (`409 CAT-IN-USE` se em uso) |
| `POST /api/v1/finance/categories/supplier-despesa { root_id, supplier_id }` | A Despesa-fornecedor da categoria principal: a que já existe, a de mesmo nome (passa a ser ligada) ou uma nova (Bloco 49) |
| `GET /api/v1/suppliers/{id}/use` | `{ in_use, message }`: o fornecedor está em lançamentos, lançamentos previstos ou cotações? A tela pergunta "Excluir?" ou "Arquivar?" de uma vez |

**Rotas que mudaram**

| Rota | O que mudou |
|---|---|
| `DELETE /api/v1/clients/{id}` | Cliente com projeto é recusado pelo banco (`409 cliente_com_projeto`, Bloco 4). A resposta conta `lancamentos_soltos` e `previstos_soltos`, que ficam com `cliente_avulso` |
| `DELETE /api/v1/finance/budgets/{id}?delete_generated=true` | Bloco 5: encerra (`ativo=false`), apaga os pendentes e só apaga a programação se não tem pago. Devolve `{ resultado: excluida\|encerrada, pendentes_apagados, pagos_mantidos }` |
| `GET /api/v1/finance/transactions` | Filtros novos:<br>• `period=both`: com ano (e mês), o do período pelo vencimento **ou** o pago no período pelo pagamento;<br>• `cash_from`/`cash_to`: os pagos pela data de caixa;<br>• `due_from`/`due_to`: os pendentes pelo vencimento;<br>• `fornecedor_id`;<br>• `orcamento_id` com `after`.<br>A categoria embutida traz `id`, `parent_id`, `dre_group` e `supplier_id` |
| `PATCH /api/v1/finance/transactions/{id}?mode=future\|all` | Item 298: o lançamento aberto recebe tudo menos a data, mesmo pago. Os outros da série: só os **não pagos** (com `include_paid: true`, os pagos também) e nunca pago nem data do pagamento. A descrição vai aos outros pela troca de nome |
| `DELETE /api/v1/finance/transactions/{id}` | Apaga também os arquivos dos anexos. Em série devolve `current_kept_paid`: o próprio, se pago, fica |
| `POST …/budgets/{id}/extend-backward` · `POST …/budgets/{id}/shorten` · `DELETE …/budgets/{id}/future-transactions` | `delete_existing_in_gap`: os não pagos do período saem e o mês é refeito · `keep_lancamento_id`: o lançamento em edição não sai · Nos três, os anexos saem junto |
| `POST /api/v1/finance/budgets/generate-month` | Só gera **para a frente** (R5-18): um mês apagado de propósito não volta se a programação já tem lançamento depois dele |
| `POST /api/v1/finance/budgets` · `PATCH` | `entra_saude_projeto` (Bloco 48), que passa aos lançamentos gerados |
| `POST /api/v1/finance/categories/seed-defaults` | Acrescenta "Aportes dos sócios" (Fora da DRE) e põe a raiz Equipe como custo direto |
| `POST /api/v1/suppliers/find-or-create` | O fornecedor arquivado não volta sozinho: `409 SUP-ARCHIVED` (R5-29) |
| `POST`/`PATCH /api/v1/suppliers` | `quote_sector_ids`: os tipos do fornecedor (Bloco 43). O banco preenche `tipo_produto` |
| `DELETE /api/v1/suppliers/{id}` | Fornecedor em uso: o banco recusa com `409 fornecedor_em_uso`, também para o Gerente, que não lê o Financeiro |
| `GET`/`PUT /api/v1/finance/margins/templates…` | O modelo do Tramo (sistema) guarda a margem do escritório em `office_template_margins` (Bloco 29). O novo projeto usa essa margem |
| `DELETE /api/v1/task-recurrences/{id}/tasks` · `POST …/unschedule-forward` | As ocorrências com hora lançada ficam (`kept_ids`). Com `include_with_hours=true` (tarefa de setor), saem todas |
| `GET /api/v1/tasks?ids=` · `GET /api/v1/task-overview` | Tarefas por id, até 200 · O setor da coluna traz `color` |
| `GET /api/v1/construction-templates` | Traz `stage_count`, com a padrão primeiro. Salvar as etapas mantém cada uma pelo id, com `concluido_quando` e `vale_para` |
| `GET /api/v1/team/members` · `/members/{id}` · `/team/birthdays` | Bloco 36: `valor_hora`, `phone` e `data_nascimento` só para a própria pessoa e a gestão |
| `PATCH /api/v1/briefings/{id}` | `if_updated_at`: recusa se outra pessoa salvou antes |
| Envio de arquivos (todas as rotas de upload) | Regra do Pedro (10/11):<br>• `project-files` aceita imagens, PDF, `.docx`, `.xlsx` e `.pptx`; saíram `.doc`, `.xls`, `.ppt` e o iWork;<br>• o zip do Office tem de ter a pasta certa e não pode ter macro (`415 FILE-MACRO`) |
| Leitura de arquivos (`/files/sign`, `/files/sign-many`) | A pasta `<projeto>/cotacoes/` só a gestão lê (Bloco 43). O convidado do portal só lê o que o plano do escritório libera (`guest_portal_allows_object`, Bloco 10) e só envia ao diário com "Obra no portal" |

## Versão do v1 de 13/12/2026 (migration 014, Blocos 37 e 54 a 62)

A versão final da V1 (etiqueta `versao-2026-12-13` do Pedro). As regras novas do banco valem por baixo de todas as rotas, e as funções novas rodam como a pessoa logada (`RunAsUser`). Nenhuma rota deixa a pessoa definir uma configuração de sessão (`app.socio_dre`, `app.transfer_ownership` e as outras): só as funções do banco as ligam.

Códigos novos no `code`: `dre_da_pessoa`, `chave_pessoa`, `so_titular`, `aporte_*`, `convite_*`, `agenda_sem_responsavel`, `horas_convite_pendente`, `ajuda_*`.

**Rotas novas**

| Rota | O que faz |
|---|---|
| `GET /api/v1/team/socios` | `[{ profile_id }]`: os sócios do escritório (o Titular primeiro), pela função `office_socios`. Qualquer pessoa ativa lê (Bloco 54) |
| `GET /api/v1/team/members/{id}/invite-links` | `{ tarefas, itens, horas }` do convite pendente: as tarefas (com `projeto`, `start_date`, `due_date`, `agendada`, `concluida`) e os itens de checklist de que ele é responsável, e quantos registros de horas há em nome dele. Quem não é convite pendente daqui: `404` (Bloco 60) |
| `GET /api/v1/finance/categories/dre-periods?offset=&limit=` | Os períodos da linha da DRE das categorias de pessoa (`transaction_category_dre_periods`), até 1.000 por página. `vale_a_partir_de` vem como texto (`-infinity` = desde sempre). Ninguém grava pela API (Bloco 58) |
| `POST /api/v1/finance/categories/socio-aporte { root_id, profile_id }` | Aportes dos sócios › [sócio], pela função `ensure_socio_aporte`: a já ligada, a antiga de mesmo nome ou uma nova. Devolve a categoria (Bloco 56) |
| `POST /api/v1/briefings/continue { source_briefing_id, target_project_id }` | `201 { id }`: a continuação do briefing num projeto do mesmo cliente, pela função `continue_briefing` (Bloco 57) |
| `GET /api/v1/briefings/{id}/links` | `{ origem, continuacoes }`: de onde o briefing veio e onde continua, cada um com `projectId`, `nome` e `status` (Bloco 57) |
| `GET /api/v1/help/feedback?artigo=` · `PUT /api/v1/help/feedback { artigo, util, observacao?, versao? }` | "Este artigo foi útil?": a resposta da própria pessoa (ou `null`) · grava ou troca. `observacao` ausente ou `null` não mexe; `''` apaga. O escritório, o papel e o Sócio vêm do banco (Bloco 61). A coleta das respostas não é rota do escritório |

**Rotas que mudaram**

| Rota | O que mudou |
|---|---|
| `DELETE /api/v1/team/members/{id}?novo_responsavel=` | Pela função `excluir_convite` (Bloco 60): passa as tarefas e os itens do convite para `novo_responsavel` (sem ele, só se nenhuma tarefa estiver agendada) e apaga o convite. Devolve `{ tarefas, itens, para }`. Quem tem conta ou foi arquivado: `convite_nao_pendente`; quem não gerencia o papel: `convite_sem_permissao` |
| `POST /api/v1/team/transfer-ownership` | `my_new_role` aceita `socio`: o Titular antigo fica Administrador com a chave ligada (Bloco 54). O e-mail usa o nome "Sócio" |
| `GET`/`PATCH /api/v1/team/members…` | O campo `pode_corrigir_ponto` (Bloco 55). Quem grava é decidido pelo banco: ninguém liga o próprio |
| `POST /api/v1/team/members/{id}/reactivate` | Continua um `UPDATE` em `profiles`: o gatilho do Bloco 62 põe a linha da DRE na da Equipe a partir do dia |
| `POST /api/v1/time-logs` | O convite pendente não recebe horas (`horas_convite_pendente`, Bloco 60) |
| `GET`/`POST /api/v1/briefings` | A lista traz `project.client_id`; criar aceita `title` (o título do original, na cópia). A API nunca acrescenta `data.itensProjeto` (Item 5) |
| `GET /api/v1/guest/projects/{id}/documents` | O briefing traz `continued_from_project_name` ("Continuação do briefing de [nome]", só o nome) |
| `GET /api/v1/finance/categories…` | Trazem `socio_profile_id` e o `system_key` `aportes_socios`. O `seed-defaults` marca a raiz "Aportes dos sócios" e a deixa fora da saúde do projeto |
| Propostas (`/proposals/*`, `/projects/{id}/proposal-state`, atas e conteúdo de projeto em `Proposta`) | Bloco 37: a proposta é só da gestão. Para o Coordenador e o Colaborador, o projeto em `Proposta` não existe (`404` ou lista vazia) |

## Cobrança: licença e link de gestão (migration 015, Etapa 4, 16/12/2026)

Ligam o Tramo à `api/tramo-admin`. As duas ficam desligadas (`503`) enquanto as chaves de `[billing]` estiverem vazias (`APP_BILLING__...`).

| Rota | Quem | O que faz |
|---|---|---|
| `POST /api/v1/integration/license` | **só a tramo-admin, sem login**: `X-App-Key`, `X-Timestamp` (segundos Unix, ±5 min) e `X-Signature` = HMAC-SHA256(segredo, `timestamp + "." + corpo cru`) em hexadecimal | Recebe o evento de licença (`license.created\|updated\|renewed\|past_due\|suspended\|canceled\|reactivated`, sempre com a licença inteira) e o aplica pela função `app.apply_license_event`. `200` com `data.result`: `applied`, `duplicate` (mesmo `event_id`), `stale` (mais antigo que o último aplicado) ou `ignored_manual` (o escritório tem licença manual). `400 VAL-BODY` (não é JSON objeto) ou `400 VAL-EVENT` (evento mal formado; a mensagem diz o campo), `401 INTEGRATION-AUTH` (**sempre o mesmo texto**, não importa o que errou), `404 OFFICE-NOT-FOUND`, `503 INTEGRATION-OFF` (sem chave configurada). O segredo anterior (`license_secret_previous`) também vale, para trocar sem parar a entrega |
| `POST /api/v1/integration/catalog` | **só a tramo-admin, sem login**, com a mesma assinatura da rota da licença (mesmo par de chaves) | Recebe o catálogo de planos (`catalog.published`: o catálogo inteiro, com nome, ordem, à venda, versão, preços em centavos, funções e limites de cada plano, e qual é o plano do teste grátis) e o aplica por `app.apply_catalog_event`. `200` com `data.result`: `applied` (`plans`, `trial_plan` aplicado ou null, `ignored_limits`: chaves de limite que o Tramo não conhece), `duplicate` ou `stale`. Os planos que vêm no evento são **trocados** (funções e limites substituídos); os que não vêm ficam como estão; o plano do teste só muda se ele veio entre os planos. Evento com qualquer plano mal formado: `400 VAL-EVENT` e nada é gravado. Demais códigos como a rota da licença |
| `GET /api/v1/plans` | qualquer pessoa logada | O catálogo que o Tramo conhece: `{trial_plan, plans: [{plan, name, sort, on_sale, version, monthly_cents, annual_cents, published_at, features: [chaves], limits: {chave: número ou null}}]}`, ordenado por `sort`. `version` e preços ficam `null` nos planos que ainda não vieram da cobrança (basic, pro e premium de partida). `limits` com `null` = sem teto. Quem decide o que mostrar é o app (`on_sale`) |
| `POST /api/v1/subscription/management-link` | **só o Titular** (`owner`; o Sócio não: PERMISSOES.md) | Cadastra ou atualiza o escritório na tramo-admin (`POST /clientes`: nome, Titular, CNPJ/CPF só com dígitos e o fim do teste) e pede o link de uso único (`POST /sessoes-gestao`, com a equipe de hoje). Devolve só `{url, expires_at}`: o navegador nunca vê chave nenhuma. `403 FORBIDDEN` (não é o Titular), `409 LICENSE-MANUAL` (licença dada à mão: sem assinatura online), `422 OFFICE-DOCUMENT` (o escritório não tem CNPJ ou CPF, ou o que veio no corpo não existe). Corpo opcional `{document}`: CNPJ (só numérico) ou CPF, com ou sem máscara; os dígitos são conferidos e o número é gravado no cadastro do escritório antes de pedir o link, mesmo com o teste vencido (`app.set_office_document`, migration 018), `422 BILLING-REJECTED` (a cobrança recusou os dados), `502 BILLING-UNREACHABLE` / `BILLING-ERROR`, `503 BILLING-OFF` (sem chave, cobrança desligada no ambiente ou front da gestão sem endereço) |

**Como a licença vira plano.** `plan_resolve` (o banco) usa os `resources` da licença da plataforma (funções ligadas e limites, já somados com os pacotes; limite `null` = sem teto) e, sem `resources` (as licenças manuais), o catálogo de sempre. Teste, carência de 7 dias, somente leitura e as travas de limite não mudaram. `valid_until` é obrigatório no evento: licença ativa sem validade seria permanente, e só a manual pode ser. O registro de cada evento fica em `license_events` (`result`: `applied`, `stale` ou `ignored_manual`).

## Uso do sistema e consumo do plano (migration 019; `/usage/plan` em 30/12/2026)

| Rota | Quem | O que faz |
|---|---|---|
| `POST /api/v1/usage/screen` | logado | O app avisa qual tela abriu (só o nome; ids viram `:id`). `204` |
| `POST /api/v1/usage/signup-view` | sem login | A tela de cadastro foi aberta por um navegador que nunca entrou. `204` |
| `GET /api/v1/usage/storage` | logado | `{used_bytes, limit_bytes, margin_percent, state}` com o limite que vale (no teste grátis, o do teste) |
| `GET /api/v1/usage/plan` | **só o Titular** | O que já foi usado do plano: `{projects_open, projects_total, clients_total, client_guests, builder_guests}`; cada `*_guests` = `{total, projects, max_in_project}` (o limite é por projeto; o revogado não conta) |
