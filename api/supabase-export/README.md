# supabase-export

> Scripts **somente leitura** que extraem do Supabase o que falta para migrar: o **schema real**, a **auditoria de segurança** e o **censo de dados**. O repositório do front reproduzia só ~25–30% do schema vivo, então toda a migração parte daqui. É a primeira etapa da importação dos dados do Supabase (Fase 4) e do re-export que precede o corte.

## Como rodar

Pré-requisito: Docker Desktop **aberto e rodando**. Nada é instalado no Windows: `psql` e `pg_dump` rodam em container (`postgres:17-alpine`).

1. No painel do Supabase: **Project Settings → Database → Connection string → Session pooler** (IPv4, porta **5432**). Anote o host (`aws-0-<região>.pooler.supabase.com`) e o usuário (`postgres.<project-ref>`). Não use a porta 6543 (transaction pooler): `pg_dump` não funciona nela.
2. Nesta pasta:

```powershell
cd C:\GitdigitallTI\tramo_v2\api\supabase-export
.\export.ps1 -DbHost aws-0-sa-east-1.pooler.supabase.com -User postgres.abcdefghijklmnop
```

Ele pede a senha do banco (a mesma de *Database password* do projeto) e leva alguns segundos. Se o seu projeto tem conexão direta por IPv6, `-DbHost db.<ref>.supabase.co -User postgres` também serve. A saída fica em `out\` (pasta que **não existe em `tramo_v2` até você rodar**; o export antigo está em `C:\GitdigitallTI\tramo\backend\supabase-export\out`).

### Alternativa sem PowerShell nem Docker: SQL Editor do painel

Para quem prefere (ou não consegue) usar o `export.ps1`. Cada script de [sql-editor/](sql-editor/) devolve **uma única célula** (`export_json`) com um JSON. Para cada um: painel do Supabase → **SQL Editor** → *New query* → colar o arquivo inteiro → **Run**. Salve o resultado em `out\` com o nome `parte1_censo`, `parte2_auditoria` e `parte3_schema`: pelo botão de baixar CSV do resultado, ou clicando na célula e copiando o conteúdo para um arquivo `.json`.

- São apenas `SELECT`; nada é escrito. O SQL Editor roda como `postgres`, que ignora a RLS, então as contagens saem corretas.
- Foram testados contra um banco simulado em SQL puro, como o editor executa. **Não foram testados na interface do Supabase em si**, então os nomes exatos dos botões de exportar podem variar.
- Não geram os `schema_*.sql` do `pg_dump` (DDL textual), mas as três partes cobrem tudo que é preciso para validar o schema contra o banco real.

## Configuração

| Parâmetro de `export.ps1` | Para quê | Padrão |
|---|---|---|
| `-DbHost` | host do Postgres do Supabase (session pooler) | — |
| `-User` | usuário (`postgres.<project-ref>` no pooler) | — |
| `-Port` | `5432` (pooler de sessão ou conexão direta); **não** `6543` | `5432` |
| `-IncludeData` | também gera `out-data\data.dump` (dados de `public`, `auth` e `storage`) | desligado |
| `-NoSsl` | desliga SSL; só para um banco local de teste (o Supabase exige SSL) | desligado |

A senha é lida do prompt (ou de `PGPASSWORD`) e vive só no processo: **não vai para a linha de comando nem para disco**.

## Estrutura

```
export.ps1        orquestra tudo (Docker + psql/pg_dump em container)
scripts/          dump_schema.sh, dump_data.sh, run_queries.sh (rodam dentro do container)
sql/              as consultas do export por linha de comando: a01..a10 (auditoria), c01..c07 (censo), d01..d02 (integridade)
sql-editor/       as mesmas medidas em 5 scripts para colar no SQL Editor do painel (parte1 a parte5)
out/              a saída (ignorada pelo git; não envie nem commite o conteúdo)
```

## Como funciona

**Garantias:**

- **Nada é escrito no Supabase.** As consultas rodam com `default_transaction_read_only = on` (testado: `CREATE TABLE` é recusado) e `pg_dump` só lê.
- **Nenhum dado de cliente nos CSVs.** Só contagens, estrutura e metadados. Os e-mails de `auth.users` nunca são selecionados: só agregados e o formato do hash (`$2a$ cost=10`).
- **`-IncludeData` é a exceção:** o dump contém **dados reais de clientes e hashes de senha**. Só será preciso na migração de dados, para ensaiar a carga. Também é ignorado pelo git.

Se algum item falhar (por exemplo, permissão no schema `auth`), o resto continua; o erro fica em `<nome>.err`. Falha pontual não invalida o restante.

## Contratos

### O que sai em `out\`

| Arquivo | Pergunta que responde |
|---|---|
| `schema_public.sql`, `schema_auth.sql`, `schema_storage.sql` | O schema real (estrutura e GRANTs, sem dados) |
| `c01_server_info` | Qual a versão do Postgres (define a do Docker), extensões, encoding, tamanho |
| `c02_row_counts` | Quantas linhas há em cada tabela |
| `c03_office_id_by_table` | Quantos escritórios existem e o volume por escritório; linhas com `office_id` vazio (legado) |
| `c04_profiles_roles` | Perfis por escritório/role; convites pendentes (perfil sem usuário no Auth) |
| `c05_auth_users` | Usuários ativos, e o **formato do hash de senha** (decide se as senhas migram) |
| `c06_storage`, `c07_storage_url_columns` | Buckets, volume de arquivos e quantas linhas guardam URL do Supabase |
| `a01_rls_status` | Tabelas sem RLS e legíveis pela *anon key* |
| `a02_policies` | Todas as policies, com alerta de `USING(true)`, `INSERT` sem `WITH CHECK`, etc. |
| `a03_functions` | `create_project_complete` e demais funções: `SECURITY DEFINER`, `search_path`, quem executa |
| `a04_triggers` | O trigger de cadastro em `auth.users` (que cria escritório/perfil) |
| `a05_constraints` | PKs/FKs/CHECKs com os nomes reais (`fk_lancamentos_*`) e quais apontam para `auth.users` |
| `a06_columns`, `a07_indexes`, `a08_views` | Colunas (**com geração e identidade**), índices e views reais |
| `a09_roles_publications`, `a10_default_privileges` | Roles, realtime e privilégios padrão |
| `d01_orphans_tenant_mismatch` | Registros órfãos e filhos em escritório diferente do pai |
| `d02_task_status_values` | Valores reais de `status`/`task_status` das tarefas |
| `_run_info.txt` | Resumo da execução |

### Os scripts do SQL Editor (`sql-editor/`)

São três obrigatórios (`parte1` a `parte3`) e dois opcionais:

| Script | Conteúdo |
|---|---|
| `parte1_censo.sql` | Versão do Postgres, contagens por tabela e por escritório, perfis/roles, usuários (só agregados e o formato do hash), storage, órfãos |
| `parte2_auditoria.sql` | RLS, policies, funções (com definição), triggers, roles |
| `parte3_schema.sql` | Colunas (com `is_generated`, `generation_expression`, `is_identity`), constraints, índices, views, policies do storage |
| `parte4_uso_das_tabelas.sql` | **Opcional.** Quanto cada tabela foi lida e escrita (contadores do próprio Postgres), data do último registro, crescimento mensal das 3 tabelas grandes e proporção de notificações lidas. Serve para descobrir se existe outro app usando as tabelas que o front não usa. Só contagens e datas; nenhum dado pessoal |
| `parte5_dados_sem_dono.sql` | **Opcional, traz DADOS.** As linhas das 15 tabelas que têm dados e nenhuma função do banco grava (planos, licenças, configurações, fornecedores, preferências…), numa única célula `export_json`. Depois de salvar o resultado em `out\parte5_dados_sem_dono.json`, `node ..\db\tools\split-dados-sem-dono.cjs` gera **um CSV por tabela** em `out\sem-dono\` (separador `;`, abre no Excel; `--virgula` troca o separador). Contém dados reais (hoje só `suppliers` tem contato: CNPJ, telefone, e-mail de fornecedores); nenhuma senha ou token. A pasta `out\` não é versionada |

O arquivo `out\supabase_export.txt` (os três blocos `export_json` juntos) é a **entrada** de `../db/tools/generate-baseline.cjs`, `compare-with-export.cjs` e `verify-baseline.ps1`.

## Verificação

- Confira `out\_run_info.txt` (resumo) e a ausência de arquivos `*.err`.
- `out\c01_server_info` deve dizer a versão do Postgres do Supabase (hoje 17.4: define o Postgres do Docker).
- **Antes do corte, refaça o export com as consultas atuais** (`parte3_schema.sql` e `a06_columns.sql` já trazem geração e identidade): o export de 27/10/2026 não traz, e é por isso que `../db/tools/verify-baseline.ps1` reprova na comparação (ver [../db/README.md](../db/README.md)).
- A suíte que testava estes scripts contra um banco simulado (`test\mock_supabase.sql` e `run-local-test.ps1`) **não veio para `tramo_v2`**; continua em `C:\GitdigitallTI\tramo\backend\supabase-export\test` enquanto essa pasta existir.

## Limites e pendências

- Os `schema_*.sql` do `pg_dump` só saem pelo `export.ps1`; o caminho do SQL Editor não os gera.
- Os nomes dos botões de exportar do painel do Supabase podem variar (não testado na interface real).
- O dump de **dados** e a **carga** no Postgres novo são da ferramenta [../migrate-data](../migrate-data/README.md) (Fase 4); o `-IncludeData` daqui não é mais necessário. O export antigo (27/10/2026) e a parte5 já rodada estão em `C:\GitdigitallTI\tramo\backend\supabase-export\out`, **fora de `tramo_v2`** de propósito (contêm dados reais).
