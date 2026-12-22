# Tramo — Contexto do Projeto para Claude Code (app)

> **Produto:** Tramo — SaaS de gestão para escritórios de arquitetura e interiores. **Nome anterior (não usar):** Arkkio.
> **Esta pasta:** `C:\GitdigitallTI\tramo_v2\app` — o front **sem Supabase**: fala só com a API do Tramo (`..\api\tramo-api`, Delphi + Postgres). Visão geral do conjunto: [`../README.md`](../README.md); este app: [`README.md`](README.md); o que falta: [`../docs/PENDENCIAS.md`](../docs/PENDENCIAS.md).
> **Origem:** o front nasceu do repositório do Pedro (`C:\GitdigitallTI\tramo`, branch `tramo_v1`, ainda com Supabase e em produção no escritório). Os comentários do código citam "Item NNN" e "Q-xxx": são etiquetas do changelog e das decisões do Pedro (`tramo_db_changelog.md`, `tramo_investigacao_planos.md`, no repositório dele); o número é só histórico.
> **Atualizado em:** 31/10/2026 (reescrito para a arquitetura nova). O `CLAUDE.md` anterior, com as seções do ambiente Supabase, está em `C:\GitdigitallTI\tramo\CLAUDE.md`.

---

## 1. O que é o Tramo

Sistema de gestão desenvolvido para escritórios de arquitetura e design de interiores. Centraliza projetos, equipes, clientes, tarefas, cronogramas e financeiro numa única plataforma (substitui Trello, Asana e planilhas).

- **Público-alvo:** escritórios de pequeno e médio porte.
- **Perfis:** Owner (sócio), Admin, Manager, Team (coordenador), Member (colaborador/estagiário), Client/Builder (convidados do portal; ver §9).
- **Planos:** Basic, Pro e Premium (funções por plano no catálogo do Tramo; §7).
- **Status:** em testes reais no escritório antes do lançamento comercial.

---

## 2. Arquitetura e stack

```
navegador ── app (Vite, React) ──HTTP──► tramo-api (Delphi) ──► Postgres 17 · Redis · sendmail ──► SMTP
                                                  └──► disco (arquivos, URL assinada HMAC)
```

Cada requisição roda no banco **como o usuário** (`SET LOCAL ROLE authenticated` + a identidade do token): as policies do Postgres valem como segunda barreira atrás das regras da API. **O front nunca fala com o banco.** O escritório e a pessoa vêm do token, não do corpo (§5).

| Item | Detalhe |
|---|---|
| Frontend | React 18 + TypeScript 5 + Vite 5 |
| Estilização | Tailwind CSS 3 (tokens `primary`/`secondary`/`accent` em variáveis CSS `--color-*` gravadas em runtime pelo `ThemeContext`; sem tokens semânticos ainda — FA-4) |
| Roteamento | React Router v7 — `BrowserRouter`, `Routes`, `Route`, `useNavigate`, páginas em `lazy()` |
| Servidor | API do Tramo (`../api/tramo-api`): e-mail/senha, JWT de acesso (15 min) + refresh rotativo (7 dias), e-mail confirmado no cadastro |
| Cliente da API | `src/lib/apiClient.ts` (fetch; access token em memória; refresh no `localStorage`; renovação única, também entre abas) |
| Drag & Drop | @hello-pangea/dnd |
| Calendário | react-big-calendar |
| Gantt | gantt-task-react (3 cópias independentes: `ProjectGantt.tsx`, `GlobalGantt.tsx` e o Gantt embutido em `ProjectDetailsView.tsx`) |
| Gráficos | recharts 3 |
| Datas | date-fns (locale pt-BR) |
| Ícones | lucide-react |
| Rich Text | react-quill |
| PDF / Excel | jspdf / xlsx |
| Crop de imagem | react-easy-crop |

**Dev server:** `npm run dev` → http://localhost:5173 · **Variável de ambiente:** `.env.local` só com `VITE_API_URL` (padrão `http://127.0.0.1:9100`).
**Build:** `npm run build` é só `vite build` — **não roda o `tsc`**. Tipos: `npx tsc --noEmit -p tsconfig.app.json` (§4, regra 9).

### Rotas e guardas
`App.tsx` (~600 linhas): lazy loading de todas as páginas e três shells (login/público, `/guest` do portal e o interno com `Layout`). Guarda de papel por rota com `<Protect minRole … fallback={<Navigate to="/dashboard" replace />}>`:
- **admin** (owner + admin): as 6 rotas do Financeiro e `/settings` (a aba Assinatura é só do owner).
- **manager+**: `/clients` (+ `/new`, `/:id`), `/projects/tasks`, `/briefings`, `/team`, `/escritorio`, `/pipeline`, `/timeline`, `/construction-templates/:id`, `/metricas`, `/projects/templates`.
- **`/projects` (Meus Projetos):** `ProjectTeamRoute` — manager+ vê todos; team e member só entram se estão na equipe de algum projeto e veem só esses, sem propostas abertas.
- **`/briefings/new` e `/briefings/:id/edit`:** `BriefingEditRoute` — o member volta para a leitura.
- `/projects/:id`, `/board` e `/gantt` ficam abertos: a página decide (proposta aberta só manager+, regra única em `utils/proposalAccess.ts`).
- O guarda de rota é **tela**: quem autoriza de verdade é o banco e a API (§9).

---

## 3. Estrutura de pastas

