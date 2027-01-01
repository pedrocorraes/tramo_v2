# tramo-admin: API administrativa do Tramo

Escrito para quem faz as telas do painel administrativo (front) e para quem opera o servidor. O front já existe, em [`painel/`](../../painel/README.md) (login e planos e pacotes, só leitura; criado em 16/12/2026).

A API do dono do Tramo: **planos e pacotes versionados, preços, parcelamento, parâmetros de cobrança, dados da empresa e simulações das contas**. É separada da API do Tramo (`api/tramo-api`): outro serviço, outro banco (`tramo_admin`), outro login. Desde a Etapa 3 ela também guarda **clientes, assinaturas, faturas, estornos, notas fiscais e a licença que o Tramo recebe**, com o agendador que renova, cobra, suspende e encerra (ver `docs/cobranca/PLANO-TECNICO.md`, seções 9 e 10). **Nada disso cobra de verdade ainda**: o Mercado Pago, o Bling e o e-mail são **simulados** (seção "Assinaturas e cobrança"). O Mercado Pago de verdade entra na Etapa 5 e o Bling na Etapa 6.

| | |
|---|---|
| Endereço (homologação) | `https://<domínio da homologação>/admin-api/` |
| Documentação interativa (Swagger) | `https://<domínio da homologação>/admin-api/swagger/` (só na homologação; em produção não existe) |
| Local (compose) | `http://127.0.0.1:9300/admin-api/` e `http://127.0.0.1:9300/admin-api/swagger/` |
| Versão das rotas | `/admin-api/v1/...` |
| Saúde | `GET /admin-api/health` (sem login; `release` = a publicação no ar, do `VERSAO` do `.env`, mostrada no painel ao lado da data das telas; `environment` = `hml`, `prd` ou `dev`, de `app.environment`: é a faixa do topo do painel) |

## Começando (3 passos)

1. **Peça um usuário a quem opera o servidor** (seção "Criar usuário"). Não existe cadastro pela API: só quem tem acesso ao servidor cria usuários.
2. No Swagger, abra `POST /v1/auth/login`, clique em *Try it out* e envie `{"username": "...", "password": "..."}`. A resposta traz o `token`.
3. Clique em **Authorize** (cadeado, no topo) e digite `Bearer`, um espaço e o token (`Bearer 4f9c...`). Pronto: todas as rotas passam a funcionar na própria página.

No seu código: guarde o `token` **em memória** (não em `localStorage`) e mande em todo pedido:

```
Authorization: Bearer <token>
```

A sessão vence após **2 horas sem uso** ou **12 horas** desde o login (`401 SESSION`: peça o login de novo). `POST /v1/auth/logout` encerra na hora.

## Convenções

- **Resposta de sucesso**: `{"success": true, "data": ...}`.
- **Resposta de erro**: `{"success": false, "error": "texto para mostrar", "code": "CODIGO", "request_id": "..."}`. O `error` está em português e pode ir direto para a tela; use o `code` para decidir o que fazer. Mande o `request_id` a quem opera o servidor quando algo der errado: ele acha o pedido no log.
- **Dinheiro**: sempre **inteiro em centavos** (`5000` = R$ 50,00). Nunca decimal.
- **Datas**: `AAAA-MM-DD` quando é um dia (simulações) e `AAAA-MM-DDTHH:MM:SSZ` (UTC) quando é um instante.
- **Corpo**: JSON em UTF-8, até 64 KB. Números inteiros de verdade (`50.5` e `"50"` são recusados onde se espera inteiro). Chave que não existe em `/v1/settings` ou `/v1/company` volta `422` (assim um nome digitado errado não passa em silêncio).
- **CORS**: só as origens configuradas em `APP_ADMIN__CORS_ORIGINS` (seção "Configuração") podem chamar a API pelo navegador. Se o seu `npm run dev` roda em outra origem, peça para incluí-la (o `painel/` não precisa: o Vite repassa `/admin-api` e o navegador só enxerga a origem dele). O login vai por cabeçalho, não por cookie: não use `credentials: 'include'`.
- **Limite de tentativas de login**: 5 senhas erradas por IP a cada 5 minutos e 5 por usuário a cada 15. Passou disso, `429 THROTTLED` com o cabeçalho `Retry-After` (segundos), inclusive para a senha certa. Entrada certa não conta no limite do IP (os erros anteriores continuam contando) e zera o contador do usuário.
- **Cache**: todas as respostas vão com `Cache-Control: no-store`.

### Códigos de erro

| Status | `code` | Quando |
|---|---|---|
| 401 | `SESSION` | sem token, token inválido ou sessão vencida |
| 401 | `LOGIN-INVALID` | usuário ou senha errados (a mensagem é a mesma nos dois casos) |
| 429 | `THROTTLED` | tentativas demais (`Retry-After`) |
| 400 | `VAL-BODY`, `VAL-LOGIN`, `VAL-CODE`, `VAL-KIND`, `VAL-ID`, `VAL-PASSWORD` | pedido mal formado (corpo que não é JSON, código de plano inválido, parâmetro inválido) |
| 404 | `PLAN-NOT-FOUND`, `VERSION-NOT-FOUND`, `NO-DRAFT`, `NOT-FOUND` | não existe (`NO-DRAFT`: o plano não tem rascunho aberto) |
| 409 | `DUP-PLAN` | já existe plano com esse código |
| 409 | `DRAFT-EXISTS` | o plano já tem um rascunho (edite ou apague o que existe) |
| 409 | `TRIAL-EXISTS`, `CONFLICT`, `REFERENCE` | conflitos do banco (dois pedidos ao mesmo tempo, etc.) |
| 422 | `VAL-PLAN`, `VAL-DRAFT`, `VAL-PUBLISH`, `VAL-INSTALLMENT`, `VAL-CONFIG`, `VAL-COMPANY`, `VAL-SIM` | dados inválidos naquela área (o `error` diz qual campo e por quê) |
| 422 | `PUBLISH-BLOCKED` | o rascunho ainda não pode ser publicado (o `error` traz o primeiro impedimento; todos vêm em `GET .../draft/impact`) |
| 422 | `PACK-ONLY-LIMITS`, `PACK-NO-UNLIMITED` | pacote só soma limites (nada de função, nada de "sem limite") |
| 422 | `TARGET-UNKNOWN`, `NOT-PACK`, `NOT-PLAN`, `TRIAL-REQUIRED` | destino que não existe; destino em quem não é pacote; "teste grátis" em pacote; tentativa de desmarcar o único plano do teste grátis |
| 422 | `WRONG-PASSWORD`, `WEAK-PASSWORD` | troca de senha |
| 5xx | `INTERNAL`, `DB-DOWN`, `RETRY` | erro do servidor (detalhe só no log) |

## Como o catálogo funciona (leia antes de desenhar as telas)

### Plano e pacote

- **Plano** (`kind: "plan"`): Basic, Pro, Premium... Define preços, quais **funções** estão ligadas e os **limites** (usuários, convidados, armazenamento).
- **Pacote** (`kind: "pack"`): um extra comprado por cima de um plano (ex.: "+3 usuários"). **Só soma limites**: não leva função e não pode ser "sem limite". O pacote tem **planos de destino** (`targets`): os planos em que ele pode ser comprado. O `code` de um plano ou pacote **nunca muda** (nem o tipo); o `name` e a ordem (`sort`) mudam à vontade.
- Cada plano e cada pacote tem **até dois SKUs do Bling** (`bling_skus: {monthly, annual}`), um por ciclo de venda: o código do serviço cadastrado lá, que a nota fiscal vai usar (o do anual serve a qualquer número de parcelas). É um dado do plano, não da versão (corrigir um SKU errado não pede versão nova), e vale na hora, como o nome. **O servidor consulta o Bling ao gravar** e só aceita o que existe e é um serviço: `422 BLING-SKU-NOT-FOUND`, `422 BLING-SKU-NOT-SERVICE` ou, com o Bling fora do ar, `503 BLING-UNAVAILABLE` (falha fechada: erro do Bling nunca vira "existe"). Guardamos o `bling_id`, o nome e a data da conferência (`verified_at`). Letras sem acento, números, ponto, hífen, barra, sublinhado e espaço, começando por letra ou número, até 60; sem diferença entre maiúscula e minúscula para saber se repete (`409 DUP-SKU`: um SKU é de um item e de um ciclo só, o mesmo código nos dois ciclos também repete). Mandar o mesmo SKU que já está gravado não consulta o Bling de novo; `null` ou texto vazio tira. Publicar sem SKU de um ciclo que tem preço não bloqueia: o impacto avisa `BLING_SKU_MISSING`. `POST /v1/bling/skus/check` (`{sku, plan?}`) só consulta, para a tela mostrar o nome encontrado e quem já usa o código. É um dado interno: não vai no catálogo enviado ao Tramo. A consulta tem dois modos (`APP_BLING__LOOKUP`): **`real`** (o Bling de verdade, só leitura: `GET /produtos?codigos[]=<SKU>`, filtro exato e sem diferença de caixa; vale também em produção) e **`sim`** (padrão; o simulador: um SKU começando por `SIM-` "existe" como serviço, qualquer outro "não existe"). Serviço inativo no Bling: `422 BLING-SKU-INACTIVE`. Sem conexão: `503 BLING-NOT-CONNECTED`.

**Conexão com o Bling (migration 007; só leitura, fora o pedido de teste abaixo).** `APP_BLING__CLIENT_ID`, `APP_BLING__CLIENT_SECRET` (o aplicativo cadastrado no Bling) e `APP_BLING__TOKEN_KEY` (chave de cifra do token, 16+ caracteres) só no `.env` do servidor. O token fica em `provider_tokens`, **cifrado com pgcrypto**; o Bling renova o refresh token a cada renovação e ele vale 30 dias sem uso (depois, conectar de novo). Rotas (`/v1/integracoes/bling`): `GET /status` (sem segredo), `POST /conectar` (devolve o endereço para autorizar no Bling; o `state` vale 15 minutos e uma vez), `POST /autorizar` (`{return_url}`: o administrador cola o endereço para onde o Bling devolveu o navegador, com `code=` e `state=`; serve para qualquer endereço de retorno cadastrado no aplicativo), `GET /callback` (sem login; é o endereço de retorno se o aplicativo apontar para esta API) e `DELETE` (apaga o token). Chamadas ao Bling: no máximo 3 por segundo, nunca dentro de transação, e erro do Bling nunca vira "existe".

**Pedido de teste no Bling (migration 021).** Cria **só o pedido de venda** (`POST /pedidos/vendas`) com o serviço de um plano, para conferir a ligação. Nunca chama as rotas de gerar nota, lançar contas, lançar estoque ou mudar situação. O contato é `TESTE TRAMO - NAO FATURAR` (código `TRAMO-TESTE`, sem CPF/CNPJ), criado uma vez e reaproveitado. Depois de criar, lê o pedido e registra se há nota ligada a ele.

