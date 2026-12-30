# tramo-api

> A API do Tramo: **Delphi** (Framework `Fwk.*` + DMVC) sobre **Postgres 17**, com Redis para sessões e um serviço de e-mail em Node.js. É o único backend do front (`../../app`): dados, login, arquivos e e-mail passam por ela.

## Como rodar

**Pré-requisitos:** Docker Desktop. Para **recompilar** o fonte (só se ele mudou) também RAD Studio 12 com o SDK `ubuntu24.04` e o Framework em `C:\GitdigitallTI\Framework` (outro local: `set FRAMEWORK=D:\caminho`). O binário Linux já compilado está em `bin\Linux64\Release\TramoApi`, e é ele que a imagem copia.

```powershell
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
copy .env.example .env             # preencha POSTGRES_PASSWORD, DB_APP_PASSWORD, JWT_SECRET, REDIS_PASSWORD e SENDMAIL_API_KEY (valores fortes)
.\build.cmd                        # só se mudou o fonte: compila Linux64 Release (antes confere se o fonte é ASCII)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build

# Banco NOVO (volume zerado)? Carregue o catálogo de planos e o conteúdo do sistema, uma vez (são idempotentes):
Get-Content seed\plan-catalog.sql -Raw | docker exec -i tramo-api-postgres psql -U tramo -d tramo -v ON_ERROR_STOP=1
Get-Content seed\v1-system-content.sql -Raw | docker exec -i tramo-api-postgres psql -U tramo -d tramo -v ON_ERROR_STOP=1

docker compose -f docker-compose.yml -f docker-compose.dev.yml down      # (-v apaga os volumes: banco, arquivos e sessões)
```

| O quê | Endereço |
|---|---|
| API | `http://127.0.0.1:9100` (saúde: `GET /api/health`) |
| Caixa de entrada de desenvolvimento (Mailpit) | `http://127.0.0.1:8026` |
| Serviço de e-mail | `http://127.0.0.1:8025` |
| Postgres (só em dev, em `127.0.0.1`) | porta `5436` |

**O banco se monta sozinho.** O Postgres nasce com `../db/init/00_bootstrap.sql` (papéis, `auth.uid()`, `auth.users`); a **própria API aplica o schema ao subir**: o baseline gerado do Supabase (`../db/migrations`, 001 e 002) e as migrations dela (`migrations/`, 003 em diante), reunidos na mesma pasta pela imagem. Mudança de schema nova entra como `00N_nome.sql` + `.down.sql` ([migrations/README.md](migrations/README.md)).

**E-mail em desenvolvimento x produção.** O compose de dev manda tudo para o **Mailpit** (nenhum e-mail sai), mesmo que o `.env` tenha o SMTP real: os testes criam muitos usuários de mentira. O compose de produção (sem o arquivo `-dev`) usa `MAIL_SMTP` e `MAIL_FROM` do `.env`. Para testar o SMTP real em dev, defina `MAIL_SMTP_DEV` e `MAIL_FROM_DEV`.

## Configuração

**`.env`** (copiado de `.env.example`; ignorado pelo git; **nunca commite**):

