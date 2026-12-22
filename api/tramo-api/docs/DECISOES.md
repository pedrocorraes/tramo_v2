# Decisões e regras de projeto

> As regras que valem para toda a API, as decisões de segurança, o registro do que os testes provaram e as decisões da fatia 2.2b. Os achados do Delphi/FireDAC estão em [ACHADOS-DELPHI.md](ACHADOS-DELPHI.md); as permissões, em [PERMISSOES.md](PERMISSOES.md).

## Regras de projeto (valem para todas as fatias)

1. **Toda requisição de usuário roda em `RunAsUser`** (`TramoDbU.pas`): uma transação com `SET LOCAL ROLE authenticated` e o
   claim `request.jwt.claim.sub`. Com isso as **190 policies e as guardas por papel do banco valem** (a API é a autoridade, a
   RLS é a segunda barreira de graça). Provado: `current_user = authenticated` e `auth.uid()` = id do token, em 80
   requisições simultâneas de dois usuários sem mistura.
2. **Dentro do callback, toda consulta passa o `ATx`.** Uma consulta sem a transação pega outra conexão, roda como dono e sem
   identidade (sem RLS) e ainda arrisca esgotar o pool. `RunAsAdmin` (sem papel e sem identidade) só para cadastro de
   identidade, jobs e manutenção, nunca para endpoint de usuário.
3. **`uuid` entra e sai como texto** (`CAST(:p AS uuid)` / `CAST(col AS text)`), sempre (achado 1 em [ACHADOS-DELPHI.md](ACHADOS-DELPHI.md)).
4. **A conta é conferida a cada requisição** (existe, não bloqueada, `profiles.is_active`, e-mail confirmado): arquivar ou
   bloquear vale na hora, sem esperar o token expirar. O Auth do Framework guarda o cadastro em memória e aceitaria quem já
   logou; por isso o login recusa conta arquivada antes de chamá-lo.
5. **Recusa do banco vira HTTP certo** (`TramoControllerU.RenderException`): `42501` (RLS/permissão) → **403**, `23505` → 409,
   `23503` → 409, `23514`/`23502` → 422, `22P02` → 400, `P0001` (guardas, com a mensagem escrita para a pessoa) → 422,
   deadlock → 503. Detalhe técnico vai para o log, nunca para o cliente.
6. **O fonte Delphi é ASCII.** O compilador lê `.pas` sem BOM como ANSI: um acento literal vira mojibake na resposta
   (`confirmaÃ§Ã£o`). Texto com acento usa o escape `\u00e7` e passa por `Pt()` (`TramoUtilU.pas`). **Ferramentas que gravam
   arquivos podem converter esses escapes em caracteres reais ao salvar.** O `build.cmd` roda `tools\check-ascii.cjs` e
   **recusa o build**; para consertar: `node tools\ascii-fonte.cjs .`
7. **Comentário Delphi `{ }` não pode conter chaves**; descrever JSON em comentário usa `//`.
8. **Sem Realtime.** O front só recarrega a cada 60 s; não há WebSocket a reproduzir.
9. **Tokens de e-mail** (`auth.one_time_tokens`, migration 004): o token nasce no Postgres (pgcrypto), só o **hash SHA-256** fica
   gravado, é de uso único e vence (confirmação 24 h, redefinição 1 h). Consumir é atômico (`UPDATE … RETURNING`). Pedir link
   novo invalida o anterior. Senha fraca não queima o link.
10. **Anti-enumeração.** "Esqueci a senha" e "reenviar confirmação" respondem sempre igual, e o e-mail sai **em segundo
    plano**, então nem o texto nem o tempo de resposta revelam quem tem conta. (O cadastro ainda diz `409` para e-mail repetido.)
