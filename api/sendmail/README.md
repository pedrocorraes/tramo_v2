# sendmail

> Serviço HTTP de envio de e-mail do Tramo (Node.js + nodemailer): recebe a chave, a string de conexão SMTP, o HTML e o destinatário, e entrega por SMTP. A API (Delphi) o chama pela rede interna do Docker.

Serviço HTTP em **Node.js + nodemailer** que entrega e-mail por SMTP. Existe porque os componentes de e-mail do Delphi deram
problema com o Hotmail/Outlook (lentidão e spam). O serviço recebe, a cada pedido: **a chave de acesso**, **a string de
conexão SMTP**, **o HTML** e **o destinatário**, e devolve o resultado do SMTP. A API do Tramo (Delphi) chama este serviço por
HTTP, na rede interna do Docker.

| | |
|---|---|
| Linguagem | Node.js 24 (mínimo 22), sem framework web: só `node:http` |
| Dependências de produção | **2**, versões exatas: `nodemailer` 10.2.1 e `html-to-text` 10.0.1 (`npm audit`: 0 vulnerabilidades) |
| Imagem | `node:24-alpine`, usuário sem privilégios, sistema de arquivos somente leitura, sem capacidades Linux, ~26 MB de RAM |
| Testes | 36 automáticos + 12 ponta a ponta rodaram em 31/10/2026; **não vieram para `tramo_v2`** (ver "Verificação") |

## Como rodar

Em desenvolvimento ele sobe junto da pilha da API (Docker; não publica porta além de `127.0.0.1:8025` em dev):

```powershell
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build      # API + Postgres + Redis + sendmail + Mailpit
# Caixa de entrada de desenvolvimento: http://127.0.0.1:8026   (nenhum e-mail sai de verdade)
```

Sozinho, para depurar: `cd C:\GitdigitallTI\tramo_v2\api\sendmail; npm ci; $env:SENDMAIL_API_KEY='<32+ caracteres>'; node src/server.js` (escuta em `:8025`; o `ALLOW_PRIVATE_SMTP=true` é preciso para falar com um SMTP local).

Exemplo de chamada (PowerShell):

```powershell
$h = @{ 'X-Api-Key' = $env:SENDMAIL_API_KEY }
$b = @{ smtp = 'smtp://mailpit:1025?tls=none'; to = 'maria@exemplo.com.br'; subject = 'Teste'; html = '<p>Ola</p>'; from = 'Tramo <nao-responda@tramo.local>' } | ConvertTo-Json
Invoke-RestMethod -Uri http://127.0.0.1:8025/v1/send -Method Post -Headers $h -ContentType 'application/json' -Body $b
```

## Configuração

| Variável | Padrão | O que faz |
|---|---|---|
| `SENDMAIL_API_KEY` / `SENDMAIL_API_KEYS` | **obrigatória** | Chave(s) de acesso, ≥ 32 caracteres. O serviço **não sobe** sem ela |
| `PORT` / `HOST` | `8025` / `0.0.0.0` | Onde escuta (no compose, sem porta publicada) |
| `EHLO_NAME` | hostname | Nome dito no EHLO. Use o FQDN do DNS reverso |
| `DKIM_DOMAIN`, `DKIM_SELECTOR`, `DKIM_PRIVATE_KEY` (ou `_FILE`) | — | Assinatura DKIM (`\n` literal vira quebra de linha) |
| `RATE_LIMIT_PER_MIN` | `120` | Envios por minuto por chave |
| `MAX_CONCURRENT_SENDS` | `20` | Envios simultâneos |
| `MAX_RECIPIENTS` / `MAX_HTML_BYTES` / `MAX_BODY_BYTES` | `50` / 1 MB / 1,5 MB | Tetos |
| `ALLOWED_SMTP_PORTS` | `25,465,587,2525` | Lista e/ou faixas (`1024-65535`) |
| `ALLOW_PRIVATE_SMTP` / `ALLOW_INSECURE_SMTP` | `false` / `false` | **Só desenvolvimento**: rede interna; `tls=none` e `verify=false` |
| `SMTP_CONNECTION_TIMEOUT_MS` / `SMTP_GREETING_TIMEOUT_MS` / `SMTP_SOCKET_TIMEOUT_MS` | 10 s / 10 s / 30 s | Prazos |

