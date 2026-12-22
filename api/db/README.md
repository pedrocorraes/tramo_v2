# db

> O schema do Postgres do Tramo (68 tabelas, 111 funções, 74 triggers, 190 policies), **gerado do catálogo real do Supabase** e provado idêntico por medição, mais as ferramentas que geram e conferem esse baseline. O banco que roda é o do compose da `tramo-api`; ele monta daqui `init/` e `migrations/`.

| Item | Situação |
|---|---|
| Schema `public` (68 tabelas, 654 colunas, 266 constraints, 160 índices) | Reproduzido; **catálogo idêntico** ao do Supabase |
| 111 funções, 74 triggers, 190 policies, RLS e privilégios de EXECUTE | Reproduzidos; **idênticos** |
| Aplicável pelo `Migrate` do Framework Delphi | **Sim.** Com o Framework corrigido (D8, abaixo) até o SQL cru passa; o baseline oficial continua protegido, o que o faz funcionar também com o Framework antigo |
| 15 das 68 tabelas não são usadas pelo front | Reproduzidas, **não implementadas na API v1** (decisão D9). A documentação delas (`docs/tabelas-fora-do-front.md`) **não veio para `tramo_v2`**; está em `C:\GitdigitallTI\tramo\backend\db\docs` |
| Dados | **Não** (Fase 4) |
| Storage (arquivos) | **Não** (a API é dona; ver `../tramo-api`) |
| Identidades (`auth.users`) | Tabela mínima; senhas bcrypt do Supabase migram sem reset |

## Como rodar

Não há banco para subir aqui: o Postgres de desenvolvimento é o `tramo-api-postgres`, do compose de `../tramo-api` (que monta `init/` em `/docker-entrypoint-initdb.d`; `init/00_bootstrap.sql` roda **uma vez**, na criação do volume). **A API aplica as migrations ao subir** (`Fwk.Database.Migrate`, `database.migrations.directory`) e registra em `_schema_migrations`. Aplique por **um caminho só**: não misture o `Migrate` com `psql -f` no mesmo banco (o `Migrate` não saberia que o `psql` já aplicou).

As ferramentas (`tools/`) servem à migração dos dados do Supabase e à regeneração do baseline antes do corte. Pré-requisitos: Docker Desktop, Node 20+ e PowerShell.

```powershell
cd C:\GitdigitallTI\tramo_v2\api\db
# Prova num Postgres 17 DESCARTÁVEL: gera, confere o lint, aplica, mede, compara com o export e roda o teste funcional.
.\tools\verify-baseline.ps1 -ExportFile ..\supabase-export\out\supabase_export.txt
.\tools\verify-baseline.ps1 -ViaDelphi        # + aplica pelo Migrate da imagem da API (tramo-api-api) e compara de novo
.\tools\verify-baseline.ps1 -ViaDelphi -RawSql [-ApiImage tramo-api-api]
                                              # idem, com o SQL CRU (sem a proteção), em out\migrations-raw:
                                              # é o teste da correção do Migrate no Framework (D8)
```

`-ViaDelphi` exige a imagem da API construída (`cd ..\tramo-api; docker compose -f docker-compose.yml -f docker-compose.dev.yml build api`). A imagem sobe com `APP_CACHE__DRIVER=memory`, porque por padrão ela se recusa a iniciar sem Redis.

## Configuração

| Parâmetro de `verify-baseline.ps1` | Para quê | Padrão |
|---|---|---|
| `-ExportFile` | export do Supabase (3 blocos `export_json`) | `..\supabase-export\out\supabase_export.txt` |
| `-PgImage` | imagem do Postgres descartável | `postgres:17` |
| `-ViaDelphi` | aplica também pelo `Migrate` da imagem da API | desligado |
| `-RawSql` | usa o baseline CRU (sem proteção contra o FireDAC) | desligado |
| `-ApiImage` | imagem da API usada por `-ViaDelphi` | `tramo-api-api` |
| `-KeepContainer` | mantém o container `tramo-db-verify` para inspeção | desligado |

`generate-baseline.cjs` (`node tools/generate-baseline.cjs [--raw] [arquivo-de-export] [pasta-de-saida]`) lê o arquivo de export (os 3 blocos `export_json`: censo, auditoria e schema; padrão `../supabase-export/out/supabase_export.txt`, gerado pelas consultas de `../supabase-export/sql-editor`) e grava `migrations/`. `--raw` emite o SQL sem a proteção contra o FireDAC, só para teste. Não há `.env` aqui.

## Estrutura

