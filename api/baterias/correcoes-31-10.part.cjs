async function main() {
  console.log('Correcoes 31/10: API ' + BASE + ' | execucao ' + RUN);
  const FIX = (w) => email('fix-' + w);

  section('H1: refresh token nao autentica; logout derruba o refresh');
  const dono = FIX('dono');
  const s = await signUpConfirmed(dono, 'Dono Fix');
  let r = await call('GET', '/api/v1/me', undefined, s.access_token);
  check('access token autentica (/me 200)', r.status === 200, r.json);
  const donoOffice = r.json.data.user.office_id;
  r = await call('GET', '/api/v1/me', undefined, s.refresh_token);
  check('refresh token como Bearer -> 401', r.status === 401, r.json);
  r = await call('POST', '/api/v1/auth/logout', { refresh_token: s.refresh_token }, s.access_token);
  check('logout com refresh no corpo -> 200', r.status === 200, r.json);
  r = await call('POST', '/api/v1/auth/refresh', { refresh_token: s.refresh_token });
  check('depois do logout o refresh -> 401', r.status === 401, r.json);
  r = await call('GET', '/api/v1/me', undefined, s.access_token);
  check('depois do logout o access -> 401', r.status === 401, r.json);
  r = await call('POST', '/api/v1/auth/logout', '{nao json');
  check('logout com corpo invalido continua 200 (idempotente)', r.status === 200, r.json);

  section('M3: confirmar e-mail exige a senha; convite nao fica com quem cadastrou antes');
  const s2 = (await call('POST', '/api/v1/auth/login', { email: dono, password: PASS })).json.data;
  const convidado = FIX('convidado');
  created.push(convidado);
  r = await call('POST', '/api/v1/team/invitations', { email: convidado, role: 'team', full_name: 'Convidado Fix' }, s2.access_token);
  check('dono convida -> 201', r.status === 201, r.json);
  const seen = new Set();
  r = await call('POST', '/api/v1/auth/register', { email: convidado, password: 'Atacante#999', name: 'Atacante' });
  check('atacante cadastra o e-mail do convidado -> 201 (sem sessao)', r.status === 201 && !r.json.data.session, r.json);
  const m1 = await waitMail(convidado, 'Confirme', seen);
  r = await call('POST', '/api/v1/auth/verify-email', { token: tokenOf(m1) });
  check('confirmar sem senha -> 400 AUTH-CONFIRM-PASSWORD', r.status === 400 && r.json.code === 'AUTH-CONFIRM-PASSWORD', r.json);
  r = await call('POST', '/api/v1/auth/verify-email', { token: tokenOf(m1), password: PASS });
  check('o convidado (que nao sabe a senha do atacante) nao confirma -> AUTH-WRONG-PASSWORD', r.status === 400 && r.json.code === 'AUTH-WRONG-PASSWORD', r.json);
  // o envio de confirmacao tem trava de 60 s por conta (TramoTokensU): espera para o link novo sair
  await sleep(61000);
  r = await call('POST', '/api/v1/auth/register', { email: convidado, password: PASS, name: 'Convidado Fix' });
  check('o convidado se cadastra de novo com a propria senha -> 201 (conta ainda nao confirmada)', r.status === 201, r.json);
  const m2 = await waitMail(convidado, 'Confirme', seen);
  check('chegou um link novo', !!m2 && tokenOf(m2) !== tokenOf(m1));
  r = await call('POST', '/api/v1/auth/verify-email', { token: tokenOf(m1), password: 'Atacante#999' });
  check('o link antigo deixou de valer', r.status === 400 && r.json.code === 'AUTH-TOKEN-INVALID', r.json);
  r = await call('POST', '/api/v1/auth/verify-email', { token: tokenOf(m2), password: 'Atacante#999' });
  check('senha do atacante no link novo -> AUTH-WRONG-PASSWORD', r.status === 400 && r.json.code === 'AUTH-WRONG-PASSWORD', r.json);
  r = await call('POST', '/api/v1/auth/verify-email', { token: tokenOf(m2), password: PASS });
  check('senha errada nao gastou o token: com a senha certa confirma -> 200', r.status === 200, r.json);
  r = await call('POST', '/api/v1/auth/login', { email: convidado, password: 'Atacante#999' });
  check('senha do atacante nao entra', r.status === 401, r.json);
  r = await call('POST', '/api/v1/auth/login', { email: convidado, password: PASS });
  check('o convidado entra com a senha dele', r.status === 200, r.json);
  r = await call('GET', '/api/v1/me', undefined, r.json.data.access_token);
  check('e esta no escritorio do dono com o papel do convite (team)', r.status === 200 && r.json.data.user.role === 'team' && r.json.data.user.office_id === donoOffice, r.json);
  r = await call('POST', '/api/v1/auth/register', { email: convidado, password: PASS, name: 'De novo' });
  check('conta confirmada: cadastrar de novo -> 409 AUTH-EMAIL-EXISTS', r.status === 409 && r.json.code === 'AUTH-EMAIL-EXISTS', r.json);

  section('P1: arquivados com nome e avatar para todo o escritorio (?basic=1)');
  const ownerT = (await call('POST', '/api/v1/auth/login', { email: dono, password: PASS })).json.data.access_token;
  const membro = FIX('membro');
  r = await call('POST', '/api/v1/team/invitations', { email: membro, role: 'member', full_name: 'Membro Fix' }, ownerT);
  check('dono convida member -> 201', r.status === 201, r.json);
  const membroS = await signUpConfirmed(membro, 'Membro Fix');
  const convId = sql(`select id from auth.users where lower(email) = '${convidado}'`);
  r = await call('POST', `/api/v1/team/members/${convId}/archive`, {}, ownerT);
  check('dono arquiva o convidado (team) -> 200', r.status === 200, r.json);
  r = await call('GET', '/api/v1/team/archived', undefined, membroS.access_token);
  check('member na lista completa de arquivados -> 403 (aba Arquivados continua manager+)', r.status === 403, r.json);
  r = await call('GET', '/api/v1/team/archived?basic=1', undefined, membroS.access_token);
  const arq = r.status === 200 ? (r.json.data || []).find((p) => p.id === convId) : null;
  check('member com ?basic=1 ve o arquivado (nome e avatar, como a RLS de profiles mostra)', !!arq && arq.full_name === 'Convidado Fix', r.json);
  check('e sem telefone, valor da hora nem nascimento', !!arq && !('valor_hora' in arq) && !('phone' in arq) && !('data_nascimento' in arq), arq);
  r = await call('GET', '/api/v1/team/archived?basic=1', undefined, ownerT);
  check('dono tambem recebe o mesmo formato', r.status === 200 && (r.json.data || []).some((p) => p.id === convId), r.json);

  section('S6: hash bcrypt de custo baixo e regravado no login');
  sql(`update auth.users set encrypted_password = extensions.crypt('${PASS}', extensions.gen_salt('bf', 6)) where lower(email) = '${dono}'`);
  check('hash de teste com custo 06', sql(`select substr(encrypted_password, 1, 7) from auth.users where lower(email) = '${dono}'`).endsWith('06$'));
  r = await call('POST', '/api/v1/auth/login', { email: dono, password: PASS });
  check('login com o hash custo 06 -> 200', r.status === 200, r.json);
  check('o hash foi regravado no custo 12', sql(`select substr(encrypted_password, 5, 2) from auth.users where lower(email) = '${dono}'`) === '12');
  r = await call('POST', '/api/v1/auth/login', { email: dono, password: PASS });
  check('login de novo com o hash novo -> 200', r.status === 200, r.json);

  section('S9: sem cabecalhos de versao');
  r = await call('GET', '/api/health');
  check('sem Server nem X-Powered-By', !r.headers.get('server') && !r.headers.get('x-powered-by'), Object.fromEntries(r.headers));

  section('H2/S2: a API nao e superusuario; anon/authenticated sem TRUNCATE');
  const users = sql("select coalesce(string_agg(distinct usename, ','), '') from pg_stat_activity where datname = current_database() and backend_type = 'client backend' and pid <> pg_backend_pid()");
  check('conexoes da API sao do tramo_app', users === 'tramo_app', users);
  check('tramo_app nao e superusuario', sql("select rolsuper from pg_roles where rolname = 'tramo_app'") === 'f');
  check('authenticated sem TRUNCATE em projects', sql("select has_table_privilege('authenticated', 'public.projects', 'TRUNCATE')") === 'f');
  check('authenticated segue com SELECT/INSERT/UPDATE/DELETE em projects', sql("select has_table_privilege('authenticated', 'public.projects', 'SELECT,INSERT,UPDATE,DELETE')") === 't');
  check('tramo_app sem acesso a _schema_migrations', sql("select has_table_privilege('tramo_app', 'public._schema_migrations', 'SELECT')") === 'f');
}

async function rateLimit() {
  section('M2: limite por IP nas rotas publicas de autenticacao (API com AUTH_IP_LIMIT padrao = 30/min)');
  let last = null, n = 0;
  for (let i = 0; i < 35; i++) {
    last = await call('POST', '/api/v1/auth/forgot-password', { email: 'ninguem.' + RUN + '@example.test' }, undefined, { Origin: 'http://localhost:5173' });
    if (last.status === 429) break;
    n++;
  }
  check('passa do limite -> 429 RATE-LIMIT', last.status === 429 && last.json && last.json.code === 'RATE-LIMIT', { n, status: last.status, body: last.json });
  check('o 429 sai com CORS (o front ve a mensagem)', last.headers.get('access-control-allow-origin') === 'http://localhost:5173', Object.fromEntries(last.headers));
  check('e com Retry-After', Number(last.headers.get('retry-after')) > 0, last.headers.get('retry-after'));
  const r = await call('GET', '/api/health');
  check('rotas fora da lista nao sao limitadas', r.status === 200);
}

const runner = FLAGS.has('--rate') ? rateLimit : main;
