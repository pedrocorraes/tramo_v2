---
id: clientes-abas
titulo: Ativos, Leads e Antigos
resumo: Como o Tramo classifica cada cliente pelos projetos dele (não se escolhe à mão), a busca, as colunas da lista e os ícones de ação.
modulo: clientes
ordem: 2
papeis: [owner, admin, manager]
plano:
rotas: [/clients]
palavras_chave: [clientes, lista de clientes, clientes ativos, leads, prospectos, antigos, status do cliente, buscar cliente, classificação do cliente]
relacionados: [clientes-cadastrar, clientes-ficha, clientes-arquivar, conceito-ciclo-do-projeto, clientes-copiar-contatos]
arquivos: [src/pages/Clients.tsx, src/components/clients/ClientsList.tsx, src/services/clientService.ts, src/utils/proposalAccess.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

A página **Clientes** separa os clientes em três abas, pelo que está acontecendo com os projetos de cada um. Ninguém escolhe a aba: o Tramo classifica sozinho, e a classificação muda quando os projetos mudam.

## As três abas

![A página Clientes, com as abas Clientes Ativos, Leads / Prospectos e Antigos](print:clientes-abas/01-abas)
*Cada aba mostra a contagem. No celular, os nomes encurtam para Ativos, Leads e Antigos.*

- **Clientes Ativos**: tem pelo menos um projeto em andamento ou em acompanhamento (não arquivado, não recusado e que não é proposta aberta).
- **Leads / Prospectos**: ainda não tem projeto, ou só tem propostas abertas.
- **Antigos**: já teve projeto, mas tudo o que tem está arquivado ou é proposta recusada.

Um cliente novo nasce em **Leads**. Quando o primeiro projeto dele começa (ou a proposta vira contrato), ele passa a **Ativos**; quando o último projeto é arquivado, vai para **Antigos**. Veja [O ciclo do projeto](/ajuda/conceito-ciclo-do-projeto).

## A lista

- **Buscar clientes...** procura dentro da aba aberta, pelo nome, pelo e-mail ou pelo telefone (só os números).
- As colunas: **Nome**, **Contato** (e-mail e telefone com máscara, cada um com um ícone de copiar), **Projetos** (quantos projetos o cliente tem, contando arquivados e recusados), **Status** (o selo **Ativo**, **Lead**, **Antigo** ou **Arquivado**) e **Ações**.
- Os ícones de **Ações**: **Arquivar** (ou **Desarquivar**), **Ver Detalhes**, **Editar** e **Excluir**. Clicar no nome do cliente também abre a ficha. Veja [A ficha do cliente](/ajuda/clientes-ficha).
- **Ver Arquivados** troca a página pela lista **Clientes Arquivados**, uma lista só, sem as abas; **Voltar aos Ativos** desfaz. Veja [Arquivar ou excluir um cliente](/ajuda/clientes-arquivar).
- **Copiar contatos** copia os e-mails ou os telefones da lista que está na tela. Veja [Copiar contatos](/ajuda/clientes-copiar-contatos).
- O botão **Fornecedores**, no alto, troca a página pela lista de fornecedores. Veja [Fornecedores](/ajuda/fornecedores).

> [!DICA]
> O cliente de um projeto em **Acompanhamento** continua em **Clientes Ativos**: a obra ainda está rodando. Ele só passa a Antigos quando o projeto for arquivado.

> [!CELULAR]
> No celular, as abas rolam de lado e a lista também: deslize para ver as colunas e os ícones de ação.

## Perguntas comuns

**O cliente fechou contrato e continua em Leads.** A proposta ainda está aberta. Use **Fechar Contrato** na página da proposta: o projeto passa a Em Andamento e o cliente, a Ativos.

**Quero marcar um cliente como inativo.** Arquive os projetos dele: sem projeto ativo, ele vai para **Antigos**. Para tirá-lo das listas de verdade, use **Arquivar** na linha do cliente.

**A busca não acha pelo telefone com parênteses.** Digite só os números, por exemplo "31999".
