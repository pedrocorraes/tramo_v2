// O que a página Armazenamento e backup e o Dashboard dizem do mesmo jeito sobre cada tipo de cópia.

import type { Frequencia, PaginaDoBackup, TipoDeDado } from './api';
import { dataHora } from './format';

export const TIPOS: Record<TipoDeDado, { nome: string; texto: string; desligado: string }> = {
  database: {
    nome: 'Banco de dados',
    texto: 'O banco do Tramo e o do painel. Leva junto o .env, sem o qual a cópia não se restaura.',
    desligado: 'Sem cópia do banco, perder o servidor é perder os dados dos escritórios. Antes de um deploy ele ainda é copiado, só no servidor.',
  },
  files: {
    nome: 'Arquivos dos clientes',
    texto: 'Os anexos enviados pelos escritórios. O que estiver no armazenamento externo é baixado de lá para a cópia.',
    desligado: 'O banco guarda só o caminho: numa restauração os anexos não voltam.',
  },
  redis: {
    nome: 'Redis',
    texto: 'Sessões, limites de acesso e filas.',
    desligado: 'Numa restauração, todos precisam entrar de novo.',
  },
};

export const FREQUENCIAS: Record<Frequencia, { nome: string; minimo: number; atraso: number }> = {
  daily: { nome: 'Todo dia', minimo: 1, atraso: 36 },
  weekly: { nome: 'Toda semana', minimo: 8, atraso: 8 * 24 },
  monthly: { nome: 'Todo mês', minimo: 32, atraso: 32 * 24 },
};

/** O que merece atenção agora, do mais grave para o menos. */
export function avisos(p: PaginaDoBackup): { tom: 'text-bad' | 'text-warn'; texto: string }[] {
  const graves: { tom: 'text-bad'; texto: string }[] = [];
  const leves: { tom: 'text-warn'; texto: string }[] = [];
  for (const i of p.items) {
    const nome = TIPOS[i.item].nome;
    if (!i.enabled) {
      leves.push({ tom: 'text-warn', texto: `${nome}: backup desligado.` });
      continue;
    }
    if (i.last_run?.status === 'failed') graves.push({ tom: 'text-bad', texto: `${nome}: o último backup falhou. ${i.last_run.error}` });
    if (i.last_ok_at && Date.now() - new Date(i.last_ok_at).getTime() > FREQUENCIAS[i.frequency].atraso * 3600_000) {
      graves.push({ tom: 'text-bad', texto: `${nome}: o último backup que deu certo foi em ${dataHora(i.last_ok_at)}. Confira o servidor.` });
    }
    if (i.destination_id === null) leves.push({ tom: 'text-warn', texto: `${nome}: a cópia fica só no servidor.` });
  }
  if (p.password_on_server === false) {
    leves.unshift({ tom: 'text-warn', texto: 'O servidor não tem a senha dos backups. Sem ela nada é enviado para fora. No TramoServices, tela Backups, clique em Fazer o backup agora: ele cria a senha.' });
  }
  if (!p.alert_email) leves.push({ tom: 'text-warn', texto: 'Sem e-mail de aviso, uma falha só aparece aqui no painel.' });
  else if (!p.email_real) leves.push({ tom: 'text-warn', texto: 'O envio de e-mail não está funcionando: o aviso de falha não chega. Confira em Integrações, E-mail.' });
  return [...graves, ...leves];
}
