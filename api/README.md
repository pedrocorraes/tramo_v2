# api

> Todo o backend do Tramo: a **API em Delphi** (`tramo-api`), o **serviço de e-mail** (`sendmail`), o **schema do Postgres** (`db`) e as **ferramentas de migração dos dados do Supabase** (`supabase-export`). Postgres + Redis + API + e-mail rodam em Docker; só a API publica porta (em `127.0.0.1`). O front que a consome é `../app`.

## Como rodar

Tudo sobe pelo compose da `tramo-api`:

```powershell
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
copy .env.example .env             # preencha as senhas e chaves (valores fortes); detalhes no README da tramo-api
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

Depois, o front: `cd ..\..\app; npm run dev` e abrir `http://localhost:5173`. O passo a passo, as portas e o que fazer em **banco novo** (carregar o catálogo de planos) estão em [tramo-api/README.md](tramo-api/README.md#como-rodar).

## Configuração

- **Segredos:** `tramo-api/.env` (copiado de `.env.example`, ignorado pelo git). **Nunca commite.** Uma cópia de **pasta** leva o `.env` junto: cuidado ao copiar `tramo_v2`.
- **Framework Delphi:** só para recompilar. Fica em `C:\GitdigitallTI\Framework` (o `.dproj` o acha por `..\..\..\Framework`; outro local: `set FRAMEWORK=D:\caminho`).
- **`.dockerignore` e `.gitattributes`** desta pasta definem o contexto de build da imagem da API (a pasta `api` inteira, menos o que não é necessário).

## Estrutura

| Pasta | O que é | Estado |
|---|---|---|
| [tramo-api/](tramo-api/README.md) | **A API do Tramo** em Delphi (Postgres 17 + Redis + API em Docker). Cada requisição roda como o usuário (`SET LOCAL ROLE authenticated` + claim), então as policies do banco valem. Fonte `.pas`, compose, Dockerfile, migrations próprias, binário Linux compilado e `docs/` | Fase 2 **completa** (fatias 2.1 a 2.8) e o front já a consome |
| [sendmail/](sendmail/README.md) | Serviço de **envio de e-mail** em Node.js + nodemailer: recebe chave de acesso, string de conexão SMTP, HTML e destinatário. A API Delphi o chama por HTTP (os componentes de e-mail do Delphi davam lentidão e spam no Hotmail) | Pronto |
| [db/](db/README.md) | **Fase 1.** O schema do Supabase gerado do catálogo real (`init/` e `migrations/`, que a imagem da API copia) e as ferramentas que o geram e o provam idêntico | Catálogo **idêntico** ao Supabase; sem dados ainda |
| [supabase-export/](supabase-export/README.md) | Scripts **somente leitura** que extraem do Supabase o schema real, a auditoria de segurança e o censo de dados | Executado no Supabase real (export de 27/10/2026, fora desta pasta); refazer antes do corte |
| [migrate-data/](migrate-data/README.md) | **Fase 4.** Leva os **dados** do Supabase (usuários com a senha, tabelas, arquivos do Storage) para o Postgres e o disco da API numa carga única, e prova por checksum que nada mudou | Ensaiado numa simulação (16 de 16 provas); **ainda não rodado no Supabase real** (precisa das suas credenciais) |

## Como funciona

```
front (../app, Vite)  ──HTTP──►  tramo-api (Delphi, 127.0.0.1:9100)  ──►  Postgres 17  (volume tramo_api_pgdata)
                                      │                                     Redis       (sessões; volume)
                                      ├──────────────────────────────────►  sendmail    (Node.js, rede interna) ──► SMTP (dev: Mailpit)
                                      └──► disco  (volume tramo_api_files: arquivos, URL assinada HMAC)
```

O Postgres e o Redis não publicam porta nenhuma em produção; só a API os alcança, pela rede interna do compose. Um nginx no host faz o proxy e o TLS (Fase 5). A API aplica o schema ao subir: o baseline de `db/migrations` e as migrations próprias de `tramo-api/migrations`.

## Contratos

- Rotas, permissões e regras da API: [tramo-api/docs/](tramo-api/docs/) (`ROTAS.md`, `PERMISSOES.md`, `DECISOES.md`, `ACHADOS-DELPHI.md`).
- Serviço de e-mail: [sendmail/README.md](sendmail/README.md) ("Contratos").
- Como o schema é gerado e provado: [db/README.md](db/README.md).

## Verificação

```powershell
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps      # api, postgres, redis, sendmail e mailpit "healthy"
curl http://127.0.0.1:9100/api/health                                    # 200; 503 se o banco não responde
```

A bateria de 1836 verificações da API, os 80 testes do front e o teste no navegador rodaram em 31/10/2026, todos passando; **não vieram para `tramo_v2`** (a pasta foi enxugada para o que roda). Continuam em `C:\GitdigitallTI\tramo\backend\tramo-api\tests` e `C:\GitdigitallTI\tramo-api` enquanto essas pastas existirem.

## Limites e pendências

- **Sem versionamento.** `tramo_v2` não é um repositório git (decisão do Ralph, 31/10/2026: sem commit por enquanto); se um dia for versionada, que seja em repositório próprio, com `.env` e `out/` já cobertos pelos `.gitignore`.
- Esta pasta é **do Ralph** e não faz parte do front do Pedro nem do repasse ao Yann (o repasse é a cópia integral da `main` do repositório `tramo`).
- **Fase 4 (dados e arquivos):** a ferramenta está pronta e ensaiada ([migrate-data/](migrate-data/README.md)); falta rodá-la no Supabase real, na janela de congelamento, depois de refazer o export do schema. **Fase 5 (VPS, TLS, SMTP real, backup)** ainda não foi feita.
- As anomalias críticas do Supabase (A1 a A4 da auditoria) já estão corrigidas no banco vivo; as demais decisões abertas (permissões que só a API fecha) estão em [tramo-api/docs/PERMISSOES.md](tramo-api/docs/PERMISSOES.md).
- O que ficou **fora** de `tramo_v2` ao enxugar (documentação do banco `db/docs`, testes, `spike-api`, scripts de VPS, o Docker do spike) continua em `C:\GitdigitallTI\tramo\backend` e **não deve ser apagado antes da Fase 4**: lá também está o `supabase-export/out` com dados reais.