- `GET /v1/integracoes/bling/pedido-teste`: o ambiente e o último pedido.
- `POST /v1/integracoes/bling/pedido-teste` (`{plan, cycle}`): cria. Recusas: `BLING-SIM`, `BLING-NOT-CONNECTED`, `NO-SKU`, `VAL-CYCLE`, `SKU-NOT-FOUND`, `TEST-ORDER-OPEN` (um por ambiente: apague o anterior), `BLING-SCOPE` (faltam os escopos Contatos ou Pedidos de Venda no aplicativo), `BLING-REFUSED` e `BLING-UNKNOWN` (sem resposta: confira no Bling antes de repetir).
- `DELETE /v1/integracoes/bling/pedido-teste/{id}`: apaga o pedido do Bling. O contato fica.

A criação e a exclusão entram na auditoria (`bling.test_order`, `bling.test_order_delete`). O formato segue a documentação oficial; **ainda não foi conferido com o Bling real** (a documentação é ambígua sobre `parcelas`, que não enviamos). A migration 021 também corrige a conexão do Bling em **produção**, que o banco recusava. `bling.api_url` e `bling.oauth_url` existem só para as baterias; vazios, vale o Bling.

- Um plano é o do **teste grátis** (`is_trial_plan`): o Tramo dá esse plano a quem começa o teste. Só um por vez; para trocar, marque o outro (o anterior desmarca sozinho). Pacote nunca é o do teste.

### Recursos

`GET /v1/resources` lista tudo o que um plano pode ter: 30 itens, cada um `feature` (função: liga ou desliga) ou `limit` (número). Hoje: 26 funções e 4 limites (`max_users`, `max_guests_client`, `max_guests_builder`, `storage_gb`).

Vêm também 19 itens `fixed` (tabela `base_functions`): o que está em todos os planos, como o Dashboard e o Ciclo do projeto. Nenhum plano liga ou desliga, e eles não aparecem nas versões; só o nome e a descrição se editam.

Três regras que a tela precisa respeitar:

1. **Função sem registro = desligada.** No rascunho, `enabled` vem `false` até alguém ligar.
2. **Limite**: número (`value: 5`), ou **sem limite** (`unlimited: true`; no JSON de leitura vem `value: null`, `unlimited: true`). Limite **sem registro é "indefinido"** (`defined: false`) e **impede publicar** um plano (`LIMIT_UNDEFINED`): quem cadastra precisa decidir cada limite, nem que seja "sem limite". Zero é um limite válido ("nenhum").
3. **Pacote**: o limite é **o que ele soma** ao plano (`max_users: 3` = "+3 usuários").

### Versões: rascunho, publicada, retirada

Cada plano tem uma **linha de versões** (1, 2, 3...). A versão **publicada** é a que vale para vendas novas e **não pode ser editada nunca** (nem pela API nem pelo banco: gatilhos no Postgres recusam). Para mudar um plano:

```
POST   /v1/plans/{code}/draft            abre o rascunho (uma cópia da versão publicada)
PATCH  /v1/plans/{code}/draft            muda preços, funções, limites e a anotação do rascunho
GET    /v1/plans/{code}/draft/impact     o que acontece com quem já assina se publicar agora
POST   /v1/plans/{code}/draft/publish    publica (a anterior vira "retirada")
DELETE /v1/plans/{code}/draft            descarta o rascunho
```

Um plano novo (`POST /v1/plans`) já nasce com o rascunho 1. Só pode haver **um rascunho por plano** (`409 DRAFT-EXISTS`).

### O impacto (o coração da tela de publicar)

`GET /v1/plans/{code}/draft/impact` compara o rascunho com a versão publicada e devolve, para cada mudança, **quando ela vale para quem já assina**:

| `effect` | Quando | Exemplos |
|---|---|---|
| `immediately` | vale já, a favor do cliente | função que entra, limite que sobe |
| `renewal_after_notice` | na renovação, **depois do aviso** (mínimo 15 dias, pelos Termos de Uso) | preço que sobe, preço retirado, função que sai, limite que cai |
| `next_renewal` | na próxima renovação, sem aviso | preço que cai |
| `new_sales_only` | só para quem contratar a partir de agora | ciclo (mensal/anual) que passa a existir |

Cada item de `changes` traz `type` (`price`, `feature`, `limit`), `key`, `effect`, `from`, `to` (limite sem limite = `null`) e `message`: **o texto pronto em português** ("Preço mensal sobe de R$ 99,00 para R$ 129,00: vale na renovação, depois do aviso."). Mostre-o como está. Também vêm:

- `summary`: contagem por efeito; `requires_notice`: se alguma mudança exige aviso.
- `notice_days`: `minimum` (15), `default` (do parâmetro) e `keep_existing_default`.
- `warnings` (não impedem; mostre e deixe seguir): `ANNUAL_ABOVE_12_MONTHS` (anual mais caro que 12 meses do mensal), `CYCLE_REMOVED` (um ciclo deixou de ser vendido), `LOWER_PLAN_HAS` (um plano mais baixo tem mais que este).
- `blocking` (impedem a publicação; `can_publish: false`): `NO_PRICE`, `LIMIT_UNDEFINED` (com a lista em `resources`), `NO_CHANGES` (o rascunho é igual à publicada), `PACK_EMPTY`, `PACK_NO_TARGETS`.
- `affected_subscriptions` e `subscriptions_tracked`: **ainda 0 e `false`**; passam a contar quando entrarem as assinaturas (Etapa 3). Não mostre "0 assinaturas afetadas" como fato: mostre só quando `subscriptions_tracked` for `true`.

### Publicar

`POST /v1/plans/{code}/draft/publish`, corpo opcional:

```json
{ "policy": "renewal", "notice_days": 30, "note": "Reajuste de dezembro" }
```

- `policy`: `renewal` (quem já assina chega à versão nova na renovação, depois do aviso) ou `keep_existing` (quem já assina fica na versão antiga). Sem o campo, vale o parâmetro `keep_existing_default`.
- `notice_days`: de **15 a 365**. Sem o campo, vale `notice_days_default`.
- A resposta traz o número publicado, `previous_number` (null na primeira) e o `impact` do momento. O impacto, a política e o aviso ficam gravados em `GET /v1/publications` para sempre.

## Rotas

Todas exigem `Authorization: Bearer` (exceto o login e `/admin-api/health`). Corpos e respostas completos estão no Swagger.

| Método e rota | O que faz |
|---|---|
| `POST /v1/auth/login` | entra: `{username, password}` → `token`, `expires_at`, `user` |
| `POST /v1/auth/logout` | sai (invalida este token) |
| `GET /v1/auth/me` | quem sou eu |
| `POST /v1/auth/password` | troca a própria senha: `{current_password, new_password}` (as outras sessões do usuário caem) |
| `GET /v1/resources` | os 30 recursos (funções e limites) e os 19 `fixed` (em todos os planos) |
| `PATCH /v1/resources/{key}` | muda o nome (`label`, até 80) e o "o que é" (`description`, até 240) de uma função, inclusive das `fixed`; vale para todos os planos e segue no `catalog.published` (`catalog.features`), sem publicar de novo. Limite: 404 (migration 023) |
| `GET /v1/plans` | planos e pacotes (`?kind=plan` ou `?kind=pack`) |
| `POST /v1/plans` | cria: `{code, name, kind?, sort?, targets?, bling_skus?}` (nasce com o rascunho 1) |
| `GET /v1/plans/{code}` | um plano: `draft`, `published`, `sellable`, `targets`, `is_trial_plan`, `bling_skus` |
| `PATCH /v1/plans/{code}` | muda `name`, `sort`, `on_sale`, `is_trial_plan`, `bling_skus` |
| `POST /v1/bling/skus/check` | só consulta um SKU: `{sku, plan?}` devolve `{found, name, kind, service_list, price_cents, taken_by, usable}` (não grava; `price_cents` é o preço cadastrado no Bling, 0 = sem preço; o painel o sugere no campo de preço) |
| `PUT /v1/plans/{code}/targets` | planos de destino de um pacote: `{plans: ["pro", "premium"]}` |
| `GET /v1/plans/{code}/versions` | histórico de versões |
| `GET /v1/plans/{code}/versions/{number}` | uma versão inteira (preços e recursos) |
| `GET/POST/PATCH/DELETE /v1/plans/{code}/draft` | o rascunho (ver acima) |
| `GET /v1/plans/{code}/draft/impact` | o impacto da publicação |
| `POST /v1/plans/{code}/draft/publish` | publica (e manda o catálogo ao Tramo: abaixo) |
| `POST /v1/catalog/sync` | reenvia ao Tramo o catálogo de agora e tenta entregar na hora: `{event_id, status}` (`delivered`, `pending` ou `failed`); `422 CATALOG-EMPTY` se nenhum plano está publicado |
| `GET /v1/publications` | publicações feitas (`?plan=` e `?limit=`), com o impacto de cada uma |
| `GET /v1/installment-rules` | regras de parcelamento do anual (a vigente e as agendadas) |
| `POST /v1/installment-rules` | regra nova: `{max_installments (1..12), min_installment_cents, valid_from?}` |
| `GET /v1/settings` · `PATCH /v1/settings` | parâmetros de cobrança (abaixo) |
| `GET /v1/company` · `PUT /v1/company` | dados da empresa (abaixo) |
| `GET /v1/backup` · `PUT /v1/backup` | regras de backup por tipo e as últimas execuções (abaixo) |
| `POST/PUT/DELETE /v1/backup/destinations[/{id}]` | destinos dos backups |
| `GET/PUT /v1/monitor`, `GET /v1/monitor/summary`, `POST /v1/monitor/run`, `/test`, `/alerts/{id}/ack` e `/blocks/release` | monitor com alertas e endereços bloqueados (abaixo) |
| `GET /v1/usage`, `GET /v1/usage/offices/{id}`, `POST .../contacts` e `.../email`, `PUT .../contacts/{contato}/reply` (o que se soube depois: `{reply, on, note, next_at}`), `PUT .../no-contact`, `PUT .../news` (sair da lista de novidades), `GET/PUT /v1/usage/settings` (prazos, peso de fim de semana e feriado, espaço do teste, margem e feriados), `POST /v1/usage/sync` | uso do sistema, consumo por escritório e contatos (abaixo) |
| `PUT /v1/usage/screens` (`{screen, ignored}`) | página que não entra nas listas de uso (migration 040); auditada |
| `GET /v1/communications` (`from`, `to`, `source`, `situation`, `channel`, `user`, `q`, `page`), `GET /v1/communications/emails/{id}` | contatos da equipe e e-mails do sistema, 10 por página, e o texto de um e-mail (`AdminCommsU`, vista `communications`) |
| `GET /v1/dashboard` | tráfego, financeiro, comunicações e monitor em uma resposta; a parte que falhar vem `null` (`AdminDashboardU`) |
| `GET/PUT /v1/storage`, `POST /v1/storage/check`, `POST /v1/storage/transfers[/{id}/cancel]` | onde ficam os arquivos dos clientes (abaixo) |
| `GET /v1/audit` | trilha de auditoria (`?username=`, `?action=`, `?entity=`, `?entity_id=`, `?limit=` até 200, `?before_id=` para paginar) |
| `POST /v1/simulacoes/...` | as contas, sem gravar nada (abaixo) |

