---
id: financeiro-anexos
titulo: Anexos dos lançamentos
resumo: O clipe de cada lançamento: anexar o comprovante (PDF, PNG ou JPG até 5 MB), abrir, baixar e excluir; os anexos saem com o lançamento.
modulo: financeiro
ordem: 8
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [anexo, anexos, comprovante, recibo, nota fiscal, boleto, pdf, anexar arquivo, ver anexos, baixar anexo, excluir anexo]
relacionados: [financeiro-receitas, financeiro-despesas, financeiro-editar-lancamento, arquivos-projeto]
arquivos: [src/components/finance/AnexosManager.tsx, src/services/anexoService.ts]
publico: sim
atualizado_em: 2026-10-31
aula:
---

Cada lançamento pode guardar os comprovantes: o recibo do contador, a nota da marcenaria, o boleto pago. Eles ficam na coluna **Anexos** da linha, atrás do clipe, e valem para receitas e despesas em todos os planos.

## Passo a passo

1. Em **Financeiro › Receitas** ou **Despesas**, salve o lançamento. A linha vazia não aceita anexo; o clipe só aparece depois de salvar.
2. Clique no clipe (**Ver anexos**) da linha. Com anexos, ele mostra o número.
3. Na janela **Anexos**, clique em **Adicionar Anexo** e escolha o arquivo. Um por vez.
4. Espere o **Enviando...** terminar. O arquivo aparece na lista com o nome e o tamanho.

![A janela Anexos de uma despesa, com um comprovante e o botão Adicionar Anexo](print:financeiro-anexos/01-anexos)
*Cada anexo tem os botões Abrir em nova aba, Baixar e Excluir.*

## Tipos e tamanho

**Tipos permitidos: PDF, PNG, JPG (máx. 5MB)**, como diz o rodapé da janela. Fora disso, o Tramo recusa antes de enviar: **nome: passa do limite de 5 MB (7,3 MB).** ou **nome: tipo não aceito. Anexos aceitam PDF, PNG e JPG até 5 MB.**

## Abrir, baixar e excluir

- **Abrir em nova aba**: abre o arquivo no navegador, por um link que vale 1 hora.
- **Baixar**: salva o arquivo no computador.
- **Excluir** (o **X** vermelho): abre a janela vermelha **Excluir anexo** — **Excluir o anexo "nome"? O arquivo sai e não dá para desfazer.** — e apaga o arquivo.

Os anexos ficam guardados por escritório; quem entra no Financeiro vê e mexe em todos.

## Quando o lançamento sai

Excluir um lançamento **apaga os anexos dele** junto, do armazenamento e da lista; a janela de excluir avisa. O mesmo vale para os lançamentos de uma série que saem pelas opções "futuros" e "todos", pela janela **Excluir programação** e pelas janelas que apagam meses de uma série (**Alterar Início**, **Estender**, a troca do dia de vencimento). Veja [O que dá para mudar num lançamento salvo](/ajuda/financeiro-editar-lancamento).

> [!ATENCAO]
> Baixe o comprovante antes de excluir o lançamento, se ainda precisar dele. Depois da exclusão, o arquivo não volta.

> [!CELULAR]
> No celular, o clipe funciona: dá para ver, abrir e enviar um comprovante (uma foto em JPG, por exemplo).

## Perguntas comuns

**Quero anexar dois arquivos.** Clique em **Adicionar Anexo** duas vezes; a janela recebe um arquivo por vez, sem limite de quantidade.

**O documento está em Word.** Converta para PDF antes: a janela aceita só PDF, PNG e JPG.

**A janela não fecha com Esc.** Use o **X** no canto da janela.
