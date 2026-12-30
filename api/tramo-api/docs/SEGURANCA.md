# Segurança: varredura de 31/10/2026

> Duas frentes: **proteção dos dados** (senhas, tokens, dados pessoais e valores) e **violação de acesso** (outro escritório, papel menor, arquivos, sessão). Feita na pilha de desenvolvimento (só leitura) e numa pilha de **simulação** separada (`tramo-sim`, populada pela bateria antiga da API), nunca em dado real.

## Resumo

| # | Achado | Gravidade | Situação |
|---|---|---|---|
| S1 | A API conecta no Postgres como **superusuário** (`tramo`, com `BYPASSRLS`); a única barreira de cada requisição é `SET LOCAL ROLE authenticated`. Uma injeção de SQL futura, ou um caminho de código que esqueça o `RunAsUser`, passaria por cima de toda a RLS (e poderia dar `RESET ROLE`) | **Alta** (defesa em profundidade) | **Corrigido em 31/10** (migration 007): a API aplica as migrations como superusuário e atende como `tramo_app` (sem superusuário, sem DDL, sem `COPY PROGRAM`). **Fechado em 25/11/2026** (migration 013): o `tramo_app` não tem mais `BYPASSRLS`. Sem trocar de papel ele lê 0 linhas do `public`; as leituras sem identidade (conta, convites de equipe e do portal) passam por funções `SECURITY DEFINER` no schema `app`, que só o `tramo_app` executa |
| S2 | `anon` e `authenticated` têm `TRUNCATE`, `REFERENCES` e `TRIGGER` em 61–63 tabelas, e `anon` tem `SELECT/INSERT/UPDATE/DELETE` em 61. `TRUNCATE` **ignora a RLS** | **Média** | **Corrigido em 31/10** (migration 007): `REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN` de `anon`/`authenticated`. O DML de `anon` ficou (a API nunca faz `SET ROLE anon`) |
| S3 | **Dados pessoais e valores em texto puro**, sem criptografia de coluna: CPF, RG, CNPJ, telefone, nascimento, endereço (clientes, perfis, fornecedores, escritório) e todos os valores financeiros (`lancamentos.valor`, orçamentos, metas, `projects.budget`, propostas, `profiles.valor_hora`). `pgcrypto` está instalado e não é usado | **Média** (requisito pedido) | Aberto. **Decisão sua** (ver "Criptografia") |
| S4 | `valor_hora`, telefone e nascimento dos colegas saem para **qualquer pessoa do escritório**, inclusive `member` (confirmado no banco) | **Média** (negócio) | Decisão em aberto do Pedro (PRF-COL) |
| S5 | `project_guests.invite_token` guardado **em claro** (uuid aleatório). Quem lê o banco consegue usar convites pendentes. Os tokens de e-mail/senha já são guardados só como SHA-256 | Baixa–média | Aberto |
| S6 | 4 usuários do Supabase real têm hash **bcrypt custo 06** (64 rodadas; os novos são custo 12). Migram e funcionam, mas são fracos | Baixa–média | **Corrigido em 31/10**: o login regrava o hash no custo configurado (12) quando o atual é menor |
| S7 | Código de erro do banco sem tradução vira **500 "Erro interno"** em vez de mensagem clara: ex. `transfer-ownership` para si mesmo (`sqlstate 22023`). A proteção funciona (nada muda); falha só a mensagem | Baixa | Aberto |
| S8 | Em tarefa, quem é de outro escritório recebe **403** (nas demais rotas, 404): confirma que aquele id existe | Baixa | Aberto |
| S9 | Cabeçalhos `Server: DelphiMVCFramework` e `X-Powered-By: DMVCFramework 3.5.0-silicon-rc4` revelam a versão | Baixa | **Corrigido em 31/10** na API (`ExposeServerSignature`/`ExposeXPoweredBy` = false) |
| S10 | `STORAGE_SECRET` vazio: a chave das URLs assinadas deriva do segredo do JWT (com separação de domínio, então é aceitável) | Info | Em produção, definir uma chave própria. A API agora **não sobe** em `production` sem `PUBLIC_URL` (o host da URL assinada não vem mais do pedido) |
| S11 | Containers: API sem `cap_drop` nem raiz só-leitura; Postgres e Redis com o usuário padrão das imagens oficiais; `tramo_v2` sem `.gitignore` na raiz cobrindo `.env` | Info | `.gitignore` na raiz e em `tramo-api` cobrindo `.env` e `backups/`: **corrigido em 31/10**. API e `web` sem capabilities e com `no-new-privileges`: **29/12** (vale na próxima publicação). Falta a raiz só-leitura da API |

