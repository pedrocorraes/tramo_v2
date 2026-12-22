---
id: clientes-arquivar
titulo: Arquivar ou excluir um cliente
resumo: Arquivar (o cliente some das listas e volta com Desarquivar) e Excluir, pela gestão: só sem projetos e com "excluir" digitado.
modulo: clientes
ordem: 4
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [arquivar cliente, desarquivar cliente, ver arquivados, clientes arquivados, excluir cliente, apagar cliente, cliente com projeto, reativar e usar]
relacionados: [clientes-abas, clientes-ficha, projetos-perdida-arquivar-excluir, clientes-cadastrar]
arquivos: [src/pages/Clients.tsx, src/components/clients/ClientsList.tsx, src/services/clientService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Um cliente que não vai mais aparecer tem dois destinos. **Arquivar** o esconde das listas e dos seletores, sem apagar nada, e **Desarquivar** desfaz. **Excluir** apaga o cadastro de vez, e só é possível quando o cliente não tem nenhum projeto.

## Arquivar

1. Em **Clientes**, encontre o cliente na aba dele e clique no ícone **Arquivar**, na coluna **Ações**.
2. Confirme: **Deseja realmente arquivar o cliente Nome?**

![A pergunta de arquivar um cliente que tem projetos ativos](print:clientes-arquivar/01-arquivar-com-projetos)
*Com projetos ativos, o Tramo lista os projetos antes de arquivar.*

- Se o cliente tem projetos em andamento (ou propostas abertas), a janela **Arquivar cliente** avisa: **Este cliente tem 2 projetos ativos: Cobertura Bosque Alto e Residência Albuquerque. Arquivar mesmo assim?**, com **Cancelar** e **Arquivar**.
- O cliente arquivado some das abas e dos seletores: **Novo Projeto**, **Novo Briefing**, as sugestões de Receitas, Despesas e Orçamentos, e o cartão **Aniversários**.
- Os projetos dele continuam como estavam. As propostas e os lançamentos também.

## Ver os arquivados e desarquivar

1. Clique em **Ver Arquivados**, no alto da página. A lista vira **Clientes Arquivados**, uma lista só, sem as abas de fase; **Voltar aos Ativos** desfaz.
2. Na linha do cliente, clique em **Desarquivar** e confirme.

Ao criar um projeto ou uma proposta com o nome de um cliente arquivado, o Tramo oferece **Reativar e usar**: o cliente volta sem passar por aqui.

## Excluir

A lixeira **Excluir** aparece para a gestão: Sócio Titular, Administrador e Gerente. O Tramo confere o cliente antes:

- **Com qualquer projeto** (em andamento, em acompanhamento, arquivado ou proposta recusada), o cliente **não é excluído**: a janela **Este cliente não pode ser excluído** lista os projetos (a proposta recusada aparece com "(proposta recusada)") e oferece **Arquivar o cliente**.
- **Sem projeto**, a janela vermelha **Excluir cliente** diz o que fica no Financeiro ("Ficam no Financeiro, com o nome do cliente: 2 lançamentos e 1 lançamento previsto." ou "Ele não tem lançamentos no Financeiro."). Digite **excluir** e confirme. O nome do cliente é gravado nos lançamentos antes de o cadastro sair, e eles continuam nos relatórios com esse nome.

> [!ATENCAO]
> Excluir não tem volta, mas também não leva nada junto: projetos nunca saem com o cliente (o Tramo recusa), e os lançamentos ficam com o nome dele. Na dúvida, arquive.

> [!QUEM-PODE]
> Arquivar, desarquivar e **excluir** clientes é da gestão: Sócio Titular, Administrador e Gerente. O Coordenador e o Colaborador não abrem a página Clientes.

## Perguntas comuns

**Arquivei o cliente e o projeto dele sumiu?** Não. O projeto continua em Meus Projetos; só o cliente sai das listas de clientes e dos seletores.

**Quero excluir só o cadastro duplicado.** Se o duplicado não tem projeto, a lixeira resolve (os lançamentos dele, se houver, ficam com o nome). Se tem projeto, o Tramo recusa: mova o que importa para o cadastro certo antes, ou arquive o duplicado.

**Desarquivei e o cliente apareceu em Antigos.** A aba vem dos projetos, não do arquivamento: sem projeto ativo, ele fica em Antigos; sem projeto nenhum, em Leads.
