# baterias

Ferramentas das baterias de regressão da API. Até 28/11/2026 ficavam em `docs/validacao/ferramentas`.

| Arquivo | Para quê |
|---|---|
| `montar-baterias.cjs` | Monta o `verify.cjs` e o `correcoes.cjs` numa pasta de trabalho, a partir do original do v1 (só leitura, em `C:\GitdigitallTI\tramo`) |
| `ajustes-v1-14-11.txt` | As trocas que adaptam a bateria antiga às regras do v1 de 14/11/2026 (migration 011). Formato: `@@ motivo`, o trecho antigo, `==>` e o trecho novo |
| `ajustes-v1-13-12.txt` | As trocas da versão de 13/12/2026 (migration 014): a exclusão do convite pela `excluir_convite` (Bloco 60), as propostas só da gestão (Bloco 37) e o nome do projeto de origem no portal (Bloco 57). Aplicadas depois das de 14/11 |
| `rotas-v1-13-12.cjs` | As rotas novas da versão de 13/12 (sócios, aporte, períodos da DRE, convite, continuação do briefing, "Este artigo foi útil?", reativar, transferir para Sócio), que a bateria antiga não conhece. Precisa de `AUTH_IP_LIMIT=0` |
| `admin.cjs` | A API administrativa (`api/tramo-admin`, cobrança Etapas 1 e 2): login, catálogo versionado, impacto e publicação, pacotes, parcelamento, parâmetros, empresa, simulações, auditoria, gatilhos do banco, limite de tentativas e Swagger. Precisa de `ADMIN_USER` e `ADMIN_PASS`; só em desenvolvimento (cria planos de teste que não se apagam) |
| `mercadopago.cjs` | O Mercado Pago de verdade (Etapa 5) contra um servidor FALSO do Mercado Pago (API de Orders) que a própria bateria sobe (porta 9392): order (valor em texto, referência, meios, parcelas, validade, idempotência; o endereço dos avisos não vai na order), estorno total e parcial, aviso do modelo antigo (payment), aviso assinado, parcelado com taxa, conferência sem aviso, estorno com idempotência, falha do provedor, e as rotas do painel (estado da cobrança, assinatura de teste, link novo) a troca de credencial (o link velho some e o novo sai com o token novo) e o pagamento que entra como pagamento comum com a order parada em `created` (como no teste de verdade: conferência, aviso, parcelado, Pix pendente e estorno em `/v1/payments/{id}/refunds`). e o pagamento a menos (cupom do próprio Mercado Pago) que vira "valor diferente". **76 verificações.** Precisa da API iniciada em modo `real` apontando para o servidor falso (cabeçalho do arquivo); só em desenvolvimento, banco descartável |
| `email.cjs` | A integração de e-mail (migration 022 da `tramo-admin`), em que o servidor decide o ambiente: simulado (6 verificações), caixa de testes em homologação com o serviço de envio e o Mailpit de verdade (9) e produção contra um serviço de envio falso, com e sem conta no `.env` (16). Só em banco descartável; variáveis no cabeçalho |
| `pedido-bling.cjs` | O pedido de teste no Bling (migration 021 da `tramo-admin`) contra um Bling FALSO que a própria bateria sobe: cria só o pedido, nenhuma chamada de nota, contas, estoque ou situação, escopo que falta, sem resposta, um por vez, apagar e a conexão em produção. **24 verificações**, em `hml` e em `prd`. O servidor precisa de `APP_BLING__API_URL` e `APP_BLING__OAUTH_URL` locais (sem isso a bateria para, para não falar com o Bling de verdade); ver o cabeçalho do arquivo |
| `cupons.cjs` | Cupons de desconto (migration 014 da `tramo-admin`): cadastro e recusas, regra que não muda, conferência pelo Sócio (`POST /gestao/cupom`: não existe, desativado, ainda não começou, vencido, ciclo, plano), contratação com cupom (link e nota pelo valor com desconto, preço de tabela na assinatura), renovações com só a primeira, N cobranças e para sempre (inclusive com o cupom desativado depois), os e-mails de renovação (desconto, aviso de fim uma vez só, prévia do modelo), mínimo de R$ 1,00, limite de usos, uso devolvido, um por escritório, desistência pelo valor pago, parcelas sobre o valor com desconto e a assinatura de teste. Mercado Pago simulado e relógio simulado. **71 verificações.** Só em banco descartável |
| `usuarios.cjs` | Usuários do painel pelo painel (migration 016 da `tramo-admin`): criar com senha temporária (forte, só o hash no banco), recusas, troca obrigatória no primeiro acesso (as outras rotas dão 403 até trocar), nova senha temporária (derruba a sessão, a antiga deixa de valer), nome, desativar e reativar (sai na hora, não entra), não desativar nem gerar a senha de si mesmo, auditoria sem senha. **35 verificações.** Só em banco descartável |
| `segundo-fator.cjs` | A confirmação em duas etapas do painel (migration 028 da `tramo-admin`): a conta do código (exemplos da RFC 6238), ligar, entrar com o código, código repetido, códigos de reserva, limite de tentativas, exigir de todos, celular perdido (painel e linha de comando com `ADMIN_EXE`), desligar, auditoria sem segredo e o aviso do monitor. Precisa de `APP_BLING__TOKEN_KEY` |
| `medidor.cjs` | O medidor de desempenho (`api/medidor`), sem Docker nem banco: o passe assinado, servidor e programas, log da API, Redis (nenhuma chave sai), histórico, e a API do painel fora do ar sem parar o medidor. `REDIS_EXE` confere também contra um Redis de verdade |
| `backup.cjs` | Armazenamento e backup (migrations 018, 019, 037 e 039 da `tramo-admin`): regras, destinos, certificado próprio do FTP, segredo cifrado, resultado e aviso de falha, teste de conexão obrigatório e "Fazer agora". Precisa de `REQUESTS_DIR` |
| `monitor.cjs` | O monitor com alertas (migration 027 da `tramo-admin`): a leitura do servidor pela linha de comando, os limites de cada item, abrir, piorar, avisar, lembrar, "estou ciente" e fechar, ações sensíveis, configuração, falha no envio e o bloqueio automático do endereço (migration 036). O servidor sobe com `APP_MONITOR__ENABLED=false` e `APP_MONITOR__GRACE_MINUTES=0`. **105 verificações** |
| `admin-assinaturas.cjs` | A mesma API, Etapa 3 da cobrança: integração assinada do Tramo, link de gestão do Sócio, contratação, pagamento e aviso do Mercado Pago (simulado), licença entregue ao Tramo (um receptor que a própria bateria sobe), renovação, atraso, suspensão, cancelamento e estorno, mudança de plano, notas fiscais, exceções do painel, agendador e travas do banco. **490 verificações** (inclui o anual parcelado com taxa, em que a nota sai pelo valor pago, e o estorno de duplicidade que falha e é tentado de novo pelos dois caminhos sem devolver duas vezes, os modelos de e-mail: edição, validação, escape e o envio com o texto do modelo, e as integrações por ambiente: segredo cifrado que não volta, regras de troca de ambiente e a trava de valor da nota fiscal em homologação). **Apaga** clientes, assinaturas, faturas e filas do banco no começo; só em desenvolvimento. Precisa do servidor iniciado de um jeito específico (cabeçalho do arquivo) e das chaves de teste |
| `admin-transferencia.cjs` | Levar planos e pacotes de um servidor para o outro (migration 024): código de uso único, prévia que não grava, rascunho no destino, conflitos de tipo e de SKU, versões diferentes, textos. Precisa de dois serviços em dois bancos descartáveis (`ORIGEM_URL`, `DESTINO_URL`). **33 verificações** |
| `arquivos.cjs` | Arquivos dos clientes: disco e armazenamento externo (tramo-admin, tramo-api e um S3 de teste em containers): teste de conexão, mover, voltar, apagar a cópia antiga, painel fora do ar, externo fora do ar e cancelamento. **48 verificações.** Move e apaga arquivos: só em ambiente descartável (variáveis no cabeçalho) |
| `tramo-licenca.cjs` | O lado do **Tramo** da cobrança (Etapa 4, migration 015): a rota assinada que recebe a licença (assinatura, janela de 5 minutos, repetido, mais antigo, licença manual, 14 formas de evento errado), os limites e o somente leitura vindos da licença, o link de gestão da Titular e, com a `tramo-admin` no ar, o **ponta a ponta**: a Titular abre o link, o Sócio contrata e paga (simulado), a licença chega e muda o plano; um ganho chega na hora; a desistência vira somente leitura. 85 verificações da licença e **60 do catálogo** (bloco 8: a rota assinada `/integration/catalog`, `GET /plans`, trocar o que vem e deixar o resto, repetido, antigo, o plano do teste grátis, 12 formas de evento errado, tudo ou nada; bloco 9: o administrador cria, publica, muda nome, ordem e "à venda", marca o plano do teste e reenvia, e cada mudança chega a `GET /plans` do Tramo), 145 no total. Os blocos 7 e 9 guardam e devolvem as tabelas de catálogo do Tramo (a `tramo-admin` de teste entrega o catálogo inteiro dela). Precisa da API do Tramo e da `tramo-admin` iniciadas com as mesmas chaves (cabeçalho do arquivo); só em desenvolvimento |
| `metricas.cjs` | Uso do sistema, consumo, comunicações e Dashboard (migrations 019 e 021 da `tramo-api`, 029 e 040 da `tramo-admin`), com as duas APIs no ar: o que o app registra (telas sem id, cadastro aberto, arquivos), o retrato assinado sem nomes de projeto ou de cliente, fases, onde parou, interesse e saúde, contatos e e-mails de contato, quem não quer contato, motivo do cancelamento, prazos e margem, o bloqueio de envio no limite do plano mais a margem, requisições por rota, registros por tipo, páginas que não contam, filtros das comunicações e o Dashboard. **228 verificações.** Só em bancos descartáveis (mexe nas datas direto no banco); ver o cabeçalho do arquivo |
| `correcoes-31-10.part.cjs` | A parte das correções de 31/10 que entra no `correcoes.cjs` |
| `csp-hash.cjs` | Calcula o hash dos scripts inline do `index.html` do build, para a CSP do nginx |