| S12 | O **refresh token** (7 dias) era aceito como Bearer: o `ValidateToken` do Framework não confere o claim `typ`. E o logout derrubava só o access token, então o refresh seguia renovando a sessão por até 7 dias | **Alta** | **Corrigido em 31/10**: `Authenticate` só aceita `typ=access`; `POST /auth/logout` recebe `refresh_token` no corpo e o revoga (o front já manda) |
| S13 | **Tomada de convite**: quem cadastrasse antes o e-mail de um convidado ficava com a vaga quando o convidado clicasse no link de confirmação (o gatilho adota o convite no cadastro) | **Média** | **Corrigido em 31/10**: `verify-email` exige a senha do cadastro; uma conta ainda não confirmada pode ser cadastrada de novo (troca a senha e invalida o link anterior) |
| S14 | Sem limite por IP: o login só limitava por conta, e `/auth/register` e `/auth/forgot-password` disparavam e-mail sem limite | **Média** | **Corrigido em 31/10**: `tramo.auth_ip_limit` (30/min por IP) nas 6 rotas públicas de autenticação, 429 `RATE-LIMIT` com CORS e `Retry-After`. Em 02/11: dois contadores (o login e o resto), porque errar o login até o limite barrava também o `forgot-password`, a saída do bloqueio da conta; a mensagem diz em quantos segundos tentar de novo. Atrás do nginx, ele precisa escrever o `X-Forwarded-For` |
| S15 | O build não tinha como saber se o Framework estava com a correção do Migrate (que fica num branch **não commitado**) | **Alta** (integridade do schema) | **Mitigado em 31/10**: `build.cmd` para se a correção não estiver presente (`tools/check-framework.cjs`). Falta commitar o branch `fix-runscriptfile-macro-escape-2026-10` do Framework |
| S16 | Sem rotina de backup do banco e dos arquivos juntos | **Média** | **Corrigido em 31/10**: `tools/backup.ps1` (pg_dump + volume, com conferência e retenção). Agendar e mandar para fora da VPS é da Fase 5 |
| S17 | `xlsx@0.18.5` (CVEs conhecidos) no `package.json` do front | Baixa | **Corrigido em 31/10**: removido; nada no código o importava |
| S18 | Conta trancada por excesso de tentativas sem saber até quando nem como sair. Quem trancava a conta de outra pessoa (bastam 10 senhas erradas) a deixava fora até 24 h, sem aviso | Baixa | **Corrigido em 02/11**: a tentativa que tranca já responde 429 `AUTH-004` com uma mensagem curta: qual bloqueio é (1ª, 2ª ou 3ª vez em 24 h) e quando a conta será liberada (fuso `tramo.timezone`). A dona da conta recebe **um** e-mail por bloqueio com o mesmo horário, a duração (15 min, 1 h, 24 h), quanto duraria o próximo e um link de redefinição; redefinir destranca na hora e zera a contagem. A tela não fala do e-mail. E-mail sem conta recebe a mesma resposta e nenhum e-mail (não revela quem tem conta) |
| S19 | Contador de erros de login e escalonamento (15 min → 1 h → 24 h) **fora do Redis**: `Fwk.Auth.RegisterLoginFailure` gravava `Store(0)` (valor com marca de tipo, `i:0`) e depois `Increment` (INCRBY), que o Redis recusa; o cache caía para a memória da API nessas chaves. A contagem zerava ao reiniciar, não era compartilhada entre instâncias, e a redefinição de senha não zerava o escalonamento (por isso um teste chegou a 24 h com e-mail de 1 h) | Baixa | **Corrigido em 02/11 no Framework** (`Fwk.Auth.Impl.pas`, **sem commit**, junto com o branch do S15): `Increment` + `EnsureTtl`, sem `Store(0)`, como o "Achado 2026-08" do `Fwk.RateLimiter`. Ao implantar, apagar do Redis as chaves antigas `auth:loginfail:*` e `auth:lockouttier:*` (valores `i:0` impediriam o INCRBY) |

