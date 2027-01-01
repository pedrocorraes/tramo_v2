# Métricas de uso e consumo no painel

Pedido em 29 e 30/12/2026. **Programado e testado em 30/12/2026.** Foram acrescentados depois e **ainda não foram publicados**: o que o escritório faz na tela da assinatura (item 1.3, migration 030), o registro de respostas (item 1.6, migration 031), a aba **Contatos** e o botão **Como ler**. Em 01/01/2027 entraram, também **sem publicar**: páginas que não contam, requisições e registros de cada escritório, **Comunicações** e **Dashboard** (`tramo-api` 021 e `tramo-admin` 040).

São três controles, no menu **Clientes** do painel:

1. **Uso do sistema:** quem está em teste, quem testou e não assinou, como vão os assinantes e quem cancelou, com atalho para falar com cada um.
2. **Consumo por escritório:** requisições, dados e armazenamento, com bloqueio de envio quando o espaço acaba.
3. **Comunicações:** tudo o que foi enviado e anotado para cada escritório, e quem respondeu (item 5).

A atividade é medida **por escritório:** se qualquer pessoa dele usou, o escritório está ativo. O painel não mostra quem, dentro do escritório, usou ou parou.

---

## 1. Uso do sistema

### 1.1 Fases

Cada escritório está em uma fase só, e muda sozinho quando a situação muda.

| Fase | Quando |
|---|---|
| **Em teste** | Dentro dos dias de teste (sem o e-mail confirmado, só nas primeiras 48 horas) |
| **Não converteu** | O teste acabou sem pagamento, ou o e-mail não foi confirmado |
| **Assinante** | Pagando, incluindo atraso e suspensão |
| **Cancelado** | Já pagou e saiu |

Licenças dadas à mão (cortesias) ficam fora das contas.

### 1.2 Abas da tela

| Aba | O que mostra |
|---|---|
| **Visão geral** | Indicadores do período, onde as pessoas desistem (do cadastro aberto até a assinatura), permanência depois de 1, 3, 6 e 12 meses, e a lista **Falar hoje** com os retornos marcados |
| **Em teste** | Dias que faltam, último uso, primeiros passos (projeto, cliente, tarefa, equipe e financeiro), interesse e até onde foi na assinatura |
| **Não converteu** | Onde parou, há quanto tempo o teste venceu, até onde foi na assinatura e o último contato |
| **Assinantes** | Plano, último uso, uso no mês e saúde, com o motivo |
| **Cancelamentos** | Data, quem encerrou e o motivo informado pelo cliente |
| **Contatos** | Todos os contatos do período: situação da resposta, quem registrou e observações; filtros por situação e por pessoa |
| **Páginas** | Telas mais abertas, separadas por fase, com o botão **Não contar** |

**Não contar** tira a página desta lista e das telas mais abertas da ficha, para todos os usuários do painel. A contagem continua guardada: em **Não contabilizadas**, **Contar de novo** devolve a página com o período inteiro. Acessos, dias de uso, interesse e saúde **não mudam**. Fica na Auditoria.

Clicar no nome do escritório abre a ficha dele: acessos e requisições por dia, telas mais abertas, **requisições** por parte do sistema, registros, espaço e o histórico de contatos.

### 1.3 Regras

O botão **Como ler**, na tela de uso e na ficha do escritório, explica a quem analisa **o que significa cada coluna** de cada aba e as regras de cada situação, com os números configurados. Abre no assunto da aba em que se está. **Coluna ou regra que mudar tem que mudar também em `painel/src/components/ComoLer.tsx`.**

**Interesse** (quem está em teste):

| Interesse | Regra |
|---|---|
| **Quente** | Usou em 3 dias ou mais na última semana e tem projeto criado, **ou** abriu a tela de planos ou o botão de assinar (uma vez basta) |
| **Frio** | Nunca usou, ou não usa pelo prazo de inatividade |
| **Morno** | Os demais |

Dos primeiros passos, só "criar um projeto" pesa no interesse. Os demais aparecem para dar contexto ao contato.

**Assinatura** (até onde o escritório foi; vale o ponto mais adiantado):

| Nível | Quando |
|---|---|
| **Falta pagar** | Contratou e o pagamento não foi confirmado |
| **Iniciou compra** | Na tela da assinatura, escolheu plano, ciclo ou forma de pagar, aplicou cupom ou aceitou os termos |
| **Analisou** | Ficou mais de 5 segundos na tela, sem escolher nada (sem limite para cima: o tempo aparece ao lado) |
| **Só olhou** | Ficou até 5 segundos |
| **Viu planos** | Abriu a tela Planos do app, mas não há registro dele na tela da assinatura |
| **não abriu** | Nada disso |

