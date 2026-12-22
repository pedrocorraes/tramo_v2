---
id: conceito-planos
titulo: Planos e licença
resumo: O que entra no Basic, no Pro e no Premium, o cadeado, o teste grátis, a carência e o somente leitura; o acesso some, o dado fica.
modulo: conceitos
ordem: 10
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [planos, basic, pro, premium, licença, cadeado, disponível no plano, teste grátis, carência, somente leitura, limite de usuários, convidados, upgrade, downgrade]
relacionados: [planos-comparar, planos-cadeado, planos-teste-carencia, config-assinatura, conceito-papeis]
arquivos: [src/config/plans.ts, src/components/plans/LicenseNotice.tsx, src/components/plans/UpgradeNotice.tsx, src/contexts/PlanContext.tsx]
publico: sim
atualizado_em: 2026-11-11
conferir: [P13]   # P13: botão do cadeado: Conhecer os planos × Assinar (docs/ajuda/PENDENCIAS.md)
aula:
---

O Tramo tem três planos, **Basic**, **Pro** e **Premium**, e cada escritório usa um deles. O plano não muda o que o escritório pode guardar; muda as funções que ficam abertas. O que o plano não inclui aparece com um cadeado.

## O que entra em cada plano

Cada plano inclui o anterior.

- **Basic**: captura de horas (cronômetro, ponto, hora manual e jornada), cronograma do projeto, briefing padrão, Financeiro básico (receitas, despesas, fluxo de caixa, a receber e a pagar), a aba Obra (etapas, andamento e atas) e os arquivos do projeto.
- **Pro**: análise de horas (desempenho, custo, margem e valor/hora), Cronograma Geral, modelos de briefing personalizados, Orçamento e metas, relatórios avançados e DRE, portal do cliente (com arquivos e recibos), diário e roteiros de obra, Escritório (setores) e fornecedores.
- **Premium**: proposta rápida e funil de vendas, pré-dimensionamento, Métricas, portal do construtor, obra compartilhada no portal, e o tema e a logo do escritório.

**Limites**: usuários da equipe, Basic 2, Pro 5 e Premium 10 (com pacotes extras no Pro e no Premium); convidados do portal por projeto, Basic nenhum, Pro 2 clientes, Premium 2 clientes e 1 construtor. No limite, o Tramo só bloqueia convidar gente nova e reativar pessoas; ninguém é desligado.

## O cadeado

Uma função fora do plano continua visível para a gestão, com o aviso "Disponível no plano Pro" (ou Premium) e o botão **Conhecer os planos**. Coordenador e Colaborador não veem o cadeado: para eles a função não aparece.

## Licença, teste e carência

- O plano do escritório vem de uma **licença**, enviada pela plataforma que vende o Tramo; o Tramo guarda uma cópia e não guarda dados de cobrança.
- Um escritório novo começa num **teste grátis** de 30 dias, no Premium, com 10 usuários. O aviso no alto da tela diz quantos dias faltam.
- Se um pagamento falha, há **7 dias de carência** com o aviso "Pagamento pendente".
- Depois, o escritório entra em **somente leitura**: vê tudo e nada é apagado, mas não cria nem edita, até a assinatura ser regularizada. Ficam livres ler, as notificações, as preferências pessoais, **parar** um cronômetro ligado e **encerrar o dia**; iniciar o dia e ligar o cronômetro ficam bloqueados.
- A aba **Assinatura**, em Configurações, mostra o plano, a situação e o uso de usuários. Só o Sócio Titular a vê.

## Mudar de plano

**O acesso some, o dado fica.** Ao baixar de plano, as telas e funções que saíram ficam com o cadeado; os projetos, as horas, as propostas e os lançamentos continuam guardados e voltam no upgrade. Recorrências já cadastradas no Financeiro continuam gerando.

> [!DICA]
> Em dúvida se vale subir de plano? Veja a lista de funções em **Conhecer os planos**, no cadeado ou no menu, e compare com o que a equipe pediu.

## Perguntas comuns

**Vejo um cadeado numa tela que usava.** O plano do escritório mudou. O que estava lá continua guardado; fale com o Sócio Titular sobre a assinatura.

**Chegamos ao limite de usuários.** O Tramo bloqueia só o convite e a reativação. Arquivar uma pessoa libera a vaga.

**Como contrato ou mudo o plano?** Pela plataforma que vende o Tramo, com o Sócio Titular. Esta Central não trata de preços.