**Nenhuma violação de acesso foi encontrada** nos testes feitos: outro escritório não lê nem altera nada, um `member` não sobe de papel nem vê o financeiro, e arquivos e URLs assinadas estão isolados (detalhes abaixo).

## Proteção dos dados

| Dado | Como está | Veredito |
|---|---|---|
| Senha (`auth.users.encrypted_password`) | bcrypt `$2a$12$` (60 caracteres) | **Correto**. Ver S6 para os migrados |
| Tokens de confirmação de e-mail e de redefinição (`auth.one_time_tokens`) | só o **SHA-256** (64 hex), com validade | **Correto** |
| Sessão (refresh token) | no Redis, que exige senha (`NOAUTH` sem ela), sem porta publicada | Correto |
| Convite do portal (`project_guests.invite_token`) | uuid em claro | S5 |
| CPF, RG, CNPJ, telefone, nascimento, endereços | texto puro | S3 |
| Valores financeiros e `valor_hora` | `numeric` em texto puro | S3, S4 |
| Segredos (`.env`) | senha do banco 32, JWT 64, Redis 32, chave do e-mail 48 caracteres | Fortes |
| Logs da API e do serviço de e-mail | só método e caminho; nenhum token, hash, JWT, e-mail ou string SMTP encontrado (4743 linhas) | **Correto** (31/10). Desde 06/12 o log da API é JSON e tem mais campos: ver "Painel de auditoria" |
| Erros | mensagens genéricas com `code`, sem rastro de pilha | Correto |
| CORS | origem desconhecida (`evil.example.com`, `null`) não recebe `Access-Control-Allow-Origin` | Correto |

### Criptografia de campos sensíveis: o que recomendo
1. **Disco e backup criptografados na VPS (Fase 5).** Cobre tudo de uma vez, inclusive os valores, sem mudar código. É o que protege contra roubo de disco ou de backup.
2. **Criptografia de coluna para documentos pessoais** (CPF, RG, CNPJ, telefone, nascimento): cifrar na API (AES-GCM, chave fora do banco) e guardar um hash à parte para as buscas e a unicidade de CPF/CNPJ que já existem. Protege contra vazamento do banco ou de um dump.
3. **Valores financeiros: não recomendo cifrar a coluna.** O painel, os relatórios, as metas e o DRE somam e filtram no banco; cifrar obriga a trazer tudo para a API e somar lá (mais lento e com mais código). Para os valores, as proteções certas são o acesso (já correto: `member` vê 0 de 1941 lançamentos) e o item 1.

## Violação de acesso

Scripts em [`../../security-sweep/`](../../security-sweep/README.md), contra a simulação.

**Entre escritórios** (`cross-tenant-check.cjs`): **14 de 14.** O dono do escritório B, com token válido, tentou acessar recursos reais do escritório A pelo id:
- `GET` em projeto, cliente, lançamento e perfil: todos deram **404**;
- `PATCH` em projeto, `PATCH` e `DELETE` em tarefa: **404/403**, e o banco confirma que nada mudou;
- listas de projetos, clientes, equipe, lançamentos e **tarefas filtradas pelo projeto de A**: nenhum id de A na resposta.

**Papel menor no mesmo escritório** (`role-check.cjs`): **14 de 14**, nas duas camadas.
- **Direto no banco**, como o `member` (RLS e guardas, tudo desfeito no fim): não vira `owner`, não rebaixa o dono, não troca de escritório, não renomeia o escritório, não apaga projeto nem lançamento, e vê **0 de 1941** lançamentos.
- **Pela API**: mudar o próprio papel (422), mudar o do dono (404), ler o financeiro (403), alterar o escritório (403), apagar projeto (403). Transferir a propriedade para outra pessoa: **403**, "só o owner ativo do escritório pode transferir a propriedade". Os papéis no banco não mudaram.

**Arquivos:**
- quem é do escritório recebe a URL assinada (200); o dono de outro escritório recebe **403**;
- `../` no caminho dá **400**;
- na URL assinada, trocar o arquivo, estender a validade, usar validade vencida, tirar a assinatura ou falsificá-la: tudo **403**.

**Banco:**
- todas as tabelas de `public` têm RLS;
- toda função `SECURITY DEFINER` tem `search_path` fixo;
- `anon` só executa `get_invite_details` (o convite público) e uma função de gatilho;
- únicas policies `USING (true)`: o catálogo de planos (`plan_features`, `plan_limits`), que é público de propósito.

