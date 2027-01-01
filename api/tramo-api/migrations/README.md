# Migrations próprias da API

> As alterações de schema que existem **só no servidor novo** (003 em diante); o baseline 001/002 vem do catálogo real do Supabase e mora em `../../db/migrations/`.

## Como rodar

Não há comando: **a API aplica as migrations ao subir** (`Migrate` do Framework, em ordem), as do baseline mais as desta pasta, reunidas na mesma pasta `/app/migrations` pela imagem (`docker/Dockerfile`). Para acrescentar uma:

1. Crie `00N_nome.sql` e `00N_nome.down.sql` (para desfazer) aqui, com o número seguinte.
2. Rode `node ../../db/tools/lint-migrations.cjs <pasta>`: o FireDAC **altera ou descarta SQL em silêncio** com `!~`, `&nome` ou `{ }` dentro de função ([../docs/ACHADOS-DELPHI.md](../docs/ACHADOS-DELPHI.md), achado 10).
3. Confira aplicando num banco descartável (`../../db/tools/verify-baseline.ps1 -ViaDelphi`) e suba a API.

## Configuração

`[database.migrations] directory` em `../config/default.ini` (`./migrations` dentro da imagem). Não há variável de ambiente própria.

## Estrutura

| # | O que faz | Postgres novo | Supabase |
|---|---|---|---|
| `003_api_hardening` | fecha a tabela de controle do `Migrate` (`_schema_migrations`), que nascia aberta a `anon`/`authenticated` | APLICADA | não se aplica (a tabela é nossa) |
| `004_auth_one_time_tokens` | tokens de uso único (confirmar e-mail, recuperar senha): só o hash SHA-256, validade, uso único | APLICADA | não se aplica (o GoTrue faz isso lá) |
| `005_ui_permissions` | passa para o banco o que a tela já exigia em `projects` e `clients` (abaixo) | APLICADA | **PENDENTE — decisão do Pedro** |
| `006_generated_columns` | `office_learned_questions.pergunta_norm` volta a ser coluna **gerada** (`lower(btrim(pergunta))`), como no Supabase | APLICADA | não se aplica (lá já é gerada); só o baseline estava errado |
| `007_app_role` | papel `tramo_app` (sem superusuário) para a API atender as requisições; tira `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN` de `anon` e `authenticated` (SEGURANCA.md S1/S2) | APLICADA (31/10) | não se aplica (no Supabase quem conecta é o PostgREST) |
| `008_team_invite_tokens` | link do convite de equipe (`auth.invite_tokens`): só o hash SHA-256, validade, uso único, ligado ao perfil pendente (`ON UPDATE CASCADE` acompanha a adoção, `ON DELETE CASCADE` some com o convite excluído) | APLICADA (02/11) | não se aplica (no Supabase o convite não manda link) |
| `009_adopt_pending_only` | o gatilho `handle_new_user` adota **só** o convite pendente (perfil sem conta), não mais o perfil mais antigo com o e-mail: quem foi arquivado num escritório e aceita convite de outro ganha conta nova sem herdar o perfil arquivado | APLICADA (02/11) | **PENDENTE — decisão do Pedro** (lá a regra de arquivado ainda bloqueia o convite, então não há o caso) |
| `010_seed_categories_on_office` | o escritório nasce com as categorias padrão (`seed_default_categories`, interna, chamada pelo `handle_new_user`) e preenche os escritórios atuais; `POST .../seed-defaults` continua e responde `seeded=false` | APLICADA (05/11) | **PENDENTE — decisão do Pedro** |
| `011_v1_versao_2026_11_14` | o banco do v1 na versão de 14/11/2026: os Blocos 1 a 35 e 38 a 53 do Pedro (12 tabelas novas, 58 funções novas e 30 alteradas, as guardas, as policies e as FKs sem cascata). **Gerada** pela comparação de catálogo ([../../db/tools/v1-sync](../../db/tools/v1-sync/README.md)), não copiada das caixas. Tira as policies e o gatilho de `projects` da 005 (vale o Bloco 8). Para com a lista se houver dado que impede as regras novas | APLICADA (16/11; antes provada no PGlite, 15/11) | já aplicada pelo Pedro (é o banco dele) |
| `012_drop_sobras_supabase` | apaga `_seed_traco_vivo`, `backup_templates_json` e `extracao_matriz`: sobras do Supabase sem uso, que o Pedro já tinha tirado da migração dos dados (27–28/10). Estavam vazias, mas abertas para `anon` e `authenticated`, com RLS e sem policy (achado K3b do `security-sweep/seguranca.cjs`). Se alguma tiver linha, a migration **para** sem apagar | APLICADA (21/11) | não se aplica (lá elas seguem; a carga dos dados já as ignora) |
| `013_app_role_sem_bypassrls` | tira o `BYPASSRLS` do `tramo_app` (SEGURANCA.md S1, J.1 do checklist 05): sem trocar de papel, a API não lê nem grava nada do `public`. As leituras sem identidade (a conta em toda requisição, o cadastro, o convite de equipe e o do portal) passam por 7 funções `SECURITY DEFINER` no schema novo `app`, fechado: só o `tramo_app` tem `USAGE` e `EXECUTE`. Precisa do código da API de 25/11 (a `.down` exige o código anterior) | APLICADA (25/11) | não se aplica (no Supabase quem conecta é o PostgREST) |
| `014_v1_versao_2026_12_13` | o banco do v1 na versão final de 13/12/2026, com os Blocos **37** e **54 a 62** do Pedro: propostas só da gestão, o Sócio separado do papel, o próprio ponto, o aporte do sócio, a continuação do briefing, a linha da DRE com vigência, os convites pendentes, "Este artigo foi útil?" e o Sócio reativado. São 3 tabelas novas, 4 colunas, 30 funções novas ou trocadas e 12 gatilhos. **Gerada** pela comparação de catálogo ([../../db/tools/v1-sync](../../db/tools/v1-sync/README.md)) e passada pelo `filter_014.mjs`, que deixa de fora o Bloco 36 (fica na API) e as 3 tabelas que a 012 apagou. Nos dados, marca a raiz "Aportes dos sócios" e acerta a linha da DRE dos sócios; para com a lista se uma raiz antiga tiver subcategoria ou aporte com projeto. Precisa do código da API de 13/12/2026 | PROVADA no PGlite (13/12): ida, volta e `smoke_014.sql` | já aplicada pelo Pedro (é o banco dele) |
| `015_licenca_plataforma` | a cobrança (Etapa 4): o Tramo aplica a licença que vem da `tramo-admin`. Planos com **qualquer nome** (saem as listas `basic\|pro\|premium` e `plan_limits` aceita `storage_gb`); `office_licenses` ganha `managed_by` (`manual` = as permanentes e as de teste, intocadas pela cobrança; `platform`), `plan_name`, `plan_version`, `resources` (a foto das funções e dos limites comprados) e `cancels_at`, e `users_total` aceita nulo; `license_events` (já existia) ganha `result`; `app.apply_license_event` é a única porta de escrita (valida, serializa por escritório, descarta repetido e antigo, ignora a manual); `plan_resolve` usa os `resources` da licença e devolve também `plan_name`, `plan_version`, `managed_by`, `billing_cycle` e `cancels_at`. Fica para depois o evento `catalog.published`. A `.down` recusa se houver licença da plataforma, plano com nome novo, `storage_gb` no catálogo ou licença sem limite de usuários | APLICADA no desenvolvimento (16/12): provada num banco descartável (61 verificações de SQL, ida, volta e ida de novo, schema idêntico ao de antes) e pela `baterias/tramo-licenca.cjs` | não se aplica (a cobrança só existe no servidor novo) |
| `016_catalogo_plataforma` | o catálogo de planos vindo da `tramo-admin` (evento `catalog.published`, Etapa 4): tabela `plan_catalog` (nome, ordem, à venda, versão, preços; nasce com basic, pro e premium, sem preço); `app.apply_catalog_event` (única porta de escrita: valida o evento inteiro, troca os planos que vêm nele em `plan_catalog`, `plan_features` e `plan_limits`, descarta repetido e antigo, ignora limite de chave desconhecida e só muda o plano do teste se ele veio no evento; tudo ou nada); `app.list_plan_catalog` (para `GET /plans`); `app.license_big` (auxiliar). O registro vai em `license_events` (sem escritório). A `.down` apaga a tabela, as funções e esses registros, **mas não desfaz o que os eventos já gravaram em `plan_features` e `plan_limits`** (recarregue `seed/plan-catalog.sql` ou reenvie o catálogo) | APLICADA no desenvolvimento (16/12): provada num banco descartável (54 verificações de SQL, ida, volta e ida de novo, schema idêntico ao de antes) e pela `baterias/tramo-licenca.cjs` | não se aplica (a cobrança só existe no servidor novo) |
| `017_textos_das_funcoes` | `app.list_plan_catalog` (`GET /plans`) devolve também `features`: o nome e o "o que é" de cada função, como estão no painel. Vêm no evento `catalog.published` (`catalog.features`), já guardado em `license_events`; só a leitura muda, sem tabela nova. Sem evento com os textos, vem vazio e o app usa os dele (`app/src/config/plans.ts`) | PROVADA num banco descartável, Postgres 17 (29/12): ida, volta e ida de novo | não se aplica (a cobrança só existe no servidor novo) |
| `018_documento_na_assinatura` | `app.set_office_document(pessoa, escritório, documento)`: grava o CNPJ ou CPF informado ao assinar, só para o Titular e mesmo com o teste vencido. Sem tabela nova | PROVADA num banco descartável, Postgres 17 (29/12): ida, volta e ida de novo, e pela `tramo-licenca.cjs` (148/148) | não se aplica |
| `019_metricas_de_uso` | uso por escritório e dia, telas abertas, visitantes do cadastro, tamanho dos arquivos e o limite de armazenamento; `app.metrics_export` para a `tramo-admin` (`docs/METRICAS.md`) | PROVADA pela `metricas.cjs`, Postgres 17 | não se aplica |
| `020_nome_do_escritorio` | o nome do escritório, opcional, no cadastro | PROVADA num banco descartável, Postgres 17 | não se aplica |
| `021_rotas_e_registros` | `app.usage_routes` (requisições por escritório, dia e rota, sem código de registro, 90 dias) e `app.record_counts` (quantidade por tipo de registro); `app.record_usage` e `app.metrics_export` passam a levar os dois | PROVADA num banco descartável, Postgres 17 (01/01/2027): ida, volta e ida de novo, e pela `metricas.cjs` (228/228) | não se aplica |

