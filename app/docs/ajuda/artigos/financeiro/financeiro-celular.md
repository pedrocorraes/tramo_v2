---
id: financeiro-celular
titulo: O Financeiro no celular
resumo: No telefone o Financeiro é para consulta e para marcar o que foi pago: o aviso no alto, o que some e o que continua funcionando.
modulo: financeiro
ordem: 22
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [financeiro no celular, celular, telefone, consulta, lançar pelo celular, aviso no celular, use o computador, marcar pago no celular]
relacionados: [celular-o-que-da-para-fazer, financeiro-painel, financeiro-receitas, financeiro-pago-recebido, financeiro-anexos]
arquivos: [src/components/layout/Layout.tsx, src/components/ui/DesktopNotice.tsx, src/pages/financeiro/Receitas.tsx, src/components/finance/MonthSelector.tsx]
publico: sim
atualizado_em: 2026-10-31
aula:
---

No celular, o Financeiro serve para olhar e para dar baixa: o saldo, o que vence, a parcela que entrou. Lançar e editar ficam para o computador. O próprio Tramo avisa isso numa linha cinza no alto de todas as telas do grupo: **No celular o Financeiro é para consulta e para marcar o que foi pago. Para lançar e editar, use o computador.**

![A tela Receitas no celular, com o aviso no alto e o seletor de mês](print:financeiro-celular/01-receitas-no-celular)
*O aviso fecha no ✕ e volta numa aba nova. O mês é escolhido nas setas.*

## O que muda no telefone

- **O aviso** aparece abaixo de 768 px de largura e some no ✕ até a próxima aba.
- **Receitas e Despesas**: a faixa de meses vira o seletor com as setas (**‹ Julho de 2026 ›**); as linhas vazias de lançamento e a coluna **Ações** (lápis e lixeira) ficam escondidas, na mesma largura em que o aviso aparece. Um mês sem lançamentos diz **Nenhuma receita em …** (ou **Nenhuma despesa em …**).
- **Dashboard Financeiro**: os cartões ficam um embaixo do outro; os gráficos continuam.
- **Relatórios**: as abas correm de lado; as tabelas largas (as de mês a mês) rolam de lado dentro do cartão.
- **Orçamento**: o seletor de mês com setas e os cartões da meta um embaixo do outro.

## O que continua funcionando

- A caixinha **Recebido** / **Pago** da lista: dá para dar baixa numa parcela pelo celular, com a mesma regra da data. Veja [Marcar como pago ou recebido](/ajuda/financeiro-pago-recebido).
- Os **Anexos**: abrir, baixar e enviar um comprovante (inclusive uma foto da câmera, em JPG).
- Os cartões, os blocos de contas e os relatórios, todos de leitura.

> [!DICA]
> Recebeu um pagamento na rua? Abra **Financeiro › Receitas** no celular, ache a parcela no mês e marque **Recebido**. O resto fica para o computador.

## Perguntas comuns

**Quero lançar uma despesa pelo celular agora.** Hoje não dá pela tela do telefone. Anote e lance no computador.

**O aviso some e volta.** Ele fica fechado só na aba em que você fechou. Numa aba nova, aparece outra vez.