**Injeção de SQL, por revisão de código:**
- as 68 linhas que montam SQL por concatenação foram lidas uma a uma;
- os nomes de coluna vêm de listas brancas (`BuildPatch`/`BuildInsert`) ou de constantes, e todo valor vindo do usuário vai como parâmetro (`:p0`, `CAST(:id AS uuid)`);
- os ids das listas `VALUES` (`PairList`) vêm do banco;
- o HTML dos e-mails é escapado (`HtmlEscape`).

Não encontrei ponto injetável.

## O que esta varredura NÃO cobriu
- **Injeção de SQL por teste dinâmico** (fuzzing): só revisão de código. Por isso S1 é alta: hoje não há injeção conhecida, mas, se aparecer uma, o superusuário a torna total.
- **Papéis `team`, `manager` e `admin`**: só o `member` foi testado contra as regras. A bateria antiga da API cobre parte disso (seções de permissões, 1827 verificações, todas passando).
- **Portal do convidado** (cliente/construtor), **força bruta** e **revogação de sessão**: a bateria antiga cobre (limite de login 429, sessão derrubada ao trocar senha); não foram refeitos aqui.
- **TLS, HSTS e CSP**: o ambiente é local, sem TLS. São da Fase 5 (nginx).
- **Dependências com falha conhecida** (`npm audit`): não rodado. O `xlsx@0.18.5` foi removido (S17).
- **CSP no front**: depende do servidor que entrega o app (nginx, Fase 5); o `index.html` tem dois scripts inline, que entram por hash. O cabeçalho está em `deploy/servidor/nginx-host.conf.modelo`; o hash se confere com `api/baterias/csp-hash.cjs`.

## Ordem de correção sugerida

> Em 31/10 (segunda rodada) foram corrigidos S1, S2, S6, S9, S12, S13, S14, S16 e S17, e mitigado o S15. Depois disso: bateria antiga 1827 de 1827, scripts daqui 14 de 14 e 14 de 14, bateria do front 79 de 80 (a que muda é a do cadastro repetido de conta **não confirmada**, que agora refaz o cadastro em vez de dar 409: efeito esperado do S13). O que segue é o que falta.

1. ~~**S1 + S2**~~, juntos, numa migration: papel de login próprio para a API (sem superusuário, membro de `authenticated`), mais `REVOKE TRUNCATE, REFERENCES, TRIGGER` de `anon`/`authenticated` e o DML de `anon` onde ele não é usado. Depois rodar a bateria antiga inteira (1827) e os dois scripts daqui.
2. **S3** (decisão sua sobre o item 2 de "Criptografia") e **S5** (guardar só o hash do convite).
3. **S6** (refazer o hash bcrypt fraco no login), **S7** (traduzir os códigos do banco para 422/403 com mensagem), **S8**, **S9**.
4. **S4** com o Pedro (PRF-COL).

## Painel de auditoria (06/12/2026)

Superfície nova: `https://<domínio>/auditoria/` (container `audit`, código em `api/tramo-audit`). Mostra o log da API: requisições, erros com o diagnóstico do banco, lentidão.

**O que o log da API passa a ter** (DECISOES regra 24), e o que fica de fora:

| Entra | Fica de fora |
|---|---|
| Método, caminho (trecho longo que não é uuid vira `{token}`, ex.: `/invites/<token>`), **nomes** dos parâmetros da query, rota do controller, status, código e mensagem do erro devolvida ao cliente | Valores da query |
| `user_id` (id, nunca e-mail), IP, User-Agent (120 caracteres) | E-mail, nome |
| No 500 não tratado: classe e **primeira linha** da mensagem, SQLSTATE, tabela, coluna, constraint, a pilha do PL/pgSQL (`where`), o SQL (até 2000 caracteres) | Os `Params` do comando; as linhas seguintes da mensagem do FireDAC |
| DETAIL do Postgres com os **valores trocados por `***`** (`Key (cpf)=(***)`) | Os valores do DETAIL |
| Forma do corpo (chave → tipo e tamanho) e os **uuids** fora das chaves sensíveis | Texto, números, senha, token, CPF/CNPJ (chaves com `password`, `senha`, `token`, `secret`, `api_key`, `authorization`, `cpf`, `cnpj`, `chave` saem `***`) |
| Redis: operação e família da chave (`tramo:auth:session:*`) | O jti e qualquer trecho de chave com cara de id ou e-mail |
| Refresh recusado: o `sub` do token, lido sem conferir a assinatura (`user_id_unverified`) | O token |

