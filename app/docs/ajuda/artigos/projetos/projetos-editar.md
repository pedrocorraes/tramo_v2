---
id: projetos-editar
titulo: Editar as informações do projeto
resumo: O botão Editar (a gestão e o Coordenador), o que muda (nome, início, cliente, integrantes, local da obra) e o que o Tramo calcula.
modulo: projetos
ordem: 7
papeis: [owner, admin, manager, team]
plano:
rotas: []
palavras_chave: [editar projeto, mudar nome do projeto, data de início, início do projeto, dados do cliente, integrantes, local da obra, salvar projeto]
relacionados: [conceito-ciclo-do-projeto, projetos-documentos, projetos-pagina, projetos-criar]
arquivos: [src/components/projects/ProjectDetailsView.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

As informações do projeto (nome, data de início, dados do cliente, integrantes, local da obra) são editadas pelo botão **Editar**, que a gestão e o Coordenador veem. As fases e tarefas, o status e o progresso não se editam aqui.

## Passo a passo

1. Abra o projeto e clique em **Editar**, no cabeçalho.
2. A aba **Documentos** abre em modo de edição (as outras abas ficam desligadas enquanto isso).
3. Altere o que precisar:
   - **Nome do Projeto** e **Início do projeto**;
   - os dados do **Contratante Principal** (nome, ocupação, CPF, RG, nascimento, e-mail, telefone, endereço) — só a gestão; para o Coordenador eles aparecem só para leitura;
   - os **Integrantes** (edite, remova pelo ✕ ou use **Adicionar**) e os **Pets**;
   - o **Local da Obra**.
4. Clique em **Salvar**. **Cancelar** descarta tudo.

![O botão Editar no cabeçalho do projeto](print:projetos-editar/01-editar-no-cabecalho)
*Editar é o último botão da linha de cima do cabeçalho. A gestão e o Coordenador veem o botão.*

## O que não muda aqui

- **Status** e **progresso**: são do Tramo. O status segue o ciclo (Proposta, Em Andamento, Acompanhamento) e muda pelas ações **Fechar Contrato**, **Recolher** e **Reabrir**; o progresso é calculado pelas tarefas. Veja [O ciclo do projeto](/ajuda/conceito-ciclo-do-projeto).
- **Fases e tarefas**: pela Lista e pelo Quadro.
- **Template** e **Categoria de Receita**: definidos na criação. Um projeto sem Template pode receber um depois, com **Adicionar Template**.
- O **cliente** do projeto não se troca por aqui; os dados dele, sim (pela gestão). O **Valor Contratado** fica no botão Financeiro, com os sócios.

## A data de início

**Início do projeto** é a data oficial: as Métricas contam os projetos iniciados por ela. O **Novo Projeto** grava a data que você digita; o **Fechar Contrato** grava a data do fechamento se ela estiver vazia. Corrija aqui se precisar.

> [!ATENCAO]
> Os dados do contratante são os do cadastro em **Clientes**: o que você muda aqui vale para o cliente inteiro, em todos os projetos dele.

> [!QUEM-PODE]
> A gestão edita tudo. O Coordenador edita o nome, o início, os integrantes, os pets e o local da obra de **qualquer** projeto do escritório (também fora da equipe); os dados do cliente, só lê. O Colaborador não vê o botão.

## Perguntas comuns

**Sou Coordenador e os dados do cliente estão travados.** É a regra: os dados do cliente valem para o cadastro inteiro dele, e só a gestão os grava. O resto da ficha (nome, início, integrantes, pets, local da obra) você edita.

**Sou Colaborador e não vejo o Editar.** As informações do projeto são da gestão e do Coordenador. Peça a alteração a um deles.

**Mudei o nome do projeto e a categoria financeira ficou com o nome antigo.** A subcategoria de receita com o nome do projeto é criada no primeiro lançamento e não acompanha a mudança. Renomeie-a em **Financeiro › Categorias**.

**Quero marcar o projeto como concluído.** Não existe "concluído": o projeto entregue vai para **Acompanhamento**, com **Recolher para acompanhamento**.