```
init/00_bootstrap.sql              camada de compatibilidade (papéis, extensões, auth.uid(), auth.users). Roda 1x, na criação do volume
migrations/001_baseline.sql        GERADO: tabelas, constraints, índices, funções, triggers, privilégios
migrations/002_rls_policies.sql    GERADO: RLS habilitada + policies
tools/generate-baseline.cjs        gera as duas migrations a partir do export do Supabase
tools/lint-migrations.cjs          barra SQL que o FireDAC alteraria/descartaria em silêncio
tools/compare-with-export.cjs      compara o catálogo de um banco com o export (a prova)
tools/smoke-test.sql               teste funcional (cadastro, projeto, guardas, RLS, isolamento, equipe do projeto D10); termina em ROLLBACK
tools/verify-baseline.ps1          orquestra tudo num Postgres descartável
tools/split-dados-sem-dono.cjs     separa o resultado da parte5 em um CSV por tabela (dados reais; saída fora do git)
```

`migrations/` **não se edita à mão**: regenera-se com o gerador. Enquanto o Supabase for a fonte de verdade, a fonte é o export (`../supabase-export/out/supabase_export.txt`, fora do git). Depois do corte, as migrations passam a ser a fonte e novas alterações entram como `003_…`, `004_…` na pasta da API (`../tramo-api/migrations`, com `.down.sql`).

## Como funciona

### Como os triggers que dependem do usuário logado continuam funcionando

O schema do Tramo foi escrito para o "mundo Supabase" e depende dele em quatro pontos (levantados do export, não supostos): `auth.uid()` (214 policies, defaults como `created_by`, dezenas de funções), `auth.users` (35 FKs, 4 funções, e o trigger de cadastro `handle_new_user`), os papéis `anon`/`authenticated` e as extensões. **5 funções mudam de comportamento conforme `current_user`** (ex.: a coluna "Geral" só é protegida contra DELETE quando a chamada vem de `authenticated`).

**Escolha: manter o contrato, em vez de reescrever o schema.** O `init/00_bootstrap.sql` recria só o necessário (papéis sem login, schema `auth` com `auth.uid()`/`auth.role()` iguais aos do GoTrue lendo os claims da transação, `auth.users` mínima, extensões em `extensions`, `search_path` e `timezone=UTC` no banco). Assim o schema, os triggers e as funções entram **sem uma linha alterada** (é o que a prova de identidade mede), a migração de dados preserva os UUIDs, e as policies ficam como segunda barreira gratuita atrás da API.

**Regra para a API, a cada requisição, dentro de uma transação:**

```sql
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',  '<uuid do usuário resolvido pelo token>', true),
       set_config('request.jwt.claim.role', 'authenticated', true);
-- … consultas do endpoint …
COMMIT;
```

- **Tem que ser transação** (`RunInTransaction`): `SET LOCAL` some no fim dela. Uma consulta avulsa (auto-commit) roda como dono, sem identidade, e **sem** RLS nem as guardas por papel.
- **Modo administrativo** (sem `SET ROLE`): só para migrations, jobs e o cadastro (`INSERT INTO auth.users`, que dispara `handle_new_user`). Nunca para endpoints de usuário.
- Se a API rodasse tudo como dono, as 5 guardas por papel e as policies não disparariam e teriam de ser reimplementadas em Delphi. Por isso o modo `authenticated` é o padrão, mesmo com a API como autoridade principal (decisão D4 do plano).
- **Recusa das policies = `42501`.** A API a devolve como 403 com mensagem clara, nunca como 500. É o caso de `team`/`member` criando tarefa em projeto onde não estão na equipe (D10, abaixo).
- **Guarda de plano.** Os triggers `trg_profiles_user_limit` (em `profiles`) e `trg_project_guests_plan` (em `project_guests`) chamam `plan_resolve`, que lê `plan_settings`, `plan_limits`, `plan_features` e `office_licenses` **quando há identidade na sessão**. Consequências: (1) esses dados precisam estar carregados antes de qualquer escrita de usuário com identidade (sem `plan_settings` o banco responde "plan_settings sem trial_days, grace_days ou trial_plan"): em banco novo, carregue `../tramo-api/seed/plan-catalog.sql`; (2) o modo administrativo (cadastro, carga, migrations) não tem identidade e ignora a guarda, enquanto um convite feito em modo usuário a aplica: limite `max_users` e escritório `read_only` não convida nem reativa pessoas. `RESET ROLE` não limpa o claim da transação; no modo administrativo, simplesmente não defina o claim.

### O achado do FireDAC (importante para qualquer migration futura)

