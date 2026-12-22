---
id: briefings-o-que-e
titulo: O briefing do Tramo
resumo: Os sete setores (Geral, Serviço, Social, Privativo, Fachada, Identidade Estética, Questionário), os cards e um briefing por projeto.
modulo: briefings
ordem: 1
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [briefing, o que é o briefing, setores do briefing, geral, serviço, social, privativo, fachada, identidade estética, questionário, cards, ambientes, dormitórios, programa de necessidades, banheiro privativo]
relacionados: [briefings-criar, briefings-preencher, briefings-ler-imprimir, briefings-modelos, projetos-eletros-do-briefing]
arquivos: [src/pages/settings/BriefingForm.tsx, src/utils/briefingCatalog.ts, src/components/briefing/kit/FieldCard.tsx, src/components/briefing/kit/CustomItems.tsx]
publico: sim
atualizado_em: 2026-11-02
aula:
---

O **briefing** é o levantamento das necessidades do cliente: o terreno, os ambientes, o que vai em cada um, o estilo. No Tramo ele é um formulário por projeto (um briefing para cada projeto), dividido em sete setores, com um card por ambiente ou tema. O que o escritório pergunta vem do **modelo de briefing**, e o que o cliente marca alimenta a lista **Eletros e mobiliário** do projeto.

## Os sete setores

![O briefing aberto no setor Social, com os cards dos ambientes](print:briefings-o-que-e/01-setor-social)
*As abas no alto são os setores; cada card é um ambiente ou tema, com a caixa que o inclui no projeto.*

| Setor | O que cobre |
|---|---|
| **Geral** | Informações do terreno (medidas e recuos), informações gerais do projeto (pavimentos, metragem, pé-direito), níveis em relação à rua, instalações, aquecimento de água, climatização, tecnologia e automação, elementos técnicos, necessidades específicas e observações. |
| **Serviço** | Garagem, Depósito, Despensa, Lavanderia, Cozinha, Pátio de serviço e Dependência de serviço. |
| **Social** | Hall de entrada, Sala de estar, Sala de jantar, Home theater, Escritório, Banheiro social, Escada, Área gourmet e Área de lazer. |
| **Privativo** | Mezanino, Estar íntimo, Roupeiro / rouparia, Banheiro privativo, Suíte principal e os dormitórios adicionais. |
| **Fachada** | Estilo arquitetônico, cores e materiais, esquadrias, porta de entrada, elementos e iluminação da fachada. |
| **Identidade Estética** | Dez temas com um texto cada (piso, rodapé, portas internas, gesso, iluminação, cortinas, cores das paredes, pedras, ralos, marcenaria), mais os elementos que o escritório acrescentar. |
| **Questionário** | Perguntas livres, feitas para este briefing ou sugeridas pelo modelo. |

Cada setor tem o título e uma linha explicando o que cobre; no rodapé, **N de 7** e os botões **Anterior** e **Próximo**.

## Os cards

- A caixa no cabeçalho do card (**Marque para incluir no projeto**) diz se o ambiente entra no projeto. Sem marcar, o card fica fechado e não aparece na leitura nem na impressão.
- Os cards de Serviço, Social e Privativo têm o campo **Área**, em m².
- **Recolher** e **Expandir** fecham e abrem o card; fechado, ele mostra um resumo (**N selecionados · N preenchidos · N obs.**).
- Três cards têm **sub-abas**: **Cozinha** (Cubas, Acessórios da bancada, Refrigeração, Cocção, Mobiliário, Outros equipamentos, Complementos), **Área gourmet** (com o **Layout preferido** acima das abas e o **Banheiro de apoio**) e **Suíte principal** (Quarto, Closet, Banheiro, Varanda). A sub-aba com algo preenchido ganha um ponto.
- Dentro do card, os itens são chips para marcar, alguns com quantidade; as medidas têm a unidade ao lado (m, m², lugares, portas); e cada card tem um campo de observações. O chip marcado de um eletro, móvel ou louça ganha a caixinha **já possui**. Veja [Preencher e salvar o briefing](/ajuda/briefings-preencher).

## Itens e ambientes personalizados

- **Outro item**, dentro de um card: um item que não está na lista, como **Quantidade**, **Texto** ou **Lista de opções**, com a família que o leva para a lista do projeto (**Vai para Eletros e mobiliário como**). Ele vira um chip e precisa ser marcado para valer.
- **Adicionar ambiente**, no fim de Serviço, Social e Privativo: um card novo (um ateliê, uma sala de música), com área e observações.
- **Adicionar dormitório**, no Privativo: um dormitório a mais, com o nome editável e o pavimento; ele já vem com o padrão que o modelo definiu no **Modelo de dormitório**.
- **Adicionar necessidade** (Geral) e **Adicionar elemento** (Fachada e Identidade Estética).
- Excluir um item, ambiente ou dormitório pergunta antes, numa janela do Tramo, e apaga as respostas dele.

## Um briefing por projeto

Cada projeto tem um briefing só: a lista **Eletros e mobiliário** do projeto segue esse briefing. Um projeto que já tem briefing não ganha outro pela tela; o que existe se abre e se edita. Veja [Criar um briefing](/ajuda/briefings-criar) e [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).

> [!DICA]
> Não precisa preencher tudo: marque só os ambientes do projeto e deixe o resto em branco. A leitura e a impressão mostram só o que foi marcado e preenchido, e só o que o modelo do briefing mostra.

> [!CELULAR]
> No celular, as abas dos setores viram **‹ Setor N/7 ›** e os cards ficam numa coluna só.

## Perguntas comuns

**Falta um ambiente que o escritório sempre pergunta.** Use **Adicionar ambiente** neste briefing. Para ele vir sempre, ponha-o no modelo de briefing. Veja [Modelos de briefing](/ajuda/briefings-modelos).

**O card está fechado e não consigo preencher.** Marque a caixa do cabeçalho: ela inclui o ambiente no projeto e abre o card.

**Para que serve o Questionário?** Para o que as outras seções não cobrem. As perguntas que o escritório repete viram sugestões do modelo. Veja [Perguntas aprendidas](/ajuda/briefings-perguntas-aprendidas).
