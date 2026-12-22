# Cobrança da assinatura: plano técnico

**Revisão 04, 16/12/2026. Desenho; nada implementado.** As regras estão em [REGRAS-DE-NEGOCIO.md](REGRAS-DE-NEGOCIO.md).

O que mudou desde a revisão 03: a API passa a se chamar **`tramo-admin`**; as telas são feitas por um **desenvolvedor front**, separado, e a API ganha **Swagger na homologação**; o Mercado Pago entra por **adaptador direto**; a migration do Tramo é a **015 ou depois**; as respostas do Pedro (11A, 11B, 11C) estão nas regras.

## 1. Visão geral

```
                    link temporário                     cobra / avisa
  app Tramo ──────────────────────────►  tramo-admin  ◄──────────────► Mercado Pago
      │                                   │    ▲    │
      ▼            licença (webhook)      │    │    └──────────────► Bling (NFS-e)
  tramo-api ◄─────────────────────────────┘    │
      └──── cliente, link, consultas ──────────┘
   banco do Tramo                        banco tramo_admin
```

O front (telas de assinatura e painel administrativo) é outro projeto e fala só com a `tramo-admin`.

| Assunto | tramo-admin (nova) | tramo-api |
|---|---|---|
| Planos, preços, pacotes, parcelamento, multa e juros | sim | não |
| Assinaturas, faturas, estornos, notas | sim | não |
| Mercado Pago, Bling, agendador de cobrança, e-mails de cobrança | sim | não |
| Telas de assinatura e painel administrativo | só a API (o front é outro projeto) | só o botão |
| Licença, limites, teste, tolerância, somente leitura | informa os fatos | aplica |
| Recursos e limites de cada plano | cadastra e versiona | aplica o que veio na licença |
| Quais recursos existem (chaves no código) | lista para escolher | define |
| Aceite dos termos no cadastro, exportação, exclusão, armazenamento usado | não | sim |

Volta a valer o que está em `app/CLAUDE.md` §7: o Tramo não guarda dado de cobrança. A "plataforma" é a `tramo-admin`. A integração segue o contrato v1 (`C:\GitdigitallTI\tramo\tramo_contrato_licencas.md`).

## 2. A API nova: `api/tramo-admin`

- Delphi (DMVCFramework + Framework, Linux64), porta **9300** (a `tramo-api` usa 9100 e a auditoria, 9200), no molde de `tramo-api` e `tramo-audit`. Projeto com `TramoAdmin.dpr`, `WebModuleU`, middleware, controllers, `migrations/`, `config/default.ini`, `docker/Dockerfile` e `build.cmd` (com `check-ascii.cjs` e `check-framework.cjs`).
- Banco próprio `tramo_admin` no mesmo Postgres, com usuário sem acesso ao banco do Tramo e migrations próprias (começam em `001`, aplicadas pelo Migrate e conferidas pelo `lint-migrations.cjs`). Nenhuma consulta entre os dois bancos.
- Rotas sob `/admin-api/v1/…`, o que deixa `/admin/` livre para as telas do front. Mesmo envelope da `tramo-api`: `{success,data}` e `{success:false,error,code,request_id}`.
- Container próprio (serviço `admin` no compose) e subdomínio da homologação. Entra no `deploy/` e no TramoDeploy (compilar e empacotar a imagem `tramo-admin`).
- **Sem telas embutidas.** Um desenvolvedor front faz as telas contra a API. O contrato dele é o Swagger mais um `README.md` na pasta da API (endereço, como entrar, botão Authorize, formato de erro, exemplos).

### Acesso e Swagger

- Tabelas `admin_users`, `admin_sessions`, `admin_audit`. Senha em bcrypt e limite de tentativas (base: `AuditUsersU.pas`).
- `POST /auth/login` devolve um token Bearer (só o hash fica guardado); `logout`, `me` e trocar senha. Bearer, para o front usar de outra origem; CORS por `ADMIN_CORS_ORIGINS`.
- Usuários criados por comando (`TramoAdmin --create-user nome`), nunca com senha em arquivo.
- **Swagger:** `/admin-api/swagger.json` e a tela em `/admin-api/swagger/`, com `TMVCSwaggerMiddleware` (como no SaaSControl do Framework, usado só como referência de código). Cada rota com resumo, respostas e autenticação, e uma classe por corpo de pedido para o "Try it out" mostrar os campos. Ligado por configuração: **sim na homologação, não em produção**.

