---
id: pipeline-visao
titulo: "Pipeline: as propostas por etapa e os projetos por fase"
resumo: O quadro do Pipeline: o grupo Propostas pelas etapas do funil, um grupo por Template com as fases, Ordenar, Organizar e o Acompanhamento.
modulo: pipeline
ordem: 1
papeis: [owner, admin, manager]
plano:
rotas: [/pipeline]
palavras_chave: [pipeline, funil, etapas do funil, propostas por etapa, projetos por fase, quadro comercial, organizar grupos, ordenar, acompanhamento no fim, visão geral dos projetos]
relacionados: [propostas-pagina, templates-funil, conceito-ciclo-do-projeto, projetos-lista, metricas-visao]
arquivos: [src/pages/Pipeline.tsx, src/components/projects/ProjectPipeline.tsx, src/utils/proposalAccess.ts, src/utils/acompanhamentoPlacement.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O **Pipeline** é a visão de quem acompanha o escritório inteiro numa tela só: no alto, as propostas em negociação, cada uma na etapa do funil em que está; embaixo, todos os projetos ativos, cada um na fase em que o trabalho está. Nada se edita aqui: clicar numa linha abre a proposta ou o projeto.

## O grupo Propostas

![O Pipeline, com o grupo Propostas no alto e um grupo por Template embaixo](print:pipeline-visao/01-pipeline)
*No grupo Propostas, as colunas são as etapas do funil; nos grupos de Template, as fases do processo.*

- As colunas são as **etapas do funil** do escritório (as mesmas da página da proposta). O marcador fica na etapa atual de cada proposta; passe o mouse para ler **Etapa Atual: …**.
- Entram só as **propostas abertas**: contrato ainda não fechado e não marcadas como perdidas. Fechado o contrato, o projeto desce para o grupo do Template dele.
- O filtro **Ativas / Recusadas** troca para as propostas recusadas, com o selo **Recusada** na linha; **← Voltar para Ativas** volta. Sem nenhuma, o grupo diz **Nenhuma proposta recusada.**
- Sem proposta aberta, o grupo diz **Nenhuma proposta aberta.** Se as etapas do funil não carregarem, aparece **Não foi possível carregar as etapas do funil** com **Tentar de novo**.

O grupo Propostas é do plano Premium (o mesmo do funil). Fora dele, o Pipeline mostra só os projetos, e o subtítulo diz **O fluxo de trabalho de todos os projetos ativos**.

## Os grupos de projetos

- Um grupo por **Template** de processo: as colunas são as fases do Template (a fase Geral não aparece), e a linha de cada projeto mostra em qual fase o trabalho está. Um projeto sem Template fica no grupo **Sem Template**.
- O grupo **Acompanhamento** reúne os projetos recolhidos para acompanhamento. O seletor no alto escolhe onde eles ficam: **no fim**, num grupo só, ou **junto do Template** de cada um (aí o grupo do fim se chama **Acompanhamento — sem template**, só para os sem Template). A escolha é sua e vale também em Meus Projetos.
- Um grupo sem projetos diz **Nenhum projeto neste fluxo.**
- Projetos arquivados e propostas recusadas ficam fora. Veja [O ciclo do projeto](/ajuda/conceito-ciclo-do-projeto).

## Ordenar e Organizar

- **Ordenar**: **Mais Recentes**, **Etapa** ou **Nome (A-Z)**, dentro de cada grupo.
- **Organizar** troca a ordem dos grupos de Template arrastando; **Concluir** grava a ordem para o escritório inteiro (a mesma ordem vale em Meus Projetos). Propostas, Acompanhamento e Sem Template não se movem: Propostas fica sempre no alto, Sem Template no fim. Se a ordem salva não carregar, o botão **Organizar** não aparece, para não gravar uma ordem errada por cima da certa.

> [!QUEM-PODE]
> O Pipeline é da gestão: Sócio Titular, Administrador e Gerente. Coordenador e Colaborador não o veem no menu.

> [!CELULAR]
> No celular, a coluna com o nome fica fixa e o resto da tabela rola de lado, grupo a grupo. Os botões do alto quebram linha.

## Perguntas comuns

**Uma proposta não aparece no grupo Propostas.** Confira se ela não foi marcada como recusada (filtro **Recusadas**) nem teve o contrato fechado: fechado, ela é um projeto e está no grupo do Template.

**Posso mudar a etapa de uma proposta pelo Pipeline?** Não: clique na proposta e troque a etapa em **Etapa da Negociação**. Veja [A página da proposta](/ajuda/propostas-pagina).

**Os nomes das etapas estão errados.** O funil se edita em **Processos e Templates › Funil**; renomear uma etapa leva as propostas junto. Veja [Funil de vendas](/ajuda/templates-funil).
