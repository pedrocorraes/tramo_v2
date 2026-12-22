import { api } from '../lib/apiClient.ts';

// ============================================================================
// storageUrls.ts — Funções compartilhadas de resolução de URL do Storage
//
// Etapa 1 da migração de leitura sem autenticação (ver tramo_auditoria_seguranca.md,
// Item 1, e tramo_db_changelog.md) — nasce pra unificar 4 implementações
// duplicadas de extração de path (antes espalhadas em projectReferencesService.ts,
// projectFilesService.ts, projectItemService.ts, projectConstructionTrackerService.ts)
// e pra dar uso real à ideia de signed URL sob demanda que já existia em
// anexoService.getAnexoUrl() — mas que nunca chegou a ser consumida por nenhum
// componente (achado da investigação: anexos só usam .download(), nunca <img src>).
//
// Nenhum service/componente/bucket existente é alterado por este arquivo — só
// código novo, sem consumidor ainda. Consumo real começa nas Etapas 2/6/9
// (componentes de leitura) e 3/5/7/10 (services de escrita).
// ============================================================================

// 1h — mesmo padrão de anexoService.getAnexoUrl(). Decisão revista: uma
// signed URL é um bearer token (não verifica nada depois de gerada, só
// expira) — duração longa tentando compensar a ausência de renovação
// automática só disfarça o problema, não resolve. O caso da Etapa 4
// (PDF via window.open, URL visível na barra de endereço) reforça a
// escolha por duração curta. O problema real de "aba aberta por muito
// tempo" é resolvido pelo fallback de onError (re-resolver a signed URL
// quando a imagem falha ao carregar) nas Etapas 2/6/9 — não por aumentar
// esse número. Fica como parâmetro, não fixo — cada chamador pode ajustar
// se precisar de duração diferente.
const DEFAULT_EXPIRES_IN_SECONDS = 60 * 60;

/**
 * Extrai o path de armazenamento a partir de uma URL pública absoluta (dado
 * antigo) — ou devolve o valor como está, se já for um path puro (dado já
 * migrado para o novo formato).
 *
 * Unifica as 4 implementações antes duplicadas e levemente divergentes:
 * - projectReferencesService.extractStoragePath (indexOf simples)
 * - projectFilesService.deleteFile (mesma lógica, inline e duplicada)
 * - projectItemService.deleteImage (via new URL().pathname)
 * - projectConstructionTrackerService.deleteConstructionImage (indexOf simples)
 *
 * Formato esperado de URL pública:
 *   https://<host>/storage/v1/object/public/<bucket>/<path>
 *
 * ⚠️ Comportamento em caso de URL malformada (tem prefixo http(s) mas o
 * marcador do bucket não é encontrado): retorna string vazia ('') — falha
 * fechada, mesmo comportamento de 3 das 4 implementações originais
 * (projectFilesService/projectItemService/projectConstructionTrackerService
 * já paravam a operação de Storage nesse caso). É uma mudança de
 * comportamento em relação a projectReferencesService.extractStoragePath
 * original, que devolvia a URL inteira sem tratamento nesse cenário — a
 * Etapa 3 (migração desse service) precisa saber disso.
 *
 * @param publicUrlOrPath URL pública completa (dado legado) ou path puro (dado novo)
 * @param bucketName nome do bucket, usado como marcador pra localizar o path na URL
 * @returns o path de armazenamento (sem prefixo de URL/bucket), ou '' se não for possível extrair
 */
export function extractStoragePath(publicUrlOrPath: string | null | undefined, bucketName: string): string {
  if (!publicUrlOrPath || !bucketName) return '';

  const trimmed = publicUrlOrPath.trim();
  if (!trimmed) return '';

  // Não começa com http(s) — já deve ser um path puro (dado pós-migração).
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return trimmed;
  }

  // URL pública da API (avatars e logos): .../api/v1/files/public?b=<bucket>&p=<caminho>
  try {
    const url = new URL(trimmed);
    if (url.pathname.endsWith('/api/v1/files/public')) {
      return url.searchParams.get('b') === bucketName ? url.searchParams.get('p') || '' : '';
    }
  } catch {
    /* não é URL válida: segue o formato antigo */
  }

  // É uma URL completa — extrai tudo depois de "/<bucket>/".
  const marker = `/${bucketName}/`;
  const idx = trimmed.indexOf(marker);
  return idx !== -1 ? trimmed.slice(idx + marker.length) : '';
}

/**
 * Gera uma signed URL sob demanda para um objeto do Storage — no espírito de
 * anexoService.getAnexoUrl(), mas pensada para ser de fato consumida por
 * componentes de leitura (galeria/lightbox), não só existir como função morta.
 *
 * @param bucket nome do bucket (ex: 'project-files', 'construction_media')
 * @param path path do objeto dentro do bucket (já resolvido via extractStoragePath, se necessário)
 * @param expiresIn duração da validade em segundos — default 1h (ver DEFAULT_EXPIRES_IN_SECONDS)
 */
// Item 272.13: `options.download` (true ou o nome do arquivo) faz a URL assinada vir como download (Content-Disposition)
export async function resolveSignedUrl(
  bucket: string,
  path: string,
  expiresIn: number = DEFAULT_EXPIRES_IN_SECONDS,
  options?: { download?: boolean | string }
): Promise<{ success: boolean; url?: string; error?: string }> {
  if (!bucket || !path) {
    return { success: false, error: 'Bucket ou path inválido para gerar signed URL' };
  }

  // quem pode assinar e decidido pelo servidor (equipe do escritorio, convidado ativo, owner/admin nos anexos); o caminho pode vir como a URL antiga
  const body: Record<string, unknown> = { bucket, path, expires_in: expiresIn };
  if (options?.download) body.download = options.download;
  const res = await api.post<{ url: string }>('/api/v1/files/sign', body);
  if (res.success && res.data?.url) return { success: true, url: res.data.url };
  return { success: false, error: res.error || 'Signed URL não gerada' };
}

/**
 * Item 302 (ajuste 9, v1): várias URLs assinadas numa chamada só (as fotos de um item de "Eletros e mobiliário"). Devolve o
 * mapa path → URL; o path que o servidor recusou fica de fora (quem chama mostra o que tem). Lista vazia = mapa vazio.
 */
export async function resolveSignedUrls(
  bucket: string,
  paths: string[],
  expiresIn: number = DEFAULT_EXPIRES_IN_SECONDS
): Promise<Record<string, string>> {
  const clean = Array.from(new Set(paths.filter((p) => !!p)));
  if (!bucket || clean.length === 0) return {};
  const out: Record<string, string> = {};
  for (let i = 0; i < clean.length; i += 200) {
    const res = await api.post<{ urls: Record<string, string | null> }>('/api/v1/files/sign-many', { bucket, paths: clean.slice(i, i + 200), expires_in: expiresIn });
    if (!res.success || !res.data) {
      console.error('❌ [storageUrls] Erro ao gerar URLs assinadas:', res.error);
      continue;
    }
    for (const [path, url] of Object.entries(res.data.urls || {})) if (url) out[path] = url;
  }
  return out;
}