O `Migrate` do Framework usa `TFDScript`, cujo pré-processador **altera ou descarta statements sem dar erro**. No baseline isso atingiu 4 funções; a pior, `guard_profiles_contact_fields`, perdeu o `!` de `!~`:

```
origem:  NEW.phone !~ '^[0-9+() .-]+$'      -- rejeita telefone fora do padrão
Migrate: NEW.phone  ~ '^[0-9+() .-]+$'      -- passou a rejeitar telefone VÁLIDO e aceitar o inválido
```

Padrões de risco (`!~ !~~ !nome !!`, `&nome &1`, `{ }` em função) e a medição completa estão em [../tramo-api/docs/ACHADOS-DELPHI.md](../tramo-api/docs/ACHADOS-DELPHI.md) (achado 10).

**Correção na raiz (D8, aprovada e testada).** No Framework (`Fwk.Database.Impl.pas`, `RunScriptFile`):

```pascal
LScript.ScriptOptions.MacroExpand := False;      // "!" e "&"
LScript.ResourceOptions.EscapeExpand := False;   // chaves em função/DO
```

Duas armadilhas na hipótese original, descobertas ao testar: `ResourceOptions.MacroExpand` **não adianta** (o `TFDSQLScriptCommand.Execute` do FireDAC o sobrescreve a cada statement com `ScriptOptions.MacroExpand`), e as duas opções são **ambas necessárias** (medido por ablação: só a de macro deixa 5 de 25 padrões perdidos, as funções com chaves). A correção está num branch do repositório do Framework, **ainda sem commit**: `fix-runscriptfile-macro-escape-2026-10` (arquivos: `src/infra/Fwk.Database.Impl.pas`, `tests/infra/Fwk.Database.Tests.pas` com o teste de regressão, `.ia/TROUBLESHOOTING.md` item 45). Enquanto ela não estiver no Framework que compila a API, as defesas abaixo continuam valendo:

1. `generate-baseline.cjs` emite esses statements por SQL dinâmico (`DO … EXECUTE replace(…, '@@EX@@', chr(33))`). O texto gravado no catálogo é idêntico ao original. (`--raw` gera o SQL sem essa proteção, só para teste.)
2. `lint-migrations.cjs` reprova qualquer migration com esses padrões (roda dentro do `verify-baseline.ps1`).
3. `-ViaDelphi` aplica pelo `Migrate` e compara o catálogo: pega o que o lint não prevê. Com o Framework corrigido ele é o teste de regressão da correção (`-ViaDelphi -RawSql`).

Com a correção mergeada e a imagem da API sempre construída a partir dela, o baseline oficial pode passar a ser o cru (mais legível, sem `DO … EXECUTE`): é só gerar sem a proteção. Até lá, manter o protegido não custa nada.

### Decisão D10: equipe do projeto e permissões de tarefa

Respondida pelo dono do produto: `team` e `member` só escrevem em projeto onde foram **adicionados como equipe daquele projeto**; fora disso, só tarefa **avulsa**. É exatamente o que as policies vivas do Supabase fazem (e que o banco novo herda por rodar a API como `authenticated`):

| Ação de `team` / `member` | Regra no banco |
|---|---|
| Criar tarefa avulsa (sem projeto e sem coluna) | Só com **ela mesma como responsável** (`assignee_id = auth.uid()`) |
| Criar tarefa/coluna em projeto | Só se estiver em `project_team_members` desse projeto |
| Editar tarefa | Se for o responsável **ou** da equipe do projeto |
| Apagar tarefa | Avulsa própria; ou, em projeto, tarefa **criada por ela**, estando na equipe e sem horas lançadas |
| Ler tarefa | Qualquer tarefa do escritório |
| Montar a equipe (`project_team_members`) | Só owner, admin, manager (e o trigger recusa colocar owner/admin/manager na equipe) |

`team` e `member` têm a **mesma** regra. Provado no banco novo (`tools/smoke-test.sql`, seção 3b). O front **tem a tela** ("Add Equipe", só manager+, Item 270, `services/projectTeamService.ts`), então a API expõe `project_team_members`; a regra de quem pode montar a equipe já está nas policies. Hoje a tabela está vazia (ninguém foi adicionado), por isso os 1 `team` e 5 `member` ativos estão restritos a tarefas avulsas, o que combina com o relato.

## Contratos

