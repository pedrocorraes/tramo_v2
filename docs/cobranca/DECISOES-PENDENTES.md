# Cobrança do Tramo: decisões que faltam

Situação em 21/12/2026. A cobrança (`tramo-admin` e o painel administrativo) está programada e testada: planos com versões, assinaturas, Mercado Pago (pagamento de teste já aprovado com cartão à vista, parcelado e boleto), cupons de desconto, e-mails, usuários do painel. Antes de cobrar clientes de verdade, faltam as decisões abaixo, separadas por quem decide.

Em cada item: **a pergunta**, **como está hoje** (o que o sistema faz se ninguém mudar) e, quando cabe, **o que sugerimos**. A maioria é ajuste de configuração ou de texto, não obra nova.

---

## 1. Pedro (regras do negócio)

### Preços e o que cada plano oferece
1. **Preços de cada plano, mensal e anual**, e o desconto do anual. *Hoje:* os planos existem no painel, mas sem preço oficial.
2. **Espaço de arquivos por plano** (GB). Depende do disco do servidor que for contratado.
3. **Pacotes extras** (por exemplo, mais usuários ou mais espaço): quais, quanto custam e em quais planos podem ser comprados.
4. **Parcelamento do anual:** número máximo de parcelas (até 12) e valor mínimo da parcela. *Hoje, só para teste:* até 12x, parcela mínima de R$ 50.
5. **Juros do parcelamento: quem paga?** *Hoje:* o cliente paga os juros que o Mercado Pago cobra (no teste, 12x saiu 22% mais caro: R$ 801 virou R$ 978,10) e a nota sai pelo valor pago. *Alternativa:* parcelar sem juros, e a Tramo absorve o custo (configuração na conta do Mercado Pago).

### Avisos e mudanças de plano
6. **Prazo de aviso antes de mudar preço ou tirar recurso de quem já assina:** 30 ou 90 dias? *Hoje:* 30 dias (você perguntou se não seriam 90).
7. **"Manter quem já assina"** continua como opção ao publicar uma versão nova de plano (quem já assina fica no preço e recursos antigos)? *Hoje:* existe.
8. **Aviso por e-mail que não saiu:** a mudança de preço fica parada até uma pessoa liberar no painel (o preço novo não vale para quem não foi avisado). Confirmar que é isso.

### Atraso, cancelamento e devoluções
9. **Quem volta depois de encerrado por falta de pagamento.** *Hoje:* pagar a cobrança atrasada reativa a assinatura no período daquela cobrança; se os meses seguintes também ficaram em aberto, o cliente precisa pagá-los, e a assinatura pode voltar a ficar em atraso na hora. *Alternativas:* recomeçar o período no dia do pagamento (perdoa os meses sem acesso), ou só voltar contratando de novo.
10. **Devolução feita direto no Mercado Pago e contestação no cartão (chargeback):** *hoje* só abrem um item no Financeiro para uma pessoa resolver; a contestação também suspende a assinatura. Nada é desfeito sozinho. Confirmar.
11. **Teste grátis e quem assina durante o teste:** *hoje* o período pago começa no fim do teste (a pessoa não perde os dias que faltam). Confirmar, e confirmar que os convites ficam limitados às vagas contratadas.

### Cupons de desconto (já prontos)
12. **Cupons de lançamento:** quais códigos, quanto de desconto e por quanto tempo (só a primeira cobrança, as N primeiras ou para sempre). *Já decidido:* quem desiste nos 7 dias recebe o dinheiro, mas não pode usar o mesmo cupom de novo.

### Painel
13. **Quem usa o painel** (a equipe da Tramo) e se é preciso **separar acessos** (por exemplo, alguém que só consulta, ou só o financeiro). *Hoje:* todos os usuários podem tudo.
14. **Aprovação visual do painel.**

---

## 2. Contador (nota fiscal de serviço)

A nota é emitida pelo Bling, uma por pagamento confirmado. A primeira nota real será de **valor baixo**, combinada com você, para conferir na prefeitura e saber cancelar. Nenhuma nota real foi emitida ainda.

1. **Código do serviço e ISS** que vão na nota (e a descrição do serviço).
2. **Plano anual:** uma nota só, pelo ano inteiro, no pagamento, ou uma nota por mês? *Hoje:* uma nota por pagamento (no anual, uma só).
3. **Valor da nota = o que o cliente pagou.** *Hoje:* sim. Confirmar os três casos em que o pago é diferente do preço do plano:
   - **juros do parcelamento** pagos pelo cliente (exemplo: plano de R$ 801 pago em 12x por R$ 978,10: nota de R$ 978,10);
   - **desconto de cupom** (exemplo: plano de R$ 100 com 15%: nota de R$ 85);
   - **multa e juros de atraso** (2% de multa e 1% ao mês, só em Pix, boleto e anual parcelado pagos com atraso). *Hoje:* a nota sai pelo total pago, **com** a multa e os juros. Confirmar se eles entram na nota.
