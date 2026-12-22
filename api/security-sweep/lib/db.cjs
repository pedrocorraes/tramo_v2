'use strict';
// Banco pelo docker exec (padrao do cross-tenant-check.cjs). So roda nos containers que a trava aceitou.
const { execFileSync, spawnSync } = require('child_process');

function criar(alvo) {
  const base = ['exec', '-i', alvo.pg, 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-F', '\t'];
  // Varias instrucoes pelo stdin; devolve a saida em texto (linhas separadas por \n, colunas por tab).
  function sql(q) {
    return execFileSync('docker', base, { input: q, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).trim();
  }
  const linhas = (q) => { const t = sql(q); return t ? t.split('\n').map((l) => l.split('\t')) : []; };
  const valor = (q) => { const t = sql(q); return t.split('\n')[0] || ''; };
  // Roda como a pessoa (papel authenticated + a identidade dela), sem a API, e desfaz.
  function comoUsuario(uid, stmt) {
    try {
      const out = sql(`BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub','${uid}',true);\n${stmt};\nROLLBACK;`);
      return { ok: true, out };
    } catch (e) { return { ok: false, err: String(e.stderr || e.message) }; }
  }
  // Comando no container da API (lista de arquivos, logs nao: os logs vem do docker logs).
  function noContainerApi(cmd) {
    return execFileSync('docker', ['exec', alvo.apiContainer, 'sh', '-c', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  }
  // Os logs da API desde o instante dado (o docker separa stdout e stderr; os dois contam).
  function logsApi(desde) {
    const r = spawnSync('docker', ['logs', '--since', desde, alvo.apiContainer], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
    return (r.stdout || '') + (r.stderr || '');
  }
  return { sql, linhas, valor, comoUsuario, noContainerApi, logsApi };
}

// Aspas simples para valores conhecidos (ids gerados pelo proprio app ou pelo banco).
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

module.exports = { criar, q };
