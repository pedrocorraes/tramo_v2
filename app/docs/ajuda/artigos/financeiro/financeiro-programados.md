---
id: financeiro-programados
titulo: Lançamentos programados: parcelas e contas que se repetem
resumo: Novo Lançamento Previsto: único, parcelado ou recorrente; o selo Auto, editar a série, a lista Programações e como encerrar.
modulo: financeiro
ordem: 9
papeis: [owner, admin]
plano: finance_budget
rotas: [/financeiro/orcamento]
palavras_chave: [aporte programado, aporte do sócio, lançamento previsto, lançamento programado, recorrente, parcelado, parcelas, conta fixa, aluguel todo mês, repetir todo mês, programação, programações, auto, dia de vencimento, alterar dia de vencimento, parar recorrência, encerrar programação, excluir programação]
relacionados: [financeiro-orcamento-metas, financeiro-pago-recebido, financeiro-editar-lancamento, financeiro-receitas, financeiro-despesas]
arquivos: [src/pages/financeiro/Orcamentos.tsx, src/components/finance/LancamentoPrevistoModal.tsx, src/services/lancamentoPrevistoService.ts, src/components/finance/EditLancamentoModalWithScope.tsx, src/components/finance/ChangeDueDayModal.tsx, src/components/finance/ProgramacoesList.tsx, src/utils/programacaoSituacao.ts, src/hooks/useLancamentosAutomaticos.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O aluguel de todo mês, a internet, as quatro parcelas de um contrato: em vez de lançar um por um, você cadastra a regra uma vez e o Tramo cria os lançamentos, todos pendentes, com o selo **Auto**. A regra se chama **programação**. Isso fica em **Financeiro › Orçamento**, na seção **Lançamentos Programados**, e é do plano Pro em diante.

## Criar

1. Abra **Financeiro › Orçamento** e a aba **Receitas** ou **Despesas**.
2. Escolha o mês em que a programação começa (a janela já abre nesse mês, no dia 1).
3. Clique em **Novo Lançamento Previsto**.
4. Em receita: **Projeto (opcional)**, **Cliente / Fornecedor** e **Categoria**. Escolher o projeto preenche o cliente e a categoria. Em despesa: **Categoria**, **Despesa** e **Item (opcional)**, como na tela Despesas: a Despesa pode ser um nome comum ou um fornecedor do cadastro (com o caminhão). Na categoria só de fornecedores, o campo se chama **Despesa (fornecedor do cadastro)** e a janela avisa **Esta categoria é só de fornecedores: a Despesa é um fornecedor do cadastro**; um nome que não está no cadastro pergunta, ao salvar, se cria o fornecedor (**Criar fornecedor**). Os lançamentos gerados ficam com o fornecedor da Despesa. Veja [Lançar despesas](/ajuda/financeiro-despesas).
5. O valor: **Valor Total** no parcelado e no único; **Valor de cada mês** no recorrente (o rótulo muda ao marcar a caixa). O campo é o de valor do Financeiro: aceita "1.234,56", "42000" e "1,5", mostra o valor formatado ao sair e seleciona o valor ao entrar.
6. Escolha o tipo:
   - **Único**: deixe a caixa desmarcada e **Número de Parcelas (opcional)** vazio. Nasce 1 lançamento.
   - **Parcelado**: informe o **Número de Parcelas** (de 2 a 120). O valor total é dividido; a prévia mostra **Valor de cada parcela**. Nascem todas as parcelas de uma vez, uma por mês, com a descrição **Nome (Parcela 1/4)**, **(Parcela 2/4)**…
   - **Recorrente**: marque **É recorrente (aparece todos os meses)**. Nascem **12 lançamentos** (o mês de início e os 11 seguintes). Depois, a série continua sozinha enquanto o escritório usa o Financeiro: quando faltam três meses (ou menos) para o último lançamento da série, o Tramo cria mais 12 de uma vez assim que alguém abre o **Painel do Financeiro**, os **Relatórios**, **Receitas**, **Despesas** ou **Orçamentos e Metas**. Se ninguém abrir nenhuma dessas telas por muitos meses, a série espera: os meses que faltam aparecem na próxima vez que alguém abrir.
7. **Data de Início**: o mês é o primeiro da programação e o dia vira o dia de vencimento de todas (**O dia escolhido se repete em cada ocorrência futura.**). Num mês mais curto, vale o último dia.
8. **Observação (opcional)** e **Salvar**. A mensagem **Lançamento previsto criado com sucesso!** confirma. Se a geração dos meses falhar, o Tramo avisa.

![A janela Novo Lançamento Previsto de uma despesa recorrente](print:financeiro-programados/01-novo-lancamento-previsto)
*Categoria, despesa e item como na tela Despesas; a caixa "É recorrente" e a data de início.*

Por exemplo: uma internet de R$ 249,90, com vencimento no dia 10 e recorrente desde julho, gera as despesas de julho em diante, pendentes; cada mês entra no caixa quando for marcado como pago.

**O aporte programado de um sócio.** Na receita, o **Cliente / Fornecedor** também lista os sócios, com a etiqueta **SÓCIO**. Escolher um sócio (ou a categoria **Aportes dos sócios**) põe a janela no modo sócio: o projeto sai e fica bloqueado, e sem o sócio a janela não salva (**Escolha o sócio**). Os lançamentos gerados vão para **Aportes dos sócios › Nome do sócio**, sem cliente e sem projeto. Veja [Lançar receitas](/ajuda/financeiro-receitas#o-aporte-de-um-socio).

## Onde os lançamentos aparecem

- Em **Receitas** e **Despesas**, no mês de cada um, com o selo **Auto** ("Lançamento gerado automaticamente"). Marcar como pago segue a regra da data prevista. Veja [Marcar como pago ou recebido](/ajuda/financeiro-pago-recebido).
- Em **Financeiro › Orçamento**, a tabela **Lançamentos Programados** lista os do mês escolhido, com **Data**, **Descrição**, **Categoria**, **Valor**, **Status** (**Pago** / **Pendente**) e os ícones **Editar** e **Excluir**.
- Embaixo dela, a lista **Programações**: as regras, com a situação e quantos lançamentos cada uma tem (veja abaixo).
- No bloco da meta, **Programado** soma os programados do mês — informação própria, não é meta. Veja [Orçamento e metas do mês](/ajuda/financeiro-orcamento-metas).

## Editar a série

O lápis da tabela de **Orçamento** abre a janela **Editar Lançamento**, com **Valor**, **Data**, **Observação** e a marcação de pago (a classificação fica travada, como em toda edição). Ao clicar em **Continuar**, a janela pergunta **Como deseja aplicar as alterações?**:

- **Editar apenas este lançamento**;
- **Editar este e os futuros lançamentos**;
- **Editar todos os lançamentos** (passados, presente e futuros).

A regra da série é uma só: **o lançamento aberto recebe tudo o que foi digitado nele** (valor, observação, pago e a data do pagamento), mesmo que já esteja pago. **Nos outros da série mudam só o valor, a descrição e a observação, e só nos que ainda não foram pagos.** Pago e data do pagamento são sempre de cada lançamento. A caixa **Incluir também os meses já pagos** (desmarcada por padrão) estende a mudança de valor, descrição e observação aos já pagos — e o aviso lembra: **Muda o valor desses meses na DRE e no caixa**; mesmo assim, pago e a data do pagamento nunca mudam.

Num **recorrente**, mudar a data tem janelas próprias (e os outros campos alterados são gravados antes, no próprio lançamento):

- mudar só o **dia** abre **Alterar Dia de Vencimento**: **Apenas este lançamento**, **Este e todos os futuros** ou **Todos os lançamentos**, com a opção **Incluir lançamentos já pagos na alteração**;
- no **primeiro lançamento da série**, mudar o mês para trás abre **Estender … Recorrente** (cria os meses anteriores, com a opção **Excluir lançamentos existentes no período**); mudar o mês para a frente abre **Alterar Início da … Recorrente** (**Manter todos os lançamentos existentes** deixa os anteriores como estão, ainda ligados à programação).

Pelo lápis das telas **Receitas** e **Despesas**, a mudança vale só para aquele lançamento.

## A lista Programações

Em **Financeiro › Orçamento**, embaixo dos Lançamentos Programados, a lista **Programações** mostra cada regra com a situação:

- **Em andamento**: ainda há lançamento pendente (ou a recorrente continua gerando);
- **Concluída**: parcelada com todas as parcelas pagas ou recebidas;
- **Encerrada**: alguém encerrou (recorrente desligada, ou parcelada sem pendentes e com parcelas faltando).

A coluna dos lançamentos diz **2 de 4 recebidas** (parcelada) ou **4 pagos · 8 pendentes** (recorrente). É o único lugar em que uma programação sem lançamento aparece.

## Encerrar ou excluir uma programação

Não há data de término. Para parar, use a lixeira **Excluir programação** da lista **Programações**:

- **com lançamento pago ou recebido**, a programação **não sai**: a janela explica que os pagos ficam no Financeiro, ligados a ela, e pergunta **Encerrar a programação?** Ao confirmar (**Encerrar**), ela para de gerar, os pendentes saem com os anexos e os pagos continuam;
- **sem nenhum pago**, a janela pergunta **Excluir de vez a programação "…"?**, avisa que os pendentes saem com os anexos, e o botão **Excluir** apaga a programação de vez;
- uma programação já concluída ou encerrada, só com pagos, fica (a janela avisa) para os lançamentos continuarem ligados a ela.

As outras saídas continuam valendo: excluir um lançamento da série com **Apagar esse lançamento e os futuros** ou **Apagar todos os lançamentos** também encerra a programação; e, no último mês gerado, a janela de excluir oferece **Encerrar a programação neste mês**. Veja [O que dá para mudar num lançamento salvo](/ajuda/financeiro-editar-lancamento).

> [!DICA]
> Os meses novos são criados quando alguém abre uma tela do Financeiro (o Painel, os Relatórios, Receitas, Despesas ou Orçamentos e Metas). Se um mês mais à frente aparecer sem a conta fixa, abra Receitas ou Despesas naquele mês: a série se completa na hora, e a faixa **Não foi possível gerar os lançamentos automáticos…** avisa se algo falhar. Um mês apagado com "deste mês" não é gerado de novo.

> [!ATENCAO]
> Ao editar "este e os futuros" ou "todos", confira a caixinha de pago da janela: ela vale só para o lançamento aberto. Os outros nunca mudam de pago nem de data do pagamento.

## Perguntas comuns

**Cadastrei o aluguel como recorrente e vieram 12 meses de uma vez. É normal?** Sim. Eles nascem pendentes e só entram no caixa quando marcados como pagos. Mais 12 aparecem quando alguém abre o Painel do Financeiro, os Relatórios, Receitas, Despesas ou Orçamentos e Metas perto do fim da série (a três meses ou menos do último).

**Ninguém abriu o Financeiro por meses. A conta fixa sumiu dos meses novos?** Não: a programação continua valendo. Os meses que faltam são criados na próxima vez que alguém abrir o Painel do Financeiro, os Relatórios, Receitas, Despesas ou Orçamentos e Metas.

**Mudei o valor "deste e dos futuros" e o mês seguinte veio com o valor antigo.** A mudança vale para os lançamentos já criados; a regra continua com o valor original. Para mudar de vez, encerre a programação e crie outra com o valor novo.

**Uma parcelada apareceu "Encerrada · 1 de 5 recebidas".** Alguém encerrou a programação depois de receber a primeira parcela (pela lista Programações ou apagando "esse e os futuros"): as 4 pendentes saíram e a recebida ficou. Para ter as parcelas de novo, crie outra programação com as que faltam.
