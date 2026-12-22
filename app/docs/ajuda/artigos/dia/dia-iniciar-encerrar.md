---
id: dia-iniciar-encerrar
titulo: Iniciar, pausar e encerrar o dia
resumo: O botão Iniciar Dia, as Opções do dia (pausar a tarefa, pausar o dia, encerrar), retomar, o "Vamos iniciar o dia?" e os avisos.
modulo: dia
ordem: 4
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [iniciar dia, ponto, jornada, expediente, pausar o dia, intervalo, almoço, retomar o dia, encerrar o dia, opções do dia, bom dia, vamos iniciar o dia, antes de sair, dia em pausa, dia em andamento]
relacionados: [comece-dia-a-dia, dia-tarefa-pausada, dia-cronometro-esquecido, conceito-dia-e-cronometro]   # rodada 4/5: equipe-aviso-ao-sair, equipe-desempenho
arquivos: [src/components/layout/WorkShiftWidget.tsx, src/components/layout/DayGuardModals.tsx, src/hooks/useDayGuard.ts, src/services/workShiftService.ts]
publico: sim
atualizado_em: 2026-10-28
aula:
---

O **dia** é a sua jornada no Tramo, como um ponto: tem início, intervalos e fim. Ele é diferente do **cronômetro**, que mede o tempo em cada tarefa. Este artigo é só sobre o dia; o cronômetro está em [O dia a dia da equipe](/ajuda/comece-dia-a-dia).

## Iniciar o dia

1. Clique no botão escuro **Iniciar Dia**, no lado direito do cabeçalho.
2. Ou responda à pergunta **Vamos iniciar o dia?**, que aparece na primeira vez que você abre o Tramo no dia, com os botões **Iniciar Dia** e **Agora não**. Essa pergunta aparece uma vez por dia; se você já iniciou o dia por outro caminho, ela não aparece.
3. Ou dê o play numa tarefa: com o dia desligado, o play inicia o dia junto, com o aviso **Dia iniciado às 09:12, junto com a tarefa.** O cronômetro de tarefa não roda sem o dia.

![O cabeçalho com o botão Iniciar Dia em destaque](print:dia-iniciar-encerrar/01-iniciar-dia)
*Antes de iniciar, o botão é escuro, com um ponto verde.*

Depois de iniciado, o botão vira **Dia em andamento · desde HH:MM**, com um contador de horas, minutos e segundos. O contador soma todos os períodos do dia: se você encerrar e iniciar de novo, ele continua de onde parou.

Com uma tarefa no centro do cabeçalho (o cronômetro ligado ou a tarefa pausada), em telas menores o botão do dia encolhe para o ponto, o contador e a seta, e o seu nome some, ficando a foto. Passe o mouse no botão para ver **Dia em andamento desde HH:MM**. O nome da tarefa encurta com reticências; as duas partes ficam sempre lado a lado.

## Opções do dia

Com o dia em andamento, clique em **Opções do dia** (a seta ao lado do contador). Cada opção diz o que faz:

- **Pausar tarefa** — "O dia continua contando". Aparece só com um cronômetro ligado. Para o cronômetro e deixa a tarefa pausada no cabeçalho, com a pergunta **E o status da tarefa?** (veja [A tarefa pausada no cabeçalho](/ajuda/dia-tarefa-pausada)).
- **Pausar o dia (intervalo)** — "Pausa o dia e a tarefa". É o almoço, a saída rápida. O cronômetro que estiver ligado pausa junto, sem perguntar nada.
- **Encerrar o dia** — "Encerra o expediente e pausa a tarefa". Fecha o dia. Com um cronômetro ligado, ele pausa no mesmo clique.

![O menu Opções do dia aberto, com Pausar o dia (intervalo) e Encerrar o dia](print:dia-iniciar-encerrar/02-opcoes-do-dia)
*Sem cronômetro ligado, o menu tem duas opções; com um cronômetro ligado, aparece também **Pausar tarefa**. Escolher no menu já é a confirmação.*

No computador, o menu fecha sozinho pouco depois de o mouse sair dele e do botão do dia (cerca de meio segundo; se o mouse voltar antes, ele continua aberto). A tecla Esc e um clique fora também fecham. É o mesmo comportamento do menu da sua foto. No celular, o menu fecha tocando fora dele.

## Dia em pausa e retomar