- O tempo mostrado é o da **visita mais longa**; a ficha do escritório traz também o número de visitas.
- Só conta o tempo com a aba à vista. A tela da assinatura é só do Titular.
- A medição começa na publicação: antes disso, quem abriu aparece como **Viu planos**.
- Depois de "iniciou compra", o nível não volta atrás.

**Onde parou** (quem não converteu), na ordem em que o painel decide: gerou o pagamento e não pagou; viu os planos; não confirmou o e-mail; nunca usou; não criou projeto; usou e não olhou os planos.

**Saúde** (assinantes):

| Saúde | Regra |
|---|---|
| **Risco** | Sem acesso pelo prazo de risco, pagamento em atraso ou cancelamento já pedido |
| **Atenção** | Uso caiu mais da metade em 30 dias, 80% do espaço ou dos usuários (planos com 5 ou mais), ou renovação em 7 dias sem pagamento |
| **Saudável** | Nenhum dos casos acima |

### 1.4 Fim de semana e feriado

Esses dias têm um **peso** próprio, de 0 a 100%. O padrão é **0**: não contam. O efeito:

- **Inativo** e **em risco** contam só os dias com peso. Quem usou na sexta não fica "um dia mais parado" no sábado nem no domingo.
- **Queda de uso** compara a média de acessos **por dia útil** dos últimos 30 dias com a dos 30 anteriores. Um mês com recesso não vira alarme.
- **Interesse quente** pede uso em 3 dias da semana; numa semana curta, menos dias bastam.
- Nos gráficos do escritório, uma faixa ao fundo marca esses dias.

Os feriados nacionais, o Carnaval e o Corpus Christi entram sozinhos. Feriados municipais e estaduais e o recesso de fim de ano se cadastram em **Configurações → Uso e espaço**.

Continuam em dias corridos: os dias de teste que faltam, o "último uso há X dias" e a média de requisições do consumo.

### 1.5 Onde se ajusta

Em **Configurações → Uso e espaço** (ou no botão **Prazos** da tela de uso):

| Ajuste | Padrão |
|---|---|
| Inativo depois de | 7 dias |
| Assinante em risco depois de | 14 dias |
| Peso de fim de semana e feriado | 0% |
| Espaço no teste grátis | 1 GB (0 = sem limite) |
| Margem do armazenamento | 5% |
| "Só olhou" a assinatura: até | 5 segundos |

**Acesso** é uma visita: atividade depois de 30 minutos parado conta outra.

### 1.6 Falar com o cliente

O botão **Falar** tem três partes:

- **E-mail:** texto pronto conforme a situação, com um recado opcional e prévia antes de enviar.
- **Anotar:** canal (e-mail, telefone ou outro), resultado, observação e a data para falar de novo.
- **Histórico:** tudo o que já foi feito com aquele escritório.

Cada contato guarda a data, **quem registrou**, o canal, o assunto, o recado que foi ao cliente e a **observação** interna (o envio de e-mail tem um campo para ela). Em **Registrar resposta** se anota depois o que aconteceu: respondeu, tem interesse, não tem interesse ou não respondeu, com o dia, uma observação, quem registrou e, se for o caso, quando falar de novo. Regravar corrige, e as duas gravações ficam na auditoria.

| Situação | Quando |
|---|---|
| **Aguardando resposta** | E-mail enviado, ou contato anotado como Enviado, sem resposta registrada |
| **Respondeu / Tem interesse / Sem interesse** | Resposta registrada, ou o próprio contato anotado assim |
| **Sem resposta** | Não atendeu, ou registrado que não respondeu |

O sistema **não lê a caixa de e-mail**: a resposta é registrada por quem a recebeu.

Há onze modelos: boas-vindas, primeiro projeto, teste acabando, teste encerrado, pagamento pendente, sem acesso há um tempo, espaço quase cheio, depois do cancelamento e três para **concluir a assinatura** (oferecer ajuda, oferecer um cupom e fazer uma pergunta). A janela **Falar** já abre no modelo que combina com a situação (quem começou ou analisou a assinatura recebe a ajuda para concluir), mostra ao lado o e-mail que vai sair e deixa trocar. No modelo de cupom, escolhe-se um cupom que esteja valendo; o servidor recusa o que venceu, esgotou ou já foi usado pelo escritório. A resposta do cliente vai para o e-mail de suporte dos **Dados da empresa** (sem ele, vai para o remetente). São editáveis na tela **E-mails**, como os da cobrança.

