# migrate-data

> Leva os **dados** do Supabase (usuários com a senha, as tabelas de `public` e os arquivos do Storage) para o Postgres e o disco do Tramo, numa carga única e conferida, e prova por checksum que nada se perdeu nem mudou. É a **Fase 4** da migração; o schema já está no destino (`../db`), aqui só entram dados.

## Como rodar

Pré-requisitos: Node 20+ e Docker Desktop aberto. Nada é instalado no Windows: `psql` e `pg_dump` rodam em container (`postgres:17-alpine`).

```powershell
cd C:\GitdigitallTI\tramo_v2\api\migrate-data

# 0. CONGELE as escritas no Supabase (o app antigo fora do ar). Sem isso o extract recusa: o banco mudou durante a leitura.

# 1. ORIGEM (somente leitura). Host = Session pooler (porta 5432), usuário postgres.<project-ref>. Pede a senha sem eco.
node migrate.cjs extract --host aws-0-sa-east-1.pooler.supabase.com --user postgres.<project-ref>

# 2. Arquivos do Storage (a service_role do projeto vai só no ambiente deste processo)
$k = Read-Host "service_role" -AsSecureString              # digitar/colar sem eco
$env:SUPABASE_SERVICE_KEY = [System.Net.NetworkCredential]::new('', $k).Password
node migrate.cjs files-fetch --supabase-url https://<project-ref>.supabase.co
Remove-Item Env:\SUPABASE_SERVICE_KEY                      # a chave não fica nem no ambiente

# (atalho para os passos 1 e 2, sem congelar e só para baixar os arquivos: .\baixar-arquivos.ps1 pede a senha e a chave)

# 3. DESTINO: a pilha da API precisa estar de pé com o banco NOVO (volume zerado; a API aplica o schema ao subir)
#    cd ..\tramo-api; docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
cd C:\GitdigitallTI\tramo_v2\api\migrate-data
node migrate.cjs load                      # usuários + dados, numa transação só, gatilhos desligados
node migrate.cjs files-load                # arquivos para o volume da API (dono uid 10001)
node migrate.cjs rewrite-urls --public-url https://api.seudominio.com.br   # avatar e logos
node migrate.cjs verify --api-url http://127.0.0.1:9100                    # relatório em out\report.md
node migrate.cjs seed-categories                                           # só depois do verify aprovado (migration 010)
```

`verify` sai com código 0 só se **tudo confere**. Qualquer divergência vira uma linha `FALHA` e o código de saída 1.

### Ensaiar antes (sem tocar no Supabase nem na pilha `tramo-api`)

```powershell
cd rehearsal
node run.cjs --suite C:\GitdigitallTI\tramo\backend\tramo-api\tests     # tudo, do zero (~15 min)
node run.cjs --skip-up                                                   # repete usando a simulação que já está de pé
node sim-stack.cjs down                                                  # apaga a simulação (volumes incluídos)
```

## Configuração

| Opção | Comando | Para quê | Padrão |
|---|---|---|---|
| `--host`, `--user` | extract | origem (Session pooler do Supabase, **porta 5432**; `pg_dump` não funciona na 6543) | — |
| `--port`, `--db` | extract | | `5432`, `postgres` |
| `--no-ssl` | extract | só para banco local de teste (o Supabase exige SSL) | SSL ligado |
| `--network` | extract | rede Docker, quando a origem é um container | — |
| `--include`, `--exclude` | extract | tira ou põe tabelas na lista de **não migrar** | ver abaixo |
| `--allow-changes` | extract | aceita origem que mudou durante a leitura (**só ensaio**) | recusa |
| `--supabase-url` | files-fetch | `https://<ref>.supabase.co` | `SUPABASE_URL` |
| `--target-network` | load, rewrite-urls, verify | rede Docker do destino | `tramo-api_default` |
| `--target-host/-port/-user/-db` | idem | | `postgres`, `5432`, `POSTGRES_USER` e `POSTGRES_DB` do `.env` |
| `--env-file` | idem | de onde ler `POSTGRES_PASSWORD` do destino | `../tramo-api/.env` |
| `--wipe` | load | esvazia `public` e `auth` do destino antes de carregar | recusa se não vazio |
| `--volume` | files-load, verify | volume Docker dos arquivos da API | `tramo-api_tramo_api_files` |
| `--public-url` | rewrite-urls | endereço público da API (o mesmo de `tramo.public_url`) | — |
| `--api-url`, `--login-email` | verify | consulta `/api/health` e testa o login com o hash migrado (senha em `VERIFY_LOGIN_PASSWORD`) | — |
| `--accept-unsafe-names` | verify | só avisa (não reprova) de arquivo cujo nome a API não entrega | reprova |
| `--out` | todos | pasta de trabalho | `./out` |

Senhas e chaves **só pelo ambiente**: `SOURCE_PGPASSWORD` (senão pede sem eco), `TARGET_PGPASSWORD` (senão lê o `.env` da API), `SUPABASE_SERVICE_KEY`, `VERIFY_LOGIN_PASSWORD`. Nenhuma vai para a linha de comando nem para disco.