### Rotas

| Grupo | Quem chama | Rotas |
|---|---|---|
| Integração | servidor do Tramo, assinado | `POST /clientes`, `POST /sessoes-gestao`, `GET /licencas/{office}`, `GET /cobrancas/{office}`, `GET /notas-fiscais/{office}` |
| Gestão | Sócio, pela sessão do link | catálogo, contratar, assinatura atual, pacotes, trocar plano, cancelar, cobranças, notas |
| Administração | equipe, com login próprio | recursos; planos e versões (rascunho, editar, publicar, retirar); preços; parcelamento; configurações; dados da empresa; impacto de uma publicação; exceções |
| Simulações | front e Pedro, para conferir | `POST /simulacoes/…` (as contas da seção "Contas") |
| Avisos | Mercado Pago | `POST /webhooks/mercadopago` |
| Integrações | administrador | `GET/POST /integracoes/bling/…` (conectar, escolher serviço e série), `/integracoes/bling/callback`, teste do Mercado Pago |

### Dados

| Tabela | Guarda |
|---|---|
| `customers` | id do escritório no Tramo, dados fiscais, id do contato no Bling |
| `resources` | recursos que o Tramo sabe controlar: chave, nome, tipo (função ou limite) |
| `plans` | código, nome, ordem, à venda, é o plano do teste. Pacotes seguem o mesmo modelo de versões |
| `plan_versions` | número, situação (rascunho, publicada, retirada), quem publicou e quando |
| `plan_version_resources`, `plan_version_prices` | recursos e limites; preço por ciclo |
| `publications`, `scheduled_changes` | política escolhida e dias de aviso; troca marcada por assinatura, avisada, aplicada ou cancelada |
| `installment_rules` | máximo de parcelas, parcela mínima, com data de início |
| `settings` | multa, juros, multa do anual, dias de aviso, aviso mínimo e dias dos lembretes |
| `company` | razão social, CNPJ, e-mails, encarregado de dados |
| `subscriptions`, `subscription_items` | `plan_version_id` e preço contratado, ciclo, meio, parcelas, período, situação, pacotes |
| `invoices`, `refunds` | principal, multa, juros, vencimento, ids do MP |
| `tax_invoices` | série e número do RPS, id no Bling, situação, link |
| `contract_acceptances` | condições aceitas na contratação (versão, data) |
| `provider_events` | avisos recebidos |
| `license_outbox` | eventos de licença a entregar, tentativas, resposta |
| `provider_tokens` | tokens do Bling, cifrados |
| `admin_users`, `admin_sessions`, `admin_audit` | acesso e alterações no painel |

Uma assinatura viva por escritório (índice único). `mp_payment_id` único. Dinheiro em centavos. **A versão publicada é imutável no banco** (gatilho), não só no código.

**Carga inicial:** as 26 funções e os limites de `app/src/config/plans.ts`, e Basic, Pro e Premium como estão em `api/tramo-api/seed/plan-catalog.sql` (2, 5 e 10 usuários; convidados cliente/construtor: 0/0, 2/0 e 2/1), sem preço. O catálogo do SaaSControl tem outros números e não é usado.

**Regra em configuração:** tudo o que o Pedro pode querer ajustar (dias de aviso e lembretes, multa, juros, multa do anual, parcelas, preços, recursos, limites, "manter quem já assina") fica em `settings`, `installment_rules` e versões de plano, para que um ajuste seja uma atualização e não uma mudança de código. A lista do que ainda exige programação está em [REGRAS-DE-NEGOCIO.md](REGRAS-DE-NEGOCIO.md), seção 9.

### Contas

Numa unit pura (`AdminCalcU`), sem banco nem rede, e expostas em `POST /simulacoes/…`:

- parcelas = o menor entre o máximo e (total ÷ parcela mínima), nunca menos que 1;
- proporcional; multa de 2% e juros de 1% ao mês, pro rata; devolução do anual menos 20%;
- reajuste: primeira renovação a partir de publicação + aviso (no anual, o fim dos 12 meses); aviso mínimo 15, padrão 30, com lista de lembretes.

### Agendador

