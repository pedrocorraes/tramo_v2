// O medidor de desempenho: um programa à parte (api/medidor), com endereço próprio. Não passa pela tramo-admin: só o
// passe vem dela, uma vez, e vale 12 horas. Se a API do painel parar com a tela aberta, os gráficos continuam.
import { useEffect, useRef, useState } from 'react';
import { ApiError, ENDERECO_DO_MEDIDOR, getPasseDoMedidor } from './api';

export type Periodo = '1h' | '6h' | '24h' | '7d';
export const PERIODOS: { id: Periodo; nome: string }[] = [
  { id: '1h', nome: '1 hora' },
  { id: '6h', nome: '6 horas' },
  { id: '24h', nome: '24 horas' },
  { id: '7d', nome: '7 dias' },
];

export interface Serie {
  media: (number | null)[];
  maior: (number | null)[];
}
export interface Historico {
  /** Segundos de cada ponto. */
  passo: number;
  /** Quando começa o primeiro ponto, em segundos Unix. */
  inicio: number;
  series: Record<string, Serie>;
}

export type NomeDoPrograma = 'api' | 'admin' | 'web' | 'postgres' | 'redis' | 'sendmail' | 'audit' | 'mailpit' | 'medidor';
export interface ProgramaMedido {
  nome: NomeDoPrograma;
  estado: 'ok' | 'lento' | 'fora';
  /** Milissegundos; null = não respondeu (ou é o próprio medidor). */
  resposta: number | null;
  /** % do processador do servidor inteiro. */
  cpu: number | null;
  /** Bytes. */
  memoria: number | null;
  limite: number | null;
  desde: string | null;
  reinicios: number | null;
}
export interface RotaLenta {
  rota: string;
  pedidos: number;
  media: number;
  banco: number;
  maior: number;
}
export interface Desempenho {
  em: string;
  intervalo: number;
  servidor: {
    cpu: number | null;
    memoria: number | null;
    memoria_total: number | null;
    memoria_usada: number | null;
    disco: number | null;
    disco_total: number | null;
    disco_livre: number | null;
    leitura: number | null;
    gravacao: number | null;
    nucleos: number | null;
    ligado_ha: number | null;
  };
  programas: ProgramaMedido[];
  api: { por_minuto: number; media: number | null; p95: number | null; pedidos_hora: number; erros_hora: number; rotas: RotaLenta[] } | null;
  /** false = o servidor ainda não informou o processador e a memória de cada programa. */
  uso_medido: boolean;
  historico: Historico;
}

export type TipoDeChave = 'sessoes' | 'bloqueios' | 'limites' | 'contas' | 'controle' | 'outros';
export interface RedisNoAr {
  falha: null;
  resposta: number;
  versao: string | null;
  ligado_ha: number | null;
  memoria: number;
  memoria_maior: number | null;
  memoria_limite: number | null;
  politica: string | null;
  conexoes: number | null;
  esperando: number | null;
  recusadas: number | null;
  chaves: number;
  tipos: (Record<TipoDeChave, number> & { completo: boolean }) | null;
  vencidas: number | null;
  descartadas: number | null;
  por_segundo: number | null;
  aproveitamento: number | null;
  aproveitamento_total: number | null;
  grava_em_disco: boolean;
  gravacao_ok: boolean | null;
  tamanho_em_disco: number | null;
  /** Desde que o Redis ligou. */
  comandos: { comando: string; vezes: number; us: number }[];
  lentos: { em: number; ms: number; comando: string }[];
}
export interface RedisForaDoAr {
  falha: 'fora' | 'senha';
  resposta: null;
}
export interface RedisMedido {
  em: string;
  redis: RedisNoAr | RedisForaDoAr;
  historico: Historico;
}

let passe: { valor: string; ate: number } | null = null;

/** O passe guardado. Renova quando faltam menos de 2 horas; se a API do painel não responder, usa o que ainda vale. */
async function pegarPasse(novo = false): Promise<string> {
  const falta = passe ? passe.ate - Date.now() : 0;
  if (!novo && passe && falta > 2 * 3600_000) return passe.valor;
  try {
    const r = await getPasseDoMedidor();
    passe = { valor: r.pass, ate: Date.parse(r.expires_at) };
  } catch (e) {
    if (novo || !passe || falta < 60_000) throw e;
  }
  return passe!.valor;
}

