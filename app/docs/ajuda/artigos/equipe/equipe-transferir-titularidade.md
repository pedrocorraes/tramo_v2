---
id: equipe-transferir-titularidade
titulo: Transferir a titularidade do escritório
resumo: Passar o papel de Sócio Titular para outra pessoa (só existe um por escritório), escolher o seu papel novo e o que muda depois.
modulo: equipe
ordem: 8
papeis: [owner]
plano:
rotas: []
palavras_chave: [para onde vai o titular atual, transferir titularidade, sócio titular, trocar o sócio, dono do escritório, titular, assinatura, propriedade do escritório]
relacionados: [conceito-papeis, equipe-adicionar, equipe-nomes-dos-papeis]   # rodada 5: config-assinatura, faq-mudar-o-socio
arquivos: [src/components/team/TransferOwnershipModal.tsx, src/pages/TeamManagement.tsx, src/services/teamService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Cada escritório tem um só **Sócio Titular**: quem cuida da assinatura e da cobrança e pode transferir a titularidade. Para passar o papel a outra pessoa, não se convida um novo Titular: transfere-se a titularidade, e quem transfere fica com outro papel.

## Passo a passo

1. Em **Equipe**, no cartão **Sócios**, clique em **Transferir titularidade**.
2. Na janela **Transferir a titularidade do escritório**, escolha a pessoa em **Quem passa a ser sócio titular**. Cada pessoa aparece com o papel dela; os Sócios, com **· Sócio**.
3. Em **Para onde vai o Titular atual?**, escolha o que você passa a ser: **Sócio** (o padrão), **Administrador**, Gerente, Coordenador ou Colaborador.
4. Leia o aviso e digite o nome da pessoa no campo de confirmação.
5. Clique em **Transferir**.

![A janela Transferir a titularidade do escritório, com a escolha da pessoa e do papel novo](print:equipe-transferir-titularidade/01-transferir)
*O botão Transferir só liga depois de digitar o nome da pessoa escolhida.*

- Só entram na lista as pessoas do escritório **ativas e com conta** (convite já aceito). Sem ninguém assim, a janela avisa.
- A confirmação ignora maiúsculas e acentos no nome.

## O que acontece depois

- O Tramo avisa **Titularidade transferida. Agora você é Sócio.** (o papel que você escolheu). A pessoa escolhida vira **Sócio Titular** na hora; você passa ao papel escolhido. As duas trocas ficam no histórico de papéis, na seção **Papel** da engrenagem de cada um.
- O seu menu muda na hora, conforme o papel novo. A outra pessoa, se estiver com o Tramo aberto, vê o aviso **Seu papel agora é Sócio Titular.** ao voltar para a tela.
- Daí em diante, só o novo Sócio Titular cuida da assinatura e pode transferir de volta.
- **Na DRE:** se você deixar de ser sócio (escolhendo Administrador, Gerente, Coordenador ou Colaborador), os seus pagamentos voltam à linha da Equipe **a partir de hoje**; os meses anteriores continuam em Remuneração dos sócios. Escolhendo **Sócio**, nada muda na sua linha. Veja [Os Sócios](/ajuda/equipe-chave-do-titular).

> [!ATENCAO]
> Não há como desfazer sozinho: só a pessoa que recebeu a titularidade pode transferi-la de volta. Confira o nome antes de confirmar.

> [!QUEM-PODE]
> Só o Sócio Titular vê o botão **Transferir titularidade**, no cartão Sócios. Não existe "Adicionar Sócio Titular": o **Adicionar sócio** do mesmo cartão convida um Sócio, não um Titular.

## Perguntas comuns

**Posso ter dois Sócios Titulares?** Não. Os outros donos entram como **Sócio**, que faz tudo no escritório, menos a assinatura, a transferência e decidir quem é Sócio.

**Escolhi Coordenador como meu papel novo e perdi a página Equipe.** É o esperado: depois do aviso **Titularidade transferida…**, o Coordenador não acessa a Equipe. Se precisar voltar à gestão, peça ao novo Sócio Titular para mudar o seu papel.

**A pessoa que quero não aparece na lista.** Ela ainda não aceitou o convite ou está arquivada. Espere ela entrar, ou reative-a.