- **Numeração:** `001`/`002` são geradas; `003` em diante são da API (`../tramo-api/migrations`), sempre com `.down.sql`.
- **Lint obrigatório:** nenhuma migration pode ter `!~`, `&nome` ou `{ }` dentro de função; `tools/lint-migrations.cjs` barra e o `verify-baseline.ps1` o roda.
- **Uma fonte só:** o export do Supabase, até o corte; depois, as próprias migrations.
- **Qualidade da prova:** o comparador usa as **mesmas consultas** nos dois lados (`sql-editor/parte2_auditoria.sql` e `parte3_schema.sql`), então só enxerga o que essas consultas trazem (ver "Limites").

## Verificação

`verify-baseline.ps1` sobe um `postgres:17` descartável, mede o catálogo com **as mesmas consultas** usadas no Supabase e compara coluna a coluna, função a função (texto completo), trigger, policy e privilégio. Sai 0 só se tudo for idêntico.

Resultado quando o baseline foi gerado (Postgres 17.11):

| Prova | Resultado |
|---|---|
| Aplicado por `psql` | **IDÊNTICO** (654 colunas, 266 constraints, 160 índices, 111 funções, 74 triggers, 190 policies, 68 tabelas com RLS/privilégios) |
| Teste funcional | Cadastro cria escritório + perfil owner + categorias; `create_project_complete` cria projeto + coluna "Geral"; recusa `p_office_id` de outro escritório (42501); guarda por papel bloqueia apagar "Geral"; RLS isola escritórios; `anon` sem identidade. **Equipe do projeto (D10), 12 cenários:** `team`/`member` só criam tarefa avulsa (responsável = a própria pessoa) ou em projeto onde foram colocados na equipe por owner/admin/manager; dentro da equipe editam tarefa de outra pessoa e apagam só a própria sem horas; fora dela veem mas não editam; tirados da equipe perdem a escrita; o gatilho de atividade grava o autor |
| O comparador detecta defeitos? | Sim: diferenças injetadas à mão (5 de 5) foram acusadas |
| SQL **cru** pelo `Migrate` do Delphi **antigo** | **Aborta** (`current transaction is aborted`): a função `create_project_complete` é descartada em silêncio e o `REVOKE` seguinte falha. Com só essa função protegida, aplicava com 6 diferenças, uma delas grave (acima) |
| SQL **cru** pelo `Migrate` **corrigido** (D8) | **IDÊNTICO** |
| SQL **protegido** (oficial) pelo `Migrate` antigo ou corrigido | **IDÊNTICO** |
| 25 padrões de risco, `Migrate` antigo → corrigido (ida e volta contra `psql`) | **9 de 25** → **25 de 25** idênticos |
| Bateria do teste técnico (spike) em 17.11 | Tudo OK, inclusive 600 requisições em paralelo e sessão Redis após reiniciar |

**Rodada de 31/10/2026, depois de enxugar `tramo_v2`:** o gerador reproduziu `001` e `002` **byte a byte** iguais às migrations existentes; o Postgres descartável subiu, aplicou as duas por `psql` e mediu o catálogo. O passo 5 (comparação com o export) **reprovou só por colunas geradas e de identidade**: o export de 27/10 não traz os campos `is_generated`, `generation_expression`, `is_identity` e `identity_generation` que as consultas atuais medem (654 colunas "diferem" nesses 4 campos). **Refaça o export** (`../supabase-export`, `parte3_schema.sql`) antes de usar o script como prova. Separadamente, a imagem `tramo-api-api` aplicou as 2 migrations num banco descartável pelo `Migrate` do Delphi (`Migrations aplicadas agora: 2`, 69 tabelas).

### Validação com o front em uso e com o script do Pedro (2026-10-27)

O front em uso era o do repositório `tramo` (branch `tramo_v1`, commit `9f95151` de 2026-10-20). Conferido contra o banco vivo com `tools/front/run-all.cjs` (ferramenta que **não veio para `tramo_v2`**: o front novo não usa mais o Supabase; está em `C:\GitdigitallTI\tramo\backend\db\tools\front`):

| Conferência | Resultado |
|---|---|
| Tabelas e RPCs que o código chamava existem no banco | 52 tabelas + 1 só por junção = 53 de 68; 12 RPCs; nenhuma ausente |
| Colunas citadas (filtros, `select`, chaves de `insert`/`update`) | 2.311 referências, **0 inexistentes** (a cópia antiga `Arkkio.dev` tinha 6: o verificador acusa o que é errado) |
| Junções do PostgREST (`select` com embed) | 96 em 24 pares de tabelas; todas com FK, 0 ambíguas, dicas `!fk` corretas |
| Escopo de dados | 724 chamadas `.from` em 52 services, 46 `select` com junção, 114 `update`, 72 `insert`, 60 `delete`, 12 `upsert`, 23 `.or`, 13 `.range`, 21 contagens |
| Script SQL do Pedro (`tramo_migracao_script_273.sql`) aplicado no mesmo Postgres 17 com esta camada de compatibilidade | Carrega (68 tabelas); colunas, constraints, índices, triggers (74), policies (190) e RLS **idênticos** ao Supabase; 81 funções diferem no texto, **0 na lógica** (só comentários e espaços). Precisa de `supabase_vault` (removida no teste), `service_role` e um `storage` mínimo |
| Permissões (ACL) deste baseline × script do Pedro | 897 de 899 permissões idênticas; ver "Limites" |

