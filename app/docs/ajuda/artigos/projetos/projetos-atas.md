---
id: projetos-atas
titulo: Atas de reunião
resumo: Nova Ata, Salvar sem fechar (com "Salvo às…"), o rascunho no aparelho, ler, editar e excluir, e quem altera cada ata.
modulo: projetos
ordem: 14
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [ata, atas de reunião, nova ata, salvar sem fechar, salvo às, rascunho da ata, registrar reunião, editar ata, excluir ata]
relacionados: [dia-rascunhos, projetos-documentos, projetos-pagina, projetos-equipe]
arquivos: [src/components/projects/ProjectMeetingMinutes.tsx, src/components/projects/MeetingReadModal.tsx]
publico: sim
atualizado_em: 2026-11-11
aula:
---

As **atas** registram as reuniões do projeto: o que foi decidido, o que ficou pendente. Elas ficam na aba **Documentos**, em **Atas de Reunião**, e o cliente pode lê-las no portal.

## Escrever uma ata

1. Abra o projeto, aba **Documentos**, e clique em **Nova Ata**.
2. Preencha o **Título**, a **Data** e o **Conteúdo** (o editor tem negrito, itálico, listas).
3. Clique em **Salvar sem fechar** para gravar e continuar escrevendo, ou em **Salvar** para gravar e fechar.

![A janela Nova Ata, com o botão Salvar sem fechar em destaque](print:projetos-atas/01-ata-aberta)
*Depois do primeiro **Salvar sem fechar**, o rodapé mostra "Salvo às HH:MM" e a janela passa a ser **Editar Ata**.*

- Depois de salvar sem fechar, ao continuar escrevendo aparece "· há alterações depois disso", até a próxima gravação.
- Enquanto você escreve, o texto fica guardado como **rascunho no aparelho**. Se a página recarregar, a ata reabre sozinha com a faixa "Recuperamos o texto…". Veja [Texto que não foi salvo](/ajuda/dia-rascunhos).
- Fechar pelo ✕ ou por **Cancelar** com texto não salvo pergunta antes: **Continuar editando**, **Sair sem salvar** ou **Salvar e sair**.

## Ler, editar e excluir

- Na lista, clique no olho (**Visualizar**) para ler a ata; dentro da leitura, **Editar** passa para a escrita.
- O lápis (**Editar**) aparece para quem pode alterar a ata; a lixeira (**Excluir**), só para a gestão.
- A lixeira pergunta antes, numa janela do Tramo: **Excluir esta ata?**. O botão vermelho **Excluir** confirma; **Cancelar** ou a tecla Esc desiste. A ata excluída não volta.

![A pergunta Excluir esta ata?, com o botão vermelho Excluir](print:projetos-atas/03-excluir-ata)
*A confirmação é uma janela do próprio Tramo, igual no computador e no celular.*

## Quem pode

- **Criar**: a gestão; o Coordenador em qualquer projeto a que chega; o Colaborador nos projetos em que está na equipe.
- **Editar**: a gestão, qualquer ata; os outros, só as atas que eles mesmos criaram.
- **Excluir**: só a gestão.
- **Ler**: todo mundo que abre o projeto, e o cliente pelo portal.

![A janela da ata no celular](print:projetos-atas/02-celular)
*No celular, **Salvar sem fechar** e **Salvar** ficam lado a lado; o Cancelar é o ✕ do topo.*

> [!ATENCAO]
> A ata salva fica visível para o cliente no portal. Use **Salvar sem fechar** quando a ata ainda está sendo escrita e quer só não perder o texto; o rascunho no aparelho, por outro lado, ninguém vê.

> [!DICA]
> O escritório usa a coluna "Reuniões" de um setor para atas internas? A descrição e os comentários da tarefa têm a mesma proteção de rascunho.

## Perguntas comuns

**Fechei a ata sem salvar e o texto sumiu.** Abra **Nova Ata** de novo (ou a mesma ata): a faixa "Recuperamos o texto…" oferece o rascunho. Clique em **Usar**.

**Não consigo editar a ata de um colega.** Abaixo da gestão, cada um edita só as próprias atas, e ninguém as apaga. Peça a ele, ou a alguém da gestão.

**A ata precisa de uma data diferente da de hoje.** Mude o campo **Data** antes de salvar; a data da ata é independente do dia em que foi escrita.