Cobranças de renovação (10 dias antes, para Pix, boleto e parcelado), avisos e aplicação das mudanças de plano, lembretes e atraso, entrega da `license_outbox`, emissão e acompanhamento das notas, renovação do token do Bling, conciliação diária com o MP. Fora de produção, uma rota roda o agendador "numa data", para testar vencimentos.

### Cadastro de planos, licença e reajuste

**Cadastrar.** O administrador edita um rascunho (cópia da versão atual), marca os recursos, define limites e preços e publica. **Versão publicada é imutável**: corrigir é publicar outra.

**Vender.** A assinatura aponta para a versão publicada e copia o preço. A licença leva a "foto": código, nome e número da versão, `resources` (funções e limites), `users_total` e `storage_gb_total` já somados com pacotes, e validade.

**Publicar um reajuste.**
1. O painel mostra o impacto: quantas assinaturas, diferença de valor, quem ficaria acima de um limite menor.
2. O administrador escolhe: aplicar na renovação (padrão) ou manter quem já assina; dias de aviso (padrão 30, mínimo 15; o Pedro está avaliando 90, e por ser configuração a troca não muda código).
3. Publica. Clientes novos passam a comprar a versão nova.
4. **Ganhos** (recurso novo, limite maior): a tesouraria manda `license.updated` na hora, sem mexer no preço.
5. **Preço maior e perdas:** cria uma `scheduled_change` por assinatura, com `effective_at` = primeira renovação a partir de hoje + aviso (no anual, o fim dos 12 meses), e manda o e-mail. Os lembretes seguem a lista de dias configurada.
6. No vencimento marcado: troca a versão, gera a cobrança com o preço novo e envia a licença nova. No cartão recorrente, `PUT /preapproval/{id}` com o valor novo **antes** da data da cobrança.

**Provar antes:** quando o MP passa a cobrar o valor alterado e se um aumento exige nova autorização do pagador. Se exigir, o reajuste no cartão passa a ser assinatura nova com cancelamento da antiga.

**Casos de borda:** publicação nova substitui mudança ainda não aplicada; cancelamento ou troca de plano pelo cliente descarta a mudança agendada; aviso que não cabe antes da renovação empurra para a seguinte; falha no e-mail segura a aplicação.

## 3. Integração com o Tramo

- Assinatura nos dois sentidos: `X-App-Key`, `X-Timestamp`, `X-Signature = HMAC-SHA256(segredo, timestamp + "." + corpo)`; recusa com mais de 5 minutos. Chaves diferentes para teste e produção.
- **Licença:** eventos `license.created|updated|renewed|past_due|suspended|canceled|reactivated`, sempre com a licença completa. `event_id` único; o Tramo descarta evento mais antigo que o último aplicado. Gravado na `license_outbox` na mesma transação da mudança; reenvio em 1 min, 5 min, 30 min, 2 h e 6 h, por até 72 h.
- **Link de gestão:** o Sócio clica em "Assinar"; a `tramo-api` chama `POST /sessoes-gestao` e abre a URL recebida (uso único, poucos minutos). O navegador nunca tem chave de integração. **A combinar com o desenvolvedor front:** onde o front fica hospedado e como ele troca o código de uso único por uma sessão na API.
- **Catálogo:** a cada publicação (e a cada mudança de nome, ordem, "à venda" ou plano do teste), `catalog.published` leva as versões atuais de todos os planos publicados, com preços, e qual é o plano do teste. O Tramo grava em `plan_catalog`, `plan_features` e `plan_limits` (usados no teste, nas licenças manuais e nas mensagens "disponível no plano X") e devolve em `GET /api/v1/plans`. **Feito.** Pacotes ainda não vão no evento (Etapa 7).
- **Muda o contrato v1** em três pontos:
  - a licença ganha `plan_version` e `resources`, e `plan` deixa de se limitar a `basic|pro|premium` (o contrato dizia que as funções ficavam só no Tramo);
  - existe o evento `catalog.published`;
  - o pedido do link leva usuários ativos e armazenamento usado, para recusar plano menor que a equipe (o contrato dizia que o uso não saía do Tramo).
- **Conferência:** a `tramo-api` consulta `GET /licencas/{office}` quando o Sócio entra com a licença perto de vencer ou vencida.

### Como a licença se comporta no Tramo

| Licença | `plan_resolve` hoje |
|---|---|
| sem linha | teste contado de `offices.created_at`; acabou, somente leitura |
| `canceled` ou `suspended` | somente leitura na hora |
| `past_due` | 7 dias, depois somente leitura |
| `active` vencida | 7 dias, depois somente leitura |