```
src/
├── pages/          # Componentes inteligentes: buscam os próprios dados (via services) e guardam estado local
├── components/     # Componentes burros: só recebem props, sem acesso próprio à API (organizados por domínio)
│   ├── briefing/kit/   # Kit do briefing v2: BriefingFieldProvider + campos ligados por path (Check, CheckQty, Choice, Measure, Notes…), FieldCard, SectorTabs, InnerTabs, CardColumns, CatalogFields, OptionChip, SectionErrorBoundary, CustomItems; blocos repetidos em kit/composites.tsx
│   └── briefing/view/  # Leitura e impressão: CatalogView, FachadaGeralViewCards (escritos à mão), ViewHelpers
├── services/       # TODO o acesso à API (NUNCA chamar a API direto no componente ou na página)
├── contexts/       # AuthContext, PlanContext, ThemeContext, FinanceContext, CrmFunnelContext, RoleLabelsContext
├── hooks/          # Custom hooks (usePermission, useLiveRefresh, useProjectAccess...)
├── types/          # Interfaces TypeScript compartilhadas
├── config/         # rbac-rules.ts (papéis) e plans.ts (catálogo de planos: funções e limites — ÚNICO lugar das chaves de função)
├── utils/          # Utilitários puros (formatters, removeMask, etc.)
│   ├── briefingCatalog.ts       # CATALOG: fonte ÚNICA dos campos dos cards de Serviço, Social e Privativo. Formulário (kit/CatalogFields), leitura e impressão (view/CatalogView) percorrem a mesma lista — campo novo entra aqui, nunca direto no card nem na view
│   ├── briefingLabels.ts        # Dicionário único de rótulos do briefing (FIELD_LABELS/labelFor) e catálogo de Instalações
│   ├── briefingCompat.ts        # Leitura compatível de dados antigos do briefing e resumo dos cards
│   ├── briefingTemplateData.ts  # Monta os dados de um briefing NOVO a partir do modelo — usado pelo BriefingForm e pelo zíper do "Fechar Contrato"
│   └── projectMembers.ts        # Integrantes do projeto (projects.team_members) para a capa da impressão
└── lib/
    ├── apiClient.ts     # Cliente HTTP da API (envelope, sessão, renovação única, upload)
    ├── serviceResult.ts # Pontes entre a resposta da API e os formatos dos services (toServiceResult, unwrap, asPostgrest)
    ├── currentUser.ts   # Quem está logado, lido de forma síncrona (escrito pelo AuthContext)
    ├── backend.ts       # API_URL e a regra de senha (mínimo 8)
    └── brandTheme.ts    # Aplica a cor do escritório nas variáveis --color-*
public/assets/brand/  # tramo-logo.svg, tramo-logo-blue-background.svg, tramo-icon.svg (components/ui/TramoLogo.tsx)
docs/ajuda/           # Central de Ajuda: artigos .md lidos pelo Vite (src/services/helpContent.ts)
```

> Manter a organização por domínio ao adicionar componentes. `src/rbac.ts` é só um barrel de `components/auth/Protect` + `config/rbac-rules`.

> **Briefing v2:** `/briefings/:id` (leitura) e `/briefings/:id/edit` (edição) levam o setor na URL (`?section=geral|servico|social|privativo|fachada|identidadeEstetica|questionario`); autosave de 2 s. Impressão em `/print/briefing?briefingId=…` (`BriefingPrintView`, fora do `ThemeProvider`; cor do escritório via `applyOfficeBrandColor`; **a aba nova lê a sessão guardada — token na URL não é aceito**), com todo o CSS do documento em `index.css`, bloco `.print-wrapper`. As páginas são folhas A4 montadas pelo sistema (`.bp-sheet`, `utils/printPagination.ts`; `utils/printEmulation.ts` aplica as regras de impressão na tela). Não usar caixas de margem do `@page` nem cabeçalho/rodapé `position: fixed` para numerar.

---

## 4. Regras obrigatórias de código

### 🔴 Nunca violar

1. **NUNCA commitar, dar push nem rodar `git init` sem pedido explícito do Ralph.** Esta pasta está sem versionamento por decisão de 31/10/2026; tudo fica como alteração local. Em mudança grande ou irreversível, confirmar antes.
2. **Sempre incluir extensão nos imports** — `.tsx` para componentes, `.ts` para services/utils. Sem isso o build quebra.
   ```tsx
   // ✅ Correto
   import MyComponent from './MyComponent.tsx';
   // ❌ Quebra o build
   import MyComponent from './MyComponent';
   ```
3. **Nunca definir componentes dentro de componentes** — causa re-mount loops e perda de estado.
4. **Nunca chamar a API dentro de página ou componente** (`api.get`, `fetch`) — sempre pela camada `src/services/`. Exceções que existem hoje e não devem se multiplicar: o fluxo de autenticação, que mexe na própria sessão (`AuthContext`, `InviteLanding`, `ResetPassword`, `ConfirmEmail`, via `api`/`apiAuth`), e o `fetch` ao ViaCEP (serviço público externo) em `ClientForm.tsx`.
5. **Sempre verificar `isLoading` do `useAuth` antes de buscar dados** — com a sessão ainda pendente a API responde 401 e o `apiClient` ainda estaria renovando o token.
6. **Mandar só campos permitidos na escrita.** A API recusa corpo com campo desconhecido (`400 VAL-FIELD`), inclusive campos de junção (`client`, `categoria`), `updated_at`, `office_id`, `user_id`, `completed_at`. Montar o corpo com a lista de campos do service.
7. **Multi-tenant vem do token, nunca do corpo.** O front não envia `office_id`/`user_id` para a API escrever; quando precisa saber o escritório, lê de `sessionService`/`currentUser`.
8. **Interfaces em snake_case** para espelhar as colunas do banco (ex.: `office_id`, `client_id`, `nome_project`).
9. **`tsc` como critério de aceite: zero erros.** Rode `npx tsc --noEmit -p tsconfig.app.json` depois de qualquer alteração: **se aparecer um erro, o diff não está pronto**. ⚠️ `tsc -p .` **não confere nada** (o `tsconfig.json` da raiz tem `files: []`): um `user` sem definição já passou por isso. O `vite build` também não verifica tipos.