| Variável | Para quê | Padrão / exemplo |
|---|---|---|
| `POSTGRES_VERSION`, `POSTGRES_USER`, `POSTGRES_DB` | o Postgres do compose | `17`, `tramo`, `tramo` |
| `POSTGRES_PASSWORD` | senha do banco (superusuário: só aplica as migrations no start) | valor forte e único |
| `DB_APP_PASSWORD` | senha do papel `tramo_app` (migration 007), com que a API atende as requisições; a API a define no start | obrigatória, mínimo 16 caracteres, diferente da anterior |
| `AUTH_IP_LIMIT` | pedidos por minuto, por IP, nas rotas públicas de autenticação (0 desliga; a bateria de testes roda com 0) | 30 |
| `JWT_SECRET` | assina o JWT (HS256) | mínimo 32 caracteres |
| `REDIS_PASSWORD` | senha do Redis (sessões); obrigatória. O Redis guarda hashes de senha de quem logou: trate como a do banco | valor forte |
| `SENDMAIL_API_KEY` | chave de acesso ao serviço de e-mail (cabeçalho `X-Api-Key`); **o mesmo valor nos dois serviços** | mínimo 32 caracteres |
| `SENDMAIL_EHLO_NAME` | nome dito no EHLO; para Hotmail/Outlook, o nome que o DNS reverso do IP de saída devolve | — |
| `MAIL_SMTP`, `MAIL_FROM` | SMTP e remetente usados pela API em produção | `smtps://usuario:senha@smtp.exemplo.com:465` (caracteres especiais da senha em `%XX`: `/`=`%2F`, `#`=`%23`, `:`=`%3A`, `?`=`%3F`, `%`=`%25`) |
| `MAIL_SMTP_DEV`, `MAIL_FROM_DEV` | SMTP real **só em dev**; vazios = Mailpit | — |
| `API_PORT` | porta da API publicada em `127.0.0.1` | `9100` |
| `REQUIRE_EMAIL_CONFIRMATION` | o cadastro exige confirmar o e-mail por link | `true` (`false` só para teste sem e-mail) |
| `ALLOW_INVITE_ADOPTION` | quem se cadastra com o e-mail de um convite de equipe assume o convite (seguro só com a confirmação acima) | `true` |
| `APP_URL` | endereço público do front (os links dos e-mails apontam para ele) | `http://localhost:5173` |
| `CORS_ORIGINS` | origens que podem chamar a API (nunca `*`) | `http://localhost:5173,http://127.0.0.1:5173` |
| `STORAGE_SECRET` | chave HMAC das URLs de arquivo; vazia = derivada de `JWT_SECRET`. Trocar só invalida os links já emitidos (duram 1 h) | — |
| `PUBLIC_URL` | endereço público da API, usado nas URLs de arquivo devolvidas ao front; vazio = o do pedido (só dev) | `https://app.exemplo.com.br` |
| `LICENSE_WEBHOOK_APP_KEY`, `LICENSE_WEBHOOK_SECRET` | o par com que a `tramo-admin` **assina** a licença que entrega em `POST /api/v1/integration/license` (os mesmos valores do `.env` dela); vazios = a rota responde 503. `LICENSE_WEBHOOK_SECRET_PREVIOUS` vale também, para trocar o segredo sem parar a entrega | `tramo-admin` / segredo forte |
| `INTEGRATION_APP_KEY`, `INTEGRATION_SECRET`, `BILLING_ADMIN_URL` | o par com que **esta API assina** os pedidos à `tramo-admin` (cadastro do escritório e link de gestão) e onde ela está na rede do compose; vazios = o botão Assinar responde 503 | `tramo-api` / segredo forte / `http://admin:9300/admin-api/v1` |

**Arquivos:** disco local, volume `tramo_api_files` montado em `/data/files` (decisão D6). **Faça o backup do volume junto com o dump do Postgres:** o banco guarda só o caminho dos arquivos.

**`config/default.ini`** tem todas as chaves; segredos ficam **vazios** nele e entram por variável de ambiente `APP_<SECAO>__<CHAVE>` (o Framework só sobrepõe chaves que já existem no `.ini`). As principais: `[server] port=9100`; `[database.pool] max=10`; `[cache] driver=redis`; `[auth.jwt]` acesso 15 min (`access_expiration_s=900`) e renovação 7 dias (`refresh_expiration_s=604800`); `[auth.password]` bcrypt custo 12, mínimo 8 caracteres; `[tramo]` confirmação de e-mail, validade dos links (24 h para confirmar, 1 h para redefinir), fuso do escritório (`timezone=America/Sao_Paulo`) e o nome dele no e-mail de bloqueio de conta (`timezone_label`, padrão "horário de Brasília"; a tela mostra o horário no fuso do aparelho), raiz dos arquivos e validade da URL assinada (1 h).

