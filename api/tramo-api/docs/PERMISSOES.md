# Permissões: onde cada restrição da UI mora (banco ou API)

> Registro do achado de 2026-10-28, feito na revisão da fatia 2.2b. Vale para todas as fatias seguintes.

## O achado

1. **A fonte da verdade das permissões da UI é o código do front (`tramo`), não o `tramo_mapa_permissoes.md`.** O mapa é
   anterior e está defasado. Na tela de Equipe ele dizia "convidar e arquivar = owner/admin"; o código usa `canManageRole`
   (owner qualquer papel; admin manager/team/member; manager team/member), que é **exatamente** a função do banco
   `caller_can_manage_role`. A primeira versão da API (2.2b) seguiu o mapa e ficou **mais restritiva que a tela**: um manager veria
   o botão e levaria 403. Corrigido na mesma fatia (convidar, arquivar, reativar, excluir convite pendente e a aba Arquivados).
2. **Boa parte do que a UI restringe o banco já impõe.** Quando é assim, a API não repete a regra: herda ao rodar como
   `authenticated` (RLS e guardas). Repetir criaria duas verdades que divergem, como aconteceu acima.
3. **Onde o banco não impõe, a UI é a única barreira.** Esses são os buracos que importam.

## Onde mora cada regra

| Tipo de regra | Mora em | Por quê |
|---|---|---|
| **Quem pode escrever ou alterar** (protege o dado) | **Banco** (policy ou guarda) | Vale para todo endpoint presente e futuro, sem lembrar de repetir; é o que o Pedro já faz (`guard_profiles_update`, `guard_last_owner`...) |
| **O que cada tela mostra** (leitura por rota) | **API** (`TramoPermissionsU.pas`) | Regra de apresentação, por rota; permite mensagem melhor e ficar granular depois (D3) |
| Leitura de dado **sensível** (financeiro, valor/hora) | **Banco** | Não pode depender de a API lembrar |

## O que o banco impõe hoje (conferido em `db/migrations/002_rls_policies.sql`)