### 🟡 Padrões arquiteturais

- **Self-Sufficient Pages:** cada página em `pages/` busca seus próprios dados via `useEffect` + services.
- **`useCallback` em funções de loading** usadas como dependência de `useEffect`.
- **Padrão de loading:**
  ```tsx
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await someService.getData(id);
      if (result.data) setData(result.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadData(); }, [loadData]);
  ```
- **Padrão de retorno dos services:** `{ success: true, data }` ou `{ success: false, error }` (alguns lançam exceção; os métodos `*Raw` devolvem `{ data, error }` no formato antigo do PostgREST). As pontes estão em `src/lib/serviceResult.ts` (`toServiceResult`, `unwrap`, `asPostgrest`). **Cada service escreve o mapa de campos dele, explícito**: não há conversor genérico camelCase/snake_case (colunas JSONB como `briefings.data` têm chaves camelCase que não podem mudar).
- **Chamar a API só dentro de um service:**
  ```typescript
  const res = await api.get<Project[]>('/api/v1/projects', { include_lost: true });
  if (!res.success) return { success: false, error: res.error };   // res.code é estável; res.data existe até nas falhas
  return { success: true, data: res.data };
  ```
- **Ids em lista na URL** (`project_ids=a,b`): a API aceita até 200; fatiar no cliente com `api.getChunked`.
- **Mensagem para a pessoa** vem do `code` da API (cada recusa tem código e texto pronto); o service troca por texto próprio só quando a tela já tinha um.

### 🟢 Convenções

- **Logging com emojis:** ✅ Sucesso, ❌ Erro, 🚀 Início de operação, ⚠️ Warning/Fallback, 📝 Metadata.
- **Naming:** componentes PascalCase (`ProjectBoard.tsx`); hooks camelCase com prefixo `use` (`usePermission`); services camelCase + sufixo `Service` (`projectService.ts`); contexts PascalCase + sufixo `Context` (`AuthContext.tsx`); variáveis/funções camelCase.
- **Parâmetro que a API ignora** mas os chamadores ainda passam: prefixo `_` (`_officeId`), em vez de mudar a assinatura de todos.

---

## 5. Contrato com a API (o que o front não faz mais)

Rotas, permissões e regras: `../api/tramo-api/docs/` (`ROTAS.md`, `PERMISSOES.md`, `DECISOES.md`). O que mais pega quem vem do front antigo:

- **O servidor carimba** `completed_at`, quem fez, o escritório e `updated_at`; nada disso vai no corpo. `PATCH /tasks` aplica a regra de status do front no servidor.
- **Escritas em lote são tudo ou nada** (reordenar, editar série "futuros/todos", apagar fases): o front não pode contar com sucesso parcial.
- **"Hoje" e "este mês" são do fuso do escritório** (`America/Sao_Paulo`), não do navegador.
- **`team` e `member` já chegam filtrados** (só projetos da equipe, nunca proposta aberta): não filtrar de novo.
- **Cronômetro:** `startTimer` é uma chamada só (pausa os outros e liga o dia no servidor); os avisos e o "Desfazer" ficam no front, guiados por `stopped[]` e `day.action`. O servidor **não** muda o status da tarefa.
- **Séries de tarefas** (recorrência): criar, apagar "esta e as futuras" e desagendar são uma transação no servidor; a geração e a passagem da série são do servidor e do gatilho do banco.
- **Programações financeiras:** criar a programação já gera os lançamentos; "abrir o mês" gera os do mês, sem duplicar mesmo com duas telas abertas.
- **`duplicateTemplate`** já copia as perguntas aprendidas; **`removeMember`** só apaga convite pendente (conta se arquiva).
- **Arquivos:** corpo bruto + `Content-Type` + `?name=` (sem multipart); a URL de leitura é assinada (1 h) e vem da API (`storageUrls.ts`); limites e tipos iguais aos dos antigos buckets.
- **Convites:** a conta é criada com o **mesmo e-mail** do convite, **confirma o e-mail**, entra e só então aceita; cada recusa tem `code` e mensagem (`INVITE-*`, `GUEST-*`).
- **Senha:** mínimo 8; trocar a senha pede a **senha atual** e devolve uma sessão nova (as outras caem).

---

## 6. Banco de dados e mudanças de schema

O schema do Postgres é o baseline gerado do catálogo do Supabase (`../api/db/migrations`, `001` e `002`, **não se editam à mão**) mais as migrations da API (`../api/tramo-api/migrations`, `003` em diante). **A API aplica as migrations ao subir.**

