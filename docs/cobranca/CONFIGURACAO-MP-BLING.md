# Configurar o Mercado Pago e o Bling (homologação e produção)

**Para quem vai configurar as contas.** Conferido nas páginas oficiais em 14/12/2026. O que não deu para confirmar está marcado com **(confirmar)**; se a tela for diferente do escrito aqui, vale a tela, e este documento deve ser corrigido.

> **Nunca mande senha, token ou segredo por chat, e-mail ou repositório.** Guarde num cofre de senhas. Eles só vão para o `.env` do servidor, quando a parte que os usa estiver no ar (seção 6).

> **Atualização de 29/12/2026: configure pelo painel, em Começar → Assistente de configuração.** Ele existe na homologação e na produção; cada servidor tem o próprio painel, as próprias credenciais e o próprio assistente. As credenciais do Mercado Pago, do Bling e do e-mail são digitadas ali e ficam cifradas no banco. As variáveis do `.env` citadas abaixo só valem enquanto a integração não for gravada no painel. O servidor de homologação não aceita o ambiente Produção.

## 1. O que dá para fazer agora

| Feito | Tarefa | Onde | Para quê |
|---|---|---|---|
| [ ] | Criar a aplicação e as duas contas de teste | Mercado Pago (seção 3) | testar cobrança |
| [ ] | Guardar o token e a senha das contas de teste no cofre | cofre de senhas | etapa 5 |
| [ ] | Cadastrar a chave Pix na conta real da empresa | Mercado Pago | sem ela o Pix não aparece |
| [ ] | Perguntar ao suporte do Bling (texto na seção 4) | Bling | saber se há como testar a nota |
| [ ] | Conferir plano, certificado A1 e inscrição municipal | Bling (seção 5) | emitir nota em produção |
| [ ] | Levar as perguntas ao contador (seção 5.1) | contador | configurar o serviço na nota |

O que **espera**: cadastrar o endereço dos avisos (webhook) e ligar a conta do Bling. Só fazem sentido quando a `tramo-admin` tiver essas rotas (etapas 5 e 6).

## 2. Endereços de cada ambiente

As rotas abaixo são o **desenho**; passam a existir nas etapas 5 e 6.

| Uso | Homologação | Produção |
|---|---|---|
| Site | `https://homolog.saascontrol.api.br` | `https://<domínio de produção>` (ainda não escolhido) |
| Avisos do Mercado Pago | `…/admin-api/v1/webhooks/mercadopago` | idem, no domínio de produção |
| Retorno da autorização do Bling | `…/admin-api/v1/integracoes/bling/callback` | idem, no domínio de produção |

## 3. Mercado Pago

### 3.1 Homologação

A ideia é usar **uma credencial só**, a da conta de teste que vende. Assinatura não tem credencial de teste própria: o Mercado Pago manda usar a credencial **de produção da conta vendedora de teste**. Como a conta é de teste, não há dinheiro de verdade.

