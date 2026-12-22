#!/usr/bin/env node
'use strict';
/*
 * App de testes de seguranca do Tramo v2: roda o que da para automatizar do checklist
 * os blocos A a K (ids do antigo checklist 05) e procura inconsistencias nos dados.
 * So roda no desenvolvimento e na simulacao (a trava para qualquer outro endereco).
 *
 *   node seguranca.cjs                          # alvo dev, blocos A-F e K (a API precisa estar com AUTH_IP_LIMIT=0)
 *   node seguranca.cjs --rate                   # so o A.5, com o limite por IP ligado (rodada separada)
 *   node seguranca.cjs --so-consistencia        # so o bloco K, sem criar cenario
 *   node seguranca.cjs --alvo sim               # na simulacao; roda tambem as duas varreduras antigas
 *   opcoes: --blocos A,B,C  --rapido (pula as esperas de 61 s)  --manter (nao apaga o cenario)  --limpar (apaga sobras seg.* e sai)
 *
 * Saida: 0 sem falha, 1 com falha, 2 erro de preparacao. Relatorio em relatorios/seguranca-<alvo>-<data>.html e .json.
 */
const path = require('path');
const { execFileSync } = require('child_process');
const alvoLib = require('./lib/alvo.cjs');
const httpLib = require('./lib/http.cjs');
const mailLib = require('./lib/mail.cjs');
const dbLib = require('./lib/db.cjs');
const fixtureLib = require('./lib/fixture.cjs');
const rel = require('./lib/relatorio.cjs');

const BLOCOS = {
  A: require('./checks/a-sessao.cjs'),
  B: require('./checks/b-escritorios.cjs'),
  C: require('./checks/c-papeis.cjs'),
  D: require('./checks/d-portal.cjs'),
  E: require('./checks/e-arquivos.cjs'),
  F: require('./checks/f-banco.cjs'),
  K: require('./checks/k-consistencia.cjs'),
};

function opcoes(argv) {
  const o = { alvo: 'dev', blocos: null, rapido: false, rate: false, manter: false, soK: false, limpar: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--alvo') o.alvo = argv[++i];
    else if (a.startsWith('--alvo=')) o.alvo = a.slice(7);
    else if (a === '--blocos') o.blocos = argv[++i];
    else if (a.startsWith('--blocos=')) o.blocos = a.slice(9);
    else if (a === '--rapido') o.rapido = true;
    else if (a === '--rate') o.rate = true;
    else if (a === '--manter') o.manter = true;
    else if (a === '--so-consistencia') o.soK = true;
    else if (a === '--limpar') o.limpar = true;
    else throw new Error('opcao desconhecida: ' + a);
  }
  o.lista = o.soK ? ['K'] : (o.blocos ? o.blocos.toUpperCase().split(',').map((s) => s.trim()).filter(Boolean) : ['A', 'B', 'C', 'D', 'E', 'F', 'K']);
  for (const b of o.lista) if (!BLOCOS[b]) throw new Error(`bloco "${b}" nao existe (use A, B, C, D, E, F, K)`);
  return o;
}

// As duas varreduras antigas, na simulacao: o resultado entra como B.1 e C.1.
function varreduraAntiga(R, id, nome, arquivo, alvo) {
  try {
    const out = execFileSync('node', [path.join(__dirname, arquivo)], { encoding: 'utf8', env: { ...process.env, API_URL: alvo.api, PG_CONTAINER: alvo.pg }, stdio: ['ignore', 'pipe', 'pipe'] });
    const m = /(\d+) de (\d+) verificacoes passaram/.exec(out);
    R.ok(id, `${nome}: ${m ? m[0] : 'sem resumo'}`, !!m && m[1] === m[2], out.split('\n').filter((l) => /FALHA/.test(l)).join('; '));
  } catch (e) {
    const out = String(e.stdout || '') + String(e.stderr || '');
    const m = /(\d+) de (\d+) verificacoes passaram/.exec(out);
    R.falha(id, nome, m ? m[0] + '; ' + out.split('\n').filter((l) => /FALHA/.test(l)).join('; ') : out.slice(-300));
  }
}

