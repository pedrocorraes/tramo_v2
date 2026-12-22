---
id: config-dados
titulo: Dados do escritório
resumo: Nome Fantasia, CNPJ e Endereço em Configurações, e onde a logo e a cor do escritório entram.
modulo: config
ordem: 1
papeis: [owner, admin]
plano:
rotas: [/settings]
palavras_chave: [configurações, dados da empresa, nome fantasia, cnpj, endereço, logo, cor do escritório, identidade, escritório]
relacionados: [config-logo, config-tema, config-assinatura, equipe-adicionar, comece-o-tramo]
arquivos: [src/pages/Settings.tsx, src/services/avatarService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Em **Configurações** ficam os dados do escritório: o nome, o CNPJ, o endereço e, para quem tem o plano Premium, a logo e a cor. Vale a pena preencher antes de convidar a equipe: o nome do escritório aparece para todos.

## Antes de começar

Só o **Sócio Titular** e o **Administrador** abrem Configurações. A aba **Assinatura** é só do Sócio Titular: o Administrador que abrir o endereço dela cai em **Dados da Empresa**.

## Passo a passo

1. No menu, abra **Configurações**. No celular, toque em **Mais › Configurações**.
2. Na aba **Dados da Empresa**, preencha **Nome Fantasia**, **CNPJ** e **Endereço**.
3. Clique em **Salvar Dados**.

![A aba Dados da Empresa, com os campos e o botão Salvar Dados](print:config-dados/01-dados-da-empresa)
*Os dados só são gravados ao clicar em **Salvar Dados**.*

## Onde os dados aparecem

- O **Nome Fantasia** aparece no rodapé da impressão do briefing e no portal do cliente.
- O **CNPJ** e o **Endereço** ficam guardados para os documentos do escritório.

## A logo e a cor

- Em **Logo do Escritório**, passe o mouse sobre a logo e clique em **Alterar**: a imagem escolhida abre para ajustar o recorte antes de enviar; a logo nova só é gravada no **Salvar Dados**, e a antiga sai do armazenamento nessa hora (a logo enviada e não salva também sai, ao trocar de novo ou ao sair da página).
- Em **Aparência e Tema**, o escritório escolhe a cor que colore o sistema, o portal e a impressão.
- As duas coisas são do plano **Premium**. Fora dele, a aba e a logo ficam com cadeado, e o Tramo usa a marca e a cor padrão.

> [!DICA]
> Antes de enviar a logo, veja como ela fica no modo claro e no escuro na própria janela de ajuste. Uma logo com fundo transparente costuma funcionar nos dois.

> [!ATENCAO]
> **Salvar Dados** grava tudo o que está na aba, inclusive a logo pendente. Se você fechar a página sem salvar, a logo nova se perde.

## Perguntas comuns

**O Gerente pode mudar os dados do escritório?** Não. Só o Sócio Titular e o Administrador.

**Mudei o nome e o cabeçalho continua igual.** O cabeçalho mostra a logo do escritório quando ela existe e, sem logo, a marca do Tramo. O nome aparece nos documentos e no portal, não no cabeçalho.

**Onde vejo o plano do escritório?** Na aba **Assinatura** (só o Sócio Titular), ou em **Conhecer os planos**, pelo cadeado de qualquer função fora do plano.
