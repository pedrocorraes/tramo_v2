---
id: planos-teste-carencia
titulo: Teste grátis, pagamento pendente e somente leitura
resumo: O aviso no alto da tela: o teste grátis de 30 dias, os 7 dias de carência depois de um pagamento que falhou e o modo somente leitura.
modulo: planos
ordem: 3
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [teste grátis, trial, dias que faltam, pagamento pendente, carência, somente leitura, licença venceu, assinatura, não consigo criar nem editar, aviso no topo]
relacionados: [config-assinatura, conceito-planos, planos-comparar, faq-mudar-de-plano]
arquivos: [src/components/plans/LicenseNotice.tsx, src/services/planService.ts, src/pages/Settings.tsx]
publico: depois
atualizado_em: 2026-12-13
conferir: [P17]
aula:
---

A licença do escritório pode estar em três situações fora do normal: no **teste grátis**, com um **pagamento pendente** ou em **somente leitura**. Em cada uma, o Tramo mostra uma linha de aviso no alto das telas, acima do conteúdo. A licença normal e a permanente não mostram nada.

## Teste grátis

Um escritório novo começa num teste grátis de **30 dias**, no plano **Premium**, com 10 usuários. O aviso diz **Teste grátis do Tramo: faltam N dias (até dd/mm/aaaa).** (ou **falta 1 dia**, **termina hoje**).

![O aviso do teste grátis no alto da tela](print:planos-teste-carencia/01-teste-gratis)
*A linha fica acima de todas as telas internas, para a gestão. O Sócio Titular tem o atalho Ver assinatura.*

Terminado o teste sem assinatura, o escritório entra em somente leitura: nada é apagado, e tudo volta com a assinatura.

## Pagamento pendente

Se um pagamento da assinatura falha, o escritório tem **7 dias de carência**. O aviso, em âmbar, diz **Pagamento pendente: o sistema funciona normalmente até dd/mm/aaaa.** Nesses dias nada muda no uso.

## Somente leitura

Passada a carência, ou terminado o teste grátis, o aviso fica vermelho: **Modo somente leitura: a licença venceu. Tudo continua guardado; criar e editar voltam quando a assinatura for regularizada.** (no fim do teste: **o teste grátis terminou em dd/mm/aaaa**).

- O escritório **vê tudo**: projetos, tarefas, horas, financeiro, briefings.
- **Não cria nem edita**: as gravações são recusadas até a assinatura ser regularizada.
- **Nada é apagado.** Assim que a licença volta, tudo continua de onde parou.

## Quem vê o aviso

- Teste grátis e pagamento pendente: a gestão (Sócio Titular, Administrador e Gerente), que pode resolver.
- Somente leitura: **toda a equipe**, que precisa saber por que não consegue gravar.
- O **Sócio Titular** vê, ao lado do aviso, **Ver assinatura**, que abre a aba Assinatura. Veja [Assinatura](/ajuda/config-assinatura).
- No portal, o convidado não vê o aviso.

> [!ATENCAO]
> A assinatura, a cobrança e a troca de plano ficam na plataforma de assinatura do Tramo, com o Sócio Titular. A aba Assinatura mostra a situação; ela não cobra.

## Perguntas comuns

**O aviso de teste grátis apareceu e o escritório já assinou.** A licença chega ao Tramo pela plataforma de assinatura. Se o aviso continuar depois de um dia, o Sócio Titular confere o **Identificador do escritório** na aba Assinatura e fala com o suporte.

**Em somente leitura dá para exportar?** Dá para ver e imprimir tudo; a exportação em planilha ainda não existe no Tramo. Veja [Como exporto meus dados?](/ajuda/faq-exportar-dados).

**Terminou o teste e perdemos os dados?** Não. Nada é apagado: o escritório fica em somente leitura e tudo volta com a assinatura.
