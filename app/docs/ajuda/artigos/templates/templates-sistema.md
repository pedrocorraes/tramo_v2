---
id: templates-sistema
titulo: "Templates do sistema: duplicar e ocultar"
resumo: Os dois Templates que vêm com o Tramo são só leitura; para mudar, duplique; para tirar da lista, oculte e restaure quando quiser.
modulo: templates
ordem: 3
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [template do sistema, template padrão, duplicar template, cópia de, ocultar template, modelos ocultos, restaurar template, projeto de arquitetura, projeto de interiores]
relacionados: [templates-processo, templates-editor, conceito-template, comece-categoria-e-template]
arquivos: [src/components/construction-templates/TaskTemplatesList.tsx, src/services/projectTemplateService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Os Templates **Projeto de Arquitetura** e **Projeto de Interiores** vêm com o Tramo, iguais para todos os escritórios. Eles levam o cadeado **Template Padrão** e não se editam nem se excluem. O que dá para fazer com eles: usar como estão, **duplicar** para ter uma versão sua e **ocultar** os que o escritório não usa.

## Duplicar

1. No cartão do Template, clique em **Duplicar**.
2. O Tramo pede o nome da cópia numa janela (**Duplicar template**), já preenchida com **Cópia de …**. Mude o nome se quiser e clique em **Duplicar**.

![A janela Duplicar template, com o nome da cópia já preenchido](print:templates-sistema/01-duplicar)
*A janela é do Tramo; Enter confirma, Esc cancela.*

- A cópia nasce como Template do escritório, com **Editar** e **Excluir**, e traz tudo o que o original tem: as etapas, as tarefas com a descrição, a **Meta/Estimativa** e o checklist, e a margem esperada do modelo.
- O botão **Visualizar** do Template do sistema abre o editor **só para ver**: sem Salvar, sem Nova Etapa nem Adicionar Tarefa, com o selo **Só leitura** e o aviso **Modelo do sistema: só para ver. Para mudar etapas ou tarefas, use "Duplicar" na lista de Processos e Templates e edite a cópia.**

## Ocultar e restaurar

- O ícone de olho (**Ocultar da minha lista**) pergunta antes e tira o Template da lista. A mensagem diz que ele pode ser restaurado em **Modelos ocultos**.
- Ocultar vale para o escritório inteiro: o Template some também das janelas **Novo Projeto** e **Aplicar Template**, para todo mundo.
- Para trazer de volta: clique em **Ver modelos ocultos (N)**, no alto da aba, e em **Restaurar** no Template. A janela mostra desde quando ele está oculto.
- Os projetos criados com um Template oculto não mudam.

> [!DICA]
> Duplique o Template do sistema, renomeie a cópia com o nome do seu processo e oculte o original: a lista fica só com o que o escritório usa, e o **Novo Projeto** oferece só os seus.

> [!QUEM-PODE]
> Duplicar, ocultar e restaurar são da gestão: Sócio Titular, Administrador e Gerente.

## Perguntas comuns

**Não existe uma ordem para os Templates?** Não há como ordenar a lista: os do sistema vêm primeiro e os do escritório, em ordem alfabética. Para pôr um na frente, renomeie-o.

**Ocultei um Template por engano.** Clique em **Ver modelos ocultos (N)** e em **Restaurar**.

**Posso excluir o Template do sistema?** Não; só ocultar. O Tramo avisa **Não é possível excluir modelos padrão do sistema.**
