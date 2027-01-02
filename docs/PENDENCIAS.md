# Pendências do tramo_v2

Lista única do que falta. Em 28/11/2026 ela substituiu os documentos de release, de sincronização com o v1 e de validação (`docs/RELEASE_v2.md`, `docs/SYNC_V1_VERSAO_2026-11-14.md`, `docs/ANALISE_IMPACTO_V1_PEDRO_2026-11-03.md`, `docs/validacao/`, `app/docs/MIGRACAO_API.md`). Uma cópia desses documentos está em `C:\GitdigitallTI\_arquivo\tramo_v2_docs_2026-11-28.zip`.

Ao resolver um item, risque-o com a data. Quando todos de uma seção estiverem riscados, apague a seção.

## 1. Testes ainda não feitos

- **Roteiro no navegador** com Sócio, Administrador, Gerente, Coordenador, Colaborador, Convidado e o Sócio de outro escritório. Conferir telas, menus e mensagens contra o Tramo atual, com os mesmos dados.
- **Telas que vieram do v1 de 14/11** (a bateria cobre o banco, não as telas):
  - Cotações (Pro e Premium, só a gestão);
  - Meu Kanban;
  - atas dos setores;
  - valor/hora por período e a chave do Titular;
  - telas de horas;
  - exclusões com impacto ("Excluir?" ou "Arquivar?");
  - tarefas da proposta perdida;
  - roteiro de obra padrão;
  - eletros com várias fotos;
  - o Financeiro novo (despesa por fornecedor, filtros de caixa, programações encerradas);
  - o briefing no portal;
  - a Central de Ajuda (`npm run ajuda:conferir`);
  - o app instalável no celular.
- **Telas que vieram do v1 de 13/12** (a versão final da V1; banco e rotas já testados: 1849/1849, 35/35 e as 43 checagens de `api/baterias/rotas-v1-13-12.cjs`):
  - o cartão Sócios, o convite como Sócio e a transferência com destino;
  - "Pode corrigir o próprio ponto" e a correção de hoje no Meu Desempenho;
  - o aporte do sócio na Receita e no Novo Lançamento Previsto;
  - a continuação do briefing e as duas faixas, também no portal;
  - "Importar itens do briefing" (o briefing novo nasce sem os itens);
  - a exclusão de convite com tarefas ("Passar tudo para:");
  - a DRE com o "(desde …)" e o Histórico em Categorias;
  - "Este artigo foi útil?" na Central e na gaveta;
  - reativar um Sócio;
  - as propostas sumindo para o Coordenador e o Colaborador (Bloco 37).
- **Central de Ajuda:** o `npm run ajuda:conferir` dá 19 erros "Pxx não está em docs/ajuda/PENDENCIAS.md". Esse arquivo não veio para o v2; os erros já existiam antes de 13/12. Trazer o arquivo do tramo_v1 ou tirar a conferência.
- **Bateria do front** (80 testes, em `C:\GitdigitallTI\tramo-api`, com `src` apontando para `tramo_v2/app/src`). O esperado é 79/80: a que muda é o cadastro repetido de um e-mail ainda não confirmado (S13).
- **Varreduras antigas** do `security-sweep` na simulação: 14/14 e 14/14. A simulação já tem a 011 e o seed desde 25/11. Falta subir a API dela com `AUTH_IP_LIMIT=0`.
- **Backup:** restaurar um backup numa pilha descartável e entrar.

## 2. Decisões com o Pedro

- **Bloco 31, itens 1 e 2 do relatório de 25/11** (`https://claude.ai/artifact/3dSdAuZpAZoy4f8pApsj1o`):
  - o Colaborador lê tarefas e fases de projetos que não pode abrir;
  - o Coordenador não é restringido pelo Bloco 31.
  - A correção do `api/tramo-api/docs/PERMISSOES.md` espera a resposta dele.
- ~~**Bloco 37:** gerar a **014**~~ — feito em 14/12/2026, junto com os Blocos 54 a 62 (`014_v1_versao_2026_12_13`).
- **As 5 confirmações que o Pedro pediu** (seção 3 de `docs/ralph_banco_aplicado_2026-12.md` do tramo_v1). Responder a ele:
  1. **`auth.uid()` nas gravações:** sim. Toda rota roda como a pessoa (`RunAsUser`), inclusive as funções novas.
  2. **`itensProjeto` ao criar um briefing:** a API não acrescenta.
  3. **A trava otimista:** continua pela API (`if_updated_at` no `PATCH /briefings/{id}`).
  4. **O briefing ao convidado cliente:** a API devolve, e agora com `continued_from_project_name`.
  5. **As liberações por configuração de sessão:** nenhuma rota deixa a pessoa definir; só o `RunAsUser` faz `set_config`, e só do claim.
- **Coleta das respostas de "Este artigo foi útil?"** (Bloco 61): o Pedro espera um endpoint nosso, pela conexão de serviço, fora do escritório. Ainda não existe. A leitura pronta está nas caixas LEITURA de `docs/caixas/bloco_61.md` do tramo_v1. Um pedido LGPD de apagar é um `DELETE` por `user_id`.
- **Tela do registro do ponto** (`work_shift_changes`, Bloco 55): o Pedro deixou para depois; a tabela já grava.
- **S4 / PRF-COL:** `valor_hora`, telefone e nascimento visíveis para o escritório todo.
- **Migrations 005, 009 e 010** no banco dele: ver a coluna "Supabase" de `api/tramo-api/migrations/README.md`.
- **Cadastro só com convite (V1-07):** hoje o v2 aceita cadastro aberto, que cria um escritório. Decidir junto com a plataforma de vendas.

## 3. Segurança

- **Revisão geral de 29/12/2026** (fim de `api/tramo-api/docs/SEGURANCA.md`). Decisões do Ralph em 29/12/2026:
  - **Confirmação em duas etapas no painel:** aprovada e pronta (migration 028 da `tramo-admin`), sem publicar. Depois de publicar: cada pessoa liga a sua (menu, rodapé, "Senha e duas etapas"), guarda os códigos de reserva e, com todos prontos, marcar "Exigir de todos" em Usuários. Falta conferir com um celular de verdade.
  - **Papéis no painel (Administrador e Operador):** outra fase.
  - **Vigia de fora,** que avise se o servidor inteiro cair: programa próprio, em vez de serviço de terceiros. Falta escolher o lugar (recomendado: VPS da digitall).
