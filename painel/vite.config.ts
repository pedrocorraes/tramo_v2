import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// O painel fala com a tramo-admin (Delphi, porta 9300). No `npm run dev` o Vite repassa tudo o que começa com /admin-api
// para ela: o navegador enxerga uma origem só, então não precisa de CORS nem de `APP_ADMIN__CORS_ORIGINS`.
// Em produção o nginx faz o mesmo (o painel e /admin-api no mesmo domínio). Para apontar para outro endereço
// (por exemplo a homologação), defina VITE_ADMIN_PROXY_TARGET antes do `npm run dev`.
export default defineConfig(({ command, mode }) => {
  // lê o .env.local e o ambiente; só variáveis VITE_*
  const alvo = loadEnv(mode, '.', 'VITE_').VITE_ADMIN_PROXY_TARGET || 'http://127.0.0.1:9300';
  return {
    // na VPS (build --mode vps) o painel mora em https://<dominio>/painel/, no mesmo nginx do app (deploy/imagens/web)
    base: mode === 'vps' ? '/painel/' : '/',
    plugins: [react()],
    // a versão publicada não escreve nada no console (mesma regra do app)
    esbuild: command === 'build' ? { drop: ['console', 'debugger'] } : undefined,
    server: {
      // 5174: a 5173 é do app; assim os dois rodam juntos
      port: 5174,
      strictPort: true,
      hmr: { overlay: false },
      proxy: {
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