**Ajustes da carga:** `projects.categoria_id` é apagada quando aponta para a tabela que não migra (`categorias_projetos`); o `verify` informa quantos projetos tinham o campo. Colunas e tabelas que só o destino tem (migrations novas da API) aparecem como AVISO, não como falha.

**Tabelas que não migram** (decisão do Pedro, 27–28/10/2026): `categorias_projetos`, `backup_templates_json`, `extracao_matriz` (sobras antigas) e `_seed_traco_vivo` (ids dos dados de teste de um escritório). Mais `public._schema_migrations`, que é do destino.

## Estrutura

```
migrate.cjs          os comandos: extract, files-fetch, load, files-load, rewrite-urls, verify, seed-categories
sql/
├── metrics.sql      contagem e checksum de conteúdo por tabela, contagem por escritório, soma do financeiro, usuários (roda igual nos dois lados)
├── invariants.sql   todas as chaves estrangeiras, e-mails duplicados, hashes, donos de escritório, catálogo de planos
├── extract-copy.sql auth.users (11 colunas) e storage.objects/buckets → CSV
├── load.sql         a carga: gatilhos desligados + auth.users + dados de public
├── wipe.sql, count-rows.sql
rehearsal/           o ensaio completo e a pilha de simulação (run.cjs, sim-stack.cjs, populate-source.cjs, mock-storage.cjs)
out/                 a saída (ignorada pelo git; CONTÉM DADOS REAIS E HASHES DE SENHA)
```

## Como funciona

```
Supabase ──pg_dump (somente leitura)──► out/public_data.sql ─┐
         ──\copy──► out/auth_users.csv, storage_objects.csv ─┤   load (1 transação,
         ──Storage API (service_role)──► out/files/ ──────────┤   session_replication_role=replica)  ──► Postgres do Tramo
                                                              └── files-load ──► volume /data/files
```

- **O schema não é copiado:** já está no destino (baseline gerado do catálogo do Supabase, idêntico). Só entram linhas.
- **Gatilhos desligados na carga** (`session_replication_role = replica`): sem isso o gatilho `handle_new_user` criaria um escritório novo para cada usuário copiado, e os gatilhos de progresso, histórico e notificação reescreveriam dado pronto. A integridade que os gatilhos de FK dariam é conferida **depois**, por `invariants.sql` (uma consulta por chave estrangeira, 149 hoje).
- **Uma transação só:** falhou em qualquer linha, nada entra. A carga recusa banco que não está vazio (`--wipe` para esvaziar).
- **Senhas migram sem reset:** `encrypted_password` (bcrypt `$2a$06$`, `$2a$10$`) é copiada como está; o login do Tramo aceita os dois.
- **Fidelidade:** nada é "normalizado". `office_id` nulo (136 itens de checklist, 8 colunas de projeto e 20 históricos de status no export de 27/10, mais os modelos de sistema) **fica nulo**: a RLS de checklist passa pela tarefa, as policies de modelo de sistema dependem de `office_id IS NULL`, e a API nunca filtra checklist por `office_id`. Não há o que corrigir, e corrigir quebraria os modelos de sistema.
- **Instantâneo consistente:** as métricas da origem são calculadas antes e depois do `pg_dump`; se diferirem, houve escrita no meio e o `extract` aborta.
- **Verificação por conteúdo:** o checksum de cada tabela é o `md5` das `md5` das linhas (`row::text`, ordenadas), com fuso, formato de data e de float fixados. Não depende de chave primária nem da ordem física.
- **Arquivos:** `files-fetch` baixa cada objeto, confere o tamanho e guarda o `sha256` (retoma de onde parou); `files-load` copia para o volume com dono `10001` (o usuário da imagem da API); `verify` recalcula o `sha256` **dentro do volume** e compara.
- **URLs públicas:** avatar e logos ficam em buckets públicos e o front usa o valor direto num `<img src>`; por isso `rewrite-urls` troca `https://<ref>.supabase.co/storage/v1/object/public/<bucket>/<caminho>` por `<public-url>/api/v1/files/public?b=<bucket>&p=<caminho>`. As colunas dos buckets privados (`project_files`, `project_items`, `project_references`, `project_construction_notes`, `lancamento_anexos`) **não** precisam: a API aceita o caminho puro e a URL antiga (`NormalizeStoredPath`) e assina na hora de entregar.
- **Sessões não migram:** os tokens do Supabase não valem na API nova. Todos entram de novo com a mesma senha.

## Contratos

- **Entrada do `load`:** `out/public_data.sql`, `out/auth_users.csv`, `out/_manifest.json` e `out/metrics_source.json` (gerados pelo `extract`).
- **Saída do `verify`:** `out/report.md` (resultado e uma linha por escritório), `metrics_target.json`, `invariants_target.json`. Código 0 = tudo confere.
- **O que `verify` exige:** mesmas linhas **e** mesmo checksum em todas as tabelas migradas; mesma contagem por escritório; mesma soma de `lancamentos.valor` por escritório/mês/tipo/pago; mesmos usuários (contagem, hashes, confirmados, checksum); nenhuma FK órfã **nova**; mesmo `sha256` em todo arquivo; `/api/health` 200 e, se pedido, login com o hash migrado 200.

