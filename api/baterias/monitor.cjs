#!/usr/bin/env node
'use strict';
/*
 * Monitor com alertas (tramo-admin, migration 027): a leitura do servidor (--monitor-report), os limites de cada item, quando
 * o alerta abre, piora, e avisado, e lembrado e fecha, as acoes sensiveis da auditoria, a configuracao e o e-mail de teste.
 * SO EM BANCO DESCARTAVEL. Precisa do executavel Win64 compilado e das mesmas variaveis APP_* do servidor em teste, que
 * precisa subir com APP_MONITOR__ENABLED=false (a bateria roda cada rodada) e APP_MONITOR__GRACE_MINUTES=0.
 *
 *   ADMIN_URL=... ADMIN_USER=... ADMIN_PASS=... ADMIN_DB=... node C:\GitdigitallTI\tramo_v2\api\baterias\monitor.cjs
 */
const path = require('path');
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9300';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin_bat';
const API_DIR = process.env.ADMIN_DIR || path.join(__dirname, '..', 'tramo-admin');
const EXE = process.env.ADMIN_EXE || path.join(API_DIR, 'bin', 'Win64', 'Release', 'TramoAdmin.exe');
if (!USER || !PASS) { console.error('Faltam ADMIN_USER e ADMIN_PASS.'); process.exit(2); }

let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 700) : '')); }
}
const section = (t) => console.log('\n== ' + t);
async function raw(method, p, { body, token } = {}) {
  const h = {};
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* nao-JSON */ }
  return { status: res.status, json, text };
}
const ok = (r) => r.status === 200 && r.json && r.json.success === true;
const psql = (q) => execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-c', q], { encoding: 'utf8' }).trim();
const cli = (arg, input) => execFileSync(EXE, [arg], { cwd: API_DIR, input: input || '', encoding: 'utf8', timeout: 60000 });

