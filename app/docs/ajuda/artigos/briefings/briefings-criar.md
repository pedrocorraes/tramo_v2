---
id: briefings-criar
titulo: Criar um briefing
resumo: Pelo projeto (de um modelo ou copiando o de outro projeto do cliente) ou pela página Briefings. Um briefing por projeto.
modulo: briefings
ordem: 2
papeis: [owner, admin, manager, team]
so_na_equipe: [team]
plano:
rotas: [/briefings/new]
palavras_chave: [continuação do briefing, continuado em, criar briefing, novo briefing, iniciar briefing, usar modelo, briefing do projeto, modelo de briefing, um briefing por projeto, já tem briefing, copiar briefing, copiar de outro projeto, briefing de outro projeto, mesmo cliente, arquitetura e interiores, segunda fase]
relacionados: [briefings-modelos, briefings-preencher, projetos-documentos, briefings-o-que-e, propostas-fechar-contrato]
arquivos: [src/components/projects/ProjectDetailsView.tsx, src/components/projects/modals/ProjectBriefingStartModal.tsx, src/utils/briefingCopy.ts, src/pages/Briefings.tsx, src/components/projects/modals/NewBriefingModal.tsx, src/utils/briefingTemplateData.ts, src/services/briefingService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Todo briefing nasce de um **modelo**, ou da cópia do briefing de outro projeto do mesmo cliente, e fica ligado a um projeto e ao cliente dele. Cada projeto tem **um briefing só**. Há dois caminhos: de dentro do projeto, na aba **Documentos**, ou pela página **Briefings**, escolhendo o projeto na hora.

## Pelo projeto

1. Abra o projeto, aba **Documentos**, e no card **Briefings** clique em **+ Criar briefing**. O botão só aparece enquanto o projeto não tem briefing.
2. Na janela **Criar briefing**, escolha como começar: **Novo a partir de um modelo** ou **Copiar de outro projeto deste cliente**. A segunda opção só aparece quando o projeto tem cliente.
3. Em **Novo a partir de um modelo**, escolha o modelo (os do sistema vêm primeiro, com o selo **Modelo padrão**; depois os do escritório).
4. Clique em **Iniciar briefing**.

![A janela Criar briefing, com a lista de modelos](print:briefings-criar/01-criar-briefing)
*O briefing fica ligado a este projeto e ao cliente dele.*

## Copiar de outro projeto deste cliente

Quando o cliente volta para um projeto novo, o briefing do primeiro já tem quase tudo. Por exemplo: o projeto de arquitetura da casa terminou e agora começa o de interiores. Em vez de começar do zero, copie o briefing da arquitetura.

1. No projeto novo, aba **Documentos**, clique em **+ Criar briefing**.
2. Escolha **Copiar de outro projeto deste cliente**. A lista mostra os outros projetos do mesmo cliente que têm briefing, com o modelo e a data da última alteração (**Alterado em 20/11/2026**), do alterado por último ao mais antigo.
3. Escolha o projeto e clique em **Copiar briefing**. O briefing novo abre na leitura.

O que a cópia leva:

- É uma **cópia exata**: o mesmo modelo, as mesmas respostas e os mesmos campos visíveis do briefing de origem.
- Ela nasce **em andamento**, ligada ao projeto novo. O briefing de origem não muda.
- Os dois ficam **ligados**: na leitura, o briefing novo mostra **Continuação do briefing de [projeto de origem]** e o de origem mostra **Continuado em [projeto novo]**. Veja [Ler, imprimir e salvar em PDF](/ajuda/briefings-ler-imprimir#continuacao-de-outro-briefing).
- Os itens de **Eletros e mobiliário** não vêm junto. No projeto novo, use **Importar itens do briefing**, no cartão, quando quiser. Veja [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).
- Só aparecem projetos do **mesmo cliente**. Sem nenhum, a janela diz **Nenhum outro projeto deste cliente tem briefing.**

> [!DICA]
> Depois de copiar, revise o que muda na fase nova: no exemplo, as respostas de interiores que a arquitetura deixou em branco.

## Pela página Briefings

1. No menu, abra **Projetos › Briefings**.
2. Em **Modelos Disponíveis**, clique em **+ Usar Modelo** no modelo escolhido.
3. Na janela **Novo Briefing**, escolha o **Cliente** (busque pelo nome) e o **Projeto** dele. Um projeto que já tem briefing aparece desligado, com **já tem briefing** e o botão **Abrir**, que leva à leitura do briefing existente.
4. Clique em **Iniciar Briefing**.

![A janela Novo Briefing, com um projeto que já tem briefing e o botão Abrir](print:briefings-criar/02-ja-tem-briefing)
*O projeto com briefing não se escolhe de novo: Abrir leva ao que existe.*

Só aparecem clientes não arquivados e projetos com cliente. Um projeto interno, sem cliente, recebe briefing só pelo caminho do projeto.

## O que acontece depois

- Pelo modelo, o formulário abre no setor **Geral**, com o título **Novo briefing** e o selo **Rascunho**. O briefing só é gravado na primeira alteração: sem mexer em nada, **Salvar e Fechar** só volta (**Salvar final** cria e já finaliza).
- O briefing já vem com o que o modelo define: os cards visíveis, os campos escondidos, os valores e itens pré-marcados, o padrão dos dormitórios, o **kit banheiro**, as perguntas fixas e as **perguntas aprendidas** do modelo. Essa configuração fica guardada no briefing (a leitura e o PDF a respeitam); mudar o modelo depois não muda os briefings já criados.
- O briefing novo não cria sozinho os itens da lista **Eletros e mobiliário** do projeto: use **Importar itens do briefing**, no cartão, quando quiser. Depois do primeiro Importar, ao sair da edição, a lista acompanha o briefing. Veja [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).
- Se, por um link antigo ou numa segunda aba, você abrir um formulário novo para um projeto que já tem briefing, o Tramo avisa **Este projeto já tem um briefing. Vamos abrir o que existe.** e abre a leitura dele. Nada é criado.
- Ao fechar o contrato de uma proposta, o Tramo cria o briefing com os ambientes do pré-dimensionamento, ou completa só os campos vazios do briefing que já existe; com dois ou mais briefings antigos, não mexe em nenhum. Veja [Fechar Contrato e ativar o projeto](/ajuda/propostas-fechar-contrato).

> [!QUEM-PODE]
> Pelo projeto: a gestão em qualquer projeto; o Coordenador nos projetos em que está na equipe. O Colaborador não cria briefing. A página Briefings é só da gestão.

> [!DICA]
> Fora do plano Pro, a janela mostra só os modelos do sistema; os modelos do escritório voltam no Pro.

## Perguntas comuns

**O modelo que eu quero não aparece.** Ele pode estar oculto (**Modelos ocultos**, na página Briefings) ou ser um modelo do escritório num plano Basic.

**Criei o briefing no projeto errado.** O briefing não muda de projeto. Exclua-o na página Briefings (lixeira na lista **Briefings Recentes**, com a palavra "excluir" digitada) e crie de novo no projeto certo.

**Quero um segundo briefing no mesmo projeto (uma fase nova).** Não há dois briefings por projeto: edite o que existe. Se a fase nova é outro projeto do mesmo cliente, use **Copiar de outro projeto deste cliente** ao criar o briefing dele. Um projeto antigo que ficou com dois continua abrindo os dois, mas a lista de eletros e o Fechar Contrato só funcionam com um.

**Posso criar o briefing antes do projeto?** Não: o briefing precisa de um projeto. Crie o projeto (ou a proposta) primeiro.