## Estrutura

```
src/server.js      HTTP (node:http), rotas /v1/send, /v1/verify e /health, chave de API, limites por minuto e de envios simultâneos
src/config.js      lê e valida as variáveis de ambiente (o serviço não sobe sem a chave)
src/smtp-url.js    interpreta a string de conexão (smtps://, smtp://, ?tls=none, ?verify=false)
src/net-guard.js   guarda contra SSRF: resolve o nome uma vez e recusa rede interna, loopback, link-local e portas fora da lista
src/mail.js        monta e entrega a mensagem (nodemailer): texto alternativo, DKIM opcional, Message-ID, IPv4 antes de IPv6
src/errors.js      HttpError com status e código estável
src/log.js         log em linhas JSON, sem senha, chave nem corpo
Dockerfile         duas etapas (npm ci --omit=dev), usuário sem privilégios, sistema de arquivos somente leitura
```

## Como funciona

### Segurança

- **Chave de API fixa**, no cabeçalho `X-Api-Key` ou `Authorization: Bearer`. Mínimo 32 caracteres; a comparação é em tempo
  constante. `SENDMAIL_API_KEYS` aceita **várias chaves separadas por vírgula** para trocar a chave sem parar o serviço (entra
  a nova, atualiza-se quem chama, sai a velha). 20 tentativas com chave errada bloqueiam o IP por 1 minuto.
- **Sem a chave o corpo nem é lido.** Corpo com teto de tamanho, limite por minuto por chave (`RATE_LIMIT_PER_MIN`, padrão 120) e
  limite de envios simultâneos.
- **O serviço conecta no host que o chamador manda; por isso ele não pode virar uma ponte para a rede interna.** Recusa
  loopback, redes privadas, link-local (inclui `169.254.169.254`), CGNAT e reservados; só aceita as portas `25, 465, 587, 2525`.
  O nome é resolvido uma vez e a conexão vai para esse IP (sem trocar depois da checagem). Em desenvolvimento, desligue com
  `ALLOW_PRIVATE_SMTP=true` (a pilha de dev já faz isso, para falar com o Mailpit).
- **TLS 1.2 ou superior e certificado validado**, por padrão. `tls=none` e `verify=false` ficam desligados em produção.
- **Segredos nunca vão para o log nem para a resposta.** O log registra só host, porta, usuário, domínio do destinatário, tempo e
  código; a senha é apagada de qualquer mensagem de erro. Cabeçalho injetado por quebra de linha (`Bcc:` no assunto) é recusado.
- Cuidado: **a string de conexão contém a senha do SMTP e trafega no corpo do pedido.** Mantenha este serviço **sem porta
  pública** (no compose, só a rede interna alcança) e a chave fora do repositório (`.env`).

### Entregabilidade: Hotmail/Outlook (a causa raiz quase nunca é a linguagem)

O serviço faz o que está ao alcance do código: TLS atual, **IPv4 antes de IPv6** (IPv6 quebrado na VPS é causa comum de envio
lento), versão em texto junto do HTML, `Message-ID` no domínio do remetente, nome de EHLO configurável, DKIM opcional e sem
cabeçalho que denuncia a biblioteca. O resto depende da **infraestrutura de e-mail**; para cair na caixa de entrada:

1. **Prefira um relay autenticado** (Amazon SES, Brevo, SendGrid, Mailgun, Google Workspace, Microsoft 365) a enviar direto da
   VPS. IP de VPS tem reputação ruim, a porta 25 costuma ser bloqueada pelo provedor e o Hotmail é o mais rígido. Com relay, a
   string de conexão é a do provedor e o serviço só entrega.
