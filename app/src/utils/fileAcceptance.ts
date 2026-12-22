// A regra de arquivos do Tramo (decisão do Pedro, 10/11/2026 — vale para todos os envios da versão nova):
//   aceitos: PDF, imagens (PNG, JPG, GIF, WebP), Excel (.xlsx), Word (.docx) e PowerPoint (.pptx);
//   recusados: os formatos com macro (.xlsm, .docm, .pptm) e os antigos do Office (.xls, .doc, .ppt), além de tudo o
//   mais (iWork, zip, texto…);
//   e o tipo real do arquivo é conferido PELO CONTEÚDO (os primeiros bytes; nos arquivos do Office, a lista de
//   entradas do zip), não só pelo nome — um ".pdf" que não começa com %PDF- é recusado, e um ".xlsx" que carrega um
//   vbaProject.bin (macro) também.
// Cada ponto de envio escolhe um PERFIL (quais famílias aceita) e um limite de tamanho; a mensagem de recusa é
// uma só por motivo, clara, sem nome técnico. O bucket continua sendo a trava real (o antivírus fica com o servidor
// novo — Ralph). Nada aqui lê o Supabase.

export type FileKind = 'pdf' | 'png' | 'jpeg' | 'gif' | 'webp' | 'svg' | 'xlsx' | 'docx' | 'pptx';

/** Os perfis de envio: o que cada ponto do Tramo aceita. */
export type UploadProfile =
  | 'documentos' // aba Arquivos do projeto: PDF, imagens, .xlsx, .docx, .pptx
  | 'cotacoes' // o arquivo de uma cotação (decisão 8 do Pedro): PDF, imagens, .xlsx e .docx
  | 'imagens' // eletros, referências, diário de obra, foto do perfil: só imagens
  | 'anexos' // anexos do Financeiro: PDF, PNG e JPG (o bucket lancamento-anexos aceita só esses)
  | 'logo'; // a logo do escritório: PNG, JPG, WebP e SVG

export type FileRejectReason = 'tipo_nao_aceito' | 'macro' | 'formato_antigo' | 'conteudo_diferente' | 'tamanho' | 'ilegivel';

export interface FileCheckOk {
  ok: true;
  kind: FileKind;
  /** O tipo a mandar para o bucket (o navegador às vezes manda "" ou application/octet-stream). */
  mime: string;
}
export interface FileCheckFail {
  ok: false;
  reason: FileRejectReason;
  /** A mensagem pronta para a pessoa (sem o nome do arquivo — quem chama acrescenta se quiser). */
  message: string;
}
export type FileCheck = FileCheckOk | FileCheckFail;

const MIME: Record<FileKind, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const EXT_KIND: Record<string, FileKind> = {
  pdf: 'pdf', png: 'png', jpg: 'jpeg', jpeg: 'jpeg', jfif: 'jpeg', gif: 'gif', webp: 'webp', svg: 'svg',
  xlsx: 'xlsx', docx: 'docx', pptx: 'pptx',
};
const MACRO_EXT = new Set(['xlsm', 'docm', 'pptm', 'xltm', 'dotm', 'potm', 'ppsm', 'xlam']);
const OLD_OFFICE_EXT = new Set(['xls', 'doc', 'ppt', 'xlt', 'dot', 'pot', 'pps']);

const PROFILE_KINDS: Record<UploadProfile, readonly FileKind[]> = {
  documentos: ['pdf', 'png', 'jpeg', 'gif', 'webp', 'xlsx', 'docx', 'pptx'],
  cotacoes: ['pdf', 'png', 'jpeg', 'gif', 'webp', 'xlsx', 'docx'],
  imagens: ['png', 'jpeg', 'gif', 'webp'],
  anexos: ['pdf', 'png', 'jpeg'],
  logo: ['png', 'jpeg', 'webp', 'svg'],
};

const KIND_LABEL: Record<FileKind, string> = {
  pdf: 'PDF', png: 'PNG', jpeg: 'JPG', gif: 'GIF', webp: 'WebP', svg: 'SVG',
  xlsx: 'Excel (.xlsx)', docx: 'Word (.docx)', pptx: 'PowerPoint (.pptx)',
};