**Log e diagnóstico (06/12/2026).** O log é JSON, uma linha por evento, no console e, com `APP_LOGGER__FILE__ENABLED=true` (VPS e compose local), também em `/var/log/tramo/api.jsonl` (volume `tramo_api_logs`, gira a cada 20 MB e guarda 10). É esse arquivo que o painel de auditoria lê (`../tramo-audit`). Cada requisição gera uma linha de acesso (`message: "http"`, `context.kind: "access"`) com o `request_id`, o usuário, a rota e os tempos de fila, banco e Redis; um 500 não tratado gera também `"Erro nao tratado"` com o diagnóstico do Postgres. O que entra e o que fica de fora: DECISOES regra 24 e SEGURANCA "Painel de auditoria". Chaves:
- `[logger]`: `file.enabled`, `file.path`, `file.max_size_mb=20`, `file.max_files=10`, `buffer.flush_interval_ms=200` (uma thread grava; precisa do `Start` no `TramoGlobalsU`), `buffer.max_size`, `level`.
- `[server]`: `slow_request_ms=2000` (acima disso a linha sai como aviso "lenta"), `inflight_warn_ms=30000` (pedido ainda em andamento gera aviso com o estágio: banco, Redis...; repete a cada 60 s; 0 desliga), `log_health=false`.
- `[cache.redis]`: `slow_ms=200` (espera pela trava da conexão ou comando acima disso vira aviso "redis lento").

Os horários do log são UTC (o horário de Brasília é UTC-3). Sem o painel: `docker compose logs api` ou `docker compose exec api tail -f /var/log/tramo/api.jsonl`.

## Estrutura

```
TramoApi.dpr / .dproj    programa principal (daemon, portão de concorrência, parada graciosa)
TramoGlobalsU.pas        config, log, banco (aplica migrations), cache Redis, limitador, Auth do Framework
TramoDbU.pas             RunAsUser / RunAsAdmin / SQLSTATE do Postgres
TramoAccountU.pas        auth.users: busca, cadastro (com confirmação), login
TramoTokensU.pas         tokens de uso único (confirmar e-mail, recuperar senha)
TramoAuthFlowsU.pas      verificar e-mail, reenviar, esqueci a senha, redefinir, trocar senha
TramoMailU.pas           cliente do serviço de e-mail + modelos das mensagens (confirmação, senha, convite)
TramoMiddlewareU.pas     cabeçalhos de segurança (o CORS é o do DMVC)
TramoPermissionsU.pas    tabela de permissões do servidor (o que a UI restringe e o banco não)
TramoQueryU.pas          SQL -> JSON montado pelo Postgres, escrita com RETURNING, PATCH/INSERT com lista branca
TramoProjectCoreU.pas    criar projeto e aplicar modelo (transação só), categorias financeiras do projeto
TramoControllerU.pas     base dos controllers: respostas, corpo JSON, Bearer, id/inteiro da URL, exceção -> HTTP
Tramo{System,Auth,Me,Team,Office,Notification,Client,Project,Task,Time,Activity,Calendar,Recurrence,Template,Briefing,Finance,Lancamento,Budget,FinanceDashboard,Files,Guest,Construction}ControllerU.pas   rotas
TramoBillingU.pas        cobrança: assinatura HMAC dos dois sentidos com a `tramo-admin` (receber a licença; chamar o cadastro e o link de gestão)
TramoBillingControllerU.pas  `POST /integration/license` (assinada, sem login) e `POST /subscription/management-link` (só o Titular)
TramoUsageU / TramoUsageControllerU  uso e consumo por escritório (migration 019): soma na memória e grava a cada `tramo.usage_flush_s`, mede o espaço e recusa o envio acima do limite do plano mais a margem (`409 STORAGE-FULL`); `/usage/screen`, `/usage/signup-view` e `/usage/storage`. Ver [../../docs/METRICAS.md](../../docs/METRICAS.md)
TramoStorageU.pas        armazenamento em disco (5 buckets), tipo/tamanho/conteúdo, URL assinada HMAC (a única unidade a trocar se um dia for S3/MinIO)
TramoFinanceCoreU.pas    financeiro: blocos de embed (categoria/cliente/fornecedor/projeto), referências do escritório, "hoje" no fuso, chave de nomes, trava por chave
TramoTaskSqlU.pas        SQL de tarefa compartilhado: JSON de projeto/fase/colaboradores e o cálculo da estimativa de horas
TramoUtilU.pas           Pt(), validações pequenas, ETramoHttp
ConcurrencyGateU / TerminationU / SafeRedisCacheU   portão de concorrência, parada graciosa por SIGTERM, sessões no Redis (vieram do teste técnico, sem alteração)
bin/Linux64/Release/     o binário compilado (a imagem copia daqui)
config/default.ini       configuração (segredos só por variável de ambiente)
migrations/              003 em diante (o baseline vem de ../db/migrations)
seed/plan-catalog.sql    catálogo de planos (necessário em banco novo)
seed/v1-system-content.sql  modelos de processo e roteiro de obra do sistema, Cotações nos planos (banco novo; em produção vem na carga)
docs/                    ROTAS, PERMISSOES, DECISOES e ACHADOS-DELPHI
tools/                   check-ascii.cjs e ascii-fonte.cjs (o build.cmd recusa fonte com acento literal)
docker/Dockerfile        imagem de execução (o compilador Delphi não roda em container)
docker-compose.yml, docker-compose.dev.yml, .env.example, build.cmd
```