11. **Bloqueio de login por CONTA, não por IP.** O Auth do Framework limita tentativas por IP quando o IP é informado: 10 erros
    em 60 s bloqueiam por 15 min, depois 1 h, depois 24 h. Atrás do nginx **todos chegariam com o mesmo IP**, e uma pessoa
    errando a senha trancaria o login de toda a empresa. A API usa o e-mail como chave. Redefinir a senha pelo e-mail destranca
    a conta (quem foi trancado por um atacante recupera o acesso). **Limite por IP é função do nginx** (`limit_req`).
12. **CORS e cabeçalhos.** CORS só para as origens de `tramo.cors_origins` (vazio = nenhuma; nunca `*`). Toda resposta leva
    `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `Vary: Origin`.
13. **Permissões em duas camadas.** O banco (RLS + guardas por papel) é a base e a API **herda** ao rodar como `authenticated`.
    A tabela do servidor (`TramoPermissionsU.pas`, decisão D3: v1 = comportamento atual da UI) acrescenta só o que a UI
    restringe e o banco **não**: a lista de arquivados, "Equipe agora", setores (escrever), aniversários de
    clientes. O papel vem do banco (`public.has_role`), nunca do token nem do corpo. Mudar uma regra = mudar uma linha.
14. **Escrita = `INSERT`/`UPDATE`/`DELETE … RETURNING`, nunca `WITH x AS (UPDATE …) SELECT`.** O FireDAC abre `WITH …` como
    cursor e o Postgres recusa (`0A000`, "DECLARE CURSOR must not contain data-modifying statements"). A resposta em JSON sai
    montada pelo Postgres (`jsonb_build_object`/`to_jsonb`; ajudantes em `TramoQueryU.pas`), então `uuid`, `numeric` e
    `timestamptz` chegam ao front como o PostgREST entregava.
15. **PATCH tem lista branca** (`BuildPatch`): campo desconhecido = 400 (pega erro de digitação e tentativa de gravar `role` ou
    `office_id`); JSON `null` vira `NULL`; nome de coluna nunca vem do cliente; `updated_at` é carimbado pelo servidor. Sem
    linha afetada = 404 (a RLS escondeu: não diz se existe), ou 403 quando o registro é do próprio escritório.
16. Herdadas do spike ([ACHADOS-DELPHI.md](ACHADOS-DELPHI.md)): portão de concorrência = tamanho do pool; parada graciosa por SIGTERM;
    sessões no Redis atrás do decorador thread-safe; `database.ssl.enabled=false` explícito na rede interna do compose.
17. **O Postgres não garante curto-circuito de `OR`/`AND` nem a ordem de avaliação do `WHERE`.** Uma função que estoura com o valor "sem filtro" (`make_date(0, …)` quando `ano=0` quer dizer "todos")
    fica protegida por `greatest(…, 1)` ou `CASE`, mesmo que o outro lado do `OR` já dispense o filtro.
18. **Mês e dia sem fuso.** `date_trunc('month', <date>)` devolve `timestamptz`, que depende do fuso da sessão: as contas de mês passam por `CAST(… AS timestamp)` e voltam a `date`. O "hoje" do escritório é
    `timezone('<tz>', now())` (config `tramo.timezone`, padrão `America/Sao_Paulo`), nunca o do servidor nem o do navegador.
19. **Gerar em lote = `INSERT … SELECT` com `generate_series` + trava de transação por chave** (`AdvisoryLock`, `TramoFinanceCoreU.pas`), e a conferência de "já existe" vem **depois** da trava. É o que
    impede duas telas abertas de gerarem o mesmo mês, ou duas categorias/fornecedores/metas iguais (o banco não tem índice único para elas). Uma operação em lote que pode falhar por item usa `SAVEPOINT`
    (abrir o mês: a programação que quebra volta sozinha e vai para `failed_items`).
20. **Arquivo = corpo bruto + `Content-Type` + `?name=`** (sem multipart). O motor aceita corpo de até 30 MiB e o `TTramoSecurityHeaders` mantém **5 MiB** em toda rota que não é de envio (`/upload`, `…/image`, `/api/v1/files/`);
    no nginx o mesmo, por `location`. Binário entra por `Context.Request.RawContent` e sai por `SendStream` com o tipo da extensão (nunca o declarado pelo cliente na hora de servir).
21. **Linha e arquivo andam juntos** (`TramoFilesControllerU.pas`): enviar = linha na transação (a RLS decide), arquivo gravado dentro dela, e **apagado se o commit falha**; apagar = linha primeiro, arquivo depois. Quem monta o caminho em disco é
    o servidor, nunca o cliente, e `TramoStorageU` confere a raiz de novo em toda leitura e escrita.
22. **Recusa de regra = código estável + mensagem escrita para a pessoa** (convites, obra): o front escolhe a tela pelo `code` e mostra o `error` como veio. As mensagens do banco (P0001: limite, plano, somente leitura) ganham código em `RenderGuestException`;
    as que a tela já tinha (`OBRA-NO-PERMISSION`, `NOTE-NO-PERMISSION`) saem com o mesmo texto de hoje.
23. **Leitura sem RLS só para explicar uma recusa, nunca para decidir** (`FindInvite`, `TramoGuestControllerU.pas`): o convite pendente é invisível a quem ainda vai aceitá-lo, então a API lê UMA linha pelo token para dizer *por que* recusa; quem ativa o convite é o `claim_invite`, como a pessoa.
24. **Toda requisição tem um `request_id`** (`TramoRequestCtxU`, criado no portão `ConcurrencyGateU`): aceito do cabeçalho `X-Request-Id` se tiver de 8 a 64 caracteres de letras, dígitos e `-`, senão gerado. Volta no cabeçalho `X-Request-Id` e no campo `request_id` de **todo** erro. É o "código do erro" que a tela mostra nas falhas 5xx e de rede e que se procura no painel de auditoria. Cada requisição gera **uma linha de acesso JSON** (método, caminho, rota, status, tempos de fila, banco e Redis, usuário por id). **No log entra só:** a forma do corpo (chave → tipo e tamanho), os valores que são uuid (fora das chaves sensíveis), o DETAIL do Postgres com os valores trocados por `***` e o SQL sem os `Params`. Nunca senha, token, e-mail, nome ou valor digitado.

## Painel de auditoria (decisões com o usuário, 06/12/2026)

- **App próprio em Delphi** (`api/tramo-audit`), e não GlitchTip, Grafana ou Loki: mesmo stack e mesmo deploy do tramo_v2, e mostra também lentidão e pedidos presos, não só erros.
- **Os dados chegam pelo arquivo de log**: a API grava o log JSON num volume (`tramo_api_logs`); o painel lê só para leitura e guarda num SQLite próprio. O painel não fala com o Postgres nem com o Redis e funciona com eles fora do ar.
- **Acesso:** login próprio com uma lista de usuários no `.env` (`AUDIT_USERS`, hash bcrypt de custo 12 ou mais), gerada pelo TramoDeploy. Fica em `https://<domínio>/auditoria/`, separado do login do Tramo. Um painel por ambiente (hml e prd não se enxergam).
- **Escopo desta versão:** só o necessário para **analisar** falhas como as do relato do Pedro (500 sem causa visível, `/auth/refresh` travando). As correções que a análise apontou ficam para a próxima versão, documentadas em `docs/PENDENCIAS.md` seção 6.