- Em pausa, o botão fica âmbar: **Dia em pausa · desde HH:MM**, com os botões **Retomar o dia** e **Encerrar o dia**.
- **Retomar o dia** abre um período novo. O cronômetro **não** volta sozinho: se havia uma tarefa pausada, o Tramo pergunta **Dia retomado. Voltar para a tarefa "…"?**, com **Sim** e **Agora não**.
- **Encerrar o dia** a partir da pausa fecha o dia no horário em que a pausa começou.

![O cabeçalho no celular com o dia em pausa](print:dia-iniciar-encerrar/03-dia-em-pausa)
*No celular, o aviso **Dia em pausa** fica no centro do cabeçalho; à direita, os botões de retomar e encerrar, só com o ícone.*

## Encerrar o dia

- Sem cronômetro ligado, aparece o aviso **Dia encerrado.** com um **Desfazer** por alguns segundos.
- Com um cronômetro ligado, a tarefa pausa e abre a janela **Dia encerrado. Tarefa "…" pausada (1h20).** com a pergunta **E o status da tarefa?** e o link **Desfazer encerramento**, que reabre o dia e deixa a tarefa pausada no cabeçalho.
- Depois de encerrar, o botão volta a ser **Iniciar Dia**. Iniciar de novo no mesmo dia abre outro período, e o contador soma os dois. Dar play numa tarefa depois de encerrar também abre outro período, com o aviso **Novo período do dia às HH:MM, junto com a tarefa.**

## Os avisos que o Tramo dá

- **Antes de sair**: no computador, quando o mouse sai da janela pela parte de cima com o dia ou o cronômetro em andamento, aparece a janela **Antes de sair**, com **Pausar tarefa**, **Pausar o dia (intervalo)**, **Encerrar o dia** e **Continuar como está**. Ela não repete toda hora: por padrão, no máximo a cada 30 minutos. A gestão define esse intervalo para cada pessoa na Equipe (**Aviso ao sair**) e pode desligá-lo.
- **Seu dia ficou aberto**: se você esquecer de encerrar e o dia virar, na próxima vez que abrir o Tramo ele pergunta **A que horas você encerrou?**, já sugerindo o fim do expediente do escritório. Confirme com **Encerrar esse dia** ou deixe para depois com **Decidir depois** (a pergunta volta na próxima abertura).
- **Cronômetro esquecido**: a pergunta **Que horas você parou?** é para o cronômetro da tarefa, não para o dia. Veja [Cronômetro esquecido](/ajuda/dia-cronometro-esquecido).

> [!ATENCAO]
> Sem conexão com o servidor, pausar ou encerrar o dia não funciona: o Tramo avisa "Nada foi alterado — tente de novo" e deixa tudo como estava. Nenhuma marcação é feita pela metade.

## Onde o dia fica registrado

- No seu histórico de ponto, em **Meu Perfil › Meu Desempenho › Histórico de Ponto**: cada período com início e fim, e os intervalos.
- Na gestão, em **Equipe › Ver Desempenho e Horas**, e no cartão **Equipe agora** do Dashboard, que mostra quem está com o dia em andamento neste momento.
- Se um período ficou errado, quem está acima de você corrige. O passo a passo está em [Corrigir o ponto](/ajuda/comece-dia-a-dia#corrigir-o-ponto).

> [!CELULAR]
> No celular, o botão do dia aparece só com o ponto colorido, sem o texto, e as opções do dia abrem pelo mesmo botão. É o único caminho para pausar e encerrar o dia no telefone.

## Perguntas comuns

**Esqueci de iniciar o dia e já trabalhei duas horas.** Inicie agora: o dia passa a contar deste momento. O tempo já trabalhado entra assim: lance as horas à mão na tarefa (aba **Tempo › + Lançar hora**) e peça a quem está acima de você para corrigir o início do ponto (veja [Corrigir o ponto](/ajuda/comece-dia-a-dia#corrigir-o-ponto)). Se você já tinha dado play numa tarefa, o dia começou junto com ela.

**Pausei o dia e o cronômetro da tarefa parou. É um erro?** Não. Pausar o dia pausa também a tarefa, de propósito: no intervalo, nada conta. Ao retomar, o Tramo pergunta se você quer voltar para a tarefa.

**O que acontece se eu só fechar o navegador?** Nada muda: o dia continua em andamento até você encerrar. No dia seguinte, o Tramo pergunta a que horas você encerrou.