## Como funciona

Cada requisição de usuário roda numa transação com `SET LOCAL ROLE authenticated` e a identidade do token, então as **190 policies e as guardas por papel do banco valem** (a API é a autoridade; a RLS é a segunda barreira). A tabela de permissões do servidor (`TramoPermissionsU.pas`) acrescenta só o que a tela restringe e o banco não. Escritas em lote são **tudo ou nada**, e o JSON sai montado pelo Postgres. As regras completas (23) estão em [docs/DECISOES.md](docs/DECISOES.md).

O que a API cobre (a Fase 2 está completa, fatias 2.1 a 2.8):

| Item | Estado |
|---|---|
| Fatia **2.1 Fundação e autenticação** | **Pronta e testada** (cadastro, login, renovação, saída, `/me`, plano) |
| Fatia **2.2a E-mail e senha** | **Pronta e testada**: confirmação de e-mail, recuperar e trocar senha, convite de equipe adotado com segurança, CORS e cabeçalhos de segurança |
| Fatia **2.2b Equipe e escritório** | **Pronta e testada**: equipe e convite por e-mail, papéis, arquivar, transferir propriedade, "Equipe agora", aniversários, escritório, horário, cores, setores, preferências, notificações |
| **sendmail** (envio de e-mail, Node.js) | **Pronto e testado**; a API o chama (cliente `TramoMailU.pas`). Ver [../sendmail/README.md](../sendmail/README.md) |
| Fatia **2.3 Clientes, projetos e propostas** | **Pronta e testada**: clientes, funil, projetos (criar com modelo numa transação), fases, equipe do projeto, atas, recolher/reabrir, propostas e fechar contrato |
| Fatia **2.4a Tarefas** | **Pronta e testada**: tarefas, checklist, colaboradores, comentários, agendamentos adicionais e a visão geral |
| Fatia **2.4b Horas, ponto e histórico** | **Pronta e testada**: cronômetro e lançamento de horas, o dia (ponto), histórico de atividade e recálculo da estimativa |
| Fatia **2.4c Calendário e repetição** | **Pronta e testada**: as leituras do calendário e a repetição de tarefas (criar a série, estender, prévias, apagar, desagendar). **Fecha a fatia 2.4** |
| Fatia **2.5 Modelos e briefings** | **Pronta e testada**: modelos de projeto (estrutura, tarefas, checklists, duplicar, ocultar), de obra e de briefing, ordem dos modelos, briefings e perguntas aprendidas. **Achou um defeito do baseline** (coluna gerada perdida; migration `006`) |
| Fatia **2.6 Financeiro** | **Pronta e testada**, em três partes: (a) categorias, fornecedores, configuração, margens, metas, lançamentos (com "só este / este e os próximos / todos") e o resumo financeiro do projeto; (b) o motor das programações (criar única, parcelada ou recorrente, abrir o mês, mudar o dia, empurrar parcelas, estender e encurtar); (c) o painel (resumo, alertas, gráfico, pendências, projeção de caixa, maiores despesas). **Sem mudança de banco.** Os anexos de lançamento foram feitos na 2.7 junto com os arquivos |
| Fatia **2.7 Arquivos** | **Pronta e testada** (decisão D6: **disco local**): armazenamento em volume Docker, **URL assinada HMAC** com validade, arquivos do projeto (pastas, envio, apagar), itens com foto, referências, **anexos de lançamento**, foto de perfil e logo públicos; tipo e tamanho dos 5 buckets do Supabase, conferência do conteúdo, linha e arquivo sempre juntos. **Sem mudança de banco** |
| Fatia **2.8 Obra e convidados (portal)** | **Pronta e testada**: convite público e **aceite com as regras do D5 (cada recusa com código e mensagem clara)**, gestão dos convidados (convidar, listar, revogar, reativar, limite do plano sem corrida), leituras do portal do convidado, etapas da obra (roteiro idempotente, reordenar tudo ou nada), diário com autores e **fotos** (envio, anexo, troca, apagar). **Sem mudança de banco. Fecha a Fase 2** |