2. **SPF**: o domínio do remetente autoriza o servidor que envia (`v=spf1 include:... -all`).
3. **DKIM**: assinatura do domínio. Se o provedor assina por você, ótimo; se enviar direto, configure `DKIM_DOMAIN`,
   `DKIM_SELECTOR` e `DKIM_PRIVATE_KEY` (o serviço assina só quando o remetente é desse domínio) e publique a chave pública no DNS.
4. **DMARC**: comece com `v=DMARC1; p=none; rua=mailto:...` e endureça depois. O `From` deve estar no domínio do SPF/DKIM.
5. **Envio direto da VPS**: o DNS reverso (PTR) do IP deve devolver um nome completo e esse nome deve ser o `EHLO_NAME`.
   O serviço avisa no log (`ehlo_not_fqdn`) se o EHLO não for um nome completo.
6. Registre o IP/domínio no **Microsoft SNDS** e no **JMRP** (programa de reclamações da Microsoft); aqueça o volume aos poucos;
   evite encurtadores de link e imagens pesadas; mantenha `From` e assunto coerentes e um endereço de resposta real.
7. Teste com um destino real do Hotmail e confira o cabeçalho `Authentication-Results` (SPF/DKIM/DMARC `pass`).

Nenhum serviço garante caixa de entrada; a lista acima é o que a Microsoft avalia.

## Contratos

### Enviar e verificar

```http
POST /v1/send
X-Api-Key: <chave fixa>            (ou  Authorization: Bearer <chave>)
Content-Type: application/json

{
  "smtp":    "smtps://usuario:senha@smtp.exemplo.com:465",
  "to":      "pessoa@dominio.com",
  "subject": "Redefinir sua senha",
  "html":    "<h1>Olá</h1><p>Clique <a href=\"https://app/reset?t=abc\">aqui</a>.</p>",
  "from":    "Tramo <nao-responda@seudominio.com.br>"
}
```

| Campo | Obrigatório | Descrição |
|---|---|---|
| `smtp` | sim | String de conexão (abaixo) |
| `to` | sim | Um e-mail ou lista (até 50). Aceita `"Nome <a@b.com>"` |
| `subject` | sim | Até 250 caracteres, sem quebra de linha |
| `html` | sim | Corpo em HTML (até 1 MB). **O texto alternativo é gerado sozinho** a partir dele |
| `from` | não* | Remetente. *Se faltar, usa o usuário do SMTP, desde que seja um e-mail |
| `text` | não | Texto alternativo próprio (substitui o gerado) |
| `replyTo` | não | Endereço de resposta |

Resposta de sucesso (`200`): `{ "ok": true, "requestId", "messageId", "accepted": [...], "rejected": [...], "response": "250 ...", "ms": 412 }`.
Erro: `{ "ok": false, "requestId", "error": { "code", "message", "smtpResponse"? } }`.

Outras rotas: `GET /health` (sem chave) e **`POST /v1/verify`** com `{ "smtp": "..." }`, que abre a conexão, negocia TLS e
autentica **sem enviar nada**. Use para testar uma string de conexão nova.

### Códigos de erro

