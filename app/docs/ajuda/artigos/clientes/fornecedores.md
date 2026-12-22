---
id: fornecedores
titulo: Fornecedores
resumo: A lista de fornecedores (lojas, marcenarias, fabricantes), o cadastro, arquivar e excluir, e como ele entra nas receitas e nas despesas.
modulo: clientes
ordem: 6
papeis: [owner, admin, manager]
plano: suppliers
rotas: []
palavras_chave: [fornecedores, fornecedor, novo fornecedor, marcenaria, loja, parceiro, receita por fornecedor, vincular a fornecedor, comissão]
relacionados: [financeiro-fornecedores, clientes-cadastrar, financeiro-categorias, clientes-abas, clientes-copiar-contatos, templates-cotacoes-setores, projetos-cotacoes]
arquivos: [src/components/clients/SuppliersList.tsx, src/components/clients/SupplierForm.tsx, src/services/supplierService.ts, src/pages/Clients.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

**Fornecedores** são as empresas parceiras do escritório: lojas, marcenarias, fabricantes, os que pagam comissão ou vendem para os seus projetos. Eles ficam na página **Clientes**, numa lista própria, e entram no Financeiro dos dois lados: nas **receitas** (a categoria marcada para fornecedor pede o fornecedor no lugar do cliente) e nas **despesas** (o campo **Fornecedor** da linha).

## A lista

1. No menu, abra **Clientes e Fornecedores** e clique em **Fornecedores**, no alto.
2. A lista tem **Nome**, **Contato** (telefone com máscara), **Tipo de produto** e **Ações** (arquivar, **Editar** e **Excluir**), a busca **Buscar fornecedores...**, **Copiar contatos** e a contagem (**1 cadastrado**, **N arquivados**).

![A lista de fornecedores, com o botão Novo Fornecedor](print:fornecedores/01-fornecedores)
*A lista mostra o nome, o contato e o tipo de produto de cada fornecedor.*

## Cadastrar e editar

1. Clique em **Novo Fornecedor**.
2. Na janela, preencha **Nome** (obrigatório), **CNPJ** e o **Telefone** (os dois ganham a máscara enquanto você digita), o **Contato** (nome e **E-mail**), **Tipo de produto** (por exemplo, "Ferragens, Marcenaria, Iluminação") e **Observações**.
3. Clique em **Salvar**.

Nos planos com as **Cotações** (Pro e Premium), os **Tipos** do fornecedor são os setores das cotações do escritório (Marcenaria/Modulado, Marmoraria, Iluminação…), e pode marcar mais de um: ao cotar num setor, os fornecedores daquele tipo aparecem primeiro. Os setores se arrumam em **Processos e Templates › Cotações**; veja [Os setores das cotações](/ajuda/templates-cotacoes-setores). Um fornecedor com cotação não se exclui: arquive-o.

- O nome é único no escritório: **Já existe um fornecedor com esse nome.** Se o repetido estiver arquivado, a janela oferece **Desarquivar "nome" em vez de criar um novo**.
- **Editar** abre a mesma janela com os dados preenchidos.

## Arquivar e excluir

- **Arquivar** pergunta antes: o fornecedor deixa de aparecer nas sugestões de lançamento, e o histórico fica. Um fornecedor arquivado não volta sozinho por um lançamento: um nome arquivado digitado numa receita é recusado até ser desarquivado. **Ver Arquivados** mostra os arquivados; de lá, desarquivar não pede confirmação.
- **Excluir** (a gestão): o Tramo confere o uso antes e faz uma pergunta só. Um fornecedor livre abre a janela vermelha **Excluir fornecedor** (**Excluir "nome" permanentemente?**). Um fornecedor usado por lançamentos ou lançamentos previstos não se exclui: a janela **Fornecedor em uso** explica (**Arquive-o em vez de excluir.**) e pergunta **Arquivar "nome" agora?**

## O fornecedor no Financeiro

- Em **Financeiro › Categorias**, a categoria principal de receita pode ser marcada com **Vincular a fornecedor em vez de cliente**. Numa categoria assim (por exemplo, "Comissões"), o lançamento de receita pede o **fornecedor** na coluna **Cliente / Fornecedor**, e um nome novo digitado ali cria o fornecedor.
- O mesmo vale nos lançamentos programados de **Orçamento**, na aba Receitas.
- O relatório **Receita por Fornecedor** soma o que cada um rendeu.
- Em **Financeiro › Despesas**, o fornecedor é escolhido na própria **Despesa** (com o caminhão), ao lado das Despesas comuns; o relatório **Despesa por Fornecedor** soma o que foi pago a cada um. O passo a passo está em [Fornecedores no Financeiro](/ajuda/financeiro-fornecedores).

> [!QUEM-PODE]
> Cadastrar, editar, arquivar e excluir fornecedores é da gestão: Sócio Titular, Administrador e Gerente. Os lançamentos e as categorias do Financeiro são do Sócio Titular e do Administrador.

> [!DICA]
> Preencha o **Tipo de produto**: a busca procura também nele, então "marcenaria" acha todas as marcenarias.

## Perguntas comuns

**Não vejo o botão Fornecedores.** Fornecedores são do plano Pro em diante. No Basic, a gestão vê o cadeado **Fornecedores · Disponível no plano Pro**.

**Cadastrei o fornecedor e ele não aparece na despesa.** Confira se ele não está arquivado: a lista da **Despesa**, em Despesas, sugere só os ativos. Desarquive em **Ver Arquivados**.

**Posso excluir um fornecedor que já teve lançamentos?** Não. Num fornecedor em uso, a única pergunta é **Arquivar "nome" agora?**; os lançamentos continuam ligados a ele.
