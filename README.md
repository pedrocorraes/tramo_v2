# tramo_v2

> O Tramo sem Supabase: a **API** (Delphi + Postgres, em `api\`), o **app** (o front React que a consome, em `app\`) e o **painel** (o front da equipe do Tramo, em `painel\`). Só o que é necessário para rodar, compilar e migrar os dados do Supabase.

## Como rodar

Pré-requisitos: Docker Desktop e Node 20+.

```powershell
# 1. A API, o banco, o Redis, o e-mail e o Mailpit
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
copy .env.example .env             # só na primeira vez; preencha as senhas e chaves (valores fortes), inclusive DB_APP_PASSWORD
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
# Banco NOVO (volume zerado)? Carregue o catálogo de planos, uma vez (ver o README da tramo-api).

# 2. O front
cd C:\GitdigitallTI\tramo_v2\app
npm ci                             # só na primeira vez
npm run dev                        # http://localhost:5173
```

| O quê | Endereço |
|---|---|
| App (front) | `http://localhost:5173` |
| Painel administrativo (front da `tramo-admin`) | `http://localhost:5174` (como subir: [painel/README.md](painel/README.md#rodar)) |
| API | `http://127.0.0.1:9100` (saúde: `/api/health`) |
| Caixa de e-mail de desenvolvimento (Mailpit) | `http://127.0.0.1:8026` (nenhum e-mail sai de verdade) |
| Painel de auditoria (erros, lentidão, busca pelo "código do erro") | `http://127.0.0.1:9200/auditoria/` (usuários em `AUDIT_USERS`; ver [api/tramo-audit/README.md](api/tramo-audit/README.md)) |

## Configuração

- **API:** `api\tramo-api\.env` (segredos; copiado de `.env.example`; **nunca commitar**) e `api\tramo-api\config\default.ini`.
- **App:** `app\.env.local` só com `VITE_API_URL` (padrão `http://127.0.0.1:9100`).
- Detalhes, variável por variável, em [api/tramo-api/README.md](api/tramo-api/README.md#configuração) e [app/README.md](app/README.md#configuração).

## Estrutura

```
tramo_v2\
├── api\                       o backend inteiro
│   ├── tramo-api\             a API em Delphi (fonte .pas, compose, Dockerfile, migrations, binário Linux, docs\, seed\)
│   ├── tramo-audit\           o painel de auditoria em Delphi: lê o log JSON da API e mostra erros e lentidão (/auditoria/)
│   ├── sendmail\              serviço de e-mail em Node.js (chamado pela API)
│   ├── db\                    schema do Postgres (init\, migrations\) e as ferramentas que o geram e provam
│   ├── supabase-export\       scripts somente leitura que extraem o schema e o censo do Supabase
│   └── migrate-data\          a migração dos dados e dos arquivos do Supabase (extract, load, verify) e o ensaio dela
├── app\                       o front (React + TypeScript + Vite + Tailwind), sem Supabase
├── painel\                    o front do painel administrativo (a `tramo-admin`): planos e pacotes; só tema escuro
└── docs\validacao\            paridade com o tramo original, segurança e checklist de verificação (31/10/2026)
```

## Como funciona

```
navegador ── app (Vite) ──HTTP──► tramo-api (Delphi) ──► Postgres 17 · Redis · sendmail ──► SMTP
                                         └──► disco (arquivos, URL assinada)
```

A API aplica as migrations como superusuário e atende como o papel `tramo_app` (sem superusuário). Cada requisição roda no banco **como o usuário** (`SET LOCAL ROLE authenticated` + a identidade do token), então as policies do Postgres valem como segunda barreira atrás das regras da API. O front fala só com a API, por um cliente único (`app/src/lib/apiClient.ts`).

## Contratos

- Rotas, permissões e regras da API: [api/tramo-api/docs/](api/tramo-api/docs/).
- Baterias automáticas da API e como montá-las: [api/baterias/README.md](api/baterias/README.md).
- Deploy na VPS (homologação e produção): [deploy/README.md](deploy/README.md).
- Como o schema é gerado e provado: [api/db/README.md](api/db/README.md).

## Verificação

```powershell
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps      # api, postgres, redis, sendmail e mailpit "healthy"
curl http://127.0.0.1:9100/api/health                                    # 200
cd ..\..\app; npx tsc --noEmit -p tsconfig.app.json                      # 0 erros
```

Depois, entre em `http://localhost:5173`. Os testes (1836 verificações da API, 80 do front e o teste no navegador) rodaram em 31/10/2026, todos passando, e **não vieram para cá**: ficaram em `C:\GitdigitallTI\tramo\backend\tramo-api\tests` e `C:\GitdigitallTI\tramo-api` (ver o README de cada parte).

## Pendências

Tudo o que falta, num lugar só: [docs/PENDENCIAS.md](docs/PENDENCIAS.md). Os documentos de validação, de release e de sincronização com o v1 saíram em 28/11/2026; a cópia está em `C:\GitdigitallTI\_arquivo\tramo_v2_docs_2026-11-28.zip`.

## Limites e pendências

- **Sem versionamento:** esta pasta não é um repositório git (decisão de 31/10/2026: sem commit por enquanto).
- **Não apague `C:\GitdigitallTI\tramo\backend` antes da Fase 4:** lá estão o `supabase-export\out` com os dados reais exportados, os testes e a documentação do banco que foram deixados de fora daqui.
- **Falta:** ver [docs/PENDENCIAS.md](docs/PENDENCIAS.md) (testes, decisões com o Pedro, segurança, VPS e a Fase 4).
