# v1-sync

> Gera e prova a migration que traz para o v2 o banco do tramo_v1 (o `tramo_migracao_script_273.sql` do Pedro), sem Docker: os dois bancos são montados no PGlite (Postgres 17 em WASM) e comparados pelo catálogo. Foi assim que nasceu a `011_v1_versao_2026_11_14` (15/11/2026, Blocos 1 a 35 e 38 a 53).

| Item | Situação |
|---|---|
| `011_v1_versao_2026_11_14.sql` / `.down.sql` | gerados por esta ferramenta; prova de ida e de volta com **zero** diferença de catálogo |
| `seed/v1-system-content.sql` | gerado por `make_seed.mjs` (Blocos 43, 52 e 53) |
| Aplicação pelo `Migrate` (FireDAC) | **não provada aqui**: o lint passa, mas falta o `verify-baseline.ps1 -ViaDelphi` com o Docker |

## Como rodar

Pré-requisitos: Node 20+ e o repositório do v1 ao lado (`C:\GitdigitallTI\tramo_v1`, ou `TRAMO_V1`).

```powershell
cd C:\GitdigitallTI\tramo_v2\api\db\tools\v1-sync
npm install
node build.mjs both                    # db_v2 (bootstrap + 001..010) e db_v1 (bootstrap + script 273)
$K = '--keep-fn','handle_new_user,seed_default_categories'
node diff.mjs db_v2 db_v1 ..\..\..\tramo-api\migrations\011_v1_versao_2026_11_14.sql @K --report up.txt `
  --header header_011.sql --inject columns=backfill_011.sql
node diff.mjs db_v1 db_v2 ..\..\..\tramo-api\migrations\011_v1_versao_2026_11_14.down.sql @K --header header_011_down.sql
node ..\lint-migrations.cjs ..\..\..\tramo-api\migrations

# a prova: aplicar e comparar de novo (as duas devem imprimir tudo = 0)
node prove.mjs db_ida ..\..\..\tramo-api\migrations\011_v1_versao_2026_11_14.sql
node diff.mjs db_ida db_v1 nada.sql @K
node prove.mjs db_volta ..\..\..\tramo-api\migrations\011_v1_versao_2026_11_14.sql ..\..\..\tramo-api\migrations\011_v1_versao_2026_11_14.down.sql
node diff.mjs db_volta db_v2 nada.sql

# o teste funcional (precisa do catálogo de planos)
node runsql.mjs db_ida ..\..\..\tramo-api\seed\plan-catalog.sql
node runsql.mjs db_ida ..\smoke-test.sql
```

### A 014 (13/12/2026: Blocos 37 e 54 a 62)

```powershell
$env:BASE_MAX = 13
node build.mjs both
$M = '..\..\..\tramo-api\migrations'
node diff.mjs db_v2 db_v1 $M\014_v1_versao_2026_12_13.sql @K --report up_014.txt --header header_014.sql `
  --inject columns=backfill_014_raiz.sql --inject comments=backfill_014_socios.sql
node filter_014.mjs $M\014_v1_versao_2026_12_13.sql          # tira o Bloco 36 e as 3 tabelas da 012
node diff.mjs db_v1 db_v2 $M\014_v1_versao_2026_12_13.down.sql @K --header header_014_down.sql
node filter_014.mjs $M\014_v1_versao_2026_12_13.down.sql
node prove.mjs db_ida $M\014_v1_versao_2026_12_13.sql
node diff.mjs db_ida db_v1 nada.sql @K       # sobram SO as 3 tabelas e as 4 permissoes do Bloco 36 (tiradas de proposito)
node prove.mjs db_volta $M\014_v1_versao_2026_12_13.sql $M\014_v1_versao_2026_12_13.down.sql
node diff.mjs db_volta db_v2 nada.sql        # tudo = 0
node prove.mjs db_bf prova_014_pre.sql $M\014_v1_versao_2026_12_13.sql prova_014_pos.sql   # os dados da 014
node runsql.mjs db_ida ..\..\..\tramo-api\seed\plan-catalog.sql
node runsql.mjs db_ida smoke_014.sql         # as regras dos Blocos 54 a 61, como a API chama
```

