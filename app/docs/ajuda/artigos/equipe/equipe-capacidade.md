---
id: equipe-capacidade
titulo: Capacidade, dias de trabalho e valor da hora
resumo: A janela Definir Carga de Trabalho: capacidade semanal, dias de trabalho e o valor da hora (com histórico); quem configura quem.
modulo: equipe
ordem: 3
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [capacidade de trabalho, carga de trabalho, jornada, horas por semana, dias de trabalho, valor por hora, valor hora, custo da hora, configurar capacidade, engrenagem, mudar o valor]
relacionados: [equipe-valor-hora-historico, equipe-desempenho, equipe-chave-do-titular, conceito-dia-e-cronometro, equipe-contato]
arquivos: [src/pages/TeamManagement.tsx, src/utils/roleHierarchy.ts, src/utils/teamLoad.ts, src/utils/workShifts.ts, src/services/hourlyRateService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Cada pessoa da equipe tem uma jornada: quantas horas por semana, em quais dias, e quanto custa a hora dela. É com isso que o Tramo calcula a ocupação, a capacidade utilizada, o saldo da jornada e o custo das horas.

## Passo a passo

1. No menu, abra **Equipe** e encontre o cartão da pessoa.
2. Clique na engrenagem (**Configurar Capacidade de Trabalho**).
3. Na janela **Definir Carga de Trabalho**, preencha:
   - **Capacidade semanal**, em horas e minutos (por exemplo, 40h ou 37h30);
   - o quadro **Valor/hora** (plano Pro): o valor de hoje e desde quando vale, o botão **Mudar o valor** e o histórico de períodos. O valor tem data: mudar hoje não mexe no custo das horas já lançadas. Veja [O valor da hora ao longo do tempo](/ajuda/equipe-valor-hora-historico);
   - **Dias de Trabalho**: marque os dias, ou use os atalhos **Seg-Sex** e **Seg-Sáb**.
4. Clique em **Salvar**. O Tramo confere se gravou: sem permissão, avisa **Nada foi gravado: você não tem permissão para alterar os dados de gestão desta pessoa.** O valor da hora grava à parte, pelo **Gravar** do quadro.

![A janela Definir Carga de Trabalho, com a capacidade semanal, o valor por hora e os dias de trabalho](print:equipe-capacidade/01-definir-carga)
*A mesma janela tem o quadro do valor/hora e as seções Papel, Contato e Aviso ao sair.*

![O cartão de uma pessoa na Equipe com o aviso Valor/hora não configurado](print:equipe-capacidade/02-valor-hora-nao-configurado)
*O aviso aparece no cartão de quem está com o valor da hora em 0 ou em branco, para quem a configura.*

- A capacidade vai de 0 a 168 horas. O selo no cartão da pessoa mostra o valor (por exemplo, **40h**). **0 = jornada não configurada**, como a janela explica: o desempenho mostra **Jornada não configurada** e a carga da equipe usa 40 h por semana (com um **\*** no Dashboard e a dica na barra da Central).
- A janela tem também a seção **Papel** (trocar o papel da pessoa), **Contato** e **Aviso ao sair**. Veja [Telefone e data de nascimento](/ajuda/equipe-contato) e [Aviso ao sair](/ajuda/equipe-aviso-ao-sair).

## Quem configura quem

| Quem está logado | Configura |
|---|---|
| Sócio Titular | todo mundo, inclusive a si mesmo |
| Sócio | todo mundo, menos o Sócio Titular, e a si mesmo |
| Administrador | Gerente, Coordenador e Colaborador |
| Gerente | Coordenador e Colaborador |

A engrenagem só aparece nos cartões que a pessoa logada pode configurar. Do Administrador para baixo, ninguém configura os próprios dados de jornada; é quem está acima que faz. Os Sócios configuram também a própria ficha e a dos Administradores. Veja [Os Sócios](/ajuda/equipe-chave-do-titular).

Na mesma janela, para quem configura a pessoa, ficam também o **Aviso ao sair** e o **Pode corrigir o próprio ponto**. Veja [Pode corrigir o próprio ponto](/ajuda/equipe-corrigir-proprio-ponto).

## Para que serve cada dado

- **Capacidade e dias**: a **Ocupação no período** da Visão da Equipe e a barra de carga da Central de Tarefas (capacidade do período = semanal ÷ dias por semana × dias de trabalho no período); a divisão das tarefas de dia todo; o **Aproveitamento**, a **Capacidade utilizada** e o **Saldo da jornada** no desempenho; e o critério "fora dos dias de trabalho" de Horas a conferir. Sem capacidade (0), o Tramo assume 40 h na carga e diz "não configurada" no desempenho; sem dias, segunda a sexta.
- **Valor da hora**: o **Custo do período** no desempenho, o custo por tipo em **Horas por tipo** e os custos da aba **Horas** do projeto, sempre pelo valor que valia no dia de cada registro. É do plano Pro em diante; no Basic, o quadro não aparece. Uma pessoa com o valor em 0 ou em branco mostra, no cartão da Equipe, o aviso discreto **Valor/hora não configurado** (só para quem a configura), e o mesmo aviso aparece no lugar do custo das horas dela, em todas as telas, até alguém gravar o primeiro valor na engrenagem.
- O **Aproveitamento** não usa o valor da hora: é horas em tarefas ÷ horas de ponto, nos mesmos dias completos da Capacidade utilizada.

> [!ATENCAO]
> O valor da hora é um dado sensível. Ele aparece só para quem configura (a gestão) e nos custos que a gestão vê; a própria pessoa o vê só no Custo do período de **Meu Perfil › Meu Desempenho**, e os colegas não o veem.

## Perguntas comuns

**Não aparece a engrenagem no cartão de um Administrador.** O Administrador é configurado pelo Sócio Titular ou por um Sócio. Veja [Os Sócios](/ajuda/equipe-chave-do-titular).

**Mudei a capacidade e a ocupação não mudou.** A Visão da Equipe e a Central recarregam sozinhas; se não, atualize a página.

**Posso deixar os dias de trabalho sem nenhum marcado?** A janela aceita, mas o desempenho mostra **Jornada não configurada** e a carga assume segunda a sexta. Marque os dias certos.