| HTTP | `code` | Quando |
|---|---|---|
| 400 | `BAD_JSON`, `BAD_SMTP`, `BAD_RECIPIENT`, `BAD_SUBJECT`, `BAD_HTML`, `FROM_REQUIRED`, `TOO_MANY_RECIPIENTS` | Pedido inválido (nada foi enviado) |
| 400 | `BLOCKED_HOST` | O SMTP aponta para rede interna/loopback/metadados de nuvem (SSRF) |
| 400 | `INSECURE_NOT_ALLOWED` | `tls=none` ou `verify=false` com `ALLOW_INSECURE_SMTP` desligado |
| 401 | `AUTH_REQUIRED` | Chave ausente ou errada |
| 413 / 415 | `TOO_LARGE` / `UNSUPPORTED_MEDIA_TYPE` | Corpo grande demais / não é JSON |
| 422 | `SMTP_REJECTED` | O servidor SMTP recusou a mensagem ou o destinatário (veja `smtpResponse`) |
| 429 | `RATE_LIMIT`, `TOO_MANY_FAILURES` | Limite por minuto / chave errada demais (cabeçalho `Retry-After`) |
| 502 | `SMTP_AUTH`, `SMTP_CONNECT`, `SMTP_TLS`, `SMTP_DNS`, `SMTP_TEMPORARY`, `SMTP_ERROR` | Falha do servidor SMTP ou do caminho até ele |
| 503 | `BUSY` | Envios simultâneos demais (`Retry-After`) |
| 504 | `SMTP_TIMEOUT` | O servidor SMTP não respondeu a tempo |

`SMTP_TEMPORARY` (4xx) costuma ser lista cinza ou limite de reputação: **tentar de novo mais tarde**. Não há fila nem
reenvio automático dentro do serviço; quem chama decide.

### A string de conexão

```
smtps://usuario:senha@host:465            TLS direto (porta padrão 465)
smtp://usuario:senha@host:587             STARTTLS obrigatório (porta padrão 587)
smtp://usuario:senha@host:587?tls=none    sem TLS      (só com ALLOW_INSECURE_SMTP=true; desenvolvimento)
...?verify=false                          aceita certificado inválido (idem)
```

**Usuário e senha seguem o formato de URL**: caracteres especiais viram `%XX`. Os que mais dão problema: `/` = `%2F`,
`#` = `%23`, `?` = `%3F`, `:` = `%3A`, `%` = `%25`, `@` = `%40` (um `@` solto na senha também é aceito). Para codificar:

```powershell
[uri]::EscapeDataString('minha/senha#forte?')          # PowerShell  -> minha%2Fsenha%23forte%3F
```
```js
encodeURIComponent('minha/senha#forte?')               // Node
```

Exemplos de provedores: Gmail/Google Workspace `smtp://conta%40dominio.com:SENHA_DE_APP@smtp.gmail.com:587`; Microsoft 365
`smtp://conta%40dominio.com:SENHA@smtp.office365.com:587`; Amazon SES `smtps://USUARIO_SMTP:SENHA_SMTP@email-smtp.sa-east-1.amazonaws.com:465`.

## Verificação

```powershell
curl http://127.0.0.1:8025/health                 # sem chave; responde 200 se o serviço está de pé
# testar uma string de conexão nova SEM enviar nada (abre a conexão, negocia TLS e autentica):
Invoke-RestMethod -Uri http://127.0.0.1:8025/v1/verify -Method Post -Headers $h -ContentType 'application/json' -Body (@{ smtp = '<sua string>' } | ConvertTo-Json)
```

Em dev, mande o exemplo de "Como rodar" e confira a mensagem em `http://127.0.0.1:8026` (Mailpit).

**Histórico:** 36 testes automáticos (13 unitários, 23 de integração com um servidor SMTP de verdade) e 12 ponta a ponta com os containers reais rodaram em 31/10/2026, todos passando. Eles **não vieram para `tramo_v2`** (a pasta foi enxugada para o que roda); continuam em `C:\GitdigitallTI\tramo\backend\sendmail\tests` enquanto essa pasta existir.

## Limites e pendências

- **Sem fila e sem reenvio**: a chamada é síncrona e devolve o resultado do SMTP; quem chama trata `429`, `503` e `SMTP_TEMPORARY`.
- **Sem tratamento de devolução (bounce)** e sem anexos. Todos os destinatários vão em `to` (sem `cc`/`bcc`).
- Uma conexão SMTP por envio (sem reaproveitar): simples e correto; se o volume crescer, dá para fazer pool por string de conexão.
- Limites por minuto e bloqueio de IP ficam na memória do processo (uma instância).
