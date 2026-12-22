---
id: financeiro-editar-lancamento
titulo: O que dá para mudar num lançamento salvo
resumo: O lápis Editar muda valor, data, pago, data do pagamento, observação e anexos; a classificação fica travada. E como excluir.
modulo: financeiro
ordem: 7
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [editar lançamento, corrigir lançamento, mudar valor, mudar data, mudar categoria, classificação travada, excluir lançamento, apagar lançamento, excluir receita, excluir despesa, lançamento programado excluir, encerrar a programação]
relacionados: [financeiro-receitas, financeiro-despesas, financeiro-pago-recebido, financeiro-categorias, financeiro-programados]
arquivos: [src/pages/financeiro/Receitas.tsx, src/pages/financeiro/Despesas.tsx, src/services/lancamentoService.ts, src/components/finance/LockedClassification.tsx, src/components/finance/DeleteLancamentoModal.tsx, src/utils/exclusaoLancamento.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

Depois de salvo, um lançamento aceita correções de valor, data e observação, mas não de classificação: a categoria, a despesa, o item, o projeto, o cliente e o fornecedor ficam travados. A regra existe para os relatórios e as subcategorias não saírem do lugar sem ninguém perceber.

## Editar

1. Em **Financeiro › Receitas** ou **Despesas**, passe o mouse sobre a linha e clique no lápis **Editar**.
2. A linha abre em modo de edição (verde em receitas, vermelha em despesas), com os campos que podem mudar.
3. Altere e clique no ✓ **Salvar** (ou ✕ **Cancelar**). A mensagem **Receita atualizada!** ou **Despesa atualizada!** confirma.

![Uma receita em edição na própria linha, com os campos travados em cinza](print:financeiro-editar-lancamento/01-edicao-na-linha)
*Dia, valor, recebido e observação editáveis; cliente, projeto e categoria em cinza, com a explicação embaixo.*

| Dá para mudar | Fica travado |
|---|---|
| **Dia** (e a data inteira, pelo calendário) | **Categoria** |
| **Valor** (do jeito brasileiro: "259,90"; ao entrar no campo o valor fica selecionado) | **Despesa** e **Item** (nas despesas) |
| **Recebido** / **Pago** e a **Data do recebimento** / **Data do pagamento** | **Projeto** |
| **Observação** | **Cliente / Fornecedor** |
| **Anexos** | |

Embaixo da linha, o Tramo lembra a regra: **Para mudar categoria, projeto ou itens, exclua e lance de novo. Para corrigir um nome, renomeie em Categorias.** Se a categoria gravada não existe mais, aparece **A categoria guardada deste lançamento não existe mais. Para corrigir, exclua e lance de novo.**

Na edição na linha, o Enter grava só a partir do campo **Observação**; nos outros campos, use o ✓.

## Lançamentos programados

Um lançamento com o selo **Auto** editado aqui muda **só ele**; a programação continua gerando os meses seguintes com os valores originais. Para mexer na série (este e os futuros, ou todos), edite pela tela **Financeiro › Orçamento**, que pergunta o alcance. Veja [Lançamentos programados](/ajuda/financeiro-programados).

## Excluir

1. Na linha, clique na lixeira **Excluir**.
2. A janela **Excluir Lançamento** mostra a descrição, a data, a categoria e o valor.
3. Em lançamento comum, a pergunta é **Tem certeza que deseja excluir este lançamento?**, com o aviso **Esta ação não pode ser desfeita. O lançamento e os anexos dele serão removidos.**
4. Em lançamento programado (**Auto**), a janela abre sempre em **Apagar lançamento deste mês** e pergunta **Como deseja excluir?**:
   - **Apagar lançamento deste mês**: só este. A programação continua nos próximos meses; **este mês não é recriado** (para tê-lo de novo, lance à mão).
   - **Apagar esse lançamento e os futuros**: este e os seguintes ainda não pagos, e a programação para.
   - **Apagar todos os lançamentos**: todos os não pagos da programação, passados e futuros, e a programação para.
   - No **último mês gerado** da programação, a primeira opção vira **Encerrar a programação neste mês**: apagar só esse mês não dá (a geração o criaria de novo), então a programação é encerrada nele e o lançamento sai (se já estiver pago, ele fica). O botão passa a ser **Encerrar e excluir**.
5. Clique em **Excluir**. A mensagem diz o que aconteceu: **Receita excluída.**, ou, nas opções de série, **3 lançamentos excluídos; o atual, já pago, ficou. A programação foi encerrada.**

Os anexos dos lançamentos excluídos saem junto, do armazenamento e da lista.

> [!ATENCAO]
> Lançamentos já pagos nunca são apagados pelas opções "futuros" e "todos": eles ficam, e a mensagem avisa. A opção "deste mês" apaga o lançamento mesmo pago. Não dá para desfazer uma exclusão.

> [!DICA]
> Errou a categoria de uma despesa com anexo? Baixe o anexo, exclua, lance de novo na categoria certa e anexe outra vez.

## Perguntas comuns

**Quero só corrigir o nome da despesa, que está com erro de digitação.** Renomeie em **Financeiro › Categorias**: o nome novo vai para os lançamentos e orçamentos que usam a categoria. Veja [Categorias financeiras](/ajuda/financeiro-categorias).

**O lápis abriu uma janela em vez da linha.** Isso acontece na tela **Orçamento**, nos lançamentos programados: a janela **Editar Lançamento** pergunta o alcance da mudança.

**Apaguei um lançamento programado "deste mês" e ele não voltou. Como recrio?** Lance-o à mão, em Receitas ou Despesas. A geração automática só completa os meses para a frente; um mês apagado fica apagado.
