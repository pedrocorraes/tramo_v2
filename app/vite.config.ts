import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
// Item 283.13 (v1 de 14/11/2026): a versão publicada não escreve nada no console — o build de produção corta todas as
// chamadas de console e os `debugger`, do código do Tramo e das bibliotecas. No `npm run dev` continua tudo.
export default defineConfig(({ command }) => ({
  plugins: [react()],
  esbuild: command === 'build' ? { drop: ['console', 'debugger'] } : undefined,
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
  },
  server: {
    // Porta fixa (decisão do Pedro, 10/11/2026): com strictPort, se a 5173 estiver ocupada o Vite avisa e para, em vez de
    // pular para outra (o `--port N` na linha de comando continua valendo).
    port: 5173,
    strictPort: true,
    hmr: {
      overlay: false,
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-charts': ['recharts'],
          // 'vendor-excel' (xlsx) saiu em 31/10/2026: nenhum arquivo importava o pacote, que tem CVEs conhecidos
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
}));
