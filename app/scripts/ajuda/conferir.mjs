#!/usr/bin/env node
// Central de Ajuda — `npm run ajuda:conferir` (planta, seção 3.9). Node puro, sem biblioteca. Lê docs/ajuda/modulos.json e
// docs/ajuda/artigos/**/*.md e:
//   RECUSA (sai com código 1): cabeçalho incompleto ou inválido; id repetido ou diferente do nome do arquivo; módulo que não
//   existe; relacionado que não existe; print citado que não existe; rota que não está no App.tsx; o nome antigo do sistema;
//   resumo com mais de 140 caracteres; arquivo de origem que não existe; passo da trilha sem artigo; MARCA VISÍVEL no
//   texto ([CONFERIR …], [CONFIRMAR …], TODO… — revisão da Rodada 3: o que falta conferir vai para o campo interno
//   `conferir:` do cabeçalho e para docs/ajuda/PENDENCIAS.md); código do `conferir:` que não está no PENDENCIAS.md, ou
//   linha do PENDENCIAS.md cujo artigo não a cita; `so_na_equipe` com papel fora de `papeis`.
//   APONTA (sem recusar): "template" minúsculo onde parece ser o nome do produto; palavras que o guia de estilo evita; print
//   com só um dos dois tamanhos; e os `arquivos` de origem que mudaram no git depois do `atualizado_em` — o que impede a
//   ajuda de envelhecer em silêncio.
// Uso: node scripts/ajuda/conferir.mjs [--artigo <id>] [--sem-git]

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename, dirname, relative } from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const DOCS = join(ROOT, 'docs', 'ajuda');
const ARTIGOS = join(DOCS, 'artigos');
const PRINTS = join(DOCS, 'prints');
const APP = join(ROOT, 'src', 'App.tsx');
const PLANS = join(ROOT, 'src', 'config', 'plans.ts');

const args = process.argv.slice(2);
const only = args.includes('--artigo') ? args[args.indexOf('--artigo') + 1] : null;
const semGit = args.includes('--sem-git');

const PAPEIS = ['owner', 'admin', 'manager', 'team', 'member', 'guest'];
const PUBLICO = ['sim', 'nao', 'depois'];
const LIST_FIELDS = ['papeis', 'rotas', 'palavras_chave', 'relacionados', 'arquivos', 'conferir', 'so_na_equipe'];
// marca de revisão escrita no texto do artigo (o leitor veria): entre colchetes, sem ser link nem caixa [!…]
const MARCA_COLCHETE = /\[(?!!)[^\]\n]*\b(conferir|confirmar|pendente|verificar|todo|fixme)\b[^\]\n]*\](?!\()/i;
// ou solta, em maiúsculas
const MARCA_SOLTA = /\b(CONFERIR|CONFIRMAR) (APÓS|COM|DEPOIS)\b|\b(TODO|FIXME|XXX)\b/;
const PENDENCIAS = join(DOCS, 'PENDENCIAS.md');
const OBRIGATORIOS = ['id', 'titulo', 'resumo', 'modulo', 'ordem', 'papeis', 'palavras_chave', 'arquivos', 'publico', 'atualizado_em'];
// o nome antigo do sistema (CLAUDE.md: "não usar") — o artigo que o tiver é recusado
const NOME_ANTIGO = /arkkio/i;
// o guia de estilo (planta, 2.2) evita estas palavras
const EVITAR = /\b(simplesmente|basta|logar|logue|deletar|delete|setar|modal|dropdown|upload|fácil)\b/gi;

// ---- leitura ----
const walk = (dir) => {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (name.endsWith('.md')) out.push(p);
  }
  return out.sort();
};

const stripComment = (v) => { const i = v.indexOf('#'); return (i >= 0 ? v.slice(0, i) : v).trim(); };
const parseList = (v) => v.trim().replace(/^\[/, '').replace(/\]$/, '').split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);