### Rascunho: corpo do `PATCH`

```json
{
  "note": "Primeira tabela de preços",
  "prices": { "monthly": 9900, "annual": 99000 },
  "resources": [
    { "key": "time_tracking", "enabled": true },
    { "key": "max_users", "value": 5 },
    { "key": "max_guests_builder", "unlimited": true },
    { "key": "storage_gb", "unset": true }
  ]
}
```

- Qualquer parte é opcional, mas **o pedido é tudo-ou-nada**: se um item estiver errado, nada é gravado.
- `prices`: `monthly` e/ou `annual`, em centavos. `null` **retira** aquele ciclo.
- `resources`: função leva `enabled`; limite leva `value` **ou** `unlimited: true`; `unset: true` volta o limite a "indefinido".

### Parâmetros de cobrança (`/v1/settings`)

`PATCH` recebe `{ "chave": valor }`; `null` volta ao padrão. Cada item da lista traz `label`, `description`, `min`, `max`, `default`, `value` e `is_default` para montar a tela sem texto fixo no front.

| Chave | Padrão | Faz |
|---|---|---|
| `notice_days_default` | 30 | aviso padrão de reajuste (15 a 365) |
| `reminder_days` | `[]` | lembretes antes da mudança (até 6, ex.: `[90, 30]`) |
| `keep_existing_default` | desligado | valor inicial de "manter quem já assina" ao publicar |
| `late_fee_bps` | 200 | multa por atraso, em centésimos de ponto percentual (200 = 2%) |
| `late_interest_monthly_bps` | 100 | juros de mora por mês (100 = 1%) |
| `annual_cancel_fee_bps` | 2000 | multa ao cancelar o anual (2000 = 20%) |
| `first_purchase_refund_days` | 7 | prazo de devolução total na primeira compra |
| `renewal_charge_days_before` | 10 | quantos dias antes do vencimento a renovação é cobrada |
| `prorata_min_cents` | 0 | valor mínimo do proporcional (abaixo disso não cobra) |

### Dados da empresa (`/v1/company`)

`PUT` com qualquer subconjunto de: `legal_name`, `trade_name`, `cnpj` (validado; devolve formatado `00.000.000/0000-00`), `email_contact`, `email_support`, `email_privacy`, `dpo_name`, `phone`, `address_street`, `address_city`, `address_state` (sigla), `address_zip`. A resposta traz `missing` (o que falta; o telefone e o nome fantasia não são obrigatórios) e `complete`. Os textos jurídicos do Tramo vão usar esses dados.

### Simulações (`/v1/simulacoes/...`)

Não gravam nada: servem para o Pedro conferir os números antes de a cobrança existir (e para o front mostrar exemplos). Usam os parâmetros de cobrança acima.

| Rota | Entrada | Exemplo |
|---|---|---|
| `parcelas` | `total_cents`, e opcionais `max_installments`, `min_installment_cents` (o que faltar vem da regra vigente) | R$ 480,00, 12x, mínimo R$ 50,00 → **9 parcelas** (a sobra de centavos vai na primeira) |
| `proporcional` | `difference_cents`, `days_remaining`, `cycle_days` (ou `old_price_cents`, `new_price_cents`, `cycle_start`, `cycle_end`, `change_date`) | diferença de R$ 60,00 com 15 de 30 dias → **R$ 30,00** |
| `atraso` | `amount_cents`, `due_date`, `paid_date`, opcionais `fee_bps`, `interest_monthly_bps` | R$ 100,00 pagos com 10 dias → multa 2,00 + juros 0,33 = **R$ 102,33** |
| `devolucao-anual` | `total_cents`, `start_date`, `cancel_date`, `first_purchase?`, `fee_bps?` | R$ 1.200,00 cancelado no 4º mês → saldo 800 − multa 160 = devolve **R$ 640,00** |
| `reajuste` | `publication_date`, `subscription_start`, `cycle` (`monthly`/`annual`), `notice_days?`, `reminder_days?` | publicado em 1/3 com 30 dias; quem renova todo dia 10 muda em **10/04** |

## Assinaturas e cobrança (Etapa 3, tudo simulado)

Quem usa: o **Tramo** (servidor a servidor, assinado), o **Sócio do escritório** (tela de gestão, pelo front do Tramo) e **você, no painel**. O dinheiro, a nota fiscal e o e-mail são simulados: nada sai de verdade.

### Quando isto existe

- A cobrança só liga com `billing.provider_mode=simulated` (o padrão) **e** fora de produção (`app.environment` diferente de `prd`/`production`). **Em produção, até a Etapa 5, toda rota desta seção responde `503 BILLING-OFF`** (as de simulação, `/sim/...`, e o agendador manual respondem `404`). **Na homologação ela fica ligada e simulada**: é onde o front testa as telas sem cobrar ninguém (`BILLING_PROVIDER_MODE=off` no `.env` do servidor desliga). O catálogo e os parâmetros (seções acima) funcionam sempre.
- **Mercado Pago de verdade (Etapa 5, 19/12/2026):** `APP_MERCADOPAGO__MODE=real` troca o Mercado Pago simulado pelo de verdade (`AdminMercadoPagoU.pas`, atrás da mesma interface). O link de pagamento é o **Checkout Pro pela API de Orders** (desde 20/12/2026; a de Preferences será descontinuada): uma order por cobrança (`POST /v1/orders`, `type: online`, `processing_mode: manual`, valores em texto, `X-Idempotency-Key`), `external_reference` = o id da fatura, o meio escolhido na contratação deixa os outros de fora (`config.payment_method.not_allowed_types`), no anual até N parcelas (`max_installments`), expira junto com a cobrança (`expiration_time`). Para o resto do sistema, "o pagamento" é a **order** (id `ORD...`, guardado em `invoice_checkouts.preference_id`). A order é sempre lida de volta (`GET /v1/orders/{id}`; o aviso só diz que mudou); `financing_cents` = `total_paid_amount` − `total_amount` (conferir no primeiro teste parcelado de verdade). A conferência sem aviso lê primeiro as orders que o Tramo criou para a fatura e depois a busca do Mercado Pago (`GET /v1/orders`, janelas de até 30 dias, 60 dias para trás). Estorno por `POST /v1/orders/{id}/refund`: sem corpo quando devolve tudo; parcial com `transactions[{id, amount}]`. Variáveis: `APP_MERCADOPAGO__ACCESS_TOKEN` (só no `.env`), `__WEBHOOK_SECRET`, `__NOTIFICATION_URL` (só informativo: na API de Orders o endereço dos avisos é cadastrado no painel do Mercado Pago, evento Order), `__RETURN_URL` (para onde o comprador volta), `__API_URL` (só para testar com um servidor falso). Não há link de teste separado: o ambiente vem do token (`checkout_url`). Com o de verdade ligado, `/sim/mercadopago/...` respondem `409 MP-LIVE`. **Sem endereço público para o aviso** (desenvolvimento): depois de pagar, `POST /v1/invoices/{id}/reconcile` busca os pagamentos da cobrança no Mercado Pago e aplica (idempotente). A cobrança continua desligada em produção (`503 BILLING-OFF`) enquanto a nota fiscal (Etapa 6) for simulada.
- Hoje, no desenvolvimento e na homologação, o Bling (nota) e o e-mail são simulados dentro do próprio serviço (tabelas `sim_*`), e o Mercado Pago também, a menos que `APP_MERCADOPAGO__MODE=real`. O relógio da cobrança pode andar para o futuro (`/v1/sim/clock`), e é assim que se testa renovação, atraso e suspensão sem esperar.

### Quem fala com quem

| Rota | Quem chama | Como se autentica |
|---|---|---|
| `POST /v1/clientes`, `POST /v1/sessoes-gestao`, `GET /v1/licencas/{office}`, `GET /v1/cobrancas/{office}`, `GET /v1/notas-fiscais/{office}` | o **servidor do Tramo** | assinatura HMAC (abaixo) |
| `POST /v1/gestao/sessao` e as demais `/v1/gestao/...` | o **Sócio**, pelo front do Tramo | `Bearer` de sessão de gestão (abaixo) |
| `POST /v1/webhooks/mercadopago` | o **Mercado Pago** | assinatura `x-signature` do provedor |
| `GET /v1/subscriptions`, `/exceptions`, `/license-outbox`, `/email-outbox`, `/scheduler/...`, `/sim/...` | **você, no painel** | o `Bearer` do login do painel |

**Assinatura do Tramo (servidor a servidor).** Cabeçalhos `X-App-Key`, `X-Timestamp` (segundos Unix, dentro de ±300 s do relógio **de verdade**) e `X-Signature` = HMAC-SHA256 em hexadecimal de `timestamp + "." + corpo cru` com o segredo da integração. Um `POST` repetido com a mesma assinatura é recusado (`401 INTEGRATION-REPLAY`). Para trocar o segredo sem parar: ponha o novo em `integration.secret` e o antigo em `integration.secret_previous` até o Tramo atualizar. Falhas: `401 INTEGRATION-AUTH`; `503 INTEGRATION-OFF` quando a chave não está configurada.

**Sessão de gestão do Sócio.** O Tramo pede `POST /v1/sessoes-gestao` (assinado) com `{tramo_office_id, user_name, user_email, active_users, storage_gb_used}` e recebe um `code` de uso único (64 hex, vale 5 minutos) e a `url` do front (`management.front_url`). O front troca o código por um token em `POST /v1/gestao/sessao` `{code}` (`401 LINK-INVALID` se já foi usado, venceu ou não existe) e manda `Authorization: Bearer <token>` nas demais rotas de gestão. O token vale 120 minutos.

### O que o Sócio faz (`/v1/gestao/...`)

| Rota | O que faz |
|---|---|
| `GET catalogo` | planos à venda com preço, parcelas do anual e se a equipe atual cabe (`fits_team`); `payment_methods` (as formas ligadas no painel) e `features` (nome e "o que é" de cada função); `refund_days` (dias da garantia da primeira compra, de `first_purchase_refund_days`; 0 para quem já foi assinante) |
| `POST cupom` | `{code, plan_code, cycle}` → confere o cupom **sem gravar nada**: `price_cents`, `discount_cents`, `first_charge_cents`, a regra (`kind`, `percent` ou `amount_cents`, `duration`, `duration_charges`) e, no anual, `installments` sobre o valor com desconto |
| `POST contratar` | `{plan_code, cycle: monthly\|annual, payment_method: card\|pix\|boleto, installments?, accept_terms: true, terms_version, coupon_code?}` → assinatura `pending`, primeira fatura (já com o desconto do cupom) e o link de pagamento. Forma desligada no painel: `422 METHOD-UNAVAILABLE`. Cupom que zera o valor: a assinatura já nasce `active` e `checkout` vem `null` (ver "Cobrança de valor zero") |
| `GET assinatura` | a assinatura de hoje: situação, ciclo, período, próxima cobrança, `cancel_at_period_end`, mudança de plano agendada (`scheduled_change`) e fatura em aberto |
| `GET cobrancas` · `POST cobrancas/{id}/pagar` | faturas (com o link aberto) · gera ou reaproveita o link de uma fatura em aberto; vencida, traz multa e juros do dia. Na renovação, o corpo leva a escolha `{payment_method, installments?}` (sem ela, vale a forma que já está na fatura) |
| `GET notas-fiscais` | notas emitidas |
| `GET cancelamento` · `POST cancelar` | prévia do que acontece (e quanto volta) · cancela |
| `POST visita` | `{seconds, chose, open}`: quanto tempo o Titular está na tela da assinatura, se escolheu algo e se acabou de abrir (migration 030). Alimenta a coluna **Assinatura** das listas de uso; `422 VAL-VISIT` |