- **Mudança de schema:** nova migration `00N_nome.sql` **com** `00N_nome.down.sql`, em `../api/tramo-api/migrations`; rodar o lint `node ../api/db/tools/lint-migrations.cjs <pasta>` (o FireDAC **altera ou descarta SQL em silêncio** com `!~`, `&nome` ou `{ }` dentro de função) e subir a API. Detalhes em `../api/tramo-api/migrations/README.md` e `../api/tramo-api/docs/ACHADOS-DELPHI.md`.
- **Gerar o SQL sempre com ANTES (consulta de conferência), DEPOIS e REVERTER.** Claude Code não aplica SQL à mão em banco que não seja o de desenvolvimento.
- **Não alterar policies de RLS existentes** sem necessidade explícita; novas tabelas seguem o padrão multi-tenant (RLS por `office_id` ou por subquery em `projects.office_id`).
- **Banco novo (volume zerado):** carregar `../api/tramo-api/seed/plan-catalog.sql` (catálogo de planos); sem ele o cadastro falha.
- **O banco do escritório em produção ainda é o Supabase do Pedro**, que continua mudando; este front só o encontrará depois da Fase 4 (migração dos dados).

---

## 7. Licenças e planos

- A **plataforma do Ralph** vende e cobra. O Tramo **não guarda dado de cobrança**: guarda uma **cópia da licença** de cada escritório (`office_licenses`), separada de `offices`. A função que recebe o aviso da plataforma (webhook, R276-5) **ainda não existe**; contrato v1 no repositório do Pedro (`tramo_contrato_licencas.md`).
- A plataforma manda **só o código do plano (`basic|pro|premium`), o status e os limites já somados**. O **catálogo de funções por plano fica no Tramo** (`plan_features` e `plan_limits`, iguais ao `src/config/plans.ts`: mudou um, muda o outro). **Teste, carência e vencimento são regras do Tramo.**
- O front lê o plano por **`GET /me/plan`** (função `get_office_plan` do banco); no portal, `GET /me/plan?office_id=` (o plano do escritório do projeto). `planService` é o único que conhece a fonte; limite nunca é constante em página; gate só por `<Protect feature>`, `RouteGuard` ou `usePlan().has()`.
- **Carência e vencimento:** 7 dias de carência após falha de pagamento; depois **modo somente leitura** — vê e exporta tudo, não cria nem edita, nada é apagado.
- **Escritório novo sem licença:** teste grátis de 30 dias, Premium com 10 usuários, contado de `offices.created_at`; depois, somente leitura até assinar. Dias e plano do teste e a carência ficam em `plan_settings`. Os dois escritórios do Pedro têm **licença permanente** (Premium, 50 usuários).
- **Limites de convidados:** Basic 0, Pro 2 clientes, Premium 2 clientes + 1 construtor por projeto. **Usuários:** Basic 2, Pro 5, Premium 10 (pacotes Pro +3 e Premium +5); no limite só bloqueia convidar e reativar — ninguém é desligado.
- O desenho antigo (`plans` com `max_active_projects`) está **descartado**: projetos e clientes ilimitados.
- A aba **Assinatura** em `Settings.tsx` (só owner; `/settings?tab=subscription`) mostra o plano, a situação e o uso de usuários; o aviso da licença (`components/plans/LicenseNotice.tsx`) aparece acima das telas internas.

---

## 8. Problemas conhecidos e regras de negócio

### Status de tarefas
O sistema usa dois campos paralelos: `status` e `task_status`. Sempre normalizar os dois juntos (o servidor devolve `status` já normalizado).
**Status válidos:** `standby`, `todo`, `in_progress`, `review`, `stuck`, `blocked`, `done`. `blocked` e `stuck` são sinônimos de "Travado" — tratar igualmente em todos os filtros.
`updateTask({ completed: false })` **sozinho** não tira o status de `done` (igual ao front antigo): mande o status junto.

### Ciclo e status do projeto
- **Ciclo:** Proposta → Em Andamento → Acompanhamento → arquivado. **Status de projeto só `Proposta`, `Em Andamento` e `Em Obra`** (a tela mostra "Acompanhamento"; o valor gravado é `'Em Obra'`). **Arquivado = campo `archived`**; **perdido = campo `lost`** ("Marcar como Perdida" grava só `lost`; `lost_at` pelo gatilho). `'Concluído'`, `'Ativo'`, `'Novo Projeto'` não existem mais.
- **Nascimento:** "+ Novo Projeto" → `Em Andamento`; Proposta Rápida → `Proposta`; "Fechar Contrato" → `Em Andamento` (gatilho). **Proposta aberta = `project_proposals.closed_at` nulo.**
- **Progresso:** calculado **só pelo banco** (gatilho `update_project_progress`: concluídas **fora da Geral** ÷ total fora da Geral; **NULL = nenhuma tarefa fora da Geral**, a tela mostra "—"). O front só lê `projects.progress`; nunca calcula nem grava.
- **Geral:** marcada por **`project_columns.is_general`**; nunca achar a Geral pelo título. Nasce com o projeto; a API não muda a marca nem apaga a Geral; fase de **modelo** não pode se chamar "Geral".
- **Recolher e reabrir** (owner, admin e manager; RPCs `recolher_projeto` / `reabrir_projeto`, `projectLifecycleService`): recolher conclui as tarefas abertas fora da Geral, guarda o estado anterior em `project_recolhimentos` e grava `'Em Obra'`; reabrir volta para `Em Andamento` e, com "Devolver ao status anterior", restaura as tarefas que ninguém alterou depois.
- **Fonte única de fase:** Projetos e a página do projeto usam a proposta aberta; Clientes classifica Ativo > Lead > Antigo pelos projetos não arquivados.

