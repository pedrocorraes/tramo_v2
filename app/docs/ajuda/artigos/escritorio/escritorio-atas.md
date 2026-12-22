---
id: escritorio-atas
titulo: Atas de reunião dos setores
resumo: Em cada setor da página Escritório, o card de atas de reunião: criar, ler, editar e excluir; quem vê; o que acontece ao excluir o setor.
modulo: escritorio
ordem: 4
papeis: [owner, admin, manager]
plano: office_sectors
rotas: [/escritorio]
palavras_chave: [ata, atas, ata de reunião, reunião do setor, reunião comercial, reunião de marketing, nova ata, escritório, setor]
relacionados: [escritorio-setores, escritorio-editar-excluir, projetos-atas]
arquivos: [src/components/office/SectorMeetingMinutes.tsx, src/components/meetings/MeetingMinutesCard.tsx, src/pages/Escritorio.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Cada setor da página **Escritório** tem as próprias **Atas de Reunião**: a reunião semanal do comercial, a pauta do marketing. É o mesmo card das atas do projeto, logo abaixo do quadro do setor, na largura toda.

![O card Atas de Reunião de um setor](print:escritorio-atas/01-atas-do-setor)
*As atas do setor, da mais nova para a mais antiga; Nova Ata abre o editor.*

## Passo a passo

1. Em **Escritório**, abra o setor. Na linha das abas, o atalho **Atas de Reunião** (com o número de atas) leva ao card.
2. Clique em **Nova Ata**, escreva o **Título da reunião**, confira a **Data** e o **Conteúdo** (o editor de texto, com negrito, listas e títulos).
3. Clique em **Salvar** (ou **Salvar sem fechar**, para continuar escrevendo).

Para ler, clique na ata; **Editar** e **Excluir** ficam na própria ata (excluir pergunta antes). O texto longo tem rascunho no aparelho: se a janela fechar sem salvar, o Tramo oferece **Recuperamos…** ao reabrir.

## Quem vê

Só a gestão (Sócio Titular, Administrador e Gerente) lê e escreve as atas dos setores — a mesma regra da página Escritório. O Coordenador, o Colaborador e o portal do cliente não veem.

## Ao excluir o setor

Excluir um setor leva as atas dele junto. A janela de exclusão avisa quantas: **As 3 atas de reunião do setor saem junto.** Veja [Editar e excluir setores](/ajuda/escritorio-editar-excluir).