/** Pega o passe ao entrar em Monitor e alertas: daí em diante as duas abas não dependem mais da API do painel. */
export const prepararMedidor = () => void pegarPasse().catch(() => undefined);

async function consultar<T>(caminho: string, signal: AbortSignal): Promise<T> {
  for (let vez = 0; ; vez++) {
    const valor = await pegarPasse(vez > 0);
    let res: Response;
    let json: { success?: boolean; data?: T; error?: string; code?: string } | null = null;
    try {
      res = await fetch(ENDERECO_DO_MEDIDOR + caminho, { headers: { Authorization: `Bearer ${valor}` }, signal, cache: 'no-store' });
      json = await res.json().catch(() => null);
    } catch (e) {
      if (signal.aborted) throw e;
      throw new ApiError(0, 'NETWORK', 'O medidor não respondeu. Ele tenta de novo sozinho em alguns segundos.');
    }
    if (res.status === 401 && vez === 0) continue; // o segredo mudou numa publicação: um passe novo resolve
    if (!res.ok || !json?.success || json.data === undefined) {
      throw new ApiError(res.status, json?.code ?? 'HTTP', json?.error ?? 'O medidor de desempenho não está no ar. Ele entra junto com a publicação do sistema.');
    }
    return json.data;
  }
}

/**
 * Lê o medidor agora e a cada 10 segundos, só com a aba aberta e a janela à vista. Se uma leitura falha, a anterior fica na
 * tela e o erro aparece ao lado.
 */
export function useMedidor<T>(caminho: string, ativo: boolean) {
  const [lido, setLido] = useState<{ caminho: string; dados: T } | null>(null);
  const [erro, setErro] = useState<Error | null>(null);
  const [rodada, setRodada] = useState(0);
  const ultimo = useRef(0);

  useEffect(() => {
    if (!ativo) return;
    const ctl = new AbortController();
    let espera: number | undefined;
    const ler = async () => {
      window.clearTimeout(espera);
      if (!document.hidden) {
        try {
          const dados = await consultar<T>(caminho, ctl.signal);
          if (ctl.signal.aborted) return;
          setLido({ caminho, dados });
          setErro(null);
          ultimo.current = Date.now();
        } catch (e) {
          if (ctl.signal.aborted) return;
          setErro(e instanceof Error ? e : new Error(String(e)));
        }
      }
      espera = window.setTimeout(() => void ler(), 10_000);
    };
    const voltou = () => {
      if (!document.hidden && Date.now() - ultimo.current > 10_000) void ler();
    };
    void ler();
    document.addEventListener('visibilitychange', voltou);
    return () => {
      ctl.abort();
      window.clearTimeout(espera);
      document.removeEventListener('visibilitychange', voltou);
    };
  }, [caminho, ativo, rodada]);

  return { dados: lido?.dados ?? null, trocando: !!lido && lido.caminho !== caminho && !erro, erro, recarregar: () => setRodada((r) => r + 1) };
}

/* ------------------------------------------------------------------ como se escreve */

const umaCasa = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const curto = (n: number) => (Math.abs(n) < 10 ? umaCasa : inteiro).format(n);

export const porcento = (n: number | null) => (n === null ? '—' : `${curto(n)}%`);
export const ms = (n: number | null) => (n === null ? '—' : n >= 1000 ? `${umaCasa.format(n / 1000)} s` : n > 0 && n < 0.1 ? 'menos de 0,1 ms' : `${curto(n)} ms`);
export const mega = (n: number | null) => (n === null ? '—' : n >= 1024 ? `${umaCasa.format(n / 1024)} GB` : `${curto(n)} MB`);
export const bytes = (n: number | null) => mega(n === null ? null : n / 1048576);
export const quantos = (n: number | null) => (n === null ? '—' : curto(n));

/** "3 dias", "5 horas", "12 minutos". */
export function tempoLigado(segundos: number | null): string {
  if (segundos === null) return '—';
  const [n, nome] = segundos >= 172800 ? [Math.floor(segundos / 86400), 'dias'] : segundos >= 7200 ? [Math.floor(segundos / 3600), 'horas'] : [Math.max(1, Math.floor(segundos / 60)), 'minutos'];
  return `${n} ${n === 1 ? nome.slice(0, -1) : nome}`;
}