const parseFile = (raw) => {
  const text = raw.replace(/^﻿/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: null, body: text };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const value = stripComment(kv[2]);
    meta[key] = LIST_FIELDS.includes(key) ? parseList(value) : value.replace(/^['"]|['"]$/g, '');
  }
  return { meta, body: text.slice(m[0].length) };
};

const modulos = JSON.parse(readFileSync(join(DOCS, 'modulos.json'), 'utf8'));
const moduloIds = new Set(modulos.modulos.map((m) => m.id));
const appRoutes = new Set(Array.from(readFileSync(APP, 'utf8').matchAll(/path="([^"]+)"/g)).map((m) => m[1]));
const featureKeys = new Set(Array.from(readFileSync(PLANS, 'utf8').matchAll(/^\s*\|\s*'([a-z_]+)'/gm)).map((m) => m[1]));

// as pendências: | P01 | `artigo-a`, `artigo-b` | o que conferir | de quem depende | … |
const pendencias = new Map();
if (existsSync(PENDENCIAS)) {
  for (const line of readFileSync(PENDENCIAS, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\|\s*(P\d{2})\s*\|\s*([^|]+)\|/);
    if (m) pendencias.set(m[1], (m[2].match(/[a-z0-9]+(?:-[a-z0-9]+)+/g) || []));
  }
}

const files = walk(ARTIGOS);
const artigos = [];
const erros = [];
const avisos = [];
const erro = (id, msg) => erros.push(`${id}: ${msg}`);
const aviso = (id, msg) => avisos.push(`${id}: ${msg}`);

for (const file of files) {
  const rel = relative(ROOT, file);
  const { meta, body } = parseFile(readFileSync(file, 'utf8'));
  const idArquivo = basename(file, '.md');
  if (!meta) { erro(rel, 'sem cabeçalho (o bloco entre --- no começo do arquivo)'); continue; }
  const id = meta.id || idArquivo;
  if (only && id !== only) continue;
  artigos.push({ id, meta, body, file, rel, pasta: basename(dirname(file)) });
  if (meta.id !== idArquivo) erro(rel, `o id do cabeçalho (${meta.id || 'vazio'}) é diferente do nome do arquivo (${idArquivo})`);
}

const ids = new Map();
for (const a of artigos) {
  if (ids.has(a.id)) erro(a.id, `id repetido (também em ${ids.get(a.id)})`);
  ids.set(a.id, a.rel);
}

for (const a of artigos) {
  const { id, meta, body } = a;
  for (const campo of OBRIGATORIOS) {
    const v = meta[campo];
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) erro(id, `cabeçalho sem "${campo}"`);
  }
  if (meta.resumo && meta.resumo.length > 140) erro(id, `resumo com ${meta.resumo.length} caracteres (máximo 140)`);
  if (meta.modulo && !moduloIds.has(meta.modulo)) erro(id, `módulo "${meta.modulo}" não existe em modulos.json`);
  if (meta.modulo && a.pasta !== meta.modulo) erro(id, `o arquivo está na pasta "${a.pasta}", mas o módulo é "${meta.modulo}"`);
  if (meta.ordem !== undefined && !/^\d+$/.test(String(meta.ordem))) erro(id, `ordem "${meta.ordem}" não é um número`);
  (meta.papeis || []).forEach((p) => { if (!PAPEIS.includes(p)) erro(id, `papel desconhecido "${p}"`); });
  if (meta.plano && !featureKeys.has(meta.plano)) erro(id, `plano "${meta.plano}" não é uma chave do catálogo (src/config/plans.ts)`);
  if (meta.publico !== undefined && !PUBLICO.includes(meta.publico)) erro(id, `publico "${meta.publico}" (use sim, nao ou depois)`);
  if (meta.atualizado_em && !/^\d{4}-\d{2}-\d{2}$/.test(meta.atualizado_em)) erro(id, `atualizado_em "${meta.atualizado_em}" (use AAAA-MM-DD)`);
  (meta.relacionados || []).forEach((r) => { if (!ids.has(r) && !only) erro(id, `relacionado "${r}" não existe`); });
  (meta.rotas || []).forEach((r) => {
    const path = r.split('?')[0].trim();
    if (!appRoutes.has(path)) erro(id, `rota "${path}" não está no App.tsx`);
  });
  (meta.arquivos || []).forEach((f) => { if (!existsSync(join(ROOT, f))) erro(id, `arquivo de origem não existe: ${f}`); });
  // o que falta conferir: só no campo interno e no PENDENCIAS.md
  (meta.conferir || []).forEach((c) => {
    if (!/^P\d{2}$/.test(c)) erro(id, `conferir: "${c}" não é um código de pendência (P01, P02…)`);
    else if (!pendencias.has(c)) erro(id, `conferir: ${c} não está em docs/ajuda/PENDENCIAS.md`);
    else if (!pendencias.get(c).includes(id)) erro(id, `conferir: ${c} está no PENDENCIAS.md, mas a linha não cita este artigo`);
  });
  (meta.so_na_equipe || []).forEach((p) => { if (!(meta.papeis || []).includes(p)) erro(id, `so_na_equipe: "${p}" não está em papeis`); });
  const textoVisivel = [meta.titulo || '', meta.resumo || '', body.replace(/`[^`]*`/g, '')].join('\n');
  const marca = textoVisivel.match(MARCA_COLCHETE) || textoVisivel.match(MARCA_SOLTA);
  if (marca) erro(id, `marca visível no texto: "${marca[0].slice(0, 60)}" — passe para o campo conferir: e para o PENDENCIAS.md`);

  // prints citados
  for (const m of body.matchAll(/!\[[^\]]*\]\(print:([a-z0-9-]+)\/([a-z0-9-]+)\)/g)) {
    const base = join(PRINTS, m[1], m[2]);
    const tem1280 = existsSync(`${base}--1280.webp`);
    const tem390 = existsSync(`${base}--390.webp`);
    if (!tem1280 && !tem390) erro(id, `print citado não existe: ${m[1]}/${m[2]} (nenhum dos dois tamanhos)`);
    else if (!tem1280 || !tem390) aviso(id, `print ${m[1]}/${m[2]} só tem o tamanho ${tem1280 ? '1280' : '390'}`);
  }
  // o nome antigo do sistema
  if (NOME_ANTIGO.test(body) || NOME_ANTIGO.test(JSON.stringify(meta))) erro(id, 'usa o nome antigo do sistema');
  // "template" minúsculo (fora de código) onde parece ser o nome do produto
  const semCodigo = body.replace(/`[^`]*`/g, '');
  const minusculos = semCodigo.match(/(^|[^a-zA-Z/.-])template(s)?\b/g);
  if (minusculos) aviso(id, `"template" minúsculo ${minusculos.length}× — é o nome do produto? (o guia pede "Template")`);
  // palavras do guia de estilo
  const evitar = semCodigo.match(EVITAR);
  if (evitar) aviso(id, `palavras que o guia evita: ${Array.from(new Set(evitar.map((w) => w.toLowerCase()))).join(', ')}`);
  // arquivos de origem que mudaram depois de atualizado_em
  if (!semGit && meta.atualizado_em && /^\d{4}-\d{2}-\d{2}$/.test(meta.atualizado_em)) {
    for (const f of meta.arquivos || []) {
      if (!existsSync(join(ROOT, f))) continue;
      try {
        const out = execSync(`git log --since="${meta.atualizado_em}T23:59:59" --format=%h -- "${f}"`, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        const n = out ? out.split('\n').length : 0;
        if (n > 0) aviso(id, `${basename(f)} mudou em ${n} commit${n > 1 ? 's' : ''} desde ${meta.atualizado_em.split('-').reverse().join('/')} — conferir o artigo`);
      } catch { /* sem git aqui */ }
    }
  }
}

// cada pendência aponta para artigos que existem e que a citam no campo conferir:
if (!only) {
  for (const [codigo, alvos] of pendencias) {
    if (alvos.length === 0) erro('PENDENCIAS.md', `${codigo} sem artigo`);
    for (const alvo of alvos) {
      const a = artigos.find((x) => x.id === alvo);
      if (!a) erro('PENDENCIAS.md', `${codigo}: o artigo "${alvo}" não existe`);
      else if (!(a.meta.conferir || []).includes(codigo)) erro('PENDENCIAS.md', `${codigo}: o artigo ${alvo} não tem ${codigo} no campo conferir:`);
    }
  }
}

// a trilha: todo passo precisa de artigo
if (!only) {
  for (const passo of modulos.trilha?.passos || []) {
    if (!ids.has(passo)) erro('trilha', `o passo "${passo}" ainda não tem artigo`);
  }
}

// ---- relatório ----
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
console.log(bold(`Central de Ajuda — conferência de ${artigos.length} artigo(s)`));
if (erros.length) { console.log(bold(`\n✗ ${erros.length} erro(s):`)); erros.forEach((e) => console.log('  ' + e)); }
if (avisos.length) { console.log(bold(`\n⚠ ${avisos.length} aviso(s):`)); avisos.forEach((e) => console.log('  ' + e)); }
if (!erros.length && !avisos.length) console.log('\n✓ tudo certo.');
else if (!erros.length) console.log('\n✓ nenhum erro.');
process.exit(erros.length ? 1 : 0);
