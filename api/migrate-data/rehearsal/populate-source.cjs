#!/usr/bin/env node
'use strict';
/*
 * Popula a pilha de SIMULACAO (tramo-sim) com dados de teste em quase todas as tabelas, rodando a bateria antiga da API
 * (tramo\backend\tramo-api\tests\verify.cjs) SEM a limpeza final. A bateria original nao e alterada: o script copia a pasta
 * para uma pasta temporaria, tira so a chamada de cleanup() e executa a copia apontando para os containers tramo-sim-*.
 *
 *   node populate-source.cjs <pasta tests da bateria antiga>
 *   ex.: node populate-source.cjs C:\GitdigitallTI\tramo\backend\tramo-api\tests
 *
 * A bateria cria usuarios, escritorios, projetos, tarefas, financeiro, arquivos e convidados; com a limpeza desligada eles
 * ficam no banco e no volume de arquivos da simulacao, e viram a ORIGEM do ensaio de migracao.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const suiteDir = process.argv[2];
if (!suiteDir || !fs.existsSync(path.join(suiteDir, 'verify.cjs'))) {
  console.error('uso: node populate-source.cjs <pasta tests com verify.cjs e seed-plans.sql>');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tramo-suite-'));
for (const f of fs.readdirSync(suiteDir)) fs.copyFileSync(path.join(suiteDir, f), path.join(tmp, f));

const file = path.join(tmp, 'verify.cjs');
let text = fs.readFileSync(file, 'utf8');
const marker = 'main().then(cleanup, async (e) => { await cleanup(); throw e; })';
if (text.split(marker).length !== 2) {
  console.error('nao achei a chamada de cleanup() na bateria (o arquivo mudou?)');
  process.exit(2);
}
text = text.replace(marker, 'main()');

// CORPUS_FILE=<arquivo.jsonl>: grava cada requisicao da bateria (metodo, caminho, corpo, status e o "sub" do token), para reexecutar
// depois como outro usuario/escritorio (varredura de seguranca). Os corpos sao os VALIDOS que a propria bateria usa.
if (process.env.CORPUS_FILE) {
  const ret = 'return { status: res.status, json, text, headers: res.headers };';
  if (text.split(ret).length !== 2) { console.error('nao achei o retorno de call() na bateria'); process.exit(2); }
  const rec = `try { let sub = null; if (token) { try { sub = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub; } catch (e) { /* token sem payload legivel */ } } ` +
    `require('fs').appendFileSync(${JSON.stringify(process.env.CORPUS_FILE)}, JSON.stringify({ m: method, p: path, b: body === undefined ? null : body, s: res.status, sub }) + '\\n'); } catch (e) { /* gravar nao pode derrubar a bateria */ } `;
  text = text.replace(ret, rec + ret);
}
fs.writeFileSync(file, text);

const env = {
  ...process.env,
  API_URL: 'http://127.0.0.1:9101',
  MAILPIT_URL: 'http://127.0.0.1:8036',
  PG_CONTAINER: 'tramo-sim-postgres',
  API_CONTAINER: 'tramo-sim-api',
};
console.log('bateria sem limpeza em ' + tmp + ' -> pilha tramo-sim');
const r = spawnSync('node', [file], { stdio: 'inherit', env });
console.log('bateria terminou com codigo ' + r.status + ' (esperado 0; falhas pontuais nao impedem o ensaio, mas anote)');
process.exit(r.status === null ? 1 : r.status);
