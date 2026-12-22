---
id: arquivos-tipos-aceitos
titulo: Os tipos de arquivo aceitos
resumo: Os arquivos que o Tramo aceita em cada lugar, os recusados (macro, formato antigo, renomeado, grande) e o que fazer.
modulo: arquivos
ordem: 3
papeis: [owner, admin, manager, team, member]
plano: 
rotas: [/projects/:id]
palavras_chave: [tipos de arquivo, arquivo não aceito, formato, pdf, excel, xlsx, word, docx, powerpoint, pptx, macro, xlsm, xls, doc, tamanho do arquivo, limite, upload]
relacionados: [arquivos-projeto, financeiro-anexos, projetos-cotacoes]
arquivos: [src/utils/fileAcceptance.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

O Tramo confere cada arquivo antes de enviar, pelo conteúdo (não só pelo nome). O que pode entrar depende do lugar:

| Onde | Aceita |
|---|---|
| Arquivos do projeto e da obra (documentos) | PDF, imagens (PNG, JPG, GIF, WebP), Excel (.xlsx), Word (.docx) e PowerPoint (.pptx) |
| Cotações (o arquivo do fornecedor) | PDF, imagens, Excel (.xlsx) e Word (.docx) |
| Eletros e mobiliário, referências e o diário de obra | só imagens (PNG, JPG, GIF, WebP) |
| Anexos do Financeiro | PDF, PNG e JPG |
| Logo do escritório | PNG, JPG, WebP e SVG |

## Os recusados e o que fazer

- **Arquivos com macro** (.xlsm, .docm, .pptm): "Arquivos com macro (.xlsm, .docm, .pptm) não são aceitos. Salve sem macro (.xlsx, .docx ou .pptx) e envie de novo."
- **O formato antigo do Office** (.xls, .doc, .ppt): "O formato antigo do Office (.xls, .doc, .ppt) não é aceito. Salve como .xlsx, .docx ou .pptx e envie de novo."
- **Um arquivo que não é o que o nome diz** (por exemplo, um arquivo renomeado para .pdf): "O conteúdo deste arquivo não é … Confira o arquivo e envie de novo."
- **Outros tipos** (do Pages, Numbers, Keynote, compactados…): "Este tipo de arquivo não é aceito." com a lista do que o lugar aceita.
- **Grande demais**: "Passa do limite de …", com o tamanho do arquivo.

Quando vários arquivos são escolhidos de uma vez, a janela **Arquivo não aceito** mostra uma linha por arquivo recusado; os aceitos entram normalmente.

> [!DICA]
> Do Pages, Numbers ou Keynote, exporte em PDF (ou em Word, Excel, PowerPoint) antes de enviar.
