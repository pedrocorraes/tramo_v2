---
id: escritorio-setores
titulo: Setores do escritório
resumo: Para que serve a página Escritório (o trabalho que não é de projeto), as abas dos setores, criar um setor e as tarefas de setor.
modulo: escritorio
ordem: 1
papeis: [owner, admin, manager]
plano: office_sectors
rotas: [/escritorio]
palavras_chave: [escritório, setores, setor, novo setor, marketing, comercial, administrativo, tarefa do escritório, quadro interno, trabalho interno]
relacionados: [conceito-tipos-de-tarefa, escritorio-quadro, escritorio-editar-excluir, tarefas-criar, escritorio-atas]
arquivos: [src/pages/Escritorio.tsx, src/services/sectorService.ts, src/utils/hoursByType.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Nem todo trabalho é de um projeto: o post do Instagram, a proposta para um cliente novo, a conciliação do banco. A página **Escritório** guarda esse trabalho em **setores** (Marketing, Comercial, Financeiro…), cada um com o seu quadro de colunas. Veja [Tarefa de projeto, avulsa e do escritório](/ajuda/conceito-tipos-de-tarefa).

## A página

1. No menu, abra **Escritório**. No celular, **Mais › Escritório**.
2. Cada setor é uma aba; a aba aberta mostra o quadro do setor. Veja [O quadro do setor](/ajuda/escritorio-quadro).

![A página Escritório, com as abas dos setores e o botão de novo setor](print:escritorio-setores/01-abas-dos-setores)
*As abas são os setores; o + cria um setor novo e o ⇅ reordena.*

- O **+** no fim das abas (**Novo Setor**) cria um setor. Com dois ou mais setores, o ⇅ (**Ordenar setores**) muda a ordem das abas.
- Sem nenhum setor, a página mostra **Nenhum setor criado ainda** e o botão **Novo Setor**.
- A página abre sempre no primeiro setor; não há endereço próprio para cada setor.

## Criar um setor

1. Clique no **+**.
2. Na janela **Novo Setor**, preencha o **Nome** e escolha a **Cor**: uma das cores do tema, que acompanham a cor do escritório, uma das cores fixas ou uma cor personalizada.
3. Clique em **Criar**. O setor nasce aberto, com o quadro vazio.

A cor do setor aparece na aba e nos cartões das tarefas dele. Para mudar nome e cor, ordenar ou excluir, veja [Editar, ordenar e excluir setores](/ajuda/escritorio-editar-excluir).

## A tarefa do escritório

- Uma tarefa criada no quadro de um setor é uma **tarefa do escritório**: fica numa coluna do setor, sem projeto.
- Ela aparece também em **Minhas Tarefas**, na **Central de Tarefas** (sem responsável, no grupo **Escritório** do Backlog) e no **Calendário** de quem é o responsável, como qualquer tarefa.
- Nas horas, o tempo dela conta como **Escritório** (no desempenho da pessoa e em **Equipe › Horas por tipo**), separado de **Projetos** e **Avulsas**.

> [!QUEM-PODE]
> A página Escritório é da gestão: Sócio Titular, Administrador e Gerente. O Coordenador e o Colaborador não a abrem; eles veem as tarefas de setor em que são responsáveis em Minhas Tarefas, no Calendário e na janela da tarefa.

> [!CELULAR]
> No celular, os ícones de editar e excluir da aba dão lugar ao **⋯** ao lado das abas, com **Editar setor (nome e cor)**, **Ordenar setores** e **Excluir setor**. O quadro mostra uma coluna por vez.

## Perguntas comuns

**O Colaborador não acha o Escritório no menu.** O Escritório é da gestão. Ponha a pessoa como responsável da tarefa do setor: ela a vê em Minhas Tarefas e no Calendário.

**Vale criar um setor para cada cliente?** Não: cliente é projeto. Setores são para o trabalho interno que se repete (Marketing, Comercial, Administrativo, Financeiro).

**O Escritório não aparece para mim.** Setores são do plano Pro em diante. No Basic, a gestão vê o cadeado **Escritório (setores) · Disponível no plano Pro**.