Cada uma tem o seu `.down.sql`.

## Como funciona

### 005 — Permissões por papel em `projects` e `clients`

> Este é o texto que estava no `tramo_db_changelog.md` da cópia antiga (Arkkio.dev, como "ITEM 11"). O `tramo_db_changelog.md` real é do Pedro e tem a numeração dele (vai no item 282); se ele aplicar a 005 no Supabase, é ele quem abre o item. Detalhes e riscos em [../docs/PERMISSOES.md](../docs/PERMISSOES.md).

| Campo | Detalhe |
|---|---|
| **Status** | `APLICADO` no Postgres do servidor novo (Docker, 2026-10-28) · `PENDENTE` no Supabase (decisão do Pedro) |
| **Arquivo** | `005_ui_permissions.sql` (desfaz: `005_ui_permissions.down.sql`) |
| **Tabelas** | `projects`, `clients` (policies) e gatilho `a_guard_projects_update` |
| **Tipo de alteração** | Remoção de policies frouxas + 3 policies novas + gatilho de guarda |

**Problema.** `projects` aceitava escrita de qualquer pessoa do escritório (policies `FOR ALL` só por escritório); a tela já era manager+. `clients` deixava o `team` escrever; a rota `/clients` é manager+. Só `create_project_complete` conferia o papel, e só na criação.

