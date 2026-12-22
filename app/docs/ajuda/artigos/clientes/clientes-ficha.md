---
id: clientes-ficha
titulo: A ficha do cliente
resumo: Os Dados Cadastrais, o botão Editar Dados (com o Salvar sempre à mão), os projetos do cliente e o + Novo Projeto, já com o cliente travado.
modulo: clientes
ordem: 3
papeis: [owner, admin, manager]
plano:
rotas: [/clients/:id]
palavras_chave: [ficha do cliente, dados cadastrais, editar dados, projetos do cliente, ver detalhes, cpf, cnpj, endereço do cliente, novo projeto do cliente]
relacionados: [clientes-abas, clientes-cadastrar, projetos-criar, projetos-financeiro]
arquivos: [src/components/clients/ClientDetails.tsx, src/pages/Clients.tsx, src/services/clientService.ts, src/hooks/useStuckHeader.ts, src/hooks/useBackNavigation.ts, src/components/projects/modals/NewProjectModal.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A ficha reúne o que o escritório sabe do cliente e os projetos dele. Ela abre de dentro da lista de **Clientes** (clique no nome, em **Ver Detalhes** ou em **Editar**), pelo nome do cliente no topo de um projeto ou de uma proposta, pelas listas de Receitas e pelo cartão **Aniversários** do Dashboard, e tem endereço próprio: atualizar a página mantém a ficha aberta.

## O que há na ficha

![A ficha de um cliente, com os Dados Cadastrais e os projetos](print:clientes-ficha/01-ficha)
*À esquerda, os dados; à direita, um cartão por projeto.*

- No alto, o nome do cliente e a classificação (**Ativo**, **Lead** ou **Antigo**), a seta de voltar e o botão **Editar Dados**. A seta leva à tela de onde você veio (a proposta, o projeto, o Dashboard, as Receitas…), como ela estava; aberta pelo menu, pelo endereço ou depois de atualizar a página, a ficha volta para a lista de Clientes.
- **Dados Cadastrais**: **Nome / Razão Social**, CPF ou CNPJ, RG ou Insc. Estadual, **Email**, **Telefone**, **Nascimento** e **Endereço** (ou **Endereço não informado**).
- **Projetos**, com a contagem e o botão **+ Novo Projeto**. Cada projeto é um cartão com o nome (clique para abrir o projeto), o selo da situação (**Arquivado**, **Proposta recusada**, **Acompanhamento** ou o status), a barra de progresso (ou **—**, quando o projeto não tem tarefas fora da Geral) e, para o Sócio Titular e o Administrador, o botão **FINANCEIRO**, que abre o Financeiro daquele projeto. Veja [O botão Financeiro do projeto](/ajuda/projetos-financeiro).

## Editar os dados

1. Clique em **Editar Dados**.
2. Escolha **Pessoa Física** ou **Pessoa Jurídica** e mude os campos: nome, e-mail, telefone; CPF, RG, nascimento e ocupação, ou CNPJ, inscrição estadual e ramo de atividade; e o endereço (CEP, cidade, logradouro, número, bairro e complemento).
3. Clique em **Salvar**. **Cancelar** descarta. O cabeçalho com os dois botões fica grudado no alto enquanto você rola a ficha, também no celular.

- Um campo apagado na ficha apaga o dado de verdade: deixe o telefone, o RG, a ocupação ou a data de nascimento em branco e salve, e eles somem do cadastro.
- O estado (UF) e as observações não aparecem na ficha; eles ficam no cadastro completo, pela janela **Novo Cliente**. Veja [Cadastrar e editar um cliente](/ajuda/clientes-cadastrar).
- CPF ou CNPJ repetido é recusado: **Já existe um cliente com este CPF.**

## Criar um projeto pela ficha

**+ Novo Projeto** abre a janela **Novo Projeto** com este cliente já escolhido e **travado**: a caixa mostra o nome com um cadeado, sem lista, e a dica **Projeto deste cliente. Para outro cliente, abra pela ficha dele ou por Meus Projetos.** Preencha o resto e, ao criar, o Tramo abre o projeto na aba Processos. Veja [Criar um projeto](/ajuda/projetos-criar).

> [!QUEM-PODE]
> A ficha é da gestão: Sócio Titular, Administrador e Gerente. O botão **FINANCEIRO** de cada projeto aparece só para o Sócio Titular e o Administrador.

> [!DICA]
> Os dados do contratante na aba **Documentos** do projeto são os mesmos da ficha: mudar aqui muda lá.

## Perguntas comuns

**Quero guardar o endereço da ficha.** Pode: ela tem endereço próprio, e atualizar a página mantém a ficha aberta (também a de um cliente arquivado).

**Onde vejo a equipe do projeto?** Na página do projeto, em **+ Equipe**; o cartão do projeto na ficha mostra o status e o progresso.

**Onde arquivo ou excluo o cliente?** Na lista de Clientes, nos ícones da linha dele; a ficha não tem esses botões. Excluir é da gestão e só sem projetos. Veja [Arquivar ou excluir um cliente](/ajuda/clientes-arquivar).
