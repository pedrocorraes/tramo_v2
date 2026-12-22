// Item 266 (R6, D7): onde aparecem os projetos em acompanhamento (status 'Em Obra') — "no fim" (grupo próprio,
// como sempre foi) ou "junto do template" (no grupo do modelo de cada um). Uma preferência só, por usuário, para
// Projetos e Pipeline. É preferência de tela (localStorage), não dado de negócio; leitura e escrita em try/catch.
export type AcompanhamentoPlacement = 'fim' | 'template';

const storageKey = (officeId: string, userId: string) => `tramo:acompanhamento:placement:${officeId}_${userId}`;

export function readAcompanhamentoPlacement(officeId: string | null, userId: string | null): AcompanhamentoPlacement {
  if (!officeId || !userId) return 'fim';
  try {
    return localStorage.getItem(storageKey(officeId, userId)) === 'template' ? 'template' : 'fim';
  } catch (e) {
    console.error('⚠️ Erro ao ler onde ficam os projetos em acompanhamento:', e);
    return 'fim';
  }
}

export function saveAcompanhamentoPlacement(officeId: string | null, userId: string | null, value: AcompanhamentoPlacement): void {
  if (!officeId || !userId) return;
  try {
    localStorage.setItem(storageKey(officeId, userId), value);
  } catch (e) {
    console.error('⚠️ Erro ao salvar onde ficam os projetos em acompanhamento:', e);
  }
}
