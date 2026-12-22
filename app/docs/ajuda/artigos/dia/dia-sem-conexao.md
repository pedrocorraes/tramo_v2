---
id: dia-sem-conexao
titulo: O aviso "Sem conexão com o servidor"
resumo: Por que o aviso aparece, Tentar de novo (e sozinho a cada 15 s), Sair e entrar com outra conta, e por que você continua conectado.
modulo: dia
ordem: 11
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [sem conexão, sem internet, servidor fora, caiu a internet, tentar de novo, não carrega, erro de conexão, offline, continua conectado, não foi possível carregar]
relacionados: [dia-rascunhos, celular-usar-e-instalar, dia-iniciar-encerrar]   # rodada 5: faq-funciona-sem-internet
arquivos: [src/components/ui/ConnectionLostScreen.tsx, src/contexts/AuthContext.tsx, src/services/readFailure.ts, src/components/ui/LoadErrorBanner.tsx]
publico: sim
atualizado_em: 2026-10-28
aula:
---

Quando o Tramo abre e não consegue falar com o servidor (a internet caiu, o Wi-Fi não conectou, o servidor está fora do ar), ele mostra o aviso **Sem conexão com o servidor** em vez da tela de entrar. Você não foi desconectado: a sua sessão continua guardada no aparelho.

## O que fazer

![O aviso Sem conexão com o servidor, com o botão Tentar de novo](print:dia-sem-conexao/01-sem-conexao)
*O aviso ocupa a tela até a conexão voltar.*

- **Tentar de novo** tenta abrir o Tramo na hora.
- Sem clicar em nada, o Tramo tenta sozinho: quando a internet volta, quando você volta para a aba e a cada 15 segundos. Assim que conseguir, ele abre **na mesma página** em que você estava.
- **Sair e entrar com outra conta** apaga a sessão deste aparelho e leva à tela de entrar. Use só se quiser mesmo trocar de conta: sem conexão, entrar também não vai funcionar.

## Quando o aviso não aparece

- Se o servidor respondeu, mas **recusou a sua sessão** (ela venceu ou foi invalidada), o Tramo vai para a tela de entrar. Aí é só entrar de novo.
- Se a conexão cai **com o Tramo já aberto**, não aparece esta tela. As leituras que falham não apagam o que está na tela: o cabeçalho, as listas e os quadros mantêm o último estado e tentam de novo em 5, 15 e 30 segundos, e quando a internet volta. Onde uma tela precisa dos dados para gravar, aparece "Não foi possível carregar…" com **Tentar de novo**, e o botão de salvar fica desligado até a leitura dar certo.
- Ao salvar um texto sem conexão, o Tramo avisa "Sem conexão com o servidor. O texto foi mantido — tente salvar de novo". Veja [Texto que não foi salvo](/ajuda/dia-rascunhos).
- Pausar ou encerrar o dia sem conexão não muda nada: "Nada foi alterado — tente de novo".

> [!ATENCAO]
> O Tramo não funciona sem internet, nem instalado como app no celular. O que ele faz é não perder o seu lugar nem o que você estava escrevendo enquanto a conexão não volta.

> [!CELULAR]
> No celular, o aviso é o mesmo. Quando a rede volta (por exemplo, ao sair do modo avião), o Tramo abre sozinho na página em que estava.

## Perguntas comuns

**O aviso aparece, mas outros sites abrem.** Então o problema está no servidor do Tramo, não na sua internet. Deixe a tela aberta: ela tenta de novo a cada 15 segundos e abre sozinha quando o servidor voltar.

**Perdi o cronômetro quando a internet caiu?** Não. O cronômetro é registrado no servidor desde o play; o que você vê no cabeçalho é só a contagem. Quando a conexão volta, ele reaparece do jeito que estava.

**A tela de entrar apareceu em vez do aviso.** O servidor respondeu e recusou a sessão. Entre de novo com o seu e-mail e a sua senha.
