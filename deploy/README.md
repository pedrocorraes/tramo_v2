# deploy

Como o Tramo sobe para a VPS, em dois ambientes:
- **Homologação (`hml`):** onde cada versão é conferida primeiro.
- **Produção (`prd`):** só recebe uma versão que já passou pela homologação.

Os dois podem ficar na mesma VPS ou em VPS separadas: muda só o `.env` de cada um.

| Pasta | O quê |
|---|---|
| `TramoDeploy/` | O app Delphi (VCL, Win64) que monta, envia e aplica as versões. Pede a senha da VPS a cada operação e não a grava |
| `local/montar-pacote.ps1` | Monta o pacote de uma versão no Windows: compila a API, o painel de auditoria e a API administrativa (Linux64), faz o build do front, monta as imagens e as comprime |
| `imagens/web/` | A imagem do front: o `dist` do Vite num nginx sem root, mais o painel administrativo em `/painel/`, que também repassa `/api/` para a API, `/auditoria/` para o painel e `/admin-api/` para a API administrativa, e entrega a CSP |
| `servidor/` | O que vai para a VPS: `compose.yml`, `aplicar.sh`, `backup.sh`, `vigia.sh`, `monitor.sh`, `medidor.sh`, `pedidos.sh`, `admin-banco.sql`, `configurar-nginx.sh`, `preparar-vps.sh`, o modelo do nginx e o `env.modelo` |

## Como fica a VPS

```
/opt/tramo/hml/   compose.yml  .env  aplicar.sh  backup.sh  admin-banco.sql  init/  seed/  pacotes/  backups/  RELEASES
/opt/tramo/prd/   (o mesmo)
nginx do host:    homolog.<dominio> → 127.0.0.1:8081    app.<dominio> → 127.0.0.1:8082    (TLS pelo certbot)
```

- **Isolamento:** cada ambiente é um projeto do compose (`tramo-hml` e `tramo-prd`), com o próprio Postgres, Redis, volume de arquivos, rede e segredos.
- **Portas:** o Postgres, o Redis, a API e o e-mail não publicam porta nenhuma. Só o `web` publica, e só em `127.0.0.1`, para o nginx do host.
- **Um endereço só:** o front e a API ficam no mesmo endereço (`https://<dominio>/` e `https://<dominio>/api/`), então não há CORS. A mesma imagem do front serve aos dois ambientes.
- **E-mail da homologação:** vai para o Mailpit, em `https://<dominio>/mailpit/`, com a senha de `MAILPIT_UI_AUTH`. Nenhum e-mail sai de verdade.
- **Memória:** cada programa tem um teto (`mem_limit` no `compose.yml`; `MEM_API`, `MEM_ADMIN` etc. no `.env` mudam). Quem passa dele é encerrado e volta sozinho, sem derrubar os outros. O Postgres não tem teto e é o último a ser encerrado se a memória do servidor acabar.
- **Programa travado:** o `vigia.sh` roda a cada minuto e reinicia quem está no ar sem responder por duas conferências seguidas, no máximo 3 vezes por hora. Não mexe no Postgres nem no Redis, e fica parado durante a troca de versão. O que fez fica em `vigia.log`, na pasta do ambiente.
- **Medidor de desempenho:** container à parte (`api/medidor`) para as abas Desempenho e Redis. O `medidor.sh` roda a cada minuto e só diz a ele qual container é de qual programa. O `MEDIDOR_SECRET` nasce sozinho no `aplicar.sh`.
- **Pedidos do painel:** o `pedidos.sh` (cron, a cada minuto, olhando a pasta `pedidos/` a cada 3 segundos) atende "Testar conexão" e "Fazer agora" com os mesmos roteiros do backup de todo dia.
- **Monitor com alertas:** o `monitor.sh` roda a cada 3 minutos, só lê, e manda os números para a API do painel, que decide o que é alerta e avisa por e-mail (painel, Sistema, Monitor e alertas). Se ela não responder em duas leituras seguidas, o aviso sai do próprio script, pelo container de e-mail. `./monitor.sh --mostrar` mostra a leitura sem enviar. Um servidor que cai inteiro não avisa: para isso, só um serviço de fora.
- **Divisão do nginx:**
  - **nginx do host:** TLS, HSTS, o IP real do visitante (`X-Forwarded-For $remote_addr`) e o limite por IP em `/api/v1/auth/` e `/admin-api/v1/auth/`. Ambiente que já existe precisa rodar **Configurar nginx** de novo para ganhar a rota `/admin-api/v1/auth/`;
  - **container `web`:** a CSP, com o hash do `index.html` daquele build. Assim ela nunca fica velha.