#### Caixinhas do cadastro

| Caixinha | É preciso marcar? | Para quê |
|---|---|---|
| "Permito que o Tramo me envie e-mails sobre o uso da conta: ajuda, prazo do teste e avisos" | **Sim**, inclusive no teste grátis. Sem ela a conta não é criada | Os e-mails de contato deste item |
| "Quero receber novidades do Tramo por e-mail (opcional)" | Não | A lista de novidades (abaixo) |

As duas nascem desmarcadas. A resposta fica gravada na conta, com a data e a versão do texto (`contato-2026-12`), e a janela **Falar** a mostra. A API recusa o cadastro que diga "não" à primeira (`422 VAL-CONSENT`). Quem entra por convite não vê as caixinhas: não cria escritório, e o painel não escreve para essas pessoas. Contas anteriores aparecem como "não perguntadas". Para parar de receber, o cliente responde ao e-mail e o contato é marcado como **Não quer ser procurado**.

#### Lista de novidades

Aba **Novidades** em Uso do sistema. Entra quem marcou a caixinha, **confirmou o e-mail** e não pediu para parar. Dá para **Copiar e-mails** ou **Baixar planilha** (abre no Excel). O envio é feito por fora, pelo e-mail da Tramo: use Cco (cópia oculta) e diga no texto como pedir para parar.

**Tirar da lista** para só as novidades; os e-mails sobre a conta continuam. Quem saiu fica em **Saíram da lista**, com o botão **Devolver à lista** (só para quem pedir).

**Não quer ser procurado** bloqueia o contato daquele escritório. A visão geral mostra quantos dos contatados voltaram a usar em 7 dias.

---

## 2. Consumo por escritório

Lista com busca e ordenação: plano, usuários, requisições por dia, projetos, tarefas, lançamentos, total de registros e barra de armazenamento. Na ficha do escritório:

- **Requisições** (30 dias): por parte do sistema (Projetos, Tarefas, Financeiro...), com consultas, gravações e erros; clicar em uma parte mostra as requisições dela. A API guarda só o método e o formato do endereço (`GET /tasks/:id`), **nunca o código do registro**, por 90 dias. As partes estão em `painel/src/lib/rotas.ts`: **rota nova na API que não se encaixe aparece em "Outros"**.
- **Registros e espaço:** projetos, tarefas, lançamentos financeiros, clientes, briefings, propostas, orçamentos, fornecedores, reuniões, apontamentos de horas e comentários, com o total e os criados nos últimos 30 dias. Só quantidades.

### Bloqueio de espaço

| Situação | Plano de 10 GB, margem de 5% | O que acontece |
|---|---|---|
| Até 80% | até 8 GB | Nada |
| Perto do limite | de 8 a 10 GB | Aviso no app e no painel |
| Na margem | de 10 a 10,5 GB | Ainda envia, com aviso mais forte |
| Passou da margem | acima de 10,5 GB | **O envio é recusado**, explicando como liberar espaço |

- Bloqueia **só o envio de arquivos**. Ver, baixar e apagar continuam funcionando.
- O aviso aparece para toda a equipe; o link para os planos, só para o Titular.
- **No teste grátis** vale o número de Configurações (padrão de 1 GB). Se for 0, vale o limite do plano usado no teste, que hoje não tem nenhum.
- **Plano sem limite de espaço não bloqueia nem avisa.**

### O que o escritório vê no app

Em Configurações, só o Sócio Titular:

| Onde | O que mostra |
|---|---|
| Aba **Assinatura** | O espaço que vale hoje, quanto está disponível e quanto foi usado. No teste grátis, também o espaço do plano depois de assinar |
| Aba **Consumo do plano** | Usuários, armazenamento, clientes e construtores no portal (o projeto com mais convidados, porque o limite é por projeto), projetos, clientes e as funções incluídas por área |

Exemplo no teste grátis: o plano Premium dá 20 GB, mas o teste dá 1 GB. A tela mostra "1 GB no teste grátis", com o disponível, e "depois de assinar: 20 GB".

---

## 3. Como funciona por dentro