## Decisões de segurança

- **Convite de equipe só vale depois de provar a caixa de e-mail.** O gatilho `handle_new_user` revincula um perfil com
  convite ao e-mail de quem se cadastra, **na hora do INSERT**. Com `tramo.require_email_confirmation=true` (padrão) a conta
  nasce sem poder entrar: quem só digitou o e-mail de outra pessoa fica com uma conta inutilizável, e o dono real do e-mail
  assume o acesso pelo "esqueci a senha" (que também confirma o e-mail). Por isso `tramo.allow_invite_adoption=true` é
  seguro **somente** com a confirmação ligada; sem ela, a API recusa o cadastro de e-mail com convite (`409 AUTH-INVITE-VERIFY`).
- **Senhas:** `$2a$10$` e `$2a$06$` do Supabase entram sem reset (testado pela API); novas saem `$2a$12$`. Senha com mais de
  72 caracteres é recusada (o bcrypt ignoraria o resto).
- **Contas vindas do Supabase precisam de `email_confirmed_at` preenchido** antes do corte (Fase 4), senão a confirmação
  exigida as impediria de entrar.
- **Migrations próprias:** `003_api_hardening` (a tabela de controle do `Migrate` nascia aberta a `anon`/`authenticated`),
  `004_auth_one_time_tokens` (tokens; nenhum privilégio para `anon`/`authenticated`, conferido) e `005_ui_permissions`
  (fecha no banco a escrita em `projects` por papel e a escrita do `team` em `clients`; ver [PERMISSOES.md](PERMISSOES.md)) e
  `006_generated_columns` (a coluna `office_learned_questions.pergunta_norm` é **gerada** no Supabase e o baseline a criou comum; ver abaixo).
  O texto de cada uma, e o estado dela no Supabase, está em [../migrations/README.md](../migrations/README.md).