## Rodar

A bateria faz mais pedidos de autenticação por minuto do que o limite por IP deixa. Por isso são duas rodadas: uma com o limite desligado e outra com o limite normal.

```powershell
node C:\GitdigitallTI\tramo_v2\api\baterias\montar-baterias.cjs C:\temp\tramo-baterias
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
$env:AUTH_IP_LIMIT='0'; docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d api
cd C:\temp\tramo-baterias
node verify.cjs           # esperado: TUDO OK: 1849 verificacoes
node correcoes.cjs        # esperado: TUDO OK: 35 verificacoes
node C:\GitdigitallTI\tramo_v2\api\baterias\rotas-v1-13-12.cjs   # esperado: TUDO OK: 43 verificacoes
$env:ADMIN_USER='usuario'; $env:ADMIN_PASS='...'; node C:\GitdigitallTI\tramo_v2\api\baterias\admin.cjs   # API administrativa (porta 9300): TUDO OK: 335 verificacoes
# (a verificacao da publicacao no ar usa APP_APP__RELEASE, igual nos dois lados; sem ela, espera vazio)
# assinaturas (a API administrativa com o agendador desligado e as chaves de teste; ver o cabeçalho do arquivo): TUDO OK: 490 verificacoes
$env:INTEGRATION_APP_KEY=...; $env:INTEGRATION_SECRET=...; $env:MP_WEBHOOK_SECRET=...; $env:LICENSE_APP_KEY=...; $env:LICENSE_SECRET=...
node C:\GitdigitallTI\tramo_v2\api\baterias\admin-assinaturas.cjs   # ONLY=trecho roda so os blocos cujo nome tem o trecho
# o Tramo e a cobrança (Etapa 4; as chaves iguais nos dois lados, ver o cabeçalho do arquivo): TUDO OK: 145 verificacoes
$env:LICENSE_APP_KEY=...; $env:LICENSE_SECRET=...; $env:INTEGRATION_APP_KEY=...; $env:INTEGRATION_SECRET=...; $env:ADMIN_USER=...; $env:ADMIN_PASS=...
node C:\GitdigitallTI\tramo_v2\api\baterias\tramo-licenca.cjs   # sem INTEGRATION_*/ADMIN_*, só os blocos 1 a 5 e 8
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
Remove-Item Env:AUTH_IP_LIMIT; docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d api
node C:\temp\tramo-baterias\correcoes.cjs --rate     # esperado: TUDO OK: 4 verificacoes
```

