# Achados do Delphi/FireDAC e sessões no Redis

> Regras de projeto que saíram do teste técnico (o "spike") que provou Delphi + Postgres em Docker/Linux antes de a API existir. O código do spike foi descartado; o que vale são estes resultados e regras, e a API (`tramo-api`) as segue. Parte das regras está também em [DECISOES.md](DECISOES.md).

## Como rodar

Este arquivo é só referência: não há nada para executar. O teste técnico rodou em Docker Desktop (WSL2) com `ubuntu:24.04` e `postgres:17` (a mesma major do Supabase de origem; a bateria foi repetida em 17.11 e passou inteira). **Não foi repetido na VPS.**

## O que o teste técnico provou

| Gate | Resultado |
|---|---|
| O binário Linux64 do Framework **executa** (até então só tinha sido compilado) | **Passou.** 16 MB, dependências só `libc`, `libm`, `libgcc_s`, `libz`; ~5 MB de RAM em repouso |
| FireDAC + `libpq` falando com Postgres real | **Passou**, com um ajuste: criar o link `libpq.so` (ver `docker/Dockerfile`) |
| `Migrate` do Framework em Postgres | **Passou, depois de corrigido (achado 10):** aplica funções PL/pgSQL com corpo `$$` e `CREATE EXTENSION`. O Framework original tinha um defeito grave (o pré-processador do FireDAC **alterava ou descartava statements em silêncio** com `!~`, `&nome` ou `{ }` em função); está **corrigido e testado** num branch do Framework, ainda sem commit |
| Transação, commit e rollback | **Passou** |
| bcrypt `$2a$10$` no formato do GoTrue/Supabase | **Passou.** Verifica também `$2b$`/`$2y$`; novos hashes saem `$2a$12$`. **As senhas atuais podem ser migradas** |
| bcrypt `$2a$06$` (custo 6: 4 dos 31 usuários do Supabase; os outros 27 são `$2a$10$`) | **Passou**: senha certa aceita, errada recusada, também com `$2b$`/`$2y$` |
| JWT HS256 (emissão, validação, adulteração, ausência) | **Passou** |
| Fidelidade de tipos | **Passou** para `numeric`, `bigint`, `boolean`, `date`, `timestamptz`, `jsonb`, UTF-8 com acentos/CJK/emoji, NULL tipado e formato de data do Supabase. **Falhou** para `uuid` e `text[]` lidos direto (achados 1 e 2) |
| Concorrência | **Passou** com o portão de concorrência: 600 requisições com 150 em paralelo, 100% HTTP 200 |
| Parada graciosa (`docker stop`) | **Passou** após correção: 0,7 s, código 0 |
| Sessões duráveis no Redis (decisão do usuário) | **Passou.** O token emitido antes continua válido após reiniciar a API, após reiniciar o Redis (a API reconecta sozinha) e após derrubar e subir tudo |
| Redis sob concorrência | **Passou só com o decorador:** 600 de 600 com 100 em paralelo. Sem ele, o driver do Framework dá 10 de 600 corretas, `EAccessViolation` e derruba a conexão |

## Achados que viram regra de projeto

1. **`uuid` lido direto vem com os bytes trocados** (Windows e Linux). Gravado `3f2b8c1e-…`, lido
   `{1E8C2B3F-…}`. Uma tentativa de mitigar com `MapRules` global quebrou os parâmetros
   (`cannot cast type uuid to jsonb`) e foi descartada.
   **Regra:** `uuid` entra como texto (`CAST(:id AS uuid)`) e sai como texto (`CAST(coluna AS text)`), sempre,
   inclusive em `RETURNING`. O teste `uuid.raw_read_known_defect` do spike era um guarda de regressão.
2. **`text[]` lido direto chega como array de Variant**, não como texto. **Regra:** converter no SQL
   (`array_to_json(col)::text`). Afeta `project_construction_notes.image_urls`.
3. **`timestamptz` lido como `TDateTime` sofre o fuso do sistema** (no Windows em UTC-3 voltou 09:00 para
   12:00 gravado). **Regra:** container sempre com `TZ=UTC` (já na imagem) e preferir ISO 8601 vindo do SQL.
