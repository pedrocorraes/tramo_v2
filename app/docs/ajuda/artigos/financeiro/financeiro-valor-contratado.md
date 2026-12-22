---
id: financeiro-valor-contratado
titulo: Valor Contratado e Falta Receber
resumo: De onde vem o Valor Contratado (Fechar Contrato ou o botão Financeiro), a conta do Falta Receber e o que não entra.
modulo: financeiro
ordem: 13
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [valor contratado, valor do contrato, falta receber, total recebido, editar orçamento, informe o valor contratado, valor total estimado, fechar contrato, parcelas do projeto, % do contratado]
relacionados: [projetos-financeiro, conceito-ciclo-do-projeto, financeiro-receitas, financeiro-categorias, projetos-horas]
arquivos: [src/components/projects/modals/ProjectFinanceModal.tsx, src/services/projectFinanceService.ts, src/services/proposalService.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Cada projeto tem um **Valor Contratado**: o valor do contrato. Com ele, o botão **Financeiro** do projeto mostra quanto já entrou e quanto falta. Este artigo explica de onde o valor vem e como a conta é feita; o botão e a janela estão em [O botão Financeiro do projeto](/ajuda/projetos-financeiro).

## De onde vem o Valor Contratado

- **Projeto que veio de uma proposta**: ao clicar em **Fechar Contrato**, o resumo "O que vai acontecer" diz o que acontece com o valor: **R$ X, o Valor Total Estimado da proposta — dá para mudar depois em Financeiro › Editar Orçamento**; ou **mantém R$ X (o projeto já tem Valor Contratado)**; ou **fica em branco — a proposta não tem Valor Total Estimado; informe depois em Financeiro › Editar Orçamento**. O Tramo só copia o valor da proposta quando o projeto ainda não tem nenhum.
- **Projeto criado pelo Novo Projeto, ou projeto antigo sem valor**: o cartão mostra **—** e o botão **Informe o Valor Contratado**. Clique, digite o valor e salve. Depois, o lápis **Editar Orçamento** (sempre visível no cartão, também no toque) muda o valor. O campo aceita o valor do jeito brasileiro ("36.000,00"), recusa negativo e, em branco, limpa o Valor Contratado (o cartão volta a **—**); ao entrar no campo, o valor fica selecionado e o que você digita o substitui.

Se o Fechar Contrato não conseguir gravar o valor, a janela final avisa: **Contrato fechado, mas o Valor Total Estimado (R$ X) não foi levado para o Valor Contratado do projeto — informe em Financeiro › Editar Orçamento**.

![A janela Financeiro do Projeto com o Valor Contratado, o Total Recebido e o Falta Receber](print:financeiro-valor-contratado/01-financeiro-do-projeto)
*Cobertura Bosque Alto: R$ 36.000,00 contratados, R$ 18.000,00 recebidos (50%), R$ 18.000,00 a receber.*

## A conta

- **Total Recebido** = a soma das receitas do projeto marcadas como recebidas, fora as de categorias **Não entra na saúde do projeto** (comissões, por exemplo) e as receitas lançadas com a caixinha **entra na saúde do projeto** desmarcada (um reembolso, por exemplo — veja [Lançar receitas](/ajuda/financeiro-receitas)). Com Valor Contratado, mostra **X,X% do contratado**.
- **Falta Receber** = Valor Contratado − Total Recebido. Não é a soma das parcelas pendentes: se você lançou só duas das quatro parcelas, o Falta Receber continua certo, porque parte do contrato.
- Recebeu mais do que o contratado? Falta Receber mostra R$ 0,00 e **R$ X recebido acima do contratado**.
- Sem Valor Contratado, os dois cartões mostram **—** e o texto **Informe o Valor Contratado para ver quanto falta.** Nunca aparece um número negativo.

No escritório de demonstração, a Cobertura Bosque Alto tem R$ 36.000,00 contratados em quatro parcelas de R$ 9.000,00: duas recebidas (R$ 18.000,00, 50%), uma vencida e uma a vencer. A comissão da marcenaria sobre esse projeto (R$ 1.250,00) não entra no Total Recebido, porque a categoria dela não entra na saúde do projeto.

## O que o Valor Contratado alimenta

- O botão **Financeiro** do projeto e o **FINANCEIRO** na ficha do cliente.
- A aba **Horas** do projeto, onde a margem esperada compara o custo das horas com o valor contratado. Veja [A aba Horas do projeto](/ajuda/projetos-horas).
- O portal do cliente (Pro em diante), que mostra o contratado, o recebido e as parcelas.

> [!ATENCAO]
> As parcelas não nascem com o Valor Contratado. Lance-as em **Financeiro › Receitas**, escolhendo o projeto, ou de uma vez em **Financeiro › Orçamento › Novo Lançamento Previsto** com o número de parcelas. Veja [Lançamentos programados](/ajuda/financeiro-programados).

## Perguntas comuns

**O Falta Receber está maior que o contrato.** O Valor Contratado está errado. Clique no lápis **Editar Orçamento** e corrija. Sem Valor Contratado, o cartão não mostra número nenhum.

**Mudei o valor da proposta depois de fechar o contrato.** O projeto não acompanha: ajuste o Valor Contratado pelo lápis **Editar Orçamento**.