const BOM = {
  'service.postgres': 'healthy', 'service.redis': 'healthy', 'service.sendmail': 'healthy', 'service.api': 'healthy', 'service.admin': 'healthy',
  'service.audit': 'healthy', 'service.web': 'healthy', restarts: 0, gave_up: '', disk: 41, memory: 55, cert_days: 70, site: 200, reboot_days: -1,
  firewall: 'yes', fail2ban: 'yes', updates: 'yes', ssh_key_only: 'yes', ports: '', api_errors: 0, api_limited: 0, api_login_failures: 0, api_login_top: '',
};
const report = (extra = {}, sem = []) => cli('--monitor-report', Object.entries({ ...BOM, ...extra }).filter(([k]) => !sem.includes(k)).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');

(async () => {
  const l = await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS } });
  if (!ok(l)) { console.error('login: ' + l.text); process.exit(2); }
  const T = l.json.data.token;
  const get = async () => (await raw('GET', V1 + '/monitor', { token: T })).json.data;
  const run = async () => { const r = await raw('POST', V1 + '/monitor/run', { token: T, body: {} }); if (!ok(r)) throw new Error('run: ' + r.text); return r.json.data; };
  const resumo = async () => (await raw('GET', V1 + '/monitor/summary', { token: T })).json.data;
  const put = (body) => raw('PUT', V1 + '/monitor', { token: T, body });
  const item = (p, k) => p.checks.find((x) => x.key === k) || {};
  const aberto = (p, k) => p.open.find((x) => x.key === k);
  const emails = () => JSON.parse(psql("SELECT COALESCE(json_agg(json_build_object('to', to_email, 'subject', subject, 'html', html) ORDER BY id), '[]') FROM email_outbox WHERE kind = 'monitor_alert'"));
  const regras = { enabled: true, alert_email: 'avisos@exemplo.test', min_severity: 'warning', repeat_hours: 6, notify_actions: true, disk_percent: 80, cert_days: 14, login_failures: 10 };

  section('acesso e inicio');
  for (const [m, p] of [['GET', ''], ['PUT', ''], ['GET', '/summary'], ['POST', '/run'], ['POST', '/test'], ['POST', '/alerts/1/ack']]) {
    check(`sem login: 401 (${m} /monitor${p})`, (await raw(m, V1 + '/monitor' + p, m === 'GET' ? {} : { body: {} })).status === 401);
  }
  // o usuario da bateria e criado depois da migration: nao interessa aqui
  psql('UPDATE monitor_settings SET last_audit_id = (SELECT max(id) FROM admin_audit)');
  let p = await get();
  check('comeca ligado, sem e-mail, sem alerta', p.settings.enabled && p.settings.alert_email === '' && p.open.length === 0 && p.history.length === 0, p);
  check('nada do que existia na auditoria vira aviso', Number(psql('SELECT count(*) FROM monitor_alerts')) === 0);

  section('leitura boa');
  report();
  p = await run();
  const doServidor = p.checks.filter((x) => x.key.startsWith('server.'));
  check('todos os itens do servidor em ordem', doServidor.length === 21 && doServidor.every((x) => x.status === 'ok'), doServidor.map((x) => [x.key, x.status]));
  check('itens do painel em ordem ou nao se aplicam', p.checks.filter((x) => x.key.startsWith('panel.')).every((x) => ['ok', 'unknown'].includes(x.status)), p.checks);
  check('os sete itens do painel', p.checks.filter((x) => x.key.startsWith('panel.')).length === 7, p.checks.map((x) => x.key));
  check('nenhum alerta', p.open.length === 0);
  check('acento chega inteiro', item(p, 'server.memory').title === 'Memória do servidor', item(p, 'server.memory'));
  let falhou = false;
  try { cli('--monitor-report', '\n'); } catch (e) { falhou = true; }
  check('leitura vazia e recusada, e a anterior fica', falhou && item(await get(), 'server.disk').value === '41%');

  section('sem e-mail: o alerta aparece no painel e nada e enviado');
  report({ disk: 84 });
  p = await run();
  check('disco em 84%: atencao, na primeira leitura', aberto(p, 'server.disk')?.severity === 'warning' && aberto(p, 'server.disk').notified_at === null, p.open);
  check('o menu conta 1 alerta, 0 critico', JSON.stringify(await resumo()) === '{"open":1,"critical":0}', await resumo());
  check('nenhum e-mail', emails().length === 0);

  section('configuracao');
  const recusa = async (nome, corpo) => { const r = await put(corpo); check('recusa: ' + nome, r.status === 422 && r.json.code === 'VAL-MONITOR', r.json); };
  await recusa('e-mail torto', { ...regras, alert_email: 'nao-e-email' });
  await recusa('gravidade desconhecida', { ...regras, min_severity: 'info' });
  await recusa('disco 40', { ...regras, disk_percent: 40 });
  await recusa('certificado 90', { ...regras, cert_days: 90 });
  await recusa('senhas erradas 1', { ...regras, login_failures: 1 });
  await recusa('lembrete 0', { ...regras, repeat_hours: 0 });
  await recusa('numero como texto', { ...regras, repeat_hours: '6' });
  await recusa('ligado como texto', { ...regras, enabled: 'sim' });
  let r = await raw('POST', V1 + '/monitor/test', { token: T, body: {} });
  check('teste sem e-mail gravado: 422', r.status === 422 && r.json.code === 'VAL-MONITOR', r.json);
  r = await put(regras);
  check('grava', ok(r) && r.json.data.settings.alert_email === 'avisos@exemplo.test', r.json);
  check('fica na auditoria', psql("SELECT count(*) FROM admin_audit WHERE action = 'monitor.settings'") === '1');

  section('avisos por e-mail');
  p = await run();
  let e = emails();
  check('o alerta que ja estava aberto e avisado, uma vez', e.length === 1 && e[0].to === 'avisos@exemplo.test' && /Disco do servidor/.test(e[0].subject) && /84%/.test(e[0].html), e);
  check('o e-mail diz o ambiente e nao sobra marcador', /Desenvolvimento/.test(e[0].subject) && !/\{\{/.test(e[0].html), e[0].subject);
  await run();
  check('a rodada seguinte nao repete', emails().length === 1);
  report({ disk: 92 });
  p = await run();
  e = emails();
  check('piorou para critico: avisa de novo, no mesmo alerta', e.length === 2 && /\[Crítico\]/.test(e[1].html) && p.open.length === 1 && p.open[0].severity === 'critical', [e.length, p.open]);
  psql("UPDATE monitor_alerts SET notified_at = now() - interval '7 hours' WHERE key = 'server.disk'");
  await run();
  check('critico aberto ha mais de 6 horas: lembra', emails().length === 3);
  r = await raw('POST', V1 + `/monitor/alerts/${p.open[0].id}/ack`, { token: T, body: {} });
  check('estou ciente: marcado com quem', ok(r) && r.json.data.open[0].ack_by === USER, r.json);
  psql("UPDATE monitor_alerts SET notified_at = now() - interval '7 hours' WHERE key = 'server.disk'");
  await run();
  check('ciente: nao lembra mais', emails().length === 3);
  report();
  p = await run();
  e = emails();
  check('voltou: fecha, vai para o historico e avisa', p.open.length === 0 && p.history[0].key === 'server.disk' && e.length === 4 && /voltou ao normal/.test(e[3].subject), [p.open, e[3]]);
  check('sem problema na lista, o bloco nao aparece', !/Precisa de atenção/.test(e[3].html));
  await run();
  check('a volta e avisada uma vez so', emails().length === 4);
  r = await raw('POST', V1 + `/monitor/alerts/${p.history[0].id}/ack`, { token: T, body: {} });
  check('ciente de alerta fechado: 404', r.status === 404 && r.json.code === 'MONITOR-ALERT-NOT-FOUND', r.json);
  report({ cert_days: 10, disk: 85 });
  report({ cert_days: 2, disk: 85 });
  p = await run();
  e = emails();
  check('dois de uma vez: um e-mail, o mais grave no assunto', e.length === 5 && /Certificado.* e mais 1$/.test(e[4].subject) && /<br><br>/.test(e[4].html), e[4]?.subject);
  report();
  await run();

  section('o que so alerta na segunda leitura ruim');
  report({ 'service.api': 'unhealthy' });
  p = await get();
  check('API sem responder uma vez: aparece, sem alerta', item(p, 'server.service.api').status === 'critical' && !aberto(p, 'server.service.api'), p.open);
  report({ 'service.api': 'missing' });
  p = await get();
  check('duas seguidas: critico', aberto(p, 'server.service.api')?.severity === 'critical', p.open);
  report();
  p = await get();
  check('voltou: fecha', !aberto(p, 'server.service.api'));

  section('cada item');
  const caso = async (nome, extra, chave, gravidade, vezes = 1) => {
    for (let i = 0; i < vezes; i++) report(extra);
    const q = await get();
    check(nome, (aberto(q, chave)?.severity || null) === gravidade, q.open);
  };
  await caso('desistencia do reinicio automatico: critico', { gave_up: 'api', restarts: 3 }, 'server.watchdog', 'critical');
  await caso('um reinicio: atencao', { restarts: 1 }, 'server.watchdog', 'warning');
  await caso('site fora: critico', { site: '000' }, 'server.site', 'critical', 2);
  await caso('memoria 97%: critico', { memory: 97 }, 'server.memory', 'critical', 2);
  await caso('certificado vencido: critico', { cert_days: -1 }, 'server.certificate', 'critical');
  await caso('firewall desligado', { firewall: 'no' }, 'server.firewall', 'warning', 2);
  await caso('fail2ban parado', { fail2ban: 'no' }, 'server.fail2ban', 'warning', 2);
  await caso('atualizacoes desligadas', { updates: 'no' }, 'server.updates', 'warning', 2);
  await caso('servidor aceita senha', { ssh_key_only: 'no' }, 'server.ssh_password', 'warning', 2);
  await caso('reinicio pendente ha 8 dias', { reboot_days: 8 }, 'server.reboot', 'warning');
  await caso('reinicio pendente ha 2 dias: sem alerta', { reboot_days: 2 }, 'server.reboot', null);
  await caso('porta 5432 aberta', { ports: '5432' }, 'server.port.5432', 'warning', 2);
  await caso('outra porta: outro alerta', { ports: '5432,8080' }, 'server.port.8080', 'warning', 2);
  report();
  p = await get();
  check('porta fechada: some da lista e fecha', !p.checks.some((x) => x.key.startsWith('server.port.')) && !p.open.some((x) => x.key.startsWith('server.port.')), p.open);
  await caso('6 erros na API: atencao', { api_errors: 6 }, 'server.api_errors', 'warning');
  await caso('40 erros na API: critico', { api_errors: 40 }, 'server.api_errors', 'critical');
  await caso('29 senhas erradas no Tramo: normal', { api_login_failures: 29, api_login_top: '203.0.113.9' }, 'server.api_logins', null);
  await caso('100 senhas erradas no Tramo: critico', { api_login_failures: 100, api_login_top: '203.0.113.9' }, 'server.api_logins', 'critical');
  check('diz de onde vem', /203\.0\.113\.9/.test(aberto(await get(), 'server.api_logins').detail));
  await caso('100 pedidos barrados', { api_limited: 100 }, 'server.api_limited', 'warning');
  report({ firewall: 'unknown', ssh_key_only: 'unknown', ports: 'unknown' }, ['cert_days', 'site']);
  p = await get();
  check('sem permissao de conferir: desconhecido, sem alerta', ['firewall', 'ssh_password', 'ports', 'certificate', 'site'].every((k) => item(p, 'server.' + k).status === 'unknown') && p.open.length === 0, p.open);
  report();

  section('o lado do painel');
  psql("INSERT INTO admin_audit (username, action, entity, ip) SELECT 'x', 'login_failed', 'session', '198.51.100.7' FROM generate_series(1, 12)");
  p = await run();
  check('12 senhas erradas no painel: atencao, com o endereco', aberto(p, 'panel.logins')?.severity === 'warning' && /198\.51\.100\.7/.test(aberto(p, 'panel.logins').detail), p.open);
  psql("INSERT INTO admin_audit (username, action, entity, ip) SELECT 'x', 'login_throttled', 'session', '198.51.100.7' FROM generate_series(1, 20)");
  p = await run();
  check('32: critico', aberto(p, 'panel.logins')?.severity === 'critical', p.open);
  psql("INSERT INTO provider_events (provider, signature_ok, received_at) SELECT 'mercadopago', false, now() FROM generate_series(1, 5)");
  psql("INSERT INTO email_outbox (kind, to_email, status, created_at) VALUES ('payment_confirmed', 'a@exemplo.test', 'failed', now())");
  psql("INSERT INTO license_outbox (event_type, office_id, payload, occurred_at, status, next_attempt_at, created_at) VALUES ('license.created', gen_random_uuid(), '{}', now(), 'failed', now(), now())");
  p = await run();
  check('avisos falsos do Mercado Pago', aberto(p, 'panel.webhooks')?.severity === 'warning', p.open);
  check('e-mail que nao saiu', aberto(p, 'panel.emails')?.severity === 'warning');
  check('plano que nao chegou ao aplicativo: critico', aberto(p, 'panel.licenses')?.severity === 'critical');
  cli('--backup-report', 'item=database\nstatus=failed\nerror=disco cheio\n');
  p = await run();
  check('backup que falhou: critico, com o tipo', aberto(p, 'panel.backup')?.severity === 'critical' && /banco de dados/.test(aberto(p, 'panel.backup').detail), p.open);
  psql("UPDATE monitor_settings SET last_report_at = now() - interval '20 minutes'");
  p = await run();
  check('servidor calado ha 20 minutos: critico', aberto(p, 'panel.report')?.severity === 'critical', p.open);
  report();
  p = await run();
  check('voltou a informar: fecha', !aberto(p, 'panel.report'));

  section('acoes sensiveis');
  const antes = emails().length;
  psql("INSERT INTO admin_audit (at, username, action, entity, entity_id, ip, detail) VALUES " +
    "(now() - interval '10 seconds', 'maria', 'user.create', 'admin_user', '9', '192.0.2.5', '{\"username\":\"joana\"}'), " +
    "(now() - interval '10 seconds', 'maria', 'integration.reveal', 'integration', 'mercadopago:producao', '192.0.2.5', '{}'), " +
    "(now() - interval '10 seconds', 'maria', 'plan.update', 'plan', '1', '192.0.2.5', '{}')");
  p = await run();
  let ev = p.history.filter((x) => x.event);
  check('usuario criado e credencial exibida; mudanca comum nao', ev.length === 2 && ev.some((x) => /joana/.test(x.detail) && /maria/.test(x.detail)) && ev.some((x) => /mercadopago:producao/.test(x.detail)), ev);
  check('um e-mail com os dois; acontecimento nao conta como aberto', emails().length === antes + 1 && !p.open.some((x) => x.event));
  psql("INSERT INTO admin_audit (at, username, action, entity, ip) SELECT now() - interval '1 minute', 'pedro', 'login_failed', 'session', '192.0.2.66' FROM generate_series(1, 6)");
  psql("INSERT INTO admin_audit (at, username, action, entity, ip) VALUES (now() - interval '10 seconds', 'pedro', 'login', 'session', '192.0.2.66'), (now() - interval '10 seconds', 'maria', 'login', 'session', '192.0.2.5')");
  p = await run();
  ev = p.history.filter((x) => x.key === 'event.login');
  check('entrada depois de 6 senhas erradas: critico; entrada normal nao', ev.length === 1 && ev[0].severity === 'critical' && /pedro/.test(ev[0].detail), ev);
  await put({ ...regras, notify_actions: false });
  psql("INSERT INTO admin_audit (at, username, action, entity, entity_id, ip) VALUES (now() - interval '10 seconds', 'maria', 'user.reactivate', 'admin_user', '9', '192.0.2.5')");
  p = await run();
  check('acoes sensiveis desligadas: nao registra', !p.history.some((x) => x.key === 'event.user.reactivate'));

  section('so os criticos, desligado e falha no envio');
  report();
  await put({ ...regras, min_severity: 'critical' });
  await run();
  let n = emails().length;
  report({ disk: 83 });
  p = await run();
  check('so criticos: atencao fica no painel, sem e-mail', aberto(p, 'server.disk')?.severity === 'warning' && emails().length === n);
  await put({ ...regras, enabled: false });
  report({ disk: 95 });
  p = await run();
  check('desligado: alerta no painel, sem e-mail', aberto(p, 'server.disk')?.severity === 'critical' && emails().length === n);
  await put({ ...regras, alert_email: 'x@falha.invalid' });
  p = await run();
  check('envio falhou: o motivo aparece e o alerta segue por avisar', p.settings.last_error !== '' && aberto(p, 'server.disk').notified_at === null, p.settings);
  r = await raw('POST', V1 + '/monitor/test', { token: T, body: {} });
  check('teste que nao sai: 502 com o motivo', r.status === 502 && r.json.code === 'MONITOR-EMAIL', r.json);
  await put(regras);
  p = await run();
  check('endereco corrigido: avisa sem esperar', p.settings.last_error === '' && aberto(p, 'server.disk').notified_at !== null && emails().length === n + 1, p.settings);
  r = await raw('POST', V1 + '/monitor/test', { token: T, body: {} });
  check('e-mail de teste', ok(r) && /teste do monitor/.test(emails().pop().subject), r.json);
  check('e-mail simulado: a conta nao vai para o servidor', !/MAIL/.test(report()));
  r = await raw('POST', V1 + '/email-templates/monitor_alert/preview', { token: T, body: {} });
  check('o modelo aparece em E-mails e a previa monta sem aviso', ok(r) && !r.json.data.warning && !/\{\{/.test(r.json.data.html), r.json);

  console.log(`\n${failed ? 'COM FALHA' : 'TUDO OK'}: ${passed} OK, ${failed} falha(s)`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERRO', e); process.exit(1); });
