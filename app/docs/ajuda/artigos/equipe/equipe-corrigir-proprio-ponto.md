---
id: equipe-corrigir-proprio-ponto
titulo: Pode corrigir o próprio ponto
resumo: O interruptor que deixa a pessoa corrigir os próprios períodos de ponto, em qualquer dia, inclusive hoje, com cada correção registrada.
modulo: equipe
ordem: 11
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [pode corrigir o próprio ponto, corrigir o próprio ponto, corrigir meu ponto, ajustar o ponto, esqueci de iniciar o dia, histórico de ponto, correções registradas, interruptor do ponto]
relacionados: [comece-dia-a-dia, equipe-desempenho, equipe-capacidade, conceito-papeis, equipe-chave-do-titular]
arquivos: [src/pages/TeamManagement.tsx, src/components/projects/modals/MemberPerformanceView.tsx, src/services/pontoProprioService.ts, src/pages/Profile.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Em geral, o ponto de uma pessoa é corrigido por quem está acima dela. O interruptor **Pode corrigir o próprio ponto** muda isso para uma pessoa de cada vez: com ele ligado, ela mesma adiciona, edita e apaga os próprios períodos, **em qualquer dia, inclusive hoje**.

## Ligar para uma pessoa

1. Em **Equipe**, no cartão da pessoa, clique na engrenagem (**Configurar Capacidade de Trabalho**).
2. Na janela **Definir Carga de Trabalho**, ao lado de **Aviso ao sair**, ligue **Pode corrigir o próprio ponto**. Embaixo, a frase resume: *Adicionar, editar e apagar os próprios períodos, em qualquer dia, inclusive hoje. Cada correção fica registrada.*
3. Clique em **Salvar**.

![A janela Definir Carga de Trabalho com o interruptor Pode corrigir o próprio ponto](print:equipe-corrigir-proprio-ponto/01-interruptor)
*O interruptor fica junto do Aviso ao sair e vai na mesma gravação da ficha.*

- O interruptor aparece para quem configura a pessoa (veja [Capacidade, dias de trabalho e valor da hora](/ajuda/equipe-capacidade#quem-configura-quem)). Ninguém liga para si mesmo.
- No Sócio Titular e nos Sócios, no lugar do interruptor aparece **Corrige sempre o próprio ponto.**: eles já corrigem o próprio ponto.
- Ele não aparece em convite pendente.
- O interruptor **desliga sozinho** quando a pessoa é arquivada ou troca de papel. Para continuar, ligue de novo.

## O que a pessoa vê

Em **Meu Perfil › Meu Desempenho**, aba **Histórico de Ponto**, aparece **Você pode corrigir o seu ponto em qualquer dia, inclusive hoje. As correções ficam registradas.**, com os mesmos botões que a gestão usa: **Adicionar ponto**, **Editar este período**, **Inserir intervalo neste período** e **Apagar este período**. O passo a passo e as regras (sem horário no futuro, sem sobrepor períodos) estão em [O dia a dia da equipe](/ajuda/comece-dia-a-dia#corrigir-o-ponto).

Iniciar, pausar, retomar e encerrar o dia continuam como sempre: não são correções.

## As correções ficam registradas

Toda correção do ponto, de qualquer pessoa e feita por qualquer pessoa (a própria ou a gestão), fica registrada no sistema: o que mudou, quem fez e quando. Na tela, o período lançado à mão mostra **manual** e o corrigido, **editado por …**. A tela para consultar o registro completo ainda não existe.

> [!QUEM-PODE]
> Liga e desliga quem configura a pessoa: o Sócio Titular, os Sócios, o Administrador (do Gerente para baixo) e o Gerente (Coordenador e Colaborador). Corrigem sempre o próprio ponto: o Sócio Titular e os Sócios.

## Perguntas comuns

**Liguei e a pessoa não vê os botões.** Peça para ela voltar para a aba ou atualizar a página. Confira também se ela não foi arquivada nem trocou de papel depois: nesses casos o interruptor desliga.

**Dá para corrigir o dia de hoje?** Sim, inclusive hoje. Só não dá para lançar horário no futuro.

**Quero ver o que a pessoa corrigiu.** Na aba **Histórico de Ponto** dela, em **Ver Desempenho e Horas**, os períodos mostram **manual** e **editado por …**. O registro completo ainda não tem tela.