4. **Devolução** (desistência em 7 dias, cancelamento do anual com devolução do saldo): cancelar a nota, ou emitir outro documento? Qual o **prazo para cancelar** uma nota?
5. **Forma de pagamento na nota:** no parcelado, a nota precisa indicar cartão de crédito parcelado?
6. **Cadastro no Bling:** hoje cada serviço tem 3 cadastros (mensal, anual à vista, anual em 12x), e o Tramo usa 2 por plano (mensal e anual, que serve para qualquer número de parcelas). Basta um código para o anual?

---

## 3. Ralph (técnico e operação)

1. **Servidor e endereços:** contratar o servidor (VPS) e escolher os endereços de homologação e produção. Sem isso, os avisos automáticos do Mercado Pago não chegam (hoje se usa o botão "Conferir pagamento").
2. **Contas de produção:** credenciais de produção do Mercado Pago e do Bling (só nos arquivos do servidor, nunca em conversa) e uma **chave Pix** na conta de produção do Mercado Pago (sem ela, o Pix não aparece para o cliente).
3. **Primeira nota real de valor baixo:** autorizar quando o contador responder a seção 2.
4. **Bling:** apagar à mão os 2 contatos de teste "X" (documento "1") criados no Bling durante os testes.
5. ~~**Tela de Assinar no app do Tramo** (com o campo de cupom)~~ **Feita em 28/12/2026** (`/assinatura`, botão "Assinar / Gerenciar" para o Titular). Falta publicar e testar na homologação.
6. **O que vem depois:** a etapa 7 (o cliente trocar de plano, comprar pacotes, aceitar termos novos, exportar e apagar dados). Definir a ordem.
7. **Perfis de acesso no painel**, se o Pedro pedir (item 13 da seção 1).

---

## 4. Fora destes três (para não esquecer)

- **Advogado:** parecer e redação final dos Termos de Uso e da Política de Privacidade; a regra "quem não concordar com a mudança cancela antes, sem multa". Os textos não são publicados antes disso.
- **Textos legais:** razão social, CNPJ, e-mails de contato, encarregado de dados (LGPD) e os prazos que ainda estão entre colchetes nas minutas.
- **Suporte do Bling:** se há ambiente de teste de nota fiscal (pergunta pronta em [CONFIGURACAO-MP-BLING.md](CONFIGURACAO-MP-BLING.md), seção 4).

---

Documentos de apoio: [regras de negócio](REGRAS-DE-NEGOCIO.md) · [pendências técnicas](../PENDENCIAS.md) · [configuração do Mercado Pago e do Bling](CONFIGURACAO-MP-BLING.md).

---

## Respostas recebidas (lidas em 24/12/2026)

Vieram do [documento compartilhado](https://claude.ai/artifact/M4WjSSaEX6JFyDUD34E6Kq). A numeração do contador é a de lá (8 itens), diferente da seção 2 acima. Nada disto foi programado ainda.

### Pedro

| # | Resposta | O que muda |
|---|---|---|
| 1 | Pegar o valor cadastrado no Bling e gravar | Programar (ver PENDENCIAS §9) |
| 2 | Espaço por plano será configurável | O espaço já é um limite do plano |
| 3 | Pacotes já definidos no Bling | Falta cadastrá-los no painel |
| 4, 5, 7, 11, 12 | ok | Fica como está |
| 6 | Configurável | Programar: hoje o aviso é fixo em 30 dias |
| 8 | Não entendeu | Reexplicar (abaixo) |
| 9 | Volta a partir do pagamento; os meses parados ficam sem uso e sem cobrança | **Muda a regra atual** |
| 10 | Não entendeu | Reexplicar (abaixo) |
| 13 | ok por enquanto | Sem perfis de acesso agora |
| 14 | Painel aprovado | Encerrado |

### Contador

| # | Resposta |
|---|---|
| 1 (código do serviço e ISS) | Já cadastrado no Bling |
| 2, 3, 4, 8 | ok |
| 5 (multa e juros na nota) | Sim |
| 6 (devolução: cancelar a nota ou outro documento; prazo) | **Ainda sem definição** |
| 7 (indicar cartão parcelado na nota) | Não |

### Ralph

| # | Resposta |
|---|---|
| 1 | Plano da Hostinger definido; falta configurar |
| 2 | Etapa de produção ainda não liberada |
| 3 | Sem definição: gerar a venda no Bling, mas **não enviar à Receita** |
| 4 | Não entendeu (abaixo) |

### Para reexplicar

- **Pedro 8.** Exemplo: o plano vai de R$ 100 para R$ 120 e o sistema manda o e-mail avisando. Se o e-mail do cliente João falhar, o preço do João **continua R$ 100** até alguém abrir o painel, avisar de outra forma e clicar em liberar. A pergunta é: está certo assim?
- **Pedro 10.** Exemplo: (a) alguém da Tramo devolve o dinheiro pelo site do Mercado Pago, sem passar pelo painel; (b) o cliente liga no banco e diz que não reconhece a compra no cartão. Nos dois casos o sistema não cancela nada sozinho: cria um item no Financeiro para uma pessoa decidir e, no caso (b), suspende o acesso enquanto isso. Está certo assim?
- **Ralph 4.** Nos testes, o sistema criou na sua conta do Bling 2 clientes falsos, de nome "X" e documento "1". É só abrir Bling → Cadastros → Clientes, procurar "X" e excluir os dois.
