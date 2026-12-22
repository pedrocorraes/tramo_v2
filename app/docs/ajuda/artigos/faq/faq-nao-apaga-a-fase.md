---
id: faq-nao-apaga-a-fase
titulo: Por que não consigo apagar uma fase?
resumo: Fase com tarefa não se apaga (mova ou exclua as tarefas antes), e a fase Geral nunca se apaga; o Tramo e o banco recusam.
modulo: faq
ordem: 13
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [apagar fase, excluir fase, fase geral, não consigo excluir a coluna, fase com tarefas, coluna do quadro]
relacionados: [conceito-geral-e-progresso, projetos-quadro-e-lista, tarefas-quem-pode]
arquivos: [src/components/projects/ProjectProcessBoard.tsx, src/services/projectService.ts]
publico: sim
atualizado_em: 2026-11-02
aula:
---

Duas regras: **fase com tarefa não se apaga** (mova as tarefas para outra fase ou exclua-as antes) e a fase **Geral não se apaga nunca**, porque é a fase que nasce com o projeto e guarda o que não é de nenhuma etapa. As duas valem no banco de dados, não só na tela.

A fase vazia se apaga pelo menu dela, no Quadro ou na Lista, pela gestão ou por quem está na equipe do projeto. Veja [A fase Geral e o progresso do projeto](/ajuda/conceito-geral-e-progresso).