/** A lista dos tipos aceitos pelo perfil, em palavras, para a mensagem e para a dica da tela. */
export function acceptedTypesLabel(profile: UploadProfile): string {
  const kinds = PROFILE_KINDS[profile];
  const imagens = kinds.filter((k) => ['png', 'jpeg', 'gif', 'webp', 'svg'].includes(k)).map((k) => KIND_LABEL[k]);
  const outros = kinds.filter((k) => !['png', 'jpeg', 'gif', 'webp', 'svg'].includes(k)).map((k) => KIND_LABEL[k]);
  const partes: string[] = [];
  if (outros.includes('PDF')) partes.push('PDF');
  if (imagens.length) partes.push(`imagens (${imagens.join(', ')})`);
  for (const o of outros) if (o !== 'PDF') partes.push(o);
  if (partes.length <= 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/** O valor do `accept` do <input type="file"> para o perfil (só ajuda o navegador; a conferência é pelo conteúdo). */
export function acceptAttribute(profile: UploadProfile): string {
  const kinds = PROFILE_KINDS[profile];
  const parts: string[] = [];
  for (const k of kinds) {
    if (k === 'jpeg') parts.push('.jpg', '.jpeg', 'image/jpeg');
    else parts.push(`.${k}`, MIME[k]);
  }
  return Array.from(new Set(parts)).join(',');
}

const MSG = {
  tipo: (profile: UploadProfile) => `Este tipo de arquivo não é aceito. Envie ${acceptedTypesLabel(profile)}.`,
  macro: 'Arquivos com macro (.xlsm, .docm, .pptm) não são aceitos. Salve sem macro (.xlsx, .docx ou .pptx) e envie de novo.',
  antigo: 'O formato antigo do Office (.xls, .doc, .ppt) não é aceito. Salve como .xlsx, .docx ou .pptx e envie de novo.',
  conteudo: (ext: string, achado: string) =>
    `O conteúdo deste arquivo não é ${achado} (o nome termina em .${ext}). Confira o arquivo e envie de novo.`,
  tamanho: (max: number, size: number) => `Passa do limite de ${fmtMB(max)} (${fmtMB(size)}).`,
  ilegivel: 'Não foi possível ler o arquivo. Tente de novo.',
};
const fmtMB = (b: number) => `${(b / 1024 / 1024).toFixed(b >= 10 * 1024 * 1024 ? 0 : 1).replace('.', ',')} MB`;

const fail = (reason: FileRejectReason, message: string): FileCheckFail => ({ ok: false, reason, message });

/** A extensão do nome, em minúsculas, ou "" (um Blob colado não tem nome). */
export function extensionOf(name: string | undefined | null): string {
  const n = (name || '').trim();
  const i = n.lastIndexOf('.');
  return i > 0 && i < n.length - 1 ? n.slice(i + 1).toLowerCase() : '';
}

/**
 * Confere um arquivo antes do envio: a extensão (o que a pessoa diz que é), o conteúdo (o que o arquivo é de verdade)
 * e o tamanho. Devolve `ok` com o tipo a mandar para o bucket, ou a recusa com a mensagem.
 */
export async function checkUploadFile(
  file: Blob & { name?: string },
  profile: UploadProfile,
  opts: { maxBytes?: number } = {},
): Promise<FileCheck> {
  const ext = extensionOf(file.name);
  const allowed = PROFILE_KINDS[profile];

  // 1. o nome: o que a pessoa diz que é
  if (ext) {
    if (MACRO_EXT.has(ext)) return fail('macro', MSG.macro);
    if (OLD_OFFICE_EXT.has(ext)) return fail('formato_antigo', MSG.antigo);
    const claimed = EXT_KIND[ext];
    if (!claimed || !allowed.includes(claimed)) return fail('tipo_nao_aceito', MSG.tipo(profile));
  }

  // 2. o tamanho
  if (opts.maxBytes && file.size > opts.maxBytes) return fail('tamanho', MSG.tamanho(opts.maxBytes, file.size));

  // 3. o conteúdo: o que o arquivo é de verdade
  let sniffed: Sniffed;
  try {
    sniffed = await sniff(file);
  } catch {
    return fail('ilegivel', MSG.ilegivel);
  }
  if (sniffed === 'macro') return fail('macro', MSG.macro);
  if (sniffed === 'ole') return fail('formato_antigo', MSG.antigo);
  if (sniffed === 'ilegivel') return fail('ilegivel', MSG.ilegivel);

  const claimed = ext ? EXT_KIND[ext] : undefined;
  if (sniffed === null) {
    // conteúdo desconhecido: com nome aceito é "não é o que diz"; sem nome, é um tipo não aceito
    return claimed
      ? fail('conteudo_diferente', MSG.conteudo(ext, umA(claimed)))
      : fail('tipo_nao_aceito', MSG.tipo(profile));
  }
  if (!allowed.includes(sniffed)) {
    return claimed && claimed !== sniffed
      ? fail('conteudo_diferente', MSG.conteudo(ext, umA(claimed)))
      : fail('tipo_nao_aceito', MSG.tipo(profile));
  }
  if (claimed && claimed !== sniffed) return fail('conteudo_diferente', MSG.conteudo(ext, umA(claimed)));
  return { ok: true, kind: sniffed, mime: MIME[sniffed] };
}

const umA = (k: FileKind) =>
  k === 'pdf' ? 'um PDF' : k === 'xlsx' ? 'uma planilha do Excel' : k === 'docx' ? 'um documento do Word'
    : k === 'pptx' ? 'uma apresentação do PowerPoint' : k === 'svg' ? 'um SVG' : `uma imagem ${KIND_LABEL[k]}`;

type Sniffed = FileKind | 'macro' | 'ole' | 'ilegivel' | null;

const bytesAt = (b: Uint8Array, at: number, sig: number[]) => sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));