1. **App:** ao abrir uma tela, informa o nome dela (`/projects/:id`), nunca o código do projeto ou do cliente. Na tela de cadastro, conta **quantos navegadores** a abriram (ver abaixo).
2. **API do app (`tramo-api`, migration 019):** soma o uso por escritório e por dia (grava a cada 60 s), mede o espaço dos arquivos e confere o limite no envio.
3. **Painel (`tramo-admin`, migration 029):** de hora em hora busca os totais pela mesma assinatura que entrega as licenças (`POST /api/v1/integration/metrics`) e leva a margem. O botão **Atualizar** busca na hora.

4. **Tela da assinatura:** avisa o painel (`POST /admin-api/v1/gestao/visita`, migration 030) quando abre, aos 6, 11, 16, 31 e 61 segundos (e adiante), quando a pessoa escolhe algo e quando sai. Uma falha nesse aviso não aparece para a pessoa nem atrapalha a compra. A visita aparece assim que a tela do painel é recarregada, sem esperar o **Atualizar**.

Os totais por dia ficam guardados por 25 meses e entram no backup dos bancos.

**Histórico:** cadastros, fases, dados e armazenamento aparecem com o que já existe. Dias de uso, telas e requisições só contam **a partir da publicação**; o detalhe por requisição, a partir da publicação da 021.

**Publicar:** API, painel e app juntos. As migrations rodam na subida e não há variável de ambiente nova.

**Testes:** `api/baterias/metricas.cjs` (159 verificações, em bancos descartáveis).

### Visitantes do cadastro

Um site **não consegue saber quem está usando o computador** (nem a conta do Google, nem o usuário do Windows), e o endereço de rede (IP) não serve: um escritório inteiro costuma sair pelo mesmo, e o do celular muda. Por isso o app grava no navegador um **código ao acaso**, sem nenhum dado da pessoa:

- o mesmo navegador conta uma vez só, mesmo que volte muitas vezes;
- navegador que já entrou em uma conta não conta como interessado novo;
- outro aparelho ou o histórico apagado contam de novo. É uma boa aproximação, não uma contagem de pessoas.

## 4. Privacidade (LGPD)

- O painel recebe totais e o contato do Titular. Não recebe nome de projeto, de cliente do escritório nem valores financeiros dele.
- Não há histórico de pessoa por pessoa.
- Da tela da assinatura, o painel guarda por escritório o número de visitas, o maior tempo e se algo foi escolhido. **A Política de Privacidade precisa mencionar.**
- O código do visitante do cadastro é um identificador no navegador: a Política de Privacidade precisa mencioná-lo.
- Para criar a conta é preciso permitir os e-mails sobre o uso (item 1.6). Como é condição de acesso, a LGPD pede que isso seja dito com destaque e que haja um jeito claro de parar: **o advogado deve confirmar** o texto. Novidades são à parte e opcionais.
- O aceite dos **Termos** no cadastro continua sem ser registrado, e os links dos termos não abrem. Precisa ser corrigido.
- **O advogado deve confirmar** o texto do consentimento e da Política de Privacidade antes da produção.

## 5. Comunicações e Dashboard

**Comunicações** (`/comunicacoes`, vista `communications` da migration 040) junta os contatos feitos pela equipe e os e-mails que o sistema mandou:

| Origem | O que é | Situações |
|---|---|---|
| **Feita pela equipe** | E-mail enviado ou contato anotado em **Falar** | Aguardando resposta, Responderam, Sem resposta, Outro |
| **E-mail do sistema** | Saiu sozinho para o cliente (link de pagamento, nota...) | Enviado, Na fila, Não saiu |
| **Aviso à equipe** | Alerta do monitor ou falha de backup | As mesmas do envio |

Filtros: período (ou datas), origem, situação, canal, quem registrou e busca. Ficam no endereço da página. A resposta se registra ali mesmo e **Ver e-mail** mostra o texto enviado. O resumo do alto é do período e não muda com os outros filtros.

**Dashboard** (`/`, a primeira tela) reúne os alertas do monitor, backup, financeiro, clientes, comunicações e configurações, do mais grave para o menos, cada um com o link da tela onde se resolve. Cada parte é lida à parte: se uma falhar, as outras aparecem (`GET /dashboard` devolve `null` nela).

## 6. Para outra versão

- **WhatsApp** (botão no contato e envio automático).
- **Telefone no cadastro**, com o aceite de contato por WhatsApp. Hoje o telefone só é informado em Perfil.
- **Opção em Perfil** para o próprio cliente ligar ou desligar os e-mails.
- **Envio de novidades** pelo próprio painel, com link para sair da lista (hoje a lista é copiada ou baixada, e o envio é por fora).
- **Envio automático** de e-mails de relacionamento.
