---
id: escritorio-editar-excluir
titulo: Editar, ordenar e excluir setores
resumo: Nome e cor do setor, a Ordem dos setores e o Excluir setor: Manter as tarefas (sempre) ou Excluir tudo (só sem horas), com "excluir".
modulo: escritorio
ordem: 3
papeis: [owner, admin, manager]
plano: office_sectors
rotas: []
palavras_chave: [editar setor, renomear setor, cor do setor, ordenar setores, ordem das abas, excluir setor, apagar setor, manter as tarefas, excluir tudo, horas lançadas]
relacionados: [escritorio-setores, escritorio-quadro, conceito-tipos-de-tarefa, escritorio-atas]
arquivos: [src/pages/Escritorio.tsx, src/services/sectorService.ts, src/services/taskHoursService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Um setor tem nome, cor e lugar na fila das abas. Tudo isso se muda pela própria aba; excluir pede uma decisão sobre as tarefas.

## Nome e cor

1. Passe o mouse na aba do setor e clique no lápis (**Editar setor (nome e cor)**). No celular, **⋯ › Editar setor (nome e cor)**.
2. Na janela **Editar Setor**, mude o **Nome** e a **Cor**: **Cores do tema (acompanham a cor do escritório)**, **Cores fixas** ou **Cor personalizada**.
3. Clique em **Salvar**.

As cores do tema seguem a cor do escritório: se a cor mudar em Configurações, os setores mudam junto. As cores fixas e a personalizada não mudam.

## Ordem das abas

1. Clique no ⇅ (**Ordenar setores**), no fim das abas. No celular, **⋯ › Ordenar setores**.
2. Na janela **Ordem dos setores**, arraste pela alça ou use as setas de subir e descer.
3. Clique em **Concluir**.

A ordem vale para o escritório inteiro, não só para você.

## Excluir um setor

![A janela Excluir setor, com as opções Manter as tarefas e Excluir tudo](print:escritorio-editar-excluir/01-excluir-setor)
*A janela diz quantas tarefas o setor tem e o que acontece com elas em cada opção.*

1. Passe o mouse na aba e clique na lixeira (**Excluir Setor**). No celular, **⋯ › Excluir setor**.
2. Se o setor tem tarefas, a janela **Excluir setor** diz quantas e pergunta o que fazer com elas:
   - **Manter as tarefas**: as tarefas saem do setor e viram **tarefas avulsas**, com o mesmo responsável e o mesmo status.
   - **Excluir tudo**: apaga o setor, as colunas e as tarefas. Só aparece quando **nenhuma** tarefa do setor tem horas lançadas; com horas, a janela explica que "as horas lançadas nunca são apagadas junto" e oferece só **Manter as tarefas** (elas ficam avulsas, com as horas).
3. Na segunda janela, digite **excluir** e clique em **Excluir**. Ela repete o que vai acontecer ("As 4 tarefas ficam avulsas, com o mesmo responsável e as horas").

Um setor sem tarefas pede só a palavra **excluir**.

As **atas de reunião** do setor saem junto com ele, e a janela avisa quantas ("As 3 atas de reunião do setor saem junto."). Veja [Atas de reunião dos setores](/ajuda/escritorio-atas).

> [!ATENCAO]
> Não há como desfazer. Com **Manter as tarefas**, nada se perde: as tarefas e as horas delas continuam com as pessoas, só fora do setor. **Excluir tudo** apaga as tarefas de vez, e por isso só existe quando elas não têm horas.

> [!QUEM-PODE]
> Editar, ordenar e excluir setores é da gestão: Sócio Titular, Administrador e Gerente.

## Perguntas comuns

**Excluí o setor mantendo as tarefas. Onde elas estão?** Em Minhas Tarefas e no Calendário do responsável, como avulsas; as sem responsável, no Backlog da Central de Tarefas, no grupo **Avulsas**. Nas horas, o tempo delas passa a contar como **Avulsas**.

**Dá para desfazer a exclusão?** Não. Crie o setor de novo e, se manteve as tarefas, elas continuam com as pessoas, só sem o setor.

**Renomear o setor muda alguma coisa nas tarefas?** Não: as tarefas continuam nas mesmas colunas. O nome novo aparece no quadro, no campo **Setor** da janela da tarefa e em **Horas por tipo**.