## Primeira instalação (assistente)

Compile o app com `deploy\TramoDeploy\build.cmd`, que gera `deploy\TramoDeploy\bin\TramoDeploy.exe`. A primeira instalação numa VPS é feita pelo **assistente de instalação**:
- ele abre sozinho quando nada está configurado;
- depois disso, fica no botão **Assistente de instalação...**, no topo da janela.

O assistente mostra um passo por página, na ordem. O botão **Próximo** só libera quando o passo está feito. O progresso fica gravado: se fechar e abrir de novo, ele continua de onde parou.

| Passo | O que faz |
|---|---|
| 1. Checklist inicial | Escolhe o ambiente e confere o PC.<br>Sempre: pasta do tramo_v2, PuTTY, OpenSSH e curl.<br>Na homologação: Node, Docker Desktop e RAD Studio.<br>Na produção: uma versão aprovada, com o pacote neste PC.<br>Você marca o resto: VPS com Ubuntu 24.04, senha do root, acesso ao DNS, registro A criado, e-mail do certificado e, na produção, o SMTP real. |
| 2. Servidor e impressão digital | Pede o IP e a porta, lê a impressão digital da VPS e espera você aceitar. |
| 3. Usuário do deploy | Entra uma vez como root e cria o usuário (ex.: `tramo`) com sudo. A senha nova vai pelo stdin do `chpasswd`. Se o usuário já existe, só testa. |
| 4. Preparar a VPS | Roda o `preparar-vps.sh`. Se o log mostrar "Could not get lock", espere uns minutos e repita. |
| 5. Domínio e DNS | Domínio, e-mail do certificado e portas. Confere o registro A nos DNS do Google (8.8.8.8) e da Cloudflare (1.1.1.1). |
| 6. Arquivo .env | Gera os segredos e grava o arquivo com permissão 600.<br>Na homologação, mostra a senha do Mailpit uma única vez.<br>Na produção, pede o SMTP real.<br>Se já existe um `.env` com outro domínio, oferece **Corrigir o domínio no .env**, sem trocar as senhas. |
| 7. Primeiro deploy | Homologação: monta e envia. Produção: promove a versão aprovada. |
| 8. nginx e certificado | Confere o DNS, configura o nginx, pede o certificado (Let's Encrypt) e confere o https. |
| 9. Conferência final e segurança | Confere o DNS e o https, abre o sistema e o Mailpit e bloqueia o login do root pelo SSH (recomendado). |

Para o segundo ambiente, abra o assistente de novo e escolha o outro. Se for a mesma VPS, use **Usar o mesmo servidor** no passo 2: os passos 3 e 4 já aparecem feitos.

- **Guarde uma cópia do `.env` num cofre de senhas.** Sem ele, o banco e os arquivos não abrem. Para copiar: `ssh usuario@vps cat /opt/tramo/hml/.env`.
- **Homologação:** na primeira vez, carrega o catálogo de planos e o conteúdo do sistema (`SEED_INICIAL=1`).
- **Produção:** não carrega o seed (`SEED_INICIAL=0`). Os dados chegam pela carga da Fase 4 (`docs/PENDENCIAS.md`).

## Cada versão nova

1. **Homologação:** na aba Deploy, **Montar e enviar para a Homologação**.
   - O app sugere a versão como `AAAAMMDD-HHMM`.
   - **No Windows:** lint das migrations, compilação, build, CSP, imagens e o pacote em `%LOCALAPPDATA%\TramoDeploy\pacotes\<versão>`.
   - **Na VPS:** envio com conferência do sha256, backup, `docker compose up`, `/api/health` e o registro em `RELEASES`.
2. **Teste na homologação.**
3. **Produção:** escolha o ambiente Produção e clique em **Promover para a PRODUÇÃO**.
   - Só aparecem as versões que subiram bem na homologação, conforme `%APPDATA%\TramoDeploy\historico.ini`.
   - A produção recebe **o mesmo pacote**, sem recompilar.
   - É preciso digitar `PRODUCAO` para confirmar.
   - **Backup antes é obrigatório:** sem backup, o deploy não segue.

## Quando dá errado

- **A saúde não vem:** se `/api/health` não responder 200 em 3 minutos, o `aplicar.sh` volta sozinho para a versão anterior.
- **Migration não se desfaz:** se a versão nova aplicou uma migration, o código volta mas o banco fica adiante. Restaure o backup tirado antes do deploy, em `/opt/tramo/<amb>/backups/`. Os comandos estão no começo do `backup.sh`.
- **Voltar de propósito:** na aba Operação, clique em **Listar versões no servidor**, escolha uma e clique em **Voltar para esta versão**.
- **Ver logs:** na aba Operação, **Ver logs da API** (as últimas 200 linhas). O botão **Conferir o https** testa o DNS e o certificado.
- **Investigar um erro ou lentidão:** use o painel de auditoria (abaixo). É mais fácil que o "Ver logs", não se perde quando o container é recriado e guarda 30 dias.

## Painel de auditoria (`https://<domínio>/auditoria/`)

Cada ambiente tem o seu: o container `audit` lê o log JSON da API (volume `tramo_api_logs`) e guarda num SQLite próprio (volume `tramo_audit_data`). Mostra os erros agrupados com o diagnóstico do banco, as requisições, a lentidão e os pedidos presos. Detalhes: [../api/tramo-audit/README.md](../api/tramo-audit/README.md).

- **Usuários:** aba Operação, **Usuários da auditoria**.
  - Informe os nomes (ex.: `ralph,pedro`); isso **substitui** todos os usuários atuais.
  - O app gera uma senha para cada nome, calcula o hash no PC e grava só o hash (`AUDIT_USERS`) no `.env` do servidor.
  - As senhas aparecem **uma vez só** e vão para a área de transferência: guarde num cofre de senhas.
  - Serve também para ambientes que já têm `.env`.
- **Achar o erro que alguém relatou:** a tela do Tramo mostra "(código xxxxxxxx)" nas falhas do servidor e de rede. Digite esse código na busca do painel: aparecem a requisição e tudo o que o servidor registrou sobre ela, incluindo a causa do erro no banco.
- **Horários:** o painel mostra no horário de Brasília. O log cru (`docker compose logs api`) é UTC.
- **Se o painel não responder,** a API continua no ar. O `aplicar.sh` só avisa ("o painel de auditoria não respondeu"). Veja `docker compose logs audit`.
- **Voltar para uma versão anterior ao painel:** o `aplicar.sh` sobe os outros serviços sem ele.
- **Disco:** cerca de 1 KB por requisição. Requisições normais ficam 7 dias; erros, lentas e avisos, 30 (`AUDIT_RETENTION_OK_DAYS`, `AUDIT_RETENTION_DAYS`). O banco do painel é descartável e fica fora do `backup.sh`.

## API administrativa (`https://<domínio>/admin-api/`)

O container `admin` (`tramo-admin`): planos e pacotes versionados, preços, parcelamento e parâmetros de cobrança; adiante, assinaturas e cobrança. Documentação para quem faz as telas: [../api/tramo-admin/README.md](../api/tramo-admin/README.md).

- **Banco próprio no mesmo Postgres:** `tramo_admin`, com o papel `tramo_admin` (sem superusuário, sem criar banco nem papel). O `aplicar.sh` cria os dois (`admin-banco.sql`, idempotente) antes de subir. O Tramo não enxerga esse banco e a API administrativa não enxerga o do Tramo.
- **`.env`:** `ADMIN_DB_PASSWORD` (o app de deploy gera; em ambiente antigo o `aplicar.sh` cria no primeiro deploy e avisa para guardar o `.env` no cofre), `ADMIN_SWAGGER_ENABLED` (**hml `true`, prd `false`**: em produção as rotas do Swagger nem existem) e `ADMIN_CORS_ORIGINS` (vazio = nenhuma origem; preencha com o endereço do front do painel quando ele existir).
- **Cobrança (Etapa 3, simulada):** `INTEGRATION_APP_KEY` / `INTEGRATION_SECRET` (como a API do Tramo assina os pedidos; desde a Etapa 4 a API do Tramo lê os mesmos valores deste `.env`, sem cópia), `LICENSE_WEBHOOK_URL` (padrão `http://api:9100/api/v1/integration/license`, posto pelo `aplicar.sh`) / `_APP_KEY` / `_SECRET` (para onde a licença é entregue e com que chave; a API do Tramo confere a assinatura com o mesmo par), `MP_WEBHOOK_SECRET` (na homologação é um segredo gerado, que o simulador usa; na Etapa 5 vira o do Mercado Pago) e `MANAGEMENT_FRONT_URL` (Etapa 4). O app de deploy gera os segredos; em ambiente antigo o `aplicar.sh` os cria e avisa. **Em produção a cobrança fica desligada** (`503 BILLING-OFF`); em homologação ela é **simulada** (ninguém é cobrado) e o agendador roda a cada minuto. Para desligar na homologação: `BILLING_PROVIDER_MODE=off` no `.env`. Segredo nunca vai para o repositório.
- **Mercado Pago de verdade (Etapa 5):** começa simulado (`MP_MODE=sim`). Para ligar na homologação, no `.env` da VPS:
  1. `MP_MODE=real`;
  2. `MP_ACCESS_TOKEN=TEST-...`, o Access Token da aplicação de teste (paga com cartão de teste, sem dinheiro de verdade);
  3. no painel do Mercado Pago (Suas integrações > a aplicação > Webhooks), cadastre o endereço de `MP_NOTIFICATION_URL` com o evento "Pagamentos" e copie a "assinatura secreta" para `MP_WEBHOOK_SECRET`, no lugar do segredo do simulador;
  4. rode o `aplicar.sh` de novo (ou `docker compose up -d admin`).

  O `aplicar.sh` preenche `MP_NOTIFICATION_URL` (`https://<domínio>/admin-api/v1/webhooks/mercadopago`) e `MP_RETURN_URL` (`https://<domínio>/`) e avisa se `MP_MODE=real` estiver sem token. Com o aviso chegando, o pagamento é aplicado sozinho; "Conferir pagamento" no painel continua valendo para quando o aviso falhar.
- **Bling (só a consulta de SKU no cadastro de planos; nada é emitido):** `BLING_LOOKUP=sim` (simulador) ou `real` com `BLING_CLIENT_ID` e `BLING_CLIENT_SECRET` do aplicativo do Bling; depois, no painel, "Conectar ao Bling". `BLING_TOKEN_KEY` cifra os tokens do Bling no banco: gerada **uma vez** (app de deploy ou `aplicar.sh`); trocá-la obriga a conectar de novo.
- **Painel administrativo (`https://<domínio>/painel/`):** vai dentro da imagem `tramo-web` (o `montar-pacote.ps1` faz o build do `painel/` com base `/painel/`), com CSP própria, sem cache no `index.html` e `noindex`. Fala com `/admin-api/` no mesmo domínio, então `ADMIN_CORS_ORIGINS` continua vazio. O login é o usuário criado no servidor (abaixo).
- **Backup:** o que se copia é escolhido no painel, em **Armazenamento e backup**, por tipo: banco de dados (os dois bancos, `.env` e `compose.yml`), arquivos dos clientes e Redis; cada um com frequência, destino e retenção. Cada tipo com destino sai no seu zip com senha (`tramo-banco-…`, `tramo-arquivos-…`, `tramo-redis-…`), por `rclone` em container; no servidor fica também o `tramo-copia-…` com tudo da execução, que o TramoServices busca. `backup.sh` sozinho copia o que está na vez; `--tudo`, tudo o que está ligado; `--antes-do-deploy` (usado pelo `aplicar.sh`) garante a cópia local do banco mesmo desligada. No SFTP, a chave do servidor de destino é fixada no primeiro envio (`.backup-known_hosts`). Falha no envio não derruba o backup nem o deploy: aparece no painel e por e-mail. Com os arquivos dos clientes num armazenamento externo (painel), o `backup.sh` baixa de lá, por `rclone`, o que não está no disco; se não conseguir, o backup dos arquivos conta como falha (nunca sai incompleto).
- **Primeiro usuário:** não há cadastro pela API. No servidor: `printf '%s\n' "$SENHA" | docker compose exec -T admin /app/TramoAdmin --create-user nome` (leia a senha com `read -rs`; detalhes no README da API).
- **Se não responder,** o Tramo continua no ar. O `aplicar.sh` só avisa ("a API administrativa não respondeu"). Veja `docker compose logs admin`.
- **Voltar para uma versão anterior à API administrativa:** o `aplicar.sh` sobe os outros serviços sem ela. O banco `tramo_admin` fica como está.

## Segurança do app

- **A senha não fica guardada em lugar nenhum:**
  - vai para o `plink`/`pscp` por `-pwfile`, um arquivo temporário zerado e apagado logo depois;
  - nunca está na linha de comando nem no log;
  - quando há `sudo`, vai pelo stdin.
- **Só conecta no servidor certo:** só se ele apresentar a impressão digital guardada (`-hostkey`). Outro servidor, ou alguém no meio, faz a conexão ser recusada.
- **O que fica no Windows:** os parâmetros em `%APPDATA%\TramoDeploy\ambientes.ini`, sem senha e sem segredo. Os segredos do `.env` só existem na VPS.
- **Validação:** os campos que viram parte de comandos remotos (pasta, domínio, usuário, versão) só aceitam letras, dígitos e `/ . _ -`.

## Pendências

O que falta para a produção de verdade está em [../docs/PENDENCIAS.md](../docs/PENDENCIAS.md), seção 4:
- a escolha da VPS e dos domínios;
- escolher o destino dos backups no painel (hospedagem ou B2) e conferir o primeiro envio;
- o SMTP real;
- o job de arquivos órfãos.
