---
id: planos-limites
titulo: Limites de usuários e de convidados
resumo: O contador Usuários N de M em Equipe, a mensagem no limite, quem conta, e os convidados do portal por projeto em cada plano.
modulo: planos
ordem: 4
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [limite de usuários, usuários do plano, limite atingido, quantas pessoas, convidados por projeto, limite de convidados, arquivar para liberar vaga, pacote de usuários]
relacionados: [equipe-adicionar, portal-convidar, equipe-arquivar, planos-comparar, config-assinatura]
arquivos: [src/pages/TeamManagement.tsx, src/components/projects/ProjectGuestsModal.tsx, src/config/plans.ts, src/contexts/PlanContext.tsx]
publico: sim
atualizado_em: 2026-12-30
aula:
---

Cada plano tem um número de usuários da equipe e um número de convidados do portal por projeto. No limite, o Tramo só bloqueia **convidar gente nova** e **reativar** quem está arquivado: ninguém é desligado, e nada é apagado.

## Usuários da equipe

![O contador Usuários N de M no alto da página Equipe](print:planos-limites/01-usuarios)
*O contador fica ao lado de Nomes dos papéis. No limite, o número fica vermelho.*

- Em **Equipe**, o contador **Usuários: N de M** mostra quantas vagas o escritório usa. Contam as pessoas **ativas** e os **convites pendentes**; os arquivados não contam. Sem limite na licença, o contador diz **(sem limite)**.
- O Sócio Titular vê o mesmo número, junto com o armazenamento e os convidados do portal, em **Configurações › Consumo do plano**.
- O número **M** vem da licença do escritório: Basic 2, Pro 5 e Premium 10, mais os pacotes contratados. A aba **Assinatura** mostra o mesmo número.
- No limite, **Adicionar …** e **Reativar** abrem a janela **Limite de usuários**: **Limite de usuários do plano atingido (N de M). Para convidar mais pessoas, arquive alguém da equipe ou mude de plano.**
- O limite vale sempre: um convite ou uma reativação acima dele é recusado.

Para liberar uma vaga, arquive uma pessoa que saiu. Veja [Arquivar e reativar uma pessoa](/ajuda/equipe-arquivar).

## Convidados do portal

Por projeto: **Basic** nenhum (sem portal); **Pro** 2 clientes; **Premium** 2 clientes e 1 construtor. Contam os convites pendentes e os ativos; os revogados não contam.

Na janela **Convidar › Novo Convite**, o tipo que chegou ao limite fica desligado e o Tramo avisa: **Limite de 2 convidados do tipo Cliente atingido.** (ou **de 1 convidado do tipo Construtor**). Para convidar outra pessoa, revogue um acesso. Veja [Convidar o cliente ou o construtor](/ajuda/portal-convidar).

## Projetos e clientes

Sem limite em nenhum plano.

> [!DICA]
> O teste grátis vale como Premium com 10 usuários. Ao assinar outro plano, quem passa do limite continua na equipe: só não dá para convidar nem reativar até liberar vaga.

## Perguntas comuns

**Arquivei uma pessoa e o contador não baixou.** Confira se não há um convite pendente contando: ele vale uma vaga até ser aceito ou excluído.

**Preciso de mais usuários.** Os pacotes de usuários a mais (Pro e Premium) são contratados na plataforma de assinatura, com o Sócio Titular. O número novo chega pela licença.

**O convidado revogado ainda conta?** Não. Revogar libera a vaga na hora; reativar ocupa de novo.
