# Cobrança da assinatura: regras de negócio

**Revisão 04, 16/12/2026. Nada foi implementado.** Os textos legais são [minutas](../politicas/README.md) em revisão.

Nesta revisão: respostas do Pedro de 14/12 (11A, 11B e 11C), o nome `tramo-admin` para a API, o front feito à parte e o que se ajusta sem programar.

- Apresentação para o Pedro: [apresentacao-pedro.html](apresentacao-pedro.html)
- Pauta da conversa com o Pedro: [pauta-conversa-pedro.md](pauta-conversa-pedro.md)
- Perguntas ao advogado: [revisao-advogado.docx](../juridico/revisao-advogado.docx)
- Como construir: [PLANO-TECNICO.md](PLANO-TECNICO.md)
- Configurar as contas do Mercado Pago e do Bling: [CONFIGURACAO-MP-BLING.md](CONFIGURACAO-MP-BLING.md)

"Termos" abaixo é o **texto detalhado** (páginas 1 a 6 do PDF).

## 1. Quem faz o quê

- **API administrativa (`tramo-admin`, nova e separada):** planos, preços, condições de parcelamento, configurações de cobrança, assinaturas, cobranças, estornos e notas fiscais. Tem documentação interativa (Swagger) na homologação.
- **Telas:** feitas por um desenvolvedor front, à parte, usando só essa API. As regras abaixo ficam na API, não nas telas.
- **API do Tramo:** fica desacoplada. Guarda só a cópia da licença de cada escritório e aplica limites, teste, tolerância e somente leitura. Não guarda dado de cobrança.
- Se a cobrança sair do ar, o Tramo segue funcionando com a última licença recebida.
- Meios de pagamento: **cartão, Pix e boleto**, pelo Mercado Pago. O painel liga e desliga cada um em Configurações → Condições de pagamento; o **boleto vem desligado** (29/12/2026, decisão do Ralph). Desligar não muda quem já assina. Nota fiscal pelo **Bling**.

## 2. Formas de contratar: mensal ou anual

| Ciclo | Meios | Renovação | Permanência |
|---|---|---|---|
| Mensal | cartão, Pix, boleto | por link a cada mês: o cliente escolhe a forma | nenhuma |
| Anual à vista, com desconto | cartão, Pix, boleto | por link a cada ano: o cliente escolhe a forma | 12 meses |
| Anual parcelado (opcional) | cartão | por link a cada ano: o cliente escolhe a forma e as parcelas | 12 meses |

**Renovação (29/12/2026, decisão do Ralph):** não há cobrança automática no cartão. O e-mail leva a uma página que abre sem login; o cliente escolhe Pix ou cartão (as formas ligadas no painel) e o link é gerado na hora. Renovação vencida leva multa e juros em qualquer forma.

### Parcelamento

- Opcional, à escolha do cliente, no plano anual e no cartão.
- A Tramo define as condições na API de cobrança: **número máximo de parcelas** (até 12, limite dos Termos) e **valor mínimo da parcela**.
- Parcelas oferecidas = o menor entre o máximo e (valor total ÷ parcela mínima, arredondado para baixo); nunca menos que 1.
- Juros do parcelamento por conta do cliente (Termos 6.1).
- O plano mensal não é parcelado.

| Exemplo (valores inventados) | Máximo | Mínimo | Oferece até |
|---|---|---|---|
| anual de R$ 1.200 | 12 | R$ 50 | 12 vezes |
| anual de R$ 480 | 12 | R$ 50 | 9 vezes |
| anual de R$ 90 | 12 | R$ 50 | 1 vez (à vista) |

### Cupons de desconto (21/12/2026, decisões do Ralph)

