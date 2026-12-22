---
id: projetos-financeiro
titulo: O botão Financeiro do projeto
resumo: A janela Financeiro do projeto (Valor Contratado, Total Recebido, Falta Receber e o Histórico de Receitas com Receber), só para os Sócios.
modulo: projetos
ordem: 13
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [financeiro do projeto, valor contratado, recebido, falta receber, receitas do projeto, orçamento do projeto, editar orçamento, quanto recebi]
relacionados: [projetos-horas, financeiro-valor-contratado, financeiro-receitas, conceito-categorias, projetos-pagina]
arquivos: [src/components/projects/modals/ProjectFinanceModal.tsx, src/pages/ProjectDetails.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O botão **Financeiro**, na barra da aba Processos, abre o resumo do dinheiro do projeto: quanto foi contratado, quanto já entrou e quanto falta. É uma leitura do Financeiro do escritório, filtrada por este projeto.

## A janela

![A janela Financeiro de um projeto](print:projetos-financeiro/01-financeiro-do-projeto)
*Três cartões no alto e, embaixo, cada receita do projeto.*

- **Valor Contratado**: o valor do contrato. Todo projeto nasce sem ele; quando o projeto vem de uma proposta, o **Fechar Contrato** já traz o **Valor Total Estimado** da proposta (se não conseguir gravá-lo, ele avisa na hora, com o valor, e pede para informá-lo aqui). O lápis **Editar Orçamento**, sempre visível no cartão, altera o valor (é o mesmo campo que entra na margem da aba Horas); aceita o valor do jeito brasileiro, recusa negativo e, em branco, limpa. Ao entrar no campo, o valor fica selecionado: o que você digita o substitui. Sem valor, o cartão mostra "—" e o botão **Informe o Valor Contratado**.
- **Total Recebido**: a soma das receitas do projeto já marcadas como recebidas, fora as de categorias marcadas **Não entra na saúde do projeto** (comissões de fornecedores, por exemplo) e as lançadas com a caixinha **entra na saúde do projeto** desmarcada (um reembolso, por exemplo), e, com Valor Contratado, a porcentagem do contratado.
- **Falta Receber**: o Valor Contratado menos o recebido. Sem Valor Contratado, mostra "—" e **Informe o Valor Contratado para ver quanto falta.** (nunca um número negativo). Se já entrou mais do que o contratado, mostra R$ 0,00 e quanto passou ("recebido acima do contratado").
- **Histórico de Receitas**: cada receita vinculada ao projeto (**1 lançamento**, **4 lançamentos**), com a data, o valor, o status (**Recebido** ou pendente) e, na coluna **Ação**, o botão **Receber** para marcar a parcela como recebida ou **Desmarcar** para desfazer. A comissão de fornecedor do projeto não aparece aqui (nos relatórios, ela fica numa sub-linha do projeto).

Aqui não se cria receita. As receitas são lançadas em **Financeiro › Receitas**, escolhendo o projeto no lançamento (veja [Lançar receitas](/ajuda/financeiro-receitas)); com a lista vazia, a janela diz **Nenhuma receita lançada para este projeto ainda.** e **Lance a receita em Financeiro › Receitas escolhendo este projeto.** Marcar como recebida por aqui é o mesmo que marcar em Receitas, com a data do recebimento em hoje. A conta do Falta Receber e de onde vem o Valor Contratado estão em [Valor Contratado e Falta Receber](/ajuda/financeiro-valor-contratado).

> [!QUEM-PODE]
> Só o Sócio Titular e o Administrador veem o botão **Financeiro** do projeto. O Gerente vê a aba Horas (custo), mas não as receitas.

> [!DICA]
> Uma receita lançada sem o projeto não aparece aqui, só no Financeiro geral. Ao lançar, escolha o projeto na linha da receita.

## Perguntas comuns

**O Valor Contratado está em branco.** Todo projeto nasce sem Valor Contratado. Se ele veio de uma proposta com **Valor Total Estimado**, o **Fechar Contrato** já trouxe o valor; nos outros casos, clique em **Informe o Valor Contratado** (ou no lápis **Editar Orçamento**) e digite o valor do contrato.

**Uma parcela recebida aparece como pendente.** Clique em **Receber** na linha dela, ou marque em **Financeiro › Receitas**; os dois lugares mostram a mesma coisa.

**Onde vejo as despesas do projeto?** Esta janela mostra só as receitas. As despesas vinculadas ao projeto ficam em **Financeiro › Despesas** e em **Relatórios › Despesa por Projeto**.