4. **O pool do FireDAC não enfileira**: ao atingir `database.pool.max`, a conexão excedente falha na hora
   (`FireDAC -708`); o WebBroker também rejeita. Sem tratamento, 20 requisições simultâneas num pool de 10
   davam HTTP 500 em 70% dos casos. **Regra:** `ConcurrencyGateU` limita as requisições simultâneas ao
   tamanho do pool e enfileira o resto (até 10 s, depois 503 + `Retry-After`). 1 conexão por requisição;
   se algum fluxo precisar de 2, dobrar o pool. `max_connections` do Postgres tem que ser maior que o pool.
5. **O DMVC não trata SIGTERM em Linux** (`InstallTerminationSignalHook` só registra SIGINT/SIGQUIT). Como a API é
   o PID 1 do container, `docker stop` levava 10,8 s e saía com 137. **Regra:** usar `TerminationU`.
6. **O token do Framework não tem claims customizadas** (só `UserId`, `Roles`, `jti`, datas). `office_id` e
   papel do Tramo precisam ser resolvidos no servidor a cada requisição (`GET /me` demonstra). É mais seguro:
   revogar um papel vale na hora.
7. **`users.id` do `api-base` é `SERIAL`**; os ids do Supabase são UUID e as FKs dependem deles. Usar UUID.
8. **O SSL do banco liga por padrão fora de `development`** e o Postgres do compose não tem SSL: é preciso
   `database.ssl.enabled=false` explícito na rede interna.
9. **A configuração por variável de ambiente só sobrepõe chaves que já existem no `.ini`**
   (`APP_<SECAO>__<CHAVE>`), então as chaves de segredo ficam presentes e vazias.
10. **O `Migrate` (`TFDScript`) corrompe SQL em silêncio.** Descoberto ao aplicar o baseline do Tramo: o `Migrate`
    dizia "aplicadas" e o catálogo saía diferente do original. Medido por ida e volta (aplicar e ler de volta):

    | Texto no SQL | O que o FireDAC faz |
    |---|---|
    | `!~`, `!~*`, `!~~`, `!nome`, `!!` | remove o `!`. `CHECK (a !~ 'x')` vira `CHECK (a ~ 'x')`: **a lógica inverte**. Vale até dentro de string |
    | `&nome`, `&1` | apaga junto com o nome (macro). `&&` e `& ` passam |
    | `{` ou `}` dentro de função (qualquer delimitador `$$`, `$função$`, `$tag$`; até em comentário) | **descarta a função inteira** ou corta o statement. Fora de função (`DEFAULT '{}'::jsonb`, `COMMENT`) passa |

    Passam intactos: `!=`, `?`, `?|`, `:nome`, `:30`, `@>`, `#`, `%`, `\`, `"`, acentos. Quase nenhum desses casos
    gera erro: uma função descartada só aparece se algo depois depender dela (foi um `REVOKE` que denunciou a primeira).
    **Regras:** (a) `api/db/tools/lint-migrations.cjs` falha a migration que tiver esses padrões;
    (b) o gerador do baseline emite esses statements por SQL dinâmico (`DO … EXECUTE replace(…, chr(33))`), com texto
    final idêntico; (c) toda migration nova deve ser conferida aplicando pelo `Migrate` num banco de teste e
    comparando o catálogo (`api/db/tools/verify-baseline.ps1`).
    **Causa confirmada e corrigida (decisão D8).** `TFDScript` trata `!nome`/`&nome` como macros e `{…}` como escape do
    FireDAC. A correção está em `RunScriptFile` (`Fwk.Database.Impl.pas`), no branch
    `fix-runscriptfile-macro-escape-2026-10` do Framework (sem commit):

    ```pascal
    LScript.ScriptOptions.MacroExpand := False;      // "!" e "&"
    LScript.ResourceOptions.EscapeExpand := False;   // chaves em função/DO
    ```

    A hipótese original (desligar `ResourceOptions.MacroExpand`) estava **errada**: `TFDSQLScriptCommand.Execute`
    sobrescreve esse valor a cada statement com `ScriptOptions.MacroExpand`. A primeira tentativa não corrigiu nada; o
    erro só apareceu porque foi escrito antes um teste que falha sem a correção. As duas opções são necessárias.

    | Teste | Antes | Depois |
    |---|---|---|
    | 25 padrões (função, `CHECK`, `DEFAULT`, `COMMENT`) por ida e volta contra `psql` | 9 ok, 11 alterados, 5 perdidos | **25 ok** |
    | Ablação (só `ScriptOptions.MacroExpand`) | — | 20 ok, **5 perdidos** (as funções com chaves) |
    | Baseline do Tramo **cru** pelo `Migrate`, comparado com o catálogo do Supabase | aborta | **IDÊNTICO** |
    | Baseline protegido pelo `Migrate` | idêntico | **idêntico** (sem regressão) |
    | Suíte DUnitX do Framework (351 testes) | 349 ok; 2 falham (o teste novo e SMTP) | **350 ok**; falha só `TestSendEmail_DeliversViaSmtp`, que já falhava antes |
    | Bateria do spike (`verify.ps1 -TestRestart`) com a imagem corrigida | — | **TUDO OK** |
    | Strings `{{code}}`/`{x}` em nível superior (seeds de e-mail do Framework) | idênticas | idênticas |

    Teste de regressão no Framework: `TestMigrate_PreservesTextFireDACWouldExpand` (SQLite). Registro:
    `Framework/.ia/TROUBLESHOOTING.md`, item 45. Nenhuma das 644 migrations do Framework e dos apps usa macros ou
    escapes do FireDAC, então a correção não muda comportamento existente.