- **Última rodada:** 16/12/2026, com a migration 015. Deu 1849/1849, 35/35 e 43/43 (os `--rate` não rodaram de novo: nada mudou no limite de login), mais 85/85 da `tramo-licenca.cjs`. A de 14/12 (migration 014) tinha dado 1849/1849, 35/35, 43/43 e 4/4.
- **Assinaturas em container Linux:** o serviço sobe com `-e APP_LICENSE_WEBHOOK__URL=http://host.docker.internal:9391/licenca-webhook` e a bateria com `RECEIVER_HOST=0.0.0.0` (o receptor precisa ser alcançável pelo container) e `ADMIN_URL`/`ADMIN_DB` do banco usado. Rodada de 16/12/2026: 265/265 e 375/375 no Windows e no container Linux.
- **Datas fixas:** a bateria usa datas fixas. Se uma checagem falhar só porque a data venceu, mova a data no `ajustes-v1-14-11.txt` e monte de novo.
- **Duas rodadas `--rate` seguidas:** entre a do `correcoes` e a do `security-sweep/seguranca.cjs`, espere uns 2 minutos sem pedidos. A janela do limite é por IP e deslizante: o minuto anterior ainda conta, então 60 s não bastam (visto em 14/12/2026).

## CSP

Depois de um `npm run build` do app:

```powershell
node C:\GitdigitallTI\tramo_v2\api\baterias\csp-hash.cjs C:\GitdigitallTI\tramo_v2\app\dist
```

Se o hash mudou, atualize o `script-src` em `deploy/servidor/nginx-host.conf.modelo` e no nginx da VPS.