- **Colunas geradas e de identidade.** O export antigo (`information_schema.columns` sem `is_generated`) não as enxergava: o baseline criou
  `pergunta_norm` como coluna comum, a UNIQUE nunca acusava conflito (NULL) e a pergunta aprendida repetida entrava duplicada. Achado pelo teste da 2.5.
  Conferido no script do Pedro (gerado do catálogo vivo): é a **única** coluna gerada do `public`, e não há coluna de identidade. Consertado em três
  camadas: a migration `006`, o export (`parte3_schema.sql` e `a06_columns.sql` passam a trazer `is_generated`, `generation_expression`, `is_identity`) e o
  gerador (`generate-baseline.cjs` usa o que o export diz e, com export antigo, a lista `KNOWN_GENERATED`). **A prova de equivalência só vale para o que o export
  traz**: ao refazer o export antes do corte, o `compare-with-export.cjs` passa a conferir a geração também.

## Resultado histórico dos testes (31/10/2026)

> A bateria `tests/verify.cjs` (1836 verificações) **não veio para `tramo_v2`** (a pasta foi enxugada para o que roda). Ela continua em `C:\GitdigitallTI\tramo\backend\tramo-api\tests` enquanto essa pasta existir. O texto abaixo é o registro do que ela provou.

**1836 verificações, todas passam** com `--restart` (1827 sem ele; a partir de volumes zerados, com as migrations 001 a 006; a partir de um volume zerado com as migrations 001 a 005 foram 424 até a 2.3):
99 das fatias 2.1 e 2.2a, 128 da 2.2b (seções 15 a 17), 160 da 2.3 (seções 18 a 22), 29 dos ajustes de permissão (seção 23, que
testa o BANCO sozinho, sem a API), 107 da 2.4a (seções 24 a 26), 125 da 2.4b (seções 27 a 30: cronômetro e horas, o dia e o ponto, histórico
de atividade e estimativa, esta comparada com uma réplica em JS do cálculo do front em 17 casos fixos e 40 aleatórios), 103 da 2.4c (seções 31 e 32: leituras do
calendário e repetição de tarefas, com as datas comparadas com a regra do front e dois pedidos simultâneos de extensão), 223 da 2.5 (seções 33, 33b e 34: modelos de
projeto, de obra e de briefing, briefings e perguntas aprendidas; inclui a prova de que `pergunta_norm` é coluna gerada), 412 da 2.6 (seções 35 a 38: categorias, fornecedores, configuração, margens e metas; lançamentos, séries e orçamentos; o motor das programações com datas de fim de mês, 10 pedidos simultâneos, um gatilho que faz o banco recusar no meio e a conferência de que a programação não fica sozinha; o painel conferido contra uma **reimplementação independente da regra do front** com datas relativas a hoje; e a troca de papéis, manager e admin, direto no banco), 156 da 2.7 (seções 39 a 39c: arquivos de verdade pelo HTTP, byte a byte conferidos no disco do container; URL assinada **adulterada em cada campo**, vencida e fabricada no teste com o mesmo HMAC; tipo declarado x conteúdo; 25 MB e 31 MB; 8 envios simultâneos; o banco recusando só no COMMIT; convidado cliente, construtor e revogado; itens, referências, anexos, foto de perfil e logo; apagar projeto) e as que reiniciam a API duas vezes (a última confere que um arquivo e a URL assinada de antes do reinício continuam valendo), 229 da 2.8 (seções 40 a 41b: o convite do começo ao fim com contas de verdade (cadastro, e-mail lido no Mailpit, aceite) e **cada recusa do D5 provada** — inclusive "e-mail não verificado", com uma segunda API subida só para isso —; 6 aceites e 6 convites simultâneos; limite do plano, plano sem portal e escritório só leitura; o buraco do banco (convite para projeto de outro escritório, link lido por qualquer colega) mostrado no banco sozinho e fechado pela API; portal do convidado; etapas e roteiro em corrida; reordenar tudo ou nada; convidado só muda o status; diário com autores, fotos no disco byte a byte, troca e apagar sem foto órfã), 56 da Etapa 0 da Fase 3 (seção 42: cada consulta em lote com as três tarefas e os dois projetos de teste, o setor com tarefa avulsa, o Gantt, o progresso do checklist, horas por projeto e por pessoa, ponto de arquivado, pipeline com perdido e arquivado, a visibilidade de `member`, fases em lote, cliente por id, plano do convidado e de outro escritório, e as recusas: ids inválidos, mais de 200, sem filtro, outro escritório). (O `jsonb` ordena as chaves por tamanho e depois alfabeticamente, não pela ordem em que foram escritas: os testes de JSON comparam estruturalmente.) A 2.3 prova, entre outras coisas: projeto criado com modelo numa
transação (fases, tarefas e checklists), nada nasce pela metade quando o modelo ou o cliente é de outro escritório, e que o
banco frouxo (colaborador criando projeto, team escrevendo cliente) é fechado pela API. A limpeza do teste apaga os escritórios de teste inteiros (toda tabela com `office_id`) e deixa o banco como estava.
A fatia 2.2b cobre: listar sem enxergar outro escritório, convite (e-mail com escape de HTML, papel e limite), adoção do convite,
papel e rastro, as guardas do banco (próprio papel, próprio valor/hora, arquivar a si mesmo), arquivar tirando o acesso na
hora, transferir propriedade, "Equipe agora" com turno e tarefa reais, aniversários por papel, escritório e marca, horário,
cores, setores (`keep_tasks` e `cascade` com tarefas e checklists reais, e que setor de outro escritório não some),
preferências (mescla, seções independentes, concorrência, tetos) e notificações (nomes resolvidos, isolamento).