## Sessões duráveis: Redis (decisão do usuário)

**O problema:** o Framework guarda as sessões no cache em memória. Reiniciar a API invalidava todos os tokens
(`AUTH-001 Token revogado`) e perdia os refresh tokens: cada deploy deslogava todos os usuários.

**A solução, em `SafeRedisCacheU.pas` + `WebModuleU.CreateCache`** (sem alterar o Framework). Com
`cache.driver=redis`, o Redis é o cache principal e a memória só serve de fallback do circuit breaker. O driver
Redis do Framework não serve direto numa API multithread, por isso há um decorador que:

1. **Serializa o acesso** à única conexão do driver. Sem isso o driver corrompe o protocolo sob carga: o
   experimento (`cache.redis.serialize=false`, só para demonstrar) deu 10 de 600 requisições corretas,
   `EInvalidCast`, `EAccessViolation` e a conexão da API fechou. Com a serialização: 600 de 600.
2. **Reconecta uma vez** quando a conexão cai (o driver original conecta só no construtor). Provado reiniciando o
   Redis com a API no ar.

Além disso, a API **se recusa a subir** se `cache.driver=redis` e o Redis não responder ao PING, para não operar
degradada perdendo sessões sem avisar. Se o Redis cair com a API no ar, o fallback em memória é fail-closed: os
tokens deixam de validar e o usuário refaz o login.

**Segurança do Redis** (o Redis em si não é mais seguro que o Postgres; a segurança vem da configuração):

- Guarda o **hash bcrypt de quem fez login** (`auth:passhash:<id>`) e o **e-mail em texto** na chave
  (`auth:username:<email>`). Proteger como o banco.
- Senha obrigatória (`requirepass`): sem senha o Redis responde `NOAUTH`, com senha errada `WRONGPASS`.
- **Nenhuma porta publicada no host**; só a API o alcança pela rede interna do compose.
- `maxmemory-policy noeviction`: com a memória cheia ele recusa gravar em vez de apagar sessões em silêncio.
- Persistência `appendonly yes` em volume, para as sessões sobreviverem a reinício do Redis.
- Senha por variável de ambiente (`REDIS_PASSWORD` no `.env`); nunca no `.ini` nem no git.

## Achados da instrumentação e do painel de auditoria (06/12/2026)

