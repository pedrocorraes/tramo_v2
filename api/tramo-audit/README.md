# tramo-audit — painel de auditoria

> Lê o log JSON da API (`/var/log/tramo/api.jsonl`, volume `tramo_api_logs`, **só leitura**), guarda num SQLite próprio
> (`/data/audit.db`) e mostra em `https://<domínio>/auditoria/`:
> - os **erros agrupados**, com o diagnóstico do banco;
> - as **requisições**, com filtros;
> - a **lentidão** por intervalo e os **pedidos presos**;
> - os **eventos** (Redis, portão cheio, refresh recusado).
>
> A busca pelo **"código do erro"** (o `request_id` que a tela do Tramo mostra nas falhas) leva direto à requisição e a
> tudo o que o servidor registrou sobre ela.

Feito em Delphi (DMVCFramework + Framework, Linux64), como a `tramo-api`. Não fala com o Postgres nem com o Redis da API:
funciona com eles fora do ar. Decisões em `../tramo-api/docs/DECISOES.md` ("Painel de auditoria"). Segurança em
`../tramo-api/docs/SEGURANCA.md` ("Painel de auditoria").

**Para quem usa:**
- **Ajuda:** `/auditoria/ajuda.html` (link "Ajuda" no topo). Explica as abas, como ler uma requisição e traz a tabela dos **erros mais prováveis** (sintoma → o que significa → o que fazer). É estática e não tem dados do log.
- **Arquivo para análise com IA:** botão *Baixar para análise com IA* no detalhe de uma requisição e num grupo de erro, e *Baixar resumo do período* na aba Erros. Gera um `.md` com:
  - o contexto do sistema;
  - o resumo e o diagnóstico;
  - a linha do tempo em JSON;
  - a pergunta.

  É montado no navegador (`app.js`) a partir das rotas que a tela já usa. IP e navegador saem do arquivo.

- **Trocar senha:** link no topo. A senha nova precisa ser forte: 12 caracteres ou mais, com minúscula, maiúscula, número e símbolo; sem o nome do usuário; sem 4 caracteres iguais seguidos; fora das senhas comuns (lista do Framework mais variações como `Password123!`); diferente da atual. O servidor exige a senha atual (com limite de tentativas) e encerra as outras sessões do usuário. A senha trocada fica em `password_overrides` (migration 002) junto com o hash do `.env` daquele momento: se o administrador gerar senhas novas pelo TramoDeploy, a do `.env` volta a valer (a redefinição do administrador sempre vence).

## Como rodar

```powershell
# compilar (Linux64 para o container; Win64 Debug para rodar no Windows)
api\tramo-audit\build.cmd
# local, junto com a API (o compose da tramo-api ja tem o servico "audit" e liga o log em arquivo):
cd api\tramo-api
docker compose up -d --build api audit
# usuario do painel: gere o hash e ponha AUDIT_USERS no .env (entre aspas simples), depois recrie o "audit"
echo "uma-senha-longa-aqui" | docker compose run --rm -T --entrypoint /app/TramoAudit audit --hash-password
#   .env:  AUDIT_USERS='ralph:$2a$12$...'
docker compose up -d audit
```

Painel local: `http://127.0.0.1:9200/auditoria/` (`cookie_secure=false` no compose local, por não ter TLS).

Na VPS: o pacote leva a imagem `tramo-audit`. Os usuários são criados pelo TramoDeploy, aba Operação, **"Usuários da
auditoria"**: as senhas aparecem uma vez só e o hash é calculado no PC (ver `../../deploy/README.md`).

## Configuração (`config/default.ini`, sobreposta por `APP_<SECAO>__<CHAVE>`)

| Chave | Padrão | O quê |
|---|---|---|
| `audit.users` | vazio | `nome:hash_bcrypt,...` (custo 12 ou mais). Vazio = login desligado (a coleta continua). Na VPS vem de `AUDIT_USERS` |
| `audit.log_dir` / `audit.log_file` | `/var/log/tramo` / `api.jsonl` | o log da API |
| `audit.retention_days` / `audit.retention_ok_days` | 30 / 7 | erros, lentas e avisos / requisições normais |
| `audit.slow_ms` | 2000 | a partir daqui a requisição conta como lenta (igual ao `server.slow_request_ms` da API) |
| `audit.cookie_secure` | true | cookie só por HTTPS |
| `audit.session_idle_minutes` / `audit.session_max_hours` | 120 / 12 | validade da sessão |
| `database.database` | `/data/audit.db` | o SQLite do painel (descartável, fora do backup) |
| `server.port` | 9200 | |

