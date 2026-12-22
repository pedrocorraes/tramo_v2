// Item 271.21 (#48/#49): tipos e limite do bucket `project-files` (Item 261: 25 MB). A tela confere ANTES de enviar, com
// mensagem clara; o bucket continua sendo a trava real.
// Regra de arquivos (decisão do Pedro, 10/11/2026 — `utils/fileAcceptance.ts`): a aba Arquivos usa o perfil "documentos"
// (PDF, imagens, .xlsx, .docx e .pptx); os formatos com macro e os antigos do Office saem, e o tipo é conferido pelo
// CONTEÚDO, não só pelo nome. Os arquivos do iWork (Item 300, R4-13) passam a ser recusados pela regra geral, com a
// mensagem geral — o navegador os manda como "application/octet-stream" e o bucket os recusa.
import { acceptAttribute, acceptedTypesLabel, checkUploadFile } from './fileAcceptance.ts';

export const PROJECT_FILES_MAX_BYTES = 25 * 1024 * 1024;

export const PROJECT_FILES_ACCEPT = acceptAttribute('documentos');

export const PROJECT_FILES_HUMAN_TYPES = `${acceptedTypesLabel('documentos')}, até 25 MB cada.`;

/** Devolve a mensagem de recusa (com o nome do arquivo na frente), ou null quando o arquivo pode ser enviado. */
export const checkProjectFile = async (file: File): Promise<string | null> => {
  const check = await checkUploadFile(file, 'documentos', { maxBytes: PROJECT_FILES_MAX_BYTES });
  return check.ok ? null : `${file.name}: ${check.message}`;
};
