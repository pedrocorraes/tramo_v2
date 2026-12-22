// Item 284.2 — rascunho no APARELHO do que a pessoa está escrevendo (ata, descrição e comentário de tarefa, nota do
// diário de obra, cadastro de cliente), para o texto não se perder quando a página recarrega (o Safari do iPhone
// descarta a aba em segundo plano), a janela é fechada sem querer ou a pessoa volta de tela.
// Regras:
// - fica no navegador (localStorage) e só o próprio Tramo lê; nada vai para o banco;
// - a pessoa está na chave: outra pessoa que entre no mesmo navegador não vê, e os rascunhos dela são apagados quando
//   outra pessoa entra (purgeDrafts);
// - some ao salvar, ao descartar, ao sair do sistema (clearAllDrafts) e depois de 7 dias;
// - só texto — nada de anexo ou foto.

const PREFIX = '@tramo:draft:v1:';
export const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface StoredDraft<T> {
  userId: string;
  savedAt: number;
  value: T;
}

/** Chave do rascunho: pessoa + tipo + o que identifica o texto (ex.: 'ata', projeto, ata ou 'nova'). */
export const draftKey = (userId: string, ...parts: string[]): string => PREFIX + [userId, ...parts].join(':');

/** Começo das chaves de um grupo (ex.: todos os rascunhos de ata de um projeto). */
export const draftKeyPrefix = (userId: string, ...parts: string[]): string => draftKey(userId, ...parts) + ':';

const storageKeys = (): string[] => {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    return keys;
  } catch {
    return [];
  }
};

const parse = <T>(raw: string | null): StoredDraft<T> | null => {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as StoredDraft<T>;
    return d && typeof d.savedAt === 'number' && typeof d.userId === 'string' ? d : null;
  } catch {
    return null;
  }
};

export const readDraft = <T>(key: string): StoredDraft<T> | null => {
  try {
    const d = parse<T>(localStorage.getItem(key));
    if (!d) return null;
    if (Date.now() - d.savedAt > DRAFT_MAX_AGE_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return d;
  } catch {
    return null;
  }
};

export const writeDraft = <T>(key: string, userId: string, value: T): void => {
  try {
    localStorage.setItem(key, JSON.stringify({ userId, savedAt: Date.now(), value } satisfies StoredDraft<T>));
  } catch { /* sem localStorage (aba privada, armazenamento cheio): segue sem rascunho */ }
};

export const removeDraft = (key: string): void => {
  try { localStorage.removeItem(key); } catch { /* sem localStorage */ }
};

/** Chaves de rascunho que começam com o prefixo dado (só as que ainda valem). */
export const findDraftKeys = (prefix: string): string[] => storageKeys().filter((k) => k.startsWith(prefix) && readDraft(k) !== null);

/** Ao entrar alguém: apaga os rascunhos vencidos e os de OUTRAS pessoas (aparelho compartilhado). */
export const purgeDrafts = (keepUserId: string): void => {
  for (const k of storageKeys()) {
    const d = readDraft(k);
    if (d && d.userId !== keepUserId) removeDraft(k);
  }
};

/** Ao sair do sistema: apaga todos os rascunhos deste navegador. */
export const clearAllDrafts = (): void => {
  for (const k of storageKeys()) removeDraft(k);
};