Regras que a tela precisa respeitar: uma assinatura viva por escritório (`409 ALREADY-SUBSCRIBED`); aceite dos Termos obrigatório (`422 TERMS-REQUIRED`); a equipe atual tem que caber no plano (`422 TEAM-TOO-BIG`); `409 INVOICE-CLOSED` pede link de fatura já paga ou cancelada; toda renovação é por link (ver "Página de pagamento da renovação"). Se o provedor não responde ao gerar o link, volta `502 PROVIDER-ERROR` **e a contratação fica salva**: peça o link de novo em `POST cobrancas/{id}/pagar`. Cupom que não serve (no `cupom` e no `contratar`), sempre `422` com a explicação para mostrar ao Sócio: `COUPON-NOT-FOUND`, `COUPON-INACTIVE`, `COUPON-NOT-YET` e `COUPON-EXPIRED` (com a data), `COUPON-EXHAUSTED` (limite de usos), `COUPON-ALREADY-USED` (o escritório já usou), `COUPON-NOT-FOR-PLAN`, `COUPON-NOT-FOR-CYCLE`. Com cupom, o máximo de parcelas do anual é calculado sobre o valor com desconto (`422 INSTALLMENTS-INVALID`). `GET assinatura` traz `coupon` (a regra, `charges_used` e `charges_left`, null = para sempre) e a fatura em aberto traz `discount_cents`.

### Página de pagamento da renovação (`/v1/pagamento`, migration 026)

Decisão do Ralph (29/12/2026): **toda renovação é por link**, inclusive a de quem contratou no cartão. O e-mail (`renewal_invoice`, e também os de vencimento, atraso e rescisão) leva a `<MANAGEMENT_FRONT_URL>?pagar=<id da cobrança>`. O cliente escolhe a forma e só então o link do Mercado Pago é criado. O endereço vale enquanto a cobrança estiver em aberto.

| Rota (**sem login**) | O que faz |
|---|---|
| `GET /v1/pagamento/{id}` | valor do dia (com multa e juros, se vencida), plano, vencimento, `payment_methods` (as ligadas no painel) e, no anual, `installments`. `open: false` = já paga ou cancelada. A primeira cobrança não tem página: `404 INVOICE-NOT-FOUND` |
| `POST /v1/pagamento/{id}/pagar` | `{payment_method, installments?}` → grava a escolha na fatura e devolve o link. Mesma forma e mesmo valor: reaproveita; outra forma: cria outro. `422 VAL-PAYMENT`, `METHOD-UNAVAILABLE` ou `INSTALLMENTS-INVALID`; `409 INVOICE-CLOSED` |

- A chave é o `public_id` (UUID aleatório): quem tem o endereço vê o valor daquela cobrança e pode pagá-la, nada mais.
- A fatura e a assinatura ficam com a forma **com que foi paga**. Se o cliente abrir dois links e pagar os dois, o segundo vira a pendência `duplicate_payment`.
- O painel mostra o mesmo endereço em `pay_url`, no detalhe da assinatura.

### O que o Tramo recebe (a licença)

Cada mudança grava um evento na fila (na mesma transação) e o agendador entrega por `POST` assinado (mesma assinatura da integração, agora no sentido contrário) em `license_webhook.url`. Tipos: `license.created`, `updated`, `renewed`, `past_due`, `suspended`, `canceled`, `reactivated`. O corpo traz sempre a **licença inteira** (`license_id`, `plan`, `plan_version`, `status`, `billing_cycle`, `valid_from`, `valid_until` à meia-noite de Brasília em UTC, `trial_ends_at`, `cancels_at`, `limits`, `extras`, `resources`), nunca só o que mudou, e um `event_id` que se repete em toda tentativa (o Tramo descarta o repetido e o mais antigo que o último aplicado). Reenvio depois de 1 min, 5 min, 30 min, 2 h e 6 h (e a cada 6 h), por até 72 horas. `400/401/404/409/422` do Tramo é recusa definitiva: não repete e abre uma exceção. A mesma licença está em `GET /v1/licencas/{office}`.

### O catálogo que o Tramo recebe (`catalog.published`)

O Tramo precisa saber quais planos existem (nome, ordem, se estão à venda, preços, funções e limites) para a tela de planos, para o plano do teste grátis e para as licenças dadas à mão. Por isso, **a cada publicação de um plano e a cada mudança de nome, ordem, "à venda" ou plano do teste** (`PATCH /v1/plans/{code}`), nasce um evento `catalog.published` na mesma fila da licença (`license_outbox`, sem escritório), na mesma transação da mudança. Pacotes não entram. Rascunho não entra. Mudança que não altera o catálogo (por exemplo, o mesmo nome de novo) não enfileira nada.

- **É sempre o catálogo inteiro**: todos os planos com versão publicada. O Tramo troca os planos que vêm no evento e deixa os outros como estão.
- **Entrega:** o mesmo `POST` assinado e as mesmas repetições da licença (1 min, 5 min, 30 min, 2 h, 6 h, até 72 h), para `license_webhook.catalog_url`. Vazio = o endereço da licença com `/catalog` no lugar de `/license` (`.../integration/license` → `.../integration/catalog`); se nem isso der, o evento fica na fila (`license_events_waiting_url`).
- **Em produção, com a cobrança desligada, o agendador não roda**, e então o evento fica na fila até alguém chamar `POST /v1/catalog/sync` (que entrega na hora). Na homologação, o agendador entrega em até 1 minuto.
- **Reenviar** com `POST /v1/catalog/sync`: serve para o evento que falhou (`failed` não volta sozinho), para o banco do Tramo restaurado e para o primeiro envio de um ambiente.
- O Tramo descarta evento repetido (mesmo `event_id`) e mais antigo que o último aplicado, e recusa o evento inteiro (`400`) se qualquer plano estiver mal formado. O plano do teste grátis só muda se ele mesmo vier entre os planos do evento.

```json
{ "event_id": "…", "event_type": "catalog.published", "occurred_at": "2026-12-16T12:00:00.000Z",
  "catalog": { "trial_plan": "premium",
    "plans": [ { "code": "pro", "name": "Pro", "sort": 2, "on_sale": true, "version": 3, "published_at": "2026-12-16T12:00:00Z",
                 "prices": { "monthly_cents": 9900, "annual_cents": 99000 },
                 "resources": { "features": { "time_tracking": true, "white_label": false },
                                "limits": { "max_users": 5, "max_guests_builder": null, "storage_gb": 25 } } } ] } }
```

Preço de um ciclo que o plano não oferece vai `null`; limite sem teto vai `null`; limite que o plano não define não vai.

### O que acontece sozinho (agendador, a cada 60 s)

Renovação 10 dias antes do vencimento (`renewal_charge_days_before`), lembrete no dia, atraso a partir do dia seguinte (`past_due`), suspensão com aviso formal de rescisão aos 30 dias de atraso, encerramento por falta de pagamento aos 30 + 30 dias (prazo para exportar), fim do cancelamento marcado, lembretes de mudança de plano, link de pagamento das renovações, notas fiscais (com nova tentativa 5 min, 30 min, 2 h, 6 h e 24 h; depois de 8 falhas vira exceção `tax_failed`), conciliação diária com o provedor e e-mails. Só uma rodada por vez (trava no banco).

### O que cai no seu colo (exceções)

`GET /v1/exceptions?status=open` lista o que precisa de uma pessoa. Resolva com `POST /v1/exceptions/{id}/resolve` `{note}`, ou, nas que são dinheiro de volta, com `POST /v1/exceptions/{id}/refund`. Há um só pedido de estorno por pagamento: estornar de novo (pela mesma pendência, ou pela de "estorno que falhou") reaproveita o pedido e a chave de idempotência, e quando o estorno sai todas as pendências daquele pagamento fecham juntas. O dinheiro nunca volta duas vezes.

| `kind` | O que é | Estornável |
|---|---|---|
| `duplicate_payment` | segundo pagamento aprovado da mesma cobrança | sim |
| `amount_mismatch` | pagou valor diferente do link (inclusive **menos**, por exemplo com um cupom do próprio Mercado Pago no campo "Inserir cupom": a cobrança não fecha pelo valor cheio) | sim |
| `payment_closed_invoice` | pagou cobrança já cancelada | sim |
| `reactivation_conflict` | pagou fatura de assinatura encerrada, e o escritório já tem outra | sim |
| `payment_reused` | o mesmo pagamento em duas faturas | sim |
| `refund_failed` | o estorno não saiu (tenta de novo, sem estornar duas vezes) | sim |
| `chargeback` | contestação no cartão (a assinatura é suspensa) | não |
| `external_refund` | devolução feita direto no painel do Mercado Pago | não |
| `tax_review`, `tax_failed` | nota para revisar / nota que não saiu | não |
| `plan_change_held` | a mudança de plano parou porque o aviso por e-mail não saiu | não (resolver libera a troca) |
| `license_delivery_rejected`, `license_delivery_expired`, `catalog_delivery_rejected`, `catalog_delivery_expired` | o Tramo recusou o evento de licença ou de catálogo / passaram 72 h (para o catálogo, resolva e use `POST /v1/catalog/sync`) | não |
| `renewal_no_price` | a versão do plano não tem preço para o ciclo | não |

Erros desta área: `404 EXCEPTION-NOT-FOUND` (não existe; no `resolve`, também quando já foi resolvida), `409 EXCEPTION-CLOSED` (no `refund`, já resolvida), `422 EXCEPTION-NO-REFUND` (tipo que não se resolve com estorno), `422 EXCEPTION-INVALID`.

### Simulação (só desenvolvimento)