Das fatias 2.1 e 2.2a, o teste lê os e-mails de verdade no Mailpit e clica no link, como a pessoa clicaria. Cobre: cadastro
(sem sessão até confirmar, 403 antes de confirmar, link de uso único, token malformado), e-mail (remetente, acentos, versão em
texto, link para o front, token nunca em texto no banco), reenvio e esqueci-a-senha (resposta igual, sem enxurrada, link
antigo invalidado, link vencido, redefinição derruba todas as sessões e os refresh, confirma o e-mail), troca de senha,
`current_user = authenticated`, isolamento entre escritórios, plano, conta arquivada/bloqueada, convite adotado só depois de
confirmar, hashes `$2a$10$`/`$2a$06$`, 80 requisições simultâneas sem mistura, bloqueio por conta (outra conta no mesmo IP
continua entrando; redefinir destranca), sessão e redefinição **depois de reiniciar a API**, e CORS (origem permitida e
desconhecida). `seed/plan-catalog.sql` (antes `tests/seed-plans.sql`) é o catálogo **real** de planos (exportado do Supabase): o teste o carregava e, em **banco novo, ele precisa ser carregado** (ver o README, "Como rodar").

## Fatia 2.2b — o que foi decidido e o que ficou de fora

- **Convite de equipe agora manda e-mail.** O front de hoje só grava o perfil pendente e avisa na tela. A API grava o mesmo
  perfil (policy de INSERT, papel permitido e limite de usuários do plano valem) e manda o convite; o texto leva o nome do
  escritório e de quem convidou **escapados em HTML** (vêm do banco). Convidar um e-mail que já tem conta, em qualquer
  escritório, dá `409 TEAM-EMAIL-EXISTS`: a pessoa só tem **um** perfil (`profiles.id` = id da conta), então esse convite não
  levaria a lugar nenhum.
