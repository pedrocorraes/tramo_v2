---
id: faq-funciona-sem-internet
titulo: O Tramo funciona sem internet?
resumo: Não; o app instalado também precisa de conexão. Sem rede, o que você digita fica como rascunho e o aviso Sem conexão tenta de novo sozinho.
modulo: faq
ordem: 11
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [sem internet, offline, sem conexão, funciona sem rede, app instalado, rascunho, conexão caiu]
relacionados: [dia-sem-conexao, dia-rascunhos, celular-usar-e-instalar]
arquivos: [src/components/ui/ConnectionLostScreen.tsx, src/hooks/useDraft.ts, src/contexts/AuthContext.tsx]
publico: sim
atualizado_em: 2026-11-02
aula:
---

Não. O Tramo guarda tudo no servidor, e o app instalado na tela do celular é o mesmo site: também precisa de internet.

O que existe para a conexão que cai: o texto longo que você estava escrevendo (ata, descrição de tarefa, nota de obra, cadastro) fica como **rascunho** no aparelho e é oferecido de volta ao reabrir; e, se o servidor parar de responder, a tela **Sem conexão com o servidor** tenta de novo sozinha, sem pedir login. Veja [O aviso "Sem conexão com o servidor"](/ajuda/dia-sem-conexao) e [Texto que não foi salvo](/ajuda/dia-rascunhos).
