---
id: dia-rascunhos
titulo: "Texto que não foi salvo: \"Recuperamos…\""
resumo: O rascunho guardado no aparelho (atas, tarefa, diário de obra, cadastro de cliente), Usar e Descartar, os 7 dias e o salvar sem conexão.
modulo: dia
ordem: 10
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [rascunho, recuperamos, texto perdido, perdi o texto, não salvou, ata perdida, descartar, usar, sem conexão, salvar sem fechar, texto não salvo]
relacionados: [dia-sem-conexao, celular-usar-e-instalar, clientes-cadastrar, projetos-atas]   # rodada 4/5: obra-diario
arquivos: [src/components/ui/DraftRecoveredBanner.tsx, src/hooks/useDraft.ts, src/utils/drafts.ts, src/components/ui/UnsavedChangesModal.tsx, src/components/projects/ProjectMeetingMinutes.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Uma ata escrita no celular, um comentário longo numa tarefa, uma nota no diário de obra: se a página recarregar antes de você salvar, o texto não se perde. O Tramo guarda um rascunho no aparelho enquanto você escreve e oferece o texto de volta na próxima vez.

## Onde o rascunho existe

- a **ata** de reunião (título e texto);
- a **descrição** e o **comentário** da tarefa;
- a **nota** do diário de obra, inclusive no portal;
- o **cadastro de um cliente novo**.

O rascunho é só de texto: fotos e anexos não entram.

## Como funciona

1. Enquanto você escreve, o Tramo guarda o texto neste aparelho, cerca de 1 segundo depois de você parar de digitar, e também quando a página vai para o fundo (outro app, tela bloqueada) ou é fechada.
2. Se a página recarregar ou a janela fechar sem salvar, na próxima vez que você abrir o mesmo texto aparece a faixa **Recuperamos o texto que você estava escrevendo às 14:32, que não tinha sido salvo.**
3. Escolha **Usar**, para o texto voltar aos campos, ou **Descartar**, para apagar o rascunho. O Tramo nunca aplica o rascunho sozinho.

![A faixa "Recuperamos…" numa ata, com os botões Descartar e Usar](print:dia-rascunhos/01-recuperamos)
*A faixa fica no alto da janela, acima dos campos.*

A ata vai além: depois que a página recarrega, a janela da ata **reabre sozinha**, com a faixa. E se você fechou a ata com um rascunho guardado, a aba **Documentos** do projeto avisa: "Há um rascunho de uma ata nova guardado neste aparelho, ainda não salvo", com **Abrir**.

## Fechar com texto não salvo

Ao fechar a janela (pelo ✕, por **Cancelar** ou pelo voltar do navegador) com texto que ainda não foi salvo, o Tramo pergunta antes. Na ata: "Esta ata tem texto que ainda não foi salvo", com **Continuar editando**, **Sair sem salvar** e **Salvar e sair**. No comentário da tarefa e no cadastro do cliente, a pergunta é a mesma, sem o **Salvar e sair**.

## Quando o rascunho some

- ao **salvar**;
- ao clicar em **Descartar** ou em **Sair sem salvar**;
- ao **sair do sistema**;
- depois de **7 dias**;
- quando **outra pessoa entra** no mesmo navegador: os rascunhos de quem não está logado são apagados.

> [!ATENCAO]
> O rascunho fica **neste aparelho**, só para você. Ele não é gravado no Tramo nem aparece em outro computador ou celular. Para o texto valer para o escritório, salve.

> [!DICA]
> Numa ata longa, use **Salvar sem fechar**: a ata é gravada e a janela continua aberta, com "Salvo às HH:MM". A cada gravação, o rascunho do aparelho é apagado.

## Sem conexão

Se você clicar em salvar sem conexão, o Tramo avisa: "Sem conexão com o servidor. O texto foi mantido — tente salvar de novo". O texto fica na tela e no rascunho; quando a conexão voltar, salve de novo. Veja [O aviso "Sem conexão com o servidor"](/ajuda/dia-sem-conexao).

## Perguntas comuns

**Escrevi no celular, abri no computador e o texto não estava lá.** O rascunho é do aparelho em que você escreveu. Volte ao celular, use o rascunho e salve.

**A faixa "Recuperamos…" apareceu, mas o texto era antigo.** O rascunho é oferecido sempre que é diferente do que está salvo. Se não serve, clique em **Descartar**.

**O briefing tem rascunho?** O briefing é diferente: ele salva sozinho a cada poucos segundos, e grava o que falta assim que a página vai para o fundo.
