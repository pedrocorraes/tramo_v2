---
id: projetos-cotacoes
titulo: Cotações do projeto
resumo: A aba Cotações do projeto: os setores, lançar a cotação de cada fornecedor, comparar, fechar e a estimativa.
modulo: projetos
ordem: 14
papeis: [owner, admin, manager]
plano: project_quotes
rotas: [/projects/:id]
palavras_chave: [cotação, cotações, orçamento de fornecedor, comparar orçamentos, marcenaria, marmoraria, iluminação, vidraçaria, fechar cotação, estimativa, total fechado, a fechar, setor da cotação]
relacionados: [templates-cotacoes-setores, fornecedores, arquivos-tipos-aceitos]
arquivos: [src/components/projects/cotacoes/ProjectCotacoesTab.tsx, src/components/projects/cotacoes/CotacaoFormModal.tsx, src/components/projects/cotacoes/CotacoesCompararModal.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

As **Cotações** organizam os orçamentos que o escritório pede aos fornecedores para a obra de um projeto: a marcenaria, a marmoraria, a iluminação. A aba **Cotações** fica na página do projeto, só para a gestão, nos planos **Pro** e **Premium**. O cliente não vê.

![A aba Cotações do projeto, com os setores e as cotações](print:projetos-cotacoes/01-cotacoes)
*No alto, Total fechado, A fechar e Estimativa; embaixo, um cartão por setor, com as cotações de cada fornecedor: a Marcenaria/Modulado já fechada, a Marmoraria com uma cotação aguardando resposta.*

## Os setores

O projeto mostra **todos os setores da lista do escritório** (a de partida: Iluminação, Marmoraria, Marcenaria/Modulado, Cortina/Papel, Vidraçaria, Móvel/Adorno, mais os que forem criados). O que o projeto não precisa, oculte no cartão do setor (**Ocultar**); **Mostrar ocultos** traz de volta. Um setor com cotação não se oculta. **Novo setor**, dentro do projeto, cria o setor na lista do escritório (ele aparece nos outros projetos também). A lista se arruma em **Processos e Templates › Cotações**: veja [Os setores das cotações](/ajuda/templates-cotacoes-setores).

## Lançar uma cotação

1. No cartão do setor, clique em **+ Cotação**.
2. Escolha o **Fornecedor** do cadastro (os do tipo daquele setor vêm primeiro). Não está lá? **Novo fornecedor** cria no cadastro do escritório, já com o setor marcado como tipo.
3. Preencha o **Valor (R$)** — ou lance os **itens** (descrição, quantidade, unidade, valor; **Colar de uma planilha** traz várias linhas de uma vez) e o valor passa a ser a soma deles.
4. Se quiser, **Pedido em**, **Recebida em**, **Prazo de entrega**, **Condição de pagamento**, **Frete** e as **Observações**, e o **Arquivo da cotação** (um por cotação: PDF, imagem, Excel ou Word — veja [Os tipos de arquivo aceitos](/ajuda/arquivos-tipos-aceitos)).
5. Salve. Sem valor ainda, a cotação fica **Aguardando resposta** (com há quantos dias foi pedida); quando o fornecedor responder, **Registrar resposta** abre a cotação para lançar o valor.

## Comparar e fechar

- **Comparar**, no cartão do setor, põe as cotações lado a lado: **Por cotação (o total)** ou **Por item**, com a **menor** marcada e a **Diferença para a menor**.
- **Fechar com este** fecha o setor com aquele fornecedor: a linha fica verde e o setor mostra **Fechado · fornecedor · valor**. Com itens, dá para fechar **item a item** (cada item com um fornecedor); **Partes** fecha só uma parte da cotação com aquele fornecedor (por exemplo, a cozinha). **Desfazer** desfaz o fechamento. A cotação de menor valor do setor ganha o selo **menor valor**.
- No alto da aba: **Total fechado** (a soma do que já fechou), **A fechar** (os setores visíveis ainda sem fechamento) e **Estimativa** (o fechado mais o menor valor de cada setor ou item que falta). O setor oculto não conta.

> [!ATENCAO]
> As Cotações **não lançam nada no Financeiro**. A comissão de um fornecedor, se houver, é lançada à mão em Receitas. O **Total fechado** é separado do Valor Contratado do projeto.

## Perguntas comuns

**Não vejo a aba Cotações.** Ela é da gestão e dos planos Pro e Premium.

**Posso cotar com um fornecedor que não está no cadastro?** Cadastre-o pelo **Novo fornecedor**, dentro da própria cotação: nome, tipos e telefone.