- **Desempenho, Redis, teste de destino e "Fazer agora"** (01/01/2027, `api/medidor`, migrations 037 e 038 da `tramo-admin`, `medidor.sh` e `pedidos.sh`): prontos, sem publicar. Pede a publicação completa (imagem nova e cron). Conferir no servidor: uso de processador e memória por programa em Desempenho, um teste de destino e um "Fazer agora" de cada tipo. O Backblaze B2 ainda não foi testado com conta de verdade.
- **Dashboard, Comunicações, requisições por escritório e páginas que não contam** (01/01/2027, migrations 021 da `tramo-api` e 040 da `tramo-admin`): publicados na homologação em 01/01/2027. Falta conferir lá.
- **Acúmulo no Redis** (01/01/2027, `Fwk.Cache.Redis.pas`, no Framework): corrigido, testado e publicado na homologação em 01/01/2027. Os registros de sessões vencidas nunca saíam e, com `noeviction`, encheriam os 128 MB. Testado com Redis 3.2 nesta máquina; o servidor usa o 7.4. Conferir na aba Redis, O que está guardado: o número de **Controle** deve cair nos dias seguintes.
- **E-mail em produção:** o código está pronto (conta da Hostinger, pedida no TramoServices, tela Ambientes, ao criar a produção). Falta testar um envio com a conta real antes de abrir ao público: confirmação de cadastro chegando em Gmail e Outlook, fora do spam, e o limite diário de envios do plano de e-mail.
- **Reserva de espaço para os arquivos dos clientes** (**opção para o futuro**, decisão do Ralph em 01/01/2027; não programar sem novo pedido; sugestão de 10 GB): recusar arquivo novo quando o disco livre chegar à reserva definida no painel, e mostrar o espaço prometido pelos planos contra o espaço real.
- **Código do serviço da NFS-e:** na homologação foi digitado 10.05; o de licenciamento de software é 01.05. O contador confirma antes da primeira nota.
- **Monitor com alertas** (29/12/2026, migration 027 da `tramo-admin` e `deploy/servidor/monitor.sh`): pronto, sem publicar. Depois de publicar: gravar o e-mail de aviso em Sistema, Monitor e alertas, enviar o teste e conferir no servidor se algum item fica como "Não conferido". Testado com um servidor de mentira, nunca na VPS real. Em 31/12/2026 entrou o bloqueio automático de quem insiste na senha errada do painel (migration 036), sem publicar; a entrada do app não tem esse bloqueio, só os limites por minuto.
- **Framework, `Migrate`: mostrar o erro original.** Quando um comando da migration falha, o log mostra só "current transaction is aborted" (o erro do comando seguinte). Foi assim no deploy da 014 na homologação em 14/12/2026: a causa (a conferência do Bloco 56) só apareceu restaurando o backup aqui.
- **Framework:** commitar e mesclar o branch `fix-runscriptfile-macro-escape-2026-10` (S15, correção do Migrate) e a correção do contador de login (S19). Até lá, o build só funciona nesta máquina. Ao implantar, apagar do Redis as chaves `auth:loginfail:*` e `auth:lockouttier:*`.
- **S3 e S5:** cifrar CPF, RG, CNPJ, telefone e nascimento na API (AES-GCM, com hash para busca) e guardar só o hash do `invite_token`. Precisa de decisão do Ralph.
- **Bloco 36:** as colunas privadas estão fechadas só na API; o banco ainda as entrega a quem lê a linha. Aceitar ou levar para o banco.
- **Refresh token no `localStorage`:** passar para cookie `httpOnly`. Enquanto isso, a CSP do nginx é a barreira.
- **Antivírus nos envios:** escolher a ferramenta.
- **Baixos:**
  - tempo de resposta igual para e-mail desconhecido;
  - lista de senhas fracas (`Fwk.Auth.Crypto` já tem);
  - destravar o lockout por e-mail (captcha ou e-mail+IP);
  - quota de avatares;
  - ~~`npm audit`~~ — 29/12/2026: app atualizado; sobram `react-quill` (sem correção), `html-to-text` no `sendmail` e o `vite` 5 (só desenvolvimento);
  - limite de tentativas na troca de senha atual.
- **LGPD:** definir o procedimento para quando uma pessoa pede para ver ou apagar os próprios dados.

## 4. Servidor (VPS) e operação

Pacote e app de deploy: `deploy/` (ver `deploy/README.md`).

- **Escolher a VPS** (uma com os dois ambientes, ou uma por ambiente) **e os domínios**.
- **nginx do host:**
  - TLS e HSTS;
  - `proxy_set_header X-Forwarded-For $remote_addr` (sem isso o limite por IP vale para o site inteiro);
  - `limit_req` nas rotas de autenticação;
  - a CSP.
  - Depois de cada `vite build` que mude o `index.html`, conferir o hash com `node api/baterias/csp-hash.cjs app/dist`.
- **Produção:**
  - `environment=production` (`APP_APP__ENVIRONMENT`). A API se recusa a subir sem `PUBLIC_URL` (S10);
  - SMTP real (ver `api/sendmail/README.md`: relay, SPF, DKIM e DNS reverso).
- **Backup agendado, copiado para fora da VPS, com disco criptografado.** Ver a seção 8.2.
- **Job de limpeza dos arquivos órfãos:** o que o banco apaga em cascata deixa o arquivo no disco.
- **Rotina diária dos recorrentes**, com o índice V1-36a.

## 5. Virada (Fase 4): dados reais

