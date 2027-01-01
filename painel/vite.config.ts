import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/** Quando estas telas foram montadas, no formato das publicações da API (AAAAMMDD-HHMM, hora deste computador). */
function montadoEm(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// O painel fala com a tramo-admin (Delphi, porta 9300). No `npm run dev` o Vite repassa tudo o que começa com /admin-api
// para ela: o navegador enxerga uma origem só, então não precisa de CORS nem de `APP_ADMIN__CORS_ORIGINS`.
// Em produção o nginx faz o mesmo (o painel e /admin-api no mesmo domínio). Para apontar para outro endereço
// (por exemplo a homologação), defina VITE_ADMIN_PROXY_TARGET antes do `npm run dev`.
export default defineConfig(({ command, mode }) => {
  // lê o .env.local e o ambiente; só variáveis VITE_*
  const alvo = loadEnv(mode, '.', 'VITE_').VITE_ADMIN_PROXY_TARGET || 'http://127.0.0.1:9300';
  const medidor = loadEnv(mode, '.', 'VITE_').VITE_MEDIDOR_PROXY_TARGET || 'http://127.0.0.1:9500';
  return {
    // na VPS (build --mode vps) o painel mora em https://<dominio>/painel/, no mesmo nginx do app (deploy/imagens/web)
    base: mode === 'vps' ? '/painel/' : '/',
    plugins: [react()],
    define: { __VERSAO_DAS_TELAS__: JSON.stringify(command === 'build' ? montadoEm() : '') },
    // a versão publicada não escreve nada no console (mesma regra do app)
    esbuild: command === 'build' ? { drop: ['console', 'debugger'] } : undefined,
    server: {
      // 5174: a 5173 é do app; assim os dois rodam juntos
      port: 5174,
      strictPort: true,
      hmr: { overlay: false },
      proxy: {
        '/medidor': { target: medidor, changeOrigin: true },
        '/admin-api': {
          target: alvo,
          changeOrigin: true,
          // o navegador manda Origin nos POST mesmo na mesma origem; a API só aceita as origens da lista dela
          // (CORS), então o proxy tira o cabeçalho: para a API é uma chamada direta, sem navegador no meio
          configure: (proxy) => {
            proxy.on('proxyReq', (req) => req.removeHeader('origin'));
          },
        },
      },
    },
    build: { chunkSizeWarningLimit: 800 },
  };
});
