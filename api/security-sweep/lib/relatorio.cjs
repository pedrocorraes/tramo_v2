'use strict';
// Resultado dos testes: console, JSON e uma pagina HTML. Nada de token, senha ou hash entra aqui: so ids e codigos.
const fs = require('fs');
const path = require('path');

const ROTULO = { OK: 'OK', FALHA: 'Falha', ATENCAO: 'Atenção', MANUAL: 'Manual', PULADO: 'Pulado' };

function criar() {
  const itens = [];
  const achados = [];   // inconsistencias (bloco K): { id, titulo, gravidade, total, exemplos[] }
  function add(id, nome, status, detalhe) {
    const d = detalhe === undefined ? '' : (typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe));
    itens.push({ id, bloco: id.split('.')[0], nome, status, detalhe: limpar(d).slice(0, 600) });
    const marca = { OK: '  OK      ', FALHA: '  FALHA   ', ATENCAO: '  ATENCAO ', MANUAL: '  MANUAL  ', PULADO: '  PULADO  ' }[status];
    console.log(marca + id.padEnd(6) + nome + (d && status !== 'OK' ? '  -> ' + limpar(d).slice(0, 240) : ''));
  }
  const ok = (id, nome, cond, detalhe) => add(id, nome, cond ? 'OK' : 'FALHA', cond ? '' : detalhe);
  const r = {
    itens, achados, add, ok,
    falha: (id, nome, detalhe) => add(id, nome, 'FALHA', detalhe),
    atencao: (id, nome, detalhe) => add(id, nome, 'ATENCAO', detalhe),
    manual: (id, nome, motivo) => add(id, nome, 'MANUAL', motivo),
    pulado: (id, nome, motivo) => add(id, nome, 'PULADO', motivo),
    achado: (a) => achados.push(a),
    secao: (t) => console.log('\n== ' + t),
  };
  return r;
}

// Tira do texto qualquer coisa com cara de token (JWT), hash bcrypt ou assinatura de URL.
function limpar(s) {
  return String(s)
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/\$2[aby]\$\d\d\$[./A-Za-z0-9]{20,}/g, '[hash]')
    .replace(/([?&]s=)[0-9a-f]{20,}/gi, '$1[assinatura]')
    .replace(/\b[0-9a-f]{64}\b/gi, '[token]');
}