- **Cupom da Tramo**, cadastrado no painel (`/cupons`); o Sócio digita o código ao contratar no Tramo. O Tramo aplica o desconto **antes** de criar a cobrança: o Mercado Pago recebe o valor já com desconto. O campo "Inserir cupom" da página do Mercado Pago é outra coisa (campanhas da conta do Mercado Pago); se alguém pagar menos por ele, a cobrança não fecha e vira a pendência "valor diferente".
- **Desconto:** percentual (0,01% a 100%) ou valor fixo em reais.
- **Duração:** só na primeira cobrança; nas N primeiras cobranças (2 a 120, a primeira conta); ou em todas, enquanto a assinatura durar. No anual, cada cobrança é um ano.
- **Limites:** validade (de/até, em dias), limite total de usos, um uso por escritório, planos e ciclos (mensal, anual) em que vale; o cupom pode ser desativado.
- **Regra fixa:** o código, o desconto e a duração não mudam depois de criados (quem usou tem aquela regra). Desativar ou vencer o cupom não tira o desconto de quem já usou.
- **Cupom que zera o valor (29/12/2026, decisão do Ralph):** do plano ou do pacote extra, não gera cobrança nem NFS-e; o acesso vale normalmente e a cobrança só sai no próximo vencimento. A venda de pacote extra ainda não existe; a regra valerá quando existir.
- **Mínimo:** fora o zero, a cobrança nunca fica abaixo de R$ 1,00.
- **Valores:** a cobrança guarda o desconto; a nota sai pelo valor pago; parcelas, multa e juros de atraso, desistência e devolução do anual seguem o valor cobrado (com desconto). O preço de tabela da assinatura não muda.
- **Aviso ao cliente:** o e-mail de renovação diz o desconto enquanto ele vale e, na primeira cobrança sem ele, que o valor volta ao preço do plano.
- **Uso devolvido:** a contratação que nunca foi paga (trocada, vencida ou cancelada antes de pagar) devolve o uso. A desistência em 7 dias devolve o dinheiro, não o uso.

## 3. Planos, recursos e reajuste

### Cadastro

- Planos e pacotes são **cadastrados no painel administrativo**, com preço (mensal e anual), recursos ligados ou desligados, limites e espaço. Nada disso fica fixo no programa.
- **Só o usuário administrador do painel** cria e muda valores e recursos. Toda mudança fica registrada com autor e data.
- O painel só oferece recursos que o Tramo já sabe controlar (hoje 26 funções e os limites de usuários, convidados e espaço). Recurso novo precisa ser programado antes.
- Sem preço cadastrado, o plano não é vendido.

Ponto de partida do cadastro (o que o Tramo faz hoje):

| Plano | Usuários | Convidados por projeto | Pacote de usuários |
|---|---|---|---|
| Basic | 2 | nenhum | não tem (sobe de plano) |
| Pro | 5 | 2 clientes | +3 |
| Premium | 10 | 2 clientes e 1 construtor | +5 |

- Pacotes extras somam na mesma assinatura, com um vencimento só.
- Projetos e clientes sem limite. O limite conta usuários **cadastrados**, não simultâneos.
- Só o Sócio (owner) do escritório contrata, muda e cancela a sua assinatura.

### Venda, licença e renovação

1. O plano publicado é uma **versão** (preço e recursos congelados).
2. Na venda, a assinatura guarda a versão e o preço contratados.
3. O escritório recebe a **licença**: versão, recursos, limites e validade.
4. Cada pagamento confirmado estende a validade, com a mesma versão.

### Reajuste de preço ou de recursos

Mudar um plano **cria uma versão nova**; a anterior nunca é alterada. Clientes novos compram a nova. Para quem já assina (confirmado pelo Pedro em 14/12, itens 11A e 11B):

| Mudança | Quando vale para quem já assina | Aviso |
|---|---|---|
| Preço sobe | primeira renovação depois do prazo de aviso | sim |
| Preço desce | próxima renovação | não |
| Recurso entra ou limite aumenta | na hora | informativo |
| Recurso sai ou limite diminui | primeira renovação depois do prazo de aviso | sim |

- Prazo de aviso: **30 dias**, ajustável no painel (os Termos pedem pelo menos 15, e o painel não aceita menos). O Pedro perguntou se não deveriam ser 90; está na [pauta](pauta-conversa-pedro.md) (item 11C).
- **Anual:** preço e recursos ficam travados até completar os 12 meses; a versão nova entra na renovação seguinte, também com aviso.
- Ao publicar, o administrador pode optar por **manter quem já assina na versão atual**. A regra geral escolhida pelo Pedro é que todos cheguem ao preço novo.
- Quem não concordar cancela antes da mudança, sem multa (a confirmar com o advogado).
- Nada é apagado quando um recurso sai. Limite menor não desliga ninguém: só bloqueia novos convites e novos envios.
- Plano tirado de venda continua renovando para quem já o tem.
- Uma mudança agendada pode ser cancelada antes de valer.

Exemplo (valores inventados): Basic mensal assinado em 10/01 por R$ 50. Em 01/03 sai a versão 2, a R$ 60, com aviso de 30 dias. A renovação de 10/03 (9 dias depois) ainda é de R$ 50; a de 10/04 é de R$ 60.

