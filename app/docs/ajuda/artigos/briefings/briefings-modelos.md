---
id: briefings-modelos
titulo: Modelos de briefing
resumo: A página Briefings: Usar Modelo, Personalizar (a cópia só nasce ao salvar), Novo Modelo, o construtor, ocultar e restaurar.
modulo: briefings
ordem: 5
papeis: [owner, admin, manager]
plano:
rotas: [/briefings]
palavras_chave: [modelos de briefing, modelo padrão, personalizar modelo, novo modelo, construtor de modelo, ocultar modelo, modelos ocultos, residencial completo, briefings recentes]
relacionados: [briefings-kit-banheiro, briefings-perguntas-aprendidas, briefings-criar, conceito-template, briefings-o-que-e]
arquivos: [src/pages/Briefings.tsx, src/services/templateService.ts, src/components/briefing/BuilderCardWrapper.tsx, src/components/briefing/privativo/KitBanheiroCard.tsx]
publico: sim
atualizado_em: 2026-11-02
aula:
---

O **modelo de briefing** decide o que o briefing pergunta: quais cards aparecem, quais campos ficam escondidos, o que já vem preenchido e quais perguntas o Questionário traz. O Tramo vem com um modelo do sistema, **Residencial Completo (Padrão)**; o escritório cria os seus a partir dele ou do zero.

## A página Briefings

![A página Briefings, com os Modelos Disponíveis](print:briefings-modelos/01-modelos-disponiveis)
*Cada modelo é um cartão; o do sistema tem o selo Padrão e o botão Personalizar.*

- **Modelos Disponíveis**: um cartão por modelo, com **+ Usar Modelo** (cria um briefing; veja [Criar um briefing](/ajuda/briefings-criar)).
- No modelo do sistema: **Personalizar**, o olho (**Ocultar este modelo da lista do escritório**) e **Perguntas aprendidas (N)**.
- Nos modelos do escritório: **Editar** e a lixeira (**Excluir Modelo**).
- **+ Novo Modelo** cria um modelo do zero.
- Embaixo, **Briefings Recentes**: a lista dos briefings do escritório, com o projeto, o cliente, o modelo, o **Status** (Rascunho ou Finalizado — os finalizados antigos também aparecem como Finalizado), a data e as ações **Visualizar**, **Editar** e **Excluir** (visíveis ao passar o mouse e, numa tela de toque, sempre). **Excluir** abre a janela vermelha **Excluir briefing** e pede a palavra **excluir** digitada.

## Personalizar o modelo do sistema

1. Clique em **Personalizar**. O construtor abre com uma cópia do modelo, chamada **Residencial Completo (Padrão) (cópia)**.
2. Mude o **Nome do modelo** e a **Descrição**, e ajuste os cards (abaixo).
3. Clique em **Salvar Modelo**. Só aí a cópia nasce, já com as perguntas aprendidas do original.

## O construtor

É o mesmo formulário do briefing, em modo de edição do modelo:

- Cada card ganha a barra **NOME • Visível/Oculto**, com **Ocultar** ou **Ativar card**: o card oculto não aparece nos briefings desse modelo, nem na edição, nem na leitura, nem no PDF.
- O olho ao lado de cada campo (**Ocultar no modelo** / **Mostrar no modelo**) esconde um campo só, também na leitura e na impressão.
- O que você preencher vira **valor pré-preenchido** de todo briefing novo. Os chips dos itens também se marcam no construtor: o item marcado já vem marcado no briefing novo.
- **Item no modelo** acrescenta um item fixo ao card, com a família que o leva para a lista do projeto (**Vai para Eletros e mobiliário como**); os ambientes e as perguntas do Questionário que você criar aqui também entram em todo briefing. Os elementos da Identidade Estética têm a lixeira **Remover do modelo**.
- No Privativo, o card **Kit banheiro** é a lista de louças e metais pré-lançada em cada banheiro dos briefings deste modelo, com **Aparece quando** e a quantidade. Veja [O kit banheiro do modelo](/ajuda/briefings-kit-banheiro).
- No Privativo, o **Modelo de dormitório** é a **configuração padrão dos dormitórios adicionais**: o que você marca nele vem marcado em cada **Adicionar dormitório** do briefing, e o que você oculta nele some de todos os dormitórios. Ele não cria um dormitório de verdade.
- O painel **Perguntas aprendidas** aparece também no **Personalizar**, com as do modelo de origem (ali só **Fixar no modelo**). Veja [Perguntas aprendidas](/ajuda/briefings-perguntas-aprendidas).
- **Salvar Modelo** grava e volta à lista; sem nome, o Tramo recusa: **Dê um nome ao modelo antes de salvar.** A seta de voltar pergunta antes de sair com mudança não salva (**Sair sem salvar** / **Continuar editando**).

## Ocultar e restaurar

- O olho do modelo do sistema pergunta antes e o tira da lista do escritório. Os briefings já feitos com ele continuam abrindo.
- **Modelos ocultos (N)**, no alto, abre a janela para **Restaurar**.

> [!ATENCAO]
> O briefing guarda a configuração do modelo no momento em que nasce. Mudar o modelo depois **não muda** os briefings já criados; vale para os próximos.

> [!QUEM-PODE]
> A página Briefings é da gestão. **Novo Modelo** e **Personalizar** são do plano Pro em diante; no Basic, o escritório usa o modelo do sistema e vê o cadeado nos dois botões.

## Perguntas comuns

**Excluí um modelo do escritório; e os briefings feitos com ele?** Continuam abrindo e sendo editados, sem as sugestões do modelo.

**O modelo do sistema não tem Editar.** Ele não se edita nem se exclui: **Personalizar** cria a sua cópia editável.

**Quero dois modelos: um para casa e um para apartamento.** Personalize o do sistema duas vezes (ou crie um **Novo Modelo** para o segundo), ocultando em cada um os cards que não se aplicam.