- **Refazer o export do Supabase e o baseline** com as mudanças de schema pendentes do Pedro (R276-9b, R276-8, R277-1, PRF-CLI, PRF-COL e o item 282). Capturar os privilégios exatos de coluna. O `verify-baseline.ps1` está defasado: a consulta mudou em 29/10 e o export é de 27/10.
- **Versão de 13/12 do v1 (Blocos 54 a 62) na carga:**
  - a 014 tem de estar no banco antes da cópia;
  - o Passo 0 do Bloco 58 é só do Supabase (não rodar);
  - depois da cópia, conferir:
    - todo escritório com uma raiz `aportes_socios`;
    - a A3 do 58 dá `0 · 0 · 0`;
    - os três arquivados sem conta do Jacyntho + Cor vêm com `is_pending = true`;
    - as impressões D1 dos Blocos 58 a 62 (doc do Pedro, seção 4);
    - as respostas de `ajuda_respostas` vieram.
  - O Bloco 36 roda de novo depois da cópia, se for levado ao banco (seção 3).
- **Antes da carga, conferir no dump:**
  - registros que apontam para perfis que não existem: a carga desliga as chaves (`session_replication_role = replica`), e a 011 só descobre isso ao criar a FK. Aconteceu na simulação em 25/11, com `task_activity_log.actor_id`;
  - projetos com mais de um briefing;
  - arquivos com espaço ou acento no nome (o `IsSafePath` dá 404);
  - `projects.categoria_id` não nulo;
  - `email_confirmed_at` preenchido em todas as contas.
- **Rodar o `api/migrate-data`** no Supabase real, numa janela de congelamento. Depois do `verify`, rodar `migrate.cjs seed-categories` para os escritórios que nasceram antes do Bloco 35. Deixar de fora o arquivo de 70 bytes (V1-41).
- **Conferir os dados reais:**
  - cada pessoa entra com a senha de sempre e vê o papel certo;
  - contagem de registros por tabela;
  - projetos, clientes e horas conferidos por inteiro;
  - totais do Financeiro por mês e o relatório do ano iguais aos do Tramo atual;
  - parcelas e recorrências em andamento;
  - fotos, logos, arquivos dos projetos, fotos da obra e comprovantes abrem.
- **Primeiro dia no endereço oficial:**
  - cadeado (TLS) ok;
  - login;
  - e-mail de verdade chega, inclusive um convite;
  - celular;
  - arquivos;
  - acesso por outra rede;
  - tentativas em excesso de uma pessoa não bloqueiam o escritório todo;
  - o Tramo atual não recebe mais lançamentos;
  - a primeira cópia de segurança foi feita e abre.

## 6. Próxima versão: renovação de sessão e tempo de resposta (achados de 06/12/2026)

Levantados ao investigar o relato do Pedro (500 no `supplier-despesa` e o `/auth/refresh` que travava na homolog). Nesta versão entrou só a **instrumentação** para enxergar esses problemas: o painel de auditoria (`/auditoria/`, ver `api/tramo-audit/README.md`). As correções ficam para a próxima versão. Cada item diz o que o painel mostra quando o problema acontece.

### 6.1 Erro do relato do Pedro: **corrigido em 06/12/2026**

Testado no ambiente local com 17 casos, todos aprovados:
- a Despesa nova;
- a que já existe;
- a antiga de mesmo nome passa a ser ligada;
- 6 pedidos ao mesmo tempo dão uma linha só;
- o nome acompanha o cadastro;
- as recusas respondem 422/400 com mensagem, inclusive com categoria de outro escritório.

Falta o reteste do Pedro na homologação.

- **S1-b (achado no teste).** Corrigido o primeiro erro, o caminho em que o gatilho do banco recusa (raiz de 2º nível ou de receita) **derrubava o processo da API** por liberação dupla de memória (ACHADOS-DELPHI, achado 19). O mesmo defeito existia em `SetTemplateMargin` e no "iniciar o dia"; os três foram corrigidos.
- **S1. `POST /api/v1/finance/categories/supplier-despesa` dava 500 em TODA chamada.** Não é o `auth.uid()` (o palpite do relato). Em `TramoFinanceControllerU.pas` (`EnsureSupplierDespesa`, linhas 726 e 728), as duas conferências `RowExists` recebem os dois parâmetros (`r` e `s`), mas cada SQL usa só um. O FireDAC recusa o que sobra: `EDatabaseError: Parameter 's' not found`. Corrigido: cada conferência recebe só o parâmetro que usa. Reproduzido no ambiente local em 06/12; o painel mostrou a causa na hora (evento `error`, com a forma do corpo: `root_id` e `supplier_id`).
  - Vale procurar o mesmo padrão em outras rotas: uma lista de parâmetros reaproveitada num SQL que não usa todos.

### 6.2 Renovação de sessão (`/auth/refresh`)

- **R1. Dois refresh ao mesmo tempo derrubam todas as sessões da pessoa.** `GAuth.RefreshToken` (`Framework\src\security\Fwk.Auth.Impl.pas:578-615`) faz `Exists` e depois `Delete`, sem atomicidade. O segundo pedido vê o token como "já usado" e chama `LogoutAll`. *No painel:* dois `TAuthController.Refresh` com o mesmo `user_id_unverified` (evento `auth`, "refresh recusado") a menos de 1 s um do outro: um 200 e um 401.
- **R2. O front reusa o refresh velho depois de uma falha de rede** (`app/src/lib/apiClient.ts`, `doRefresh`). Se o servidor já tinha girado o token antes do timeout do navegador, a nova tentativa conta como reuso e cai no R1. *No painel:* um refresh 200 seguido de um "refresh recusado" do mesmo usuário.
- **R3. O `limit_req` do nginx do host também vale para `/api/v1/auth/refresh`** (`deploy/servidor/nginx-host.conf.modelo`, `location /api/v1/auth/`) e devolve 429 em HTML. O front trata como "resposta inesperada" de 4xx e desloga a pessoa. *O painel NÃO vê isso:* o pedido não chega à API. A pista é o "código" que a tela mostra sem a requisição correspondente no painel.
- **R4. Uma conexão Redis só, com trava global e sem timeout de comando** (`api/tramo-api/SafeRedisCacheU.pas`, `Fwk.Cache.Redis.pas:124-125`, `Redis.Client.pas:488`). Um comando preso segura todos os pedidos autenticados (todos passam pelo Redis em `ValidateToken`). *No painel:* eventos `inflight` com `stage=redis-lock`/`redis-cmd` e `redis_lock_wait_ms` alto; avisos "redis lento".
- **R5. Com o Redis falhando, o circuit breaker do cache passa a usar a memória**, onde as sessões não existem. O refresh vê o token como inexistente, trata como reuso e chama `LogoutAll`. *No painel:* "redis falhou de novo" (nível erro) seguido de uma série de 401.

