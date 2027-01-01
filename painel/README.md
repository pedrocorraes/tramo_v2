# painel

O front do **painel administrativo do Tramo**: onde a equipe vê e **edita** os planos, os preços e o que cada plano inclui. Fala só com a `tramo-admin` (`../api/tramo-admin`, porta 9300, rotas `/admin-api/v1`); nunca com o banco nem com a `tramo-api`. Pasta separada do `app` porque é outro produto, para outro público (a equipe do Tramo, não os escritórios), com outro login.

> **Criado em 16/12/2026.** Primeira entrega: esqueleto, login e **Planos e pacotes (só leitura)**. **17/12/2026:** tela de **editar plano** (rascunho, impacto, publicar, reenviar o catálogo). Visual só escuro, de propósito.

## O que já existe

| Tela | Rota | O que mostra | Rotas da API |
|---|---|---|---|
| Entrar | `/entrar` | usuário e senha; aviso quando a sessão vence; volta para a tela em que a pessoa estava | `POST /auth/login`, `POST /auth/logout` |
| Planos e pacotes | `/planos` | um cartão por plano (preço, situação, versão publicada e rascunho); **limites lado a lado** (linhas de cota na mesma escala); **funções de cada plano** (tabela); pacotes extras | `GET /plans`, `GET /plans/{code}/versions/{n}` |
| Um plano ou pacote | `/planos/:code` | SKUs do Bling, mensal e anual (ou "ainda não informado"), preço mensal e anual, limites, funções, onde o pacote pode ser comprado e o **histórico de versões** (clicar numa versão mostra o conteúdo dela, inclusive o rascunho); botão **Editar** / **Continuar o rascunho** | `GET /plans/{code}`, `.../versions`, `.../versions/{n}` |
| **Novo plano ou pacote** | `/planos/novo`, depois `/planos/:code/cadastro?passo=2..4` | **cadastro em 4 passos**: 1 identificação e Bling (tipo, nome, código, ciclos e o **SKU de cada ciclo, conferido no Bling: se não existir, repetir ou o Bling estiver fora do ar, não avança**; ao avançar cria o plano e o rascunho), 2 preço, 3 limites e funções (pacote: o que soma e onde pode ser comprado), 4 revisar e publicar. Cada passo salva no rascunho; sair no meio deixa o cartão com **Continuar cadastro** | `POST /bling/skus/check`, `POST /plans`, `PATCH .../draft`, `PUT .../targets`, `.../draft/publish` |
| Integrações | `/integracoes` e `/integracoes/{provedor}` | Mercado Pago, Bling, Nota fiscal de serviço (NFS-e) e E-mail. Cada uma: **ambiente em uso** (Simulado, Homologação, Produção; produção pede escrever PRODUCAO), credenciais de homologação e de produção em cartões separados (segredo é campo de senha, nunca volta: mostra "preenchido ••••1234"; "Apagar este valor"), o que falta preencher, "Testar o ambiente em uso". No Bling, a conexão; na NFS-e, "Ver o que seria enviado ao Bling" (para o contador conferir antes da primeira nota) | `GET/PUT /integrations...`, `POST .../test`, `GET /integrations/nfse/preview` |
| E-mails | `/emails` e `/emails/{tipo}` | os 11 modelos de e-mail da cobrança (pagamento confirmado, recusado, renovação com link, aviso de renovação no cartão, lembrete de vencimento, atraso, rescisão, cancelamento, estorno, mudança de plano e o lembrete dela). Cada um: assunto, corpo em **HTML** editável, as variáveis do tipo (um clique insere `{{nome}}` onde está o cursor), **prévia ao vivo** montada pelo servidor com dados de exemplo (computador ou celular, em moldura isolada que não executa nada), aviso em vermelho e Gravar desligado se o modelo tem problema, "Voltar ao de fábrica" e pergunta ao sair sem gravar | `GET /email-templates`, `GET/PUT /email-templates/{tipo}`, `POST .../reset`, `POST .../preview` |
| Auditoria | `/auditoria` | quem fez o quê e quando (ações com nome em português), filtro por usuário e por ação, "Mostrar mais antigos" de 100 em 100 | `GET /audit` |
| Configurações | `/configuracoes` | parcelamento do anual (regra que vale, regra nova com data, exemplo com R$ 1.200, histórico); as regras de cobrança uma a uma (multa e juros em %, prazos em dias, valor em R$, lembretes em lista, interruptor), com faixa permitida conferida na tela, quem mudou e "Voltar ao padrão"; dados da empresa (marca o que falta; CNPJ e CEP voltam formatados) | `GET/POST /installment-rules`, `GET/PATCH /settings`, `GET/PUT /company` |
| Financeiro (antes "Pendências") | `/financeiro` (o endereço antigo `/pendencias` leva para cá) | abas Abertas, Resolvidas e Todas; cada pendência com o que quer dizer, escritório, valor, link para a assinatura; **Estornar** (ou **Tentar o estorno de novo**) nos tipos que são dinheiro de volta, **Resolver** com anotação obrigatória; nas resolvidas, quem resolveu, quando e como | `GET /exceptions?status=`, `POST /exceptions/{id}/refund`, `POST /exceptions/{id}/resolve` |
| Assinaturas | `/assinaturas` e `/assinaturas/{id}` | lista com filtro por situação e busca pelo nome do escritório; detalhe com cliente, cobranças (link de pagamento com **Abrir para pagar** e **Copiar link**, **Gerar link novo**, **Conferir pagamento** quando o Mercado Pago de verdade está ligado, **Simular pagamento** quando é o simulado), estornos, notas e histórico. Fora de produção, **Criar assinatura de teste** (escritório de teste novo contratando um plano à venda) | `GET /subscriptions`, `GET /subscriptions/{id}`, `GET /billing/status`, `POST /invoices/{id}/reconcile`, `POST /invoices/{id}/checkout`, `POST /sim/test-subscription`, `POST /sim/mercadopago/pay` |
| Cupons | `/cupons` e `/cupons/{id}` | lista com a regra, os usos e a situação (valendo, ainda não começou, vencido, esgotado, desativado); **Novo cupom** (código, percentual ou valor fixo, só a primeira / N primeiras / todas as cobranças, ciclos, planos, validade, limite de usos, com um exemplo do efeito num plano à venda); detalhe com o que pode mudar (ativo, descrição, validade, limite, ciclos, planos) e quem usou. O cupom também aparece no detalhe da assinatura e no diálogo da assinatura de teste | `GET/POST /coupons`, `GET/PATCH /coupons/{id}`, `POST /sim/test-subscription` (`coupon_code`) |
| Usuários | `/usuarios` | quem entra no painel: **Novo usuário** (a senha temporária aparece uma vez, com Copiar), **Senha temporária** (para quem esqueceu), **Desativar**/**Reativar**, **Nome**. Quem entra com senha temporária vê só a tela "Troque a sua senha"; o rodapé do menu tem **Trocar senha** para todos | `GET/POST /users`, `PATCH /users/{id}`, `POST /users/{id}/reset-password`, `POST /auth/password` |
| Roteiro de testes | `/testes` | só fora de produção (link em Assinaturas): cartões de teste, nome do titular que decide o resultado, Pix (e-mail e código do comprador de teste lidos das Integrações), boleto e o que esperar em cada cenário | `GET /billing/status`, `GET /integrations/mercadopago` |
| Conectar ao Bling | no alto de `/planos` e dentro do campo de SKU, quando faltar a conexão | situação da conexão (conectado por quem, até quando vale) e o diálogo **Conectar ao Bling**: abre o Bling para autorizar e a pessoa cola de volta o endereço da barra do navegador (o `code` vale poucos segundos); **Desconectar** | `GET /integracoes/bling/status`, `POST .../conectar`, `POST .../autorizar`, `DELETE /integracoes/bling` |
| Editar plano ou pacote | `/planos/:code/editar` | ajustes que valem na hora (nome, ordem, **SKUs do Bling (mensal e anual)**, à venda, plano do teste grátis, destinos do pacote); rascunho com preço, limites, funções e anotação; **carimbo de publicação** (lista do que falta, salvar, publicar, descartar); **o que muda se publicar**; confirmação de publicação com a política para quem já assina | `GET/POST/PATCH/DELETE /plans/{code}/draft`, `.../draft/impact`, `.../draft/publish`, `PATCH /plans/{code}`, `PUT /plans/{code}/targets`, `POST /catalog/sync` |

O menu já lista o resto do painel (Assinaturas, Faturas, Pendências, Auditoria, Configurações) com o aviso "em breve"; as rotas existem na API (README da `tramo-admin`), as telas ainda não. Os cinco planos do catálogo inicial nascem do seed da API, **em rascunho vazio e sem SKU**, e por isso aparecem como "Continuar cadastro".

## Rodar

Pré-requisitos: Node 20+ e a `tramo-admin` no ar em `http://127.0.0.1:9300`.

```powershell
# 1. A tramo-admin: no Docker (o jeito de todo dia; sobe sozinha com a stack, porta 9300)
cd api\tramo-api
docker compose up -d --build --no-deps admin
#    o usuário do painel se cria uma vez: docker compose exec -it admin /app/TramoAdmin --create-user SEU_NOME
#    (o script api\tramo-admin\postman\iniciar-local.ps1 sobe a versão do Windows na mesma porta 9300:
#     se for usá-lo, pare a do Docker antes: docker compose stop admin)

# 2. O painel
cd painel
npm ci                 # só na primeira vez
npm run dev            # http://localhost:5174
```

Entre com o usuário do passo 1. O banco local (`tramo_admin`) nasce com Basic, Pro e Premium (e os dois pacotes de usuários) **em rascunho e sem preço**: o painel mostra "Falta publicar" e "Sem preço definido" até alguém preencher e publicar em **Editar**.

| Variável (`.env.local`, opcional) | Para quê | Padrão |
|---|---|---|
| `VITE_ADMIN_PROXY_TARGET` | para onde o Vite repassa `/admin-api` no `npm run dev` (por exemplo a homologação) | `http://127.0.0.1:9300` |
| `VITE_ADMIN_API_URL` | endereço da API quando o painel **não** fica no mesmo domínio dela | `/admin-api/v1` |

**Sem CORS no dia a dia.** O navegador só enxerga a porta 5174: o Vite repassa tudo o que começa com `/admin-api` para a `tramo-admin` (e tira o cabeçalho `Origin`, que a API só aceita das origens da lista dela). Em produção o nginx faz o mesmo: o painel e `/admin-api` no mesmo domínio. Só quem definir `VITE_ADMIN_API_URL` para outro domínio precisa pôr a origem do painel em `APP_ADMIN__CORS_ORIGINS` da API.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento, porta 5174 (fixa; a 5173 é do `app`, os dois rodam juntos) |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | `eslint .` |
| `npm run build` | `tsc -b` e `vite build` (diferente do `app`, aqui o build confere os tipos) → `dist/` |

## Sessão e segurança

- O **token fica só em memória** (regra do README da `tramo-admin`): recarregar a página ou fechar a aba sai do painel. Não vai para `localStorage` nem para cookie.
- A API derruba a sessão após 2 h parada ou 12 h do login. Ao receber `401 SESSION` o painel limpa tudo e leva para `/entrar` com o aviso "Sua sessão acabou", e depois do login volta para a tela em que a pessoa estava.
- Limite de tentativas de login (5 por IP a cada 5 minutos): a mensagem da API ("Tentativas demais. Tente de novo em N segundos.") aparece como veio.
- Nenhuma fonte, imagem ou script vem de fora: as fontes são pacotes `@fontsource` empacotados no build.

## Como o código é organizado

```
painel/
├── index.html · vite.config.ts · tailwind.config.js · tsconfig*.json · eslint.config.js
├── public/brand/            logo e símbolo do Tramo (cópia do app)
└── src/
    ├── main.tsx · App.tsx   rotas (cada tela em lazy(); `createBrowserRouter`, porque o aviso de "sair sem salvar" usa `useBlocker`)
    ├── index.css            os tokens de cor (variáveis r g b) e as classes de base (.cartao, .botao-*, .campo, .rotulo, .prancheta)
    ├── lib/
    │   ├── api.ts           cliente único da tramo-admin + os tipos do que ela devolve (ApiError traz status, code e request_id)
    │   ├── auth.tsx         sessão (login, sair, sessão vencida)
    │   ├── useAsync.ts      carrega ao entrar na tela, cancela o pedido velho, tem "tentar de novo"
    │   ├── rascunho.ts      o formulário do rascunho: validação, detecção de mudança e o PATCH mínimo (só o que mudou)
    │   └── format.ts        reais (a API manda centavos) e o caminho de volta (`lerReais`), datas, "Título (detalhe)" das funções
    ├── components/          Shell (menu e barra do celular), RequireAuth, Cota, Chip, PlanoPartes, Estados, Logo, Dialogo (`<dialog>` nativo),
    │                        Interruptor, EnviarCatalogo; editor/ = Campos, Impacto, Carimbo, PublicarDialogo
    └── pages/               Login, Plans, PlanDetail, PlanEdit, NotFound
```

Regras que valem para as próximas telas:

1. **Tudo passa por `lib/api.ts`.** Dinheiro entra e sai em centavos (inteiro); só `format.ts` converte para texto.
2. **O `error` da API já é texto para a pessoa** (português): vai direto para a tela. O `code` decide o que fazer; o `request_id` aparece no erro de tela para quem cuida do servidor achar o pedido no log.
3. **Texto de tela em português simples**, sentença com inicial maiúscula, sem termo de sistema (nada de "payload", "webhook", "outbox"). A ação tem o mesmo nome no botão e no aviso: "Publicar" → "Publicado".
4. **Cores só pelos tokens** (`ink-*`, `paper-*`, `tramo-*`, `ok`, `warn`, `bad`). Um tema claro, se um dia existir, troca as variáveis de `index.css`.
5. **Estados vazios, de erro e de carregamento sempre existem** (`components/Estados.tsx`).
6. **Na edição, a API é quem manda.** O painel valida o que dá para validar (preço, limite, dias de aviso) só para avisar cedo; o que vale é a resposta da API. O `PATCH` do rascunho é tudo-ou-nada, e por isso o painel manda só o que mudou. Quem ainda não tem registro de limite aparece como "indefinido" (e impede publicar), função sem registro conta como desligada.
7. **Publicar é irreversível** (a versão publicada não muda mais, o banco impede). Por isso a confirmação mostra o impacto, a política para quem já assina (`renewal` ou `keep_existing`, com aviso de 15 a 365 dias) e diz que não dá para editar depois; correção vira uma versão nova.
8. **SKUs do Bling** (`bling_skus.monthly` e `.annual`): dado do plano, não da versão, um por ciclo, únicos entre planos, pacotes e ciclos. O campo (`components/editor/CampoSku.tsx` + `lib/useSku.ts`) pergunta ao Bling, pela API, 450 ms depois de a pessoa parar de digitar, e só deixa gravar com o estado "ok" (`skuPodeGravar`). A regra de formato está duplicada em `lib/rascunho.ts` (`erroDoSku`) só para avisar cedo; vale a da API, que consulta o Bling de novo ao gravar. Com `APP_BLING__LOOKUP=real` a API consulta o Bling de verdade (precisa conectar antes: `components/ConectarBling.tsx`); no modo simulado só existe SKU começando por `SIM-`.
9. **Sair com alteração sem salvar pergunta antes** (`useBlocker` + `beforeunload`). Âncoras dentro da própria tela ("Ir para o campo") não perguntam.

## Linguagem visual (para quem for mexer)

"A prancheta à noite": superfícies em cinza-azulado puxado para o azul-petróleo da marca, um único destaque (o azul-petróleo do Tramo, clareado para o escuro), letra de carimbo de prancha (Barlow Condensed) nos rótulos, Schibsted Grotesk no texto e IBM Plex Mono nos números e códigos. O elemento de desenho do painel é a **cota**: a linha de medida de arquitetura, com linhas de chamada e traço inclinado nas pontas. Ela mede os limites dos planos numa escala comum (`components/Cota.tsx`) e "sem limite" vai até o fim com uma seta. Na tela de entrada, a escada de três degraus é o "tramo" do nome e a ordem Basic → Pro → Premium. Animação só no traçado da cota e na entrada dos cartões; `prefers-reduced-motion` desliga tudo.

## O que mudou (novidades por versão)

A tela `/versoes`, aberta pelo rodapé do menu, mostra `src/lib/versoes.ts`. Ao terminar uma entrega, acrescente nela as mudanças **antes de publicar**, em linguagem de quem usa. O número é `ano.mês.dia.sequencial` (ex.: `2027.01.01.1`); a segunda versão do mesmo dia termina em `.2`. Uma versão nova acende o aviso no menu de cada pessoa até ela abrir a tela.

## Próximas entregas (sugestão)

1. ~~Criar um plano ou pacote novo~~ (feito: cadastro em passos, 18/12/2026).
2. ~~Assinaturas e pendências~~ (feito, 19/12/2026; as cobranças ficam dentro de cada assinatura).
3. ~~Auditoria e configurações~~ (feito, 19/12/2026).
4. **Tela de gestão do Sócio** (`/gestao`, token de gestão): é outro público e outro token; o `MANAGEMENT_FRONT_URL` da API continua vazio até existir.
5. ~~Deploy~~ (feito, 19/12/2026): `npm run build -- --mode vps` gera o painel com base `/painel/`; o `deploy/local/montar-pacote.ps1` põe dentro da imagem `tramo-web`, servida em `https://<domínio>/painel/` (ver `deploy/README.md`).