## 4. Linha do tempo

### Teste

30 dias desde a criação do escritório, Premium com 10 usuários, sem pagar. Quem assina antes não perde os dias que faltam. Teste que acaba sem assinatura vai para somente leitura; **avisamos e apagamos 90 dias depois**, com confirmação.

### Atraso

| Quando | O que acontece | Fonte |
|---|---|---|
| Vencimento | e-mail de lembrete | Termos 6.2 |
| Dias 1 a 7 | tudo funciona, com aviso na tela | decisão 3 |
| 8º dia | somente leitura | sistema |
| 30 dias de atraso | aviso formal de rescisão; começam 30 dias para exportar | Termos 6.2; Retenção 4.2 |
| Fim dos 30 dias | entra na lista de exclusão | Retenção 4.4 |

Pagar antes da exclusão devolve o acesso como estava.

### Cancelamento

| Caso | Regra | Fonte |
|---|---|---|
| Primeira contratação, até 7 dias | estorno integral | Termos 7.1 (não vale para renovação nem upgrade) |
| Mensal | vale no fim do mês pago; sem multa e sem devolução | Termos 7.2 |
| Anual antes de 12 meses, à vista ou parcelado | devolve os meses não iniciados, menos 20% | Termos 7.3; decisão 9 |
| Falha nossa acima de 72 h seguidas, avisada ao suporte | sem multa, liberação manual | Termos 7.4 |
| Contestação indevida no cartão | bloqueio imediato; cobrança do restante é manual | Termos 6.3 |

Depois do fim do período pago: 30 dias em somente leitura para exportar.

### Mudança de plano e pacotes

- **Subir de plano ou comprar pacote:** vale na hora, cobrando o proporcional. Bloqueado com pagamento em atraso.
- **Descer ou tirar pacote:** mensal, no próximo ciclo; anual, só depois dos 12 meses. O acesso some, o dado fica. Ninguém é desligado.
- **Equipe maior que o plano escolhido:** a contratação é recusada.

## 5. Contas (viram casos de teste)

| Conta | Fórmula | Exemplo |
|---|---|---|
| Proporcional | diferença do ciclo × dias restantes ÷ dias do ciclo | pacote de R$ 60/mês, faltando 15 de 30 dias: R$ 30,00 |
| Multa por atraso | 2% do principal | R$ 100: R$ 2,00 |
| Juros por atraso | 1% ao mês, pro rata (dias ÷ 30) | R$ 100, 10 dias: R$ 0,33; total R$ 102,33 |
| Devolução do anual | (valor ÷ 12 × meses não iniciados) × 80% | R$ 1.200 cancelado no 4º mês: saldo R$ 800, multa R$ 160, devolve R$ 640 |

- Sem correção monetária. Sem multa quando o cartão passa numa nova tentativa automática.
- Valores em centavos inteiros; o preço vem sempre do servidor.

## 6. Nota fiscal (Bling) e dados da empresa

- Os dados fiscais da empresa são cadastrados **no Bling** (inclusive serviço, ISS e certificado) e a conta recebedora **no Mercado Pago**. O painel da cobrança guarda os dados básicos da empresa e **vincula** as duas integrações.
- Uma conta, uma chave do Mercado Pago e uma do Bling.
- Uma NFS-e para cada pagamento confirmado, inclusive proporcional e pacote. **A confirmar com o contador** (seção 10): no anual, uma nota só ou uma por mês; se multa e juros entram na nota.
- **Valor da nota = o que o cliente realmente pagou** (decisão de 18/12/2026). Anual de tabela R$ 1.200 pago em 10x por R$ 1.500 (a diferença é a taxa do parcelamento): a nota é de R$ 1.500. A fatura guarda a taxa do parcelamento à parte (`financing_cents`), separada da multa e dos juros de atraso. O preço cadastrado no Bling não manda: o valor vai em cada nota. **A confirmar:** se o Bling aceita valor diferente do preço do serviço, e se o contador quer multa, juros e taxa de parcelamento dentro da nota.
- **Dois SKUs por plano e por pacote, mensal e anual** (o do anual serve a qualquer número de parcelas). O SKU é o código do **serviço** no Bling; no cadastro do plano a Tramo consulta o Bling, confere que existe e vincula, e **não deixa avançar** se não existir. Um SKU é de um item e de um ciclo só.
- A nota é pedida ao Bling pela API de cobrança; o Sócio vê e baixa as notas na tela da assinatura.
- Estorno gera pedido de cancelamento da nota, dentro do prazo do município; fora dele, o caso vai para revisão manual.

