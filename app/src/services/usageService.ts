// Uso do sistema e espaco do escritorio (tramo-api, /api/v1/usage). Os avisos de uso sao de mao unica e silenciosos:
// uma falha aqui nunca aparece na tela nem atrapalha o que a pessoa esta fazendo.

import { api } from '../lib/apiClient.ts';

// codigo ao acaso deste navegador (nenhum dado da pessoa): para quem volta ao cadastro contar uma vez so
const VISITOR_KEY = 'tramo:visitante';
// este navegador ja entrou em uma conta: abrir o cadastro nele nao e um interessado novo
const HAS_ACCOUNT_KEY = 'tramo:ja-usou';

/** "/projects/<id>/board" vira "/projects/:id/board": so o nome da tela sai daqui, nunca um id ou um codigo. */
export function screenName(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean).slice(0, 4);
  return `/${parts.map((p) => (/^[a-z-]{1,30}$/.test(p) ? p : ':id')).join('/')}`;
}

export function reportScreen(pathname: string): void {
  // so quem entrou chega aqui
  try {
    localStorage.setItem(HAS_ACCOUNT_KEY, '1');
  } catch {
    /* sem armazenamento */
  }
  void api.post('/api/v1/usage/screen', { screen: screenName(pathname) });
}

/** Um UUID v4; o randomUUID do navegador so existe em pagina segura (https ou localhost). */
function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * A tela de cadastro foi aberta por um navegador que nunca entrou em uma conta. O servidor conta cada codigo uma vez so.
 * Um site nao consegue saber quem esta usando o computador, entao outro aparelho ou o historico apagado contam de novo.
 */
export function reportSignupView(): void {
  let visitor: string;
  try {
    if (localStorage.getItem(HAS_ACCOUNT_KEY)) return;
    visitor = localStorage.getItem(VISITOR_KEY) || newId();
    localStorage.setItem(VISITOR_KEY, visitor);
  } catch {
    return; // sem armazenamento (janela anonima restrita): melhor nao contar do que contar varias vezes
  }
  void api.publicPost('/api/v1/usage/signup-view', { visitor });
}

export interface StorageState {
  used_bytes: number;
  limit_bytes: number | null;
  margin_percent: number;
  /** none = plano sem limite; near = 80% ou mais; over = passou, ainda aceita; blocked = envio recusado */
  state: 'none' | 'ok' | 'near' | 'over' | 'blocked';
}

/** Convidados do portal de um tipo: o total, em quantos projetos e o maior número num projeto só (o limite é por projeto). */
export interface GuestUse {
  total: number;
  projects: number;
  max_in_project: number;
}

export interface PlanUsage {
  /** sem os arquivados e os perdidos */
  projects_open: number;
  projects_total: number;
  clients_total: number;
  client_guests: GuestUse;
  builder_guests: GuestUse;
}

/** O que o escritório já usou dos itens do plano (só o Sócio Titular). */
export async function getPlanUsage(): Promise<PlanUsage | null> {
  const r = await api.get<PlanUsage>('/api/v1/usage/plan');
  return r.success && r.data ? r.data : null;
}

export async function getStorageState(): Promise<StorageState | null> {
  const r = await api.get<StorageState>('/api/v1/usage/storage');
  return r.success && r.data ? r.data : null;
}