11. **O logger do Framework em modo síncrono pode perder linhas com várias threads.** `TFwkLoggerCore.Enqueue` solta a trava antes de `WriteLine`, que abre o arquivo a cada linha (`TFile.AppendAllText`, com `fmShareDenyWrite`): duas threads ao mesmo tempo podem sobrepor ou perder a linha, e o erro fica só em `FLastError`. A API usa o **modo com buffer** (`logger.buffer.flush_interval_ms=200`): uma thread só grava. **Esse modo exige `(GLog as IFwkModule).Start`**; sem ele nada é gravado (`TramoGlobalsU`).
12. **O `OnRouterLog` do DMVC é chamado sem conferir `nil`.** Para desligar, atribui-se um procedimento vazio (`WebModuleU`). O logger padrão do DMVC (LoggerPro) grava texto colorido no console e arquivos em `AppPath/logs`; a API e o painel trocam por um callback que repassa só aviso e erro ao log JSON (`SetDefaultLogger`, `UseConsoleLogger := False`).
13. **A requisição roda inteira na thread do Indy.** `TIdHTTPWebBrokerBridge.DoCommandGet` chama o WebModule na mesma thread, então um `threadvar` criado no portão (`ConcurrencyGateU`) vale no controller (`TramoRequestCtxU`). O callback do LoggerPro roda em outra thread: ali não há `request_id`.
14. **Parâmetro a mais na lista = erro.** O Framework chama `ParamByName` para cada parâmetro passado; se o SQL não usa um deles, o FireDAC levanta `EDatabaseError: Parameter 'x' not found`, que vira 500 "Erro interno". Foi a causa do 500 do `supplier-despesa` (`docs/PENDENCIAS.md`, S1). Cada consulta recebe só os parâmetros que usa.
15. **SQLite no FireDAC: coluna `INTEGER` é lida como inteiro de 32 bits.** Um horário em ms (1796584446963) voltava 1331317124. No painel, todo número que o Delphi lê é `BIGINT` (o `INTEGER PRIMARY KEY AUTOINCREMENT` continua `INTEGER`).
16. **SQLite no FireDAC: coluna calculada (`CAST(… AS TEXT)`) tem limite de 32767 caracteres** (`[FireDAC][DatS]-32. Variable length column overflow`). Lista grande montada pelo SQLite com `json_group_array` estoura; o painel devolve uma linha por registro e junta no Delphi (`QueryJsonRows`).
17. **`FindCmdLineSwitch` tira só um traço:** `--hash-password` não casa com `'hash-password'`. O painel confere `ParamStr` à mão.
18. **O `DETAIL` do Postgres traz valores** (`Key (cpf)=(123…)`, `Failing row contains (…)`) e a mensagem do FireDAC pode trazê-lo nas linhas seguintes. O log de erro grava a classe e a primeira linha (`PgMessage`) e o DETAIL com os valores trocados por `***` (`TramoDbU.DbDiagnostics`). Os `Params` do comando nunca vão para o log.
19. **`X.Free` sem `nil` no meio do trabalho derruba a API inteira.** Padrão: `LResult := QueryJson(...)`; se veio vazio, `LResult.Free` e uma nova consulta. Se a nova consulta falha (ex.: um gatilho recusa), o `except` de fora chama `LResult.Free` de novo sobre o objeto já liberado: `EAccessViolation` e **o processo sai** (o container reinicia e todos os pedidos em andamento caem). Achado no teste do `supplier-despesa` (06/12/2026). Regra: no meio do trabalho, sempre `FreeAndNil(X)`. Corrigido em `EnsureSupplierDespesa` (dois pontos), `SetTemplateMargin` e no "iniciar o dia" (`TWorkShiftsController.CreateShift`); as outras ocorrências já punham `nil` (busca por `^ {8,}L*.Free;` seguida de nova atribuição).

## Limites e pendências

- O teste técnico não cobriu e-mail (Notifications/SMTP), storage de arquivos, 2FA/OAuth, nem o Postgres da versão do Supabase real. Rodou em Windows com Docker Desktop, **não na VPS**.
- Pendências para produção do Redis: sem TLS entre API e Redis (rede interna do compose; avaliar se a política exigir); instância única, sem alta disponibilidade; `maxmemory 128mb` é um valor de teste; `Increment` repetido após queda no meio da resposta pode contar 2x (irrelevante para rate limit); backup do volume do Redis não é necessário para o negócio (sessões podem ser refeitas), mas o volume contém hashes.
- A correção do `Migrate` (achado 10) vive num branch do Framework **sem commit**: quem compilar a API a partir de um Framework sem ela volta ao defeito. O baseline oficial segue protegido (funciona com Framework antigo ou novo).