| Área | Banco | Só a UI restringe |
|---|---|---|
| Equipe: convidar, arquivar, papel | Hierarquia (`caller_can_manage_role`) + guardas | nada |
| Financeiro: `lancamentos`, metas, `configuracoes_financeiras` | owner/admin | nada |
| Clientes | por papel (várias policies sobrepostas) | nada relevante |
| Horário de funcionamento, cores das pessoas | manager+ | nada |
| **Setores (escrever)** | **só isola por escritório** (`office_sectors_policy`, `FOR ALL`) | **rota manager+** |
| **Lista de arquivados (ler)** | **só isola por escritório** (`profiles_select`) | **tela manager+** |
| **Propostas** (`project_proposals`) | **só isola por escritório** | **página decide (manager+)** |
| Projetos: criar, editar, arquivar, perdido, apagar | **FECHADO na migration 005**: INSERT/DELETE manager+; UPDATE manager+ muda tudo, os demais papéis só `current_column_id` (guarda `a_guard_projects_update`). Antes: `Isolamento_Projetos` e `Office view projects` deixavam qualquer pessoa do escritório gravar | nada (a API repete a regra para devolver 403 claro) |
| Clientes (escrever) | **FECHADO na 005**: owner, admin, manager (a policy `Office Manage Clients`, que incluía o team, saiu) | nada |
| Visibilidade de projetos para team/member | o banco ainda entrega o escritório inteiro (`Member Vê Projetos`, `Office View Projects`) | **FECHADO na API**: a lista traz só os projetos da equipe e nunca proposta aberta; por id, proposta aberta é 404 |
| Equipe do projeto, atas, funil, fases, recolher/reabrir, fechar contrato (o gatilho) | policies e funções por papel | nada |
| Tarefas: criar, editar, mover, apagar, checklist, colaboradores, agendamentos | **D10 e `can_edit_task()`**: team/member só em projeto onde estão na equipe, ou avulsa deles; apagar só a que criou e sem horas | nada (a API herda) |
| Série de repetições ao apagar a primeira tarefa | **gatilho `fn_task_recurrence_handoff` (DEFINER)**, já no banco | o service do front ainda repete a regra |
| **Leitura de tarefas** | o escritório inteiro, para todo papel (`project_tasks_select`) | a **Central de Tarefas** (`/projects/tasks`) é manager+; calendário e Minhas Tarefas são para todos e filtram no navegador |
| **Cronômetro e horas lançadas** (`task_time_logs`) | `task_time_logs_*`: ligar exige ser o responsável, da equipe do projeto ou manager+; **cronômetro aberto de outra pessoa só manager+ enxerga**; alterar/apagar só o dono ou manager+; um cronômetro aberto por pessoa (índice único, `23505`) | nada (a API herda) |
| **Ponto do dia** (`work_shifts`) | `guard_work_shifts`: sem sobreposição nem futuro; **só o owner ajusta o PRÓPRIO ponto manual** (quem não é owner só fecha o próprio período aberto, reabre em até 5 min ou troca o motivo); gestão cria e edita o de quem está abaixo; apagar por `caller_can_manage_user`; um período aberto por pessoa | nada (a API herda) |
| **Histórico de atividade** (`task_activity_log`, `task_status_history`) | leitura do escritório inteiro (`*_select`, `office_id = get_my_office_id()`), como as tarefas | a tela do projeto/tarefa decide quem abre o histórico |
| **Recalcular a estimativa** (`programmed_hours`) | o UPDATE passa pela policy de `project_tasks` (D10): team/member só onde estão na equipe | nada (a API herda: `403` se a policy escondeu a linha) |
| **Leituras do calendário** (`/calendar/*`) | leitura do escritório inteiro (`project_tasks_select`, `task_time_blocks`, `task_comments`, `task_status_history`); **tarefa antiga sem `office_id` fica invisível** (a policy exige o escritório) | o calendário filtra por responsável, projeto e fase "Em Obra" no navegador; abaixo de manager o front pede só os itens de checklist da própria pessoa (`assignee_id`) |
| **Repetição de tarefas** (`task_recurrences`) | a série é do escritório inteiro (`task_recurrences_office_policy`, `FOR ALL`); gerar ocorrências é criar tarefa avulsa, e aí vale a D10 (abaixo de manager só avulsa **para si**); apagar tarefa segue a policy de DELETE (nem todo papel apaga a de outra pessoa); gatilho `fn_task_recurrence_handoff` passa a série para outra repetição | **estender as séries de outras pessoas é só manager+** (`rlRecurrenceAll`): sem isso o banco recusaria a criação e a abertura de uma página derrubaria o resto. A UI já filtra assim (Item 270, Q-270.4) |
| **Modelos de projeto** (`project_templates`, tarefas e checklists do modelo, ocultar, ordem) | modelo de **sistema** só leitura; **fase** do modelo só manager+ e nunca "Geral" (CHECK); modelo em uso não se apaga (FK). **Mas** `project_templates` (`Isolamento_Templates`, FOR ALL), as tarefas e checklists do modelo (`Template_Tasks_Seguras`, `Template_Checklists_Seguros`), `office_hidden_templates` e `office_template_order` aceitam escrita de **qualquer papel** do escritório | **FECHADO na API** (`rlTemplatesWrite`, manager+): as rotas `/projects/templates*` da UI são manager+. Fechar no banco fica como a 005: decisão do usuário e do Pedro |
| **Modelos de obra** (`construction_templates` e etapas) | só isola por escritório (qualquer papel escreve) | **FECHADO na API** (`rlTemplatesWrite`); a rota `/construction-templates/:id` da UI é manager+ e depende do plano |
| **Modelos de briefing** (`briefing_templates`) | modelo de sistema só leitura (policies); ocultar só manager+ (`ohbt_*`). **Mas** criar, editar e apagar modelo do escritório aceita qualquer papel | **FECHADO na API** (`rlTemplatesWrite`): só a lista de Briefings (manager+) grava modelos; o formulário só lê e registra perguntas aprendidas |
| **Briefings** | manager+ e team gravam (`Gestão Total Briefings`, `Team Edita Briefings`), o member só lê, o cliente do portal lê o do projeto dele; **leitura é do escritório inteiro** para staff | criar: manager+ sempre e **team só na equipe do projeto** (API: o botão "Criar briefing" do projeto, Q-270.12); **apagar: manager+** (`rlBriefingsManage`; o banco deixa o team apagar, a lista de Briefings é manager+) |
| **Perguntas aprendidas** | gravam owner/admin/manager/team (`olq_insert_office`, `olq_update_office`), apagam manager+ (`olq_delete_mgr`) | nada (a API herda) |
| **Financeiro** (`lancamentos`, `orcamentos`, `metas_*`, `configuracoes_financeiras`, `lancamento_anexos`) | **owner/admin** em leitura e escrita (`Strict Finance Lancamentos`, `Strict Finance Orcamentos` e `Management manage orcamentos` conferidas: as duas dos orçamentos dizem owner/admin; `metas_*_owner_admin`, `Financas_Config_Seguras`, `lancamento_anexos_*`); o convidado do projeto lê as receitas do projeto dele (`Guests can view project receipts`) | `rlFinance` (owner/admin) devolve **403** claro: sem ele um manager receberia lista **vazia** da RLS, e só a tela esconderia o menu |
| **Categorias financeiras** | leitura: o escritório inteiro (`Office view categories`); escrita: owner/admin (`Management manage categories`); gatilhos protegem as categorias da equipe e as de sistema (nome, mãe, apagar) e proíbem filha de categoria ligada a fornecedor. **Nível máximo: o banco NÃO limita** | `rlFinance` na escrita; **limite de 3 níveis imposto na API** (`CAT-DEPTH`) |
| **Fornecedores** | leitura: o escritório; escrita: owner/admin/manager/**team** (`Management manage suppliers`). A tela (Clientes › Fornecedores) é manager+; os lançamentos (owner/admin) criam fornecedor por nome | **FECHADO na API** (`rlClientsWrite`): o `team` não grava, como na tela |
| **Margens esperadas** | `offices` e `transaction_categories`: owner/admin; **`project_templates.expected_margin`: qualquer papel** (a policy do modelo é do escritório todo); `projects.expected_margin`: guarda da 005 (manager+) | `rlFinance` nas margens de escritório, modelo e categoria (a tela é o Dashboard Financeiro); margem de UM projeto: `rlProjectsManage` (manager+, igual ao banco) |
| **Arquivos do projeto** (`project_files`, `project_folders`) | leitura: equipe do escritório do projeto **e convidado ativo** (`*_guest_select`); inserir: qualquer pessoa do escritório (`created_by = auth.uid()`); apagar/alterar: **quem enviou ou manager+**; o convidado não grava | nada (a API herda). O arquivo em si: **assinar** exige o mesmo (equipe do escritório do projeto ou convidado ativo do projeto, decidido pelo banco) |
| **Itens e referências do projeto** | itens: equipe lê e grava; o **convidado cliente** lê, cadastra e altera/apaga os DELE (`project_items_client_guest_*`); referências: o cliente lê (`project_references_client_guest_select`); alterar/apagar: quem criou ou manager+ | nada. Na assinatura da foto/arquivo a API repete a distinção: **construtor não assina** `itens/` nem `referencias/` (só o cliente), mas assina os arquivos e o diário |
| **Anexos de lançamento** (`lancamento_anexos`) | owner/admin do escritório (`lancamento_anexos_*`); o escritório vem do gatilho | `rlFinance` (403 claro); a assinatura só para owner/admin do escritório do lançamento (conferida pela RLS do lançamento) |
| **Foto de perfil e logo** (buckets `avatars`, `logos`) | no Supabase os dois buckets **não tinham dono** (achados #12 e do logo, auditoria): qualquer autenticado gravava | **FECHADO na API**: o servidor nomeia a foto com o id de quem enviou; o **logo é owner/admin** (`rlOfficeBrand`, a tela de Configurações é owner/admin). Leitura pública, como o bucket |
| **Convidados do portal** (`project_guests`) | qualquer pessoa do escritório lê e grava, **inclusive o `invite_token`** de quem ainda não aceitou (policy `Team members can manage project guests`); o convidado lê o próprio convite; o aceite é `claim_invite` (DEFINER: e-mail e prazo); limite por tipo e plano são do gatilho `fn_guard_project_guest_plan` (com trava); **não confere que o projeto é do escritório do convite** | **`rlGuestsManage` (owner/admin/manager)** para listar, convidar, revogar e reativar (a UI só mostra "Convidados" a eles); o projeto TEM de ser do escritório (404); e-mail de gente da equipe recusado; aceite com e-mail verificado, e-mail igual, prazo e conta que não é de equipe, cada recusa com código e mensagem |
| **Etapas da obra** (`project_construction_stages`) | equipe do escritório lê; criar, mudar, apagar: `can_work_on_project` (owner/admin/manager ou equipe do projeto); o convidado ativo (cliente ou construtor, Item 258) lê e muda **só o status** (`guard_guest_stage_update`) | nada novo (a API herda). A recusa leva a mensagem da tela; a do convidado vem antes do gatilho, com `GUEST-STAGE-STATUS-ONLY` |
| **Diário de obra** (`project_construction_notes`) | o escritório lê; escreve `can_work_on_project`; o convidado ativo lê e escreve em nome próprio (`user_id = auth.uid()`); mudar e apagar: o autor ou manager+ (o convidado não) | nada novo na regra. A API só aceita fotos do projeto, enviadas pela própria pessoa e ainda não usadas em outra nota |
| **Fotos da obra** (bucket `construction_media`) | no Supabase: subia quem era do escritório ou convidado ativo do projeto; apagava **só o dono do objeto** | **o nome do arquivo leva quem enviou** (`projeto/usuário/hora_nome`): envia quem pode trabalhar no projeto ou o convidado ativo; apaga foto solta quem enviou ou manager+; foto de nota só sai com a nota (ou ao ser tirada dela) |
| **Consultas em lote da Fase 3** (`GET /tasks?project_ids=…`, `/time-logs?project_id=…`, `/projects/pipeline`, `/task-checklists/progress`…) | as mesmas policies das consultas que elas substituem (escritório; horas abertas de outra pessoa só manager+; `team`/`member` só projetos da equipe e nunca proposta aberta, também no Pipeline) | nada novo: rodam como a pessoa (`rlNone`) e a RLS decide; projeto de outro escritório na lista não devolve dado |
| **Resumo financeiro do projeto** | lançamentos do projeto pela RLS: owner/admin da equipe ou o convidado ativo do projeto (que já não vê categoria fora da "saúde do projeto") | sem regra extra: manager abre o projeto e recebe contratado e zeros (igual ao front de hoje) |

Os em negrito são os buracos conhecidos. Na API, cobertos por `TramoPermissionsU`: arquivados, setores, propostas
(`rlProposals`), clientes e fornecedores (`rlClientsWrite`), projetos (`rlProjectsManage` para criar e apagar; `rlProjectsEdit`, que inclui o Coordenador, para editar, desde 16/11/2026), modelos (`rlTemplatesWrite`), briefings (`rlBriefingsManage`) e o
financeiro (`rlFinance`).

### As três decisões, resolvidas em 2026-10-28 (sem mexer no front)

1. **`projects` fechado no banco** (`migrations/005_ui_permissions.sql`). INSERT e DELETE: owner, admin, manager. UPDATE: owner, admin,
   manager mudam tudo; os demais papéis só movem `current_column_id` (o Kanban pessoal grava isso no projeto). A guarda
   `a_guard_projects_update` (gatilho; nome com `a_` para disparar antes dos outros) compara o que foi enviado e recusa qualquer outra
   coluna com `42501`. O que roda por dentro do banco continua passando porque as funções `SECURITY DEFINER` (ex.:
   `update_project_progress`, que recalcula o progresso quando um colaborador conclui a tarefa) rodam como dono, não como
   `authenticated`: **testado** (o colaborador conclui a própria tarefa e o progresso é recalculado). Saíram 6 policies frouxas
   (`Isolamento_Projetos`, `Office view projects`, `Office Manage Projects`, `Team Edita Projetos` e as duas "do criador"); a
   **leitura não mudou**. Escritas do front que continuam valendo: tudo que ele faz hoje em `projects` é de manager+ (criar por RPC,
   editar, arquivar, perdido, orçamento, margem, categoria) exceto `current_column_id`, que segue liberado.
2. **Visibilidade de team/member no servidor.** `GET /projects` devolve só os projetos da equipe e nunca proposta aberta; `GET
   /projects/{id}` dá 404 para proposta aberta. A regra de "proposta aberta" é a do front (`isOpenProposalProject`) reescrita em SQL, com
   as etapas do funil DO ESCRITÓRIO (as padrão se nunca salvou). A equipe do projeto não é exigida por id: a tela só filtra a lista, e
   exigir mais quebraria quem abre um projeto pelo briefing ou pela tarefa. O banco continua entregando o escritório inteiro: a
   proteção é da API, que é a única porta depois do corte.
3. **Clientes: o team deixa de escrever** (a mesma 005). Saiu a policy `Office Manage Clients`; ficam `Gestão Total Clientes` e as
   `Management … clients` (manager+). A leitura continua para todos os papéis internos.

### Para o Pedro (Supabase)

A 005 é **idempotente** e usa só objetos que já existem no Supabase (`has_role`, `get_my_office_id`, `auth.uid`). Não foi aplicada lá:
é decisão dele, e conferir antes numa cópia. Para desfazer: `005_ui_permissions.down.sql` (devolve as policies como estavam). Riscos a olhar
antes de aplicar: (a) qualquer outro caminho do front que grave em `projects` com papel abaixo de manager (levantei todos: só o Kanban
pessoal); (b) a ordem alfabética dos gatilhos (a guarda precisa disparar antes de `on_project_insert_sync`; o nome `a_guard_…` garante).

### Como provar cada camada

Na bateria histórica (`tests/verify.cjs`, seção 23, que ficou só em `C:\GitdigitallTI\tramo\backend\tramo-api\tests`): as regras do BANCO são testadas sozinhas (`asUser`: papel `authenticated` + identidade, sem a API) e as do
SERVIDOR pela API. Se uma das duas camadas fosse removida, a outra ainda seguraria, e o teste de cada uma continuaria passando.

### Aberto (2.8): fechar no banco o que só a API fecha nos convidados

Dois buracos do banco que a API fecha e o teste mostra **no banco sozinho**: (1) a policy `Team members can manage project guests` deixa **qualquer pessoa do escritório** ler o `invite_token` (a credencial do link) e gravar convite; (2) o banco só confere o escritório do convite, **não o do projeto**:
um gerente consegue gravar convite para um projeto de **outro** escritório (e o convidado ativo lê as notas e etapas desse projeto, porque as policies de convidado não conferem o escritório). Fechar no banco é uma migration como a 005 (policy manager+ e um CHECK/gatilho `office_id` do convite = `office_id` do projeto), **decisão do usuário e do Pedro**; enquanto isso a API segura.
Também só na tela: a trava por plano de `construction_diary`, `construction_templates`, `portal_construction`, `portal_files` e `portal_finance` (o banco só impede **convidar** sem `client_portal`/`builder_portal`); as travas de funções pagas do Pedro (R277-1/R276-8), quando entrarem no banco, a API herda.

### Aberto (2.6): fechar no banco o que só a API fecha no financeiro

Dois casos em que o banco aceita mais que a tela e só a API segura: **fornecedores** (o `team` grava no banco) e **`project_templates.expected_margin`** (qualquer papel). São de baixo risco (nada sensível), e
fechar no banco seria mais uma migration como a 005 (decisão do usuário e do Pedro). O financeiro em si **não tem esse buraco**: o banco já é owner/admin.

### Aberto (2.4): leitura de tarefas e do histórico

O banco entrega **todas as tarefas do escritório a qualquer papel** e a API (`/task-overview`, `/task-activity`) faz o mesmo, porque o calendário e as telas
de tarefas são abertas a todos e o front filtra no navegador. O histórico de atividade segue a mesma regra (a policy é só por escritório); um `member`
chamando `GET /task-activity?project_id=` de um projeto onde não está na equipe recebe os eventos dele, como recebe as tarefas. A rota **Central de Tarefas** é manager+ só na UI. Impor no servidor o que
cada papel vê (por exemplo, `member` só vê as tarefas dele e as dos projetos da equipe) muda o calendário e o kanban pessoal: é decisão de
produto (Pedro). Enquanto isso, é o mesmo comportamento de hoje.

## O que mudou com a migration 011 (versão do v1 de 14/11/2026)

A tabela acima é de 28/10. Com a 011, os Blocos do Pedro passam a valer no banco do v2. Onde ela diverge da tabela, **vale esta lista**:

| Área | Agora |
|---|---|
| **Projetos: editar as informações** | A 011 **retira** as policies, o gatilho e a `guard_projects_update` de `projects` que a 005 tinha posto. Vale o Bloco 8 do Pedro: o Coordenador (team) edita as informações do projeto e o briefing; criar, arquivar e apagar continuam manager+ |
| **Visibilidade de projetos para team/member** | **Fechado no banco** (Bloco 31, `member_can_read_project`): o Colaborador e o Coordenador fora da equipe não leem o projeto, nem as tarefas e os arquivos dele. A API continua filtrando a lista |
| **Excluir cliente com projeto** | O banco recusa (Bloco 4, `cliente_com_projeto`) |
| **Apagar programação com pago** | O banco recusa (Bloco 5, `programacao_com_pago`); a API encerra |
| **Apagar tarefa, setor ou projeto com horas lançadas** | O banco recusa (Blocos 12 e 15, `tem_horas`); a tarefa de setor passa as horas ao setor |
| **Fornecedor em uso** | O banco recusa a exclusão (Bloco 2, `fornecedor_em_uso`), também para quem não lê o Financeiro |
| **Pessoa arquivada** | Fica sem papel: `has_role` devolve falso (Bloco 9) |
| **Escritório em somente leitura** | Gatilho `a0_somente_leitura` em todas as tabelas de escrita (Bloco 19, `somente_leitura`) |
| **Valor/hora por período** (`profile_hourly_rates`) | A gestão de pessoas (`rlPeopleDetails`) e o banco (Bloco 34) |
| **Chave do Titular** (`office_admin_keys`) | Só o owner grava (Bloco 33) |
| **Cotações** (`project_quotes` e afins) | Plano Pro+ (`fora_do_plano`) e só a gestão grava (Bloco 43). A pasta `<projeto>/cotacoes/` só a gestão lê (API) |
| **Meu Kanban** (`personal_board_*`) | Só o dono, pelo RLS (Blocos 45 e 47) |
| **Atas dos setores** (`sector_meetings`) | Conforme o Bloco 44 |
| **Margem do modelo do Tramo** (`office_template_margins`) | Owner e admin (Bloco 29) |
| **Colunas privadas** (`valor_hora`, `phone`, `data_nascimento`) | **Na API** (Bloco 36): só a própria pessoa e a gestão. O banco ainda entrega a coluna a quem lê a linha |
| **Portal do convidado** | O plano do escritório decide o que o convidado lê no armazenamento (Bloco 10, `guest_portal_allows_object`, aplicado pela API) |

## O que mudou com a migration 014 (versão do v1 de 13/12/2026)

Os Blocos 37 e 54 a 62 do Pedro. Onde a lista da 011 diverge desta, **vale esta**:

| Área | Agora |
|---|---|
| **Propostas** (Bloco 37) | **Só a gestão** (owner, admin, manager). As policies `projects_proposta_gestao` e `project_proposals_gestao` escondem do Coordenador e do Colaborador o projeto em `Proposta`, a proposta e tudo o que se lê pelo projeto (atas, estado da proposta) |
| **Sócio** (Bloco 54) | Não é papel: é o Titular ou o Administrador com a chave ligada (`profile_is_socio`). Só o Titular faz e desfaz um Sócio (`so_titular`). O Sócio configura a equipe como o Titular, menos a assinatura e a titularidade. A linha da DRE da pessoa segue o Sócio e só as funções do banco a trocam (`app.socio_dre`, `dre_da_pessoa`) |
| **Transferir a titularidade** | Só o Titular; o destino dele pode ser `socio` |
| **Corrigir o próprio ponto** (Bloco 55) | O Titular, o Sócio e quem tem "Pode corrigir o próprio ponto" ligado (`caller_pode_corrigir_ponto`). O interruptor é dado de gestão: quem configura a pessoa liga; ninguém liga o próprio; o banco zera ao arquivar e ao trocar de papel. Toda correção fica em `work_shift_changes` (lê a própria pessoa e a gestão; ninguém grava pela API) |
| **Aporte do sócio** (Bloco 56) | Embaixo de "Aportes dos sócios" (`aportes_socios`) só há Aportes › [sócio], de quem é sócio; o aporte nunca tem projeto (`aporte_*`). Criar é `ensure_socio_aporte`, com as regras do Financeiro |
| **Continuação do briefing** (Bloco 57) | A gestão e o Coordenador (sem proposta), só entre projetos do mesmo cliente e para um projeto sem briefing (`continue_briefing`) |
| **Excluir convite pendente** (Bloco 60) | Pela `excluir_convite`: quem gerencia o papel do convite (`caller_can_manage_role`); o convite arquivado não se apaga. O convite pendente não recebe horas (`horas_convite_pendente`) |
| **"Este artigo foi útil?"** (Bloco 61) | Cada pessoa grava e lê só a própria resposta; a tabela `ajuda_respostas` fica fechada para `authenticated` (sem regra) |
| **Reativar** (Bloco 62) | Continua um `UPDATE` em `profiles`; a pessoa volta como Administrador (só o Titular faz Sócios) e a linha da DRE vai para a da Equipe a partir do dia |