- `license.canceled` só é enviado **no fim do período pago**; antes disso a licença segue `active`.
- `valid_until` é o fim do último período pago.
- Assinatura no cartão durante o teste: ajuste em `plan_resolve` para o teste continuar até o fim, limitando os convites às vagas contratadas.

## 4. O que muda no Tramo

- **Numeração:** a `014` já é a versão de 13/12 da V1 (Blocos 37 e 54 a 62). A mudança da cobrança entrou na **`015`** (feita em 16/12/2026); a `016` é do catálogo (feita em 16/12/2026); o próximo bloco do Pedro será a `017`.
- Conteúdo da migration: aplicar licença recebida (`license_events`, função `SECURITY DEFINER` no schema `app`), coluna `office_licenses.managed_by` para proteger as duas permanentes, ajuste do `plan_resolve`, aceite dos termos, retenção.
- **Recursos por licença:** `office_licenses` ganha `plan_version` e `resources` (jsonb). `plan_resolve` passa a usar os da licença e, sem eles, o catálogo. Os gatilhos `guard_plan_feature_insert`, o limite de convidados e `GET /me/plan` consultam essa função, então não mudam.
- **Planos livres:** remover as restrições que só aceitam `basic|pro|premium` em `office_licenses`, `plan_features`, `plan_limits` e `plan_settings.trial_plan`.
- **App:** `config/plans.ts` continua com as chaves e os nomes, mas qual plano tem o quê passa a vir da API (hoje a lista fixa é usada em cerca de vinte arquivos, para os cadeados e a página de planos).
- **A conferir:** o banco trava a criação em 8 funções; nas outras, verificar se a trava é só de tela antes de vender combinações novas. O painel avisa quando um plano de ordem maior não tiver algo que o menor tem.
- Rotas: `POST /api/v1/integration/license` e `/catalog` (assinadas, sem usuário) e a do link de gestão (só owner).
- App: botão "Assinar / Gerenciar" em `Settings.tsx` (aba Assinatura), `Plans.tsx` e `LicenseNotice.tsx`.
- Licença `manual`: o Tramo não oferece o link e ignora eventos para ela.
- **Não muda nas etapas 0 a 3:** a `tramo-api` só é tocada na etapa 4.

## 5. Mercado Pago

**Adaptador direto dentro da `tramo-admin`**, atrás de uma interface (há uma versão simulada para os testes). O código de checkout e estorno de `Framework/apps/payments/server/MpClientServiceU.pas` serve de base; o serviço de pagamentos pronto **não** serve, porque não tem assinatura recorrente (`preapproval`). Provado em 14/12: o Delphi em Linux chama o Mercado Pago e o Bling por HTTPS (`THTTPClient`) dentro da imagem da API.

| Necessidade | Como |
|---|---|
| Renovação automática no cartão | `preapproval` sem plano, `status: pending`, redirecionando ao `init_point` |
| Pix, boleto, anual parcelado, proporcional | `POST /v1/orders` (Checkout Pro, API de Orders desde 20/12/2026; a de Preferences será descontinuada); `config.payment_method.max_installments` recebe o máximo calculado |
| Mudar valor ou cancelar | `PUT /preapproval/{id}` |
| Estorno total ou parcial | `POST /v1/payments/{id}/refunds` com `X-Idempotency-Key` |
| Multa, juros, pacotes, parcela mínima | a API de cobrança calcula |

- Só redirecionamento: nenhum dado de cartão passa por nós.
- O pagador do cartão precisa usar o e-mail de `payer_email`.
- Webhooks `subscription_preapproval`, `subscription_authorized_payment`, `payment`; responder em até 22 s. Endereço: `/admin-api/v1/webhooks/mercadopago`.
- `x-signature`: HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`. **Visto em resumo de busca; confirmar.**
- **Homologação:** uma credencial só, a da conta vendedora de teste (assinatura não tem credencial de teste própria); os avisos vão na "URL modo produção" dessa conta. Passo a passo em [CONFIGURACAO-MP-BLING.md](CONFIGURACAO-MP-BLING.md).

## 6. Bling (NFS-e)

Lido na especificação oficial (base `https://api.bling.com.br/Api/v3`), também atrás de uma interface com versão simulada:

| Passo | Chamada |
|---|---|
| Achar ou criar o cliente | `GET /contatos?numeroDocumento=`, `POST /contatos` |
| Criar a nota | `POST /nfse` (`numeroRPS`, `serie`, `contato`, `servicos[codigo, descricao, valor]`; opcional `tributacaoIbsCbs`, `reterISS`) |
| Enviar | `POST /nfse/{id}/enviar` |
| Acompanhar | `GET /nfse/{id}`: `situacao` 0 pendente, 1 emitida, 2 disponível para consulta, 3 cancelada; `link`, `codigoVerificacao` |
| Cancelar | `POST /nfse/{id}/cancelar` (`codigoMotivo` 1 erro, 2 não prestado, 9 outros) |
| Configuração | `GET/PUT /nfse/configuracoes` |

- **OAuth2 (authorization code):** o código vale 30 s; o refresh token, 30 dias. Sem renovação nesse prazo, o dono da conta precisa autorizar de novo. O agendador renova todo dia. A página avisa que o token opaco está em desuso: usar JWT.
- **Limites:** 3 chamadas por segundo e 120.000 por dia, por conta; excesso pode bloquear o IP. Emissão sempre em fila.
- **Sem webhook de NFS-e** na lista oficial: acompanhar por consulta.
- **Não encontrei ambiente de teste.** Confirmar com o Bling antes; um teste pode gerar documento fiscal verdadeiro.
- **Sem chave de idempotência:** reservar o número do RPS antes de chamar; se a resposta se perder, procurar a nota por ele antes de tentar de novo. Usar uma série só das assinaturas.
- A central de ajuda do Bling recusou a leitura automática: requisitos de certificado, município e plano da conta **não foram verificados**.

### Vínculo das integrações

- **Dados da empresa** (razão social, CNPJ, e-mails, encarregado) ficam em `company`. Dados fiscais ficam no Bling; conta recebedora, no Mercado Pago.
- **Mercado Pago:** uma credencial e o segredo dos avisos, em `.env` (`ADMIN_MP_MODE`, `ADMIN_MP_ACCESS_TOKEN`, `ADMIN_MP_WEBHOOK_SECRET`); rota de teste da conexão.
- **Bling:** um aplicativo; `ADMIN_BLING_MODE`, `ADMIN_BLING_CLIENT_ID` e `ADMIN_BLING_CLIENT_SECRET` em `.env`. A rota "Conectar" faz a autorização (retorno em `/admin-api/v1/integracoes/bling/callback`) e guarda os tokens cifrados. O administrador escolhe o serviço (lido de `GET /nfse/configuracoes`) para planos e pacotes e a série de RPS.
- Com uma chave só e sem ambiente de teste conhecido no Bling, a homologação roda com a **emissão simulada** (`ADMIN_BLING_MODE`); a primeira nota real é combinada com o contador.

## 7. O que garante a venda

1. O preço e o número de parcelas saem do servidor.
2. Licença só muda com pagamento **consultado na API do MP**.
3. Assinaturas dos avisos conferidas; aviso repetido não muda nada.
4. Valor e `external_reference` conferidos; divergência gera alerta.
5. Conciliação diária; cobrança anulada perde a validade; pagamento em dobro é marcado para estorno.
6. Limites e somente leitura travados no banco do Tramo.
7. Falha na nota não desfaz a venda: fica pendente no painel.

## 8. Promessas das políticas (lado do Tramo)

| Promessa | Hoje | Fazer |
|---|---|---|
| Exportar os dados | só impressão em PDF de algumas telas | ZIP com CSV e arquivos, só owner, funciona em somente leitura |
| Aceite dos textos | links `href="#"` em `Register.tsx` e `TeamInvite.tsx`, sem registro | páginas versionadas e registro |
| Registros de acesso por 6 meses | logger roda por tamanho; nginx do `web` com `access_log off` | log no nginx do host, rotação de 6 meses (em todas as APIs) |
| Cópia de segurança cifrada | `deploy/servidor/backup.sh` sem cifra, 14 dias | cifrar; incluir o banco `tramo_admin` |
| Excluir o escritório | não existe | lista dos vencidos (contrato encerrado há 30 dias; teste sem assinatura há 90, com aviso antes) e script no servidor, com confirmação |
| Limite de armazenamento | não existe | medir e travar no envio, antes de vender pacote de GB |

