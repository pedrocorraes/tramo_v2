'use strict';
// Bloco A: sessao e senha.
const { data, sleep } = require('../lib/http.cjs');

module.exports = async function blocoA(ctx) {
  const { http, mail, fx, R, opts, limite } = ctx;
  const { A, B } = fx;
  R.secao('A. Sessao e senha');
  const login = (email, senha) => http.call('POST', '/api/v1/auth/login', { email, password: senha });
  const me = (tok) => http.call('GET', '/api/v1/me', undefined, tok);
  const refresh = (rt) => http.call('POST', '/api/v1/auth/refresh', { refresh_token: rt });

  // A.1
  {
    const ctrl = await me(A.socio.token);
    const r = await me(A.socio.refresh);
    R.ok('A.1', 'Refresh token nao serve como acesso', ctrl.status === 200 && r.status === 401, `controle ${ctrl.status}, com o refresh ${r.status}`);
  }

  // A.2 (contas proprias do bloco A: o reuso de refresh e a troca de senha derrubam TODAS as sessoes da conta)
  {
    const s = data(await login(B.senha.email, B.senha.senha));
    const out = await http.call('POST', '/api/v1/auth/logout', { refresh_token: s.refresh_token }, s.access_token);
    const rf = await refresh(s.refresh_token);
    const ac = await me(s.access_token);
    R.ok('A.2', 'Sair encerra a sessao (refresh e access antigos recusados)', out.status === 200 && rf.status === 401 && ac.status === 401,
      `logout ${out.status}, refresh ${rf.status}, access ${ac.status}`);
  }

  // A.3
  {
    const c = B.senha;
    const s1 = data(await login(c.email, c.senha));
    const s2 = data(await login(c.email, c.senha));
    const nova = c.senha + 'X';
    const tr = await http.call('PUT', '/api/v1/me/password', { current_password: c.senha, new_password: nova }, s1.access_token);
    const novaSess = data(tr);
    const propria = novaSess && novaSess.access_token ? await me(novaSess.access_token) : { status: 0 };
    const outra = await me(s2.access_token);
    const outraRf = await refresh(s2.refresh_token);
    if (tr.status === 200) c.senha = nova;
    R.ok('A.3', 'Trocar a senha derruba as outras sessoes (a sessao nova funciona)', tr.status === 200 && outra.status === 401 && outraRf.status === 401 && propria.status === 200,
      `troca ${tr.status}, sessao nova ${propria.status}, outra sessao ${outra.status}/${outraRf.status}`);
    // efeito colateral: o outro aparelho tenta renovar com o refresh antigo, o servidor ve reuso e derruba tudo
    const depois = novaSess && novaSess.access_token ? await me(novaSess.access_token) : { status: 0 };
    if (depois.status === 401) {
      R.atencao('A.3c', 'Depois de trocar a senha, o refresh antigo de outro aparelho derruba tambem a sessao nova',
        'o servidor trata o refresh antigo como reuso e encerra todas as sessoes; seguro, mas quem trocou a senha cai assim que outro aparelho tentar renovar');
    } else R.add('A.3c', 'O refresh antigo de outro aparelho nao derruba a sessao nova', 'OK');
    const s3 = data(await login(c.email, c.senha));
    const errada = await http.call('PUT', '/api/v1/me/password', { current_password: 'nao-e-a-senha', new_password: 'Qualquer#123' }, s3 && s3.access_token);
    R.ok('A.3b', 'Trocar a senha exige a senha atual', errada.status >= 400 && errada.status < 500, `HTTP ${errada.status} ${errada.json && errada.json.code}`);
  }

  // A.4
  {
    const s = data(await login(B.senha.email, B.senha.senha));
    const r1 = await refresh(s.refresh_token);
    const novo = data(r1) && data(r1).refresh_token;
    const reuso = await refresh(s.refresh_token);
    const familia = await refresh(novo);
    R.ok('A.4', 'Reusar um refresh derruba a familia inteira', r1.status === 200 && reuso.status === 401 && familia.status === 401,
      `1a renovacao ${r1.status}, reuso ${reuso.status}, refresh novo depois do reuso ${familia.status}`);
  }

  // A.5 (limite por IP): so na rodada --rate, com o limite ligado
  if (limite === 0) R.pulado('A.5', 'Limite de tentativas por IP', 'a API esta com AUTH_IP_LIMIT=0; volte o limite e rode com --rate');

  // A.6 / A.7 / A.10
  {
    const c = B.bloq;
    const vistos = new Set();
    let barrada = null;
    for (let i = 0; i < 20 && !barrada; i++) {
      const x = await login(c.email, 'errada-' + i);
      if (x.status === 429) barrada = x;
    }
    const certa = await login(c.email, c.senha);
    R.ok('A.6', 'Senha errada repetida bloqueia a conta (ate a senha certa e recusada)',
      !!barrada && barrada.json && barrada.json.code === 'AUTH-004' && certa.status === 429,
      barrada ? `bloqueio ${barrada.json && barrada.json.code}, senha certa ${certa.status}` : 'nao bloqueou em 20 tentativas');
    R.ok('A.6b', 'A mensagem do bloqueio diz quando libera', !!barrada && /\d{1,2}[:h]\d{2}|minuto|hora/i.test((barrada.json && barrada.json.error) || ''),
      barrada && barrada.json && barrada.json.error);
    const outra = await login(A.gerente.email, A.gerente.senha);
    R.ok('A.7', 'O bloqueio de uma conta nao barra outra do mesmo IP', outra.status === 200, `outra conta ${outra.status}`);
    // o e-mail do bloqueio traz o link de redefinicao, que destranca
    const aviso = await mail.esperar(c.email, (s) => !/convidad|Confirme/i.test(s), vistos, 10000);
    const tok = mail.token(aviso);
    if (!tok) {
      R.falha('A.6c', 'O e-mail do bloqueio traz o link que destranca', aviso ? 'e-mail sem link: ' + aviso.Subject : 'nenhum e-mail chegou');
    } else {
      const nova = c.senha + 'Y';
      const rs = await http.call('POST', '/api/v1/auth/reset-password', { token: tok, password: nova });
      const depois = await login(c.email, nova);
      if (rs.status === 200) c.senha = nova;
      R.ok('A.6c', 'O link do e-mail do bloqueio destranca a conta', rs.status === 200 && depois.status === 200, `redefinir ${rs.status}, login ${depois.status}`);
      const de2 = await http.call('POST', '/api/v1/auth/reset-password', { token: tok, password: 'Outra#Senha99' });
      R.ok('A.10', 'Link de redefinicao vale uma vez so', de2.status === 400 && de2.json && de2.json.code === 'AUTH-TOKEN-INVALID', `reuso ${de2.status} ${de2.json && de2.json.code}`);
    }
  }

  // A.8
  {
    const email = fx.email('confirma');
    const vistos = new Set();
    await http.call('POST', '/api/v1/auth/register', { email, password: fx.SENHA, name: 'Confirma Seg' });
    const m = await mail.esperar(email, 'Confirme', vistos);
    const tok = mail.token(m);
    const sem = await http.call('POST', '/api/v1/auth/verify-email', { token: tok });
    const errada = await http.call('POST', '/api/v1/auth/verify-email', { token: tok, password: 'nao-e-ela' });
    const certa = await http.call('POST', '/api/v1/auth/verify-email', { token: tok, password: fx.SENHA });
    R.ok('A.8', 'Confirmar o e-mail pede a senha do cadastro; senha errada nao gasta o link',
      sem.json && sem.json.code === 'AUTH-CONFIRM-PASSWORD' && errada.json && errada.json.code === 'AUTH-WRONG-PASSWORD' && certa.status === 200,
      `sem senha ${sem.json && sem.json.code}, errada ${errada.json && errada.json.code}, certa ${certa.status}`);
  }

  // A.9 (convite tomado antes da confirmacao): espera 61 s pela trava de reenvio
  if (opts.rapido) {
    R.pulado('A.9', 'Convite nao e tomado por quem se cadastrou antes', 'rodada --rapido (o teste espera 61 s)');
  } else {
    const alvoEmail = fx.email('convidado-b');
    const vistos = new Set();
    let r = await http.call('POST', '/api/v1/team/invitations', { email: alvoEmail, role: 'team', full_name: 'Convidado B Seg' }, B.socio.token);
    const conv = r.status;
    await http.call('POST', '/api/v1/auth/register', { email: alvoEmail, password: 'Atacante#999', name: 'Atacante' });
    const m1 = await mail.esperar(alvoEmail, 'Confirme', vistos);
    const c1 = await http.call('POST', '/api/v1/auth/verify-email', { token: mail.token(m1), password: fx.SENHA });
    await sleep(61000);
    await http.call('POST', '/api/v1/auth/register', { email: alvoEmail, password: fx.SENHA, name: 'Convidado B Seg' });
    const m2 = await mail.esperar(alvoEmail, 'Confirme', vistos);
    const antigo = await http.call('POST', '/api/v1/auth/verify-email', { token: mail.token(m1), password: 'Atacante#999' });
    const atacante = await http.call('POST', '/api/v1/auth/verify-email', { token: mail.token(m2), password: 'Atacante#999' });
    const dono = await http.call('POST', '/api/v1/auth/verify-email', { token: mail.token(m2), password: fx.SENHA });
    const entraAtacante = await login(alvoEmail, 'Atacante#999');
    const entraDono = await login(alvoEmail, fx.SENHA);
    const perfil = entraDono.status === 200 ? data(await me(data(entraDono).access_token)) : null;
    const certo = conv === 201 && c1.json && c1.json.code === 'AUTH-WRONG-PASSWORD' && antigo.status === 400 && atacante.json && atacante.json.code === 'AUTH-WRONG-PASSWORD'
      && dono.status === 200 && entraAtacante.status === 401 && perfil && perfil.user.office_id === B.socio.office && perfil.user.role === 'team';
    R.ok('A.9', 'Convite nao e tomado por quem se cadastrou antes (S13)', certo,
      `convite ${conv}; convidado no link do atacante ${c1.json && c1.json.code}; link antigo ${antigo.status}; senha do atacante ${atacante.json && atacante.json.code}; convidado ${dono.status}; atacante entra ${entraAtacante.status}; papel ${perfil && perfil.user.role}`);
  }

  // A.11
  {
    const c = B.arq;
    const antes = await me(c.token);
    const arq = await http.call('POST', `/api/v1/team/members/${c.id}/archive`, {}, B.socio.token);
    const depois = await me(c.token);
    const rf = await refresh(c.refresh);
    const entra = await login(c.email, c.senha);
    R.ok('A.11', 'Pessoa arquivada perde o acesso na hora', antes.status === 200 && arq.status === 200 && depois.status === 401 && rf.status === 401 && entra.status !== 200,
      `antes ${antes.status}, arquivar ${arq.status}, access ${depois.status}, refresh ${rf.status}, login ${entra.status}`);
  }

  R.manual('A.12', 'Senha migrada com custo antigo e regravada', 'precisa de conta migrada do Supabase (ensaio da migracao); fazer no ensaio da Fase 4 (docs/PENDENCIAS.md)');

  // os blocos seguintes usam o Socio B: sessao nova, por garantia
  await fx.entrar(B.socio);
};