| Rota | Para quê |
|---|---|
| `GET/PUT /v1/sim/clock` | o relógio da cobrança: `{at: "2027-01-10T15:00:00Z"}` anda no tempo; `{at: null}` volta ao de verdade (`422 VAL-CLOCK` se a data não for válida) |
| `POST /v1/scheduler/run` | roda o agendador agora (`{at}` opcional move o relógio antes). `409 SCHEDULER-BUSY` se já há uma rodada |
| `GET /v1/scheduler/runs` | as últimas rodadas e o resumo de cada uma |
| `GET /v1/invoices?group=&q=&month=` | as cobranças de todos os escritórios (200 de vencimento mais novo), a contagem por situação e os totais recebido, em aberto e vencido |
| `POST /v1/invoices/{id}/reconcile` | confere no Mercado Pago os pagamentos da cobrança (pela referência) e aplica, do mais antigo ao mais novo; para quando o aviso não chegou |
| `POST /v1/invoices/{id}/checkout` | gera o link de pagamento de uma cobrança em aberto (ou reaproveita o que ainda vale, se o valor do dia for o mesmo e o link for da credencial atual do Mercado Pago: trocar o token ou o ambiente aposenta os links antigos, que somem das telas e não são reaproveitados); `409 INVOICE-CLOSED` se ela não estiver em aberto |
| `GET /v1/billing/status` | `{billing, simulation, mercadopago_live}`: o painel usa para mostrar o que só vale em teste |
| `GET /v1/integrations`, `GET /v1/integrations/{provider}` | as integrações (`mercadopago`, `bling`, `nfse`, `email`): o **ambiente em uso** (`simulado`, `homologacao`, `producao`), os campos e o que está preenchido em cada ambiente. **Segredo nunca volta**: só `set` e os 4 últimos caracteres (`hint`). `legacy: true` = ainda segue as variáveis do servidor (.env). `production_blocked: true` = `producao` está gravada (ou veio do .env), mas este servidor não é o de produção: a integração fica no simulado |
| `PUT /v1/integrations/{provider}/values/{homologacao\|producao}` | `{values: {campo: texto\|null}}`: só os enviados mudam; null apaga; em segredo, texto vazio não muda. Segredos ficam **cifrados** (pgcrypto, a chave `bling.token_key`/`ADMIN_TOKEN_KEY`; sem ela `503 CONFIG-NO-KEY`). A primeira gravação copia o que o servidor tinha no .env para o ambiente que já valia (nada muda de comportamento). A auditoria guarda só os nomes dos campos. **Mercado Pago:** o `access_token` é conferido com `GET /users/me` antes de gravar (e de novo ao trocar o ambiente e no Testar): homologação só aceita usuário de teste (`422 MP-TOKEN-NOT-TEST`), produção recusa teste e `TEST-` (`422 MP-TOKEN-IS-TEST`), token desconhecido `422 MP-TOKEN-INVALID`, sem resposta `503 MP-UNAVAILABLE`; em homologação o Tramo preenche sozinho usuário, User ID, e-mail e código do vendedor de teste (migration 011 só muda os textos de ajuda) |
| `PUT /v1/integrations/{provider}/environment` | `{environment, confirm_production?}`. `simulado` só fora de produção (`422 ENV-NOT-ALLOWED`); homologação/produção exigem os campos obrigatórios **daquele** ambiente (`422 CONFIG-INCOMPLETE`: a credencial de um ambiente nunca serve para o outro); produção exige `confirm_production: true` e **só existe no servidor de produção** (`app.environment` = `prd`; fora dele `422 ENV-NOT-ALLOWED`) |
| `POST /v1/integrations/{provider}/test` | confere o ambiente em uso falando com o provedor (Mercado Pago: a conta do token; e-mail: servidor, usuário e senha, pelo `/v1/verify` do serviço, sem enviar; Bling: a conexão). Não cobra nem envia nada |
| `POST /v1/integrations/{provider}/values/{env}/{key}/reveal` | mostra um segredo que **pode** ser lido: só as senhas dos usuários de teste do Mercado Pago (`revealable`, só em homologação; migration 010). Grava `integration.reveal` na auditoria (só o nome do campo). Tokens e chaves: `403 FIELD-NOT-REVEALABLE` |
| `GET /v1/integrations/nfse/preview` | o corpo que seria enviado ao Bling para a nota mais recente (ou um exemplo), **sem enviar**; diz se a nota passaria do máximo do ambiente |
| `GET /v1/email-templates`, `GET /v1/email-templates/{kind}` | os modelos dos 11 e-mails da cobrança (mais o de falha no backup, o alerta do monitor e os 11 de contato): nome, quando sai, assunto, `is_default` (false = alguém editou), `variables` (as que valem em cada tipo) e, no de um tipo, o `html` e os dados de exemplo |
| `PUT /v1/email-templates/{kind}` | grava `{subject, html}`. Marcadores `{{nome}}` e blocos `{{#if nome}}…{{/if}}` (sem um dentro do outro); só valem as variáveis daquele tipo. `422 VAL-EMAIL` recusa: assunto vazio, longo ou com quebra de linha, corpo vazio ou com mais de 100.000 caracteres, variável que não existe, bloco aberto, e o que executa (script, iframe, object, embed, link, form, base, meta http-equiv, eventos como onclick, links javascript:) |
| `POST /v1/email-templates/{kind}/reset` | volta ao modelo de fábrica |
| `POST /v1/email-templates/{kind}/preview` | monta o e-mail com os dados de exemplo, pelo mesmo código do envio; `{subject?, html?}` mostra o que ainda se edita (sem gravar). Devolve `subject`, `html` e `warning` (o motivo, se o modelo tem problema) |
| `POST /v1/sim/test-subscription` | **só fora de produção**: cria um escritório de teste (CNPJ válido aleatório; e-mail `owner_email` ou um inventado `comprador-...@testuser.com`) e contrata `{plan_code, cycle, payment_method?, installments?, owner_email?, coupon_code?}` (o cupom é conferido como na contratação do Sócio). **Com o Mercado Pago de teste de verdade, `owner_email` precisa ser de um usuário de teste comprador** e o token tem de ser de um usuário de teste **vendedor**: o `TEST-` de uma conta real recusa comprador de teste (erro 4390 "Payer email forbidden", visto em 20/12/2026) por ele, como o Sócio faria; devolve assinatura, cobrança e link. Funciona também com o Mercado Pago de verdade ligado: é assim que se testa o Checkout Pro sem o app do Tramo |
| `POST /v1/sim/mercadopago/pay` | o cliente "paga" uma fatura: `{invoice_id, amount_cents?, method?, installments?, financing_cents?}` (o valor padrão é o do link mais recente; `financing_cents` é a taxa do parcelamento, só com 2 a 12 parcelas) e já manda o aviso assinado. **A fatura fica paga pelo valor + taxa** (`paid_cents`, com `financing_cents` separado da multa e dos juros de atraso), e a nota fiscal sai por esse total |
| `GET/POST /v1/sim/mercadopago/payments`, `POST .../notify` | cria ou muda um pagamento do simulador (`status`: `approved`, `pending`, `rejected`, `charged_back`...) e manda o aviso |
| `POST /v1/sim/mode` | faz o próximo chamado a um provedor falhar: `{provider: bling\|bling_lookup\|refund\|checkout, mode: fail\|lose, uses}`; `mode` vazio desliga |

Um e-mail do escritório terminado em `@falha.invalid` simula "e-mail que não saiu".

### Aviso do Mercado Pago

`POST /v1/webhooks/mercadopago?data.id=<order ORD...>&type=order` (aceita também `type=payment` do modelo antigo: o Tramo lê o pagamento, pega a fatura e acha a order) com `x-signature: ts=<segundos>,v1=<hmac>` sobre `id:<data.id em minúsculas>;request-id:<x-request-id>;ts:<ts>;` (por garantia aceita também o id como chegou) com o segredo do webhook (`mercadopago.webhook_secret`). Assinatura errada: `401 SIGNATURE`; segredo não configurado: `503 NOT-CONFIGURED`; provedor fora do ar: `502 PROVIDER-ERROR` (o Mercado Pago reenvia). O aviso **só diz que algo mudou**: o servidor consulta o pagamento no provedor e decide pelo que vê. Responde `200` com o `result`: `applied`, `already_applied`, `pending`, `failure_recorded`, `duplicate_payment`, `amount_mismatch`, `payment_closed_invoice`, `payment_reused`, `reactivation_conflict`, `chargeback`, `external_refund`, `unknown_reference`, `payment_not_found`, `type_not_handled` ou `ignored`. Todo aviso (inclusive o de assinatura falsa) fica registrado em `provider_events`.

### Cupons de desconto (`/v1/coupons`, migration 014)

Cadastrados no painel; o Sócio digita o código ao contratar. O Tramo confere e **aplica o desconto antes de criar a cobrança**: o Mercado Pago recebe o valor já com desconto (não sabe que houve cupom), e a nota sai pelo valor pago.

| Rota | O que faz |
|---|---|
| `GET /v1/coupons` | os cupons, com `state` (`active`, `inactive`, `scheduled`, `expired`, `exhausted`), `redemptions` (usos que valem), `paid_redemptions` e `discount_given_cents` (desconto dado em cobranças pagas) |
| `POST /v1/coupons` | `{code, description?, kind: percent\|fixed, percent? (0,01 a 100, duas casas), amount_cents?, duration: once\|repeating\|forever, duration_charges? (2 a 120, só em repeating), for_monthly?, for_annual?, valid_from?, valid_until? (dias AAAA-MM-DD, inclusive, horário de Brasília), max_redemptions?, active?, plan_codes? (vazio = todos)}`. `409 DUP-COUPON`, `422 VAL-COUPON` |
| `GET /v1/coupons/{id}` | o cupom e `uses`: escritório, assinatura, quando usou, `released_at` (uso devolvido), cobranças com desconto e desconto dado |
| `PATCH /v1/coupons/{id}` | muda descrição, ativo, validade, limite de usos, ciclos e planos. **O código, o desconto e a duração não mudam** (`422 COUPON-IMMUTABLE`): para outra regra, crie outro cupom e desative este |

Regras:
- **Duração:** `once` = só a primeira cobrança; `repeating` = as N primeiras (a primeira conta); `forever` = todas, enquanto a assinatura durar. No anual, cada cobrança é um ano. A regra vale como foi contratada: desativar ou vencer o cupom depois **não tira o desconto de quem já usou**.
- **Mínimo:** a cobrança é zero ou pelo menos R$ 1,00: o que sobraria entre R$ 0,01 e R$ 0,99 é cobrado como R$ 1,00.
- **Cobrança de valor zero (29/12/2026, migration 025):** percentual de 100%, ou valor fixo igual ou maior que o preço. A fatura nasce `paid` com `paid_cents` 0 e sem `mp_payment_id`; **nada vai ao Mercado Pago e nenhuma NFS-e é criada**; a licença segue ao Tramo como num pagamento e o cliente recebe o e-mail `free_period`. A próxima cobrança sai no vencimento seguinte, por link (nenhum cartão foi informado). Vale também na renovação e para qualquer tipo de fatura; a venda de pacote extra ainda não gera fatura, e a regra valerá quando existir.
- **Um uso por escritório.** A contratação que nunca foi paga (trocada por outra, vencida ou cancelada antes de pagar) **devolve o uso**. A desistência em 7 dias devolve o dinheiro, não o uso.
- **Nos e-mails de renovação** (`renewal_invoice`, migration 015; o `renewal_auto_notice` não sai mais desde a 026): com desconto, um parágrafo diz o cupom, o desconto e o valor do plano; na **primeira** renovação depois de o desconto acabar, outro avisa que o valor volta ao preço do plano (para o cliente não achar que foi reajuste). Variáveis novas para quem edita o modelo: `desconto`, `cupom`, `valor_sem_desconto` e `cupom_terminou` (vazias quando não se aplicam). Modelo já editado no painel não foi trocado; o de fábrica ("Restaurar o padrão") já tem os parágrafos.
- **Na cobrança:** `principal_cents` já vem com o desconto, `discount_cents` guarda o desconto e `coupon_id` o cupom. A assinatura guarda o preço de tabela (`price_cents`), o cupom e quantas cobranças já tiveram desconto. Multa e juros de atraso, parcelas, estorno do anual e desistência são calculados sobre o que foi cobrado (com desconto).