async function main() {
  const o = opcoes(process.argv.slice(2));
  const alvo = alvoLib.resolver(o.alvo);
  const inicio = new Date();
  const run = Date.now().toString(36);
  const http = httpLib.criar(alvo.api);
  const mail = mailLib.criar(alvo.mailpit);
  const db = dbLib.criar(alvo);
  const R = rel.criar();
  const limite = alvoLib.limiteIp(alvo);
  console.log(`App de seguranca do Tramo | alvo ${alvo.nome} | API ${alvo.api} | banco ${alvo.pg} | limite por IP ${limite} | execucao ${run}`);

  const saude = await http.call('GET', '/api/health').catch(() => ({ status: 0 }));
  if (saude.status !== 200) throw new Error(`a API em ${alvo.api} nao respondeu (health ${saude.status}). Suba a pilha antes.`);
  try { db.valor('select 1'); } catch (e) { throw new Error(`o banco (${alvo.pg}) nao respondeu: ${String(e.stderr || e.message).slice(0, 200)}`); }

  const fx = fixtureLib.criar({ http, mail, db }, run);
  if (o.limpar) {
    const r = fx.limpar(true);
    console.log(`Limpeza: ${r.linhas} ids de cenarios antigos (seg.*@exemplo.com) apagados, com os arquivos.`);
    return 0;
  }

  const ctx = { http, mail, db, R, opts: o, alvo, limite, inicio, fx: null };
  let precisaCenario = !o.rate && o.lista.some((b) => b !== 'K');
  if (o.rate) {
    await BLOCOS.A.limite(ctx);
  } else {
    if (precisaCenario) {
      if (limite !== 0) {
        throw new Error(`a API esta com AUTH_IP_LIMIT=${limite}: o cenario faz mais pedidos de autenticacao do que isso por minuto.\n` +
          `  Suba a API com o limite desligado:  $env:AUTH_IP_LIMIT='0'; docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d api\n` +
          `  e depois volte ao normal e rode:   node seguranca.cjs --rate`);
      }
      if (!(await mail.ok())) throw new Error(`o Mailpit (${alvo.mailpit}) nao respondeu: o cenario confirma as contas pelo e-mail.`);
    }
    try {
      if (precisaCenario) {
        console.log('\nMontando o cenario (dois escritorios, todas as pessoas, projetos, arquivos, lancamento e convidado)...');
        const t0 = Date.now();
        await fx.montar();
        ctx.fx = fx;
        console.log(`Cenario pronto em ${Math.round((Date.now() - t0) / 1000)} s.`);
      }
      for (const b of o.lista) {
        if (b === 'K') continue;
        try { await BLOCOS[b](ctx); } catch (e) { R.falha(`${b}.x`, `O bloco ${b} parou no meio`, String(e && e.stack || e).slice(0, 500)); }
      }
      if (alvo.nome === 'sim' && o.lista.includes('B')) varreduraAntiga(R, 'B.1', 'Varredura entre escritorios (cross-tenant-check)', 'cross-tenant-check.cjs', alvo);
      else if (o.lista.includes('B')) R.pulado('B.1', 'Varredura entre escritorios (cross-tenant-check)', 'so na simulacao (--alvo sim); o B.4, o B.3 e o B.7 cobrem o dev');
      if (alvo.nome === 'sim' && o.lista.includes('C')) varreduraAntiga(R, 'C.1', 'Varredura de papeis (role-check)', 'role-check.cjs', alvo);
      else if (o.lista.includes('C')) R.pulado('C.1', 'Varredura de papeis (role-check)', 'so na simulacao (--alvo sim)');
      if (o.lista.includes('K')) await BLOCOS.K(ctx);
    } finally {
      if (precisaCenario && !o.manter) {
        try { fx.limpar(false); console.log('\nCenario apagado (banco e arquivos).'); } catch (e) { console.log('\n(limpeza do cenario falhou: ' + String(e.stderr || e.message).slice(0, 300) + ')'); }
      } else if (precisaCenario) console.log(`\nCenario mantido (--manter): contas seg.${run}.*@exemplo.com, senha no fixture.cjs. Para apagar: node seguranca.cjs --limpar`);
    }
  }

  const fim = new Date();
  const c = rel.resumo(R);
  const carimbo = inicio.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
  const arq = rel.gravar(R, {
    alvo: alvo.nome, api: alvo.api, pg: alvo.pg, quando: inicio.toLocaleString('pt-BR'), carimbo: carimbo + (o.rate ? '-rate' : ''),
    blocos: o.rate ? 'A.5' : o.lista.join(','), duracao: `${Math.round((fim - inicio) / 1000)} s`, execucao: run,
  }, path.join(__dirname, 'relatorios'));
  console.log('\n' + '='.repeat(64));
  console.log(`${c.OK} OK · ${c.FALHA} falha(s) · ${c.ATENCAO} atencao · ${c.MANUAL} manual · ${c.PULADO} pulado(s)`);
  R.itens.filter((i) => i.status === 'FALHA').forEach((i) => console.log('  FALHOU: ' + i.id + ' ' + i.nome));
  console.log('Relatorio: ' + arq + '.html');
  return c.FALHA ? 1 : 0;
}

main().then((code) => process.exit(code), (e) => { console.error('\nERRO: ' + (e && e.message || e)); process.exit(2); });