- **O e-mail de convite leva um link de aceite (02/11).** Antes o botão mandava para `/register`, e a pessoa refazia o
  cadastro e confirmava o e-mail. Agora o link (`auth.invite_tokens`, migration 008, uso único, 7 dias) abre uma página com
  o e-mail do convite fixo: quem abre o link provou a caixa, então o aceite cria a conta **já confirmada** e entra, sem pedir
  a senha de novo. O cadastro por `/register` com o e-mail do convite continua funcionando como antes, com a confirmação que
  pede a senha. Quem cadastrou o e-mail do convidado antes dele perde a conta no aceite: a senha passa a ser a do aceite.
- **Um e-mail ativo em um escritório só; arquivado libera (02/11, decisão do Ralph).** O convite recusa o e-mail com
  convite pendente em qualquer escritório ou com conta em uso (perfil ativo, ou conta sem perfil). Arquivado **no próprio
  escritório**: o convite reativa o mesmo perfil (mesmo id e histórico) com o papel escolhido. Arquivado **em outro
  escritório**: nasce um perfil novo, com id novo; no aceite pelo link, a conta antiga é desativada (`auth.users.deleted_at`,
  que libera o e-mail no índice único) e é criada uma conta nova com a senha do aceite. O perfil arquivado do escritório
  antigo fica lá, com o id antigo, e o histórico dele (tarefas, horas, lançamentos apontam para esse id) continua com o
  nome. **Nenhum escritório vê dado do outro**: são dois perfis e duas contas, cada um no seu escritório, e a RLS de
  `profiles` não muda. O "Reativar" desse perfil antigo passa a dar 409 `TEAM-ACCOUNT-RETIRED`. Para a conta nova não
  adotar o perfil arquivado (o gatilho pegava o mais antigo com o e-mail), a migration 009 faz o `handle_new_user` adotar
  **só convite pendente**. Trabalhar em dois escritórios **ao mesmo tempo** continua fora (é a questão de
  `tramo_multiplos_escritorios.md`, para decidir com o Pedro e o Yann).
- **Excluir só convite pendente.** É o que a tela faz; quem tem conta é arquivado (preserva tarefas, horas e lançamentos).
- **Preferências mesclam no banco**, numa instrução (`jsonb ||`). No front de hoje cada aba lê, mescla e grava, e duas
  gravações simultâneas se atropelam; aqui 10 gravações simultâneas deixam as 10 chaves (testado). Seção é livre (o front mais
  novo já usa `hoursReview`, que o código publicado ainda não tem), com teto de 16 KB por gravação e 64 KB por pessoa.
- **Apagar setor é atômico.** O front de hoje faz 5 idas ao banco e pode parar no meio; aqui é uma transação.
- **`valor_hora`, `phone` e `data_nascimento` só saem para a própria pessoa e para a gestão** (Bloco 36 do v1, feito na
  API por decisão do Ralph em 15/11/2026; ver a seção da versão de 14/11 abaixo). Até 14/11 saíam para todo o escritório.
- **Fora desta fatia:** `get_invite_details` / `claim_invite` (convidado do portal) ficam na **2.8**, junto das demais telas
  do convidado; upload de logo e avatar fica na **2.7** (arquivos). `PUT /office` aceita o endereço da logo, não o arquivo.