### 6.3 Tempo de resposta

- **R6. O `fetch` do front não tem timeout** (`apiClient.ts`, `send`): um pedido preso fica preso até o nginx desistir (120 s).
- **R7. O Postgres não tem `statement_timeout`**, e `database.query.slow_query_threshold_ms` é lido pelo Framework (`Fwk.Database.Factory.pas:59`) e nunca usado. Nesta versão a API mede o tempo de banco por requisição (`db_ms`, `db_acquire_ms`), mas não por consulta.
- **R8. O portão de concorrência espera 10 s antes de responder 503** (`server.queue_wait_ms`). *No painel:* eventos `gate` ("portão cheio") e a coluna "Fila" das requisições.

### 6.4 Framework e infraestrutura

- **Logger do Framework, modo síncrono:** `TFwkLoggerCore.WriteLine` abre o arquivo a cada linha (`TFile.AppendAllText`) fora da trava; com várias threads pode perder linhas. A API agora usa o modo com buffer (uma thread grava). A correção de verdade é uma trava em `WriteLine` (registrado em `api/tramo-api/docs/ACHADOS-DELPHI.md`).
- **Log de acesso do nginx do `web`** (429 e 502/504 que nunca chegam à API) para o painel ler também.

## 7. Cobrança da assinatura (Mercado Pago), aberta em 12/12/2026

**Etapas 1 e 2 programadas em 16/12/2026** (`api/tramo-admin`, ainda não implantada na homologação): login e sessão, catálogo de planos e pacotes versionados com impacto e publicação, parcelamento, parâmetros, dados da empresa, simulações das contas, auditoria, Swagger, imagem Docker e arquivos de deploy. Bateria `api/baterias/admin.cjs` (265 verificações em 16/12: Windows e container Linux; 299 em 17/12, no Windows, com o SKU do Bling), [README da API](../api/tramo-admin/README.md). Falta o deploy na homologação (pelo TramoDeploy; no ambiente existente, rodar também **Configurar nginx** para a rota `/admin-api/v1/auth/`) e o primeiro usuário do desenvolvedor front.

**Etapa 3 programada e testada em 16/12/2026** (por autorização dele): clientes, link de gestão do Sócio, contratação, faturas, pagamento e aviso do Mercado Pago, licença para o Tramo, cancelamento e estorno, mudança de plano por publicação, notas fiscais, e-mails e o agendador, **tudo com Mercado Pago, Bling e e-mail simulados** (migration `003_assinaturas` do `tramo-admin`; só liga fora de produção). Bateria `api/baterias/admin-assinaturas.cjs`: **375 verificações** (Windows e container Linux), além das 265 do catálogo. Descrição das rotas e das regras no [README da API](../api/tramo-admin/README.md), seção "Assinaturas e cobrança". **A Etapa 4 foi autorizada depois (ver abaixo). A 5 em diante continua sem autorização**: a 5 usa o Mercado Pago de verdade (precisa de credencial de teste no `.env`), a 6 o Bling e a 7 pacotes, troca de plano e termos.

- **Deploy da Etapa 3:** as chaves novas (`INTEGRATION_APP_KEY`, `INTEGRATION_SECRET`, `LICENSE_WEBHOOK_URL`, `LICENSE_WEBHOOK_APP_KEY`, `LICENSE_WEBHOOK_SECRET`, `MP_WEBHOOK_SECRET`) já estão no `compose.yml` e no `env.modelo`; os valores só no `.env` do servidor. Em **produção** a cobrança fica desligada (`503 BILLING-OFF`) até a Etapa 5; na **homologação** ela fica ligada e simulada (ninguém é cobrado; `BILLING_PROVIDER_MODE=off` no `.env` desliga) e o agendador roda a cada minuto. A API do Tramo só passa a chamar `/clientes` e `/sessoes-gestao` na Etapa 4, com a chave e o segredo (`INTEGRATION_*`) deste mesmo `.env`.
- **Para o Pedro decidir (a Etapa 3 programou o que está abaixo, é fácil trocar):**
  1. **Quem volta depois de encerrado por falta de pagamento.** Hoje, pagar a fatura atrasada reativa a assinatura **no período daquela fatura**; se os meses seguintes também ficaram em aberto, eles já nascem vencidos e a assinatura volta a atrasar e a suspender na mesma hora (o Sócio precisa pagar todos). Alternativas: recomeçar o período no dia do pagamento (perdoa os meses sem acesso) ou só deixar voltar contratando de novo.
  2. **Devolução pelo painel do Mercado Pago e contestação no cartão** só abrem uma exceção para uma pessoa (a contestação também suspende a assinatura); nada é desfeito sozinho. Confirmar que é isso mesmo.
  3. **Mudança de plano com o aviso por e-mail que não saiu** fica parada até uma pessoa liberar no painel (o preço novo não vale para quem não foi avisado).

