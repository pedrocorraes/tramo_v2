'use strict';
// Arquivos de exemplo gerados na hora: os verdadeiros (para o cenario) e os falsos (para o teste de tipo, E.2).
const zlib = require('zlib');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

// Zip "guardado" (sem compressao), suficiente para montar um .docx/.docm de teste sem dependencia.
function zip(entradas) {
  const partes = [];
  const central = [];
  let offset = 0;
  for (const [nome, conteudo] of entradas) {
    const n = Buffer.from(nome);
    const d = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo);
    const crc = zlib.crc32(d) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(0, 8);
    local.writeUInt32LE(0, 10); local.writeUInt32LE(crc, 14); local.writeUInt32LE(d.length, 18); local.writeUInt32LE(d.length, 22);
    local.writeUInt16LE(n.length, 26); local.writeUInt16LE(0, 28);
    partes.push(local, n, d);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0, 8); c.writeUInt16LE(0, 10);
    c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24);
    c.writeUInt16LE(n.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32); c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36);
    c.writeUInt32LE(0, 38); c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(central);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(0, 4); fim.writeUInt16LE(0, 6);
  fim.writeUInt16LE(entradas.length, 8); fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(offset, 16); fim.writeUInt16LE(0, 20);
  return Buffer.concat([...partes, cd, fim]);
}

const CT_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DOC_XML = '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>';

// Word com macro (vbaProject.bin) disfarcado de .docx
const DOCM = zip([
  ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/></Types>'],
  ['word/document.xml', DOC_XML],
  ['word/vbaProject.bin', Buffer.from('ATTRIBUT VB_Name = "Seg"\nSub AutoOpen()\nEnd Sub\n')],
]);

const FALSOS = [
  { nome: 'executavel renomeado para .png', arquivo: 'foto.png', mime: 'image/png', bytes: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 0x90)]) },
  { nome: 'texto renomeado para .docx', arquivo: 'contrato.docx', mime: CT_DOCX, bytes: Buffer.from('isto nao e um documento do Word') },
  { nome: 'Word com macro disfarcado de .docx', arquivo: 'planilha.docx', mime: CT_DOCX, bytes: DOCM },
  { nome: '.doc antigo (formato que o Tramo nao aceita)', arquivo: 'antigo.doc', mime: 'application/msword', bytes: Buffer.concat([Buffer.from('D0CF11E0A1B11AE1', 'hex'), Buffer.alloc(512)]) },
  { nome: 'HTML disfarcado de PDF', arquivo: 'boleto.pdf', mime: 'application/pdf', bytes: Buffer.from('<html><script>alert(1)</script></html>') },
];

// Imagem acima do limite de um bucket (PNG valido no inicio, preenchido ate o tamanho pedido)
const pngGrande = (mb) => Buffer.concat([PNG, Buffer.alloc(mb * 1024 * 1024)]);

module.exports = { PNG, PDF, FALSOS, pngGrande, CT_DOCX };