**Como o painel é protegido:**
- **Login próprio**, separado do Tramo: usuários em `AUDIT_USERS` (só hash bcrypt de custo 12 ou mais; senha em texto puro é recusada). As senhas são geradas e o hash calculado no PC pelo TramoDeploy; só o hash vai ao servidor.
- **Sessão:** token aleatório de 32 bytes no cookie `tramo_audit` (`HttpOnly; Secure; SameSite=Strict; Path=/auditoria/`), 2 h sem uso ou 12 h no máximo. No banco do painel fica só o SHA-256.
- **CSRF:** todo `/auditoria/api/*` exige o cabeçalho `X-Audit: 1` (um formulário de outro site não consegue mandá-lo), além do `SameSite=Strict`.
- **Troca de senha no painel:** exige a senha atual (conta no mesmo limite de tentativas do login), senha forte (12+ caracteres com minúscula, maiúscula, número e símbolo, sem o nome do usuário, sem 4 iguais seguidos, fora das senhas comuns) e encerra as outras sessões do usuário. O hash novo (bcrypt 12) fica no SQLite do painel, preso ao hash do `.env` daquele momento: a redefinição pelo TramoDeploy sempre vence.
- **Força bruta:** 5 tentativas por 5 min por IP e 5 por 15 min por usuário (429). Usuário que não existe é conferido contra um hash falso (o tempo de resposta não revela quem existe).
- **XSS armazenado:** tudo o que o painel mostra veio do log, e parte pode ter sido escrita por quem chamou a API. A tela usa só `textContent`; CSP `default-src 'self'` sem script inline; `X-Frame-Options: DENY`; `Cache-Control: no-store`.
- **Isolamento:** o container `audit` fica numa rede só com o `web` (não alcança Postgres nem Redis), lê o volume de log **só para leitura**, roda com raiz só-leitura, sem capabilities e sem porta publicada. Cada ambiente tem o seu painel e os seus volumes (o nome do projeto do compose separa hml e prd).
- **Quem abriu o quê:** login, falha de login, logout e cada requisição aberta ficam em `access_audit` (90 dias).
- **Retenção:** requisições normais 7 dias; erros, lentas e avisos 30 dias. O banco do painel (`tramo_audit_data`) é descartável e fica fora do backup.

## Cobrança: a rota assinada da licença (16/12/2026, Etapa 4)

`POST /api/v1/integration/license` é a **única rota pública que escreve na licença** (sem login: quem chama é a `tramo-admin`, não uma pessoa). O que a protege, e o que foi conferido:

- **Assinatura em tudo:** `X-App-Key`, `X-Timestamp` (segundos Unix, janela de ±5 min, contra repetição de pedido capturado) e `X-Signature` = HMAC-SHA256 hexadecimal de `timestamp + "." + corpo cru`. Comparação em tempo constante. **Todo erro de autenticação responde o mesmo `401 INTEGRATION-AUTH`** (chave errada, assinatura errada, hora fora da janela, cabeçalho faltando): não dá para descobrir qual parte errou. Sem chave configurada a rota responde `503 INTEGRATION-OFF` e não toca no banco. O segredo anterior (`license_secret_previous`) vale durante a troca de segredo.
- **Idempotente e à prova de ordem:** `event_id` repetido vira `duplicate`; evento mais velho que o último aplicado vira `stale`; licença manual do escritório vira `ignored_manual`. Os três ficam registrados em `license_events`.
- **Escrita só por função do banco:** a rota entra como administrador de sessão (`RunAsAdmin`) e só pode chamar `app.apply_license_event` (`SECURITY DEFINER`, `search_path` fixo, validação campo a campo, trava por escritório). A API não tem `BYPASSRLS` (013) e não escreve em `office_licenses` por SQL solto. As funções auxiliares da 015 também são `SECURITY DEFINER` (a varredura K3h pegou isso no primeiro teste).
- **Recomendação para o deploy:** a rota só precisa ser alcançada pela `tramo-admin`, pela rede interna do compose (`http://api:9100/...`). Se o nginx do host repassa `/api/` inteiro, vale fechar `/api/v1/integration/` para fora ali (a assinatura já protege, isto é uma segunda camada).
- **Catálogo:** `POST /api/v1/integration/catalog` é a segunda rota pública, com a mesma assinatura, a mesma janela e o mesmo 401 único da licença (a mesma verificação, o mesmo par de chaves). Escreve só pela função `app.apply_catalog_event` (`SECURITY DEFINER`, valida o evento inteiro antes de gravar, tudo ou nada). Um evento assinado pode mudar o que cada plano inclui (para o teste grátis e as licenças manuais), mas nunca mexe em licença de escritório. `GET /api/v1/plans` exige login e devolve só dados que o próprio app mostra. A tabela `plan_catalog` tem RLS sem policy e nenhum acesso para `anon` e `authenticated`: só as funções do schema `app` leem e escrevem.
- **Link de gestão:** `POST /api/v1/subscription/management-link` é só do Titular (o Sócio e os demais recebem 403); o navegador recebe apenas `{url, expires_at}` (uso único); a chave e o segredo da `tramo-admin` ficam só no servidor. O CNPJ ou CPF que vem no corpo é gravado por `app.set_office_document` (SECURITY DEFINER, migration 018), que confere no banco se quem pede é o Titular daquele escritório; é a única escrita liberada com o teste vencido por esse caminho, para que ele possa contratar.
- Verificado em 16/12/2026: `baterias/tramo-licenca.cjs` (85 verificações) e a varredura `security-sweep/seguranca.cjs --rapido` (60 OK, 0 falha, os mesmos 7 de atenção de 14/12).

