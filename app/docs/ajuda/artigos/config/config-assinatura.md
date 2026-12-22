---
id: config-assinatura
titulo: Assinatura
resumo: A aba Assinatura, só do Sócio Titular: o plano, a situação da licença, os usuários, o Identificador do escritório e Conhecer os planos.
modulo: config
ordem: 4
papeis: [owner]
plano:
rotas: [/settings?tab=subscription]
palavras_chave: [assinatura, plano atual, situação da licença, licença permanente, identificador do escritório, usuários da assinatura, armazenamento, renovar, cobrança, nota fiscal]
relacionados: [planos-teste-carencia, planos-comparar, planos-limites, conceito-planos, equipe-transferir-titularidade]
arquivos: [src/pages/Settings.tsx, src/services/planService.ts]
publico: depois
atualizado_em: 2026-12-13
conferir: [P18]
aula:
---

A aba **Assinatura** mostra ao Sócio Titular o plano do escritório, a situação da licença e os números que a plataforma de assinatura usa. Ela não cobra nem troca o plano: isso acontece fora do Tramo.

## O que a aba mostra

![A aba Assinatura, com o plano atual, a situação e o Identificador do escritório](print:config-assinatura/01-assinatura)
*O cartão escuro traz o plano, a situação e os usuários; embaixo, o identificador e o botão Conhecer os planos.*

- **PLANO ATUAL**: o nome do plano (Basic, Pro ou Premium).
- **Situação**: **Licença permanente**, **Teste grátis — faltam N dias (até dd/mm/aaaa)**, **Pagamento pendente — funciona normalmente até dd/mm/aaaa** ou **Somente leitura — …**. Veja [Teste grátis, pagamento pendente e somente leitura](/ajuda/planos-teste-carencia).
- **Usuários**: quantos o escritório usa de quantos a licença dá (ativos e convites pendentes; arquivados não contam). Veja [Limites de usuários e de convidados](/ajuda/planos-limites).
- **Armazenamento**: ainda a definir pela plataforma.
- **Identificador do escritório**: o código que a plataforma de assinatura usa para ligar a licença a este escritório. **Copiar** o põe na área de transferência (**Identificador do escritório copiado.**). Informe-o quando pedirem.
- **Conhecer os planos** abre a página com o que entra em cada plano. Veja [Os planos](/ajuda/planos-comparar).

A troca de plano, as cobranças e as notas fiscais ficam na plataforma de assinatura do Tramo. Enquanto ela não está ligada, o aviso amarelo da aba pede para falar com o suporte.

## Chegar à aba

- **Configurações › Assinatura**, ou o atalho **Ver assinatura** no aviso da licença, no alto das telas.
- O endereço direto é **/settings?tab=subscription**. Quem não é o Sócio Titular e abre esse endereço cai em **Dados da Empresa**.

> [!QUEM-PODE]
> Só o **Sócio Titular** vê a aba Assinatura. Os Sócios e os Administradores alteram tudo do escritório, menos a assinatura, a titularidade e a troca do Sócio Titular. Para passar a assinatura a outra pessoa, transfira a titularidade. Veja [Transferir a titularidade do escritório](/ajuda/equipe-transferir-titularidade).

## Perguntas comuns

**A situação diz Licença permanente. O que é?** Uma licença sem vencimento, sem teste nem carência. O escritório usa o plano indicado sem prazo.

**Assinei e o plano não mudou.** A licença chega ao Tramo pela plataforma de assinatura, pelo Identificador do escritório. Copie o identificador desta aba e confira com o suporte.

**Sou Sócio (ou Administrador) e preciso ver a assinatura.** Peça ao Sócio Titular: a aba é só dele. O plano atual aparece para a gestão em **Conhecer os planos**.
