---
id: config-logo
titulo: "A logo do escritório: ajustar e enviar"
resumo: Alterar a logo em Configurações: a janela de ajuste no formato do topo, o zoom, a prévia no claro e no escuro e Usar recorte.
modulo: config
ordem: 2
papeis: [owner, admin]
plano: white_label
rotas: []
palavras_chave: [logo, logotipo, trocar a logo, enviar logo, recorte da logo, logo do escritório, logo no topo, logo no portal, logo na impressão, svg, png, usar sem cortar]
relacionados: [config-dados, config-tema, briefings-ler-imprimir, faq-logo-sumiu-no-escuro]
arquivos: [src/pages/Settings.tsx, src/components/ui/LogoCropperModal.tsx, src/components/ui/ImageCropperModal.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A logo do escritório aparece no topo do Tramo, no portal do cliente e nas folhas do briefing impresso. Antes de enviar, o Tramo abre a imagem numa janela de ajuste no formato do topo, com a prévia no modo claro e no escuro.

## Passo a passo

1. Abra **Configurações › Dados da Empresa**. Em **Logo do Escritório**, passe o mouse sobre a logo e clique em **Alterar**.
2. Escolha o arquivo: PNG, JPEG, WEBP ou SVG, de até 2 MB.
3. Na janela de ajuste, arraste a imagem para enquadrar e use o zoom. Abaixo de 100% a logo afasta e a sobra fica transparente, para caber uma logo larga ou alta.
4. Confira **Como fica no topo do Tramo**, nas duas faixas, **Claro** e **Escuro**.
5. Clique em **Usar recorte**. Para enviar o arquivo como veio, **Usar sem cortar**.
6. De volta à aba, o aviso **Logo alterada — ainda não salva. Clique em "Salvar Dados".** lembra o último passo: clique em **Salvar Dados (logo alterada)**. A logo antiga é apagada do armazenamento junto; se você trocar de novo antes de salvar, ou sair da página, a enviada e não salva também é apagada.

![A janela de ajuste da logo, com a prévia no claro e no escuro](print:config-logo/01-ajuste-da-logo)
*O recorte tem o formato do topo. As faixas mostram como a logo fica no modo claro e no escuro.*

- O recorte sai como PNG com fundo transparente, nítido na tela e na impressão.
- **SVG** não se recorta: fica nítido em qualquer tamanho e é usado como veio (**Usar sem cortar** é a única opção). Para enquadrar, exporte um PNG.
- **Usar sem cortar** vale para PNG, JPEG, SVG ou WEBP de até 2 MB; um arquivo maior ou de outro tipo vai como recorte.

## Onde a logo aparece

- No **topo** do sistema, no lugar da marca do Tramo, para toda a equipe.
- No **portal** do cliente e do construtor, com o nome do escritório.
- Nas **folhas do briefing** impresso.

Tudo isso é do plano **Premium**. Fora dele, a logo mostra o cadeado e o Tramo usa a marca padrão; o arquivo enviado antes fica guardado e volta com o plano.

> [!ATENCAO]
> No modo escuro o topo fica escuro: uma logo escura com fundo transparente pode sumir. Confira a faixa **Escuro** antes de enviar; se precisar, use uma versão clara da logo ou um fundo.

> [!QUEM-PODE]
> Sócio Titular e Administrador. A logo vale para todo o escritório.

## Perguntas comuns

**Enviei a logo e ela não apareceu.** Clique em **Salvar Dados**: a logo só é gravada nesse botão. Sair da aba antes perde a logo nova.

**A logo ficou pequena no topo.** Abra **Alterar** de novo e aumente o zoom até a logo ocupar o retângulo; a sobra transparente fica fora.

**Quero tirar a logo.** Hoje não há um botão de remover: envie outra logo por cima (a antiga não fica guardada). A marca do Tramo volta sozinha fora do plano Premium.
