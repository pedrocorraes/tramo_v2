'use strict';
/*
 * Painel de auditoria do Tramo. JavaScript puro, sem build.
 *
 * Regra de seguranca: TUDO o que aparece aqui veio do log da API, e parte disso pode ter sido escrito por quem chamou a
 * API (caminho, User-Agent, mensagens). Por isso o texto entra sempre por textContent (funcao el), nunca por innerHTML.
 *
 * Horarios: a API do painel trabalha em ms UTC; a tela mostra no horario de Brasilia (America/Sao_Paulo). O Brasil nao
 * tem horario de verao desde 2019, entao o campo "personalizado" converte com UTC-3 fixo.
 */
(function () {
  const TZ = 'America/Sao_Paulo';
  const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;
  const fmtDateTime = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  const fmtTime = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const fmtDay = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' });

  const state = { tab: 'errors', reqCursor: null, slowMs: 2000 };

  // ---------- utilitarios ----------
  function $(id) { return document.getElementById(id); }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const c of [].concat(children || [])) {
      if (c === null || c === undefined || c === false) continue;
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function when(ms) {
    if (!ms) return '';
    return fmtDateTime.format(new Date(ms));
  }

  function utcTitle(ms) { return ms ? new Date(ms).toISOString().replace('T', ' ').replace('Z', ' UTC') : ''; }

  function dur(ms) {
    if (ms === null || ms === undefined || ms === '') return '';
    const n = Number(ms);
    if (n >= 60000) return (n / 60000).toFixed(1).replace('.', ',') + ' min';
    if (n >= 1000) return (n / 1000).toFixed(1).replace('.', ',') + ' s';
    return n + ' ms';
  }

  function shortId(id) { return id ? String(id).slice(0, 8) : ''; }

  function statusClass(st) { return 'st st-' + String(st || '0').charAt(0); }

  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copiado'), () => toast('Não foi possível copiar'));
  }

  // ---------- API do painel ----------
  async function api(path, options) {
    const opts = Object.assign({ method: 'GET', headers: {} }, options || {});
    opts.headers['X-Audit'] = '1';
    if (opts.body && typeof opts.body !== 'string') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    opts.credentials = 'same-origin';
    let res;
    try {
      res = await fetch('api/' + path, opts);
    } catch (e) {
      throw new Error('Sem conexão com o painel');
    }
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    if (res.status === 401 && path !== 'login') {
      showLogin();
      throw new Error('Sessão encerrada');
    }
    if (!res.ok || !json || json.success !== true) {
      throw new Error((json && json.error) || ('Erro ' + res.status));
    }
    return json.data;
  }

  function windowParams() {
    const sel = $('period').value;
    let to = Date.now();
    let from = to - Number(sel);
    if (sel === 'custom') {
      const f = $('from').value;
      const t = $('to').value;
      // datetime-local vem sem fuso: e horario de Brasilia (UTC-3)
      from = f ? Date.parse(f + ':00Z') + BRT_OFFSET_MS : to - 86400000;
      to = t ? Date.parse(t + ':00Z') + BRT_OFFSET_MS : to;
    }
    return { from: Math.round(from), to: Math.round(to) };
  }

  function qs(obj) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(obj)) if (v !== '' && v !== null && v !== undefined) p.set(k, v);
    return p.toString();
  }

  // ---------- login ----------
  function showLogin(msg) {
    $('app').hidden = true;
    $('drawer').hidden = true;
    $('login').hidden = false;
    $('login-msg').textContent = msg || '';
    $('login-user').focus();
  }

  async function start() {
    try {
      const me = await api('me');
      $('who').textContent = me.username;
      state.me = me.username;
      $('login').hidden = true;
      $('app').hidden = false;
      const st = await api('status');
      state.slowMs = st.slow_ms || 2000;
      state.env = st.environment || '';
      $('env-badge').textContent = st.environment || '';
      const fromHash = (location.hash || '').replace('#', '');
      if (fromHash.startsWith('req=')) {
        openRequest(fromHash.slice(4));
      }
      selectTab(['errors', 'requests', 'latency', 'events', 'status'].includes(fromHash) ? fromHash : 'errors');
    } catch (e) {
      if (!$('login').hidden) return;
      showLogin(e.message === 'Sessão encerrada' ? '' : e.message);
    }
  }

  $('login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('login-msg').textContent = '';
    try {
      await api('login', { method: 'POST', body: { username: $('login-user').value, password: $('login-pass').value } });
      $('login-pass').value = '';
      start();
    } catch (e) {
      $('login-msg').textContent = e.message;
    }
  });

  $('logout').addEventListener('click', async () => {
    try { await api('logout', { method: 'POST' }); } catch (e) { /* ja saiu */ }
    showLogin();
  });

  // ---------- abas ----------
  function selectTab(name) {
    state.tab = name;
    for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('active', b.dataset.tab === name);
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== 'tab-' + name;
    if (!location.hash.startsWith('#req=')) history.replaceState(null, '', '#' + name);
    loadTab();
  }

  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => selectTab(b.dataset.tab));

  function loadTab() {
    const map = { errors: loadErrors, requests: () => loadRequests(false), latency: loadLatency, events: loadEvents, status: loadStatus };
    (map[state.tab] || loadErrors)().catch((e) => toast(e.message));
  }

  $('period').addEventListener('change', () => {
    $('custom-range').hidden = $('period').value !== 'custom';
    if ($('period').value !== 'custom') loadTab();
  });
  $('from').addEventListener('change', loadTab);
  $('to').addEventListener('change', loadTab);
  $('refresh').addEventListener('click', loadTab);

  // ---------- busca por codigo ----------
  $('search-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const code = $('search-code').value.trim().toLowerCase().replace(/[^0-9a-z-]/g, '');
    if (code.length < 8) { toast('Informe pelo menos os 8 primeiros caracteres do código'); return; }
    openRequest(code);
  });

  // ---------- Erros ----------
  async function loadErrors() {
    const data = await api('errors?' + qs(windowParams()));
    const body = document.querySelector('#errors-table tbody');
    clear(body);
    document.querySelector('#tab-errors .empty').hidden = data.length > 0;
    for (const g of data) {
      const tr = el('tr', { tabindex: '0', onclick: () => openGroup(g.fingerprint), onkeydown: (e) => { if (e.key === 'Enter') openGroup(g.fingerprint); } }, [
        el('td', { title: utcTitle(g.last_in_window), text: when(g.last_in_window) }),
        el('td', { class: 'mono', text: g.route || '-' }),
        el('td', { class: statusClass(g.status), text: g.status || '' }),
        el('td', { class: 'mono', text: g.sqlstate || '' }),
        el('td', { class: 'wrap', text: (g.error_class ? g.error_class + ': ' : '') + (g.message_norm || '') }),
        el('td', { class: 'num', text: g.count_window }),
        el('td', { class: 'num', text: g.users }),
        el('td', { class: 'num', text: g.count_total })
      ]);
      body.appendChild(tr);
    }
  }

  async function openGroup(fp) {
    const data = await api('errors/' + encodeURIComponent(fp)).catch((e) => { toast(e.message); return null; });
    if (!data || !data.group) return;
    const g = data.group;
    const box = el('div');
    box.appendChild(el('dl', { class: 'kv' }, [
      el('dt', { text: 'Rota' }), el('dd', { class: 'mono', text: g.route || '-' }),
      el('dt', { text: 'Status' }), el('dd', { text: g.status }),
      el('dt', { text: 'SQLSTATE' }), el('dd', { class: 'mono', text: g.sqlstate || '-' }),
      el('dt', { text: 'Erro' }), el('dd', { text: (g.error_class || '') + ' ' + (g.message_norm || '') }),
      el('dt', { text: 'Primeira vez' }), el('dd', { text: when(g.first_seen) }),
      el('dt', { text: 'Última vez' }), el('dd', { text: when(g.last_seen) }),
      el('dt', { text: 'Ocorrências (total)' }), el('dd', { text: g.count_total })
    ]));
    box.appendChild(el('h2', { text: 'Últimas ocorrências' }));
    const list = el('ul', { class: 'timeline' });
    for (const ev of data.events) {
      list.appendChild(el('li', null, [
        el('div', { class: 'tl-head' }, [
          el('span', { title: utcTitle(ev.ts), text: when(ev.ts) }),
          ev.request_id ? el('button', { type: 'button', class: 'link mono', text: 'abrir requisição ' + shortId(ev.request_id), onclick: () => openRequest(ev.request_id) }) : null,
          ev.user_id ? el('span', { class: 'muted mono', text: 'usuário ' + ev.user_id }) : null
        ]),
        diagnosis(ev.raw),
        jsonBlock(ev.raw)
      ]));
    }
    box.appendChild(list);
    box.insertBefore(exportBar(() => exportGroup(data)), box.firstChild);
    openDrawer('Grupo de erro', box);
  }

  // ---------- Requisicoes ----------
  function requestFilters() {
    return {
      status: $('f-status').value,
      route: $('f-route').value.trim(),
      user: $('f-user').value.trim(),
      min_ms: $('f-min').value
    };
  }

  async function loadRequests(more) {
    const params = Object.assign(windowParams(), requestFilters(), { limit: 100 });
    if (more && state.reqCursor) Object.assign(params, state.reqCursor);
    const data = await api('requests?' + qs(params));
    const body = document.querySelector('#req-table tbody');
    if (!more) clear(body);
    document.querySelector('#tab-requests .empty').hidden = more || data.length > 0;
    for (const r of data) body.appendChild(requestRow(r));
    const last = data[data.length - 1];
    state.reqCursor = last ? { before_ts: last.ts_end, before_id: last.id } : null;
    $('req-more').hidden = data.length < 100;
  }

  function requestRow(r) {
    const slow = r.duration_ms >= state.slowMs;
    return el('tr', { tabindex: '0', onclick: () => openRequest(r.request_id), onkeydown: (e) => { if (e.key === 'Enter') openRequest(r.request_id); } }, [
      el('td', { title: utcTitle(r.ts_end), text: when(r.ts_end) }),
      el('td', { class: statusClass(r.status), text: r.status }),
      el('td', { text: r.method }),
      el('td', { class: 'mono wrap', text: r.path, title: r.route || '' }),
      el('td', { class: 'num' + (slow ? ' slow' : ''), text: dur(r.duration_ms) }),
      el('td', { class: 'num', text: dur(r.db_ms) }),
      el('td', { class: 'num', text: dur(r.redis_ms + r.redis_lock_wait_ms) }),
      el('td', { class: 'num', text: r.gate_wait_ms > 50 ? dur(r.gate_wait_ms) : '' }),
      el('td', { class: 'mono', text: shortId(r.user_id) }),
      el('td', { class: 'mono', text: shortId(r.request_id) })
    ]);
  }

  $('req-filter').addEventListener('submit', (ev) => { ev.preventDefault(); loadRequests(false).catch((e) => toast(e.message)); });
  $('req-more').addEventListener('click', () => loadRequests(true).catch((e) => toast(e.message)));

  async function openRequest(id) {
    const data = await api('requests/' + encodeURIComponent(id)).catch((e) => { toast(e.message); return null; });
    if (!data) return;
    history.replaceState(null, '', '#req=' + id);
    const box = el('div');
    if (data.requests.length === 0 && data.events.length === 0) {
      box.appendChild(el('p', { class: 'muted', text: 'Nada encontrado com o código ' + id + '. Se o erro aconteceu há pouco, aguarde alguns segundos (a leitura do log roda a cada segundo). Se o código veio de um erro de rede no navegador, o pedido pode não ter chegado à API.' }));
    }
    if (data.requests.length > 1) {
      box.appendChild(el('p', { class: 'muted', text: data.requests.length + ' requisições começam com esse código. Mostrando todas.' }));
    }
    for (const r of data.requests) {
      box.appendChild(el('dl', { class: 'kv' }, [
        el('dt', { text: 'Quando' }), el('dd', { title: utcTitle(r.ts_end), text: when(r.ts_start) + ' → ' + when(r.ts_end) }),
        el('dt', { text: 'Pedido' }), el('dd', { class: 'mono', text: r.method + ' ' + r.path }),
        el('dt', { text: 'Rota (código)' }), el('dd', { class: 'mono', text: r.route || '-' }),
        el('dt', { text: 'Resposta' }), el('dd', { class: statusClass(r.status), text: r.status + (r.code ? ' ' + r.code : '') + (r.error_message ? ' — ' + r.error_message : '') }),
        el('dt', { text: 'Tempo total' }), el('dd', { text: dur(r.duration_ms) }),
        el('dt', { text: 'Espera no portão' }), el('dd', { text: dur(r.gate_wait_ms) }),
        el('dt', { text: 'Banco (pool)' }), el('dd', { text: dur(r.db_ms) + ' (esperando conexão: ' + dur(r.db_acquire_ms) + ')' }),
        el('dt', { text: 'Redis' }), el('dd', { text: dur(r.redis_ms) + ' (esperando a trava: ' + dur(r.redis_lock_wait_ms) + ')' }),
        el('dt', { text: 'Usuário' }), el('dd', { class: 'mono', text: r.user_id || '(sem login)' }),
        el('dt', { text: 'IP' }), el('dd', { class: 'mono', text: r.ip || '' }),
        el('dt', { text: 'Navegador' }), el('dd', { class: 'muted', text: r.ua || '' }),
        el('dt', { text: 'Código' }), el('dd', null, [el('span', { class: 'mono', text: r.request_id + ' ' }), el('button', { type: 'button', class: 'link copy', text: 'copiar', onclick: () => copy(r.request_id) })])
      ]));
    }
    if (data.events.length) {
      box.appendChild(el('h2', { text: 'O que o servidor registrou' }));
      const list = el('ul', { class: 'timeline' });
      for (const ev of data.events) {
        list.appendChild(el('li', null, [
          el('div', { class: 'tl-head' }, [
            el('span', { title: utcTitle(ev.ts), text: when(ev.ts) }),
            el('span', { class: 'lv-' + ev.level, text: ev.level }),
            el('span', { class: 'mono', text: ev.kind }),
            el('span', { text: ev.message })
          ]),
          diagnosis(ev.raw),
          jsonBlock(ev.raw)
        ]));
      }
      box.appendChild(list);
    }
    if (data.requests.length || data.events.length) box.insertBefore(exportBar(() => exportRequest(id, data)), box.firstChild);
    openDrawer('Requisição ' + shortId(id), box);
  }

  // Resumo do erro do banco (o que interessa no 500): mensagem, tabela/constraint e onde (funcao/linha do gatilho).
  function diagnosis(raw) {
    if (!raw || typeof raw !== 'object' || !raw.context) return null;
    const c = raw.context;
    const pg = c.pg || {};
    const fd = c.fd || {};
    const lines = [];
    if (c.error_class || c.error_message) lines.push(['Erro', (c.error_class || '') + ': ' + (c.error_message || '')]);
    if (pg.sqlstate) lines.push(['SQLSTATE', pg.sqlstate + (pg.severity ? ' (' + pg.severity + ')' : '')]);
    if (pg.detail) lines.push(['Detalhe', pg.detail]);
    if (pg.hint) lines.push(['Dica do banco', pg.hint]);
    if (pg.table || pg.column || pg.constraint) lines.push(['Tabela / coluna / constraint', [pg.schema, pg.table].filter(Boolean).join('.') + ' / ' + (pg.column || '-') + ' / ' + (pg.constraint || '-')]);
    if (pg.where) lines.push(['Onde (função / gatilho)', pg.where]);
    if (fd.sql) lines.push(['SQL', fd.sql]);
    if (c.body) lines.push(['Corpo (forma)', JSON.stringify(c.body)]);
    if (c.stage) lines.push(['Preso em', c.stage + ' há ' + dur(c.elapsed_ms)]);
    if (c.failure) lines.push(['Falha', c.failure]);
    if (c.user_id_unverified) lines.push(['Usuário (do token, não verificado)', c.user_id_unverified]);
    if (!lines.length) return null;
    const box = el('div', { class: 'callout' });
    for (const [k, v] of lines) box.appendChild(el('div', null, [el('b', { text: k }), el('span', { class: 'mono', text: v })]));
    return box;
  }

  function jsonBlock(raw) {
    const text = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
    const wrap = el('details');
    wrap.appendChild(el('summary', { class: 'muted', text: 'linha completa do log' }));
    wrap.appendChild(el('button', { type: 'button', class: 'link copy', text: 'copiar', onclick: () => copy(text) }));
    wrap.appendChild(el('pre', { class: 'json', text: text }));
    return wrap;
  }

  // ---------- arquivo para analise com IA ----------
  // Um .md com o contexto do sistema, o resumo, o diagnostico e a linha do tempo, pronto para anexar numa conversa com
  // uma IA. O log ja vem sem valores digitados (forma do corpo, DETAIL com ***); aqui ainda saem o IP e o navegador.

  const AI_CONTEXT = [
    '## Contexto do sistema (para quem vai analisar)',
    '',
    '- **Tramo:** sistema de gestão para escritórios de arquitetura. Front em React; API em **Delphi** (DMVCFramework + FireDAC) sobre **PostgreSQL 17**; sessões e limites no **Redis**; tudo em Docker numa VPS (homologação e produção separadas).',
    '- **Cada requisição** passa por um portão de concorrência (fila quando o pool de conexões está cheio; 503 depois de 10 s) e roda no banco numa transação **como o usuário** (`SET LOCAL ROLE authenticated` + o id do token). Por isso valem as políticas de linha (RLS) e os gatilhos do banco (guardas de regra de negócio).',
    '- **Erro devolvido ao cliente:** `{ success: false, error, code, request_id }`. Recusas conhecidas viram 4xx com mensagem (42501 → 403, 23505/23503 → 409, 23514/P0001 → 422). **500 "Erro interno" (code INTERNAL)** = exceção sem tradução; a causa está no evento `"Erro nao tratado"` da mesma requisição (classe, mensagem, SQLSTATE, tabela, constraint, `where` = função/linha do gatilho, o SQL e a forma do corpo).',
    '- **Tempos na linha de acesso (ms):** `duration_ms` total; `gate_wait_ms` fila do portão; `db_acquire_ms` espera por conexão do pool; `db_ms` tempo dentro da transação; `redis_ms` comandos no Redis; `redis_lock_wait_ms` espera pela trava da conexão única do Redis.',
    '- **Pedido preso** (evento `inflight`): o campo `stage` diz onde está parado (`gate`, `auth`, `db-acquire`, `db`, `db-commit`, `redis-lock`, `redis-cmd`, `render`).',
    '- **Privacidade:** o log não guarda valores digitados. O corpo vem só como forma (tipo e tamanho; uuids ficam com valor); o DETAIL do Postgres vem com os valores trocados por `***`; IP e navegador foram tirados deste arquivo.',
    '- **Horários:** no JSON estão em UTC (`timestamp` ISO ou `ts` em ms desde 1970). Horário de Brasília = UTC−3.',
    ''
  ].join('\n');

  // Copia sem os campos de rede/navegador (nao ajudam a analise e identificam a pessoa).
  function stripPersonal(value) {
    if (Array.isArray(value)) return value.map(stripPersonal);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (k === 'ip' || k === 'ua') continue;
        out[k] = stripPersonal(v);
      }
      return out;
    }
    return value;
  }

  function stamp() {
    // 2026-12-06_1734 no horario de Brasilia (para o nome do arquivo)
    const d = new Date(Date.now() - BRT_OFFSET_MS).toISOString();
    return d.slice(0, 10) + '_' + d.slice(11, 13) + d.slice(14, 16);
  }

  function header(title) {
    return [
      '# ' + title,
      '',
      `Gerado pelo painel de auditoria do Tramo em ${when(Date.now())} (horário de Brasília) por ${state.me || '?'}` +
        (state.env ? ` · ambiente: ${state.env}` : '') + '.',
      '',
      '> **Como usar:** anexe ou cole este arquivo numa conversa com uma IA e peça a análise. A pergunta está no fim.',
      '',
      AI_CONTEXT
    ].join('\n');
  }

  function jsonFence(value) {
    return '```json\n' + JSON.stringify(stripPersonal(value), null, 2) + '\n```\n';
  }

  // Resumo do diagnostico em texto (o mesmo que a gaveta mostra), para a IA ler sem garimpar o JSON.
  function diagnosisText(raw) {
    if (!raw || typeof raw !== 'object' || !raw.context) return '';
    const c = raw.context;
    const pg = c.pg || {};
    const fd = c.fd || {};
    const lines = [];
    if (c.error_class || c.error_message) lines.push(`- **Erro:** ${c.error_class || ''}: ${c.error_message || ''}`);
    if (pg.sqlstate) lines.push(`- **SQLSTATE:** ${pg.sqlstate}${pg.severity ? ' (' + pg.severity + ')' : ''}`);
    if (pg.detail) lines.push(`- **Detalhe:** ${pg.detail}`);
    if (pg.hint) lines.push(`- **Dica do banco:** ${pg.hint}`);
    if (pg.table || pg.constraint || pg.column) lines.push(`- **Tabela / coluna / constraint:** ${[pg.schema, pg.table].filter(Boolean).join('.') || '-'} / ${pg.column || '-'} / ${pg.constraint || '-'}`);
    if (pg.where) lines.push('- **Onde (função / gatilho):**\n\n```\n' + pg.where + '\n```');
    if (fd.sql) lines.push('- **SQL:**\n\n```sql\n' + fd.sql + '\n```');
    if (c.body) lines.push('- **Corpo (forma):** `' + JSON.stringify(c.body) + '`');
    if (c.stage) lines.push(`- **Preso em:** ${c.stage} há ${dur(c.elapsed_ms)}`);
    if (c.failure) lines.push(`- **Falha:** ${c.failure}`);
    if (c.user_id_unverified) lines.push(`- **Usuário (do token, não verificado):** ${c.user_id_unverified}`);
    return lines.join('\n');
  }

  function requestTable(rows) {
    if (!rows.length) return '_Nenhuma linha de acesso com este código._\n';
    const out = ['| Quando (Brasília) | Pedido | Rota | Resposta | Total | Fila | Banco (espera conexão) | Redis (espera trava) | Usuário (id) | Código |',
      '|---|---|---|---|---|---|---|---|---|---|'];
    for (const r of rows) {
      out.push(`| ${when(r.ts_end)} | ${r.method} ${r.path} | ${r.route || '-'} | ${r.status}${r.code ? ' ' + r.code : ''}${r.error_message ? ' — ' + r.error_message : ''} | ${dur(r.duration_ms)} | ${dur(r.gate_wait_ms)} | ${dur(r.db_ms)} (${dur(r.db_acquire_ms)}) | ${dur(r.redis_ms)} (${dur(r.redis_lock_wait_ms)}) | ${r.user_id || '-'} | ${r.request_id} |`);
    }
    return out.join('\n') + '\n';
  }

  function eventsSection(events) {
    if (!events.length) return '_Nenhum evento registrado._\n';
    const parts = [];
    for (const ev of events) {
      parts.push(`### ${when(ev.ts)} · ${ev.level} · ${ev.kind} · ${ev.message || ''}`);
      const d = diagnosisText(ev.raw);
      if (d) parts.push('', d);
      parts.push('', jsonFence(ev.raw));
    }
    return parts.join('\n');
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    toast('Arquivo gerado: ' + name);
  }

  function exportBar(onClick) {
    return el('div', { class: 'export-bar' }, [
      el('button', { type: 'button', class: 'secondary', text: 'Baixar para análise com IA', onclick: onClick }),
      el('span', { class: 'muted', text: 'arquivo .md com o contexto, o diagnóstico e a pergunta; sem IP e sem navegador' })
    ]);
  }

  function exportRequest(id, data) {
    const text = [
      header('Análise de requisição — código ' + id),
      '## O que aconteceu',
      '',
      requestTable(data.requests),
      '## O que o servidor registrou (em ordem)',
      '',
      eventsSection(data.events),
      '## Pergunta',
      '',
      'Com base nos dados acima: (1) qual a causa mais provável do problema? (2) é erro de código da API, do banco (gatilho, constraint, política), de dados, de configuração ou de infraestrutura (Redis, pool, rede)? (3) onde olhar e como corrigir? (4) como testar que ficou resolvido?',
      ''
    ].join('\n');
    download(`tramo-requisicao-${shortId(id)}-${stamp()}.md`, text);
  }

  function exportGroup(data) {
    const g = data.group;
    const text = [
      header('Análise de grupo de erro — ' + (g.route || 'sem rota')),
      '## O grupo',
      '',
      `- **Rota:** ${g.route || '-'}`,
      `- **Status:** ${g.status} · **SQLSTATE:** ${g.sqlstate || '-'} · **Classe:** ${g.error_class || '-'}`,
      `- **Mensagem (normalizada):** ${g.message_norm || '-'}`,
      `- **Primeira vez:** ${when(g.first_seen)} · **Última vez:** ${when(g.last_seen)} · **Ocorrências:** ${g.count_total}`,
      '',
      `## Últimas ocorrências (${data.events.length})`,
      '',
      eventsSection(data.events),
      '## Pergunta',
      '',
      'Este erro se repete. (1) Qual a causa mais provável? (2) As ocorrências têm algo em comum (mesmo usuário, mesmos ids no corpo, mesmo horário)? (3) Onde olhar e como corrigir? (4) Como testar?',
      ''
    ].join('\n');
    download(`tramo-grupo-erro-${(g.fingerprint || '').slice(0, 8)}-${stamp()}.md`, text);
  }

  async function exportPeriod() {
    const w = windowParams();
    try {
      const [errors, lat, events, status] = await Promise.all([
        api('errors?' + qs(w)),
        api('latency?' + qs(w)),
        api('events?' + qs(Object.assign({}, w, { level: 'warn', limit: 150 }))),
        api('status')
      ]);
      const totals = lat.series.reduce((a, s) => ({ total: a.total + s.total, e5: a.e5 + s.e5xx, e503: a.e503 + s.e503, slow: a.slow + s.slow }), { total: 0, e5: 0, e503: 0, slow: 0 });
      const sig = lat.signals.reduce((a, s) => ({ inflight: a.inflight + s.inflight, redis: a.redis + s.redis, gate: a.gate + s.gate, errors: a.errors + s.errors }), { inflight: 0, redis: 0, gate: 0, errors: 0 });
      const groupLines = errors.length
        ? ['| Última vez | Rota | Status | SQLSTATE | Erro | No período | Pessoas |', '|---|---|---|---|---|---|---|']
          .concat(errors.map((g) => `| ${when(g.last_in_window)} | ${g.route || '-'} | ${g.status} | ${g.sqlstate || '-'} | ${(g.error_class ? g.error_class + ': ' : '') + (g.message_norm || '')} | ${g.count_window} | ${g.users} |`))
          .join('\n')
        : '_Nenhum erro no período._';
      const routeLines = lat.routes.length
        ? ['| Rota | Pedidos | Média | Máximo | Lentas | 5xx |', '|---|---|---|---|---|---|']
          .concat(lat.routes.map((r) => `| ${r.route} | ${r.count} | ${dur(r.avg_ms)} | ${dur(r.max_ms)} | ${r.slow} | ${r.e5xx} |`))
          .join('\n')
        : '_Sem requisições no período._';
      const text = [
        header('Resumo do período para análise'),
        '## Período',
        '',
        `De ${when(w.from)} até ${when(w.to)} (horário de Brasília).`,
        '',
        '## Números',
        '',
        `- Requisições: ${totals.total} · erro 5xx: ${totals.e5} (503 portão cheio: ${totals.e503}) · lentas (≥ ${dur(lat.slow_ms)}): ${totals.slow}`,
        `- Pedidos presos: ${sig.inflight} · avisos do Redis: ${sig.redis} · portão cheio: ${sig.gate} · erros não tratados: ${sig.errors}`,
        `- Coleta do log: ${status.ingest_ok ? 'em dia' : 'COM PROBLEMA'}; lacunas na leitura: ${status.gaps}`,
        '',
        '## Grupos de erro',
        '',
        groupLines,
        '',
        '## Rotas mais lentas (média)',
        '',
        routeLines,
        '',
        `## Avisos e erros (os ${events.length} mais recentes)`,
        '',
        eventsSection(events.slice().reverse()),
        '## Pergunta',
        '',
        'Com base neste período: (1) quais os problemas mais importantes, em ordem de gravidade? (2) há sinais de travamento (Redis, pool de conexões, banco) ou de erro de código? (3) o que investigar primeiro e como corrigir?',
        ''
      ].join('\n');
      download(`tramo-resumo-${stamp()}.md`, text);
    } catch (e) {
      toast(e.message);
    }
  }

  $('export-period').addEventListener('click', exportPeriod);

  // ---------- trocar senha ----------
  // As mesmas regras do servidor (AuditUsersU.PasswordProblem); o servidor confere de novo.
  function passwordRules(user, pw, current) {
    let run = 1;
    let repeated = false;
    for (let i = 1; i < pw.length; i++) {
      run = pw[i] === pw[i - 1] ? run + 1 : 1;
      if (run >= 4) repeated = true;
    }
    return [
      ['Pelo menos 12 caracteres', pw.length >= 12 && pw.length <= 128],
      ['Uma letra minúscula', /[a-z]/.test(pw)],
      ['Uma letra maiúscula', /[A-Z]/.test(pw)],
      ['Um número', /[0-9]/.test(pw)],
      ['Um símbolo (ex.: ! @ # $ %)', /[^A-Za-z0-9\s]/.test(pw)],
      ['Sem o nome do usuário', !(user && user.length >= 3 && pw.toLowerCase().includes(user.toLowerCase()))],
      ['Sem 4 caracteres iguais seguidos', pw.length > 0 && !repeated],
      ['Diferente da senha atual', pw.length > 0 && pw !== current]
    ];
  }

  function openChangePassword() {
    const msg = el('p', { class: 'error', role: 'alert' });
    const cur = el('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'pw-current' });
    const nw = el('input', { type: 'password', autocomplete: 'new-password', required: true, id: 'pw-new', maxlength: '128' });
    const conf = el('input', { type: 'password', autocomplete: 'new-password', required: true, id: 'pw-confirm', maxlength: '128' });
    const list = el('ul', { class: 'pw-rules', 'aria-live': 'polite' });
    const show = el('input', { type: 'checkbox', id: 'pw-show' });
    const submit = el('button', { type: 'submit', text: 'Trocar a senha', disabled: true });

    function refresh() {
      clear(list);
      const rules = passwordRules(state.me || '', nw.value, cur.value);
      rules.push(['As duas senhas novas iguais', nw.value.length > 0 && nw.value === conf.value]);
      let allOk = true;
      for (const [label, ok] of rules) {
        if (!ok) allOk = false;
        list.appendChild(el('li', { class: ok ? 'ok' : 'pending', text: (ok ? '✓ ' : '○ ') + label }));
      }
      submit.disabled = !(allOk && cur.value.length > 0);
    }

    for (const input of [cur, nw, conf]) input.addEventListener('input', refresh);
    show.addEventListener('change', () => {
      for (const input of [cur, nw, conf]) input.type = show.checked ? 'text' : 'password';
    });

    const form = el('form', { class: 'pw-form', autocomplete: 'off' }, [
      el('p', { class: 'muted', text: 'A senha nova vale a partir de agora. As outras sessões abertas com o seu usuário são encerradas; esta continua.' }),
      el('label', { for: 'pw-current', text: 'Senha atual' }), cur,
      el('label', { for: 'pw-new', text: 'Senha nova' }), nw,
      el('label', { for: 'pw-confirm', text: 'Repita a senha nova' }), conf,
      el('label', { class: 'pw-show', for: 'pw-show' }, [show, ' Mostrar as senhas']),
      list,
      submit,
      msg
    ]);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      msg.textContent = '';
      submit.disabled = true;
      try {
        await api('password', { method: 'POST', body: { current_password: cur.value, new_password: nw.value } });
        cur.value = ''; nw.value = ''; conf.value = '';
        closeDrawer();
        toast('Senha trocada');
      } catch (e) {
        msg.textContent = e.message;
        refresh();
      }
    });
    refresh();
    openDrawer('Trocar senha', form);
    cur.focus();
  }

  $('change-password').addEventListener('click', openChangePassword);

  // ---------- gaveta ----------
  function openDrawer(title, content) {
    $('drawer-title').textContent = title;
    const body = $('drawer-body');
    clear(body);
    body.appendChild(content);
    $('drawer').hidden = false;
    $('drawer-close').focus();
  }

  function closeDrawer() {
    $('drawer').hidden = true;
    if (location.hash.startsWith('#req=')) history.replaceState(null, '', '#' + state.tab);
  }

  $('drawer-close').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('drawer').hidden) closeDrawer(); });

  // ---------- Lentidao ----------
  async function loadLatency() {
    const w = windowParams();
    const data = await api('latency?' + qs(Object.assign({}, w, { route: $('lat-route').value.trim() })));
    state.slowMs = data.slow_ms || state.slowMs;
    drawBars($('lat-chart'), w, data.bucket_ms, data.series, (s) => {
      const busy = s.e503 || 0;
      const err = Math.max(0, (s.e5xx || 0) - busy);
      const slow = Math.max(0, Math.min((s.slow || 0), (s.total || 0) - err - busy));
      const ok = Math.max(0, (s.total || 0) - err - busy - slow);
      return [['bar-ok', ok], ['bar-slow', slow], ['bar-err', err], ['bar-busy', busy]];
    }, (s) => `${s.total} pedidos, ${s.slow} lentos, ${s.e5xx} com erro 5xx (${s.e503} de 503); média ${dur(s.avg_ms)}, máximo ${dur(s.max_ms)}`);
    drawBars($('sig-chart'), w, data.bucket_ms, data.signals, (s) => [['bar-busy', s.inflight || 0], ['bar-slow', s.redis || 0], ['bar-err', (s.gate || 0) + (s.errors || 0)]],
      (s) => `${s.inflight} pedidos presos, ${s.redis} avisos do Redis, ${s.gate} portão cheio, ${s.errors} erros não tratados`);
    const body = document.querySelector('#routes-table tbody');
    clear(body);
    for (const r of data.routes) {
      body.appendChild(el('tr', { onclick: () => { $('f-route').value = r.route; $('f-status').value = 'slow'; selectTab('requests'); } }, [
        el('td', { class: 'mono wrap', text: r.route }),
        el('td', { class: 'num', text: r.count }),
        el('td', { class: 'num' + (r.avg_ms >= state.slowMs ? ' slow' : ''), text: dur(r.avg_ms) }),
        el('td', { class: 'num', text: dur(r.max_ms) }),
        el('td', { class: 'num', text: r.slow }),
        el('td', { class: 'num', text: r.e5xx })
      ]));
    }
  }

  $('lat-filter').addEventListener('submit', (ev) => { ev.preventDefault(); loadLatency().catch((e) => toast(e.message)); });

  // Barras empilhadas em SVG feito a mao (sem biblioteca). Cada barra tem um <title> com o resumo.
  function drawBars(container, w, bucket, series, parts, describe) {
    clear(container);
    // Sem dados: so a mensagem, dentro da caixa (o grafico vazio ocupava a altura toda e a mensagem vazava por cima do
    // titulo seguinte).
    if (!series.length) {
      container.appendChild(el('p', { class: 'empty chart-empty', text: 'Sem dados no período.' }));
      return;
    }
    const NS = 'http://www.w3.org/2000/svg';
    const width = Math.max(320, container.clientWidth || 800);
    const height = container.clientHeight || 200;
    const padL = 34, padB = 18, padT = 6;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const span = Math.max(1, w.to - w.from);
    let max = 1;
    for (const s of series) {
      const sum = parts(s).reduce((a, p) => a + p[1], 0);
      if (sum > max) max = sum;
    }
    const plotH = height - padB - padT;
    const plotW = width - padL - 4;
    // grade e eixo y
    for (const frac of [0, 0.5, 1]) {
      const y = padT + plotH - plotH * frac;
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', padL); line.setAttribute('x2', width - 4);
      line.setAttribute('y1', y); line.setAttribute('y2', y);
      line.setAttribute('class', 'grid');
      svg.appendChild(line);
      const label = document.createElementNS(NS, 'text');
      label.setAttribute('x', padL - 4); label.setAttribute('y', y + 4);
      label.setAttribute('text-anchor', 'end'); label.setAttribute('class', 'axis');
      label.textContent = String(Math.round(max * frac));
      svg.appendChild(label);
    }
    const barW = Math.max(1.5, (bucket / span) * plotW - 1);
    for (const s of series) {
      const x = padL + ((s.t - w.from) / span) * plotW;
      if (x < padL - barW || x > width) continue;
      let y = padT + plotH;
      const g = document.createElementNS(NS, 'g');
      const title = document.createElementNS(NS, 'title');
      title.textContent = when(s.t) + ': ' + describe(s);
      g.appendChild(title);
      for (const [cls, val] of parts(s)) {
        if (!val) continue;
        const h = (val / max) * plotH;
        y -= h;
        const rect = document.createElementNS(NS, 'rect');
        rect.setAttribute('x', x.toFixed(1)); rect.setAttribute('y', y.toFixed(1));
        rect.setAttribute('width', barW.toFixed(1)); rect.setAttribute('height', Math.max(0.5, h).toFixed(1));
        rect.setAttribute('class', cls);
        g.appendChild(rect);
      }
      svg.appendChild(g);
    }
    // eixo x: 5 marcas
    const multiDay = span > 36 * 3600000;
    for (let i = 0; i <= 4; i++) {
      const t = w.from + (span * i) / 4;
      const label = document.createElementNS(NS, 'text');
      label.setAttribute('x', padL + (plotW * i) / 4);
      label.setAttribute('y', height - 4);
      label.setAttribute('text-anchor', i === 0 ? 'start' : i === 4 ? 'end' : 'middle');
      label.setAttribute('class', 'axis');
      label.textContent = (multiDay ? fmtDay.format(new Date(t)) + ' ' : '') + fmtTime.format(new Date(t));
      svg.appendChild(label);
    }
    container.appendChild(svg);
  }

  // ---------- Eventos ----------
  async function loadEvents() {
    const params = Object.assign(windowParams(), { kind: $('e-kind').value, level: $('e-level').value, limit: 300 });
    const data = await api('events?' + qs(params));
    const body = document.querySelector('#evt-table tbody');
    clear(body);
    document.querySelector('#tab-events .empty').hidden = data.length > 0;
    for (const ev of data) {
      body.appendChild(el('tr', { tabindex: '0', onclick: () => ev.request_id ? openRequest(ev.request_id) : openDrawer('Evento', el('div', null, [diagnosis(ev.raw), jsonBlock(ev.raw)])) }, [
        el('td', { title: utcTitle(ev.ts), text: when(ev.ts) }),
        el('td', { class: 'lv-' + ev.level, text: ev.level }),
        el('td', { class: 'mono', text: ev.kind }),
        el('td', { class: 'wrap', text: ev.message }),
        el('td', { class: 'mono', text: ev.route || '' }),
        el('td', { class: 'mono', text: shortId(ev.request_id) })
      ]));
    }
  }

  $('evt-filter').addEventListener('submit', (ev) => { ev.preventDefault(); loadEvents().catch((e) => toast(e.message)); });

  // ---------- Status ----------
  async function loadStatus() {
    const s = await api('status');
    const list = $('status-list');
    clear(list);
    const c = s.counts || {};
    const rows = [
      ['Coleta do log', s.ingest_ok ? 'em dia' : 'COM PROBLEMA'],
      ['Última linha lida', s.last_line_ts ? when(s.last_line_ts) + (s.lag_s !== undefined ? ` (há ${s.lag_s} s)` : '') : 'nenhuma ainda'],
      ['Arquivo atual', s.current_file || '-'],
      ['Arquivos de log vistos', s.files_seen],
      ['Linhas lidas desde o início do painel', s.lines_total],
      ['Lacunas na leitura', s.gaps],
      ['Último erro da coleta', s.last_error || '-'],
      ['Requisições guardadas', c.requests],
      ['Eventos guardados', c.events],
      ['Grupos de erro', c.error_groups],
      ['Requisição mais antiga', c.oldest_request ? when(c.oldest_request) : '-'],
      ['Tamanho do banco do painel', (s.db_bytes / 1048576).toFixed(1).replace('.', ',') + ' MB'],
      ['Guarda', `erros, lentas e avisos: ${s.retention_days} dias; o resto: ${s.retention_ok_days} dias`],
      ['Lenta a partir de', dur(s.slow_ms)],
      ['Ambiente', s.environment]
    ];
    for (const [k, v] of rows) {
      list.appendChild(el('dt', { text: k }));
      list.appendChild(el('dd', { text: v === undefined || v === null ? '-' : v }));
    }
  }

  start();
})();
