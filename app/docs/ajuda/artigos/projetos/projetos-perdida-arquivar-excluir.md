---
id: projetos-perdida-arquivar-excluir
titulo: Proposta recusada, arquivar e excluir
resumo: O menu ⋮ do projeto: Marcar como Recusada e Restaurar Proposta, Arquivar e Desarquivar, e Excluir (só sem horas, com "excluir" digitado).
modulo: projetos
ordem: 8
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [proposta recusada, marcar como recusada, proposta perdida, restaurar proposta, arquivar projeto, desarquivar, excluir projeto, apagar projeto, excluir permanentemente, horas lançadas, ver arquivados]
relacionados: [projetos-lista, projetos-recolher-reabrir, conceito-ciclo-do-projeto, projetos-pagina]
arquivos: [src/pages/Projects.tsx, src/services/projectDeletionService.ts, src/services/taskHoursService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Na lista de projetos, o menu **⋮** no fim de cada linha guarda as ações que tiram um projeto do caminho: marcar a proposta como recusada, arquivar o projeto encerrado e, em último caso, excluir. Só a gestão (Sócio Titular, Administrador e Gerente) vê o menu.

![O menu ⋮ de um projeto aberto](print:projetos-perdida-arquivar-excluir/01-menu)
*Numa proposta, o menu traz Marcar como Recusada; num projeto, Arquivar e Excluir.*

## Proposta recusada

- No grupo **Propostas**, clique em **⋮ › Marcar como Recusada** e confirme. A proposta sai de **Ativas** e vai para **Recusadas** (o filtro no alto do grupo). O Tramo guarda a data, usada pelas Métricas.
- Em **Recusadas**, **⋮ › Restaurar Proposta** a traz de volta para Ativas.
- Nada é apagado: o cliente, o briefing e o orçamento continuam lá.

## Arquivar e desarquivar

- **⋮ › Arquivar** tira o projeto da lista e das telas de trabalho: as tarefas dele saem de Minhas Tarefas, da Central de Tarefas, do Calendário e da carga da equipe.
- **Ver Arquivados** mostra os projetos arquivados; **⋮ › Desarquivar** devolve o projeto à lista, como estava.
- Arquivar não muda o status nem apaga nada. É para o projeto encerrado de vez, não para o entregue: o entregue vai para **Acompanhamento**. Veja [Recolher para acompanhamento e reabrir](/ajuda/projetos-recolher-reabrir).

## Excluir

O Tramo confere o projeto antes de abrir a janela:

- **Com horas lançadas em qualquer tarefa**, o projeto **não é excluído**. A janela **Este projeto não pode ser excluído** diz quanto e de quem ("tem 2h30 lançadas (2h30 de Fulano) nas tarefas. As horas lançadas nunca são apagadas junto com o projeto.") e termina com **Para recolher para acompanhamento, abra o projeto**. Os botões são **Arquivar o projeto** e **Abrir o projeto**: o segundo abre a página do projeto com o botão **Recolher para acompanhamento** em destaque por alguns segundos.
- **Sem horas**, a janela vermelha **Excluir projeto** lista o que sai junto (tarefas, arquivos da aba Arquivos, pastas, referências, eletros, atas, briefings, etapas e notas de obra, convites do portal, propostas), diz quantos arquivos saem também do armazenamento e o que **fica no Financeiro** (os lançamentos, com o nome do projeto guardado; os lançamentos previstos, sem o vínculo). Digite **excluir** e confirme.

O cliente continua cadastrado. Numa proposta **recusada**, o menu mostra **Excluir Permanentemente** e a janela **Excluir proposta** tem a mesma regra; ela avisa que a proposta sai também do histórico de conversão das Métricas.

> [!ATENCAO]
> Excluir não tem volta. Para guardar o histórico, **arquive** em vez de excluir. Um projeto que já teve trabalho registrado (horas) não sai de nenhum jeito: arquive-o ou recolha-o para acompanhamento.

> [!QUEM-PODE]
> O menu ⋮ inteiro — Marcar como Recusada, Arquivar, Desarquivar e **Excluir** — é da gestão: Sócio Titular, Administrador e Gerente. O Tramo protege o que importa por conta própria: as horas, os lançamentos e as programações nunca saem junto.

## Perguntas comuns

**Arquivei por engano.** Clique em **Ver Arquivados**, ache o projeto e use **⋮ › Desarquivar**.

**Marquei como recusada e o cliente voltou.** Em **Recusadas**, use **Restaurar Proposta**. Ela volta ao funil no ponto em que estava.

**Quero excluir um projeto de teste que tem horas.** Abra cada tarefa com horas, aba **Tempo**, e apague os registros um a um; depois o **Excluir** passa a funcionar. Se as horas são de verdade, arquive.

**O projeto arquivado ainda conta nas Métricas?** As Métricas contam pelo ciclo (iniciados, propostas, recusadas) e pelas datas, não pelo arquivamento.