## A versão do v1 de 14/11/2026: o que foi decidido (15 e 16/11/2026)

- **Excluir cliente (Bloco 4, decisão do Ralph em 15/11, que substitui a de 06/11).**
  - Cliente com projeto não se exclui: o banco recusa com `cliente_com_projeto` e a API devolve `409`.
  - Sem projeto, os lançamentos e as programações dele ficam com o nome em `cliente_avulso`.
- **Excluir programação com lançamento pago (Bloco 5, decisão do Ralph).**
  - O banco não deixa apagar.
  - O "Excluir programação" encerra (`ativo=false`), apaga os pendentes e só apaga a programação quando ela não tem pago.
  - A resposta diz qual dos dois aconteceu.
- **Colunas privadas (Bloco 36, na API por decisão do Ralph).**
  - `valor_hora`, `phone` e `data_nascimento` de `profiles`, e `data_nascimento` de `clients`, só saem para a própria pessoa e para a gestão (owner, admin, manager).
  - O banco não fecha as colunas: não há REVOKE nem GRANT por coluna.
  - Quem protege são `ProfileCols` (`TramoTeamControllerU`) e `ClientJson` (`TramoQueryU`).
  - Rota nova que leia `profiles` ou `clients` usa os dois.
- **A dica do banco vira o `code`.** As guardas novas do Pedro recusam com `RAISE … USING HINT = 'cliente_com_projeto'` (e outras). `RenderException` devolve:
  - a dica como `code`;
  - a mensagem do banco;
  - o status pela classe do erro.

  O front do Pedro lê esses códigos (`utils/dbRoleMessage.ts`).
- **Edição em série de lançamentos (Item 298).**
  - O lançamento aberto recebe tudo o que foi digitado, menos a data.
  - Os outros da série recebem só valor, descrição e observação, e só os não pagos. Com `include_paid`, os pagos também.
  - Pago e data do pagamento são sempre só do lançamento.
- **A geração dos meses só vai para a frente (R5-18).** Um mês apagado de propósito não volta ao abrir a tela. Para recriar, a pessoa lança à mão.
- **Anexos saem com o lançamento.** A linha do anexo já caía em cascata, mas o arquivo ficava no disco. Agora a API junta os caminhos antes do DELETE e apaga os arquivos depois do commit:
  - um lançamento;
  - "este e os próximos" ou "todos";
  - excluir a programação;
  - apagar os futuros;
  - encurtar ou estender a série.

  Se um arquivo falhar ao apagar, ele fica órfão no disco, mas o lançamento já saiu.
- **Regra de arquivos do Pedro (10/11).**
  - Aceita: PDF, imagens, `.docx`, `.xlsx` e `.pptx`.
  - Recusa: os antigos do Office, os do iWork e qualquer zip do Office com `vbaProject.bin` (macro).
  - O conteúdo é conferido pelos primeiros bytes e pela pasta do zip (`word/`, `xl/`, `ppt/`), não só pelo nome.
- **Regras de armazenamento que no Supabase eram policies de `storage.objects`:**
  - **B6:** a foto de perfil é só da própria pessoa.
  - **B10:** o portal respeita o plano do escritório (`guest_portal_allows_object`).
  - **B18 e B21:** a equipe do projeto envia ao diário; quem enviou, ou a gestão, apaga.
  - **B43:** a pasta `cotacoes` é só da gestão.

  Ficam na API (`CanReadObject`, `TramoConstructionControllerU`).
- **Margem dos modelos do Tramo (Bloco 29).** O modelo do sistema é de todos os escritórios. A margem de cada escritório para ele fica em `office_template_margins`, e o novo projeto usa essa margem.
- **Cópia do front:**
  - os services que o v2 já tinha reescrito ficaram na versão do v2, com os métodos novos do Pedro acrescentados sobre a API;
  - as telas vieram do Pedro.

  O que ainda falta dessa sincronização está em `docs/PENDENCIAS.md`.
