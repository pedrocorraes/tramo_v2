'use strict';
// Bloco F: o banco e a API por dentro (usuario do banco, privilegios, cabecalhos, CORS, logs e mensagens de erro).

module.exports = async function blocoF(ctx) {
  const { http, db, fx, R, inicio } = ctx;
  R.secao('F. Banco e API por dentro');

  // F.1
  {
    const usuarios = db.linhas(`select usename, count(*) from pg_stat_activity where datname = 'tramo' and backend_type = 'client backend'
      and pid <> pg_backend_pid() and coalesce(application_name, '') <> 'psql' group by 1 order by 1`);
    const papel = db.linhas(`select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles where rolname = 'tramo_app'`)[0] || [];
    const soApp = usuarios.length > 0 && usuarios.every((u) => u[0] === 'tramo_app');
    R.ok('F.1', 'A API fala com o banco como tramo_app, sem superusuario', soApp && papel[0] === 'f' && papel[2] === 'f' && papel[3] === 'f',
      `conexoes ${usuarios.map((u) => u.join(':')).join(', ') || 'nenhuma'}; super ${papel[0]}, createrole ${papel[2]}, createdb ${papel[3]}`);
    // F.1b/F.1c: desde a 013 o tramo_app nao ignora a RLS; sem trocar de papel ele nao le nenhuma linha do public
    R.ok('F.1b', 'tramo_app nao ignora a RLS (sem BYPASSRLS, migration 013)', papel[1] === 'f', `rolbypassrls ${papel[1]}`);
    let semPapel = '';
    try { semPapel = db.valor(`begin; set local role tramo_app; select count(*) from public.profiles; rollback;`); } catch (e) { semPapel = 'erro: ' + String(e.stderr || e.message).slice(0, 120); }
    R.ok('F.1c', 'Sem identidade (como uma injecao com RESET ROLE), o tramo_app le 0 perfis', semPapel.trim().split('\n').pop() === '0', `linhas lidas: ${semPapel}`);
  }

  // F.2 (todas as tabelas do public)
  {
    const perig = db.linhas(`select g.grantee, g.table_name, g.privilege_type from information_schema.role_table_grants g
      where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated') and g.privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES') limit 10`);
    R.ok('F.2', 'anon e authenticated sem TRUNCATE, TRIGGER e REFERENCES em nenhuma tabela', perig.length === 0, perig.map((x) => x.join(' ')).join('; '));
  }

  // F.4
  {
    const ruins = [];
    for (const [p, tok] of [['/api/health'], ['/api/v1/me', fx && fx.A.socio.token], ['/api/v1/me']]) {
      const r = await http.call('GET', p, undefined, tok);
      const h = r.headers;
      if (h.get('server')) ruins.push(`${p}: Server=${h.get('server')}`);
      if (h.get('x-powered-by')) ruins.push(`${p}: X-Powered-By=${h.get('x-powered-by')}`);
      if (h.get('x-content-type-options') !== 'nosniff') ruins.push(`${p}: sem nosniff`);
      if (h.get('cache-control') !== 'no-store') ruins.push(`${p}: cache-control=${h.get('cache-control')}`);
      if (h.get('referrer-policy') !== 'no-referrer') ruins.push(`${p}: referrer-policy=${h.get('referrer-policy')}`);
    }
    R.ok('F.4', 'Cabecalhos: sem Server e X-Powered-By; com nosniff, no-store e no-referrer', ruins.length === 0, ruins.join('; '));
  }

  // F.5
  {
    const mal = await http.call('GET', '/api/health', undefined, undefined, { Origin: 'https://evil.example.com' });
    const pre = await fetch(http.base + '/api/v1/auth/login', { method: 'OPTIONS', headers: { Origin: 'https://evil.example.com', 'Access-Control-Request-Method': 'POST' } });
    const bom = await http.call('GET', '/api/health', undefined, undefined, { Origin: 'http://localhost:5173' });
    const acao = mal.headers.get('access-control-allow-origin');
    R.ok('F.5', 'CORS: origem de fora nao recebe Allow-Origin (a do front recebe)', !acao && !pre.headers.get('access-control-allow-origin') && bom.headers.get('access-control-allow-origin') === 'http://localhost:5173',
      `fora ${acao || '-'} / preflight ${pre.headers.get('access-control-allow-origin') || '-'} / front ${bom.headers.get('access-control-allow-origin') || '-'}`);
  }

  // F.7: mensagens de erro sem detalhe do servidor
  {
    const TECNICO = /\b(select|insert|update|delete)\s.+\bfrom\b|syntax error|relation "|column "|violates|pg_|SQLSTATE|\.pas\b|Exception|EFDDB|FireDAC|stack|at line \d+/i;
    const tok = fx && fx.A.socio.token;
    const tent = [
      ['POST', '/api/v1/clients', { name: 123, xyz: 'a' }],
      ['GET', '/api/v1/projects/nao-e-um-uuid'],
      ['GET', '/api/v1/projects/00000000-0000-0000-0000-000000000000'],
      ['GET', "/api/v1/clients?search=' OR 1=1 --"],
      ['GET', "/api/v1/tasks?project_id=1' or '1'='1"],
      ['POST', '/api/v1/tasks', { content: 'x', project_id: '00000000-0000-0000-0000-000000000000', column_id: '00000000-0000-0000-0000-000000000000' }],
      ['POST', '/api/v1/auth/login', '{nao e json'],
      ['PATCH', '/api/v1/tasks/00000000-0000-0000-0000-000000000000', { status: 'qualquer' }],
    ];
    const ruins = [];
    for (const [m, p, b] of tent) {
      const r = await http.call(m, p, b, tok);
      if (r.status >= 500) ruins.push(`${m} ${p}: ${r.status}`);
      else if (TECNICO.test(r.text || '')) ruins.push(`${m} ${p}: ${(r.text || '').slice(0, 120)}`);
      else if (r.status >= 400 && !(r.json && r.json.code)) ruins.push(`${m} ${p}: sem code`);
    }
    R.ok('F.7', `${tent.length} pedidos invalidos ou maliciosos: nenhum 500 nem detalhe tecnico na resposta`, ruins.length === 0, ruins.join('; '));
  }

  // F.6: os logs da API desta rodada, sem segredo
  {
    const logs = db.logsApi(inicio.toISOString());
    const padroes = [
      ['token JWT', /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
      ['hash bcrypt', /\$2[aby]\$\d\d\$[./A-Za-z0-9]{20,}/],
      ['refresh_token', /refresh_token/i],
      ['assinatura de link', /[?&]s=[0-9a-f]{32,}/i],
      ['token de e-mail', /token=[0-9a-f]{64}/i],
      ['senha do cenario', new RegExp((fx ? fx.SENHA : 'Seg#Teste2026').replace(/[#$]/g, '\\$&'))],
      ['senha do atacante', /Atacante#999/],
    ];
    const linhas = logs.split('\n');
    const achados = [];
    for (const [nome, re] of padroes) {
      const n = linhas.filter((l) => re.test(l)).length;
      if (n) achados.push(`${nome}: ${n} linha(s)`);
    }
    R.ok('F.6', `Logs da API desta rodada (${linhas.length} linhas) sem token, hash, assinatura ou senha`, achados.length === 0, achados.join('; '));
  }

  R.manual('F.8', 'Baterias de regressao (verify, correcoes, --rate)', 'rodar pelo api/baterias/README.md');
  R.manual('F.9', 'Correcao do Migrate no Framework', 'o build.cmd confere; falta commitar o branch do Framework (SEGURANCA.md S15; docs/PENDENCIAS.md)');
};