Quando o Pedro aplicar um bloco novo depois do 62, o script 273 dele muda. Rode de novo com `BASE_MAX=14`, que inclui a 014 na base, e grave o resultado como `015_…`. A comparação só olha o `public` e o gatilho de `auth.users`, então não propõe nada sobre o schema `app` da 013.

**Atenção:** a comparação sempre vai propor duas coisas que ficam de fora:
- recriar as três tabelas que a `012_drop_sobras_supabase` apagou (`_seed_traco_vivo`, `backup_templates_json`, `extracao_matriz`);
- os `REVOKE SELECT` de `profiles` e `clients`, que são o Bloco 36 e ficam na API.

O `filter_014.mjs` tira as duas da migration gerada e serve também para a 015.

## Configuração

| Variável | Para quê | Padrão |
|---|---|---|
| `TRAMO_V1` | onde está o repositório do v1 | `C:/GitdigitallTI/tramo_v1` |
| `BASE_MAX` | última migration do v2 que entra na base | `10` |

| Opção de `diff.mjs` | Para quê |
|---|---|
| `--keep-fn a,b` | funções que ficam como estão no banco de origem (hoje: `handle_new_user` da 009 e `seed_default_categories` da 010) |
| `--header arquivo` | texto no topo (o cabeçalho e as conferências que param a migration) |
| `--inject secao=arquivo` | texto colado depois de uma seção (os preenchimentos de dados entram depois de `columns`, antes dos gatilhos) |
| `--report arquivo` | a lista do que mudou, objeto por objeto |

## Estrutura

```
build.mjs            monta db_v2 e db_v1 no PGlite, com substitutos das extensões e do Supabase (só para a prova)
diff.mjs             compara os catálogos e escreve o SQL de FROM para TO, na ordem certa e protegido do FireDAC
prove.mjs            monta o v2 e aplica os arquivos dados, para comparar de novo
runsql.mjs           roda um .sql estilo psql (um statement por vez; --tx numa transação só, como o Migrate)
make_seed.mjs        gera seed/v1-system-content.sql das caixas do Pedro
header_011*.sql      cabeçalhos da 011 e da 011.down
backfill_011.sql     os dados da 011 (Blocos 23, 40 e 43)
```

## Como funciona

As caixas BLOCO do Pedro não servem como migration: conferem impressões md5 do Supabase, param com `PARE` e trazem `BEGIN`/`COMMIT` próprios. Em vez de copiá-las, a ferramenta compara o **estado final** (script 273) com o v2 e escreve só a diferença:

- **O que compara** (schema `public`, e o gatilho de `auth.users`): tabelas, colunas (tipo, padrão, NOT NULL, gerada), chaves e checks, índices, funções (o corpo com os espaços normalizados, o retorno e quem executa), gatilhos (e se estão desligados), RLS, policies e as permissões de `anon`/`authenticated`.
- **O que não compara:** comentários de objetos que já existiam, `TRUNCATE`/`REFERENCES`/`TRIGGER` (a 007 os tirou), `service_role` e `tramo_app` (a 007 cuida dos padrões), as policies de `storage.objects` (no v2 quem decide sobre os arquivos é a API).
- **Ordem:** saem policies, gatilhos, FKs, chaves, índices, tabelas, colunas e funções; entram tabelas, colunas, (dados), funções, chaves, índices, FKs, gatilhos, RLS, policies, permissões e comentários.
- **FireDAC:** o statement com `{ }` dentro de `$…$`, `!` antes de `~`/letra ou `&` antes de letra vai como SQL dinâmico, com os caracteres recompostos por `chr()` (a mesma `guard()` do `generate-baseline.cjs`).
- **Substitutos da prova:** `moddatetime` e `uuid_generate_v4` (o PGlite não tem `pgcrypto` nem `moddatetime`), `storage.buckets`/`objects`/`foldername` e `_schema_migrations`. Não entram nas migrations.
- O script 273 é lido com as quebras de linha normalizadas para LF (o checkout no Windows o deixa em CRLF; os corpos das funções em produção são LF).