## 7. Guarda e exclusão

| Dado | Prazo | Fonte |
|---|---|---|
| Dados do escritório (projetos, CRM, briefing, obra, financeiro, arquivos) | vigência + 30 dias; teste sem assinatura, 90 dias | Retenção 4 e 9; decisão 5 |
| Registros de acesso (IP, data e hora) | 6 meses | Retenção 2.1 |
| Cobranças e documentos fiscais | 5 anos, mesmo após excluir o escritório | Retenção 2.2 |
| Cópias de segurança | cifradas, até 90 dias | Retenção 5.2 |
| Estatísticas anonimizadas | sem prazo | Retenção 8.2 |

- Exclusão **só com confirmação de uma pessoa**. Nunca atinge licença permanente nem escritório com trava por disputa entre sócios (Retenção 6).
- Mudança relevante nos textos: aviso 15 dias antes e aceite registrado por versão (Termos 12.2).

## 8. Decisões tomadas (12/12 e 14/12/2026)

| # | Questão | Decidido |
|---|---|---|
| 1 | Qual dos dois Termos vale | o detalhado, como base (advogado revisa) |
| 2 | Limite de projetos | sem limite |
| 3 | Tolerância no atraso | 7 dias corridos |
| 4 | Apagar dados de quem saiu | sim, com confirmação |
| 5 | Teste sem assinatura | avisar e apagar após 90 dias |
| 6 | Equipe maior que o plano | recusar |
| 7 | Multa quando o cartão passa depois | não cobrar |
| 8 | Correção monetária | não corrigir |
| 9 | Cancelamento do anual parcelado | devolver o saldo menos 20% |
| 10 | Nota fiscal | pela API do Bling |
| 11 | Planos, preços e recursos | cadastrados no painel, com versões (seção 3) |
| 12 | Dados da empresa e integrações | cadastrados no Bling, no Mercado Pago e no painel, que vincula |
| 13 | Chaves e quem muda valores | uma do Mercado Pago e uma do Bling; usuário administrador do painel |
| 11A | Preço novo para quem já assina | na renovação, depois do aviso (Pedro, 14/12) |
| 11B | Recurso retirado | vale até renovar, com aviso (Pedro, 14/12) |
| 11C | Dias de aviso | 30 por enquanto; o Pedro perguntou se seriam 90 (em conversa) |
| Obra | Aprovar o início do desenvolvimento | o Pedro quer conversar antes (14/12) |

## 9. O que se ajusta sem programar

A API guarda estas regras como configuração, para que um ajuste do Pedro seja uma atualização e não uma mudança de código.

| Muda no painel, sem programar | Exige programação |
|---|---|
| dias de aviso e dias dos lembretes | telas de assinatura dentro do Tramo (hoje ficam fora, abertas por um botão) |
| multa e juros do atraso; multa do anual | teste e tolerância controlados fora do Tramo (hoje o Tramo aplica) |
| máximo de parcelas e parcela mínima | recurso que o Tramo ainda não sabe controlar |
| preços, recursos e limites de cada plano e pacote | outro meio de pagamento ou outro emissor de nota |
| "manter quem já assina na versão atual" | |

## 10. O que ainda falta

- **Conversa com o Pedro (pergunta 13 da apresentação):** ele quer conversar antes de aprovar a obra. Pauta em [pauta-conversa-pedro.md](pauta-conversa-pedro.md): 30 ou 90 dias, se "manter quem já assina" continua como opção, e as duas premissas (telas fora do Tramo; teste e tolerância no Tramo).
- **Ok para começar a programar.** As primeiras etapas (API, cadastro de planos e contas) não usam dinheiro real nem credencial.
- **No cadastro, quando o painel existir:** preços, espaço por plano (depende do disco da VPS), pacotes, máximo de parcelas, parcela mínima, menor valor para cobrar proporcional, e quem serão os usuários administradores do painel.
- **Contador:** no anual, uma nota ou uma por mês; multa e juros entram na nota; prazo para cancelar nota.
- **Textos legais:** razão social, CNPJ, e-mails, encarregado de dados e prazos entre colchetes.
- **Contas de teste:** Mercado Pago e Bling, pelo roteiro de [CONFIGURACAO-MP-BLING.md](CONFIGURACAO-MP-BLING.md). Credenciais vão em arquivo `.env`, nunca pelo chat.
