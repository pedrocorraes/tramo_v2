# Métricas de uso e consumo no painel

Pedido em 29 e 30/12/2026. **Programado e testado em 30/12/2026; ainda não publicado.**

São dois controles, no menu **Clientes** do painel:

1. **Uso do sistema:** quem está em teste, quem testou e não assinou, como vão os assinantes e quem cancelou, com atalho para falar com cada um.
2. **Consumo por escritório:** requisições, dados e armazenamento, com bloqueio de envio quando o espaço acaba.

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
| **Em teste** | Dias que faltam, último uso, primeiros passos (projeto, cliente, tarefa, equipe e financeiro) e interesse |
| **Não converteu** | Onde parou, há quanto tempo o teste venceu e o último contato |
| **Assinantes** | Plano, último uso, uso no mês e saúde, com o motivo |
| **Cancelamentos** | Data, quem encerrou e o motivo informado pelo cliente |
| **Páginas** | Telas mais abertas, separadas por fase |

Clicar no nome do escritório abre a ficha dele: acessos e requisições por dia, telas mais abertas, dados, espaço e o histórico de contatos.

### 1.3 Regras

**Interesse** (quem está em teste):

| Interesse | Regra |
|---|---|
| **Quente** | Usou em 3 dias ou mais na última semana e tem projeto criado, ou abriu a tela de planos |
| **Frio** | Nunca usou, ou não usa pelo prazo de inatividade |
| **Morno** | Os demais |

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

**Acesso** é uma visita: atividade depois de 30 minutos parado conta outra.

### 1.6 Falar com o cliente

O botão **Falar** tem três partes:

- **E-mail:** texto pronto conforme a situação, com um recado opcional e prévia antes de enviar.
- **Anotar:** canal (e-mail, telefone ou outro), resultado, observação e a data para falar de novo.
- **Histórico:** tudo o que já foi feito com aquele escritório.

Há oito textos (boas-vindas, primeiro projeto, teste acabando, teste encerrado, pagamento pendente, sem acesso há um tempo, espaço quase cheio e depois do cancelamento). São editáveis na tela **E-mails**, como os da cobrança.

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

Lista com busca e ordenação: plano, usuários, requisições por dia, registros e barra de armazenamento.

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

---

## 3. Como funciona por dentro

1. **App:** ao abrir uma tela, informa o nome dela (`/projects/:id`), nunca o código do projeto ou do cliente. Na tela de cadastro, conta **quantos navegadores** a abriram (ver abaixo).
2. **API do app (`tramo-api`, migration 019):** soma o uso por escritório e por dia (grava a cada 60 s), mede o espaço dos arquivos e confere o limite no envio.
3. **Painel (`tramo-admin`, migration 029):** de hora em hora busca os totais pela mesma assinatura que entrega as licenças (`POST /api/v1/integration/metrics`) e leva a margem. O botão **Atualizar** busca na hora.

Os totais por dia ficam guardados por 25 meses e entram no backup dos bancos.

**Histórico:** cadastros, fases, dados e armazenamento aparecem com o que já existe. Dias de uso, telas e requisições só contam **a partir da publicação**.

**Publicar:** API, painel e app juntos. As migrations rodam na subida e não há variável de ambiente nova.

**Testes:** `api/baterias/metricas.cjs` (115 verificações, em bancos descartáveis).

### Visitantes do cadastro

Um site **não consegue saber quem está usando o computador** (nem a conta do Google, nem o usuário do Windows), e o endereço de rede (IP) não serve: um escritório inteiro costuma sair pelo mesmo, e o do celular muda. Por isso o app grava no navegador um **código ao acaso**, sem nenhum dado da pessoa:

- o mesmo navegador conta uma vez só, mesmo que volte muitas vezes;
- navegador que já entrou em uma conta não conta como interessado novo;
- outro aparelho ou o histórico apagado contam de novo. É uma boa aproximação, não uma contagem de pessoas.

## 4. Privacidade (LGPD)

- O painel recebe totais e o contato do Titular. Não recebe nome de projeto, de cliente do escritório nem valores financeiros dele.
- Não há histórico de pessoa por pessoa.
- O código do visitante do cadastro é um identificador no navegador: a Política de Privacidade precisa mencioná-lo.
- Para criar a conta é preciso permitir os e-mails sobre o uso (item 1.6). Como é condição de acesso, a LGPD pede que isso seja dito com destaque e que haja um jeito claro de parar: **o advogado deve confirmar** o texto. Novidades são à parte e opcionais.
- O aceite dos **Termos** no cadastro continua sem ser registrado, e os links dos termos não abrem. Precisa ser corrigido.
- **O advogado deve confirmar** o texto do consentimento e da Política de Privacidade antes da produção.

## 5. Para outra versão

- **WhatsApp** (botão no contato e envio automático).
- **Telefone no cadastro**, com o aceite de contato por WhatsApp. Hoje o telefone só é informado em Perfil.
- **Opção em Perfil** para o próprio cliente ligar ou desligar os e-mails.
- **Envio de novidades** pelo próprio painel, com link para sair da lista (hoje a lista é copiada ou baixada, e o envio é por fora).
- **Envio automático** de e-mails de relacionamento.