// A.5 sozinho, para a rodada com o limite ligado (--rate)
module.exports.limite = async function rodadaLimite(ctx) {
  const { http, R, limite } = ctx;
  R.secao('A.5 Limite por IP');
  if (!limite) { R.falha('A.5', 'Limite de tentativas por IP', 'a API esta com AUTH_IP_LIMIT=0: volte ao normal antes do --rate'); return; }
  const res = [];
  for (let i = 0; i <= limite; i++) res.push(await http.call('POST', '/api/v1/auth/forgot-password', { email: 'ninguem.seg@exemplo.com' }, undefined, { Origin: 'http://localhost:5173' }));
  const ultimo = res[res.length - 1];
  const antes = res.slice(0, -1).every((x) => x.status === 200);
  R.ok('A.5', `Limite por IP: ${limite} pedidos passam, o seguinte recebe 429 com Retry-After e CORS`,
    antes && ultimo.status === 429 && ultimo.json && ultimo.json.code === 'RATE-LIMIT' && !!ultimo.headers.get('retry-after') && !!ultimo.headers.get('access-control-allow-origin'),
    `ultimo ${ultimo.status} ${ultimo.json && ultimo.json.code}, retry-after ${ultimo.headers.get('retry-after')}, CORS ${ultimo.headers.get('access-control-allow-origin')}`);
  const login = await http.call('POST', '/api/v1/auth/login', { email: 'ninguem.seg@exemplo.com', password: 'x' });
  R.ok('A.5b', 'O login tem contador proprio (nao foi barrado pelo esqueci-a-senha)', login.status === 401, `login ${login.status}`);
};