### Datas
O banco devolve `timestamptz` em ISO 8601. Por segurança o código ainda normaliza com `parseDateSafe` (`GlobalCalendar.tsx` e cópias) — `new Date()` é inconsistente entre navegadores com formatos fora do ISO. Tarefa "Dia Todo" = início/fim à meia-noite UTC; distinguir pelo **horário após o parse**, não pelo texto. "Hoje/este mês" é do escritório (§5).

### Encoding de caracteres
Textos com acento em alguns `.tsx` foram declarados com `String.fromCharCode()` (herança do ambiente Antigravity/Windows, que corrompe acentos no editor). Manter o padrão onde já existe; o build de produção não tem o problema.

### Atualização otimista
Drag and drop e atualização de status usam atualização otimista: o estado local muda na hora e a API sincroniza em paralelo; se falhar, o estado é revertido via `loadData()`. A recusa vem com mensagem (403/422), nunca como "0 linhas" silenciosas.

### Dados de negócio fora do banco
**Nenhum.** Só preferências de interface ficam no navegador (`localStorage`): cor do tema e marca em cache (`@tramo:primaryColor`, `@tramo:brand`, só cache de `offices`), modo de cor (`@tramo:appearance`), ordenação e colapso das telas. Funil de vendas, modelos de briefing e perguntas aprendidas estão no banco.

---

## 9. Autenticação e RBAC

### Hierarquia de roles
| Role | Descrição | Nível |
|---|---|---|
| `owner` | Sócio — acesso total + assinatura. **Um só por escritório** (trava no banco e RPC `transfer_ownership`; tela da transferência em Equipe) | 6 |
| `admin` | Gestão total — altera **tudo** do escritório (nome, CNPJ, logo, cor, categorias, margem). **Exclusivo do owner:** assinatura/cobrança, transferir propriedade, trocar o owner | 5 |
| `manager` | Gestão de equipe, tarefas, clientes e projetos (criar/arquivar/apagar é manager+) e dos **modelos do escritório** (processos, roteiros de obra, funil; modelos de sistema seguem só leitura/duplicar) | 4 |
| `team` | Coordenador — edita as informações do projeto **e o briefing**; não cria, arquiva nem apaga projetos e clientes; **Meus Projetos só com os projetos em que está na equipe**; menu Dashboard, Minhas Tarefas e Calendário; "Criar briefing" no projeto em que está na equipe | 3 |
| `member` | Colaborador — tarefas próprias (status, comentário, checklist, cronômetro); leitura do resto | 2 |
| `client` | Papel de `profiles` reservado ao cliente externo — **nenhum perfil usa hoje**; o cliente real entra pelo portal | 1 |
| *(sessão)* `guest` | Não é papel de `profiles`: é o `user.role` da **sessão do portal**, para quem só existe em `project_guests`. Cliente ou construtor é decidido **por projeto** (`access_level`) | — |

### Uso no código
```typescript
// Hook
const { can, isOwnerOf } = usePermission();
if (can('edit_briefing')) { /* mostrar botão */ }

// Componente declarativo
<Protect permission="delete_project"><button>Excluir</button></Protect>
<Protect minRole="manager"><MetricsPanel /></Protect>
```

> ⚠️ A camada `Permission` do `rbac-rules.ts` quase não é usada: as telas decidem por arrays de papéis. `usePermission()` trata papel desconhecido (ex.: `"guest"`) como `member`, com aviso no console; decisão Q-G.1: `guest` vira papel oficial (nível 0, sem permissões) — até entrar, não usar `usePermission`/`<Protect>` no portal. `types/rbac.ts` duplica `Role`/rótulos de `config/rbac-rules.ts`.
> **O que a tela esconde é conveniência.** Quem decide é o banco (RLS + guardas por papel) e a API (`TramoPermissionsU`): recusa com **403** e mensagem. Mapa de onde mora cada regra: `../api/tramo-api/docs/PERMISSOES.md`. Regra de ouro: **o código do front e as decisões valem mais que qualquer documento de permissões antigo.**

### Resolução de papel e escritório
`AuthContext` carrega a pessoa por **`GET /me`** (nome, `office_id`, `role`, avatar); sem escritório tenta **`GET /guest/me`** (convidado do portal → `user = { role: "guest", is_guest: true }`, **sem `office_id`**). O papel é relido ao focar a aba (no máx. 1 consulta a cada 30 s) e o do banco sempre prevalece; o escritório e o papel também ficam em `currentUser` (leitura síncrona) e em `sessionService`. A lista de projetos do convidado vem de `/guest/projects` (`GuestProjects.tsx`); dentro do projeto, `getMyActiveGuestProject` devolve `access_level`, escritório e marca. `App.tsx` prende qualquer `is_guest` em `/guest/*`.

```typescript
interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;        // papel de profiles, ou "guest" na sessão do portal
  office_id?: string;  // ausente para convidado
  is_guest?: boolean;
}
```

---

## 10. Banco de dados — principais tabelas

> Domínio e armadilhas; o schema completo está no baseline (`../api/db/migrations/001_baseline.sql`). Confie na API e no catálogo, não em memória: o schema diverge com frequência do que o código sugere.

