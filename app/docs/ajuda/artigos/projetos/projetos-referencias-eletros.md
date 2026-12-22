---
id: projetos-referencias-eletros
titulo: Referências e Eletros e mobiliário
resumo: As imagens de referência e a lista Eletros e mobiliário por cômodo e família: fotos, medidas, link, quantidade, o que vem do briefing.
modulo: projetos
ordem: 15
papeis: [owner, admin, manager, team, member, guest]
plano:
rotas: []
palavras_chave: [referências, imagens de referência, inspiração, eletros e mobiliário, eletrodomésticos, mobiliário, lista de eletros, geladeira, móveis, link de compra, dimensões, adicionar item, fotos do item, dividir item, já possui, sem cômodo, importar itens do briefing]
relacionados: [projetos-eletros-do-briefing, projetos-documentos, briefings-preencher, portal-o-que-o-convidado-ve, conceito-equipe-do-projeto]
arquivos: [src/components/projects/references/ProjectReferencesCard.tsx, src/components/projects/items/ProjectItemsCard.tsx, src/components/projects/items/ProjectItemPreview.tsx, src/utils/projectItemsView.ts, src/services/projectItemService.ts]
publico: sim
atualizado_em: 2026-12-09
aula:
---

Na aba **Documentos** ficam dois cartões que o escritório preenche junto com o cliente: as **Referências**, imagens que mostram o que o cliente gosta, e a lista **Eletros e mobiliário**: o que vai entrar no projeto e precisa de medida, por cômodo. A maior parte da lista nasce do briefing, pelo **Importar itens do briefing**; o resto se cadastra à mão.

## Referências

- Em **Referências**, clique no botão de adicionar e escolha as imagens (só arquivos de imagem).
- As imagens ficam lado a lado; a primeira aparece maior.
- O ✕ **Remover referência** pergunta antes (**Remover a referência "nome"? A imagem sai do projeto e não dá para desfazer.**); o botão vermelho **Remover** apaga a imagem.

## A lista Eletros e mobiliário

![A lista Eletros e mobiliário de um projeto, agrupada por cômodo](print:projetos-referencias-eletros/01-lista-de-eletros)
*Os grupos são os cômodos do briefing; o filtro do alto separa por família. Um clique no grupo abre os itens.*

- O filtro **Todos / Eletro / Mobiliário / Louças e metais**, com a contagem de cada família, fica no endereço da página: ao recarregar, o filtro continua.
- Cada **grupo** é um cômodo do briefing (**Cozinha · 8 itens · 2 já possui**), na ordem do briefing; o closet e o banheiro de uma suíte e o Banheiro de apoio da Área gourmet são grupos próprios (**Suíte principal · Banheiro**). Os itens cadastrados à mão ficam em **Sem cômodo**, que só aparece em **Todos**.
- Cada item mostra o nome com a quantidade (**Cadeira · 8 un.**), a família, o selo **Já possui** quando o cliente marcou isso no briefing, e uma linha cinza: o detalhe do briefing (**55"**, **na torre quente**), **do briefing**, **fora do briefing** (o item saiu do briefing e foi mantido), **do briefing: 3 un. (2 + 1)** (item dividido) ou **quantidade definida à mão**.
- Clicar no item abre a **pré-visualização**: a foto grande e as miniaturas, as dimensões, as observações, o link e, num item dividido, cada parte (**Parte 1 · 2 un.**).
- Um projeto cujo briefing ainda não foi importado mostra a lista corrida, sem grupos, e o botão **Importar itens do briefing**. Isso vale para todo briefing novo e para os criados antes da ligação. Depois do primeiro Importar, a lista acompanha o briefing. Veja [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).

## Cadastrar um item à mão

1. Clique em **Adicionar Item**.
2. Na janela **Novo Item**: **Adicionar fotos** aceita vários arquivos, e uma imagem copiada entra com Ctrl+V / Cmd+V; a primeira foto é a **capa**. Preencha o **Nome** ("Geladeira French Door 540 L"), as **Dimensões** ("L: 60 × A: 180 × P: 70 cm"), o **Link de Compra / Referência** e as **Observações**.
3. Clique em **Adicionar Item**. O item vai para **Sem cômodo**.

## Editar, dividir e remover

- O lápis **Editar** abre a mesma janela. Na galeria, o × tira uma foto; tirar a capa promove a seguinte. Num item do **kit banheiro** aparece a **Quantidade** (mudar deixa a quantidade "definida à mão"); num item dividido, a **Quantidade desta parte**. **Salvar Alterações** grava.
- **Dividir** aparece nos itens do briefing com 2 ou mais unidades: separa o item em partes, cada uma com a própria foto e medidas (a Cadeira · 8 un. vira 6 + 2, por exemplo). Veja [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).
- **Abrir link** abre o link de compra.
- **Remover** pergunta antes, numa janela do Tramo. Num item do briefing, a pergunta avisa: **Ele veio do briefing e não volta sozinho — para voltar, desmarque e marque de novo o item no briefing.** O item removido some da lista, mas o Tramo lembra: a linha **Fora do card e ainda no briefing: … · Trazer de volta**, no fim do cartão, o recria.

![A pergunta de remover um item, com o botão vermelho Remover](print:projetos-referencias-eletros/02-remover-item)
*A confirmação traz o nome do item e, se ele veio do briefing, o aviso de que não volta sozinho.*

## Quem pode

- **Adicionar à mão**: toda a equipe do escritório, dentro ou fora da equipe do projeto, e o **cliente** pelo portal (os eletros que ele já tem, com foto).
- **Editar**: a gestão, qualquer item ou referência; os outros, só o que eles mesmos adicionaram. Os itens que o briefing cria ficam em nome de quem saiu da edição do briefing.
- **Remover**: só a gestão (e o cliente do portal, nos eletros que ele mesmo cadastrou).
- **Dividir, mudar a quantidade de um item do kit ou de uma parte, Trazer de volta e Importar itens do briefing**: quem grava o briefing (a gestão e o Coordenador, em qualquer projeto).
- No **portal**, o cliente vê a lista agrupada e com o filtro, cadastra os eletros dele e edita só esses; não divide, não traz de volta e não vê a linha dos apagados. O construtor não tem a aba Documentos.

> [!DICA]
> Peça ao cliente que cadastre os eletros pelo portal com a foto da etiqueta: as medidas certas evitam refazer a marcenaria.

> [!QUEM-PODE]
> Coordenador e Colaborador, dentro ou fora da equipe do projeto, adicionam referências e itens (fora da equipe, chegando ao projeto pela própria tarefa); mudam só o que puseram e não removem nada.

## Perguntas comuns

**O cliente cadastrou um item errado.** A gestão edita ou remove qualquer item; o próprio cliente remove os dele pelo portal. Quem está na equipe não remove.

**Removi um item e quero ele de volta.** Se ele veio do briefing, use **Trazer de volta** na linha do fim do cartão; ou desmarque e marque de novo o chip no briefing. Um item cadastrado à mão não volta: cadastre de novo.

**Dá para pôr referências de um site?** Hoje as referências são imagens enviadas. Para um link, use o campo **Link de Compra / Referência** de um item.