### Regras de dinheiro que valem na API

- O período pago começa **no fim do teste grátis**, se o Sócio assina antes dele acabar; senão, no dia do pagamento. As renovações caem sempre no mesmo dia (mês a mês ou ano a ano) e o período é contíguo.
- Multa de 2% e juros de 1% ao mês (proporcional aos dias) **só** em renovação vencida, em qualquer forma de pagamento. A nota fiscal sai pelo **valor pago**, com a multa, os juros de atraso e os juros do parcelamento (a confirmar com o contador: `docs/cobranca/DECISOES-PENDENTES.md`).
- Arrependimento de 7 dias na **primeira** compra: devolve tudo e encerra na hora (mensal ou anual). Depois disso, mensal cancela no fim do período pago, sem devolução; anual devolve o saldo dos meses não iniciados menos a multa de 20% e o acesso vai até o fim do último mês iniciado (a mesma conta de `POST /v1/simulacoes/devolucao-anual`).
- Cupom: o desconto entra antes do link; a nota e os estornos seguem o valor pago (seção Cupons acima).
- Mudança de plano (publicação nova): **ganho** vale na hora (`license.updated`); **perda ou preço maior** só na primeira renovação depois do aviso e dos dias de aviso, e só se o e-mail de aviso saiu; **preço menor** na próxima renovação, sem aviso; `keep_existing` não mexe em quem já assina.
- Quem paga uma fatura atrasada de uma assinatura **encerrada por falta de pagamento** é reativado e **recomeça no dia do pagamento** (que passa a ser a data-base): os meses parados não são cobrados e as outras cobranças em aberto são canceladas. A multa e os juros da fatura paga continuam valendo. Assinatura só suspensa (ainda não encerrada) mantém o período da fatura. *(Resposta do Pedro, 24/12/2026.)*
- **Nota depois do pagamento (migration 032):** com `tax_auto_issue` desligado (padrão), a nota nasce com `awaiting_command` e a etapa `waiting`; `POST /tax-invoices/{id}/retry` a libera. Ligado, o agendador cria sozinho.
- **E-mails do link e da nota (migration 033):** o agendador manda `payment_link` (link mais novo da primeira cobrança, ainda sem pagamento; um por link) e `tax_issued` (nota já na prefeitura ou registrada à mão, com número; um por nota). Nota só criada no Bling não gera e-mail.
- **Pedido de teste a cada pagamento (migration 032):** só na homologação, com o Bling no ambiente de homologação e `bling.order_on_payment` ligado (padrão). A etapa `bling_orders` do agendador cria o pedido no contato de teste, com o valor pago; na dúvida sobre a resposta do Bling, não repete.
- **Nome do escritório:** `POST /v1/clientes/nome` (assinada) quando muda no app, e a busca de uso acerta o que tiver ficado para trás. Nunca cria cliente.
- **Nota fiscal:** é criada no Bling e **não** vai para a prefeitura (Receita): o campo `send_to_city` da integração vem desligado (migration 017), e a nota fica marcada `sent_to_city: false`.

**Conferência dos pagamentos:** além do aviso do Mercado Pago, o agendador consulta lá as cobranças em aberto dos últimos 60 dias de `reconcile_hours` em `reconcile_hours` (Configurações, 1 a 24; padrão 1). Três falhas seguidas do Mercado Pago encerram a rodada.

### Notas fiscais no painel (`/v1/tax-invoices`, migration 024)

| Rota | O que faz |
|---|---|
| `GET /v1/tax-invoices?stage=&q=` | as 200 notas mais novas e a contagem por situação: `to_create`, `to_send` (criada no Bling, falta a prefeitura), `sent`, `failed`, `review`, `canceled` |
| `POST /v1/tax-invoices/{id}/retry` | põe de novo na fila a nota que falhou e fecha a pendência dela |
| `POST /v1/tax-invoices/{id}/external` | `{number}`: registra a nota que já foi emitida direto no Bling (nada é enviado) |
| `POST /v1/tax-invoices/{id}/refresh` | pergunta ao Bling como a nota está |
| `POST /v1/tax-invoices/{id}/send` | **emissão de verdade**: envia à prefeitura. Desligado de fábrica: só com `manual_send` = `sim` na integração Nota fiscal, e o valor máximo do ambiente também vale |

- O Bling não avisa quando alguém envia ou cancela a nota por lá: a etapa `tax_checked` do agendador confere uma vez por dia.
- A leitura usa o campo `situacao` (0 pendente, 1 e 2 emitida, 3 cancelada), pela documentação. **Falta conferir com uma nota de verdade.** Outro valor não muda nada aqui.
- Cada cobrança da assinatura traz `checkout_sent_at` e `tax`: são os quatro passos do painel (Mercado Pago, pagamento, nota no Bling, NFS-e enviada).


## Exemplo completo (curl)

```bash
H=https://<domínio>/admin-api/v1          # local: http://127.0.0.1:9300/admin-api/v1
TOKEN=$(curl -s $H/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"seu.usuario","password":"..."}' | jq -r .data.token)
AUTH="Authorization: Bearer $TOKEN"; JSON='Content-Type: application/json'

curl -s $H/plans -H "$AUTH" -d '{"code":"teste","name":"Plano de teste"}' -H "$JSON"
curl -s -X PATCH $H/plans/teste/draft -H "$AUTH" -H "$JSON" -d '{
  "prices":{"monthly":5000,"annual":50000},
  "resources":[{"key":"max_users","value":3},{"key":"max_guests_client","value":1},
               {"key":"max_guests_builder","value":0},{"key":"storage_gb","value":5}]}'
curl -s $H/plans/teste/draft/impact -H "$AUTH"
curl -s -X POST $H/plans/teste/draft/publish -H "$AUTH" -H "$JSON" -d '{"notice_days":30}'
```

## Usuários do painel

**No dia a dia, pelo painel** (Sistema → Usuários, migration 016): criar, gerar senha temporária, mudar o nome, desativar e reativar. Todos os usuários podem tudo (não há perfis).

| Rota | O que faz |
|---|---|
| `GET /v1/users` | login, nome, `active`, `must_change_password` (ainda com a senha temporária), último acesso, quem criou e `is_me` |
| `POST /v1/users` | `{username, display_name}` → `{user, temporary_password}`. A senha temporária (16 caracteres, forte) **só aparece nesta resposta**; no banco fica o hash e na auditoria nunca. `409 DUP-USER`, `422 VAL-USER` |
| `POST /v1/users/{id}/reset-password` | outra senha temporária (para quem esqueceu): derruba as sessões da pessoa e pede a troca no próximo acesso. A própria senha não (`422 USER-SELF`: use `POST /v1/auth/password`) |
| `PATCH /v1/users/{id}` | `{display_name?, active?}`. Desativar derruba as sessões e impede o login (que responde como senha errada, sem dizer o motivo); ninguém desativa a si mesmo (`422 USER-SELF`). O login não muda |

**Senha temporária:** quem entra com ela recebe `must_change_password: true` no login e em `GET /v1/auth/me`; até trocar (`POST /v1/auth/password`), as outras rotas respondem `403 PASSWORD-CHANGE-REQUIRED`. O painel mostra só a tela de troca e, depois, segue para onde a pessoa ia.

## Confirmação em duas etapas (migration 028)

Além da senha, um código de 6 números que aparece no celular (TOTP, RFC 6238: Google Authenticator, Microsoft Authenticator, Authy). Cada pessoa liga a sua em "Senha e duas etapas", no rodapé do menu. **Publicar não muda a entrada de ninguém.** Em Usuários, "Exigir de todos" obriga quem falta a ligar no próximo acesso; só consegue exigir quem já usa.

| Rota | O que faz |
|---|---|
| `POST /v1/auth/login` | para quem usa, responde `{two_factor_required: true, ticket}` no lugar da sessão. O bilhete vale 5 minutos e uma vez |
| `POST /v1/auth/login/code` | `{ticket, code}` → a mesma resposta do login. `401 CODE-INVALID`, `401 TICKET-EXPIRED` (volte à senha), `429 THROTTLED` |
| `GET /v1/auth/two-factor` | `enabled`, `enabled_at`, `recovery_left`, `required` |
| `POST /v1/auth/two-factor/setup` | `{password}` → `{secret, uri}` (`uri` é o conteúdo do QR). Vale 15 minutos |
| `POST /v1/auth/two-factor/confirm` | `{code}` → liga, devolve 8 `recovery_codes` (só nesta resposta) e encerra as outras sessões da pessoa |
| `POST /v1/auth/two-factor/recovery-codes` | `{code}` → 8 códigos novos; os antigos deixam de valer |
| `POST /v1/auth/two-factor/disable` | `{password, code}`. `422 TWO-FACTOR-POLICY` se o painel exige de todos |
| `GET/PUT /v1/users/two-factor-policy` | `{required}`. `422 TWO-FACTOR-FIRST` para quem ainda não usa |
| `POST /v1/users/{id}/reset-two-factor` | para quem perdeu o celular: desliga e derruba as sessões. A própria não (`422 USER-SELF`) |

- **Quem ainda não ligou, com a exigência ativa:** `must_setup_two_factor: true` no login e no `/auth/me`; as outras rotas respondem `403 TWO-FACTOR-SETUP-REQUIRED`.
- **Segurança:** segredo cifrado no banco com a `ADMIN_TOKEN_KEY`, códigos de reserva só em hash com chave, cada código vale uma vez, tolerância de 30 segundos para o relógio do celular, 5 códigos errados por 15 minutos por usuário e 10 por 5 minutos por IP (código certo não conta). O QR é desenhado no navegador, sem serviço externo.
- **Se a `ADMIN_TOKEN_KEY` mudar,** os códigos param de ser conferidos (`503 TWO-FACTOR-KEY`). A saída é a linha de comando abaixo.
- **Ninguém consegue entrar** (celular e códigos de reserva perdidos, sem outro usuário), no servidor: `docker compose exec -T admin /app/TramoAdmin --reset-two-factor maria`.

Bateria: `api/baterias/segundo-fator.cjs`.

## Levar os planos da homologação para a produção (migration 024)

1. No painel da **produção**, `POST /v1/catalog/receive-code` gera um código de uso único (30 minutos; só o hash fica no banco).
2. No da **homologação**, `POST /v1/catalog/transfer` (`{code, plans, texts, apply}`) fala com a produção de servidor a servidor, por https. `apply: false` é a prévia: a produção faz tudo e desfaz a transação.
3. A produção recebe em `POST /v1/catalog/receive` (sem sessão: vale o código).