| Tabela | Descrição |
|---|---|
| `profiles` | Extensão de `auth.users`: `office_id`, `role`, `full_name`, `is_active`/`archived_at` (arquivar, nunca apagar), `valor_hora`, `work_capacity` (horas por semana), `dias_trabalho`, `task_center_order` (jsonb), `phone`, `data_nascimento`. `valor_hora`, `phone` e `data_nascimento` saem para todo o escritório hoje (PRF-COL do Pedro vai restringir por coluna) |
| `projects` | `office_id`, `client_id`, `status` (só `Proposta`, `Em Andamento`, `Em Obra`), `archived`, `lost`/`lost_at`, `progress` (só o gatilho grava), `stage`, `start_date` (data oficial do projeto), `budget`, `expected_margin` (snapshot gravado uma vez na criação), `category_id` |
| `project_columns` | Colunas Kanban (de projeto, de modelo ou de setor — `sector_id`, nunca junto com projeto). `is_general` = a Geral |
| `project_tasks` | Tarefas. `completed_at`, `revision_count`, `blocked_reason`, `recurrence_id`, `deadline_date`, `estimated_hours`, `archived_at`. `project_id` nulo = avulsa ou de setor (a coluna é de setor). Avulsa com responsável não nasce em Standby (gatilho) |
| `project_team_members` | Equipe autorizada do projeto ("Add Equipe"): só team e member; incluir/remover manager+. Define quem edita tarefas, fases, cronograma, atas e Obra daquele projeto |
| `task_collaborators` | Colaboradores de uma tarefa (`user_id` → **`auth.users`**, não `profiles`); podem lançar hora manual própria. Embed de `profiles` a partir desta tabela **não funciona**: buscar os perfis à parte |
| `task_checklists` | Itens de checklist (com responsável opcional); item atribuído vira "tarefa virtual" `chk_<id>` nas telas globais |
| `task_comments`, `task_status_history`, `task_activity_log` | Comentários, histórico de status (gatilho) e log de atividade (só leitura pela API) |
| `task_recurrences` | Regra de recorrência (Diária/Semanal/Mensal); a primeira da série passa para a próxima ocorrência por gatilho |
| `task_time_logs`, `task_time_blocks`, `work_shifts` | Horas lançadas (nome real; `time_logs` não existe), agendamentos adicionais e ponto/jornada. Cronômetro esquecido infla horas: o `DayGuard` é a proteção |
| `project_templates`, `project_template_tasks`, `project_template_task_checklists` | Modelos de processo (`is_system`): cópia única ao instanciar, sem vínculo vivo. `office_template_order`/`office_hidden_templates` guardam ordem e ocultação |
| `briefings`, `briefing_templates` | JSONB `data`; `visibility` (snapshot do modelo, gravado quando o briefing nasce). O "Fechar Contrato" completa o briefing existente só no que está vazio, ou cria um do modelo. Modelos de sistema (`office_id` nulo) são só leitura; "Personalizar" cria a cópia do escritório ao salvar; `office_learned_questions` guarda as perguntas aprendidas por modelo |
| `clients`, `suppliers` | Clientes e fornecedores (`team` não escreve em clientes) |
| `transaction_categories` | Categorias financeiras hierárquicas (até 3 níveis, `parent_id`; também é o **tipo de projeto**, `projects.category_id`); `expected_margin`; `dre_group` |
| `lancamentos` | Transações financeiras; `data_pagamento` (nula; o gatilho preenche ao marcar pago), `projeto_avulso`/`cliente_avulso` (texto livre), `fornecedor_id`, `orcamento_origem_id`. `lancamento_anexos` guarda os anexos |
| `orcamentos` | Programações (única, parcelada, recorrente) que geram lançamentos; apagar a programação deixa os lançamentos soltos |
| `metas_financeiras`, `metas_categorias`, `configuracoes_financeiras` | Metas (owner/admin) e saldo inicial |
| `offices` | Escritórios (tenants): `name`, `logo_url`, `primary_color`, `margin_mode`, `default_expected_margin`. UPDATE só owner e admin. **Não** recebe colunas de assinatura (licença em `office_licenses`) |
| `office_licenses`, `plan_features`, `plan_limits`, `plan_settings` | Licença por escritório e catálogo de planos (§7) |
| `office_sectors`, `office_business_hours`, `office_member_colors`, `office_crm_funnel`, `user_preferences` | Setores do escritório, horário de expediente, cor por pessoa, funil de vendas (6 etapas padrão) e preferências por usuário |
| `project_guests` | Convites e acessos do portal: `access_level` (`client`/`builder`), `status` (`pending`/`active`/`revoked`), `invite_token`, `user_id`, `expires_at` (14 dias) |
| `project_items`, `project_references`, `project_folders`, `project_files`, `project_proposals`, `project_meetings` | Eletros, referências, arquivos, propostas e atas. Eletros/referências/arquivos: altera e apaga quem criou ou manager+ |
| `project_construction_stages`, `project_construction_notes`, `construction_templates`, `construction_template_stages` | Obra: etapas, diário (notas + fotos) e roteiros. `project_construction_notes.user_id` → **`auth.users`** (o convidado não tem perfil): o autor vem de consulta à parte. O convidado muda **só o `status`** da etapa |
| `notifications` | Notificações (limpeza de 30 dias ativa) |

**Segurança multi-tenant:** o escritório vem do token; o isolamento é feito pela API **e** pelas policies (por `office_id` ou por subquery em `projects.office_id`). **Modelo de ameaça:** o navegador tem o token; qualquer usuário logado pode chamar a API direto — o que o front esconde é conveniência; o que protege é RLS + gatilhos + funções + a API.