## Contratos

- **Rotas:** [docs/ROTAS.md](docs/ROTAS.md), por domínio: quem chama, o que faz e o que devolve.
- **Permissões:** [docs/PERMISSOES.md](docs/PERMISSOES.md): onde mora cada restrição da UI (banco ou API) e o que ainda só a API fecha.
- **Erros:** o envelope é `{ success, data }` ou `{ success: false, error, code }`. A recusa do banco vira o HTTP certo: `42501` (RLS/permissão) → **403**, `23505` e `23503` → **409**, `23514` e `23502` → **422**, `22P02` → **400**, `P0001` (guardas, com mensagem escrita para a pessoa) → **422**, deadlock → **503**. Recusa de regra (convites, obra) traz um `code` estável e um `error` pronto para mostrar. O detalhe técnico vai para o log, nunca para o cliente.
- **Sessão:** JWT de acesso (15 min) em memória do front e refresh rotativo (7 dias): o refresh usado deixa de valer. A conta é conferida a cada requisição, então arquivar ou bloquear vale na hora.

## Verificação

Para saber que está de pé, sem nenhuma suíte:

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps      # api, postgres, redis, sendmail e mailpit "healthy"
curl http://127.0.0.1:9100/api/health                                    # banco e cache; 503 se o banco não responde
docker compose -f docker-compose.yml -f docker-compose.dev.yml logs api  # "Banco conectado e migrations em dia."
```

Depois, entre pelo front (`../../app`) com um usuário; o e-mail de confirmação de um cadastro novo chega no Mailpit. Como o banco vê a requisição: `GET /api/v1/me/session` (`current_user`, `auth.uid()`, papel).

**Histórico:** a bateria `tests/verify.cjs` (**1836 verificações, todas passando**, também a partir de volumes zerados e reiniciando a API) e os 80 testes do front rodaram em 31/10/2026. Eles **não vieram para `tramo_v2`**; o registro do que provaram está em [docs/DECISOES.md](docs/DECISOES.md) ("Resultado histórico dos testes").

## Limites e pendências

- **Front:** concluído e sem Supabase ([../../app/README.md](../../app/README.md)). Falta a conferência lado a lado com a VPS.
- **Job de limpeza de arquivos órfãos** (Fase 5): o que o banco apaga em cascata deixa o arquivo no disco; ninguém consegue assinar um arquivo sem a linha.
- **Leitura de tarefas e histórico é do escritório inteiro para todos os papéis** (é o que o banco entrega hoje; a tela filtra). Decisão de produto com o Pedro: ver [docs/PERMISSOES.md](docs/PERMISSOES.md).
- **Decisões de permissão que dependem do usuário e do Pedro:** [docs/PERMISSOES.md](docs/PERMISSOES.md), seções "Aberto (2.4)", "Aberto (2.6)" e "Aberto (2.8)".
- **Produção:** nginx na frente com TLS, `limit_req` por IP e o IP real repassado; `APP_URL` e `CORS_ORIGINS` do domínio verdadeiro; usuário de conexão **não superusuário** (membro de `authenticated`/`anon` com `NOINHERIT`): Fase 5.
- **Contas vindas do Supabase** precisam de `email_confirmed_at` preenchido antes do corte (Fase 4), senão a confirmação exigida as impediria de entrar.
- Trocar a senha atual não tem limite de tentativas próprio (um token de sessão roubado poderia tentar adivinhar a senha atual).
- A recusa de tarefa para `team`/`member` fora da equipe do projeto (D10) está provada no banco (`../db/tools/smoke-test.sql`, seção 3b) e é exercida pela API desde a fatia 2.4a.
- A correção do `Migrate` do FireDAC vive num branch do Framework **sem commit** ([docs/ACHADOS-DELPHI.md](docs/ACHADOS-DELPHI.md), achado 10). Junto dela, também sem commit, a correção do contador de erros de login no Redis (`Fwk.Auth.Impl.pas`, `RegisterLoginFailure`; [docs/SEGURANCA.md](docs/SEGURANCA.md), S19).