## Verificação

O ensaio (`rehearsal/run.cjs`) faz a migração inteira numa simulação e termina com as provas negativas. Resultado do último ensaio:

**31/10/2026: 16 de 16 provas passaram.** A origem simulada veio da bateria antiga da API (1827 verificações, 0 falhas), que cria usuários, escritórios, projetos, tarefas, financeiro, arquivos e convidados. Medido no destino depois da carga (última passada):

| Conferência | Resultado |
|---|---|
| Tabelas | 64 de 64 idênticas (mesmas linhas **e** mesmo checksum de conteúdo), 2677 linhas |
| Por escritório | contagem igual em 45 tabelas; soma de `lancamentos` igual em 228 grupos (escritório/mês/tipo/pago) |
| Usuários | 16, todos com hash (`$2a$06$`, `$2a$10$`, `$2a$12$`) e e-mail confirmado; checksum igual |
| Integridade | 149 chaves estrangeiras conferidas, nenhuma órfã nova (a única órfã já existia na origem e foi avisada) |
| Arquivos | 23 de 23 com o mesmo `sha256` no volume; a API entregou o avatar migrado (HTTP 200, bytes idênticos) |
| Login | um owner entrou com a mesma senha, pelo **hash migrado** (HTTP 200) |
| Carga | 3 s, uma transação; nenhum escritório extra criado (o gatilho de cadastro ficou desligado) |
| Provas negativas | segunda carga em banco não vazio **recusada**; adulteração de 1 segundo numa linha **detectada**; objeto com nome que a API não entrega **avisado no `extract`** e **reprovado no `verify`** |

Foram três passadas. Só a primeira partiu direto dos dados da bateria: nela a carga, os checksums (62 de 64; as duas diferenças eram as colunas de URL reescritas de propósito, hoje fora do checksum), as FKs e o login já passaram, mas os arquivos não (o servidor que imita o Storage não subiu). As duas seguintes usaram o destino já carregado como nova origem (mesmo conjunto de dados) e provaram os arquivos e as provas negativas. O ensaio também achou e corrigiu, na ferramenta, três defeitos que só aparecem rodando: porta reservada do Windows (`EACCES`), conexão keep-alive morta depois de recriar a pilha e `process.exit` com `fetch` pendente derrubando o Node.

O que o ensaio **não** substitui, e precisa de você: rodar o `extract` no Supabase real (as credenciais são suas), conferir um login de cada papel com senha real, e passar o `verify` da carga real.

## Limites e pendências

- **Não foi rodado contra o Supabase real:** o ensaio usa uma simulação (Postgres com o mesmo schema, `storage.objects` criado à mão e um servidor que imita o GET de objeto do Storage). Pontos que só o Supabase real confirma: a conexão pelo Session pooler, a leitura de `storage.objects` pelo papel `postgres`, e o formato exato dos metadados (`size`, `mimetype`).
- **Esta migração é uma foto:** o Supabase do Pedro continua recebendo escritas até o corte. A carga real tem de ser feita na **janela de congelamento**, depois do re-export do schema (o export de 27/10 não traz colunas geradas; veja `../db/README.md`) e com o schema do Pedro congelado.
- **Nome de arquivo que a API não entrega (risco real, olhe antes do corte):** `IsSafePath` (`TramoStorageU.pas`) só aceita `A-Z a-z 0-9 . _ -` e `/` em cada caminho; qualquer objeto do Supabase com espaço, acento, `#` ou `%` migra, mas a API responde 404 para ele. O front antigo sanitiza o nome na maioria dos envios (`replace(/[^a-zA-Z0-9._-]/g, '_')`), **menos** em itens do projeto e no diário de obra, que montam o caminho com a extensão crua do arquivo (`projectItemService`, `projectConstructionTrackerService`). O `extract` lista esses objetos no ato (sem rede) e o `verify` reprova. Se existirem: renomear o objeto **e** o valor da coluna que o referencia, ou liberar mais caracteres em `IsSafePath` (decisão de segurança: é o que impede `..` e travessia). Não há renomeação automática.
- **Nome de arquivo no Windows:** `files-fetch` grava em `out/files` com o nome do objeto; se algum tiver caractere que o Windows não aceita (`: * ? " < > |`), vira erro listado. Nos 68 objetos do censo (nomes gerados pelo app) isso não deve ocorrer; no Linux (VPS) não existe o problema.
- **Colunas de URL de buckets privados** ficam como estão (caminho puro ou URL antiga); só os três campos públicos são reescritos. Mudar o domínio público depois exige rodar `rewrite-urls` de novo com o endereço novo (só reescreve o que ainda é URL do Supabase; para trocar de domínio da API é um `UPDATE` à parte).
- **Superusuário:** a carga precisa de `session_replication_role = replica`, então roda com o usuário dono do banco (o do compose). A Fase 5 usa um papel sem superusuário só para a API.
- Fase 5 (VPS, TLS, SMTP real, backup, job de arquivos órfãos) segue pendente.