/** Lê os primeiros bytes e decide o tipo pelo conteúdo. Nos zips (Office), lê o arquivo inteiro para listar as entradas. */
async function sniff(file: Blob): Promise<Sniffed> {
  if (file.size < 4) return null;
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  if (bytesAt(head, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (bytesAt(head, 0, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (ascii(head, 0, 6) === 'GIF87a' || ascii(head, 0, 6) === 'GIF89a') return 'gif';
  if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WEBP') return 'webp';
  if (bytesAt(head, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'ole';
  // o PDF: o cabeçalho pode vir depois de alguns bytes (o Acrobat aceita até 1024)
  const texto = ascii(head, 0, Math.min(head.length, 1024));
  if (texto.includes('%PDF-')) return 'pdf';
  if (bytesAt(head, 0, [0x50, 0x4b, 0x03, 0x04])) return sniffZip(file);
  if (bytesAt(head, 0, [0x50, 0x4b, 0x05, 0x06]) || bytesAt(head, 0, [0x50, 0x4b, 0x07, 0x08])) return null; // zip vazio ou partido
  if (isSvg(head)) return 'svg';
  return null;
}

/** SVG é texto: depois do BOM e dos espaços, "<?xml" ou "<svg", e um "<svg" nos primeiros 4 KB. */
function isSvg(head: Uint8Array): boolean {
  let t: string;
  try {
    t = new TextDecoder('utf-8', { fatal: true }).decode(head);
  } catch {
    return false;
  }
  const s = t.replace(/^﻿/, '').trimStart();
  if (!(s.startsWith('<?xml') || s.startsWith('<svg') || s.startsWith('<!--') || s.startsWith('<!DOCTYPE svg'))) return false;
  return /<svg[\s>]/i.test(s);
}

/**
 * Um zip: lista as entradas pelo diretório central (no fim do arquivo). "word/" é Word, "xl/" é Excel, "ppt/" é
 * PowerPoint; qualquer "vbaProject.bin" é macro. Sem nenhuma das três pastas, não é um arquivo do Office (zip comum,
 * iWork, epub…).
 */
async function sniffZip(file: Blob): Promise<Sniffed> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const names = zipEntryNames(buf);
  if (names === null) return 'ilegivel';
  let kind: FileKind | null = null;
  for (const raw of names) {
    const n = raw.toLowerCase();
    if (n.endsWith('vbaproject.bin')) return 'macro';
    if (!kind) {
      if (n.startsWith('word/')) kind = 'docx';
      else if (n.startsWith('xl/')) kind = 'xlsx';
      else if (n.startsWith('ppt/')) kind = 'pptx';
    }
  }
  return kind;
}

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** Os nomes das entradas do zip. Pelo fim do diretório central (EOCD); se ele não for achado ou não bater, varre o arquivo. */
function zipEntryNames(b: Uint8Array): string[] | null {
  const dec = new TextDecoder('utf-8');
  const names: string[] = [];
  const readEntry = (at: number): number | null => {
    // assinatura do registro do diretório central: 50 4B 01 02; o nome começa em +46
    if (!bytesAt(b, at, [0x50, 0x4b, 0x01, 0x02])) return null;
    const nameLen = u16(b, at + 28);
    const extraLen = u16(b, at + 30);
    const commentLen = u16(b, at + 32);
    if (at + 46 + nameLen > b.length) return null;
    names.push(dec.decode(b.subarray(at + 46, at + 46 + nameLen)));
    return at + 46 + nameLen + extraLen + commentLen;
  };
  // 1. pelo EOCD (nos últimos 64 KB + 22 bytes)
  const min = Math.max(0, b.length - 65557);
  for (let i = b.length - 22; i >= min; i--) {
    if (bytesAt(b, i, [0x50, 0x4b, 0x05, 0x06])) {
      const total = u16(b, i + 10);
      const cdOffset = u32(b, i + 16);
      if (cdOffset < b.length && total !== 0xffff && cdOffset !== 0xffffffff) {
        let at: number | null = cdOffset;
        for (let n = 0; n < total && at !== null && at < i; n++) at = readEntry(at);
        if (names.length === total) return names;
        names.length = 0;
      }
      break;
    }
  }
  // 2. varredura (zip64 ou EOCD estranho): cada registro do diretório central
  for (let i = 0; i + 46 <= b.length; i++) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x01 && b[i + 3] === 0x02) {
      const next = readEntry(i);
      if (next !== null) i = next - 1;
    }
  }
  return names;
}
