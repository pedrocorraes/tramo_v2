---
id: obra-roteiro
titulo: Aplicar um roteiro de obra
resumo: Trazer para a aba Obra as etapas de um roteiro do escritório, de uma vez só, no projeto que ainda não tem etapas.
modulo: obra
ordem: 3
papeis: [owner, admin, manager, team, member]
so_na_equipe: [team, member]
plano: construction_templates
rotas: []
palavras_chave: [roteiro de obra, aplicar roteiro, etapas padrão, modelo de obra, nenhum roteiro de obra aplicado, aplicar roteiro de obra]
relacionados: [obra-etapas, templates-roteiros-obra, conceito-template, obra-diario]
arquivos: [src/components/projects/ProjectConstructionTracker.tsx, src/pages/ProjectDetails.tsx, src/services/projectConstructionTrackerService.ts, src/services/constructionTemplateService.ts]
publico: sim
atualizado_em: 2026-11-14
aula:
---

Um **roteiro de obra** é a lista de etapas padrão que o escritório monta em **Processos e Templates › Roteiros de Obra**. Aplicar o roteiro copia essas etapas para a aba **Obra** do projeto, de uma vez, no lugar de criá-las uma a uma. Veja [Roteiros de obra](/ajuda/templates-roteiros-obra).

## Antes de começar

- O escritório precisa ter pelo menos um roteiro. Na primeira vez que a gestão abre **Processos e Templates › Roteiros de Obra**, o escritório recebe o **Roteiro padrão de obra**, com 15 etapas; a gestão também pode criar os seus.
- O botão só aparece no projeto que **ainda não tem etapas**, ao lado do campo **Nome da primeira etapa**. Quem prefere começar à mão cria a primeira etapa ali e não precisa de roteiro. Veja [Etapas da obra](/ajuda/obra-etapas).

## Passo a passo

1. Abra o projeto, na aba **Obra**. Sem etapas, a aba mostra **Nenhuma etapa de obra ainda**.
2. Clique em **Aplicar Roteiro de Obra**.
3. Na janela **Aplicar Roteiro de Obra**, escolha o roteiro em **Selecione um roteiro...**.
4. Clique em **Aplicar Roteiro**.

![A janela Aplicar Roteiro de Obra, com um roteiro escolhido e o botão Aplicar Roteiro em destaque](print:obra-roteiro/01-escolha-do-roteiro)
*A lista traz os roteiros do escritório: o padrão primeiro, depois do mais recente para o mais antigo.*

## O que acontece depois

- As etapas entram na Régua de Marcos na ordem do roteiro, todas como **Pendente**. Vêm o nome e a ordem: o **Concluído quando** e o **Vale para** ficam no roteiro.
- É uma **cópia**: mudar o roteiro depois não muda o projeto, e o projeto não guarda de qual roteiro as etapas vieram. A partir daí, acrescente, renomeie, reordene ou exclua etapas à vontade. Veja [Etapas da obra](/ajuda/obra-etapas).
- O botão some: o roteiro se aplica uma vez. Para trocar de roteiro, exclua as etapas; com a Régua vazia, o botão volta.
- Um roteiro sem etapas não muda nada: o Tramo avisa **Este roteiro não tem etapas — nada foi aplicado** e a janela continua aberta para escolher outro.

## Quem pode

- A gestão e quem está na equipe do projeto. Fora da equipe, a aba é só leitura.
- Fora do plano Pro, a gestão vê o cadeado **Aplicar Roteiro de Obra · Disponível no plano Pro**, com **Conhecer os planos**. O Coordenador e o Colaborador não veem nada no lugar.

> [!DICA]
> Precisa de uma etapa que não está no roteiro? Aplique o roteiro mesmo assim e acrescente a etapa depois, em **Nova etapa...**. É mais rápido do que criar todas à mão.

## Perguntas comuns

**A janela diz "Nenhum roteiro de obra cadastrado".** O escritório ainda não tem roteiro: a gestão ainda não abriu **Processos e Templates › Roteiros de Obra** (é lá que o roteiro padrão chega) nem criou um. Enquanto isso, crie as etapas à mão.

**Apliquei o roteiro errado.** Exclua as etapas uma a uma (a lixeira de cada etapa) e aplique o certo. As notas do diário que você já escreveu ficam, sem o selo da etapa.

**O roteiro mudou; o projeto muda junto?** Não. O projeto recebeu uma cópia das etapas. Mude as etapas do projeto direto na Régua.