## Estrutura

```
TramoAudit.dpr        programa (servidor; --hash-password le uma senha e escreve o hash)
AuditGlobalsU.pas     config, log, banco SQLite, usuarios; QueryJsonRows/QueryJsonText
AuditUsersU.pas       usuarios (bcrypt), sessoes, limite de tentativas, access_audit
AuditIngestU.pas      a leitura continua do log: identidade + posicao, rotacao, lacunas, limpeza de hora em hora
AuditParseU.pas       linha JSON -> registro; impressao digital do grupo de erro
AuditControllerU.pas  rotas /auditoria/api/*
AuditMiddlewareU.pas  cabecalhos de seguranca, a tela (3 arquivos), sessao e X-Audit obrigatorios
WebModuleU.pas        motor DMVC e tratador de excecao (detalhe so no log)
migrations/           esquema SQLite (BIGINT em todo numero: achado 15 em ../tramo-api/docs/ACHADOS-DELPHI.md)
www/                  index.html, app.js, app.css (JavaScript puro, sem build; texto so por textContent)
docker/Dockerfile     ubuntu:24.04 + libsqlite3
```

## Como a leitura acompanha a rotação

O logger do Framework gira o arquivo por tamanho: `api.jsonl` vira `api.jsonl.yyyymmdd_hhnnsszzz` e os mais antigos
são apagados.

O estado da leitura (`ingest_state`) guarda duas coisas: a **identidade** do arquivo (sha1 dos primeiros 512 bytes) e a
**posição** em bytes. A cada segundo, o painel:
1. acha o arquivo com aquela identidade;
2. lê só linhas completas;
3. grava as linhas e a nova posição **na mesma transação**: nada entra duas vezes e nada se perde se o processo cair;
4. terminado um arquivo girado, passa ao seguinte.

Se o arquivo de onde parou já foi apagado (painel parado por mais tempo que os 10 arquivos guardados), grava um evento
`gap` e segue.

Testado em 06/12/2026: **3000 de 3000** pedidos atravessando uma rotação, sem duplicar.

## Rotas (`/auditoria/api`, todas exigem `X-Audit: 1`; todas menos login e health exigem a sessão)

| Rota | O quê |
|---|---|
| `GET /health` | público: `{ ok, lag_s }` (healthcheck) |
| `POST /login` `{ username, password }` · `POST /logout` · `GET /me` | sessão (cookie `tramo_audit`) |
| `POST /password` `{ current_password, new_password }` | troca a própria senha: `422 WEAK-PASSWORD` com o motivo, `403 WRONG-PASSWORD`, `429 RATE-LIMIT` |
| `GET /status` | coleta (última linha, lacunas, erro), contagens, tamanho do banco, retenção |
| `GET /requests?from&to&status=5xx\|4xx\|err\|slow\|NNN&route&user&min_ms&q&before_ts&before_id&limit` | requisições (`q` = começo do código) |
| `GET /requests/{codigo}` | a requisição (código inteiro ou 8+ caracteres) e todos os eventos dela |
| `GET /errors?from&to` · `GET /errors/{fingerprint}` | grupos de erro no período · últimas 50 ocorrências |
| `GET /latency?from&to&route` | por intervalo (1 min, 10 min ou 1 h): total, 5xx, 503, lentas, média, máximo; sinais (presos, Redis, portão, erros); rotas mais lentas |
| `GET /events?from&to&kind&level&limit` | eventos (`error`, `inflight`, `redis`, `gate`, `auth`, `dmvc`, `app`, `gap`, `raw`) |

Horários em ms UTC. A tela mostra no horário de Brasília.

## Limites

- Só vê o que chega à API. Um 429 do nginx do host e os 502/504 do proxy não aparecem (`docs/PENDENCIAS.md`, seção 6).
- A tela não foi conferida visualmente em navegador nesta versão (só a API do painel e a sintaxe do JavaScript).
- Sem percentil (p95): a lentidão mostra média e máximo por intervalo e por rota.