## Revisão geral de 29/12/2026

**O que foi conferido, no código:** as 484 rotas das três APIs (quem exige login), segredos no repositório, conferência de certificado nas chamadas para fora, comparação das assinaturas, HTML escrito direto na tela, dependências dos três projetos Node e os containers. **O que não foi:** nenhum teste contra o servidor real.

**Sem problema:** nenhuma rota aberta por engano; nenhum segredo no repositório; nenhum certificado ignorado; assinaturas comparadas em tempo constante; o único HTML escrito direto é o dos artigos internos de ajuda.

**Corrigido** (vale na próxima publicação):

| Achado | Correção |
|---|---|
| `app/`: 11 dependências de execução com falha conhecida, entre elas `react-router`, `dompurify` e `lodash`. A única crítica era o `jspdf`, que está na lista mas o app não usa | Atualizadas sem trocar de versão principal. Restam 2 moderadas (`react-quill`/`quill`, sem correção publicada) |
| `/api/v1/integration/` (licença e catálogo) alcançável de fora, protegida só pela assinatura | O nginx do `web` responde 404; a `tramo-admin` usa a rede interna |
| `api` e `web` com as capabilities padrão do Docker | `cap_drop: ALL` e `no-new-privileges` |
| Entrada no painel administrativo só com senha | Confirmação em duas etapas, opcional por pessoa ou exigida de todos (migration 028 da `tramo-admin`) |
| Ninguém era avisado de ataque, queda, disco cheio ou certificado vencendo; só de falha no backup | Monitor com alertas (README da `tramo-admin`) |

**Em aberto, por ordem de importância:**

1. **Exigir a confirmação em duas etapas de todos.** Pronta, mas nasce opcional: depois de publicar, cada pessoa liga a sua e alguém marca "Exigir de todos" em Usuários.
2. **Todos os usuários do painel têm o mesmo poder.** Recomendado: ao menos separar quem administra usuários e credenciais de quem só cuida de planos e clientes. O Ralph deixou para outra fase (29/12/2026).
3. **Vigia de fora:** se o servidor inteiro cair, nada nele consegue avisar. Um programa em outro servidor que consulte `/api/health` resolve. O Ralph prefere usar a estrutura da digitall; falta escolher onde.
4. S3 e S5 (documentos em texto puro e `invite_token`), refresh token no `localStorage` e antivírus nos envios: seguem como estavam.
5. Homologação e produção na mesma VPS: separadas por containers, mas dividem disco, memória e o risco de queda.
6. `api/sendmail`: 3 avisos altos no `html-to-text`, sem versão corrigida compatível. Risco baixo: só recebe os nossos modelos, com chave, pela rede interna.
7. `vite` 5: falha crítica que só alcança o servidor de desenvolvimento. Não abrir a porta dele na rede; atualizar para a 8 em tarefa própria.