**Etapa 4, parte da API, programada e testada em 16/12/2026** (autorizada pelo Ralph: "vamos para a próxima fase"): migration `015_licenca_plataforma` na `tramo-api` (aplicada no desenvolvimento; planos com qualquer nome, `managed_by`, `resources` por licença, `license_events` com resultado, `app.apply_license_event`, `plan_resolve` novo), a rota assinada `POST /api/v1/integration/license` e o link de gestão do Titular (`POST /api/v1/subscription/management-link`). Bateria `api/baterias/tramo-licenca.cjs`: **85 verificações**, com o ponta a ponta contra a `tramo-admin` (contrata, paga, a licença chega e muda o plano). Regressão: 1849/1849, 35/35, 43/43; varredura de segurança 60 OK e 0 falha (os mesmos 7 de atenção de 14/12). **Falta da Etapa 4:**
  1. **O app (front):** ~~o botão "Assinar / Gerenciar" em `Settings.tsx`, `Plans.tsx` e `LicenseNotice.tsx` e a tela da assinatura~~ **feitos em 28/12/2026** (rota `/assinatura` no app; contratar com cupom, pagar, cobranças e cancelar; testados em navegador contra a `tramo-admin` real com pagamento simulado; falta testar na homologação). O aceite dos Termos grava a versão `minuta-2026-12` (`app/src/services/subscriptionApi.ts`) **sem link para o texto**, que ainda não está publicado. **Continua faltando:** trocar a lista fixa de planos (`config/plans.ts`, uns 20 arquivos) pelo que vem de `GET /me/plan`; troca de plano pela tela (Etapa 7).
  2. ~~O evento `catalog.published`~~ **Feito em 16/12/2026** (autorizado: "vai direto no catalog.published"): a `tramo-admin` enfileira o catálogo inteiro a cada publicação e a cada mudança de nome, ordem, "à venda" ou plano do teste (migration `004_catalogo_evento`, `POST /v1/catalog/sync` para reenviar); o Tramo o recebe em `POST /api/v1/integration/catalog` (migration `016_catalogo_plataforma`: tabela `plan_catalog`, troca `plan_features` e `plan_limits`, muda o plano do teste) e o entrega a quem está logado em `GET /api/v1/plans`. 60 verificações novas na `baterias/tramo-licenca.cjs` (145 no total) e 54 de SQL. **Atenção no deploy:** em produção, com a cobrança desligada, o agendador não roda; o catálogo só chega ao Tramo com `POST /v1/catalog/sync`. Na homologação chega em até 1 minuto. O primeiro envio de cada ambiente é um `sync`.
  3. **Teste grátis + cartão:** manter o teste até o fim quando a pessoa assina nele, limitando os convites às vagas contratadas (ajuste do `plan_resolve`; combinado com o Pedro?).
  4. **Conferência pela API:** consultar `GET /licencas/{office}` quando o Titular entra com a licença perto de vencer (o evento perdido não deixa o escritório no estado velho).
  5. **Deploy:** nada novo para implantar ainda (o `aplicar.sh` já cria o `LICENSE_WEBHOOK_URL` apontando para a rota nova e o compose passa as chaves à API). A rota de licença vai pelo `/api/` do nginx: confira, na hora do deploy, que só a `tramo-admin` (rede interna) a chama, ou feche-a no nginx do host. O endereço do front da tela de gestão (`MANAGEMENT_FRONT_URL`) continua vazio até o front existir.