---

## 11. Contextos disponíveis

| Context | Hook | O que expõe |
|---|---|---|
| `AuthContext` | `useAuth()` | `user`, `isLoading`, `login`, `logout`, `register`, `resetPassword`, `resendConfirmation`, `refreshAccess` (reconsulta perfil/convite sem derrubar a tela) |
| `ThemeContext` | `useTheme()` | `primaryColor`, `themeName`, `officeLogo`, `officeName`, `brandReady` (o `App` mostra `BrandSplash` até lá); `appearanceMode`/`setAppearanceMode` (Claro/Escuro/Sistema, `user_preferences.preferences.appearance`) |
| `FinanceContext` | `useFinance()` | Cache de categorias financeiras (pula convidados) |
| `CrmFunnelContext` | `useCrmFunnel()` | Etapas do funil de vendas (`office_crm_funnel`) |
| `PlanContext` | `usePlan()` | `plan`, `info`, `has(feature)`, `limit(key)`, `isLoading`, `planLabel`; espera o `isLoading` do `useAuth` e relê ao focar a aba; override de teste só em desenvolvimento. No portal: `useOfficePlan(office_id)` / `useOfficePlans(ids)` |
| `RoleLabelsContext` | — | Rótulos de papel personalizados do escritório |

---

## 12. Decisões fixas de produto (não reabrir sem o Pedro)

- **Um owner por escritório.** Trocar de owner só pela RPC `transfer_ownership` (rebaixa o antigo, promove o novo). Promover um 2º owner dá erro 23505.
- **Admin altera tudo do escritório**, exceto assinatura/cobrança, transferir propriedade e trocar o owner. **Manager configura os modelos do escritório** (processos, roteiros de obra, funil); team e member não acessam Processos e Templates.
- **Criar, arquivar e apagar clientes e projetos: só manager+.** `team` não cria projeto nem acessa Meus Projetos sem estar na equipe; **editar as informações do projeto e o briefing continua liberado para `team`**; `member` só leitura. `team`/`member` têm no menu só Dashboard, Minhas Tarefas e Calendário, mais **Meus Projetos** quando estão na equipe de algum projeto — só esses projetos, sem propostas e sem os botões de gestão. **Equipe do projeto:** "Add Equipe" só manager+; quem está na equipe (team ou member) edita tarefas, fases, cronograma, atas e Obra daquele projeto; eletros, referências, arquivos, pastas e atas: altera e apaga quem criou ou manager+ (o cliente do portal, só os eletros dele); fase com tarefa não se apaga, nem por manager+. **"Criar briefing" no projeto:** manager+ sempre, team só na equipe, member nunca.
- **Member nas tarefas:** nas que é responsável ou colaborador muda status, comenta, marca checklist e usa o cronômetro; cria avulsas para si; não troca responsável, datas nem apaga. **Estimativa de tempo: só manager+.**
- **Ciclo do projeto:** Proposta → Em Andamento → Acompanhamento (`'Em Obra'`) → arquivado; `Concluído` não existe; recolher e reabrir só owner, admin e manager, pelo banco, com opção de devolver as tarefas ao status anterior; progresso só pelo banco, sem contar a Geral; projetos em acompanhamento "no fim" ou "junto do template" (preferência por usuário, Projetos e Pipeline). Ver §8.
- **Agendar no calendário tira a tarefa de standby.** **Portal:** cliente e construtor mudam **só o status** da etapa; notas sempre em nome próprio, com foto.
- **Ordem dos pacotes do Pedro:** Pacote 0 → Leva 1 → TSC → Leva 2 → Planos → Celular → Limpeza → **Visual por último**.
- **Celular é consulta, não produção:** barra inferior por papel (`MobileNav`, regras em `menuItems.ts`), calendário Dia/3 dias/Mês/Agenda sem arrastar, cronômetro funcionando, sem aviso "melhor no computador"; app nativo fica para a v2.
- **Planos:** cronômetro e jornada em todos; análise de horas/custo a partir do Pro; Gantt do projeto em todos, Cronograma Geral a partir do Pro; Financeiro básico em todos, Orçamento/metas e 9 relatórios + DRE no Pro; funil, Métricas e pré-dimensionamento só Premium; aba Obra interna em todos (no Basic: etapas, andamento de cada uma e atas), diário e roteiros Pro+, Obra no portal e construtor só Premium; convidados por projeto: Basic 0, Pro 2 clientes, Premium 2 clientes + 1 construtor; portal do cliente (Documentos, Arquivos, Financeiro) Pro+ com marca Tramo, white-label Premium; Fornecedores e Setores Pro+. Projetos e clientes ilimitados.
- **Downgrade: o acesso some, o dado fica, volta no upgrade.** Recorrências já cadastradas continuam gerando no Basic.
- **Cadeado "Disponível no Pro"** para owner, admin e manager, com o mesmo texto e botão "Assinar"; nunca para team, member e convidados.
- **Papel `guest`** existe no sistema de permissões (nível 0, sem permissões) para a sessão do portal nunca ser tratada como `member`.
- **Lançamento salvo:** a classificação não se edita — Categoria, Despesa, Item, Projeto e Cliente/Fornecedor ficam só para leitura em Despesas, Receitas e Orçamentos (inclusive automáticos e séries); editáveis: valor, datas, pago/recebido, observação, anexos e, nas receitas, o nome do lançamento. Para mudar a classificação, excluir e lançar de novo; para corrigir um nome, renomear em Categorias (o nome novo vai também para as cópias). Criar Despesa, Item ou subcategoria nova pelo lançamento pede confirmação, com o nome parecido que já existe (ignorando pontuação). **Data do pagamento ao marcar pago/recebido:** comum = a data do próprio lançamento, nunca depois de hoje; programado (com `orcamento_origem_id`) = pergunta "hoje ou na data prevista" só quando a prevista já passou, senão hoje.
- **Visual:** verde = receita, vermelho = despesa; azul decorativo → cor primária do tema; 4 tokens semânticos; chips e abas horizontais no briefing na fase visual final.