**Regra nova.** INSERT/DELETE em `projects`: owner, admin, manager. UPDATE: owner, admin, manager mudam tudo; os demais papéis só `current_column_id` (Kanban pessoal). `clients`: escrita só owner, admin, manager (a policy `Office Manage Clients` saiu). Leitura não muda. Funções `SECURITY DEFINER` seguem passando.

**Impacto no front.** Nenhum: tudo que a tela faz em `projects` com papel abaixo de manager é gravar `current_column_id`.

### 006 — Coluna gerada

O baseline criou `office_learned_questions.pergunta_norm` como coluna comum; no Supabase ela é **gerada**. A UNIQUE nunca acusava conflito (NULL) e a pergunta aprendida repetida entrava duplicada. A 006 é para volumes já criados; o `001_baseline.sql` novo já nasce certo. Detalhes em [../docs/DECISOES.md](../docs/DECISOES.md) ("Decisões de segurança", colunas geradas).

## Contratos

- Numeração contínua (`00N_nome.sql`), sempre com `.down.sql`.
- O `Migrate` registra só o **nome** do arquivo (sem checksum): regenerar um baseline que já foi aplicado é seguro para volumes existentes, mas só vale para volumes novos.
- Texto SQL passa pelo lint acima: nada de `!~`, `&nome` ou `{ }` dentro de função.

## Verificação

`docker compose ... logs api` mostra `Migrations aplicadas agora: N` e `Banco conectado e migrations em dia.` Para provar um conjunto de migrations contra o catálogo do Supabase: `../../db/tools/verify-baseline.ps1 [-ViaDelphi]` (precisa do export; ver [../../db/README.md](../../db/README.md)).

## Limites e pendências

- **005 no Supabase:** só se o Pedro decidir. Ela é idempotente e usa só objetos que já existem lá (`has_role`, `get_my_office_id`, `auth.uid`). Conferir antes numa cópia; para desfazer, `005_ui_permissions.down.sql`. Riscos a olhar: (a) qualquer outro caminho do front que grave em `projects` com papel abaixo de manager (levantei todos: só o Kanban pessoal); (b) a ordem alfabética dos gatilhos (a guarda precisa disparar antes de `on_project_insert_sync`; o nome `a_guard_…` garante).
- A 006 e o export: ao refazer o export do Supabase antes do corte, o comparador passa a conferir também colunas geradas e de identidade (o export de 27/10 não traz esses campos).