Vai a versão publicada (ou o rascunho, se nunca foi publicada) e chega como **rascunho**: publicar é feito na produção. Nome, ordem, SKU e planos do pacote valem na hora. SKU de simulação (`SIM-`) e SKU já usado por outro plano não vão, com aviso. Não vão: cupons, parcelamento, configurações, integrações, a escolha do teste grátis e o "à venda" de plano que já existe. Os dois servidores precisam estar na mesma versão (senão `TRANSFER-VERSION` ou `TRANSFER-REFUSED`). Homologação só envia e produção só recebe.

## Armazenamento e backup (`/v1/backup`, migrations 018, 019, 037 e 039)

Cada **tipo de dado** (`database`, `files`, `redis`) tem a sua regra: ligado ou não, frequência (`daily`, `weekly`, `monthly`), destino (ou só no servidor) e dias de retenção no servidor e no destino. Os **destinos** (`sftp`, `ftps`, `b2`) são cadastrados à parte, em `/v1/backup/destinations`, e reaproveitados entre os tipos. A senha de cada um vai cifrada com a `BLING_TOKEN_KEY` e nunca volta pela API.

O `deploy/servidor/backup.sh` usa dois modos de linha de comando, só de dentro do servidor:

- `TramoAdmin --backup-config`: linhas `CFG chave=valor`, **com os segredos decifrados**. `item.<tipo>.due` diz se a frequência pede uma cópia agora (só conta a que deu certo);
- `TramoAdmin --backup-report`: lê o resultado de um tipo da entrada padrão e grava em `backup_runs`. Com destino escolhido, cópia que não saiu do servidor conta como falha. A falha manda o e-mail `backup_failed` na hora (sem passar pela fila, porque o agendador não roda com a cobrança desligada).

**Pedidos ao servidor** (migration 037, `AdminBackupRequestU`): o painel não tem acesso ao Docker. Ele grava o pedido em `backup_requests` e cria um arquivo vazio na pasta dividida com o servidor (`[backup] requests_dir`); o `deploy/servidor/pedidos.sh` o atende em poucos segundos e devolve o resultado.

- `POST /backup/destinations/test`: testa o destino como está na tela (grava e apaga um arquivo pequeno). Devolve o `id` do pedido; a situação sai em `GET /backup/requests/{id}`. **Um destino só se grava se os mesmos dados, com a mesma senha, passaram no teste nos últimos 30 minutos** (`BACKUP-TEST-REQUIRED`); mudar só o nome não pede teste. A senha do pedido é apagada quando o teste termina.
- **FTP com TLS e certificado próprio** (migration 039): muita hospedagem usa certificado que nenhuma autoridade reconhece. O teste para nele e o pedido traz `certificate` (`pin`, `sha256`, `name`, `until`); a pessoa compara, confirma e testa de novo com `cert_pin`, que fica gravado no destino. Só esse certificado é aceito depois (`curl --pinnedpubkey`, no `backup-enviar.sh`); se o servidor o trocar, o envio falha e pede nova confirmação. O tipo `ftps` usa o `curl` do servidor; SFTP e B2, o `rclone`.
- `POST /backup/items/{item}/run`: copia um tipo agora, com a regra gravada, mesmo que esteja desligado. O andamento vem em `items[].request`. Pedido não atendido em 3 minutos vira falha.
- `TramoAdmin --backup-request` (linhas `REQ chave=valor`, **com o segredo** no teste) e `--backup-request-done`: só para o `pedidos.sh`.
- Sem a pasta (fora do servidor ou publicação antiga): `BACKUP-HOST-OFF`, e o painel desliga os botões.

A senha do zip continua sendo definida no TramoServices (arquivo `.backup-senha` no servidor). Sem ela nada é enviado para fora.

## Monitor e alertas (`/v1/monitor`, migration 027)

Confere a saúde e a segurança do ambiente e avisa por e-mail. Não depende da cobrança: em produção, com ela desligada, o monitor vale do mesmo jeito.

| Quem confere | Quando | O quê |
|---|---|---|
| Servidor (`deploy/servidor/monitor.sh`, por `TramoAdmin --monitor-report`) | a cada 3 minutos | programas, reinícios do `vigia.sh`, endereço público, disco, memória, certificado, reinício pendente, firewall, fail2ban, atualizações, senha no SSH, portas abertas, erros, senhas erradas e pedidos barrados na API do Tramo |
| Painel (um fio próprio desta API) | a cada minuto | senhas erradas no painel, avisos falsos do Mercado Pago, e-mails e planos que não saíram, rotina da cobrança, backup, servidor que parou de informar e a auditoria |

- **Leitura e alerta:** cada item é uma linha em `monitor_checks`. O que sai do normal abre **um** alerta em `monitor_alerts`, que fecha sozinho quando o item volta. Os itens que oscilam (programas, memória, portas) só alertam na segunda leitura ruim seguida. O que o servidor não deixa conferir fica como `unknown`, sem alerta.
- **E-mail** (modelo `monitor_alert`): na abertura, quando piora para crítico, a cada `repeat_hours` enquanto um crítico continuar aberto e na volta ao normal. "Estou ciente" (`/ack`) para os lembretes. Se o envio falha, tenta de novo em 10 minutos; o motivo aparece no painel.
- **Bloqueio automático do endereço** (migration 036, `AdminLoginBlockU`): o IP que soma `login_block_after` tentativas recusadas (20) em uma hora não entra no painel por `login_block_hours` (24). Aviso `event.login_blocked`, mesmo com as ações sensíveis desligadas. Nunca bloqueia endereço interno nem um de onde alguém entrou nos últimos 30 dias (`login_ip_blockable`). Vale só para entrar: quem já está dentro continua, e o app tem os limites dele. As tentativas durante o bloqueio contam em `hits`, sem ir para a auditoria. `POST /blocks/release` com `{ip}` libera e recomeça a conta.
- **Abas Desempenho e Redis:** vêm de outro programa, o `api/medidor`. Daqui sai só o passe (`GET /monitor/pass`, 12 horas, assinado com `[medidor] secret`).
- **Limite do disco:** de 50% a 95% em produção; nos outros ambientes, a partir de 1%, para testar o alerta (migration 035).
- **Código do celular errado várias vezes:** alerta crítico, porque quem chegou até ali acertou a senha. No máximo um por hora.
- **Ações sensíveis:** usuário criado, reativado ou com a senha redefinida, confirmação em duas etapas desligada ou com a regra alterada, código de reserva usado, credencial exibida ou alterada, destino de backup ou armazenamento trocado, e entrada depois de 5 ou mais senhas erradas. Vão para o histórico e são avisadas uma vez.
- **`--monitor-report`** devolve linhas `MAIL chave=valor` com a conta de envio, **com a senha**. O `monitor.sh` a guarda em `.monitor/conta` (só o dono lê) para avisar quando esta API estiver fora do ar.
- `[monitor]` no `default.ini`: `enabled`, `interval_seconds` e `grace_minutes` (depois de subir, quanto esperar antes de dizer que algo parou).
- Históricos com mais de 180 dias são apagados.

## Uso do sistema e contatos (`/v1/usage`, migration 029)

A cada `usage.sync_minutes` (60) o painel busca na API do app o retrato de cada escritório (`POST /api/v1/integration/metrics`, assinado com o par da licença; o endereço é o de `license_webhook.url` com `/metrics`, ou `usage.metrics_url`) e leva a margem do armazenamento e o espaço do teste grátis. A vista `office_overview` é a única regra de fase, onde parou, interesse e saúde; a função `usage_checkout` (migration 030) é a do nível na tela da assinatura e a `contact_json` (031), o formato de um contato. As regras aparecem ao usuário em `painel/src/components/ComoLer.tsx`. Não depende da cobrança. Regras e telas: [docs/METRICAS.md](../../docs/METRICAS.md). Bateria: `api/baterias/metricas.cjs`.

## Arquivos dos clientes (`/v1/storage`, migration 020)

O padrão é o disco do servidor (`mode: disk`). O armazenamento externo (`provider` `r2`, `b2` ou `s3`) é gravado com `PUT /v1/storage` (`endpoint`, `bucket`, `prefix`, `key_id`, `secret`, `region`); a chave vai cifrada e nunca volta. `POST /v1/storage/check` pede o teste (grava, lê, lista e apaga um arquivo); o resultado aparece em `check` no `GET`.

`POST /v1/storage/transfers` com `direction`: `to_external` (exige teste bom; o modo passa a `external` na hora e os arquivos novos já vão para lá), `to_disk`, `delete_disk` e `delete_external` (só depois de uma cópia sem falha no sentido certo). `can` no `GET` diz o que é permitido. Enquanto houver arquivos só no externo, endereço, bucket e pasta não mudam.

Quem executa é a **tramo-api** (`TramoStorageSyncU`), que chama `POST /admin-api/v1/integration/armazenamento` a cada 15 segundos (assinada com o par `INTEGRATION_*`, não depende da cobrança e responde 404 no nginx). Ela lê nos dois lugares, grava no escolhido e informa contagem, teste e andamento. Bateria: `api/baterias/arquivos.cjs` (ambiente descartável com S3 de teste).

## Criar usuário pela linha de comando (o primeiro de um servidor novo)

O primeiro usuário de um servidor nasce na linha de comando (depois, os outros pelo painel), com a **senha lida da entrada padrão** (nunca como argumento, para não ficar no histórico nem na lista de processos). A senha precisa ter de 12 a 128 caracteres, com minúscula, maiúscula, número e símbolo, e não pode conter o nome do usuário nem ser comum.

```bash
# VPS (a partir de /opt/tramo/<hml|prd>):
read -rs -p "Senha: " S; echo
printf '%s\n' "$S" | docker compose exec -T admin /app/TramoAdmin --create-user maria --display "Maria Silva"
unset S
# trocar a senha de quem esqueceu (derruba as sessões abertas):
read -rs -p "Senha nova: " S; echo
printf '%s\n' "$S" | docker compose exec -T admin /app/TramoAdmin --reset-password maria
unset S
```

No compose local, o nome do serviço também é `admin`. Se um usuário errar a senha várias vezes e ficar bloqueado, o bloqueio é em memória e passa em 15 minutos (ou reiniciando o container).

## Configuração (variáveis de ambiente)

Os padrões estão em `config/default.ini`; qualquer chave se sobrepõe com `APP_<SEÇÃO>__<CHAVE>` (maiúsculas, `.` vira `__`). **Valor vazio em variável de ambiente não sobrepõe nada.** Segredo nunca vai no `.ini` nem no repositório.