---

## 13. Anti-patterns documentados

- Usar `is_guest` sem redirecionar para `/guest/*` — o `App.tsx` faz isso automaticamente.
- Passar listas globais (`projects`, `clients`) via props do `App.tsx` — vira "God Object". Manter o padrão: páginas buscam os próprios dados via services.
- Usar `console.log` em produção — remover antes de entregar.
- Definir interface `Project`/`Task` localmente em vários arquivos com campos diferentes — causa erros de tipo; o certo é um tipo compartilhado.
- Definir componentes dentro de outros componentes — causa re-mount loops.
- Achar a coluna Geral pelo título (`title === 'Geral'`) — usar `project_columns.is_general`.
- Calcular ou gravar `projects.progress` no front, ou gravar o status do projeto fora das ações (Fechar Contrato, recolher, reabrir) — o progresso é só do banco e o status segue o ciclo.
- Ler `localStorage` para dado de negócio — só preferências de interface ficam no navegador.
- **Chamar a API dentro de página/componente** (`api.get`, `fetch`) — usar `services/` (exceções: §4, regra 4).
- **Mandar `office_id`, `user_id`, `completed_at` ou campo de junção no corpo** — a API recusa com 400 (§4, regra 6).
- **Filtrar de novo no front o que o servidor já filtrou** (team/member, arquivados, "Em Obra" fora da Geral) — duplica regra e diverge.
- **Rodar `tsc -p .`** — não confere nada; use `-p tsconfig.app.json`.
- No briefing, recriar renderizadores locais (`renderSimpleCheckbox`…) ou passar `formData`/`updateFormData` card a card — os campos do kit ligam-se por `path` ao `BriefingFieldProvider` do setor.
- Mandar categoria, projeto, cliente ou fornecedor na edição de um lançamento salvo — a edição passa por `editableLancamentoFields` (`lancamentoService`) e não cria nem refaz subcategoria.
- No briefing, acrescentar um campo direto num card de edição ou numa view — **campo novo de Serviço, Social ou Privativo entra no catálogo (`utils/briefingCatalog.ts`)**; as chaves gravadas no JSON são o contrato e não mudam. Grades de cards sempre por `CardColumns` (nunca `grid-cols-*` direto).

---

## 14. Ambiente de desenvolvimento

- **Sistema:** Windows 10 · **Terminal:** PowerShell (no Git Bash, `/algo` em variável de ambiente vira caminho do Windows) · **Editor:** VS Code com Claude Code.
- **Subir tudo:** a API primeiro (`cd ..\api\tramo-api; docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build`), depois `npm run dev`. O Mailpit (`http://127.0.0.1:8026`) recebe os e-mails de confirmação e de senha; nenhum sai de verdade.
- **Instalar:** `npm ci`. **Limpar cache do Vite:** `Remove-Item -Recurse -Force node_modules/.vite`.
- **Build de produção:** `npm run build` → `dist/` (regenerável, não versionar). **Preview:** `npm run preview` → http://localhost:4173.
- **Tipos:** `npx tsc --noEmit -p tsconfig.app.json` (§4, regra 9). **Lint:** `npm run lint` (o repositório não está limpo de `no-explicit-any`; arquivos novos usam o `eslint-disable` no topo, como `serviceResult.ts`).
- **Testes:** não há suíte nesta pasta. Em 31/10/2026 rodaram 80 testes de contrato (`vitest`, contra a API real) e um teste no Chrome (27 rotas e as interações); ficaram em `C:\GitdigitallTI\tramo-api` (`src/tests`, `tools/smoke`). Para provar uma mudança sem eles: `tsc`, `npm run build`, `npm run dev` e percorrer as telas afetadas.
- **Conta de teste local:** cadastre-se em `/register` (e confirme pelo link no Mailpit) ou use a do escritório de teste que o Ralph criou; **não colocar credenciais neste arquivo**.
- **Git:** sem repositório (§4, regra 1). O Pedro continua versionando o front dele em `C:\GitdigitallTI\tramo`.

---

## 15. Onde está o resto

| O quê | Onde |
|---|---|
| Como rodar e verificar o app | [`README.md`](README.md) |
| O que falta no projeto | `../docs/PENDENCIAS.md` |
| Rotas, permissões, regras e achados da API | `../api/tramo-api/docs/` |
| Schema do banco e ferramentas de migração | `../api/db/README.md` |
| Export do Supabase e migração dos dados (Fase 4) | `../api/supabase-export/README.md` |
| Histórico do produto, itens, investigações, roadmap do Pedro | repositório `C:\GitdigitallTI\tramo` (`tramo_*.md`, `item*_lote.md`) — **não vieram para `tramo_v2`** |
