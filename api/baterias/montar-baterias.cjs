#!/usr/bin/env node
'use strict';
/*
 * Monta, numa pasta de trabalho, as baterias para validar o tramo_v2 contra a pilha de desenvolvimento:
 *   - verify.cjs      a bateria antiga da API (1827), lida de C:\GitdigitallTI\tramo (somente leitura: nada e gravado la),
 *                     com a senha no POST /auth/verify-email (a confirmacao passou a exigir a senha em 31/10/2026)
 *   - correcoes.cjs   as verificacoes das correcoes de 31/10 (H1/S12, S13, P1, S6, S9, S1/S2 e, com --rate, o S14),
 *                     usando os mesmos auxiliares da bateria antiga
 *
 * Uso:
 *   node montar-baterias.cjs <pasta-de-trabalho> [caminho do verify.cjs original]
 *   cd <pasta-de-trabalho>
 *   node verify.cjs                 # API com AUTH_IP_LIMIT=0 (a bateria faz centenas de logins)
 *   node correcoes.cjs              # idem
 *   node correcoes.cjs --rate       # API com o limite padrao (30/min)
 */
const fs = require('fs');
const path = require('path');

const out = process.argv[2];
if (!out) {
  console.error('uso: node montar-baterias.cjs <pasta-de-trabalho> [verify.cjs original]');
  process.exit(1);
}
const srcDir = path.dirname(process.argv[3] || 'C:\\GitdigitallTI\\tramo\\backend\\tramo-api\\tests\\verify.cjs');
const verifyPath = path.join(srcDir, 'verify.cjs');
fs.mkdirSync(out, { recursive: true });

let verify = fs.readFileSync(verifyPath, 'utf8');
verify = verify.replace(/(\/api\/v1\/auth\/verify-email', \{ token: )(.*?) \}\)/g, '$1$2, password: PASS })');
// Desde 02/11/2026 a conta trancada recebe um e-mail de aviso com o link de redefinicao. O token de recuperacao tem
// trava de 1 por minuto, entao o "esqueci a senha" logo depois nao gera outro: a secao 13 usa o link do aviso.
const antes13 = verify;
verify = verify.replace("const rt = await waitMail(trancada, 'Redefinir');", "const rt = await waitMail(trancada, 'bloqueada');");
if (verify === antes13) throw new Error('verify.cjs mudou: nao achei o waitMail da secao 13');
// Desde 02/11/2026 o e-mail de convite de equipe leva o link de aceite (/team-invite?token=), nao mais /register.
const antesConvite = verify;
verify = verify.replace("/\\/register/.test(im.HTML)", "/\\/team-invite\\?token=[0-9a-f]{64}/.test(im.HTML)");
if (verify === antesConvite) throw new Error('verify.cjs mudou: nao achei a checagem do e-mail de convite');
// Desde 16/11/2026 as checagens seguem as regras do v1 de 14/11 (migration 011): as trocas estao em ajustes-v1-14-11.txt.
verify = aplicarAjustes(verify, path.join(__dirname, 'ajustes-v1-14-11.txt'));
// Desde 13/12/2026, tambem as regras do v1 de 13/12 (migration 014: Blocos 37 e 54 a 62).
verify = aplicarAjustes(verify, path.join(__dirname, 'ajustes-v1-13-12.txt'));
fs.writeFileSync(path.join(out, 'verify.cjs'), verify);
fs.copyFileSync(path.join(srcDir, 'seed-plans.sql'), path.join(out, 'seed-plans.sql'));

const lines = verify.split('\n');
const iMain = lines.findIndex((l) => l.startsWith('async function main()'));
const iClean = lines.findIndex((l) => l.startsWith('async function cleanup()'));
if (iMain < 0 || iClean < 0) throw new Error('verify.cjs mudou: nao achei main() e cleanup()');
const part = fs.readFileSync(path.join(__dirname, 'correcoes-31-10.part.cjs'), 'utf8');
const tail = lines.slice(iClean).join('\n').replace('main().then(cleanup', 'runner().then(cleanup');
fs.writeFileSync(path.join(out, 'correcoes.cjs'), lines.slice(0, iMain).join('\n') + '\n' + part + '\n' + tail);
console.log('pronto: ' + path.join(out, 'verify.cjs') + ' e ' + path.join(out, 'correcoes.cjs'));

/* Le os blocos "@@ titulo / trecho antigo / ==> / trecho novo / @@" e troca cada um no texto da bateria. Sem [todas] no
   titulo, o trecho antigo tem que aparecer uma vez so; com [todas], ao menos uma. */
function aplicarAjustes(texto, arquivo) {
  const linhas = fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n').split('\n');
  let n = 0;
  for (let i = 0; i < linhas.length; i++) {
    if (!linhas[i].startsWith('@@ ')) continue;
    const titulo = linhas[i].slice(3).trim();
    const seta = linhas.indexOf('==>', i + 1);
    const fim = linhas.indexOf('@@', seta + 1);
    if (seta < 0 || fim < 0) throw new Error('ajuste mal formado: ' + titulo);
    const antigo = linhas.slice(i + 1, seta).join('\n');
    const novo = linhas.slice(seta + 1, fim).join('\n');
    const vezes = texto.split(antigo).length - 1;
    const todas = titulo.endsWith('[todas]');
    if (vezes === 0 || (!todas && vezes > 1)) {
      throw new Error(`ajuste "${titulo}": o trecho antigo aparece ${vezes} vez(es) no verify.cjs`);
    }
    texto = texto.split(antigo).join(novo);
    n++;
    i = fim;
  }
  console.log(n + ' ajustes aplicados (' + path.basename(arquivo) + ')');
  return texto;
}
