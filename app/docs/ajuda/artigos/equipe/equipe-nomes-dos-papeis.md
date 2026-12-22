---
id: equipe-nomes-dos-papeis
titulo: Renomear os papéis do escritório
resumo: Trocar "Coordenador" por "Arquiteto Sênior", por exemplo, na janela Nomes dos papéis; onde o nome novo aparece e o que não muda.
modulo: equipe
ordem: 2
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [nomes dos papéis, renomear papel, cargo, papel do escritório, sócio-administrador, gerente, coordenador, colaborador, arquiteto, estagiário, administrador]
relacionados: [conceito-papeis, equipe-adicionar, central-distribuir, equipe-transferir-titularidade]
arquivos: [src/components/team/RoleLabelsModal.tsx, src/pages/TeamManagement.tsx, src/utils/roleLabels.ts, src/services/officeRoleLabelsService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Os cinco papéis do Tramo têm nomes padrão: **Sócio Titular**, **Administrador**, **Gerente**, **Coordenador** e **Colaborador**. O escritório pode chamá-los do seu jeito ("Arquiteto Sênior", "Estagiário") sem mudar nada no que cada um pode fazer.

**Sócio** não aparece aqui: é o Administrador que o Titular marca como sócio, e o nome é fixo. Veja [Os Sócios](/ajuda/equipe-chave-do-titular).

## Passo a passo

1. No menu, abra **Equipe**.
2. No alto da página, clique em **Nomes dos papéis**.
3. Na janela, escreva o **Nome (singular)** e o **Plural** de cada papel. Campo vazio = o nome padrão.
4. Clique em **Salvar**.

![A janela Nomes dos papéis, com o nome padrão de cada papel e os campos de singular e plural](print:equipe-nomes-dos-papeis/01-nomes-dos-papeis)
*A coluna Padrão lembra o nome do Tramo; o Sócio Titular não tem plural, porque é um só por escritório.*

- Até 40 caracteres por campo.
- **Voltar aos padrões** só limpa os campos; nada muda até o **Salvar**.
- A mudança vale para o escritório inteiro. Quem já estiver com o Tramo aberto vê os nomes novos ao recarregar a página.

## Onde o nome novo aparece

- No cabeçalho, embaixo do seu nome.
- Na página **Equipe**: os títulos dos grupos e os botões **Adicionar …**.
- Na **Central de Tarefas**, nos grupos das pessoas.
- Nas janelas que falam de papel: **Convidar Membro**, a troca de papel, a equipe do projeto, o desempenho.
- Na **Central de Ajuda**, na caixa **Quem pode** de cada artigo.

## O que não muda

- As **permissões**: renomear não dá nem tira nada. A hierarquia continua a mesma. Veja [Papéis](/ajuda/conceito-papeis).
- Os itens do menu (**Equipe**, **Clientes e Fornecedores**…) e as descrições dos grupos na página Equipe, que são fixas.
- O texto dos artigos da Central de Ajuda, que usa os nomes padrão; só a caixa **Quem pode** usa os seus.

> [!QUEM-PODE]
> Só o Sócio Titular e o Administrador renomeiam os papéis. O botão não aparece para o Gerente.

> [!DICA]
> Use nomes que digam o que a pessoa faz no escritório, não o nível de acesso: "Arquiteto" e "Estagiário" dizem mais do que "Nível 2". O acesso continua o do papel.

## Perguntas comuns

**Renomeei e o menu continua igual.** O menu não muda: só os lugares que mostram o papel das pessoas.

**Posso ter dois nomes para o mesmo papel?** Não: um singular e um plural por papel.

**Dá para criar um papel novo?** Não. São sempre os cinco papéis; o que muda é o nome.