**Painel administrativo (front), primeira entrega em 16/12/2026** (em 18/12/2026 entrou o **cadastro de plano e pacote em 4 passos**, `/planos/novo`, e o editor ganhou os dois SKUs; roteiro de navegador com 119 verificações) (pedido do Ralph: "crie um front com layout dark mode"): a pasta [`painel/`](../painel/README.md) (React 18, TypeScript, Tailwind 3, tema só escuro) com login, planos e pacotes (cartões, limites lado a lado, funções por plano, pacotes) e o detalhe de um plano com o histórico de versões; tudo só leitura, ligado à `tramo-admin` real. **Em 17/12/2026 entrou a tela de editar plano** (`/planos/:code/editar`: ajustes que valem na hora, rascunho com preço, limites e funções, impacto, confirmação de publicação com a política para quem já assina e o botão de reenviar o catálogo ao Tramo; testada de ponta a ponta contra a API real, 77 verificações, e a bateria da API passou a ter 270). Foi esse teste que achou um defeito da API, já corrigido: abrir rascunho em plano **sem nenhuma versão** (rascunho único descartado antes de qualquer publicação) dava "Valor inválido" (`AdminCatalogControllerU.CreateDraft`). Faltam:
  1. **Aprovação visual do Pedro** (e do Yann, se o painel continuar com ele: a revisão 04 previa um desenvolvedor front à parte; esta entrega é um ponto de partida, não a decisão de quem faz o resto).
  2. **As telas seguintes**, na ordem sugerida em [painel/README.md](../painel/README.md#próximas-entregas-sugestão): assinaturas e faturas, pendências, auditoria e configurações, e a tela de gestão do Sócio.
  3. **Deploy:** servir o `dist/` no nginx do host, no mesmo domínio de `/admin-api`; ainda não está em `deploy/`.
  4. **SKU do Bling: dois por plano e consultado no cadastro (18/12/2026, decisões do Ralph).** Cada plano e pacote tem **dois SKUs, mensal e anual** (migration 006 do `tramo-admin`, tabela `plan_bling_skus`; substitui o `bling_sku` da 005); o do anual serve a qualquer número de parcelas. O cadastro de plano agora é um **assistente em passos que começa pelo SKU**: a Tramo consulta o Bling, confere que o serviço existe e vincula; se não existir (ou repetir, ou o Bling estiver fora do ar) **não avança**; o servidor consulta de novo ao gravar. A **nota fiscal sai pelo valor realmente pago** (ex.: anual de tabela R$ 1.200 pago em 10x por R$ 1.500: nota de R$ 1.500); a taxa do parcelamento é o campo novo `invoices.financing_cents`, separado da multa e dos juros de atraso. Desvio do plano aprovado: publicar sem SKU de um ciclo com preço **avisa** (`BLING_SKU_MISSING`) em vez de bloquear, porque as baterias publicam dezenas de planos de teste sem SKU e os cinco planos do seed ainda não têm; trocar para bloqueio é uma linha em `AdminCatalogU.BuildImpact`. **Fase B feita em 18/12/2026 (só leitura, sem emitir nota):** a tramo-admin conecta ao Bling (migration 007, token cifrado com pgcrypto em `provider_tokens`, botão **Conectar ao Bling** no painel, renovação do token quando vence) e confere o SKU com `GET /produtos?codigos[]=` (filtro exato, confirmado com `tools/bling-teste.cjs`); no dev do Ralph `ADMIN_BLING_LOOKUP=real`. **Falta:** concluir a conexão pelo painel (depende do endereço de retorno cadastrado no aplicativo do Bling: o painel aceita colar o endereço de qualquer retorno), conferir o que acontece quando o token fica 30 dias sem uso, e decidir se o servidor deve avisar quando a conexão estiver para vencer. Observação: o cadastro do Ralph no Bling tem **três** serviços por item (mensal, anual à vista e anual em 12x), e o cadastro da Tramo guarda dois SKUs (mensal e anual): definir qual dos dois anuais vale, ou se o anual passa a ter um SKU por forma de pagamento. A emissão (Etapa 6) continua **não autorizada**. Perguntas abertas: o Bling aceita nota de valor diferente do preço do serviço cadastrado? (só a emissão real responde; vale perguntar ao suporte); o contador quer multa/juros de atraso e a taxa de parcelamento dentro da nota?; a conta do Bling precisa de forma de pagamento "Cartão de crédito" para as parcelas; confirmar o preço anual de tabela do exemplo (12 x R$ 120 = R$ 1.440, não R$ 1.200).
  4-B. **Etapa 5, Mercado Pago de verdade (19/12/2026, autorizada pelo Ralph):** feita em `AdminMercadoPagoU` (Checkout Pro, consulta, busca por referência e estorno), ligada por `APP_MERCADOPAGO__MODE=real`, e provada contra um Mercado Pago falso (`api/baterias/mercadopago.cjs`, 35 verificações; as outras baterias seguem iguais: catálogo 323, assinaturas 389). **Falta o teste com o Mercado Pago de verdade:** precisa do Access Token só no `.env` (`ADMIN_MP_ACCESS_TOKEN`) e de saber qual conta é dona da `App-Tramo-Teste` (a Public Key que chegou é `TEST-`); aviso (webhook) exige endereço público (homologação ou túnel), então no desenvolvimento se usa `POST /invoices/{id}/reconcile`. Pix e boleto saem pelo Checkout Pro (a página do Mercado Pago mostra o código), por isso `pix_code` e `boleto_line` da cobrança ficam vazios; se o Sócio precisar ver o Pix no Tramo, é outra integração (Payments API). Deploy hml: `deploy/servidor/compose.yml` já repassa `MP_*` e `BLING_*`; falta incluir esses segredos em `env.modelo` e `aplicar.sh`. A produção continua com a cobrança desligada até a Etapa 6.
  5. **Quem usa o editor precisa saber:** o token fica só em memória (recarregar a página sai do painel e perde o que não foi salvo); a anotação da versão já vem preenchida com o texto do seed ("Carga inicial a partir do catálogo do Tramo… Falta cadastrar preços e publicar."), que vai para o registro da publicação se ninguém trocar; sem `LICENSE_WEBHOOK_URL` o reenvio do catálogo fica "na fila" (não falha).

Documentos: [regras](cobranca/REGRAS-DE-NEGOCIO.md), [plano técnico](cobranca/PLANO-TECNICO.md), [apresentação ao Pedro](cobranca/apresentacao-pedro.html), [pauta da conversa com o Pedro](cobranca/pauta-conversa-pedro.md), [perguntas ao advogado](juridico/revisao-advogado.docx) e [minutas das políticas](politicas/README.md).

- **Revisão 02 (12/12):** a cobrança será uma API nova, separada da `tramo-api`, com nota fiscal pelo Bling. Decisões 1 a 10 tomadas.
- **Revisão 03:** planos e recursos cadastrados no painel, com versões e reajuste; dados fiscais no Bling e conta no Mercado Pago, vinculados pelo painel.
- **Revisão 04 (16/12):** a API se chama **`api/tramo-admin`** (porta 9300, banco `tramo_admin`, rotas `/admin-api/v1`), com Swagger só na homologação; as telas são de um desenvolvedor front, à parte; Mercado Pago por adaptador direto. Pedro respondeu 11A e 11B (como propostos) e quer conversar sobre 11C (30 ou 90 dias) e sobre começar a obra.
- **Etapas (plano técnico, seção 9):** 0 documentos (feita na revisão 04); 1 API e Swagger na homologação; 2 planos, preços e contas; 3 assinaturas com Mercado Pago e Bling simulados; 4 integração com o Tramo; 5 Mercado Pago de verdade; 6 Bling; 7 pacotes, troca de plano e termos.
- **Faltam:** a conversa com o Pedro (pauta pronta); ok para começar a programar (etapas 1 e 2 não precisam de credencial); três dúvidas do contador sobre a nota.
- **Advogado:** parecer e redação final. Os textos não são publicados antes.
- **Mercado Pago, API de Orders:** feita em 20/12/2026 (o Mercado Pago avisa que a API de Preferences "será descontinuada em breve"). `AdminMercadoPagoU.pas` cria, consulta, busca e estorna pela order; o aviso aceita o tópico `order` (e `payment` do modelo antigo). Provado só contra o Mercado Pago falso (`api/baterias/mercadopago.cjs`). **Conferir no primeiro teste de verdade:** (1) se `total_paid_amount` inclui os juros do parcelamento (a nota sai por esse valor); (2) qual tópico o aviso do Checkout Pro manda (`order` ou `payment`); (3) o texto exato da assinatura do aviso (o Tramo aceita o id em minúsculas e como chegou); (4) se o Checkout Pro com Orders oferece Pix e boleto; (5) a documentação diz que o endereço dos avisos não vai na order: cadastrar no painel do Mercado Pago (Webhooks, evento Order).
  - **Primeiro teste de verdade (21/12/2026, conta de teste):** pagamento aprovado (Visa de teste, 1x R$ 89), mas a **order ficou em `created`, sem transações**; o dinheiro entrou como pagamento comum (`/v1/payments`) ligado a uma merchant order da preference que o Mercado Pago cria por trás (o `pref_id` vem no `checkout_url`). Corrigido: order sem pagamento = o Tramo procura o pagamento comum pela preference do link, e o estorno vai em `/v1/payments/{id}/refunds`. O cartão de teste Mastercard `5031 4332 1540 6351` não é reconhecido nessa conta ("não aceita este meio de pagamento"); o Visa `4235 6477 2802 5682` funciona, mas o Mercado Pago só oferece 1x para ele (consulta `/v1/payment_methods/installments`); para testar parcelado, o Amex `3753 651535 56885` (código 1234) tem de 1x a 18x com juros do comprador (12x = +22,11%). A order leva `max_installments` certo (conferido: 12). **Confirmado (21/12): o valor pago inclui os juros** (Amex de teste, anual R$ 801 em 12x: pago R$ 978,10, `financing_cents` 17710, nota simulada de R$ 978,10). Os juros são do Mercado Pago, por cartão: o Tramo só mostra o preço dividido ("+ juros") antes do pagamento. **Para o Pedro:** hoje o comprador paga os juros; parcelar sem juros (a Tramo absorve) é configuração da conta do Mercado Pago. Ainda a conferir: (2) tópico do aviso, (3) assinatura, (4) Pix e boleto.
- **Cupons de desconto (21/12/2026, pedido do Ralph):** feitos na API (migration 014, `/v1/coupons`, `POST /v1/gestao/cupom`, `coupon_code` em `contratar`) e no painel (`/cupons`, campo na assinatura de teste, cupom no detalhe da assinatura). Baterias: `cupons.cjs` 71, `mercadopago.cjs` 76 (pago a menos vira "valor diferente"). **Falta:** o campo de cupom na tela de contratar do app do Tramo, **confirmado pelo Ralph (21/12): entra junto com a tela de Assinar** (Etapa 4: conferir com `POST /gestao/cupom` e mandar `coupon_code`); ~~o e-mail de renovação não diz que o desconto acabou~~ **feito em 21/12** (migration 015: com desconto, o e-mail diz o cupom e o valor do plano; na primeira renovação sem desconto, avisa que o valor volta ao preço do plano). **Decidido (Ralph, 21/12):** a desistência em 7 dias devolve o dinheiro, não o uso do cupom.
- **Credenciais de teste** do Mercado Pago e do Bling em `.env` (nunca pelo chat). Confirmar com o Bling se há ambiente de teste de NFS-e. Passo a passo de homologação e produção em [cobranca/CONFIGURACAO-MP-BLING.md](cobranca/CONFIGURACAO-MP-BLING.md) (14/12/2026).
- **Numeração:** a 014 já é a versão de 13/12 do v1; a mudança da cobrança na `tramo-api` ficou com a 015 (16/12/2026); a 016 é do catálogo (16/12/2026); a 017 é dos textos das funções e a 018, do documento ao assinar (29/12/2026); a 019 é das métricas de uso (30/12/2026); a **020** é do nome do escritório no cadastro (31/12/2026); o próximo bloco do Pedro será a **021**.
- **Pagamento, pedido e nota (31/12/2026, tramo-admin migration 032):** depois do pagamento a nota **aguarda emissão** até alguém mandar (Notas fiscais → Emitir nota), registrar o número da que foi emitida direto no Bling, ou ligar "Criar a nota fiscal sozinha" em Configurações. Na homologação, cada pagamento cria também um pedido de **teste** no Bling. **Falta:** decidir e programar o pedido em **produção**, no nome do cliente real (exige criar o cliente no Bling); reconhecer sozinho a nota emitida direto no Bling (hoje o número é digitado). Os e-mails do link da primeira cobrança e da nota emitida entraram na migration 033; os textos podem ser revistos no painel, em E-mails.
- **Renovação no cartão (29/12/2026, resolvido):** a cobrança automática só existia no simulador. Decisão do Ralph: toda renovação é por link, e o cliente escolhe a forma antes de o link ser gerado (tramo-admin migration 026, `/v1/pagamento`). **Falta:** testar uma renovação com o Mercado Pago de verdade na homologação; conferir se os Termos falam em cobrança automática no cartão.
- **Selos na assinatura (29/12/2026):** `TrustSeals.tsx`, com o logo oficial do Mercado Pago, cartão protegido, garantia da primeira compra e mensal sem multa. O prazo da garantia vem do painel (`first_purchase_refund_days`, no `refund_days` do catálogo); some para quem já foi assinante, com cupom de 100% e na renovação. **Conferir com o advogado** junto com os Termos (7.1 e 7.2), que ainda são minuta. **À espera do Pedro:** se a garantia de 7 dias continua em destaque, já que há 30 dias de teste. Até lá, não zerar o prazo no painel: o direito de desistência da compra pela internet (CDC, art. 49) não some por causa do teste.
- **CNPJ alfanumérico:** só o numérico é aceito ao assinar.
- **Cadastro:** os links dos termos em `Register.tsx` e `TeamInvite.tsx` não abrem nada e o aceite não é registrado.

## 8. Implementação futura (registrado em 21/12/2026, a pedido do Ralph)

Só registro: nada foi programado nem autorizado.

### 8.1 Arquivos num servidor externo (Backblaze B2 ou Cloudflare R2): feito em 28/12, falta usar de verdade

**Como ficou:** o disco do servidor continua sendo o padrão. No painel, em **Armazenamento e backup → Arquivos dos clientes**, dá para ver onde os arquivos estão (quantidade e tamanho por tipo), cadastrar um armazenamento compatível com S3 (R2, B2 ou outro), testar a conexão, mover para lá ou trazer de volta, e apagar a cópia antiga (pedido separado, só depois de uma transferência sem falha). Os links continuam sendo os da API (o provedor nunca aparece para o navegador), e avatares e logos continuam públicos pelo mesmo caminho. O backup dos arquivos busca no externo o que não está no disco.

**Diferença para o plano de 21/12:** a chave do provedor não fica no `.env`: é digitada no painel, cifrada no banco (com a `BLING_TOKEN_KEY`) e entregue só à API, por uma rota assinada que o nginx não expõe. A API guarda uma cópia em `/data/files/.storage.json` (permissão 600, fora do backup) para continuar abrindo os arquivos com o painel fora do ar.

**Falta:**
- contratar o provedor (comparar preço de armazenamento e de download, região dos dados e LGPD) e criar **um bucket ou uma pasta para homologação e outro para produção**;
- testar com o R2 ou o B2 de verdade (ensaiado com um S3 de teste em container; do B2 só se viu a recusa de uma chave falsa);
- o backup com os arquivos no externo baixa de lá o que não está no disco a cada execução: olhar o custo de download e a frequência escolhida.

### 8.2 Rotinas de backup de dados

**Hoje:** `deploy/servidor/backup.sh` guarda juntos o banco do Tramo, o banco da cobrança (`tramo_admin`) e os arquivos, confere se o banco abre e apaga os antigos (14 dias, por padrão). O deploy o agenda todo dia às 03:30 UTC **só na produção** e o roda antes de cada deploy. **Os backups ficam no mesmo servidor:** se o servidor se perder, eles se perdem junto.

**Atualização em 28/12/2026 (painel, página Armazenamento e backup):** feitos os itens 1 (envio por SFTP, FTPS ou Backblaze B2 do zip com senha; o do banco leva o `.env`; desde a 019, com regra própria para banco, arquivos e Redis) e 4 (e-mail na falha e aviso no painel quando o último sucesso tem mais de 36 h). **Faltam:**
- provar no servidor real o envio à hospedagem; o B2 e um FTPS com certificado válido não foram testados;
- o item 3: a credencial do servidor ainda pode apagar no destino (a retenção é feita por ele);
- cópia das imagens do sistema (seria um quarto tipo), retenção por quantidade de meses e "Testar conexão" no painel;
- e-mail quando o backup **nem roda** (cron parado): hoje só o painel mostra.

**O que fazer:**
1. **Copiar cada backup para fora do servidor** (o mesmo B2 ou R2 serve, em outro espaço e com outra credencial), **cifrado antes de sair**.
2. **Guardar as chaves do `.env` em lugar separado e seguro.** O `backup.sh` não as inclui. Sem a `BLING_TOKEN_KEY` (no ambiente local, `ADMIN_TOKEN_KEY`), as credenciais cifradas das integrações (Mercado Pago, Bling) não abrem depois de restaurar, e a confirmação em duas etapas do painel precisa ser religada.
3. **Proteger contra apagamento:** credencial do servidor sem permissão de apagar os backups externos, com a retenção feita no provedor.
4. **Avisar quando falhar:** hoje o resultado só vai para `backups/cron.log`. Mandar e-mail se o backup do dia não saiu ou saiu vazio.
5. **Testar a restauração** numa pilha descartável, de tempos em tempos (também na seção 1).
6. **Se a 8.1 for feita antes,** o `backup.sh` deixa de cobrir os arquivos: ligar o versionamento no provedor ou copiá-los para um segundo lugar.

**Para o Ralph decidir:** por quanto tempo guardar (por exemplo, diários, semanais e mensais) e quanto dado se aceita perder. Com um backup por dia, até 24 horas; para menos, é preciso o arquivamento contínuo do Postgres (WAL).

**Ordem sugerida:** a cópia externa do backup (8.2, itens 1 e 2) antes de haver cliente real em produção; os arquivos externos (8.1) podem vir depois.

### 8.3 Métricas de uso e consumo no painel (pedido em 29 e 30/12/2026): programado em 30/12, falta publicar

Retenção e pós-venda (e não visitas vindas do Google), e consumo por escritório, com o envio de arquivo bloqueado acima do limite mais a margem (5%). O que foi feito e as regras: [METRICAS.md](METRICAS.md). **Faltam:**

- publicar API, painel e app juntos (dias de uso, telas e requisições só contam a partir daí). A homologação já recebeu a primeira parte; **faltam a medição da tela da assinatura, o registro de respostas, a aba Contatos e o "Como ler"** (30/12, migrations 030 e 031 da tramo-admin);
- a decidir: o interesse **Quente** vale hoje para quem só abriu a tela de planos; passar a exigir pelo menos "analisou"?;
- **advogado:** citar na Política de Privacidade o tempo medido na tela da assinatura;
- conferir o **espaço do teste grátis** (padrão 1 GB) e cadastrar o recesso de fim de ano e os feriados locais, em Configurações → Uso e espaço;
- os e-mails de contato só saem de verdade com a conta de envio configurada no painel;
- **advogado:** confirmar o texto das duas caixinhas do cadastro (feitas em 30/12: e-mails sobre o uso, obrigatória; novidades, opcional; se o texto mudar, mudar a versão em `TramoAccountU.pas`); registrar o aceite dos termos no cadastro, que ainda falta;
- para outra versão: envio de novidades pelo painel, com link para sair (a lista já existe na aba Novidades);
- para outra versão: WhatsApp, telefone no cadastro e envio automático de e-mails de relacionamento.

## 9. Respostas do documento de decisões (24/12/2026)

Registradas em [DECISOES-PENDENTES.md](cobranca/DECISOES-PENDENTES.md). Viram trabalho na tramo-admin; a ordem será combinada.

- [x] **Preço vindo do Bling** (28/12): a consulta do SKU traz o preço; o cadastro preenche o campo vazio e o editor oferece "Usar este preço". Falta conferir com o Bling real.
- [x] **Prazo do aviso de mudança configurável:** já era (Configurações, `notice_days_default`, padrão 30, mínimo 15; cada publicação pode usar outro).
- [x] **Assistente de configuração e pedido de teste no Bling** (29/12): no painel dos dois servidores, em Começar. Falta publicar e **conferir o pedido com o Bling real** (passo a passo em [CONFIGURACAO-MP-BLING.md](cobranca/CONFIGURACAO-MP-BLING.md), seção 5.4).
- [ ] **Cobrança em produção:** desligada no programa, mesmo com tudo configurado. Liberar só com autorização do Ralph.
- [ ] **Pacotes extras:** cadastrar no painel os que já existem no Bling.
- [x] **Volta após encerramento por falta de pagamento** (28/12): recomeça no dia do pagamento, sem cobrar os meses parados.
- [x] **Nota fiscal** (28/12): criada no Bling **sem** transmitir (migration 017). Nenhuma emissão real; o formato do POST /nfse continua não conferido.
- [ ] **Devolução e nota:** aguarda o contador.

## Queda da tramo-api (Runtime error 231) — investigar

- 26/12/2026, ambiente local de ensaio com os dados reais: o processo da API terminou com `Runtime error 231 at 0000000000450323` e o Docker o reiniciou (cerca de 2 s fora). Foi durante a troca rápida de páginas, com avisos de "Client disconnected" no log.
- Não reproduziu: 1.800 pedidos abortados e 4 navegações completas depois. Na VPS, conferir `docker compose logs api | grep "Runtime error"` e a contagem de reinícios.
