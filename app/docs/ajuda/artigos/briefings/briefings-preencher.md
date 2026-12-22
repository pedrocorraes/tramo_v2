---
id: briefings-preencher
titulo: Preencher e salvar o briefing
resumo: Salvamento automático, Salvar e Fechar, Salvar final, a caixinha já possui, os lugares que viram cadeiras e os itens que vão para a lista.
modulo: briefings
ordem: 3
papeis: [owner, admin, manager, team]
so_na_equipe: [team]
plano:
rotas: [/briefings/:id/edit]
palavras_chave: [preencher briefing, salvar briefing, salvar e fechar, salvar final, finalizar briefing, rascunho, finalizado, salvamento automático, questionário, já possui, lugares, cadeiras, outro item, lavatório externo, eletros e mobiliário]
relacionados: [projetos-eletros-do-briefing, briefings-ler-imprimir, briefings-o-que-e, briefings-perguntas-aprendidas, briefings-criar]
arquivos: [src/pages/settings/BriefingForm.tsx, src/components/auth/BriefingEditRoute.tsx, src/components/briefing/kit/JaPossuiToggle.tsx, src/components/briefing/kit/CustomItems.tsx, src/components/briefing/kit/composites.tsx, src/utils/briefingStatus.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

O briefing se preenche setor a setor, e o Tramo grava sozinho enquanto você escreve. Os dois botões no fim decidem o resto: **Salvar e Fechar** guarda e volta à leitura; **Salvar final** marca o briefing como finalizado e também volta à leitura. E, ao sair da edição, os itens marcados vão para a lista **Eletros e mobiliário** do projeto.

## Preencher

1. Abra o briefing para edição (**Editar**, na leitura, ou logo depois de criar). No cabeçalho, o selo **Rascunho** ou **Finalizado** diz o status.
2. Em cada setor, marque os cards dos ambientes do projeto e preencha os itens, as medidas e as observações. Veja [O briefing do Tramo](/ajuda/briefings-o-que-e).
3. Passe de setor pelas abas ou por **Anterior** e **Próximo**, no rodapé.

![O formulário do briefing, com os botões Salvar e Fechar e Salvar final em destaque](print:briefings-preencher/01-salvar)
*Salvar e Fechar fica na barra dos setores; Salvar final, no rodapé do último setor.*

## Os itens que vão para a lista do projeto

- **A caixinha "já possui"**: no fim de um chip marcado que é eletro, mobiliário ou louça aparece uma caixinha; cinza é "não tem", na cor do escritório é **o cliente já possui**. A leitura e a impressão mostram **(já possui)**, e a lista do projeto, o selo **Já possui**.
- **Marcenaria "só se já possui"**: armários, guarda-roupa, estante, cristaleira. A caixinha diz **Marque para ir para Eletros e mobiliário**: só com a marca o item vai para a lista (o que o cliente já tem precisa de medida; o que vai ser feito, não).
- **Lugares**: a mesa, a ilha e a península com **Incluir mesa/balcão**, o balcão e a hidromassagem têm um campo de lugares para digitar (1 a 99, sem setas). A mesa cria as **cadeiras**; ilha, península e balcão criam as **banquetas**, na quantidade dos lugares.
- **Outro item**: a linha **Vai para Eletros e mobiliário como: Não · Eletro · Mobiliário · Louças e metais · Só se já possui** decide se o item vai e como.
- **Lavatório externo** (Banheiro social, Banheiro de apoio, Banheiro privativo, o banheiro da suíte e dos dormitórios): com a **Cuba** marcada também, a pergunta **A cuba marcada é a do lavatório externo?** aparece logo abaixo: **Sim, é a mesma (dentro do banheiro não tem cuba)** ou **Não, são duas: uma dentro e outra no lavatório externo**. Com 2 cubas, a pergunta diz "As 2 cubas marcadas…". Clicar de novo na resposta tira a resposta.

![O chip Geladeira marcado, com a caixinha "já possui" ligada](print:briefings-preencher/02-ja-possui)
*A caixinha no fim do chip: na cor do escritório, o cliente já possui.*

![O Banheiro social com Cuba e Lavatório externo marcados e a pergunta da cuba](print:briefings-preencher/03-lavatorio-externo)
*A pergunta aparece logo abaixo dos chips, só com os dois marcados.*

Ao sair da edição por qualquer saída, o Tramo cria e tira os itens na lista do projeto e avisa no rodapé (**12 itens foram para Eletros e mobiliário**). Veja [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).

## Como o Tramo salva

- **Salvamento automático**: 2 segundos depois da última alteração, e também quando a página vai para o fundo ou fecha. No alto, o indicador mostra **Salvando…**, **Salvo às HH:MM** ou **Erro ao salvar**.
- **Salvar e Fechar** grava o que faltar, registra as perguntas aprendidas, manda os itens para a lista do projeto e volta para a leitura, no setor em que você estava. Não muda o status: rascunho continua rascunho.
- **Salvar final**, no rodapé do **Questionário**: grava, marca o briefing como **Finalizado**, avisa **Briefing salvo e marcado como Finalizado.** e volta para a leitura, no mesmo setor. Num briefing novo em que você não mexeu em nada, ele cria o briefing e já o finaliza. Se o banco não deixar, o Tramo avisa e nada muda.
- A **seta** do cabeçalho sai do briefing (volta para onde você estava), de qualquer setor; **Voltar**, no setor Geral, também. As duas saídas também mandam os itens para a lista.
- Se a gravação falhar (sem conexão, por exemplo), o Tramo avisa: **Não foi possível salvar o briefing. Confira a conexão e tente de novo.** O que está na tela fica; mexa de novo no campo para ele tentar outra vez.

## O Questionário

No último setor, **Perguntas personalizadas**:

- **Adicionar pergunta** → **Nova pergunta** → **Adicionar**. Responda no campo **Digite a resposta...**.
- Os ícones **Editar pergunta** e **Excluir pergunta** (a exclusão pergunta antes, numa janela do Tramo, e apaga a resposta).
- As perguntas sugeridas pelo modelo já vêm na lista; ao excluir uma delas, a gestão escolhe **Remover só deste briefing** ou **Não sugerir mais neste modelo**. Cada pergunta conta uma vez por briefing para o modelo, mesmo que você a digite numa visita e responda em outra. Veja [Perguntas aprendidas](/ajuda/briefings-perguntas-aprendidas).

## Quem pode

- A gestão edita qualquer briefing; o Coordenador, os dos projetos em que está na equipe.
- O Colaborador, e o Coordenador fora da equipe, abrem o briefing só para ler: o endereço de edição os leva para a leitura. Na leitura, a caixinha "já possui" aparece só quando está ligada.

> [!DICA]
> Não existe rascunho separado: cada alteração é gravada em 2 segundos. Duas pessoas no mesmo briefing ao mesmo tempo gravam uma por cima da outra; combinem quem preenche.

> [!CELULAR]
> No celular, **Salvar e Fechar** fica só com o ícone, e os setores viram **‹ Setor N/7 ›**. O salvamento ao ir para o fundo foi feito pensando no telefone: trocar de app não perde o que foi digitado.

## Perguntas comuns

**Cliquei em Salvar final. E agora?** O Tramo avisou que o briefing foi marcado como finalizado e abriu a leitura, com o selo **Finalizado** no cabeçalho. Ele continua editável.

**Posso editar um briefing finalizado?** Sim. **Editar** abre do mesmo jeito; **Salvar e Fechar** mantém o status finalizado.

**Marquei a Mesa e o campo de lugares veio vazio.** É assim de propósito: digite os lugares (por exemplo, 8) e as cadeiras nascem com esse número na lista do projeto. Sem lugares, nenhuma cadeira.

**O briefing mostra "Finalizado", mas eu não cliquei em Salvar final.** Briefings antigos, finalizados pelo sistema de antes, aparecem como **Finalizado** também. Nada muda neles.
