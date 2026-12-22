---
id: briefings-perguntas-aprendidas
titulo: Perguntas aprendidas
resumo: As perguntas do Questionário que o modelo "aprende" dos briefings do escritório e sugere nos próximos; fixar no modelo e apagar.
modulo: briefings
ordem: 6
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [perguntas aprendidas, questionário, perguntas sugeridas, fixar no modelo, não sugerir mais, perguntas personalizadas, aprender perguntas]
relacionados: [briefings-modelos, briefings-preencher, briefings-o-que-e]
arquivos: [src/services/learnedQuestionsService.ts, src/components/briefing/LearnedQuestionsPanel.tsx, src/pages/Briefings.tsx, src/pages/BriefingQuestionarioForm.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Toda pergunta nova feita no Questionário de um briefing fica guardada no modelo como **pergunta aprendida**. Nos briefings seguintes daquele modelo, ela já vem sugerida, as mais usadas primeiro. Assim o modelo aprende com o escritório sem que alguém precise editá-lo.

## Como uma pergunta é aprendida

- Ao clicar em **Salvar e Fechar** ou **Salvar final**, o Tramo registra as perguntas do Questionário que foram **respondidas** ou **digitadas novas** nesse briefing. As perguntas fixas do modelo não contam.
- Cada briefing conta uma vez para cada pergunta, mesmo que ela seja digitada numa visita e respondida em outra: o briefing guarda quais perguntas já contou. É essa contagem (**Usada em N briefings**) que ordena as sugestões.
- A lista é do escritório e do modelo: o que um modelo aprende não vai para outro. Ao **Personalizar** o modelo do sistema, a cópia herda a lista.

## Ver, fixar e apagar

![O painel Perguntas aprendidas deste modelo, no construtor](print:briefings-perguntas-aprendidas/01-perguntas-aprendidas)
*Cada pergunta mostra em quantos briefings foi usada, com Fixar no modelo e Apagar.*

- No modelo do sistema: o botão **Perguntas aprendidas (N)**, no cartão, abre a lista. Como o modelo não se edita, para fixar uma pergunta use **Personalizar**: o construtor da cópia mostra o painel com as perguntas do modelo de origem, só com **Fixar no modelo** (a cópia herda a lista ao salvar).
- Num modelo do escritório já salvo: o painel **Perguntas aprendidas deste modelo** fica no construtor, com **Fixar no modelo** e **Apagar**.
- **Fixar no modelo** passa a pergunta para as perguntas fixas do modelo, que valem em todo briefing novo. A mudança entra ao clicar em **Salvar Modelo**.
- **Apagar** tira a pergunta da lista: ela deixa de ser sugerida. O Tramo pergunta antes.

## Dentro do briefing

Na edição de um briefing, ao excluir uma pergunta sugerida pelo modelo, a gestão escolhe:

- **Remover só deste briefing**: o briefing fica sem ela; o modelo continua sugerindo.
- **Não sugerir mais neste modelo**: apaga da lista aprendida também.

O Coordenador, ao excluir, remove só do briefing.

> [!QUEM-PODE]
> Ver a lista, fixar e apagar é da gestão: Sócio Titular, Administrador e Gerente. O Coordenador faz o modelo aprender ao salvar um briefing, mas não gerencia a lista.

> [!DICA]
> Depois de alguns briefings, abra o painel: as perguntas com mais usos são as que merecem **Fixar no modelo**.

## Perguntas comuns

**Uma pergunta errada ficou sendo sugerida.** No painel do modelo, clique em **Apagar**. Ou, dentro de um briefing, exclua-a com **Não sugerir mais neste modelo**.

**Fixei a pergunta e ela continua na lista aprendida.** A troca acontece ao **Salvar Modelo**; se a pergunta não entrou nas fixas do modelo salvo, o Tramo avisa.

**No Personalizar o painel não tem Apagar.** De propósito: apagar ali mexeria na lista do modelo de origem. Salve a cópia e abra **Editar** para apagar da lista dela.
