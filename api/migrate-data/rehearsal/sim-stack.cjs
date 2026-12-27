#!/usr/bin/env node
'use strict';
/*
 * Pilha de SIMULACAO para ensaiar a migracao de dados sem tocar na pilha de desenvolvimento (tramo-api*).
 *
 *   node sim-stack.cjs up      sobe Postgres + Redis + e-mail + Mailpit + API com outro projeto, outros nomes e outras portas
 *   node sim-stack.cjs down    derruba e APAGA os volumes da simulacao (banco e arquivos)
 *   node sim-stack.cjs ps      mostra o estado
 *
 * Os compose reais (tramo-api/docker-compose.yml e .dev.yml) sao lidos e reescritos em memoria: nome do projeto
 * tramo-sim, containers tramo-sim-*, portas 9101 (API), 5437 (Postgres), 8035 (e-mail) e 8036 (Mailpit). Os segredos
 * vem do mesmo .env da tramo-api. Nada em tramo-api e alterado.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const API_DIR = path.resolve(__dirname, '..', '..', 'tramo-api');
const GEN_DIR = path.join(__dirname, '.sim');
const PROJECT = 'tramo-sim';

function rewrite(text) {
  return text
    .replace(/^name: tramo-api\s*$/m, 'name: ' + PROJECT)
    .replace(/container_name: tramo-api-postgres/g, 'container_name: tramo-sim-postgres')
    .replace(/container_name: tramo-api-redis/g, 'container_name: tramo-sim-redis')
    .replace(/container_name: tramo-sendmail/g, 'container_name: tramo-sim-sendmail')
    .replace(/container_name: tramo-mailpit/g, 'container_name: tramo-sim-mailpit')
    .replace(/container_name: tramo-api\s*$/gm, 'container_name: tramo-sim-api')
    .replace(/127\.0\.0\.1:8026:8025/g, '127.0.0.1:8036:8025');
}

function generate() {
  fs.mkdirSync(GEN_DIR, { recursive: true });
  const files = [];
  for (const f of ['docker-compose.yml', 'docker-compose.dev.yml']) {
    const out = path.join(GEN_DIR, f);
    fs.writeFileSync(out, rewrite(fs.readFileSync(path.join(API_DIR, f), 'utf8')));
    files.push('-f', out);
  }
  return files;
}

function compose(args) {
  const files = generate();
  const env = { ...process.env, API_PORT: '9101', POSTGRES_HOST_PORT: '5437', SENDMAIL_HOST_PORT: '8035' };
  const r = spawnSync('docker', ['compose', '--project-directory', API_DIR, ...files, '-p', PROJECT, ...args], { stdio: 'inherit', env });
  return r.status === null ? 1 : r.status;
}

const cmd = process.argv[2];
// So o que o ensaio usa. O painel de auditoria e a API administrativa ficam de fora: tem nome e porta fixos no compose
// e colidiriam com os da pilha de desenvolvimento.
const SERVICES = ['postgres', 'redis', 'sendmail', 'mailpit', 'api'];
if (cmd === 'up') process.exit(compose(['up', '-d', '--build', '--wait', ...SERVICES]));
else if (cmd === 'down') process.exit(compose(['down', '-v', '--remove-orphans']));
else if (cmd === 'ps') process.exit(compose(['ps']));
else { console.error('uso: node sim-stack.cjs up|down|ps'); process.exit(2); }
