---
id: templates-cotacoes-setores
titulo: Os setores das cotações
resumo: Processos e Templates › Cotações: a lista de setores que todo projeto mostra; ordenar, renomear, criar, tirar; o tipo do fornecedor.
modulo: templates
ordem: 8
papeis: [owner, admin, manager]
plano: project_quotes
rotas: [/projects/templates]
palavras_chave: [setores das cotações, lista de setores, tipo do fornecedor, marcenaria, marmoraria, novo setor, renomear setor, ordenar setores, cotações]
relacionados: [projetos-cotacoes, fornecedores]
arquivos: [src/components/projects/cotacoes/SetoresDoEscritorioTab.tsx, src/pages/ProjectTemplates.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

O escritório tem **uma lista de setores das cotações**, a mesma para todos os projetos e para os tipos dos fornecedores. Ela fica em **Processos e Templates › Cotações**, com a gestão, nos planos Pro e Premium.

## O que dá para fazer

- **Ordenar**: **Subir** e **Descer** mudam a ordem em que os setores aparecem nos projetos.
- **Renomear**: o nome muda em todo lugar — nos projetos, nas cotações e nos tipos dos fornecedores.
- **Novo setor** (por exemplo, Serralheria, Paisagismo, Automação): aparece em todos os projetos, também nos antigos, que podem ocultá-lo.
- **Tirar da lista** só o setor que nada usa. Um setor em uso (com cotação em algum projeto, ou como tipo de algum fornecedor) não sai, e a tela diz onde ele é usado.

## O setor é o tipo do fornecedor

No cadastro do fornecedor (**Clientes e Fornecedores › Fornecedores**), os **Tipos** são os setores desta lista (pode marcar mais de um). Ao cotar num setor, os fornecedores daquele tipo aparecem primeiro. Veja [Fornecedores](/ajuda/fornecedores).