1. Entre em [mercadopago.com.br/developers](https://www.mercadopago.com.br/developers/panel/app) com a **conta da empresa** e abra **Integrações** (Suas integrações).
2. Crie a aplicação `Tramo assinaturas` (criação manual). Se perguntar o produto, escolha Checkout Pro **(confirmar)**.
3. Em **Contas de teste**, clique em **Criar conta de teste**, país **Brasil**, duas vezes:
   - `Tramo vendedor teste`;
   - `Tramo comprador teste` (com saldo fictício).
4. Anote no cofre, de cada uma: usuário, senha e o código de verificação de 6 dígitos.
5. Saia e **entre como o vendedor de teste**. Crie uma aplicação nessa conta.
6. Nela: **Credenciais → Produção → Ativar ambiente de produção**. Preencha setor de atuação e site (`https://homolog.saascontrol.api.br`) e ative.
7. Copie o **Access Token** para o cofre. É o `ADMIN_MP_ACCESS_TOKEN` da homologação.

### 3.2 Avisos (webhook) da homologação — quando a etapa 5 estiver no ar

Ainda na aplicação **do vendedor de teste**:

1. **Webhooks → Configurar notificações**.
2. Preencha a **URL modo produção** (não a de teste: estamos usando a credencial de produção da conta de teste): `https://homolog.saascontrol.api.br/admin-api/v1/webhooks/mercadopago`.
3. Marque os eventos de **pagamentos** (`payment`) e de **assinaturas** (`subscription_preapproval`, `subscription_authorized_payment`).
4. Salve, revele a **assinatura secreta** e guarde. É o `ADMIN_MP_WEBHOOK_SECRET`.

A página oficial se contradiz sobre os avisos de assinatura configurados pelo painel **(confirmar no primeiro teste)**. Se não chegarem, ajustamos no programa.

### 3.2-B Variáveis do servidor (Etapa 5, já no programa)

`ADMIN_MP_MODE=real` (padrão `sim`), `ADMIN_MP_ACCESS_TOKEN` (o Access Token; **só no `.env`**), `ADMIN_MP_WEBHOOK_SECRET` (a assinatura secreta dos avisos), `ADMIN_MP_NOTIFICATION_URL` (o endereço público dos avisos; vazio se não houver) e `ADMIN_MP_RETURN_URL` (para onde o comprador volta). No servidor de homologação os nomes são `MP_MODE`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_NOTIFICATION_URL` e `MP_RETURN_URL`. Credencial que começa com `TEST-` abre o link de teste; sem endereço público, depois de pagar chame `POST /invoices/{id}/reconcile` (Swagger) para a cobrança ser dada como paga.

### 3.3 Como testar o pagamento

Abra o link de pagamento numa **janela anônima**, entrando como o **comprador de teste**.

| Cartão | Número | CVV | Validade |
|---|---|---|---|
| Mastercard | 5480 8328 0103 3311 | 123 | 11/30 |
| Visa | 4235 6477 2802 5682 | 123 | 11/30 |
| American Express | 3753 651535 56885 | 1234 | 11/30 |
| Elo (débito) | 5067 7667 8388 8311 | 123 | 11/30 |

CPF `12345678909`. O **nome do titular** escolhe o resultado: `APRO` aprova, `FUND` sem saldo, `OTHE` recusa, `CONT` fica pendente.

- **Boleto:** só dá para conferir que foi gerado e ficou aguardando pagamento.
- **Pix:** só aparece para vendedor com chave Pix cadastrada. Não sei se a conta de teste aceita chave **(confirmar)**; se não aceitar, o Pix é testado em produção com um valor pequeno e estorno.

### 3.4 Produção

1. Na **conta real da empresa** (CNPJ), confira se o dinheiro cai na conta bancária certa e **cadastre a chave Pix**.
2. **Integrações → Tramo assinaturas → Credenciais → Produção → Ativar ambiente de produção**: setor de atuação e site de produção.
3. Copie o **Access Token** para o cofre.
4. **Webhooks → Configurar notificações → URL modo produção**: o endereço de produção, com os mesmos eventos. Guarde a assinatura secreta (é outra, diferente da homologação).
5. Primeira venda de verdade: um valor pequeno, com cartão próprio, e em seguida o **estorno**. Conferir o aviso, a licença e a nota.

## 3-B. Cadastrar o serviço de cada plano no Bling (antes de cadastrar o plano na Tramo)

O cadastro de plano na Tramo **começa pelo SKU** e só avança se o Bling conhecer o código. Para cada plano ou pacote, cadastre no Bling **um serviço por ciclo** (um mensal e um anual), com o **código** que será o SKU (letras sem acento, números, ponto, hífen, barra ou sublinhado, até 60) e o **tipo Serviço**, com o item da lista de serviços e o ISS certos. O preço cadastrado ali não manda: a nota sai pelo valor pago. A consulta é **somente leitura** e usa a conexão feita em "Conectar ao Bling" (painel, tela de planos). Variáveis do servidor: `ADMIN_BLING_CLIENT_ID`, `ADMIN_BLING_CLIENT_SECRET`, `ADMIN_TOKEN_KEY` (chave que cifra o token no banco: gere uma e guarde fora do git) e `ADMIN_BLING_LOOKUP=real` (o padrão `sim` usa o simulador, SKU começando por `SIM-`). O código de autorização que o Bling devolve vale 30 segundos; o token se renova sozinho e a conexão vence se ficar 30 dias sem uso.

## 4. Bling na homologação

**Não encontrei ambiente de teste para a nota de serviço.** Uma nota criada pela API pode ser um documento fiscal de verdade. Por isso a homologação roda com a **emissão simulada** (`ADMIN_BLING_MODE=simulado`), sem configurar nada no Bling.

Mande ao suporte do Bling:

> Olá. Vamos emitir NFS-e pela API v3 para assinaturas de software. (1) Existe ambiente de homologação para NFS-e pela API? Como testar sem gerar documento fiscal? (2) Qual plano libera a API e a NFS-e? (3) Nosso município emite pelo provedor municipal ou pelo Ambiente Nacional? (4) Quais escopos o aplicativo precisa para contatos e NFS-e?

Se houver ambiente de teste, seguimos a seção 5 numa **segunda aplicação**, `Tramo Admin (homologação)`, com o retorno da homologação.

## 5. Bling na produção

### 5.1 Antes (com o contador)

- [ ] Dados da empresa completos no Bling (razão social, CNPJ, endereço, **inscrição municipal**).
- [ ] **Certificado digital A1** do mesmo CNPJ (e-CNPJ), enviado em **Todas as configurações → Certificado Digital**, opção A1 no servidor, com o arquivo `.pfx` e a senha **(confirmar o caminho)**.
- [ ] Configuração de NFS-e: provedor **municipal ou nacional**; código do serviço; alíquota de ISS; dados de acesso da prefeitura, se pedir.
- [ ] Uma **série de RPS só para as assinaturas**.
- [ ] Perguntas ao contador: qual código de serviço e ISS; no anual, uma nota ou uma por mês; multa e juros entram na nota; até quando dá para cancelar.

### 5.2 Criar o aplicativo

1. Opcional: um usuário só para isso, em **Preferências → Sistema → Usuários → Incluir usuário**, com a permissão **Cadastro de aplicativos**.
2. **Central de Extensões → Área do Integrador → Criar aplicativo**.
3. Visibilidade: uso próprio (privado). Preencha nome `Tramo Admin`, categoria e descrição.
4. **Link de redirecionamento:** `https://<domínio de produção>/admin-api/v1/integracoes/bling/callback`.
5. **Lista de escopos → Adicionar:** produtos (leitura do SKU), **Contatos** e **Pedidos de Venda** (para o pedido de teste, seção 5.4) e notas de serviço (os nomes aparecem na lista). O botão Salvar só libera com pelo menos um. **Mudar os escopos depois derruba a ligação** e exige autorizar de novo.
6. Aba **Informações do app:** copie o **Client Id** e o **Client Secret** para o cofre.

### 5.3 Ligar a conta (quando a etapa 6 estiver no ar)

No painel da `tramo-admin`, **Conectar ao Bling** e autorizar. A autorização precisa ser concluída em 30 segundos. A renovação é automática todo dia; se ficar **30 dias** sem renovar, é preciso conectar de novo.

A primeira nota real é combinada com o contador: valor pequeno, conferir na prefeitura e saber cancelar.

### 5.4 Pedido de teste (sem faturar)

1. No aplicativo do Bling, confira os escopos **Contatos** e **Pedidos de Venda**. Se precisou acrescentar, conecte de novo pelo painel.
2. No painel, passo **Bling** do assistente: escolha o ambiente, conecte, escolha o plano e o ciclo e clique em **Criar pedido de teste**.
3. No Bling, abra o pedido pelo número mostrado. O contato é `TESTE TRAMO - NAO FATURAR`. **Não clique em gerar nota.**
4. De volta ao painel, **Apagar o pedido do Bling**.

O pedido aparece na conta do Bling que foi conectada, mesmo na homologação. O programa cria só o pedido: não gera nota, contas a receber nem movimento de estoque.

**Limites do Bling:** 3 chamadas por segundo e 120.000 por dia, para a conta inteira. Muitos erros seguidos bloqueiam o endereço do servidor. A emissão sempre entra numa fila.

## 6. Onde as credenciais ficam no servidor

Só **depois** que a etapa correspondente estiver no ar. Nomes previstos:

```
ADMIN_MP_MODE=simulado        # simulado | mercadopago
ADMIN_MP_ACCESS_TOKEN=
ADMIN_MP_WEBHOOK_SECRET=
ADMIN_BLING_MODE=simulado     # simulado | bling
ADMIN_BLING_CLIENT_ID=
ADMIN_BLING_CLIENT_SECRET=
```

Na homologação (na produção, troque `hml` por `prd`):

```
plink -t tramo@<ip-da-vps> "sudo nano /opt/tramo/hml/.env"
plink -t tramo@<ip-da-vps> "cd /opt/tramo/hml && sudo docker compose -f compose.yml --env-file .env up -d admin"
```

Homologação e produção **nunca** dividem credencial, segredo nem endereço de avisos.

## 7. Fontes

- Mercado Pago: [credenciais](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/credentials), [contas de teste](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/test/accounts), [cartões de teste](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/test/cards), [teste de assinaturas](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/integration-test), [webhooks](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks)
- Bling: [aplicativos](https://developer.bling.com.br/aplicativos), [API](https://developer.bling.com.br/bling-api), [limites](https://developer.bling.com.br/limites)
- A central de ajuda do Bling recusou a leitura automática: os passos da seção 5.1 não foram conferidos nela.