function resumo(r) {
  const c = { OK: 0, FALHA: 0, ATENCAO: 0, MANUAL: 0, PULADO: 0 };
  for (const i of r.itens) c[i.status]++;
  return c;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const BLOCOS = {
  A: 'Sessão e senha', B: 'Um escritório não vê o outro', C: 'Cada papel só vê e faz o que deve', D: 'Portal do cliente',
  E: 'Arquivos', F: 'Banco e API por dentro', K: 'Inconsistências nos dados', G: 'Cópia dos dados reais', H: 'Publicação na VPS', I: 'Rotina',
};

function html(r, meta) {
  const c = resumo(r);
  const total = r.itens.length || 1;
  const blocos = [...new Set(r.itens.map((i) => i.bloco))];
  const cartoes = blocos.map((b) => `
    <section><h2><span class="letra">${esc(b)}</span>${esc(BLOCOS[b] || b)}</h2>
      ${r.itens.filter((i) => i.bloco === b).map((i) => `
        <div class="item st-${i.status}"><span class="id">${esc(i.id)}</span><span class="nome">${esc(i.nome)}</span><span class="chip">${ROTULO[i.status]}</span>
        ${i.detalhe ? `<div class="det">${esc(i.detalhe)}</div>` : ''}</div>`).join('')}
    </section>`).join('');
  const tabela = r.achados.length ? `
    <section><h2><span class="letra">K</span>Inconsistências encontradas</h2>
      <div class="tabela"><table><thead><tr><th>Teste</th><th>O que</th><th>Gravidade</th><th>Linhas</th><th>Exemplos</th></tr></thead><tbody>
      ${r.achados.map((a) => `<tr><td>${esc(a.id)}</td><td>${esc(a.titulo)}</td><td class="g-${a.gravidade}">${ROTULO[a.gravidade]}</td><td class="n">${a.total}</td><td><code>${esc((a.exemplos || []).join('\n'))}</code></td></tr>`).join('')}
      </tbody></table></div></section>` : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Segurança Tramo · ${esc(meta.alvo)} · ${esc(meta.quando)}</title>
<style>
:root{--bg:#f5f7f8;--sf:#fff;--sf2:#eaeff2;--fg:#17262e;--fg2:#4a5d68;--ln:#d3dde3;--ac:#29495b;--ok:#1d7a4c;--oks:#dcf1e5;--bad:#b3261e;--bads:#f8e0dd;--att:#8a5a00;--atts:#fbeccc}
@media (prefers-color-scheme:dark){:root{--bg:#11191e;--sf:#18242b;--sf2:#213139;--fg:#e3ecf0;--fg2:#9fb3bd;--ln:#2d404a;--ac:#8fbdd3;--ok:#6fd3a0;--oks:#173528;--bad:#f2948b;--bads:#3d1f1c;--att:#f0c060;--atts:#3a2e12;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 "Segoe UI",system-ui,sans-serif}
main{max-width:900px;margin:0 auto;padding:32px max(16px,env(safe-area-inset-left))}
h1{font-size:26px;margin:4px 0 6px}h2{font-size:18px;margin:32px 0 10px;display:flex;gap:12px;align-items:baseline}
.letra{font-family:Consolas,monospace;color:var(--ac)}.meta{color:var(--fg2);font-size:13px}
.resumo{display:flex;flex-wrap:wrap;gap:8px 22px;align-items:center;background:var(--sf);border:1px solid var(--ln);border-radius:10px;padding:14px 16px;margin-top:16px}
.resumo b{font-size:22px;margin-right:4px;font-variant-numeric:tabular-nums}.barra{flex:1 1 200px;height:8px;border-radius:9px;background:var(--sf2);display:flex;overflow:hidden}
.barra span{height:100%}.item{background:var(--sf);border:1px solid var(--ln);border-left:4px solid var(--ln);border-radius:8px;padding:9px 12px;margin-bottom:6px;display:grid;grid-template-columns:auto 1fr auto;gap:4px 12px;align-items:center}
.id{font-family:Consolas,monospace;font-size:13px;color:var(--fg2)}.chip{font-size:12px;font-weight:600;padding:2px 9px;border-radius:99px;background:var(--sf2);color:var(--fg2)}
.st-OK{border-left-color:var(--ok)}.st-OK .chip{background:var(--oks);color:var(--ok)}
.st-FALHA{border-left-color:var(--bad)}.st-FALHA .chip{background:var(--bads);color:var(--bad)}
.st-ATENCAO{border-left-color:var(--att)}.st-ATENCAO .chip{background:var(--atts);color:var(--att)}
.det{grid-column:2/4;font-size:13px;color:var(--fg2);white-space:pre-wrap;overflow-wrap:anywhere}
.tabela{overflow-x:auto;background:var(--sf);border:1px solid var(--ln);border-radius:8px}table{border-collapse:collapse;width:100%;font-size:14px}
th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--ln)}th{background:var(--sf2);font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--fg2)}
td.n{font-variant-numeric:tabular-nums}.g-FALHA{color:var(--bad);font-weight:600}.g-ATENCAO{color:var(--att);font-weight:600}code{font-family:Consolas,monospace;font-size:12px;white-space:pre}
</style></head><body><main>
<div class="meta">Tramo v2 · app de segurança (seguranca.cjs)</div>
<h1>Relatório de segurança: ${esc(meta.alvo)}</h1>
<div class="meta">${esc(meta.quando)} · API ${esc(meta.api)} · banco ${esc(meta.pg)} · blocos ${esc(meta.blocos)} · ${esc(meta.duracao)}</div>
<div class="resumo"><span><b>${c.OK}</b>OK</span><span><b>${c.FALHA}</b>falhas</span><span><b>${c.ATENCAO}</b>atenção</span><span><b>${c.MANUAL + c.PULADO}</b>manuais ou pulados</span>
<div class="barra"><span style="width:${c.OK / total * 100}%;background:var(--ok)"></span><span style="width:${c.FALHA / total * 100}%;background:var(--bad)"></span><span style="width:${c.ATENCAO / total * 100}%;background:var(--att)"></span></div></div>
${cartoes}${tabela}
<p class="meta" style="margin-top:32px">Manual: o teste precisa de tela, de conta migrada ou de tempo (a descrição de cada um diz o que falta). Pulado: não se aplica a esta rodada (o motivo está no item). Atenção: pode ser legítimo, confira.</p>
</main></body></html>`;
}

function gravar(r, meta, pasta) {
  fs.mkdirSync(pasta, { recursive: true });
  const base = path.join(pasta, `seguranca-${meta.alvo}-${meta.carimbo}`);
  fs.writeFileSync(base + '.json', JSON.stringify({ meta, resumo: resumo(r), itens: r.itens, achados: r.achados }, null, 2));
  fs.writeFileSync(base + '.html', html(r, meta));
  return base;
}

module.exports = { criar, resumo, gravar, limpar };
