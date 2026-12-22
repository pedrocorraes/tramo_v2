# app

> O front do Tramo (sistema de gestão para escritórios de arquitetura e design de interiores): **React 18 + TypeScript + Vite + Tailwind**. Fala **só com a API do Tramo** (`../api`); não há mais Supabase no código.

## Como rodar

Pré-requisitos: Node 20+ e a API de pé (`../api/tramo-api`, ver o README dela).

```powershell
cd C:\GitdigitallTI\tramo_v2\app
npm ci                       # só na primeira vez (ou se mudou o package-lock.json)
npm run dev                  # http://localhost:5173
npm run build                # produção: saída em dist/ (regenerável, não é versionada)
npm run preview              # serve o dist/ em http://localhost:4173
npx tsc --noEmit -p tsconfig.app.json     # tipos
npm run lint
```

> **Atenção:** `tsc -p .` **não confere nada** (o `tsconfig.json` da raiz tem `files: []` e só referencia os outros). Use sempre `-p tsconfig.app.json`.

Para entrar: use um usuário do escritório (cadastro em `/register`; o e-mail de confirmação chega no Mailpit, `http://127.0.0.1:8026`, em desenvolvimento).

## Configuração

`.env.local` (ignorado pelo git) só precisa de:

| Variável | Para quê | Padrão |
|---|---|---|
| `VITE_API_URL` | endereço da API, sem barra no fim | `http://127.0.0.1:9100` |

A API já libera o CORS para `http://localhost:5173` e `http://127.0.0.1:5173`; outra origem precisa entrar em `CORS_ORIGINS` no `.env` da API. Não existem mais `VITE_BACKEND`, `VITE_SUPABASE_URL` nem `VITE_SUPABASE_ANON_KEY`.

## Estrutura

```
index.html, vite.config.ts, tailwind.config.js, postcss.config.js, tsconfig*.json, eslint.config.js
public/assets/        marca e imagens estáticas
src/
├── main.tsx, App.tsx     entrada, rotas (React Router v7) e guardas por papel
├── pages/                componentes inteligentes: cada página busca os próprios dados (via services)
├── components/           componentes burros: só recebem props, sem acesso próprio à API
├── services/             TODO o acesso à API; devolve { success, data, error } (ver "Como funciona")
├── contexts/             AuthContext, ThemeContext, PlanContext, FinanceContext, CrmFunnelContext...
├── hooks/                hooks próprios (usePermission, useLiveRefresh, ...)
├── lib/                  apiClient.ts, serviceResult.ts, currentUser.ts, backend.ts, brandTheme.ts
├── config/               rbac-rules.ts, planos
├── types/, utils/        interfaces compartilhadas e utilitários puros
└── index.css
CLAUDE.md             regras de código e decisões de produto, para a arquitetura com a API (reescrito em 31/10/2026)
docs/ajuda/           os artigos da Central de Ajuda (lidos pelo Vite em src/services/helpContent.ts)
```

## Como funciona

- **Uma porta só para o servidor:** `src/lib/apiClient.ts` (`api.get/post/patch/put/del/upload`). Ele entende o envelope da API (`{ success, data }` ou `{ success: false, error, code }`), guarda o **access token em memória** e o **refresh token (rotativo) no `localStorage`**, e faz **uma renovação única** quando vários pedidos tomam 401 ao mesmo tempo (também entre abas).
- **Services:** as páginas e os componentes nunca chamam a API direto; chamam `src/services/*`, que traduzem a resposta para o formato que a tela já usava (`{ success, data, error }`, exceção, ou `{ data, error }` nos métodos `*Raw`; pontes em `src/lib/serviceResult.ts`). Mensagens de recusa vêm do `code` da API.
- **Quem está logado:** `AuthContext` (login, cadastro, sair, esqueci a senha, reenviar confirmação, papel relido ao voltar o foco) e `src/lib/currentUser.ts` (fotografia síncrona) / `src/services/sessionService.ts` (escritório, papel, foto).
- **Fluxos de conta:** cadastro exige **confirmar o e-mail** (`/confirm-email?token=`); recuperar senha por `/reset-password?token=`; convite de convidado (`/invite/:token`: cadastrar, confirmar o e-mail, entrar, aceitar); trocar a senha pede a **senha atual**. Senha mínima: 8.
- **Permissões:** `usePermission`, `<Protect>` e `config/rbac-rules.ts` decidem o que a tela mostra; **quem autoriza de verdade é o banco e a API**, que recusam com 403 e mensagem clara.
- **Regras de código** (mais em `CLAUDE.md`): imports com extensão (`.tsx`/`.ts`); nunca definir componente dentro de componente; nada de acesso à API fora de `services/`; sempre checar `isLoading` do `useAuth` antes de buscar dados; interfaces em `snake_case` como as colunas.

## Contratos

- **API:** rotas, permissões e erros em [../api/tramo-api/docs/](../api/tramo-api/docs/) (`ROTAS.md`, `PERMISSOES.md`, `DECISOES.md`).
- **Formato das respostas dos services:** o mesmo que as telas já esperavam.

## Verificação

```powershell
npx tsc --noEmit -p tsconfig.app.json     # 0 erros
npm run build                             # termina sem erro e sem o chunk do Supabase
npm run dev                               # responde 200 em http://localhost:5173
```

Depois, entre e percorra as telas (o roteiro que falta está em [../docs/PENDENCIAS.md](../docs/PENDENCIAS.md)). **Histórico:** em 31/10/2026 rodaram 80 testes de contrato contra a API real e um teste no Chrome (27 rotas e as interações, sem nenhuma chamada fora da API); todos passaram. **Eles não vieram para `tramo_v2`** (a pasta foi enxugada para o que roda); continuam em `C:\GitdigitallTI\tramo-api` (`src/tests`, `tools/smoke`) enquanto ela existir.

## Limites e pendências

- **Conferência lado a lado** com o Tramo atual (mesmos dados, mesmas listas e mensagens): ver [../docs/PENDENCIAS.md](../docs/PENDENCIAS.md).
- O `CLAUDE.md` foi reescrito para a API em 31/10/2026; a versão anterior (com o fluxo do Supabase) continua em `C:\GitdigitallTI\tramo\CLAUDE.md`. Os comentários do código ainda citam "Item NNN" e "Q-xxx" do changelog do Pedro, que não veio para cá.
- Alguns parâmetros de service que a API ignora (`officeId`, `userId`...) ganharam o prefixo `_`: os chamadores ainda os passam. Podem sair numa limpeza futura.
- Não há suíte de testes nesta pasta; a regressão depende da cópia antiga ou de reescrevê-la.
