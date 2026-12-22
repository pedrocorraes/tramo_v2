---
id: clientes-copiar-contatos
titulo: Copiar contatos
resumo: Copiar os e-mails, os telefones ou os dois da lista que está na tela, para colar no celular, no e-mail ou numa planilha.
modulo: clientes
ordem: 5
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [copiar contatos, copiar e-mails, copiar telefones, lista de e-mails, exportar contatos, whatsapp, mala direta]
relacionados: [clientes-abas, fornecedores, clientes-cadastrar]   # rodada 4: equipe-contato
arquivos: [src/components/ui/CopyContactsButton.tsx, src/utils/copyContacts.ts, src/components/ui/CopyValueButton.tsx, src/components/clients/ClientsList.tsx]
publico: sim
atualizado_em: 2026-10-28
aula:
---

Precisa mandar um e-mail para todos os clientes ativos, ou salvar os telefones no celular? O botão **Copiar contatos** copia a lista da tela, pronta para colar.

## Passo a passo

1. Em **Clientes**, abra a aba que quer (**Clientes Ativos**, **Leads / Prospectos** ou **Antigos**) e, se for o caso, filtre com a busca. O botão copia **a lista como está na tela**.
2. Clique em **Copiar contatos**, ao lado da busca.
3. Escolha **Só e-mails**, **Só telefones** ou **E-mails e telefones**.

![O menu Copiar contatos aberto, com as três opções](print:clientes-copiar-contatos/01-copiar-contatos)
*O rodapé do menu diz quantos contatos estão na lista.*

4. Cole onde quiser. O Tramo confirma com um aviso, por exemplo **12 e-mails copiados; 2 sem e-mail.**

## O que é copiado

- **Só e-mails**: os e-mails separados por ponto e vírgula, prontos para o campo de destinatários.
- **Só telefones**: um telefone por linha, no formato (DD) 99999-9999.
- **E-mails e telefones**: uma linha por cliente, no formato **Nome — e-mail — telefone**. Quem não tem nenhum dos dois fica de fora.
- Quem não tem o dado pedido fica de fora, e o aviso diz quantos.

Ao lado de cada e-mail e telefone da lista há também um ícone de copiar (**Copiar e-mail**, **Copiar telefone**), para um contato só.

> [!DICA]
> O mesmo botão existe na lista de **Fornecedores**: ali o nome sai como "Fornecedor (contato)". E na página **Equipe**, para os contatos da equipe.

> [!CELULAR]
> No celular, o botão mostra só o ícone, na mesma linha da busca.

## Perguntas comuns

**Copiou menos contatos do que eu esperava.** O botão copia só a aba aberta e respeita a busca. Limpe a busca ou troque de aba e copie de novo.

**Apareceu "Ninguém na lista tem e-mail."** Nenhum cliente da lista tem e-mail cadastrado. Complete os cadastros e tente de novo.

**Dá para copiar todos os clientes de uma vez?** Copie aba por aba: Ativos, depois Leads, depois Antigos.
