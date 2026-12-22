---
id: equipe-aviso-ao-sair
titulo: Aviso ao sair
resumo: A janela Antes de sair, que aparece quando o mouse sai do Tramo com o dia ou o cronômetro ligados, e o intervalo entre avisos.
modulo: equipe
ordem: 6
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [aviso ao sair, antes de sair, intervalo entre avisos, cronômetro ligado, esqueci o cronômetro, sair com o dia aberto, pausar tarefa, encerrar o dia]
relacionados: [dia-iniciar-encerrar, dia-cronometro-esquecido, equipe-capacidade, dia-tarefa-pausada]
arquivos: [src/components/layout/DayGuardModals.tsx, src/hooks/useDayGuard.ts, src/pages/TeamManagement.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Quem sai do Tramo com o cronômetro ligado deixa a hora correndo. Por isso, no computador, quando o mouse sai da janela pela parte de cima com o dia ou um cronômetro em andamento, aparece a janela **Antes de sair**. A gestão decide, pessoa por pessoa, de quanto em quanto tempo o aviso pode aparecer.

## A janela Antes de sair

Ela diz o que está ligado (**Você está com a tarefa "…" em andamento (cronômetro ligado).** e/ou **Seu dia está em andamento e continua contando.**) e oferece:

- **Pausar tarefa**: para o cronômetro; o dia continua contando.
- **Pausar o dia (intervalo)**: pausa o dia e a tarefa.
- **Encerrar o dia**: encerra o expediente e pausa a tarefa. Sem tarefa, aparece **Dia encerrado.** com **Desfazer** por alguns segundos; com tarefa, abre a pergunta **E o status da tarefa?**, com **Desfazer encerramento**.
- **Continuar como está**: fecha o aviso e deixa tudo como estava. Esc faz o mesmo.

Quando aparece:

- só no computador, quando o mouse sai pela parte de cima da janela;
- com o dia em andamento e/ou um cronômetro ligado (dia em pausa não conta);
- se já passou o intervalo desde o último aviso, para não repetir toda hora.

No celular não há esse aviso. Lá, o que protege é a pergunta na próxima entrada: **Que horas você parou?** para o cronômetro e **A que horas você encerrou?** para o dia. Veja [Cronômetro esquecido](/ajuda/dia-cronometro-esquecido).

## Definir o intervalo

1. Em **Equipe**, clique na engrenagem do cartão da pessoa (**Configurar Capacidade de Trabalho**).
2. Na seção **Aviso ao sair**, deixe a caixa marcada e escolha o **Intervalo entre avisos**: **15 min**, **30 min**, **60 min** ou **120 min**. Desmarque a caixa para desligar o aviso.
3. Clique em **Salvar**.

![A seção Aviso ao sair da janela da pessoa, com o intervalo entre avisos](print:equipe-aviso-ao-sair/01-aviso-ao-sair)
*O padrão é ligado, a cada 30 minutos.*

> [!QUEM-PODE]
> Quem define é quem configura a pessoa: o Sócio Titular para todos (inclusive para si); os Sócios, para todos menos o Titular (inclusive para si); o Administrador, do Gerente para baixo; o Gerente, para Coordenador e Colaborador. O aviso vale para todo mundo, inclusive para a gestão.

> [!DICA]
> Para quem esquece o cronômetro com frequência, 15 minutos. Para quem alterna muito entre o Tramo e outros programas, 60 ou 120, para o aviso não atrapalhar.

## Perguntas comuns

**O aviso parou de aparecer.** Ele respeita o intervalo: apareceu há pouco, só volta depois dele. Ou foi desligado na Equipe para você.

**Fechei o navegador sem responder.** Nada muda: o dia e o cronômetro continuam. Na próxima entrada, o Tramo pergunta a que horas você parou.

**Posso desligar o meu próprio aviso?** Só o Sócio Titular e os Sócios mudam o próprio. Para os outros, quem está acima decide.
