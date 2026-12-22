---
id: clientes-cadastrar
titulo: Cadastrar e editar um cliente
resumo: O cadastro do cliente (pessoa física ou jurídica), o rascunho que o Tramo guarda e o aviso de nome parecido.
modulo: clientes
ordem: 1
papeis: [owner, admin, manager]
plano:
rotas: [/clients/new]
palavras_chave: [novo cliente, cadastrar cliente, cliente, pessoa física, pessoa jurídica, cpf, cnpj, telefone, whatsapp, endereço, editar cliente]
relacionados: [clientes-abas, clientes-ficha, clientes-arquivar, fornecedores, projetos-criar]   # sem espaço (5): comece-categoria-e-template
arquivos: [src/components/clients/ClientForm.tsx, src/components/clients/ClientsList.tsx, src/pages/Clients.tsx, src/hooks/useStuckHeader.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O cliente é quem contrata o projeto. O cadastro guarda os dados de contato, os documentos e o endereço, e alimenta os projetos, o portal e o Financeiro. Para abrir um projeto, só o nome é obrigatório; o resto pode vir depois.

Na mesma página ficam os **fornecedores**: o botão **Fornecedores**, no alto da página, troca a lista. Fornecedores são as empresas parceiras do escritório (lojas, marcenarias, fabricantes), cadastradas à parte dos clientes. No Financeiro, a categoria principal de receita marcada **Vincular a fornecedor em vez de cliente** faz o lançamento pedir o fornecedor no lugar do cliente, e o relatório **Receita por Fornecedor** soma o que cada um rendeu. Fornecedores é do plano Pro em diante. Veja [Fornecedores](/ajuda/fornecedores) e, para a comissão lançada como receita, [Fornecedores no Financeiro](/ajuda/financeiro-fornecedores).

## Passo a passo

1. No menu, abra **Clientes e Fornecedores** (no plano Basic, o item se chama **Clientes**).
2. Clique em **Novo Cliente**.

![A página Clientes com o botão Novo Cliente em destaque](print:clientes-cadastrar/01-novo-cliente)
*A lista mostra os clientes em três abas: **Clientes Ativos**, **Leads / Prospectos** e **Antigos** (no celular, **Ativos**, **Leads** e **Antigos**).*

3. Escolha **Pessoa Física** ou **Pessoa Jurídica**. A escolha muda os campos: CPF, RG, data de nascimento e ocupação para pessoa física; CNPJ, inscrição estadual e ramo de atividade para pessoa jurídica.
4. Preencha **Nome Completo / Razão Social**. É o único campo obrigatório.
5. Preencha o que tiver: **Telefone / WhatsApp**, **E-mail**, o endereço (**CEP**, **Rua / Logradouro**, **Número**, **Complemento**, **Bairro**, **Cidade**, **Estado (UF)**) e as observações. Ao digitar o **CEP**, o Tramo preenche a rua, o bairro, a cidade e o estado.
6. Clique em **Salvar Cliente**. O cabeçalho do cadastro (a seta de voltar, o título, **Cancelar** e **Salvar Cliente**) fica grudado no alto enquanto você rola, também no celular: o botão está sempre à mão.

![O cadastro de um cliente pessoa física preenchido](print:clientes-cadastrar/02-cadastro)
*Os campos mudam entre pessoa física e jurídica. O cabeçalho com o Salvar Cliente acompanha a rolagem.*

## Editar um cliente

Na lista, clique em **Editar** (ou no nome) na linha do cliente. A ficha do cliente abre; clique em **Editar Dados**, mude o que precisar e clique em **Salvar**. Um campo apagado ali apaga o dado de verdade. A ficha edita os dados principais e o endereço; o estado (UF) e as observações ficam só no cadastro. Veja [A ficha do cliente](/ajuda/clientes-ficha).

## O que acontece depois

- O cliente aparece na aba **Leads**. Ele passa a **Ativos** quando tem um projeto em andamento ou em acompanhamento, e a **Antigos** quando tudo o que tem está arquivado ou é proposta recusada. O Tramo classifica sozinho; não se escolhe à mão. Veja [Ativos, Leads e Antigos](/ajuda/clientes-abas).
- A **data de nascimento** entra no cartão **Aniversários** do Dashboard, visível para a gestão.
- O cliente fica disponível no campo **Cliente** da janela **Novo Projeto**; pelo **+ Novo Projeto** da ficha dele, a janela já vem com o cliente travado. No cartão **Nova Proposta Rápida** (plano Premium) o nome é digitado; se for igual ao de um cliente que já existe, o Tramo pergunta se usa o existente.

> [!DICA]
> Fechou o cadastro sem salvar? O Tramo pergunta antes (**O cadastro deste cliente ainda não foi salvo.**, com **Continuar editando**, **Sair sem salvar** e **Salvar e sair**). Se a página recarregar, ao abrir de novo ele oferece **Recuperamos o cadastro que você estava preenchendo…**, com **Descartar** e **Usar**. O rascunho fica só neste aparelho, por 7 dias.

> [!ATENCAO]
> A janela **Novo Cliente** não confere o nome: só CPF ou CNPJ repetido é recusado (**Este CPF já está cadastrado.**). Quem confere o nome igual, inclusive de cliente arquivado, são a janela **Novo Projeto** (**Usar o existente**, **Reativar e usar**, **Criar mesmo assim**) e a **Nova Proposta Rápida** (**Usar o cliente existente**, **Criar novo mesmo assim**). Prefira usar o existente para não duplicar.

## Perguntas comuns

**Posso cadastrar o cliente de dentro do projeto?** Sim. Na janela **Novo Projeto**, use **Novo cliente**: ele pede o **Nome completo** (obrigatório), o **Telefone** e o **E-mail**. Complete o cadastro depois, em **Clientes**.

**Cadastrei um cliente errado.** Na linha dele, em **Ações**, use **Arquivar**: o cliente some das listas e pode voltar. **Excluir** (a gestão: Sócio Titular, Administrador e Gerente) apaga o cadastro de vez, só quando o cliente não tem projeto; o Tramo pede a palavra "excluir" e os lançamentos ficam com o nome dele. Veja [Arquivar ou excluir um cliente](/ajuda/clientes-arquivar).

**O Coordenador cadastra clientes?** Não. Só a gestão: Sócio Titular, Administrador e Gerente.
