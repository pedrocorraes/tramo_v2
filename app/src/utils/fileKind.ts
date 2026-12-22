// Item 272.13: o tipo de um arquivo para a capa e a janela de detalhes — pelo MIME e, na falta dele, pela extensão.
export type FileKind = 'pdf' | 'image' | 'word' | 'excel' | 'powerpoint' | 'dwg' | 'other';

export interface FileKindInfo {
  kind: FileKind;
  /** rótulo curto da capa ("Word", "Excel", "PDF", "Imagem", "DWG"… ou a extensão em maiúsculas) */
  label: string;
}

const EXT_KIND: Record<string, FileKind> = {
  pdf: 'pdf',
  doc: 'word', docx: 'word', odt: 'word', rtf: 'word', pages: 'word',
  xls: 'excel', xlsx: 'excel', csv: 'excel', ods: 'excel', numbers: 'excel',
  ppt: 'powerpoint', pptx: 'powerpoint', odp: 'powerpoint', key: 'powerpoint',
  dwg: 'dwg', dxf: 'dwg',
  jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image', svg: 'image', heic: 'image', bmp: 'image',
};
const KIND_LABEL: Record<FileKind, string> = {
  pdf: 'PDF', image: 'Imagem', word: 'Word', excel: 'Excel', powerpoint: 'PowerPoint', dwg: 'DWG', other: 'Arquivo',
};

export const fileKind = (mime: string | null | undefined, name: string | null | undefined): FileKindInfo => {
  const m = (mime || '').toLowerCase();
  const ext = ((name || '').split('.').pop() || '').toLowerCase();
  let kind: FileKind | null = null;
  if (m.startsWith('image/')) kind = 'image';
  else if (m === 'application/pdf') kind = 'pdf';
  else if (m.includes('wordprocessingml') || m === 'application/msword' || m.includes('apple.pages')) kind = 'word';
  else if (m.includes('spreadsheetml') || m === 'application/vnd.ms-excel' || m === 'text/csv' || m.includes('apple.numbers')) kind = 'excel';
  else if (m.includes('presentationml') || m === 'application/vnd.ms-powerpoint' || m.includes('apple.keynote')) kind = 'powerpoint';
  else if (m.includes('dwg') || m.includes('dxf')) kind = 'dwg';
  if (!kind && ext && EXT_KIND[ext]) kind = EXT_KIND[ext];
  if (!kind) return { kind: 'other', label: ext && ext.length <= 5 ? ext.toUpperCase() : KIND_LABEL.other };
  return { kind, label: KIND_LABEL[kind] };
};

/** O navegador mostra sozinho (PDF e imagem) — o resto abre a janela de detalhes com "Baixar". */
export const isBrowserViewable = (info: FileKindInfo): boolean => info.kind === 'pdf' || info.kind === 'image';