## Limites e pendências

- **A prova de equivalência só vale para o que o export traz** (achado de 2026-10-29, na fatia 2.5 da API). O export de colunas não trazia `is_generated` / `generation_expression` / `is_identity`, então o baseline criou `office_learned_questions.pergunta_norm` como coluna comum, quando no Supabase ela é `GENERATED ALWAYS AS (lower(btrim(pergunta))) STORED`; a constraint UNIQUE que a usa nunca acusava conflito (NULL) e a pergunta aprendida repetida entrava duplicada. O comparador não viu porque os dois lados saem da mesma consulta. Conferido no script do Pedro (gerado do catálogo vivo com `attgenerated` e `attidentity`): é a **única** coluna gerada do `public` e **não há** coluna de identidade. Consertado: `001_baseline.sql` regenerado (a coluna agora nasce gerada), migration `006_generated_columns` da API para os volumes que já existiam, `parte3_schema.sql` e `a06_columns.sql` passam a exportar a geração e a identidade, e `generate-baseline.cjs` as usa (com export antigo, usa a lista `KNOWN_GENERATED`). **Ao refazer o export antes do corte**, o `compare-with-export.cjs` passa a conferir a geração também. Outras propriedades de coluna que as consultas do export não listam (por exemplo intercalação e opções de armazenamento) e comentários não foram conferidas. O teste que travava este caso na API (`verify.cjs`, seção 34) ficou só em `C:\GitdigitallTI\tramo\backend\tramo-api\tests`.
- **Privilégios de tabela são uma aproximação** derivada das flags de `rls_status` (leitura/escrita por papel e por tabela): `GRANT ALL` a `anon`/`authenticated` e `REVOKE` onde a origem não concedia. Privilégios por coluna e `ALTER DEFAULT PRIVILEGES` não foram capturados. **Medido contra o script do Pedro (que traz as permissões reais):** o baseline concede a mais `DELETE`/`TRUNCATE` a `authenticated` em `project_recolhimentos` e `UPDATE`/`REFERENCES`/`TRIGGER`/`TRUNCATE` em `project_team_members` (sem efeito prático: não há policy desses comandos, e o RLS nega por padrão), e dá `MAINTAIN` (novo no Postgres 17) a `anon`/`authenticated` em todas as tabelas, o que provavelmente **reproduz** a origem (as permissões padrão do Supabase vivo incluem `m`), mas só um export exato confirma. **Antes do corte:** export de ACL exato (`relacl`/`proacl`/`attacl`) e suporte no gerador. Isso também é necessário porque o Pedro vai aplicar `REVOKE SELECT (colunas)` em `profiles` (PRF-COL). Endurecimento da Fase 5: revogar `TRUNCATE`, `REFERENCES`, `TRIGGER` e `MAINTAIN` de `anon`/`authenticated` (o RLS não vale para eles).
- **O banco continua mudando.** O Pedro ainda vai aplicar R276-9b (somente leitura no banco), as travas das funções pagas, PRF-CLI e PRF-COL. Este baseline é uma foto de 2026-10-27: refazer o export e regenerar antes do corte (o `verify-baseline.ps1` prova a identidade).
- **Usuário de conexão da API**: no compose de desenvolvimento é o superusuário. Em produção deve ser um papel próprio (dono dos objetos, membro de `authenticated`/`anon` com `NOINHERIT`), para que uma API comprometida não consiga apagar o banco. Fase 5.
- `auth.users` não tem as tabelas auxiliares do GoTrue (sessões, identidades, MFA): a sessão é da API (Redis).
- Policies de `storage.objects` (24) e o schema `storage` não são reproduzidos.
- Os 2 triggers que já estão desabilitados no Supabase continuam desabilitados.
- Não há dados: a carga é a [migrate-data](../migrate-data/README.md) (Fase 4). `office_id` nulo **não** é normalizado: a RLS de checklist passa pela tarefa e as policies de modelo de sistema dependem de `office_id IS NULL`.