## 9. Ordem das entregas

| Etapa | Entrega | Depende de |
|---|---|---|
| 0 | Documentos (revisão 04) e pauta da conversa com o Pedro | nada |
| 1 | API no ar na homologação, com login e Swagger; deploy (compose, `aplicar.sh`, `backup.sh`, `env.modelo`, nginx `/admin-api/`, TramoDeploy) | nada |
| 2 | Recursos, planos versionados, preços, parcelamento, configurações, reajuste e as contas; `README` para o front | nada |
| 3 | Assinaturas, faturas, agendador e licença, com Mercado Pago e Bling **simulados** (**feita em 16/12/2026**: migration 003,  com 375 verificações; falta o deploy na homologação) | etapa 2 |
| 4 | Integração com o Tramo (botão "Assinar", licença, limites por licença, migration 015) (**API feita em 16/12/2026**: migration 015, rota da licença e link de gestão, 85 verificações; **`catalog.published` feito em 16/12/2026** (migration 016 do Tramo, 004 da tramo-admin, `GET /plans`); faltam o app, o teste grátis com cartão e a conferência pela API) | etapa 3 |
| 5 | Mercado Pago de verdade, em modo de teste | credencial de teste |
| 6 | NFS-e pelo Bling | autorização na conta e dúvidas do contador |
| 7 | Pacotes, troca de plano, armazenamento; aceite dos termos, exportação e exclusão | etapas 4 e 5; advogado para os textos |

As etapas 1 e 2 são as que o desenvolvedor front precisa para começar. Produção fica fora deste plano.

**Provas com conta de teste** (nas etapas 5 e 6): assinatura anual; adiar a primeira cobrança; quando o novo valor vale; juros e máximo de parcelas no Checkout Pro; estorno parcial de parcelado e prazo; Pix, boleto e `external_reference`; Bling: ambiente de teste, JWT, campos exigidos pelo município. O HTTPS saindo do container já foi provado em 14/12.

## 10. Verificação

- Compila em Win64 e Linux64; `lint-migrations.cjs` e fontes ASCII.
- Bateria nova `api/baterias/admin.cjs`, local (`docker compose up -d admin`):
  - login, bloqueio por tentativas, rota sem token = 401, CORS;
  - versão publicada não muda; rascunho copia a versão atual; auditoria gravada;
  - os exemplos das seções 3 e 5 das regras (R$ 30,00, R$ 102,33, R$ 640, 9 parcelas, reajuste de 10/04), mais fevereiro, ano bissexto e 90 dias;
  - o `swagger.json` lista todas as rotas; Swagger desligado = 404.
- Telas do Swagger abertas no navegador: entrar, Authorize e um "Try it out" de escrita.
- Um caso com data fixa para cada regra, incluindo dias 7 e 8, mês de 28 dias, ano bissexto e parcela mínima.
- Reajuste: versão publicada não muda; preço antigo mantido até a data; aviso que não cabe empurra para o ciclo seguinte; anual só na renovação; publicação repetida; escritórios em versões diferentes veem recursos diferentes; limite menor não desliga ninguém.
- Bateria com Mercado Pago, Bling e Tramo simulados: aviso repetido e fora de ordem, pagamento em dobro, valor divergente, assinatura falsa, sessão de outro escritório, licença permanente intocada, resposta perdida na emissão da nota, Tramo fora do ar durante a entrega.
- Homologação: deploy pelo TramoDeploy, `/admin-api/health`, Swagger e o primeiro usuário do desenvolvedor front; conferir que o app, a API e a auditoria seguem no ar. Com conta de teste do MP (cartões `APRO` e `FUND`, CPF `12345678909`).
- Regressão do Tramo (quando a etapa 4 tocar nele): baterias atuais, `security-sweep`, `lint-migrations`, `tsc --noEmit -p tsconfig.app.json`, `npm run build`.

## Fontes

- Mercado Pago: [assinaturas](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview), [gestão](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/subscription-management), [webhooks](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks), [preferências](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/create-payment-preference)
- Bling: [referência](https://developer.bling.com.br/referencia), [aplicativos e OAuth](https://developer.bling.com.br/aplicativos), [limites](https://developer.bling.com.br/limites), [webhooks](https://developer.bling.com.br/webhooks)
