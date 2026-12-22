---
id: perfil-meu-perfil
titulo: "Seu perfil: foto, telefone, aniversário e senha"
resumo: Trocar a foto (com recorte), o nome, o telefone, a data de nascimento e a senha (com a senha atual) em Meu Perfil.
modulo: dia
ordem: 2
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/profile]
palavras_chave: [meu perfil, foto, avatar, recorte, telefone, aniversário, data de nascimento, trocar senha, nome, conta]
relacionados: [comece-primeiro-acesso, equipe-adicionar, dia-modo-escuro, dia-aniversarios]   # rodada 4/5: equipe-contato
arquivos: [src/pages/Profile.tsx, src/components/ui/ImageCropperModal.tsx]
publico: sim
atualizado_em: 2026-12-13
conferir: [P04, P05]   # P04: campo Senha atual (Item 291) · P05: forma de trocar a senha, com o Ralph (docs/ajuda/PENDENCIAS.md)
aula:
---

**Meu Perfil** é a sua página no Tramo: a foto, o nome, o telefone, a data de nascimento e a senha. O que você muda aqui vale só para você.

## Abrir o perfil

1. Clique na sua foto, no canto direito do cabeçalho.
2. Clique em **Meu Perfil**. No celular, o mesmo menu abre pela foto, no topo.

![A página Meu Perfil, com a seção Sua Foto em destaque](print:perfil-meu-perfil/01-meu-perfil)
*A página tem três partes: a foto, os dados pessoais e a senha.*

## Trocar a foto

1. Em **Sua Foto**, clique no ícone da câmera.
2. Escolha uma imagem do seu aparelho.
3. Na janela **Ajustar Foto de Perfil**, arraste a imagem e use a barra de zoom, abaixo dela, para enquadrar o rosto.
4. Clique em **Salvar Foto**.

![A janela de recorte da foto, com o controle de zoom](print:perfil-meu-perfil/02-recorte-da-foto)
*A foto é recortada em círculo e aparece no cabeçalho, na Equipe e nas tarefas.*

## Dados pessoais

- **Nome Completo**: o nome que aparece em todo o Tramo.
- **E-mail de Acesso**: o e-mail da sua conta.
- **Telefone**: aparece na Equipe e no **Copiar contatos**.
- **Data de nascimento**: o escritório vê só o dia do aniversário, no Dashboard, sem a idade.

Depois de mudar, clique em **Salvar Alterações**, no alto da página.

## Trocar a senha

1. Em **Segurança**, digite a senha que você usa hoje em **Senha atual**.
2. Digite a senha nova (pelo menos 6 caracteres) em **Nova Senha** e repita em **Confirmar Senha**.
3. Clique em **Salvar Alterações**.

O Tramo confere a senha atual antes de gravar. Se ela não conferir, aparece **A senha atual não confere.** e nada é salvo; digite a senha atual de novo.

> [!DICA]
> Esqueceu a senha atual? Saia do Tramo e use **Esqueceu a senha?** na tela de entrar. O artigo [Primeiro acesso](/ajuda/comece-primeiro-acesso) mostra o caminho.

> [!QUEM-PODE]
> O telefone e a data de nascimento também podem ser preenchidos pelo Sócio Titular e pelo Administrador, na página **Equipe**. O Gerente só lê.

## Ver as suas horas

O botão **Meu Desempenho** abre o seu resumo do mês: as horas do dia (ponto), as horas em tarefas, o **Aproveitamento** e o histórico de ponto. É a mesma tela que a gestão vê em **Equipe › Ver Desempenho e Horas**.

## Perguntas comuns

**Posso trocar o modo de cor aqui?** O modo claro, escuro ou igual ao sistema fica no menu da sua foto, em **Modo de cor**, e não em Meu Perfil.

**A foto não mudou no cabeçalho.** Depois de **Salvar Foto** e **Salvar Alterações**, a página recarrega. Se a foto antiga continuar, recarregue o Tramo mais uma vez.
