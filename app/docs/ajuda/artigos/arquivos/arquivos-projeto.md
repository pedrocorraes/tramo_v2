---
id: arquivos-projeto
titulo: Arquivos do projeto
resumo: A aba Arquivos: pastas, Anexar, abrir e baixar, os tipos aceitos e o limite de 25 MB; quem acrescenta e quem apaga (arquivo e pasta).
modulo: arquivos
ordem: 1
papeis: [owner, admin, manager, team, member, guest]
plano:
rotas: [/projects/:id?tab=arquivos]
palavras_chave: [arquivos, arquivos do projeto, anexar, enviar arquivo, pasta, nova pasta, excluir pasta, baixar, pdf, imagem, 25 mb, pages numbers keynote, dwg]
relacionados: [projetos-pagina, conceito-equipe-do-projeto, projetos-referencias-eletros, portal-o-que-o-convidado-ve, arquivos-tipos-aceitos]
arquivos: [src/components/projects/files/ProjectFilesTab.tsx, src/utils/projectFileTypes.ts, src/utils/projectAccess.ts, src/services/projectFilesService.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

A aba **Arquivos** guarda os arquivos do projeto em pastas: renders, pranchas em PDF, fotos do levantamento, documentos. Todo mundo do escritório que abre o projeto vê e baixa; quem acrescenta um arquivo é quem o apaga, além da gestão.

## Pastas

1. Abra o projeto, na aba **Arquivos**.
2. Clique em **Nova Pasta**. Num projeto sem pastas, o botão é **Criar Primeira Pasta**.
3. Na janela **Nova pasta**, digite o nome (por exemplo, "Levantamento") e clique em **Criar pasta**. Enter também cria; Esc cancela.

![A aba Arquivos de um projeto, com as pastas e os arquivos de cada uma](print:arquivos-projeto/01-aba-arquivos)
*Cada pasta mostra os arquivos dela, com o tipo, o nome e o tamanho; o último quadrado é **Adicionar**.*

- Todo arquivo fica dentro de uma pasta; não há envio solto.
- As pastas ficam na ordem em que foram criadas. Não dá para renomear nem mover pastas e arquivos; para reorganizar, baixe e envie de novo.

## Enviar arquivos

1. No cartão da pasta, clique em **Anexar** (ou no quadrado **Adicionar**, ou em **Clique para anexar arquivos** numa pasta vazia).
2. Escolha um ou mais arquivos. O Tramo mostra **Enviando arquivos...** e, ao terminar, os arquivos aparecem na pasta.

- **Aceitos**: imagens, PDF, Word, Excel e PowerPoint, até **25 MB** cada.
- Um arquivo fora disso não é enviado: o Tramo lista o que ficou de fora e o motivo (**passa do limite de 25 MB (31,2 MB)**, **tipo de arquivo não aceito.**) e repete a lista dos aceitos. Os outros arquivos da leva entram normalmente.
- **Pages, Numbers e Keynote** são recusados na hora, com o motivo: **arquivos do Pages, Numbers e Keynote não são aceitos — exporte em PDF (ou Word, Excel, PowerPoint) e envie de novo.**
- Arquivos pesados de projeto (DWG, SKP, RVT, ZIP) não entram pela aba.

## Abrir, baixar e excluir

- Uma **imagem** abre numa galeria, com as outras imagens da pasta; as setas passam de uma para outra.
- Um **PDF** abre numa nova aba do navegador.
- Os outros tipos abrem uma janela com **Tipo**, **Tamanho** e **Enviado em** e o botão **Baixar**: eles não abrem dentro do Tramo.
- A lixeira (**Excluir arquivo**) aparece ao passar o mouse sobre o arquivo (numa tela de toque, fica sempre visível). A janela vermelha **Excluir arquivo** pergunta **Excluir permanentemente "nome"?** e avisa que não há como desfazer; **Excluir** apaga.

![A janela Nova pasta, com o campo do nome em foco](print:arquivos-projeto/03-nova-pasta)
*A janela é do Tramo: Enter cria a pasta, Esc cancela.*

## Excluir uma pasta

A lixeira **Excluir pasta**, no cartão da pasta, apaga a pasta **com tudo o que há dentro**:

- pasta vazia: **Excluir a pasta "nome"? Ela está vazia.**, com o botão vermelho **Excluir**;
- pasta com arquivos: a janela vermelha **Excluir pasta com N arquivos** diz quantos são e **de quem** ("Arquivos de: Fulano (3), Sicrano (1)") e avisa que eles saem do sistema e do armazenamento. Digite **excluir** e confirme.

Se algum arquivo não sair, a pasta fica e a mensagem diz quantos.

## Quem pode

- **Ver e baixar**: todo papel do escritório que abre o projeto.
- **Criar pasta e enviar**: todo mundo, dentro ou fora da equipe do projeto. Fora da equipe, o Coordenador e o Colaborador chegam ao projeto pelo botão **Projeto** da janela de uma tarefa deles.
- **Excluir um arquivo**: quem o enviou, e a gestão (qualquer arquivo).
- **Excluir uma pasta**: a gestão, qualquer pasta. O Coordenador e o Colaborador, só a pasta que **eles criaram** e em que **todos os arquivos foram colocados por eles**; com arquivo de outra pessoa dentro, a janela explica quem colocou o quê e não deixa.
- **O cliente e o construtor**, pelo portal, veem e baixam todas as pastas e arquivos do projeto; não enviam nem apagam. A aba Arquivos no portal é do plano Pro em diante.

> [!ATENCAO]
> Não há pasta privada: tudo o que está na aba aparece para o cliente e o construtor no portal. Guarde ali só o que pode ser compartilhado.

> [!CELULAR]
> No celular, a aba fica só com o ícone de pasta e os arquivos aparecem em duas colunas. Tocar no arquivo abre; a lixeira de cada arquivo fica sempre visível na tela de toque.

![A aba Arquivos no celular](print:arquivos-projeto/02-celular)
*No celular, duas colunas por pasta.*

## Perguntas comuns

**Enviei o arquivo errado.** Clique na lixeira dele. Se foi outra pessoa que enviou, peça a ela ou a alguém da gestão.

**Preciso apagar uma pasta inteira.** Clique na lixeira **Excluir pasta** do cartão dela: a janela diz quantos arquivos saem e de quem, e pede a palavra "excluir". Quem não é da gestão só apaga a pasta que criou, se todos os arquivos forem dele.

**O DWG não entra.** A aba aceita imagens, PDF e documentos de escritório, até 25 MB. Para o DWG, exporte um PDF da prancha; o arquivo de trabalho fica na pasta do escritório.