| Variável | Para quê | Padrão |
|---|---|---|
| `APP_DATABASE__HOST` / `__PORT` / `__DATABASE` | Postgres | `localhost` / `5436` / `tramo_admin` |
| `APP_DATABASE__USERNAME` / `__PASSWORD` | papel `tramo_admin` | senha: sem padrão |
| `APP_DATABASE__POOL__MAX` | conexões (a API admin é de pouco tráfego) | `10` |
| `APP_ADMIN__CORS_ORIGINS` | origens do front, separadas por vírgula, com `https://` | nenhuma |
| `APP_ADMIN__SWAGGER_ENABLED` | liga o Swagger e a página `/admin-api/swagger/` | `false` (homologação: `true`) |
| `APP_ADMIN__SWAGGER_HOST` | domínio que o "Try it out" usa (sem `https://`) | o do pedido |
| `APP_ADMIN__SWAGGER_HTTPS` | o "Try it out" chama por https | `false` local; `true` no compose da VPS |
| `APP_ADMIN__SESSION_IDLE_MINUTES` / `SESSION_MAX_HOURS` | validade da sessão | `120` / `12` |
| `APP_BILLING__PROVIDER_MODE` | `simulated` liga a cobrança simulada (só fora de produção); qualquer outro valor deixa a cobrança desligada | `simulated` |
| `APP_INTEGRATION__APP_KEY` / `__SECRET` / `__SECRET_PREVIOUS` | chave e segredo com que o Tramo assina os pedidos (o antigo vale durante a troca) | vazios (rotas respondem `503 INTEGRATION-OFF`) |
| `APP_LICENSE_WEBHOOK__URL` / `__APP_KEY` / `__SECRET` / `__TIMEOUT_SECONDS` | para onde vai a licença e com que chave assinar | vazios (os eventos ficam na fila) / `10` |
| `APP_LICENSE_WEBHOOK__CATALOG_URL` | para onde vai o catálogo de planos | vazio = o endereço da licença com `/catalog` no lugar de `/license` |
| `APP_MERCADOPAGO__WEBHOOK_SECRET` | segredo dos avisos do Mercado Pago | vazio (`503 NOT-CONFIGURED`) |
| `APP_SCHEDULER__ENABLED` / `__INTERVAL_SECONDS` | o agendador (desligue nos testes para rodar só pela bateria) | `true` / `60` |
| `APP_MANAGEMENT__FRONT_URL` / `__LINK_TTL_MINUTES` / `__SESSION_MINUTES` | tela de gestão do Sócio e validade do link e da sessão | vazio / `5` / `120` |

Na VPS, quem preenche isso é o `deploy/servidor/compose.yml`, a partir do `.env` do ambiente (`ADMIN_DB_PASSWORD`, `ADMIN_SWAGGER_ENABLED`, `ADMIN_CORS_ORIGINS`). **Os segredos da cobrança (`INTEGRATION_*`, `LICENSE_WEBHOOK_*`, `MP_WEBHOOK_SECRET`) só existem no `.env` do servidor, nunca em arquivo do repositório.** Em produção a cobrança fica desligada (`503 BILLING-OFF`) até a Etapa 5; na homologação ela é simulada. O `aplicar.sh` cria o papel e o banco `tramo_admin` (`deploy/servidor/admin-banco.sql`) antes de subir a API.

## Rodar e testar

```powershell
# local, no compose do Tramo (sobe o Postgres junto):
cd api\tramo-api
docker compose up -d --build admin
# 1ª vez: criar o papel e o banco (comando no comentário do serviço "admin" do docker-compose.yml) e o primeiro usuário.
# Para subir só a admin sem tocar nos outros containers: docker compose up -d --build --no-deps admin
# A senha do papel é ADMIN_DB_PASSWORD, no .env da tramo-api (fora do repositório). O container conecta como "tramo_admin", nunca como superusuário.
# A porta 9300 é a mesma do iniciar-local (Postman): com o container no ar, pare-o antes (docker compose stop admin).

# compilar:
api\tramo-admin\build.cmd                 # Linux64 Release (o container)
api\tramo-admin\build.cmd Win64 Debug     # roda no Windows: bin\Win64\Debug\TramoAdmin.exe -daemon

# a bateria do catálogo (323 verificações):
$env:ADMIN_USER='usuario'; $env:ADMIN_PASS='...'
$env:APP_ADMIN__CORS_ORIGINS='http://localhost:5173'    # o servidor sob teste precisa disso para a prova do CORS
node api\baterias\admin.cjs

# a bateria das assinaturas (390 verificações): o servidor sobe com o agendador desligado e com as chaves de teste
# (ver o cabeçalho de api\baterias\admin-assinaturas.cjs e api\baterias\README.md)
node api\baterias\admin-assinaturas.cjs
```

As baterias criam planos de teste (`bt-...` e `as-...`) que **não se apagam** (versão publicada é imutável de propósito): rode só em desenvolvimento, nunca na homologação. A do catálogo troca a senha do usuário de teste e volta para a mesma; a das assinaturas **apaga todos os clientes, assinaturas, faturas e filas** do banco no começo (ponto de partida limpo).

## Postman

Em [postman/](postman/): a coleção `Tramo-Admin.postman_collection.json` (14 pastas, 78 pedidos, cada um com testes), o ambiente `Tramo-Admin-local.postman_environment.json` e o script `iniciar-local`.

**Caminho mais curto (desenvolvimento, no seu computador):**

1. Com o Docker da `tramo-api` no ar, dê dois cliques em [iniciar-local.cmd](postman/iniciar-local.cmd) (ou: `powershell -ExecutionPolicy Bypass -File api\tramo-admin\postman\iniciar-local.ps1`). Ele sobe a API em `http://127.0.0.1:9300` (usa o `TramoAdmin.exe` já compilado e o banco `tramo_admin`), cria o usuário `postman` do painel com uma senha nova e confere o login. No fim, mostra o caminho de um **ambiente já preenchido** (na pasta temporária, só no seu computador).
2. No Postman: *Import* da coleção e desse ambiente; escolha o ambiente "Tramo Admin (local, preenchido)".
3. Rode **1. Entrar › Login** e siga as pastas, ou rode a coleção inteira (*Run*). Para parar a API: `Get-Process TramoAdmin | Stop-Process`.

**Em outro servidor (homologação):** importe o ambiente `Tramo-Admin-local`, troque `base_url` e preencha `username` e `password`; as pastas assinadas pedem também `integration_key`, `integration_secret` e `mp_webhook_secret` (os valores de `APP_INTEGRATION__APP_KEY`, `APP_INTEGRATION__SECRET` e `APP_MERCADOPAGO__WEBHOOK_SECRET` do servidor). **Os arquivos do repositório não têm segredo**: os valores ficam só no seu Postman.

Rodando a coleção inteira, ela conta o roteiro todo (plano, pacote, cliente, link do Sócio, contratação, pagamento, relógio, agendador, exceção e estorno, cancelamento); o item "14. Terminar" zera as variáveis. As pastas 6, 9 e 11 calculam sozinhas as assinaturas HMAC e do Mercado Pago. Fora do Postman: `npx newman run postman/Tramo-Admin.postman_collection.json -e <ambiente preenchido>` (190 verificações; passou em 16/12/2026 contra a API local no Windows, depois de rodar o `iniciar-local`, com o usuário criado e com ele já existente). Rode só em desenvolvimento: a coleção cria um plano e um pacote que não se apagam, e o item "Regra de parcelamento nova" grava uma regra de verdade (12x, mínimo de R$ 50,00, só de exemplo; sem nenhuma regra o anual só oferece 1 parcela).

## Segurança em poucas linhas

- Senhas com bcrypt (custo 12); o servidor guarda só o hash. O token é aleatório de 32 bytes e **só o SHA-256 dele fica no banco**.
- A mensagem de login errado é a mesma para usuário inexistente e senha errada, e a resposta demora igual nos dois casos.
- Toda escrita grava **quem, quando, de que IP e o quê** em `admin_audit` (só inserção: um gatilho recusa alterar ou apagar). A senha nunca entra no registro.
- Versões publicadas, publicações e a auditoria são imutáveis **no banco**, não só na API.
- O IP vem do `X-Forwarded-For` escrito pelo nginx do host (que **substitui** o que o visitante mandar); o login também passa pelo limite por IP do nginx.
- Sem Swagger em produção; sem cookie; CSP `default-src 'none'` na API.

## Arquivos

`TramoAdmin.dpr` (modos: servidor, `--create-user`, `--reset-password`, `--reset-two-factor`) · `WebModuleU.pas` (rotas, CORS, Swagger) · `Admin*ControllerU.pas` (as rotas) · `AdminCatalogU.pas` (comparação rascunho × publicada, o impacto) · `AdminCalcU.pas` (as contas, puras) · `AdminBillingU.pas` (clientes, link de gestão, contratação, link de pagamento) · `AdminPaymentU.pas` (aviso do Mercado Pago, pagamento, cancelamento, estorno, exceções) · `AdminPlanChangeU.pas` (mudança de plano para quem já assina) · `AdminSchedulerU.pas` (o agendador) · `AdminLicenseU.pas` (a licença e a fila de entrega) · `AdminNotifyU.pas` (fila de e-mails e o envio) · `AdminEmailU.pas` e `AdminEmailControllerU.pas` (os modelos dos e-mails: montagem, validação e as rotas) · `AdminCouponU.pas` e `AdminCouponControllerU.pas` (cupons: a regra, o cadastro e as rotas) · `AdminUsersControllerU.pas` (usuários do painel; a regra fica em `AdminAuthU.pas`) · `AdminIntegrationsU.pas` e `AdminIntegrationsControllerU.pas` (as integrações configuradas pelo painel, por ambiente) · `AdminProviderU.pas` (Mercado Pago, Bling e e-mail: interfaces e simulados) · `AdminBlingU.pas` e `AdminBlingControllerU.pas` (a conexão e a consulta de SKU no Bling de verdade, só leitura) · `AdminMercadoPagoU.pas` (o Mercado Pago de verdade: link, consulta, busca e estorno) · `AdminClockU.pas` (o relógio simulado) · `AdminSettingsU.pas` · `AdminAuthU.pas` · `migrations/` (001 esquema e gatilhos, 002 carga inicial: 30 recursos, Basic/Pro/Premium e os dois pacotes de usuários, tudo em **rascunho e sem preço**; 003 clientes, assinaturas, faturas, filas e as tabelas do simulador; 004 evento do catálogo; 005 `bling_sku` no plano; 006 SKUs por ciclo em `plan_bling_skus` e `invoices.financing_cents`; 007 `provider_tokens` e `provider_oauth_states`, a conexão com o Bling; 008 `email_templates` e o assunto e o HTML guardados em cada e-mail enviado; 009 `integration_*`, as integrações por ambiente; 010 usuários de teste do Mercado Pago; 011 e 012 só textos de ajuda: token conferido e API de Orders; 013 `invoice_checkouts.issuer`, a credencial que criou cada link; 014 cupons: `coupons`, `coupon_plans`, `coupon_redemptions`, o cupom na assinatura e o desconto na cobrança; 015 os e-mails de renovação falam do cupom; 016 usuários pelo painel: senha temporária e troca no primeiro acesso) · `www/` (Swagger UI) · `postman/` (a coleção e o ambiente do Postman, e o `iniciar-local` que sobe a API local) · `docker/Dockerfile`.
